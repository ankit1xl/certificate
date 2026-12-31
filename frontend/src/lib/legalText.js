/** Splits a legal text into blocks. "## " starts a section, "- " a list item, an empty line a new paragraph. Never HTML. */
export function legalBlocks(text) {
  const blocks = [];
  let last = null;
  for (const line of text.split(/\r?\n/).map((l) => l.trim())) {
    if (!line) last = null;
    else if (line.startsWith('## ')) { blocks.push({ type: 'title', text: line.slice(3) }); last = null; } else if (line.startsWith('- ')) {
      if (last?.type !== 'list') { last = { type: 'list', items: [] }; blocks.push(last); }
      last.items.push(line.slice(2));
    } else if (last?.type === 'text') last.text += ` ${line}`;
    else { last = { type: 'text', text: line }; blocks.push(last); }
  }
  return blocks;
}
/** What the owner still has to fill in: everything in [square brackets]. The server checks the same. */
export const openPlaces = (text) => [...new Set([...text.matchAll(/\[([^\]]+)\]/g)].map(([, place]) => place.trim()))];
