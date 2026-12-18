"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  credits: number;
}

export const AUTH_QUERY_KEY = ["auth-session"] as const;

export async function fetchAuthSession(): Promise<AuthUser | null> {
  const supabase = getSupabaseBrowserClient();
  if (!supabase) return null;

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return null;

  const { data: profile } = await supabase
    .from("profiles")
    .select("name, email, credits")
    .eq("id", user.id)
    .maybeSingle();

  const fallbackName =
    (user.user_metadata?.name as string | undefined) ||
    user.email?.split("@")[0] ||
    "Creator";

  return {
    id: user.id,
    name: profile?.name || fallbackName,
    email: profile?.email || user.email || "",
    credits: typeof profile?.credits === "number" ? profile.credits : 10,
  };
}

export function useAuthUser() {
  return useQuery({
    queryKey: AUTH_QUERY_KEY,
    queryFn: fetchAuthSession,
  });
}

export function useUpdateCredits() {
  const queryClient = useQueryClient();
  return (credits: number) => {
    queryClient.setQueryData<AuthUser | null>(AUTH_QUERY_KEY, (prev) =>
      prev ? { ...prev, credits } : prev,
    );
  };
}

export function useSignOut() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      const supabase = getSupabaseBrowserClient();
      if (supabase) {
        await supabase.auth.signOut();
      }
    },
    onSuccess: () => {
      queryClient.setQueryData(AUTH_QUERY_KEY, null);
      queryClient.removeQueries({ queryKey: ["generations"] });
    },
  });
}

export async function signUpUser(
  name: string,
  email: string,
  password: string,
): Promise<{ ok: true; user: AuthUser; message?: string } | { ok: false; error: string }> {
  const cleanName = name.trim();
  const cleanEmail = email.trim().toLowerCase();
  if (!cleanName || !cleanEmail || password.length < 6) {
    return {
      ok: false,
      error: "Please enter your name, email, and a password (6+ characters).",
    };
  }

  const supabase = getSupabaseBrowserClient();
  if (!supabase) {
    return {
      ok: false,
      error: "Supabase is not configured. Add NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY.",
    };
  }

  const { data, error } = await supabase.auth.signUp({
    email: cleanEmail,
    password,
    options: {
      data: { name: cleanName },
    },
  });

  if (error) {
    return { ok: false, error: error.message };
  }

  if (!data.session) {
    return {
      ok: true,
      user: {
        id: data.user?.id ?? "",
        name: cleanName,
        email: cleanEmail,
        credits: 10,
      },
      message: "Account created! Please check your email to confirm, then sign in.",
    };
  }

  const synced = await fetchAuthSession();
  return {
    ok: true,
    user: synced ?? {
      id: data.user?.id ?? "",
      name: cleanName,
      email: cleanEmail,
      credits: 10,
    },
  };
}

export async function signInUser(
  email: string,
  password: string,
): Promise<{ ok: true; user: AuthUser } | { ok: false; error: string }> {
  const cleanEmail = email.trim().toLowerCase();
  const supabase = getSupabaseBrowserClient();
  if (!supabase) {
    return {
      ok: false,
      error: "Supabase is not configured. Add NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY.",
    };
  }

  const { error } = await supabase.auth.signInWithPassword({
    email: cleanEmail,
    password,
  });

  if (error) {
    return { ok: false, error: error.message };
  }

  const synced = await fetchAuthSession();
  if (!synced) {
    return { ok: false, error: "Could not load user profile." };
  }
  return { ok: true, user: synced };
}

export function generateRandomTrackId(): string {
  const chars = "abcdefghijklmnopqrstuvwxyz0123456789";
  let suffix = "";
  for (let i = 0; i < 6; i++) {
    suffix += chars[Math.floor(Math.random() * chars.length)];
  }
  return `track-${suffix}`;
}
