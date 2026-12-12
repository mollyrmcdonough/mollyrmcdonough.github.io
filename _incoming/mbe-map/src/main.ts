import type { ClassFilterToken, Dataset, MbeSystem, Site } from './types';
import { UNKNOWN } from './types';
import {
  ACTINIDE_ROW,
  LANTHANIDE_ROW,
  MATERIAL_CLASSES,
  MAX_Z,
  SOURCE_KIND_LABEL,
  atomicNumber,
  classColor,
  classLabel,
  elementSymbol,
  periodicPosition,
} from './taxonomy';
import {
  allElements,
  allTools,
  matches,
  readStateFromUrl,
  systemClassTokens,
  systemCount,
  systemElements,
  totalSystems,
  writeStateToUrl,
  type FilterState,
} from './filters';
import { MbeMap, esc, type LakesSource, type SiteGroup, type TopoSource } from './map';

declare global {
  interface Window {
    /** Optional inlined data (used by the standalone preview build). */
    __MBE_DATA__?: Dataset;
    __MBE_TOPO__?: { world: TopoSource; us: TopoSource; lakes?: LakesSource };
  }
}

const $ = <T extends Element>(root: ParentNode, sel: string) => root.querySelector(sel) as T;

async function loadData(root: HTMLElement): Promise<Dataset> {
  if (window.__MBE_DATA__) return window.__MBE_DATA__;
  const res = await fetch(root.dataset.src ?? '/data/mbe-systems.json');
  return (await res.json()) as Dataset;
}

function validate(data: Dataset): void {
  const ids = new Set(data.sites.map((s) => s.id));
  for (const s of data.systems) {
    if (!ids.has(s.siteId)) console.warn(`[mbe-map] system "${s.id}" references unknown site "${s.siteId}"`);
  }
}

