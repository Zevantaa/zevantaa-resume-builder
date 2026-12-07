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
  { href: "/client", label: "Overview" },
  { href: "/client/profile", label: "View profile & uploads" },
  { href: "/client/career-profile", label: "Update career profile" },
  { href: "/client/regional-intake", label: "Regional targets" },
  { href: "/client/documents", label: "Resumes & documents" },
  { href: "/client/cover-letters", label: "Cover letters" },
  { href: "/client/ats", label: "ATS status" },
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
  if (onboarding.stage !== "complete" && !ONBOARDING_PATHS.some(allowed => allowed === path)) redirect("/client/onboarding");
  const visibleNavigation = onboarding.stage === "complete" ? navigation : [
    { href: "/client/onboarding", label: "Onboarding progress" },
    ...navigation.filter(item => ONBOARDING_PATHS.some(path => path === item.href)),
    { href: "/client/resume-input", label: "Review extracted facts" },
  ];
  return <DashboardShell navigation={visibleNavigation} portal="client" logoSrc={brandLogoPath(branding)}>{children}</DashboardShell>;
}
