"use server";

import { refresh } from "next/cache";
import { decisionProblems, decisionsSchema } from "@/lib/schema";
import { loadState, writeDecisions } from "@/lib/store";

export type SaveResult = { ok: true } | { ok: false; message: string };

const inputSchema = decisionsSchema.omit({ savedAt: true });

export async function saveDecisions(input: unknown): Promise<SaveResult> {
  const parsed = inputSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, message: "Data dari browser nggak valid. Muat ulang halamannya." };
  }

  const { scan, isSample, locked } = await loadState();
  if (!scan || isSample) {
    return { ok: false, message: "Belum ada hasil scan yang bisa disimpan." };
  }
  if (locked) {
    return { ok: false, message: "Fase 2 sudah jalan, jadi pilihan nggak bisa diubah lagi." };
  }

  const decisions = { ...parsed.data, savedAt: new Date().toISOString() };
  const problems = decisionProblems(scan, decisions);
  if (problems.length > 0) {
    return { ok: false, message: problems[0] };
  }

  await writeDecisions(decisions);
  refresh();
  return { ok: true };
}
