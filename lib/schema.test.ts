import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { test } from "node:test";
import {
  decisionProblems,
  parseJson,
  reportProblems,
  scanSchema,
  type Choice,
  type Decisions,
  type Report,
} from "./schema.ts";

const raw = await readFile(
  path.join(import.meta.dirname, "..", "sample", "scan.json"),
  "utf8",
);
const parsed = parseJson(raw, scanSchema);
assert.ok(parsed.ok);
const scan = parsed.value;

function decide(overrides: Record<string, Choice> = {}): Decisions {
  return {
    scanId: scan.scanId,
    savedAt: "2026-12-24T10:00:00Z",
    senders: {
      ...Object.fromEntries(scan.senders.map((s) => [s.id, s.recommendation])),
      ...overrides,
    },
    trash: [],
    archiveOld: true,
    applyLabels: true,
    markRead: false,
  };
}

test("mengikuti rekomendasi itu selalu valid", () => {
  assert.deepEqual(decisionProblems(scan, decide()), []);
});

test("keputusan untuk scan lain ditolak", () => {
  const old = { ...decide(), scanId: "lama" };
  assert.equal(decisionProblems(scan, old).length, 1);
});

test("pengirim yang belum diputuskan atau nggak dikenal ditolak", () => {
  const decisions = decide({ "asing@x.example": "unsub" });
  delete decisions.senders[scan.senders[0].id];
  assert.equal(decisionProblems(scan, decisions).length, 2);
});

test("pengirim mencurigakan nggak boleh di-unsubscribe", () => {
  const suspicious = scan.senders.find((s) => s.recommendation === "spam");
  assert.ok(suspicious);
  assert.equal(
    decisionProblems(scan, decide({ [suspicious.id]: "unsub" })).length,
    1,
  );
  assert.deepEqual(
    decisionProblems(scan, decide({ [suspicious.id]: "keep" })),
    [],
  );
});

test("hapus boleh untuk unsub dan keep, nggak untuk spam atau yang asing", () => {
  const by = (r: Choice) => {
    const found = scan.senders.find((s) => s.recommendation === r);
    assert.ok(found);
    return found.id;
  };
  const withTrash = (...trash: string[]) =>
    decisionProblems(scan, { ...decide(), trash });
  assert.deepEqual(withTrash(by("unsub"), by("keep")), []);
  assert.equal(withTrash(by("spam")).length, 1);
  assert.equal(withTrash("asing@x.example").length, 1);
});

test("laporan ketahuan kalau mengerjakan yang nggak disetujui", () => {
  const kept = scan.senders.find((s) => s.recommendation === "keep");
  assert.ok(kept);
  const report: Report = {
    scanId: scan.scanId,
    startedAt: "2026-12-24T10:05:00Z",
    finishedAt: null,
    archived: 0,
    labeled: 0,
    markedRead: 0,
    trashed: 0,
    undoLabel: null,
    senders: [{ id: kept.id, action: "unsub", result: "done", note: "" }],
    notes: [],
  };
  assert.equal(reportProblems(scan, decide(), report).length, 1);

  const deleted: Report = {
    ...report,
    trashed: 5,
    senders: [{ id: kept.id, action: "trash", result: "done", note: "" }],
  };
  assert.equal(reportProblems(scan, decide(), deleted).length, 1);
  assert.deepEqual(
    reportProblems(scan, { ...decide(), trash: [kept.id] }, deleted),
    [],
  );
});

test("alamat yang dipecah wajib punya rentang", () => {
  const first = scan.senders[0];
  const split = (range?: { after: string | null; before: string | null }) =>
    parseJson(
      JSON.stringify({
        ...scan,
        senders: [
          { ...first, range: { after: "2026-01-01", before: null } },
          { ...first, id: `${first.id}#2025`, range },
        ],
      }),
      scanSchema,
    ).ok;
  assert.equal(split(), false);
  assert.equal(split({ after: null, before: "2026-01-01" }), true);
});

test("JSON dengan BOM tetap terbaca, yang rusak kasih pesan", () => {
  assert.ok(parseJson(`\uFEFF${raw}`, scanSchema).ok);
  assert.equal(parseJson("{", scanSchema).ok, false);
  const doubled = { ...scan, senders: [scan.senders[0], scan.senders[0]] };
  assert.equal(parseJson(JSON.stringify(doubled), scanSchema).ok, false);
});
