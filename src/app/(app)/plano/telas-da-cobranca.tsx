import Link from 'next/link';
import { redirect } from 'next/navigation';
import { z } from 'zod';
import type { ReactNode } from 'react';
import { exigirSessao } from '@/auth/exigir-sessao';
import type { Assinatura, CicloDoPro, DadosDaCobranca, Sessao } from '@/dominio/entidades';
import { podeMudarOPlano } from '@/dominio/regras/planos';
import { ESCOLHA } from '@/dominio/regras/avisos-do-plano';
import { dados } from '@/infra/dados';
import { IconeErro, IconeVoltar } from '@/app/icones';

// Peças das telas da cobrança do Pro (#79): o carregamento com a checagem do
// dono, o cabeçalho, a escolha do ciclo e o aviso de erro do Asaas.

export interface SituacaoDaCobranca {
  sessao: Sessao;
  assinatura: Assinatura;
  cobranca: DadosDaCobranca;
}

/** Só o dono chega às telas de pagar e cancelar; os outros voltam a Meu plano. */
export async function carregarParaODono(): Promise<SituacaoDaCobranca> {
  const sessao = await exigirSessao();
  const { papel, assinatura, cobranca } = await dados().naEmpresa(sessao, async (repos) => ({
    papel: await repos.membros.meuPapel(),
    assinatura: await repos.assinatura.daEmpresa(),
    cobranca: await repos.assinatura.cobranca(),
  }));
  if (!podeMudarOPlano(papel)) redirect('/plano');
  return { sessao, assinatura, cobranca };
}

const cicloDaUrl = z.enum(['mensal', 'anual']).catch('anual');
const erroDaUrl = z.enum(['asaas', 'desligado']).optional().catch(undefined);

export function lerCiclo(valor: unknown): CicloDoPro {
  return cicloDaUrl.parse(valor);
}

export type ErroDaCobranca = z.infer<typeof erroDaUrl>;

export function lerErro(valor: unknown): ErroDaCobranca {
  return erroDaUrl.parse(valor);
}

export const TEXTO_DO_ERRO: Record<NonNullable<ErroDaCobranca>, string> = {
  asaas: 'Não conseguimos falar com o Asaas agora. Tente de novo em alguns minutos.',
  desligado: 'O pagamento ainda não está ligado nesta versão do app.',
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
      <Link className="botao-icone" href={voltar} aria-label="Voltar">
        <IconeVoltar />
      </Link>
      <div className="cabecalho-tela__texto">
        <h1>{titulo}</h1>
      </div>
    </header>
  );
}

/** Anual ou mensal, com o anual marcado (design Pl-escolher-plano). */
export function EscolhaDoCiclo({ marcado = 'anual' }: { marcado?: CicloDoPro }) {
  return (
    <fieldset className="pilha grupo-escolhas escolha-do-ciclo">
      <legend className="visualmente-escondido">{ESCOLHA.titulo}</legend>
      {(['anual', 'mensal'] as const).map((ciclo) => (
        <label key={ciclo} className="escolha-radio escolha-radio--alta">
          <input type="radio" name="ciclo" value={ciclo} defaultChecked={ciclo === marcado} />
          <span className="escolha-do-ciclo__texto">
            <span className="escolha-do-ciclo__rotulo">{ESCOLHA[ciclo].rotulo}</span>
            <span className="escolha__detalhe">{ESCOLHA[ciclo].texto}</span>
          </span>
        </label>
      ))}
    </fieldset>
  );
}

/** O cartão escuro com o resumo do teste. */
export function ResumoDoTeste({ ciclo, linhas }: { ciclo: CicloDoPro; linhas: [string, string][] }) {
  return (
    <section className="card card--destaque resumo-da-cobranca" aria-label="Resumo">
      <p className="card__rotulo">Resumo · {ciclo}</p>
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
