// Tela de login e de cadastro "Placa de obra" (issue #67): textos exatos,
// conferência dos campos antes de enviar, alertas do servidor e as peças de
// acessibilidade (h1, aria-pressed, aria-invalid, aria-describedby).
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import {
  ERRO_DE_BLOQUEIO,
  ERRO_DE_LOGIN,
  avisoDoServidor,
  conferirCadastro,
  conferirEntrar,
  emailValido,
  primeiroComErro,
} from '@/app/access';
import { auth } from '@/i18n/pt-BR/auth';
import { AvisoDoTopo, BotaoEnviar, CampoSenha, CampoTexto } from '@/app/access-fields';
import { PlacaDeObra } from '@/app/project-sign';

vi.mock('@/auth/actions', () => ({ entrar: async () => ({}), cadastrar: async () => ({}) }));

const { default: PaginaEntrar } = await import('@/app/entrar/page');
const { default: PaginaCadastro } = await import('@/app/cadastro/page');

const RAIZ = path.resolve(import.meta.dirname, '..', '..', 'src');
const html = (elemento: Parameters<typeof renderToStaticMarkup>[0]) => renderToStaticMarkup(elemento);
const nada = () => {};
/** A tag <input> com esse name, para conferir os atributos sem depender da ordem. */
const entrada = (saida: string, nome: string) =>
  saida.match(new RegExp(`<input[^>]*name="${nome}"[^>]*>`))?.[0] ?? '';

describe('conferência antes de enviar', () => {
  it.each(['nome@email.com', ' ana.souza@obra.com.br ', 'a@b.co'])('aceita %s', (email) => {
    expect(emailValido(email)).toBe(true);
  });

  it.each(['', 'nome', 'nome@', 'nome@email', 'nome@email.c', 'no me@email.com', '@email.com'])(
    'recusa "%s"',
    (email) => {
      expect(emailValido(email)).toBe(false);
    },
  );

  it('login: e-mail errado e senha vazia com os textos da issue', () => {
    expect(conferirEntrar({ email: 'nome@', senha: '' })).toEqual({
      email: 'Confira o e-mail. Ele precisa de @ e do final, como nome@email.com.',
      senha: 'Digite sua senha.',
    });
    expect(conferirEntrar({ email: 'nome@email.com', senha: 'x' })).toEqual({});
  });

  it('cadastro: nome, empresa, e-mail e senha de 10 caracteres', () => {
    expect(conferirCadastro({ nome: ' ', empresa: '', email: 'x', senha: '123456789' })).toEqual({
      nome: auth.errors.nameEmpty,
      empresa: auth.errors.companyEmpty,
      email: auth.errors.invalidEmail,
      senha: auth.errors.passwordShort,
    });
    expect(
      conferirCadastro({ nome: 'Ana', empresa: 'Obra Teste', email: 'ana@teste.com', senha: '1234567890' }),
    ).toEqual({});
  });

  it('o foco vai para o primeiro campo errado, na ordem da tela', () => {
    expect(primeiroComErro(['email', 'senha'], { senha: 'x' })).toBe('senha');
    expect(primeiroComErro(['email', 'senha'], { senha: 'x', email: 'y' })).toBe('email');
    expect(primeiroComErro(['email', 'senha'], {})).toBeUndefined();
  });
});

describe('alerta do servidor', () => {
  it('lê as mesmas mensagens que src/auth/actions.ts devolve', () => {
    const acoes = readFileSync(path.join(RAIZ, 'auth', 'actions.ts'), 'utf8');
    expect(acoes).toContain('auth.server.wrongLogin');
    expect(acoes).toContain('auth.server.blocked');
    expect(ERRO_DE_LOGIN).toBe(auth.server.wrongLogin);
    expect(ERRO_DE_BLOQUEIO).toBe(auth.server.blocked);
  });

  it('senha errada: alerta vermelho com a linha das maiúsculas', () => {
    const aviso = avisoDoServidor('E-mail ou senha incorretos.');
    expect(aviso).toEqual({
      tipo: 'erro',
      titulo: 'E-mail ou senha incorretos.',
      detalhe: 'Confira as letras maiúsculas e tente de novo.',
    });
    const saida = html(createElement(AvisoDoTopo, { aviso }));
    expect(saida).toMatch(/^<div class="aviso aviso--erro" role="alert">/);
    expect(saida).toContain('Confira as letras maiúsculas e tente de novo.');
  });

  it('bloqueio: alerta laranja', () => {
    const aviso = avisoDoServidor('Muitas tentativas. Espere 15 minutos e tente de novo.');
    expect(aviso).toMatchObject({ tipo: 'bloqueado', titulo: 'Muitas tentativas.' });
    const saida = html(createElement(AvisoDoTopo, { aviso }));
    expect(saida).toMatch(/^<div class="aviso aviso--alerta" role="alert">/);
    expect(saida).toContain('Espere 15 minutos e tente de novo.');
  });

  it('outra mensagem (cadastro) vira alerta vermelho sem segunda linha', () => {
    expect(avisoDoServidor('Não foi possível criar a conta com esse e-mail.')).toEqual({
      tipo: 'erro',
      titulo: 'Não foi possível criar a conta com esse e-mail.',
    });
    expect(avisoDoServidor(undefined)).toBeUndefined();
    expect(html(createElement(AvisoDoTopo, {}))).toBe('');
  });
});

