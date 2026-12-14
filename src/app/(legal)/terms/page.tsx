import type { Metadata } from "next";

export const metadata: Metadata = { title: "Terms of Service" };

export default function TermsPage() {
  return (
    <article>
      <h1>Terms of Service</h1>
      <p className="text-sm text-navy-400">Last updated 14 December 2026</p>
      <p>
        These terms govern your use of OceanX Housekeeping (&ldquo;the Service&rdquo;), a room-management and housekeeping application owned and
        operated by OceanX. By creating an account you agree to these terms.
      </p>

      <h2>1. Your account</h2>
      <ul>
        <li>You must provide accurate information and keep your password secure. You are responsible for activity under your account.</li>
        <li>Each account is for one business or person. You may manage multiple properties from one account.</li>
        <li>Tell us promptly if you believe your account has been accessed without permission.</li>
      </ul>

      <h2>2. Free trial and subscription</h2>
      <ul>
        <li>New accounts include a free trial. When it ends, a paid subscription is required to keep using the operational features. Your data is kept and becomes available again once you subscribe.</li>
        <li>The Service has one plan, billed monthly or annually at the price shown on the pricing page at the time of payment.</li>
        <li>Payment is made by bank transfer. A subscription is activated only after OceanX has verified the payment. Submitting a payment form is not proof of payment.</li>
        <li>Subscriptions are not refundable once a billing period has started, unless required by law.</li>
        <li>OceanX may suspend an account for non-payment or misuse. We will tell you why.</li>
      </ul>

      <h2>3. Your data</h2>
      <ul>
        <li>You own the data you enter: properties, rooms, guests, stays, tasks and notes. We process it only to provide the Service.</li>
        <li>You are responsible for having the right to store your guests&apos; personal information and for using it lawfully.</li>
        <li>You can export reports as CSV or PDF at any time.</li>
      </ul>

      <h2>4. Acceptable use</h2>
      <p>Do not misuse the Service. This includes trying to access other customers&apos; data, interfering with its security or operation, uploading malicious files, or using it for unlawful purposes.</p>

      <h2>5. Availability</h2>
      <p>We work to keep the Service available and your data safe, but it is provided &ldquo;as is&rdquo;. We may update features and will give notice of significant changes.</p>

      <h2>6. Liability</h2>
      <p>To the extent permitted by law, OceanX is not liable for indirect or consequential losses. OceanX&apos;s total liability is limited to the amount you paid for the Service in the 12 months before the claim.</p>

      <h2>7. Ending your account</h2>
      <p>You may stop using the Service at any time. Contact OceanX support to have your account and data deleted.</p>

      <h2>8. Changes and contact</h2>
      <p>We may update these terms and will show the date of the latest version on this page. For questions, contact OceanX support using the details on your subscription page.</p>
    </article>
  );
}
