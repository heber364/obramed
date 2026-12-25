import type { Weather, DiaryEntry } from '@/domain/entities';
import { WEATHERS, MAX_CREW_SIZE, MAX_SERVICES_LENGTH } from '@/domain/rules/diary';
import { dailyLog as T } from '@/i18n/pt-BR/daily-log';
import { dayAndTime, dayAndMonth, isValidDate, todayInSaoPaulo, timeInSaoPaulo } from '@/lib/dates';

// Contas pequenas das telas do diário (#14). Sem React, para testar. O texto
// fica em `@/i18n/pt-BR/daily-log`.

/** O que a linha do tempo mostra de cada dia. Vai do servidor para a tela. */
export type DiaDaLinha = Pick<DiaryEntry, 'date' | 'weather' | 'crewSize' | 'services'>;

export function diaDaLinha(r: DiaryEntry): DiaDaLinha {
  return { date: r.date, weather: r.weather, crewSize: r.crewSize, services: r.services };
}

/** Aviso depois de salvar: "Dia 16/12 registrado." Data inválida não mostra nada. */
export function avisoDeSalvo(busca: { registrado?: string; atualizado?: string }): string | undefined {
  if (busca.registrado && isValidDate(busca.registrado)) return T.registered(dayAndMonth(busca.registrado));
  if (busca.atualizado && isValidDate(busca.atualizado)) return T.updated(dayAndMonth(busca.atualizado));
  return undefined;
}

/** "às 17h40" no mesmo dia do registro; "em 16/12, 08h10" em outro dia. */
function quando(instante: Date, data: string): string {
  return todayInSaoPaulo(instante) === data
    ? T.footer.atTime(timeInSaoPaulo(instante))
    : T.footer.onDate(dayAndTime(instante));
}

/** "Registrado por Paulo Lima às 17h40. Editado às 18h02." */
export function rodapeDoDia(
  r: Pick<DiaryEntry, 'date' | 'createdByName' | 'createdAt' | 'updatedByName' | 'updatedAt'>,
): string {
  const registrado = T.footer.registered(r.createdByName, quando(r.createdAt, r.date));
  if (!r.updatedAt) return registrado;
  const editor = r.updatedByName && r.updatedByName !== r.createdByName ? r.updatedByName : null;
  return `${registrado} ${T.footer.edited(editor, quando(r.updatedAt, r.date))}`;
}

/**
 * Setas no grupo do clima: direita e baixo vão para o próximo, esquerda e cima
 * para o anterior, dando a volta. Home e End vão às pontas. Outra tecla: null.
 */
export function climaPelaTecla(atual: Weather | undefined, tecla: string): Weather | null {
  const ultimo = WEATHERS.length - 1;
  const i = WEATHERS.findIndex((c) => c.value === atual);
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
  return WEATHERS[proximo]?.value ?? null;
}

/** Equipe digitada: só números, de 0 a 999. Vazio fica vazio enquanto digita. */
export function equipeDigitada(texto: string): string {
  const numeros = texto.replace(/\D/g, '').slice(0, 3);
  if (numeros === '') return '';
  return String(Math.min(Number(numeros), MAX_CREW_SIZE));
}

/** Botões − e +: não desce de 0 nem passa de 999. */
export function equipeMaisUm(texto: string, passo: 1 | -1): string {
  const atual = Number(equipeDigitada(texto) || '0');
  return String(Math.min(Math.max(atual + passo, 0), MAX_CREW_SIZE));
}

/** "62 de 500" ao lado do campo. */
export function contagemDeLetras(texto: string): string {
  return T.form.letterCount(texto.length, MAX_SERVICES_LENGTH);
}

/** Para o leitor de tela, só quando faltam 50 ou menos. */
export function avisoDeLetras(texto: string): string {
  const faltam = MAX_SERVICES_LENGTH - texto.length;
  if (faltam > 50) return '';
  if (faltam <= 0) return T.form.limitReached;
  return faltam === 1 ? T.form.oneLetterLeft : T.form.lettersLeft(faltam);
}

/** Palavra ao lado do número da equipe. */
export function palavraDaEquipe(texto: string): string {
  return texto === '1' ? T.whoCame.person : T.whoCame.people;
}

/** "6 na obra" no topo do "Quem veio hoje". */
export function totalNaObra(total: number): string {
  return T.whoCame.total(total);
}

/**
 * Total do dia: marcados + avulsos, sem passar de 999. Vazio nos avulsos
 * conta 0 enquanto digita.
 */
export function totalDoDia(marcados: number, avulsos: string): number {
  return Math.min(marcados + Number(equipeDigitada(avulsos) || '0'), MAX_CREW_SIZE);
}

/** "1 sem cadastro" na lista de quem esteve na obra. */
export function semCadastro(n: number): string {
  return T.unregistered(n);
}
