import { Suspense } from "react";
import { AdminDirectoryWorkspace } from "./admin-directory-workspace";

export async function ClientListPage({ searchParams = {} }: {
  searchParams?: { q?: string | string[]; package?: string | string[];
    status?: string | string[]; page?: string | string[] };
}) {
  return <Suspense fallback={<section className="dashboard-page dashboard-workspace-panel layout-stack"
    aria-busy="true" aria-label="Loading client directory">
    <h1 className="type-heading-1">Clients</h1>
    <p className="type-supporting" role="status">Loading client directory and available filters…</p>
  </section>}>
    <AdminDirectoryWorkspace mode="directory" searchParams={searchParams} />
  </Suspense>;
}
