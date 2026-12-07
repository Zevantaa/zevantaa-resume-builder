import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";

test("Login cannot submit before React client hydration attaches the handler",()=>{
  const source=readFileSync("src/features/authentication/login-form.tsx","utf8");
  assert.match(source,/useSyncExternalStore\(noHydrationEvents, clientHydrated, serverNotHydrated\)/u);
  assert.match(source,/const serverNotHydrated = \(\) => false/u);
  assert.match(source,/disabled=\{isSubmitting \|\| !hydrated\}/u);
  assert.match(source,/onSubmit=\{handleSubmit\}/u);
});
