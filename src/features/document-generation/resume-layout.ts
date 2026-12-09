import {employmentPeriod} from "./resume-employment-assembly.mjs";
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
// Recover visual list items before flattening coordinates. A bullet begins a
// block; a continuation must have a tight baseline gap and a hanging indent.
// Do not merge unbulleted neighboring skills or a new section/title.
const visualBullet=/^[•●▪◦➢*]\s*/u;
const sectionHeadings=new Set(["professional summary","profile summary","summary","profile","work experience","professional experience","employment history","experience","work history","career history","education","academic background","academic qualifications","education & training","education and training","skills","core skills","key skills","technical skills","professional skills","core competencies","competencies","technical competencies","technical & core competencies","certifications","certificates","languages","languages known","language skills","projects","achievements","awards","additional information","declaration","references","interests","contact"]);
const sectionKey=(value:string)=>value.trim().replace(/:$/u,"").replace(/\s+/gu," ").toLowerCase();
const sectionHeading=(value:string)=>sectionHeadings.has(sectionKey(value));
const lineHeight=(r:Row)=>Math.max(1,...r.items.map(g=>Math.abs(g.height)||Math.abs(g.transform[0])||10));
const leftEdge=(r:Row)=>Math.min(...r.items.map(x));
function visualLines(rows:Row[],format:(r:Row)=>string= r=>join(r.items)):string[]{
  const out:string[]=[];
  let list:{index:number;bulletX:number;lastY:number;height:number;count:number}|null=null;
  for(let i=0;i<rows.length;i++){
    const row=rows[i],value=format(row);
    if(!value)continue;
    const next=rows[i+1],height=lineHeight(row),edge=leftEdge(row);
    if(next&&!sectionHeading(value)&&!visualBullet.test(value)&&
       sectionHeading(value+" "+format(next))&&Math.abs(edge-leftEdge(next))<=3&&
       row.y-next.y>0&&row.y-next.y<=height*1.8){
      out.push(value+" "+format(next));i++;list=null;continue;
    }
    // A lowercase heading word can be the wrapped end of a bullet, e.g.
    // "customer experience". Its hanging indent and tight baseline, not
    // its dictionary meaning, decide whether it belongs to the list.
    if(sectionHeading(value)&&list&&list.count<8&&value===value.toLowerCase()&&!value.endsWith(":")&&
       !/[.!?;:]$/u.test(out[list.index])&&Math.abs(height-list.height)<=Math.max(1.5,list.height*.15)&&
       edge-list.bulletX>=2.5&&edge-list.bulletX<=Math.max(28,list.height*3)&&
       row.y<list.lastY&&list.lastY-row.y<=Math.max(height,list.height)*1.65){
      out[list.index]+=" "+value;list.lastY=row.y;list.count++;continue;
    }
    if(sectionHeading(value)){out.push(value);list=null;continue;}
    if(visualBullet.test(value)&&!value.includes("|")){
      out.push(value);list={index:out.length-1,bulletX:edge,lastY:row.y,height,count:1};continue;
    }
    if(list&&list.count<8&&!value.includes("|")&&!employmentPeriod(value)&&
       edge-list.bulletX>=2.5&&edge-list.bulletX<=Math.max(28,list.height*3)&&
       row.y<list.lastY&&list.lastY-row.y<=Math.max(height,list.height)*1.65){
      out[list.index]+=" "+value;list.lastY=row.y;list.count++;continue;
    }
    list=null;out.push(value);
  }
  return out;
}

