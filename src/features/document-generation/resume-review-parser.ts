/** Deterministic proposals only. Nothing here writes to the canonical profile. */
import { segmentSkillPhrases, skillIdentity } from "./resume-skill-phrases.ts";
export type ReviewSection = "summary" | "employment" | "education" | "skills" | "certifications" | "languages" | "projects" | "additional";
export interface ResumeReviewProposal {
  id: string;
  section: ReviewSection;
  sourceLines: number[];
  fields: Record<string, string>;
}
export interface ResumeReviewDraft {
  proposals: ResumeReviewProposal[];
  warnings: string[];
  coverage?: { mapped: number[]; headings: number[]; unresolved: number[] };
}

const headings: Record<string, ReviewSection> = {
  "professional summary": "summary", "profile summary": "summary", summary: "summary", profile: "summary",
  "work experience": "employment", "professional experience": "employment", "employment history": "employment", experience: "employment",
  education: "education", "academic background": "education",
  skills: "skills", "core skills": "skills", "key skills": "skills", "technical skills": "skills", competencies: "skills",
  certifications: "certifications", certificates: "certifications",
  languages: "languages", "language skills": "languages",
  projects: "projects", "key projects": "projects",
  "core competencies": "skills", "professional skills": "skills", "areas of expertise": "skills", "expertise": "skills", "core strengths": "skills", "technical competencies": "skills",
  "career objective": "summary", "executive profile": "summary", "about me": "summary", "work history": "employment", "career history": "employment", "career journey": "employment", "academic qualifications": "education", "qualifications": "education", "professional certifications": "certifications", "languages known": "languages",
  "career summary": "summary", "professional profile": "summary", "objective": "summary", "objectives": "summary", "core expertise": "skills", "tools": "skills", "marketing tools": "skills", "computer skills": "skills", "key marketing capabilities": "skills", "certifications & training": "certifications", "certifications and trainings": "certifications", "language": "languages", "online projects": "projects", "earlier career progression": "employment", "qualification": "education", "education & credentials": "education",
  "employment": "employment", "career experience": "employment", "professional background": "employment", "work experience history": "employment", "professional history": "employment",
  "additional information": "additional", "additional sections": "additional",
};
const months: Record<string, string> = {
  jan: "01", january: "01", feb: "02", february: "02", mar: "03", march: "03",
  apr: "04", april: "04", may: "05", jun: "06", june: "06", jul: "07", july: "07",
  aug: "08", august: "08", sep: "09", sept: "09", september: "09", oct: "10", october: "10",
  nov: "11", november: "11", dec: "12", december: "12",
};
const proficiency: Record<string, string> = {
  basic: "basic", conversational: "conversational", "professional working": "professional-working",
  fluent: "fluent", native: "native-or-bilingual", bilingual: "native-or-bilingual", "native or bilingual": "native-or-bilingual",
};
const bullet = /^[•●▪◦*➢\-–]\s*/u;
const clean = (value: string) => value.trim().replace(/\s+/g, " ");
const withoutBullet = (value: string) => clean(value.replace(bullet, ""));
const parts = (value: string) => value.split("|").map(clean);
const headingOf = (value: string) => { const key=value.trim().replace(/:$/, "").toLowerCase().replace(/\s+/gu," "); return (Object.hasOwn(headings,key)?headings[key]:undefined) ?? Object.entries(headings).find(([name])=>name.replace(/\s/gu,"")===key.replace(/\s/gu,""))?.[1]; };

function dateValue(value: string): { month?: string; year?: string } | null {
  const date = clean(value).replace(/,\s*/g," ");
  const numeric = date.match(/^(0?[1-9]|1[0-2])\/(\d{4})$/);
  if(numeric)return {month:`${numeric[2]}-${numeric[1].padStart(2,"0")}`};
  if (/^\d{4}-(0[1-9]|1[0-2])$/.test(date)) return { month: date };
  if (/^\d{4}$/.test(date)) return { year: date };
  const match = date.match(/^([A-Za-z]+)\.?\s+(\d{4})$/);
  const month = match && Object.hasOwn(months,match[1].toLowerCase()) && months[match[1].toLowerCase()];
  return month ? { month: `${match![2]}-${month}` } : null;
}

