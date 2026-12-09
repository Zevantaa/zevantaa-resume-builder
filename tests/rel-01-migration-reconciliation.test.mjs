import assert from "node:assert/strict";
import { test } from "node:test";
import { compareMigrationHistory, readLocalMigrations } from "../scripts/check-migration-reconciliation.mjs";

test("repository migration inventory is ordered and has no duplicate names or versions", () => {
  const local = readLocalMigrations();
  assert.equal(local.length, 44);
  assert.equal(new Set(local.map((row) => row.name)).size, local.length);
  assert.equal(new Set(local.map((row) => row.version)).size, local.length);
  assert.equal(local.at(-1).name, "optional_country_preferences");
  assert.equal(local.at(-1).version, "20261209173000");
  assert.equal(local.at(-2).name, "prepared_resume_review");
  assert.equal(local.at(-2).version, "20261209121546");
  assert.equal(local.at(-3).name, "resume_employment_date_precision");
  assert.equal(local.at(-3).version, "20261209064654");
  assert.equal(local.at(-4).name, "template_studio_latest_states");
  assert.equal(local.at(-5).name, "admin_directory_page");
  assert.equal(local.at(-6).name, "help_studio_rate_limit_scopes");
  assert.equal(local.at(-7).name, "help_desk_knowledge");
  assert.equal(local.at(-8).name, "client_regional_deferrals");
  assert.equal(local.at(-9).name, "template_studio_document_audit");
  assert.equal(local.at(-10).name, "template_studio_job_pinning");
  assert.equal(local.at(-11).name, "enable_germany_packages");
  assert.equal(local.at(-12).name, "ensure_germany_catalog");
  assert.equal(local.at(-13).name, "auth_password_state_guard");
  assert.equal(local.at(-14).name, "template_studio_activation_ledger");
  assert.equal(local.at(-15).name, "template_studio_drafts");
  assert.equal(local.at(-16).name, "europass_photo_consent");
  assert.equal(local.at(-17).name, "germany_intake_and_publication");
  assert.equal(local.at(-18).name, "germany_output_types");
});

test("DOC-13 recorded SQL is recognized as applied under its alternate version, not replayed", () => {
  const local = readLocalMigrations().filter((row) => row.name.startsWith("doc_13_"));
  const remote = [
    { version: "20261023190731", name: "doc_13_persistent_documents", body_md5: "c88e8996ff5ab225430b8a2e9497048c" },
    { version: "20261023190738", name: "doc_13_document_lifecycle", body_md5: "a8d74654deba31474afe914472562104" },
  ];
  const result = compareMigrationHistory(local, remote);
  assert.equal(result.ok, true);
  assert.deepEqual(result.matches.map((row) => row.status), [
    "equivalent-sql-version-alias", "equivalent-sql-version-alias",
  ]);
});

test("unknown SQL, missing checksum, missing migration or order mismatch fails closed", () => {
  const local = readLocalMigrations().filter((row) => row.name.startsWith("doc_13_"));
  const remote = local.map((row) => ({ version: row.version, name: row.name, body_md5: row.bodyMd5 }));
  assert.equal(compareMigrationHistory(local, remote).ok, true);
  assert.equal(compareMigrationHistory(local, [{ ...remote[0], body_md5: "0".repeat(32) }, remote[1]]).ok, false);
  assert.equal(compareMigrationHistory(local, [{ ...remote[0], body_md5: "" }, remote[1]]).ok, false);
  assert.equal(compareMigrationHistory(local, remote.slice(0, 1)).ok, false);
  assert.equal(compareMigrationHistory(local, [...remote].reverse().map((row, i) => ({ ...row, version: remote[i].version }))).ok, false);
  assert.equal(compareMigrationHistory(local, [remote[0], remote[0]]).ok, false);
});
