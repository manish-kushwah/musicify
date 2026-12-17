"use client";

import { useEffect, useId, useRef, useState } from "react";
import { signInUser, signUpUser } from "@/lib/auth";

export type AuthMode = "signin" | "signup";

interface AuthModalProps {
  open: boolean;
  initialMode: AuthMode;
  onClose: () => void;
}

export function AuthModal({ open, initialMode, onClose }: AuthModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const [modeOverride, setModeOverride] = useState<AuthMode | null>(null);
  const mode = modeOverride ?? initialMode;
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);

  const handleClose = () => {
    setModeOverride(null);
    setError(null);
    onClose();
  };

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const result =
      mode === "signup"
        ? signUpUser(name, email, password)
        : signInUser(email, password);

    if (!result.ok) {
      setError(result.error);
      return;
    }

    setName("");
    setEmail("");
    setPassword("");
    handleClose();
  };

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      onClose={handleClose}
      onCancel={(e) => {
        e.preventDefault();
        handleClose();
      }}
      {...({ closedby: "any" } as Record<string, string>)}
      className="soft-card m-auto w-[min(92vw,25rem)] rounded-3xl p-6 text-[var(--text-primary)] backdrop:bg-black/40 backdrop:backdrop-blur-xs"
    >
      <div className="flex items-center justify-between">
        <h1 id={titleId} className="font-display text-2xl font-bold tracking-tight">
          {mode === "signup" ? "Create your account" : "Welcome back"}
        </h1>
        <button
          type="button"
          onClick={handleClose}
          aria-label="Close dialog"
          className="rounded-full px-2.5 py-1 text-sm font-semibold text-[var(--text-muted)] transition hover:bg-[var(--surface-subtle)]"
        >
          ✕
        </button>
      </div>

      <p className="mt-1 text-sm text-[var(--text-muted)]">
        {mode === "signup"
          ? "Save your tracks and compose across sessions."
          : "Sign in to continue your Musicify tracks."}
      </p>

      <form onSubmit={handleSubmit} className="mt-5 space-y-3.5">
        {mode === "signup" && (
          <div>
            <label
              htmlFor="auth-name"
              className="mb-1 block text-xs font-semibold text-[var(--text-muted)]"
            >
              Your Name
            </label>
            <input
              id="auth-name"
              type="text"
              required
              autoComplete="name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Alex Rivera"
              className="soft-input w-full rounded-xl px-3.5 py-2.5 text-sm"
            />
          </div>
        )}

        <div>
          <label
            htmlFor="auth-email"
            className="mb-1 block text-xs font-semibold text-[var(--text-muted)]"
          >
            Email Address
          </label>
          <input
            id="auth-email"
            type="email"
            required
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@musicify.studio"
            className="soft-input w-full rounded-xl px-3.5 py-2.5 text-sm"
          />
        </div>

        <div>
          <label
            htmlFor="auth-password"
            className="mb-1 block text-xs font-semibold text-[var(--text-muted)]"
          >
            Password
          </label>
          <input
            id="auth-password"
            type="password"
            required
            minLength={4}
            autoComplete={mode === "signup" ? "new-password" : "current-password"}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="••••••••"
            className="soft-input w-full rounded-xl px-3.5 py-2.5 text-sm"
          />
        </div>

        {error && (
          <p role="alert" className="text-xs font-medium text-[var(--danger-text)]">
            {error}
          </p>
        )}

        <button
          type="submit"
          className="btn-amber w-full rounded-lg py-2.5 text-sm font-semibold"
        >
          {mode === "signup" ? "Sign Up" : "Sign In"}
        </button>
      </form>

      <div className="mt-4 text-center text-xs text-[var(--text-muted)]">
        {mode === "signup" ? (
          <>
            Already have an account?{" "}
            <button
              type="button"
              onClick={() => {
                setModeOverride("signin");
                setError(null);
              }}
              className="font-semibold text-[var(--brand-amber)] hover:underline"
            >
              Sign In
            </button>
          </>
        ) : (
          <>
            New to Musicify?{" "}
            <button
              type="button"
              onClick={() => {
                setModeOverride("signup");
                setError(null);
              }}
              className="font-semibold text-[var(--brand-amber)] hover:underline"
            >
              Sign Up
            </button>
          </>
        )}
      </div>
    </dialog>
  );
}
