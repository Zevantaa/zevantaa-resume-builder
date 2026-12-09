/** Preserve unknown phrases; never split on whitespace or technical punctuation. */
export function segmentSkillPhrases(value: string): string[] {
  const clean = (s:string) => s.trim().replace(/^[•●▪◦➢*–—-]\s+/u,"").replace(/\s+/gu," ").replace(/\b([\p{L}]+)\s*-\s*(up|to|based|end|level|on)\b/giu,"$1-$2");
  const result:string[]=[];
  let current="", depth=0;
  for (const char of value) {
    if ("([{".includes(char)) depth++;
    if (")]}".includes(char)) depth=Math.max(0,depth-1);
    if (depth===0 && ",;|•●▪◦➢".includes(char)) {
      if(clean(current))result.push(clean(current));
      current="";
    } else current+=char;
  }
  if(clean(current))result.push(clean(current));
  return result;
}
const aliases:Record<string,string>={"ms excel":"Microsoft Excel","ms-excel":"Microsoft Excel","microsoft excel":"Microsoft Excel","excel":"Microsoft Excel","ms word":"Microsoft Word","microsoft word":"Microsoft Word"};
export function skillIdentity(value:string):string {
  const key=value.normalize("NFKC").trim().replace(/\s+/gu," ").toLowerCase();
  return (Object.hasOwn(aliases,key)?aliases[key]:key).toLowerCase();
}
