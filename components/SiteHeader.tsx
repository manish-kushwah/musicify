"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState, useSyncExternalStore } from "react";
import {
  generateRandomTrackId,
  getClientAuthSnapshot,
  getServerAuthSnapshot,
  signOutUser,
  subscribeAuthStore,
} from "@/lib/auth";
import { AuthModal, type AuthMode } from "./AuthModal";
import { MusicifyLogo } from "./MusicifyLogo";
import { ThemeToggle } from "./ThemeToggle";

export function SiteHeader() {
  const pathname = usePathname();
  const router = useRouter();
  const user = useSyncExternalStore(
    subscribeAuthStore,
    getClientAuthSnapshot,
    getServerAuthSnapshot,
  );

  const [authOpen, setAuthOpen] = useState(false);
  const [authMode, setAuthMode] = useState<AuthMode>("signin");

  const handleOpenCreateMusic = (e: React.MouseEvent) => {
    e.preventDefault();
    router.push(`/create-music/${generateRandomTrackId()}`);
  };

  const openAuth = (mode: AuthMode) => {
    setAuthMode(mode);
    setAuthOpen(true);
  };

  return (
    <>
      <header className="sticky top-0 z-30 bg-[var(--surface-page)]/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-5 py-4 sm:px-8">
          <Link
            href="/"
            className="flex items-center gap-2.5 text-[var(--text-primary)] transition hover:opacity-85"
          >
            <MusicifyLogo size={34} />
            <span className="font-display text-xl font-bold tracking-tight">
              Musicify
            </span>
          </Link>

          <nav
            aria-label="Primary"
            className="order-3 flex w-full items-center justify-center gap-6 text-sm font-medium text-[var(--text-muted)] md:order-2 md:w-auto"
          >
            <Link
              href="/"
              className={`transition hover:text-[var(--text-primary)] ${
                pathname === "/" ? "font-semibold text-[var(--text-primary)]" : ""
              }`}
            >
              Home
            </Link>
            <Link
              href="/create-music/track-new"
              onClick={handleOpenCreateMusic}
              className={`transition hover:text-[var(--text-primary)] ${
                pathname?.startsWith("/create-music")
                  ? "font-semibold text-[var(--brand-amber)]"
                  : ""
              }`}
            >
              Create Music
            </Link>
            <Link
              href="/#features"
              className="transition hover:text-[var(--text-primary)]"
            >
              Features
            </Link>
            <Link
              href="/#stories"
              className="transition hover:text-[var(--text-primary)]"
            >
              Stories
            </Link>
          </nav>

          <div className="order-2 flex items-center gap-2.5 md:order-3">
            {user ? (
              <>
                <span className="hidden rounded-full bg-[var(--surface-peach)] px-3 py-1.5 text-xs font-semibold text-[var(--text-primary)] sm:inline-flex">
                  {user.name}
                </span>
                <button
                  type="button"
                  onClick={signOutUser}
                  className="btn-ghost rounded-lg px-3.5 py-2 text-sm font-semibold"
                >
                  Sign Out
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => openAuth("signin")}
                  className="btn-ghost rounded-lg px-4 py-2 text-sm font-semibold"
                >
                  Sign In
                </button>
                <button
                  type="button"
                  onClick={() => openAuth("signup")}
                  className="btn-amber rounded-lg px-4 py-2 text-sm font-semibold"
                >
                  Sign Up
                </button>
              </>
            )}

            <ThemeToggle />
          </div>
        </div>
      </header>

      <AuthModal
        open={authOpen}
        initialMode={authMode}
        onClose={() => setAuthOpen(false)}
      />
    </>
  );
}
