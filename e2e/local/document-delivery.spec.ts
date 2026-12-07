import { expect, test } from "@playwright/test";
import { readFileSync } from "node:fs";

const APP="http://127.0.0.1:3000";
function fixture(){
  if(process.env.ZEVANTAA_LOCAL_E2E!=="1" ||
     process.env.DEPLOYMENT_ENV!=="local" ||
     process.env.NEXT_PUBLIC_SUPABASE_URL!=="http://127.0.0.1:54321" ||
     process.env.SUPABASE_ACCESS_TOKEN)
    throw Error("Refusing document E2E outside isolated localhost Supabase");
  return Object.fromEntries(readFileSync("output/local-e2e-credentials.env","utf8")
    .trim().split("\n").map(line=>{
      const index=line.indexOf("=");return [line.slice(0,index),line.slice(index+1)];
    }));
}
test("admin generates, publishes and privately retrieves fictional client Global ATS PDF",async({browser,request})=>{
  const user=fixture();
  expect(user.adminEmail).toMatch(/^zevantaa-e2e-admin-local-/);
  expect(user.deliveryUserId).toMatch(/^[a-f0-9-]{36}$/);
  const context=await browser.newContext();
  try{
    const page=await context.newPage();
    await page.goto(APP+"/login?portal=admin");
    await page.locator('input[name="email"]').fill(user.adminEmail);
    await page.locator('input[name="password"]').fill(user.adminPassword);
    await page.locator('button[type="submit"]').click();
    await expect(page).toHaveURL(/\/admin(?:\/|$)/,{timeout:30000});

    const target=APP+"/admin/clients/"+encodeURIComponent(user.deliveryUserId);
    const generated=await page.request.post(target+"/global-ats/download",{
      headers:{origin:APP},
      timeout:60000,
    });
    if(generated.status()!==200) {
      const detail=(await generated.text()).replaceAll(user.deliveryUserId,"[synthetic-client]")
        .replaceAll(user.adminEmail,"[synthetic-admin]").slice(0,220);
      throw new Error("Isolated fictional PDF request failed: status="+generated.status()+
        "; response="+detail);
    }
    expect(generated.headers()["content-type"]).toMatch(/application\/pdf/);
    const bytes=await generated.body();
    expect(bytes.length).toBeGreaterThan(1000);
    expect(bytes.subarray(0,5).toString("ascii")).toBe("%PDF-");
    expect(generated.headers()["cache-control"]).toMatch(/no-store/);

    await page.goto(target+"/documents");
    const link=page.locator('a[href^="/admin/clients/"][href*="/documents/"][href$="/download"]').first();
    await expect(link).toBeVisible({timeout:15000});
    const documentUrl=await link.getAttribute("href");
    expect(documentUrl).toMatch(/\/documents\/[a-f0-9-]{36}\/download$/);
    const retrieved=await page.request.get(APP+documentUrl,{timeout:30000});
    expect(retrieved.status()).toBe(200);
    expect(retrieved.headers()["content-type"]).toMatch(/application\/pdf/);
    const stored=await retrieved.body();
    expect(stored.equals(bytes)).toBe(true);
    expect(retrieved.headers()["cache-control"]).toMatch(/no-store/);

    // A browser without administrator credentials must never receive the PDF.
    const anonymous=await request.get(APP+documentUrl,{maxRedirects:0});
    expect(anonymous.headers()["content-type"]??"").not.toMatch(/application\/pdf/);
    expect(anonymous.status()).not.toBe(200);
  }finally{await context.close().catch(()=>{});}
});
