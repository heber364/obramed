'use server';

import { randomUUID } from 'node:crypto';
import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { dados } from '@/infra/data';
import { auth } from '@/i18n/pt-BR/auth';
import { limparFalhasDeLogin, podeTentarLogin, registrarFalhaDeLogin } from './rate-limit';
import { ipDoCliente } from './ip';
import { conferirSenha, gerarHashDeSenha, hashParaEmailInexistente } from './password';
import { criarSessao, encerrarSessao } from './session';
import { cadastroSchema, entrarSchema } from './validation';

export interface EstadoDoFormulario {
  erro?: string;
}

// Server Actions do Next já conferem a origem da requisição (proteção contra
// CSRF). Mesmo assim, nada que vem do formulário é confiável: tudo passa pelo zod.
// Repare que este arquivo não sabe qual banco existe: ele só usa dados().

export async function entrar(_anterior: EstadoDoFormulario, form: FormData): Promise<EstadoDoFormulario> {
  const dadosDoForm = entrarSchema.safeParse({ email: form.get('email'), senha: form.get('senha') });
  // Mesma mensagem para todo erro: não dizemos se o e-mail existe.
  const erroGenerico = { erro: auth.server.wrongLogin };
  if (!dadosDoForm.success) return erroGenerico;
  const { email, senha } = dadosDoForm.data;
  const ip = await ipDaRequisicao();
  const repo = dados();

  if (!(await podeTentarLogin(repo.tentativasLogin, email, ip))) {
    return { erro: auth.server.blocked };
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
  if (!dadosDoForm.success) return { erro: dadosDoForm.error.issues[0]?.message ?? auth.server.invalidData };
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
  if (resultado === 'email_em_uso') return { erro: auth.server.emailInUse };

  await criarSessao(usuarioId, empresaId);
  redirect('/obras');
}

export async function sair(): Promise<void> {
  await encerrarSessao();
  redirect('/entrar');
}

async function ipDaRequisicao(): Promise<string> {
  return ipDoCliente(await headers());
}
