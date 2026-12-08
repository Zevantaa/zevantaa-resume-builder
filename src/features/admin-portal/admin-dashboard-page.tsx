import Link from "next/link";
import { Suspense } from "react";
import { AdminDirectoryWorkspace } from "./admin-directory-workspace";

export async function AdminDashboardPage({ searchParams = {} }: {
  searchParams?: { q?: string | string[]; package?: string | string[];
    status?: string | string[]; page?: string | string[] };
}) {
  return <>
    <section className="dashboard-workspace-panel layout-stack">
      <h2 className="type-heading-3">Help Desk & Knowledge Desk</h2>
      <p className="type-supporting">Publish reviewed operating guidance, improve answers using client feedback,
        and respond to unresolved requests. All answers are human-authored.</p>
      <div className="client-outcome-actions">
        <Link href="/admin/knowledge" className="type-button dashboard-primary-link">Manage knowledge</Link>
        <Link href="/admin/support" className="type-button dashboard-text-link">Review client requests</Link>
        <Link href="/admin/help" className="type-button dashboard-text-link">Search admin help</Link>
      </div>
    </section>
    <Suspense fallback={<section className="dashboard-workspace-panel layout-stack"
      aria-busy="true" aria-label="Loading client pipeline">
      <h2 className="type-heading-2">Client pipeline</h2>
      <p className="type-supporting" role="status">Loading current client and document status…</p>
    </section>}>
      <AdminDirectoryWorkspace mode="overview" searchParams={searchParams} />
    </Suspense>
  </>;
}
