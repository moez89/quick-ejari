import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { getQuota, getRuns, Quota, RunRow } from '../auth/api';
import { Alert, AlertDescription, AlertTitle } from './ui/alert';
import { Badge } from './ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from './ui/card';
import { Progress } from './ui/progress';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from './ui/table';

const providerLabel: Record<string, string> = {
  local: 'Local model',
  'cloud:gemini': 'Cloud: Gemini',
  'cloud:llamacloud': 'Cloud: LlamaCloud',
  other: 'Other',
};

function when(iso: string): string {
  const d = new Date(iso.replace(' ', 'T') + (iso.includes('Z') ? '' : 'Z'));
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString(undefined, { month: 'short', day: '2-digit', hour: '2-digit', minute: '2-digit' });
}

function took(ms: number | null): string {
  if (ms === null || !Number.isFinite(ms)) return 'n/a';
  return ms < 1000 ? `${Math.round(ms)} ms` : `${(ms / 1000).toFixed(1)} s`;
}

/** Account limits and recent runs, read from the server so a reload cannot flatter the numbers. */
export default function AccountPanel() {
  const [quota, setQuota] = useState<Quota | null>(null);
  const [runs, setRuns] = useState<RunRow[] | null>(null);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setError('');
    try {
      const [q, r] = await Promise.all([getQuota(), getRuns()]);
      setQuota(q);
      setRuns(r.runs);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load account usage.');
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const isTrial = quota ? quota.filesLimit !== null : false;
  const used = quota?.filesUsed ?? 0;
  const limit = quota?.filesLimit ?? null;
  const exhausted = limit !== null && used >= limit;

  return (
    <section aria-label="Account" className="mx-auto max-w-5xl space-y-4 px-4 py-5">
      {error && (
        <Alert variant="warning">
          <AlertTitle>Account usage unavailable</AlertTitle>
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      <div className="grid gap-4 md:grid-cols-2">
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between gap-3">
              <CardTitle>Plan</CardTitle>
              {quota && (
                <Badge variant={isTrial ? 'secondary' : 'success'}>{isTrial ? 'Trial' : 'Approved'}</Badge>
              )}
            </div>
            <CardDescription>
              {quota
                ? isTrial
                  ? 'Local models only. Cloud extraction and more leases need approval.'
                  : 'Cloud extraction is available with a consent tick on each run.'
                : 'Checking your account limits.'}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            <div>
              <div className="flex items-baseline justify-between">
                <span className="text-muted-foreground">Leases processed</span>
                <span className="font-medium tabular-nums">
                  {limit === null ? `${used} · no limit` : `${used} of ${limit}`}
                </span>
              </div>
              {limit !== null && (
                <Progress className="mt-2" tone={exhausted ? 'warning' : 'default'} value={(used / limit) * 100} />
              )}
            </div>
            <div className="flex items-baseline justify-between">
              <span className="text-muted-foreground">Pages per run</span>
              <span className="font-medium tabular-nums">{quota?.pagesPerRun ?? 50}</span>
            </div>
            <p className="pt-1 text-xs text-muted-foreground">
              <Link className="underline" to="/pricing">
                What each state includes
              </Link>{' '}
              ·{' '}
              <Link className="underline" to="/help">
                Help
              </Link>
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>How the numbers are kept</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-sm text-muted-foreground">
            <p>Counts come from the server, not the browser, so a reload cannot reset them.</p>
            <p>
              Local runs happen inside your browser, so the lease count is a product limit rather than a technical
              wall. Cloud runs are refused outright once a trial is used up.
            </p>
          </CardContent>
        </Card>
      </div>

      {exhausted && (
        <Alert variant="warning">
          <AlertTitle>Trial limit reached</AlertTitle>
          <AlertDescription>
            Email{' '}
            <a className="underline" href="mailto:ceo@propetl.com">
              ceo@propetl.com
            </a>{' '}
            from your account address to request approval for more leases.
          </AlertDescription>
        </Alert>
      )}

      <Card>
        <CardHeader>
          <CardTitle>Recent runs</CardTitle>
          <CardDescription>
            Counts and timings only. No tenant names, identifiers, filenames or document contents are stored here.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {runs === null ? (
            <p className="text-sm text-muted-foreground">Loading recent runs.</p>
          ) : runs.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              No runs recorded yet. Add a contract packet below and the run will appear here.
            </p>
          ) : (
            <Table className="[&_td:first-child]:pl-0 [&_th:first-child]:pl-0 [&_td:last-child]:pr-0 [&_th:last-child]:pr-0">
              <TableHeader>
                <TableRow>
                  <TableHead className="hidden sm:table-cell">When</TableHead>
                  <TableHead>Reader</TableHead>
                  <TableHead className="text-right">Pages</TableHead>
                  <TableHead className="hidden text-right sm:table-cell">Time</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Recorded by</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {runs.map((r, i) => (
                  <TableRow key={`${r.createdAt}-${i}`}>
                    <TableCell className="hidden whitespace-nowrap align-top tabular-nums sm:table-cell">{when(r.createdAt)}</TableCell>
                    <TableCell className="whitespace-nowrap align-top">
                      <span className="font-medium">{providerLabel[r.provider] ?? r.provider}</span>
                      {r.model && <span className="block text-xs text-muted-foreground">{r.model}</span>}
                    </TableCell>
                    <TableCell className="whitespace-nowrap text-right align-top tabular-nums">{r.pages ?? 'n/a'}</TableCell>
                    <TableCell className="hidden whitespace-nowrap text-right align-top tabular-nums sm:table-cell">{took(r.durationMs).replace(' ', '\u00a0')}</TableCell>
                    <TableCell className="align-top">
                      <Badge variant={r.status === 'ok' ? 'success' : r.status === 'cancelled' ? 'secondary' : 'danger'}>
                        {r.status === 'ok' ? 'Completed' : r.status === 'cancelled' ? 'Cancelled' : 'Failed'}
                      </Badge>
                      {r.errorCode && <span className="ml-2 text-xs text-muted-foreground">{r.errorCode}</span>}
                    </TableCell>
                    <TableCell className="align-top">
                      {r.source === 'server' ? (
                        <span className="text-xs text-muted-foreground">Server</span>
                      ) : (
                        <Badge variant="outline" title="The browser reported this local run; the server cannot verify it.">
                          Reported by browser
                        </Badge>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </section>
  );
}
