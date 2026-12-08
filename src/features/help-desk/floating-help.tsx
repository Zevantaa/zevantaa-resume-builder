"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { helpContextFromPath, searchHelpArticles, type HelpArticle } from "./help-catalog";

export function FloatingHelp() {
  const path = usePathname();
  const [open,setOpen] = useState(false);
  const [articles,setArticles] = useState<HelpArticle[] | null>(null);
  const [failed,setFailed] = useState(false);
  const [query,setQuery] = useState("");
  const [selected,setSelected] = useState<HelpArticle | null>(null);
  const launcher = useRef<HTMLButtonElement>(null);
  const search = useRef<HTMLInputElement>(null);
  const answer = useRef<HTMLDivElement>(null);
  const topic = helpContextFromPath(path);
  useEffect(() => {
    if (!open) return;
    search.current?.focus({preventScroll:true});
    const controller = new AbortController();
    fetch("/api/client/help-articles",{cache:"no-store",signal:controller.signal})
      .then(r=>{if(!r.ok)throw Error("Unavailable");return r.json()})
      .then(data=>{setArticles(data.articles);setFailed(false)})
      .catch(()=>{if(!controller.signal.aborted)setFailed(true)});
    return ()=>controller.abort();
  },[open]);
  function close(){setOpen(false);launcher.current?.focus({preventScroll:true});}
  const matches = searchHelpArticles(articles ?? [],query,topic,"client").slice(0,8);
  if(path === "/client/help")return null;
  return <div className="floating-help">
    {open && <section className="floating-help-panel" aria-label="Zevantaa help assistant" onKeyDown={e=>{if(e.key==="Escape"){e.stopPropagation();close();}}}>
      <header><div><strong>Zevantaa Help Desk</strong><small>Verified guidance</small></div><button type="button" aria-label="Close help" onClick={close}>×</button></header>
      <div className="floating-help-body">
        <p>How can we help? Search or choose a question.</p>
        <label className="sr-only" htmlFor="floating-help-query">Search help</label>
        <input ref={search} id="floating-help-query" type="search" value={query} maxLength={120} placeholder="Ask a question…" onChange={e=>{setQuery(e.target.value);setSelected(null);}}/>
        {failed ? <p role="status">Help is temporarily unavailable. Open the Help Desk below.</p> : !articles ? <p role="status">Loading guidance…</p> : selected ? <div ref={answer} className="floating-help-answer" aria-live="polite"><button type="button" onClick={()=>setSelected(null)}>← All answers</button><h3>{selected.title}</h3><p>{selected.summary}</p><div>{selected.body}</div></div> : <div className="floating-help-results">{matches.map(a=><button key={a.id} type="button" onClick={()=>{setSelected(a);requestAnimationFrame(()=>answer.current?.scrollIntoView({block:"nearest",behavior:"instant"}));}}>{a.title}</button>)}{!matches.length&&<p>No matching answer. Contact our team below.</p>}</div>}
      </div>
      <footer><Link href={topic?"/client/help?topic="+topic:"/client/help"} onClick={()=>setOpen(false)}>Full Help Desk & support</Link></footer>
    </section>}
    <button ref={launcher} className="floating-help-launcher" type="button" aria-expanded={open} onClick={()=>open?close():setOpen(true)}>{open?"Close help":"Need help?"}</button>
  </div>;
}
