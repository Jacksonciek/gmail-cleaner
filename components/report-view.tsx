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
  const senders = new Map(scan.senders.map((s) => [s.id, s]));
  const unsubscribed = report.senders.filter(
    (item) => item.action === "unsub" && item.result === "done",
  ).length;

  return (
    <section
      aria-labelledby="report"
      className="rounded-lg border border-line bg-surface p-4 sm:p-6"
    >
      <h2 id="report" className="text-xl font-semibold">
        {report.finishedAt ? "Laporan" : "Lagi dikerjakan"}
      </h2>
      <p className="mt-1 text-sm text-muted">
        {report.finishedAt
          ? `Selesai ${formatTime(report.finishedAt)}.`
          : `Mulai ${formatTime(report.startedAt)}. Halaman ini memperbarui sendiri.`}
      </p>
      <p className="mt-4">
        {formatNumber(report.archived)} thread diarsip, {unsubscribed} pengirim
        di-unsubscribe, {formatNumber(report.labeled)} thread dilabeli,{" "}
        {formatNumber(report.markedRead)} ditandai dibaca,{" "}
        {formatNumber(report.trashed)} masuk Trash.
      </p>
      {report.trashed > 0 && (
        <p className="mt-2 max-w-prose text-sm">
          Ada yang salah hapus? Balikin dari Trash di Gmail sebelum 30 hari.
          Setelah itu Gmail menghapusnya permanen.
        </p>
      )}
      {report.undoLabel && (
        <p className="mt-2 max-w-prose text-sm">
          Mau membatalkan arsip? Buka label{" "}
          <strong className="font-semibold">{report.undoLabel}</strong> di
          Gmail, pilih semua, lalu Move to Inbox.
        </p>
      )}
      {report.senders.length > 0 && (
        <ul className="mt-5 divide-y divide-line border-t border-line text-sm">
          {report.senders.map((item) => (
            <li
              key={`${item.action}-${item.id}`}
              className="grid gap-x-4 gap-y-0.5 py-2.5 sm:grid-cols-[6rem_8rem_1fr]"
            >
              <span
                className={`font-semibold ${RESULT[item.result].className}`}
              >
                {RESULT[item.result].label}
              </span>
              <span>{ACTION[item.action]}</span>
              <span className="min-w-0 break-words">
                {senders.get(item.id)?.name ?? item.id}{" "}
                <span className="text-muted">{item.id}</span>
                {item.note && (
                  <span className="block text-muted">{item.note}</span>
                )}
              </span>
            </li>
          ))}
        </ul>
      )}
      {report.notes.length > 0 && (
        <ul className="mt-5 max-w-prose list-disc space-y-1 pl-5 text-sm">
          {report.notes.map((note) => (
            <li key={note}>{note}</li>
          ))}
        </ul>
      )}
    </section>
  );
}
