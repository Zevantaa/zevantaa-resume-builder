import { expect, test } from "@playwright/test";
import { readFileSync } from "node:fs";

const APP = "http://127.0.0.1:3000";
function credentials(): Record<string,string> {
  if (process.env.ZEVANTAA_LOCAL_E2E !== "1" ||
      process.env.NEXT_PUBLIC_SUPABASE_URL !== "http://127.0.0.1:54321" ||
      process.env.DEPLOYMENT_ENV !== "local" ||
      process.env.SUPABASE_ACCESS_TOKEN) throw Error("Not an isolated local Supabase test");
  return Object.fromEntries(readFileSync("output/local-e2e-credentials.env","utf8")
    .trim().split("\n").map(line=>{const pos=line.indexOf("=");return [line.slice(0,pos),line.slice(pos+1)];}));
}

test("real local Auth: temporary-password first login cannot bypass onboarding in second tab",async({browser})=>{
  const fixture=credentials();
  expect(fixture.email).toMatch(/^zevantaa-e2e-local-/);
  const context=await browser.newContext();
  try{
    const page=await context.newPage();
    await page.goto(APP+"/login?portal=client");
    try{
      await page.getByLabel("Email address",{exact:true}).fill(fixture.email);
      await page.getByLabel("Password",{exact:true}).fill(fixture.temporary);
      await page.locator('button[type="submit"]').click();
    }catch{throw Error("Synthetic local login form interaction failed");}
    await expect(page).toHaveURL(/\/change-password/,{timeout:30000});
    const second=await context.newPage();
    await second.goto(APP+"/client/documents");
    await expect(second).toHaveURL(/\/change-password/);
    try{
      await page.getByLabel("New private password",{exact:true}).fill(fixture.permanent);
      await page.getByLabel("Confirm new password",{exact:true}).fill(fixture.permanent);
      await page.getByRole("button",{name:"Replace temporary password"}).click();
    }catch{throw Error("Local password-change form interaction failed");}
    await expect(page).toHaveURL(/\/client\/onboarding/,{timeout:30000});
    await second.goto(APP+"/client/ats");
    await expect(second).toHaveURL(/\/client\/onboarding/);
    await page.reload();
    await expect(page.getByRole("heading",{name:"Build your verified career profile"})).toBeVisible();
  }finally{await context.close();}
});
