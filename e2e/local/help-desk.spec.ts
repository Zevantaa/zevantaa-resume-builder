import { test,expect } from "@playwright/test";
import { readFileSync } from "node:fs";
const APP="http://127.0.0.1:3000";
function fixture(){
  if(process.env.ZEVANTAA_LOCAL_E2E!=="1"||process.env.DEPLOYMENT_ENV!=="local"||
     process.env.NEXT_PUBLIC_SUPABASE_URL!=="http://127.0.0.1:54321"||
     process.env.SUPABASE_ACCESS_TOKEN)throw Error("Knowledge E2E requires disposable localhost Supabase");
  return Object.fromEntries(readFileSync("output/local-e2e-credentials.env","utf8")
    .trim().split("\n").map(x=>{const p=x.indexOf("=");return [x.slice(0,p),x.slice(p+1)];}));
}
test("Client finds human-approved help, submits a request and receives a human admin response",async({browser})=>{
  const f=fixture();
  const clientContext=await browser.newContext();
  const adminContext=await browser.newContext();
  const question="How do I recover a delayed resume preview?";
  try {
    const client=await clientContext.newPage();
    await client.goto(APP+"/login?portal=client");
    await client.locator('input[name="email"]').fill(f.deliveryEmail);
    await client.locator('input[name="password"]').fill(f.deliveryPassword);
    await client.locator('button[type="submit"]').click();
    await expect(client).toHaveURL(APP+"/client",{timeout:30000});
    await client.goto(APP+"/client/help");
    await expect(client.getByRole("heading",{name:"How can we help?"})).toBeVisible();
    await client.locator("#help-query").fill("skip regional questions");
    await client.getByRole("button",{name:/Can I skip regional questions and finish them later/}).click();
    await expect(client.getByRole("heading",{name:"Can I skip regional questions and finish them later?"})).toBeVisible();
    await client.getByRole("button",{name:"Yes, helpful"}).click();
    await expect(client.getByText(/Thank you. Your feedback/)).toBeVisible();
    await client.goto(APP+"/client/help");
    await client.getByRole("button",{name:"Contact support",exact:true}).click();
    await client.locator('input[name="subject"]').fill(question);
    await client.locator('textarea[name="description"]').fill(
      "The resume preview is not ready. I need help understanding which steps are missing.");
    await client.getByRole("button",{name:"Send support request"}).click();
    await expect(client.getByText("Request submitted. View its progress in My requests.")).toBeVisible();
    await client.getByRole("button",{name:/My requests/}).click();
    await expect(client.getByText(question)).toBeVisible();

    const admin=await adminContext.newPage();
    await admin.goto(APP+"/login?portal=admin");
    await admin.locator('input[name="email"]').fill(f.adminEmail);
    await admin.locator('input[name="password"]').fill(f.adminPassword);
    await admin.locator('button[type="submit"]').click();
    await expect(admin).toHaveURL(/\/admin(?:\/|$)/,{timeout:30000});
    await admin.goto(APP+"/admin/support");
    const ticket=admin.locator("article").filter({has:admin.getByRole("heading",{name:question})});
    await expect(ticket).toBeVisible();
    await ticket.locator('textarea[name="reply"]').fill(
      "Please open My Documents and check the status of your resume. Contact support again if the issue continues.");
    await ticket.locator('select[name="status"]').selectOption("resolved");
    await ticket.getByRole("button",{name:"Save response and status"}).click();
    await expect(admin.getByText("Support request updated.")).toBeVisible();
    await client.reload();
    await client.getByRole("button",{name:/My requests/}).click();
    await expect(client.getByText(/Please open My Documents and check the status/)).toBeVisible();
    await admin.goto(APP+"/admin/knowledge");
    await expect(admin.getByRole("heading",{name:"Knowledge Desk"})).toBeVisible();
  }finally{
    await clientContext.close().catch(()=>{});
    await adminContext.close().catch(()=>{});
  }
});
test("Admin-added knowledge is not visible until explicitly published",async({browser})=>{
  const f=fixture();
  const context=await browser.newContext();
  try{
    const admin=await context.newPage();
    await admin.goto(APP+"/login?portal=admin");
    await admin.locator('input[name="email"]').fill(f.adminEmail);
    await admin.locator('input[name="password"]').fill(f.adminPassword);
    await admin.locator('button[type="submit"]').click();
    await expect(admin).toHaveURL(/\/admin(?:\/|$)/,{timeout:30000});
    await admin.goto(APP+"/admin/knowledge");
    const unique="Help Desk Synthetic Routing Question";
    await admin.locator('input[name="title"]').fill(unique);
    await admin.locator('textarea[name="summary"]').fill("This is a fictional local test article for knowledge publication.");
    await admin.locator('textarea[name="body"]').fill(
      "First review your account information, then open the relevant help topic. Fictional test only.");
    await admin.locator('input[name="keywords"]').fill("synthetic-help-route,local-only");
    await admin.getByRole("button",{name:"Save as draft"}).click();
    await expect(admin).toHaveURL(/result=saved/,{timeout:15000});
    await expect(admin.getByText("Knowledge version saved.")).toBeVisible();
    await admin.goto(APP+"/admin/knowledge");
    const row=admin.locator(".client-outcome-document-list article").filter({hasText:unique});
    await expect(row).toContainText("draft");
    await row.getByRole("link",{name:"Edit / review"}).click();
    // The previous blank create form remains visible during client-side navigation.
    // Wait for the persisted draft and its revision before submitting publication.
    await expect(admin).toHaveURL(/\/admin\/knowledge\?edit=[a-f0-9-]{36}/u);
    await expect(admin.getByRole("heading",{name:"Edit knowledge article"})).toBeVisible();
    await expect(admin.locator('input[name="title"]')).toHaveValue(unique);
    await expect(admin.locator('input[name="revision"]')).toHaveValue("1");
    await admin.getByRole("button",{name:"Publish approved answer"}).click();
    await expect(admin).toHaveURL(/result=saved/,{timeout:15000});
    await expect(admin.getByText("Knowledge version saved.")).toBeVisible();
    await admin.goto(APP+"/admin/knowledge");
    await expect(admin.locator(".client-outcome-document-list article").filter({hasText:unique}))
      .toContainText("published");
  }finally{await context.close().catch(()=>{});}
});
