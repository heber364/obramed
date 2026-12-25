// Sair da conta (#62): o botão Sair chama a Server Action signOut(). Estes testes
// provam que sair encerra a sessão no servidor (não só apaga o cookie), que o
// cookie antigo deixa de abrir as páginas protegidas e que dá para entrar de
// novo. Usam o adaptador em memória e um "navegador" de mentira (o cookie jar
// de next/headers), sem banco e sem Next rodando.
import { randomUUID } from 'node:crypto';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { criarDadosEmMemoria } from '@/infra/memory/memory-data';
import type { Data } from '@/domain/repositories';

const estado = vi.hoisted(() => ({
  cookies: new Map<string, string>(),
  dados: undefined as unknown as Data,
}));

vi.mock('next/headers', () => ({
  cookies: async () => ({
    get: (nome: string) => {
      const value = estado.cookies.get(nome);
      return value === undefined ? undefined : { name: nome, value };
    },
    set: (nome: string, valor: string) => {
      estado.cookies.set(nome, valor);
    },
    delete: (nome: string) => {
      estado.cookies.delete(nome);
    },
  }),
  headers: async () => new Headers(),
}));

// redirect() do Next interrompe a ação com uma exceção; aqui ela leva o destino.
class Redirecionou extends Error {
  constructor(public destino: string) {
    super(`redirect ${destino}`);
  }
}
vi.mock('next/navigation', () => ({
  redirect: (destino: string) => {
    throw new Redirecionou(destino);
  },
}));

vi.mock('@/infra/data', () => ({ dados: () => estado.dados }));

const { signIn, signOut } = await import('@/auth/actions');
const { SESSION_COOKIE, createSession, currentSession } = await import('@/auth/session');
const { requireSession } = await import('@/auth/require-session');
const { hashToken } = await import('@/auth/token');
const { hashPassword } = await import('@/auth/password');

async function destinoDe(acao: Promise<unknown>): Promise<string> {
  const erro = await acao.then(
    () => undefined,
    (e: unknown) => e,
  );
  if (!(erro instanceof Redirecionou)) throw new Error('a ação devia redirecionar');
  return erro.destino;
}

function cookieAtual(): string | undefined {
  return estado.cookies.get(SESSION_COOKIE);
}

describe('sair da conta (#62)', () => {
  let userId: string;
  let companyId: string;

  beforeEach(async () => {
    estado.cookies.clear();
    estado.dados = criarDadosEmMemoria();
    userId = randomUUID();
    companyId = randomUUID();
    await estado.dados.createAccount({
      userId: userId,
      companyId: companyId,
      email: 'pessoa@teste.invalid',
      name: 'Pessoa de teste',
      companyName: 'Empresa de teste',
      passwordHash: await hashPassword('senha-de-teste-longa'),
    });
    await createSession(userId, companyId);
  });

  it('apaga a sessão no banco, apaga o cookie e volta para o login', async () => {
    const token = cookieAtual();
    expect(token).toBeDefined();
    const idHash = hashToken(token!);
    expect(await estado.dados.sessions.find(idHash)).toBeDefined();

    expect(await destinoDe(signOut())).toBe('/entrar');

    expect(await estado.dados.sessions.find(idHash)).toBeUndefined();
    expect(cookieAtual()).toBeUndefined();
  });

  it('recusa quem volta com o cookie antigo', async () => {
    const tokenAntigo = cookieAtual()!;
    await destinoDe(signOut());

    // Alguém que guardou o cookie (outra aba, cópia do aparelho) manda de novo.
    estado.cookies.set(SESSION_COOKIE, tokenAntigo);
    expect(await currentSession()).toBeNull();
    expect(await destinoDe(requireSession())).toBe('/entrar');
  });

  it('não quebra quando não há sessão', async () => {
    estado.cookies.clear();
    expect(await destinoDe(signOut())).toBe('/entrar');
  });

  it('deixa entrar de novo com e-mail e senha', async () => {
    const tokenAntigo = cookieAtual()!;
    await destinoDe(signOut());

    const form = new FormData();
    form.set('email', 'pessoa@teste.invalid');
    form.set('senha', 'senha-de-teste-longa');
    expect(await destinoDe(signIn({}, form))).toBe('/obras');

    const tokenNovo = cookieAtual();
    expect(tokenNovo).toBeDefined();
    expect(tokenNovo).not.toBe(tokenAntigo);
    const sessao = await requireSession();
    expect(sessao).toMatchObject({ userId, companyId });
  });
});
