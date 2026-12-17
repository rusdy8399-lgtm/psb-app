"use client";

import { useEffect, useState } from "react";
import { Eye } from "lucide-react";

interface KegiatanViewCounterProps {
  slug: string;
  initialViews: number;
}

// Guard against React StrictMode double-invoke in development
const activeRequests = new Set<string>();

export function KegiatanViewCounter({
  slug,
  initialViews,
}: KegiatanViewCounterProps) {
  const [views, setViews] = useState<number>(initialViews);

  useEffect(() => {
    if (!slug) return;
    let isCancelled = false;

    const storageKey = `bbi_viewed_kegiatan_${slug}`;
    const endpoint = `/api/kegiatan/${encodeURIComponent(slug)}/view`;

    let alreadyViewed = false;
    try {
      alreadyViewed = window.sessionStorage.getItem(storageKey) === "1";
    } catch {
      alreadyViewed = false;
    }

    const syncViews = async () => {
      if (activeRequests.has(slug)) return;
      activeRequests.add(slug);

      try {
        const method = alreadyViewed ? "GET" : "POST";
        if (!alreadyViewed) {
          try {
            window.sessionStorage.setItem(storageKey, "1");
          } catch {
            // ignore storage quota/privacy mode errors
          }
        }

        const res = await fetch(endpoint, {
          method,
          cache: "no-store",
        });

        if (!res.ok) return;
        const data = (await res.json()) as { views?: number };
        if (!isCancelled && typeof data.views === "number") {
          setViews(data.views);
        }
      } catch {
        // Keep fallback initialViews silently if offline/transient error
      } finally {
        activeRequests.delete(slug);
      }
    };

    syncViews();

    return () => {
      isCancelled = true;
    };
  }, [slug]);

  const formattedViews = new Intl.NumberFormat("id-ID").format(views);

  return (
    <span
      className="inline-flex items-center gap-1.5 text-slate-500"
      title={`Telah dibaca ${formattedViews} kali`}
    >
      <Eye className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-emerald-700/80 shrink-0" aria-hidden="true" />
      <span>{formattedViews} kali dibaca</span>
    </span>
  );
}

