export function nextRng(state: number): { state: number; value: number } {
  let a = (state | 0) + 0x6d2b79f5;
  a |= 0;
  let t = Math.imul(a ^ (a >>> 15), 1 | a);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  const value = ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  return { state: a, value };
}

export function pick<T>(rngState: number, list: readonly T[]): { state: number; item: T } {
  const { state, value } = nextRng(rngState);
  return { state, item: list[Math.floor(value * list.length)] ?? list[0] };
}

export function range(rngState: number, min: number, max: number): { state: number; value: number } {
  const { state, value } = nextRng(rngState);
  return { state, value: min + value * (max - min) };
}

export function chance(rngState: number, p: number): { state: number; hit: boolean } {
  const { state, value } = nextRng(rngState);
  return { state, hit: value < p };
}

export function id(prefix: string, rngState: number): { state: number; id: string } {
  const { state, value } = nextRng(rngState);
  return { state, id: `${prefix}-${Math.floor(value * 1e9).toString(36)}` };
}
