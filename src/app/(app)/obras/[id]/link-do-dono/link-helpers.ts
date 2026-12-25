import { ownerLink as T } from '@/i18n/pt-BR/owner-link';
import { dayAndMonth, formatDate, todayInSaoPaulo } from '@/lib/dates';

// Small pure helpers for the owner link screen (issue 15). The words are in
// src/i18n/pt-BR/owner-link.ts. No React, to test.

/** What the screen knows about the active link. Goes from the server to the browser. */
export interface ScreenLink {
  /** Instants in ISO. */
  validUntil: string;
  createdAt: string;
  createdByName: string | null;
}

/** "Vale até 16/03/2027 · gerado hoje por Paulo Lima." */
export function validityText(link: ScreenLink, now: Date = new Date()): string {
  const validUntil = formatDate(todayInSaoPaulo(new Date(link.validUntil)));
  const created = todayInSaoPaulo(new Date(link.createdAt));
  const when = created === todayInSaoPaulo(now) ? T.today : T.onDay(dayAndMonth(created));
  return T.validity(validUntil, when, link.createdByName);
}

/** "O link venceu em 15/12". */
export function expiredText(link: Pick<ScreenLink, 'validUntil'>): string {
  return T.expired(dayAndMonth(todayInSaoPaulo(new Date(link.validUntil))));
}

/** Message that goes to WhatsApp. The person can change it before sending. */
export function messageToOwner(projectName: string, url: string): string {
  return T.whatsappMessage(projectName, url);
}

export function whatsAppLink(message: string): string {
  return `https://wa.me/?text=${encodeURIComponent(message)}`;
}

/**
 * Link origin from the engineer's request. Only accepts a host that looks like a
 * host; otherwise the screen shows an error instead of a strange link.
 */
export function requestOrigin(host: string | null, protocol: string | null): string | undefined {
  if (!host || !/^[a-z0-9.-]+(:\d{1,5})?$/i.test(host)) return undefined;
  const local = /^(localhost|127\.0\.0\.1)(:\d+)?$/i.test(host);
  const scheme = protocol === 'http' || protocol === 'https' ? protocol : local ? 'http' : 'https';
  return `${scheme}://${host.toLowerCase()}`;
}
