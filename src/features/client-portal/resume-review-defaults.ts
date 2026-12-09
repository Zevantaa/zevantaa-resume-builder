import type { ResumeReviewProposal } from "../document-generation/resume-review-parser";
import { reviewedEntries } from "../document-generation/resume-review-validation.ts";

export type ProposalState="new"|"already-saved"|"conflict";
/** Include every valid, nonconflicting new fact without individual selection.
 * Already saved facts remain in the existing profile; do not duplicate them.
 * Ambiguous/invalid candidates are visible but never silently committed. */
export function defaultReviewSelection(proposals:ResumeReviewProposal[],states:Record<string,ProposalState>):Record<string,boolean>{
 const result:Record<string,boolean>={};
 for(const p of proposals){
   if(states[p.id]!=="new"||p.id.startsWith("correction:")){result[p.id]=false;continue;}
   const data=new FormData();
   data.set("accept:"+p.id,"on");
   for(const [key,value] of Object.entries(p.fields))data.set("field:"+p.id+":"+key,value);
   try{result[p.id]=reviewedEntries(data,[p])?.length===1;}catch{result[p.id]=false;}
 }
 return result;
}
