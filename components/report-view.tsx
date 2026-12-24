import { formatNumber, formatTime } from "@/lib/format";
import type { Report, Scan } from "@/lib/schema";

const RESULT = {
  done: { label: "Berhasil", className: "text-good" },
  skipped: { label: "Dilewati", className: "text-muted" },
  failed: { label: "Gagal", className: "text-danger" },
} as const;

const ACTION = {
  unsub: "Unsubscribe",
  spam: "Tandai spam",
  trash: "Hapus email",
} as const;

export function ReportView({ scan, report }: { scan: Scan; report: Report }) {
  const names = new Map(scan.senders.map((s) => [s.id, s.name]));
  const done = (action: keyof typeof ACTION) =>
    report.senders.filter((s) => s.action === action && s.result === "done")
      .length;
  const finished = ([
    [report.trashed, "thread masuk Trash"],
    [report.archived, "thread diarsip"],
    [report.labeled, "thread dilabeli"],
    [report.markedRead, "thread ditandai dibaca"],
    [done("unsub"), "pengirim di-unsubscribe"],
    [done("spam"), "pengirim ditandai spam"],
  ] as const)
    .filter(([n]) => n !== 0)
    .map(([n, label]) => `${formatNumber(n)} ${label}`);
  const failed = report.senders.filter((s) => s.result === "failed");
  const rest = report.senders.filter((s) => s.result !== "failed");

  return (
    <section
      aria-labelledby="report"
      className="rounded-xl border border-line bg-surface p-4 sm:p-6"
    >
      <h2 id="report" className="text-xl font-semibold">
        {report.finishedAt ? "Laporan" : "Yang udah dikerjakan"}
      </h2>
      <p className="mt-2 leading-relaxed text-pretty">
        {finished.length > 0
          ? `${finished.join(", ")}.`
          : "Belum ada yang dikerjakan."}
      </p>
      <p className="mt-1 text-sm text-muted">
        {report.finishedAt
          ? `Selesai ${formatTime(report.finishedAt)}.`
          : `Mulai ${formatTime(report.startedAt)}. Halaman ini memperbarui sendiri.`}
      </p>
      {report.trashed > 0 && (
        <p className="mt-3 max-w-prose text-sm leading-relaxed">
          Ada yang salah hapus? Balikin dari Trash di Gmail sebelum 30 hari.
          Setelah itu Gmail menghapusnya permanen.
        </p>
      )}
      {report.undoLabel && (
        <p className="mt-3 max-w-prose text-sm leading-relaxed">
          Mau membatalkan arsip? Buka label{" "}
          <strong className="font-semibold">{report.undoLabel}</strong> di
          Gmail, pilih semua, lalu Move to Inbox.
        </p>
      )}
      {failed.length > 0 && <Items items={failed} names={names} />}
      {(rest.length > 0 || report.notes.length > 0) && (
        <details className="mt-3 text-sm">
          <summary className="w-fit cursor-pointer py-2 font-medium text-accent underline underline-offset-4">
            Lihat rincian
          </summary>
          {report.notes.length > 0 && (
            <ul className="mt-2 max-w-prose list-disc space-y-1.5 pl-5 leading-relaxed">
              {report.notes.map((note) => (
                <li key={note}>{note}</li>
              ))}
            </ul>
          )}
          {rest.length > 0 && <Items items={rest} names={names} />}
        </details>
      )}
    </section>
  );
}

function Items({
  items,
  names,
}: {
  items: Report["senders"];
  names: Map<string, string>;
}) {
  return (
    <ul className="mt-4 divide-y divide-line border-t border-line text-sm">
      {items.map((item) => (
        <li
          key={`${item.action}-${item.id}`}
          className="grid gap-x-4 gap-y-0.5 py-2.5 sm:grid-cols-[6rem_8rem_1fr]"
        >
          <span className={`font-semibold ${RESULT[item.result].className}`}>
            {RESULT[item.result].label}
          </span>
          <span>{ACTION[item.action]}</span>
          <span className="min-w-0 break-words">
            {names.get(item.id) ?? item.id}{" "}
            <span className="text-muted">{item.id}</span>
            {item.note && <span className="block text-muted">{item.note}</span>}
          </span>
        </li>
      ))}
    </ul>
  );
}
