import assert from "node:assert/strict";
import test from "node:test";
import {defaultReviewSelection} from "../src/features/client-portal/resume-review-defaults.ts";
import {reviewedEntries} from "../src/features/document-generation/resume-review-validation.ts";
const proposal=(id,section,fields)=>({id,section,sourceLines:[1],fields});
const job=proposal("employment:1","employment",{jobTitle:"Analyst",employerName:"Fictional Company",location:"",startDate:"2020",endDate:"2024",isCurrentRole:"false",description:"",highlights:"Prepared reports."});
const skill=proposal("skills:2","skills",{name:"Financial Reporting"});
const degree=proposal("education:3","education",{qualification:"BSc",institutionName:"Example University",startDate:"",endDate:"",completionYear:"2020",gradeResult:""});
const invalid=proposal("education:4","education",{...degree.fields,institutionName:""});
const conflict=proposal("employment:5","employment",{...job.fields});
const saved=proposal("skills:6","skills",{name:"SQL"});
const correction=proposal("correction:employment:7","employment",{...job.fields});
const entries=[job,skill,degree,invalid,conflict,saved,correction],states=Object.fromEntries(entries.map(p=>[p.id,"new"]));
states[conflict.id]="conflict";states[saved.id]="already-saved";
test("all valid new facts are included by default without duplicate or uncertain records",()=>{
 assert.deepEqual(defaultReviewSelection(entries,states),{[job.id]:true,[skill.id]:true,[degree.id]:true,[invalid.id]:false,[conflict.id]:false,[saved.id]:false,[correction.id]:false});
});
test("opt-out review submits untouched defaults, with only an explicitly excluded skill removed",()=>{
 const selected=defaultReviewSelection(entries,states);
 selected[skill.id]=false;
 const data=new FormData();
 for(const p of entries){data.set("accept:"+p.id,selected[p.id]?"on":"off");for(const [k,v] of Object.entries(p.fields))data.set("field:"+p.id+":"+k,v);}
 assert.deepEqual(reviewedEntries(data,entries),[job,degree]);
});
