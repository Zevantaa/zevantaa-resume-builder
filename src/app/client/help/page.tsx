import { PageHeader } from "@/components/ui";
import { HELP_CATEGORIES } from "@/features/help-desk/help-catalog";
import { ClientHelpWorkspace } from "@/features/help-desk/client-help-workspace";
import { getPublishedHelpArticles, getClientHelpRequests } from "@/features/help-desk/help-service";

export const dynamic = "force-dynamic";

export default async function ClientHelpPage({ searchParams }: {
  searchParams: Promise<{ q?: string; topic?: string; result?: string }>
}) {
  const params = await searchParams;
  const [articles, requests] = await Promise.all([getPublishedHelpArticles("client"), getClientHelpRequests()]);
  const initialTopic = HELP_CATEGORIES.find(item => item.id === params.topic)?.id;
  return <div className="dashboard-page help-page">
    <PageHeader eyebrow="Client support" title="How can we help?"
      description="Quick, reliable answers and direct support in one place." />
    <ClientHelpWorkspace articles={articles} requests={requests}
      initialTopic={initialTopic} initialQuery={typeof params.q === "string" ? params.q.slice(0, 120) : ""}
      result={params.result} />
  </div>;
}
