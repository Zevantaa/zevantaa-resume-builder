import { expect, test } from "@playwright/test";
import { readFileSync } from "node:fs";

const APP="http://127.0.0.1:3000";
function fixture() {
  if (process.env.ZEVANTAA_LOCAL_E2E!=="1" ||
      process.env.DEPLOYMENT_ENV!=="local" ||
      process.env.NEXT_PUBLIC_SUPABASE_URL!=="http://127.0.0.1:54321" ||
      process.env.SUPABASE_ACCESS_TOKEN)
    throw Error("Refusing workspace E2E outside disposable local Supabase");
  return Object.fromEntries(readFileSync("output/local-e2e-credentials.env","utf8")
    .trim().split("\n").map(line=>{
      const index=line.indexOf("=");return [line.slice(0,index),line.slice(index+1)];
    }));
}

test("confirmed fictional client sees five clear navigation sections, document tabs and career cards",async({browser})=>{
  const user=fixture();
  expect(user.deliveryEmail).toMatch(/^zevantaa-e2e-delivery-/);
  const context=await browser.newContext();
  try {
    const page=await context.newPage();
    await page.goto(APP+"/login?portal=client");
    await page.locator('input[name="email"]').fill(user.deliveryEmail);
    await page.locator('input[name="password"]').fill(user.deliveryPassword);
    await page.locator('button[type="submit"]').click();
    await expect(page).toHaveURL(APP+"/client",{timeout:30000});
    const nav=page.locator('nav[aria-label="Client navigation"]');
    try { await expect(nav.locator("a[href]")).toHaveCount(6,{timeout:8000}); }
    catch {
      const headings=await page.locator("h1,h2").allTextContents();
      const body=(await page.locator("body").innerText()).slice(0,300);
      throw new Error("Client navigation not available; path="+new URL(page.url()).pathname+
        "; headings="+JSON.stringify(headings.slice(0,6))+"; page summary="+body);
    }
    for(const name of ["Overview","My Documents","ATS Performance","Career Profile","Account & Support","Help Desk"])
      await expect(nav.getByRole("link",{name:new RegExp(name)})).toBeVisible();
    await expect(page.getByRole("heading",{name:"My Resumes & Cover Letters"})).toBeVisible();
    await expect(page.getByRole("heading",{name:"ATS Performance"})).toBeVisible();

    await page.goto(APP+"/client/documents");
    await expect(page.getByRole("heading",{name:"My Documents"})).toBeVisible();
    const tabs=page.getByRole("navigation",{name:"Document categories"});
    await expect(tabs.getByRole("link")).toHaveCount(3);
    await expect(tabs.getByRole("link",{name:"Resumes"})).toHaveAttribute("aria-current","page");
    await tabs.getByRole("link",{name:"Cover Letters"}).click();
    await expect(page).toHaveURL(/\/client\/documents\?tab=letters/);
    await expect(page.getByRole("heading",{name:"Your Cover Letters"})).toBeVisible();
    await tabs.getByRole("link",{name:"History"}).click();
    await expect(page.getByRole("heading",{name:"Previous document versions"})).toBeVisible();

    await page.goto(APP+"/client/career-profile");
    await expect(page.getByRole("heading",{name:"My Career Profile"})).toBeVisible();
    await expect(page.getByRole("heading",{name:"Your saved details"})).toBeVisible();
    await page.getByRole("article").filter({has:page.getByRole("heading",{name:"Work Experience"})})
      .getByRole("link",{name:"Edit"}).click();
    await expect(page).toHaveURL(/edit=workExperience/);
    await expect(page.locator("#career-edit-heading")).toHaveText("Work Experience");
    await expect(page.getByLabel("Start date (YYYY or YYYY-MM, optional)")).toHaveValue("2023");

    await page.goto(APP+"/client/ats");
    await expect(page.getByRole("heading",{name:"ATS Performance"})).toBeVisible();
    await page.goto(APP+"/client/account");
    await expect(page.getByRole("heading",{name:"Account & Support"})).toBeVisible();
    await expect(page.getByRole("heading",{name:"Account information"})).toBeVisible();
  }finally{await context.close().catch(()=>{});}
});
