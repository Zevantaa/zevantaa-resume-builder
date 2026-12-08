import { V1_PACKAGE_DEFINITIONS, type ResumeFormatFamily } from "@/types/package";
import type { PdfOutputKind } from "./pdf/pdf-filename";

/** Frozen output order is shared by server authorization and package-aware UI. */
export const V1_DOCUMENT_OUTPUTS = [
  "global-ats-resume",
  "domestic-resume-1", "domestic-resume-2", "domestic-resume-3",
  "domestic-resume-4", "domestic-resume-5",
  "gcc-resume", "europass-eu-resume",
  "general-corporate-cover-letter", "international-relocation-cover-letter",
  "technology-startup-cover-letter",
] as const satisfies readonly PdfOutputKind[];
export const ALL_DOCUMENT_OUTPUTS = [...V1_DOCUMENT_OUTPUTS, "germany-lebenslauf", "germany-anschreiben"] as const;
export const germanyBasePackage = (code: unknown) => typeof code === "string" && code.endsWith("-germany")
  ? V1_PACKAGE_DEFINITIONS.find(p => p.code === code.slice(0, -8))?.code ?? null : null;
export const isGermanyPackage = (code: unknown) => code === "germany" || germanyBasePackage(code) !== null;
type Routing = { code: string; displayName: string; targetMarkets: readonly string[]; allowedOutputs: readonly PdfOutputKind[];
  unavailableOutputs: readonly PdfOutputKind[]; atsScoreVisible: boolean; gccPhotoAvailable: boolean };

const FAMILY_OUTPUTS: Record<ResumeFormatFamily, readonly PdfOutputKind[]> = {
  "global-ats": ["global-ats-resume"],
  domestic: ["domestic-resume-1", "domestic-resume-2", "domestic-resume-3", "domestic-resume-4", "domestic-resume-5"],
  "gcc-middle-east": ["gcc-resume"],
  "europass-european-union": ["europass-eu-resume"],
};
const EXECUTIVE_CODE = "executive-transition-agency-distribution";
const COVER_LETTER_OUTPUTS: readonly PdfOutputKind[] = [
  "general-corporate-cover-letter", "international-relocation-cover-letter", "technology-startup-cover-letter",
];

/** Unknown, malformed, or inactive package values never receive entitlements. */
export function getPackageRouting(packageCode: unknown, approvedCodes: readonly string[] = []): Routing | null {
  if (typeof packageCode !== "string") return null;
  if (isGermanyPackage(packageCode)) {
    if (!approvedCodes.includes(packageCode)) return null;
    const base = getPackageRouting(germanyBasePackage(packageCode));
    const allowedOutputs: PdfOutputKind[] = [...(base?.allowedOutputs ?? []), "germany-lebenslauf", "germany-anschreiben"];
    return { code: packageCode, displayName: base ? `${base.displayName} + Germany` : "Germany",
      targetMarkets: base?.targetMarkets ?? ["european-union"], allowedOutputs,
      unavailableOutputs: ALL_DOCUMENT_OUTPUTS.filter(o => !allowedOutputs.includes(o)), atsScoreVisible: true, gccPhotoAvailable: true };
  }
  const definition = V1_PACKAGE_DEFINITIONS.find((item) => item.code === packageCode);
  if (!definition?.isActive) return null;
  const allowed = new Set<PdfOutputKind>(definition.resumeFormatFamilies.flatMap((family) => FAMILY_OUTPUTS[family]));
  if (definition.code === EXECUTIVE_CODE) COVER_LETTER_OUTPUTS.forEach((output) => allowed.add(output));
  const allowedOutputs = V1_DOCUMENT_OUTPUTS.filter((output) => allowed.has(output));
  return {
    code: definition.code,
    displayName: definition.displayName,
    targetMarkets: definition.targetMarkets,
    allowedOutputs,
    unavailableOutputs: V1_DOCUMENT_OUTPUTS.filter((output) => !allowed.has(output)),
    atsScoreVisible: allowed.has("global-ats-resume"),
    gccPhotoAvailable: allowed.has("gcc-resume"),
  };
}

export function getAllowedOutputsForPackage(packageCode: unknown, approvedCodes: readonly string[] = []): readonly PdfOutputKind[] {
  return getPackageRouting(packageCode, approvedCodes)?.allowedOutputs ?? [];
}

export function getUnavailableOutputsForPackage(packageCode: unknown): readonly PdfOutputKind[] {
  return getPackageRouting(packageCode)?.unavailableOutputs ?? V1_DOCUMENT_OUTPUTS;
}

export function packageAllowsOutput(packageCode: unknown, output: unknown, approvedCodes: readonly string[] = []): boolean {
  return typeof output === "string" && getAllowedOutputsForPackage(packageCode, approvedCodes).some((item) => item === output);
}

export function isAtsScoreVisible(packageCode: unknown): boolean {
  return getPackageRouting(packageCode)?.atsScoreVisible ?? false;
}

export function isGccPhotoAvailable(packageCode: unknown): boolean {
  return getPackageRouting(packageCode)?.gccPhotoAvailable ?? false;
}