export async function mountMbeMap(root: HTMLElement): Promise<void> {
  const data = await loadData(root);
  validate(data);
  const sitesById = new Map<string, Site>(data.sites.map((s) => [s.id, s]));
  const state: FilterState = readStateFromUrl();
  let selectedSite: string | null = null;

  const els = {
    count: $<HTMLElement>(root, '[data-mbe="count"]'),
    search: $<HTMLInputElement>(root, '[data-mbe="search"]'),
    classes: $<HTMLElement>(root, '[data-mbe="classes"]'),
    elements: $<HTMLElement>(root, '[data-mbe="elements"]'),
    /** Optional: embeds without this container simply have no in situ filter. */
    tools: root.querySelector<HTMLElement>('[data-mbe="tools"]'),
    clear: $<HTMLButtonElement>(root, '[data-mbe="clear"]'),
    views: root.querySelectorAll<HTMLButtonElement>('[data-view]'),
    map: $<HTMLElement>(root, '[data-mbe="map"]'),
    detail: $<HTMLElement>(root, '[data-mbe="detail"]'),
    rows: $<HTMLTableSectionElement>(root, '[data-mbe="rows"]'),
    empty: $<HTMLElement>(root, '[data-mbe="empty"]'),
  };

  const topo = window.__MBE_TOPO__ ?? {
    world: root.dataset.worldTopo ?? 'https://cdn.jsdelivr.net/npm/world-atlas@2/countries-110m.json',
    us: root.dataset.usTopo ?? 'https://cdn.jsdelivr.net/npm/us-atlas@3/states-10m.json',
    lakes: root.dataset.lakes, // optional; no lakes layer if unset
  };
  const map = new MbeMap(els.map, { ...topo, onSelect: (id) => select(id) });
  await map.init();

  const siteOf = (s: MbeSystem) => sitesById.get(s.siteId)!;
  const visible = () => data.systems.filter((s) => sitesById.has(s.siteId) && matches(s, siteOf(s), state));

  /* ---------------- filter chips ---------------- */

  const classTokens: ClassFilterToken[] = [
    ...MATERIAL_CLASSES.map((c) => c.id).filter((id) => data.systems.some((s) => s.materialClasses.includes(id))),
    UNKNOWN,
  ];
  const elementList = allElements(data.systems);
  const toolList = allTools(data.systems);

  /**
   * The element filter laid out as a periodic table. Elements that appear in at least one
   * system are filter buttons; every other element is a faint, non-interactive cell so the
   * table keeps its familiar shape.
   */
  function periodicTableCells(elCounts: Map<string, number>): string {
    const inData = new Set(elementList);
    const knownZ = elementList.map(atomicNumber).filter((z) => z <= MAX_Z);
    const maxZ = Math.max(86, ...knownZ); // always show through period 6; period 7 only if used
    const cells: string[] = [];
    const at = (row: number, col: number) => `grid-row:${row};grid-column:${col}`;

    const button = (el: string, style: string, extra = '') => {
      const on = state.elements.has(el);
      const n = elCounts.get(el) ?? 0;
      return `<button type="button" class="mbe-el${extra}" style="${style}" data-el="${esc(el)}" aria-pressed="${on}"
        aria-label="${esc(el)}, ${n} systems" title="${esc(el)}: ${n} system${n === 1 ? '' : 's'}"
        ${!on && n === 0 ? 'disabled' : ''}>${esc(el)}</button>`;
    };

    for (let z = 1; z <= maxZ; z++) {
      const sym = elementSymbol(z);
      const pos = periodicPosition(z);
      if (!sym || !pos) continue;
      const f = pos.row >= LANTHANIDE_ROW ? ' mbe-pt-f' : '';
      cells.push(
        inData.has(sym)
          ? button(sym, at(pos.row, pos.col), f)
          : `<span class="mbe-pt-empty${f}" style="${at(pos.row, pos.col)}" aria-hidden="true">${sym}</span>`,
      );
    }
    // Group-3 markers pointing to the f-block rows.
    cells.push(`<span class="mbe-pt-marker" style="${at(6, 3)}" aria-hidden="true">57–71</span>`);
    if (maxZ > 86) cells.push(`<span class="mbe-pt-marker" style="${at(7, 3)}" aria-hidden="true">89–103</span>`);
    // Anything that isn't a recognised element symbol still gets a button, after the table.
    elementList
      .filter((el) => atomicNumber(el) > MAX_Z)
      .forEach((el, i) => cells.push(button(el, at(ACTINIDE_ROW + 1, i + 1), ' mbe-pt-f')));
    return cells.join('');
  }

  function renderChips(): void {
    // Faceted counts: how many systems would match if this chip were added.
    // Classes match ANY, so their counts ignore the other selected classes.
    // Elements must ALL match, so their counts include the elements already selected:
    // an element that never co-occurs with the current selection gets 0 and is disabled.
    const classCounts = new Map<string, number>();
    const elCounts = new Map<string, number>();
    const toolCounts = new Map<string, number>();
    for (const s of data.systems) {
      const site = siteOf(s);
      if (!site) continue;
      const k = systemCount(s);
      if (matches(s, site, state, { skipClasses: true }))
        for (const c of systemClassTokens(s)) classCounts.set(c, (classCounts.get(c) ?? 0) + k);
      if (matches(s, site, state))
        for (const e of systemElements(s)) elCounts.set(e, (elCounts.get(e) ?? 0) + k);
      // In situ techniques must ALL match, like elements.
      if (matches(s, site, state))
        for (const x of s.insitu ?? []) toolCounts.set(x, (toolCounts.get(x) ?? 0) + k);
    }

    els.classes.innerHTML = classTokens
      .map((id) => {
        const on = state.classes.has(id);
        const n = classCounts.get(id) ?? 0;
        const hint = MATERIAL_CLASSES.find((c) => c.id === id)?.hint ?? 'Material type not reported';
        return `<button type="button" class="mbe-chip" data-class="${esc(id)}" aria-pressed="${on}"
          title="${esc(hint)}" ${!on && n === 0 ? 'disabled' : ''}>
          <span class="mbe-swatch" style="--c:${classColor(id)}"></span>${esc(classLabel(id))}<span class="mbe-chip-n">${n}</span>
        </button>`;
      })
      .join('');

    els.elements.innerHTML = periodicTableCells(elCounts);

    if (els.tools)
      els.tools.innerHTML = toolList
        .map((x) => {
          const on = state.tools.has(x);
          const n = toolCounts.get(x) ?? 0;
          return `<button type="button" class="mbe-chip" data-tool="${esc(x)}" aria-pressed="${on}"
            ${!on && n === 0 ? 'disabled' : ''}>${esc(x)}<span class="mbe-chip-n">${n}</span></button>`;
        })
        .join('');

    const active = state.classes.size + state.elements.size + state.tools.size + (state.query ? 1 : 0);
    els.clear.hidden = active === 0;
  }

  /* ---------------- list + detail ---------------- */

  function websiteCell(s: MbeSystem): string {
    if (!s.url) return '<span class="mbe-muted">—</span>';
    let host = s.url;
    try { host = new URL(s.url).hostname.replace(/^www\./, ''); } catch { /* keep raw URL */ }
    return `<a class="mbe-weblink" href="${esc(s.url)}" target="_blank" rel="noopener">${esc(host)}</a>`;
  }

  function sourcesSummary(s: MbeSystem): string {
    const list = [...systemElements(s)];
    if (!list.length) return '<span class="mbe-unreported mbe-unreported-inline">not reported</span>';
    // Same element tags as the detail panel, highlighted when they match the element filter.
    return `<div class="mbe-el-tags">${list
      .map((e) => `<span class="mbe-el-tag${state.elements.has(e) ? ' is-hit' : ''}">${esc(e)}</span>`)
      .join('')}</div>`;
  }

  /** "×N" badge for an entry that stands for N systems; empty for a single system. */
  function qtyBadge(s: MbeSystem): string {
    const n = systemCount(s);
    return n > 1 ? ` <span class="mbe-qty" title="${n} systems in this entry">×${n}</span>` : '';
  }

  function classPills(s: MbeSystem): string {
    return systemClassTokens(s)
      .map((c) => `<span class="mbe-pill" style="--c:${classColor(c)}">${esc(classLabel(c))}</span>`)
      .join('');
  }

  function renderList(systems: MbeSystem[]): void {
    const sorted = [...systems].sort((a, b) => {
      const sa = siteOf(a), sb = siteOf(b);
      return (
        Number(sb.countryCode === 'US') - Number(sa.countryCode === 'US') ||
        sa.country.localeCompare(sb.country) ||
        sa.institution.localeCompare(sb.institution) ||
        a.name.localeCompare(b.name)
      );
    });
    els.rows.innerHTML = sorted
      .map((s) => {
        const site = siteOf(s);
        return `<tr data-site="${esc(site.id)}" class="${s.placeholder ? 'is-placeholder' : ''}">
          <td><button type="button" class="mbe-linkbtn" data-site="${esc(site.id)}">${italicizeLatin(esc(s.name))}</button>${qtyBadge(s)}
            ${s.placeholder ? '<span class="mbe-badge">placeholder</span>' : ''}</td>
          <td>${websiteCell(s)}</td>
          <td>${esc(site.institution)}<div class="mbe-muted">${esc(
            [site.city, site.region, site.country].filter(Boolean).join(', '),
          )}</div></td>
          <td>${classPills(s)}</td>
          <td>${sourcesSummary(s)}</td>
        </tr>`;
      })
      .join('');
    els.empty.hidden = systems.length > 0;
  }

  function renderDetail(): void {
    if (!selectedSite) {
      els.detail.hidden = true;
      return;
    }
    const site = sitesById.get(selectedSite)!;
    const all = data.systems.filter((s) => s.siteId === site.id);
    const shown = all.filter((s) => matches(s, site, state));
    const hiddenN = totalSystems(all) - totalSystems(shown);

    els.detail.innerHTML = `
      <header class="mbe-detail-head">
        <div>
          <h3>${esc(site.institution)}</h3>
          <p class="mbe-muted">${esc([site.city, site.region, site.country].filter(Boolean).join(', '))}</p>
        </div>
        <button type="button" class="mbe-icon-btn" data-mbe="close" aria-label="Close details">×</button>
      </header>
      <div class="mbe-detail-body">
        ${shown
          .map(
            (s) => `<article class="mbe-system">
              <h4>${s.url ? `<a href="${esc(s.url)}" target="_blank" rel="noopener">${italicizeLatin(esc(s.name))}</a>` : italicizeLatin(esc(s.name))}${qtyBadge(s)}
                ${s.placeholder ? '<span class="mbe-badge">placeholder</span>' : ''}</h4>
              ${s.pi ? `<p class="mbe-pi">${esc(s.pi)}${s.group ? ` · ${esc(s.group)}` : ''}</p>` : ''}
              <div class="mbe-pills">${classPills(s)}</div>
              ${
                s.materials?.length
                  ? `<p class="mbe-label">Materials grown</p><p class="mbe-materials">${s.materials
                      .map((m) => `<span>${formatFormula(m)}</span>`)
                      .join('')}</p>`
                  : ''
              }
              ${
                s.insitu?.length
                  ? `<p class="mbe-label"><i>In situ</i> characterization</p><div class="mbe-el-tags mbe-insitu">${s.insitu
                      .map((x) => `<span class="mbe-el-tag${state.tools.has(x) ? ' is-hit' : ''}">${esc(x)}</span>`)
                      .join('')}</div>`
                  : ''
              }
              ${
                s.sources?.length
                  ? `<dl class="mbe-sources">${s.sources
                      .map(
                        (g) => `<dt>${esc(SOURCE_KIND_LABEL[g.kind])}</dt><dd>${g.elements
                          .map(
                            (e) => `<span class="mbe-el-tag${state.elements.has(e) ? ' is-hit' : ''}">${esc(e)}</span>`,
                          )
                          .join('')}</dd>`,
                      )
                      .join('')}</dl>`
                  : '<p class="mbe-unreported">Source configuration not reported</p>'
              }
              ${s.lastVerified ? `<p class="mbe-muted mbe-small">Last verified ${esc(s.lastVerified)}</p>` : ''}
            </article>`,
          )
          .join('')}
        ${hiddenN ? `<p class="mbe-muted mbe-small">${hiddenN} more system${hiddenN > 1 ? 's' : ''} here hidden by your filters.</p>` : ''}
      </div>`;
    els.detail.hidden = false;
  }

  /* ---------------- orchestration ---------------- */

  function render(): void {
    const systems = visible();
    const groups = new Map<string, SiteGroup>();
    for (const s of systems) {
      const site = siteOf(s);
      if (!groups.has(site.id)) groups.set(site.id, { site, systems: [] });
      groups.get(site.id)!.systems.push(s);
    }
    if (selectedSite && !groups.has(selectedSite)) selectedSite = null;

    map.update([...groups.values()]);
    map.setSelected(selectedSite);
    renderChips();
    renderList(systems);
    renderDetail();
    els.views.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.view === state.view)));
    els.count.textContent = `${totalSystems(systems)} of ${totalSystems(data.systems)} systems · ${groups.size} site${
      groups.size === 1 ? '' : 's'
    }`;
    writeStateToUrl(state);
  }

  function select(siteId: string | null, focus = false): void {
    selectedSite = siteId;
    map.setSelected(siteId);
    renderDetail();
    if (!siteId) return;
    // Keep the selected site out from under the detail panel (which overlays the map's right side).
    const covered = els.detail.hidden
      ? 0
      : els.map.getBoundingClientRect().right - els.detail.getBoundingClientRect().left;
    map.focusSite(siteId, covered, focus);
  }

  /* ---------------- events ---------------- */

  els.classes.addEventListener('click', (e) => {
    const btn = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-class]');
    if (!btn) return;
    const id = btn.dataset.class as ClassFilterToken;
    state.classes.has(id) ? state.classes.delete(id) : state.classes.add(id);
    render();
  });

  els.elements.addEventListener('click', (e) => {
    const btn = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-el]');
    if (!btn) return;
    const el = btn.dataset.el!;
    state.elements.has(el) ? state.elements.delete(el) : state.elements.add(el);
    render();
  });

  els.tools?.addEventListener('click', (e) => {
    const btn = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-tool]');
    if (!btn) return;
    const x = btn.dataset.tool!;
    state.tools.has(x) ? state.tools.delete(x) : state.tools.add(x);
    render();
  });

  let t: number | undefined;
  els.search.value = state.query;
  els.search.addEventListener('input', () => {
    clearTimeout(t);
    t = window.setTimeout(() => {
      state.query = els.search.value;
      render();
    }, 120);
  });

  els.clear.addEventListener('click', () => {
    state.classes.clear();
    state.elements.clear();
    state.tools.clear();
    state.query = els.search.value = '';
    render();
  });

  els.views.forEach((b) =>
    b.addEventListener('click', () => {
      const v = b.dataset.view as 'us' | 'world' | 'fit';
      if (v !== 'fit') state.view = v;
      map.setView(v);
      render();
    }),
  );

  els.detail.addEventListener('click', (e) => {
    if ((e.target as HTMLElement).closest('[data-mbe="close"]')) select(null);
  });
  root.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && selectedSite) select(null);
  });

  els.rows.addEventListener('click', (e) => {
    const btn = (e.target as HTMLElement).closest<HTMLElement>('[data-site]');
    if (!btn || !(e.target as HTMLElement).closest('button')) return;
    select(btn.dataset.site!, true);
    els.map.scrollIntoView({ behavior: 'smooth', block: 'center' });
  });

  render();
  map.setView(state.view);
}

/**
 * Subscripts stoichiometry in a formula: only numbers that directly follow an element symbol
 * or a closing bracket ("Bi2Se3", "(Al,Ga)2O3", "In0.75Ga0.25As"). Numbers that start a word
 * ("2D materials", "3d metals", "Si(001)") stay as they are.
 */
function formatFormula(f: string): string {
  return italicizeLatin(esc(f).replace(/(?<=[A-Za-z)\]δ])(\d+(?:\.\d+)?)/g, '<sub>$1</sub>'));
}

/** Sets Latin phrases such as "in situ" in italics. Takes already-escaped HTML. */
function italicizeLatin(html: string): string {
  return html.replace(/\bin[ -]situ\b/gi, (m) => `<i>${m}</i>`);
}

document.querySelectorAll<HTMLElement>('[data-mbe-map]').forEach((root) => {
  mountMbeMap(root).catch((err) => {
    console.error(err);
    root.insertAdjacentHTML('beforeend', '<p class="mbe-error">The MBE map failed to load.</p>');
  });
});
