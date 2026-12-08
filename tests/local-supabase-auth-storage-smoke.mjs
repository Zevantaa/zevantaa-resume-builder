// Isolated real Auth/Storage smoke test. NEVER connects to a hosted project.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import sharp from "sharp";

const URL = "http://127.0.0.1:54321";
const status = readFileSync("output/supabase-local-status.env", "utf8");
const settings = Object.fromEntries(status.split(/\r?\n/).map(line => {
  const m = line.match(/^([A-Z_]+)=(.*)$/u);
  return m ? [m[1], m[2].replace(/^["']|["']$/gu, "")] : [];
}).filter(pair => pair.length === 2));
assert.ok(settings.ANON_KEY && settings.SERVICE_ROLE_KEY, "Local CLI keys missing");
assert.ok(!process.env.SUPABASE_ACCESS_TOKEN && !process.env.SUPABASE_DB_PASSWORD,
  "Never run this smoke test with hosted Supabase credentials");
assert.notEqual(URL, "https://fzltowzpfrnuxxxrzuih.supabase.co");

const publicClient = createClient(URL, settings.ANON_KEY,
  { auth: { persistSession: false, autoRefreshToken: false } });
const service = createClient(URL, settings.SERVICE_ROLE_KEY,
  { auth: { persistSession: false, autoRefreshToken: false } });
const suffix = randomUUID();
const email = `zevantaa-e2e-${suffix}@example.invalid`;
const password = `StrongLocalOnly-${suffix}`;
let userId = null;
let filePath = null;
try {
  const settingsResponse = await fetch(URL + "/auth/v1/settings", {
    headers: { apikey: settings.ANON_KEY },
  });
  assert.ok(settingsResponse.ok, "Actual Supabase Auth endpoint must respond");
  const user = await service.auth.admin.createUser({
    email, password, email_confirm: true,
  });
  assert.ifError(user.error);
  assert.ok(user.data.user?.id);
  userId = user.data.user.id;
  const login = await publicClient.auth.signInWithPassword({ email, password });
  assert.ifError(login.error);
  assert.equal(login.data.user?.id, userId);
  const { data: buckets, error: bucketsError } = await service.storage.listBuckets();
  assert.ifError(bucketsError);
  const intake = buckets?.find(bucket => bucket.id === "candidate-intake-private");
  const documents = buckets?.find(bucket => bucket.id === "candidate-documents-private");
  assert.ok(intake && intake.public === false, "Intake must be private");
  assert.ok(documents && documents.public === false, "Generated PDFs must be private");

  filePath = `${randomUUID()}/gcc-profile-photo/${suffix}.png`;
  const fake = await sharp({create:{width:16,height:16,channels:3,background:{r:18,g:36,b:64}}}).png().toBuffer();
  const upload = await service.storage.from("candidate-intake-private").upload(filePath, fake, {
    upsert: false, contentType: "image/png",
  });
  assert.ifError(upload.error);
  const serviceRead = await service.storage.from("candidate-intake-private").download(filePath);
  assert.ifError(serviceRead.error);
  assert.deepEqual(Buffer.from(await serviceRead.data.arrayBuffer()), fake);
  const anonymousRead = await publicClient.storage.from("candidate-intake-private").download(filePath);
  assert.ok(anonymousRead.error, "Authenticated client without ownership must not read arbitrary private objects");
  console.log("PASS local Supabase: real Auth login, private buckets, private Storage deny, service readback");
} finally {
  if (filePath) await service.storage.from("candidate-intake-private").remove([filePath]);
  if (userId) await service.auth.admin.deleteUser(userId);
  await publicClient.auth.signOut();
}
