import { describe, expect, it } from 'vitest';
import { FORMATO_DO_TOKEN_DO_LINK, gerarTokenDoLink, hashDoTokenDoLink } from '@/auth/token';
import {
  CABECALHOS_DO_LINK,
  FOTOS_POR_IP,
  VISITAS_POR_IP,
  arquivarObra,
  gerarLinkDoDono,
  linkVenceu,
  valeAteDe,
  visitaDentroDoLimite,
} from '@/dominio/regras/link-do-dono';
import { criarDadosEmMemoria } from '@/infra/memoria/dados-em-memoria';

const agora = new Date('2026-12-16T20:40:00Z');
const DIA = 86_400_000;

describe('regras do link do dono', () => {
  it('validade de 90 e 30 dias, e "até arquivar" com teto de 1 ano', () => {
    expect(valeAteDe('90_dias', agora).getTime() - agora.getTime()).toBe(90 * DIA);
    expect(valeAteDe('30_dias', agora).getTime() - agora.getTime()).toBe(30 * DIA);
    expect(valeAteDe('ate_arquivar', agora).getTime() - agora.getTime()).toBe(365 * DIA);
  });

  it('o link vence no instante da validade', () => {
    expect(linkVenceu({ valeAte: new Date(agora.getTime() + 1) }, agora)).toBe(false);
    expect(linkVenceu({ valeAte: agora }, agora)).toBe(true);
  });

  it('token de 32 bytes em base64url, e o banco só recebe os 32 bytes do sha256', () => {
    const token = gerarTokenDoLink();
    expect(token).toMatch(FORMATO_DO_TOKEN_DO_LINK);
    expect(gerarTokenDoLink()).not.toBe(token);
    expect(hashDoTokenDoLink(token)).toHaveLength(32);
    expect(hashDoTokenDoLink(token).equals(hashDoTokenDoLink(token))).toBe(true);
  });

  it('até 60 visitas por IP passam; a 61ª não, e outro IP não é afetado', async () => {
    const d = criarDadosEmMemoria();
    for (let i = 0; i < VISITAS_POR_IP; i++)
      expect(await visitaDentroDoLimite(d.tentativasLogin, '203.0.113.7')).toBe(true);
    expect(await visitaDentroDoLimite(d.tentativasLogin, '203.0.113.7')).toBe(false);
    expect(await visitaDentroDoLimite(d.tentativasLogin, '203.0.113.8')).toBe(true);
    // A janela anda: dali a 11 minutos, o mesmo IP volta a passar.
    expect(
      await visitaDentroDoLimite(d.tentativasLogin, '203.0.113.7', new Date(Date.now() + 11 * 60_000)),
    ).toBe(true);
  });

  it('fotos contam num limite à parte, maior', async () => {
    const d = criarDadosEmMemoria();
    const ip = '203.0.113.9';
    for (let i = 0; i < VISITAS_POR_IP; i++) await visitaDentroDoLimite(d.tentativasLogin, ip);
    expect(await visitaDentroDoLimite(d.tentativasLogin, ip)).toBe(false);
    for (let i = 0; i < FOTOS_POR_IP; i++)
      expect(await visitaDentroDoLimite(d.tentativasLogin, ip, new Date(), 'foto')).toBe(true);
    expect(await visitaDentroDoLimite(d.tentativasLogin, ip, new Date(), 'foto')).toBe(false);
  });

  it('arquivar a obra revoga o link junto', async () => {
    const d = criarDadosEmMemoria();
    const conta = {
      usuarioId: crypto.randomUUID(),
      empresaId: crypto.randomUUID(),
      email: 'a@teste.invalid',
      nome: 'Paulo',
      senhaHash: 'x',
      nomeEmpresa: 'Lima',
    };
    await d.criarConta(conta);
    const ctx = { empresaId: conta.empresaId, usuarioId: conta.usuarioId };
    const token = hashDoTokenDoLink(gerarTokenDoLink());
    await d.naEmpresa(ctx, async (r) => {
      const obra = await r.obras.criar({ nome: 'Casa' });
      expect(await gerarLinkDoDono(r, obra.id, token, '90_dias')).toBeDefined();
      expect(await arquivarObra(r, obra.id)).toBe(true);
      expect(await r.linksDoDono.atual(obra.id)).toBeUndefined();
      expect(await arquivarObra(r, obra.id)).toBe(false);
    });
    expect(await d.publico.obraDoLink(token)).toBeUndefined();
  });

  it('a página do dono não indexa e não manda o token adiante', () => {
    expect(CABECALHOS_DO_LINK).toMatchObject({
      'Referrer-Policy': 'no-referrer',
      'X-Robots-Tag': 'noindex, nofollow',
      'Cache-Control': 'private, no-store',
    });
  });
});
