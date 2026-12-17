/** Mentions are written as @[Name](uuid) in comment and message bodies. */
export function extractMentions(body: string): string[] {
  const ids = new Set<string>();
  for (const m of body.matchAll(/@\[[^\]]{1,120}\]\(([0-9a-f-]{36})\)/gi)) ids.add(m[1].toLowerCase());
  return [...ids].slice(0, 20);
}

export type MentionPart = { kind: "text"; text: string } | { kind: "mention"; name: string; id: string };

export function splitMentions(body: string): MentionPart[] {
  const parts: MentionPart[] = [];
  const re = /@\[([^\]]{1,120})\]\(([0-9a-f-]{36})\)/gi;
  let last = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(body))) {
    if (m.index > last) parts.push({ kind: "text", text: body.slice(last, m.index) });
    parts.push({ kind: "mention", name: m[1], id: m[2] });
    last = m.index + m[0].length;
  }
  if (last < body.length) parts.push({ kind: "text", text: body.slice(last) });
  return parts;
}
