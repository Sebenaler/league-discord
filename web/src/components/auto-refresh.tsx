"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

// Fetches the page's data again every minute, but not while the tab is in the background.
export function AutoRefresh() {
  const router = useRouter();
  useEffect(() => {
    const refresh = () => { if (!document.hidden) router.refresh(); };
    const timer = setInterval(refresh, 60_000);
    document.addEventListener("visibilitychange", refresh); // coming back to the tab
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [router]);
  return null;
}
