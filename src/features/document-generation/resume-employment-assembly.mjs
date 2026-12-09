/** Deterministic employment assembly; source precision is retained. */
const clean = value => value.trim().replace(/\s+/gu, ' ');
const bullet = /^[•●▪◦*➢\-–]\s*/u;
const fieldsOf = value => value.split('|').map(clean);
const months = ['jan','feb','mar','apr','may','jun','jul','aug','sep','oct','nov','dec'];
const role = /\b(manager|engineer|executive|analyst|officer|consultant|specialist|director|developer|lead|assistant|intern|architect|designer|teacher|nurse|technician|coordinator|supervisor|accountant|scientist|researcher|chef|driver|operator|administrator|associate|advisor|adviser|writer|recruiter|auditor|pharmacist|physician|surgeon|lecturer|professor|mechanic|electrician|plumber|pilot|captain|counsellor|therapist|editor|head|president|technologist|underwriter|surveyor|registrar|programmer|transcriptionist|tester|artist)\b/iu;
const org = /\b(?:ltd|limited|llp|inc|corp|corporation|company|university|hospital|bank|group|solutions|technologies|services|industries|foundation|school|agency|gmbh|pvt|plc|systems|resorts|healthcare|institute)\.?$/iu;
const action = /^(?:(?:managed|led|developed|implemented|delivered|created|supported|coordinated|achieved|improved|increased|reduced|designed|maintained|conducted|prepared|handled|oversaw|built|executed|used|provided|reviewed|assisted|worked|responsible for|performed|wrote|ran|taught|sold|made|met|won|set up|liaised|served)\b|\p{Lu}\p{Ll}+ed\b)/u;
const dateToken = '(?:[A-Za-z]+\\.?\\s+\\d{4}|\\d{4}-(?:0[1-9]|1[0-2])|(?:0?[1-9]|1[0-2])/\\d{4}|\\d{4})';
const rangePattern = new RegExp('^('+dateToken+')\\s*(?:[-–—−]|\\bto\\b)\\s*('+dateToken+'|present|current|ongoing|now|working)(?:\\s*\\((?:part-time|full-time|contract|freelance)\\))?$','iu');
function normalizedDate(value) {
  const text = clean(value).toLowerCase();
  if (/^\d{4}(?:-(?:0[1-9]|1[0-2]))?$/u.test(text)) return text;
  const numeric=text.match(/^(0?[1-9]|1[0-2])\/(\d{4})$/u);
  if(numeric)return numeric[2]+'-'+numeric[1].padStart(2,'0');
  const named=text.match(/^([a-z]+)\.?\s+(\d{4})$/u);
  if(!named)return null;
  const index=months.indexOf(named[1].slice(0,3));
  if(index<0 || !/^(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)$/u.test(named[1]))return null;
  return named[2]+'-'+String(index+1).padStart(2,'0');
}
export function employmentPeriod(value) {
  const match=clean(value).replace(/,\s*/gu,' ').match(rangePattern);
  if(!match)return null;
  const start=normalizedDate(match[1]);
  const current=/^(?:present|current|ongoing|now|working)$/iu.test(match[2]);
  const end=current?'':normalizedDate(match[2]);
  if(!start||(!current&&!end))return null;
  return {startDate:start,endDate:end??'',isCurrentRole:String(current)};
}
const isName = value => value.length>0&&value.length<=200&&!bullet.test(value)&&!normalizedDate(value)&&!employmentPeriod(value)&&!/[\n|@]/u.test(value)&&!/^https?:/iu.test(value)&&!/^career (?:break|gap)\b/iu.test(value)&&!/[.!?]$/u.test(value.replace(/\b(?:ltd|inc|corp|co)\.$/iu,''));
function parseFields(fields) {
  if(fields.length!==3&&fields.length!==4)return null;
  const dateIndices=fields.flatMap((field,index)=>employmentPeriod(field)?[index]:[]);
  if(dateIndices.length!==1)return null;
  const dateIndex=dateIndices[0],period=employmentPeriod(fields[dateIndex]);
  const names=fields.filter((_,index)=>index!==dateIndex);
  if(!names.every(isName))return null;
  const [first,second]=names;
  const reverse=org.test(first)&&!org.test(second)&&!role.test(first)&&role.test(second);
  if(dateIndex===0&&!reverse&&!role.test(first)&&!org.test(second))return null;
  return {jobTitle:reverse?second:first,employerName:reverse?first:second,location:names[2]??'',...period,description:'',highlights:''};
}
function explicitHeader(value) {
  const fields=fieldsOf(value);
  if(fields.length>=3)return parseFields(fields);
  if(fields.length!==1)return null;
  const at=value.match(/^(.+?)\s+at\s+(.+?)\s*\(([^()]+)\)$/iu);
  if(at&&employmentPeriod(at[3])&&role.test(at[1]))return parseFields(at.slice(1));
  const chunks=value.split(/\s+[–—]\s+|\s+-\s+/u).map(clean);
  if(chunks.length>=3&&employmentPeriod(chunks.slice(2).join(' – ')))return parseFields([chunks[0],chunks[1],chunks.slice(2).join(' – ')]);
  return null;
}
function headerAt(lines,i) {
  const value=clean(lines[i].value);
  if(bullet.test(value))return null;
  const direct=explicitHeader(value);
  if(direct)return {fields:direct,length:1};
  const next=lines[i+1]&&clean(lines[i+1].value),third=lines[i+2]&&clean(lines[i+2].value);
  if(!next||bullet.test(next)||explicitHeader(next))return null;
  const a=fieldsOf(value),b=fieldsOf(next);
  let fields=null;
  if(a.length===2&&employmentPeriod(next))fields=parseFields([...a,next]);
  else if(a.length===1&&b.length===2&&employmentPeriod(b[1])&&isName(a[0])&&isName(b[0])&&!action.test(a[0])&&(role.test(a[0])||org.test(b[0])))fields=parseFields([a[0],...b]);
  if(fields)return {fields,length:2};
  // Explicit multi-label designation followed by employer/date. Preserve the
  // first occupational title and keep the other source descriptors verbatim.
  if(a.length>=2&&a.length<=8&&role.test(a[0])&&a.every(Boolean)&&!a.some(employmentPeriod)&&!a.slice(1).some(roleLabel)&&b.length===2&&employmentPeriod(b[1])&&isName(b[0])){
    fields=parseFields([a[0],b[0],b[1]]);
    if(fields)return {fields:{...fields,description:a.slice(1).join(" | ")},length:2};
  }
  if(!third||bullet.test(third)||explicitHeader(third))return null;
  if(a.length>=3&&a.length<=8&&a.at(-1)===""&&role.test(a[0])&&a.slice(0,-1).every(Boolean)&&b.length===1&&isName(next)&&!roleLabel(next)){
    const c=fieldsOf(third);
    if(c.length===2&&employmentPeriod(c[1])&&isName(c[0])&&!a.slice(1,-1).some(roleLabel)){
      fields=parseFields([a[0],c[0],c[1]]);
      if(fields)return {fields:{...fields,description:[...a.slice(1,-1),next].join(" | ")},length:3};
    }
  }
  if(a.length===2&&b.length===1&&employmentPeriod(third)&&isName(a[0])&&isName(a[1])&&isName(next)&&org.test(next)){
    fields=parseFields([a[0],a[1]+' '+next,third]);
  }else if(a.length===1&&b.length===1&&employmentPeriod(third)&&isName(value)&&isName(next)&&!action.test(value)&&!action.test(next)&&(org.test(next)||role.test(value)&&!role.test(next))){
    fields=parseFields([value,next,third]);
  }else if(employmentPeriod(value)&&isName(next)&&isName(third)&&(org.test(next)&&role.test(third)||role.test(next)&&org.test(third))){
    fields=parseFields([value,next,third]);
  }
  return fields?{fields,length:3}:null;
}
// Match the entire explicit date suffix, not an incidental year inside a description.
const monthToken='(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\\.?';
const endpoint='(?:'+monthToken+'[,]?\\s+\\d{4}|\\d{4}-(?:0[1-9]|1[0-2])|(?:0?[1-9]|1[0-2])/\\d{4}|\\d{4})';
const suffixPeriod=new RegExp('(?:^|\\s|\\|)(\\(?'+endpoint+'\\s*(?:[-–—−]|\\bto\\b)\\s*(?:'+endpoint+'|present|current|ongoing|now|working)\\)?)$','iu');
function splitPeriod(value) {
  const text=clean(value), match=text.match(suffixPeriod);
  if(!match)return null;
  const raw=match[1].replace(/^\(|\)$/gu,'');
  const period=employmentPeriod(raw);
  if(!period)return null;
  return {period, label:clean(text.slice(0,match.index).replace(/\s*[|:]\s*$/u,''))};
}
const roleLabel = v => isName(v)&&role.test(v)&&!action.test(v)&&v.split(/\s+/u).length<=18;
const employerLabel = v => isName(v)&&!action.test(v)&&v.split(/\s+/u).length<=18;
function explicitJob(title,employer,period,location='') {
  if(!roleLabel(title)||!employerLabel(employer)||!period)return null;
  return {jobTitle:title,employerName:employer,location,...period,description:'',highlights:''};
}
function alternativeHeader(lines,i) {
  const value=clean(lines[i].value), next=lines[i+1]&&clean(lines[i+1].value), third=lines[i+2]&&clean(lines[i+2].value);
  if(bullet.test(value))return null;
  const one=splitPeriod(value);
  if(one&&one.label){
    const narrative=one.label.match(/^(?:worked as\s+)?(.+?)\s+(?:for|at)\s+(.+)$/iu);
    if(narrative){const fields=explicitJob(narrative[1],narrative[2],one.period);if(fields)return {fields,length:1};}
    const parts=one.label.split(/\s*\|\s*|\s+[–—]\s+/u).map(clean);
    if(parts.length===2){
      const [a,b]=parts;
      const reverse=!roleLabel(a)&&roleLabel(b);
      const fields=explicitJob(reverse?b:a,reverse?a:b,one.period);
      if(fields)return {fields,length:1};
    }
    if(next&&!bullet.test(next)&&!splitPeriod(next)){
      // A period attached to a role, followed by employer/location; or the inverse.
      const [name,loc,...extra]=fieldsOf(next);
      if(!extra.length){
        const fields=roleLabel(one.label)&&!roleLabel(name)?explicitJob(one.label,name,one.period,loc??''):
          !roleLabel(one.label)&&roleLabel(name)&&!loc?explicitJob(name,one.label,one.period):null;
        if(fields)return {fields,length:2};
      }
    }
  }
  if(next&&!bullet.test(next)){
    const two=splitPeriod(next);
    if(two&&two.label){
      const [name,loc,...extra]=fieldsOf(value);
      if(!extra.length){
        const fields=roleLabel(two.label)&&!roleLabel(name)?explicitJob(two.label,name,two.period,loc??''):
          roleLabel(name)&&!roleLabel(two.label)&&!loc?explicitJob(name,two.label,two.period):null;
        if(fields)return {fields,length:2};
      }
    }
    if(third&&!bullet.test(third)){
      const d=employmentPeriod(value)??employmentPeriod(next)??employmentPeriod(third);
      const names=[value,next,third].filter(x=>!employmentPeriod(x));
      if(d&&names.length===2&&names.filter(roleLabel).length===1){
        const title=names.find(roleLabel),employer=names.find(x=>x!==title);
        const fields=explicitJob(title,employer,d);
        if(fields)return {fields,length:3};
      }
    }
  }
  return null;
}

