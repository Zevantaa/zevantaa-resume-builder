import Link from "next/link";
import { PageHeader } from "@/components/ui";
import { searchHelpArticles,HELP_CATEGORIES } from "@/features/help-desk/help-catalog";
import { getPublishedHelpArticles } from "@/features/help-desk/help-service";
export const dynamic="force-dynamic";
export default async function AdminHelpPage({searchParams}:{
  searchParams:Promise<{q?:string;topic?:string}>
}){
  const params=await searchParams;
  const q=typeof params.q==="string"?params.q.slice(0,120):"";
  const topic=HELP_CATEGORIES.find(x=>x.id===params.topic)?.id;
  const articles=searchHelpArticles(await getPublishedHelpArticles("admin"),q,topic,"admin");
  return <div className="dashboard-page layout-stack">
    <PageHeader eyebrow="Administrator assistance" title="Admin Help Desk"
      description="Verified operating procedures and internal guidance; answers are human-authored."/>
    <section className="dashboard-workspace-panel layout-stack">
      <form action="/admin/help" method="get" className="layout-stack">
        <label className="regional-field">Search administrator help
          <input name="q" type="search" maxLength={120} defaultValue={q}/>
        </label>
        <button type="submit" className="type-button dashboard-primary-link">Find answers</button>
      </form>
    </section>
    {articles.slice(0,35).map(article=><details key={article.id} className="dashboard-workspace-panel">
      <summary><strong>{article.title}</strong> — {article.summary}</summary>
      <p style={{whiteSpace:"pre-wrap"}}>{article.body}</p>
    </details>)}
    {!articles.length&&<p>No approved knowledge matches your search. Add an article in the Knowledge Desk.</p>}
    <Link href="/admin/knowledge" className="type-button dashboard-text-link">Manage knowledge articles</Link>
    <Link href="/admin/support" className="type-button dashboard-text-link">Open client support queue</Link>
  </div>;
}
