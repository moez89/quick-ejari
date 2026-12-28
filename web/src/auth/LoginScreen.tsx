import { FormEvent, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { login } from './api';
import { CODE_HELP, isValidSignInCode, normaliseSignInCode, safeNext } from './codeValidation';
import { useSession } from './session';
import Logo from '../site/Logo';
import { Alert, AlertDescription } from '../components/ui/alert';
import { Button } from '../components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../components/ui/card';
import { Input, Label } from '../components/ui/input';
import { InputOTP, InputOTPGroup, InputOTPSlot } from '../components/ui/input-otp';

type Mode = 'authenticator' | 'recovery';

export default function LoginScreen() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const { refresh } = useSession();
  const [email, setEmail] = useState(params.get('email') ?? '');
  const [mode, setMode] = useState<Mode>('authenticator');
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const next = safeNext(params.get('next'));
  const codeValid = isValidSignInCode(code);

  const swapMode = () => {
    setMode(mode === 'authenticator' ? 'recovery' : 'authenticator');
    setCode('');
    setError('');
  };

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
    <main className="mx-auto w-full max-w-md px-4 py-10">
      <Link className="inline-flex items-center gap-2 text-sm text-slate-600 hover:text-slate-900" to="/">
        <Logo size={22} />
        <span className="font-semibold text-slate-900">quick-ejari</span>
      </Link>

      <Card className="mt-6">
        <CardHeader>
          <CardTitle as="h1" className="text-xl">Sign in</CardTitle>
          <CardDescription>
            Enter your email and the code from your authenticator app. A saved recovery code works too.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form className="space-y-4" noValidate onSubmit={submit}>
            <div className="space-y-1.5">
              <Label htmlFor="email">Email</Label>
              <Input
                autoComplete="username"
                id="email"
                onChange={(e) => setEmail(e.target.value)}
                required
                type="email"
                value={email}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor={mode === 'authenticator' ? 'otp' : 'recovery-code'}>
                {mode === 'authenticator' ? '6-digit authenticator code' : 'Recovery code'}
              </Label>

              {mode === 'authenticator' ? (
                <InputOTP
                  id="otp"
                  maxLength={6}
                  onChange={(v) => {
                    setCode(v.replace(/\D/g, ''));
                    if (error) setError('');
                  }}
                  pattern="^\d+$"
                  value={code}
                >
                  <InputOTPGroup className="w-full gap-2">
                    {[0, 1, 2, 3, 4, 5].map((i) => (
                      <InputOTPSlot className="flex-1 rounded-md border" index={i} key={i} />
                    ))}
                  </InputOTPGroup>
                </InputOTP>
              ) : (
                <Input
                  aria-describedby="code-help"
                  aria-invalid={code.length > 0 && !codeValid}
                  autoComplete="one-time-code"
                  className="font-mono tracking-wider"
                  id="recovery-code"
                  maxLength={10}
                  onChange={(e) => {
                    setCode(normaliseSignInCode(e.target.value).replace(/[^0-9A-F]/g, ''));
                    if (error) setError('');
                  }}
                  placeholder="10 characters"
                  value={code}
                />
              )}

              <p id="code-help" className="text-xs text-muted-foreground">
                {mode === 'authenticator'
                  ? 'The code changes every 30 seconds. Enter all 6 digits.'
                  : CODE_HELP}
              </p>
            </div>

            {error && (
              <Alert variant="destructive">
                <AlertDescription>{error}</AlertDescription>
              </Alert>
            )}

            <Button className="w-full" disabled={busy || !codeValid} type="submit">
              {busy ? 'Checking' : 'Sign in'}
            </Button>
          </form>

          <div className="mt-4 space-y-2 text-sm">
            <button className="underline" onClick={swapMode} type="button">
              {mode === 'authenticator' ? 'Use a recovery code instead' : 'Use my authenticator code instead'}
            </button>
            <p>
              No account yet?{' '}
              <Link
                className="font-medium underline"
                to={`/create-account${email ? `?email=${encodeURIComponent(email)}` : ''}`}
              >
                Create one
              </Link>
            </p>
            <p>
              <Link className="underline" to="/help#i-lost-my-authenticator-what-now">
                Lost your authenticator or recovery codes?
              </Link>
            </p>
          </div>
        </CardContent>
      </Card>

      <p className="mt-4 text-xs text-slate-500">
        Creating an account is open. New accounts start on a trial with 10 leases and 50 pages per run and local
        models only. Cloud extraction and higher limits need approval.{' '}
        <Link className="underline" to="/pricing">
          What each state includes
        </Link>
      </p>
    </main>
  );
}
