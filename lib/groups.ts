import type { Sender, Verdict } from "./schema";

export type GroupBy = "period" | "topic";
export type SenderGroup = { label: string; senders: Sender[] };

/** Total sepanjang waktu, perkiraannya, atau minimal yang 90 hari. */
export function threads(sender: Sender): number {
  return sender.countAll ?? sender.countEstimate ?? sender.count90d;
}

export function sumThreads(senders: Sender[]): number {
  return senders.reduce((sum, sender) => sum + threads(sender), 0);
}

/** Pengirim yang dipecah per periode tetap dihitung satu. */
export function countSenders(senders: Sender[]): number {
  return new Set(senders.map((s) => s.address)).size;
}

/** Yang belum dinilai masuk "cek", supaya nggak ada yang kelewat. */
export function splitByVerdict(senders: Sender[]): Record<Verdict, Sender[]> {
  const result: Record<Verdict, Sender[]> = { hapus: [], cek: [], simpan: [] };
  for (const sender of senders) result[sender.verdict ?? "cek"].push(sender);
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
 * tanggal tiap email, kecuali untuk pengirim yang dipecah per periode. Di dalam
 * kelompok, yang emailnya paling banyak di atas.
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

export const SMALL_LABEL = "Kecil-kecil";

/** Kelompok kecil digabung di urutan terakhir, supaya bisa dihapus sekaligus. */
function mergeSmall(groups: SenderGroup[], below: number): SenderGroup[] {
  const small = groups.filter((g) => sumThreads(g.senders) < below);
  if (small.length < 2) return groups;
  return [
    ...groups.filter((g) => !small.includes(g)),
    { label: SMALL_LABEL, senders: small.flatMap((g) => g.senders) },
  ];
}

/**
 * Kelompok bertingkat: periode berisi jenis, atau sebaliknya. Kelompok dalam
 * yang isinya di bawah mergeBelow thread digabung jadi satu.
 */
export function nestSenders(
  senders: Sender[],
  by: GroupBy,
  year: number,
  mergeBelow = 0,
): (SenderGroup & { groups: SenderGroup[] })[] {
  const inner = by === "period" ? "topic" : "period";
  return groupSenders(senders, by, year).map((group) => ({
    ...group,
    groups: mergeSmall(groupSenders(group.senders, inner, year), mergeBelow),
  }));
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
