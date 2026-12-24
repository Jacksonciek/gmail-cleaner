import type { Metadata } from "next";
import { Suspense } from "react";
import { CopyButton } from "@/components/copy-button";
import { readPrompt } from "@/lib/store";

export const metadata: Metadata = { title: "Prompt · Gmail Cleaner" };

export default function Page() {
  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-semibold">Prompt buat session berikutnya</h1>
        <ol className="mt-3 max-w-prose list-decimal space-y-1.5 pl-5">
          <li>Buka session Claude Code baru di folder project ini.</li>
          <li>Tempel prompt di bawah. Claude cuma membaca Gmail, lalu berhenti.</li>
          <li>Pilih dan simpan keputusan lu di halaman Pilih.</li>
          <li>
            Balik ke session itu, ketik <strong>gas</strong>.
          </li>
          <li>
            Kalau ada yang lu centang hapus, Claude nunjukin daftarnya dulu. Baru
            dihapus setelah lu ketik <strong>hapus</strong>.
          </li>
        </ol>
      </div>
      <Suspense fallback={<p className="text-muted">Membaca prompt…</p>}>
        <Prompt />
      </Suspense>
    </div>
  );
}

async function Prompt() {
  const prompt = await readPrompt();
  return (
    <section aria-label="Isi prompt" className="space-y-4">
      <div className="flex flex-wrap items-center gap-4">
        <CopyButton text={prompt} label="Salin prompt" />
        <p className="text-sm text-muted">
          Mau diubah? Edit file PROMPT.md, halaman ini ikut berubah.
        </p>
      </div>
      <pre className="whitespace-pre-wrap break-words rounded-lg border border-line bg-surface p-4 font-sans text-[0.9375rem] leading-relaxed sm:p-6">
        {prompt}
      </pre>
    </section>
  );
}
