import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';
import {test,afterEach} from 'node:test';
registerHooks({resolve(s,c,next){
  if(s==='@/lib/supabase/config')return {url:'data:text/javascript,export function getSupabasePublicConfig(){return {url:globalThis.stagingOrigin}}',shortCircuit:true};
  return next(s,c);
}});
const {GET}=await import('../src/app/api/internal/staging-identity/route.ts');
const names=['DEPLOYMENT_ENV','VERCEL_ENV','ZEVANTAA_STAGING_E2E_TOKEN','VERCEL_GIT_COMMIT_SHA'];
const original=Object.fromEntries(names.map(n=>[n,process.env[n]]));
afterEach(()=>names.forEach(n=>{if(original[n]===undefined)delete process.env[n];else process.env[n]=original[n]}));
const token='fictional-staging-token-at-least-32-characters';
const request=value=>new Request('https://preview.invalid/api/internal/staging-identity',{headers:{authorization:`Bearer ${value}`}});
test('runtime identity remains closed in production and on incorrect authentication',()=>{
  process.env.DEPLOYMENT_ENV='preview';process.env.VERCEL_ENV='production';process.env.ZEVANTAA_STAGING_E2E_TOKEN=token;
  assert.equal(GET(request(token)).status,404);
  process.env.VERCEL_ENV='preview';assert.equal(GET(request('wrong')).status,404);
  globalThis.stagingOrigin='https://fzltowzpfrnuxxxrzuih.supabase.co';assert.equal(GET(request(token)).status,404);
});
test('authorized preview returns only configured project identity and commit',async()=>{
  process.env.DEPLOYMENT_ENV='preview';process.env.VERCEL_ENV='preview';process.env.ZEVANTAA_STAGING_E2E_TOKEN=token;process.env.VERCEL_GIT_COMMIT_SHA='fixture';
  globalThis.stagingOrigin='https://abcdefghijklmnopqrst.supabase.co';
  const response=GET(request(token));assert.equal(response.status,200);
  assert.deepEqual(await response.json(),{environment:'preview',supabaseOrigin:globalThis.stagingOrigin,commit:'fixture'});
});
