import assert from "node:assert/strict";
import { test } from "node:test";
import { applyPatch, emptyProgress, isPicked, todo } from "./progress.ts";
import { progressSchema, type ProgressPatch, type Sender } from "./schema.ts";

function sender(id: string, verdict?: Sender["verdict"]): Sender {
  return {
    id,
    name: id,
    address: `${id}@toko.example`,
    category: "promo",
    count90d: 0,
    unread90d: 0,
    countAll: 1,
    lastAt: "2026-01-01",
    sampleSubject: "",
    recommendation: "keep",
    reason: "Contoh.",
    verdict,
  };
}
const senders = [
  sender("aman", "hapus"),
  sender("cek", "cek"),
  sender("simpan", "simpan"),
  sender("kosong"),
];
const ids = (list: Sender[]) => list.map((s) => s.id);

test("dari awal cuma yang aman dihapus yang tercentang", () => {
  const start = emptyProgress("scan");
  assert.deepEqual(ids(senders.filter((s) => isPicked(s, start))), ["aman"]);
});

test("centangan user menang, dan yang sudah dihapus nggak muncul lagi", () => {
  let progress = emptyProgress("scan");
  progress = applyPatch(progress, {
    field: "picked",
    ids: ["cek", "simpan"],
    value: true,
  });
  progress = applyPatch(progress, {
    field: "picked",
    ids: ["aman"],
    value: false,
  });
  assert.deepEqual(ids(todo(senders, progress)), ["cek", "simpan"]);

  const done: ProgressPatch = { field: "done", ids: ["cek"], value: true };
  progress = applyPatch(progress, done);
  assert.deepEqual(ids(todo(senders, progress)), ["simpan"]);
  assert.ok(progressSchema.safeParse(progress).success);

  progress = applyPatch(progress, { ...done, value: false });
  assert.deepEqual(ids(todo(senders, progress)), ["cek", "simpan"]);
});
