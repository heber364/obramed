import { ehDataValida } from '@/lib/datas';

// Textos das telas da equipe (#73). Sem nome de pessoa em endereço ou aviso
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

export function quantasPessoas(n: number): string {
  return n === 1 ? '1 pessoa' : `${n} pessoas`;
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

export const AVISOS_DA_EQUIPE = {
  salva: 'Pessoa salva na equipe.',
  outra: 'Pessoa salva. Agora a próxima.',
  tirada: 'Pessoa tirada da equipe. Os dias em que ela veio continuam no diário.',
  voltou: 'Pessoa de volta na equipe.',
} as const;

export type AvisoDaEquipe = keyof typeof AVISOS_DA_EQUIPE;

export function avisoDaEquipe(busca: Record<string, unknown>): string | undefined {
  for (const chave of Object.keys(AVISOS_DA_EQUIPE) as AvisoDaEquipe[])
    if (busca[chave] === '1') return AVISOS_DA_EQUIPE[chave];
  return undefined;
}

export const TEXTOS_DA_EQUIPE = {
  semEquipeTitulo: 'Ninguém na equipe ainda',
  semEquipe:
    'Cadastre uma vez o nome e a função de quem trabalha com você. No diário, é só marcar quem veio.',
  valeParaTodas: 'A equipe vale para todas as suas obras.',
  equipeCheia: 'A equipe já tem o máximo de pessoas. Tire alguém antes de pôr outra.',
  semPessoa: 'Essa pessoa não está mais na equipe.',
  falha: 'Não deu para salvar. Nada se perdeu. Tente de novo.',
} as const;
