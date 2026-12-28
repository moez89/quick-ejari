import { Link } from 'react-router-dom';
import { ProsePage } from './Layout';

/** Any unknown URL lands here with a 200 SPA shell, so it must be honest and useful. */
export default function NotFound() {
  return (
    <ProsePage
      title="Page not found"
      intro="That address does not exist on quick-ejari. It may be an old link or a typo."
    >
      <p>
        Nothing was signed in or changed by visiting this address. Choose where you meant to go:
      </p>
      <ul className="list-disc space-y-1 pl-5">
        <li><Link className="underline" to="/">Home</Link>: what quick-ejari does and what it is not</li>
        <li><Link className="underline" to="/dashboard">The tool</Link>: sign in required</li>
        <li><Link className="underline" to="/help">Help</Link>: accounts, sign in, lost authenticator</li>
        <li><Link className="underline" to="/pricing">Plans and limits</Link></li>
        <li><Link className="underline" to="/privacy">Privacy</Link> and <Link className="underline" to="/terms">Terms</Link></li>
      </ul>
    </ProsePage>
  );
}
