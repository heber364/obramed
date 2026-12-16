'use server';

import { randomUUID } from 'node:crypto';
import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { banco } from '@/db/cliente';
import { comEmpresa, comUsuario } from '@/db/contexto';
import { limparFalhasDeLogin, podeTentarLogin, registrarFalhaDeLogin } from './limite';
import { conferirSenha, gerarHashDeSenha, hashParaEmailInexistente } from './senha';
import { criarSessao, encerrarSessao } from './sessao';
import { cadastroSchema, entrarSchema } from './validacao';

export interface EstadoDoFormulario {
  erro?: string;
}

// Server Actions do Next já conferem a origem da requisição (proteção contra
// CSRF). Mesmo assim, nada que vem do formulário é confiável: tudo passa pelo zod.

export async function entrar(_anterior: EstadoDoFormulario, form: FormData): Promise<EstadoDoFormulario> {
  const dados = entrarSchema.safeParse({ email: form.get('email'), senha: form.get('senha') });
  // Mesma mensagem para todo erro: não dizemos se o e-mail existe.
  const erroGenerico = { erro: 'E-mail ou senha incorretos.' };
  if (!dados.success) return erroGenerico;
  const { email, senha } = dados.data;
  const ip = await ipDaRequisicao();

  if (!(await podeTentarLogin(email, ip))) {
    return { erro: 'Muitas tentativas. Espere 15 minutos e tente de novo.' };
  }

  const usuario = await banco()
    .selectFrom('usuarios')
    .select(['id', 'senha_hash'])
    .where('email', '=', email)
    .executeTakeFirst();

  const senhaConfere = await conferirSenha(usuario?.senha_hash ?? (await hashParaEmailInexistente()), senha);
  if (!usuario || !senhaConfere) {
    await registrarFalhaDeLogin(email, ip);
    return erroGenerico;
  }

  const filiacao = await comUsuario(usuario.id, (trx) =>
    trx
      .selectFrom('membros')
      .select('empresa_id')
      .where('usuario_id', '=', usuario.id)
      .orderBy('criado_em')
      .executeTakeFirst(),
  );
  if (!filiacao) return erroGenerico;

  await limparFalhasDeLogin(email);
  await criarSessao(usuario.id, filiacao.empresa_id);
  redirect('/obras');
}

export async function cadastrar(_anterior: EstadoDoFormulario, form: FormData): Promise<EstadoDoFormulario> {
  const dados = cadastroSchema.safeParse({
    nome: form.get('nome'),
    empresa: form.get('empresa'),
    email: form.get('email'),
    senha: form.get('senha'),
  });
  if (!dados.success) return { erro: dados.error.issues[0]?.message ?? 'Dados inválidos.' };
  const { nome, empresa, email, senha } = dados.data;

  const jaExiste = await banco()
    .selectFrom('usuarios')
    .select('id')
    .where('email', '=', email)
    .executeTakeFirst();
  if (jaExiste) return { erro: 'Não foi possível criar a conta com esse e-mail.' };

  const usuarioId = randomUUID();
  const empresaId = randomUUID();
  const senhaHash = await gerarHashDeSenha(senha);

  // Usuário, empresa e filiação nascem juntos, numa transação só: ou tudo
  // é gravado, ou nada.
  try {
    await comEmpresa({ empresaId, usuarioId }, async (trx) => {
      await trx
        .insertInto('usuarios')
        .values({ id: usuarioId, email, nome, senha_hash: senhaHash })
        .execute();
      await trx.insertInto('empresas').values({ id: empresaId, nome: empresa }).execute();
      await trx
        .insertInto('membros')
        .values({ empresa_id: empresaId, usuario_id: usuarioId, papel: 'dono' })
        .execute();
    });
  } catch (erro) {
    // 23505 = e-mail duplicado (dois cadastros ao mesmo tempo).
    if ((erro as { code?: string }).code === '23505') {
      return { erro: 'Não foi possível criar a conta com esse e-mail.' };
    }
    throw erro;
  }

  await criarSessao(usuarioId, empresaId);
  redirect('/obras');
}

export async function sair(): Promise<void> {
  await encerrarSessao();
  redirect('/entrar');
}

async function ipDaRequisicao(): Promise<string> {
  // Atrás do proxy do provedor de hospedagem, o IP real vem no primeiro item
  // de x-forwarded-for. Confirmar esse comportamento quando o provedor for escolhido.
  const h = await headers();
  return h.get('x-forwarded-for')?.split(',')[0]?.trim() || h.get('x-real-ip') || 'desconhecido';
}
