import { createClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

export const isSupabaseConfigured = Boolean(url && anon);
export const supabase = isSupabaseConfigured
  ? createClient(url!, anon!, { auth: { persistSession: true, autoRefreshToken: true } })
  : null;

export type RecordType = "생물 관찰" | "주민 인터뷰" | "학생 해설" | "자연의 소리" | "생태 이야기";
export type EcoRecord = {
  id: string; title: string; record_type: RecordType; subject_name: string;
  category: string | null; observed_at: string; latitude: number | null; longitude: number | null;
  description: string; author_alias: string; status: "pending" | "approved" | "rejected";
  place?: { name: string } | null; media?: { id:string; media_type:string; source_type:string; storage_path:string|null; external_url:string|null; title:string|null }[];
};

export async function getProfile() {
  if (!supabase) return null;
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return null;
  const { data } = await supabase.from("profiles").select("user_id,class_id,display_name,role").eq("user_id", user.id).maybeSingle();
  return data;
}

export async function mediaUrl(path: string) {
  if (!supabase) return null;
  const { data } = await supabase.storage.from("ecology-media").createSignedUrl(path, 60 * 15);
  return data?.signedUrl ?? null;
}
