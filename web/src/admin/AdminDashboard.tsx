import { useCallback, useEffect, useState } from 'react';
import { adminAct, adminInvite, adminInvites, adminStats, adminUsers, AdminUser, Stats } from '../auth/api';

const card = 'rounded border border-slate-200 p-4';
const label = 'text-xs uppercase tracking-wide text-slate-500';

export default function AdminDashboard() {
  const [stats, setStats] = useState<Stats | null>(null);
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [invites, setInvites] = useState<{ email: string; expires_at: string; used_at: string | null }[]>([]);
  const [days, setDays] = useState(14);
  const [email, setEmail] = useState('');
  const [link, setLink] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setError('');
    try {
      const [s, u, i] = await Promise.all([adminStats(days), adminUsers(), adminInvites()]);
      setStats(s);
      setUsers(u.users);
      setInvites(i.invites);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load the dashboard.');
    }
  }, [days]);

  useEffect(() => {
    void load();
  }, [load]);

  const act = async (userId: string, action: string) => {
    setBusy(true);
    setError('');
    try {
      await adminAct(userId, action);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'That action failed.');
    } finally {
      setBusy(false);
    }
  };

  const mint = async () => {
    setBusy(true);
    setError('');
    setLink('');
    try {
      const out = await adminInvite(email.trim());
      setLink(out.link);
      setEmail('');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create the invite.');
    } finally {
      setBusy(false);
    }
  };

  const pending = users.filter((u) => u.status === 'pending');
  const t = stats?.totals ?? {};
  const num = (key: string) => Number(t[key] ?? 0);

  return (
    <div className="mx-auto max-w-6xl space-y-6 p-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold">Administration</h1>
          <p className="text-sm text-slate-600">
            Usage, timing and errors across this deployment. Counts only: no tenant data is stored to build this.
          </p>
        </div>
        <label className="text-sm">
          Window{' '}
          <select
            className="rounded border border-slate-300 px-2 py-1"
            value={days}
            onChange={(e) => setDays(Number(e.target.value))}
          >
            {[7, 14, 30, 90].map((d) => (
              <option key={d} value={d}>
                {d} days
              </option>
            ))}
          </select>
        </label>
      </header>

      {error && <p className="rounded border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">{error}</p>}

      <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {[
          ['Runs total', num('runs_total')],
          ['Runs last 24h', num('runs_24h')],
          ['Active users 30d', num('active_30d')],
          ['Pending approval', num('pending')],
          ['Approved users', num('approved')],
          ['Errors', num('errors_total')],
          ['ETL exports', num('exports_total')],
          ['Execution p95', stats?.latency.p95 ? `${stats.latency.p95} ms` : 'n/a'],
        ].map(([title, value]) => (
          <div className={card} key={String(title)}>
            <p className={label}>{title}</p>
            <p className="mt-1 text-2xl font-semibold">{value}</p>
          </div>
        ))}
      </section>

      <section className={card}>
        <h2 className="text-sm font-semibold">Approval queue ({pending.length})</h2>
        {pending.length === 0 ? (
          <p className="mt-2 text-sm text-slate-600">Nothing waiting.</p>
        ) : (
          <ul className="mt-3 divide-y divide-slate-100">
            {pending.map((u) => (
              <li className="flex flex-wrap items-center justify-between gap-3 py-2" key={u.id}>
                <div>
                  <p className="text-sm font-medium">{u.email}</p>
                  <p className="text-xs text-slate-500">
                    {u.enrolled ? 'authenticator set up' : 'no authenticator yet, cannot be approved'} · requested{' '}
                    {new Date(u.created_at).toLocaleDateString()}
                  </p>
                </div>
                <div className="flex gap-2">
                  <button
                    className="rounded bg-slate-900 px-3 py-1 text-xs text-white disabled:opacity-40"
                    disabled={busy || !u.enrolled}
                    onClick={() => act(u.id, 'approve')}
                    type="button"
                  >
                    Approve
                  </button>
                  <button
                    className="rounded border border-slate-300 px-3 py-1 text-xs disabled:opacity-40"
                    disabled={busy}
                    onClick={() => act(u.id, 'reject')}
                    type="button"
                  >
                    Reject
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className={card}>
        <h2 className="text-sm font-semibold">Invite an operator</h2>
        <p className="mt-1 text-xs text-slate-500">
          No email is sent. The link is single use, expires in 7 days, and only lets them set up an authenticator.
          Approval is a separate step below.
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          <input
            className="min-w-[16rem] flex-1 rounded border border-slate-300 px-3 py-2 text-sm"
            placeholder="operator@company.ae"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
          <button
            className="rounded bg-slate-900 px-3 py-2 text-sm text-white disabled:opacity-40"
            disabled={busy || !email.includes('@')}
            onClick={mint}
            type="button"
          >
            Create link
          </button>
        </div>
        {link && (
          <div className="mt-3 rounded bg-slate-50 p-3">
            <p className="text-xs text-slate-500">Send this to them. It will not be shown again.</p>
            <code className="mt-1 block break-all text-xs">{link}</code>
            <button
              className="mt-2 rounded border border-slate-300 px-2 py-1 text-xs"
              onClick={() => void navigator.clipboard.writeText(link)}
              type="button"
            >
              Copy
            </button>
          </div>
        )}
        {invites.length > 0 && (
          <p className="mt-3 text-xs text-slate-500">
            {invites.filter((i) => !i.used_at).length} unused of {invites.length} links
          </p>
        )}
      </section>

      <section className={card}>
        <h2 className="text-sm font-semibold">Execution time and providers</h2>
        <p className="mt-1 text-xs text-slate-500">
          p50 {stats?.latency.p50 ?? 'n/a'} ms · p95 {stats?.latency.p95 ?? 'n/a'} ms · max{' '}
          {stats?.latency.max ?? 'n/a'} ms · sampled from the last {stats?.latency.sampled ?? 0} runs
        </p>
        <table className="mt-3 w-full text-sm">
          <thead>
            <tr className="text-left text-xs uppercase text-slate-500">
              <th className="py-1">Provider</th>
              <th className="py-1">Source</th>
              <th className="py-1">Runs</th>
              <th className="py-1">Avg ms</th>
              <th className="py-1">Errors</th>
            </tr>
          </thead>
          <tbody>
            {(stats?.byProvider ?? []).map((row) => (
              <tr className="border-t border-slate-100" key={`${row.provider}-${row.source}`}>
                <td className="py-1">{row.provider}</td>
                <td className="py-1 text-xs text-slate-500">
                  {row.source === 'client_asserted' ? 'reported by browser' : 'server measured'}
                </td>
                <td className="py-1">{row.runs}</td>
                <td className="py-1">{Math.round(Number(row.avg_ms) || 0)}</td>
                <td className="py-1">{row.errors}</td>
              </tr>
            ))}
            {!stats?.byProvider.length && (
              <tr>
                <td className="py-2 text-sm text-slate-500" colSpan={5}>
                  No runs recorded yet.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </section>

      <section className={card}>
        <h2 className="text-sm font-semibold">Recent events</h2>
        <ul className="mt-2 space-y-1 text-xs">
          {(stats?.recentErrors ?? []).map((e, index) => (
            <li className="flex flex-wrap gap-2 border-t border-slate-100 py-1" key={`${e.at}-${index}`}>
              <span className="text-slate-500">{new Date(e.at).toLocaleString()}</span>
              <span className="font-medium">{e.kind}</span>
              {e.code && <span className="font-mono">{e.code}</span>}
              {e.message && <span className="text-slate-600">{e.message}</span>}
            </li>
          ))}
          {!stats?.recentErrors.length && <li className="py-1 text-slate-500">Nothing logged yet.</li>}
        </ul>
      </section>

      <section className={card}>
        <h2 className="text-sm font-semibold">Operators</h2>
        <table className="mt-3 w-full text-sm">
          <thead>
            <tr className="text-left text-xs uppercase text-slate-500">
              <th className="py-1">Email</th>
              <th className="py-1">Status</th>
              <th className="py-1">Runs</th>
              <th className="py-1">Last login</th>
              <th className="py-1">Action</th>
            </tr>
          </thead>
          <tbody>
            {users.map((u) => (
              <tr className="border-t border-slate-100" key={u.id}>
                <td className="py-1">
                  {u.email}
                  {u.is_admin && <span className="ml-2 rounded bg-slate-100 px-1 text-xs">admin</span>}
                </td>
                <td className="py-1">{u.status}</td>
                <td className="py-1">{u.runs}</td>
                <td className="py-1 text-xs text-slate-500">
                  {u.last_login_at ? new Date(u.last_login_at).toLocaleString() : 'never'}
                </td>
                <td className="py-1">
                  {u.status === 'approved' ? (
                    <button
                      className="rounded border border-slate-300 px-2 py-1 text-xs"
                      disabled={busy || u.is_admin}
                      onClick={() => act(u.id, 'suspend')}
                      type="button"
                    >
                      Suspend
                    </button>
                  ) : u.status === 'pending' ? (
                    <span className="text-xs text-slate-500">use the queue above</span>
                  ) : u.status === 'trial' ? (
                    <button
                      className="rounded border border-slate-300 px-2 py-1 text-xs"
                      disabled={busy || !u.enrolled}
                      onClick={() => act(u.id, 'approve')}
                      title={u.enrolled ? 'Trial to full access' : 'no authenticator yet'}
                      type="button"
                    >
                      Upgrade to full
                    </button>
                  ) : (
                    <button
                      className="rounded border border-slate-300 px-2 py-1 text-xs"
                      disabled={busy || !u.enrolled}
                      onClick={() => act(u.id, 'reinstate')}
                      type="button"
                    >
                      Reinstate
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <p className="text-xs text-slate-500">
        Generated {stats ? new Date(stats.generatedAt).toLocaleString() : 'loading'} · latency is measured per
        extraction run · browser reported local runs are labelled as such because the server cannot verify them.
      </p>
    </div>
  );
}
