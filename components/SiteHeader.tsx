"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import { generateRandomTrackId, useAuthUser, useSignOut } from "@/lib/auth";
import { AuthModal, type AuthMode } from "./AuthModal";
import { MusicifyLogo } from "./MusicifyLogo";
import { ThemeToggle } from "./ThemeToggle";

export function SiteHeader() {
  const pathname = usePathname();
  const router = useRouter();
  const { data: user } = useAuthUser();
  const signOutMutation = useSignOut();

  const [authOpen, setAuthOpen] = useState(false);
  const [authMode, setAuthMode] = useState<AuthMode>("signin");
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const handleOpenCreateMusic = (e: React.MouseEvent) => {
    e.preventDefault();
    setMobileMenuOpen(false);
    router.push(`/create-music/${generateRandomTrackId()}`);
  };

  const openAuth = (mode: AuthMode) => {
    setMobileMenuOpen(false);
    setAuthMode(mode);
    setAuthOpen(true);
  };

  return (
    <>
      <header className="sticky top-0 z-30 bg-[var(--surface-page)]/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl flex-nowrap items-center justify-between gap-3 px-4 py-3.5 sm:px-8 sm:py-4">
          <Link
            href="/"
            onClick={() => setMobileMenuOpen(false)}
            className="flex shrink-0 items-center gap-2.5 text-[var(--text-primary)] transition hover:opacity-85"
          >
            <MusicifyLogo size={34} />
            <span className="font-display text-xl font-bold tracking-tight">
              Musicify
            </span>
          </Link>

          {/* Desktop Navigation */}
          <nav
            aria-label="Primary"
            className="hidden items-center gap-6 text-sm font-medium text-[var(--text-muted)] md:flex"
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

          {/* Desktop Auth + Credits + Theme Switch */}
          <div className="hidden items-center gap-2.5 md:flex">
            {user ? (
              <>
                <span
                  title="Available AI generation credits"
                  className="inline-flex items-center gap-1.5 rounded-full bg-[var(--surface-peach)] px-3 py-1.5 text-xs font-bold text-[var(--text-primary)]"
                >
                  <span aria-hidden="true" className="text-[var(--brand-amber)]">
                    ✦
                  </span>
                  <span>{user.credits} credits</span>
                </span>
                <span className="rounded-full bg-[var(--surface-inset)] px-3 py-1.5 text-xs font-semibold text-[var(--text-muted)]">
                  {user.name}
                </span>
                <button
                  type="button"
                  onClick={() => signOutMutation.mutate()}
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

          {/* Mobile / Tablet Single-Row Icon Controls */}
          <div className="flex items-center gap-2 md:hidden">
            {user ? (
              <>
                <span
                  title="Available AI generation credits"
                  className="inline-flex items-center gap-1 rounded-full bg-[var(--surface-peach)] px-2.5 py-1 text-xs font-bold text-[var(--text-primary)]"
                >
                  <span aria-hidden="true" className="text-[var(--brand-amber)]">
                    ✦
                  </span>
                  <span>{user.credits}</span>
                </span>
                <button
                  type="button"
                  onClick={() => signOutMutation.mutate()}
                  aria-label={`Sign out (${user.name})`}
                  title={`Signed in as ${user.name} — tap to sign out`}
                  className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-[var(--surface-inset)] text-xs font-bold text-[var(--text-primary)]"
                >
                  {user.name.slice(0, 1).toUpperCase()}
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => openAuth("signin")}
                aria-label="Sign in or sign up"
                className="soft-input inline-flex h-9 w-9 items-center justify-center rounded-full text-[var(--text-primary)] transition hover:bg-[var(--surface-hover)]"
              >
                <svg
                  aria-hidden="true"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className="h-4.5 w-4.5"
                >
                  <path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2" />
                  <circle cx="12" cy="7" r="4" />
                </svg>
              </button>
            )}

            <button
              type="button"
              aria-expanded={mobileMenuOpen}
              aria-label="Toggle navigation menu"
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              className="soft-input inline-flex h-9 w-9 items-center justify-center rounded-full text-[var(--text-primary)] transition hover:bg-[var(--surface-hover)]"
            >
              <svg
                aria-hidden="true"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                className="h-5 w-5"
              >
                {mobileMenuOpen ? (
                  <path d="M18 6 6 18M6 6l12 12" />
                ) : (
                  <path d="M4 7h16M4 12h16M4 17h16" />
                )}
              </svg>
            </button>
          </div>
        </div>

        {/* Floating Mobile / Tablet Dropdown Menu */}
        {mobileMenuOpen && (
          <nav
            aria-label="Mobile navigation"
            className="soft-card absolute inset-x-4 top-full z-40 mt-2 flex flex-col gap-1 rounded-2xl p-3 text-sm font-semibold md:hidden"
          >
            <Link
              href="/"
              onClick={() => setMobileMenuOpen(false)}
              className={`rounded-xl px-3.5 py-2.5 transition hover:bg-[var(--surface-inset)] ${
                pathname === "/" ? "text-[var(--brand-amber)]" : ""
              }`}
            >
              Home
            </Link>
            <Link
              href="/create-music/track-new"
              onClick={handleOpenCreateMusic}
              className={`rounded-xl px-3.5 py-2.5 transition hover:bg-[var(--surface-inset)] ${
                pathname?.startsWith("/create-music")
                  ? "text-[var(--brand-amber)]"
                  : ""
              }`}
            >
              Create Music
            </Link>
            <Link
              href="/#features"
              onClick={() => setMobileMenuOpen(false)}
              className="rounded-xl px-3.5 py-2.5 transition hover:bg-[var(--surface-inset)]"
            >
              Features
            </Link>
            <Link
              href="/#stories"
              onClick={() => setMobileMenuOpen(false)}
              className="rounded-xl px-3.5 py-2.5 transition hover:bg-[var(--surface-inset)]"
            >
              Stories
            </Link>
          </nav>
        )}
      </header>

      {/* Floating Bottom-Right Theme Switch for Mobile / Tablet */}
      <div className="fixed right-4 bottom-4 z-40 rounded-full shadow-lg md:hidden">
        <ThemeToggle />
      </div>

      <AuthModal
        open={authOpen}
        initialMode={authMode}
        onClose={() => setAuthOpen(false)}
      />
    </>
  );
}
