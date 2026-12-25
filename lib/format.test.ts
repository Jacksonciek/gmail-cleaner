import assert from "node:assert/strict";
import { test } from "node:test";
import { formatRange, formatThreads } from "./format.ts";
import type { Sender } from "./schema.ts";

const count = (countAll: number | null, countEstimate?: number) =>
  ({ countAll, countEstimate, count90d: 7 }) as Sender;

test("angka pasti, perkiraan, dan yang belum dihitung kelihatan beda", () => {
  assert.equal(formatThreads([count(1234)]), "1.234");
  assert.equal(formatThreads([count(null, 2000), count(38)]), "±2.000");
  assert.equal(formatThreads([count(null, 140), count(3)]), "±140");
  assert.equal(formatThreads([count(null), count(null, 140)]), "147+");
});

test("rentang ditulis sebagai tahun", () => {
  assert.equal(formatRange({ after: null, before: "2021-01-01" }), "sampai 2020");
  assert.equal(
    formatRange({ after: "2021-01-01", before: "2023-01-01" }),
    "2021–2022",
  );
  assert.equal(formatRange({ after: "2025-01-01", before: "2026-01-01" }), "2025");
  assert.equal(formatRange({ after: "2026-01-01", before: null }), "sejak 2026");
});
