import { createElement, lazy, Suspense } from 'react';
import { Route, Routes } from 'react-router-dom';
import { PublicLayout } from './site/Layout';
import Landing from './site/Landing';
import Pricing from './site/Pricing';
import Privacy from './site/Privacy';
import Terms from './site/Terms';
import Help from './site/Help';
import NotFound from './site/NotFound';
import LoginScreen from './auth/LoginScreen';
import SignupScreen from './auth/SignupScreen';
import JoinScreen from './auth/JoinScreen';
import AuthGate from './auth/AuthGate';

const EvalRunner = import.meta.env.DEV ? lazy(() => import('./eval/EvalRunner')) : null;

/**
 * Dev-only accuracy harness. Built at module scope so a production build (where
 * import.meta.env.DEV is false) drops the lazy chunk entirely.
 */
const evalRoute = EvalRunner
  ? (
      <Route
        path="/eval"
        element={<Suspense fallback={null}>{createElement(EvalRunner)}</Suspense>}
      />
    )
  : null;

/** Every URL the site answers, and nothing else. Unknown paths get the 404 page. */
export default function AppRoutes() {
  return (
    <Routes>
      <Route element={<PublicLayout />}>
        <Route path="/" element={<Landing />} />
        <Route path="/pricing" element={<Pricing />} />
        <Route path="/privacy" element={<Privacy />} />
        <Route path="/terms" element={<Terms />} />
        <Route path="/help" element={<Help />} />
      </Route>
      <Route path="/sign-in" element={<LoginScreen />} />
      <Route path="/create-account" element={<SignupScreen />} />
      <Route path="/join" element={<JoinScreen />} />
      <Route path="/dashboard" element={<AuthGate />} />
      <Route path="/admin" element={<AuthGate />} />
      {evalRoute}
      <Route element={<PublicLayout />}>
        <Route path="*" element={<NotFound />} />
      </Route>
    </Routes>
  );
}
