"use client";

import { useState } from "react";

export function CopyButton({ text, label }: { text: string; label: string }) {
  const [status, setStatus] = useState<"idle" | "copied" | "failed">("idle");

  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setStatus("copied");
    } catch {
      setStatus("failed");
    }
    setTimeout(() => setStatus("idle"), 2500);
  }

  return (
    <button
      type="button"
      onClick={copy}
      className="min-h-11 rounded-lg bg-accent px-5 text-sm font-semibold text-on-accent hover:opacity-90"
    >
      <span aria-live="polite">
        {status === "copied"
          ? "Tersalin"
          : status === "failed"
            ? "Gagal, salin manual"
            : label}
      </span>
    </button>
  );
}
