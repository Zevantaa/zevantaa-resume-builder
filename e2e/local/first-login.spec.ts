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
    const authStatuses: number[] = [];
    const browserErrors: string[] = [];
    page.on("response", response => {
      if (response.url().includes("/auth/v1/token")) authStatuses.push(response.status());
    });
    page.on("pageerror", error => { browserErrors.push(error.name); });
    console.log("Local E2E: opening login");
    await page.goto(APP+"/login?portal=client",{waitUntil:"domcontentloaded",timeout:30000});
    console.log("Local E2E: login document loaded");
    try{
      console.log("Local E2E: locating email control");
      await page.locator('input[name="email"]').fill(fixture.email,{timeout:15000});
      console.log("Local E2E: locating password control");
      await page.locator('input[name="password"]').fill(fixture.temporary,{timeout:15000});
      console.log("Local E2E: submitting login");
      await page.locator('button[type="submit"]').click({timeout:15000});
      console.log("Local E2E: login submitted");
    }catch{throw Error("Synthetic local login form interaction failed");}
    console.log("Local E2E: checking temporary-password redirect");
    try {
    await expect(page).toHaveURL(/\/change-password/,{timeout:30000});
    } catch {
      const errors=await page.locator('.auth-form [role="alert"], .auth-form [role="status"]').allTextContents();
      const safe=errors.map(value=>value.replaceAll(fixture.email,"[fixture-email]").replaceAll(fixture.temporary,"[redacted]").replaceAll(fixture.permanent,"[redacted]").slice(0,240));
      throw new Error("Local temporary-login redirect failed; pathname="+new URL(page.url()).pathname+"; token http statuses="+JSON.stringify(authStatuses)+"; page-error types="+JSON.stringify(browserErrors)+"; form feedback="+JSON.stringify(safe));
    }
    console.log("Local E2E: temporary-password redirect confirmed");
    const second=await context.newPage();
    console.log("Local E2E: checking second-tab password gate");
    await second.goto(APP+"/client/documents");
    await expect(second).toHaveURL(/\/change-password/,{timeout:15000});
    console.log("Local E2E: second-tab password gate confirmed");
    try{
      console.log("Local E2E: entering new password fields");
      await page.locator('input[name="password"]').fill(fixture.permanent,{timeout:15000});
      await page.locator('input[name="confirmation"]').fill(fixture.permanent,{timeout:15000});
      console.log("Local E2E: submitting password replacement");
      await page.getByRole("button",{name:"Replace temporary password"}).click({timeout:15000});
      console.log("Local E2E: password replacement submitted");
    }catch{throw Error("Local password-change form interaction failed");}
    console.log("Local E2E: checking password replacement continuity");
    // The server may revoke the old refresh token on a password update. Both
    // refresh-and-continue and explicitly signing in again are secure outcomes.
    const success=page.getByText("Password updated. Your client workspace is ready.");
    const failure=page.locator('.auth-form [role="alert"]');
    try {
      await expect(success).toBeVisible({timeout:15000});
    } catch {
      const messages=await failure.allTextContents();
      throw new Error("Local password replacement did not report success; feedback="+
        JSON.stringify(messages.map(value=>value.replaceAll(fixture.temporary,"[redacted]")
          .replaceAll(fixture.permanent,"[redacted]").slice(0,240))));
    }
    try {
      await expect(page).toHaveURL(new RegExp("/client/onboarding"),{timeout:10000});
    } catch {
      const reauthentication=page.getByText(/Your password changed, but the session could not refresh/);
      await expect(reauthentication).toBeVisible({timeout:5000});
      await page.getByRole("link",{name:"Sign in with your new password"}).click();
      await expect(page).toHaveURL(new RegExp("/login[?]portal=client"));
      await page.locator('input[name="email"]').fill(fixture.email);
      await page.locator('input[name="password"]').fill(fixture.permanent);
      await page.locator('button[type="submit"]').click();
      await expect(page).toHaveURL(new RegExp("/client/onboarding"),{timeout:15000});
    }
    console.log("Local E2E: password replacement confirmed");
    console.log("Local E2E: checking second-tab onboarding restriction");
    await second.goto(APP+"/client/ats");
    await expect(second).toHaveURL(new RegExp("/client/onboarding"),{timeout:15000});
    console.log("Local E2E: onboarding restriction confirmed");
    console.log("Local E2E: checking session reload");
    await page.reload();
    await expect(page.getByRole("heading",{name:"Your professional profile starts here"})).toBeVisible();
    const steps=page.getByRole("list",{name:"Getting started progress"});
    await expect(steps.locator("li")).toHaveCount(3);
    await expect(page.getByRole("heading",{name:"Upload your existing resume"})).toBeVisible();
    await expect(page.locator('input[name="resume"][type="file"]')).toBeVisible();
    await expect(page.getByRole("button",{name:"Upload & continue"})).toBeDisabled();
  }finally{await context.close().catch(()=>{});}
});
