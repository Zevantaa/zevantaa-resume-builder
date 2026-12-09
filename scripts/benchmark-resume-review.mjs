import {readFileSync} from "node:fs";
import {parseResumeReview} from "../src/features/document-generation/resume-review-parser.ts";
import {scoreEmployment,scoreResponsibilities} from "./resume-record-scoring.mjs";
const path=process.argv[2];
if(!path)throw new Error("Usage: node scripts/benchmark-resume-review.mjs <private-fixtures.json>");
const cases=JSON.parse(readFileSync(path,"utf8"));
if(!Array.isArray(cases)||!cases.length)throw new Error("Expected nonempty array of {id,text,expected:[{section,fields}]}");
const normalize=v=>String(v).normalize("NFKC").trim().replace(/\s+/gu," ").toLowerCase();
const totals={tp:0,fp:0,fn:0};
const results=[];
const relationships={employment:{tp:0,fp:0,fn:0},responsibilities:{tp:0,fp:0,fn:0}};
let relationshipCases=0;
for(const [index,c] of cases.entries()){
 if(typeof c.text!=="string"||!Array.isArray(c.expected))throw new Error("Invalid fixture at index "+index);
 const start=performance.now(),draft=parseResumeReview(c.text);
 const flatten=entries=>entries.flatMap(e=>Object.entries(e.fields).filter(([,v])=>String(v).trim()).map(([k,v])=>JSON.stringify([e.section,k,normalize(v)])));
 const expected=flatten(c.expected),actual=flatten(draft.proposals),remaining=new Map();
 for(const k of expected)remaining.set(k,(remaining.get(k)||0)+1);
 let tp=0,fp=0;
 for(const k of actual){if(remaining.get(k)>0){tp++;remaining.set(k,remaining.get(k)-1);}else fp++;}
 const fn=expected.length-tp;
 totals.tp+=tp;totals.fp+=fp;totals.fn+=fn;
 let recordScores=null;
 if(Array.isArray(c.employment)){relationshipCases++;recordScores={employment:scoreEmployment(c.employment,draft.proposals),responsibilities:scoreResponsibilities(c.employment,draft.proposals)};for(const kind of Object.keys(relationships))for(const key of ["tp","fp","fn"])relationships[kind][key]+=recordScores[kind][key];}
 results.push({caseIndex:index,tp,fp,fn,recordScores,unresolvedLines:draft.coverage?.unresolved.length??null,elapsedMs:Math.round(performance.now()-start)});
}
const precision=totals.tp/(totals.tp+totals.fp||1),recall=totals.tp/(totals.tp+totals.fn||1);
for(const score of Object.values(relationships)){score.precision=score.tp/(score.tp+score.fp||1);score.recall=score.tp/(score.tp+score.fn||1);}
console.log(JSON.stringify({relationshipCases,relationships,cases:cases.length,...totals,precision,recall,f1:2*precision*recall/(precision+recall||1),results},null,2));
