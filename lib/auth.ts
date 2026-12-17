"use client";

export interface AuthUser {
  id: string;
  name: string;
  email: string;
}

interface StoredUserRecord extends AuthUser {
  password: string;
}

const SESSION_KEY = "musicify.auth.session.v1";
const USERS_KEY = "musicify.auth.users.v1";

let cachedRawSession: string | null = null;
let cachedSessionUser: AuthUser | null = null;
const authListeners = new Set<() => void>();

export function getServerAuthSnapshot(): AuthUser | null {
  return null;
}

export function getClientAuthSnapshot(): AuthUser | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(SESSION_KEY);
    if (raw === cachedRawSession) return cachedSessionUser;
    cachedRawSession = raw;
    if (raw) {
      const parsed = JSON.parse(raw) as AuthUser;
      if (parsed && typeof parsed.email === "string") {
        cachedSessionUser = parsed;
        return cachedSessionUser;
      }
    }
  } catch {
    // Ignore storage errors
  }
  cachedSessionUser = null;
  return null;
}

export function subscribeAuthStore(listener: () => void): () => void {
  authListeners.add(listener);
  const onStorage = (e: StorageEvent) => {
    if (e.key === SESSION_KEY) listener();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    authListeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

function notifyAuthListeners(): void {
  for (const listener of authListeners) {
    listener();
  }
}

function getStoredUsers(): StoredUserRecord[] {
  try {
    const raw = window.localStorage.getItem(USERS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as StoredUserRecord[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function signUpUser(
  name: string,
  email: string,
  password: string,
): { ok: true; user: AuthUser } | { ok: false; error: string } {
  const cleanName = name.trim();
  const cleanEmail = email.trim().toLowerCase();
  if (!cleanName || !cleanEmail || password.length < 4) {
    return {
      ok: false,
      error: "Please enter your name, email, and a password (4+ characters).",
    };
  }

  const users = getStoredUsers();
  if (users.some((u) => u.email === cleanEmail)) {
    return { ok: false, error: "An account with this email already exists." };
  }

  const newUser: StoredUserRecord = {
    id: `user-${Date.now()}`,
    name: cleanName,
    email: cleanEmail,
    password,
  };

  try {
    window.localStorage.setItem(USERS_KEY, JSON.stringify([...users, newUser]));
    const sessionUser: AuthUser = {
      id: newUser.id,
      name: newUser.name,
      email: newUser.email,
    };
    const rawSession = JSON.stringify(sessionUser);
    cachedRawSession = rawSession;
    cachedSessionUser = sessionUser;
    window.localStorage.setItem(SESSION_KEY, rawSession);
    notifyAuthListeners();
    return { ok: true, user: sessionUser };
  } catch {
    return { ok: false, error: "Could not save account in this browser." };
  }
}

export function signInUser(
  email: string,
  password: string,
): { ok: true; user: AuthUser } | { ok: false; error: string } {
  const cleanEmail = email.trim().toLowerCase();
  const users = getStoredUsers();
  const match = users.find(
    (u) => u.email === cleanEmail && u.password === password,
  );
  if (!match) {
    return { ok: false, error: "Invalid email or password." };
  }

  const sessionUser: AuthUser = {
    id: match.id,
    name: match.name,
    email: match.email,
  };
  try {
    const rawSession = JSON.stringify(sessionUser);
    cachedRawSession = rawSession;
    cachedSessionUser = sessionUser;
    window.localStorage.setItem(SESSION_KEY, rawSession);
    notifyAuthListeners();
  } catch {
    // Ignore storage errors
  }
  return { ok: true, user: sessionUser };
}

export function signOutUser(): void {
  try {
    cachedRawSession = null;
    cachedSessionUser = null;
    window.localStorage.removeItem(SESSION_KEY);
    notifyAuthListeners();
  } catch {
    // Ignore storage errors
  }
}

export function generateRandomTrackId(): string {
  const chars = "abcdefghijklmnopqrstuvwxyz0123456789";
  let suffix = "";
  for (let i = 0; i < 6; i++) {
    suffix += chars[Math.floor(Math.random() * chars.length)];
  }
  return `track-${suffix}`;
}
