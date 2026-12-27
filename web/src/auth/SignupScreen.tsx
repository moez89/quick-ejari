import { FormEvent, useState } from 'react';
import { requestSignup } from './api';

type Props = { onBack: () => void };

/**
 * Self signup.
 *
 * The email link is the bootstrap, but it is not the access: the link only opens
 * the authenticator setup, and no session exists until that is done. So a stolen
 * email still cannot get in.
 */
export default function SignupScreen({ onBack }: Props) {
  const [email, setEmail] = useState('');
  const [result, setResult] = useState<{ mailConfigured: boolean; reason?: string } | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      setResult(await requestSignup(email.trim()));
      setEmail('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'That did not work. Try again.');
    } finally {
      setBusy(false);
    }
  };

  if (result) {
    return (
      <main className="mx-auto max-w-md p-6">
        <h1 className="text-xl font-semibold">Check your email</h1>
        <p className="mt-2 text-sm text-slate-600">
          If that address can sign in, a single use link is on its way. It expires in 30 minutes.
        </p>
        {!result.mailConfigured && (
          <div className="mt-4 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
            <p className="font-medium">Email is not configured on this deployment, so nothing was sent.</p>
            <p className="mt-1 text-xs">
              {result.reason ?? 'Set QE_RESEND_API_KEY and QE_MAIL_FROM to enable sign-in links.'}
            </p>
          </div>
        )}
        <button className="mt-5 text-sm underline" onClick={onBack} type="button">
          Back to sign in
        </button>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-md p-6">
      <h1 className="text-xl font-semibold">Create an account</h1>
      <p className="mt-2 text-sm text-slate-600">
        Enter your email. We send one link that sets up your authenticator, and the authenticator is required every
        time you sign in.
      </p>
      <p className="mt-2 text-xs text-slate-500">
        New accounts process up to 10 leases and 50 pages per run. Tenant documents stay in your browser unless you
        opt in to a cloud model, which needs an approved account.
      </p>
      <form className="mt-5 space-y-3" onSubmit={submit}>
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
        {error && <p className="text-sm text-red-700">{error}</p>}
        <button
          className="w-full rounded bg-slate-900 px-3 py-2 text-sm font-medium text-white disabled:opacity-50"
          disabled={busy}
          type="submit"
        >
          {busy ? 'Sending' : 'Send me the link'}
        </button>
      </form>
      <button className="mt-4 text-sm underline" onClick={onBack} type="button">
        I already have an account
      </button>
    </main>
  );
}
