import {registerHooks} from "node:module";
import {readFileSync,writeFileSync,realpathSync} from "node:fs";
import {resolve,relative,isAbsolute,extname} from "node:path";
import {createHash} from "node:crypto";
import {execFileSync} from "node:child_process";
registerHooks({resolve(specifier,context,nextResolve){
 if(specifier==="server-only")return {url:"data:text/javascript,export {}",shortCircuit:true};
 if(specifier==="@/features/client-portal/intake-file-validation")return nextResolve(new URL("../src/features/client-portal/intake-file-validation.ts",import.meta.url).href,context);
 if(specifier.startsWith("./")&&context.parentURL?.endsWith(".ts")&&!/\.[cm]?[jt]s$/.test(specifier))return nextResolve(specifier+".ts",context);
 return nextResolve(specifier,context);
}});
const {extractResumeTextFromBytes:extract}=await import("../src/features/document-generation/extract-resume-text.ts");
const {parseResumeReview}=await import("../src/features/document-generation/resume-review-parser.ts");
const {scoreEmployment,scoreResponsibilities}=await import("./resume-record-scoring.mjs");
const {scoreResumeFields,aggregateFieldScores}=await import("./resume-field-scoring.mjs");
const {expectedSourceClass,scoreStructuredRecords,evaluateReleaseEvidence}=await import("./resume-release-evidence.mjs");
const [rootArg,manifest,output]=process.argv.slice(2);
if(!rootArg||!manifest||!output)throw Error("Usage: node scripts/benchmark-resume-files.mjs corpus-root manifest.json report.json");
const manifestBytes=readFileSync(manifest);
const manifestSha256=createHash("sha256").update(manifestBytes).digest("hex");
let revision=null,trackedTreeClean=null;try{revision=execFileSync("git",["rev-parse","HEAD"],{encoding:"utf8",stdio:["ignore","pipe","ignore"]}).trim();trackedTreeClean=!execFileSync("git",["status","--porcelain","--untracked-files=no"],{encoding:"utf8",stdio:["ignore","pipe","ignore"]}).trim();}catch{/* unversioned checkout */}
const root=realpathSync(rootArg),cases=JSON.parse(manifestBytes.toString("utf8"));
if(!Array.isArray(cases)||!cases.length)throw Error("Expected array of {id,file,employment}");
const mime={pdf:"application/pdf",docx:"application/vnd.openxmlformats-officedocument.wordprocessingml.document",doc:"application/msword"};
const results=[];
for(const [index,c] of cases.entries()){
 if(typeof c.file!=="string"||!Array.isArray(c.employment))throw Error("Invalid manifest entry "+index);
 const file=realpathSync(resolve(root,c.file)),rel=relative(root,file);
 if(rel===".."||rel.startsWith("../")||rel.startsWith("..\\")||isAbsolute(rel))throw Error("Fixture outside corpus root");
 const extension=extname(file).slice(1).toLowerCase();
 if(!Object.hasOwn(mime,extension))throw Error("Unsupported fixture extension");
 const bytes=readFileSync(file),sourceSha256=createHash("sha256").update(bytes).digest("hex"),sourceClass=expectedSourceClass(c,extension);
 const emptyStructured=scoreStructuredRecords(c.expectedRecords,[]);
 const emptyFields=scoreResumeFields(c.expectedFields,{proposals:[]});
 const start=performance.now();
 try{
 const extraction=await extract({sourceFileId:String(index),sourceMimeType:mime[extension],sourceExtension:extension,bytes});
 const draft=parseResumeReview(extraction.status==="success"?extraction.normalizedText??"":"");
 const evidence=[...draft.proposals,...(draft.reviewOnlyEmployment??[]).map(record=>({...record,section:"employment"}))];
 results.push({index,extension,sourceClass,sourceSha256,status:extraction.status,reason:extraction.failureReason,fields:scoreResumeFields(c.expectedFields,draft),structuredRecords:scoreStructuredRecords(c.expectedRecords,draft.proposals),employment:scoreEmployment(c.employment,draft.proposals),responsibilities:scoreResponsibilities(c.employment,draft.proposals),evidenceEmployment:scoreEmployment(c.employment,evidence),evidenceResponsibilities:scoreResponsibilities(c.employment,evidence),reviewOnlyEmployment:draft.reviewOnlyEmployment?.length??0,unresolvedLines:draft.coverage?.unresolved.length??null,elapsedMs:Math.round(performance.now()-start)});
 }catch{results.push({index,extension,sourceClass,sourceSha256,status:"runtime-error",fields:emptyFields,structuredRecords:emptyStructured,employment:scoreEmployment(c.employment,[]),responsibilities:scoreResponsibilities(c.employment,[]),evidenceEmployment:scoreEmployment(c.employment,[]),evidenceResponsibilities:scoreResponsibilities(c.employment,[]),reviewOnlyEmployment:0,unresolvedLines:null,elapsedMs:Math.round(performance.now()-start)});}
}
const statuses={};for(const r of results)statuses[r.status]=(statuses[r.status]??0)+1;
const totals=Object.fromEntries(["employment","responsibilities","evidenceEmployment","evidenceResponsibilities"].map(metric=>{const [tp,fp,fn]=["tp","fp","fn"].map(k=>results.reduce((sum,row)=>sum+row[metric][k],0));return [metric,{tp,fp,fn,precision:tp+fp?tp/(tp+fp):null,recall:tp+fn?tp/(tp+fn):null,f1:2*tp+fp+fn?2*tp/(2*tp+fp+fn):null}]}));
const fieldTotals=aggregateFieldScores(results);
const sourceFingerprint=createHash("sha256").update(results.map(r=>r.sourceSha256).join("\n")).digest("hex");
const releaseEvidence=evaluateReleaseEvidence(results);
writeFileSync(output,JSON.stringify({revision,trackedTreeClean,manifestSha256,sourceFingerprint,documents:results.length,statuses,totals,fieldTotals,releaseEvidence,results},null,2),{flag:"wx",mode:0o600});
console.log(JSON.stringify({revision,trackedTreeClean,manifestSha256,sourceFingerprint,documents:results.length,statuses,totals,fieldTotals,releaseEvidence},null,2));
