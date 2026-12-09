import {expect,test} from "@playwright/test";
import {readFileSync} from "node:fs";
import {createHash} from "node:crypto";
const APP="http://127.0.0.1:3000";
function credentials(){
 if(process.env.ZEVANTAA_LOCAL_E2E!=="1"||process.env.DEPLOYMENT_ENV!=="local"||process.env.NEXT_PUBLIC_SUPABASE_URL!=="http://127.0.0.1:54321"||process.env.SUPABASE_ACCESS_TOKEN)throw Error("Requires isolated localhost fixture");
 return Object.fromEntries(readFileSync("output/local-e2e-credentials.env","utf8").trim().split("\n").map(line=>{const i=line.indexOf("=");return [line.slice(0,i),line.slice(i+1)];}));
}
test("image-only source remains private, cannot be automatically confirmed, and supports verified manual recovery",async({browser,request})=>{
 const f=credentials(),context=await browser.newContext();
 expect(f.scanEmail).toMatch(/^zevantaa-e2e-scan-/u);
 const url=APP+"/client/source-resume/download?source="+encodeURIComponent(f.scanSourceId);
 try{
  const anonymous=await request.get(url,{maxRedirects:0});
  expect(anonymous.headers()["content-type"]??"").not.toContain("application/octet-stream");
  expect(anonymous.status()).not.toBe(200);
  const page=await context.newPage();
  await page.goto(APP+"/login?portal=client");
  await page.locator('input[name="email"]').fill(f.scanEmail);
  await page.locator('input[name="password"]').fill(f.scanPassword);
  await page.locator('button[type="submit"]').click();
  await expect(page).toHaveURL(/\/client\/onboarding/u,{timeout:30000});
  await page.goto(APP+"/client/onboarding",{waitUntil:"domcontentloaded"});
  try { await expect(page.getByRole("heading",{name:"Let's check your career details"})).toBeVisible({timeout:30000}); } catch { throw Error("Scan review route: "+new URL(page.url()).pathname+"; headings="+JSON.stringify(await page.locator("h1,h2,h3").allTextContents())+"; status="+JSON.stringify((await page.locator("[role=alert],[role=status]").allTextContents()).slice(0,4))); }
  await expect(page.getByText(/insufficient readable text/)).toBeVisible();
  const downloadLink=page.getByRole("link",{name:"Download original resume"});
  await expect(downloadLink).toHaveAttribute("href",new URL(url).pathname+new URL(url).search);
  const original=await page.request.get(url);
  expect(original.status()).toBe(200);
  expect(original.headers()["content-disposition"]).toMatch(/^attachment;/);
  expect(original.headers()["cache-control"]).toMatch(/no-store/);
  expect(createHash("sha256").update(await original.body()).digest("hex")).toBe(f.scanSha256);
  const forbidden=await page.request.get(APP+"/client/source-resume/download?source="+f.deferredSourceId);
  expect(forbidden.status()).toBe(404);
  await page.getByLabel("I reviewed my saved career profile and confirm its employment, education, or project facts are complete and accurate.").check();
  await page.getByRole("button",{name:"Confirm saved career profile"}).click();
  await expect(page.getByText(/saved profile is not ready/)).toBeVisible();
  await page.locator(".smart-onboarding-edit-details > summary").click();
  await page.getByRole("navigation",{name:"Career editor sections"}).getByRole("button",{name:/Work Experience/}).click();
  await page.getByRole("button",{name:"Add work experience entry"}).click();
  await page.getByLabel("Job title",{exact:true}).fill("Fictional Analyst");
  await page.getByLabel("Employer",{exact:true}).fill("Fictional Company");
  await page.getByLabel("Start date (YYYY or YYYY-MM, optional)").fill("2020");
  await page.getByLabel("End date (YYYY or YYYY-MM)").fill("2024");
  await page.getByRole("button",{name:"Save changes"}).click();
  // The successful save refreshes the server component and remounts the editor
  // under a new career revision, so the ephemeral Saved message is not a durable signal.
  const experienceCard=page.locator(".smart-onboarding-review-card").filter({has:page.getByText("Positions and employers",{exact:true})});
  try { await expect(experienceCard.getByText("1 saved",{exact:true})).toBeVisible({timeout:20000}); }
  catch { throw Error("Career record did not persist; feedback="+JSON.stringify((await page.locator("[role=alert],[role=status]").allTextContents()).slice(0,8))+"; card="+JSON.stringify(await experienceCard.allTextContents())); }
  // Reload and inspect the actual saved field values before confirmation.
  await page.reload();
  await expect(page.getByRole("heading",{name:"Let's check your career details"})).toBeVisible();
  await expect(experienceCard.getByText("1 saved",{exact:true})).toBeVisible();
  await page.locator(".smart-onboarding-edit-details > summary").click();
  await page.getByRole("navigation",{name:"Career editor sections"}).getByRole("button",{name:/Work Experience/}).click();
  await expect(page.getByLabel("Job title",{exact:true})).toHaveValue("Fictional Analyst");
  await expect(page.getByLabel("Employer",{exact:true})).toHaveValue("Fictional Company");
  await expect(page.getByLabel("Start date (YYYY or YYYY-MM, optional)")).toHaveValue("2020");
  await expect(page.getByLabel("End date (YYYY or YYYY-MM)")).toHaveValue("2024");
  await page.getByLabel("I reviewed my saved career profile and confirm its employment, education, or project facts are complete and accurate.").check();
  await page.getByRole("button",{name:"Confirm saved career profile"}).click();
  await expect(page.getByRole("heading",{name:"Just a few final preferences"})).toBeVisible({timeout:30000});
  await page.locator("#global-market").selectOption("india");
  await page.locator("#target-title").fill("Analyst");
  await page.getByRole("button",{name:"Confirm & prepare documents",exact:true}).click();
  try{await expect(page).toHaveURL(/\/client$/u,{timeout:30000});}catch{throw Error("Regional preparation did not navigate; headings="+JSON.stringify(await page.locator("h1,h2").allTextContents())+"; feedback="+JSON.stringify((await page.locator("[role=alert],[role=status]").allTextContents()).slice(0,5)));}
 }finally{await context.close().catch(()=>{});}
});
