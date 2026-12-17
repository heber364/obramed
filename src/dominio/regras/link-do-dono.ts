import type { LinkDoDono } from '../entidades';
import type { RepositoriosDaEmpresa, TentativasLoginRepositorio } from '../repositorios';

// Regras do link do dono da obra (#15). O token é gerado e transformado em
// hash fora daqui (src/auth/token.ts); o domínio só vê o hash.

const DIA_MS = 86_400_000;

/**
 * Quanto o link vale. "Até arquivar a obra" também tem teto de 1 ano
 * (decisão do Héber); o banco recusa mais que isso.
 */
export const DIAS_DE_VALIDADE = {
  '90_dias': 90,
  '30_dias': 30,
  ate_arquivar: 365,
} as const;

export type Validade = keyof typeof DIAS_DE_VALIDADE;

export const VALIDADES = Object.keys(DIAS_DE_VALIDADE) as Validade[];

export function valeAteDe(validade: Validade, agora: Date = new Date()): Date {
  return new Date(agora.getTime() + DIAS_DE_VALIDADE[validade] * DIA_MS);
}

export function linkVenceu(link: Pick<LinkDoDono, 'valeAte'>, agora: Date = new Date()): boolean {
  return link.valeAte.getTime() <= agora.getTime();
}

/**
 * Gera o link da obra, revogando o anterior. Roda dentro de `naEmpresa`.
 * undefined se a obra não existe, é de outra empresa ou está arquivada.
 */
export async function gerarLinkDoDono(
  repos: Pick<RepositoriosDaEmpresa, 'linksDoDono'>,
  obraId: string,
  tokenHash: Uint8Array,
  validade: Validade,
  agora: Date = new Date(),
): Promise<LinkDoDono | undefined> {
  return repos.linksDoDono.gerar(obraId, tokenHash, valeAteDe(validade, agora));
}

/** Arquiva a obra e revoga o link do dono na mesma unidade de trabalho. */
export async function arquivarObra(
  repos: Pick<RepositoriosDaEmpresa, 'obras' | 'linksDoDono'>,
  obraId: string,
): Promise<boolean> {
  const arquivou = await repos.obras.arquivar(obraId);
  if (arquivou) await repos.linksDoDono.revogar(obraId);
  return arquivou;
}

/**
 * Limite da página pública: 60 visitas por IP a cada 10 minutos (revisão do
 * arquiteto). Conta toda resposta, inclusive link inválido e a imagem de
 * prévia, para quem testa tokens em massa não passar.
 *
 * As fotos contam num limite à parte, de 600: uma página abre até 30
 * miniaturas, e contar cada uma no limite da página travaria o dono na
 * segunda visita. Quem testa tokens pela rota da foto também esbarra nele.
 */
export const VISITAS_POR_IP = 60;
export const FOTOS_POR_IP = 600;
export const JANELA_DAS_VISITAS_MS = 10 * 60 * 1000;

export type Visita = 'pagina' | 'foto';

/** Registra a visita e diz se ela ainda cabe no limite. */
export async function visitaDentroDoLimite(
  repo: TentativasLoginRepositorio,
  ip: string,
  agora: Date = new Date(),
  visita: Visita = 'pagina',
): Promise<boolean> {
  const visitas = await repo.registrarEContar(
    visita === 'foto' ? `link-foto:${ip}` : `link:${ip}`,
    new Date(agora.getTime() - JANELA_DAS_VISITAS_MS),
  );
  return visitas <= (visita === 'foto' ? FOTOS_POR_IP : VISITAS_POR_IP);
}

/**
 * Cabeçalhos de toda resposta em /d/*. no-referrer é o mais importante: o
 * token está na URL e o rodapé leva à landing.
 */
export const CABECALHOS_DO_LINK: Readonly<Record<string, string>> = {
  'X-Robots-Tag': 'noindex, nofollow',
  'Referrer-Policy': 'no-referrer',
  'Cache-Control': 'private, no-store',
  'X-Content-Type-Options': 'nosniff',
};
