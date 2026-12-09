import { contactEvidence, type ResumeSourceFact } from "./resume-source-facts.ts";
import { isEmploymentDate } from "./employment-date.ts";
/** Deterministic proposals only. Nothing here writes to the canonical profile. */
import { segmentSkillPhrases, skillIdentity } from "./resume-skill-phrases.ts";
import { assembleEmployment, type EmploymentEvidence } from "./resume-employment-assembly.mjs";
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
  /** Review-only source facts; not canonical profile values. */
  sourceFacts?: ResumeSourceFact[];
  /** Source employment evidence requiring correction before confirmation. */
  reviewOnlyEmployment?: EmploymentEvidence[];
  coverage?: { mapped: number[]; headings: number[]; unresolved: number[]; evidence?: number[] };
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
  "work experiance": "employment", "work experiences": "employment", "selected project experience": "projects", "academic project": "projects", "projects / achievements": "projects", "education and qualifications": "education", "education & training": "education", "certificates / licences": "certifications", "training & certifications": "certifications", "training and licences": "certifications", "certifications & licences": "certifications", "technical & core competencies": "skills", "personal profile": "summary",
  "additional information": "additional", "additional sections": "additional",
  "education and training": "education", "capabilities": "skills", "certifications and training": "certifications",
  "achievements": "additional", "awards": "additional", "declaration": "additional", "references": "additional", "interests": "additional", "career snapshot": "additional",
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

