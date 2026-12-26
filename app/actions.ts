"use server";

import { refresh } from "next/cache";
import { applyPatch } from "@/lib/progress";
import {
  decisionProblems,
  decisionsSchema,
  progressPatchSchema,
} from "@/lib/schema";
import { loadState, writeDecisions, writeProgress } from "@/lib/store";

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

/** Cuma mengirim perubahannya, supaya dua tab nggak saling menimpa. */
export async function saveProgress(input: unknown): Promise<SaveResult> {
  const patch = progressPatchSchema.safeParse(input);
  if (!patch.success) {
    return { ok: false, message: "Data dari browser nggak valid. Muat ulang halamannya." };
  }

  const { scan, isSample, progress, problems } = await loadState();
  if (!scan || isSample) {
    return { ok: false, message: "Ini data contoh, jadi nggak bisa disimpan." };
  }
  if (problems.some((p) => p.file === "data/progress.json")) {
    return { ok: false, message: "data/progress.json rusak, jadi nggak ditimpa. Cek dulu isinya." };
  }

  await writeProgress(applyPatch(progress, patch.data));
  refresh();
  return { ok: true };
}
