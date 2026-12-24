import { formatDay, formatNumber, formatThreads } from "@/lib/format";
import { groupSenders, sumThreads, topNames, type GroupBy } from "@/lib/groups";
import type { Sender } from "@/lib/schema";

/** null kalau pilihan lagi dikunci, jadi cuma buat dibaca. */
export type TrashControl = {
  checked: ReadonlySet<string>;
  /** Pengirim spam nggak bisa dihapus sekalian. */
  blocked: (id: string) => boolean;
  disabled: boolean;
  onChange: (ids: string[], checked: boolean) => void;
} | null;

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
  const groups = groupSenders(senders, by, year);
  const largest = Math.max(1, ...groups.map((g) => sumThreads(g.senders)));

  return (
    <ul className="space-y-3">
      {groups.map((group) => {
        const names = topNames(group.senders, 4);
        const ids = group.senders
          .map((s) => s.id)
          .filter((id) => !control?.blocked(id));
        const allChecked = ids.every((id) => control?.checked.has(id));
        return (
          <li key={`${group.label}-${searching}`}>
            <details
              open={searching}
              className="group rounded-xl border border-line bg-surface"
            >
              <summary className="cursor-pointer list-none rounded-xl px-4 py-4 hover:bg-hover sm:px-6 sm:py-5 [&::-webkit-details-marker]:hidden">
                <span className="flex items-baseline justify-between gap-4">
                  <span className="flex min-w-0 items-center gap-2.5">
                    <Chevron />
                    <span className="text-lg font-semibold leading-snug text-balance">
                      {group.label}
                    </span>
                  </span>
                  <span className="shrink-0 text-right leading-snug">
                    <span className="text-xl font-semibold tabular-nums">
                      {formatThreads(group.senders)}
                    </span>{" "}
                    <span className="text-muted">thread</span>
                  </span>
                </span>
                <span
                  className="mt-3 block h-2 overflow-hidden rounded-full bg-track"
                  aria-hidden="true"
                >
                  <span
                    className="block h-full min-w-1.5 rounded-full bg-bar"
                    style={{
                      width: `${(sumThreads(group.senders) / largest) * 100}%`,
                    }}
                  />
                </span>
                <span className="mt-3 block leading-relaxed text-pretty text-muted">
                  <span className="text-ink">
                    {formatNumber(group.senders.length)} pengirim.
                  </span>{" "}
                  {names.length > 3 && "Paling banyak "}
                  {names.slice(0, 3).join(", ")}
                </span>
              </summary>

              {control && ids.length > 0 && (
                <div className="border-t border-line px-4 py-2 sm:px-6">
                  <button
                    type="button"
                    disabled={control.disabled}
                    onClick={() => control.onChange(ids, !allChecked)}
                    className="min-h-11 font-medium text-accent underline underline-offset-4"
                  >
                    {allChecked
                      ? "Lepas semua di kelompok ini"
                      : "Centang semua di kelompok ini"}
                  </button>
                </div>
              )}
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
      })}
    </ul>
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
        {showReason && <span className="mt-1.5 block">{sender.reason}</span>}
        <span
          className="mt-1 line-clamp-2 text-sm text-muted"
          title={sender.sampleSubject}
        >
          Contoh: {sender.sampleSubject}
        </span>
      </span>
      <span className="shrink-0 text-right">
        <span className="block font-semibold tabular-nums leading-snug">
          {formatThreads([sender])}
        </span>
        <span className="block text-sm text-muted">
          <span className="sr-only">terakhir </span>
          {formatDay(sender.lastAt)}
        </span>
      </span>
    </>
  );
  if (!control) {
    return <li className="flex gap-4 px-4 py-3.5 sm:px-6">{body}</li>;
  }
  const disabled = control.disabled || control.blocked(sender.id);
  return (
    <li>
      <label className="flex cursor-pointer gap-4 px-4 py-3.5 hover:bg-hover has-disabled:cursor-not-allowed sm:px-6">
        <input
          type="checkbox"
          autoComplete="off"
          aria-label={`Hapus semua email dari ${sender.address}`}
          checked={control.checked.has(sender.id)}
          disabled={disabled}
          onChange={(event) =>
            control.onChange([sender.id], event.target.checked)
          }
          className="mt-0.5 size-5 shrink-0 accent-danger"
        />
        {body}
      </label>
    </li>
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
