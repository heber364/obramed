import { describe, expect, it } from 'vitest';
import { LINK_TOKEN_FORMAT, generateLinkToken, hashLinkToken } from '@/auth/token';
import {
  LINK_HEADERS,
  PHOTOS_PER_IP,
  VISITS_PER_IP,
  archiveProject,
  buildOwnerLink,
  linkExpired,
  validUntilFor,
  visitWithinLimit,
} from '@/domain/rules/owner-link';
import { criarDadosEmMemoria } from '@/infra/memory/memory-data';

const agora = new Date('2026-12-16T20:40:00Z');
const DIA = 86_400_000;

describe('regras do link do dono', () => {
  it('validade de 90 e 30 dias, e "até arquivar" com teto de 1 ano', () => {
    expect(validUntilFor('90_dias', agora).getTime() - agora.getTime()).toBe(90 * DIA);
    expect(validUntilFor('30_dias', agora).getTime() - agora.getTime()).toBe(30 * DIA);
    expect(validUntilFor('ate_arquivar', agora).getTime() - agora.getTime()).toBe(365 * DIA);
  });

  it('o link vence no instante da validade', () => {
    expect(linkExpired({ validUntil: new Date(agora.getTime() + 1) }, agora)).toBe(false);
    expect(linkExpired({ validUntil: agora }, agora)).toBe(true);
  });

  it('token de 32 bytes em base64url, e o banco só recebe os 32 bytes do sha256', () => {
    const token = generateLinkToken();
    expect(token).toMatch(LINK_TOKEN_FORMAT);
    expect(generateLinkToken()).not.toBe(token);
    expect(hashLinkToken(token)).toHaveLength(32);
    expect(hashLinkToken(token).equals(hashLinkToken(token))).toBe(true);
  });

  it('até 60 visitas por IP passam; a 61ª não, e outro IP não é afetado', async () => {
    const d = criarDadosEmMemoria();
    for (let i = 0; i < VISITS_PER_IP; i++)
      expect(await visitWithinLimit(d.loginAttempts, '203.0.113.7')).toBe(true);
    expect(await visitWithinLimit(d.loginAttempts, '203.0.113.7')).toBe(false);
    expect(await visitWithinLimit(d.loginAttempts, '203.0.113.8')).toBe(true);
    // A janela anda: dali a 11 minutos, o mesmo IP volta a passar.
    expect(await visitWithinLimit(d.loginAttempts, '203.0.113.7', new Date(Date.now() + 11 * 60_000))).toBe(
      true,
    );
  });

  it('fotos contam num limite à parte, maior', async () => {
    const d = criarDadosEmMemoria();
    const ip = '203.0.113.9';
    for (let i = 0; i < VISITS_PER_IP; i++) await visitWithinLimit(d.loginAttempts, ip);
    expect(await visitWithinLimit(d.loginAttempts, ip)).toBe(false);
    for (let i = 0; i < PHOTOS_PER_IP; i++)
      expect(await visitWithinLimit(d.loginAttempts, ip, new Date(), 'foto')).toBe(true);
    expect(await visitWithinLimit(d.loginAttempts, ip, new Date(), 'foto')).toBe(false);
  });

  it('arquivar a obra revoga o link junto', async () => {
    const d = criarDadosEmMemoria();
    const conta = {
      userId: crypto.randomUUID(),
      companyId: crypto.randomUUID(),
      email: 'a@teste.invalid',
      name: 'Paulo',
      passwordHash: 'x',
      companyName: 'Lima',
    };
    await d.createAccount(conta);
    const ctx = { companyId: conta.companyId, userId: conta.userId };
    const token = hashLinkToken(generateLinkToken());
    await d.forCompany(ctx, async (r) => {
      const obra = await r.projects.create({ name: 'Casa' });
      expect(await buildOwnerLink(r, obra.id, token, '90_dias')).toBeDefined();
      expect(await archiveProject(r, obra.id)).toBe(true);
      expect(await r.ownerLinks.current(obra.id)).toBeUndefined();
      expect(await archiveProject(r, obra.id)).toBe(false);
    });
    expect(await d.publicReader.projectForLink(token)).toBeUndefined();
  });

  it('a página do dono não indexa e não manda o token adiante', () => {
    expect(LINK_HEADERS).toMatchObject({
      'Referrer-Policy': 'no-referrer',
      'X-Robots-Tag': 'noindex, nofollow',
      'Cache-Control': 'private, no-store',
    });
  });
});
