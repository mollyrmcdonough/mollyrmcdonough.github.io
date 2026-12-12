/**
 * Material parameters for the band-gap explorer.
 *
 * Sources
 *  - Zinc-blende III-Vs: I. Vurgaftman, J. R. Meyer, L. R. Ram-Mohan,
 *    "Band parameters for III-V compound semiconductors and their alloys",
 *    J. Appl. Phys. 89, 5815 (2001).
 *  - Wurtzite nitrides: I. Vurgaftman & J. R. Meyer, "Band parameters for
 *    nitrogen-containing semiconductors", J. Appl. Phys. 94, 3675 (2003).
 *  - Si / Ge: standard Varshni fits (Thurmond 1975; Ioffe NSM archive).
 *
 * Gaps use the Varshni form  Eg(T) = E0 - alpha*T^2 / (T + beta)
 * with E0 in eV, alpha in meV/K and beta in K.
 * Lattice constants are given at 300 K, with a linear dA/dT (Å/K).
 * Wurtzite nitrides store the basal-plane a; the chart plots a·√2
 * (the cubic-equivalent lattice constant) so they share the x axis.
 */

export type Family = "arsenide" | "phosphide" | "antimonide" | "nitride" | "groupIV";
export type Valley = "Γ" | "X" | "L";

export interface Varshni {
  E0: number;
  alpha: number; // meV/K
  beta: number; // K
}

export interface Binary {
  id: string;
  family: Family;
  structure: "zb" | "wz" | "diamond";
  a300: number; // Å, at 300 K (basal a for wurtzite)
  dadT: number; // Å/K
  valleys: Partial<Record<Valley, Varshni>>;
  /** Label offset in px (dx, dy) relative to the point. */
  label?: [number, number];
}

export type Bowing = number | ((x: number) => number);

export interface Ternary {
  id: string;
  /** Formula template; {x} and {1-x} are replaced with the composition. */
  formula: string;
  /** Endpoint at x = 1 */
  A: string;
  /** Endpoint at x = 0 */
  B: string;
  bowing: Partial<Record<Valley, Bowing>>;
  defaultOn?: boolean;
  note?: string;
}

export const FAMILY_META: Record<Family, { label: string; anion: string }> = {
  arsenide: { label: "Arsenides", anion: "As" },
  phosphide: { label: "Phosphides", anion: "P" },
  antimonide: { label: "Antimonides", anion: "Sb" },
  nitride: { label: "Nitrides", anion: "N" },
  groupIV: { label: "Group IV (reference)", anion: "" },
};

export const FAMILY_ORDER: Family[] = ["arsenide", "phosphide", "antimonide", "nitride", "groupIV"];

