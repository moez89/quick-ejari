import { ReactNode } from 'react';
import { Link, NavLink, Outlet } from 'react-router-dom';
import Logo from './Logo';
import { useSession } from '../auth/session';

const navItem = ({ isActive }: { isActive: boolean }) =>
  `rounded-md px-3 py-1.5 text-sm ${isActive ? 'bg-slate-100 font-medium text-slate-900' : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'}`;

/** Public chrome: header, nav, footer. Shared by every public page. */
export function PublicLayout() {
  const { user } = useSession();

  return (
    <div className="flex min-h-screen flex-col bg-white text-slate-900">
      <header className="border-b border-slate-200">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-x-6 gap-y-2 px-4 py-3">
          <Link className="flex items-center gap-2" to="/">
            <Logo />
            <span className="text-lg font-semibold tracking-tight">quick-ejari</span>
          </Link>
          <nav aria-label="Main" className="flex flex-wrap items-center gap-1">
            <NavLink className={navItem} end to="/">
              Home
            </NavLink>
            <NavLink className={navItem} to="/pricing">
              Plans and limits
            </NavLink>
            <NavLink className={navItem} to="/help">
              Help
            </NavLink>
            <NavLink className={navItem} to="/privacy">
              Privacy
            </NavLink>
            <NavLink className={navItem} to="/terms">
              Terms
            </NavLink>
          </nav>
          <div className="flex items-center gap-2">
            {user ? (
              <Link
                className="rounded-md bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-700"
                to={user.status === 'pending' ? '/' : '/dashboard'}
              >
                {user.status === 'pending' ? 'Account pending' : 'Open the tool'}
              </Link>
            ) : (
              <>
                <Link className="rounded-md px-3 py-2 text-sm text-slate-700 hover:bg-slate-50" to="/create-account">
                  Create account
                </Link>
                <Link
                  className="rounded-md border border-[#c9a227] bg-[#c9a227] px-4 py-2 text-sm font-semibold text-slate-900 hover:bg-[#b8921f]"
                  to="/sign-in"
                >
                  Sign in
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      <div className="flex-1">
        <Outlet />
      </div>

      <footer className="border-t border-slate-200 bg-slate-50">
        <div className="mx-auto max-w-5xl space-y-3 px-4 py-8 text-xs text-slate-500">
          <p className="font-medium text-slate-700">
            quick-ejari is an independent open source tool. It is not an official Dubai Land Department or Ejari
            service, and it does not submit registrations on your behalf.
          </p>
          <div className="flex flex-wrap gap-x-5 gap-y-2">
            <Link className="underline hover:text-slate-700" to="/help">
              Help
            </Link>
            <Link className="underline hover:text-slate-700" to="/pricing">
              Plans and limits
            </Link>
            <Link className="underline hover:text-slate-700" to="/privacy">
              Privacy
            </Link>
            <Link className="underline hover:text-slate-700" to="/terms">
              Terms
            </Link>
            <a className="underline hover:text-slate-700" href="mailto:ceo@propetl.com">
              ceo@propetl.com
            </a>
            <a className="underline hover:text-slate-700" href="https://github.com/moez89/quick-ejari">
              Source code
            </a>
          </div>
          <p>
            Created by{' '}
            <a className="underline hover:text-slate-700" href="https://github.com/moez89">
              Moez Shabbir
            </a>{' '}
            ·{' '}
            <a className="underline hover:text-slate-700" href="https://www.linkedin.com/in/moezshabbir/">
              LinkedIn
            </a>
            . MIT licensed. Attribution notice travels with every copy.
          </p>
        </div>
      </footer>
    </div>
  );
}

/** Prose wrapper for policy and help pages. */
export function ProsePage({ title, intro, children }: { title: string; intro?: string; children: ReactNode }) {
  return (
    <main className="mx-auto max-w-3xl px-4 py-10">
      <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
      {intro && <p className="mt-3 text-sm text-slate-600">{intro}</p>}
      <div className="prose-custom mt-6 space-y-6 text-sm leading-relaxed text-slate-700">{children}</div>
    </main>
  );
}
