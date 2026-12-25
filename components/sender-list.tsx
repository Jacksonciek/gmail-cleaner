import { useMemo, useState } from "react";
import {
  formatDay,
  formatNumber,
  formatRange,
  formatThreads,
} from "@/lib/format";
import { threads } from "@/lib/groups";
import {
  CATEGORIES,
  type Choice,
  type Sender,
  type Verdict,
} from "@/lib/schema";

const CHOICE_LABEL: Record<Choice, string> = {
  keep: "Biarkan",
  unsub: "Unsub",
  spam: "Spam",
};
const VERDICT_LABEL: Record<Verdict, string> = {
  hapus: "Aman dihapus.",
  cek: "Cek dulu.",
  simpan: "Simpan aja.",
};
const CHOICE_ORDER: Choice[] = ["keep", "unsub", "spam"];
const CHOICE_CHECKED: Record<Choice, string> = {
  keep: "has-checked:bg-ink has-checked:text-page",
  unsub: "has-checked:bg-accent has-checked:text-on-accent",
  spam: "has-checked:bg-danger has-checked:text-on-danger",
};

/** Semua pengirim satu per satu, lengkap dengan pilihan unsub dan spam. */
export function SenderList({
  senders,
  matches,
  choices,
  counts,
  trash,
  disabled,
  onChoose,
  onTrash,
}: {
  senders: Sender[];
  matches: (sender: Sender) => boolean;
  choices: Record<string, Choice>;
  counts: Record<Choice, number>;
  trash: ReadonlySet<string>;
  disabled: boolean;
  onChoose: (id: string, choice: Choice) => void;
  onTrash: (ids: string[], checked: boolean) => void;
}) {
  const [show, setShow] = useState<Choice | "trash" | "all">("all");
  const [category, setCategory] = useState("all");

  const sorted = useMemo(
    () => senders.toSorted((a, b) => threads(b) - threads(a)),
    [senders],
  );
  const largest = sorted[0] ? threads(sorted[0]) : 0;
  const visible = sorted.filter(
    (s) =>
      (show === "all" ||
        (show === "trash" ? trash.has(s.id) : choices[s.id] === show)) &&
      (category === "all" || s.category === category) &&
      matches(s),
  );
  const categories = CATEGORIES.filter((c) =>
    senders.some((s) => s.category === c),
  );

  return (
    <>
      <div className="flex flex-wrap items-center gap-3">
        <select
          value={category}
          onChange={(event) => setCategory(event.target.value)}
          aria-label="Kategori"
          className="min-h-11 rounded-lg border border-control bg-surface px-3 text-base"
        >
          <option value="all">Semua kategori</option>
          {categories.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
        <div role="group" aria-label="Tampilkan" className="flex flex-wrap gap-1">
          {(["all", ...CHOICE_ORDER, "trash"] as const).map((value) => (
            <button
              key={value}
              type="button"
              aria-pressed={show === value}
              onClick={() => setShow(value)}
              className="min-h-11 rounded-lg px-3 hover:bg-hover aria-pressed:bg-line aria-pressed:font-semibold"
            >
              {value === "all"
                ? "Semua"
                : value === "trash"
                  ? `Hapus ${trash.size}`
                  : `${CHOICE_LABEL[value]} ${counts[value]}`}
            </button>
          ))}
        </div>
      </div>

      {visible.length === 0 ? (
        <p className="mt-4 border-t border-line py-8 text-muted">
          {senders.length === 0
            ? "Scan nggak menemukan pengirim massal."
            : "Nggak ada pengirim yang cocok dengan filter ini."}
        </p>
      ) : (
        <ul className="mt-4 divide-y divide-line border-y border-line">
          {visible.map((sender) => (
            <SenderRow
              key={sender.id}
              sender={sender}
              largest={largest}
              choice={choices[sender.id]}
              trash={trash.has(sender.id)}
              disabled={disabled}
              onChoose={(choice) => onChoose(sender.id, choice)}
              onTrash={(checked) => onTrash([sender.id], checked)}
            />
          ))}
        </ul>
      )}
    </>
  );
}

function SenderRow({
  sender,
  largest,
  choice,
  trash,
  disabled,
  onChoose,
  onTrash,
}: {
  sender: Sender;
  largest: number;
  choice: Choice;
  trash: boolean;
  disabled: boolean;
  onChoose: (choice: Choice) => void;
  onTrash: (checked: boolean) => void;
}) {
  const suspicious = sender.recommendation === "spam";
  return (
    <li className="grid gap-x-6 gap-y-3 py-4 md:grid-cols-[minmax(0,1fr)_13rem_auto] md:items-center">
      <div className="min-w-0">
        <p className="flex flex-wrap items-baseline gap-x-2">
          <span className="font-semibold">{sender.name}</span>
          <span className="break-all text-sm text-muted">{sender.address}</span>
          {sender.range && (
            <span className="text-sm font-medium">
              {formatRange(sender.range)}
            </span>
          )}
        </p>
        <p className="truncate text-sm" title={sender.sampleSubject}>
          {sender.sampleSubject}
        </p>
        <p className="mt-1 text-sm text-muted">
          <span className="font-medium text-ink">
            {sender.verdict
              ? VERDICT_LABEL[sender.verdict]
              : `Saran: ${CHOICE_LABEL[sender.recommendation].toLowerCase()}.`}
          </span>{" "}
          {sender.reason}
        </p>
      </div>

      <div className="text-sm">
        <p>
          <span className="font-semibold">{formatThreads([sender])}</span> email
          total
        </p>
        <div className="mt-1.5 h-1.5" aria-hidden="true">
          <div
            className="h-full min-w-1 rounded-r bg-bar"
            style={{
              width: `${largest === 0 ? 0 : (threads(sender) / largest) * 100}%`,
            }}
          />
        </div>
        <p className="mt-1.5 text-muted">
          {sender.count90d === 0
            ? "Kosong dalam 90 hari"
            : `90 hari: ${formatNumber(sender.count90d)}, ${formatNumber(sender.unread90d)} belum dibaca`}
        </p>
        <p className="text-muted">Terakhir {formatDay(sender.lastAt)}</p>
      </div>

      <div>
        <fieldset
          disabled={disabled}
          className="flex w-fit rounded-lg border border-control p-0.5"
        >
          <legend className="sr-only">Keputusan untuk {sender.address}</legend>
          {CHOICE_ORDER.map((value) => {
            const blocked = value === "unsub" && suspicious;
            return (
              <label
                key={value}
                title={
                  blocked
                    ? "Pengirim ini mencurigakan, link-nya jangan diklik."
                    : undefined
                }
                className={`flex min-h-10 cursor-pointer items-center rounded-md px-3 text-sm has-checked:font-semibold has-disabled:cursor-not-allowed has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-accent ${CHOICE_CHECKED[value]} ${blocked ? "text-muted line-through" : ""}`}
              >
                <input
                  type="radio"
                  autoComplete="off"
                  name={`choice-${sender.id}`}
                  value={value}
                  checked={choice === value}
                  disabled={blocked}
                  onChange={() => onChoose(value)}
                  className="sr-only"
                />
                {CHOICE_LABEL[value]}
              </label>
            );
          })}
        </fieldset>
        <label
          className={`mt-1 flex min-h-10 w-fit items-center gap-2 text-sm ${choice === "spam" ? "cursor-not-allowed text-muted" : "cursor-pointer"}`}
          title={
            choice === "spam"
              ? "Email spam dibuang Gmail sendiri setelah 30 hari."
              : undefined
          }
        >
          <input
            type="checkbox"
            autoComplete="off"
            checked={trash}
            disabled={disabled || choice === "spam"}
            onChange={(event) => onTrash(event.target.checked)}
            className="size-4 shrink-0 accent-danger"
          />
          <span className={trash ? "font-semibold text-danger" : undefined}>
            Hapus semua emailnya
          </span>
        </label>
        {trash && sender.category === "transaksi" && (
          <p className="max-w-56 text-sm text-danger">
            Ini struk atau email bank. Yakin mau dihapus?
          </p>
        )}
      </div>
    </li>
  );
}