export function reconstructPdfPage(glyphs:Glyph[]):string {
  // Guard malformed page geometry before running bounded gutter analysis.
  if(glyphs.some(g=>!Number.isFinite(x(g))||!Number.isFinite(g.transform[5])||!Number.isFinite(g.width)||Math.abs(x(g))>100000||Math.abs(g.width)>100000))throw new RangeError("Invalid PDF geometry");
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
      // Sample at most 128 coordinates per gap to keep pathological pages bounded.
      const step=Math.max(5,Math.ceil((b-a)/640)*5);
      for(let cut=Math.ceil((a+5)/5)*5;cut<=b-5;cut+=step)candidates.set(cut,(candidates.get(cut)??0)+1);
    }
  }
  // Paired section headings are strong evidence of independent columns even with staggered baselines.
  const headings=sectionHeadings;
  const heading=(v:string)=>{const key=v.toLowerCase().replace(/:$/u,"").trim();return headings.has(key)||[...headings].some(h=>h.replace(/\s/gu,"")===key.replace(/\s/gu,""));};
  let anchor:{index:number;cut:number}|undefined;
  for(const [index,row] of rows.entries()){
    for(let i=1;i<row.items.length;i++){
      const l=row.items.slice(0,i),r=row.items.slice(i);
      const gapLeft=right(l.at(-1)!),gapRight=x(r[0]);
      if(gapRight-gapLeft>=18&&heading(join(l))&&heading(join(r))){
        // Headings can be inset inside their respective columns. Choose the
        // gutter from all body rows rather than the right heading's origin.
        const center=(gapLeft+gapRight)/2,body=rows.slice(index);
        const candidates:number[]=[center,gapLeft+5,gapRight-5];
        const step=Math.max(5,Math.ceil((gapRight-gapLeft)/640)*5);
        for(let c=Math.ceil((gapLeft+5)/5)*5;c<=gapRight-5;c+=step)candidates.push(c);
        const ranked=candidates.map(c=>({c,crossing:body.filter(r=>r.items.some(g=>x(g)<c&&right(g)>c)).length,
          left:body.filter(r=>r.items.some(g=>right(g)<=c)).length,right:body.filter(r=>r.items.some(g=>x(g)>=c)).length}))
          .filter(v=>v.left>=2&&v.right>=2)
          .sort((a,b)=>a.crossing-b.crossing||Math.min(b.left,b.right)-Math.min(a.left,a.right)||Math.abs(a.c-center)-Math.abs(b.c-center));
        if(ranked.length){anchor={index,cut:ranked[0].c};break;}
      }
    }
    if(anchor)break;
  }
  // Staggered independent columns can have no shared baselines. Require a
  // heading on each side and a genuinely empty vertical gutter in the body.
  if(!anchor){
    const marks=rows.flatMap((row,index)=>row.items.filter(g=>heading(g.str.trim())).map(g=>({g,index}))).slice(0,24);
    const choices:{index:number;cut:number;support:number}[]=[];
    for(const a of marks)for(const b of marks){
      if(x(b.g)-right(a.g)<18||x(b.g)-x(a.g)<100)continue;
      const start=Math.min(a.index,b.index);
      const step=Math.max(5,Math.ceil((x(b.g)-right(a.g))/320)*5);
      for(let c=Math.ceil((right(a.g)+5)/5)*5;c<=x(b.g)-5;c+=step){
        const body=rows.slice(start),left=body.filter(r=>r.items.some(g=>right(g)<=c)),rightRows=body.filter(r=>r.items.some(g=>x(g)>=c));
        const crossing=body.filter(r=>r.items.some(g=>x(g)<c&&right(g)>c));
        if(left.length<6||rightRows.length<6||crossing.length>Math.floor(body.length*.03))continue;
        choices.push({index:start,cut:c,support:Math.min(left.length,rightRows.length)-crossing.length*5});
      }
    }
    choices.sort((a,b)=>b.support-a.support||a.index-b.index);
    if(choices[0])anchor={index:choices[0].index,cut:choices[0].cut};
  }
  const ranked=[...candidates].sort((a,b)=>b[1]-a[1]);
  const cut=anchor?.cut??ranked.find(([c,n])=>n>=Math.max(4,rows.length*.25)&&rows.filter(r=>r.items.some(g=>x(g)<c&&right(g)>c)).length<=rows.length*.2)?.[0];
  if(cut===undefined){
    const output:Row[]=[];
    let skillRows=false;
    const skillHeading=/^(?:skills|core skills|key skills|technical skills|competencies|core competencies|technical competencies|technical & core competencies|professional skills|capabilities|areas of expertise|expertise|tools|core strengths|computer skills)\s*:?$/iu;
    const boundary=/^(?:work experience|professional experience|employment history|experience|career history|work history|education|academic qualifications|academic background|education & training|education and training|certifications(?: & training)?|certificates|languages|projects(?: \/ achievements)?|additional information|profile|professional summary|summary|career objective|declaration|references)\s*:?$/iu;
    for(let index=0;index<rows.length;index++){
      const row=rows[index];let tableLine=false;
      for(let i=1;i<row.items.length;i++){
        const left=row.items.slice(0,i),rightItems=row.items.slice(i);
        const period=join(left),value=join(rightItems);
        if(x(rightItems[0])-right(left.at(-1)!)>=30&&employmentPeriod(period)&&value.includes("|")){
          let combined=period+" | "+value;
          const next=rows[index+1];
          if(next&&next.items.every(g=>x(g)>=x(rightItems[0])-2)&&Math.abs(x(next.items[0])-x(rightItems[0]))<=3&&!/^[•●▪◦*➢\-–]/u.test(join(next.items))&&!join(next.items).includes("|")&&!employmentPeriod(join(next.items))){
            combined+=" "+join(next.items);index++;
          }
          output.push({y:row.y,items:[{...row.items[0],str:combined}]});tableLine=true;break;
        }
      }
      if(!tableLine){
        const text=join(row.items);
        if(skillHeading.test(text)){skillRows=true;output.push(row);continue;}
        if(boundary.test(text))skillRows=false;
        if(skillRows){
          const groups:Glyph[][]=[];
          for(const g of row.items){const group=groups.at(-1),prev=group?.at(-1);
            if(!prev||x(g)-right(prev)>=Math.max(18,2.5*Math.abs(g.height||10)))groups.push([g]);else group!.push(g);
          }
          if(groups.length>1)output.push({y:row.y,items:[{...row.items[0],str:groups.map(join).join(" | ")}]});else output.push(row);
        }else output.push(row);
      }
    }
    return visualLines(output).join("\n");
  }
  const output:string[]=[],left:Row[]=[],rightColumn:Row[]=[];
  const flush=()=>{output.push(...visualLines(left),...visualLines(rightColumn));left.length=0;rightColumn.length=0;};
  for(const [index,row] of rows.entries()){
    if(anchor&&index<anchor.index){output.push(join(row.items));continue;}
    if(row.items.some(g=>x(g)<cut&&right(g)>cut)){flush();output.push(join(row.items));continue;}
    const l=row.items.filter(g=>x(g)<cut),r=row.items.filter(g=>x(g)>=cut);
    if(l.length)left.push({y:row.y,items:l});if(r.length)rightColumn.push({y:row.y,items:r});
  }
  flush();return output.join("\n");
}
