import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const sql=readFileSync(new URL("../supabase/migrations/20261208000100_template_studio_job_pinning.sql",import.meta.url),"utf8");
test("Studio jobs pin the active immutable version at initial enqueue",()=>{
  assert.match(sql,/add column studio_template_draft_id text/i);
  assert.match(sql,/references public\.template_studio_drafts\(id\)/i);
  assert.match(sql,/select e\.draft_id into new\.studio_template_draft_id/i);
  assert.match(sql,/before insert on public\.document_regeneration_jobs/i);
  assert.match(sql,/order by e\.id desc limit 1/i);
});
test("A processing job cannot change its template, even during retry and revision updates",()=>{
  assert.match(sql,/new\.studio_template_draft_id is distinct from old\.studio_template_draft_id/i);
  assert.match(sql,/before update on public\.document_regeneration_jobs/i);
  assert.match(sql,/raise exception 'Pinned Studio template is immutable/i);
  assert.doesNotMatch(sql,/delete\s+from\s+public\.(document_records|file_records)/iu);
});
