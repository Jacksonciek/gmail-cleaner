import type { Metadata } from "next";
import Link from "next/link";
import "./globals.css";

export const metadata: Metadata = {
  title: "Gmail Cleaner",
  description: "Pilih email mana yang dibersihkan sebelum Claude mengerjakannya.",
  robots: { index: false, follow: false },
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="id" className="antialiased">
      <body className="min-h-dvh">
        <div className="airmail" aria-hidden="true" />
        <header className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-x-6 gap-y-2 px-4 pt-6 sm:px-6">
          <p className="text-lg font-semibold">Gmail Cleaner</p>
          <nav className="flex gap-5 text-sm">
            <Link href="/" className="py-1 underline-offset-4 hover:underline">
              Pilih
            </Link>
            <Link href="/prompt" className="py-1 underline-offset-4 hover:underline">
              Prompt
            </Link>
          </nav>
        </header>
        <main className="mx-auto max-w-5xl px-4 pb-16 pt-8 sm:px-6">{children}</main>
      </body>
    </html>
  );
}
