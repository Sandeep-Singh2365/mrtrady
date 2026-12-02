import { useEffect } from "react";

/** Copies each table header's text onto its cells (data-label) so phone stacked cards show field names. */
export function labelStackTables(root: ParentNode) {
  root.querySelectorAll<HTMLTableElement>("table.stack-table").forEach((t) => {
    const heads = [...t.querySelectorAll("thead th")].map((th) => (th.textContent ?? "").trim());
    if (!heads.length) return;
    t.querySelectorAll("tbody tr").forEach((tr) => {
      [...tr.children].forEach((td, i) => { const l = heads[i] ?? ""; if (td.getAttribute("data-label") !== l) td.setAttribute("data-label", l); });
    });
  });
}

export function useStackLabels() {
  useEffect(() => {
    let raf = 0;
    const run = () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(() => labelStackTables(document)); };
    run();
    const mo = new MutationObserver(run);
    mo.observe(document.body, { childList: true, subtree: true });
    return () => { mo.disconnect(); cancelAnimationFrame(raf); };
  }, []);
}