function dateRange(value: string): { startDate: string; endDate: string; isCurrentRole: string } | null {
  const dateToken="(?:[A-Za-z]+\\.?\\s+\\d{4}|\\d{4}-(?:0[1-9]|1[0-2])|(?:0?[1-9]|1[0-2])/\\d{4})";
  const match=clean(value).replace(/,\s*/g," ").match(new RegExp("^("+dateToken+")\\s*(?:[-–—]|\\bto\\b)\\s*("+dateToken+"|present|current|ongoing|now|working)$","i"));
  if (!match) return null;
  const start = dateValue(match[1]);
  const current = /^(present|current|ongoing|now|working)$/i.test(clean(match[2]));
  const end = current ? null : dateValue(match[2]);
  if (!start?.month || (!current && !end?.month) || (end && !end.month)) return null;
  if (end?.month && end.month < start.month) return null;
  return { startDate: start.month, endDate: end?.month ?? "", isCurrentRole: current ? "true" : "false" };
}

/** Recognize year-level evidence without manufacturing a canonical month. */
function partialEmploymentPeriod(value: string): boolean {
  const match=clean(value).match(/^(.+?)\s*(?:–|—|\bto\b|\s+-\s+|(?<=\d{4})-(?=\d{4}$))\s*(.+)$/iu);
  if(!match)return false;
  const start=dateValue(match[1]);
  const current=/^(present|current|ongoing|now|working)$/iu.test(clean(match[2]));
  const end=current?null:dateValue(match[2]);
  if(!start||(!current&&!end)||(!start.year&&!end?.year))return false;
  return current||(start.year??start.month!.slice(0,4))<=(end!.year??end!.month!.slice(0,4));
}

const roleEvidence = /\b(manager|engineer|executive|analyst|officer|consultant|specialist|director|developer|lead|assistant|intern|architect|designer|teacher|nurse|technician|coordinator|supervisor|accountant|scientist|researcher|chef|driver|operator|administrator|associate|advisor|adviser|writer|recruiter|auditor|pharmacist|physician|surgeon|lecturer|professor|mechanic|electrician|plumber|pilot|captain|counsellor|therapist|editor|head|president)\b/iu;
const organizationEvidence = /\b(ltd|limited|llp|inc|corp|corporation|company|university|hospital|bank|group|solutions|technologies|services|industries|foundation|school|agency|gmbh|pvt|plc)\b/iu;
function parseEmployment(value: string): Record<string, string> | null {
  let fields = parts(value);
  if(fields.length===1){
    const separated=value.split(/\s+[–—]\s+|\s+-\s+/u).map(clean);
    for(let i=1;i<separated.length;i++){
      const tail=separated.slice(i).join(" – ");
      if(dateRange(tail)&&i===2){fields=[...separated.slice(0,i),tail];break;}
    }
    if(fields.length===1){
      const at=value.match(/^(.+?)\s+at\s+(.+?)\s*\(([^()]+)\)$/iu);
      if(at&&dateRange(at[3])&&roleEvidence.test(at[1]))fields=[at[1],at[2],at[3]];
    }
  }
  if (fields.length !== 3 && fields.length !== 4) return null;
  const dateIndices=fields.flatMap((field,index)=>dateRange(field)?[index]:[]);
  if(dateIndices.length!==1)return null;
  const dateIndex=dateIndices[0];
  const range=dateRange(fields[dateIndex])!;
  const names=fields.filter((_,index)=>index!==dateIndex);
  if(names.some(name=>!name||dateValue(name)))return null;
  const [first,second]=names;
  const reverse=(!roleEvidence.test(first)&&roleEvidence.test(second))||(organizationEvidence.test(first)&&!organizationEvidence.test(second)&&roleEvidence.test(second));
  if(dateIndex!==fields.length-1&&!reverse&&!roleEvidence.test(first))return null;
  return {jobTitle:reverse?second:first,employerName:reverse?first:second,location:names[2]??"",...range,highlights:"",description:""};
}

