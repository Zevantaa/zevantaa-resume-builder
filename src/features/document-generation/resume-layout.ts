export type Glyph = {str:string;transform:number[];width:number;height:number;hasEOL?:boolean};
type Row={y:number;items:Glyph[]};
const x=(g:Glyph)=>g.transform[4];
const right=(g:Glyph)=>x(g)+Math.max(0,g.width);
function join(items:Glyph[]):string {
  let text="",prev:Glyph|undefined;
  for(const g of items.sort((a,b)=>x(a)-x(b))){
    const gap=prev?x(g)-right(prev):0;
    const size=Math.max(1,Math.abs(g.height)||Math.abs(g.transform[0])||10);
    if(prev&&gap>size*.16&&!/\s$/u.test(text)&&!/^\s/u.test(g.str))text+=" ";
    text+=g.str;prev=g;
  }
  return text.trim();
}
export function reconstructPdfPage(glyphs:Glyph[]):string {
  const rows:Row[]=[];
  for(const g of glyphs.filter(g=>g.str.trim()).sort((a,b)=>b.transform[5]-a.transform[5]||x(a)-x(b))){
    const y=g.transform[5],last=rows.at(-1);
    if(last&&Math.abs(last.y-y)<=2)last.items.push(g);else rows.push({y,items:[g]});
  }
  // Only accept a persistent gutter supported by substantial text on both sides.
  const candidates=new Map<number,number>();
  for(const row of rows){
    const items=row.items.sort((a,b)=>x(a)-x(b));
    for(let i=1;i<items.length;i++){
      const a=right(items[i-1]),b=x(items[i]);
      if(b-a<30)continue;
      for(let cut=Math.ceil((a+5)/5)*5;cut<=b-5;cut+=5)candidates.set(cut,(candidates.get(cut)??0)+1);
    }
  }
  const ranked=[...candidates].sort((a,b)=>b[1]-a[1]);
  const cut=ranked.find(([c,n])=>n>=Math.max(4,rows.length*.25)&&rows.filter(r=>r.items.some(g=>x(g)<c&&right(g)>c)).length<=rows.length*.2)?.[0];
  if(cut===undefined)return rows.map(r=>join(r.items)).join("\n");
  const output:string[]=[],left:string[]=[],rightColumn:string[]=[];
  const flush=()=>{output.push(...left,...rightColumn);left.length=0;rightColumn.length=0;};
  for(const row of rows){
    if(row.items.some(g=>x(g)<cut&&right(g)>cut)){flush();output.push(join(row.items));continue;}
    const l=row.items.filter(g=>x(g)<cut),r=row.items.filter(g=>x(g)>=cut);
    if(l.length)left.push(join(l));if(r.length)rightColumn.push(join(r));
  }
  flush();return output.join("\n");
}
