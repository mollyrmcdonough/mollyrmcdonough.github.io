import { BandgapExplorer } from "./explorer";

/**
 * Mounts an explorer into every element with [data-bandgap-explorer].
 *   <div data-bandgap-explorer></div>
 *   <script src="bandgap-explorer.js" defer></script>
 */
function mountAll() {
  document.querySelectorAll<HTMLElement>("[data-bandgap-explorer]").forEach((el) => {
    if (!(el as any).__bge) (el as any).__bge = new BandgapExplorer(el);
  });
}

if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", mountAll);
else mountAll();

export { BandgapExplorer };
