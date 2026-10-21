"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { signOut, useSession } from "next-auth/react";
import { Logo } from "@/components/Logo";

const LINKS = [
  { href: "/swipe", label: "Swipe", icon: SwipeIcon },
  { href: "/applications", label: "Applications", icon: ListIcon },
  { href: "/resume", label: "Resume", icon: FileIcon },
];

// Public pages draw their own header.
const BARE = ["/", "/login", "/signup"];

export default function Navbar() {
  const pathname = usePathname();
  const { data: session, status } = useSession();
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  // Wake the matching service once per browser session (see /api/warm).
  useEffect(() => {
    if (status !== "authenticated") return;
    try {
      if (sessionStorage.getItem("ss-warmed")) return;
      sessionStorage.setItem("ss-warmed", "1");
    } catch {
      // storage unavailable: just ping every time
    }
    fetch("/api/warm").catch(() => {});
  }, [status]);

  useEffect(() => {
    function onDown(e: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    }
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, []);

  if (BARE.includes(pathname) || status !== "authenticated") return null;

  const name = session?.user?.name || session?.user?.email || "You";
  const initial = name.trim().charAt(0).toUpperCase();
  const isActive = (href: string) =>
    pathname === href || pathname.startsWith(href + "/");

  return (
    <>
      <header className="sticky top-0 z-30 border-b border-line bg-paper/90 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-6xl items-center gap-6 px-4">
          <Link href="/swipe" aria-label="SmartSwipe home">
            <Logo />
          </Link>

          <nav className="hidden md:flex items-center gap-1" aria-label="Main">
            {LINKS.map((l) => (
              <Link
                key={l.href}
                href={l.href}
                aria-current={isActive(l.href) ? "page" : undefined}
                className={`rounded-lg px-3 py-1.5 text-sm font-semibold transition-colors ${
                  isActive(l.href)
                    ? "bg-cobalt-tint text-cobalt-deep"
                    : "text-ink-soft hover:bg-fog hover:text-ink"
                }`}
              >
                {l.label}
              </Link>
            ))}
          </nav>

          <div className="relative ml-auto" ref={menuRef}>
            <button
              onClick={() => setMenuOpen((o) => !o)}
              aria-haspopup="menu"
              aria-expanded={menuOpen}
              aria-label="Account menu"
              className="flex h-9 w-9 items-center justify-center rounded-full bg-ink text-sm font-bold text-white transition-transform hover:scale-105"
            >
              {initial}
            </button>
            {menuOpen && (
              <div
                role="menu"
                className="absolute right-0 mt-2 w-56 overflow-hidden rounded-xl border border-line bg-paper shadow-card sheet-in"
              >
                <div className="border-b border-line px-4 py-3">
                  <p className="truncate text-sm font-semibold">{name}</p>
                  {session?.user?.email && session.user.name && (
                    <p className="truncate text-xs text-mute">
                      {session.user.email}
                    </p>
                  )}
                </div>
                <button
                  role="menuitem"
                  onClick={() => signOut({ callbackUrl: "/" })}
                  className="w-full px-4 py-2.5 text-left text-sm font-medium text-ink-soft hover:bg-fog"
                >
                  Log out
                </button>
              </div>
            )}
          </div>
        </div>
      </header>

      {/* Phone / app: tabs along the bottom, where thumbs are. */}
      <nav
        className="fixed inset-x-0 bottom-0 z-30 flex border-t border-line bg-paper/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden"
        aria-label="Main"
      >
        {LINKS.map((l) => {
          const Icon = l.icon;
          const active = isActive(l.href);
          return (
            <Link
              key={l.href}
              href={l.href}
              aria-current={active ? "page" : undefined}
              className={`flex flex-1 flex-col items-center gap-0.5 py-2 text-[11px] font-semibold ${
                active ? "text-cobalt" : "text-mute"
              }`}
            >
              <Icon />
              {l.label}
            </Link>
          );
        })}
      </nav>
      <div className="h-14 md:hidden" aria-hidden="true" />
    </>
  );
}

function SwipeIcon() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="6" y="3" width="12" height="18" rx="3" />
      <path d="M9.5 12.5l2 2 3.5-4" />
    </svg>
  );
}
function ListIcon() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01" />
    </svg>
  );
}
function FileIcon() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M14 3H7a2 2 0 00-2 2v14a2 2 0 002 2h10a2 2 0 002-2V8z" />
      <path d="M14 3v5h5M9 13h6M9 17h4" />
    </svg>
  );
}
