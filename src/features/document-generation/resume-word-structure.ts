/** Converts trusted converter output to plain text; never renders or executes HTML. */
export function structuredWordText(html:string):string {
 const entities:Record<string,string>={amp:"&",lt:"<",gt:">",quot:'"',apos:"'",nbsp:" "};
 return html.replace(/<img\b[^>]*>/giu,"")
 .replace(/<li\b[^>]*>/giu,"\n• ")
 .replace(/<br\s*\/?\s*>/giu,"\n")
 .replace(/<\/p>\s*(?=<\/t[dh]>)/giu,"")
 .replace(/<\/t[dh]>\s*(?=<t[dh]\b)/giu," | ")
 .replace(/<\/(?:tr|p|h[1-6]|li|ul|ol|table)>/giu,"\n")
 .replace(/<[^>]*>/gu,"")
 .replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/giu,(original,key:string)=>{
   if(key.startsWith("#")){const n=key[1].toLowerCase()==="x"?parseInt(key.slice(2),16):Number(key.slice(1));return Number.isInteger(n)&&n>=0&&n<=0x10ffff?String.fromCodePoint(n):original;}
   return entities[key]??original;
 })
 .split("\n").map(s=>s.trim()).filter(Boolean).join("\n");
}
