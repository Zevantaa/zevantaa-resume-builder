import Link from "next/link";
import { getCurrentClientDocumentAtsComparison } from "@/features/document-generation/document-ats-comparison-service";

/** ATS assessment reads are non-critical for first paint: this server
 * component streams after the package and private document status are ready.
 */
export async function ClientDashboardAtsPanel() {
  const documentComparison=await getCurrentClientDocumentAtsComparison();
  const comparison=documentComparison?.variants.find(item=>item.compatible&&item.delta!==null)??null;
  const originalScore=comparison?.original?.score??null;
  const generatedScore=comparison?.optimized?.score??null;
  const delta=comparison?.delta??null;
  return <>
        <section className="dashboard-workspace-panel layout-stack" aria-labelledby="outcome-ats-heading">
          <div className="client-outcome-section-title">
            <div><span className="client-outcome-kicker">YOUR RESUME IMPROVEMENT</span>
              <h2 className="type-heading-3" id="outcome-ats-heading">ATS Performance</h2>
              <p>Compare your original against actual generated documents using the same assessment methodology.</p>
            </div>
            <Link href="/client/ats" className="type-button dashboard-text-link">View detailed analysis</Link>
          </div>
          <div className="client-outcome-comparison">
            <div><span>Original resume</span><strong>{originalScore===null?"Pending":`${originalScore}/100`}</strong></div>
            <div><span>Generated resume</span><strong>{generatedScore===null?"Pending":`${generatedScore}/100`}</strong></div>
            <div><span>Measured change</span><strong>{delta===null?"Not available":`${delta>0?"+":""}${delta} points`}</strong></div>
          </div>
          <p className="type-supporting">These are internal, document-based indicators and not guarantees of third-party ATS acceptance. No comparison is shown until both measurements are compatible.</p>
        </section>
  </>;
}
