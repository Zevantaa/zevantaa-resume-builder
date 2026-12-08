import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { test } from "node:test";

test("legacy November release procedure must refuse current December migrations",()=>{
  const script=readFileSync("scripts/Invoke-ZevantaaProductionRelease.ps1","utf8");
  const guide=readFileSync("docs/PRODUCTION_RELEASE_OPERATOR_GUIDE.md","utf8");
  const files=readdirSync("supabase/migrations").filter(name=>/^\d{14}_.+\.sql$/.test(name));
  const newFiles=files.filter(name=>name.slice(0,14)>"20261113124500");
  assert.ok(newFiles.length>=6,"Current feature changes must not be mistaken for historical tranche");
  assert.match(script,/ApprovedLegacyMigrationFinalVersion\s*=\s*"20261113124500"/u);
  assert.match(script,/UnexpectedMigrationNames\.Count -gt 0/u);
  assert.match(script,/\$Mode -ne "DryRun"/u);
  assert.match(script,/No provider changes were attempted/u);
  assert.match(guide,/STOP — 7 December 2026/u);
  assert.match(guide,/No production mutation is authorized/u);
});
