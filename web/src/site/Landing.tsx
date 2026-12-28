import { Link } from 'react-router-dom';
import { ArrowRight, CheckCircle2, FileSpreadsheet, FileText, Lock, ShieldAlert } from 'lucide-react';

const steps = [
  {
    icon: FileText,
    title: '1. Add the signed contract and tenant documents',
    body: "Upload the signed lease plus the tenant's passport, visa page, Emirates ID and bank statement or cheque. A set of documents for one lease is what we call a packet. You can work on one packet at a time.",
  },
  {
    icon: CheckCircle2,
    title: '2. The fields are filled and checked',
    body: 'The tool reads the documents and fills the Ejari contract fields. It then checks them against DLD rules and the official DLD value lists, and shows which document and which field drove every pass, warning and error. It never changes a value silently.',
  },
  {
    icon: FileSpreadsheet,
    title: '3. You review, approve and export',
    body: 'Every contract waits for your approval. Export fills the official DLD bulk upload workbook, one row per contract, ready for the bulk upload path your own authorised operator account uses. Nothing is submitted by this tool.',
  },
];

export default function Landing() {
  return (
    <main>
      <section className="border-b border-slate-200 bg-slate-50">
        <div className="mx-auto grid max-w-5xl gap-10 px-4 py-14 md:grid-cols-2 md:items-center">
          <div>
            <p className="inline-flex items-center gap-2 rounded-full border border-slate-300 bg-white px-3 py-1 text-xs text-slate-600">
              Open source (MIT) · Runs in your browser
            </p>
            <h1 className="mt-4 text-3xl font-semibold leading-tight tracking-tight sm:text-4xl">
              Check a tenant packet before it reaches DLD bulk upload
            </h1>
            <p className="mt-4 text-base leading-relaxed text-slate-600">
              quick-ejari turns a signed Ejari tenancy packet into a checked contract and a filled
              DLD bulk upload workbook. It catches mismatched names, expired documents and values DLD will
              reject before you spend time on the portal.
            </p>
            <div className="mt-6 flex flex-wrap gap-3">
              <Link
                className="inline-flex items-center gap-2 rounded-md bg-slate-900 px-5 py-2.5 text-sm font-semibold text-white hover:bg-slate-700"
                to="/create-account"
              >
                Create a free trial account <ArrowRight size={16} />
              </Link>
              <Link
                className="rounded-md border border-slate-300 bg-white px-5 py-2.5 text-sm font-semibold text-slate-800 hover:bg-slate-100"
                to="/sign-in"
              >
                Sign in
              </Link>
            </div>
            <p className="mt-4 text-xs text-slate-500">
              Trial accounts process up to 10 leases, 50 pages per run, using local models only. No card required.
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex items-start gap-3">
              <ShieldAlert className="mt-0.5 shrink-0 text-[#c9a227]" size={20} />
              <div>
                <h2 className="text-sm font-semibold">Not an official DLD or Ejari service</h2>
                <p className="mt-1 text-sm text-slate-600">
                  quick-ejari is independent open source software. It is not affiliated with, endorsed by or
                  connected to the Dubai Land Department or Ejari. It prepares files for the DLD bulk upload
                  route that your own authorised operator account already has. It does not register contracts,
                  pay government fees or act on your behalf.
                </p>
              </div>
            </div>
            <hr className="my-4 border-slate-200" />
            <div className="flex items-start gap-3">
              <Lock className="mt-0.5 shrink-0 text-emerald-700" size={20} />
              <div>
                <h2 className="text-sm font-semibold">Documents stay in your browser by default</h2>
                <p className="mt-1 text-sm text-slate-600">
                  Local models read the documents on your own machine, so tenant details are not uploaded.
                  Cloud extraction is off unless an approved account ticks consent for that run, and the page
                  tells you what leaves your browser before it happens.
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-5xl px-4 py-14">
        <h2 className="text-xl font-semibold tracking-tight">How it works</h2>
        <div className="mt-6 grid gap-5 md:grid-cols-3">
          {steps.map(({ icon: Icon, title, body }) => (
            <div key={title} className="rounded-xl border border-slate-200 p-5">
              <Icon className="text-slate-700" size={22} />
              <h3 className="mt-3 text-sm font-semibold">{title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-600">{body}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="border-y border-slate-200 bg-slate-50">
        <div className="mx-auto max-w-5xl px-4 py-14">
          <h2 className="text-xl font-semibold tracking-tight">What it checks</h2>
          <p className="mt-2 max-w-2xl text-sm text-slate-600">
            Each result names the rule, the document and the field it came from. Warnings and errors are
            advisory: you decide what to fix. Nothing is auto-corrected.
          </p>
          <ul className="mt-6 grid gap-3 text-sm text-slate-700 sm:grid-cols-2">
            <li className="flex gap-2"><CheckCircle2 className="mt-0.5 shrink-0 text-emerald-700" size={16} />Names match across contract, passport, visa and Emirates ID, with transliteration variants flagged for review</li>
            <li className="flex gap-2"><CheckCircle2 className="mt-0.5 shrink-0 text-emerald-700" size={16} />Document expiry and tenant legal age</li>
            <li className="flex gap-2"><CheckCircle2 className="mt-0.5 shrink-0 text-emerald-700" size={16} />Emirates ID and passport number formats, plus MRZ where the document carries one</li>
            <li className="flex gap-2"><CheckCircle2 className="mt-0.5 shrink-0 text-emerald-700" size={16} />Community, nationality, property type, sub type, floor and usage against the official DLD lists</li>
            <li className="flex gap-2"><CheckCircle2 className="mt-0.5 shrink-0 text-emerald-700" size={16} />DEWA premise number is 9 digits, not a 10-digit account number</li>
            <li className="flex gap-2"><CheckCircle2 className="mt-0.5 shrink-0 text-emerald-700" size={16} />Lease term, prior active Ejari, co-occupants, joint owners and power of attorney</li>
          </ul>
          <p className="mt-5 text-xs text-slate-500">
            Checks are advisory and can miss problems. You remain responsible for every value you approve and
            for the registration you submit. See the <Link className="underline" to="/terms">Terms</Link>.
          </p>
        </div>
      </section>

      <section className="mx-auto max-w-5xl px-4 py-14">
        <h2 className="text-xl font-semibold tracking-tight">Plain words used in this tool</h2>
        <dl className="mt-6 grid gap-5 sm:grid-cols-2">
          <div>
            <dt className="text-sm font-semibold">Packet</dt>
            <dd className="mt-1 text-sm text-slate-600">
              The set of signed documents for one lease: the contract, tenant identity documents, and the
              bank statement or cheque where required.
            </dd>
          </div>
          <div>
            <dt className="text-sm font-semibold">Local model</dt>
            <dd className="mt-1 text-sm text-slate-600">
              The text reader that runs inside your browser. Documents never leave your computer when a local
              model is used.
            </dd>
          </div>
          <div>
            <dt className="text-sm font-semibold">Cloud extraction</dt>
            <dd className="mt-1 text-sm text-slate-600">
              An optional text reader hosted by a third party. It runs only after you tick consent on an
              approved account, and pages are sent only for that run.
            </dd>
          </div>
          <div>
            <dt className="text-sm font-semibold">Pages per run</dt>
            <dd className="mt-1 text-sm text-slate-600">
              How many document pages the tool will read in one go. A packet of five documents is often six to
              ten pages.
            </dd>
          </div>
        </dl>
        <div className="mt-10 flex flex-wrap items-center gap-4 rounded-xl border border-slate-200 bg-slate-50 p-5">
          <p className="flex-1 text-sm text-slate-700">Start with a trial account, or read what is stored before you sign up.</p>
          <Link className="text-sm font-semibold underline" to="/privacy">
            Privacy policy
          </Link>
          <Link className="text-sm font-semibold underline" to="/pricing">
            Plans and limits
          </Link>
        </div>
      </section>
    </main>
  );
}