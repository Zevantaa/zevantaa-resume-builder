"use client";

import { useActionState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { stageStudioFamilyActivationAction, type FamilyActivationState } from
  "./stage-template-studio-family-activation-action";
import { OUTPUT_TITLES } from "@/features/client-portal/client-dashboard-view";

type Draft = { id: string; title: string; outputKind: string; createdAt: string };
type State = { eventId: number; draftId: string | null };
type Props = { drafts: Draft[]; states: Record<string,State>; runtimeEnabled: boolean };
const initial: FamilyActivationState = {status:"idle",message:""};

export function StudioFamilyActivationPanel({drafts,states,runtimeEnabled}:Props) {
  const [result,action,pending]=useActionState(stageStudioFamilyActivationAction,initial);
  const router=useRouter();
  useEffect(()=>{if(result.status==="success")router.refresh();},[result.status,result.eventId,router]);
  return <section className="dashboard-workspace-panel layout-stack" aria-labelledby="studio-family-heading">
    <header>
      <h2 id="studio-family-heading" className="type-heading-3">Other resume and cover-letter formats</h2>
      <p className="type-supporting">Choose immutable versions individually for Domestic, GCC, Europass,
        Germany and cover-letter formats. Preview and approval do not change historical client PDFs.
        The runtime switch is currently <strong>{runtimeEnabled ? "enabled" : "disabled"}</strong>.</p>
    </header>
    {result.message && <p role={result.status==="error"?"alert":"status"}>{result.message}</p>}
    {Object.entries(states).map(([kind,current])=>{
      const matching=drafts.filter(d=>d.outputKind===kind);
      return <article key={kind} className="dashboard-workspace-panel layout-stack">
        <h3 className="type-heading-3">{OUTPUT_TITLES[kind as keyof typeof OUTPUT_TITLES] ?? kind}</h3>
        <p className="type-supporting">Selected: {current.draftId ?? "Built-in template"} · Revision {current.eventId}</p>
        {matching.map(draft=><form action={action} key={draft.id} className="flex flex-wrap items-center gap-2">
          <input type="hidden" name="outputKind" value={kind}/>
          <input type="hidden" name="draftId" value={draft.id}/>
          <input type="hidden" name="expectedEventId" value={current.eventId}/>
          <strong>{draft.title}</strong>
          <button className="type-button" type="submit" disabled={pending || current.draftId===draft.id}>
            {current.draftId===draft.id?"Selected":"Select validated version"}
          </button>
        </form>)}
        {!matching.length && <p className="type-supporting">No saved versions. Import and preview a typed JSON manifest above.</p>}
        <form action={action}>
          <input type="hidden" name="outputKind" value={kind}/>
          <input type="hidden" name="draftId" value=""/>
          <input type="hidden" name="expectedEventId" value={current.eventId}/>
          <button className="type-button" type="submit" disabled={pending || current.draftId===null}>
            Restore built-in template
          </button>
        </form>
      </article>;
    })}
  </section>;
}
