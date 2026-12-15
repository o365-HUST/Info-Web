"use client";

import { useEffect } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { logAnalyticsEvent } from "@/app/lib/analytics";
import { recordVisit } from "@/app/lib/visitStats";

let lastTrackedKey = "";
let lastTrackedAt = 0;

export default function FirebaseAnalytics() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const search = searchParams.toString();

  useEffect(() => {
    if (pathname.startsWith("/admin")) return;

    const query = search ? `?${search}` : "";
    const key = `${pathname}${query}`;
    const now = Date.now();
    if (key === lastTrackedKey && now - lastTrackedAt < 1000) return;
    lastTrackedKey = key;
    lastTrackedAt = now;

    void logAnalyticsEvent("page_view", {
      page_path: key,
      page_location: window.location.href,
      page_title: document.title,
    });
    void recordVisit(pathname);
  }, [pathname, search]);

  return null;
}
