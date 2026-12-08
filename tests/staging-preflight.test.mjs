import assert from 'node:assert/strict';
import { test } from 'node:test';
import { PRODUCTION_REF, stagingConfiguration, verifyStaging } from '../scripts/staging-preflight.mjs';
const ref = 'abcdefghijklmnopqrst';
const environment = { ZEVANTAA_STAGING_PROJECT_REF:ref, ZEVANTAA_STAGING_APP_URL:'https://fixture-zevantaa-careers-pvt-ltd.vercel.app',
  SUPABASE_ACCESS_TOKEN:'fictional-management-token', ZEVANTAA_STAGING_E2E_TOKEN:'fictional-staging-token-at-least-32-characters', ZEVANTAA_STAGING_COMMIT:'fictional-commit' };
test('staging configuration rejects production and untrusted origins',()=>{
  assert.throws(()=>stagingConfiguration({...environment,ZEVANTAA_STAGING_PROJECT_REF:PRODUCTION_REF}));
  for(const url of ['https://ats.zevantaacareers.com','http://fixture-zevantaa-careers-pvt-ltd.vercel.app','https://evil.example','https://fixture-zevantaa-careers-pvt-ltd.vercel.app/?secret=x'])
    assert.throws(()=>stagingConfiguration({...environment,ZEVANTAA_STAGING_APP_URL:url}));
});
test('verified staging requires Zevantaa ancestry and the actual deployed project and commit',async()=>{
  const request = async url => url.includes('api.supabase.com') ? Response.json([{project_ref:ref,parent_project_ref:PRODUCTION_REF,is_default:false}]) :
    Response.json({environment:'preview',supabaseOrigin:`https://${ref}.supabase.co`,commit:'fictional-commit'});
  assert.equal((await verifyStaging(environment,request)).ref,ref);
  await assert.rejects(verifyStaging(environment,async()=>new Response(null,{status:403})));
  await assert.rejects(verifyStaging(environment,async()=>Response.json([{project_ref:ref,parent_project_ref:'unrelated',is_default:false}])));
  await assert.rejects(verifyStaging(environment,async url=>url.includes('api.supabase.com')?await request(url):Response.json({environment:'preview',supabaseOrigin:`https://${PRODUCTION_REF}.supabase.co`,commit:'fictional-commit'})));
});
