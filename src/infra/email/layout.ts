import { emails } from '@/i18n/pt-BR/emails';

/**
 * Simple layout for every email (issue 210): plain HTML with inline style, and the
 * plain-text twin. No tracking pixel, no external image, no script. Every piece of
 * text is escaped, so a name with "<" cannot break the message.
 */
export function renderEmail(content: { title: string; paragraphs: string[]; ignoreNote?: boolean }): {
  html: string;
  text: string;
} {
  const paragraphs = [...content.paragraphs, ...(content.ignoreNote ? [emails.ignoreNote] : [])];
  const html =
    '<div style="font-family:Arial,sans-serif;font-size:16px;line-height:1.5">' +
    `<h1 style="font-size:20px">${escapeHtml(content.title)}</h1>` +
    paragraphs.map((p) => `<p>${escapeHtml(p)}</p>`).join('') +
    `<p>${escapeHtml(emails.signature)}</p></div>`;
  const text = [content.title, ...paragraphs, emails.signature].join('\n\n');
  return { html, text };
}

function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}
