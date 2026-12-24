import assert from "node:assert/strict";
import { test } from "node:test";
import { groupSenders, splitBuckets, sumThreads, topNames } from "./groups.ts";
import type { Sender } from "./schema.ts";

function sender(id: string, overrides: Partial<Sender> = {}): Sender {
  return {
    id,
    name: id,
    address: `${id}@toko.example`,
    category: "promo",
    count90d: 0,
    unread90d: 0,
    countAll: 1,
    lastAt: "2026-01-01",
    sampleSubject: "Contoh",
    recommendation: "keep",
    reason: "Contoh.",
    ...overrides,
  };
}
const ids = (senders: Sender[]) => senders.map((s) => s.id);

test("dibagi menurut centangan user dan saran Claude", () => {
  const senders = [
    sender("a", { suggestTrash: true }),
    sender("b", { suggestTrash: false }),
    sender("c", { suggestTrash: true }),
    sender("d"),
  ];
  const buckets = splitBuckets(senders, new Set(["a", "b"]));
  assert.deepEqual(ids(buckets.ready), ["a"]);
  assert.deepEqual(ids(buckets.check), ["b"]);
  assert.deepEqual(ids(buckets.offered), ["c"]);
});

test("tanpa saran, semua yang dicentang dianggap siap", () => {
  const buckets = splitBuckets([sender("a"), sender("b")], new Set(["a"]));
  assert.deepEqual(ids(buckets.ready), ["a"]);
  assert.deepEqual(buckets.check, []);
  assert.deepEqual(buckets.offered, []);
});

test("periode urut dari yang paling lama, dan yang kosong nggak muncul", () => {
  const years = [2013, 2020, 2021, 2022, 2023, 2024, 2026, 2027];
  const groups = groupSenders(
    years.map((y) => sender(`${y}`, { lastAt: `${y}-12-31` })),
    "period",
    2026,
  );
  assert.deepEqual(
    groups.map((g) => [g.label, ids(g.senders)]),
    [
      ["2020 atau sebelumnya", ["2013", "2020"]],
      ["2021–2022", ["2021", "2022"]],
      ["2023–2024", ["2023", "2024"]],
      ["2026", ["2026", "2027"]],
    ],
  );
});

test("jenis urut dari yang terbanyak, tanpa topic pakai kategori", () => {
  const groups = groupSenders(
    [
      sender("a", { topic: "Belanja", countAll: 5 }),
      sender("b", { countAll: null, count90d: 20 }),
      sender("c", { topic: "Belanja", countAll: 9 }),
    ],
    "topic",
    2026,
  );
  assert.deepEqual(
    groups.map((g) => [g.label, ids(g.senders), sumThreads(g.senders)]),
    [
      ["Promo", ["b"], 20],
      ["Belanja", ["c", "a"], 14],
    ],
  );
});

test("nama yang sama cuma disebut sekali", () => {
  const senders = ["Toko (promo)", "TOKO", "Kursus", "Game"].map((name, i) =>
    sender(`${i}`, { name }),
  );
  assert.deepEqual(topNames(senders, 2), ["Toko", "Kursus"]);
  assert.deepEqual(topNames(senders, 5), ["Toko", "Kursus", "Game"]);
});
