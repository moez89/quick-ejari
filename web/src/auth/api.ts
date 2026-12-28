/** Thin client for the auth and admin endpoints. Cookies carry the session. */

export type SessionUser = { email: string; status: string; isAdmin: boolean };

async function call<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, {
    credentials: 'same-origin',
    headers: { 'content-type': 'application/json' },
    ...init,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data?.error ?? `Request failed (${res.status})`);
  return data as T;
}

export const me = () => call<{ user: SessionUser | null }>('/api/auth/me').then((d) => d.user);

export const login = (email: string, code: string) =>
  call<{ ok: true; email: string }>('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email, code }),
  });

export const logout = () => call('/api/auth/logout', { method: 'POST' });

export type SignupResult = { mailConfigured: boolean; reason?: string };

/** Asks for a sign-in link. Never reveals whether the address already exists. */
export const requestSignup = (email: string) =>
  call<SignupResult>('/api/auth/signup', { method: 'POST', body: JSON.stringify({ email }) });

export type Quota = {
  status: string;
  filesUsed: number;
  filesLimit: number | null;
  pagesPerRun: number;
};

export const getQuota = () => call<Quota>('/api/quota');

export type RunRow = {
  createdAt: string;
  provider: string;
  model: string | null;
  source: 'server' | 'client_asserted';
  pages: number | null;
  bytes: number | null;
  durationMs: number | null;
  status: 'ok' | 'error' | 'cancelled';
  errorCode: string | null;
  exported: boolean;
};

export const getRuns = () => call<{ runs: RunRow[] }>('/api/runs');
export const consumeQuota = (files: number) =>
  call<Quota>('/api/quota', { method: 'POST', body: JSON.stringify({ files }) });

export type EnrolStart = { email: string; alreadyEnrolled: boolean; secret?: string; otpauth?: string };

export const enrolStart = (token: string) =>
  call<EnrolStart>('/api/auth/enroll', { method: 'POST', body: JSON.stringify({ token, action: 'start' }) });

export const enrolConfirm = (token: string, code: string) =>
  call<{ recoveryCodes: string[]; status: string }>('/api/auth/enroll', {
    method: 'POST',
    body: JSON.stringify({ token, action: 'confirm', code }),
  });

export type AdminUser = {
  id: string;
  email: string;
  status: string;
  is_admin: boolean;
  enrolled: boolean;
  runs: number;
  created_at: string;
  last_login_at: string | null;
};

export type Stats = {
  totals: Record<string, number>;
  latency: { p50: number | null; p95: number | null; max: number | null; sampled: number };
  byProvider: { provider: string; source: string; runs: number; avg_ms: number; errors: number }[];
  byStatus: { status: string; n: number }[];
  series: { day: string; runs: number; errors: number; avg_ms: number }[];
  recentErrors: { at: string; kind: string; code: string | null; message: string | null; user_id: string | null }[];
  users: { email: string; status: string; runs: number; last_run: string | null; avg_ms: number | null }[];
  generatedAt: string;
};

export const adminUsers = () => call<{ users: AdminUser[] }>('/api/admin/users');
export const adminStats = (days = 14) => call<Stats>(`/api/admin/stats?days=${days}`);
export const adminAct = (userId: string, action: string) =>
  call<{ userId: string; status: string }>('/api/admin/users', {
    method: 'POST',
    body: JSON.stringify({ userId, action }),
  });
export const adminInvite = (email: string) =>
  call<{ link: string; email: string; expiresAt: string }>('/api/admin/invites', {
    method: 'POST',
    body: JSON.stringify({ email }),
  });
export const adminInvites = () =>
  call<{ invites: { email: string; expires_at: string; used_at: string | null; status: string | null }[] }>(
    '/api/admin/invites',
  );
