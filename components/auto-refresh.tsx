"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

/** Claude menulis ke data/ dari luar browser, jadi halaman ini yang rajin mengecek. */
export function AutoRefresh() {
  const router = useRouter();
  useEffect(() => {
    const check = () => {
      if (document.visibilityState === "visible") router.refresh();
    };
    const timer = setInterval(check, 10_000);
    document.addEventListener("visibilitychange", check);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", check);
    };
  }, [router]);
  return null;
}
