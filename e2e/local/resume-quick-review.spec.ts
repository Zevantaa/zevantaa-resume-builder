import {expect,test} from "@playwright/test";
import {readFileSync} from "node:fs";
import {createClient} from "@supabase/supabase-js";

test("prepared career facts are included without individual confirmation and exclusions persist",async({browser})=>{
 if(process.env.ZEVANTAA_LOCAL_E2E!=="1"||process.env.DEPLOYMENT_ENV!=="local"||process.env.NEXT_PUBLIC_SUPABASE_URL!=="http://127.0.0.1:54321"||process.env.SUPABASE_ACCESS_TOKEN)throw Error("Requires isolated local fixture");
 const f=Object.fromEntries(readFileSync("output/local-e2e-credentials.env","utf8").trim().split("\n").map(line=>{const i=line.indexOf("=");return [line.slice(0,i),line.slice(i+1)];}));
 const settings=Object.fromEntries(readFileSync("output/supabase-local-status.env","utf8").split(/\r?\n/).map(line=>line.match(/^([A-Z_]+)=(.*)$/u)).filter(Boolean).map(m=>[m![1],m![2].replace(/^["']|["']$/gu,"")]));
 const db=createClient("http://127.0.0.1:54321",settings.SERVICE_ROLE_KEY,{auth:{persistSession:false,autoRefreshToken:false}});
 expect(f.quickEmail).toMatch(/^zevantaa-e2e-quick-/u);
 const context=await browser.newContext();
 try{
  const page=await context.newPage();
  await page.goto("http://127.0.0.1:3000/login?portal=client");
  await page.locator('input[name="email"]').fill(f.quickEmail);
  await page.locator('input[name="password"]').fill(f.quickPassword);
  await page.locator('button[type="submit"]').click();
  await expect(page).toHaveURL(/\/client\/onboarding/u,{timeout:30000});
  await page.goto("http://127.0.0.1:3000/client/onboarding");
  await expect(page.getByText("4 included",{exact:true})).toBeVisible();
  await expect(page.getByRole("button",{name:"Exclude Financial Reporting",exact:true})).toBeVisible();
  await page.getByRole("button",{name:"Exclude SQL",exact:true}).click();
  await expect(page.getByText("3 included",{exact:true})).toBeVisible();
  await page.getByRole("button",{name:"Confirm & prepare documents",exact:true}).click();
  await expect.poll(async()=>{const r=await db.rpc("client_generation_confirmed",{p_profile_id:f.quickProfileId});expect(r.error).toBeNull();return r.data;},{timeout:20000,message:"The included review must confirm the exact generation revision"}).toBe(true);
  try{await expect(page).toHaveURL(/\/client$/u,{timeout:15000});}catch{throw Error("Prepared review did not navigate; headings="+JSON.stringify(await page.locator("h1,h2").allTextContents())+"; feedback="+JSON.stringify((await page.locator("[role=alert],[role=status]").allTextContents()).slice(0,5)));}

  const [jobs,skills]=await Promise.all([db.from("profile_work_experiences").select("job_title,start_date,end_date").eq("candidate_profile_id",f.quickProfileId).is("archived_at",null),db.from("profile_skills").select("name").eq("candidate_profile_id",f.quickProfileId).is("archived_at",null)]);
  expect(jobs.error).toBeNull();expect(skills.error).toBeNull();
  expect(jobs.data).toEqual([{job_title:"Analyst",start_date:"2020",end_date:"2024"}]);
  expect(skills.data?.map(s=>s.name).sort()).toEqual(["Data Analysis","Financial Reporting"]);
 }finally{await context.close();}
});
