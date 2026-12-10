"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";

function WhatsAppLogoIcon({ className }: { className?: string }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 32 32"
      aria-hidden="true"
      className={className}
    >
      <path
        fill="currentColor"
        d="M16.002 3.2C8.94 3.2 3.2 8.94 3.2 16c0 2.26.59 4.46 1.71 6.4L3.09 29l6.78-1.78a12.74 12.74 0 0 0 6.13 1.56h.01c7.06 0 12.8-5.74 12.8-12.8 0-3.42-1.33-6.64-3.75-9.06A12.71 12.71 0 0 0 16.002 3.2Zm0 23.43h-.01a10.6 10.6 0 0 1-5.4-1.48l-.39-.23-4.02 1.05 1.07-3.92-.25-.4A10.56 10.56 0 0 1 5.38 16c0-5.86 4.77-10.63 10.63-10.63 2.84 0 5.51 1.11 7.51 3.11a10.56 10.56 0 0 1 3.11 7.52c0 5.86-4.77 10.63-10.63 10.63Zm5.83-7.96c-.32-.16-1.89-.93-2.18-1.04-.29-.11-.5-.16-.72.16-.21.32-.82 1.04-1.01 1.25-.19.21-.37.24-.69.08-.32-.16-1.35-.5-2.57-1.59-.95-.85-1.59-1.9-1.78-2.22-.19-.32-.02-.49.14-.65.14-.14.32-.37.48-.56.16-.19.21-.32.32-.53.11-.21.05-.4-.03-.56-.08-.16-.72-1.73-.99-2.37-.26-.62-.52-.54-.72-.55h-.61c-.21 0-.56.08-.85.4-.29.32-1.12 1.09-1.12 2.66s1.15 3.09 1.31 3.3c.16.21 2.26 3.45 5.47 4.84.76.33 1.36.53 1.82.67.77.24 1.46.21 2.01.13.61-.09 1.89-.77 2.16-1.52.27-.74.27-1.38.19-1.52-.08-.13-.29-.21-.61-.37Z"
      />
    </svg>
  );
}

export function FloatingWA({ waNumber }: { waNumber: string }) {
  const pathname = usePathname();
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
    if (typeof window !== "undefined") {
      const win = window as Window & {
        requestIdleCallback?: (cb: () => void) => number;
      };
      const idle = win.requestIdleCallback || ((cb: () => void) => setTimeout(cb, 1));
      idle(() => {
        import("@/styles/animations.css");
      });
    }
  }, []);

  if (!mounted) {
    return null;
  }

  // Hide on registration page
  if (pathname === "/pendaftaran" || pathname?.startsWith("/ppdb/")) {
    return null;
  }

  return (
    <Link
      href={`https://wa.me/${waNumber}`}
      target="_blank"
      rel="noopener noreferrer"
      aria-label="Hubungi Admin melalui WhatsApp"
      title="Hubungi Admin melalui WhatsApp"
      className="fixed bottom-5 right-4 md:bottom-6 md:right-6 z-50 flex items-center justify-center w-14 h-14 md:w-15 md:h-15 rounded-full bg-[#15803D] hover:bg-[#166534] text-white shadow-lg hover:shadow-xl transition-all duration-200 hover:-translate-y-0.5 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-[#15803D]"
    >
      <WhatsAppLogoIcon className="w-8 h-8 md:w-9 md:h-9 text-white" />
    </Link>
  );
}
