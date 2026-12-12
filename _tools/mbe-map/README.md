# MBE Systems Map: plan and mockup

An embeddable, filterable map of molecular beam epitaxy systems. It opens on the US and can switch to a world view. Each site shows a small ring colored by material class, and you can filter by material class and by installed source elements.

## 1. Plan

### Phase 1: Data model (done in this mockup)
- **Sites and systems are kept separate.** A *site* is one place (an institution or building). A *system* is one chamber. Penn State is one site with three systems, so the map shows a single marker with "3", and the detail panel lists all three.
- **Material class is a controlled list** (`src/taxonomy.ts`): III–V, III-N, II–VI, Group IV, Oxides, Chalcogenides, Topological insulators, TMDs/2D, Superconductors, Magnetic/Heusler, Metals. A system can belong to several classes. An empty list means **Unknown**, and Unknown is a filter option of its own, so systems with unreported materials still show up.
- **Sources are structured** as `{ kind, elements[] }`, where kind is effusion, cracker, ebeam, gas, plasma, dopant or other. This lets people filter by element, for example "show me every chamber with Te *and* Bi".
- Each entry has an optional `lastVerified` date and `url`, so the list can be kept current.

### Phase 2: US map MVP
- Map rendering uses d3-geo with TopoJSON (world-atlas and us-atlas). There is no tile server, no API key and no third-party tracking, and it's easy to restyle with CSS.
- There is one Mercator projection. "United States" and "World" are zoom presets, so switching between them is a smooth animation rather than a reload.
- Markers stay the same size on screen at any zoom level. They're keyboard-focusable and have ARIA labels.

### Phase 3: Filters and list (done)
- **Material class** chips match if a system has *any* selected class. **Element** chips match only if a system has *all* selected elements. There is also a free-text search that covers PI, institution, city and materials.
- Counts on the chips are faceted: each count shows how many systems would match if you added that chip, and chips with zero matches are disabled.
- A table below the map lists every matching system. It also gives the page an accessible, crawlable version of the data.
- The filter state is stored in the URL (`?class=III-V&el=Te,Bi&view=world`), so you can link to a filtered view.

### Phase 4: Going worldwide
- The world view works already. The real work here is collecting data, which you could do by:
  1. seeding from labs you know and from the NSF/DOE user-facility lists (PARADIM, the CINT/CNMS/CFN nanocenters and so on),
  2. adding a "Suggest an edit" form (Google Form, Airtable form, or a GitHub issue template) that feeds a review queue,
  3. storing the data as a JSON or YAML file in your site repo, with a CI check against the schema in `src/types.ts`.
- If you get past a few hundred sites, add marker clustering at low zoom levels.

### Phase 5: Maintenance
- Re-verify entries once a year (using `lastVerified`), and flag entries that are more than two years old.
- Before publishing a lab's source configuration, ask that lab whether it's OK to list it.

## 2. Files

```
index.html                  embed markup (<section data-mbe-map …>)
src/styles.css              styles, all scoped under .mbe-map, themeable via CSS variables
src/types.ts                data schema
src/taxonomy.ts             material classes, colors, source-kind labels, element order
src/filters.ts              filter logic and URL state
src/map.ts                  d3 map: projection, zoom, donut markers, tooltip
src/main.ts                 wiring: loads data, chips, table, detail panel
public/data/mbe-systems.json   the real data (Penn State's 3 systems)
public/data/*-atlas json    map outlines, self-hosted
scripts/placeholders.json   FAKE demo entries, used only by the preview build (gitignored; optional)
dist/preview.html           standalone preview with everything inlined
```

## 3. Using it on your site

```bash
npm install
npm run typecheck
npm run build        # -> dist/mbe-map.js and dist/preview.html
npm run site         # typecheck + build, then copy dist/mbe-map.js to ../../assets/js/
```

Copy `dist/mbe-map.js`, `src/styles.css` and `public/data/*` to your site, then paste the `<section class="mbe-map" data-mbe-map …>` block from `index.html` into your page, setting `data-src`, `data-world-topo` and `data-us-topo` to wherever you put the JSON files. If you already use Vite, Astro, Next or a similar framework, you can import `src/main.ts` directly; it's plain TypeScript with no framework dependency.

## 4. Adding a system

```json
{
  "id": "example-iiiv",
  "siteId": "example-site",
  "name": "III-V MBE",
  "pi": "Jane Doe",
  "materialClasses": ["III-V"],
  "materials": ["InAs", "GaSb"],
  "sources": [
    { "kind": "effusion", "elements": ["In", "Ga", "Al"] },
    { "kind": "cracker",  "elements": ["As", "Sb"] },
    { "kind": "dopant",   "elements": ["Si", "Ge"] }
  ],
  "url": "https://…",
  "lastVerified": "2026-12-11"
}
```
If a lab doesn't report its materials, use `"materialClasses": []`. The entry will then appear under **Unknown**.

If a lab has several identical systems (for example "three oxide MBEs" with no other detail), add one entry with `"count": 3` instead of numbering them in the name. It shows as a "×3" badge, and the map's totals, marker numbers and filter counts include all three.

Write system names in title case (for example "Plasma-Assisted Nitride MBE"), keeping model names and acronyms as the maker or lab writes them.

List in situ characterization attached to a system under vacuum in `"insitu"`, for example `["STM", "ARPES", "XPS"]`. Leave out RHEED, which nearly every MBE has. These show in the detail panel and as filter chips (a system must have all selected techniques).
