import Link from "next/link";
import { PageHeader, InlineAlert } from "@/components/ui";
import { getClientContactProfile } from "@/features/client-portal/contact-profile-service";
import { getClientProfileDetails } from "@/features/client-portal/profile-details-service";

export const dynamic = "force-dynamic";

export default async function ClientAccountPage() {
  const [profile, details] = await Promise.all([getClientContactProfile(), getClientProfileDetails()]);
  return <div className="dashboard-page layout-stack layout-container-readable client-outcome-page">
    <PageHeader eyebrow="Your workspace" title="Account & Support"
      description="Your account information, secure access and help in one place."/>
    {!profile || !details ? <InlineAlert variant="error">Your linked account is unavailable. Contact Zevantaa support.</InlineAlert> :
      <section className="dashboard-workspace-panel layout-stack">
        <h2 className="type-heading-3">Account information</h2>
        <p className="type-supporting">Zevantaa manages your login email and assigned package to protect your account. Ask your Zevantaa representative if either needs correcting.</p>
        <dl className="client-account-facts">
          <div><dt>Full name</dt><dd>{profile.fullName}</dd></div>
          <div><dt>Login email</dt><dd>{profile.primaryEmail}</dd></div>
          <div><dt>Mobile number</dt><dd>{profile.mobileNumber}</dd></div>
          <div><dt>WhatsApp number</dt><dd>{profile.whatsappNumber || "Not provided"}</dd></div>
          <div><dt>Current location</dt><dd>{details.currentLocation}</dd></div>
          <div><dt>Assigned package</dt><dd>{details.packages.find(item=>item.code===details.selectedPackageCode)?.displayName ?? details.selectedPackageCode}</dd></div>
        </dl>
      </section>}
    <section className="dashboard-workspace-panel layout-stack">
      <h2 className="type-heading-3">Need help?</h2>
      <p>For changes to your account, package or document preparation, contact your Zevantaa Careers representative using the contact details provided when you registered.</p>
      <div className="client-outcome-actions">
        <Link className="type-button dashboard-primary-link" href="/client/help">Open Help Desk</Link>
        <Link className="type-button dashboard-primary-link" href="/client/career-profile">Review my career details</Link>
        <Link className="type-button dashboard-text-link" href="/forgot-password">Password assistance</Link>
        <Link className="type-button dashboard-text-link" href="/client/profile">Manage private uploads</Link>
      </div>
    </section>
  </div>;
}
