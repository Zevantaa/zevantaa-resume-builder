import type { ResumeReviewDraft } from "./resume-review-parser.ts";

/** Line coverage is diagnostic, not factual accuracy. Do not persist full source text. */
export interface ResumeReviewCoverage {
  mappedLines:number;
  evidenceLines:number;
  headingLines:number;
  unresolvedLines:number;
  unresolvedSample:number[];
}
export function summarizeReviewCoverage(draft:ResumeReviewDraft):ResumeReviewCoverage|undefined {
  const c=draft.coverage;if(!c)return undefined;
  return {mappedLines:c.mapped.length,evidenceLines:c.evidence?.length??0,headingLines:c.headings.length,
    unresolvedLines:c.unresolved.length,unresolvedSample:c.unresolved.slice(0,100)};
}
export function readReviewCoverage(value:unknown):ResumeReviewCoverage|undefined {
  if(!value||typeof value!=="object"||Array.isArray(value))return undefined;
  const v=value as Record<string,unknown>;
  const keys=["mappedLines","evidenceLines","headingLines","unresolvedLines"] as const;
  if(keys.some(k=>typeof v[k]!=="number"||!Number.isSafeInteger(v[k])||Number(v[k])<0||Number(v[k])>2000000))return undefined;
  if(!Array.isArray(v.unresolvedSample)||v.unresolvedSample.length>100||
      v.unresolvedSample.length>Number(v.unresolvedLines)||v.unresolvedSample.some(x=>!Number.isSafeInteger(x)||x<1||x>2000000)||
      new Set(v.unresolvedSample).size!==v.unresolvedSample.length)return undefined;
  return {mappedLines:Number(v.mappedLines),evidenceLines:Number(v.evidenceLines),headingLines:Number(v.headingLines),
    unresolvedLines:Number(v.unresolvedLines),unresolvedSample:v.unresolvedSample};
}
