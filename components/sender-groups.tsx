import { useState } from "react";
import {
  formatDay,
  formatNumber,
  formatRange,
  formatThreads,
} from "@/lib/format";
import { deleteBatches, gmailUrl, senderQuery } from "@/lib/gmail";
import {
  countSenders,
  groupSenders,
  nestSenders,
  SMALL_LABEL,
  topNames,
  type GroupBy,
  type SenderGroup,
} from "@/lib/groups";
import { isDone, isPicked, todo } from "@/lib/progress";
import type { Progress, ProgressPatch, Sender } from "@/lib/schema";

/** Di bawah ini, satu kelompok terlalu kecil buat dihapus sendiri-sendiri. */
const SMALL_GROUP = 300;

type Shared = {
  progress: Progress;
  year: number;
  showReason: boolean;
  disabled: boolean;
  onChange: (patch: ProgressPatch) => void;
};

/** Periode dari yang paling lama, isinya per jenis. Atau sebaliknya. */
export function SenderGroups({
  senders,
  by,
  searching,
  guided,
  ...shared
}: Shared & {
  senders: Sender[];
  by: GroupBy;
  /** Waktu mencari, semua kelompok langsung kebuka dan nggak digabung. */
  searching: boolean;
  /** Tandai kelompok berikutnya, dan gabungkan yang kecil-kecil. */
  guided: boolean;
}) {
  const { progress, year } = shared;
  const sections = nestSenders(
    senders,
    by,
    year,
    guided && !searching ? SMALL_GROUP : 0,
  );
  const next =
    guided && !searching
      ? sections
          .flatMap((s) => s.groups)
          .find((g) => todo(g.senders, progress).length > 0)
      : undefined;

  return (
    <div className="space-y-10">
      {sections.map((section) => {
        const left = todo(section.senders, progress);
        return (
          <section key={section.label} aria-label={section.label}>
            <div className="flex flex-wrap items-baseline justify-between gap-x-4">
              <h3 className="text-xl font-semibold">{section.label}</h3>
              <p className="text-muted">
                {left.length > 0 ? (
                  <>
                    <span className="font-semibold tabular-nums text-ink">
                      {formatThreads(left)}
                    </span>{" "}
                    thread mau dihapus
                  </>
                ) : guided ? (
                  "Beres"
                ) : (
                  "Belum ada yang dicentang"
                )}
              </p>
            </div>
            <ul className="mt-3 divide-y divide-line rounded-xl border border-line bg-surface">
              {section.groups.map((group) => (
                <Group
                  key={`${group.label}-${searching}`}
                  group={group}
                  title={`${group.label}, ${section.label}`}
                  open={searching}
                  isNext={group === next}
                  {...shared}
                />
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}

const button =
  "inline-flex min-h-11 items-center justify-center rounded-lg border px-4 text-sm font-semibold disabled:cursor-not-allowed disabled:border-line disabled:text-muted";
const strong = "border-accent bg-accent text-on-accent hover:opacity-90";
const plain = "border-control hover:bg-hover";

function Group({
  group,
  title,
  open,
  isNext,
  ...shared
}: Shared & {
  group: SenderGroup;
  title: string;
  open: boolean;
  isNext: boolean;
}) {
  const { progress, year, disabled, onChange } = shared;
  // Habis Gmail dibuka, tombol yang ditonjolkan ganti ke "Udah dihapus".
  const [opened, setOpened] = useState<string | null>(null);

  const left = todo(group.senders, progress);
  const done = group.senders.filter((s) => isDone(s, progress));
  const batches = deleteBatches(left);
  const batch = batches[0];
  const waiting = batch !== undefined && opened === batch.query;
  const finished = left.length === 0 && done.length > 0;

  const topics = groupSenders(group.senders, "topic", year);
  const names = topNames(group.senders, 4);
  const undo = () =>
    onChange({ field: "done", ids: done.map((s) => s.id), value: false });

  return (
    <li
      aria-current={isNext ? "step" : undefined}
      className="px-4 py-4 first:rounded-t-xl last:rounded-b-xl aria-[current=step]:ring-2 aria-[current=step]:ring-accent sm:px-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <div className="min-w-0 flex-1 basis-72">
          <h4
            className={
              finished ? "text-muted" : "text-lg font-semibold leading-snug"
            }
          >
            {finished && <Check />}
            {group.label}
            {!finished && (
              <span className="font-normal tabular-nums text-muted">
                {" "}
                {formatThreads(left.length > 0 ? left : group.senders)} thread
              </span>
            )}
          </h4>
          <p className="mt-0.5 text-sm leading-relaxed text-pretty text-muted">
            {finished ? (
              `${formatThreads(done)} thread udah dihapus`
            ) : group.label === SMALL_LABEL ? (
              topics.map((t) => t.label).join(", ")
            ) : (
              <>
                {names.length > 3 && "Paling banyak "}
                {names.slice(0, 3).join(", ")}
              </>
            )}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {batch && (
            <>
              {batches.length > 1 && (
                <span className="text-sm text-muted">
                  {batches.length} kali lagi
                </span>
              )}
              <a
                href={gmailUrl(batch.query)}
                target="_blank"
                rel="noreferrer"
                aria-label={`Buka di Gmail: ${title}`}
                onClick={() => setOpened(batch.query)}
                onAuxClick={() => setOpened(batch.query)}
                className={`${button} ${isNext && !waiting ? strong : plain}`}
              >
                Buka di Gmail
              </a>
              <button
                type="button"
                aria-label={`Udah dihapus: ${title}`}
                disabled={disabled}
                onClick={() =>
                  onChange({
                    field: "done",
                    ids: batch.senders.map((s) => s.id),
                    value: true,
                  })
                }
                className={`${button} ${waiting ? strong : plain}`}
              >
                Udah dihapus
              </button>
            </>
          )}
          {!batch && !finished && (
            <span className="text-sm text-muted">
              Centang dulu yang mau dihapus
            </span>
          )}
          {done.length > 0 && (
            <button
              type="button"
              aria-label={`Batalin tanda udah dihapus: ${title}`}
              disabled={disabled}
              onClick={undo}
              className="min-h-11 px-2 text-sm font-medium text-accent underline underline-offset-4 disabled:text-muted"
            >
              Batalin
            </button>
          )}
        </div>
      </div>

      {/* Yang sudah beres cukup satu baris, biar kelompok berikutnya dekat. */}
      <details open={open} hidden={finished} className="group mt-1">
        <summary className="flex min-h-11 w-fit cursor-pointer list-none items-center gap-2 text-sm font-medium [&::-webkit-details-marker]:hidden">
          <Chevron />
          Pilih dari {formatNumber(countSenders(group.senders))} pengirim
        </summary>
        <div className="space-y-6 pt-1 pb-2">
          {topics.map((topic) => (
            <div key={topic.label}>
              <PickAll
                label={
                  topics.length > 1 ? topic.label : "Semua di kelompok ini"
                }
                senders={topic.senders}
                {...shared}
              />
              <ul className="divide-y divide-line border-t border-line">
                {topic.senders.map((sender) => (
                  <Row key={sender.id} sender={sender} {...shared} />
                ))}
              </ul>
            </div>
          ))}
        </div>
      </details>
    </li>
  );
}

function PickAll({
  label,
  senders,
  progress,
  disabled,
  onChange,
}: Shared & { label: string; senders: Sender[] }) {
  const open = senders.filter((s) => !isDone(s, progress));
  const picked = open.filter((s) => isPicked(s, progress)).length;
  return (
    <label className="flex min-h-11 w-fit cursor-pointer items-center gap-3 font-semibold has-disabled:cursor-not-allowed">
      <input
        type="checkbox"
        autoComplete="off"
        ref={(input) => {
          if (input) input.indeterminate = picked > 0 && picked < open.length;
        }}
        checked={open.length > 0 && picked === open.length}
        disabled={disabled || open.length === 0}
        onChange={() =>
          onChange({
            field: "picked",
            ids: open.map((s) => s.id),
            value: picked < open.length,
          })
        }
        className="size-5 shrink-0 accent-danger"
      />
      {label}
    </label>
  );
}

function Row({
  sender,
  progress,
  showReason,
  disabled,
  onChange,
}: Shared & { sender: Sender }) {
  const done = isDone(sender, progress);
  return (
    <li>
      <label className="flex cursor-pointer gap-3 pt-3.5 has-disabled:cursor-not-allowed">
        <input
          type="checkbox"
          autoComplete="off"
          aria-label={`Hapus email dari ${sender.address}${sender.range ? `, ${formatRange(sender.range)}` : ""}`}
          checked={isPicked(sender, progress)}
          disabled={disabled || done}
          onChange={(event) =>
            onChange({
              field: "picked",
              ids: [sender.id],
              value: event.target.checked,
            })
          }
          className="mt-0.5 size-5 shrink-0 accent-danger"
        />
        <span className="min-w-0 flex-1">
          <span className="block font-medium leading-snug">{sender.name}</span>
          <span className="block break-all text-sm text-muted">
            {sender.address}
          </span>
          {(showReason || !sender.sampleSubject) && (
            <span className="mt-1.5 block">{sender.reason}</span>
          )}
          {sender.sampleSubject && (
            <span
              className="mt-1 line-clamp-2 text-sm text-muted"
              title={sender.sampleSubject}
            >
              Contoh: {sender.sampleSubject}
            </span>
          )}
        </span>
        <span className="shrink-0 text-right">
          <span className="block font-semibold tabular-nums leading-snug">
            {formatThreads([sender])}
          </span>
          <span className="block text-sm text-muted">
            {done ? (
              "Udah dihapus"
            ) : sender.range?.before ? (
              formatRange(sender.range)
            ) : (
              <>
                <span className="sr-only">terakhir </span>
                {formatDay(sender.lastAt)}
              </>
            )}
          </span>
        </span>
      </label>
      <a
        href={gmailUrl(senderQuery(sender))}
        target="_blank"
        rel="noreferrer"
        className="ml-8 inline-flex min-h-11 items-center text-sm font-medium text-accent underline underline-offset-4"
      >
        Lihat emailnya
      </a>
    </li>
  );
}

function Check() {
  return (
    <svg
      viewBox="0 0 16 16"
      aria-hidden="true"
      className="mr-2 inline size-4 text-good"
    >
      <path
        d="m3 8.5 3.5 3.5L13 4.5"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function Chevron() {
  return (
    <svg
      viewBox="0 0 16 16"
      aria-hidden="true"
      className="size-4 shrink-0 text-muted transition-transform group-open:rotate-90 motion-reduce:transition-none"
    >
      <path
        d="m6 3 5 5-5 5"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
