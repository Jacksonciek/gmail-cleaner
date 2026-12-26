"use client";

import {
  useMemo,
  useOptimistic,
  useState,
  useSyncExternalStore,
  useTransition,
} from "react";
import { saveDecisions, saveProgress } from "@/app/actions";
import { SenderGroups } from "@/components/sender-groups";
import { SenderList } from "@/components/sender-list";
import { formatDay, formatNumber, formatThreads } from "@/lib/format";
import {
  countSenders,
  splitByVerdict,
  sumThreads,
  type GroupBy,
} from "@/lib/groups";
import { applyPatch, isDone, isPicked, todo } from "@/lib/progress";
import {
  VERDICTS,
  type Choice,
  type Decisions,
  type Progress,
  type ProgressPatch,
  type Scan,
  type Sender,
  type Verdict,
} from "@/lib/schema";

type Draft = Pick<
  Decisions,
  "senders" | "trash" | "archiveOld" | "applyLabels" | "markRead"
>;

const BUCKETS: Record<Verdict, { title: string; description: string }> = {
  hapus: {
    title: "Aman dihapus",
    description:
      "Promo, notifikasi, dan kode lama yang menurut Claude udah nggak ada gunanya.",
  },
  cek: {
    title: "Cek dulu",
    description:
      "Isinya campur atau masih baru, jadi mungkin masih kepakai. Centang yang mau dihapus, alasannya ada di tiap pengirim.",
  },
  simpan: {
    title: "Simpan aja",
    description:
      "Laporan bank, investasi, tagihan, lamaran kerja, dan dokumen. Sebaiknya jangan dihapus.",
  },
};
const GROUP_LABEL: Record<GroupBy, string> = {
  period: "Dari yang terlama",
  topic: "Per jenis",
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

/** Centangan dari scan sebelumnya ikut kebawa, tapi baru jadi kalau disimpan. */
function startDraft(scan: Scan, previous: Decisions | null): Draft {
  const draft = recommended(scan);
  if (!previous) return draft;
  const known = new Set(scan.senders.map((s) => s.id));
  return {
    ...draft,
    trash: previous.trash.filter((id) => known.has(id)),
    archiveOld: previous.archiveOld,
    applyLabels: previous.applyLabels && scan.labels.length > 0,
    markRead: previous.markRead,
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
  previous,
  progress: savedProgress,
  isSample,
  locked,
}: {
  scan: Scan;
  decisions: Decisions | null;
  previous: Decisions | null;
  progress: Progress;
  isSample: boolean;
  locked: boolean;
}) {
  const [draft, setDraft] = useState<Draft>(
    () => decisions ?? startDraft(scan, previous),
  );
  // Dihitung sekali di awal, supaya angkanya nggak ikut berubah waktu dicentang.
  const [carried] = useState(() => (decisions ? 0 : draft.trash.length));
  const [error, setError] = useState<string | null>(null);
  const [saving, startSaving] = useTransition();
  const [progress, showPatch] = useOptimistic(savedProgress, applyPatch);
  const [progressError, setProgressError] = useState<string | null>(null);
  const [, startProgress] = useTransition();
  const [query, setQuery] = useState("");
  const [by, setBy] = useState<GroupBy>("period");
  const [picked, setPicked] = useState<Verdict | "all" | null>(null);

  const ready = useReady();
  const frozen = !ready || locked;
  const saved = decisions !== null && sameDraft(draft, decisions);

  const counts = useMemo(() => {
    const result: Record<Choice, number> = { keep: 0, unsub: 0, spam: 0 };
    for (const choice of Object.values(draft.senders)) result[choice] += 1;
    return result;
  }, [draft.senders]);

  const buckets = useMemo(() => splitByVerdict(scan.senders), [scan.senders]);
  const filled = VERDICTS.filter((v) => buckets[v].length > 0);
  /** Yang sudah dihapus user nggak dihitung lagi. */
  const left = useMemo(() => {
    const open = (list: Sender[]) => list.filter((s) => !isDone(s, progress));
    return {
      hapus: open(buckets.hapus),
      cek: open(buckets.cek),
      simpan: open(buckets.simpan),
    };
  }, [buckets, progress]);
  const view =
    picked === "all" || (picked && filled.includes(picked))
      ? picked
      : (filled[0] ?? "all");

  const trash = new Set(draft.trash);
  const trashed = scan.senders.filter((s) => trash.has(s.id));
  const unsubIds = scan.senders
    .filter((s) => draft.senders[s.id] === "unsub")
    .map((s) => s.id);
  const safeIds = todo(buckets.hapus, progress)
    .filter((s) => draft.senders[s.id] !== "spam")
    .map((s) => s.id);

  const needle = query.trim().toLowerCase();
  const matches = (s: Sender) =>
    needle === "" ||
    `${s.name} ${s.address} ${s.sampleSubject}`.toLowerCase().includes(needle);
  const shown = view === "all" ? [] : buckets[view].filter(matches);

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

  function setTrash(ids: string[], checked: boolean) {
    update({
      trash: checked
        ? [...new Set([...draft.trash, ...ids])]
        : draft.trash.filter((id) => !ids.includes(id)),
    });
  }

  function patchProgress(patch: ProgressPatch) {
    startProgress(async () => {
      showPatch(patch);
      try {
        const result = await saveProgress(patch);
        setProgressError(result.ok ? null : result.message);
      } catch {
        setProgressError(
          "Gagal menyimpan. Cek apakah server dashboard masih jalan.",
        );
      }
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

  const linkButton =
    "min-h-11 font-medium text-accent underline underline-offset-4 disabled:text-muted disabled:no-underline";

  return (
    <>
      <section aria-labelledby="senders">
        <h2 id="senders" className="text-2xl font-semibold text-balance">
          Pilih yang mau dihapus
        </h2>
        <ol className="mt-4 grid gap-x-8 gap-y-4 md:grid-cols-3">
          <Step n={1} title="Klik Buka di Gmail">
            Yang kebuka cuma email dari pengirim yang dicentang.
          </Step>
          <Step n={2} title="Hapus semuanya di Gmail">
            Centang kotak paling atas, klik Select all conversations that match
            this search, lalu klik ikon tempat sampah.
          </Step>
          <Step n={3} title="Balik ke sini, klik Udah dihapus">
            Emailnya ada di Trash dan masih bisa dibalikin selama 30 hari.
          </Step>
        </ol>

        <div
          role="group"
          aria-label="Bagian"
          className="mt-8 grid grid-cols-2 gap-3 lg:grid-flow-col lg:auto-cols-fr lg:grid-cols-none"
        >
          {filled.map((bucket) => (
            <BucketButton
              key={bucket}
              title={BUCKETS[bucket].title}
              value={formatThreads(left[bucket])}
              unit="thread"
              note={`${formatNumber(countSenders(left[bucket]))} pengirim`}
              pressed={view === bucket}
              onClick={() => setPicked(bucket)}
            />
          ))}
          <BucketButton
            title="Semua pengirim"
            value={formatNumber(countSenders(scan.senders))}
            unit="pengirim"
            note="Buat ngatur lewat Claude"
            pressed={view === "all"}
            onClick={() => setPicked("all")}
          />
        </div>

        <div className="mt-8 flex flex-wrap items-center gap-3">
          {view !== "all" && (
            <div
              role="group"
              aria-label="Kelompokkan menurut"
              className="flex rounded-lg border border-control p-0.5"
            >
              {(["period", "topic"] as const).map((value) => (
                <button
                  key={value}
                  type="button"
                  aria-pressed={by === value}
                  onClick={() => setBy(value)}
                  className="min-h-10 rounded-md px-4 aria-pressed:bg-ink aria-pressed:font-semibold aria-pressed:text-page"
                >
                  {GROUP_LABEL[value]}
                </button>
              ))}
            </div>
          )}
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Cari nama, alamat, atau subjek"
            aria-label="Cari pengirim"
            className="min-h-11 min-w-0 flex-1 basis-56 rounded-lg border border-control bg-surface px-3 text-base placeholder:text-muted"
          />
        </div>

        {view === "all" ? (
          <div className="mt-4">
            <p className="max-w-prose leading-relaxed text-pretty text-muted">
              {locked
                ? "Pilihannya lagi dikunci karena Claude udah mulai ngerjain. Di sini cuma buat dibaca."
                : "Pakai bagian ini kalau mau Claude yang ngerjain: centang, simpan di bawah, lalu balik ke session Claude. Yang berbintang dan yang pernah lu balas nggak ikut kehapus."}
            </p>
            {carried > 0 && !decisions && (
              <p className="mt-4 max-w-prose rounded-lg bg-notice px-4 py-3 text-sm">
                {formatNumber(carried)} centangan lu dari scan sebelumnya masih
                kebawa, tapi belum disimpan.
              </p>
            )}
            {!locked && (
              <div className="mb-2 flex flex-wrap gap-x-6">
                {unsubIds.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setTrash(unsubIds, true)}
                    disabled={frozen || unsubIds.every((id) => trash.has(id))}
                    className={linkButton}
                  >
                    Centang hapus semua yang Unsub
                  </button>
                )}
                {safeIds.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setTrash(safeIds, true)}
                    disabled={frozen || safeIds.every((id) => trash.has(id))}
                    className={linkButton}
                  >
                    Centang semua yang aman dihapus
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setError(null);
                    setDraft(recommended(scan));
                  }}
                  disabled={frozen}
                  className={linkButton}
                >
                  Balikin ke rekomendasi
                </button>
              </div>
            )}
            <SenderList
              senders={scan.senders}
              matches={matches}
              choices={draft.senders}
              counts={counts}
              trash={trash}
              disabled={frozen}
              onChoose={choose}
              onTrash={setTrash}
            />
          </div>
        ) : (
          <div className="mt-5">
            {view !== "hapus" && (
              <p className="max-w-prose leading-relaxed text-pretty">
                {BUCKETS[view].description}
              </p>
            )}
            {view === "hapus" && (
              <Meter senders={buckets.hapus} progress={progress} />
            )}
            {progressError && (
              <p role="alert" className="mt-4 font-medium text-danger">
                {progressError}
              </p>
            )}
            <div className="mt-6">
              {shown.length === 0 ? (
                <p className="border-t border-line py-8 text-muted">
                  Nggak ada pengirim yang cocok di bagian ini.
                </p>
              ) : (
                <SenderGroups
                  key={view}
                  senders={shown}
                  by={by}
                  year={Number(scan.scannedAt.slice(0, 4))}
                  searching={needle !== ""}
                  guided={view === "hapus"}
                  showReason={view !== "hapus"}
                  progress={progress}
                  disabled={!ready}
                  onChange={patchProgress}
                />
              )}
            </div>
            <p className="mt-6 max-w-prose text-sm leading-relaxed text-pretty text-muted">
              Periodenya dilihat dari kapan pengirim terakhir ngirim email.
              Pengirim yang paling rame dipecah per periode.
              {buckets[view].some((s) => s.countEstimate !== undefined) &&
                " Tanda ± artinya angkanya perkiraan."}
            </p>
          </div>
        )}
      </section>

      {view === "all" &&
        (!locked ||
          draft.archiveOld ||
          draft.applyLabels ||
          draft.markRead) && (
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
      )}

      {view === "all" && !locked && (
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
                  {counts.unsub > 0 && `${counts.unsub} unsubscribe. `}
                  {counts.spam > 0 && `${counts.spam} spam. `}
                  {trashed.length === 0 ? (
                    "Belum ada yang dicentang hapus. "
                  ) : (
                    <strong className="font-semibold text-danger">
                      Hapus {formatThreads(trashed)} thread dari{" "}
                      {formatNumber(countSenders(trashed))} pengirim.{" "}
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

function Step({
  n,
  title,
  children,
}: {
  n: number;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <li className="flex gap-3">
      <span
        aria-hidden="true"
        className="grid size-7 shrink-0 place-items-center rounded-full bg-ink text-sm font-semibold text-page"
      >
        {n}
      </span>
      <div className="min-w-0">
        <p className="font-semibold leading-7">{title}</p>
        <p className="text-sm leading-relaxed text-pretty text-muted">
          {children}
        </p>
      </div>
    </li>
  );
}

function Meter({
  senders,
  progress,
}: {
  senders: Sender[];
  progress: Progress;
}) {
  const done = senders.filter((s) => isDone(s, progress));
  const goal = senders.filter(
    (s) => isDone(s, progress) || isPicked(s, progress),
  );
  const share = goal.length === 0 ? 0 : sumThreads(done) / sumThreads(goal);
  return (
    <div>
      <p aria-live="polite">
        <strong className="font-semibold">
          {done.length === 0
            ? "Belum ada yang ditandai dihapus"
            : `${formatThreads(done)} thread udah dihapus`}
        </strong>
        <span className="text-muted"> dari {formatThreads(goal)}</span>
      </p>
      <div
        className="mt-2 h-2 overflow-hidden rounded-full bg-track"
        aria-hidden="true"
      >
        <div
          className="h-full rounded-full bg-good"
          style={{ width: `${share * 100}%` }}
        />
      </div>
    </div>
  );
}

function BucketButton({
  title,
  value,
  unit,
  note,
  pressed,
  onClick,
}: {
  title: string;
  value: string;
  unit: string;
  note: string;
  pressed: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      onClick={onClick}
      className="rounded-xl border border-line bg-surface px-4 py-3.5 text-left hover:bg-hover aria-pressed:border-accent aria-pressed:ring-1 aria-pressed:ring-accent"
    >
      <span className="block font-medium">{title}</span>
      <span className="mt-1 block text-2xl font-semibold leading-tight tabular-nums">
        {value}{" "}
        <span className="text-base font-normal text-muted">{unit}</span>
      </span>
      <span className="mt-0.5 block text-sm text-muted">{note}</span>
    </button>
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
