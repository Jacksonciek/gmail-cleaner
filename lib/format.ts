import { sumThreads } from "./groups.ts";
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

/**
 * "±" kalau ada yang diperkirakan, "+" kalau ada yang belum dihitung sampai
 * habis. Perkiraan dibulatkan supaya nggak kelihatan lebih pasti dari aslinya.
 */
export function formatThreads(senders: Sender[]): string {
  const total = sumThreads(senders);
  const open = senders.filter((s) => s.countAll === null);
  if (open.length === 0) return formatNumber(total);
  if (open.some((s) => s.countEstimate === undefined)) {
    return `${formatNumber(total)}+`;
  }
  const step = total < 100 ? 1 : total < 1000 ? 10 : 100;
  return `±${formatNumber(Math.round(total / step) * step)}`;
}

/** "2021–2022", "sampai 2020", atau "sejak 2026". */
export function formatRange({ after, before }: NonNullable<Sender["range"]>) {
  const from = after && Number(after.slice(0, 4));
  // before nggak ikut dihitung, jadi 2023-01-01 artinya sampai akhir 2022.
  const to = before && new Date(Date.parse(before) - 1).getUTCFullYear();
  if (from && to) return from === to ? `${from}` : `${from}–${to}`;
  return to ? `sampai ${to}` : from ? `sejak ${from}` : "";
}
