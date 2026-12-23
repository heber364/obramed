// Regras da tela de login e de cadastro (issue #67) que não dependem do
// navegador: os textos, a conferência dos campos antes de enviar e a leitura da
// mensagem que o servidor devolve. Ficam aqui para os testes poderem conferir
// os textos exatos sem abrir um navegador.
//
// A conferência daqui só ajuda quem digita: o servidor confere tudo de novo com
// o zod (src/auth/validation.ts) e é ele quem decide.

import { auth } from '@/i18n/pt-BR/auth';

// Mensagens que src/auth/actions.ts devolve no login. A tela só as lê.
export const ERRO_DE_LOGIN: string = auth.server.wrongLogin;
export const ERRO_DE_BLOQUEIO: string = auth.server.blocked;

export const MINIMO_DA_SENHA = 10;

export type CampoDeEntrar = 'email' | 'senha';
export type CampoDeCadastro = 'nome' | 'empresa' | 'email' | 'senha';
export type Erros<C extends string> = Partial<Record<C, string>>;

// Precisa de algo antes do @, algo depois e um ponto com pelo menos duas letras
// no final (nome@email.com). Sem espaço em lugar nenhum.
const FORMATO_DO_EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@.]{2,}$/;

export function emailValido(email: string): boolean {
  return FORMATO_DO_EMAIL.test(email.trim());
}

export function conferirEntrar(campos: { email: string; senha: string }): Erros<CampoDeEntrar> {
  const erros: Erros<CampoDeEntrar> = {};
  if (!emailValido(campos.email)) erros.email = auth.errors.invalidEmail;
  if (campos.senha.length === 0) erros.senha = auth.errors.passwordEmpty;
  return erros;
}

export function conferirCadastro(campos: Record<CampoDeCadastro, string>): Erros<CampoDeCadastro> {
  const erros: Erros<CampoDeCadastro> = {};
  if (campos.nome.trim().length === 0) erros.nome = auth.errors.nameEmpty;
  if (campos.empresa.trim().length === 0) erros.empresa = auth.errors.companyEmpty;
  if (!emailValido(campos.email)) erros.email = auth.errors.invalidEmail;
  if (campos.senha.length < MINIMO_DA_SENHA) erros.senha = auth.errors.passwordShort;
  return erros;
}

/** O primeiro campo com erro, na ordem em que aparecem na tela. */
export function primeiroComErro<C extends string>(ordem: readonly C[], erros: Erros<C>): C | undefined {
  return ordem.find((campo) => erros[campo]);
}

export interface AvisoDoServidor {
  tipo: 'erro' | 'bloqueado';
  titulo: string;
  detalhe?: string;
}

/** Transforma a mensagem do servidor no alerta do topo do formulário. */
export function avisoDoServidor(erro: string | undefined): AvisoDoServidor | undefined {
  if (!erro) return undefined;
  if (erro === ERRO_DE_LOGIN) {
    return { tipo: 'erro', titulo: erro, detalhe: auth.server.wrongLoginDetail };
  }
  if (erro === ERRO_DE_BLOQUEIO) {
    return { tipo: 'bloqueado', titulo: auth.server.blockedTitle, detalhe: auth.server.blockedDetail };
  }
  return { tipo: 'erro', titulo: erro };
}
