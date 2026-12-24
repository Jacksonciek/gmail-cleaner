"use client";

import { useMemo, useState, useSyncExternalStore, useTransition } from "react";
import { saveDecisions } from "@/app/actions";
import { formatDay, formatNumber } from "@/lib/format";
import {
  CATEGORIES,
  type Choice,
  type Decisions,
  type Scan,
  type Sender,
} from "@/lib/schema";

type Draft = Pick<
  Decisions,
  "senders" | "trash" | "archiveOld" | "applyLabels" | "markRead"
>;

const CHOICE_LABEL: Record<Choice, string> = {
  keep: "Biarkan",
  unsub: "Unsub",
  spam: "Spam",
};
const CHOICE_ORDER: Choice[] = ["keep", "unsub", "spam"];
const CHOICE_CHECKED: Record<Choice, string> = {
  keep: "has-checked:bg-ink has-checked:text-page",
  unsub: "has-checked:bg-accent has-checked:text-on-accent",
  spam: "has-checked:bg-danger has-checked:text-on-danger",
};

function recommended(scan: Scan): Draft {
  return {
    senders: Object.fromEntries(
      scan.senders.map((s) => [s.id, s.recommendation]),
    ),
    // Saran hapus cuma ditampilkan. Yang mencentang harus user sendiri.
    trash: [],
    archiveOld: true,
    applyLabels: scan.labels.length > 0,
    markRead: false,
  };
}

function sameDraft(a: Draft, b: Draft): boolean {
  return (
    a.archiveOld === b.archiveOld &&
    a.applyLabels === b.applyLabels &&
    a.markRead === b.markRead &&
    a.trash.length === b.trash.length &&
    a.trash.every((id) => b.trash.includes(id)) &&
    Object.keys(a.senders).every((id) => a.senders[id] === b.senders[id])
  );
}

/** Total sepanjang waktu, atau minimal yang 90 hari kalau belum dihitung. */
function total(sender: Sender): number {
  return sender.countAll ?? sender.count90d;
}

function formatTotal(senders: Sender[]): string {
  const sum = senders.reduce((acc, s) => acc + total(s), 0);
  const exact = senders.every((s) => s.countAll !== null);
  return `${formatNumber(sum)}${exact ? "" : "+"}`;
}

const subscribeNever = () => () => {};

/**
 * false sampai React siap menangani klik. Klik sebelum itu cuma mengubah
 * tampilan radio tanpa mengubah state, jadi yang terlihat bisa beda dari yang
 * disimpan.
 */
function useReady(): boolean {
  return useSyncExternalStore(
    subscribeNever,
    () => true,
    () => false,
  );
}

