import { getAppConfig } from './storage.js';

function getSupabaseCreds() {
  const cfg = getAppConfig();
  const url = (cfg.supabaseUrl || '').trim().replace(/\/$/, '');
  const key = (cfg.supabaseAnonKey || '').trim();
  return url && key ? { url, key } : null;
}

export function isSupabaseConfigured() {
  return Boolean(getSupabaseCreds());
}

export async function supabaseSignUp(email, password) {
  const creds = getSupabaseCreds();
  if (!creds) throw new Error('Supabase URL and Anon Key are not configured in Settings.');
  const res = await fetch(`${creds.url}/auth/v1/signup`, {
    method: 'POST',
    headers: {
      apikey: creds.key,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ email, password }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.msg || data.error_description || 'Supabase signup failed.');
  return data;
}

export async function supabaseSignIn(email, password) {
  const creds = getSupabaseCreds();
  if (!creds) throw new Error('Supabase URL and Anon Key are not configured in Settings.');
  const res = await fetch(`${creds.url}/auth/v1/token?grant_type=password`, {
    method: 'POST',
    headers: {
      apikey: creds.key,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ email, password }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error_description || data.msg || 'Supabase login failed.');
  return data;
}

export async function syncTableToSupabase(table, rows, accessToken) {
  const creds = getSupabaseCreds();
  if (!creds || !accessToken || !rows.length) return { ok: false, skipped: true };
  const res = await fetch(`${creds.url}/rest/v1/${table}`, {
    method: 'POST',
    headers: {
      apikey: creds.key,
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
      Prefer: 'resolution=merge-duplicates',
    },
    body: JSON.stringify(rows),
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Sync ${table} failed (${res.status}): ${text}`);
  }
  return { ok: true };
}
