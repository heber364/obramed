'use server';

import { randomUUID } from 'node:crypto';
import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { dados } from '@/infra/dados';
import { limparFalhasDeLogin, podeTentarLogin, registrarFalhaDeLogin } from './limite';
import { conferirSenha, gerarHashDeSenha, hashParaEmailInexistente } from './senha';
import { criarSessao, encerrarSessao } from './sessao';
import { cadastroSchema, entrarSchema } from './validacao';

export interface EstadoDoFormulario {
  erro?: string;
}

// Server Actions do Next já conferem a origem da requisição (proteção contra
// CSRF). Mesmo assim, nada que vem do formulário é confiável: tudo passa pelo zod.
// Repare que este arquivo não sabe qual banco existe: ele só usa dados().

export async function entrar(_anterior: EstadoDoFormulario, form: FormData): Promise<EstadoDoFormulario> {
  const dadosDoForm = entrarSchema.safeParse({ email: form.get('email'), senha: form.get('senha') });
  // Mesma mensagem para todo erro: não dizemos se o e-mail existe.
  const erroGenerico = { erro: 'E-mail ou senha incorretos.' };
  if (!dadosDoForm.success) return erroGenerico;
  const { email, senha } = dadosDoForm.data;
  const ip = await ipDaRequisicao();
  const repo = dados();

  if (!(await podeTentarLogin(repo.tentativasLogin, email, ip))) {
    return { erro: 'Muitas tentativas. Espere 15 minutos e tente de novo.' };
  }

  const usuario = await repo.usuarios.buscarPorEmail(email);
  const senhaConfere = await conferirSenha(usuario?.senhaHash ?? (await hashParaEmailInexistente()), senha);
  if (!usuario || !senhaConfere) {
    await registrarFalhaDeLogin(repo.tentativasLogin, email, ip);
    return erroGenerico;
  }

  const [empresaId] = await repo.empresasDoUsuario(usuario.id);
  if (!empresaId) return erroGenerico;

  await limparFalhasDeLogin(repo.tentativasLogin, email);
  await criarSessao(usuario.id, empresaId);
  redirect('/obras');
}

export async function cadastrar(_anterior: EstadoDoFormulario, form: FormData): Promise<EstadoDoFormulario> {
  const dadosDoForm = cadastroSchema.safeParse({
    nome: form.get('nome'),
    empresa: form.get('empresa'),
    email: form.get('email'),
    senha: form.get('senha'),
  });
  if (!dadosDoForm.success) return { erro: dadosDoForm.error.issues[0]?.message ?? 'Dados inválidos.' };
  const { nome, empresa, email, senha } = dadosDoForm.data;

  const usuarioId = randomUUID();
  const empresaId = randomUUID();
  const resultado = await dados().criarConta({
    usuarioId,
    empresaId,
    email,
    nome,
    nomeEmpresa: empresa,
    senhaHash: await gerarHashDeSenha(senha),
  });
  if (resultado === 'email_em_uso') return { erro: 'Não foi possível criar a conta com esse e-mail.' };

  await criarSessao(usuarioId, empresaId);
  redirect('/obras');
}

export async function sair(): Promise<void> {
  await encerrarSessao();
  redirect('/entrar');
}

async function ipDaRequisicao(): Promise<string> {
  // Na Vercel, o IP real do cliente vem no primeiro item de x-forwarded-for.
  // Numa VPS atrás de nginx, conferir que o proxy sobrescreve esse cabeçalho.
  const h = await headers();
  return h.get('x-forwarded-for')?.split(',')[0]?.trim() || h.get('x-real-ip') || 'desconhecido';
}
