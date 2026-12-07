// Synthetic local PostgreSQL only. Never accepts an external connection string.
import { spawnSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import path from 'node:path';
// The only supported targets are the preexisting local Windows fixture and
// the disposable postgres:17 GitHub Actions service on runner localhost:55439.
// Never accept host, port or connection string from env.
const githubFixture = process.platform === 'linux' && process.env.CI === 'true' &&
  process.env.ZEVANTAA_ISOLATED_PG17 === '1';
assert.ok(process.platform === 'win32' || githubFixture,
  'Refusing database rehearsal outside approved local synthetic fixtures');
const psql = githubFixture ? 'psql' : 'C:/Program Files/PostgreSQL/17/bin/psql.exe';
const database = `onboarding_test_${Date.now()}`;
const environment = Object.fromEntries(Object.entries(process.env).filter(([key]) => !key.toUpperCase().startsWith('PG')));
const identity = spawnSync(psql, ['-X','-h','127.0.0.1','-p','55439','-U','postgres','-d','postgres','-Atc','show data_directory'], {encoding:'utf8',env:environment});
assert.equal(identity.status, 0, 'The isolated test cluster must be running');
const normalize = value => path.resolve(value.trim()).replaceAll('\\','/').toLowerCase();
if (githubFixture) {
  assert.equal(identity.stdout.trim(), '/var/lib/postgresql/data',
    'Refusing a PostgreSQL instance outside disposable postgres:17 container');
} else {
  assert.equal(normalize(identity.stdout), normalize('output/onboarding-pg'),
    'Refusing a PostgreSQL instance outside the dedicated synthetic fixture directory');
}
function sql(input) {
  const result = spawnSync(psql, ['-X', '-h', '127.0.0.1', '-p', '55439', '-U', 'postgres', '-d', database, '-v', 'ON_ERROR_STOP=1'], {
    input, encoding: 'utf8', env: environment,
  });
  if (result.status !== 0) throw new Error(result.stderr || result.error?.message);
  return result.stdout;
}
const create = spawnSync(psql, ['-X','-h','127.0.0.1','-p','55439','-U','postgres','-d','postgres','-v','ON_ERROR_STOP=1','-c',`create database ${database}`], {encoding:'utf8',env:environment});
assert.equal(create.status,0,create.stderr);
sql(`do $$begin
if not exists(select 1 from pg_roles where rolname='anon') then create role anon; end if;
if not exists(select 1 from pg_roles where rolname='authenticated') then create role authenticated; end if;
if not exists(select 1 from pg_roles where rolname='service_role') then create role service_role bypassrls; end if;
end$$;
create schema auth; create schema storage; create schema extensions;
create table auth.users(id uuid primary key, raw_app_meta_data jsonb default '{}');
create function auth.uid() returns uuid language sql as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
grant usage on schema public,auth,storage to service_role;
grant all on auth.users,storage.buckets to service_role;
`);
for (const file of readdirSync('supabase/migrations').filter(f=>f.endsWith('.sql')).sort()) {
  if (file.includes('supabase_automation_scheduler')) { console.log('SKIP platform scheduler extensions (not available in standalone PostgreSQL)'); continue; }
  sql(readFileSync(`supabase/migrations/${file}`,'utf8'));
  console.log(`APPLIED isolated fixture: ${file}`);
}
console.log(sql(`select count(*) as confirmation_functions from pg_proc where proname in ('client_generation_confirmed','confirm_client_onboarding');
select public.client_generation_confirmed('11111111-1111-4111-8111-111111111111') as unknown_profile_denied;
select public.confirm_client_onboarding('11111111-1111-4111-8111-111111111111','22222222-2222-4222-8222-222222222222',0,null,null,'indian-domestic') as unknown_actor_denied;
select has_function_privilege('authenticated','public.confirm_client_onboarding(uuid,uuid,bigint,uuid,uuid,text)','execute') as browser_execute_denied;
`));
console.log('PASS local migration compilation; platform Auth/Storage are minimal fixtures, not a Supabase E2E test');
sql(readFileSync('tests/onboarding-postgres-fixture.sql','utf8'));
console.log('PASS: confirmation required, six entitled outputs, duplicate confirmation idempotent, revision invalidation, blocked claim, stale tab rejected');
