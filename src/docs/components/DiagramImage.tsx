import { CodeBlock } from './DocComponents';
import { diagramHash } from '../diagram-hash';

/**
 * Inlines the pre-rendered SVG for a ```mermaid fence.
 *
 * The markup is inlined rather than referenced with `<img src>` so Mermaid's CSS
 * variables resolve against the page theme — one generated SVG serves light and
 * dark with no second render and no client JavaScript.
 *
 * A fence with no rendered entry falls back to a code block rather than
 * rendering nothing.
 */
export function DiagramImage({ chart, rendered }: { chart: string; rendered?: Record<string, string> }) {
  const svg = rendered?.[diagramHash(chart)];
  if (!svg) return <CodeBlock language="mermaid" code={chart} />;

  return (
    <figure
      className="mermaid-diagram my-6"
      // Content is rendered at build time from the extension README by the detail page.
      dangerouslySetInnerHTML={{ __html: svg }}
    />
  );
}
