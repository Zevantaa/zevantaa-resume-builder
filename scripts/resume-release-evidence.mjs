/** Private corpus only. Exact relation scores; no missing-label-as-empty shortcuts. */
export const FIELD_KEYS=["fullName","email","phone","location","profileUrl","qualification","educationYear","certificateName","skills","languages","summary"];
export const RECORD_FIELDS={
 employment:["jobTitle","employerName","location","startDate","endDate","isCurrentRole","description","highlights"],
 education:["qualification","institutionName","startDate","endDate","completionYear","gradeResult"],
 certifications:["name","issuingOrganization","issuedOn","issueYear","expiresOn","expiryYear"],
 languages:["name","proficiency"],
 projects:["name","description","highlights"],
 additional:["heading","description"],
};
const normalize=value=>String(value??"").normalize("NFKC").trim().replace(/\s+/gu," ").toLowerCase();
export function expectedSourceClass(row,extension){
 if(row.expectedReadability!==undefined){
  if(!["readable","scan","unsupported"].includes(row.expectedReadability))throw Error("Invalid expectedReadability");
  return row.expectedReadability;
 }
 if(typeof row.scannedPdf!=="boolean")return "unlabelled";
 return row.scannedPdf&&extension==="pdf"?"scan":"readable";
}
export function scoreStructuredRecords(expected,proposals){
 if(expected===undefined)return {};
 if(!expected||typeof expected!=="object"||Array.isArray(expected))throw Error("Invalid expectedRecords");
 const result={};
 for(const [section,keys] of Object.entries(RECORD_FIELDS)){
  if(!Object.hasOwn(expected,section))continue;
  const rows=expected[section];
  if(!Array.isArray(rows)||rows.some(row=>!row||typeof row!=="object"||Array.isArray(row)||keys.some(key=>!Object.hasOwn(row,key)||typeof row[key]!=="string")))throw Error("Incomplete expectedRecords."+section);
  const identity=row=>JSON.stringify(keys.map(k=>k==="highlights"?String(row[k]??"").split(/\r?\n/u).map(normalize).filter(Boolean):normalize(row[k])));
  const wanted=new Map();for(const row of rows){const key=identity(row);wanted.set(key,(wanted.get(key)??0)+1);}
  let tp=0,fp=0;
  for(const p of proposals.filter(p=>p.section===section)){const key=identity(p.fields);if((wanted.get(key)??0)>0){tp++;wanted.set(key,wanted.get(key)-1);}else fp++;}
  result[section]={tp,fp,fn:rows.length-tp};
 }
 return result;
}
function counts(rows,key,read){
 let tp=0,fp=0,fn=0,documents=0;
 for(const row of rows){const metric=read(row,key);if(!metric)continue;
  for(const v of [metric.tp,metric.fp,metric.fn])if(!Number.isSafeInteger(v)||v<0)throw Error("Invalid score: "+key);
  tp+=metric.tp;fp+=metric.fp;fn+=metric.fn;documents++;
 }
 return {documents,tp,fp,fn,precision:tp+fp?tp/(tp+fp):null,recall:tp+fn?tp/(tp+fn):null};
}
export function evaluateReleaseEvidence(results,threshold=.999){
 if(!Array.isArray(results)||!results.length)throw Error("Missing results");
 if(!Number.isFinite(threshold)||threshold<=0||threshold>1)throw Error("Invalid threshold");
 const classes=["readable","scan","unsupported","unlabelled"];
 if(results.some(r=>!classes.includes(r.sourceClass)))throw Error("Unrecognized source class");
 const readable=results.filter(r=>r.sourceClass==="readable"),scans=results.filter(r=>r.sourceClass==="scan"),unsupported=results.filter(r=>r.sourceClass==="unsupported"),unlabelled=results.filter(r=>r.sourceClass==="unlabelled");
 const base=["employment","responsibilities","evidenceEmployment","evidenceResponsibilities"];
 const metrics=rows=>({records:Object.fromEntries(base.map(k=>[k,counts(rows,k,(r,key)=>r[key])])),fields:Object.fromEntries(FIELD_KEYS.map(k=>[k,counts(rows,k,(r,key)=>r.fields?.[key])])),structuredRecords:Object.fromEntries(Object.keys(RECORD_FIELDS).map(k=>[k,counts(rows,k,(r,key)=>r.structuredRecords?.[key])]))});
 const measured=metrics(readable),all=metrics(results);
 const extraction={readable:{success:readable.filter(r=>r.status==="success").length,total:readable.length},scans:{success:scans.filter(r=>r.status==="success").length,total:scans.length},all:{success:results.filter(r=>r.status==="success").length,total:results.length},unsupported:unsupported.length,unlabelled:unlabelled.length};
 const named=group=>Object.entries(group).flatMap(([category,values])=>Object.entries(values).map(([k,v])=>[category+"."+k,v]));
 const gateMetrics=named(measured);
 const incompleteLabels=gateMetrics.filter(([,m])=>m.documents!==readable.length||m.tp+m.fn===0).map(([k])=>k);
 const failing=gateMetrics.filter(([,m])=>m.precision===null||m.recall===null||m.precision<threshold||m.recall<threshold).map(([k])=>k);
 const runtimeFailures=results.filter(r=>r.status==="runtime-error").length;
 const readableGate=readable.length>0&&extraction.readable.success===readable.length&&unlabelled.length===0&&runtimeFailures===0&&incompleteLabels.length===0&&failing.length===0;
 // This is an extraction gate, not the separate browser, database or independent-population certification.
 const allAutomaticGate=readableGate&&unsupported.length===0&&extraction.all.success===results.length&&named(all).every(([,m])=>m.documents===results.length&&m.precision!==null&&m.recall!==null&&m.precision>=threshold&&m.recall>=threshold);
 return {threshold,extraction,readable:measured,all,incompleteLabels,failing,runtimeFailures,readableGate,allAutomaticGate};
}
