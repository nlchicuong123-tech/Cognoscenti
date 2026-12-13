import { createClient } from '@supabase/supabase-js';
const env = import.meta.env || {};
const url = env.VITE_SUPABASE_URL;
const anonKey = env.VITE_SUPABASE_ANON_KEY;
export const supabase = url && anonKey ? createClient(url, anonKey) : null;
export const isSupabaseConfigured = Boolean(supabase);
export async function getSession() { if (!supabase) return null; const {data,error}=await supabase.auth.getSession(); if(error) throw error; return data.session; }
