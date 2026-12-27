import { ReactNode, useCallback, useEffect, useState } from 'react';
import { logout, me, SessionUser } from './api';
import JoinScreen from './JoinScreen';
import LoginScreen from './LoginScreen';
import PendingScreen from './PendingScreen';
import TrialBanner from './TrialBanner';
import AdminDashboard from '../admin/AdminDashboard';

/**
 * The single gate in front of the app.
 *
 * Order matters: an invite link is handled first so a new operator can enrol,
 * then authentication, then approval, then admin. Nothing renders the tool for a
 * session the server has not confirmed.
 */
export default function AuthGate({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<SessionUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [path, setPath] = useState(() => window.location.pathname);

  const refresh = useCallback(async () => {
    try {
      setUser(await me());
    } catch {
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  useEffect(() => {
    const onPop = () => setPath(window.location.pathname);
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  const token = new URLSearchParams(window.location.search).get('token');

  if (path === '/join' && token) {
    return (
      <JoinScreen
        token={token}
        onDone={async () => {
          window.history.replaceState({}, '', '/');
          setPath('/');
          await refresh();
        }}
      />
    );
  }

  if (loading) {
    return <main className="p-6 text-sm text-slate-500">Checking your session</main>;
  }

  if (!user) {
    return <LoginScreen onSignedIn={refresh} />;
  }

  if (user.status === 'pending') {
    return <PendingScreen user={user} onSignedOut={() => setUser(null)} />;
  }

  if (user.status !== 'approved' && user.status !== 'trial') {
    return <PendingScreen user={user} onSignedOut={() => setUser(null)} />;
  }

  return (
    <>
      <div className="flex flex-wrap items-center justify-end gap-3 border-b border-slate-200 bg-white px-4 py-2 text-xs text-slate-600">
        <span>{user.email}</span>
        {user.isAdmin && (
          <a className="underline" href="/admin" onClick={() => setPath('/admin')}>
            Administration
          </a>
        )}
        {path === '/admin' && (
          <a className="underline" href="/" onClick={() => setPath('/')}>
            Back to the tool
          </a>
        )}
        <button
          className="underline"
          onClick={async () => {
            await logout();
            setUser(null);
          }}
          type="button"
        >
          Sign out
        </button>
      </div>
      {user.status === 'trial' && <TrialBanner />}
      {path === '/admin' ? user.isAdmin ? <AdminDashboard /> : <p className="p-6 text-sm">Admin access only.</p> : children}
    </>
  );
}
