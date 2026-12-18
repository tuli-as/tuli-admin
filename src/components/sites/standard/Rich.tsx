import { Fragment } from "react";
import Link from "next/link";
import { isExternal, parseRich, type RichNode } from "@/lib/tenant/rich-text";

/**
 * A text with bold, italics and links (src/lib/tenant/rich-text.ts), drawn as React elements, so it can
 * never put code on the page. A line break stays one; paragraphs are split by the one who uses it.
 */
export function Rich({ text }: { text: string }) {
  return <>{draw(parseRich(text))}</>;
}

function draw(nodes: RichNode[]): React.ReactNode[] {
  return nodes.map((n, i) => {
    if (typeof n === "string")
      return (
        <Fragment key={i}>
          {n.split("\n").map((line, j) => (
            <Fragment key={j}>
              {j > 0 && <br />}
              {line}
            </Fragment>
          ))}
        </Fragment>
      );
    if ("b" in n) return <strong key={i}>{draw(n.b)}</strong>;
    if ("i" in n) return <em key={i}>{draw(n.i)}</em>;
    return isExternal(n.a) ? (
      <a key={i} href={n.a} target={n.a.startsWith("https://") ? "_blank" : undefined} rel="noopener noreferrer" className="underline underline-offset-4">
        {draw(n.c)}
      </a>
    ) : (
      <Link key={i} href={n.a} className="underline underline-offset-4">
        {draw(n.c)}
      </Link>
    );
  });
}
