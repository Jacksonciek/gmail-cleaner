import { sumThreads } from "./groups";
import type { Sender } from "./schema";

export function formatNumber(value: number): string {
  return value.toLocaleString("id-ID");
}

/** "2026-12-24" jadi "24 Des 2026". */
export function formatDay(day: string): string {
  return new Date(`${day}T00:00:00Z`).toLocaleDateString("id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}

/** Pakai zona waktu laptop, jadi panggil dari Server Component saja. */
export function formatTime(timestamp: string): string {
  return new Date(timestamp).toLocaleString("id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

/** Pakai "+" kalau ada pengirim yang belum dihitung sampai habis. */
export function formatThreads(senders: Sender[]): string {
  const exact = senders.every((s) => s.countAll !== null);
  return `${formatNumber(sumThreads(senders))}${exact ? "" : "+"}`;
}
