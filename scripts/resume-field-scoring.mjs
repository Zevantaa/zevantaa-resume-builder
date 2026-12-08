/** Explicit optional ground truth. Missing keys are unscored, never assumed empty. */
const fields=["fullName","email","phone","location","profileUrl","qualification","educationYear","certificateName","skills","languages","summary"];
function normalize(field,value){
 const s=String(value??"").normalize("NFKC").trim().replace(/\s+/gu," ").toLowerCase();
 return field==="phone"?s.replace(/\D/gu,""):field==="profileUrl"?s.replace(/\/$/u,""):s;
}
export function scoreResumeFields(expected,draft){
 if(!expected||typeof expected!=="object"||Array.isArray(expected))return {};
 const evidence={};const add=(field,value)=>{if(value)(evidence[field]??=[]).push(value);};
 for(const item of draft.sourceFacts??[])add(item.field,item.value);
 for(const p of draft.proposals??[]){
  const f=p.fields;
  if(p.section==="education"){add("qualification",f.qualification);add("educationYear",f.completionYear||f.endDate?.slice(0,4));}
  if(p.section==="certifications")add("certificateName",f.name);
  if(p.section==="skills")add("skills",f.name);
  if(p.section==="languages")add("languages",f.name);
  if(p.section==="summary")add("summary",f.text);
 }
 const out={};
 for(const field of fields){
  if(!Object.hasOwn(expected,field))continue;
  const raw=expected[field];if(!Array.isArray(raw)||raw.some(v=>typeof v!=="string"))throw Error("Invalid expectedFields."+field);
  const want=new Set(raw.map(v=>normalize(field,v)).filter(Boolean));
  const got=new Set((evidence[field]??[]).map(v=>normalize(field,v)).filter(Boolean));
  let tp=0;for(const v of got)if(want.has(v))tp++;
  const fp=got.size-tp,fn=want.size-tp;
  out[field]={tp,fp,fn};
 }
 return out;
}
export function aggregateFieldScores(results){
 const totals={};
 for(const r of results)for(const [field,score] of Object.entries(r.fields??{})){
  const t=totals[field]??={documents:0,tp:0,fp:0,fn:0};t.documents++;for(const key of ["tp","fp","fn"])t[key]+=score[key];
 }
 for(const t of Object.values(totals)){t.precision=t.tp+t.fp?t.tp/(t.tp+t.fp):null;t.recall=t.tp+t.fn?t.tp/(t.tp+t.fn):null;}
 return totals;
}
