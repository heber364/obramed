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

const MES = /^(\d{4})-(\d{2})$/;
const NOMES_DOS_MESES = [
  'Janeiro',
  'Fevereiro',
  'Março',
  'Abril',
  'Maio',
  'Junho',
  'Julho',
  'Agosto',
  'Setembro',
  'Outubro',
  'Novembro',
  'Dezembro',
];
const DIAS_DA_SEMANA = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
const DIAS_DA_SEMANA_POR_EXTENSO = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];

/** true se o texto é um mês AAAA-MM. */
export function ehMesValido(texto: string): boolean {
  const m = MES.exec(texto);
  return m !== null && Number(m[2]) >= 1 && Number(m[2]) <= 12;
}

/** "2026-12-16" → "2026-12". */
export function mesDe(data: string): string {
  return data.slice(0, 7);
}

/** Primeiro e último dia do mês, para filtrar: "2026-02" → 2026-02-01 a 2026-02-28. */
export function limitesDoMes(mes: string): { de: string; ate: string } {
  const [ano, m] = mes.split('-').map(Number) as [number, number];
  const ultimo = new Date(Date.UTC(ano, m, 0)).getUTCDate();
  return { de: `${mes}-01`, ate: `${mes}-${String(ultimo).padStart(2, '0')}` };
}

/** Anda `n` meses para frente (ou para trás, com n negativo). */
export function deslocarMes(mes: string, n: number): string {
  const [ano, m] = mes.split('-').map(Number) as [number, number];
  const d = new Date(Date.UTC(ano, m - 1 + n, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
}

/** "2026-12" → "Dezembro 2026". */
export function nomeDoMes(mes: string): string {
  const [ano, m] = mes.split('-').map(Number) as [number, number];
  return `${NOMES_DOS_MESES[m - 1] ?? ''} ${ano}`;
}

/** "2026-12" → "dezembro", para frases como "Nada lançado em dezembro". */
export function nomeDoMesMinusculo(mes: string): string {
  return (NOMES_DOS_MESES[Number(mes.slice(5, 7)) - 1] ?? '').toLowerCase();
}

/** Grupo da lista: "Hoje · 16/12", "Ontem · 15/12" ou "Sex · 12/12". */
export function rotuloDoDia(data: string, hoje: string): string {
  const ddmm = `${data.slice(8, 10)}/${data.slice(5, 7)}`;
  if (data === hoje) return `Hoje · ${ddmm}`;
  const dias = (Date.parse(`${hoje}T00:00:00Z`) - Date.parse(`${data}T00:00:00Z`)) / 86_400_000;
  if (dias === 1) return `Ontem · ${ddmm}`;
  const semana = DIAS_DA_SEMANA[new Date(`${data}T00:00:00Z`).getUTCDay()] ?? '';
  return `${semana} · ${ddmm}`;
}

/**
 * O instante em que começou o dia de hoje em São Paulo. O Brasil não tem
 * horário de verão desde 2019, então o dia começa às 03:00 UTC.
 */
export function inicioDoDiaEmSaoPaulo(agora: Date = new Date()): Date {
  return new Date(`${hojeEmSaoPaulo(agora)}T00:00:00-03:00`);
}

/** "16/12, 17h40" no fuso de São Paulo. */
export function diaEHora(instante: Date): string {
  const partes = new Intl.DateTimeFormat('pt-BR', {
    timeZone: FUSO,
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(instante);
  const parte = (tipo: Intl.DateTimeFormatPartTypes) => partes.find((p) => p.type === tipo)?.value ?? '';
  return `${parte('day')}/${parte('month')}, ${parte('hour')}h${parte('minute')}`;
}

/** "2026-12-15" → "15/12". */
export function diaEMes(data: string): string {
  return `${data.slice(8, 10)}/${data.slice(5, 7)}`;
}

/** Dia do diário na linha do tempo: "Seg · 15/12". */
export function rotuloCurtoDoDia(data: string): string {
  const semana = DIAS_DA_SEMANA[new Date(`${data}T00:00:00Z`).getUTCDay()] ?? '';
  return `${semana} · ${diaEMes(data)}`;
}

/** "Terça, 16/12". */
export function semanaEDia(data: string): string {
  const semana = DIAS_DA_SEMANA_POR_EXTENSO[new Date(`${data}T00:00:00Z`).getUTCDay()] ?? '';
  return `${semana}, ${diaEMes(data)}`;
}

/** Botão de data do formulário: "Hoje · Terça, 16/12", "Ontem · Segunda, 15/12" ou "Domingo, 14/12". */
export function rotuloLongoDoDia(data: string, hoje: string): string {
  const texto = semanaEDia(data);
  if (data === hoje) return `Hoje · ${texto}`;
  const dias = (Date.parse(`${hoje}T00:00:00Z`) - Date.parse(`${data}T00:00:00Z`)) / 86_400_000;
  return dias === 1 ? `Ontem · ${texto}` : texto;
}

/** Hora no fuso de São Paulo, como na placa: "17h40". */
export function horaEmSaoPaulo(momento: Date): string {
  const partes = new Intl.DateTimeFormat('pt-BR', {
    timeZone: FUSO,
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(momento);
  const parte = (tipo: string) => partes.find((p) => p.type === tipo)?.value ?? '00';
  return `${parte('hour')}h${parte('minute')}`;
}
