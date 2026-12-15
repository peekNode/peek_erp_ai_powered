import { Fragment } from 'react';

/** The small part of markdown the assistant writes. Builds elements, so no HTML can get in. */
export function Markdown({ text }: { text: string }) {
  const groups: { list: 'ul' | 'ol' | null; lines: string[] }[] = [];
  for (const raw of text.split('\n')) {
    const line = raw.trim();
    if (!line) {
      groups.push({ list: null, lines: [] });
      continue;
    }
    const list = /^[-*•]\s+/.test(line) ? 'ul' : /^\d+[.)]\s+/.test(line) ? 'ol' : null;
    const content = list ? line.replace(/^([-*•]|\d+[.)])\s+/, '') : line;
    const last = groups[groups.length - 1];
    if (last && last.list === list && last.lines.length) last.lines.push(content);
    else groups.push({ list, lines: [content] });
  }

  return (
    <div className="space-y-2 text-sm leading-relaxed">
      {groups.filter((g) => g.lines.length).map((g, i) => {
        if (!g.list) {
          return (
            <p key={i}>
              {g.lines.map((l, j) => (
                <Fragment key={j}>
                  {j > 0 && <br />}
                  <Inline text={l} />
                </Fragment>
              ))}
            </p>
          );
        }
        const List = g.list;
        return (
          <List key={i} className={`${g.list === 'ul' ? 'list-disc' : 'list-decimal'} space-y-1 pl-5`}>
            {g.lines.map((l, j) => <li key={j}><Inline text={l} /></li>)}
          </List>
        );
      })}
    </div>
  );
}

function Inline({ text }: { text: string }) {
  const heading = /^#{1,6}\s+(.*)$/.exec(text);
  if (heading) return <strong className="font-semibold">{heading[1]}</strong>;
  return text
    .split(/(\*\*[^*]+\*\*)/)
    .map((part, i) =>
      part.startsWith('**') && part.endsWith('**') && part.length > 4
        ? <strong key={i} className="font-semibold">{part.slice(2, -2)}</strong>
        : <Fragment key={i}>{part}</Fragment>,
    );
}
