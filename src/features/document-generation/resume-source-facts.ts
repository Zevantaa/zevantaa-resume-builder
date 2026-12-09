/** Source-backed suggestions only. Never mutate account identity or invent missing facts. */
export type ResumeSourceFact = {
  field: "fullName" | "email" | "phone" | "location" | "profileUrl" | "qualification" | "educationYear" | "certificateName";
  value: string;
  sourceLines: number[];
};
export function contactEvidence(lines: string[]): ResumeSourceFact[] {
  const result: ResumeSourceFact[]=[];
  const seen=new Set<string>();
  const add=(field:ResumeSourceFact["field"],value:string,line:number)=>{
    const clean=value.trim();
    if(!clean||clean.length>500)return;
    const key=field+":"+clean.normalize("NFKC").toLowerCase();
    if(!seen.has(key)){seen.add(key);result.push({field,value:clean,sourceLines:[line]});}
  };
  const email=/[A-Z0-9.!#$%&'’*+/=?^_{}~-]+(?:@|\(at\))[A-Z0-9](?:[A-Z0-9.-]*[A-Z0-9])?\.[A-Z]{2,63}/giu;
  const url=/https?:\/\/[^\s|<>"\]]+/giu;
  const phone=/^(?:\+|00)?[\d ()-]+$/u;
  const name=/^[\p{L}\p{M}][\p{L}\p{M}.'’\-]*(?:\s+[\p{L}\p{M}][\p{L}\p{M}.'’\-]*){1,6}$/u;
  const headers=lines.map((value,i)=>({value:value.trim(),line:i+1})).filter(x=>x.value).slice(0,12);
  let contactFound=false;
  for(const item of headers){
    if(/^(?:professional summary|profile summary|summary|work experience|professional experience|employment history|career objective|education|academic background|academic qualifications|skills|core competencies|certifications|languages|projects)\s*:?$/iu.test(item.value))break;
    for(const part of item.value.split(/[|•●▪]/u).map(s=>s.trim()).filter(Boolean)){
      const emails=[...part.matchAll(email)];
      for(const m of emails){add("email",m[0],item.line);contactFound=true;}
      const links=[...part.matchAll(url)];
      for(const m of links){
        const value=m[0].replace(/[.,;)]+$/u,"");
        try{const parsed=new URL(value);if(!parsed.username&&!parsed.password){add("profileUrl",value,item.line);contactFound=true;}}catch{/* invalid source URL */}
      }
      const number=part.replace(/^(?:phone|mobile|tel|telephone|contact|whatsapp)\s*(?::\s*|\s+)/iu,"");
      const digits=number.replace(/\D/gu,"");
      if(phone.test(number)&&digits.length>=7&&digits.length<=15){add("phone",number,item.line);contactFound=true;}
      const location=part.match(/^(?:location|based in|city)\s*:\s*(.+)$/iu);
      if(location){add("location",location[1],item.line);contactFound=true;}
      else if(!emails.length&&!links.length&&/^[\p{L}\p{M}][\p{L}\p{M} .’'()-]+,\s*[\p{L}\p{M}][\p{L}\p{M} .’'()-]+$/u.test(part)&&/[|•●▪]/u.test(item.value))add("location",part,item.line);
      const named=part.match(/^(?:full name|name)\s*:\s*(.+)$/iu);
      if(named&&name.test(named[1]))add("fullName",named[1],item.line);
    }
  }
  const first=headers[0]&&/[|•●▪@]|\(at\)/iu.test(headers[0].value)?headers[1]:headers[0];
  if(contactFound&&first&&!result.some(f=>f.field==="fullName")&&name.test(first.value)&&!/^(?:curriculum vitae|resume|professional profile|candidate profile)$/iu.test(first.value))add("fullName",first.value,first.line);
  return result;
}
