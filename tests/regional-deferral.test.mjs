import assert from "node:assert/strict";
import { test } from "node:test";
import { registerHooks } from "node:module";
registerHooks({resolve(specifier,context,next) {
  if (specifier.startsWith("@/")) return next(new URL(`../src/${specifier.slice(2)}.ts`,import.meta.url).href,context);
  return next(specifier,context);
}});
const { groupRegionalMissing, isRegionalDeferred } = await import("../src/features/client-portal/regional-deferral.ts");
const { onboardingStage } = await import("../src/features/client-portal/onboarding-state.ts");

test("Each required field group is individually recognizable, even for multi-market packages",()=>{
  const groups=groupRegionalMissing([
    "Choose your target market.",
    "Enter your target job title.",
    "Confirm nationality for GCC, or explicitly state that it is not disclosed.",
    "Confirm your current GCC visa/work status, including unknown or not applicable.",
    "Confirm your notice period, including not applicable.",
    "Add at least one language and proficiency in your career profile.",
    "Enter your mother tongue.",
    "Confirm EU/EEA work authorization, including unknown or not applicable.",
    "Assess at least one language across the five CEFR skills.",
    "Review current Germany dates, letter and photo consent, then save regional details again.",
  ]);
  assert.equal(groups.length,10);
  assert.equal(new Set(groups.map(x=>x.id)).size,groups.length);
  assert.equal(groups.find(x=>x.id==="eu-cefr")?.missing.length,1);
});
test("Individual skips cannot claim completion until all unmet requirements are deferred",()=>{
  const groups=groupRegionalMissing(["Choose your target market.","Enter your target job title."]);
  assert.equal(isRegionalDeferred(groups,["global-market"],false),false);
  assert.equal(isRegionalDeferred(groups,["global-market","global-title"],false),true);
  assert.equal(isRegionalDeferred(groups,[],true),true);
  assert.equal(isRegionalDeferred([],[],true),false);
});
test("Deferred onboarding is a workspace access state, never a confirmed generation state",()=>{
  const source={source:true,sourceConfirmed:true,processing:false,
    regionalMissing:["Missing actual work authorization"],confirmed:false};
  assert.equal(onboardingStage(source),"regional");
  assert.equal(onboardingStage({...source,regionalDeferred:true}),"deferred");
  assert.equal(onboardingStage({...source,regionalDeferred:true,source:false}),"upload");
  assert.equal(onboardingStage({...source,regionalDeferred:true,sourceConfirmed:false}),"review");
  assert.equal(onboardingStage({...source,regionalMissing:[],confirmed:false,regionalDeferred:true}),"confirm");
});
