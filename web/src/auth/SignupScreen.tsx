import { FormEvent, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { requestSignup } from './api';
import Logo from '../site/Logo';

/** Self signup. The email link only opens authenticator setup; no account exists until it is opened. */
export default function SignupScreen() {
  const [params] = useSearchParams();
  const [email, setEmail] = useState(params.get('email') ?? '');
  const [result, setResult] = useState<{ mailConfigured: boolean; reason?: string } | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      const out = await requestSignup(email.trim());
      setResult(out);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'That did not work. Try again.');
    } finally {
      setBusy(false);
    }
  };

  const backHref = `/sign-in${email ? `?email=${encodeURIComponent(email)}` : ''}`;

  if (result) {
    return (
      <main className="mx-auto max-w-md px-4 py-10">
        <Link className="inline-flex items-center gap-2 text-sm text-slate-600 hover:text-slate-900" to="/">
          <Logo size={22} />
          <span className="font-semibold text-slate-900">quick-ejari</span>
        </Link>
        <h1 className="mt-6 text-xl font-semibold">Check your email</h1>
        <p className="mt-2 text-sm text-slate-600">
          If that address can sign in, a single use link is on its way. It expires in 30 minutes and works once.
        </p>
        {!result.mailConfigured && (
          <div className="mt-4 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
            <p className="font-medium">Email is not configured on this deployment, so nothing was sent.</p>
            <p className="mt-1 text-xs">
              {result.reason ?? 'Set QE_RESEND_API_KEY and QE_MAIL_FROM to enable sign-in links.'}
            </p>
          </div>
        )}
        <Link className="mt-5 inline-block text-sm underline" to={backHref}>
          Back to sign in
        </Link>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-md px-4 py-10">
      <Link className="inline-flex items-center gap-2 text-sm text-slate-600 hover:text-slate-900" to="/">
        <Logo size={22} />
        <span className="font-semibold text-slate-900">quick-ejari</span>
      </Link>
      <h1 className="mt-6 text-xl font-semibold">Create an account</h1>
      <p className="mt-2 text-sm text-slate-600">
        Enter your email. We send one link that sets up your authenticator, and the authenticator is required
        every time you sign in. The account is created when you open the link, not now.
      </p>
      <p className="mt-2 text-xs text-slate-500">
        New accounts start on a trial: up to 10 leases, 50 pages per run, local models only. Tenant documents stay
        in your browser unless you opt in to cloud extraction, which needs an approved account.
      </p>
      <form className="mt-5 space-y-3" noValidate onSubmit={submit}>
        <label className="block text-sm">
          Email
          <input
            className="mt-1 w-full rounded border border-slate-300 px-3 py-2"
            type="email"
            autoComplete="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </label>
        {error && (
          <p className="text-sm text-red-700" role="alert">
            {error}
          </p>
        )}
        <button
          className="w-full rounded bg-slate-900 px-3 py-2 text-sm font-medium text-white disabled:opacity-50"
          disabled={busy}
          type="submit"
        >
          {busy ? 'Sending' : 'Send me the link'}
        </button>
      </form>
      <Link className="mt-4 inline-block text-sm underline" to={backHref}>
        I already have an account
      </Link>
    </main>
  );
}
