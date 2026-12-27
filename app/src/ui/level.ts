export const floorDb = -60;

export function levelRatio(db: number | null): number {
  if (db === null) return 0;
  return Math.min(1, Math.max(0, (db - floorDb) / -floorDb));
}

export function glowIntensity(ratio: number): number {
  return Math.min(1, Math.max(0, (ratio - 0.15) / 0.6));
}

export function pushLevel(history: number[], db: number | null, size: number): number[] {
  return [...history, levelRatio(db)].slice(-size);
}

const segmentsByDigit = ["abcdef", "bc", "abged", "abgcd", "fgbc", "afgcd", "afgedc", "abc", "abcdefg", "abcdfg"];

export function segmentsOf(digit: string): string {
  return segmentsByDigit[Number(digit)] ?? "";
}

export function arcPath(center: number, radius: number, startDegrees: number, sweepDegrees: number): string {
  const point = (degrees: number) => {
    const radians = ((degrees - 90) * Math.PI) / 180;
    return `${(center + radius * Math.cos(radians)).toFixed(2)} ${(center + radius * Math.sin(radians)).toFixed(2)}`;
  };
  const largeArc = sweepDegrees > 180 ? 1 : 0;
  return `M ${point(startDegrees)} A ${radius} ${radius} 0 ${largeArc} 1 ${point(startDegrees + sweepDegrees)}`;
}

export function sideArcs(center: number, radius: number): string {
  return `${arcPath(center, radius, 230, 80)} ${arcPath(center, radius, 50, 80)}`;
}