// Conservative fallbacks for explicit source syntax that is not a standard date header.
// Two-digit years and exact days are retained verbatim for review; no century is guessed.
const reviewEndpoint='(?:'+monthToken+'\\s+\\d{2}|(?:0?[1-9]|1[0-2])/\\d{2}|(?:[0-3]?\\d)(?:st|nd|rd|th)?\\s*'+monthToken+'[’\']?\\s*\\d{4}|'+endpoint+')';
const reviewRange=new RegExp('^('+reviewEndpoint+')\\s*(?:[-–—−]|\\bto\\b)\\s*('+reviewEndpoint+'|present|current|ongoing|now|working)$','iu');
const rangePrefix=new RegExp('^('+reviewEndpoint+'\\s*(?:[-–—−]|\\bto\\b)\\s*(?:'+reviewEndpoint+'|present|current|ongoing|now|working))(?=$|\\s+[–—]\\s+)','iu');
const employerAndPeriod=new RegExp('^(.+?)\\s+('+endpoint+'\\s*(?:[-–—−]|\\bto\\b)\\s*(?:'+endpoint+'|present|current|ongoing|now|working))\\s+([\\p{L}\\p{M}][\\p{L}\\p{M} .’\',()\\-]{0,79})$','iu');
function sourcePeriod(value){
  const exact=employmentPeriod(value);if(exact)return exact;
  const match=clean(value).match(reviewRange);if(!match)return null;
  const current=/^(?:present|current|ongoing|now|working)$/iu.test(match[2]);
  return {startDate:normalizedDate(match[1])??match[1],endDate:current?'':normalizedDate(match[2])??match[2],isCurrentRole:String(current)};
}
function safeLabel(value){return value.length>0&&value.length<=200&&!/[\n|]/u.test(value)&&!/\S+@\S+\.\p{L}{2,}/u.test(value)&&!/^https?:/iu.test(value)&&!sourcePeriod(value);}
function sourceHeader(lines,i){
  const text=clean(lines[i].value),next=lines[i+1]&&clean(lines[i+1].value);
  // Explicit field separators make the two-digit year layout reviewable without conversion.
  const pieces=fieldsOf(text);
  if(pieces.length===3&&safeLabel(pieces[0])&&safeLabel(pieces[1])&&roleLabel(pieces[0])){
    const period=sourcePeriod(pieces[2]);
    if(period&&!employmentPeriod(pieces[2]))return {fields:{jobTitle:pieces[0],employerName:pieces[1],location:'',...period,highlights:'',description:''},length:1};
  }
  // A role on one line, then employer, complete period, and trailing location.
  if(next&&roleLabel(text)&&!bullet.test(next)){
    const m=next.match(employerAndPeriod);
    if(m&&safeLabel(m[1])&&!action.test(m[1])&&!role.test(m[3])&&m[3].split(/\s+/u).length<=5){
      const period=employmentPeriod(m[2]);
      if(period)return {fields:{jobTitle:text,employerName:clean(m[1]),location:clean(m[3]),...period,highlights:'',description:''},length:2};
    }
  }
  // Narrative employment requires explicit employer/role/date connectors, not guesses.
  if(!/^(?:worked|working)\s+(?:with|at|for)\s+/iu.test(text.replace(bullet,'')))return null;
  let joined=text.replace(bullet,'');
  for(let n=1;n<=4&&i+n<=lines.length;n++){
    if(n>1){const line=clean(lines[i+n-1].value);if(bullet.test(line)||explicitHeader(line))break;joined+=' '+line;}
    const m=joined.match(/^(?:worked|working)\s+(?:with|at|for)\s+(.+?)\s+as\s+(?:(?:an?|designation\.?)\s+)?(.+?)\s+from\s+(.+)$/iu);
    if(!m||!safeLabel(m[1])||!safeLabel(m[2]))continue;
    const periodMatch=m[3].match(rangePrefix);if(!periodMatch)continue;
    const period=sourcePeriod(periodMatch[1]);if(!period)continue;
    let description=clean(m[3].slice(periodMatch[1].length).replace(/^\s*[–—]\s*/u,''));
    // Join a following wrapped narrative, stopping at a new bullet/header.
    let length=n;
    while(length<8&&i+length<lines.length&&description&&!/[.!?]$/u.test(description)){
      const line=clean(lines[i+length].value);
      if(bullet.test(line)||explicitHeader(line)||/^(?:worked|working)\s+(?:with|at|for)\s+/iu.test(line))break;
      description+=' '+line;length++;
    }
    return {fields:{jobTitle:clean(m[2]),employerName:clean(m[1]),location:'',...period,highlights:'',description},length};
  }
  return null;
}

