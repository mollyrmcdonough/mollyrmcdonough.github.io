import {
  BINARIES, FAMILY_META, FAMILY_ORDER, PRESETS, SUBSTRATES, TERNARIES,
  Binary, Family, Ternary, Valley,
} from "./data";
import {
  BIN, binaryGap, energyFromNm, formatWavelength, formulaFor, latticeAt,
  plotLattice, sampleTernary, segmentByValley, wavelengthNm, wavelengthToRGB, AlloyPoint,
} from "./physics";

/* ───────────────────────── helpers ───────────────────────── */

const SVGNS = "http://www.w3.org/2000/svg";
type Attrs = Record<string, string | number | undefined>;

function s<K extends keyof SVGElementTagNameMap>(tag: K, attrs: Attrs = {}, parent?: Element): SVGElementTagNameMap[K] {
  const n = document.createElementNS(SVGNS, tag);
  for (const k in attrs) if (attrs[k] !== undefined) n.setAttribute(k, String(attrs[k]));
  parent?.appendChild(n);
  return n;
}

function h<K extends keyof HTMLElementTagNameMap>(tag: K, props: Partial<HTMLElementTagNameMap[K]> & { cls?: string } = {}, parent?: Element): HTMLElementTagNameMap[K] {
  const n = document.createElement(tag);
  const { cls, ...rest } = props as any;
  if (cls) n.className = cls;
  Object.assign(n, rest);
  parent?.appendChild(n);
  return n;
}

function niceTicks(min: number, max: number, count: number): number[] {
  const span = max - min;
  if (span <= 0) return [min];
  const raw = span / count;
  const mag = Math.pow(10, Math.floor(Math.log10(raw)));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((st) => span / st <= count) ?? 10 * mag;
  const out: number[] = [];
  for (let v = Math.ceil(min / step) * step; v <= max + 1e-9; v += step) out.push(+v.toFixed(10));
  return out;
}

const decimals = (ticks: number[]) => {
  if (ticks.length < 2) return 1;
  const st = ticks[1] - ticks[0];
  return Math.max(0, Math.min(3, -Math.floor(Math.log10(st) + 1e-9)));
};

const easeOut = (t: number) => 1 - Math.pow(1 - t, 3);
const famVar = (f: Family) => `var(--bge-fam-${f})`;

interface Domain { x0: number; x1: number; y0: number; y1: number }

interface Hit {
  sx: number; sy: number;
  kind: "binary" | "alloy";
  id: string;
  x?: number;
  aTrue: number; aPlot: number; Eg: number; valley: Valley; direct: boolean;
  structure: Binary["structure"];
}

const WAVELENGTH_TICKS = [200, 250, 300, 350, 400, 450, 500, 600, 700, 800, 1000, 1200, 1500, 2000, 2500, 3000, 4000, 5000, 7000, 10000, 15000, 20000];
const MARGIN = { top: 18, right: 72, bottom: 50, left: 58 };
const FULL: Domain = { x0: 4.3, x1: 6.7, y0: 0, y1: 6.5 };

let uidCounter = 0;

/* ───────────────────────── component ───────────────────────── */

export class BandgapExplorer {
  private uid = `bge${++uidCounter}`;
  private root: HTMLElement;
  private svg!: SVGSVGElement;
  private tip!: HTMLDivElement;
  private chartBox!: HTMLDivElement;
  private readout!: HTMLDivElement;
  private tableBody!: HTMLTableSectionElement;
  private tempLabel!: HTMLOutputElement;
  private lockBox!: HTMLInputElement;
  private sidePanel!: HTMLElement;

  private selected = new Set<string>();
  private alloysOn = new Set<string>(TERNARIES.filter((t) => t.defaultOn !== false).map((t) => t.id));
  private substrates = new Set<string>(SUBSTRATES.filter((x) => x.defaultOn).map((x) => x.id));
  private T = 300;
  private locked = false;
  private pinned: Hit[] = [];

  private dom: Domain = { ...FULL };
  private W = 800;
  private H = 520;
  private anim = 0;
  private hits: Hit[] = [];
  private hover: Hit | null = null;
  private brush: { x: number; y: number; x2: number; y2: number } | null = null;
  private reduceMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;

