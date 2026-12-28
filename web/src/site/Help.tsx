import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ProsePage } from './Layout';

const faqs: { q: string; a: ReactNode }[] = [
  {
    q: 'How do I create an account?',
    a: (
      <>
        Go to <Link className="underline" to="/create-account">Create account</Link> and enter your email. We send
        a single use link that expires in 30 minutes. Opening it lets you set up an authenticator app, and the
        account is created at that point, not when the address is typed. You then save 10 recovery codes and sign
        in with your email plus a 6-digit code.
      </>
    ),
  },
  {
    q: 'I lost my authenticator. What now?',
    a: (
      <>
        Use one of the 10 recovery codes you saved when you set it up. Each code is 10 characters and works once.
        Enter it in the same code field as the 6-digit code. If you lost the authenticator and the recovery codes,
        email <a className="underline" href="mailto:ceo@propetl.com">ceo@propetl.com</a> from the address on the
        account and ask for an authenticator reset. The owner clears the authenticator and issues a fresh single
        use link, so only use this path when you can prove the address is yours.
      </>
    ),
  },
  {
    q: 'Why does sign in say the email or code is incorrect?',
    a: 'The message is the same whether the address is unknown or the code is wrong, so sign in cannot be used to discover who has an account. Check the code is current (the 6 digits change every 30 seconds), and that your device clock is accurate. Too many wrong attempts pause sign in for that address and network for a while.',
  },
  {
    q: 'What counts against my trial?',
    a: 'A trial account can process 10 leases in total and 50 pages per run, with local models only. Cloud extraction needs an approved account. See Plans and limits.',
  },
  {
    q: 'What does approved change?',
    a: 'Approval removes the lease count and unlocks cloud extraction, which still requires a consent tick on every run. Ask by email from your account address.',
  },
  {
    q: 'Was my document sent anywhere?',
    a: 'Not unless you ticked consent for cloud extraction on an approved account. Local models read files inside your browser. The page explains what leaves your browser before a cloud run, and the run record keeps counts and timings only.',
  },
  {
    q: 'A field is blank. Did the tool miss it?',
    a: 'Possibly. A blank field means nothing was read with enough confidence, or the documents did not carry that value. Blank is left blank on purpose so you fill or confirm it yourself. Every value in the form shows where it came from: document and page, typed by you, or demo data.',
  },
  {
    q: 'Why did a check pass or fail?',
    a: 'Each line in the validation report names the rule code and the document and field it came from. Warning means review it. Error means it will very likely be rejected at upload. Nothing is auto-corrected.',
  },
  {
    q: 'Does the tool submit to Ejari or DLD?',
    a: 'No. It exports the official DLD bulk upload workbook for your own authorised operator account to upload. Every registration waits for a human approval before export.',
  },
  {
    q: 'Is this an official DLD service?',
    a: 'No. It is independent open source software, not affiliated with or endorsed by the Dubai Land Department or Ejari.',
  },
];

export default function Help() {
  return (
    <ProsePage title="Help" intro="Accounts, sign in, lost authenticator, limits and how checks work.">
      <nav aria-label="On this page" className="rounded-lg border border-slate-200 bg-slate-50 p-4">
        <ol className="list-decimal space-y-1 pl-5">
          {faqs.map((f) => (
            <li key={f.q}>
              <a className="underline" href={`#${slug(f.q)}`}>{f.q}</a>
            </li>
          ))}
        </ol>
      </nav>

      <div className="space-y-8">
        {faqs.map((f) => (
          <section key={f.q} id={slug(f.q)}>
            <h2 className="text-base font-semibold">{f.q}</h2>
            <p className="mt-2">{f.a}</p>
          </section>
        ))}
      </div>

      <section className="rounded-xl border border-slate-200 p-4">
        <h2 className="text-base font-semibold">Glossary</h2>
        <dl className="mt-3 space-y-3">
          <div>
            <dt className="font-medium">Packet</dt>
            <dd className="text-slate-600">The signed contract plus the tenant documents for one lease.</dd>
          </div>
          <div>
            <dt className="font-medium">Local model</dt>
            <dd className="text-slate-600">A text reader that runs in your browser, so documents stay on your computer.</dd>
          </div>
          <div>
            <dt className="font-medium">Cloud extraction</dt>
            <dd className="text-slate-600">An optional third-party text reader that runs only after you tick consent on an approved account.</dd>
          </div>
          <div>
            <dt className="font-medium">Pages per run</dt>
            <dd className="text-slate-600">How many document pages are read in one go. The limit is 50.</dd>
          </div>
          <div>
            <dt className="font-medium">Bulk upload workbook</dt>
            <dd className="text-slate-600">The official DLD Excel template that this tool fills, one row per contract.</dd>
          </div>
        </dl>
      </section>

      <section>
        <h2 className="text-base font-semibold">Still stuck</h2>
        <p className="mt-2">
          Email <a className="underline" href="mailto:ceo@propetl.com">ceo@propetl.com</a> from the address on your
          account. Never send real tenant documents or identifiers in an email.
        </p>
      </section>
    </ProsePage>
  );
}

function slug(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}
