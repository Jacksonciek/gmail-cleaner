import type { Sender } from "./schema";

/** Pencarian yang kepanjangan bisa ditolak Gmail, jadi dipotong segini. */
const MAX_QUERY = 1000;

function term({ address, range }: Sender): string {
  const date = (day: string) => day.replaceAll("-", "/");
  if (!range?.after && !range?.before) return `from:${address}`;
  const parts = [`from:${address}`];
  if (range.after) parts.push(`after:${date(range.after)}`);
  if (range.before) parts.push(`before:${date(range.before)}`);
  return `(${parts.join(" ")})`;
}

/** Pencarian Gmail yang isinya persis email dari pengirim-pengirim ini. */
export function gmailQueries(senders: Sender[]): string[] {
  const chunks: string[][] = [];
  let length = 0;
  for (const sender of senders) {
    const next = term(sender);
    if (chunks.length === 0 || length + next.length + 1 > MAX_QUERY) {
      chunks.push([]);
      length = 2;
    }
    chunks.at(-1)!.push(next);
    length += next.length + 1;
  }
  // Kurung kurawal artinya "salah satu dari ini".
  return chunks.map((terms) =>
    terms.length === 1 ? terms[0] : `{${terms.join(" ")}}`,
  );
}

export function gmailUrl(query: string): string {
  return `https://mail.google.com/mail/u/0/#search/${encodeURIComponent(query)}`;
}