  constructor(root: HTMLElement) {
    this.root = root;
    PRESETS[0].binaries.forEach((id) => this.selected.add(id));
    this.build();
    this.dom = this.fitDomain();
    new ResizeObserver(() => this.resize()).observe(this.chartBox);
    this.resize();
    this.syncControls();
    this.fillTable();
  }

  /* ─────────── layout & controls ─────────── */

  private build() {
    const r = this.root;
    r.classList.add("bge");
    r.innerHTML = "";

    const head = h("header", { cls: "bge-head" }, r);
    const titles = h("div", {}, head);
    h("h2", { cls: "bge-title", textContent: "Band gap vs. lattice constant" }, titles);
    h("p", {
      cls: "bge-sub",
      textContent: "III–V binaries and ternary alloys. Hover a curve for composition, gap and lattice mismatch; click to pin; drag on the plot to zoom.",
    }, titles);
    const presets = h("div", { cls: "bge-presets", role: "group" } as any, head);
    presets.setAttribute("aria-label", "Presets");
    PRESETS.forEach((p) => {
      const b = h("button", { cls: "bge-btn", type: "button", textContent: p.label }, presets);
      b.addEventListener("click", () => {
        this.selected = new Set(p.binaries);
        if (p.substrates) this.substrates = new Set(p.substrates);
        this.locked = false;
        this.update();
      });
    });

    const body = h("div", { cls: "bge-body" }, r);
    this.sidePanel = h("aside", { cls: "bge-side" }, body);
    this.buildSide();

    const main = h("div", { cls: "bge-main" }, body);
    const bar = h("div", { cls: "bge-toolbar" }, main);
    this.buildLegend(bar);
    const actions = h("div", { cls: "bge-actions" }, bar);
    const fit = h("button", { cls: "bge-btn", type: "button", textContent: "Fit to selection" }, actions);
    fit.addEventListener("click", () => { this.locked = false; this.update(); });
    const lockLbl = h("label", { cls: "bge-check" }, actions);
    this.lockBox = h("input", { type: "checkbox" }, lockLbl);
    lockLbl.append(" Lock axes");
    this.lockBox.addEventListener("change", () => { this.locked = this.lockBox.checked; if (!this.locked) this.update(); });

    this.chartBox = h("div", { cls: "bge-chart" }, main);
    this.svg = s("svg", { class: "bge-svg", role: "img", "aria-label": "Band gap energy versus lattice constant for III-V semiconductors" }, this.chartBox);
    this.tip = h("div", { cls: "bge-tip", role: "status" }, this.chartBox);
    this.tip.hidden = true;
    this.bindPointer();

    this.readout = h("div", { cls: "bge-readout" }, main);

    const det = h("details", { cls: "bge-table" }, main);
    h("summary", { textContent: "Data table (binaries at current temperature)" }, det);
    const table = h("table", {}, det);
    table.innerHTML = "<thead><tr><th>Material</th><th>Structure</th><th>a (Å)</th><th>E<sub>g</sub> (eV)</th><th>Valley</th><th>λ<sub>g</sub></th></tr></thead>";
    this.tableBody = h("tbody", {}, table);

    const foot = h("p", { cls: "bge-foot" }, main);
    foot.innerHTML =
      "Parameters: Vurgaftman, Meyer &amp; Ram-Mohan, <i>J. Appl. Phys.</i> 89, 5815 (2001); nitrides from Vurgaftman &amp; Meyer, <i>J. Appl. Phys.</i> 94, 3675 (2003). " +
      "Gaps from Varshni fits; alloys use Vegard's law for <i>a</i> and quadratic bowing per valley (Γ, X, L). " +
      "Wurtzite nitrides are plotted at the cubic-equivalent <i>a</i>√2. Solid = direct (Γ) gap, dashed = indirect (X or L). Unstrained bulk values.";
  }

