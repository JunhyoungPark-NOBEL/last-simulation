/**
 * 시드 난수 (mulberry32).
 * 상태는 World.rng 정수 하나에 담겨 체크포인트와 함께 저장·복원된다.
 * 시뮬레이션 안에서는 Math.random 을 쓰지 않는다 — 같은 시드는 같은 결과를 내야 한다.
 */
export interface RngHost {
  rng: number;
}

export function seedState(seed: number): number {
  return (Math.imul(seed | 0, 0x9e3779b1) ^ 0x85ebca6b) | 0;
}

/** [0, 1) */
export function nextFloat(h: RngHost): number {
  let t = (h.rng = (h.rng + 0x6d2b79f5) | 0);
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

/** 포아송 표본. 작은 평균은 크누스 방식, 큰 평균은 정규 근사. */
export function poisson(h: RngHost, lambda: number): number {
  if (!(lambda > 0)) return 0;
  if (lambda < 30) {
    const limit = Math.exp(-lambda);
    let k = 0;
    let p = 1;
    do {
      k++;
      p *= nextFloat(h);
    } while (p > limit);
    return k - 1;
  }
  const u1 = Math.max(nextFloat(h), 1e-12);
  const u2 = nextFloat(h);
  const z = Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
  return Math.max(0, Math.round(lambda + Math.sqrt(lambda) * z));
}
