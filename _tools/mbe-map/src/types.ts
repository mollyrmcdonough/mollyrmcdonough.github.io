/** Controlled vocabulary for filtering. Add new classes in taxonomy.ts too. */
export type MaterialClass =
  | 'III-V'
  | 'III-N'
  | 'II-VI'
  | 'Group IV'
  | 'Oxides'
  | 'Chalcogenides'
  | 'Topological insulators'
  | 'TMDs'
  | 'Superconductors'
  | 'Magnetic'
  | 'Metals';

/** Pseudo-class used by the filter UI for systems whose materials are not known. */
export const UNKNOWN = 'Unknown' as const;
export type ClassFilterToken = MaterialClass | typeof UNKNOWN;

export type SourceKind =
  | 'effusion' // Knudsen / solid-source effusion cells
  | 'cracker' // valved crackers (As, Sb, Se, P, S…)
  | 'ebeam' // electron-beam evaporators
  | 'gas' // gas sources / gas injectors
  | 'plasma' // RF / ECR plasma sources (N, O)
  | 'dopant' // dedicated dopant cells
  | 'other';

export interface SourceGroup {
  kind: SourceKind;
  /** Element symbols, e.g. ["Bi", "Se"]. Used for the element filter. */
  elements: string[];
  note?: string;
}

/** A physical location (usually one institution/building). Many systems can share a site. */
export interface Site {
  id: string;
  institution: string;
  city: string;
  region?: string; // state / province
  country: string;
  countryCode: string; // ISO 3166-1 alpha-2
  lat: number;
  lng: number;
}

export interface MbeSystem {
  id: string;
  siteId: string;
  name: string;
  pi?: string;
  group?: string;
  url?: string;
  /** Number of systems/chambers this entry stands for (default 1), shown as "×N". */
  count?: number;
  /** Empty array = material type unknown. */
  materialClasses: MaterialClass[];
  /** Representative materials grown, free text (e.g. "Bi2Se3", "(Bi,Sb)2Te3"). */
  materials?: string[];
  sources?: SourceGroup[];
  /**
   * In situ characterization attached to the system under vacuum (e.g. "STM", "ARPES", "XPS").
   * RHEED is left out because nearly every MBE has it.
   */
  insitu?: string[];
  /** ISO date the entry was last checked against a public source. */
  lastVerified?: string;
  /** Demo-only entries; never ship these. */
  placeholder?: boolean;
}

export interface Dataset {
  sites: Site[];
  systems: MbeSystem[];
}
