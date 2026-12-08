import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';
import {test} from 'node:test';
const mock=s=>({url:`data:text/javascript,${encodeURIComponent(s)}`,shortCircuit:true});
registerHooks({resolve(s,c,next){
  if(s==='next/navigation')return mock('export function redirect(path){throw new Error(path)}');
  if(s==='next/cache')return mock('export function revalidatePath(){}');
  if(s.includes('authentication/authorization'))return mock('export async function requireApplicationRole(){return {userId:"client"}}');
  if(s==='./onboarding-service')return mock('export async function getClientOnboarding(){return globalThis.onboarding}');
  if(s==='@/lib/supabase/admin')return mock('export function createSupabaseAdminClient(){return {rpc:globalThis.confirmRpc}}');
  return next(s,c);
}});
const {confirmOnboardingAction}=await import('../src/features/client-portal/confirm-onboarding-action.ts');
function setup(){
  globalThis.onboarding={stage:'confirm',profileId:'candidate',revision:5,sourceId:'source',photoId:'photo',packageCode:'gcc-middle-east'};
  const calls=[];globalThis.confirmRpc=async(name,args)=>{calls.push({name,args});return {data:true,error:null}};
  const form=new FormData();Object.entries({revision:'5',sourceId:'source',photoId:'photo',packageCode:'gcc-middle-east',confirm:'yes'}).forEach(([k,v])=>form.set(k,v));
  return {form,calls};
}
test('explicit latest snapshot reaches atomic RPC with authenticated actor only',async()=>{
  const {form,calls}=setup();await assert.rejects(confirmOnboardingAction(form),/\/client$/);
  assert.equal(calls.length,1);assert.equal(calls[0].args.p_actor_id,'client');assert.equal(calls[0].args.p_photo,'photo');
});
test('parallel-tab stale revision, replacement photo/source/package and missing consent fail closed',async()=>{
  for(const key of ['revision','photoId','sourceId','packageCode','confirm']){
    const {form,calls}=setup();form.set(key,'stale');
    await assert.rejects(confirmOnboardingAction(form),/review-required/);assert.equal(calls.length,0);
  }
});
test('database race rejection never reports confirmed or queues through a second call',async()=>{
  const {form}=setup();globalThis.confirmRpc=async()=>({data:false,error:null});
  await assert.rejects(confirmOnboardingAction(form),/result=changed/);
});
