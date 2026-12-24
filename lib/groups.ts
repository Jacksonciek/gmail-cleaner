import type { Sender } from "./schema";

/**
 * Pengirim dibagi tiga berdasarkan yang sudah disimpan user:
 *   ready    dicentang hapus, dan Claude setuju
 *   check    dicentang hapus, tapi Claude nggak menyarankan
 *   offered  disarankan Claude, tapi belum dicentang
 */
export type Bucket = "ready" | "check" | "offered";
export type GroupBy = "period" | "topic";
export type SenderGroup = { label: string; senders: Sender[] };

/** Total sepanjang waktu, atau minimal yang 90 hari kalau belum dihitung. */
export function threads(sender: Sender): number {
  return sender.countAll ?? sender.count90d;
}

export function sumThreads(senders: Sender[]): number {
  return senders.reduce((sum, sender) => sum + threads(sender), 0);
}

export function splitBuckets(
  senders: Sender[],
  trash: ReadonlySet<string>,
): Record<Bucket, Sender[]> {
  // Tanpa saran sama sekali, "Claude nggak menyarankan" nggak ada artinya.
  const rated = senders.some((s) => s.suggestTrash);
  const result: Record<Bucket, Sender[]> = { ready: [], check: [], offered: [] };
  for (const sender of senders) {
    if (trash.has(sender.id)) {
      result[rated && !sender.suggestTrash ? "check" : "ready"].push(sender);
    } else if (sender.suggestTrash) {
      result.offered.push(sender);
    }
  }
  return result;
}

/** Dari yang paling lama. Tahun-tahun lama digabung biar kelompoknya sedikit. */
function periods(year: number) {
  return [
    { label: `${year - 6} atau sebelumnya`, until: year - 6 },
    { label: `${year - 5}–${year - 4}`, until: year - 4 },
    { label: `${year - 3}–${year - 2}`, until: year - 2 },
    { label: `${year - 1}`, until: year - 1 },
    { label: `${year}`, until: Infinity },
  ];
}

function topicOf(sender: Sender): string {
  return (
    sender.topic ??
    sender.category[0].toUpperCase() + sender.category.slice(1)
  );
}

/**
 * Periode dihitung dari kapan pengirimnya terakhir kirim email, bukan dari
 * tanggal tiap email. Di dalam kelompok, yang emailnya paling banyak di atas.
 */
export function groupSenders(
  senders: Sender[],
  by: GroupBy,
  year: number,
): SenderGroup[] {
  const groups = new Map<string, Sender[]>();
  if (by === "period") {
    for (const { label } of periods(year)) groups.set(label, []);
  }
  for (const sender of senders.toSorted((a, b) => threads(b) - threads(a))) {
    const last = Number(sender.lastAt.slice(0, 4));
    const label =
      by === "period"
        ? periods(year).find((p) => last <= p.until)!.label
        : topicOf(sender);
    const group = groups.get(label);
    if (group) group.push(sender);
    else groups.set(label, [sender]);
  }
  const result = [...groups]
    .map(([label, list]) => ({ label, senders: list }))
    .filter((group) => group.senders.length > 0);
  return by === "period"
    ? result
    : result.sort((a, b) => sumThreads(b.senders) - sumThreads(a.senders));
}

/** Nama teratas. Alamat berbeda dengan nama yang sama cuma disebut sekali. */
export function topNames(senders: Sender[], max: number): string[] {
  const names = new Map<string, string>();
  for (const { name } of senders) {
    const short = name.replace(/\s*\([^)]*\)\s*$/, "") || name;
    const key = short.toLowerCase();
    if (!names.has(key)) names.set(key, short);
  }
  return [...names.values()].slice(0, max);
}
