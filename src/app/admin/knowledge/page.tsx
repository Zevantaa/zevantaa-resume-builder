import Link from "next/link";
import { PageHeader } from "@/components/ui";
import { HELP_CATEGORIES } from "@/features/help-desk/help-catalog";
import { publishHelpArticleAction } from "@/features/help-desk/help-actions";
import { getAdminKnowledgeArticles,getHelpFeedbackSummary } from "@/features/help-desk/help-service";

export const dynamic="force-dynamic";
export default async function AdminKnowledgePage({searchParams}:{
  searchParams:Promise<{edit?:string;result?:string}>
}){
  const params=await searchParams;
  const [articles,feedback]=await Promise.all([getAdminKnowledgeArticles(),getHelpFeedbackSummary()]);
  const editing=articles.find(item=>item.id===params.edit);
  const published=articles.filter(item=>item.status==="published").length;
  const draft=articles.filter(item=>item.status==="draft").length;
  return <div className="dashboard-page layout-stack">
    <PageHeader eyebrow="Help Desk administration" title="Knowledge Desk"
      description="Create, review and publish human-written help. Only approved articles appear to clients. No AI used."/>
    {params.result==="saved"&&<p role="status" className="dashboard-workspace-panel">Knowledge version saved.</p>}
    {params.result==="review"&&<p role="alert" className="dashboard-workspace-panel">Article could not be saved. It may have changed; reload and review it again.</p>}
    {params.result==="invalid"&&<p role="alert" className="dashboard-workspace-panel">Check article fields and try again.</p>}
    <section className="client-outcome-metrics" aria-label="Knowledge status">
      <div><span>Published answers</span><strong>{published}</strong></div>
      <div><span>Drafts awaiting review</span><strong>{draft}</strong></div>
      <div><span>All retained articles</span><strong>{articles.length}</strong></div>
    </section>
    <div className="dashboard-workspace-grid">
    <section className="dashboard-workspace-panel layout-stack" aria-labelledby="knowledge-editor-heading">
      <div className="client-outcome-section-title">
        <h2 className="type-heading-3" id="knowledge-editor-heading">
          {editing?"Edit knowledge article":"Add knowledge"}
        </h2>
        {editing&&<Link href="/admin/knowledge" className="type-button dashboard-text-link">Create new article</Link>}
      </div>
      <p>Use clear steps, verified answers and searchable synonyms. Saving a draft does not expose it to clients.
        Publishing requires an explicit choice. Historical revisions are retained.</p>
      <form key={editing?.id??"new"} action={publishHelpArticleAction} className="layout-stack">
        <input type="hidden" name="id" value={editing?.id??""}/>
        <input type="hidden" name="revision" value={editing?.revision??0}/>
        <label className="regional-field">Question / article title
          <input name="title" defaultValue={editing?.title??""} minLength={5} maxLength={140} required/>
        </label>
        <label className="regional-field">Short answer
          <textarea name="summary" defaultValue={editing?.summary??""} rows={2}
            minLength={10} maxLength={300} required/>
        </label>
        <label className="regional-field">Step-by-step help (plain text)
          <textarea name="body" defaultValue={editing?.body??""} rows={8}
            minLength={15} maxLength={10000} required/>
        </label>
        <label className="regional-field">Category
          <select name="category" defaultValue={editing?.category??"onboarding"}>
            {HELP_CATEGORIES.map(item=><option key={item.id} value={item.id}>{item.label}</option>)}
          </select>
        </label>
        <label className="regional-field">Who can see this answer?
          <select name="audience" defaultValue={editing?.audience??"client"}>
            <option value="client">Clients only</option>
            <option value="admin">Administrators only</option>
            <option value="both">Clients and administrators</option>
          </select>
        </label>
        <label className="regional-field">Search keywords and synonyms (comma-separated, maximum 20)
          <input name="keywords" defaultValue={editing?.keywords.join(", ")??""} maxLength={1200}
            placeholder="visa, eligibility, notice period"/>
        </label>
        <p className="type-supporting">Current version: {editing?.revision??"New"} · Current status: {editing?.status??"New draft"}</p>
        <div className="client-outcome-actions">
          <button className="type-button" type="submit" name="intent" value="draft">Save as draft</button>
          <button className="type-button dashboard-primary-link" type="submit" name="intent" value="published">Publish approved answer</button>
          {editing&&<button className="type-button" type="submit" name="intent" value="archived">Archive article</button>}
        </div>
      </form>
    </section>
    <section className="dashboard-workspace-panel layout-stack" aria-labelledby="knowledge-library-heading">
      <h2 className="type-heading-3" id="knowledge-library-heading">Knowledge library and feedback</h2>
      <div className="client-outcome-document-list">
        {articles.map(item=><article key={item.id}>
          <div><strong>{item.title}</strong>
            <small>{item.category} · {item.audience} · {item.status} · Revision {item.revision}</small>
            <small>Helpful: {feedback[item.id]?.positive??0} · Needs improvement: {feedback[item.id]?.negative??0}</small>
          </div>
          <Link className="type-button dashboard-text-link"
            href={{pathname:"/admin/knowledge",query:{edit:item.id}}}>Edit / review</Link>
        </article>)}
      </div>
    </section>
    </div>
  </div>;
}
