import { displayPlace } from "./document-display";
import type { RegionalIntake } from "@/types/regional-intake";

const countries = { uae: "United Arab Emirates", "saudi-arabia": "Saudi Arabia", qatar: "Qatar",
  kuwait: "Kuwait", bahrain: "Bahrain", oman: "Oman" } as const;

/** Labels describe supplied facts only; a destination never implies work authorization. */
export function gccMobilityDetails(gcc?: RegionalIntake["gcc"]): { text: string; sourcePath: string }[] {
  return [
    gcc?.currentResidenceCountry?.trim() ? { text: `Current country of residence: ${displayPlace(gcc.currentResidenceCountry)}`, sourcePath: "regionalIntake.gcc.currentResidenceCountry" } : null,
    gcc?.targetGccCountry && countries[gcc.targetGccCountry] ? { text: `Target GCC country: ${countries[gcc.targetGccCountry]}`, sourcePath: "regionalIntake.gcc.targetGccCountry" } : null,
    gcc?.relocationAvailability?.trim() ? { text: `Relocation availability: ${gcc.relocationAvailability.trim()}`, sourcePath: "regionalIntake.gcc.relocationAvailability" } : null,
  ].filter((item): item is { text: string; sourcePath: string } => item !== null);
}

