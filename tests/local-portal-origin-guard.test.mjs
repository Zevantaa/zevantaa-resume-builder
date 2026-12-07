import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { test } from "node:test";

registerHooks({
  resolve(specifier, context, next) {
    if (specifier === "server-only") {
      return { url: "data:text/javascript,export%20%7B%7D", shortCircuit: true };
    }
    return next(specifier, context);
  },
});

const { getClientPortalUrl, getClientInvitationRedirectUrl } =
  await import("../src/features/admin-portal/welcome-message.ts");

function withEnvironment(values, callback) {
  const keys=["NEXT_PUBLIC_APP_URL","DEPLOYMENT_ENV","ZEVANTAA_LOCAL_E2E"];
  const previous=Object.fromEntries(keys.map(k=>[k,process.env[k]]));
  try {
    for(const k of keys){
      if(values[k]===undefined) delete process.env[k];
      else process.env[k]=values[k];
    }
    callback();
  } finally {
    for(const k of keys){
      if(previous[k]===undefined) delete process.env[k];
      else process.env[k]=previous[k];
    }
  }
}

test("verified localhost-only browser fixtures permit exactly the loopback origin",()=>{
  withEnvironment({NEXT_PUBLIC_APP_URL:"http://127.0.0.1:3000",DEPLOYMENT_ENV:"local",
    ZEVANTAA_LOCAL_E2E:"1"},()=>{
    assert.equal(getClientPortalUrl(),"http://127.0.0.1:3000/login?portal=client");
    assert.equal(getClientInvitationRedirectUrl(),
      "http://127.0.0.1:3000/auth/callback?portal=client&intent=invite");
  });
});

test("no loopback HTTP allowance for production or another development environment",()=>{
  for(const values of [
    {NEXT_PUBLIC_APP_URL:"http://127.0.0.1:3000",DEPLOYMENT_ENV:"production",
      ZEVANTAA_LOCAL_E2E:"1"},
    {NEXT_PUBLIC_APP_URL:"http://127.0.0.1:3000",DEPLOYMENT_ENV:"local"},
    {NEXT_PUBLIC_APP_URL:"http://example.com",DEPLOYMENT_ENV:"local",ZEVANTAA_LOCAL_E2E:"1"},
    {NEXT_PUBLIC_APP_URL:"http://192.168.0.10",DEPLOYMENT_ENV:"local",ZEVANTAA_LOCAL_E2E:"1"},
  ]) {
    withEnvironment(values,()=>{
      assert.equal(getClientPortalUrl(),null);
      assert.equal(getClientInvitationRedirectUrl(),null);
    });
  }
});
test("production HTTPS portal remains supported",()=>{
  withEnvironment({NEXT_PUBLIC_APP_URL:"https://ats.zevantaacareers.com",
    DEPLOYMENT_ENV:"production"},()=>{
    assert.equal(getClientPortalUrl(),"https://ats.zevantaacareers.com/login?portal=client");
  });
});
