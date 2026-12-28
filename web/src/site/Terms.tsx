import { Link } from 'react-router-dom';
import { ProsePage } from './Layout';

export default function Terms() {
  return (
    <ProsePage
      title="Terms of use"
      intro="Last updated: 28 December 2026. These terms place the responsibility for the registration where it belongs: with the operator who approves and submits it."
    >
      <section>
        <h2 className="text-base font-semibold">What this tool is</h2>
        <p className="mt-2">
          quick-ejari is an independent open source tool, provided under the MIT licence. It is not an official
          Dubai Land Department or Ejari service, it is not affiliated with or endorsed by DLD, and it does not
          submit registrations, pay fees or act as your agent. Software in this repository is offered as is.
        </p>
      </section>

      <section>
        <h2 className="text-base font-semibold">You are the operator, and you are accountable</h2>
        <p className="mt-2">By using this tool you accept that you, not the author, are responsible for:</p>
        <ul className="mt-2 list-disc space-y-1 pl-5">
          <li>Every value you approve or export, including names, Emirates ID and passport numbers, dates, rent, community, property type and DEWA premise number.</li>
          <li>Checking each contract against the source documents yourself. Checks are advisory, can produce false passes and false warnings, and do not replace your review.</li>
          <li>Having the right to process the tenant documents you upload, and keeping those files and your exports secure.</li>
          <li>Using the DLD bulk upload path only through an authorised operator account that is yours, and following DLD rules, fees and deadlines.</li>
          <li>Paying government fees and any consequences of a wrong, late, duplicated or rejected registration, including rework, penalties and disputes with a tenant or landlord.</li>
          <li>Keeping your own copies of recovery codes and authenticator access. If you lose both, access can only be restored by the owner.</li>
        </ul>
      </section>

      <section>
        <h2 className="text-base font-semibold">What you must not do</h2>
        <ul className="mt-2 list-disc space-y-1 pl-5">
          <li>Register or prepare a contract you are not authorised to handle, or use documents you do not have permission to use.</li>
          <li>Submit the same contract twice. The tool has no submission path, so duplicate protection is yours at the portal.</li>
          <li>Bypass, disable or work around portal controls, rate limits or access checks, or attempt to automate a portal in a way its terms forbid.</li>
          <li>Present this tool, or its output, as an official DLD service or as DLD approval.</li>
        </ul>
      </section>

      <section>
        <h2 className="text-base font-semibold">No warranty, limited liability</h2>
        <p className="mt-2">
          The software is provided without warranty of any kind, express or implied, including fitness for a
          particular purpose and accuracy of checks or extracted fields. To the extent the law allows, the author
          is not liable for rejected or failed registrations, incorrect filings, lost data, portal downtime, fees,
          fines or any indirect or consequential loss arising from use of the tool. Nothing in these terms limits
          liability that cannot be limited by law.
        </p>
      </section>

      <section>
        <h2 className="text-base font-semibold">Rules and values</h2>
        <p className="mt-2">
          Validation rules and DLD value lists in this repository reflect the December 2026 source documents in
          docs/COMPLIANCE.md. DLD can change fields, values and fees at any time. Verify against the live DLD
          template and portal before you submit.
        </p>
      </section>

      <section>
        <h2 className="text-base font-semibold">Licence and attribution</h2>
        <p className="mt-2">
          The source is MIT licensed. You may copy, modify and self-host it, provided the copyright notice and
          attribution (github.com/moez89 and linkedin.com/in/moezshabbir) stay with every copy. Removing the
          attribution notice breaches the licence.
        </p>
      </section>

      <section>
        <h2 className="text-base font-semibold">Changes and contact</h2>
        <p className="mt-2">
          These terms may change when the tool changes; the date above will move with them. Questions:{' '}
          <a className="underline" href="mailto:ceo@propetl.com">ceo@propetl.com</a>. See also the{' '}
          <Link className="underline" to="/privacy">Privacy policy</Link>.
        </p>
      </section>
    </ProsePage>
  );
}
