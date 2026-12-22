/**
 * Stable content hash for a mermaid diagram.
 *
 * The extension detail page and the markdown renderer both hash the chart source
 * with this function, so a rendered SVG matches its fence by content alone.
 */
export function diagramHash(chart: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < chart.length; i++) {
    h ^= chart.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16).padStart(8, '0');
}

/** Extensions of the fenced blocks we pre-render. */
export const DIAGRAM_LANGUAGE = 'mermaid';
