import { logout, SessionUser } from './api';

/** Shown to an account that exists and has an authenticator but is not approved yet. */
export default function PendingScreen({ user, onSignedOut }: { user: SessionUser; onSignedOut: () => void }) {
  const waiting = user.status === 'pending';
  return (
    <main className="mx-auto max-w-md p-6">
      <h1 className="text-xl font-semibold">{waiting ? 'Waiting for approval' : 'Account not active'}</h1>
      <p className="mt-2 text-sm text-slate-600">
        {waiting
          ? 'Your authenticator is set up. This account is waiting for manual approval, so the tool stays locked. Email ceo@propetl.com if you expect it to be approved.'
          : 'This account is suspended or was rejected. Email ceo@propetl.com if that is unexpected.'}
      </p>
      <p className="mt-4 rounded border border-slate-200 px-3 py-2 text-sm">
        Signed in as <span className="font-medium">{user.email}</span>
      </p>
      <button
        className="mt-4 rounded border border-slate-300 px-4 py-2 text-sm"
        onClick={async () => {
          await logout();
          onSignedOut();
        }}
        type="button"
      >
        Sign out
      </button>
    </main>
  );
}