  private buildSide() {
    const side = this.sidePanel;
    side.innerHTML = "";

    for (const fam of FAMILY_ORDER) {
      const grp = h("fieldset", { cls: "bge-fam" }, side);
      grp.dataset.family = fam;
      const legend = h("legend", {}, grp);
      const lbl = h("label", { cls: "bge-check" }, legend);
      const box = h("input", { type: "checkbox" }, lbl);
      box.dataset.familyToggle = fam;
      h("span", { cls: "bge-swatch" }, lbl).style.background = famVar(fam);
      lbl.append(" " + FAMILY_META[fam].label);
      box.addEventListener("change", () => {
        BINARIES.filter((b) => b.family === fam).forEach((b) => (box.checked ? this.selected.add(b.id) : this.selected.delete(b.id)));
        this.update();
      });
      const chips = h("div", { cls: "bge-chips" }, grp);
      BINARIES.filter((b) => b.family === fam).forEach((b) => {
        const c = h("button", { cls: "bge-chip", type: "button", textContent: b.id }, chips);
        c.dataset.binary = b.id;
        c.style.setProperty("--chip", famVar(fam));
        c.addEventListener("click", () => {
          this.selected.has(b.id) ? this.selected.delete(b.id) : this.selected.add(b.id);
          this.update();
        });
      });
    }

    const alloys = h("details", { cls: "bge-alloys" }, side);
    h("summary", { textContent: "Ternary alloys" }, alloys);
    h("p", { cls: "bge-hint", textContent: "Shown when both end-point binaries are selected." }, alloys);
    const list = h("div", { cls: "bge-alloy-list" }, alloys);
    TERNARIES.forEach((t) => {
      const lbl = h("label", { cls: "bge-check" }, list);
      const box = h("input", { type: "checkbox" }, lbl);
      box.dataset.alloy = t.id;
      const span = h("span", {}, lbl);
      span.innerHTML = " " + t.formula.replace("{x}", "x").replace("{1-x}", "1−x");
      if (t.note) lbl.title = t.note;
      box.addEventListener("change", () => {
        box.checked ? this.alloysOn.add(t.id) : this.alloysOn.delete(t.id);
        this.update();
      });
    });

    const subs = h("fieldset", { cls: "bge-fam" }, side);
    h("legend", { textContent: "Substrate guides" }, subs);
    const subChips = h("div", { cls: "bge-chips" }, subs);
    SUBSTRATES.forEach((sb) => {
      const c = h("button", { cls: "bge-chip bge-chip-sub", type: "button", textContent: sb.id }, subChips);
      c.dataset.substrate = sb.id;
      c.addEventListener("click", () => {
        this.substrates.has(sb.id) ? this.substrates.delete(sb.id) : this.substrates.add(sb.id);
        this.syncControls();
        this.render();
      });
    });

    const temp = h("fieldset", { cls: "bge-fam" }, side);
    h("legend", { textContent: "Temperature" }, temp);
    const row = h("div", { cls: "bge-temp" }, temp);
    const range = h("input", { type: "range", min: "0", max: "600", step: "5", value: String(this.T) }, row);
    range.setAttribute("aria-label", "Temperature in kelvin");
    this.tempLabel = h("output", { textContent: `${this.T} K` }, row);
    range.addEventListener("input", () => {
      this.T = +range.value;
      this.tempLabel.textContent = `${this.T} K`;
      this.fillTable();
      if (!this.locked) this.dom = this.fitDomain(); // follow the shift without animating every tick
      this.render();
    });
  }

  private buildLegend(bar: HTMLElement) {
    const lg = h("div", { cls: "bge-legend" }, bar);
    FAMILY_ORDER.filter((f) => f !== "groupIV").forEach((f) => {
      const it = h("span", { cls: "bge-legend-item" }, lg);
      h("span", { cls: "bge-swatch" }, it).style.background = famVar(f);
      it.append(FAMILY_META[f].label);
    });
    const d = h("span", { cls: "bge-legend-item" }, lg);
    d.innerHTML = `<svg width="26" height="10" aria-hidden="true"><line x1="1" y1="5" x2="25" y2="5" stroke="currentColor" stroke-width="2"/></svg>Direct`;
    const i = h("span", { cls: "bge-legend-item" }, lg);
    i.innerHTML = `<svg width="26" height="10" aria-hidden="true"><line x1="1" y1="5" x2="25" y2="5" stroke="currentColor" stroke-width="2" stroke-dasharray="5 4"/></svg>Indirect`;
  }

