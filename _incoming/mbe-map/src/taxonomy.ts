import type { ClassFilterToken, MaterialClass, SourceKind } from './types';
import { UNKNOWN } from './types';

export interface ClassInfo {
  id: MaterialClass;
  label: string;
  color: string;
  hint: string;
}

export const MATERIAL_CLASSES: ClassInfo[] = [
  { id: 'III-V', label: 'III–V', color: '#2563eb', hint: 'GaAs, InAs, AlSb, InSb…' },
  { id: 'III-N', label: 'III-Nitrides', color: '#0891b2', hint: 'GaN, AlN, InN…' },
  { id: 'II-VI', label: 'II–VI', color: '#7c3aed', hint: 'ZnSe, CdTe, HgCdTe…' },
  { id: 'Group IV', label: 'Group IV', color: '#854d0e', hint: 'Si, Ge, SiGe, SiC…' },
  { id: 'Oxides', label: 'Oxides', color: '#ea580c', hint: 'SrTiO3, Ga2O3, nickelates…' },
  { id: 'Chalcogenides', label: 'Chalcogenides', color: '#db2777', hint: 'Se / Te / S compounds' },
  { id: 'Topological insulators', label: 'Topological insulators', color: '#ca8a04', hint: 'Bi2Se3, (Bi,Sb)2Te3…' },
  { id: 'TMDs', label: 'TMDs / 2D', color: '#16a34a', hint: 'MoSe2, WSe2, NbSe2…' },
  { id: 'Superconductors', label: 'Superconductors', color: '#0f766e', hint: 'FeSe, NbSe2, Nb…' },
  { id: 'Magnetic', label: 'Magnetic / Heusler', color: '#dc2626', hint: 'MnBi2Te4, Heuslers…' },
  { id: 'Metals', label: 'Metals', color: '#64748b', hint: 'Elemental & alloy films' },
];

export const UNKNOWN_COLOR = '#b8b8b8';

const byId = new Map(MATERIAL_CLASSES.map((c) => [c.id as string, c]));

export function classColor(id: string): string {
  return byId.get(id)?.color ?? UNKNOWN_COLOR;
}

export function classLabel(id: ClassFilterToken): string {
  return id === UNKNOWN ? 'Unknown' : byId.get(id)?.label ?? id;
}

export const SOURCE_KIND_LABEL: Record<SourceKind, string> = {
  effusion: 'Effusion / solid-source cells',
  cracker: 'Cracker cells',
  ebeam: 'Electron-beam sources',
  gas: 'Gas sources',
  plasma: 'Plasma sources',
  dopant: 'Dopants',
  other: 'Other sources',
};

/** Periodic-table order, used to sort element chips. */
const ELEMENT_ORDER =
  'H He Li Be B C N O F Ne Na Mg Al Si P S Cl Ar K Ca Sc Ti V Cr Mn Fe Co Ni Cu Zn Ga Ge As Se Br Kr Rb Sr Y Zr Nb Mo Tc Ru Rh Pd Ag Cd In Sn Sb Te I Xe Cs Ba La Ce Pr Nd Pm Sm Eu Gd Tb Dy Ho Er Tm Yb Lu Hf Ta W Re Os Ir Pt Au Hg Tl Pb Bi Po At Rn Fr Ra Ac Th Pa U'.split(
    ' ',
  );
const Z = new Map(ELEMENT_ORDER.map((s, i) => [s, i + 1]));

export function atomicNumber(symbol: string): number {
  return Z.get(symbol) ?? 999;
}

/** Element symbol for atomic number z (1–92), or undefined. */
export function elementSymbol(z: number): string | undefined {
  return ELEMENT_ORDER[z - 1];
}

/** Highest atomic number we have a symbol for. */
export const MAX_Z = ELEMENT_ORDER.length;

/** Grid rows used by periodicPosition(): periods 1–7, then the f-block rows. */
export const LANTHANIDE_ROW = 9;
export const ACTINIDE_ROW = 10;

/**
 * Position of element z in an 18-column periodic table (1-based row/col).
 * Lanthanides (La–Lu) and actinides (Ac–Lr) go in separate rows below the main table,
 * in columns 3–17, with group 3 of periods 6–7 left as a marker cell.
 */
export function periodicPosition(z: number): { row: number; col: number } | null {
  if (z === 1) return { row: 1, col: 1 };
  if (z === 2) return { row: 1, col: 18 };
  if (z >= 3 && z <= 18) {
    const row = z <= 10 ? 2 : 3;
    const i = z - (row === 2 ? 3 : 11);
    return { row, col: i < 2 ? i + 1 : i + 11 };
  }
  if (z >= 19 && z <= 54) {
    const row = z <= 36 ? 4 : 5;
    return { row, col: z - (row === 4 ? 19 : 37) + 1 };
  }
  if (z >= 55 && z <= 118) {
    const row = z <= 86 ? 6 : 7;
    const i = z - (row === 6 ? 55 : 87);
    if (i < 2) return { row, col: i + 1 };
    if (i <= 16) return { row: row === 6 ? LANTHANIDE_ROW : ACTINIDE_ROW, col: i + 1 };
    return { row, col: i - 13 };
  }
  return null;
}
