import Link from "next/link";
import { Suspense } from "react";
import { AutoRefresh } from "@/components/auto-refresh";
import { ReportView } from "@/components/report-view";
import { Review } from "@/components/review";
import { formatNumber, formatTime } from "@/lib/format";
import { countSenders } from "@/lib/groups";
import type { Scan } from "@/lib/schema";
import { loadState, type FileProblem } from "@/lib/store";

export default function Page() {
  return (
    <Suspense fallback={<p className="text-muted">Membaca data…</p>}>
      <Dashboard />
    </Suspense>
  );
}

async function Dashboard() {
  const { scan, isSample, decisions, previous, report, locked, problems } =
    await loadState();

  return (
    <div className="space-y-10">
      <AutoRefresh />
      {isSample && (
        <div className="rounded-lg bg-notice px-4 py-3 text-sm">
          <strong className="font-semibold">Ini data contoh.</strong> Gmail lu
          belum dibaca. Buat mulai scan beneran, ambil{" "}
          <Link href="/prompt" className="font-medium underline underline-offset-4">
            prompt-nya
          </Link>{" "}
          dan tempel di session Claude Code baru.
        </div>
      )}
      {problems.map((item) => (
        <Problem key={item.file} {...item} />
      ))}
      {scan && <Overview scan={scan} />}
      {scan && report?.finishedAt && (
        <ReportView scan={scan} report={report} />
      )}
      {scan && (
        <Review
          key={scan.scanId}
          scan={scan}
          decisions={decisions}
          previous={previous}
          isSample={isSample}
          locked={locked}
        />
      )}
      {/* Selama belum selesai, daftar pengirimnya yang lebih penting. */}
      {scan && report && !report.finishedAt && (
        <ReportView scan={scan} report={report} />
      )}
    </div>
  );
}

function Problem({ file, problems }: FileProblem) {
  return (
    <div role="alert" className="rounded-lg border border-danger px-4 py-3 text-sm">
      <p className="font-semibold text-danger">Ada masalah di {file}</p>
      <ul className="mt-2 list-disc space-y-1 pl-5">
        {problems.slice(0, 8).map((problem) => (
          <li key={problem} className="break-words">
            {problem}
          </li>
        ))}
      </ul>
      {problems.length > 8 && (
        <p className="mt-2">dan {problems.length - 8} masalah lain.</p>
      )}
    </div>
  );
}

function Overview({ scan }: { scan: Scan }) {
  const figures = [
    { label: "Thread di inbox", value: scan.inbox.total },
    { label: "Belum dibaca", value: scan.inbox.unread },
    { label: "Pengirim massal", value: countSenders(scan.senders) },
  ];
  return (
    <section aria-labelledby="overview">
      <h1 id="overview" className="text-3xl font-semibold text-balance">
        Isi inbox lu
      </h1>
      <dl className="mt-5 grid grid-cols-3 gap-x-4 sm:gap-x-6">
        {figures.map((figure) => (
          <div key={figure.label} className="flex flex-col-reverse justify-end">
            <dt className="text-sm leading-snug text-muted sm:text-base">
              {figure.label}
            </dt>
            <dd className="text-2xl font-semibold tabular-nums sm:text-4xl">
              {figure.value === null ? (
                <span title="Nggak bisa dipastikan">?</span>
              ) : (
                formatNumber(figure.value)
              )}
            </dd>
          </div>
        ))}
      </dl>
      <details className="mt-4 text-sm">
        <summary className="w-fit cursor-pointer py-2 text-muted underline-offset-4 hover:underline">
          Scan {formatTime(scan.scannedAt)}
          {!scan.complete && ", belum lengkap"}
        </summary>
        <p className="mt-1 max-w-prose leading-relaxed text-muted">
          {scan.coverage}
        </p>
      </details>
    </section>
  );
}
