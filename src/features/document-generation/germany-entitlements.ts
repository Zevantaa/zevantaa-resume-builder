import { V1_PACKAGE_DEFINITIONS } from "@/types/package";
import { getPackageRouting } from "./package-routing";

export const GERMANY_OUTPUTS = ["germany-lebenslauf", "germany-anschreiben"] as const;
export type GermanyOutput = typeof GERMANY_OUTPUTS[number];

/** Proposed products are deliberately separate from the frozen seven-package catalog.
 * An existing package, including Executive All-Inclusive, never implicitly includes Germany.
 */
export const GERMANY_PACKAGE_PROPOSALS = [
  { code: "germany", basePackage: null },
  ...V1_PACKAGE_DEFINITIONS.map(item => ({ code: `${item.code}-germany`, basePackage: item.code })),
] as const;

/** Pure resolution for a future server-owned approval catalog. Not a client authorization API.
 * The caller must load active approvals from trusted configuration and match the assigned package.
 * The empty default means no proposed combination is activated by installing this code.
 */
export function resolveGermanyEntitlement(packageCode: string, activeApprovedCodes: readonly string[] = []) {
  const proposal = GERMANY_PACKAGE_PROPOSALS.find(item => item.code === packageCode);
  if (!proposal || !activeApprovedCodes.includes(proposal.code)) return null;
  const base = proposal.basePackage ? getPackageRouting(proposal.basePackage) : null;
  return { packageCode: proposal.code, basePackage: proposal.basePackage,
    outputs: [...(base?.allowedOutputs ?? []), ...GERMANY_OUTPUTS] };
}
