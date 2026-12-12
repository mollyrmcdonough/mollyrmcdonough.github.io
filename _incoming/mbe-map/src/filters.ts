import type { ClassFilterToken, MbeSystem, Site } from './types';
import { UNKNOWN } from './types';
import { atomicNumber } from './taxonomy';

export type ViewName = 'us' | 'world';

export interface FilterState {
  /** Empty = no class filter. Systems match if they have ANY selected class. */
  classes: Set<ClassFilterToken>;
  /** Empty = no element filter. Systems match if they have ALL selected elements. */
  elements: Set<string>;
  query: string;
  view: ViewName;
}

export interface MatchOptions {
  skipClasses?: boolean;
  skipElements?: boolean;
}

export function systemElements(s: MbeSystem): Set<string> {
  const out = new Set<string>();
  for (const g of s.sources ?? []) for (const el of g.elements) out.add(el);
  return out;
}

export function systemClassTokens(s: MbeSystem): ClassFilterToken[] {
  return s.materialClasses.length ? s.materialClasses : [UNKNOWN];
}

export function matches(s: MbeSystem, site: Site, f: FilterState, opt: MatchOptions = {}): boolean {
  if (!opt.skipClasses && f.classes.size) {
    if (!systemClassTokens(s).some((c) => f.classes.has(c))) return false;
  }
  if (!opt.skipElements && f.elements.size) {
    const els = systemElements(s);
    for (const el of f.elements) if (!els.has(el)) return false;
  }
  const q = f.query.trim().toLowerCase();
  if (q) {
    const hay = [
      s.name,
      s.pi,
      s.group,
      site.institution,
      site.city,
      site.region,
      site.country,
      ...(s.materials ?? []),
      ...[...systemElements(s)],
    ]
      .filter(Boolean)
      .join(' ')
      .toLowerCase();
    if (!q.split(/\s+/).every((term) => hay.includes(term))) return false;
  }
  return true;
}

export function allElements(systems: MbeSystem[]): string[] {
  const set = new Set<string>();
  for (const s of systems) for (const el of systemElements(s)) set.add(el);
  return [...set].sort((a, b) => atomicNumber(a) - atomicNumber(b));
}

/* ---------- URL <-> state, so filtered views are shareable ---------- */

export function readStateFromUrl(): FilterState {
  const p = new URLSearchParams(location.search);
  const list = (k: string) => (p.get(k) ?? '').split(',').filter(Boolean);
  return {
    classes: new Set(list('class') as ClassFilterToken[]),
    elements: new Set(list('el')),
    query: p.get('q') ?? '',
    view: p.get('view') === 'world' ? 'world' : 'us',
  };
}

export function writeStateToUrl(f: FilterState): void {
  const p = new URLSearchParams(location.search);
  const set = (k: string, v: string) => (v ? p.set(k, v) : p.delete(k));
  set('class', [...f.classes].join(','));
  set('el', [...f.elements].join(','));
  set('q', f.query.trim());
  set('view', f.view === 'world' ? 'world' : '');
  const qs = p.toString();
  try {
    history.replaceState(null, '', qs ? `?${qs}` : location.pathname);
  } catch {
    /* sandboxed previews may block history */
  }
}
