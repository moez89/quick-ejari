import { FormEvent, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { login } from './api';
import { CODE_HELP, isValidSignInCode, normaliseSignInCode, safeNext } from './codeValidation';
import { useSession } from './session';
import Logo from '../site/Logo';


export default function LoginScreen() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const { refresh } = useSession();
  const [email, setEmail] = useState(params.get('email') ?? '');
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const next = safeNext(params.get('next'));
  const codeValid = isValidSignInCode(code);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError('');
    if (!codeValid) {
      setError(CODE_HELP);
      return;
    }
    setBusy(true);
    try {
      await login(email.trim(), normaliseSignInCode(code));
      await refresh();
      navigate(next, { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Email or code is incorrect.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="mx-auto max-w-md px-4 py-10">
      <Link className="inline-flex items-center gap-2 text-sm text-slate-600 hover:text-slate-900" to="/">
        <Logo size={22} />
        <span className="font-semibold text-slate-900">quick-ejari</span>
      </Link>
      <h1 className="mt-6 text-xl font-semibold">Sign in</h1>
      <p className="mt-2 text-sm text-slate-600">
        Enter your email and the code from your authenticator app. A saved recovery code works in the same field.
      </p>
      <form className="mt-5 space-y-3" noValidate onSubmit={submit}>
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
            aria-describedby="code-help"
            aria-invalid={code.length > 0 && !codeValid}
            className={`mt-1 w-full rounded border px-3 py-2 font-mono ${
              code.length > 0 && !codeValid ? 'border-amber-500' : 'border-slate-300'
            }`}
            autoComplete="one-time-code"
            value={code}
            onChange={(e) => {
              setCode(normaliseSignInCode(e.target.value));
              if (error) setError('');
            }}
            required
          />
          <span id="code-help" className="mt-1 block text-xs text-slate-500">
            {CODE_HELP}
          </span>
        </label>
        <button
          className="w-full rounded bg-slate-900 px-4 py-2 text-sm text-white disabled:opacity-50"
          disabled={busy}
          type="submit"
        >
          {busy ? 'Checking' : 'Sign in'}
        </button>
      </form>
      {error && (
        <p className="mt-3 text-sm text-red-700" role="alert">
          {error}
        </p>
      )}
      <div className="mt-4 space-y-2 text-sm">
        <p>
          No account yet?{' '}
          <Link className="font-medium underline" to={`/create-account${email ? `?email=${encodeURIComponent(email)}` : ''}`}>
            Create one
          </Link>
        </p>
        <p>
          <Link className="underline" to="/help#i-lost-my-authenticator-what-now">
            Lost your authenticator or recovery codes?
          </Link>
        </p>
      </div>
      <p className="mt-6 text-xs text-slate-500">
        Creating an account is open. New accounts start on a trial with 10 leases and 50 pages per run and local
        models only. Cloud extraction and higher limits need approval.{' '}
        <Link className="underline" to="/pricing">
          What each state includes
        </Link>
      </p>
    </main>
  );
}