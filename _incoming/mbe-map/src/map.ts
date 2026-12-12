import { select, type Selection } from 'd3-selection';
import { geoMercator, geoPath, type GeoProjection } from 'd3-geo';
import { zoom, zoomIdentity, type ZoomBehavior, type ZoomTransform } from 'd3-zoom';
import { arc, pie, type PieArcDatum } from 'd3-shape';
import 'd3-transition';
import { feature, mesh } from 'topojson-client';
import type { GeometryCollection, Topology } from 'topojson-specification';
import type { MbeSystem, Site } from './types';
import { classColor } from './taxonomy';
import { systemClassTokens, systemCount, totalSystems, type ViewName } from './filters';

export interface SiteGroup {
  site: Site;
  systems: MbeSystem[];
}

/** A URL to a TopoJSON file, or the already-parsed object. */
export type TopoSource = string | Topology;

export interface MapOptions {
  /** world-atlas countries-110m.json */
  world: TopoSource;
  /** us-atlas states-10m.json (lon/lat version, NOT the albers one) */
  us: TopoSource;
  /**
   * Optional lakes GeoJSON (e.g. Natural Earth ne_50m_lakes), drawn as water on top of land
   * so large lakes like the Great Lakes read as water instead of blank land.
   */
  lakes?: LakesSource;
  onSelect: (siteId: string) => void;
}

/** A URL to a GeoJSON FeatureCollection of lakes, or the already-parsed object. */
export type LakesSource = string | GeoJSON.FeatureCollection;

async function loadLakes(src: LakesSource | undefined): Promise<GeoJSON.FeatureCollection | null> {
  if (!src) return null;
  if (typeof src !== 'string') return src;
  try {
    const res = await fetch(src);
    if (!res.ok) throw new Error(`${res.status}`);
    return (await res.json()) as GeoJSON.FeatureCollection;
  } catch (err) {
    // Lakes are cosmetic: keep the map working without them.
    console.warn(`MBE map: could not load lakes from ${src}`, err);
    return null;
  }
}

type LngLatBox = [[number, number], [number, number]];

const W = 960;
const H = 540;
const VIEW_BOXES: Record<ViewName, LngLatBox> = {
  us: [[-125, 24], [-66.5, 49.5]],
  world: [[-180, -56], [180, 78]],
};

async function loadTopo(src: TopoSource): Promise<Topology> {
  if (typeof src !== 'string') return src;
  const res = await fetch(src);
  if (!res.ok) throw new Error(`Failed to load ${src}: ${res.status}`);
  return (await res.json()) as Topology;
}

type Arc = PieArcDatum<[string, number]>;

export class MbeMap {
  private svg: Selection<SVGSVGElement, unknown, null, undefined>;
  private layer: Selection<SVGGElement, unknown, null, undefined>;
  private markers: Selection<SVGGElement, unknown, null, undefined>;
  private projection: GeoProjection;
  private zoomer: ZoomBehavior<SVGSVGElement, unknown>;
  private tooltip: HTMLDivElement;
  private k = 1;
  private groups: SiteGroup[] = [];
  private selectedId: string | null = null;

  constructor(private host: HTMLElement, private opts: MapOptions) {
    this.projection = geoMercator().fitExtent(
      [[8, 8], [W - 8, H - 8]],
      { type: 'MultiPoint', coordinates: VIEW_BOXES.world } as GeoJSON.MultiPoint,
    );

    this.svg = select(host)
      .append('svg')
      .attr('class', 'mbe-svg')
      .attr('viewBox', `0 0 ${W} ${H}`)
      .attr('role', 'img')
      .attr('aria-label', 'Map of molecular beam epitaxy systems');
    this.svg.append('rect').attr('class', 'mbe-ocean').attr('width', W).attr('height', H);
    this.layer = this.svg.append('g');
    this.markers = this.svg.append('g').attr('class', 'mbe-markers');

    this.tooltip = document.createElement('div');
    this.tooltip.className = 'mbe-tooltip';
    this.tooltip.hidden = true;
    host.appendChild(this.tooltip);

    this.zoomer = zoom<SVGSVGElement, unknown>()
      .scaleExtent([1, 60])
      .translateExtent([[0, 0], [W, H]])
      .on('zoom', (e: { transform: ZoomTransform }) => this.onZoom(e.transform));
    this.svg.call(this.zoomer).on('dblclick.zoom', null);
  }

