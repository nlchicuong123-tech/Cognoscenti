import { createHmac, randomBytes, randomInt, timingSafeEqual } from 'node:crypto';
import express from 'express';
import { createClient } from '@supabase/supabase-js';
import { supabaseAdmin } from '../lib/supabaseAdmin.js';

export const adminAuthRoutes = express.Router();

export function requireAdminSecret(req, res, next) {
  const expected = process.env.ADMIN_SECRET_CODE || '';
  const provided = req.get('x-admin-secret') || '';
  if (!expected) return res.status(401).json({ error: 'Admin access is not configured.' });

  const expectedBytes = Buffer.from(expected);
  const providedBytes = Buffer.from(provided);
  const comparable = Buffer.alloc(expectedBytes.length);
  providedBytes.copy(comparable, 0, 0, expectedBytes.length);
  const matches = providedBytes.length === expectedBytes.length && timingSafeEqual(comparable, expectedBytes);
  if (!matches) return res.status(401).json({ error: 'Invalid admin secret.' });
  return next();
}

const randomCode = (prefix) => {
  const alphabet = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
  const chunk = (length) => Array.from({ length }, () => alphabet[randomInt(alphabet.length)]).join('');
  return `${prefix}-${chunk(4)}-${chunk(2)}`;
};

const serviceUnavailable = (res) => {
  if (supabaseAdmin) return false;
  res.status(503).json({ error: 'Supabase is not configured.' });
  return true;
};

adminAuthRoutes.post('/auth/redeem-code', async (req, res) => {
  if (serviceUnavailable(res)) return;
  if (!process.env.ADMIN_SECRET_CODE) return res.status(503).json({ error: 'Access-code login is not configured.' });
  const code = String(req.body?.code || '').trim().toUpperCase();
  const requestedName = String(req.body?.displayName || '').trim().slice(0, 120);
  if (!code) return res.status(400).json({ error: 'Enter an access code.' });

  try {
    const { data: row, error } = await supabaseAdmin.from('access_codes').select('*').eq('code', code).maybeSingle();
    if (error) throw error;
    if (!row || !row.is_active || (row.expires_at && new Date(row.expires_at).getTime() < Date.now())) {
      return res.status(403).json({ error: 'Access code is invalid, expired, or disabled.' });
    }

    const email = `student-${row.id}@cognoscenti.local`;
    const password = `${createHmac('sha256', process.env.ADMIN_SECRET_CODE || '').update(row.id).digest('hex')}Aa1!`;
    const displayName = requestedName || row.label || row.code;
    let userId = row.claimed_user_id;

    if (!userId) {
      const { data: created, error: createError } = await supabaseAdmin.auth.admin.createUser({
        email,
        password,
        email_confirm: true,
        user_metadata: { display_name: displayName, access_code: row.code }
      });
      if (createError) throw createError;
      userId = created.user.id;
      const { error: claimError } = await supabaseAdmin.from('access_codes').update({
        claimed_user_id: userId,
        claimed_name: displayName,
        last_used_at: new Date().toISOString()
      }).eq('id', row.id).is('claimed_user_id', null);
      if (claimError) throw claimError;
    }

    const authKey = process.env.SUPABASE_ANON_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY || '';
    const authClient = createClient(process.env.SUPABASE_URL, authKey, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false }
    });
    const { data: signedIn, error: signInError } = await authClient.auth.signInWithPassword({ email, password });
    if (signInError || !signedIn.session) throw signInError || new Error('Sign-in did not return a session.');

    const { error: lastUsedError } = await supabaseAdmin.from('access_codes')
      .update({ last_used_at: new Date().toISOString() }).eq('id', row.id);
    if (lastUsedError) throw lastUsedError;
    return res.status(200).json({
      session: { access_token: signedIn.session.access_token, refresh_token: signedIn.session.refresh_token },
      user: signedIn.user,
      codeLabel: row.label
    });
  } catch (error) {
    console.error('[access-code] redemption failed:', error.message);
    return res.status(500).json({ error: 'Could not redeem this code. Please try again.' });
  }
});

