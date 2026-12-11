import { createClient, type SupabaseClient } from "@supabase/supabase-js";

/** Base project URL (tolerates a pasted ".../rest/v1/" suffix). */
const rawUrl = (import.meta.env.VITE_SUPABASE_URL as string | undefined) ?? "";
const url = rawUrl.trim().replace(/\/rest\/v1\/?$/, "").replace(/\/$/, "");
const anonKey = ((import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined) ?? "").trim();

/** Null until both env vars are set — the app then falls back to the built-in /api server. */
export const supabase: SupabaseClient | null =
  url && anonKey ? createClient(url, anonKey, { auth: { persistSession: false } }) : null;

export const usingSupabase = supabase !== null;
