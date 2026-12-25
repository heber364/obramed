import Link from 'next/link';
import { redirect } from 'next/navigation';
import { z } from 'zod';
import type { ReactNode } from 'react';
import { requireSession } from '@/auth/require-session';
import type { Subscription, ProBillingCycle, BillingData, Session } from '@/domain/entities';
import { canChangePlan } from '@/domain/rules/plans';
import { CHOICE } from '@/domain/rules/plan-notices';
import { dados } from '@/infra/data';
import { IconeErro, IconeVoltar } from '@/app/icons';
import { plans } from '@/i18n/pt-BR/plans';

const T = plans.billing;

// Peças das telas da cobrança do Pro (#79): o carregamento com a checagem do
// dono, o cabeçalho, a escolha do ciclo e o aviso de erro do Asaas.

export interface SituacaoDaCobranca {
  sessao: Session;
  assinatura: Subscription;
  cobranca: BillingData;
}

/** Só o dono chega às telas de pagar e cancelar; os outros voltam a Meu plano. */
export async function carregarParaODono(): Promise<SituacaoDaCobranca> {
  const sessao = await requireSession();
  const { papel, assinatura, cobranca } = await dados().forCompany(sessao, async (repos) => ({
    papel: await repos.members.myRole(),
    assinatura: await repos.subscription.forCompany(),
    cobranca: await repos.subscription.billing(),
  }));
  if (!canChangePlan(papel)) redirect('/plano');
  return { sessao, assinatura, cobranca };
}

const cicloDaUrl = z.enum(['mensal', 'anual']).catch('anual');
const erroDaUrl = z.enum(['asaas', 'desligado']).optional().catch(undefined);

export function lerCiclo(valor: unknown): ProBillingCycle {
  return cicloDaUrl.parse(valor);
}

export type ErroDaCobranca = z.infer<typeof erroDaUrl>;

export function lerErro(valor: unknown): ErroDaCobranca {
  return erroDaUrl.parse(valor);
}

export const TEXTO_DO_ERRO: Record<NonNullable<ErroDaCobranca>, string> = {
  asaas: T.errors.asaas,
  desligado: T.errors.off,
};

export function AvisoDeErro({ erro }: { erro: ErroDaCobranca }) {
  if (!erro) return null;
  return (
    <div className="aviso aviso--erro" role="alert">
      <IconeErro />
      <p>{TEXTO_DO_ERRO[erro]}</p>
    </div>
  );
}

export function CabecalhoDaCobranca({ titulo, voltar }: { titulo: string; voltar: string }) {
  return (
    <header className="cabecalho-tela cabecalho-tela--com-acao">
      <Link className="botao-icone" href={voltar} aria-label={T.back}>
        <IconeVoltar />
      </Link>
      <div className="cabecalho-tela__texto">
        <h1>{titulo}</h1>
      </div>
    </header>
  );
}

/** Anual ou mensal, com o anual marcado (design Pl-escolher-plano). */
export function EscolhaDoCiclo({ marcado = 'anual' }: { marcado?: ProBillingCycle }) {
  return (
    <fieldset className="pilha grupo-escolhas escolha-do-ciclo">
      <legend className="visualmente-escondido">{CHOICE.title}</legend>
      {(['anual', 'mensal'] as const).map((ciclo) => (
        <label key={ciclo} className="escolha-radio escolha-radio--alta">
          <input type="radio" name="ciclo" value={ciclo} defaultChecked={ciclo === marcado} />
          <span className="escolha-do-ciclo__texto">
            <span className="escolha-do-ciclo__rotulo">{CHOICE[ciclo].label}</span>
            <span className="escolha__detalhe">{CHOICE[ciclo].text}</span>
          </span>
        </label>
      ))}
    </fieldset>
  );
}

/** O cartão escuro com o resumo do teste. */
export function ResumoDoTeste({ ciclo, linhas }: { ciclo: ProBillingCycle; linhas: [string, string][] }) {
  return (
    <section className="card card--destaque resumo-da-cobranca" aria-label={T.summary}>
      <p className="card__rotulo">{T.summaryTitle(ciclo)}</p>
      <dl>
        {linhas.map(([rotulo, valor]) => (
          <div key={rotulo}>
            <dt>{rotulo}</dt>
            <dd>{valor}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

export function BarraDaCobranca({ children }: { children: ReactNode }) {
  return <div className="barra-acoes barra-acoes--empilhada">{children}</div>;
}
