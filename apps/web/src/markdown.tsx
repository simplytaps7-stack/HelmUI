// @ts-nocheck
import MarkdownIt from 'markdown-it';
import { useMemo } from 'react';

const md = new MarkdownIt({ html: false, linkify: true, breaks: true });
// Models sometimes emit HTML (e.g. <button onclick=...>); keep the words, drop the tags. Code fences are left as written.
export const stripHtml = (t: string) => t.split(/(```[\s\S]*?```)/).map((part, i) => i % 2 ? part : part.replace(/<\/?[a-z][a-z0-9-]*(?:\s[^<>]*)?\/?>/gi, '')).join('').replace(/\n{3,}/g, '\n\n');
export function AssistantMarkdown({ text }: { text: string }) {
  const html = useMemo(() => md.render(stripHtml(text || '')), [text]);
  return <div className="md" dangerouslySetInnerHTML={{ __html: html }} />;
}

