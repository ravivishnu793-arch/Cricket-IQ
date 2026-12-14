import { createClient } from "@supabase/supabase-js";

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

/** False while .env still holds the placeholders; the data layer then falls back to mock data. */
export const isSupabaseConfigured =
  !!url && !!key && !url.includes("YOUR-PROJECT") && !key.includes("YOUR-ANON");

export const supabase = isSupabaseConfigured
  ? createClient(url!, key!, { auth: { persistSession: true, autoRefreshToken: true } })
  : null;

export const supabaseUrl = isSupabaseConfigured ? url! : null;
export const supabaseKey = isSupabaseConfigured ? key! : null;
