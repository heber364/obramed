'use server';

import { revalidatePath } from 'next/cache';
import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { z } from 'zod';
import { requireSession } from '@/auth/require-session';
import { GatewayIndisponivel } from '@/domain/billing';
import { abrirCheckout, cancelarPro } from '@/domain/rules/billing';
import { AssinaturaEmOutraSituacao, SoODonoMudaOPlano, TesteJaUsado } from '@/domain/rules/plans';
import { gatewayDeCobranca } from '@/infra/billing';
import { dados } from '@/infra/data';

// Ações da cobrança do Pro (#79). A empresa vem sempre da sessão; do
// formulário só vêm o ciclo e se é com teste. Quem não é dono é recusado no
// domínio e de novo no banco.

const pedidoDoCheckout = z.object({
  ciclo: z.enum(['mensal', 'anual']),
  comTeste: z.enum(['0', '1']).transform((v) => v === '1'),
  // De qual tela veio, para voltar a ela com o aviso de erro.
  tela: z.enum(['assinar', 'pagar']).catch('assinar'),
});

const soOCiclo = z.object({ ciclo: z.enum(['mensal', 'anual']) });

/** O endereço da app, para o Asaas devolver a pessoa. */
async function origemDaApp(): Promise<string> {
  const h = await headers();
  const host = h.get('x-forwarded-host') ?? h.get('host') ?? 'localhost:3000';
  const local = /^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host);
  return `${local ? 'http' : 'https'}://${host}`;
}

/** Vai para a página de pagamento do Asaas: teste com cartão, assinar ou pagar o fim do teste com Pix. */
export async function irParaOPagamento(form: FormData): Promise<void> {
  const sessao = await requireSession();
  const lido = pedidoDoCheckout.safeParse({
    ciclo: form.get('ciclo'),
    comTeste: form.get('comTeste'),
    tela: form.get('tela'),
  });
  if (!lido.success) redirect('/plano');
  const { ciclo, comTeste, tela } = lido.data;
  const volta = comTeste ? `/plano/testar/cartao?ciclo=${ciclo}&` : `/plano/${tela}?`;
  const gateway = gatewayDeCobranca();
  if (!gateway) redirect(`${volta}erro=desligado`);

  let link: string;
  try {
    link = await abrirCheckout(dados(), sessao, gateway, { ciclo, comTeste, origem: await origemDaApp() });
  } catch (erro) {
    if (erro instanceof GatewayIndisponivel) redirect(`${volta}erro=asaas`);
    if (erro instanceof TesteJaUsado) redirect('/plano/assinar');
    if (erro instanceof SoODonoMudaOPlano || erro instanceof AssinaturaEmOutraSituacao) redirect('/plano');
    throw erro;
  }
  redirect(link);
}

/** Começa os 14 dias com Pix, sem cartão e sem passar pelo Asaas. */
export async function comecarOTesteComPix(form: FormData): Promise<void> {
  const sessao = await requireSession();
  const lido = soOCiclo.safeParse({ ciclo: form.get('ciclo') });
  if (!lido.success) redirect('/plano');
  try {
    await dados().naEmpresa(sessao, (repos) => repos.assinatura.iniciarTesteComPix(lido.data.ciclo));
  } catch (erro) {
    if (erro instanceof TesteJaUsado) redirect('/plano/assinar');
    if (erro instanceof SoODonoMudaOPlano || erro instanceof AssinaturaEmOutraSituacao) redirect('/plano');
    throw erro;
  }
  mudouOPlano();
  redirect('/obras?plano=teste-pix');
}

/** Cancela o teste ou a assinatura. */
export async function cancelarOPro(): Promise<void> {
  const sessao = await requireSession();
  const gateway = gatewayDeCobranca();
  try {
    // Sem gateway ligado só o teste com Pix cancela: ele não passa pelo Asaas.
    await cancelarPro(dados(), sessao, gateway ?? semGateway);
  } catch (erro) {
    if (erro instanceof GatewayIndisponivel) redirect('/plano/cancelar?erro=asaas');
    if (erro instanceof SoODonoMudaOPlano || erro instanceof AssinaturaEmOutraSituacao) redirect('/plano');
    throw erro;
  }
  mudouOPlano();
  redirect('/plano?cancelado=1');
}

/**
 * O plano mudou: as telas das obras guardadas no navegador ficam velhas. A
 * barra da obra mora no layout (issue 128) e não é refeita ao trocar de aba,
 * então sem isto o Lançar podia continuar ligado ou desligado à toa.
 */
function mudouOPlano(): void {
  revalidatePath('/obras', 'layout');
}

/** Gateway que só falha: o teste com Pix cancela sem ele. */
const semGateway = {
  nome: 'nenhum',
  criarCheckout: falha,
  buscarAssinatura: falha,
  buscarCobranca: falha,
  pixDaCobranca: falha,
  cancelarAssinatura: falha,
};

async function falha(): Promise<never> {
  throw new GatewayIndisponivel('cobrança não ligada');
}
