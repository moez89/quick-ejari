import { FormEvent, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { enrolConfirm, enrolStart } from './api';
import { useSession } from './session';

/** Sets up the authenticator from a single use invite link. The link alone grants nothing. */
export default function JoinScreen() {
  const [params] = useSearchParams();
  const token = params.get('token') ?? '';
  const navigate = useNavigate();
  const { refresh } = useSession();
  const [step, setStep] = useState<'start' | 'codes'>('start');
  const [secret, setSecret] = useState('');
  const [otpauth, setOtpauth] = useState('');
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [codes, setCodes] = useState<string[]>([]);
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  if (!token) {
    return (
      <main className="mx-auto max-w-md px-4 py-10">
        <h1 className="text-xl font-semibold">This link is incomplete</h1>
        <p className="mt-2 text-sm text-slate-600">
          A setup link needs its full address. Open the link from your email again, or{' '}
          <Link className="underline" to="/sign-in">go to sign in</Link>.
        </p>
      </main>
    );
  }

  const begin = async () => {
    setBusy(true);
    setError('');
    try {
      const out = await enrolStart(token);
      setEmail(out.email);
      setSecret(out.secret ?? '');
      setOtpauth(out.otpauth ?? '');
      if (out.alreadyEnrolled) setError('This account already has an authenticator. Sign in instead.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'That link is not valid or has expired.');
    } finally {
      setBusy(false);
    }
  };

  const confirm = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      const out = await enrolConfirm(token, code);
      setCodes(out.recoveryCodes);
      setStatus(out.status);
      setStep('codes');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'That code did not match. Check the app and try again.');
    } finally {
      setBusy(false);
    }
  };

  if (step === 'codes') {
    return (
      <main className="mx-auto max-w-xl px-4 py-10">
        <h1 className="text-xl font-semibold">Authenticator saved</h1>
        <p className="mt-2 text-sm text-slate-600">
          Store these recovery codes somewhere safe now. Each one works once, and they are the only way in if you
          lose the authenticator. They are shown only on this screen.
        </p>
        <ol className="mt-4 grid grid-cols-2 gap-2 rounded border border-slate-200 p-4 font-mono text-sm">
          {codes.map((c) => (
            <li key={c}>{c}</li>
          ))}
        </ol>
        <p className="mt-4 text-sm text-slate-600">
          {status === 'trial'
            ? 'Your trial account is ready: 10 leases, 50 pages per run, local models only. Cloud extraction needs approval.'
            : status === 'approved'
              ? 'Your account is approved.'
              : 'This account is waiting for approval. You can sign in, but the tool stays locked until it is approved.'}
        </p>
        <button
          className="mt-4 rounded bg-slate-900 px-4 py-2 text-sm text-white"
          onClick={async () => {
            await refresh();
            navigate('/dashboard', { replace: true });
          }}
          type="button"
        >
          Continue
        </button>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-xl px-4 py-10">
      <h1 className="text-xl font-semibold">Set up your authenticator</h1>
      <p className="mt-2 text-sm text-slate-600">
        This link is single use. It sets up the second step for your account and does not grant access on its own.
      </p>

      {!secret && (
        <button
          className="mt-4 rounded bg-slate-900 px-4 py-2 text-sm text-white disabled:opacity-50"
          onClick={begin}
          disabled={busy}
          type="button"
        >
          {busy ? 'Checking link' : 'Start setup'}
        </button>
      )}

      {secret && (
        <>
          <div className="mt-4 rounded border border-slate-200 p-4">
            <p className="text-sm text-slate-600">Add this key to your authenticator app for {email}:</p>
            <p className="mt-2 break-all font-mono text-sm">{secret}</p>
            {otpauth && (
              <a className="mt-2 block text-xs text-blue-700 underline" href={otpauth}>
                Open in an authenticator app
              </a>
            )}
          </div>
          <form className="mt-4 flex items-end gap-2" onSubmit={confirm}>
            <label className="flex-1 text-sm">
              6-digit code
              <input
                className="mt-1 w-full rounded border border-slate-300 px-3 py-2 font-mono"
                inputMode="numeric"
                maxLength={6}
                value={code}
                onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
                required
              />
            </label>
            <button
              className="rounded bg-slate-900 px-4 py-2 text-sm text-white disabled:opacity-50"
              disabled={busy || code.length !== 6}
              type="submit"
            >
              {busy ? 'Confirming' : 'Confirm'}
            </button>
          </form>
        </>
      )}

      {error && (
        <p className="mt-3 text-sm text-red-700" role="alert">
          {error}
        </p>
      )}

      <p className="mt-6 text-sm">
        Already set up? <Link className="underline" to="/sign-in">Sign in</Link>
      </p>
    </main>
  );
}