const degreePattern = /^(?:b\.?\s*(?:a|sc|com|tech|e|ca|ba)\b|m\.?\s*(?:a|sc|com|tech|e|ca|ba)\b|bachelor\b|master\b|doctor\b|ph\.?d\b|diploma\b|postgraduate\b|post graduate\b|pgdm\b|secondary\b|higher secondary\b|matriculation\b|10\+2\b)/iu;
function parseEducation(value: string): Record<string, string> | null {
  const fields = parts(value);
  if (fields.length < 2 || fields.length > 4 || !fields[0] || !fields[1]) return null;
  let startDate = ""; let endDate = ""; let completionYear = ""; let gradeResult = "";
  for (const field of fields.slice(2)) {
    const range = field.match(/^(.+?)\s+(?:-|–|—|to)\s+(.+)$/i);
    const dates = range && [dateValue(range[1]), dateValue(range[2])];
    if (dates?.[0]?.month && dates[1]?.month && !startDate && !endDate && !completionYear) {
      startDate = dates[0].month; endDate = dates[1].month;
      if (endDate < startDate) return null;
    } else if (!range && dateValue(field) && !startDate && !endDate && !completionYear) {
      const date = dateValue(field)!;
      endDate = date.month ?? ""; completionYear = date.year ?? "";
    } else if (/^(CGPA|GPA|grade|result|percentage|score|class|classification)\s*:/i.test(field) && !gradeResult) {
      gradeResult = field;
    } else return null;
  }
  return { qualification: fields[0], institutionName: fields[1], startDate, endDate, completionYear, gradeResult };
}

function parseCertification(value: string): Record<string, string> | null {
  const fields = parts(value);
  if(fields.length===1){
    const match=value.match(/^(.+?)\s+[–—]\s+(.+)$/u);
    if(match && /\b(university|academy|institute|college|google|microsoft|hubspot|semrush|coursera|udemy)\b/iu.test(match[2]))return parseCertification(match[1]+" | "+match[2]);
  }
  if (fields.length < 2 || fields.length > 4 || !fields[0] || !fields[1] || dateValue(fields[1])) return null;
  let issuedOn = ""; let issueYear = ""; let expiresOn = ""; let expiryYear = "";
  for (const field of fields.slice(2)) {
    const expiry = field.match(/^(?:expires?|expiry|valid until)\s*:\s*(.+)$/i);
    const date = dateValue(expiry ? expiry[1] : field);
    if (!date) return null;
    if (expiry && !expiresOn && !expiryYear) { expiresOn = date.month ?? ""; expiryYear = date.year ?? ""; }
    else if (!expiry && !issuedOn && !issueYear) { issuedOn = date.month ?? ""; issueYear = date.year ?? ""; }
    else return null;
  }
  return { name: fields[0], issuingOrganization: fields[1], issuedOn, issueYear, expiresOn, expiryYear };
}

function parseLanguages(value: string): { entries: Record<string, string>[]; unsupportedProficiency: boolean } {
  const result: Record<string, string>[] = [];
  let unsupportedProficiency = false;
  const tokens = withoutBullet(value).split(/[,;|]/).map(clean).filter(Boolean);
  for (let index = 0; index < tokens.length; index++) {
    const name = tokens[index];
    const explicit = tokens[index + 1]?.toLowerCase();
    if (explicit && Object.hasOwn(proficiency,explicit)) { result.push({ name, proficiency: proficiency[explicit] }); index++; }
    else if (explicit && /\b(proficiency|working|intermediate|advanced|beginner|native speaker)\b/.test(explicit)) {
      result.push({ name, proficiency: "" }); unsupportedProficiency = true; index++;
    }
    else result.push({ name, proficiency: "" });
  }
  return { entries: result, unsupportedProficiency };
}

