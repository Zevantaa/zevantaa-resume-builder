import { expect, test } from "@playwright/test";
import { readFileSync } from "node:fs";
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";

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
    await page.goto(target+"/global-ats");
    await expect(page.getByRole("heading",{name:/Global ATS Resume for/})).toBeVisible();
    const waitDownload=page.waitForEvent("download",{timeout:20000}).catch(()=>null);
    await page.getByRole("button",{name:"Generate Global ATS PDF"}).click();
    const download=await waitDownload;
    if (!download) {
      const feedback=await page.locator('[role="alert"],[role="status"]').allTextContents();
      throw new Error("Fictional PDF UI produced no download; feedback="+
        JSON.stringify(feedback.map(value=>value.slice(0,220))));
    }
    const localPath=await download.path();
    expect(localPath).toBeTruthy();
    const bytes=readFileSync(localPath!);
    expect(bytes.length).toBeGreaterThan(1000);
    expect(bytes.subarray(0,5).toString("ascii")).toBe("%PDF-");
    const task=getDocument({data:new Uint8Array(bytes),isEvalSupported:false,disableFontFace:true});
    try{
      const pdf=await task.promise;
      const texts:string[]=[];
      for(let i=1;i<=pdf.numPages;i++){
        const content=await (await pdf.getPage(i)).getTextContent();
        texts.push(content.items.flatMap(item=>"str" in item?[item.str]:[]).join(" "));
      }
      const text=texts.join(" ");
      expect(text).toMatch(/2023\s*[-–—]\s*Present/);
      expect(text).not.toMatch(/Jan(?:uary)?\s+2023/i);
    }finally{await task.destroy();}
    await expect(page.getByText(/securely stored as a new document version/)).toBeVisible();
    await page.goto(target+"/documents");
    const link=page.locator('a[href^="/admin/clients/"][href*="/documents/"][href$="/download"]').first();
    try {
      await expect(link).toBeVisible({timeout:5000});
    } catch {
      const headings=await page.locator("h1,h2").allTextContents();
      const summaries=await page.locator('.admin-stored-document-list li, [role="alert"], .dashboard-workspace-panel').allTextContents();
      throw new Error("Fictional stored-PDF listing missing; page="+new URL(page.url()).pathname+
        "; headings="+JSON.stringify(headings.map(x=>x.slice(0,100)))+
        "; panels="+JSON.stringify(summaries.map(x=>x.slice(0,200)).slice(0,5)));
    }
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

    // A separately authenticated client may preview only their own current,
    // verified output. No unauthenticated inline byte access is introduced.
    const clientContext=await browser.newContext();
    try {
      const client=await clientContext.newPage();
      await client.goto(APP+"/login?portal=client");
      await client.locator('input[name="email"]').fill(user.deliveryEmail);
      await client.locator('input[name="password"]').fill(user.deliveryPassword);
      await client.locator('button[type="submit"]').click();
      await expect(client).toHaveURL(APP+"/client",{timeout:30000});
      const docId=documentUrl!.split("/").at(-2);
      expect(docId).toMatch(/^[a-f0-9-]{36}$/);
      const preview=await client.request.get(
        APP+"/client/documents/"+docId+"/download?preview=1");
      expect(preview.status()).toBe(200);
      expect(preview.headers()["content-disposition"]).toMatch(/^inline;/);
      expect(preview.headers()["cache-control"]).toMatch(/no-store/);
      expect((await preview.body()).equals(bytes)).toBe(true);
      const privateInline=await request.get(
        APP+"/client/documents/"+docId+"/download?preview=1",{maxRedirects:0});
      expect(privateInline.status()).not.toBe(200);
    } finally { await clientContext.close().catch(()=>{}); }
  }finally{await context.close().catch(()=>{});}
});
