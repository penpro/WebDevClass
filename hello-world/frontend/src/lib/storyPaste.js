// Clipboard HTML -> the light markup stories.js understands, so italics, bold,
// chapter titles and scene breaks survive a paste into a plain textarea.
// The HTML is only parsed and read, never put on the page.

const BLOCKS = new Set([
  'P', 'DIV', 'LI', 'UL', 'OL', 'BLOCKQUOTE', 'SECTION', 'ARTICLE', 'TR', 'TABLE'
]);

function wrap(text, mark) {
  // Markers must hug the words and can't cross a line break.
  return text
    .split('\n')
    .map((line) => {
      const m = /^(\s*)(.*?)(\s*)$/.exec(line);
      return m[2] ? `${m[1]}${mark}${m[2]}${mark}${m[3]}` : line;
    })
    .join('\n');
}

function read(node, on) {
  if (node.nodeType === 3) return node.nodeValue.replace(/[ \t\r\n]+/g, ' ');
  if (node.nodeType !== 1) return '';
  const tag = node.tagName;
  if (/^(STYLE|SCRIPT|HEAD|TITLE|BUTTON)$/.test(tag)) return '';
  if (tag === 'BR') return '\n';
  if (tag === 'HR') return '\n\n***\n\n';
  if (/^H[1-6]$/.test(tag)) {
    const text = node.textContent.replace(/\s+/g, ' ').trim();
    return text ? `\n\n# ${text}\n\n` : '';
  }

  // Google Docs marks styles on spans and wraps everything in a non-bold <b>.
  const { fontStyle, fontWeight } = node.style;
  const italic = fontStyle ? fontStyle === 'italic' : /^(I|EM)$/.test(tag);
  const bold = fontWeight
    ? fontWeight === 'bold' || Number(fontWeight) >= 600
    : /^(B|STRONG)$/.test(tag);
  const addItalic = italic && !on.italic;
  const addBold = bold && !on.bold;
  const inner = { italic: on.italic || italic, bold: on.bold || bold };

  let out = '';
  for (const child of node.childNodes) out += read(child, inner);
  if (addItalic) out = wrap(out, '*');
  if (addBold) out = wrap(out, '**');
  return BLOCKS.has(tag) ? `\n\n${out}\n\n` : out;
}

export function storyFromHtml(html) {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  return read(doc.body, { italic: false, bold: false })
    .replace(/[ \t]*\n[ \t]*/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}
