import "server-only";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";
import { headers } from "next/headers";
import type { z } from "zod";
import { emptyProgress } from "./progress";
import {
  decisionProblems,
  decisionsSchema,
  parseJson,
  progressSchema,
  reportProblems,
  reportSchema,
  scanSchema,
  type Decisions,
  type Parsed,
  type Progress,
  type Report,
  type Scan,
} from "./schema";

const root = process.cwd();
const dataDir = path.join(root, "data");

const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"]);

/** Isi folder data/ itu email pribadi, jadi cuma dilayani lewat localhost. */
async function assertLocal() {
  const host = (await headers()).get("host") ?? "";
  if (!LOCAL_HOSTS.has(host.replace(/:\d+$/, ""))) {
    throw new Error("Dashboard ini cuma bisa dibuka lewat localhost.");
  }
}

async function readOptional(file: string): Promise<string | null> {
  try {
    return await readFile(file, "utf8");
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
    throw error;
  }
}

async function readData<T>(
  name: string,
  schema: z.ZodType<T>,
): Promise<Parsed<T> | null> {
  const raw = await readOptional(path.join(dataDir, name));
  return raw === null ? null : parseJson(raw, schema);
}

export type FileProblem = { file: string; problems: string[] };

export type State = {
  scan: Scan | null;
  isSample: boolean;
  decisions: Decisions | null;
  /** Pilihan dari scan sebelumnya, buat isi awal. Belum dianggap tersimpan. */
  previous: Decisions | null;
  report: Report | null;
  /** Catatan hapus sendiri. Catatan untuk scan lain dianggap kosong. */
  progress: Progress;
  /** true begitu Fase 2 mulai, supaya keputusan nggak berubah di tengah jalan. */
  locked: boolean;
  problems: FileProblem[];
};

export async function loadState(): Promise<State> {
  await assertLocal();

  const [scan, decisions, previous, report, progress] = await Promise.all([
    readData("scan.json", scanSchema),
    readData("decisions.json", decisionsSchema),
    readData("decisions-lama.json", decisionsSchema),
    readData("report.json", reportSchema),
    readData("progress.json", progressSchema),
  ]);

  if (scan === null) {
    const raw = await readFile(path.join(root, "sample", "scan.json"), "utf8");
    const sample = parseJson(raw, scanSchema);
    return {
      scan: sample.ok ? sample.value : null,
      isSample: true,
      decisions: null,
      previous: null,
      report: null,
      progress: emptyProgress(""),
      locked: false,
      problems: sample.ok
        ? []
        : [{ file: "sample/scan.json", problems: sample.problems }],
    };
  }

  const state: State = {
    scan: null,
    isSample: false,
    decisions: null,
    previous: null,
    report: null,
    progress: emptyProgress(""),
    locked: false,
    problems: [],
  };

  if (!scan.ok) {
    state.problems.push({ file: "data/scan.json", problems: scan.problems });
    return state;
  }
  state.scan = scan.value;
  state.progress = emptyProgress(scan.value.scanId);

  if (progress?.ok) {
    if (progress.value.scanId === scan.value.scanId) {
      state.progress = progress.value;
    }
  } else if (progress) {
    state.problems.push({
      file: "data/progress.json",
      problems: progress.problems,
    });
  }

  if (decisions) {
    const problems = decisions.ok
      ? decisionProblems(scan.value, decisions.value)
      : decisions.problems;
    if (decisions.ok && problems.length === 0) {
      state.decisions = decisions.value;
    } else {
      state.problems.push({ file: "data/decisions.json", problems });
    }
  }

  if (previous?.ok) state.previous = previous.value;
  else if (previous) {
    state.problems.push({
      file: "data/decisions-lama.json",
      problems: previous.problems,
    });
  }

  if (report) {
    const sameScan = !report.ok || report.value.scanId === scan.value.scanId;
    state.locked = sameScan;
    const problems = report.ok
      ? reportProblems(scan.value, state.decisions, report.value)
      : report.problems;
    if (problems.length > 0) {
      state.problems.push({ file: "data/report.json", problems });
    }
    if (report.ok && sameScan) state.report = report.value;
  }

  return state;
}

async function writeData(name: string, value: unknown) {
  await mkdir(dataDir, { recursive: true });
  const target = path.join(dataDir, name);
  const temp = `${target}.${process.pid}.tmp`;
  await writeFile(temp, `${JSON.stringify(value, null, 2)}\n`, "utf8");
  await rename(temp, target);
}

export const writeDecisions = (decisions: Decisions) =>
  writeData("decisions.json", decisions);

export const writeProgress = (progress: Progress) =>
  writeData("progress.json", progress);

export async function readPrompt(): Promise<string> {
  await assertLocal();
  return readFile(path.join(root, "PROMPT.md"), "utf8");
}
