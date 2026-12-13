import { createClient } from '@supabase/supabase-js';
import WebSocket from 'ws';

if (!globalThis.WebSocket) globalThis.WebSocket = WebSocket;

const url=process.env.SUPABASE_URL;
const key=process.env.SUPABASE_SERVICE_ROLE_KEY;
export const supabaseAdmin=url&&key?createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false},realtime:{transport:WebSocket}}):null;
export const supabaseAdminEnabled=Boolean(supabaseAdmin);
if(!supabaseAdminEnabled) console.warn('[backend] Supabase disabled: set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY to enable job routes.');
export function requireSupabaseAdmin(_req,res,next){if(!supabaseAdmin)return res.status(503).json({error:'Backend storage is not configured.'});next();}
