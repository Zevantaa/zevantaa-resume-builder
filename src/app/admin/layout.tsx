import type { ReactNode } from "react";

import { DashboardShell, type DashboardNavigationItem } from "@/components/dashboard/dashboard-shell";
import { requireApplicationRole } from "@/features/authentication/authorization";
import { brandLogoPath, getBrandSettings } from "@/features/branding/brand-settings-service";

export const dynamic = "force-dynamic";

const navigation: readonly DashboardNavigationItem[] = [
  { href: "/admin", label: "Overview" },
  { href: "/admin/clients", label: "Client directory" },
  { href: "/admin/clients/archived", label: "Archived clients" },
  { href: "/admin/clients/new", label: "Create client" },
  { href: "/admin/documents", label: "Documents" },
  { href: "/admin/workflow", label: "Workflow" },
  { href: "/admin/onboarding", label: "Onboarding" },
  { href: "/admin/templates", label: "Template library" },
  { href: "/admin/appearance", label: "Appearance" },
  { href: "/admin/help", label: "Admin Help Desk" },
  { href: "/admin/knowledge", label: "Knowledge Desk" },
  { href: "/admin/support", label: "Support requests" },
];

export default async function AdminLayout({
  children,
}: {
  children: ReactNode;
}) {
  const [, branding] = await Promise.all([
    requireApplicationRole("admin"),
    getBrandSettings(),
  ]);
  return <DashboardShell navigation={navigation} portal="admin" logoSrc={brandLogoPath(branding)}>{children}</DashboardShell>;
}
