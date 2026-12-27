export function normalizeAddress(input: string): string | null {
  const parts = input.trim().split(".");
  if (parts.length !== 4 || parts.some((part) => !/^\d{1,3}$/.test(part) || Number(part) > 255)) return null;
  const numbers = parts.map(Number);
  const [a = 0, b = 0] = numbers;
  const isPrivate = a === 10 || a === 127 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168);
  return isPrivate ? numbers.join(".") : null;
}

export function neighborsOf(address: string): string[] {
  const own = normalizeAddress(address);
  if (own === null || own.startsWith("127.")) return [];
  const prefix = own.slice(0, own.lastIndexOf(".") + 1);
  return Array.from({ length: 254 }, (_, index) => `${prefix}${index + 1}`).filter((candidate) => candidate !== own);
}

export async function findFirst(
  candidates: string[],
  probe: (address: string, signal: AbortSignal) => Promise<boolean>,
  onProgress: (ratio: number) => void,
  parallel = 32,
): Promise<string | null> {
  const controller = new AbortController();
  let next = 0;
  let done = 0;
  let found: string | null = null;
  const work = async () => {
    while (found === null && next < candidates.length) {
      const candidate = candidates[next++]!;
      const isMatch = await probe(candidate, controller.signal).catch(() => false);
      if (isMatch && found === null) {
        found = candidate;
        controller.abort();
      }
      done += 1;
      if (found === null) onProgress(done / candidates.length);
    }
  };
  await Promise.all(Array.from({ length: Math.min(parallel, candidates.length) }, work));
  return found;
}