  private syncControls() {
    this.root.querySelectorAll<HTMLButtonElement>("[data-binary]").forEach((c) => c.setAttribute("aria-pressed", String(this.selected.has(c.dataset.binary!))));
    this.root.querySelectorAll<HTMLButtonElement>("[data-substrate]").forEach((c) => c.setAttribute("aria-pressed", String(this.substrates.has(c.dataset.substrate!))));
    this.root.querySelectorAll<HTMLInputElement>("[data-family-toggle]").forEach((box) => {
      const ids = BINARIES.filter((b) => b.family === box.dataset.familyToggle).map((b) => b.id);
      const n = ids.filter((id) => this.selected.has(id)).length;
      box.checked = n === ids.length;
      box.indeterminate = n > 0 && n < ids.length;
    });
    this.root.querySelectorAll<HTMLInputElement>("[data-alloy]").forEach((box) => {
      const t = TERNARIES.find((x) => x.id === box.dataset.alloy)!;
      box.checked = this.alloysOn.has(t.id);
      const avail = this.selected.has(t.A) && this.selected.has(t.B);
      box.disabled = !avail;
      box.parentElement!.classList.toggle("is-off", !avail);
    });
    this.lockBox.checked = this.locked;
  }

  /** Selection changed: refresh controls, then auto-zoom (unless locked). */
  private update() {
    this.syncControls();
    this.fillTable();
    if (this.locked) this.render();
    else this.animateTo(this.fitDomain());
  }

  /* ─────────── geometry ─────────── */

  private visibleAlloys(): Ternary[] {
    return TERNARIES.filter((t) => this.alloysOn.has(t.id) && this.selected.has(t.A) && this.selected.has(t.B));
  }

  private fitDomain(): Domain {
    const xs: number[] = [];
    const ys: number[] = [];
    for (const id of this.selected) {
      const b = BIN.get(id)!;
      xs.push(plotLattice(latticeAt(b, this.T), b.structure));
      ys.push(binaryGap(b, this.T).Eg);
    }
    for (const t of this.visibleAlloys()) for (const p of sampleTernary(t, this.T, 40)) { xs.push(p.aPlot); ys.push(p.gap.Eg); }
    if (!xs.length) return { ...FULL };
    let x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
    const px = Math.max((x1 - x0) * 0.08, 0.06);
    const py = Math.max((y1 - y0) * 0.1, 0.15);
    return { x0: x0 - px, x1: x1 + px, y0: Math.max(0, y0 - py), y1: y1 + py };
  }

  private animateTo(target: Domain) {
    cancelAnimationFrame(this.anim);
    if (this.reduceMotion) { this.dom = target; this.render(); return; }
    const from = { ...this.dom };
    const t0 = performance.now();
    const dur = 550;
    const step = (now: number) => {
      const k = easeOut(Math.min(1, (now - t0) / dur));
      this.dom = {
        x0: from.x0 + (target.x0 - from.x0) * k,
        x1: from.x1 + (target.x1 - from.x1) * k,
        y0: from.y0 + (target.y0 - from.y0) * k,
        y1: from.y1 + (target.y1 - from.y1) * k,
      };
      this.render();
      if (k < 1) this.anim = requestAnimationFrame(step);
    };
    this.anim = requestAnimationFrame(step);
  }

  private resize() {
    const w = this.chartBox.clientWidth || 800;
    this.W = w;
    this.H = Math.round(Math.min(620, Math.max(360, w * 0.64)));
    this.svg.setAttribute("viewBox", `0 0 ${this.W} ${this.H}`);
    this.svg.setAttribute("width", String(this.W));
    this.svg.setAttribute("height", String(this.H));
    this.render();
  }

  private sx = (a: number) => MARGIN.left + ((a - this.dom.x0) / (this.dom.x1 - this.dom.x0)) * (this.W - MARGIN.left - MARGIN.right);
  private sy = (E: number) => this.H - MARGIN.bottom - ((E - this.dom.y0) / (this.dom.y1 - this.dom.y0)) * (this.H - MARGIN.top - MARGIN.bottom);
  private ix = (px: number) => this.dom.x0 + ((px - MARGIN.left) / (this.W - MARGIN.left - MARGIN.right)) * (this.dom.x1 - this.dom.x0);
  private iy = (py: number) => this.dom.y0 + ((this.H - MARGIN.bottom - py) / (this.H - MARGIN.top - MARGIN.bottom)) * (this.dom.y1 - this.dom.y0);

