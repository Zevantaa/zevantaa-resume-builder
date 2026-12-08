import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';
import {test} from 'node:test';
const mock=s=>({url:`data:text/javascript,${encodeURIComponent(s)}`,shortCircuit:true});
registerHooks({resolve(s,c,next){
  if(s==='server-only')return mock('export {}');
  if(s==='react')return mock('export const cache = fn => fn');
  if(s==='next/navigation')return mock('export function redirect(path){throw new Error(path)}');
  if(s==='@/lib/supabase/config')return mock('export function isSupabaseConfigured(){return true}');
  if(s==='@/lib/supabase/server')return mock('export async function createServerSupabaseClient(){return globalThis.passwordDb}');
  return next(s,c);
}});
const {requireApplicationRole}=await import('../src/features/authentication/authorization.ts');
function setup(mustChangePassword, role='client', status='active'){
  globalThis.passwordDb={auth:{getClaims:async()=>({data:{claims:{sub:'user',app_metadata:{must_change_password:mustChangePassword}}}})},
    from(){return {select(){return this},eq(){return this},maybeSingle:async()=>({data:{role_code:role,account_status:status,candidate_profile_id:'candidate'}})}}};
}
test('temporary-password clients cannot invoke ordinary protected services',async()=>{
  setup(true);await assert.rejects(requireApplicationRole('client'),/change-password/);
  assert.equal((await requireApplicationRole('client',{allowPasswordChange:true})).userId,'user');
  setup(false);assert.equal((await requireApplicationRole('client')).userId,'user');
});
test('password exception cannot bypass role or disabled-account authorization',async()=>{
  setup(true,'admin');await assert.rejects(requireApplicationRole('client',{allowPasswordChange:true}),/access-denied/);
  setup(true,'client','disabled');await assert.rejects(requireApplicationRole('client',{allowPasswordChange:true}),/access-denied/);
});