export function assembleEmployment(lines) {
  const records=[];const unresolved=[];let current=null;
  for(let i=0;i<lines.length;i++){
    const {value,line}=lines[i];const text=clean(value);if(!text)continue;
    const header=headerAt(lines,i)??alternativeHeader(lines,i)??sourceHeader(lines,i);
    if(header){const f=header.fields;
      const reasons=[];
      const exactDate=/^[1-9]\d{3}(?:-(?:0[1-9]|1[0-2]))?$/u;
      const valid=exactDate.test(f.startDate)&&(!f.endDate||exactDate.test(f.endDate));
      if(!valid)reasons.push('ambiguous-date');
      else if(f.startDate.length===4||f.endDate.length===4)reasons.push('year-precision');
      if(valid&&f.endDate&&(f.endDate.length===4?f.endDate+'-12':f.endDate)<(f.startDate.length===4?f.startDate+'-01':f.startDate))reasons.push('chronology-conflict');
      current={fields:f,reviewReasons:reasons,sourceLines:lines.slice(i,i+header.length).map(x=>x.line)};records.push(current);i+=header.length-1;continue;}
    const marked=bullet.test(text);
    if(current&&!marked&&current.fields.highlights&&(/^[a-z]/u.test(text)||current.fields.highlights.endsWith('-'))&&!text.includes('|')&&!/\b\d{4}\b/u.test(text)&&!employmentPeriod(text)&&(!action.test(text)||!/[.!?]$/u.test(current.fields.highlights))){
      current.fields.highlights+=(current.fields.highlights.endsWith('-')?'':' ')+text;current.sourceLines.push(line);continue;
    }
    if(current&&(marked||action.test(text)&&!text.includes("|")&&text.split(/\s+/u).length>=4)){
      current.fields.highlights+=(current.fields.highlights?'\n':'')+clean(text.replace(bullet,''));current.sourceLines.push(line);continue;
    }
    current=null;unresolved.push(line);
  }
  return {records,unresolved};
}
