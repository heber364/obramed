import { team as T } from '@/i18n/pt-BR/team';
import { ehDataValida } from '@/lib/dates';

// Funções das telas da equipe (#73); o texto fica em src/i18n/pt-BR/team.ts. Sem nome de pessoa em endereço ou aviso
// de URL: o aviso depois de salvar é genérico.

/** "ZC" para "Zé Carlos"; "A" para "Ana". Só letras. */
export function iniciais(nome: string): string {
  const partes = nome
    .trim()
    .split(/\s+/)
    .map((p) => [...p].find((c) => /\p{L}/u.test(c)))
    .filter((c): c is string => c !== undefined);
  const escolhidas = partes.length > 1 ? [partes[0], partes[partes.length - 1]] : partes.slice(0, 1);
  return escolhidas.join('').toLocaleUpperCase('pt-BR');
}

/**
 * De onde a pessoa veio para a equipe: "hoje" é o formulário de hoje, uma
 * data é o "Editar o dia" daquela data. Qualquer outra coisa volta ao diário.
 */
export type Origem = 'hoje' | string | undefined;

export function lerOrigem(de: unknown): Origem {
  if (de === 'hoje') return 'hoje';
  return typeof de === 'string' && ehDataValida(de) ? de : undefined;
}

export function voltarDaEquipe(obraId: string, de: Origem): string {
  if (de === 'hoje') return `/obras/${obraId}/diario/hoje`;
  if (de) return `/obras/${obraId}/diario/${de}/editar`;
  return `/obras/${obraId}/diario`;
}

/** Endereço dentro da equipe, guardando a origem para o Voltar da lista. */
export function naEquipe(obraId: string, caminho: string, de: Origem, aviso?: string): string {
  const busca = new URLSearchParams();
  if (de) busca.set('de', de);
  if (aviso) busca.set(aviso, '1');
  const q = busca.toString();
  return `/obras/${obraId}/equipe${caminho}${q ? `?${q}` : ''}`;
}

export type AvisoDaEquipe = keyof typeof T.notices;

export function avisoDaEquipe(busca: Record<string, unknown>): string | undefined {
  for (const chave of Object.keys(T.notices) as AvisoDaEquipe[])
    if (busca[chave] === '1') return T.notices[chave];
  return undefined;
}
