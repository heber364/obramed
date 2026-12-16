import { VALOR_MAXIMO_CENTAVOS } from '@/dominio/regras/lancamentos';

// Teclado do valor: a pessoa digita pelos centavos. 1, 4, 8, 0, 0 dá
// R$ 148,00; mais um 0 dá R$ 1.480,00. Função pura, igual no teclado da tela
// e no teclado físico.

export type Tecla = '0' | '1' | '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9' | '00' | 'apagar';

export function ehTecla(texto: string): texto is Tecla {
  return /^(\d|00|apagar)$/.test(texto);
}

/** Novo valor em centavos depois da tecla. Passar do teto não muda nada. */
export function aplicarTecla(centavos: number, tecla: Tecla): number {
  if (tecla === 'apagar') return Math.floor(centavos / 10);
  const novo = tecla === '00' ? centavos * 100 : centavos * 10 + Number(tecla);
  return novo <= VALOR_MAXIMO_CENTAVOS ? novo : centavos;
}
