import assert from "node:assert/strict";
import { test } from "node:test";
import { gmailQueries, gmailUrl } from "./gmail.ts";
import type { Sender } from "./schema.ts";

function sender(address: string, range?: Sender["range"]): Sender {
  return {
    id: address,
    name: address,
    address,
    category: "promo",
    count90d: 0,
    unread90d: 0,
    countAll: 1,
    lastAt: "2026-01-01",
    sampleSubject: "",
    recommendation: "keep",
    reason: "Contoh.",
    range,
  };
}

test("rentang tanggal cuma berlaku untuk pengirimnya sendiri", () => {
  assert.deepEqual(gmailQueries([sender("a@x.example")]), ["from:a@x.example"]);
  assert.deepEqual(
    gmailQueries([
      sender("a@x.example", { after: "2021-01-01", before: "2023-01-01" }),
      sender("b@x.example"),
      sender("c@x.example", { after: null, before: "2021-01-01" }),
    ]),
    [
      "{(from:a@x.example after:2021/01/01 before:2023/01/01) from:b@x.example (from:c@x.example before:2021/01/01)}",
    ],
  );
});

test("pencarian panjang dipotong tanpa ada pengirim yang hilang", () => {
  const senders = Array.from({ length: 90 }, (_, i) =>
    sender(`pengirim-nomor-${i}@toko.example`),
  );
  const queries = gmailQueries(senders);
  assert.ok(queries.length > 1);
  assert.ok(queries.every((q) => q.length <= 1000));
  assert.deepEqual(
    queries.flatMap((q) => q.replace(/[{}]/g, "").split(" ")),
    senders.map((s) => `from:${s.address}`),
  );
});

test("alamat dengan tanda plus tetap utuh di link", () => {
  assert.equal(
    gmailUrl("from:update+a=b@x.example"),
    "https://mail.google.com/mail/u/0/#search/from%3Aupdate%2Ba%3Db%40x.example",
  );
});
