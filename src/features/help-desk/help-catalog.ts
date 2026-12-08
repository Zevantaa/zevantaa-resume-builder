export type HelpCategory = "onboarding" | "regional" | "documents" | "ats" | "account" | "general";
export type HelpAudience = "client" | "admin" | "both";
export const HELP_CATEGORIES: {id:HelpCategory; label:string}[] = [
  {id:"onboarding",label:"Getting started"}, {id:"regional",label:"Regional details"},
  {id:"documents",label:"Resumes & documents"}, {id:"ats",label:"ATS performance"},
  {id:"account",label:"Account access"}, {id:"general",label:"General support"},
];
export const HELP_CONTEXT: Record<string,HelpCategory> = {
  "/client/onboarding":"onboarding", "/client/regional-intake":"regional",
  "/client/documents":"documents", "/client/ats":"ats",
  "/client/career-profile":"onboarding", "/client/account":"account",
  "/admin/onboarding":"onboarding", "/admin/templates":"documents",
  "/admin/clients":"general",
};
export type HelpArticle = {
  id:string; title:string; summary:string; body:string; category:HelpCategory;
  audience:HelpAudience; keywords:string[]; status:"draft"|"published"|"archived";
  revision:number; updated_at:string; published_at:string|null;
};
const normalize = (value:string) => value.normalize("NFKC").toLocaleLowerCase("en")
  .replace(/[^\p{L}\p{N}]+/gu," ").trim().replace(/\s+/gu," ");
export function validateHelpInput(input:unknown): {
  title:string;summary:string;body:string;category:HelpCategory;
  audience:HelpAudience;keywords:string[];
} {
  if (!input || typeof input !== "object" || Array.isArray(input)) throw new Error("Invalid article");
  const data = input as Record<string,unknown>;
  const clean = (key:string,limit:number,min:number) => {
    const val=data[key];
    if(typeof val!=="string" || val.trim().length<min || val.length>limit ||
      /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/u.test(val)) throw new Error("Invalid "+key);
    return val.trim();
  };
  const title=clean("title",140,5);
  const summary=clean("summary",300,10);
  const body=clean("body",10000,15);
  if (!HELP_CATEGORIES.some(item=>item.id===data.category)) throw new Error("Invalid category");
  if (!["client","admin","both"].includes(String(data.audience))) throw new Error("Invalid audience");
  const raw=typeof data.keywords==="string" ? data.keywords.split(",") : data.keywords;
  if(!Array.isArray(raw)||raw.length>20||raw.some(x=>typeof x!=="string"||x.length>60||
    /[\u0000-\u001f\u007f]/u.test(x))) throw new Error("Invalid keywords");
  const keywords=[...new Set((raw as string[]).map(x=>normalize(x)).filter(Boolean))];
  if(keywords.length>20)throw new Error("Too many keywords");
  return {title,summary,body,category:data.category as HelpCategory,
    audience:data.audience as HelpAudience,keywords};
}
export function searchHelpArticles(
  articles:readonly HelpArticle[],query:string,topic?:HelpCategory,role: "client"|"admin"="client",
):HelpArticle[] {
  const words=normalize(query).split(" ").filter(x=>x.length>1).slice(0,12);
  const phrase=normalize(query).slice(0,120);
  return articles.filter(x=>x.status==="published" &&
    (x.audience==="both"||x.audience===role))
  .map(article=>{
    const title=normalize(article.title),summary=normalize(article.summary),
      body=normalize(article.body),keywords=normalize(article.keywords.join(" "));
    let score=topic && article.category===topic?6:0;
    if(phrase){if(title.includes(phrase))score+=30;
      if(keywords.includes(phrase))score+=20;
      if(summary.includes(phrase))score+=10;
      for(const word of words){
        if(title.includes(word))score+=8;
        if(keywords.includes(word))score+=7;
        if(summary.includes(word))score+=4;
        if(body.includes(word))score+=1;
      }
    }
    return {article,score};
  }).filter(x=>!phrase || x.score>(topic&&x.article.category===topic?6:0))
    .sort((a,b)=>b.score-a.score || a.article.title.localeCompare(b.article.title))
    .map(x=>x.article);
}
export function helpContextFromPath(path:string):HelpCategory|undefined {
  const match=Object.entries(HELP_CONTEXT).filter(([route])=>path===route||path.startsWith(route+"/"))
    .sort(([a],[b])=>b.length-a.length)[0];
  return match?.[1];
}
