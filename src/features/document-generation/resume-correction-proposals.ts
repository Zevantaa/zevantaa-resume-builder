import type { ResumeReviewDraft, ResumeReviewProposal } from "./resume-review-parser.ts";

/** Editable, source-linked candidates that must pass normal review validation.
 * Keep these out of automatic proposal benchmarks and never infer missing values. */
export function buildReviewProposals(draft: ResumeReviewDraft): ResumeReviewProposal[] {
  const output=draft.proposals.slice(0,200);
  const add=(section:ResumeReviewProposal["section"],sourceLines:number[],fields:Record<string,string>)=>{
    if(output.length>=200)return;
    output.push({id:"correction:"+section+":"+sourceLines.join("-"),section,sourceLines,fields});
  };
  for(const record of draft.reviewOnlyEmployment??[]){
    add("employment",record.sourceLines,{...record.fields});
  }
  for(const fact of draft.sourceFacts??[]){
    if(fact.field==="qualification"){
      const year=draft.sourceFacts?.find(f=>f.field==="educationYear"&&f.sourceLines.join(",")===fact.sourceLines.join(","));
      add("education",fact.sourceLines,{qualification:fact.value,institutionName:"",startDate:"",endDate:"",completionYear:year?.value??"",gradeResult:""});
    }else if(fact.field==="certificateName"){
      add("certifications",fact.sourceLines,{name:fact.value,issuingOrganization:"",issuedOn:"",issueYear:"",expiresOn:"",expiryYear:""});
    }
  }
  return output;
}
