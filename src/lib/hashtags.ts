/** Hashtag parsing for community chat (#topic with Arabic/Latin/digits/_). */

const HASHTAG_MATCH = /(^|[^\p{L}\p{N}_#])#[\p{L}\p{N}_]+/gu;
const HASHTAG_EXTRACT = /(^|[^\p{L}\p{N}_#])#([\p{L}\p{N}_]+)/gu;

export interface HashtagTextPart {
  type: "text" | "hashtag";
  value: string;
  tag?: string;
}

export function normalizeHashtag(tag: string): string {
  return tag.trim().replace(/^#+/, "").toLowerCase();
}

/** Split a plain text segment into text + clickable hashtag parts. */
export function hashtagParts(text: string): HashtagTextPart[] {
  const parts: HashtagTextPart[] = [];
  const re = new RegExp(HASHTAG_MATCH.source, "gu");
  let last = 0;
  for (const match of text.matchAll(re)) {
    const full = match[0];
    const prefix = match[1] ?? "";
    const token = full.slice(prefix.length);
    const start = match.index ?? 0;
    const before = text.slice(last, start + prefix.length);
    if (before) parts.push({ type: "text", value: before });
    parts.push({ type: "hashtag", value: token, tag: normalizeHashtag(token) });
    last = start + full.length;
  }
  const tail = text.slice(last);
  if (tail) parts.push({ type: "text", value: tail });
  return parts.length ? parts : [{ type: "text", value: text }];
}

export function extractHashtags(text: string): string[] {
  const out = new Set<string>();
  const re = new RegExp(HASHTAG_EXTRACT.source, "gu");
  for (const match of text.matchAll(re)) {
    const tag = normalizeHashtag(match[2] ?? "");
    if (tag) out.add(tag);
  }
  return [...out];
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Exact hashtag token match (not a substring of a longer tag). */
export function messageHasHashtag(text: string, tag: string): boolean {
  const needle = normalizeHashtag(tag);
  if (!needle) return false;
  const re = new RegExp(
    `(^|[^\\p{L}\\p{N}_#])#${escapeRegExp(needle)}(?=$|[^\\p{L}\\p{N}_#])`,
    "iu",
  );
  return re.test(text);
}
