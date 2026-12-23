// Regras da tela de login e de cadastro (issue #67) que não dependem do
// navegador: os textos, a conferência dos campos antes de enviar e a leitura da
// mensagem que o servidor devolve. Ficam aqui para os testes poderem conferir
// os textos exatos sem abrir um navegador.
//
// A conferência daqui só ajuda quem digita: o servidor confere tudo de novo com
// o zod (src/auth/validation.ts) e é ele quem decide.

export const TEXTOS = {
  emailInvalido: 'Confira o e-mail. Ele precisa de @ e do final, como nome@email.com.',
  senhaVazia: 'Digite sua senha.',
  nomeVazio: 'Informe seu nome.',
  empresaVazia: 'Informe o nome da empresa ou da obra.',
  senhaCurta: 'A senha precisa ter pelo menos 10 caracteres.',
  ajudaSenha: 'Mínimo de 10 caracteres.',
  entrando: 'Entrando…',
  criandoConta: 'Criando conta…',
} as const;

// Mensagens que src/auth/actions.ts devolve no login. A tela só as lê.
export const ERRO_DE_LOGIN = 'E-mail ou senha incorretos.';
export const ERRO_DE_BLOQUEIO = 'Muitas tentativas. Espere 15 minutos e tente de novo.';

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
  if (!emailValido(campos.email)) erros.email = TEXTOS.emailInvalido;
  if (campos.senha.length === 0) erros.senha = TEXTOS.senhaVazia;
  return erros;
}

export function conferirCadastro(campos: Record<CampoDeCadastro, string>): Erros<CampoDeCadastro> {
  const erros: Erros<CampoDeCadastro> = {};
  if (campos.nome.trim().length === 0) erros.nome = TEXTOS.nomeVazio;
  if (campos.empresa.trim().length === 0) erros.empresa = TEXTOS.empresaVazia;
  if (!emailValido(campos.email)) erros.email = TEXTOS.emailInvalido;
  if (campos.senha.length < MINIMO_DA_SENHA) erros.senha = TEXTOS.senhaCurta;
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
    return { tipo: 'erro', titulo: erro, detalhe: 'Confira as letras maiúsculas e tente de novo.' };
  }
  if (erro === ERRO_DE_BLOQUEIO) {
    return { tipo: 'bloqueado', titulo: 'Muitas tentativas.', detalhe: 'Espere 15 minutos e tente de novo.' };
  }
  return { tipo: 'erro', titulo: erro };
}
