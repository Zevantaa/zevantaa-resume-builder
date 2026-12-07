"use client";

import { useActionState, useEffect, useState, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";

import { InlineAlert, TextInput } from "@/components/ui";
import { createBrowserSupabaseClient } from "@/lib/supabase/client";

import { changeTemporaryPasswordAction, type ChangeTemporaryPasswordState } from "./change-temporary-password-action";

const initial: ChangeTemporaryPasswordState = { ok: false, message: "" };
const subscribe = () => () => {};
const hydratedSnapshot = () => true;
const ssrSnapshot = () => false;

export function ChangeTemporaryPasswordForm() {
  const router = useRouter();
  const hydrated = useSyncExternalStore(subscribe, hydratedSnapshot, ssrSnapshot);
  const [state, action, pending] = useActionState(changeTemporaryPasswordAction, initial);
  const [sessionError, setSessionError] = useState(false);
  useEffect(() => {
    if (!state.ok) return;
    void createBrowserSupabaseClient().auth.refreshSession().then(({ data, error }: { data: { session: unknown }; error: unknown }) => {
      if (error || !data.session) { setSessionError(true); return; }
      router.replace("/client/onboarding");
      router.refresh();
    }).catch(() => setSessionError(true));
  }, [router, state.ok]);
  return <form action={action} aria-busy={pending} className="auth-form">
    {state.message && <InlineAlert variant={state.ok ? "success" : "error"}>{state.message}</InlineAlert>}
    {sessionError && <InlineAlert variant="error">Your password changed, but the session could not refresh. <a href="/login?portal=client">Sign in with your new password</a>.</InlineAlert>}
    <TextInput autoComplete="new-password" disabled={pending} helperText="Use 12–128 characters with upper- and lowercase letters, a number, and a symbol." id="temporary-new-password" label="New private password" minLength={12} name="password" required type="password" />
    <TextInput autoComplete="new-password" disabled={pending} id="temporary-confirmation" label="Confirm new password" minLength={12} name="confirmation" required type="password" />
    <button className="type-button auth-submit" disabled={pending || state.ok || !hydrated} type="submit">{pending ? "Updating…" : "Replace temporary password"}</button>
  </form>;
}