  /* ─────────── rendering ─────────── */

  private render() {
    const svg = this.svg;
    svg.innerHTML = "";
    this.hits = [];
    const { W, H } = this;
    const L = MARGIN.left, R = W - MARGIN.right, Tp = MARGIN.top, B = H - MARGIN.bottom;
    const id = (n: string) => `${this.uid}-${n}`;

    const defs = s("defs", {}, svg);
    const clip = s("clipPath", { id: id("clip") }, defs);
    s("rect", { x: L, y: Tp, width: R - L, height: B - Tp }, clip);

    // Visible-spectrum band (380–750 nm)
    const yV = this.sy(energyFromNm(380)), yR = this.sy(energyFromNm(750));
    const grad = s("linearGradient", { id: id("vis"), gradientUnits: "userSpaceOnUse", x1: 0, y1: yV, x2: 0, y2: yR }, defs);
    for (let nm = 380; nm <= 750; nm += 10) {
      const off = (this.sy(energyFromNm(nm)) - yV) / (yR - yV);
      s("stop", { offset: off.toFixed(4), style: `stop-color:${wavelengthToRGB(nm)}` }, grad);
    }

    const plot = s("g", { "clip-path": `url(#${id("clip")})` }, svg);
    s("rect", { x: L, y: yV, width: R - L, height: yR - yV, fill: `url(#${id("vis")})`, class: "bge-band" }, plot);

    // Grid
    const xt = niceTicks(this.dom.x0, this.dom.x1, Math.max(4, Math.round((R - L) / 90)));
    const yt = niceTicks(this.dom.y0, this.dom.y1, Math.max(4, Math.round((B - Tp) / 60)));
    const grid = s("g", { class: "bge-grid" }, svg);
    xt.forEach((v) => s("line", { x1: this.sx(v), x2: this.sx(v), y1: Tp, y2: B }, grid));
    yt.forEach((v) => s("line", { x1: L, x2: R, y1: this.sy(v), y2: this.sy(v) }, grid));
    svg.insertBefore(grid, plot);

    // Substrate guides
    const subG = s("g", { class: "bge-subs" }, plot);
    const subXs = [...this.substrates]
      .map((sid) => { const b = BIN.get(sid)!; return { sid, x: this.sx(plotLattice(latticeAt(b, this.T), b.structure)) }; })
      .filter((d) => d.x >= L && d.x <= R)
      .sort((a, b) => a.x - b.x);
    let prevX = -Infinity, row = 0;
    for (const { sid, x } of subXs) {
      row = x - prevX < 40 ? row + 1 : 0; // stagger labels of nearby substrates
      prevX = x;
      s("line", { x1: x, x2: x, y1: Tp, y2: B }, subG);
      const t = s("text", { x: x + 4, y: Tp + 12 + row * 13 }, subG);
      t.textContent = sid;
    }

    // Alloy curves
    const curves = s("g", { class: "bge-curves" }, plot);
    for (const t of this.visibleAlloys()) {
      const A = BIN.get(t.A)!, Bb = BIN.get(t.B)!;
      const pts = sampleTernary(t, this.T);
      let stroke = famVar(A.family);
      if (A.family !== Bb.family) {
        const g = s("linearGradient", {
          id: id(`g-${t.id}`), gradientUnits: "userSpaceOnUse",
          x1: this.sx(pts[0].aPlot), y1: this.sy(pts[0].gap.Eg),
          x2: this.sx(pts[pts.length - 1].aPlot), y2: this.sy(pts[pts.length - 1].gap.Eg),
        }, defs);
        s("stop", { offset: 0, style: `stop-color:${famVar(Bb.family)}` }, g);
        s("stop", { offset: 1, style: `stop-color:${famVar(A.family)}` }, g);
        stroke = `url(#${id(`g-${t.id}`)})`;
      }
      const isHover = this.hover?.kind === "alloy" && this.hover.id === t.id;
      for (const seg of segmentByValley(pts)) {
        const d = seg.pts.map((p, i) => `${i ? "L" : "M"}${this.sx(p.aPlot).toFixed(1)},${this.sy(p.gap.Eg).toFixed(1)}`).join("");
        s("path", { d, class: "bge-halo" }, curves);
        s("path", {
          d, class: `bge-curve${isHover ? " is-hover" : ""}`, stroke,
          "stroke-dasharray": seg.valley === "Γ" ? undefined : "5 4",
        }, curves);
      }
      pts.forEach((p) => this.hits.push(this.alloyHit(t, p)));
    }

    // Binary points & labels
    const pg = s("g", { class: "bge-points" }, plot);
    const labels = s("g", { class: "bge-labels" }, svg);
    for (const bid of this.selected) {
      const b = BIN.get(bid)!;
      const g = binaryGap(b, this.T);
      const a = latticeAt(b, this.T);
      const ap = plotLattice(a, b.structure);
      const x = this.sx(ap), y = this.sy(g.Eg);
      s("circle", {
        cx: x, cy: y, r: 5, class: "bge-pt",
        style: g.direct ? `fill:${famVar(b.family)};stroke:var(--bge-surface)` : `fill:var(--bge-surface);stroke:${famVar(b.family)}`,
      }, pg);
      if (x >= L && x <= R && y >= Tp && y <= B) {
        // Labels live outside the clip so they never get cut; flip them inward near the edges.
        let [dx, dy] = b.label ?? [8, -8];
        const wTxt = b.id.length * 7.5;
        if (dx >= 0 && x + dx + wTxt > R - 2) dx = -Math.abs(dx) - 2;
        if (dx < 0 && x + dx - wTxt < L + 2) dx = Math.abs(dx);
        if (y + dy < Tp + 12) dy = 16;
        if (y + dy > B - 4) dy = -8;
        const lab = s("text", { x: x + dx, y: y + dy, class: "bge-label", "text-anchor": dx < 0 ? "end" : "start" }, labels);
        lab.textContent = b.id;
      }
      this.hits.push({ sx: x, sy: y, kind: "binary", id: bid, aTrue: a, aPlot: ap, Eg: g.Eg, valley: g.valley, direct: g.direct, structure: b.structure });
    }

    // Pinned markers
    const pinG = s("g", { class: "bge-pins" }, plot);
    this.pinned.forEach((p, i) => {
      const x = this.sx(p.aPlot), y = this.sy(p.Eg);
      s("circle", { cx: x, cy: y, r: 7, class: "bge-pin" }, pinG);
      const n = s("text", { x: x + 9, y: y + 14, class: "bge-pin-n" }, pinG);
      n.textContent = String(i + 1);
    });

    // Axes
    const ax = s("g", { class: "bge-axis" }, svg);
    s("line", { x1: L, x2: R, y1: B, y2: B }, ax);
    s("line", { x1: L, x2: L, y1: Tp, y2: B }, ax);
    s("line", { x1: R, x2: R, y1: Tp, y2: B }, ax);
    const dx = decimals(xt), dy = decimals(yt);
    xt.forEach((v) => {
      s("line", { x1: this.sx(v), x2: this.sx(v), y1: B, y2: B + 5 }, ax);
      s("text", { x: this.sx(v), y: B + 19, "text-anchor": "middle" }, ax).textContent = v.toFixed(dx);
    });
    yt.forEach((v) => {
      s("line", { x1: L - 5, x2: L, y1: this.sy(v), y2: this.sy(v) }, ax);
      s("text", { x: L - 8, y: this.sy(v) + 4, "text-anchor": "end" }, ax).textContent = v.toFixed(dy);
    });
    // Right axis: wavelength (same quantity, λ = hc/E)
    let lastY = Infinity;
    for (const nm of WAVELENGTH_TICKS) {
      const E = energyFromNm(nm);
      if (E < this.dom.y0 || E > this.dom.y1) continue;
      const y = this.sy(E);
      if (Math.abs(lastY - y) < 18) continue;
      lastY = y;
      s("line", { x1: R, x2: R + 5, y1: y, y2: y }, ax);
      s("text", { x: R + 8, y: y + 4, "text-anchor": "start" }, ax).textContent = formatWavelength(nm);
    }
    s("text", { x: (L + R) / 2, y: H - 10, "text-anchor": "middle", class: "bge-axis-title" }, ax).textContent = "Lattice constant (Å)";
    s("text", { x: 0, y: 0, transform: `translate(15 ${(Tp + B) / 2}) rotate(-90)`, "text-anchor": "middle", class: "bge-axis-title" }, ax).textContent = "Band gap (eV)";
    s("text", { x: 0, y: 0, transform: `translate(${W - 8} ${(Tp + B) / 2}) rotate(90)`, "text-anchor": "middle", class: "bge-axis-title" }, ax).textContent = "Emission wavelength";

    // Hover focus
    if (this.hover) {
      const f = s("g", { class: "bge-focus" }, svg);
      const x = this.sx(this.hover.aPlot), y = this.sy(this.hover.Eg);
      s("line", { x1: L, x2: x, y1: y, y2: y }, f);
      s("line", { x1: x, x2: x, y1: y, y2: B }, f);
      s("line", { x1: x, x2: R, y1: y, y2: y }, f);
      s("circle", { cx: x, cy: y, r: 6 }, f);
    }

    if (this.brush) {
      const b = this.brush;
      s("rect", { x: Math.min(b.x, b.x2), y: Math.min(b.y, b.y2), width: Math.abs(b.x2 - b.x), height: Math.abs(b.y2 - b.y), class: "bge-brush" }, svg);
    }

    this.renderReadout();
  }

