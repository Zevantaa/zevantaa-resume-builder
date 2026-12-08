import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const sql=readFileSync(new URL("../supabase/migrations/20261208000200_template_studio_document_audit.sql",import.meta.url),"utf8");
test("Stored PDFs retain their exact immutable Studio version through an atomic publication wrapper",()=>{
  assert.match(sql,/create table public\.template_studio_document_versions/iu);
  assert.match(sql,/document_id uuid primary key references public\.document_records\(id\)/iu);
  assert.match(sql,/studio_template_draft_id text references public\.template_studio_drafts\(id\)/iu);
  assert.match(sql,/from public\.publish_generated_document\(/iu);
  assert.match(sql,/insert into public\.template_studio_document_versions/iu);
  assert.match(sql,/Studio template changed after job enqueue/iu);
  assert.match(sql,/enable row level security/iu);
  assert.match(sql,/revoke all on function public\.publish_studio_generated_document/iu);
});
