import { Link } from 'react-router-dom';
import { ProsePage } from './Layout';

export default function Privacy() {
  return (
    <ProsePage
      title="Privacy policy"
      intro="Last updated: 28 December 2026. Written to match what this deployment actually stores. If the code changes, this page changes in the same release."
    >
      <section>
        <h2 className="text-base font-semibold">Short version</h2>
        <ul className="mt-2 list-disc space-y-1 pl-5">
          <li>Tenant documents and extracted values are processed in your browser and are not uploaded by default.</li>
          <li>Cloud extraction runs only on an approved account, only after a consent tick, and only for pages you send.</li>
          <li>The account records listed below are stored so sign-in, trial limits and abuse checks work.</li>
          <li>No analytics, advertising or tracking scripts are loaded on this site.</li>
        </ul>
      </section>

      <section>
        <h2 className="text-base font-semibold">Tenant documents</h2>
        <p className="mt-2">
          With a local model, documents are read inside your browser. The files, the page images and the values
          extracted from them do not leave your computer. The service is not sent tenant names, identifiers,
          filenames or document contents.
        </p>
        <p className="mt-3">
          With cloud extraction, the page images you send for that run go to the selected provider. For the
          Gemini route, pages are sent inline in the request and no provider file is created. For the LlamaCloud
          route, the provider stores each uploaded page for processing; the app deletes each file straight after
          the result and reads it back to confirm deletion. If deletion cannot be confirmed, the run is marked
          unverified and a purge failure is recorded. Cloud extraction never runs by default and cannot be used by
          a trial account.
        </p>
      </section>

      <section>
        <h2 className="text-base font-semibold">Account data this service stores</h2>
        <ul className="mt-2 list-disc space-y-1 pl-5">
          <li>Email address, account status (trial, approved, pending or suspended), admin flag, created date, sign-up IP address and last sign-in date.</li>
          <li>Authenticator secret in the form required to verify codes, enrolment date, and SHA-256 hashes of your single use recovery codes.</li>
          <li>Session identifiers, expiry and a hash of your browser user agent.</li>
          <li>Sign-in, sign-up and enrolment attempts: a hash of the email address, time, success flag, and reason text that can include the IP address for rate limiting.</li>
          <li>Account events: time, kind, an event code and a short message, such as a recovery code being used or an invite being created.</li>
        </ul>
      </section>

      <section>
        <h2 className="text-base font-semibold">Run records</h2>
        <p className="mt-2">
          Each run stores counts and timings only: provider, model, page count, bytes, duration, status, error
          code, token count, whether a file was exported, and whether the server observed the run or the browser
          reported it. Runs reported by the browser for local models are labelled as reported, because the server
          cannot check them. Nothing here identifies a tenant or a property.
        </p>
      </section>

      <section>
        <h2 className="text-base font-semibold">Who processes it</h2>
        <p className="mt-2">
          The web app is hosted on Vercel, the account and run records are kept in a Cloudflare D1 database
          reached through a private worker, and sign-in links are sent through Resend from the propetl.com domain
          while this project has no sending domain of its own. If you choose cloud extraction, the selected
          provider processes the pages you send. No data is sold or shared for marketing.
        </p>
      </section>

      <section>
        <h2 className="text-base font-semibold">Retention and deletion</h2>
        <p className="mt-2">
          Account records are kept while the account exists. Sign-in attempt rows are kept for rate limiting.
          There is no automatic purge. To delete your account and its records, email{' '}
          <a className="underline" href="mailto:ceo@propetl.com">ceo@propetl.com</a> from the address on the
          account. Export files and extracted values live only in your browser session unless you save them.
        </p>
      </section>

      <section>
        <h2 className="text-base font-semibold">Your responsibility as the operator</h2>
        <p className="mt-2">
          When you upload tenant documents you are the party deciding to process someone else's personal data. You
          need a lawful basis to do that, you must keep the files and the exports safe, and you must not send
          documents you are not entitled to use. This tool does not decide that for you. See the{' '}
          <Link className="underline" to="/terms">Terms</Link>.
        </p>
      </section>

      <section>
        <h2 className="text-base font-semibold">Contact</h2>
        <p className="mt-2">
          Questions or requests: <a className="underline" href="mailto:ceo@propetl.com">ceo@propetl.com</a>.
        </p>
      </section>
    </ProsePage>
  );
}
