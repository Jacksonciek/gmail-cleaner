import type { Sender } from "./schema";

/** Pencarian yang kepanjangan bisa ditolak Gmail, jadi dipotong segini. */
const MAX_QUERY = 1000;
const NOT_STARRED = " -is:starred";

/** Pencarian Gmail yang isinya semua email dari satu pengirim. */
export function senderQuery({ address, range }: Sender): string {
  const date = (day: string) => day.replaceAll("-", "/");
  if (!range?.after && !range?.before) return `from:${address}`;
  const parts = [`from:${address}`];
  if (range.after) parts.push(`after:${date(range.after)}`);
  if (range.before) parts.push(`before:${date(range.before)}`);
  return `(${parts.join(" ")})`;
}

export type DeleteBatch = { query: string; senders: Sender[] };

/**
 * Pencarian Gmail yang hasilnya tinggal dipilih semua lalu dihapus. Isinya
 * persis email dari pengirim-pengirim ini, kecuali yang berbintang. Kalau
 * kepanjangan, dibagi jadi beberapa bagian.
 */
export function deleteBatches(senders: Sender[]): DeleteBatch[] {
  const batches: Sender[][] = [];
  let length = 0;
  for (const sender of senders) {
    const added = senderQuery(sender).length + 1;
    if (batches.length === 0 || length + added > MAX_QUERY) {
      batches.push([]);
      length = 2 + NOT_STARRED.length;
    }
    batches.at(-1)!.push(sender);
    length += added;
  }
  return batches.map((batch) => {
    const terms = batch.map(senderQuery);
    // Kurung kurawal artinya "salah satu dari ini".
    const from = terms.length === 1 ? terms[0] : `{${terms.join(" ")}}`;
    return { query: from + NOT_STARRED, senders: batch };
  });
}

export function gmailUrl(query: string): string {
  return `https://mail.google.com/mail/u/0/#search/${encodeURIComponent(query)}`;
}
