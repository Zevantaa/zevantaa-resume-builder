// Synthetic local PostgreSQL only. Never accepts an external connection string.
import { spawnSync, spawn } from 'node:child_process';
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
  if (file.includes("20261207013028_germany_intake_and_publication")) {
    // The production catalogue contains all seven V1 base packages.
    // A disposable PostgreSQL fixture must mirror that catalogue before
    // additive Germany variants are created.
    sql(`insert into public.package_definitions
      (code, display_name, target_markets, resume_format_families, sort_order)
    values
      ('indian-domestic','Fictional Domestic',array['indian-domestic']::public.target_market[],array['global-ats','domestic']::public.resume_format_family[],1),
      ('gcc-middle-east','Fictional GCC',array['gcc-middle-east']::public.target_market[],array['global-ats','gcc-middle-east']::public.resume_format_family[],2),
      ('europass-european-union','Fictional EU',array['european-union']::public.target_market[],array['global-ats','europass-european-union']::public.resume_format_family[],3),
      ('domestic-gcc','Fictional Domestic + GCC',array['indian-domestic','gcc-middle-east']::public.target_market[],array['global-ats','domestic','gcc-middle-east']::public.resume_format_family[],4),
      ('domestic-europass-european-union','Fictional Domestic + EU',array['indian-domestic','european-union']::public.target_market[],array['global-ats','domestic','europass-european-union']::public.resume_format_family[],5),
      ('global-mobility-master','Fictional Global Mobility',array['indian-domestic','gcc-middle-east','european-union']::public.target_market[],array['global-ats','domestic','gcc-middle-east','europass-european-union']::public.resume_format_family[],6),
      ('executive-transition-agency-distribution','Fictional Executive',array['indian-domestic','gcc-middle-east','european-union']::public.target_market[],array['global-ats','domestic','gcc-middle-east','europass-european-union']::public.resume_format_family[],7)
    on conflict (code) do nothing;`);
  }
  sql(readFileSync(`supabase/migrations/${file}`,'utf8'));
  console.log(`APPLIED isolated fixture: ${file}`);
}
// Rehearse the pending date migration after all existing migrations; never connect to a hosted project.
const precisionTemplate=readFileSync('scripts/sql/resume-employment-date-precision.sql','utf8');
const generatedPrecision=readdirSync('supabase/migrations').filter(f=>f.endsWith('_resume_employment_date_precision.sql'));
assert.deepEqual(generatedPrecision,['20261209064654_resume_employment_date_precision.sql'],'Registered employment date migration missing or duplicated');
assert.equal(readFileSync('supabase/migrations/'+generatedPrecision[0],'utf8'),precisionTemplate,'Registered migration differs from reviewed SQL');
console.log('PASS isolated date-precision migration compilation');
console.log(sql(`select count(*) as confirmation_functions from pg_proc where proname in ('client_generation_confirmed','confirm_client_onboarding');
select public.client_generation_confirmed('11111111-1111-4111-8111-111111111111') as unknown_profile_denied;
select public.confirm_client_onboarding('11111111-1111-4111-8111-111111111111','22222222-2222-4222-8222-222222222222',0,null,null,'indian-domestic') as unknown_actor_denied;
select has_function_privilege('authenticated','public.confirm_client_onboarding(uuid,uuid,bigint,uuid,uuid,text)','execute') as browser_execute_denied;
`));
console.log('PASS local migration compilation; platform Auth/Storage are minimal fixtures, not a Supabase E2E test');
sql(readFileSync('tests/onboarding-postgres-fixture.sql','utf8'));
console.log('PASS: confirmation required, six entitled outputs, duplicate confirmation idempotent, revision invalidation, blocked claim, stale tab rejected');
sql(readFileSync('tests/germany-postgres-fixture.sql','utf8'));
console.log('PASS Germany: default disabled, ownership/snapshot guards, two idempotent outputs, private versions, lease rejection and matching ATS provenance');

