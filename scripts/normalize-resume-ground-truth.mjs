import {readFileSync,writeFileSync} from "node:fs";
import {createHash} from "node:crypto";
const [input,output]=process.argv.slice(2);
if(!input||!output)throw Error("Usage: node scripts/normalize-resume-ground-truth.mjs input.json output.json");
const raw=JSON.parse(readFileSync(input,"utf8"));
const rows=Array.isArray(raw)?raw:Object.entries(raw).map(([id,row])=>({...row,candidate_id:row.candidate_id??id}));
const seen=new Set();
const result=rows.map(row=>{
 const id=row.candidate_id??row.id;
 if(typeof id!=="string"||!/^ZVATS-\d+$/i.test(id)||seen.has(id))throw Error("Invalid or duplicate candidate identifier");
 seen.add(id);
 const list=(key,omitted)=>{if(row[omitted]===true)return [];if(!Array.isArray(row[key])||row[key].some(x=>typeof x!=="string"))throw Error("Unsupported "+key+" schema for "+id);return [...new Set(row[key].map(x=>x.trim()).filter(Boolean))];};
 if(!Array.isArray(row.experience))throw Error("Unsupported employment schema for "+id);
 return {id,scenario:row.case??null,scannedPdf:row.scanned_pdf===true,skills:list("skills","missing_skills_section"),certifications:list("certifications","missing_certificates_section"),languages:list("languages","missing_languages_section"),education:row.missing_education_section===true?null:{qualification:row.degree??null,completionYear:row.graduation_year??null},employment:row.experience.map(e=>({jobTitle:e.title,employerName:e.firm,start:e.start,end:e.end,displayPeriod:e.display_period??null,highlights:e.bullets??[]}))};
});
result.sort((a,b)=>createHash("sha256").update("zevantaa-v2:"+a.id).digest("hex").localeCompare(createHash("sha256").update("zevantaa-v2:"+b.id).digest("hex")));
writeFileSync(output,JSON.stringify(result,null,2),{flag:"wx",mode:0o600});
console.log(JSON.stringify({normalized:result.length}));
