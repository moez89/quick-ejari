import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { useSession } from './session';
import PendingScreen from './PendingScreen';
import AdminDashboard from '../admin/AdminDashboard';
import App from '../App';
import AccountPanel from '../components/AccountPanel';

/**
 * The gate in front of every signed-in page.
 *
 * Signed out: redirect to /sign-in with the intended path, so the URL is always
 * one that exists. Signed in but pending or suspended: explain the state.
 * Signed in and active: render the shell and the requested page.
 */
export default function AuthGate() {
  const { user, loading, signOut } = useSession();
  const location = useLocation();
  const navigate = useNavigate();

  if (loading) {
    return <main className="p-6 text-sm text-slate-500">Checking your session</main>;
  }

  if (!user) {
    const target = `${location.pathname}${location.search}`;
    return <Navigate replace to={`/sign-in?next=${encodeURIComponent(target)}`} />;
  }

  if (user.status !== 'approved' && user.status !== 'trial') {
    return (
      <PendingScreen
        user={user}
        onSignedOut={() => {
          void signOut().then(() => navigate('/'));
        }}
      />
    );
  }

  const isAdminPath = location.pathname.startsWith('/admin');

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <div className="flex flex-wrap items-center justify-end gap-3 border-b border-slate-200 bg-white px-4 py-2 text-xs text-slate-600">
        <Link className="underline" to="/">
          Home
        </Link>
        <span className="text-slate-300">|</span>
        <span>{user.email}</span>
        {user.isAdmin && (
          <Link className="underline" to={isAdminPath ? '/dashboard' : '/admin'}>
            {isAdminPath ? 'Back to the tool' : 'Administration'}
          </Link>
        )}
        <button
          className="underline"
          onClick={async () => {
            await signOut();
            navigate('/', { replace: true });
          }}
          type="button"
        >
          Sign out
        </button>
      </div>
      {isAdminPath ? (
        user.isAdmin ? (
          <AdminDashboard />
        ) : (
          <main className="p-6 text-sm">
            Admin access only. <Link className="underline" to="/dashboard">Back to the tool</Link>
          </main>
        )
      ) : (
        <>
          <AccountPanel />
          <App />
        </>
      )}
    </div>
  );
}