export const BINARIES: Binary[] = [
  // ── Arsenides ──────────────────────────────────────────
  {
    id: "GaAs", family: "arsenide", structure: "zb", a300: 5.65325, dadT: 3.88e-5,
    valleys: { Γ: { E0: 1.519, alpha: 0.5405, beta: 204 }, X: { E0: 1.981, alpha: 0.46, beta: 204 }, L: { E0: 1.815, alpha: 0.605, beta: 204 } },
    label: [-10, -10],
  },
  {
    id: "AlAs", family: "arsenide", structure: "zb", a300: 5.6611, dadT: 2.9e-5,
    valleys: { Γ: { E0: 3.099, alpha: 0.885, beta: 530 }, X: { E0: 2.24, alpha: 0.7, beta: 530 }, L: { E0: 2.46, alpha: 0.605, beta: 204 } },
    label: [10, -8],
  },
  {
    id: "InAs", family: "arsenide", structure: "zb", a300: 6.0583, dadT: 2.74e-5,
    valleys: { Γ: { E0: 0.417, alpha: 0.276, beta: 93 }, X: { E0: 1.433, alpha: 0.276, beta: 93 }, L: { E0: 1.133, alpha: 0.276, beta: 93 } },
    label: [-12, 16],
  },
  // ── Phosphides ─────────────────────────────────────────
  {
    id: "GaP", family: "phosphide", structure: "zb", a300: 5.4505, dadT: 2.92e-5,
    valleys: { Γ: { E0: 2.886, alpha: 0.5771, beta: 372 }, X: { E0: 2.35, alpha: 0.5771, beta: 372 }, L: { E0: 2.72, alpha: 0.5771, beta: 372 } },
    label: [-10, -10],
  },
  {
    id: "AlP", family: "phosphide", structure: "zb", a300: 5.4672, dadT: 2.92e-5,
    valleys: { Γ: { E0: 3.63, alpha: 0.5771, beta: 372 }, X: { E0: 2.52, alpha: 0.318, beta: 588 }, L: { E0: 3.57, alpha: 0.318, beta: 588 } },
    label: [10, -8],
  },
  {
    id: "InP", family: "phosphide", structure: "zb", a300: 5.8697, dadT: 2.79e-5,
    valleys: { Γ: { E0: 1.4236, alpha: 0.363, beta: 162 }, X: { E0: 2.384, alpha: 0.37, beta: 0 }, L: { E0: 2.014, alpha: 0.363, beta: 162 } },
    label: [10, -8],
  },
  // ── Antimonides ────────────────────────────────────────
  {
    id: "GaSb", family: "antimonide", structure: "zb", a300: 6.0959, dadT: 4.72e-5,
    valleys: { Γ: { E0: 0.812, alpha: 0.417, beta: 140 }, X: { E0: 1.141, alpha: 0.475, beta: 94 }, L: { E0: 0.875, alpha: 0.597, beta: 140 } },
    label: [10, -6],
  },
  {
    id: "AlSb", family: "antimonide", structure: "zb", a300: 6.1355, dadT: 2.6e-5,
    valleys: { Γ: { E0: 2.386, alpha: 0.42, beta: 140 }, X: { E0: 1.696, alpha: 0.39, beta: 140 }, L: { E0: 2.329, alpha: 0.58, beta: 140 } },
    label: [10, -8],
  },
  {
    id: "InSb", family: "antimonide", structure: "zb", a300: 6.4794, dadT: 3.48e-5,
    valleys: { Γ: { E0: 0.235, alpha: 0.32, beta: 170 }, X: { E0: 0.63, alpha: 0, beta: 1 }, L: { E0: 0.93, alpha: 0, beta: 1 } },
    label: [10, -6],
  },
  // ── Nitrides (wurtzite) ────────────────────────────────
  {
    id: "GaN", family: "nitride", structure: "wz", a300: 3.189, dadT: 1.78e-5,
    valleys: { Γ: { E0: 3.51, alpha: 0.909, beta: 830 } },
    label: [-34, -6],
  },
  {
    id: "AlN", family: "nitride", structure: "wz", a300: 3.112, dadT: 1.3e-5,
    valleys: { Γ: { E0: 6.25, alpha: 1.799, beta: 1462 } },
    label: [10, -8],
  },
  {
    id: "InN", family: "nitride", structure: "wz", a300: 3.545, dadT: 1.35e-5,
    valleys: { Γ: { E0: 0.78, alpha: 0.245, beta: 624 } },
    label: [10, -8],
  },
  // ── Group IV references ────────────────────────────────
  {
    id: "Si", family: "groupIV", structure: "diamond", a300: 5.431, dadT: 1.41e-5,
    valleys: { X: { E0: 1.17, alpha: 0.473, beta: 636 }, Γ: { E0: 4.185, alpha: 0.4, beta: 636 } },
    label: [-18, -8],
  },
  {
    id: "Ge", family: "groupIV", structure: "diamond", a300: 5.658, dadT: 3.34e-5,
    valleys: { L: { E0: 0.7437, alpha: 0.477, beta: 235 }, Γ: { E0: 0.8893, alpha: 0.6842, beta: 398 } },
    label: [8, 16],
  },
];

const S = (s: string) => `<sub>${s}</sub>`;

