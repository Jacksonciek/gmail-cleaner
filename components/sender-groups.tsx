import {
  formatDay,
  formatNumber,
  formatRange,
  formatThreads,
} from "@/lib/format";
import { gmailQueries, gmailUrl } from "@/lib/gmail";
import {
  countSenders,
  nestSenders,
  sumThreads,
  topNames,
  type GroupBy,
  type SenderGroup,
} from "@/lib/groups";
import type { Sender } from "@/lib/schema";

/** null kalau pilihan lagi dikunci, jadi cuma buat dibaca. */
export type TrashControl = {
  checked: ReadonlySet<string>;
  /** Pengirim spam nggak bisa dihapus sekalian. */
  blocked: (id: string) => boolean;
  disabled: boolean;
  onChange: (ids: string[], checked: boolean) => void;
} | null;

/** Periode dari yang paling lama, isinya per jenis. Atau sebaliknya. */
export function SenderGroups({
  senders,
  by,
  year,
  searching,
  showReason,
  control,
}: {
  senders: Sender[];
  by: GroupBy;
  year: number;
  /** Waktu mencari, semua kelompok langsung kebuka. */
  searching: boolean;
  showReason: boolean;
  control: TrashControl;
}) {
  const sections = nestSenders(senders, by, year);
  const largest = Math.max(
    1,
    ...sections.flatMap((s) => s.groups.map((g) => sumThreads(g.senders))),
  );

  return (
    <div className="space-y-10">
      {sections.map((section) => (
        <section key={section.label} aria-label={section.label}>
          <div className="flex flex-wrap items-baseline justify-between gap-x-4">
            <h3 className="text-xl font-semibold">{section.label}</h3>
            <p className="text-muted">
              <span className="font-semibold tabular-nums text-ink">
                {formatThreads(section.senders)}
              </span>{" "}
              thread, {formatNumber(countSenders(section.senders))} pengirim
            </p>
          </div>
          <ul className="mt-3 divide-y divide-line rounded-xl border border-line bg-surface">
            {section.groups.map((group) => (
              <Group
                key={`${group.label}-${searching}`}
                group={group}
                title={`${group.label}, ${section.label}`}
                largest={largest}
                open={searching}
                showReason={showReason}
                control={control}
              />
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

function Group({
  group,
  title,
  largest,
  open,
  showReason,
  control,
}: {
  group: SenderGroup;
  title: string;
  largest: number;
  open: boolean;
  showReason: boolean;
  control: TrashControl;
}) {
  const names = topNames(group.senders, 4);
  const ids = group.senders
    .map((s) => s.id)
    .filter((id) => !control?.blocked(id));
  const checked = ids.filter((id) => control?.checked.has(id)).length;
  const queries = gmailQueries(group.senders);

  return (
    <li className="flex">
      {control && (
        <label className="flex cursor-pointer items-start pt-5 pr-1 pl-4 has-disabled:cursor-not-allowed sm:pl-5">
          <input
            type="checkbox"
            autoComplete="off"
            aria-label={`Centang semua di ${title}`}
            ref={(input) => {
              if (input) {
                input.indeterminate = checked > 0 && checked < ids.length;
              }
            }}
            checked={ids.length > 0 && checked === ids.length}
            disabled={control.disabled || ids.length === 0}
            onChange={() => control.onChange(ids, checked < ids.length)}
            className="size-5 accent-danger"
          />
        </label>
      )}
      <details open={open} className="group min-w-0 flex-1">
        <summary className="cursor-pointer list-none rounded-xl px-3 py-4 hover:bg-hover sm:pr-5 [&::-webkit-details-marker]:hidden">
          <span className="flex items-baseline justify-between gap-4">
            <span className="flex min-w-0 items-center gap-2">
              <Chevron />
              <span className="font-semibold leading-snug text-balance">
                {group.label}
              </span>
            </span>
            <span className="shrink-0 font-semibold tabular-nums">
              {formatThreads(group.senders)}
            </span>
          </span>
          <span
            className="mt-2 block h-1.5 overflow-hidden rounded-full bg-track"
            aria-hidden="true"
          >
            <span
              className="block h-full min-w-1 rounded-full bg-bar"
              style={{
                width: `${(sumThreads(group.senders) / largest) * 100}%`,
              }}
            />
          </span>
          <span className="mt-2 block text-sm leading-relaxed text-pretty text-muted">
            {formatNumber(countSenders(group.senders))} pengirim.{" "}
            {names.length > 3 && "Paling banyak "}
            {names.slice(0, 3).join(", ")}
          </span>
        </summary>

        <p className="flex flex-wrap gap-x-5 px-3 sm:pr-5">
          {queries.map((query, i) => (
            <GmailLink key={query} query={query}>
              Buka di Gmail
              {queries.length > 1 && ` (${i + 1} dari ${queries.length})`}
            </GmailLink>
          ))}
        </p>
        <ul className="divide-y divide-line border-t border-line">
          {group.senders.map((sender) => (
            <Row
              key={sender.id}
              sender={sender}
              showReason={showReason}
              control={control}
            />
          ))}
        </ul>
      </details>
    </li>
  );
}

function Row({
  sender,
  showReason,
  control,
}: {
  sender: Sender;
  showReason: boolean;
  control: TrashControl;
}) {
  const body = (
    <>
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
          {sender.range?.before ? (
            formatRange(sender.range)
          ) : (
            <>
              <span className="sr-only">terakhir </span>
              {formatDay(sender.lastAt)}
            </>
          )}
        </span>
      </span>
    </>
  );
  return (
    <li className="px-3 sm:pr-5">
      {control ? (
        <label className="flex cursor-pointer gap-3 pt-3.5 has-disabled:cursor-not-allowed">
          <input
            type="checkbox"
            autoComplete="off"
            aria-label={`Hapus email dari ${sender.address}${sender.range ? `, ${formatRange(sender.range)}` : ""}`}
            checked={control.checked.has(sender.id)}
            disabled={control.disabled || control.blocked(sender.id)}
            onChange={(event) =>
              control.onChange([sender.id], event.target.checked)
            }
            className="mt-0.5 size-5 shrink-0 accent-danger"
          />
          {body}
        </label>
      ) : (
        <div className="flex gap-3 pt-3.5">{body}</div>
      )}
      <div className={control ? "pl-8" : undefined}>
        {gmailQueries([sender]).map((query) => (
          <GmailLink key={query} query={query}>
            Lihat emailnya
          </GmailLink>
        ))}
      </div>
    </li>
  );
}

function GmailLink({
  query,
  children,
}: {
  query: string;
  children: React.ReactNode;
}) {
  return (
    <a
      href={gmailUrl(query)}
      target="_blank"
      rel="noreferrer"
      className="inline-flex min-h-11 items-center text-sm font-medium text-accent underline underline-offset-4"
    >
      <span>{children}</span>
    </a>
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