export function parseResumeReview(text: string): ResumeReviewDraft {
  const proposals: ResumeReviewProposal[] = [];
  const warnings: string[] = [];
  const lines = text.replace(/[\u200b\u200e\u200f\u202a-\u202e\u2066-\u2069]/gu,"").split(/\n/);
  let section: ReviewSection | null = null;
  let sectionLines: { value: string; line: number }[] = [];
  const headingLines = new Set<number>();
  const seen = new Set<ReviewSection>();
  const seenSkills = new Map<string, ResumeReviewProposal>();
  const seenLanguages = new Map<string, ResumeReviewProposal>();
  const add = (kind: ReviewSection, sourceLines: number[], fields: Record<string, string>) => {
    if (proposals.length >= 200) {
      if (!warnings.includes("Proposal limit reached; remaining source lines require manual review.")) warnings.push("Proposal limit reached; remaining source lines require manual review.");
      return null;
    }
    const proposal = { id: `${kind}:${proposals.length}`, section: kind, sourceLines, fields };
    proposals.push(proposal);
    return proposal;
  };
  const flush = () => {
    if (!section || !sectionLines.length) { sectionLines = []; return; }
    const meaningful = sectionLines.filter(({ value }) => clean(value));
    if (section === "summary") {
      if (meaningful.length) add(section, meaningful.map(({ line }) => line), { text: meaningful.map(({ value }) => clean(value)).join("\n") });
    } else if (section === "skills") {
      for (let i=0;i<meaningful.length;i++) {
        const {value,line}=meaningful[i];
        let phrase=value;
        const sources=[line];
        while(i+1<meaningful.length && /(?:\b(?:and|of|for|with)\b|[&,|])\s*$/iu.test(phrase) && !bullet.test(meaningful[i+1].value) && meaningful[i+1].line<=meaningful[i].line+2){
          const next=meaningful[++i];phrase+=" "+clean(next.value);sources.push(next.line);
        }
        for (const item of segmentSkillPhrases(phrase)) {
        const key = skillIdentity(item);
        const existing = seenSkills.get(key);
        if (existing) { for(const source of sources)if(!existing.sourceLines.includes(source))existing.sourceLines.push(source); continue; }
        const proposal = add(section, sources.slice(), { name: item });
        if (proposal) seenSkills.set(key, proposal);
        }
      }
    } else if (section === "languages") {
      for (const { value, line } of meaningful) {
        const parsed = parseLanguages(value);
        for (const fields of parsed.entries) {
          const key=JSON.stringify([fields.name.normalize("NFKC").toLowerCase(),fields.proficiency]);
          const existing=seenLanguages.get(key);
          if(existing && existing.fields.proficiency===fields.proficiency){if(!existing.sourceLines.includes(line))existing.sourceLines.push(line);continue;}
          const proposal=add(section,[line],fields);
          if(proposal&&!existing)seenLanguages.set(key,proposal);
        }
        if (parsed.unsupportedProficiency) warnings.push(`languages line ${line}: unsupported proficiency remained only in source text.`);
      }
    } else if (section === "employment") {
      let current: ResumeReviewProposal | null = null;
      let unresolved = false;
      for (let i=0;i<meaningful.length;i++) {
        const {value,line}=meaningful[i];
        if(!bullet.test(value)){
          let assembled=false;
          for(const length of [1,2,3]){
            const group=meaningful.slice(i,i+length);
            if(group.length!==length||group.some(item=>bullet.test(item.value)))continue;
            if(length>1&&group.some((item,j)=>j>0&&item.line-group[j-1].line>2))continue;
            const joined=group.map(item=>item.value).join(" | ");
            const tokens=parts(joined);
            if(length>1&&(!tokens.some(token=>roleEvidence.test(token))||tokens.filter(token=>dateRange(token)).length!==1))continue;
            const fields=parseEmployment(joined);
            if(fields){current=add(section,group.map(item=>item.line),fields);i+=length-1;unresolved=false;assembled=true;break;}
          }
          if(assembled)continue;
        }
        if(!bullet.test(value)&&parts(value).some(part=>partialEmploymentPeriod(part))){
          current=null;
          unresolved=true;
          warnings.push(`employment line ${line}: valid year-level date evidence requires review; no month was inferred.`);
          continue;
        }
        if(bullet.test(value)){
          if(current){current.fields.highlights+=(current.fields.highlights?"\n":"")+withoutBullet(value);current.sourceLines.push(line);}
          continue;
        }
        const fields=parseEmployment(value);
        if(fields){current=add(section,[line],fields);unresolved=false;}
        else if(current&&/^(?:managed|led|developed|implemented|delivered|created|supported|coordinated|achieved|improved|increased|reduced|designed|maintained|conducted|prepared|handled|oversaw|built|executed|responsible for)\b/iu.test(value.trim())&&!value.includes("|")&&!dateRange(value)){current.fields.highlights+=(current.fields.highlights?"\n":"")+clean(value);current.sourceLines.push(line);}
        else if(current&&current.fields.highlights&&/^[a-z]/u.test(value.trim())&& !value.includes("|")&&!/\b\d{4}\b/u.test(value)){current.fields.highlights+=" "+clean(value);current.sourceLines.push(line);}
        else{current=null;if(!unresolved)warnings.push(`employment line ${line}: header is incomplete or ambiguous; its bullets were left unresolved.`);unresolved=true;}
      }
    } else if (section === "education" || section === "certifications") {
      for(let i=0;i<meaningful.length;i++){
        const {value,line}=meaningful[i];
        const entry=withoutBullet(value);
        let fields=section==="education"?parseEducation(entry):parseCertification(entry);
        const next=meaningful[i+1];
        if(!fields&&section==="education"&&degreePattern.test(entry)&&next&&!degreePattern.test(withoutBullet(next.value))&&!bullet.test(next.value)){
          const institution=clean(next.value);
          if(/\b(university|college|school|institute|academy|board|polytechnic)\b/iu.test(institution)){
            fields=parseEducation(entry+" | "+institution);
            if(fields){add(section,[line,next.line],fields);i++;continue;}
          }
        }
        if(fields)add(section,[line],fields);
        else warnings.push(`${section} line ${line}: ambiguous entry left unresolved.`);
      }
    } else if (section === "projects") {
      let current: ResumeReviewProposal | null = null;
      let boundary = true;
      for (const { value, line } of sectionLines) {
        // Mammoth puts blank lines between *every* paragraph. Only an explicit
        // Project: marker starts another project after the first title.
        if (!clean(value)) continue;
        if (bullet.test(value)) {
          if (current) {
            current.fields.highlights += `${current.fields.highlights ? "\n" : ""}${withoutBullet(value)}`;
            current.sourceLines.push(line);
          } else warnings.push(`projects line ${line}: bullet without a project title left unresolved.`);
          continue;
        }
        const explicit = value.match(/^project\s*:\s*(.+)$/i);
        if (boundary || explicit) {
          const name = clean(explicit?.[1] ?? value);
          if (name) current = add(section, [line], { name, description: "", highlights: "" });
          boundary = false;
        } else if (current) {
          current.fields.description += `${current.fields.description ? "\n" : ""}${clean(value)}`;
          current.sourceLines.push(line);
        }
      }
    } else if (section === "additional") {
      if (meaningful.length) add(section, meaningful.map(({ line }) => line), { heading: "Additional information", description: meaningful.map(({ value }) => withoutBullet(value)).join("\n") });
    }
    sectionLines = [];
  };
  lines.forEach((value, index) => {
    const next = headingOf(value);
    if (next) {
      flush();
      if (seen.has(next)) warnings.push(`Repeated ${next} heading at line ${index + 1}; entries remain separately reviewable.`);
      headingLines.add(index+1); seen.add(next); section = next;
    } else if (section && (section !== "skills" || value.trim().endsWith(":")) && /^[A-Z][A-Z &/]{2,40}:?$/.test(value.trim()) && value.trim().split(/\s+/).length <= 5) {
      flush(); warnings.push(`Unrecognized heading at line ${index + 1}; following text left unresolved.`); section = null;
    } else if (section) sectionLines.push({ value, line: index + 1 });
  });
  flush();
  if (!seen.size) warnings.push("No recognized section headings; no candidate facts were proposed.");
  for (const kind of ["employment", "education", "skills", "certifications"] as const) {
    if (!proposals.some((item) => item.section === kind)) warnings.push(`No unambiguous ${kind} entries were proposed.`);
  }
  const mapped = [...new Set(proposals.flatMap(p=>p.sourceLines))].sort((a,b)=>a-b);
  const mappedSet=new Set(mapped);
  const unresolved=lines.flatMap((value,i)=>clean(value)&&!mappedSet.has(i+1)&&!headingLines.has(i+1)?[i+1]:[]);
  // Coverage is separate from section-parser warnings; callers can inspect all unresolved lines.
  return { proposals, warnings, coverage:{mapped,headings:[...headingLines],unresolved} };
}
