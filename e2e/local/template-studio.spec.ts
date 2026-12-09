import { test, expect } from "@playwright/test";
import { readFileSync } from "node:fs";

const APP = "http://127.0.0.1:3000";
function fixture() {
  if (process.env.ZEVANTAA_LOCAL_E2E !== "1" ||
    process.env.NEXT_PUBLIC_SUPABASE_URL !== "http://127.0.0.1:54321" ||
    process.env.DEPLOYMENT_ENV !== "local" || process.env.SUPABASE_ACCESS_TOKEN) {
    throw Error("Template Studio browser tests require disposable localhost-only Supabase");
  }
  return Object.fromEntries(readFileSync("output/local-e2e-credentials.env","utf8")
    .trim().split("\n").map(line=>{
      const pos=line.indexOf("=");return [line.slice(0,pos),line.slice(pos+1)];
    }));
}
test("isolated admin can preview, save, stage and roll back a Global ATS Studio version",async({browser})=>{
  const account=fixture();
  expect(account.adminEmail).toMatch(/^zevantaa-e2e-admin-local-/u);
  const context=await browser.newContext();
  try {
    const page=await context.newPage();
    await page.goto(APP+"/login?portal=admin");
    await page.locator('input[name="email"]').fill(account.adminEmail);
    await page.locator('input[name="password"]').fill(account.adminPassword);
    await page.locator('button[type="submit"]').click();
    await expect(page).toHaveURL(/\/admin(?:\/|$)/u,{timeout:30000});
    await page.goto(APP+"/admin/templates");
    await expect(page.getByRole("heading",{name:"Template Studio",exact:true})).toBeVisible();
    await page.locator('a[href*="format=global-ats-resume"]').click();
    await expect(page.getByRole("heading",{name:"Customize your design"})).toBeVisible();
    await page.getByRole("button",{name:"Preview sample PDF"}).click();
    try {
      await expect(page.getByText(/Fictional PDF preview validated/)).toBeVisible({timeout:30000});
    } catch {
      const feedback=await page.locator('[role="alert"],[role="status"]').allTextContents();
      const buttonText=await page.getByRole("button",{name:/Preview sample PDF|Validating fictional PDF/}).allTextContents();
      throw new Error("Fictional Studio preview did not validate. Sanitized UI feedback="+
        JSON.stringify(feedback.map(value=>value.slice(0,240)))+
        " button labels="+JSON.stringify(buttonText));
    }
    await page.getByRole("button",{name:"Save template draft"}).click();
    await expect(page.getByText(/Immutable design draft saved/)).toBeVisible({timeout:30000});
    await page.reload();
    await page.getByText("Publish or restore a saved design",{exact:true}).click();
    await expect(page.getByRole("heading",{name:"Global ATS template selection and rollback"})).toBeVisible();
    await page.getByRole("button",{name:"Select validated version",exact:true}).first().click();
    await expect(page.getByRole("button",{name:"Selected version"})).toBeVisible({timeout:30000});
    await page.getByRole("button",{name:"Restore built-in Global ATS template"}).click();
    await expect(page.getByRole("button",{name:"Select validated version"})).toBeVisible({timeout:30000});
    await expect(page.getByText(/Built-in renderer enforced/)).toBeVisible();
    // Complete second-family workflow without switching to advanced JSON.
    await page.locator("#studio-visual-family").selectOption("gcc-resume");
    await page.locator("#studio-visual-title").fill("GCC Regional QA Template");
    await page.getByRole("button",{name:"Preview sample PDF"}).click();
    await expect(page.getByText(/Fictional PDF preview validated/)).toBeVisible({timeout:30000});
    await page.getByRole("button",{name:"Save template draft"}).click();
    await expect(page.getByText(/Immutable design draft saved/)).toBeVisible({timeout:30000});
    await page.reload();
    await page.getByText("Publish or restore a saved design",{exact:true}).click();
    const regional=page.locator('section[aria-labelledby="studio-family-heading"] article')
      .filter({has:page.getByRole("heading",{name:"GCC / Middle East Resume"})});
    await expect(regional).toBeVisible();
    const stageResponse=page.waitForResponse(response =>
      response.request().method()==="POST" &&
      new URL(response.url()).pathname==="/admin/templates",{timeout:30000});
    await regional.getByRole("button",{name:"Select validated version"}).click();
    const stageResult=await stageResponse;
    const responseText=await stageResult.text();
    const reason=responseText.indexOf("Isolated Studio staging QA");
    if(reason!==-1){
      throw new Error("Isolated GCC template activation rejected: "+
        responseText.slice(reason,reason+220).replace(/(?:[a-z0-9_+.-]+)@(?:[a-z0-9.-]+)/giu,"[fixture-email]"));
    }
    await page.reload();
    await page.getByText("Publish or restore a saved design",{exact:true}).click();
    const selectedRegion=page.locator('section[aria-labelledby="studio-family-heading"] article')
      .filter({has:page.getByRole("heading",{name:"GCC / Middle East Resume"})});
    await expect(selectedRegion.getByRole("button",{name:"Selected"})).toBeVisible({timeout:30000});
    const restoreResponse=page.waitForResponse(response =>
      response.request().method()==="POST" &&
      new URL(response.url()).pathname==="/admin/templates",{timeout:30000});
    await selectedRegion.getByRole("button",{name:"Restore built-in template"}).click();
    await restoreResponse;
    await page.reload();
    await page.getByText("Publish or restore a saved design",{exact:true}).click();
    await expect(page.locator('section[aria-labelledby="studio-family-heading"] article')
      .filter({has:page.getByRole("heading",{name:"GCC / Middle East Resume"})})
      .getByRole("button",{name:"Select validated version"})).toBeVisible({timeout:30000});

  } finally { await context.close().catch(()=>{}); }
});
