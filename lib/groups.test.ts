import assert from "node:assert/strict";
import { test } from "node:test";
import {
  countSenders,
  groupSenders,
  nestSenders,
  SMALL_LABEL,
  splitByVerdict,
  sumThreads,
  topNames,
} from "./groups.ts";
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

test("dibagi menurut penilaian, yang belum dinilai masuk cek", () => {
  const buckets = splitByVerdict([
    sender("a", { verdict: "hapus" }),
    sender("b", { verdict: "simpan" }),
    sender("c", { verdict: "cek" }),
    sender("d"),
  ]);
  assert.deepEqual(ids(buckets.hapus), ["a"]);
  assert.deepEqual(ids(buckets.cek), ["c", "d"]);
  assert.deepEqual(ids(buckets.simpan), ["b"]);
});

test("periode berisi jenis, dan sebaliknya", () => {
  const senders = [
    sender("a", { topic: "Belanja", lastAt: "2019-01-01" }),
    sender("b", { topic: "Bank", lastAt: "2019-01-01", countAll: 5 }),
    sender("c", { topic: "Belanja", lastAt: "2026-01-01" }),
  ];
  const labels = (by: "period" | "topic") =>
    nestSenders(senders, by, 2026).map((g) => [
      g.label,
      g.groups.map((inner) => inner.label),
    ]);
  assert.deepEqual(labels("period"), [
    ["2020 atau sebelumnya", ["Bank", "Belanja"]],
    ["2026", ["Belanja"]],
  ]);
  assert.deepEqual(labels("topic"), [
    ["Bank", ["2020 atau sebelumnya"]],
    ["Belanja", ["2020 atau sebelumnya", "2026"]],
  ]);
});

test("kelompok kecil digabung di urutan terakhir, nggak ada yang hilang", () => {
  const senders = [
    sender("a", { topic: "Belanja", countAll: 500 }),
    sender("b", { topic: "Bank", countAll: 20 }),
    sender("c", { topic: "Game", countAll: 10 }),
  ];
  const groups = nestSenders(senders, "period", 2026, 300)[0].groups;
  assert.deepEqual(
    groups.map((g) => [g.label, ids(g.senders)]),
    [
      ["Belanja", ["a"]],
      [SMALL_LABEL, ["b", "c"]],
    ],
  );
  // Kalau cuma satu yang kecil, namanya lebih berguna daripada gabungan.
  assert.deepEqual(
    nestSenders(senders.slice(0, 2), "period", 2026, 300)[0].groups.map(
      (g) => g.label,
    ),
    ["Belanja", "Bank"],
  );
});

test("pengirim yang dipecah dihitung satu, perkiraan ikut dijumlah", () => {
  const address = "a@toko.example";
  const parts = [
    sender("lama", { address, countAll: null, countEstimate: 120 }),
    sender("baru", { address, countAll: 3 }),
  ];
  assert.equal(countSenders(parts), 1);
  assert.equal(sumThreads(parts), 123);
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
