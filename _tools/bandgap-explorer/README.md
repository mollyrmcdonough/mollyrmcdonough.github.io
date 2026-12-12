# Band-gap explorer

An interactive band gap vs. lattice constant chart for III-V semiconductors. It has no dependencies and is written in TypeScript. The bundled script is about 25 kB.

## Embed it on your site

```html
<link rel="stylesheet" href="/assets/bandgap-explorer.css">
<div data-bandgap-explorer></div>
<script src="/assets/bandgap-explorer.js" defer></script>
```

Copy `dist/bandgap-explorer.js` and `dist/bandgap-explorer.css` into your site's assets folder. Every `[data-bandgap-explorer]` element on the page becomes its own chart.

## Build

```bash
npm install
npm run build      # type-checks, then bundles to dist/
npm run dev        # rebuilds on save, served at http://localhost:8000
npm run site       # on this site: build, then copy dist/ files to ../../assets/js and ../../assets/css
```

## Project layout

| File | What it does |
|---|---|
| `src/data.ts` | Binary parameters (Varshni Γ/X/L, lattice constant and dA/dT), ternary bowing, substrates and presets. **This is the only file to edit when you add materials.** |
| `src/physics.ts` | Varshni, Vegard and bowing calculations, the lowest-valley pick (direct/indirect), segmenting curves at valley crossovers, and λ = hc/E. |
| `src/explorer.ts` | The UI component: controls, the SVG chart, auto-zoom, hover, pinning, box-zoom and the data table. |
| `src/main.ts` | Mounts the component on every `[data-bandgap-explorer]` element. |
| `src/bandgap-explorer.css` | Styling. **All colours and fonts are in the first block**, with a dark-mode variant. |

## Matching your site's style

Open the first block of `bandgap-explorer.css` and point the tokens at your site's own values:

```css
.bge {
  --bge-font: var(--your-body-font);
  --bge-font-head: var(--your-heading-font);
  --bge-text: var(--your-text-colour);
  --bge-accent: var(--your-link-colour);
  ...
}
```

Keep the four `--bge-fam-*` colours unless you re-check them for colour-blind safety. They passed a CVD separation check in both light and dark mode.

## How it works

- **Binaries:** each band edge (Γ, X, L) follows Varshni, Eg(T) = E0 − αT²/(T+β). The plotted gap is the lowest valley. Filled markers are direct gaps and open markers are indirect.
- **Ternaries:** a(x) uses Vegard's law. Each valley's gap uses quadratic bowing, Eg(x) = xE_A + (1−x)E_B − b·x(1−x). AlGaAs and AlGaSb use composition-dependent Γ bowing. Curves are split where the lowest valley changes: solid lines are Γ (direct) and dashed lines are X/L (indirect).
- **Nitrides:** these are wurtzite, so they are plotted at the cubic-equivalent a√2, as in the usual figure. Tooltips show the true basal-plane a.
- **Right axis:** shows λ = 1239.84 / Eg nm. It is the same quantity as the left axis on a reciprocal scale.
- **Temperature slider:** sets T from 0 to 600 K. Gaps and lattice constants both shift with it.
- **Parameters:** Vurgaftman, Meyer & Ram-Mohan, J. Appl. Phys. 89, 5815 (2001), and Vurgaftman & Meyer, J. Appl. Phys. 94, 3675 (2003).

## Plan: next steps

1. **Phase 1 (this mock-up):** binaries, 21 ternaries, auto-zoom, wavelength axis, substrate guides, temperature, pins and the data table.
2. **Phase 2:** quaternaries. Add a slider for InGaAsP or AlGaInAs lattice-matched to a chosen substrate, or shade the reachable quaternary region between the bounding ternaries.
3. **Phase 3:** add dilute nitrides (GaAsN, GaInNAs) using a band-anticrossing model, because quadratic bowing fails for them. Also add an optional strain mode that shows HH/LH-split gaps for a pseudomorphic layer on the chosen substrate.
4. **Phase 4:** shareable state in the URL hash (selection, zoom, pins), plus export to PNG/SVG/CSV.