export function Review({
  scan,
  decisions,
  isSample,
  locked,
}: {
  scan: Scan;
  decisions: Decisions | null;
  isSample: boolean;
  locked: boolean;
}) {
  const [draft, setDraft] = useState<Draft>(
    () => decisions ?? recommended(scan),
  );
  const [error, setError] = useState<string | null>(null);
  const [saving, startSaving] = useTransition();
  const [query, setQuery] = useState("");
  const [show, setShow] = useState<Choice | "suggested" | "trash" | "all">(
    "all",
  );
  const [category, setCategory] = useState("all");

  const frozen = !useReady() || locked;
  const saved = decisions !== null && sameDraft(draft, decisions);

  const counts = useMemo(() => {
    const result: Record<Choice, number> = { keep: 0, unsub: 0, spam: 0 };
    for (const choice of Object.values(draft.senders)) result[choice] += 1;
    return result;
  }, [draft.senders]);

  const sorted = useMemo(
    () => scan.senders.toSorted((a, b) => total(b) - total(a)),
    [scan.senders],
  );
  const largest = sorted[0] ? total(sorted[0]) : 0;
  const trash = new Set(draft.trash);
  const trashed = scan.senders.filter((s) => trash.has(s.id));
  const unsubIds = scan.senders
    .filter((s) => draft.senders[s.id] === "unsub")
    .map((s) => s.id);
  const suggested = scan.senders.filter((s) => s.suggestTrash);
  // Yang ditandai spam nggak bisa dihapus sekalian.
  const suggestedIds = suggested
    .filter((s) => draft.senders[s.id] !== "spam")
    .map((s) => s.id);
  const needle = query.trim().toLowerCase();
  const visible = sorted.filter(
    (s) =>
      (show === "all" ||
        (show === "trash"
          ? trash.has(s.id)
          : show === "suggested"
            ? s.suggestTrash
            : draft.senders[s.id] === show)) &&
      (category === "all" || s.category === category) &&
      (needle === "" ||
        `${s.name} ${s.address} ${s.sampleSubject}`
          .toLowerCase()
          .includes(needle)),
  );
  const categories = CATEGORIES.filter((c) =>
    scan.senders.some((s) => s.category === c),
  );

  function update(patch: Partial<Draft>) {
    setError(null);
    setDraft((current) => ({ ...current, ...patch }));
  }

  function choose(id: string, choice: Choice) {
    update({
      senders: { ...draft.senders, [id]: choice },
      // Spam sudah dibuang Gmail sendiri setelah 30 hari.
      trash:
        choice === "spam" ? draft.trash.filter((t) => t !== id) : draft.trash,
    });
  }

  function setTrash(id: string, checked: boolean) {
    update({
      trash: checked
        ? [...draft.trash, id]
        : draft.trash.filter((t) => t !== id),
    });
  }

  function save() {
    startSaving(async () => {
      try {
        const result = await saveDecisions({
          scanId: scan.scanId,
          senders: draft.senders,
          trash: draft.trash,
          archiveOld: draft.archiveOld,
          applyLabels: draft.applyLabels,
          markRead: draft.markRead,
        });
        setError(result.ok ? null : result.message);
      } catch {
        setError("Gagal menyimpan. Cek apakah server dashboard masih jalan.");
      }
    });
  }

  return (
    <>
      <section aria-labelledby="senders">
        <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-2">
          <h2 id="senders" className="text-xl font-semibold">
            Pengirim massal
          </h2>
          {!locked && (
            <div className="flex flex-wrap gap-x-5 text-sm">
              {suggested.length > 0 && (
                <button
                  type="button"
                  onClick={() =>
                    update({
                      trash: [...new Set([...draft.trash, ...suggestedIds])],
                    })
                  }
                  disabled={frozen || suggestedIds.every((id) => trash.has(id))}
                  className="min-h-9 underline underline-offset-4 disabled:text-muted disabled:no-underline"
                >
                  Centang semua saran hapus
                </button>
              )}
              <button
                type="button"
                onClick={() =>
                  update({ trash: [...new Set([...draft.trash, ...unsubIds])] })
                }
                disabled={frozen || unsubIds.every((id) => trash.has(id))}
                className="min-h-9 underline underline-offset-4 disabled:text-muted disabled:no-underline"
              >
                Centang hapus semua yang Unsub
              </button>
              <button
                type="button"
                onClick={() => {
                  setError(null);
                  setDraft(recommended(scan));
                }}
                disabled={frozen}
                className="min-h-9 underline underline-offset-4"
              >
                Balikin ke rekomendasi
              </button>
            </div>
          )}
        </div>
        {!locked && (
          <p className="mt-1 max-w-prose text-sm text-muted">
            Hapus artinya semua email dari alamat itu pindah ke Trash, termasuk
            yang sudah diarsip. Bisa dibalikin selama 30 hari. Yang berbintang
            dan yang pernah lu balas nggak ikut.
          </p>
        )}
        {locked && (
          <p className="mt-1 text-sm text-muted">
            Dikunci, karena Claude sudah mulai mengerjakannya.
          </p>
        )}

        <div className="mt-4 flex flex-wrap items-center gap-3">
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Cari nama, alamat, atau subjek"
            aria-label="Cari pengirim"
            className="min-h-11 w-full rounded-lg border border-control bg-surface px-3 text-base placeholder:text-muted sm:w-72 sm:text-sm"
          />
          <select
            value={category}
            onChange={(event) => setCategory(event.target.value)}
            aria-label="Kategori"
            className="min-h-11 rounded-lg border border-control bg-surface px-3 text-base sm:text-sm"
          >
            <option value="all">Semua kategori</option>
            {categories.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
          <div
            role="group"
            aria-label="Tampilkan"
            className="flex flex-wrap gap-1"
          >
            {(
              [
                "all",
                ...CHOICE_ORDER,
                ...(suggested.length > 0 ? (["suggested"] as const) : []),
                "trash",
              ] as const
            ).map((value) => (
              <button
                key={value}
                type="button"
                aria-pressed={show === value}
                onClick={() => setShow(value)}
                className="min-h-11 rounded-lg px-3 text-sm hover:bg-line aria-pressed:bg-line aria-pressed:font-semibold"
              >
                {value === "all"
                  ? `Semua ${scan.senders.length}`
                  : value === "trash"
                    ? `Hapus ${trashed.length}`
                    : value === "suggested"
                      ? `Saran hapus ${suggested.length}`
                      : `${CHOICE_LABEL[value]} ${counts[value]}`}
              </button>
            ))}
          </div>
        </div>

        {visible.length === 0 ? (
          <p className="mt-6 border-t border-line py-8 text-muted">
            {scan.senders.length === 0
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
                choice={draft.senders[sender.id]}
                trash={trash.has(sender.id)}
                disabled={frozen}
                onChoose={(choice) => choose(sender.id, choice)}
                onTrash={(checked) => setTrash(sender.id, checked)}
              />
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="bulk">
        <h2 id="bulk" className="text-xl font-semibold">
          Sisanya
        </h2>
        <div className="mt-4 divide-y divide-line border-y border-line">
          <Toggle
            checked={draft.archiveOld}
            disabled={frozen}
            onChange={(archiveOld) => update({ archiveOld })}
            title={`Arsipkan email sebelum ${formatDay(scan.cutoffDate)}`}
          >
            {scan.inbox.toArchive !== null &&
              `${formatNumber(scan.inbox.toArchive)} thread. `}
            Nggak dihapus, tetap bisa dicari. Yang berbintang dan yang masih ada
            balasan baru tetap di inbox.
          </Toggle>
          {scan.labels.length > 0 && (
            <Toggle
              checked={draft.applyLabels}
              disabled={frozen}
              onChange={(applyLabels) => update({ applyLabels })}
              title="Pasang label ke email 90 hari terakhir"
            >
              {scan.labels
                .map((label) =>
                  label.count === null
                    ? label.name
                    : `${label.name} (${formatNumber(label.count)})`,
                )
                .join(", ")}
            </Toggle>
          )}
          <Toggle
            checked={draft.markRead}
            disabled={frozen}
            onChange={(markRead) => update({ markRead })}
            title="Tandai semua email sudah dibaca"
          >
            Nggak bisa dibatalkan. Habis ini nggak ketahuan lagi mana yang belum
            pernah lu baca.
          </Toggle>
        </div>
      </section>

      {!locked && (
        <div className="sticky bottom-0 -mx-4 border-t border-line bg-surface px-4 py-3 sm:-mx-6 sm:px-6">
          <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
            <p aria-live="polite" className="min-w-0 flex-1 basis-60 text-sm">
              {error ? (
                <span className="font-medium text-danger">{error}</span>
              ) : isSample ? (
                "Coba-coba aja dulu. Data contoh nggak bisa disimpan."
              ) : saved ? (
                <>
                  Tersimpan. Balik ke session Claude, ketik{" "}
                  <strong className="font-semibold">gas</strong>.
                </>
              ) : (
                <>
                  {counts.unsub} unsubscribe, {counts.spam} spam, {counts.keep}{" "}
                  dibiarkan.{" "}
                  {trashed.length > 0 && (
                    <strong className="font-semibold text-danger">
                      Hapus {formatTotal(trashed)} email dari {trashed.length}{" "}
                      pengirim.{" "}
                    </strong>
                  )}
                  Belum disimpan.
                </>
              )}
            </p>
            <button
              type="button"
              onClick={save}
              disabled={frozen || isSample || saving || saved}
              className="min-h-11 rounded-lg bg-accent px-5 text-sm font-semibold text-on-accent hover:opacity-90 disabled:cursor-not-allowed disabled:bg-line disabled:text-muted disabled:opacity-100"
            >
              {saving ? "Menyimpan…" : "Simpan keputusan"}
            </button>
          </div>
        </div>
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
        </p>
        <p className="truncate text-sm" title={sender.sampleSubject}>
          {sender.sampleSubject}
        </p>
        <p className="mt-1 text-sm text-muted">
          <span className="font-medium text-ink">
            Saran: {CHOICE_LABEL[sender.recommendation].toLowerCase()}.
          </span>{" "}
          {sender.reason}
          {sender.suggestTrash && (
            <span className="font-medium text-ink">
              {" "}
              Menurut Claude boleh dihapus.
            </span>
          )}
        </p>
      </div>

      <div className="text-sm">
        <p>
          <span className="font-semibold">{formatTotal([sender])}</span> email
          total
        </p>
        <div className="mt-1.5 h-1.5" aria-hidden="true">
          <div
            className="h-full min-w-1 rounded-r bg-bar"
            style={{
              width: `${largest === 0 ? 0 : (total(sender) / largest) * 100}%`,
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

function Toggle({
  checked,
  disabled,
  onChange,
  title,
  children,
}: {
  checked: boolean;
  disabled: boolean;
  onChange: (checked: boolean) => void;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <label className="flex cursor-pointer gap-3 py-4 has-disabled:cursor-not-allowed">
      <input
        type="checkbox"
        autoComplete="off"
        checked={checked}
        disabled={disabled}
        onChange={(event) => onChange(event.target.checked)}
        className="mt-1 size-4 shrink-0 accent-accent"
      />
      <span>
        <span className="block font-medium">{title}</span>
        <span className="block max-w-prose text-sm text-muted">{children}</span>
      </span>
    </label>
  );
}
