import Link from "next/link";
import { PageHeader } from "@/components/ui";
import { searchHelpArticles, HELP_CATEGORIES } from "@/features/help-desk/help-catalog";
import { getPublishedHelpArticles } from "@/features/help-desk/help-service";

export const dynamic = "force-dynamic";
export default async function AdminHelpPage({ searchParams }: {
  searchParams: Promise<{ q?: string; topic?: string }>
}) {
  const params = await searchParams;
  const q = typeof params.q === "string" ? params.q.slice(0, 120) : "";
  const topic = HELP_CATEGORIES.find(x => x.id === params.topic)?.id;
  const articles = searchHelpArticles(await getPublishedHelpArticles("admin"), q, topic, "admin");
  return <div className="dashboard-page layout-stack">
    <PageHeader eyebrow="Administrator assistance" title="Admin Help Desk"
      description="Verified operating procedures, searchable by topic. Responses are written and approved by your team." />
    <div className="dashboard-workspace-panel">
      <form action="/admin/help" method="get" className="help-admin-search">
        <label>Search guidance<input name="q" type="search" maxLength={120} defaultValue={q} placeholder="Search a task, question or workflow" /></label>
        <label>Topic<select name="topic" defaultValue={topic ?? ""}>
          <option value="">All topics</option>
          {HELP_CATEGORIES.map(x => <option key={x.id} value={x.id}>{x.label}</option>)}
        </select></label>
        <button type="submit" className="type-button dashboard-primary-link">Find answers</button>
      </form>
    </div>
    <div className="dashboard-workspace-grid">
      <section className="dashboard-workspace-panel layout-stack">
        <h2 className="type-heading-3">Operating guidance</h2>
        <p className="type-supporting">{articles.length} approved articles. Open only the guidance you need.</p>
        <div className="help-admin-articles">
          {articles.slice(0, 35).map(article => <details key={article.id} className="help-admin-article">
            <summary><strong>{article.title}</strong><small>{article.summary}</small></summary>
            <div className="help-admin-article__answer">{article.body}</div>
          </details>)}
          {!articles.length && <p>No approved article matches this search. Add or refine one in the Knowledge Desk.</p>}
        </div>
      </section>
      <aside className="dashboard-workspace-panel layout-stack">
        <h2 className="type-heading-3">Help Desk operations</h2>
        <p>Maintain answers, review client queries and publish accurate guidance without AI-generated responses.</p>
        <Link href="/admin/support" className="type-button dashboard-primary-link">Open support inbox</Link>
        <Link href="/admin/knowledge" className="type-button dashboard-text-link">Manage knowledge and answers</Link>
      </aside>
    </div>
  </div>;
}
