import {expect,test} from "@playwright/test";
import {readFileSync} from "node:fs";
const APP="http://127.0.0.1:3000";
function credentials(){
  if(process.env.ZEVANTAA_LOCAL_E2E!=="1" ||
     process.env.DEPLOYMENT_ENV!=="local" ||
     process.env.NEXT_PUBLIC_SUPABASE_URL!=="http://127.0.0.1:54321" ||
     process.env.SUPABASE_ACCESS_TOKEN) throw Error("Local deferral test requires disposable Supabase");
  return Object.fromEntries(readFileSync("output/local-e2e-credentials.env","utf8")
    .trim().split("\n").map(line=>{const i=line.indexOf("=");return [line.slice(0,i),line.slice(i+1)];}));
}
test("regional group and full skip provide dashboard access but never claim document readiness",async({browser})=>{
  const user=credentials();
  expect(user.deferredEmail).toMatch(/^zevantaa-e2e-deferred-/u);
  const context=await browser.newContext();
  try{
    const page=await context.newPage();
    await page.goto(APP+"/login?portal=client");
    await page.locator('input[name="email"]').fill(user.deferredEmail);
    await page.locator('input[name="password"]').fill(user.deferredPassword);
    await page.locator('button[type="submit"]').click();
    await expect(page).toHaveURL(/\/client\/onboarding/u,{timeout:30000});
    await page.goto(APP+"/client/onboarding",{waitUntil:"domcontentloaded",timeout:30000});
    try {
      await expect(page.getByRole("heading",{name:"Just a few final preferences"}))
        .toBeVisible({timeout:60000});
    } catch {
      const headings=await page.locator("h1,h2").allTextContents();
      const statuses=await page.locator('[role="alert"],[role="status"]').allTextContents();
      const body=await page.locator("body").innerText();
      throw new Error("Regional fixture did not reach preferences; route="+
        new URL(page.url()).pathname+"; headings="+JSON.stringify(headings.slice(0,8))+
        "; feedback="+JSON.stringify(statuses.map(x=>x.slice(0,120)).slice(0,5))+
        "; page="+JSON.stringify(body.replaceAll(user.deferredEmail,"[fixture-email]").slice(0,360)));
    }
    await page.getByRole("button",{name:"Skip this group for now"}).first().click();
    await expect(page).toHaveURL(/\/client\/onboarding/u);
    await expect(page.getByRole("button",{name:"Mark for completion"})).toBeVisible();
    // A partially skipped intake remains incomplete: no navigational bypass.
    await page.goto(APP+"/client/documents");
    await expect(page).toHaveURL(/\/client\/onboarding/u);
    await page.getByRole("button",{name:"Skip regional details for now"}).click();
    await expect(page).toHaveURL(APP+"/client",{timeout:30000});
    await expect(page.getByRole("heading",{name:"Skipped for now — complete for better results"})).toBeVisible();
    await expect(page.getByText("Target job market",{exact:true})).toBeVisible();
    await expect(page.getByText("Target job title",{exact:true})).toBeVisible();
    await expect(page.getByRole("heading",{name:"Improve your job targeting"})).toBeVisible();
    // The workspace is available, but regional prerequisites cannot be fabricated.
    await page.goto(APP+"/client/documents");
    await expect(page).toHaveURL(APP+"/client/documents");
    await page.goto(APP+"/client/onboarding");
    await page.getByRole("button",{name:"Resume regional questions"}).click();
    await expect(page).toHaveURL(/\/client\/onboarding/u);
    // Clearing the individual skip also restores the regular onboarding gate.
    await page.getByRole("button",{name:"Mark for completion"}).click();
    await page.goto(APP+"/client");
    await expect(page).toHaveURL(/\/client\/onboarding/u);
  }finally{await context.close().catch(()=>{});}
});
