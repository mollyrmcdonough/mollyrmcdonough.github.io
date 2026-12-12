import { BINARIES, Binary, Bowing, Ternary, Valley } from "./data";

export const HC_EV_NM = 1239.84193; // h·c in eV·nm

export const BIN = new Map<string, Binary>(BINARIES.map((b) => [b.id, b]));

export function varshni(v: { E0: number; alpha: number; beta: number }, T: number): number {
  if (T <= 0) return v.E0;
  return v.E0 - (v.alpha * 1e-3 * T * T) / (T + v.beta);
}

/** True lattice constant at temperature T (basal a for wurtzite). */
export function latticeAt(b: Binary, T: number): number {
  return b.a300 + b.dadT * (T - 300);
}

/** Value plotted on the x axis: wurtzite a is shown as cubic-equivalent a·√2. */
export function plotLattice(a: number, structure: Binary["structure"]): number {
  return structure === "wz" ? a * Math.SQRT2 : a;
}

export interface GapResult {
  Eg: number;
  valley: Valley;
  direct: boolean;
  byValley: Partial<Record<Valley, number>>;
}

function lowest(byValley: Partial<Record<Valley, number>>): GapResult {
  let best: Valley = "Γ";
  let Eg = Infinity;
  (Object.keys(byValley) as Valley[]).forEach((v) => {
    const e = byValley[v]!;
    if (e < Eg) { Eg = e; best = v; }
  });
  return { Eg, valley: best, direct: best === "Γ", byValley };
}

export function binaryGap(b: Binary, T: number): GapResult {
  const byValley: Partial<Record<Valley, number>> = {};
  (Object.keys(b.valleys) as Valley[]).forEach((v) => (byValley[v] = varshni(b.valleys[v]!, T)));
  return lowest(byValley);
}

const bowAt = (b: Bowing | undefined, x: number) => (b === undefined ? 0 : typeof b === "function" ? b(x) : b);

export interface AlloyPoint {
  x: number;
  aTrue: number;
  aPlot: number;
  gap: GapResult;
}

/** Ternary at composition x (fraction of endpoint A): Vegard's law for a, quadratic bowing per valley. */
export function ternaryAt(t: Ternary, x: number, T: number): AlloyPoint {
  const A = BIN.get(t.A)!;
  const B = BIN.get(t.B)!;
  const gA = binaryGap(A, T).byValley;
  const gB = binaryGap(B, T).byValley;
  const byValley: Partial<Record<Valley, number>> = {};
  (Object.keys(gA) as Valley[]).forEach((v) => {
    if (gB[v] === undefined) return;
    byValley[v] = x * gA[v]! + (1 - x) * gB[v]! - bowAt(t.bowing[v], x) * x * (1 - x);
  });
  const aTrue = x * latticeAt(A, T) + (1 - x) * latticeAt(B, T);
  return { x, aTrue, aPlot: plotLattice(aTrue, A.structure), gap: lowest(byValley) };
}

export function sampleTernary(t: Ternary, T: number, n = 120): AlloyPoint[] {
  const pts: AlloyPoint[] = [];
  for (let i = 0; i <= n; i++) pts.push(ternaryAt(t, i / n, T));
  return pts;
}

/** Split a sampled curve into runs of constant valley (Γ = direct, X/L = indirect). */
export function segmentByValley(pts: AlloyPoint[]): { valley: Valley; pts: AlloyPoint[] }[] {
  const segs: { valley: Valley; pts: AlloyPoint[] }[] = [];
  for (const p of pts) {
    const last = segs[segs.length - 1];
    if (last && last.valley === p.gap.valley) last.pts.push(p);
    else {
      const seg = { valley: p.gap.valley, pts: [] as AlloyPoint[] };
      if (last) seg.pts.push(last.pts[last.pts.length - 1]); // share the crossover point
      seg.pts.push(p);
      segs.push(seg);
    }
  }
  return segs;
}

export function formulaFor(t: Ternary, x: number, digits = 2): string {
  return t.formula.replace("{x}", x.toFixed(digits)).replace("{1-x}", (1 - x).toFixed(digits));
}

export const wavelengthNm = (E: number) => HC_EV_NM / E;
export const energyFromNm = (nm: number) => HC_EV_NM / nm;

export function formatWavelength(nm: number): string {
  if (nm < 1000) return `${Math.round(nm)} nm`;
  const um = nm / 1000;
  return `${+(um < 10 ? um.toFixed(2) : um.toFixed(1))} µm`;
}

/** Approximate sRGB colour for a visible wavelength (380–750 nm), after Bruton. */
export function wavelengthToRGB(nm: number): string {
  let r = 0, g = 0, b = 0;
  if (nm < 440) { r = -(nm - 440) / 60; b = 1; }
  else if (nm < 490) { g = (nm - 440) / 50; b = 1; }
  else if (nm < 510) { g = 1; b = -(nm - 510) / 20; }
  else if (nm < 580) { r = (nm - 510) / 70; g = 1; }
  else if (nm < 645) { r = 1; g = -(nm - 645) / 65; }
  else { r = 1; }
  let f = 1;
  if (nm < 420) f = 0.3 + (0.7 * (nm - 380)) / 40;
  else if (nm > 700) f = 0.3 + (0.7 * (750 - nm)) / 50;
  const c = (v: number) => Math.round(255 * Math.pow(Math.max(0, v * f), 0.8));
  return `rgb(${c(r)},${c(g)},${c(b)})`;
}
