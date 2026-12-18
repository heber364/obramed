import type { FuncaoDoDia } from '../entidades';

// "1 mestre de obras, 2 pedreiros, 1 servente e 1 ajudante" (#73, D2-dono-dia).
// O dono da obra vê só função e quantidade, nunca o nome. Quem veio sem
// cadastro aparece como ajudante.

/** Plural da primeira palavra: "mestre de obras" → "mestres de obras". */
export function pluralDaFuncao(funcao: string): string {
  const [primeira = '', ...resto] = funcao.split(' ');
  let plural: string;
  if (/[aeiouáéíóúâêôãõ]$/i.test(primeira)) plural = `${primeira}s`;
  else if (/[rz]$/i.test(primeira)) plural = `${primeira}es`;
  else if (/al$|el$|ol$|ul$/i.test(primeira)) plural = `${primeira.slice(0, -1)}is`;
  else if (/m$/i.test(primeira)) plural = `${primeira.slice(0, -1)}ns`;
  else plural = primeira;
  return [plural, ...resto].join(' ');
}

function parte(quantidade: number, funcao: string): string {
  const texto = funcao.trim().toLocaleLowerCase('pt-BR');
  return `${quantidade} ${quantidade === 1 ? texto : pluralDaFuncao(texto)}`;
}

function juntar(partes: string[]): string {
  if (partes.length <= 1) return partes.join('');
  return `${partes.slice(0, -1).join(', ')} e ${partes.at(-1)}`;
}

/**
 * Linha das funções do dia. `equipe` é o total do dia; o que passa das
 * funções marcadas são os ajudantes sem cadastro. Vazio quando ninguém foi
 * marcado: aí a tela mostra só o total, como antes.
 */
export function textoDasFuncoes(funcoes: readonly FuncaoDoDia[], equipe: number): string {
  if (funcoes.length === 0) return '';
  const marcados = funcoes.reduce((soma, f) => soma + f.quantidade, 0);
  const partes = funcoes.map((f) => parte(f.quantidade, f.funcao));
  const avulsos = equipe - marcados;
  if (avulsos > 0) partes.push(parte(avulsos, 'ajudante'));
  return juntar(partes);
}
