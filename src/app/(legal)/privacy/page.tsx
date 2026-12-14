import type { Metadata } from "next";

export const metadata: Metadata = { title: "Privacy Policy" };

export default function PrivacyPage() {
  return (
    <article>
      <h1>Privacy Policy</h1>
      <p className="text-sm text-navy-400">Last updated 14 December 2026</p>
      <p>This policy explains what information OceanX Housekeeping collects and how OceanX uses and protects it.</p>

      <h2>What we collect</h2>
      <ul>
        <li><b>Account details:</b> your name, email address, optional phone number and business name, and your password (stored only as a secure hash by our authentication provider).</li>
        <li><b>Business data you enter:</b> properties, rooms, guests (names, phone numbers, optional email and country), stays, cleaning tasks, maintenance records and notes.</li>
        <li><b>Payment submissions:</b> transfer references, payment dates and receipt files you upload. We never receive or store card details.</li>
        <li><b>Activity history:</b> records of changes made in your account, such as check-ins, check-outs and cleaning, so you have an audit trail.</li>
      </ul>

      <h2>How we use it</h2>
      <ul>
        <li>To provide the Service: showing your rooms, stays, calendar, reports and notifications.</li>
        <li>To verify payments and manage your subscription.</li>
        <li>To keep the Service secure and to contact you about your account.</li>
      </ul>
      <p>We do not sell your data or your guests&apos; data, and we do not use it for advertising.</p>

      <h2>How it is protected</h2>
      <ul>
        <li>Data is stored in a managed PostgreSQL database with row-level security, so each account can only access its own records.</li>
        <li>Payment receipts are kept in private storage and opened only through short-lived links, by you and OceanX administrators.</li>
        <li>All traffic is encrypted with HTTPS.</li>
      </ul>

      <h2>Who can see it</h2>
      <p>
        Only you and people who sign in with your account. OceanX administrators can see account and subscription information and payment
        submissions, to provide support and verify payments. Our hosting providers process data on our behalf, under their own security commitments.
      </p>

      <h2>Retention and your choices</h2>
      <p>
        Your data is kept while your account exists, including after a subscription ends, so you can resume. You can update your profile at any
        time and ask OceanX support to export or delete your account and its data.
      </p>

      <h2>Contact</h2>
      <p>For privacy questions, contact OceanX support using the details on your subscription page.</p>
    </article>
  );
}
