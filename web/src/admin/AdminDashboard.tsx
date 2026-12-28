import { useCallback, useEffect, useState } from 'react';
import { adminAct, adminInvite, adminInvites, adminStats, adminUsers, AdminUser, Stats } from '../auth/api';
import { Alert, AlertDescription } from '../components/ui/alert';
import { Badge } from '../components/ui/badge';
import { Button } from '../components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../components/ui/card';
import { Input } from '../components/ui/input';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '../components/ui/table';

function statusVariant(status: string): 'success' | 'secondary' | 'warning' | 'danger' {
  if (status === 'approved') return 'success';
  if (status === 'trial') return 'secondary';
  if (status === 'pending') return 'warning';
  return 'danger';
}

export default function AdminDashboard() {
  const [stats, setStats] = useState<Stats | null>(null);
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [invites, setInvites] = useState<{ email: string; expires_at: string; used_at: string | null }[]>([]);
  const [days, setDays] = useState(14);
  const [email, setEmail] = useState('');
  const [link, setLink] = useState('');
  const [copied, setCopied] = useState(false);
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
    setCopied(false);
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

  const tiles: [string, string | number][] = [
    ['Runs total', num('runs_total')],
    ['Runs last 24h', num('runs_24h')],
    ['Active users 30d', num('active_30d')],
    ['Pending approval', num('pending')],
    ['Approved users', num('approved')],
    ['Errors', num('errors_total')],
    ['ETL exports', num('exports_total')],
    ['Execution p95', stats?.latency.p95 ? `${stats.latency.p95} ms` : 'n/a'],
  ];

  return (
    <main className="mx-auto max-w-6xl space-y-5 px-4 py-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">Administration</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Usage, timing and errors across this deployment. Counts only: no tenant data is stored to build this.
          </p>
        </div>
        <label className="flex items-center gap-2 text-sm">
          <span className="text-muted-foreground">Window</span>
          <select
            className="h-9 rounded-md border border-input bg-background px-2 text-sm"
            onChange={(e) => setDays(Number(e.target.value))}
            value={days}
          >
            {[7, 14, 30, 90].map((d) => (
              <option key={d} value={d}>
                {d} days
              </option>
            ))}
          </select>
        </label>
      </header>

      {error && (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      <section aria-label="Totals" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {tiles.map(([title, value]) => (
          <Card key={title}>
            <CardContent className="p-4">
              <p className="text-xs uppercase tracking-wide text-muted-foreground">{title}</p>
              <p className="mt-1 text-2xl font-semibold tabular-nums">{value}</p>
            </CardContent>
          </Card>
        ))}
      </section>

      <Card>
        <CardHeader>
          <CardTitle>Approval queue ({pending.length})</CardTitle>
          <CardDescription>
            Accounts with an authenticator waiting for review. An account without an authenticator cannot be approved.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {pending.length === 0 ? (
            <p className="text-sm text-muted-foreground">Nothing waiting.</p>
          ) : (
            <ul className="divide-y">
              {pending.map((u) => (
                <li className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0" key={u.id}>
                  <div>
                    <p className="text-sm font-medium">{u.email}</p>
                    <p className="text-xs text-muted-foreground">
                      {u.enrolled ? 'authenticator set up' : 'no authenticator yet, cannot be approved'} · requested{' '}
                      {new Date(u.created_at).toLocaleDateString()}
                    </p>
                  </div>
                  <div className="flex gap-2">
                    <Button disabled={busy || !u.enrolled} onClick={() => act(u.id, 'approve')} size="sm" type="button">
                      Approve
                    </Button>
                    <Button disabled={busy} onClick={() => act(u.id, 'reject')} size="sm" type="button" variant="outline">
                      Reject
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Invite an operator</CardTitle>
          <CardDescription>
            No email is sent. The link is single use, expires in 7 days, and only lets them set up an authenticator.
            Approval is a separate step.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="flex flex-wrap gap-2">
            <Input
              className="min-w-[16rem] flex-1"
              onChange={(e) => setEmail(e.target.value)}
              placeholder="operator@company.ae"
              type="email"
              value={email}
            />
            <Button disabled={busy || !email.includes('@')} onClick={mint} type="button">
              Create link
            </Button>
          </div>
          {link && (
            <div className="rounded-md border bg-muted/60 p-3">
              <p className="text-xs text-muted-foreground">Send this to them. It will not be shown again.</p>
              <code className="mt-1 block break-all text-xs">{link}</code>
              <Button
                className="mt-2"
                onClick={() => {
                  void navigator.clipboard.writeText(link);
                  setCopied(true);
                }}
                size="sm"
                type="button"
                variant="outline"
              >
                {copied ? 'Copied' : 'Copy'}
              </Button>
            </div>
          )}
          {invites.length > 0 && (
            <p className="text-xs text-muted-foreground">
              {invites.filter((i) => !i.used_at).length} unused of {invites.length} links
            </p>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Execution time and providers</CardTitle>
          <CardDescription>
            p50 {stats?.latency.p50 ?? 'n/a'} ms · p95 {stats?.latency.p95 ?? 'n/a'} ms · max {stats?.latency.max ?? 'n/a'}{' '}
            ms · sampled from the last {stats?.latency.sampled ?? 0} runs
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Provider</TableHead>
                <TableHead>Source</TableHead>
                <TableHead className="text-right">Runs</TableHead>
                <TableHead className="text-right">Avg ms</TableHead>
                <TableHead className="text-right">Errors</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {(stats?.byProvider ?? []).map((row) => (
                <TableRow key={`${row.provider}-${row.source}`}>
                  <TableCell className="whitespace-nowrap font-medium">{row.provider}</TableCell>
                  <TableCell>
                    {row.source === 'client_asserted' ? (
                      <Badge variant="outline" title="The browser reported this local run; the server cannot verify it.">
                        Reported by browser
                      </Badge>
                    ) : (
                      <span className="text-xs text-muted-foreground">Server measured</span>
                    )}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">{row.runs}</TableCell>
                  <TableCell className="text-right tabular-nums">{Math.round(Number(row.avg_ms) || 0)}</TableCell>
                  <TableCell className="text-right tabular-nums">{row.errors}</TableCell>
                </TableRow>
              ))}
              {!stats?.byProvider.length && (
                <TableRow>
                  <TableCell className="text-sm text-muted-foreground" colSpan={5}>
                    No runs recorded yet.
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Recent events</CardTitle>
          <CardDescription>Authentication, admin actions and errors. Newest first.</CardDescription>
        </CardHeader>
        <CardContent>
          <ul className="divide-y text-xs">
            {(stats?.recentErrors ?? []).map((e, index) => (
              <li className="flex flex-wrap gap-2 py-2 first:pt-0 last:pb-0" key={`${e.at}-${index}`}>
                <span className="whitespace-nowrap text-muted-foreground tabular-nums">
                  {new Date(e.at).toLocaleString()}
                </span>
                <span className="font-medium">{e.kind}</span>
                {e.code && <span className="font-mono">{e.code}</span>}
                {e.message && <span className="text-slate-600">{e.message}</span>}
              </li>
            ))}
            {!stats?.recentErrors.length && <li className="text-muted-foreground">Nothing logged yet.</li>}
          </ul>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Operators</CardTitle>
          <CardDescription>Every account on this deployment. Admin accounts cannot be suspended here.</CardDescription>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Email</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Runs</TableHead>
                <TableHead className="hidden sm:table-cell">Last login</TableHead>
                <TableHead className="text-right">Action</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {users.map((u) => (
                <TableRow key={u.id}>
                  <TableCell className="break-all">
                    {u.email}
                    {u.is_admin && (
                      <Badge className="ml-2" variant="brand">
                        admin
                      </Badge>
                    )}
                  </TableCell>
                  <TableCell>
                    <Badge variant={statusVariant(u.status)}>{u.status}</Badge>
                  </TableCell>
                  <TableCell className="text-right tabular-nums">{u.runs}</TableCell>
                  <TableCell className="hidden whitespace-nowrap text-xs text-muted-foreground tabular-nums sm:table-cell">
                    {u.last_login_at ? new Date(u.last_login_at).toLocaleString() : 'never'}
                  </TableCell>
                  <TableCell className="text-right">
                    {u.status === 'approved' ? (
                      <Button
                        disabled={busy || u.is_admin}
                        onClick={() => act(u.id, 'suspend')}
                        size="sm"
                        type="button"
                        variant="outline"
                      >
                        Suspend
                      </Button>
                    ) : u.status === 'pending' ? (
                      <span className="text-xs text-muted-foreground">use the queue above</span>
                    ) : u.status === 'trial' ? (
                      <Button
                        disabled={busy || !u.enrolled}
                        onClick={() => act(u.id, 'approve')}
                        size="sm"
                        title={u.enrolled ? 'Trial to full access' : 'no authenticator yet'}
                        type="button"
                        variant="outline"
                      >
                        Upgrade to full
                      </Button>
                    ) : (
                      <Button
                        disabled={busy || !u.enrolled}
                        onClick={() => act(u.id, 'reinstate')}
                        size="sm"
                        type="button"
                        variant="outline"
                      >
                        Reinstate
                      </Button>
                    )}
                  </TableCell>
                </TableRow>
              ))}
              {users.length === 0 && (
                <TableRow>
                  <TableCell className="text-sm text-muted-foreground" colSpan={5}>
                    No operators yet.
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <p className="text-xs text-muted-foreground">
        Generated {stats ? new Date(stats.generatedAt).toLocaleString() : 'loading'} · latency is measured per
        extraction run · browser reported local runs are labelled as such because the server cannot verify them.
      </p>
    </main>
  );
}