adminAuthRoutes.get('/admin/codes', requireAdminSecret, async (_req, res) => {
  if (serviceUnavailable(res)) return;
  try {
    const { data, error } = await supabaseAdmin.from('access_codes').select('*').order('created_at', { ascending: false });
    if (error) throw error;
    return res.json({ codes: data || [] });
  } catch (error) {
    console.error('[admin-codes] list failed:', error.message);
    return res.status(500).json({ error: 'Could not load access codes.' });
  }
});

adminAuthRoutes.post('/admin/codes', requireAdminSecret, async (req, res) => {
  if (serviceUnavailable(res)) return;
  const count = Math.min(50, Math.max(1, Math.trunc(Number(req.body?.count) || 1)));
  const prefix = String(req.body?.prefix || 'COG').trim().toUpperCase();
  const label = String(req.body?.label || '').trim().slice(0, 160) || null;
  const rawExpiry = req.body?.expiresInDays;
  const expiresInDays = rawExpiry === '' || rawExpiry == null ? null : Number(rawExpiry);
  if (!/^[A-Z0-9]{2,10}$/.test(prefix)) return res.status(400).json({ error: 'Prefix must contain 2–10 letters or numbers.' });
  if (expiresInDays !== null && (!Number.isFinite(expiresInDays) || expiresInDays < 1 || expiresInDays > 3650)) {
    return res.status(400).json({ error: 'Expiration must be between 1 and 3650 days.' });
  }

  try {
    const expiresAt = expiresInDays === null ? null : new Date(Date.now() + expiresInDays * 86400000).toISOString();
    const rows = Array.from({ length: count }, () => ({ code: randomCode(prefix), label, expires_at: expiresAt }));
    const { data, error } = await supabaseAdmin.from('access_codes').insert(rows).select('*');
    if (error) throw error;
    return res.status(201).json({ codes: data || [] });
  } catch (error) {
    console.error('[admin-codes] create failed:', error.message);
    return res.status(500).json({ error: 'Could not create access codes.' });
  }
});

adminAuthRoutes.patch('/admin/codes/:id', requireAdminSecret, async (req, res) => {
  if (serviceUnavailable(res)) return;
  const changes = {};
  if (typeof req.body?.is_active === 'boolean') changes.is_active = req.body.is_active;
  if (typeof req.body?.label === 'string') changes.label = req.body.label.trim().slice(0, 160) || null;
  if (!Object.keys(changes).length) return res.status(400).json({ error: 'Provide is_active or label to update.' });

  try {
    const { data, error } = await supabaseAdmin.from('access_codes').update(changes).eq('id', req.params.id).select('*').maybeSingle();
    if (error) throw error;
    if (!data) return res.status(404).json({ error: 'Access code not found.' });
    return res.json({ code: data });
  } catch (error) {
    console.error('[admin-codes] update failed:', error.message);
    return res.status(500).json({ error: 'Could not update access code.' });
  }
});

adminAuthRoutes.delete('/admin/codes/:id', requireAdminSecret, async (req, res) => {
  if (serviceUnavailable(res)) return;
  try {
    const { data: row, error: readError } = await supabaseAdmin.from('access_codes')
      .select('id,is_active,claimed_user_id').eq('id', req.params.id).maybeSingle();
    if (readError) throw readError;
    if (!row) return res.status(404).json({ error: 'Access code not found.' });
    if (row.claimed_user_id && row.is_active) return res.status(409).json({ error: 'Only unused or revoked codes can be deleted.' });
    const { error } = await supabaseAdmin.from('access_codes').delete().eq('id', row.id);
    if (error) throw error;
    return res.status(204).end();
  } catch (error) {
    console.error('[admin-codes] delete failed:', error.message);
    return res.status(500).json({ error: 'Could not delete access code.' });
  }
});
