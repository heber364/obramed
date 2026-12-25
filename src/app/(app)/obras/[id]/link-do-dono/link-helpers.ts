import { ownerLink as T } from '@/i18n/pt-BR/owner-link';
import { dayAndMonth, formatDate, todayInSaoPaulo } from '@/lib/dates';

// Small pure helpers for the owner link screen (issue 15). The words are in
// src/i18n/pt-BR/owner-link.ts. No React, to test.

/** O que a tela sabe do link ativo. Vai do servidor para o navegador. */
export interface LinkDaTela {
  /** Instantes em ISO. */
  valeAte: string;
  criadoEm: string;
  criadoPorNome: string | null;
}

/** "Vale até 16/03/2027 · gerado hoje por Paulo Lima." */
export function textoDaValidade(link: LinkDaTela, agora: Date = new Date()): string {
  const valeAte = formatDate(todayInSaoPaulo(new Date(link.valeAte)));
  const criado = todayInSaoPaulo(new Date(link.criadoEm));
  const quando = criado === todayInSaoPaulo(agora) ? T.today : T.onDay(dayAndMonth(criado));
  return T.validity(valeAte, quando, link.criadoPorNome);
}

/** "O link venceu em 15/12". */
export function textoDoVencido(link: Pick<LinkDaTela, 'valeAte'>): string {
  return T.expired(dayAndMonth(todayInSaoPaulo(new Date(link.valeAte))));
}

/** Mensagem que vai para o WhatsApp. A pessoa pode mudar antes de enviar. */
export function mensagemParaODono(nomeDaObra: string, url: string): string {
  return T.whatsappMessage(nomeDaObra, url);
}

export function linkDoWhatsApp(mensagem: string): string {
  return `https://wa.me/?text=${encodeURIComponent(mensagem)}`;
}

/**
 * Origem do link a partir do pedido do engenheiro. Só aceita host com cara de
 * host; sem isso a tela mostra erro em vez de um link estranho.
 */
export function origemDoPedido(host: string | null, protocolo: string | null): string | undefined {
  if (!host || !/^[a-z0-9.-]+(:\d{1,5})?$/i.test(host)) return undefined;
  const local = /^(localhost|127\.0\.0\.1)(:\d+)?$/i.test(host);
  const proto = protocolo === 'http' || protocolo === 'https' ? protocolo : local ? 'http' : 'https';
  return `${proto}://${host.toLowerCase()}`;
}
