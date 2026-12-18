import "server-only";

export interface LLMProviderConfig {
  provider: "groq" | "openai";
  endpoint: string;
  apiKey: string;
  model: string;
}

function readOptionalEnv(name: string): string | undefined {
  const value = process.env[name]?.trim();
  return value ? value : undefined;
}

/**
 * Returns validated server-side LLM configuration from environment variables.
 * Never exposes secret values in logs or error messages.
 */
export function getLLMConfig(): LLMProviderConfig | null {
  const groqKey = readOptionalEnv("GROQ_API_KEY");
  if (groqKey) {
    return {
      provider: "groq",
      endpoint:
        readOptionalEnv("GROQ_API_URL") ??
        "https://api.groq.com/openai/v1/chat/completions",
      apiKey: groqKey,
      model: readOptionalEnv("GROQ_MODEL") ?? "openai/gpt-oss-20b",
    };
  }

  const openaiKey = readOptionalEnv("OPENAI_API_KEY");
  if (openaiKey) {
    return {
      provider: "openai",
      endpoint:
        readOptionalEnv("OPENAI_API_URL") ??
        "https://api.openai.com/v1/chat/completions",
      apiKey: openaiKey,
      model: readOptionalEnv("OPENAI_MODEL") ?? "gpt-4o-mini",
    };
  }

  console.warn(
    "[env] Neither GROQ_API_KEY nor OPENAI_API_KEY is configured.",
  );
  return null;
}

export interface SupabaseEnvConfig {
  url: string;
  publishableKey: string;
}

export function getSupabaseEnv(): SupabaseEnvConfig | null {
  const url = readOptionalEnv("NEXT_PUBLIC_SUPABASE_URL");
  const publishableKey = readOptionalEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY");
  if (!url || !publishableKey) {
    return null;
  }
  return { url, publishableKey };
}
