import { FloatingHelp } from "@/features/help-desk/floating-help";
import type { ReactNode } from "react";
import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { getClientOnboarding } from "@/features/client-portal/onboarding-service";
import { ONBOARDING_PATHS } from "@/features/client-portal/onboarding-state";

import { DashboardShell, type DashboardNavigationItem } from "@/components/dashboard/dashboard-shell";
import { requireApplicationRole } from "@/features/authentication/authorization";
import { brandLogoPath, getBrandSettings } from "@/features/branding/brand-settings-service";

export const dynamic = "force-dynamic";

const navigation: readonly DashboardNavigationItem[] = [
  { href: "/client", label: "Overview", note: "Your progress and next step" },
  { href: "/client/documents", label: "My Documents", note: "Resumes, cover letters and versions" },
  { href: "/client/ats", label: "ATS Performance", note: "Actual scores and comparisons" },
  { href: "/client/career-profile", label: "Career Profile", note: "Your verified career information" },
  { href: "/client/account", label: "Account & Support", note: "Your account details" },
  { href: "/client/help", label: "Help Desk", note: "Guides and support requests" },
];

export default async function ClientLayout({
  children,
}: {
  children: ReactNode;
}) {
  const [auth, branding] = await Promise.all([
    requireApplicationRole("client"),
    getBrandSettings(),
  ]);
  if (auth.mustChangePassword) redirect("/change-password");
  const onboarding = await getClientOnboarding();
  const path = (await headers()).get("x-zevantaa-path");
  if (onboarding.stage !== "complete" && onboarding.stage !== "deferred" && !ONBOARDING_PATHS.some(allowed => allowed === path) && path !== "/client/account" && path !== "/client/help") redirect("/client/onboarding");
  const visibleNavigation = onboarding.stage === "complete" || onboarding.stage === "deferred" ? navigation : [
    { href: "/client/onboarding", label: "Complete your profile", note: "Three easy steps" },
    { href: "/client/career-profile", label: "Review Career Details" },
    { href: "/client/account", label: "Account & Support" },
    { href: "/client/help", label: "Help Desk", note: "Onboarding guidance and support" },
  ];
  return <DashboardShell navigation={visibleNavigation} portal="client" logoSrc={brandLogoPath(branding)}>{children}<FloatingHelp /></DashboardShell>;
}
