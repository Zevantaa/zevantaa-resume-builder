import { Suspense } from "react";
import { AdminDirectoryWorkspace } from "./admin-directory-workspace";

export async function AdminDashboardPage({ searchParams = {} }: {
  searchParams?: { q?: string | string[]; package?: string | string[];
    status?: string | string[]; page?: string | string[] };
}) {
  return <>
    <Suspense fallback={<section className="dashboard-workspace-panel layout-stack"
      aria-busy="true" aria-label="Loading client pipeline">
      <h2 className="type-heading-2">Client pipeline</h2>
      <p className="type-supporting" role="status">Loading current client and document status…</p>
    </section>}>
      <AdminDirectoryWorkspace mode="overview" searchParams={searchParams} />
    </Suspense>
  </>;
}