const degreePattern = /^(?:class\s*(?:10|12)\b|iti\b|(?:ca|cma|cfa|cs|icwa|mlis|blis|bpt|mpt|bpharm|mpharm|mbbs|bds|llb|llm|jd|bfa|mfa|bms|mms|bdes|mdes|bot|mot|bsw|msw|bvsc|mvsc|bmlt|mmlt|boptom|bscit|pgdca)\b|b\.?ed\b|m\.?ed\b|associate\b|b\.?\s*(?:a|sc|com|tech|e|ca|ba)\b|m\.?\s*(?:a|sc|com|tech|e|ca|ba)\b|bachelor\b|master\b|doctor\b|ph\.?d\b|diploma\b|postgraduate\b|post graduate\b|pgdm\b|secondary\b|higher secondary\b|matriculation\b|10\+2\b)/iu;
function parseEducation(value: string): Record<string, string> | null {
  let fields = parts(value);
  if(fields.length>=3 && dateValue(fields[1]) && !dateValue(fields[2])) fields=[fields[0],fields[2],fields[1],...fields.slice(3)];
  if (fields.length < 2 || fields.length > 4 || !fields[0] || !fields[1] || dateValue(fields[1])) return null;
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
    } else if ((/^(CGPA|GPA|grade|result|percentage|score|class|classification)\s*:/i.test(field) || /^(?:first class(?: with distinction)?|second class|distinction|merit|pass|\d{1,3}(?:\.\d+)?%|\d+(?:\.\d+)?\s*\/\s*\d+(?:\.\d+)?\s*(?:CGPA|GPA))$/iu.test(field)) && !gradeResult) {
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

const languageName = /^(?:english|hindi|bengali|bangla|tamil|telugu|marathi|gujarati|punjabi|urdu|malayalam|kannada|odia|oriya|assamese|sanskrit|nepali|sinhala|arabic|french|german|spanish|portuguese|italian|russian|mandarin|cantonese|chinese|japanese|korean|turkish|dutch|polish|ukrainian|persian|farsi|swahili|tagalog|filipino|thai|vietnamese|indonesian|malay|greek|hebrew|czech|swedish|norwegian|danish|finnish|romanian|hungarian|serbian|croatian|pashto|dari|bhojpuri|kashmiri|sindhi|konkani|maithili|burmese|amharic|somali|afrikaans|zulu|xhosa|hausa|yoruba|igbo|albanian|armenian|georgian|azerbaijani|uzbek|kazakh|estonian|latvian|lithuanian|slovak|slovenian|bulgarian|catalan|basque|irish|welsh|icelandic|american sign language|british sign language)$/iu;
function parseLanguages(value: string): { entries: Record<string, string>[]; unsupportedProficiency: boolean } {
  const result: Record<string, string>[] = [];
  let unsupportedProficiency = false;
  const tokens = withoutBullet(value).split(/[,;|]/).map(clean).filter(Boolean);
  for (let index = 0; index < tokens.length; index++) {
    const inline = tokens[index].match(/^(.+?)\s*(?:\(([^()]+)\)|\s+[-–—]\s+(.+)|:\s*(.+))$/u);
    const name = clean(inline?.[1] ?? tokens[index]);
    if (!languageName.test(name)) { unsupportedProficiency = true; continue; }
    if (inline) { const level=clean(inline[2]??inline[3]??inline[4]).toLowerCase(); result.push({name,proficiency: Object.hasOwn(proficiency,level)?proficiency[level]:""}); if(!Object.hasOwn(proficiency,level))unsupportedProficiency=true; continue; }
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
  const reviewOnlyEmployment: EmploymentEvidence[] = [];
  const lines = text.replace(/[\u200b\u200e\u200f\u202a-\u202e\u2066-\u2069]/gu,"").split(/\n/);
  const splitHeadings=new Map<number,ReviewSection>();
  const skippedHeadingLines=new Set<number>();
  for(let i=0;i+1<lines.length;i++){
    if(!clean(lines[i])||!clean(lines[i+1])||bullet.test(lines[i])||bullet.test(lines[i+1]))continue;
    const joined=headingOf(clean(lines[i])+" "+clean(lines[i+1]));
    if(joined&&!headingOf(lines[i+1])&&(!headingOf(lines[i])||/^(?:languages|language)\s*$/iu.test(clean(lines[i])))){
      splitHeadings.set(i,joined);skippedHeadingLines.add(i+1);i++;
    }
  }
  const firstHeading=lines.findIndex((value,index)=>Boolean(headingOf(value)||splitHeadings.has(index)));
  const sourceFacts = contactEvidence(firstHeading<0?lines:lines.slice(0,firstHeading));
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
      const assembled=assembleEmployment(meaningful);
      for(const record of assembled.records){
        if(record.reviewReasons.includes("chronology-conflict") || !isEmploymentDate(record.fields.startDate) || (record.fields.endDate && !isEmploymentDate(record.fields.endDate))){
          if(reviewOnlyEmployment.length<200)reviewOnlyEmployment.push(record);
          warnings.push("Employment lines "+record.sourceLines.join(", ")+": "+record.reviewReasons.join(", ")+"; source dates preserved for manual review, not canonical confirmation.");
        }else add(section,record.sourceLines,record.fields);
      }
      if(assembled.unresolved.length)warnings.push("Employment lines "+assembled.unresolved.slice(0,20).join(", ")+": incomplete or ambiguous evidence left unresolved.");
    } else if (section === "education" || section === "certifications") {
      for(let i=0;i<meaningful.length;i++){
        const {value,line}=meaningful[i];
        const entry=withoutBullet(value);
        if(section==="education"&&!degreePattern.test(entry)&&parts(entry).length===1&&/\b(?:training|workshop|course|certificate|certification|licen[cs]e)\b/iu.test(entry)&&entry.length<=200&&sourceFacts.length<200){
          sourceFacts.push({field:"certificateName",value:entry,sourceLines:[line]});
          warnings.push("education line "+line+": credential issuer requires review.");continue;
        }
        let fields=section==="education"?parseEducation(entry):parseCertification(entry);
        // A wrapped degree followed by a wrapped, explicit institution and
        // trailing completion year is one qualification, never separate records.
        if(!fields&&section==="education"&&degreePattern.test(entry)&&!entry.includes("|")){
          let degree=entry;
          for(let d=1;d<=3&&i+d<meaningful.length;d++){
            const instStart=withoutBullet(meaningful[i+d].value);
            if(degreePattern.test(instStart)||bullet.test(meaningful[i+d].value)||instStart.includes("|"))break;
            let institution="";
            for(let n=0;n<3&&i+d+n<meaningful.length;n++){
              const piece=withoutBullet(meaningful[i+d+n].value);
              if(degreePattern.test(piece)||bullet.test(meaningful[i+d+n].value)||piece.includes("|"))break;
              institution+=(institution?" ":"")+piece;
              const completed=institution.match(/^(.+?),\s*(\d{4})$/u);
              if(completed&&/\b(university|college|school|institute|academy|board|polytechnic)\b/iu.test(completed[1])){
                fields=parseEducation(degree+" | "+completed[1]+" | "+completed[2]);
                if(fields){
                  const used=d+n+1;add(section,meaningful.slice(i,i+used).map(x=>x.line),fields);i+=used-1;break;
                }
              }
            }
            if(fields)break;
            if(!/^(?:administration|engineering|science|commerce|arts|technology|management|studies|education|computer applications|\()/iu.test(instStart))break;
            degree+=" "+instStart;
          }
          if(fields)continue;
        }
        const next=meaningful[i+1];
        if(!fields&&section==="education"&&degreePattern.test(entry)&&next&&!degreePattern.test(withoutBullet(next.value))&&!bullet.test(next.value)){
          const institution=clean(next.value);
          if(/\b(university|college|school|institute|academy|board|polytechnic)\b/iu.test(institution)){
            fields=parseEducation(entry+" | "+institution);
            if(fields){add(section,[line,next.line],fields);i++;continue;}
          }
        }
        if(fields){
          const locationOnly=section==="education"&&sourceFacts.some(f=>f.field==="location"&&f.value.split(",")[0].trim().toLowerCase()===fields!.institutionName.toLowerCase());
          if(!locationOnly){add(section,[line],fields);continue;}
          fields=null;
        }
        // Keep known facts visible even when the required institution or issuer is absent.
        const tokens=parts(entry);
        if(sourceFacts.length>=199){
          if(!warnings.includes("Source evidence limit reached; remaining facts require manual review."))warnings.push("Source evidence limit reached; remaining facts require manual review.");
        }else if(section==="education"&&degreePattern.test(tokens[0])){
          sourceFacts.push({field:"qualification",value:tokens[0],sourceLines:[line]});
          const years=tokens.slice(1).map(dateValue).filter(d=>d?.year);
          if(years.length===1)sourceFacts.push({field:"educationYear",value:years[0]!.year!,sourceLines:[line]});
        }else if(section==="certifications"&&tokens[0]&&tokens[0].length<=200&&!dateValue(tokens[0])){
          sourceFacts.push({field:"certificateName",value:tokens[0],sourceLines:[line]});
        }
        warnings.push(`${section} line ${line}: ambiguous entry left unresolved.`);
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
    if(skippedHeadingLines.has(index)){headingLines.add(index+1);return;}
    // Adjacent Word table cells may put a new section heading after a final list entry.
    const tail=value.match(/^(.+?)\s*\|\s*([^|]+)$/u);
    if(section&&tail&&headingOf(tail[2])&&!headingOf(tail[1])&&(["skills","languages","certifications","summary"] as ReviewSection[]).includes(section)){
      sectionLines.push({value:tail[1],line:index+1});value=tail[2];
    }
    const next = splitHeadings.get(index)??headingOf(value);
    if (next) {
      flush();
      if (seen.has(next)) warnings.push(`Repeated ${next} heading at line ${index + 1}; entries remain separately reviewable.`);
      headingLines.add(index+1); seen.add(next); section = next;
    } else if (section && !(section==="languages"&&languageName.test(withoutBullet(value))) && !(section==="certifications"&&/^[A-Z0-9][A-Z0-9/+.-]{1,15}$/u.test(value.trim())) && !(section==="education"&&degreePattern.test(value.trim())) && (section !== "skills" || value.trim().endsWith(":")) && /^[A-Z][A-Z &/]{2,40}:?$/.test(value.trim()) && value.trim().split(/\s+/).length <= 5) {
      flush(); warnings.push(`Unrecognized heading at line ${index + 1}; following text left unresolved.`); section = null;
    } else if (section) sectionLines.push({ value, line: index + 1 });
  });
  flush();
  if (!seen.size) warnings.push("No recognized section headings; no candidate facts were proposed.");
  for (const kind of ["employment", "education", "skills", "certifications"] as const) {
    if (!proposals.some((item) => item.section === kind)) warnings.push(`No unambiguous ${kind} entries were proposed.`);
  }
  // Canonical proposals, review-only evidence and unmapped lines remain distinct.
  const mapped = [...new Set(proposals.flatMap(p=>p.sourceLines))].sort((a,b)=>a-b);
  const mappedSet=new Set(mapped);
  const evidence=[...new Set([...sourceFacts.flatMap(f=>f.sourceLines),...reviewOnlyEmployment.flatMap(f=>f.sourceLines)])].filter(line=>!mappedSet.has(line)&&!headingLines.has(line)).sort((a,b)=>a-b);
  const evidenceSet=new Set(evidence);
  const unresolved=lines.flatMap((value,i)=>clean(value)&&!mappedSet.has(i+1)&&!headingLines.has(i+1)&&!evidenceSet.has(i+1)?[i+1]:[]);
  // Coverage is separate from section-parser warnings; callers can inspect all unresolved lines.
  return { proposals, warnings, ...(sourceFacts.length?{sourceFacts}:{}), ...(reviewOnlyEmployment.length?{reviewOnlyEmployment}:{}), coverage:{mapped,headings:[...headingLines],unresolved,...(evidence.length?{evidence}:{})} };
}
