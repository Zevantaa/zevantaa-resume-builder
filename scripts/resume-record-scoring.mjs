const norm=v=>String(v??"").normalize("NFKC").trim().replace(/\s+/gu," ").toLowerCase();
const months="jan feb mar apr may jun jul aug sep oct nov dec".split(" ");
export function normalizeDate(value){
 const s=norm(value);
 if(/^(present|current|ongoing|now|working)$/u.test(s))return "present";
 const m=s.match(/^([a-z]+)\.?\s+(\d{4})$/u);
 if(m&&months.includes(m[1].slice(0,3)))return m[2]+"-"+String(months.indexOf(m[1].slice(0,3))+1).padStart(2,"0");
 const n=s.match(/^(0?[1-9]|1[0-2])\/(\d{4})$/u);
 return n?n[2]+"-"+n[1].padStart(2,"0"):s;
}
export function scoreEmployment(expected,proposals){
 const key=(title,employer,start,end)=>JSON.stringify([norm(title),norm(employer),normalizeDate(start),normalizeDate(end)]);
 const counts=new Map();
 for(const e of expected){const k=key(e.jobTitle,e.employerName,e.start,e.end);counts.set(k,(counts.get(k)??0)+1);}
 let tp=0,fp=0;
 for(const p of proposals.filter(p=>p.section==="employment")){
 const f=p.fields,k=key(f.jobTitle,f.employerName,f.startDate,f.isCurrentRole==="true"?"present":f.endDate);
 if((counts.get(k)??0)>0){tp++;counts.set(k,counts.get(k)-1);}else fp++;
 }
 const fn=expected.length-tp;
 return {tp,fp,fn,precision:tp/(tp+fp||1),recall:tp/(tp+fn||1)};
}
