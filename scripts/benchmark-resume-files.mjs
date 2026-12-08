import {registerHooks} from "node:module";
import {readFileSync,writeFileSync,realpathSync} from "node:fs";
import {resolve,relative,isAbsolute,extname} from "node:path";
registerHooks({resolve(specifier,context,nextResolve){
 if(specifier==="server-only")return {url:"data:text/javascript,export {}",shortCircuit:true};
 if(specifier==="@/features/client-portal/intake-file-validation")return nextResolve(new URL("../src/features/client-portal/intake-file-validation.ts",import.meta.url).href,context);
 if(specifier.startsWith("./")&&context.parentURL?.endsWith(".ts")&&!/\.[cm]?[jt]s$/.test(specifier))return nextResolve(specifier+".ts",context);
 return nextResolve(specifier,context);
}});
const {extractResumeTextFromBytes:extract}=await import("../src/features/document-generation/extract-resume-text.ts");
const {parseResumeReview}=await import("../src/features/document-generation/resume-review-parser.ts");
const {scoreEmployment,scoreResponsibilities}=await import("./resume-record-scoring.mjs");
const [rootArg,manifest,output]=process.argv.slice(2);
if(!rootArg||!manifest||!output)throw Error("Usage: node scripts/benchmark-resume-files.mjs corpus-root manifest.json report.json");
const root=realpathSync(rootArg),cases=JSON.parse(readFileSync(manifest,"utf8"));
if(!Array.isArray(cases)||!cases.length)throw Error("Expected array of {id,file,employment}");
const mime={pdf:"application/pdf",docx:"application/vnd.openxmlformats-officedocument.wordprocessingml.document",doc:"application/msword"};
const results=[];
for(const [index,c] of cases.entries()){
 if(typeof c.file!=="string"||!Array.isArray(c.employment))throw Error("Invalid manifest entry "+index);
 const file=realpathSync(resolve(root,c.file)),rel=relative(root,file);
 if(rel===".."||rel.startsWith("../")||rel.startsWith("..\\")||isAbsolute(rel))throw Error("Fixture outside corpus root");
 const extension=extname(file).slice(1).toLowerCase();
 if(!Object.hasOwn(mime,extension))throw Error("Unsupported fixture extension");
 const start=performance.now();
 try{
 const extraction=await extract({sourceFileId:String(index),sourceMimeType:mime[extension],sourceExtension:extension,bytes:readFileSync(file)});
 const draft=parseResumeReview(extraction.status==="success"?extraction.normalizedText??"":"");
 results.push({index,extension,status:extraction.status,reason:extraction.failureReason,employment:scoreEmployment(c.employment,draft.proposals),responsibilities:scoreResponsibilities(c.employment,draft.proposals),unresolvedLines:draft.coverage?.unresolved.length??null,elapsedMs:Math.round(performance.now()-start)});
 }catch{results.push({index,extension,status:"runtime-error",elapsedMs:Math.round(performance.now()-start)});}
}
const statuses={};for(const r of results)statuses[r.status]=(statuses[r.status]??0)+1;
writeFileSync(output,JSON.stringify({documents:results.length,statuses,results},null,2),{flag:"wx",mode:0o600});
console.log(JSON.stringify({documents:results.length,statuses}));
