import Link from "next/link";
import { PageHeader } from "@/components/ui";
import { HELP_CATEGORIES, searchHelpArticles, type HelpCategory } from "@/features/help-desk/help-catalog";
import { createHelpRequestAction, feedbackHelpArticleAction } from "@/features/help-desk/help-actions";
import { getPublishedHelpArticles, getClientHelpRequests } from "@/features/help-desk/help-service";

export const dynamic="force-dynamic";
export default async function ClientHelpPage({searchParams}:{
  searchParams:Promise<{q?:string;topic?:string;article?:string;result?:string}>
}){
  const params=await searchParams;
  const query=typeof params.q==="string"?params.q.trim().slice(0,120):"";
  const topic=HELP_CATEGORIES.find(x=>x.id===params.topic)?.id;
  const [articles,requests]=await Promise.all([getPublishedHelpArticles("client"),getClientHelpRequests()]);
  const found=searchHelpArticles(articles,query,topic,"client");
  const visible=found.slice(0,20);
  const chosen=articles.find(x=>x.id===params.article)??null;
  const currentTopic=topic??"general";
  return <div className="dashboard-page layout-stack client-outcome-page">
    <PageHeader eyebrow="Zevantaa Help Desk" title="How can we help?"
      description="Instant help from Zevantaa's verified knowledge base. No AI responses or invented answers."/>
    {params.result==="submitted"&&<p role="status" className="dashboard-workspace-panel">
      Your support request was submitted. You can follow its status below.
    </p>}
    {params.result==="feedback"&&<p role="status" className="dashboard-workspace-panel">Thanks for your feedback. It helps improve our answers.</p>}
    {params.result==="invalid"&&<p role="alert" className="dashboard-workspace-panel">The request could not be saved. Check the fields and try again.</p>}
    <section className="dashboard-workspace-panel layout-stack" aria-labelledby="help-search-heading">
      <h2 id="help-search-heading" className="type-heading-3">Find an answer</h2>
      <form action="/client/help" method="get" className="layout-stack">
        <label className="regional-field" htmlFor="help-query">Search questions, steps or keywords
          <input id="help-query" type="search" name="q" maxLength={120} defaultValue={query}
            placeholder="For example: How do I skip regional questions?" />
        </label>
        <label className="regional-field" htmlFor="help-topic">Topic
          <select id="help-topic" name="topic" defaultValue={topic??""}>
            <option value="">All help topics</option>
            {HELP_CATEGORIES.map(x=><option value={x.id} key={x.id}>{x.label}</option>)}
          </select>
        </label>
        <button type="submit" className="type-button dashboard-primary-link">Search help</button>
      </form>
    </section>
    {chosen&&<section className="dashboard-workspace-panel layout-stack" aria-labelledby="help-article-heading">
      <span className="client-outcome-kicker">VERIFIED ANSWER</span>
      <h2 className="type-heading-3" id="help-article-heading">{chosen.title}</h2>
      <p>{chosen.summary}</p>
      <p style={{whiteSpace:"pre-wrap"}}>{chosen.body}</p>
      <form action={feedbackHelpArticleAction} className="client-outcome-actions">
        <input type="hidden" name="id" value={chosen.id}/>
        <button type="submit" name="helpful" value="yes" className="type-button">This helped</button>
        <button type="submit" name="helpful" value="no" className="type-button">I still need help</button>
      </form>
      <Link href="/client/help" className="type-button dashboard-text-link">Browse all answers</Link>
    </section>}
    <section className="dashboard-workspace-panel layout-stack" aria-labelledby="help-results-heading">
      <h2 className="type-heading-3" id="help-results-heading">
        {query?"Search results":topic?"Help for "+HELP_CATEGORIES.find(x=>x.id===topic)?.label:"Popular questions"}
      </h2>
      {visible.length?<div className="client-outcome-document-list">
        {visible.map(item=><article key={item.id}>
          <div><strong>{item.title}</strong><small>{item.summary}</small></div>
          <Link className="type-button dashboard-text-link" href={{
            pathname:"/client/help",query:{article:item.id,...(topic?{topic}:{}),...(query?{q:query}:{})}
          }}>Read answer</Link>
        </article>)}
      </div>:<p role="status">No published answer matches your search. Try another keyword or submit a support request below.</p>}
    </section>
    <section className="dashboard-workspace-panel layout-stack" aria-labelledby="support-request-heading">
      <h2 id="support-request-heading" className="type-heading-3">Need personal assistance?</h2>
      <p>Send a question to Zevantaa support. A team member can review the details and reply here.
        Do not include passwords, passport numbers or other sensitive documents.</p>
      <form action={createHelpRequestAction} className="layout-stack">
        <label className="regional-field" htmlFor="support-category">Help topic
          <select id="support-category" name="category" defaultValue={currentTopic}>
            {HELP_CATEGORIES.map(x=><option key={x.id} value={x.id}>{x.label}</option>)}
          </select>
        </label>
        <label className="regional-field" htmlFor="support-subject">What do you need help with?
          <input id="support-subject" type="text" name="subject" minLength={8} maxLength={160} required/>
        </label>
        <label className="regional-field" htmlFor="support-description">Describe what happened
          <textarea id="support-description" name="description" minLength={15} maxLength={3000} rows={4} required/>
        </label>
        <button className="type-button dashboard-primary-link" type="submit">Submit support request</button>
      </form>
    </section>
    <section className="dashboard-workspace-panel layout-stack" aria-labelledby="support-history-heading">
      <h2 id="support-history-heading" className="type-heading-3">My support requests</h2>
      {requests.length?<div className="layout-stack">{requests.map(item=><article key={item.id}
        className="regional-subcard layout-stack">
        <div><strong>{item.subject}</strong> · <span>{item.status}</span></div>
        <p>{item.description}</p>
        {item.admin_reply&&<p><strong>Zevantaa response:</strong> {item.admin_reply}</p>}
        <small>Submitted {new Date(item.created_at).toLocaleDateString("en-IN")}</small>
      </article>)}</div>:<p>No support requests submitted yet.</p>}
    </section>
  </div>;
}