  private alloyHit(t: Ternary, p: AlloyPoint): Hit {
    return {
      sx: this.sx(p.aPlot), sy: this.sy(p.gap.Eg), kind: "alloy", id: t.id, x: p.x,
      aTrue: p.aTrue, aPlot: p.aPlot, Eg: p.gap.Eg, valley: p.gap.valley, direct: p.gap.direct,
      structure: BIN.get(t.A)!.structure,
    };
  }

  /* ─────────── interaction ─────────── */

  private bindPointer() {
    const svg = this.svg;
    const local = (e: PointerEvent) => {
      const r = svg.getBoundingClientRect();
      return { x: ((e.clientX - r.left) / r.width) * this.W, y: ((e.clientY - r.top) / r.height) * this.H };
    };
    svg.addEventListener("pointerdown", (e) => {
      const p = local(e);
      this.brush = { x: p.x, y: p.y, x2: p.x, y2: p.y };
      svg.setPointerCapture(e.pointerId);
    });
    svg.addEventListener("pointermove", (e) => {
      const p = local(e);
      if (this.brush) { this.brush.x2 = p.x; this.brush.y2 = p.y; }
      this.hover = this.nearest(p.x, p.y);
      this.render();
      this.showTip(this.hover);
    });
    svg.addEventListener("pointerup", () => {
      const b = this.brush;
      this.brush = null;
      if (b && Math.abs(b.x2 - b.x) > 12 && Math.abs(b.y2 - b.y) > 12) {
        const x0 = this.ix(Math.min(b.x, b.x2)), x1 = this.ix(Math.max(b.x, b.x2));
        const y0 = this.iy(Math.max(b.y, b.y2)), y1 = this.iy(Math.min(b.y, b.y2));
        this.locked = true;
        this.syncControls();
        this.animateTo({ x0, x1, y0: Math.max(0, y0), y1 });
      } else if (this.hover) {
        this.pinned.push({ ...this.hover });
        if (this.pinned.length > 8) this.pinned.shift();
        this.render();
      } else this.render();
    });
    svg.addEventListener("pointerleave", () => { this.hover = null; this.showTip(null); if (!this.brush) this.render(); });
    svg.addEventListener("dblclick", () => { this.locked = false; this.update(); });
  }

