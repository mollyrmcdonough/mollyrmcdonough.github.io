# mollyrmcdonough.github.io

Personal website for Molly McDonough, built with Jekyll using the [Academic Pages](https://github.com/academicpages/academicpages.github.io) template.

Pages live in `_pages/`, site settings in `_config.yml`, and the nav in `_data/navigation.yml`.

## Run it locally

```bash
bundle install
bundle exec jekyll serve   # http://localhost:4000
```

## Interactive tools

The Resources pages embed small TypeScript tools. Their source lives in `_tools/`, which Jekyll skips (folders starting with `_` aren't published):

| Tool | Source | Page | Built files the site serves |
|---|---|---|---|
| MBE Locator map | `_tools/mbe-map/` | `_pages/mbe-map.html` | `assets/js/mbe-map.js`, `assets/css/mbe-map.css`, `assets/data/mbe-map/` |
| Band gap explorer | `_tools/bandgap-explorer/` | `_pages/bandgap-explorer.html` | `assets/js/bandgap-explorer.js`, `assets/css/bandgap-explorer.css` |

After changing a tool, run `npm install` once and then `npm run site` in its folder. That builds it and copies the result into `assets/`. Build output (`dist/`) and `node_modules/` are gitignored.

## Dark mode

The switch in the header sets `<html data-theme="dark">`. A script in `_includes/head/custom.html` applies the saved choice (or the visitor's system setting) before the page paints. The site's dark colours are in `_sass/_dark-mode.scss`; each tool's CSS has its own `[data-theme="dark"]` block.
