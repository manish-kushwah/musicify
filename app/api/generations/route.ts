import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function GET() {
  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    return NextResponse.json({ generations: [], credits: null });
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ generations: [], credits: null });
  }

  const [{ data: profile }, { data: generations }] = await Promise.all([
    supabase.from("profiles").select("credits").eq("id", user.id).maybeSingle(),
    supabase
      .from("generations")
      .select("id, track_id, kind, title, prompt, lyrics, genre, mood, musical_key, bpm, credits_used, created_at")
      .eq("user_id", user.id)
      .order("created_at", { ascending: false })
      .limit(12),
  ]);

  return NextResponse.json({
    credits: typeof profile?.credits === "number" ? profile.credits : 10,
    generations: generations ?? [],
  });
}