export const TERNARIES: Ternary[] = [
  // Mixed cation – arsenides
  { id: "AlGaAs", formula: `Al${S("{x}")}Ga${S("{1-x}")}As`, A: "AlAs", B: "GaAs", bowing: { Γ: (x) => -0.127 + 1.31 * x, X: 0.055, L: 0 } },
  { id: "InGaAs", formula: `In${S("{x}")}Ga${S("{1-x}")}As`, A: "InAs", B: "GaAs", bowing: { Γ: 0.477, X: 1.4, L: 0.33 } },
  { id: "AlInAs", formula: `Al${S("{x}")}In${S("{1-x}")}As`, A: "AlAs", B: "InAs", bowing: { Γ: 0.7, X: 0, L: 0 } },
  // Mixed cation – phosphides
  { id: "AlGaP", formula: `Al${S("{x}")}Ga${S("{1-x}")}P`, A: "AlP", B: "GaP", bowing: { Γ: 0, X: 0.13, L: 0 } },
  { id: "GaInP", formula: `Ga${S("{x}")}In${S("{1-x}")}P`, A: "GaP", B: "InP", bowing: { Γ: 0.65, X: 0.2, L: 1.03 } },
  { id: "AlInP", formula: `Al${S("{x}")}In${S("{1-x}")}P`, A: "AlP", B: "InP", bowing: { Γ: -0.48, X: 0.38, L: 0 } },
  // Mixed cation – antimonides
  { id: "AlGaSb", formula: `Al${S("{x}")}Ga${S("{1-x}")}Sb`, A: "AlSb", B: "GaSb", bowing: { Γ: (x) => -0.044 + 1.22 * x, X: 0, L: 0 } },
  { id: "InGaSb", formula: `In${S("{x}")}Ga${S("{1-x}")}Sb`, A: "InSb", B: "GaSb", bowing: { Γ: 0.415, X: 0.33, L: 0.4 } },
  { id: "AlInSb", formula: `Al${S("{x}")}In${S("{1-x}")}Sb`, A: "AlSb", B: "InSb", bowing: { Γ: 0.43, X: 0, L: 0 } },
  // Mixed cation – nitrides
  { id: "AlGaN", formula: `Al${S("{x}")}Ga${S("{1-x}")}N`, A: "AlN", B: "GaN", bowing: { Γ: 0.7 } },
  { id: "InGaN", formula: `In${S("{x}")}Ga${S("{1-x}")}N`, A: "InN", B: "GaN", bowing: { Γ: 1.4 } },
  { id: "AlInN", formula: `Al${S("{x}")}In${S("{1-x}")}N`, A: "AlN", B: "InN", bowing: { Γ: 2.5 } },
  // Mixed anion – As/P
  { id: "GaAsP", formula: `GaAs${S("{1-x}")}P${S("{x}")}`, A: "GaP", B: "GaAs", bowing: { Γ: 0.19, X: 0.24, L: 0.16 } },
  { id: "InAsP", formula: `InAs${S("{1-x}")}P${S("{x}")}`, A: "InP", B: "InAs", bowing: { Γ: 0.1, X: 0.27, L: 0.27 } },
  { id: "AlAsP", formula: `AlAs${S("{1-x}")}P${S("{x}")}`, A: "AlP", B: "AlAs", bowing: { Γ: 0.22, X: 0.22, L: 0.22 } },
  // Mixed anion – As/Sb
  { id: "GaAsSb", formula: `GaAs${S("{1-x}")}Sb${S("{x}")}`, A: "GaSb", B: "GaAs", bowing: { Γ: 1.43, X: 1.2, L: 1.2 } },
  { id: "InAsSb", formula: `InAs${S("{1-x}")}Sb${S("{x}")}`, A: "InSb", B: "InAs", bowing: { Γ: 0.67, X: 0.6, L: 0.6 } },
  { id: "AlAsSb", formula: `AlAs${S("{1-x}")}Sb${S("{x}")}`, A: "AlSb", B: "AlAs", bowing: { Γ: 0.8, X: 0.28, L: 0.28 } },
  // Mixed anion – P/Sb (large miscibility gaps; bowing poorly known)
  { id: "GaPSb", formula: `GaP${S("{1-x}")}Sb${S("{x}")}`, A: "GaSb", B: "GaP", bowing: { Γ: 2.7, X: 2.7, L: 2.7 }, defaultOn: false, note: "Bowing poorly constrained; wide miscibility gap." },
  { id: "InPSb", formula: `InP${S("{1-x}")}Sb${S("{x}")}`, A: "InSb", B: "InP", bowing: { Γ: 1.9, X: 1.9, L: 1.9 }, defaultOn: false, note: "Bowing poorly constrained; wide miscibility gap." },
  { id: "AlPSb", formula: `AlP${S("{1-x}")}Sb${S("{x}")}`, A: "AlSb", B: "AlP", bowing: { Γ: 3.56, X: 2.7, L: 2.7 }, defaultOn: false, note: "Bowing poorly constrained; wide miscibility gap." },
];

/** Substrates drawn as vertical lattice-match guides. */
export const SUBSTRATES: { id: string; defaultOn: boolean }[] = [
  { id: "GaAs", defaultOn: true },
  { id: "InP", defaultOn: false },
  { id: "GaSb", defaultOn: false },
  { id: "InAs", defaultOn: true },
  { id: "GaP", defaultOn: false },
  { id: "Si", defaultOn: false },
  { id: "Ge", defaultOn: false },
];

export interface Preset {
  id: string;
  label: string;
  binaries: string[];
  substrates?: string[];
}

export const PRESETS: Preset[] = [
  { id: "all", label: "All III-V", binaries: BINARIES.filter((b) => b.family !== "groupIV").map((b) => b.id) },
  { id: "gaas", label: "GaAs-matched", binaries: ["GaAs", "AlAs", "InAs", "GaP", "InP", "AlP"], substrates: ["GaAs"] },
  { id: "inp", label: "InP-matched", binaries: ["InP", "GaAs", "InAs", "AlAs", "GaP"], substrates: ["InP"] },
  { id: "61", label: "6.1 Å family", binaries: ["GaSb", "AlSb", "InAs", "InSb", "GaAs", "AlAs"], substrates: ["GaSb", "InAs"] },
  { id: "nitride", label: "Nitrides", binaries: ["GaN", "AlN", "InN"], substrates: [] },
];