  async init(): Promise<void> {
    const [world, us, lakes] = await Promise.all([
      loadTopo(this.opts.world),
      loadTopo(this.opts.us),
      loadLakes(this.opts.lakes),
    ]);
    const path = geoPath(this.projection);

    const w = world as Topology<{ countries: GeometryCollection }>;
    const countries = feature(w, w.objects.countries).features.filter((f) => f.id !== '010'); // drop Antarctica
    this.layer
      .append('g')
      .selectAll('path')
      .data(countries)
      .join('path')
      .attr('class', 'mbe-country')
      .attr('d', path);

    const u = us as Topology<{ states: GeometryCollection }>;
    this.layer
      .append('path')
      .datum(mesh(u, u.objects.states, (a, b) => a !== b))
      .attr('class', 'mbe-state-border')
      .attr('d', path);

    // Lakes go on top so state/country lines running through them are covered, like the ocean.
    if (lakes) {
      this.layer
        .append('g')
        .attr('class', 'mbe-lakes')
        .selectAll('path')
        .data(lakes.features)
        .join('path')
        .attr('class', 'mbe-lake')
        .attr('d', path);
    }
  }

  update(groups: SiteGroup[]): void {
    this.groups = groups;
    const self = this;
    const sel = this.markers
      .selectAll<SVGGElement, SiteGroup>('g.mbe-marker')
      .data(groups, (d) => d.site.id);

    sel.exit().remove();

    const enter = sel
      .enter()
      .append('g')
      .attr('class', 'mbe-marker')
      .attr('tabindex', 0)
      .attr('role', 'button')
      .on('click', (_e: MouseEvent, d) => this.opts.onSelect(d.site.id))
      .on('keydown', (e: KeyboardEvent, d) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          this.opts.onSelect(d.site.id);
        }
      })
      .on('mouseenter focus', function (_e: Event, d) {
        self.showTip(this as SVGGElement, d);
      })
      .on('mouseleave blur', () => this.hideTip());
    enter.append('g').attr('class', 'mbe-marker-inner');

    const merged = enter.merge(sel);
    merged
      .attr('transform', (d) => this.markerTransform(d))
      .attr('aria-label', (d) => {
        const n = totalSystems(d.systems);
        return `${d.site.institution}: ${n} MBE system${n > 1 ? 's' : ''}`;
      })
      .classed('is-placeholder', (d) => d.systems.every((s) => s.placeholder))
      .classed('is-selected', (d) => d.site.id === this.selectedId);
    merged.select<SVGGElement>('.mbe-marker-inner').each(function (d) {
      drawDonut(select(this), d);
    });
    // Draw bigger clusters underneath smaller ones.
    merged.sort((a, b) => totalSystems(b.systems) - totalSystems(a.systems));
  }

  setSelected(siteId: string | null): void {
    this.selectedId = siteId;
    this.markers.selectAll<SVGGElement, SiteGroup>('g.mbe-marker').classed('is-selected', (d) => d.site.id === siteId);
  }

  setView(view: ViewName | 'fit'): void {
    let x0: number, y0: number, x1: number, y1: number;
    if (view === 'fit') {
      if (!this.groups.length) return;
      const pts = this.groups.map((g) => this.projection([g.site.lng, g.site.lat])!);
      x0 = Math.min(...pts.map((p) => p[0])) - 40;
      x1 = Math.max(...pts.map((p) => p[0])) + 40;
      y0 = Math.min(...pts.map((p) => p[1])) - 30;
      y1 = Math.max(...pts.map((p) => p[1])) + 30;
    } else {
      const [[lng0, lat0], [lng1, lat1]] = VIEW_BOXES[view];
      [x0, y1] = this.projection([lng0, lat0])!;
      [x1, y0] = this.projection([lng1, lat1])!;
    }
    this.zoomToBox(x0, y0, x1, y1, view === 'fit' ? 14 : 60);
  }

  /**
   * Bring a site into view, keeping it clear of an overlay (the detail panel) covering
   * `coveredRightPx` screen pixels on the right edge of the map.
   * zoomIn: zoom to at least 6x and center the site in the visible area.
   * Otherwise: keep the zoom level and only pan if the site would be hidden.
   */
  focusSite(siteId: string, coveredRightPx = 0, zoomIn = true): void {
    const g = this.groups.find((g) => g.site.id === siteId);
    if (!g) return;
    const [x, y] = this.projection([g.site.lng, g.site.lat])!;
    const visRight = this.visibleRight(coveredRightPx);
    const cx = visRight / 2;
    const cur = this.currentTransform();

    if (!zoomIn) {
      const [sx, sy] = cur.apply([x, y]);
      const margin = 30;
      if (sx > margin && sx < visRight - margin && sy > margin && sy < H - margin) return;
    }
    // At 1x the map can't pan (it already fills the frame), so zoom in a little to make room.
    const k = zoomIn ? Math.max(this.k, 6) : Math.max(cur.k, 2);
    const t = zoomIdentity.translate(cx, H / 2).scale(k).translate(-x, -y);
    this.svg.transition().duration(750).call(this.zoomer.transform, t);
  }

  /* ---------------- internals ---------------- */

  /**
   * Right edge (in viewBox units) of the part of the map not covered by an overlay of
   * `coveredRightPx` screen pixels. Falls back to the full width when the overlay covers
   * most of the map (e.g. phones, where the panel is nearly full-width).
   */
  private visibleRight(coveredRightPx: number): number {
    if (coveredRightPx <= 0) return W;
    const rect = (this.svg.node() as SVGSVGElement).getBoundingClientRect();
    if (!rect.width || !rect.height) return W;
    // viewBox uses the default "xMidYMid meet" scaling.
    const s = Math.min(rect.width / W, rect.height / H);
    const offsetX = (rect.width - W * s) / 2;
    const right = (rect.width - coveredRightPx - offsetX) / s;
    return right < W * 0.4 ? W : Math.min(W, right);
  }

  private zoomToBox(x0: number, y0: number, x1: number, y1: number, maxK: number): void {
    const k = Math.max(1, Math.min(maxK, 0.92 / Math.max((x1 - x0) / W, (y1 - y0) / H)));
    const t = zoomIdentity.translate(W / 2, H / 2).scale(k).translate(-(x0 + x1) / 2, -(y0 + y1) / 2);
    this.svg.transition().duration(750).call(this.zoomer.transform, t);
  }

  private onZoom(t: ZoomTransform): void {
    this.k = t.k;
    this.layer.attr('transform', t.toString());
    // Markers live outside the zoomed layer so they keep a constant on-screen size.
    this.markers
      .selectAll<SVGGElement, SiteGroup>('g.mbe-marker')
      .attr('transform', (d) => this.markerTransform(d, t));
    this.hideTip();
  }

  private markerTransform(d: SiteGroup, t?: ZoomTransform): string {
    const [x, y] = this.projection([d.site.lng, d.site.lat])!;
    const tr = t ?? this.currentTransform();
    const [sx, sy] = tr.apply([x, y]);
    return `translate(${sx},${sy})`;
  }

  private currentTransform(): ZoomTransform {
    const node = this.svg.node() as SVGSVGElement & { __zoom?: ZoomTransform };
    return node.__zoom ?? zoomIdentity;
  }

  private showTip(el: SVGGElement, d: SiteGroup): void {
    const hostRect = this.host.getBoundingClientRect();
    const r = el.getBoundingClientRect();
    const n = totalSystems(d.systems);
    this.tooltip.innerHTML = `<strong>${esc(d.site.institution)}</strong><span>${esc(
      [d.site.city, d.site.region, d.site.countryCode].filter(Boolean).join(', '),
    )}</span><span>${n} system${n > 1 ? 's' : ''} · click for details</span>`;
    this.tooltip.hidden = false;
    this.tooltip.style.left = `${r.left + r.width / 2 - hostRect.left}px`;
    this.tooltip.style.top = `${r.top - hostRect.top - 8}px`;
  }

  private hideTip(): void {
    this.tooltip.hidden = true;
  }
}

function drawDonut(g: Selection<SVGGElement, SiteGroup, null, undefined>, d: SiteGroup): void {
  g.selectAll('*').remove();
  const counts = new Map<string, number>();
  for (const s of d.systems)
    for (const c of systemClassTokens(s)) counts.set(c, (counts.get(c) ?? 0) + systemCount(s));

  const n = totalSystems(d.systems);
  const r = 10 + 2.5 * Math.sqrt(n);
  const arcs = pie<[string, number]>()
    .value((x) => x[1])
    .sort(null)([...counts]);
  const arcGen = arc<Arc>()
    .innerRadius(r * 0.52)
    .outerRadius(r)
    .padAngle(counts.size > 1 ? 0.05 : 0);

  g.append('circle').attr('class', 'mbe-marker-halo').attr('r', r + 2);
  g.selectAll('path')
    .data(arcs)
    .join('path')
    .attr('d', (a) => arcGen(a))
    .attr('fill', (a) => classColor(a.data[0]));
  g.append('circle').attr('class', 'mbe-marker-core').attr('r', r * 0.52);
  g.append('text').attr('class', 'mbe-marker-count').attr('dy', '0.35em').text(n);
}

export function esc(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
}
