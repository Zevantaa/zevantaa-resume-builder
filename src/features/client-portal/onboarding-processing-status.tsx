"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

/** Retry status only while this visible processing view is mounted. */
export function OnboardingProcessingStatus() {
  const router = useRouter();
  useEffect(() => {
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") router.refresh();
    }, 12_000);
    return () => window.clearInterval(timer);
  }, [router]);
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
