"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

/** Retry status only while this visible processing view is mounted. */
export function OnboardingProcessingStatus() {
  const router = useRouter();
  useEffect(() => {
    let stopped=false,timer:number|undefined;
    const check=async()=>{
      if(stopped)return;
      if(document.visibilityState==="visible"){
        try{
          const response=await fetch("/client/resume-input/status",{cache:"no-store"});
          if(response.ok){
            const data=await response.json();
            if(!stopped&&data.ready===true){router.refresh();return;}
          }
        }catch{/* wait for next lightweight check */}
      }
      if(!stopped)timer=window.setTimeout(check,2500);
    };
    timer=window.setTimeout(check,1000);
    return()=>{stopped=true;if(timer!==undefined)window.clearTimeout(timer);};
  },[router]);
  return <div className="smart-onboarding-processing" role="status" aria-live="polite">
    <div className="smart-onboarding-spinner" aria-hidden="true"/>
    <h3 className="type-heading-3">We’re preparing your career details</h3>
    <p>Your resume is saved securely. We’ll bring you to the next step when it has been processed.</p>
    <p className="type-supporting">You can leave this page and come back later. Your progress won’t be lost.</p>
    <button className="type-button dashboard-text-link" type="button" onClick={() => router.refresh()}>
      Check progress
    </button>
  </div>;
}