  private nearest(x: number, y: number): Hit | null {
    let best: Hit | null = null;
    let bd = 14 * 14;
    for (const hp of this.hits) {
      // Binaries win ties so end-points are easy to grab.
      const d = (hp.sx - x) ** 2 + (hp.sy - y) ** 2 - (hp.kind === "binary" ? 30 : 0);
      if (d < bd) { bd = d; best = hp; }
    }
    return best;
  }

  private describe(hp: Hit): { title: string; rows: [string, string][] } {
    let title: string;
    if (hp.kind === "binary") title = hp.id;
    else title = formulaFor(TERNARIES.find((t) => t.id === hp.id)!, hp.x!);
    const nm = wavelengthNm(hp.Eg);
    const rows: [string, string][] = [];
    if (hp.structure === "wz") rows.push(["a", `${hp.aTrue.toFixed(4)} Å (wurtzite; plotted ${hp.aPlot.toFixed(3)})`]);
    else rows.push(["a", `${hp.aTrue.toFixed(4)} Å`]);
    rows.push(["Eg", `${hp.Eg.toFixed(3)} eV · ${hp.valley} (${hp.direct ? "direct" : "indirect"})`]);
    rows.push([hp.direct ? "λ" : "λg", `${formatWavelength(nm)}${hp.direct ? "" : " — weak emission"}`]);
    if (hp.structure !== "wz") {
      for (const sid of this.substrates) {
        const sb = BIN.get(sid)!;
        if (sb.structure === "wz") continue;
        const as = latticeAt(sb, this.T);
        const m = ((hp.aTrue - as) / as) * 100;
        rows.push([`Δa/a vs ${sid}`, `${m >= 0 ? "+" : "−"}${Math.abs(m).toFixed(2)} %`]);
      }
    }
    return { title, rows };
  }

