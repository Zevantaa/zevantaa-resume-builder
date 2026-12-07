"use client";

import { useActionState, useEffect } from "react";
import { useRouter } from "next/navigation";
import {
  stageStudioActivationAction,
  type StudioActivationActionState,
} from "./stage-template-studio-activation-action";

type Draft = { id: string; title: string; outputKind: string; createdAt: string };
type Current = { eventId: number; draftId: string | null };
const initial: StudioActivationActionState = { status: "idle", message: "" };

/** No candidate data enters this control. Only immutable draft identifiers. */
export function StudioActivationPanel({ drafts, current, runtimeEnabled }: {
  drafts: Draft[]; current: Current; runtimeEnabled: boolean;
}) {
  const router = useRouter();
  const [state, action, pending] = useActionState(stageStudioActivationAction, initial);
  useEffect(() => {
    if (state.status === "success") router.refresh();
  }, [router, state.status, state.eventId]);

  const eligible = drafts.filter(draft => draft.outputKind === "global-ats-resume");
  return <section className="dashboard-workspace-panel layout-stack" aria-labelledby="studio-activation-title">
    <header>
      <h2 className="type-heading-3" id="studio-activation-title">Global ATS template selection and rollback</h2>
      <p className="type-supporting">Only the Global ATS adapter preserves the complete canonical candidate
        record today. Other document families continue using their approved built-in renderer.</p>
      <p className="type-supporting">Runtime: <strong>{runtimeEnabled
        ? "Studio selection enabled for new Global ATS generation"
        : "Built-in renderer enforced; Studio version selections are staged only"}</strong>.
        Historical PDFs are never modified.</p>
      <p className="type-supporting">Activation ledger revision: {current.eventId}</p>
    </header>
    {state.message && <p role={state.status === "error" ? "alert" : "status"} className="type-supporting">
      {state.message}</p>}
    <div className="layout-stack">
      {eligible.map(draft => <form key={draft.id} action={action} className="dashboard-workspace-panel">
        <strong>{draft.title}</strong>
        <p className="type-supporting">Immutable version: <code>{draft.id}</code></p>
        <input type="hidden" name="draftId" value={draft.id} />
        <input type="hidden" name="expectedEventId" value={current.eventId} />
        <button className="type-button" type="submit"
          disabled={pending || current.draftId === draft.id}>
          {current.draftId === draft.id ? "Selected version" : "Select validated version"}
        </button>
      </form>)}
      {!eligible.length && <p className="type-supporting">Save a Global ATS design draft above to enable controlled selection.</p>}
      <form action={action}>
        <input type="hidden" name="draftId" value="" />
        <input type="hidden" name="expectedEventId" value={current.eventId} />
        <button className="type-button" disabled={pending || current.draftId === null} type="submit">
          Restore built-in Global ATS template
        </button>
      </form>
    </div>
  </section>;
}
