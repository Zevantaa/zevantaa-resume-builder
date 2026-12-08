import type { ReactNode } from "react";

import { DashboardShell, type DashboardNavigationItem } from "@/components/dashboard/dashboard-shell";
import { requireApplicationRole } from "@/features/authentication/authorization";
import { brandLogoPath, getBrandSettings } from "@/features/branding/brand-settings-service";

export const dynamic = "force-dynamic";

const navigation: readonly DashboardNavigationItem[] = [
  { href: "/admin", label: "Overview", group: "Workspace" },
  { href: "/admin/clients", label: "Client directory", group: "Clients" },
  { href: "/admin/clients/new", label: "Create client", group: "Clients" },
  { href: "/admin/clients/archived", label: "Archived clients", group: "Clients" },
  { href: "/admin/onboarding", label: "Onboarding", group: "Operations" },
  { href: "/admin/workflow", label: "Workflow", group: "Operations" },
  { href: "/admin/documents", label: "Documents", group: "Operations" },
  { href: "/admin/templates", label: "Template Studio", group: "Content & design" },
  { href: "/admin/appearance", label: "Appearance", group: "Content & design" },
  { href: "/admin/support", label: "Support inbox", group: "Help & support" },
  { href: "/admin/knowledge", label: "Knowledge Desk", group: "Help & support" },
  { href: "/admin/help", label: "Admin Help Desk", group: "Help & support" },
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