  private showTip(hp: Hit | null) {
    const tip = this.tip;
    if (!hp) { tip.hidden = true; return; }
    const { title, rows } = this.describe(hp);
    tip.innerHTML = `<div class="bge-tip-title">${title}</div>` + rows.map(([k, v]) => `<div class="bge-tip-row"><span>${k}</span><span>${v}</span></div>`).join("");
    tip.hidden = false;
    const scale = this.chartBox.clientWidth / this.W;
    const px = hp.sx * scale, py = hp.sy * scale;
    const tw = tip.offsetWidth, th = tip.offsetHeight;
    let left = px + 14, top = py - th - 10;
    if (left + tw > this.chartBox.clientWidth) left = px - tw - 14;
    if (top < 0) top = py + 14;
    tip.style.transform = `translate(${Math.max(0, left)}px, ${top}px)`;
  }

  private renderReadout() {
    const r = this.readout;
    r.innerHTML = "";
    if (!this.pinned.length) {
      h("p", { cls: "bge-hint", textContent: "Click any point on a curve to pin its values here." }, r);
      return;
    }
    const head = h("div", { cls: "bge-readout-head" }, r);
    h("strong", { textContent: "Pinned points" }, head);
    const clr = h("button", { cls: "bge-btn bge-btn-quiet", type: "button", textContent: "Clear" }, head);
    clr.addEventListener("click", () => { this.pinned = []; this.render(); });
    const grid = h("div", { cls: "bge-cards" }, r);
    this.pinned.forEach((p, i) => {
      const { title, rows } = this.describe(p);
      const card = h("div", { cls: "bge-card" }, grid);
      card.innerHTML = `<div class="bge-card-title"><span class="bge-pin-badge">${i + 1}</span>${title}</div>` +
        rows.map(([k, v]) => `<div class="bge-tip-row"><span>${k}</span><span>${v}</span></div>`).join("");
      const x = h("button", { cls: "bge-card-x", type: "button", textContent: "×" }, card);
      x.setAttribute("aria-label", "Remove pinned point");
      x.addEventListener("click", () => { this.pinned.splice(i, 1); this.render(); });
    });
  }

  private fillTable() {
    this.tableBody.innerHTML = BINARIES.map((b) => {
      const g = binaryGap(b, this.T);
      const a = latticeAt(b, this.T);
      const st = b.structure === "wz" ? "wurtzite" : b.structure === "zb" ? "zinc blende" : "diamond";
      return `<tr><td>${b.id}</td><td>${st}</td><td>${a.toFixed(4)}</td><td>${g.Eg.toFixed(3)}</td><td>${g.valley}${g.direct ? "" : " (ind.)"}</td><td>${formatWavelength(wavelengthNm(g.Eg))}</td></tr>`;
    }).join("");
  }
}
