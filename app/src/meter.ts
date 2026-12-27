export type MeterReading = { elapsedMs: number; levelDb: number | null; history: number[] };

export type Meter = {
  read: () => MeterReading;
  update: (next: MeterReading) => void;
  reset: () => void;
  subscribe: (listener: () => void) => () => void;
};

const idleReading: MeterReading = { elapsedMs: 0, levelDb: null, history: [] };

export function createMeter(): Meter {
  let reading = idleReading;
  const listeners = new Set<() => void>();
  const update = (next: MeterReading) => {
    reading = next;
    listeners.forEach((listener) => listener());
  };
  return {
    read: () => reading,
    update,
    reset: () => update(idleReading),
    subscribe: (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}
