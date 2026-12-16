// Turns a hand-written context document into the coach's memory lines, one fact per line, by section.
export type MemoryLine = { category: string; text: string };

const clean = (text: string) => text.replaceAll('**', '').replace(/\s+/g, ' ').trim();
const cells = (row: string) => row.trim().replace(/^\||\|$/g, '').split('|').map(clean);
const isSeparator = (row: string) => /^\|[\s|:-]+\|$/.test(row.trim());

/** "| Día | Gimnasio |" rows read as "Lun: Gimnasio Pierna." */
function tableText(rows: string[]): string {
  const [head, ...body] = rows.filter((r) => !isSeparator(r)).map(cells);
  return body.map(([first, ...rest]) => `${first}: ${rest.map((c, i) => `${head![i + 1]} ${c}`).join(', ')}.`).join(' ');
}

type Block = { kind: 'item' | 'paragraph' | 'table'; lines: string[] };

function blocksOf(lines: string[]): Block[] {
  const blocks: Block[] = [];
  for (const line of lines) {
    const last = blocks.at(-1);
    if (!line.trim()) {
      if (last?.kind !== 'item') blocks.push({ kind: 'paragraph', lines: [] });
    } else if (/^(-|\d+\.)\s/.test(line)) {
      blocks.push({ kind: 'item', lines: [line.replace(/^(-|\d+\.)\s/, '')] });
    } else if (line.trim().startsWith('|')) {
      if (last?.kind === 'table') last.lines.push(line);
      else blocks.push({ kind: 'table', lines: [line] });
    } else if (last && last.kind !== 'table' && (last.kind === 'paragraph' || /^\s/.test(line))) {
      // Indented lines continue the item above them ("- Para sumar carga…").
      last.lines.push(line.trim().replace(/^(-|\d+\.)\s/, ''));
    } else {
      blocks.push({ kind: 'paragraph', lines: [line] });
    }
  }
  return blocks;
}

/** Only `##` sections hold facts: the title, quotes and notes before the first one are about the document. */
export function memoryFromMarkdown(markdown: string): MemoryLine[] {
  const sections = markdown.split(/^## /m).slice(1);
  return sections.flatMap((section) => {
    const [title = '', ...lines] = section.split(/\r?\n/);
    const category = clean(title);
    return blocksOf(lines)
      .map((b) => (b.kind === 'table' ? tableText(b.lines) : clean(b.lines.join(' '))))
      .filter((text) => text.length > 0)
      .map((text) => ({ category, text }));
  });
}
