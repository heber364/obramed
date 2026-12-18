import type { Clima, RegistroDoDiario } from '@/dominio/entidades';
import { CLIMAS, EQUIPE_MAXIMA, SERVICOS_MAXIMO } from '@/dominio/regras/diario';
import { diaEHora, diaEMes, ehDataValida, hojeEmSaoPaulo, horaEmSaoPaulo } from '@/lib/datas';

// Textos e contas pequenas das telas do diário (#14). Sem React, para testar.

/** O que a linha do tempo mostra de cada dia. Vai do servidor para a tela. */
export type DiaDaLinha = Pick<RegistroDoDiario, 'data' | 'clima' | 'equipe' | 'servicos'>;

export function diaDaLinha(r: RegistroDoDiario): DiaDaLinha {
  return { data: r.data, clima: r.clima, equipe: r.equipe, servicos: r.servicos };
}

/** Aviso depois de salvar: "Dia 16/12 registrado." Data inválida não mostra nada. */
export function avisoDeSalvo(busca: { registrado?: string; atualizado?: string }): string | undefined {
  if (busca.registrado && ehDataValida(busca.registrado))
    return `Dia ${diaEMes(busca.registrado)} registrado.`;
  if (busca.atualizado && ehDataValida(busca.atualizado))
    return `Dia ${diaEMes(busca.atualizado)} atualizado.`;
  return undefined;
}

/** "às 17h40" no mesmo dia do registro; "em 16/12, 08h10" em outro dia. */
function quando(instante: Date, data: string): string {
  return hojeEmSaoPaulo(instante) === data ? `às ${horaEmSaoPaulo(instante)}` : `em ${diaEHora(instante)}`;
}

/** "Registrado por Paulo Lima às 17h40. Editado às 18h02." */
export function rodapeDoDia(
  r: Pick<RegistroDoDiario, 'data' | 'criadoPorNome' | 'criadoEm' | 'alteradoPorNome' | 'alteradoEm'>,
): string {
  const autor = r.criadoPorNome ? ` por ${r.criadoPorNome}` : '';
  const registrado = `Registrado${autor} ${quando(r.criadoEm, r.data)}.`;
  if (!r.alteradoEm) return registrado;
  const editor =
    r.alteradoPorNome && r.alteradoPorNome !== r.criadoPorNome ? ` por ${r.alteradoPorNome}` : '';
  return `${registrado} Editado${editor} ${quando(r.alteradoEm, r.data)}.`;
}

/**
 * Setas no grupo do clima: direita e baixo vão para o próximo, esquerda e cima
 * para o anterior, dando a volta. Home e End vão às pontas. Outra tecla: null.
 */
export function climaPelaTecla(atual: Clima | undefined, tecla: string): Clima | null {
  const ultimo = CLIMAS.length - 1;
  const i = CLIMAS.findIndex((c) => c.valor === atual);
  let proximo: number;
  switch (tecla) {
    case 'ArrowRight':
    case 'ArrowDown':
      proximo = i < 0 || i === ultimo ? 0 : i + 1;
      break;
    case 'ArrowLeft':
    case 'ArrowUp':
      proximo = i <= 0 ? ultimo : i - 1;
      break;
    case 'Home':
      proximo = 0;
      break;
    case 'End':
      proximo = ultimo;
      break;
    default:
      return null;
  }
  return CLIMAS[proximo]?.valor ?? null;
}

/** Equipe digitada: só números, de 0 a 999. Vazio fica vazio enquanto digita. */
export function equipeDigitada(texto: string): string {
  const numeros = texto.replace(/\D/g, '').slice(0, 3);
  if (numeros === '') return '';
  return String(Math.min(Number(numeros), EQUIPE_MAXIMA));
}

/** Botões − e +: não desce de 0 nem passa de 999. */
export function equipeMaisUm(texto: string, passo: 1 | -1): string {
  const atual = Number(equipeDigitada(texto) || '0');
  return String(Math.min(Math.max(atual + passo, 0), EQUIPE_MAXIMA));
}

/** "62 de 500" ao lado do campo. */
export function contagemDeLetras(texto: string): string {
  return `${texto.length} de ${SERVICOS_MAXIMO}`;
}

/** Para o leitor de tela, só quando faltam 50 ou menos. */
export function avisoDeLetras(texto: string): string {
  const faltam = SERVICOS_MAXIMO - texto.length;
  if (faltam > 50) return '';
  if (faltam <= 0) return 'Chegou ao limite de letras.';
  return faltam === 1 ? 'Falta 1 letra.' : `Faltam ${faltam} letras.`;
}

/** Palavra ao lado do número da equipe. */
export function palavraDaEquipe(texto: string): string {
  return texto === '1' ? 'pessoa' : 'pessoas';
}

/** "6 na obra" no topo do "Quem veio hoje". */
export function totalNaObra(total: number): string {
  return `${total} na obra`;
}

/**
 * Total do dia: marcados + avulsos, sem passar de 999. Vazio nos avulsos
 * conta 0 enquanto digita.
 */
export function totalDoDia(marcados: number, avulsos: string): number {
  return Math.min(marcados + Number(equipeDigitada(avulsos) || '0'), EQUIPE_MAXIMA);
}

/** "1 sem cadastro" na lista de quem esteve na obra. */
export function semCadastro(n: number): string {
  return `${n} sem cadastro`;
}