describe('peças do formulário', () => {
  it('campo com erro: borda de erro, mensagem ligada por aria-describedby', () => {
    const saida = html(
      createElement(CampoTexto, {
        id: 'x-email',
        nome: 'email',
        rotulo: 'E-mail',
        valor: 'nome@',
        aoMudar: nada,
        erro: auth.errors.invalidEmail,
      }),
    );
    expect(saida).toContain('aria-invalid="true"');
    expect(saida).toContain('aria-describedby="x-email-erro"');
    expect(saida).toContain(`<span id="x-email-erro" class="campo__erro">${auth.errors.invalidEmail}</span>`);
  });

  it('senha: botão Mostrar com aria-pressed dentro do campo, ajuda e erro descritos', () => {
    const saida = html(
      createElement(CampoSenha, {
        id: 'x-senha',
        nome: 'senha',
        rotulo: 'Senha',
        valor: '',
        aoMudar: nada,
        ajuda: auth.signUp.passwordHelp,
        erro: auth.errors.passwordShort,
      }),
    );
    expect(saida).toContain('type="password"');
    expect(saida).toMatch(
      /<button type="button" class="campo-senha__mostrar" aria-label="Mostrar senha" aria-pressed="false"/,
    );
    expect(saida).toContain('Mostrar</button>');
    expect(saida).toContain('aria-describedby="x-senha-ajuda x-senha-erro"');
    expect(saida).toContain('Mínimo de 10 caracteres.');
  });

  it('carregando: campo só de leitura e botão "Entrando…" ocupado', () => {
    const campo = html(
      createElement(CampoTexto, {
        id: 'a',
        nome: 'a',
        rotulo: 'A',
        valor: '',
        aoMudar: nada,
        somenteLeitura: true,
      }),
    );
    expect(campo).toContain('readOnly=""');
    const botao = html(
      createElement(BotaoEnviar, { texto: 'Entrar', textoEnviando: 'Entrando…', enviando: true }),
    );
    expect(botao).toContain('aria-busy="true"');
    expect(botao).toContain('>Entrando…</button>');
    expect(botao).not.toContain('disabled');
  });

  it('bloqueado: botão desativado', () => {
    const botao = html(
      createElement(BotaoEnviar, {
        texto: 'Entrar',
        textoEnviando: 'Entrando…',
        enviando: false,
        desativado: true,
      }),
    );
    expect(botao).toContain('disabled=""');
    expect(botao).toContain('>Entrar</button>');
  });
});

describe('placa de obra', () => {
  it('marca em texto num <p>, quadrado escondido do leitor de tela e as duas frases', () => {
    const saida = html(createElement(PlacaDeObra));
    expect(saida).toContain('<span class="faixa-zebrada" aria-hidden="true"></span>');
    expect(saida).toContain(
      '<p class="placa__marca"><span class="placa__quadrado" aria-hidden="true"></span>OBRAMED</p>',
    );
    expect(saida).toContain('Sua obra no celular.');
    expect(saida).toContain('Gastos, diário com fotos e avanço da obra, num lugar só.');
    expect(saida).not.toContain('<h1');
  });

  it('compacta: só a frase 1', () => {
    const saida = html(createElement(PlacaDeObra, { compacta: true }));
    expect(saida).toMatch(/^<header class="placa placa--compacta">/);
    expect(saida).toContain('Sua obra no celular.');
    expect(saida).not.toContain('Gastos, diário');
  });
});

describe('páginas', () => {
  it('login: placa, h1 "Entrar", campos e "Criar conta" com cara de botão', () => {
    const saida = html(createElement(PaginaEntrar));
    expect(saida.indexOf('placa')).toBeLessThan(saida.indexOf('<h1>Entrar</h1>'));
    expect(saida).toContain('noValidate=""');
    expect(entrada(saida, 'email')).toContain('type="email"');
    expect(entrada(saida, 'email')).toContain('autoComplete="email"');
    expect(saida).toContain('inputMode="email"');
    expect(saida).toContain('placeholder="nome@email.com"');
    expect(entrada(saida, 'senha')).toContain('autoComplete="current-password"');
    expect(saida).toContain('Ainda não tem conta?');
    expect(saida).toContain('<a class="botao botao--secundario" href="/cadastro">Criar conta</a>');
  });

  it('cadastro: placa compacta, h1 "Criar conta", ajuda da senha e "Já tem conta? Entrar"', () => {
    const saida = html(createElement(PaginaCadastro));
    expect(saida).toContain('placa--compacta');
    expect(saida).toContain('<h1>Criar conta</h1>');
    for (const rotulo of ['Seu nome', 'Empresa ou obra', 'E-mail', 'Senha'])
      expect(saida).toContain(`>${rotulo}</label>`);
    expect(entrada(saida, 'senha')).toContain('autoComplete="new-password"');
    expect(saida).toContain('Mínimo de 10 caracteres.');
    expect(saida).toMatch(/Já tem conta\?.*<a href="\/entrar">Entrar<\/a>/);
  });
});

describe('estilo da placa', () => {
  const css = readFileSync(path.join(RAIZ, 'app', 'components.css'), 'utf8');
  const regra = (seletor: string) => {
    const inicio = css.indexOf(`\n${seletor} {\n`);
    if (inicio < 0) throw new Error(`regra ${seletor} não existe em components.css`);
    return css.slice(inicio, css.indexOf('}', inicio));
  };

  it('a faixa zebrada é uma classe com as cores dos tokens', () => {
    const faixa = regra('.faixa-zebrada');
    expect(faixa).toContain('repeating-linear-gradient(');
    expect(faixa).toContain('var(--cor-primaria)');
    expect(faixa).toContain('var(--cor-tinta)');
  });

  it('o botão Mostrar tem a altura de toque', () => {
    expect(regra('.campo-senha__mostrar')).toContain('min-height: var(--alvo-de-toque);');
  });
});
