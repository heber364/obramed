// Datas civis (sem hora) circulam como texto AAAA-MM-DD. Horários são
// gravados em UTC e mostrados no fuso de São Paulo.

export const FUSO = 'America/Sao_Paulo';

const DATA_ISO = /^(\d{4})-(\d{2})-(\d{2})$/;

/** Hoje no fuso de São Paulo, como AAAA-MM-DD. */
export function hojeEmSaoPaulo(agora: Date = new Date()): string {
  // en-CA formata como AAAA-MM-DD.
  return new Intl.DateTimeFormat('en-CA', { timeZone: FUSO }).format(agora);
}

/** true se o texto é uma data AAAA-MM-DD que existe no calendário. */
export function ehDataValida(texto: string): boolean {
  const m = DATA_ISO.exec(texto);
  if (!m) return false;
  const [ano, mes, dia] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const d = new Date(Date.UTC(ano, mes - 1, dia));
  return d.getUTCFullYear() === ano && d.getUTCMonth() === mes - 1 && d.getUTCDate() === dia;
}

/** "2026-09-02" → "02/09/2026". */
export function formatarData(iso: string): string {
  const m = DATA_ISO.exec(iso);
  return m ? `${m[3]}/${m[2]}/${m[1]}` : iso;
}

/** Quantos dias de obra: o dia do início é o dia 1. */
export function diaDaObra(inicio: string, hoje: string): number {
  const dias = (Date.parse(`${hoje}T00:00:00Z`) - Date.parse(`${inicio}T00:00:00Z`)) / 86_400_000;
  return Math.max(1, Math.floor(dias) + 1);
}
