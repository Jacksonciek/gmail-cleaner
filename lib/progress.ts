import type { Progress, ProgressPatch, Sender } from "./schema";

export function emptyProgress(scanId: string): Progress {
  return { scanId, picked: {}, done: {} };
}

export function applyPatch(
  progress: Progress,
  { field, ids, value }: ProgressPatch,
): Progress {
  const changes = Object.fromEntries(ids.map((id) => [id, value]));
  return { ...progress, [field]: { ...progress[field], ...changes } };
}

/** Yang aman dihapus sudah tercentang dari awal, sisanya user yang mencentang. */
export function isPicked(sender: Sender, progress: Progress): boolean {
  return progress.picked[sender.id] ?? sender.verdict === "hapus";
}

export function isDone(sender: Sender, progress: Progress): boolean {
  return progress.done[sender.id] ?? false;
}

/** Yang masih harus dihapus, yaitu dicentang dan belum ditandai selesai. */
export function todo(senders: Sender[], progress: Progress): Sender[] {
  return senders.filter((s) => isPicked(s, progress) && !isDone(s, progress));
}
