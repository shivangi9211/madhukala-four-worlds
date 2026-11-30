import type { ReactNode } from "react";

// Minimal markdown for analyst answers: headings, paragraphs, bullet and
// numbered lists, tables, **bold**, *italic* and `code`. Builds React
// elements directly (no HTML injection).

function inline(text: string, key: string): ReactNode[] {
  const out: ReactNode[] = [];
  const re = /(\*\*[^*]+\*\*|`[^`]+`|\*[^*\s][^*]*\*)/g;
  let last = 0;
  let m: RegExpExecArray | null;
  let i = 0;
  while ((m = re.exec(text))) {
    if (m.index > last) out.push(text.slice(last, m.index));
    const t = m[0];
    if (t.startsWith("**")) out.push(<strong key={`${key}-${i++}`}>{t.slice(2, -2)}</strong>);
    else if (t.startsWith("`"))
      out.push(
        <code key={`${key}-${i++}`} className="rounded bg-secondary px-1 text-[0.9em]">
          {t.slice(1, -1)}
        </code>,
      );
    else out.push(<em key={`${key}-${i++}`}>{t.slice(1, -1)}</em>);
    last = m.index + t.length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

const cells = (line: string) =>
  line
    .trim()
    .replace(/^\|/, "")
    .replace(/\|$/, "")
    .split("|")
    .map((c) => c.trim());

export function Markdown({ text }: { text: string }) {
  const lines = text.replace(/\r/g, "").split("\n");
  const at = (n: number) => lines[n] ?? "";
  const blocks: ReactNode[] = [];
  let i = 0;
  let k = 0;
  while (i < lines.length) {
    const line = at(i);
    if (!line.trim()) {
      i++;
      continue;
    }
    const h = /^(#{1,4})\s+(.*)$/.exec(line);
    if (h) {
      blocks.push(
        <p key={k++} className="mt-3 font-semibold first:mt-0">
          {inline(h[2] ?? "", `h${k}`)}
        </p>,
      );
      i++;
      continue;
    }
    if (line.trim().startsWith("|") && at(i + 1) && /^\s*\|?\s*:?-{2,}/.test(at(i + 1))) {
      const head = cells(line);
      i += 2;
      const rows: string[][] = [];
      while (i < lines.length && at(i).trim().startsWith("|")) rows.push(cells(at(i++)));
      blocks.push(
        <div key={k++} className="my-2 overflow-x-auto">
          <table className="w-full border-collapse text-xs">
            <thead>
              <tr>
                {head.map((c, j) => (
                  <th key={j} className="border-b px-2 py-1 text-left font-medium">
                    {inline(c, `th${k}${j}`)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((r, ri) => (
                <tr key={ri}>
                  {r.map((c, j) => (
                    <td key={j} className="border-b px-2 py-1 align-top tabular-nums">
                      {inline(c, `td${k}${ri}${j}`)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>,
      );
      continue;
    }
    if (/^\s*([-*•]|\d+[.)])\s+/.test(line)) {
      const ordered = /^\s*\d+[.)]/.test(line);
      const items: { text: string; nested: boolean }[] = [];
      while (i < lines.length && /^\s*([-*•]|\d+[.)])\s+/.test(at(i))) {
        items.push({
          text: at(i).replace(/^\s*([-*•]|\d+[.)])\s+/, ""),
          nested: /^\s{2,}/.test(at(i)),
        });
        i++;
      }
      const List = ordered ? "ol" : "ul";
      blocks.push(
        <List
          key={k++}
          className={`my-1.5 grid gap-1 pl-5 ${ordered ? "list-decimal" : "list-disc"}`}
        >
          {items.map((it, j) => (
            <li key={j} className={it.nested ? "ml-4" : undefined}>
              {inline(it.text, `li${k}${j}`)}
            </li>
          ))}
        </List>,
      );
      continue;
    }
    const para: string[] = [];
    while (
      i < lines.length &&
      at(i).trim() &&
      !/^(#{1,4})\s/.test(at(i)) &&
      !/^\s*([-*•]|\d+[.)])\s+/.test(at(i)) &&
      !at(i).trim().startsWith("|")
    )
      para.push(at(i++));
    blocks.push(
      <p key={k++} className="my-1.5">
        {inline(para.join(" "), `p${k}`)}
      </p>,
    );
  }
  return <div className="text-sm leading-relaxed">{blocks}</div>;
}
