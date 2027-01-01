import { recordingStart } from "../format.ts";

export type PaidPlan = { key: "basic" | "pro"; hours: number; monthlyPrice: number; yearlyPrice: number };

export const paidPlans: readonly PaidPlan[] = [
  { key: "basic", hours: 20, monthlyPrice: 5.99, yearlyPrice: 59.99 },
  { key: "pro", hours: 60, monthlyPrice: 14.99, yearlyPrice: 149.99 },
];

const bytesPerHour = (48_000 / 8) * 3600;
const monthMs = 30 * 24 * 3600 * 1000;

export function hoursLastMonth(recordings: readonly { name: string; size: number }[], now: Date): number {
  const bytes = recordings
    .filter(({ name }) => {
      const start = recordingStart(name);
      return start !== null && now.getTime() - start.getTime() < monthMs;
    })
    .reduce((sum, { size }) => sum + size, 0);
  return bytes / bytesPerHour;
}

export function suggestPlan(hours: number): PaidPlan {
  return paidPlans.find((plan) => hours <= plan.hours) ?? paidPlans[paidPlans.length - 1];
}

export function yearlySaving({ monthlyPrice, yearlyPrice }: PaidPlan): number {
  return Math.floor((1 - yearlyPrice / (monthlyPrice * 12)) * 100);
}
