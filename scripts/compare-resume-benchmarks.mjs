import {readFileSync} from "node:fs";
const [baselinePath,candidatePath,option]=process.argv.slice(2);
if(!baselinePath||!candidatePath)throw Error("Usage: node scripts/compare-resume-benchmarks.mjs baseline.json candidate.json [--acceptance]");
const baseline=JSON.parse(readFileSync(baselinePath,"utf8")),candidate=JSON.parse(readFileSync(candidatePath,"utf8"));
if(!Array.isArray(baseline.results)||!Array.isArray(candidate.results)||!baseline.results.length||baseline.results.length!==candidate.results.length)throw Error("Benchmark corpus size differs");
if(baseline.manifestSha256&&candidate.manifestSha256!==baseline.manifestSha256)throw Error("Benchmark manifest hash differs");
if(baseline.sourceFingerprint&&candidate.sourceFingerprint!==baseline.sourceFingerprint)throw Error("Source file fingerprint differs");
const keys=["employment","responsibilities"];
function counts(report,metric){let tp=0,fp=0,fn=0;for(const row of report.results){const r=row[metric];if(!r||[r.tp,r.fp,r.fn].some(v=>!Number.isSafeInteger(v)||v<0))throw Error("Invalid or missing metric: "+metric);tp+=r.tp;fp+=r.fp;fn+=r.fn;}return {tp,fp,fn,precision:tp+fp?tp/(tp+fp):null,recall:tp+fn?tp/(tp+fn):null};}
for(let i=0;i<baseline.results.length;i++){
 const a=baseline.results[i],b=candidate.results[i];
 if(a.index!==b.index||a.extension!==b.extension)throw Error("Benchmark ordering differs at "+i);
 for(const key of keys)if(a[key]?.tp+a[key]?.fn!==b[key]?.tp+b[key]?.fn)throw Error("Expected record count differs at "+i+" "+key);
}
const metrics=Object.fromEntries(keys.map(k=>{const a=counts(baseline,k),b=counts(candidate,k);return [k,{baseline:a,candidate:b,deltaPrecision:b.precision-a.precision,deltaRecall:b.recall-a.recall}]}));
const evidence=Object.fromEntries(["evidenceEmployment","evidenceResponsibilities"].filter(k=>candidate.results.every(r=>r[k])).map(k=>[k,counts(candidate,k)]));
const extraction={baseline:baseline.results.filter(r=>r.status==="success").length/baseline.results.length,candidate:candidate.results.filter(r=>r.status==="success").length/candidate.results.length};
const regressions=Object.entries(metrics).filter(([,v])=>v.deltaPrecision<0||v.deltaRecall<0).map(([k])=>k);
if(extraction.candidate<extraction.baseline)regressions.push("extraction");
const requiredFields=["fullName","email","phone","location","profileUrl","qualification","educationYear","certificateName","skills","languages","summary"];
const fields=candidate.fieldTotals??{};
const fieldGate=requiredFields.every(k=>fields[k]?.documents>0&&fields[k].precision!==null&&fields[k].recall!==null&&fields[k].precision>=.999&&fields[k].recall>=.999);
const {evaluateReleaseEvidence}=await import("./resume-release-evidence.mjs");
const releaseEvidence=candidate.results.every(r=>typeof r.sourceClass==="string")?evaluateReleaseEvidence(candidate.results):null;
const sourceIdentityVerified=!!baseline.sourceFingerprint&&baseline.sourceFingerprint===candidate.sourceFingerprint;
const acceptance=!!baseline.manifestSha256&&baseline.manifestSha256===candidate.manifestSha256&&sourceIdentityVerified&&candidate.trackedTreeClean===true&&!!candidate.revision&&releaseEvidence?.allAutomaticGate===true&&extraction.candidate>=.999&&fieldGate&&Object.values(metrics).every(x=>x.candidate.precision!==null&&x.candidate.recall!==null&&x.candidate.precision>=.999&&x.candidate.recall>=.999);
console.log(JSON.stringify({baselineRevision:baseline.revision??null,candidateRevision:candidate.revision??null,corpusIdentityVerified:!!baseline.manifestSha256&&baseline.manifestSha256===candidate.manifestSha256,sourceIdentityVerified,metrics,evidence,fields,fieldGate,releaseEvidence,extraction,regressions,acceptance},null,2));
if(regressions.length||(option==="--acceptance"&&!acceptance))process.exitCode=1;
