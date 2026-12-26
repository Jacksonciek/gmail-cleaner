// Cek isi folder data/ sebelum dipakai dashboard atau Fase 2.
import { readFile } from "node:fs/promises";
import path from "node:path";
import type { z } from "zod";
import {
  decisionProblems,
  decisionsSchema,
  parseJson,
  progressSchema,
  reportProblems,
  reportSchema,
  scanSchema,
} from "../lib/schema.ts";

const dataDir = path.join(import.meta.dirname, "..", "data");
let failed = false;

function print(file: string, problems: string[]) {
  if (problems.length === 0) {
    console.log(`OK     ${file}`);
    return;
  }
  failed = true;
  console.log(`GAGAL  ${file}`);
  for (const problem of problems) console.log(`       - ${problem}`);
}

async function load<T>(file: string, schema: z.ZodType<T>) {
  let raw: string;
  try {
    raw = await readFile(path.join(dataDir, file), "utf8");
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
    console.log(`-      ${file} belum ada`);
    return null;
  }
  const parsed = parseJson(raw, schema);
  if (parsed.ok) return parsed.value;
  print(file, parsed.problems);
  return null;
}

const scan = await load("scan.json", scanSchema);
const decisions = await load("decisions.json", decisionsSchema);
const report = await load("report.json", reportSchema);
const progress = await load("progress.json", progressSchema);

if (scan) {
  print("scan.json", []);
  if (decisions) print("decisions.json", decisionProblems(scan, decisions));
  if (report) print("report.json", reportProblems(scan, decisions, report));
  if (progress) print("progress.json", []);
} else {
  failed = true;
  console.log("GAGAL  scan.json yang valid wajib ada");
}

process.exitCode = failed ? 1 : 0;
