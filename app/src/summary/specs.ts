import { minimumSpecs, summaryModel } from "./model.ts";

export type Specs = { androidVersion: number; chips: string[]; ramBytes: number | null; freeBytes: number | null };

export type Shortfall = { kind: "android" | "chip" | "ram" | "storage"; needed: string; found: string | null };

export const formatGigabytes = (bytes: number) => `${(bytes / 1_000_000_000).toFixed(1)} GB`;

export function findShortfalls({ androidVersion, chips, ramBytes, freeBytes }: Specs): Shortfall[] {
  const neededBytes = summaryModel.bytes + minimumSpecs.spareBytes;
  const isEnough = (found: number | null, needed: number) => found !== null && found >= needed;
  const shown = (bytes: number | null) => (bytes === null ? null : formatGigabytes(bytes));
  const shortfalls: (Shortfall | false)[] = [
    !(androidVersion >= minimumSpecs.androidVersion) && { kind: "android", needed: minimumSpecs.androidName, found: androidVersion ? `API ${androidVersion}` : null },
    !chips.some((chip) => minimumSpecs.chips.includes(chip)) && { kind: "chip", needed: "64-bit", found: chips.join(", ") || null },
    !isEnough(ramBytes, minimumSpecs.ramBytes) && { kind: "ram", needed: minimumSpecs.ramLabel, found: shown(ramBytes) },
    !isEnough(freeBytes, neededBytes) && { kind: "storage", needed: formatGigabytes(neededBytes), found: shown(freeBytes) },
  ];
  return shortfalls.filter((shortfall) => shortfall !== false);
}
