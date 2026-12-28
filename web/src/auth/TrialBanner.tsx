import { useEffect, useState } from 'react';
import { getQuota, Quota } from './api';

/**
 * Trial usage, stated plainly.
 *
 * The number comes from the server, not from local state, so a reload cannot
 * flatter the count. When the count is exhausted the message says what to do
 * rather than only what happened.
 */
export default function TrialBanner() {
  const [quota, setQuota] = useState<Quota | null>(null);

  useEffect(() => {
    let alive = true;
    void getQuota()
      .then((q) => {
        if (alive) setQuota(q);
      })
      .catch(() => {
        if (alive) setQuota(null);
      });
    return () => {
      alive = false;
    };
  }, []);

  if (!quota || quota.filesLimit === null) return null;

  const left = Math.max(0, quota.filesLimit - quota.filesUsed);
  const exhausted = left === 0;

  return (
    <div
      className={`border-b px-4 py-2 text-xs ${
        exhausted ? 'border-amber-300 bg-amber-50 text-amber-900' : 'border-slate-200 bg-slate-50 text-slate-600'
      }`}
    >
      <span className="font-medium">
        Trial account: {quota.filesUsed} of {quota.filesLimit} leases used
      </span>
      <span className="mx-2">·</span>
      <span>{quota.pagesPerRun} pages per run</span>
      <span className="mx-2">·</span>
      <span>cloud extraction needs approval, local models work now</span>
      {exhausted && (
        <span className="ml-2 font-medium">
          Trial limit reached. Email ceo@propetl.com from your account address to request approval for more leases.
        </span>
      )}
    </div>
  );
}
