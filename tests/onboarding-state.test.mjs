import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { test } from 'node:test';
registerHooks({resolve(specifier,context,next){
  if(specifier.startsWith('@/')) return next(new URL(`../src/${specifier.slice(2)}.ts`,import.meta.url).href,context);
  return next(specifier,context);
}});
const {onboardingStage,regionalReadiness}=await import('../src/features/client-portal/onboarding-state.ts');
const {MARKET_COMBINATIONS,approvedPackageForMarkets}=await import('../src/features/document-generation/market-combinations.ts');
test('onboarding preserves source review and permits optional preferences after authorization',()=>{
  const ready={source:true,sourceConfirmed:true,processing:false,regionalMissing:[],confirmed:true};
  assert.equal(onboardingStage(ready),'complete');
  assert.equal(onboardingStage({...ready,source:false}),'upload');
  assert.equal(onboardingStage({...ready,processing:true}),'complete',
    'An explicit verified review is authoritative even when an old extraction job remains pending');
  assert.equal(onboardingStage({...ready,processing:true,sourceConfirmed:false}),'processing');
  assert.equal(onboardingStage({...ready,sourceConfirmed:false}),'review');
  assert.equal(onboardingStage({...ready,regionalMissing:['target']}),'complete');
  assert.equal(onboardingStage({...ready,regionalMissing:['target'],confirmed:false}),'regional');
  assert.equal(onboardingStage({...ready,regionalMissing:['target'],confirmed:false,regionalDeferred:true}),'deferred');
  assert.equal(onboardingStage({...ready,confirmed:false}),'confirm');
});
test('only assigned regional families require their supported facts',()=>{
  const intake={version:1,global:{market:'india',targetJobTitle:'Operations manager'}};
  assert.deepEqual(regionalReadiness('indian-domestic',intake),[]);
  assert.equal(regionalReadiness('gcc-middle-east',intake).length,3);
  assert.equal(regionalReadiness('europass-european-union',intake).length,3);
});
test('15 logical combinations preserve frozen packages and Germany stays disabled',()=>{
  assert.equal(MARKET_COMBINATIONS.length,15);
  for(const combination of MARKET_COMBINATIONS){
    if(combination.includes('germany'))assert.equal(approvedPackageForMarkets(combination),null);
    else if(combination.length === 2 && combination.includes('gcc') && combination.includes('eu')) assert.equal(approvedPackageForMarkets(combination),null);
    else assert.ok(approvedPackageForMarkets(combination));
  }
  assert.equal(approvedPackageForMarkets([]),null);
  assert.equal(approvedPackageForMarkets(['domestic','domestic']),null);
});
