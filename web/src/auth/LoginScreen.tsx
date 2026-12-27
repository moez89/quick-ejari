import { FormEvent, useState } from 'react';
import { login, SessionUser } from './api';
import SignupScreen from './SignupScreen';

type Props = { onSignedIn: (user: SessionUser | null) => void };

export default function LoginScreen({ onSignedIn }: Props) {
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [creating, setCreating] = useState(false);

  if (creating) return <SignupScreen onBack={() => setCreating(false)} />;

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      await login(email.trim(), code.trim());
      onSignedIn(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Email or code is incorrect.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="mx-auto max-w-md p-6">
      <h1 className="text-xl font-semibold">Sign in</h1>
      <p className="mt-2 text-sm text-slate-600">
        Access is limited to approved operators. Sign in with your email and the 6 digit code from your authenticator
        app. A recovery code works too, once.
      </p>
      <form className="mt-5 space-y-3" onSubmit={submit}>
        <label className="block text-sm">
          Email
          <input
            className="mt-1 w-full rounded border border-slate-300 px-3 py-2"
            type="email"
            autoComplete="username"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          />
        </label>
        <label className="block text-sm">
          Authenticator or recovery code
          <input
            className="mt-1 w-full rounded border border-slate-300 px-3 py-2 font-mono"
            autoComplete="one-time-code"
            value={code}
            onChange={(e) => setCode(e.target.value.trim())}
            required
          />
        </label>
        <button
          className="w-full rounded bg-slate-900 px-4 py-2 text-sm text-white disabled:opacity-50"
          disabled={busy}
          type="submit"
        >
          {busy ? 'Checking' : 'Sign in'}
        </button>
      </form>
      {error && <p className="mt-3 text-sm text-red-700">{error}</p>}
      <button className="mt-4 text-sm underline" onClick={() => setCreating(true)} type="button">
        No account yet? Create one
      </button>
      <p className="mt-6 text-xs text-slate-500">
        New accounts get 10 leases and 50 pages per run, with local models only. Cloud extraction needs approval.
      </p>
    </main>
  );
}
