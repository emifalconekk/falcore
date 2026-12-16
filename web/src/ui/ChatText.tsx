import type { ReactNode } from 'react';

// The coach writes a small Markdown subset: **bold**, lists and ### small subtitles.
// Anything else (tables, big headings) still reads as plain text, never as raw marks.

type Piece = { kind: 'p'; text: string } | { kind: 'h'; text: string } | { kind: 'ul'; items: string[] } | { kind: 'ol'; items: string[] };

const BULLET = /^\s*[-*•]\s+(.*)$/;
const NUMBERED = /^\s*\d+[.)]\s+(.*)$/;
const HEADING = /^\s*#{1,6}\s+(.*)$/;
const TABLE_RULE = /^\s*\|?[\s:-]+(\|[\s:-]+)+\|?\s*$/;

/** A table row the coach should not have written becomes "a · b · c". */
const unpiped = (line: string) => line.trim().replace(/^\||\|$/g, '').split('|').map((c) => c.trim()).filter(Boolean).join(' · ');

function pieces(text: string): Piece[] {
  const out: Piece[] = [];
  const add = (kind: 'ul' | 'ol', item: string) => {
    const last = out.at(-1);
    if (last?.kind === kind) last.items.push(item);
    else out.push({ kind, items: [item] });
  };
  for (const raw of text.split('\n')) {
    const line = raw.trimEnd();
    let m: RegExpExecArray | null;
    if (!line.trim() || TABLE_RULE.test(line)) {
      out.push({ kind: 'p', text: '' });
    } else if ((m = HEADING.exec(line))) {
      out.push({ kind: 'h', text: m[1]! });
    } else if ((m = BULLET.exec(line))) {
      add('ul', m[1]!);
    } else if ((m = NUMBERED.exec(line))) {
      add('ol', m[1]!);
    } else {
      const clean = line.trim().startsWith('|') ? unpiped(line) : line.trim();
      const last = out.at(-1);
      if (last?.kind === 'p' && last.text) last.text += `\n${clean}`;
      else out.push({ kind: 'p', text: clean });
    }
  }
  return out.filter((p) => (p.kind === 'p' || p.kind === 'h' ? p.text : true));
}

/** **bold** becomes <strong>; stray asterisks and underscores used as marks go away. */
function inline(text: string): ReactNode[] {
  return text.split(/(\*\*[^*]+\*\*)/g).filter(Boolean).map((chunk, i) =>
    chunk.startsWith('**') && chunk.endsWith('**') ? <strong key={i}>{chunk.slice(2, -2)}</strong> : chunk.replace(/\*+|(^|\s)_+|_+(\s|$)/g, '$1$2'),
  );
}

export function ChatText({ text }: { text: string }) {
  return (
    <>
      {pieces(text).map((p, i) => {
        if (p.kind === 'ul' || p.kind === 'ol') {
          const List = p.kind;
          return <List key={i} className="chat-list-items">{p.items.map((item, j) => <li key={j}>{inline(item)}</li>)}</List>;
        }
        return p.kind === 'h' ? <h4 key={i} className="chat-h">{inline(p.text)}</h4> : <p key={i} style={{ whiteSpace: 'pre-wrap' }}>{inline(p.text)}</p>;
      })}
    </>
  );
}
