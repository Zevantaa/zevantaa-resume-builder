import { test, expect, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
const APP = "http://127.0.0.1:3000";
function localCredentials() {
  if (process.env.ZEVANTAA_LOCAL_E2E !== "1" ||
      process.env.DEPLOYMENT_ENV !== "local" ||
      process.env.NEXT_PUBLIC_SUPABASE_URL !== "http://127.0.0.1:54321" ||
      process.env.SUPABASE_ACCESS_TOKEN) {
    throw Error("Performance baseline requires isolated localhost-only Supabase.");
  }
  return Object.fromEntries(readFileSync("output/local-e2e-credentials.env", "utf8")
    .trim().split("\n").map(line => {
      const index=line.indexOf("="); return [line.slice(0,index),line.slice(index+1)];
    }));
}
async function signIn(page: Page, email: string, password: string, portal: "client" | "admin") {
  await page.goto(APP+"/login?portal="+portal,{waitUntil:"domcontentloaded"});
  await page.locator('input[name="email"]').fill(email);
  await page.locator('input[name="password"]').fill(password);
  await page.locator('button[type="submit"]').click();
  await expect(page).toHaveURL(new RegExp("/"+portal+"(?:/|$)"),{timeout:30000});
}
test("record isolated client page-navigation baseline without private data",async({browser})=>{
  const f=localCredentials();
  const context=await browser.newContext();
  try {
    const page=await context.newPage();
    await signIn(page,f.deliveryEmail,f.deliveryPassword,"client");
    for(const path of ["/client","/client/documents","/client/ats","/client/help"]){
      const started=Date.now();
      const response=await page.goto(APP+path,{waitUntil:"domcontentloaded",timeout:30000});
      expect(response?.ok()).toBe(true);
      await expect(page.locator("h1").first()).toBeVisible({timeout:30000});
      const elapsed=Date.now()-started;
      if (path==="/client") {
        await expect(page.locator("#outcome-package-heading")).toBeVisible({timeout:30000});
      }
      const useful=Date.now()-started;
      const navigation=await page.evaluate(()=>{
        const entry=performance.getEntriesByType("navigation")[0];
        if(!(entry instanceof PerformanceNavigationTiming)) return null;
        return {ttfbMs:Math.round(entry.responseStart),domInteractiveMs:Math.round(entry.domInteractive)};
      });
      console.log("LOCAL_PERF "+JSON.stringify({
        route:path,elapsedToHeadingMs:elapsed,elapsedToUsefulMs:useful, ...navigation,
      }));
    }
  }finally{await context.close().catch(()=>{});}
});
test("record isolated admin client directory navigation baseline",async({browser})=>{
  const f=localCredentials();
  const context=await browser.newContext();
  try {
    const page=await context.newPage();
    await signIn(page,f.adminEmail,f.adminPassword,"admin");
    for(const path of ["/admin","/admin/clients","/admin/knowledge"]){
      const started=Date.now();
      const response=await page.goto(APP+path,{waitUntil:"domcontentloaded",timeout:30000});
      expect(response?.ok()).toBe(true);
      await expect(page.locator("h1").first()).toBeVisible({timeout:30000});
      const elapsed=Date.now()-started;
      if(path==="/admin") {
        await expect(page.getByRole("heading",{name:"Client snapshot"})).toBeVisible({timeout:30000});
      } else if(path==="/admin/clients") {
        await expect(page.locator("#admin-directory-heading")).toBeVisible({timeout:30000});
      }
      const useful=Date.now()-started;
      const nav=await page.evaluate(()=>{
        const e=performance.getEntriesByType("navigation")[0];
        return e && e instanceof PerformanceNavigationTiming
          ? {ttfbMs:Math.round(e.responseStart),domInteractiveMs:Math.round(e.domInteractive)} : null;
      });
      console.log("LOCAL_PERF "+JSON.stringify({route:path,elapsedToHeadingMs:elapsed,elapsedToUsefulMs:useful,...nav}));
    }
  }finally{await context.close().catch(()=>{});}
});

test("mobile viewport keeps core client routes usable without page-level horizontal overflow",async({browser})=>{
  const f=localCredentials();
  const context=await browser.newContext({
    viewport:{width:390,height:844},deviceScaleFactor:1,isMobile:true,
  });
  try{
    const page=await context.newPage();
    await signIn(page,f.deliveryEmail,f.deliveryPassword,"client");
    for(const path of ["/client","/client/documents","/client/career-profile","/client/career-profile?edit=workExperience","/client/help"]){
      const started=Date.now();
      await page.goto(APP+path,{waitUntil:"domcontentloaded",timeout:30000});
      await expect(page.locator("h1").first()).toBeVisible({timeout:30000});
      if (path.includes("?edit=")) {
        await expect(page.locator("#career-edit-heading")).toBeVisible({timeout:30000});
      }
      const width=await page.evaluate(()=>({
        pageWidth:document.documentElement.scrollWidth,
        viewportWidth:document.documentElement.clientWidth,
      }));
      console.log("LOCAL_MOBILE_PERF "+JSON.stringify({
        route:path,elapsedToHeadingMs:Date.now()-started,...width,
      }));
      expect(width.pageWidth).toBeLessThanOrEqual(width.viewportWidth+4);
    }
  }finally{await context.close().catch(()=>{});}
});

test("admin mobile workspace stays within the viewport for directory, Studio and support",async({browser})=>{
  const f=localCredentials();
  const context=await browser.newContext({viewport:{width:390,height:844},
    deviceScaleFactor:1,isMobile:true});
  try{
    const page=await context.newPage();
    await signIn(page,f.adminEmail,f.adminPassword,"admin");
    for(const path of ["/admin","/admin/clients","/admin/templates","/admin/support"]){
      const started=Date.now();
      await page.goto(APP+path,{waitUntil:"domcontentloaded",timeout:30000});
      await expect(page.locator("h1").first()).toBeVisible({timeout:30000});
      if(path==="/admin") {
        await expect(page.getByRole("heading",{name:"Client snapshot"})).toBeVisible({timeout:30000});
      } else if(path==="/admin/clients") {
        await expect(page.locator("#admin-directory-heading")).toBeVisible({timeout:30000});
      }
      if(path==="/admin/templates") {
        await expect(page.getByRole("heading",{name:"Template Studio"})).toBeVisible({timeout:30000});
      }
      const size=await page.evaluate(()=>({
        pageWidth:document.documentElement.scrollWidth,
        viewportWidth:document.documentElement.clientWidth,
      }));
      console.log("LOCAL_MOBILE_ADMIN_PERF "+JSON.stringify({
        route:path,elapsedToUsefulMs:Date.now()-started,...size,
      }));
      expect(size.pageWidth).toBeLessThanOrEqual(size.viewportWidth+4);
    }
  }finally{await context.close().catch(()=>{});}
});
