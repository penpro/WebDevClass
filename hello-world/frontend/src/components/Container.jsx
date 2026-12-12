// Standard page-content wrapper. Caps width at the brand max and pads
// the inline edges so the content doesn't kiss the viewport on phones.
//
// Pass `narrow` for text-heavy pages (about, contact) that read better
// at ~780px than at the full 1180px.
//
// The max-width is capped at 100% of the parent: <main> is a flex column,
// and a flex item with auto side margins sizes itself to its content, so
// one unbreakable child (a code block, a wide table) used to widen the
// whole page past a phone screen. The cap only bites when that happens;
// desktop widths are unchanged.

import { layout, space } from '../theme.js';

export default function Container({
  children,
  narrow = false,
  style,
  ...rest
}) {
  return (
    <div
      style={{
        maxWidth: `min(${narrow ? layout.maxWidthNarrow : layout.maxWidth}, 100%)`,
        margin: '0 auto',
        padding: `0 ${space.lg}`,
        boxSizing: 'border-box',
        ...style
      }}
      {...rest}
    >
      {children}
    </div>
  );
}
