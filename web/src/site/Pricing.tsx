import { Link } from 'react-router-dom';
import { ProsePage } from './Layout';

const rows: { label: string; trial: string; approved: string }[] = [
  { label: 'Leases processed', trial: '10 in total', approved: 'No account limit' },
  { label: 'Pages per run', trial: '50', approved: '50' },
  { label: 'Local models in your browser', trial: 'Included', approved: 'Included' },
  { label: 'Cloud extraction (after consent tick)', trial: 'Not available', approved: 'Included' },
  { label: 'Official DLD workbook export', trial: 'Included', approved: 'Included' },
  { label: 'Price', trial: 'Free', approved: 'Free' },
];

export default function Pricing() {
  return (
    <ProsePage
      title="Plans and limits"
      intro="quick-ejari is free and open source. There are two account states, and no payment is collected on this site."
    >
      <div className="overflow-x-auto rounded-xl border border-slate-200">
        <table className="w-full min-w-[520px] border-collapse text-left text-sm">
          <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
            <tr>
              <th className="px-4 py-3 font-medium"> </th>
              <th className="px-4 py-3 font-medium">Trial</th>
              <th className="px-4 py-3 font-medium">Approved</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.label} className="border-t border-slate-200">
                <th scope="row" className="px-4 py-3 font-normal text-slate-600">{r.label}</th>
                <td className="px-4 py-3 font-medium">{r.trial}</td>
                <td className="px-4 py-3 font-medium">{r.approved}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <section>
        <h2 className="text-base font-semibold">What each account state means</h2>
        <p className="mt-2">
          <strong>Trial.</strong> Anyone can create a trial account with an email link and an authenticator app.
          A trial account processes up to 10 leases in total and 50 pages in one run, using local models only.
          The counter is enforced by the service for cloud and app runs. Local processing happens inside your
          browser, so the limit is a product limit, not a technical wall.
        </p>
        <p className="mt-3">
          <strong>Approved.</strong> Approval removes the lease count and unlocks cloud extraction. It is granted
          by the owner by hand: email your account address and what you need it for. Cloud extraction still
          requires a consent tick for every run.
        </p>
      </section>

      <section>
        <h2 className="text-base font-semibold">What you pay</h2>
        <p className="mt-2">
          Nothing to this site. quick-ejari is MIT licensed and self-hosting is allowed. Government fees for an
          Ejari registration are paid by you, directly to DLD or its authorised trustee, and are not part of this
          tool. As of the December 2026 rules in this repository that is AED 177.75 online or AED 220 at a
          trustee, plus the 5 percent housing fee on the annual rent. Confirm the current amount with DLD before
          you submit.
        </p>
      </section>

      <section>
        <h2 className="text-base font-semibold">Ready to start</h2>
        <p className="mt-2">
          <Link className="font-semibold underline" to="/create-account">Create a trial account</Link> or{' '}
          <Link className="font-semibold underline" to="/sign-in">sign in</Link>. Questions about approval go to{' '}
          <a className="underline" href="mailto:ceo@propetl.com">ceo@propetl.com</a>.
        </p>
      </section>
    </ProsePage>
  );
}
