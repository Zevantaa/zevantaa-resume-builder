import { inflateRawSync } from "node:zlib";

const HEADER_LIMIT = 256 * 1024;
const TOTAL_LIMIT = 1024 * 1024;
const xmlEntities: Record<string,string> = {amp:"&",lt:"<",gt:">",quot:'"',apos:"'"};
function decodeText(value:string):string {
  return value.replace(/&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos);/giu,(original,key:string)=>{
    if(key[0]!=="#")return xmlEntities[key]??original;
    const n=key[1].toLowerCase()==="x"?parseInt(key.slice(2),16):Number(key.slice(1));
    return Number.isInteger(n)&&n>0&&n<=0x10ffff&&!(n>=0xd800&&n<=0xdfff)?String.fromCodePoint(n):original;
  });
}
/** Read bounded internal Word header XML; never load external relationships or embedded content. */
export function docxHeaderLines(bytes:Uint8Array):string[] {
  const b=Buffer.from(bytes.buffer,bytes.byteOffset,bytes.byteLength);
  let end=-1;
  for(let i=b.length-22;i>=Math.max(0,b.length-65557);i--){
    if(b.readUInt32LE(i)===0x06054b50&&i+22+b.readUInt16LE(i+20)===b.length){end=i;break;}
  }
  if(end<0)throw Error("Invalid Word archive");
  const count=b.readUInt16LE(end+10);let offset=b.readUInt32LE(end+16),total=0;
  if(count>1000)throw Error("Word archive entry limit");
  const lines=new Set<string>();
  for(let i=0;i<count;i++){
    if(offset+46>end||b.readUInt32LE(offset)!==0x02014b50)throw Error("Invalid Word archive directory");
    const flags=b.readUInt16LE(offset+8),method=b.readUInt16LE(offset+10),compressed=b.readUInt32LE(offset+20),size=b.readUInt32LE(offset+24);
    const nameLength=b.readUInt16LE(offset+28),next=offset+46+nameLength+b.readUInt16LE(offset+30)+b.readUInt16LE(offset+32),local=b.readUInt32LE(offset+42);
    if(next>end)throw Error("Invalid Word archive entry");
    const name=b.subarray(offset+46,offset+46+nameLength).toString("utf8");offset=next;
    if(!/^word\/header[0-9]+\.xml$/u.test(name))continue;
    total+=size;
    if(size>HEADER_LIMIT||total>TOTAL_LIMIT||(flags&1)||local+30>end||b.readUInt32LE(local)!==0x04034b50)throw Error("Invalid or oversized Word header");
    const start=local+30+b.readUInt16LE(local+26)+b.readUInt16LE(local+28);
    if(start+compressed>end)throw Error("Invalid Word header bounds");
    const data=b.subarray(start,start+compressed);
    const xml=(method===0?data:method===8?inflateRawSync(data,{maxOutputLength:HEADER_LIMIT}):null);
    if(!xml||xml.length!==size)throw Error("Invalid Word header size");
    const text=xml.toString("utf8");
    if(/<!DOCTYPE|<!ENTITY/iu.test(text))throw Error("Unsupported Word header declaration");
    for(const p of text.matchAll(/<w:p(?:\s[^>]*)?>[\s\S]*?<\/w:p>/gu)){
      const line=[...p[0].matchAll(/<w:t(?:\s[^>]*)?>([^<]*)<\/w:t>|<w:(?:tab|br)\b[^>]*\/>/gu)].map(m=>m[1]===undefined?" ":decodeText(m[1])).join("").trim();
      if(line)lines.add(line);
    }
  }
  if(offset!==end)throw Error("Invalid Word directory bounds");
  return [...lines];
}
export function mergeDocxHeaders(body:string,headers:readonly string[]):string {
  const lines=body.split("\n");
  const existing=new Set(lines.map(l=>l.trim()));
  const extra=headers.filter(l=>l.trim()&&!existing.has(l.trim()));
  if(!extra.length)return body;
  // Keep a body name first, then insert contact-bearing header evidence before body sections.
  const first=lines.findIndex(l=>l.trim());
  const hasName=first>=0&&/^[\p{L}\p{M}][\p{L}\p{M}.'’\-]*(?:\s+[\p{L}\p{M}][\p{L}\p{M}.'’\-]*){1,6}$/u.test(lines[first].trim());
  lines.splice(hasName?first+1:0,0,...extra);
  return lines.join("\n");
}
