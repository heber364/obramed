import type { RepositoriosDaEmpresa } from '../repositorios';
import {
  DIAS_NO_PDF_MAXIMO,
  FOTOS_POR_DIA_NO_PDF,
  resolverPeriodoDoPdf,
  type PeriodoDoPdf,
} from './diario-em-pdf';

// Tela "PDF do diário" (#74, board D2-pdf-periodo): quantos dias registrados
// e quantas fotos entram em cada opção pronta (este dia, esta semana, este
// mês), para a pessoa ver o tamanho do PDF antes de gerar.

export type EscolhaPronta = 'dia' | 'semana' | 'mes';

export interface ContagemDaOpcao {
  periodo: PeriodoDoPdf;
  dias: number;
  /** Fotos que entram no PDF: até FOTOS_POR_DIA_NO_PDF de cada dia registrado. */
  fotos: number;
}

export type ContagemDasOpcoes = Record<EscolhaPronta, ContagemDaOpcao>;

const ESCOLHAS: readonly EscolhaPronta[] = ['dia', 'semana', 'mes'];

/**
 * Roda dentro de `naEmpresa`. `dia` já foi validado (AAAA-MM-DD). Uma leitura
 * do diário e uma das fotos cobrem as três opções: o mês e a semana do dia
 * cabem em 37 dias.
 */
export async function contarOpcoesDoPdf(
  repos: Pick<RepositoriosDaEmpresa, 'diario' | 'arquivos'>,
  obraId: string,
  dia: string,
): Promise<ContagemDasOpcoes> {
  const periodos = ESCOLHAS.map((escolha) => {
    const p = resolverPeriodoDoPdf({ escolha, dia });
    if ('erro' in p) throw new Error('Dia inválido para o PDF.');
    return [escolha, p] as const;
  });
  const de = periodos.reduce((min, [, p]) => (p.de < min ? p.de : min), dia);
  const ate = periodos.reduce((max, [, p]) => (p.ate > max ? p.ate : max), dia);

  const depoisDoFim = new Date(Date.parse(`${ate}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10);
  const registros = await repos.diario.listar(obraId, {
    antesDe: depoisDoFim,
    limite: DIAS_NO_PDF_MAXIMO + 7,
  });
  const datas = registros.map((r) => r.data).filter((d) => d >= de && d <= ate);

  const fotosPorDia = new Map<string, number>();
  for (const foto of await repos.arquivos.listar(obraId)) {
    if (foto.dataDoDiario < de || foto.dataDoDiario > ate) continue;
    fotosPorDia.set(foto.dataDoDiario, (fotosPorDia.get(foto.dataDoDiario) ?? 0) + 1);
  }

  const contagem = {} as ContagemDasOpcoes;
  for (const [escolha, periodo] of periodos) {
    const doPeriodo = datas.filter((d) => d >= periodo.de && d <= periodo.ate);
    contagem[escolha] = {
      periodo,
      dias: doPeriodo.length,
      fotos: doPeriodo.reduce((soma, d) => soma + Math.min(FOTOS_POR_DIA_NO_PDF, fotosPorDia.get(d) ?? 0), 0),
    };
  }
  return contagem;
}
