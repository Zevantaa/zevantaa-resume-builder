"use client";

import { useMemo, useRef, useState } from "react";
import { HELP_CATEGORIES, searchHelpArticles, type HelpArticle, type HelpCategory } from "@/features/help-desk/help-catalog";
import { createHelpRequestAction, feedbackHelpArticleAction } from "@/features/help-desk/help-actions";

type Request = { id: string; subject: string; status: string; description: string; admin_reply: string | null; created_at: string };
type Props = { articles: HelpArticle[]; requests: Request[]; initialTopic?: HelpCategory; initialQuery?: string; result?: string };

export function ClientHelpWorkspace({ articles, requests, initialTopic, initialQuery = "", result }: Props) {
  const [query, setQuery] = useState(initialQuery);
  const [topic, setTopic] = useState<HelpCategory | "">(initialTopic ?? "");
  const [selected, setSelected] = useState<string | null>(null);
  const [mode, setMode] = useState<"answers" | "contact" | "requests">("answers");
  const answerRef = useRef<HTMLDivElement>(null);
  const matches = useMemo(() => searchHelpArticles(articles, query, topic || undefined, "client").slice(0, 25), [articles, query, topic]);
  const chosen = matches.find(a => a.id === selected) ?? articles.find(a => a.id === selected) ?? null;

  function choose(id: string) {
    setSelected(id);
    if (window.matchMedia("(max-width: 47.99rem)").matches) {
      requestAnimationFrame(() => answerRef.current?.scrollIntoView({ block: "start", behavior: "smooth" }));
    }
  }

  return <section className="help-chat" aria-label="Zevantaa help assistant">
    <div className="help-chat__header">
      <div className="help-chat__avatar" aria-hidden="true">Z</div>
      <div><strong>Zevantaa Help Desk</strong><small>Knowledge-powered assistance · No AI</small></div>
      <span className="help-chat__verified">Verified guidance</span>
    </div>
    {result === "submitted" && <p role="status" className="help-chat__notice">Request submitted. View its progress in My requests.</p>}
    {result === "feedback" && <p role="status" className="help-chat__notice">Thank you. Your feedback will help improve this guidance.</p>}
    {result === "invalid" && <p role="alert" className="help-chat__notice">Unable to save. Review the required fields and try again.</p>}
    <div className="help-chat__tabs" role="group" aria-label="Help options">
      <button className={mode === "answers" ? "is-active" : ""} onClick={() => setMode("answers")} type="button">Find answers</button>
      <button className={mode === "contact" ? "is-active" : ""} onClick={() => setMode("contact")} type="button">Contact support</button>
      <button className={mode === "requests" ? "is-active" : ""} onClick={() => setMode("requests")} type="button">My requests ({requests.length})</button>
    </div>
    {mode === "answers" && <div className="help-chat__body">
      <aside className="help-chat__questions" aria-label="Help questions">
        <label htmlFor="help-query">What can we help you with?</label>
        <input id="help-query" autoComplete="off" type="search" value={query} maxLength={120} placeholder="Search onboarding, documents, ATS…" onChange={e => { setQuery(e.target.value); setSelected(null); }} />
        <label className="sr-only" htmlFor="help-category">Filter help topic</label>
        <select id="help-category" value={topic} onChange={e => { setTopic(e.target.value as HelpCategory | ""); setSelected(null); }}>
          <option value="">All topics</option>
          {HELP_CATEGORIES.map(item => <option value={item.id} key={item.id}>{item.label}</option>)}
        </select>
        <p className="help-chat__count" role="status">{matches.length} relevant {matches.length === 1 ? "answer" : "answers"}</p>
        <div className="help-chat__question-list">
          {matches.map(a => <button type="button" key={a.id} aria-pressed={selected === a.id} onClick={() => choose(a.id)} className={selected === a.id ? "is-selected" : ""}>
            <strong>{a.title}</strong><small>{a.summary}</small>
          </button>)}
          {!matches.length && <p>No matching verified article. Try a different phrase or contact support.</p>}
        </div>
      </aside>
      <div className="help-chat__conversation" ref={answerRef} id="help-answer" aria-live="polite" aria-atomic="true">
        <div className="help-chat__bubble help-chat__bubble--agent">
          <small>Zevantaa support</small>
          <p>Welcome. Select a question on the left, or search in your own words. You’ll see the verified answer here without leaving the page.</p>
        </div>
        {chosen ? <>
          <div className="help-chat__bubble help-chat__bubble--question"><p>{chosen.title}</p></div>
          <article className="help-chat__bubble help-chat__bubble--agent">
            <small>Verified answer</small>
            <h2>{chosen.title}</h2>
            <p>{chosen.summary}</p>
            <div className="help-chat__answer">{chosen.body}</div>
            <form action={feedbackHelpArticleAction} className="help-chat__feedback">
              <input type="hidden" name="id" value={chosen.id}/>
              <span>Did this answer your question?</span>
              <button type="submit" name="helpful" value="yes">Yes, helpful</button>
              <button type="submit" name="helpful" value="no">Not yet</button>
            </form>
          </article>
          <button className="help-chat__followup" type="button" onClick={() => setMode("contact")}>Still need help? Contact the support team</button>
        </> : <div className="help-chat__empty"><strong>Your answer will appear here</strong><p>Choose a question to start. This assistant only uses Zevantaa’s published knowledge articles.</p></div>}
      </div>
    </div>}
    {mode === "contact" && <div className="help-chat__single">
      <h2>Speak to our team</h2><p>Share what you need help with. Avoid passwords and sensitive identity documents.</p>
      <form action={createHelpRequestAction} className="help-chat__form">
        <label>Help topic<select name="category" defaultValue={topic || "general"}>{HELP_CATEGORIES.map(x => <option key={x.id} value={x.id}>{x.label}</option>)}</select></label>
        <label>What do you need help with?<input name="subject" minLength={8} maxLength={160} required /></label>
        <label>Tell us a little more<textarea name="description" rows={5} minLength={15} maxLength={3000} required /></label>
        <button className="type-button dashboard-primary-link" type="submit">Send support request</button>
      </form>
    </div>}
    {mode === "requests" && <div className="help-chat__single">
      <h2>My support requests</h2>
      {requests.length ? requests.map(r => <article className="help-chat__request" key={r.id}>
        <div><strong>{r.subject}</strong><small>{r.status} · {new Date(r.created_at).toLocaleDateString("en-IN")}</small></div>
        <p>{r.description}</p>{r.admin_reply && <div className="help-chat__bubble help-chat__bubble--agent"><small>Support response</small><p>{r.admin_reply}</p></div>}
      </article>) : <p>You have no support requests yet.</p>}
      <button type="button" className="type-button dashboard-text-link" onClick={() => setMode("contact")}>Create a request</button>
    </div>}
  </section>;
}
