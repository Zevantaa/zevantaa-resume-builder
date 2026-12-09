import type { RegionalIntake } from "@/types/regional-intake";
import { packageAllowsOutput } from "@/features/document-generation/package-routing";

export type OnboardingStage = "upload" | "processing" | "review" | "regional" | "confirm" | "complete" | "deferred";
export function regionalReadiness(packageCode: string, intake: RegionalIntake | undefined, approvedCodes: readonly string[] = []): string[] {
  const missing: string[] = [];
  if (packageCode !== "germany") {
    if (!intake?.global?.market) missing.push("Choose your target market.");
    if (!intake?.global?.targetJobTitle?.trim()) missing.push("Enter your target job title.");
  }
  if (packageAllowsOutput(packageCode, "germany-lebenslauf", approvedCodes)) {
    if (!intake?.germany?.language || !intake.germany.targetJobTitle || !intake.germany.workAuthorization || !intake.germany.letter) missing.push("Complete and confirm Germany facts and your application letter.");
  }
  if (packageAllowsOutput(packageCode, "gcc-resume", approvedCodes)) {
    if (!intake?.gcc?.nationality?.trim()) missing.push("Confirm nationality for GCC, or explicitly state that it is not disclosed.");
    if (!intake?.gcc?.visaWorkStatus?.trim()) missing.push("Confirm your current GCC visa/work status, including unknown or not applicable.");
    if (!intake?.gcc?.noticePeriod?.trim()) missing.push("Confirm your notice period, including not applicable.");
  }
  if (packageAllowsOutput(packageCode, "europass-eu-resume", approvedCodes)) {
    if (!intake?.eu?.motherTongue?.trim()) missing.push("Enter your mother tongue.");
    if (!intake?.eu?.workAuthorization?.trim()) missing.push("Confirm EU/EEA work authorization, including unknown or not applicable.");
    if (!intake?.eu?.cefr?.length) missing.push("Assess at least one language across the five CEFR skills.");
  }
  return missing;
}

export function onboardingStage(input: { source: boolean; sourceConfirmed: boolean; processing: boolean;
  regionalMissing: readonly string[]; confirmed: boolean; regionalDeferred?: boolean }): OnboardingStage {
  if (!input.source) return "upload";
  // A source explicitly confirmed by an authorized client/admin cannot be
  // blocked by an older still-pending extraction job for the same file.
  if (!input.sourceConfirmed && input.processing) return "processing";
  if (!input.sourceConfirmed) return "review";
  if (input.regionalMissing.length) return input.regionalDeferred ? "deferred" : input.confirmed ? "complete" : "regional";
  return input.confirmed ? "complete" : "confirm";
}

export const ONBOARDING_PATHS = ["/client/onboarding", "/client/profile", "/client/resume-input", "/client/career-profile", "/client/regional-intake", "/client/help"] as const;
