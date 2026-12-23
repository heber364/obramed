import { diaEMes, formatarData, hojeEmSaoPaulo } from '@/lib/dates';

// Textos da tela do link do dono (#15). Sem React, para testar.

/** O que a tela sabe do link ativo. Vai do servidor para o navegador. */
export interface LinkDaTela {
  /** Instantes em ISO. */
  valeAte: string;
  criadoEm: string;
  criadoPorNome: string | null;
}

/** "Vale até 16/03/2027 · gerado hoje por Paulo Lima." */
export function textoDaValidade(link: LinkDaTela, agora: Date = new Date()): string {
  const valeAte = formatarData(hojeEmSaoPaulo(new Date(link.valeAte)));
  const criado = hojeEmSaoPaulo(new Date(link.criadoEm));
  const quando = criado === hojeEmSaoPaulo(agora) ? 'hoje' : `em ${diaEMes(criado)}`;
  const quem = link.criadoPorNome ? ` por ${link.criadoPorNome}` : '';
  return `Vale até ${valeAte} · gerado ${quando}${quem}.`;
}

/** "O link venceu em 15/12". */
export function textoDoVencido(link: Pick<LinkDaTela, 'valeAte'>): string {
  return `O link venceu em ${diaEMes(hojeEmSaoPaulo(new Date(link.valeAte)))}`;
}

/** Mensagem que vai para o WhatsApp. A pessoa pode mudar antes de enviar. */
export function mensagemParaODono(nomeDaObra: string, url: string): string {
  return (
    `Oi! Este é o link para acompanhar a obra ${nomeDaObra}: ${url}\n` +
    'Você vê o andamento, quanto já foi gasto e o diário com fotos. Não precisa baixar nada.'
  );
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