function session(input, onOutput = () => {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(psql, ['-X','-A','-t','-h','127.0.0.1','-p','55439','-U','postgres','-d',database,'-v','ON_ERROR_STOP=1'], {env:environment});
    let output='',error='';
    child.stdout.on('data', chunk => { output+=chunk; onOutput(output); });
    child.stderr.on('data', chunk => { error+=chunk; });
    child.on('error',reject);
    child.on('close',code=>code===0?resolve(output.trim()):reject(new Error(error)));
    child.stdin.end(input);
  });
}
const profileId='11111111-1111-4111-8111-111111111111';
const actorId='22222222-2222-4222-8222-222222222222';
const sourceId='33333333-3333-4333-8333-333333333333';
const revision=Number(await session(`select career_revision from public.candidate_profiles where id='${profileId}';`));
const confirm=`select public.confirm_client_onboarding('${profileId}','${actorId}',${revision},'${sourceId}',null,'germany');`;
const confirmations=await Promise.all([session(confirm),session(confirm)]);
assert.deepEqual(confirmations,['t','t']);
assert.equal(await session(`select count(*) from public.document_regeneration_jobs where candidate_profile_id='${profileId}' and source_career_revision=${revision};`),'2');
const claims=await Promise.all([session(`select job_id from public.claim_document_regeneration_job('${profileId}');`),session(`select job_id from public.claim_document_regeneration_job('${profileId}');`)]);
assert.ok(claims.every(id=>/^[0-9a-f-]{36}$/.test(id)) && claims[0]!==claims[1], 'Concurrent workers must claim distinct jobs');
sql(`update public.document_regeneration_jobs set lease_until=now()-interval '1 second' where candidate_profile_id='${profileId}' and status='processing';`);
assert.ok(await session(`select job_id from public.claim_document_regeneration_job('${profileId}');`),'Expired lease must recover');
let releaseLock;
const locked=new Promise(resolve=>{releaseLock=resolve;});
const writer=session(`begin;
select id from public.candidate_profiles where id='${profileId}' for update;
\u005cecho GERMANY_FIXTURE_LOCKED
select pg_sleep(0.5);
update public.candidate_profiles set career_revision=career_revision+1 where id='${profileId}';
commit;`, output=>{if(output.includes('GERMANY_FIXTURE_LOCKED'))releaseLock();});
await Promise.race([locked,writer.then(()=>{throw new Error('Fixture lock marker missing');})]);
const stale=session(confirm);
await writer;
assert.equal(await stale,'f','A confirmation waiting behind a profile change must reject the stale revision');
assert.equal(await session(`select public.client_generation_confirmed('${profileId}');`),'f');
console.log('PASS Germany concurrent sessions: duplicate confirmation, disjoint job claims, expired lease recovery and stale confirmation behind profile lock');
sql(readFileSync('tests/eu-photo-postgres-fixture.sql','utf8'));
const euRevision=Number(await session(`select career_revision from public.candidate_profiles where id='${profileId}';`));
let euLock;
const euLocked=new Promise(resolve=>{euLock=resolve;});
const replacement=session(`begin;
select id from public.candidate_profiles where id='${profileId}' for update;
\u005cecho EU_PHOTO_LOCKED
select pg_sleep(0.5);
update public.candidate_profiles set gcc_photo_file_id='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa' where id='${profileId}';
commit;`, output=>{if(output.includes('EU_PHOTO_LOCKED'))euLock();});
await Promise.race([euLocked,replacement.then(()=>{throw new Error('EU fixture lock marker missing');})]);
const staleConsent=session(`select coalesce(public.apply_client_regional_intake_v1('${profileId}','${actorId}',${euRevision},
'{"version":1,"eu":{"photoConsent":true,"photoFileId":"bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb"}}')::text,'STALE');`);
await replacement;
assert.equal(await staleConsent,'STALE');
console.log('PASS EU photo: independent consent, ownership/current-file guards, idempotent saves, replacement/revocation, historical preservation and concurrent stale save rejection');

sql(readFileSync('tests/template-studio-postgres-fixture.sql', 'utf8'));
console.log('PASS Template Studio: admin-only private draft, immutable rows, no client access');
const studioHead=Number(await session("select max(id) from public.template_studio_activation_events where output_kind='global-ats-resume';"));
assert.ok(studioHead>0);
const studioActor='abababab-abab-4bab-8bab-abababababab';
const studioDraft='studio-draft-sha256-'+ 'a'.repeat(64);
const studioRecord=`select public.record_template_studio_activation('global-ats-resume','${studioDraft}',${studioHead},'${studioActor}');`;
const concurrentStudio=await Promise.allSettled([session(studioRecord),session(studioRecord)]);
assert.equal(concurrentStudio.filter(item=>item.status==='fulfilled').length,1,
  'Exactly one concurrent Studio activation must win the version check');
assert.equal(concurrentStudio.filter(item=>item.status==='rejected').length,1,
  'Stale concurrent Studio activation must fail closed');
console.log('PASS Studio activation concurrency: one winner, stale writer denied, no historical overwrite');


sql(readFileSync('tests/auth-state-postgres-fixture.sql','utf8'));
console.log('PASS Auth state: browser blocked, service role lacks Auth SELECT, protected password-state helper is usable');

sql(readFileSync('tests/regional-deferral-postgres-fixture.sql','utf8'));
console.log('PASS Regional deferral: snapshot/identity guards, deferred workspace state, no synthetic confirmation or publication');

sql(readFileSync('tests/help-desk-postgres-fixture.sql','utf8'));
console.log('PASS Help Desk: published seed, browser role denied, immutable knowledge revisions');

sql(readFileSync('tests/admin-directory-pagination-postgres-fixture.sql','utf8'));
console.log('PASS Admin directory: private RPC authorization, filtered SQL paging and count clamps');

sql(readFileSync('tests/template-studio-latest-states-postgres-fixture.sql','utf8'));
console.log('PASS Template Studio: one private latest-activation lookup with role guards');

const fastReviewTemplate=readFileSync('scripts/sql/prepared-resume-review.sql','utf8');
const registeredFastReview=readdirSync('supabase/migrations').filter(f=>f.endsWith('_prepared_resume_review.sql'));
assert.deepEqual(registeredFastReview,['20261209121546_prepared_resume_review.sql'],'Registered prepared review migration missing or duplicated');
assert.equal(readFileSync('supabase/migrations/'+registeredFastReview[0],'utf8'),fastReviewTemplate);
sql(readFileSync('tests/prepared-resume-review-postgres-fixture.sql','utf8'));
console.log('PASS prepared review: single-transaction ready domestic confirmation, stale snapshot and cross-account denial');
sql(readFileSync('tests/resume-employment-postgres-fixture.sql','utf8'));
console.log('PASS year-only employment: linked-client RPC, rollback, exact date persistence, mixed precision, permissions and source provenance');
