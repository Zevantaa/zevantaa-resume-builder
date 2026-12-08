import Link from "next/link";
import { InlineAlert, PageHeader } from "@/components/ui";
import { getCurrentClientAtsComparison, getCurrentClientAtsStatus } from "@/features/client-portal/client-ats-score-service";
import { IndicativeAtsPanel } from "@/features/document-generation/indicative-ats-panel";
import { DocumentAtsComparisonCard } from "@/features/document-generation/document-ats-comparison-card";
import { getCurrentClientDocumentAtsComparison } from "@/features/document-generation/document-ats-comparison-service";

export const dynamic="force-dynamic";
export default async function ClientAtsPage() {
  const [status,comparison,documentComparison]=await Promise.all([
    getCurrentClientAtsStatus(),getCurrentClientAtsComparison(),getCurrentClientDocumentAtsComparison(),
  ]);
  const score=status?.score??null;
  const compatibility=status?.compatibility??null;
  const measured=documentComparison?.variants.find(v=>v.compatible && v.delta!==null)??null;
  return <div className="dashboard-page client-outcome-page layout-stack">
    <PageHeader title="ATS Performance" eyebrow="Your career workspace"
      description="See how your original and generated resumes compare. Measurements use verified document text, not estimated improvements."/>
    <section className="client-outcome-metrics" aria-label="Measured document comparison">
      <div><span>Original resume</span><strong>{measured?.original?.score!=null?`${measured.original.score}/100`:"—"}</strong><small>{measured?"Measured source document":"Compatible assessment pending"}</small></div>
      <div><span>Generated resume</span><strong>{measured?.optimized?.score!=null?`${measured.optimized.score}/100`:"—"}</strong><small>{measured?.optimized.label??"Verified generated assessment pending"}</small></div>
      <div><span>Score improvement</span><strong>{measured?.delta!=null?`${measured.delta>=0?"+":""}${measured.delta} points`:"—"}</strong><small>{measured?"Same assessment methodology":"No valid before/after comparison yet"}</small></div>
    </section>
    <DocumentAtsComparisonCard comparison={documentComparison}/>
    {compatibility&&<section className="dashboard-workspace-panel layout-stack" aria-labelledby="jd-score-heading">
      <span className="client-outcome-kicker">MATCH THE TARGET JOB</span>
      <h2 className="type-heading-3" id="jd-score-heading">Job-description compatibility: {compatibility.score}/100</h2>
      <p className="type-supporting">This is a separate, rules-based keyword check against career facts you confirmed. It does not predict hiring or guarantee ATS acceptance.</p>
      <div className="client-ats-keyword-grid">
        <div><strong>Matched keywords ({compatibility.matched.length})</strong>
          {compatibility.matched.length?<ul>{compatibility.matched.map(word=><li key={word}>{word}</li>)}</ul>:<p className="type-supporting">No confirmed keyword matches yet.</p>}</div>
        <div><strong>Not found ({compatibility.missing.length})</strong>
          {compatibility.missing.length?<ul>{compatibility.missing.map(word=><li key={word}>{word}</li>)}</ul>:<p className="type-supporting">No missing keywords reported.</p>}</div>
      </div>
      <p className="type-supporting">Version: {compatibility.algorithmVersion}. Only add missing skills or experience if they are genuinely accurate.</p>
    </section>}
    {score?<IndicativeAtsPanel result={score} comparison={comparison}/>:
      <InlineAlert variant="information">Your profile-based score is not currently available. Complete your verified career details first.</InlineAlert>}
    <aside className="client-outcome-next-link"><span>Want to download a verified resume?</span>
      <Link href="/client/documents">Go to My Documents</Link></aside>
  </div>;
}
