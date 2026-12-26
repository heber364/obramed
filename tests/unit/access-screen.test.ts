// "Site sign" login and sign-up screen (issue 67): exact texts, field checks
// before sending, server alerts and the accessibility pieces (h1, aria-pressed,
// aria-invalid, aria-describedby).
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import {
  BLOCK_ERROR,
  LOGIN_ERROR,
  serverNotice,
  checkSignUp,
  checkSignIn,
  validEmail,
  firstWithError,
} from '@/app/access';
import { auth } from '@/i18n/pt-BR/auth';
import { TopNotice, SubmitButton, PasswordField, TextField } from '@/app/access-fields';
import { ProjectSign } from '@/app/project-sign';

vi.mock('@/auth/actions', () => ({ signIn: async () => ({}), signUp: async () => ({}) }));
const flag = vi.hoisted(() => ({ on: false }));
vi.mock('@/lib/env', () => ({
  env: {
    get EMAIL_VERIFICATION_REQUIRED() {
      return flag.on;
    },
  },
}));

const { default: SignInPage } = await import('@/app/entrar/page');
const { default: SignUpPage } = await import('@/app/cadastro/page');

const ROOT_DIR = path.resolve(import.meta.dirname, '..', '..', 'src');
const html = (element: Parameters<typeof renderToStaticMarkup>[0]) => renderToStaticMarkup(element);
const nothing = () => {};
/** The <input> tag with that name, to check the attributes without depending on the order. */
const input = (output: string, name: string) =>
  output.match(new RegExp(`<input[^>]*name="${name}"[^>]*>`))?.[0] ?? '';

describe('check before sending', () => {
  it.each(['nome@email.com', ' ana.souza@obra.com.br ', 'a@b.co'])('accepts %s', (email) => {
    expect(validEmail(email)).toBe(true);
  });

  it.each(['', 'nome', 'nome@', 'nome@email', 'nome@email.c', 'no me@email.com', '@email.com'])(
    'recusa "%s"',
    (email) => {
      expect(validEmail(email)).toBe(false);
    },
  );

  it("login: wrong email and empty password with the issue's texts", () => {
    expect(checkSignIn({ email: 'nome@', senha: '' })).toEqual({
      email: 'Confira o e-mail. Ele precisa de @ e do final, como nome@email.com.',
      senha: 'Digite sua senha.',
    });
    expect(checkSignIn({ email: 'nome@email.com', senha: 'x' })).toEqual({});
  });

  it('sign-up: name, company, email and a 10-character password', () => {
    expect(checkSignUp({ nome: ' ', empresa: '', email: 'x', senha: '123456789' })).toEqual({
      nome: auth.errors.nameEmpty,
      empresa: auth.errors.companyEmpty,
      email: auth.errors.invalidEmail,
      senha: auth.errors.passwordShort,
    });
    expect(
      checkSignUp({ nome: 'Ana', empresa: 'Obra Teste', email: 'ana@teste.com', senha: '1234567890' }),
    ).toEqual({});
  });

  it('focus goes to the first wrong field, in the screen order', () => {
    expect(firstWithError(['email', 'senha'], { senha: 'x' })).toBe('senha');
    expect(firstWithError(['email', 'senha'], { senha: 'x', email: 'y' })).toBe('email');
    expect(firstWithError(['email', 'senha'], {})).toBeUndefined();
  });
});

describe('server alert', () => {
  it('reads the same messages that src/auth/actions.ts returns', () => {
    const actions = readFileSync(path.join(ROOT_DIR, 'auth', 'actions.ts'), 'utf8');
    expect(actions).toContain('auth.server.wrongLogin');
    expect(actions).toContain('auth.server.blocked');
    expect(LOGIN_ERROR).toBe(auth.server.wrongLogin);
    expect(BLOCK_ERROR).toBe(auth.server.blocked);
  });

  it('wrong password: red alert with the caps line', () => {
    const notice = serverNotice('E-mail ou senha incorretos.');
    expect(notice).toEqual({
      type: 'erro',
      title: 'E-mail ou senha incorretos.',
      detail: 'Confira as letras maiúsculas e tente de novo.',
    });
    const output = html(createElement(TopNotice, { notice: notice }));
    expect(output).toMatch(/^<div class="aviso aviso--erro" role="alert">/);
    expect(output).toContain('Confira as letras maiúsculas e tente de novo.');
  });

  it('lockout: orange alert', () => {
    const notice = serverNotice('Muitas tentativas. Espere 15 minutos e tente de novo.');
    expect(notice).toMatchObject({ type: 'bloqueado', title: 'Muitas tentativas.' });
    const output = html(createElement(TopNotice, { notice: notice }));
    expect(output).toMatch(/^<div class="aviso aviso--alerta" role="alert">/);
    expect(output).toContain('Espere 15 minutos e tente de novo.');
  });

  it('another message (sign-up) becomes a red alert without a second line', () => {
    expect(serverNotice('Não foi possível criar a conta com esse e-mail.')).toEqual({
      type: 'erro',
      title: 'Não foi possível criar a conta com esse e-mail.',
    });
    expect(serverNotice(undefined)).toBeUndefined();
    expect(html(createElement(TopNotice, {}))).toBe('');
  });
});

describe('form pieces', () => {
  it('field with an error: error border, message tied by aria-describedby', () => {
    const output = html(
      createElement(TextField, {
        id: 'x-email',
        name: 'email',
        label: 'E-mail',
        value: 'nome@',
        onChange: nothing,
        error: auth.errors.invalidEmail,
      }),
    );
    expect(output).toContain('aria-invalid="true"');
    expect(output).toContain('aria-describedby="x-email-erro"');
    expect(output).toContain(
      `<span id="x-email-erro" class="campo__erro">${auth.errors.invalidEmail}</span>`,
    );
  });

  it('password: Show button with aria-pressed inside the field, help and error described', () => {
    const output = html(
      createElement(PasswordField, {
        id: 'x-senha',
        name: 'senha',
        label: 'Senha',
        value: '',
        onChange: nothing,
        help: auth.signUp.passwordHelp,
        error: auth.errors.passwordShort,
      }),
    );
    expect(output).toContain('type="password"');
    expect(output).toMatch(
      /<button type="button" class="campo-senha__mostrar" aria-label="Mostrar senha" aria-pressed="false"/,
    );
    expect(output).toContain('Mostrar</button>');
    expect(output).toContain('aria-describedby="x-senha-ajuda x-senha-erro"');
    expect(output).toContain('Mínimo de 10 caracteres.');
  });

  it('loading: read-only field and busy "Entrando…" button', () => {
    const field = html(
      createElement(TextField, {
        id: 'a',
        name: 'a',
        label: 'A',
        value: '',
        onChange: nothing,
        readOnly: true,
      }),
    );
    expect(field).toContain('readOnly=""');
    const button = html(
      createElement(SubmitButton, { text: 'Entrar', sendingText: 'Entrando…', sending: true }),
    );
    expect(button).toContain('aria-busy="true"');
    expect(button).toContain('>Entrando…</button>');
    expect(button).not.toContain('disabled');
  });

  it('locked out: disabled button', () => {
    const button = html(
      createElement(SubmitButton, {
        text: 'Entrar',
        sendingText: 'Entrando…',
        sending: false,
        disabled: true,
      }),
    );
    expect(button).toContain('disabled=""');
    expect(button).toContain('>Entrar</button>');
  });
});

describe('site sign', () => {
  it('brand as text in a <p>, square hidden from the screen reader and the two phrases', () => {
    const output = html(createElement(ProjectSign));
    expect(output).toContain('<span class="faixa-zebrada" aria-hidden="true"></span>');
    expect(output).toContain(
      '<p class="placa__marca"><span class="placa__quadrado" aria-hidden="true"></span>OBRAMED</p>',
    );
    expect(output).toContain('Sua obra no celular.');
    expect(output).toContain('Gastos, diário com fotos e avanço da obra, num lugar só.');
    expect(output).not.toContain('<h1');
  });

  it('compact: only phrase 1', () => {
    const output = html(createElement(ProjectSign, { compact: true }));
    expect(output).toMatch(/^<header class="placa placa--compacta">/);
    expect(output).toContain('Sua obra no celular.');
    expect(output).not.toContain('Gastos, diário');
  });
});

describe('pages', () => {
  it('login: sign, h1 "Entrar", fields and "Criar conta" looking like a button', () => {
    const output = html(createElement(SignInPage));
    expect(output.indexOf('placa')).toBeLessThan(output.indexOf('<h1>Entrar</h1>'));
    expect(output).toContain('noValidate=""');
    expect(input(output, 'email')).toContain('type="email"');
    expect(input(output, 'email')).toContain('autoComplete="email"');
    expect(output).toContain('inputMode="email"');
    expect(output).toContain('placeholder="nome@email.com"');
    expect(input(output, 'senha')).toContain('autoComplete="current-password"');
    expect(output).toContain('Ainda não tem conta?');
    expect(output).toContain('<a class="botao botao--secundario" href="/cadastro">Criar conta</a>');
  });

  it('login: "Esqueci minha senha" shows only with the email flow on (issue 212)', () => {
    flag.on = false;
    expect(html(createElement(SignInPage))).not.toContain('Esqueci minha senha');
    flag.on = true;
    expect(html(createElement(SignInPage))).toContain('href="/esqueci-a-senha"');
    flag.on = false;
  });

  it('sign-up: compact sign, h1 "Criar conta", password help and "Já tem conta? Entrar"', () => {
    const output = html(createElement(SignUpPage));
    expect(output).toContain('placa--compacta');
    expect(output).toContain('<h1>Criar conta</h1>');
    for (const label of ['Seu nome', 'Empresa ou obra', 'E-mail', 'Senha'])
      expect(output).toContain(`>${label}</label>`);
    expect(input(output, 'senha')).toContain('autoComplete="new-password"');
    expect(output).toContain('Mínimo de 10 caracteres.');
    expect(output).toMatch(/Já tem conta\?.*<a href="\/entrar">Entrar<\/a>/);
  });
});

describe('sign style', () => {
  const css = readFileSync(path.join(ROOT_DIR, 'app', 'components.css'), 'utf8');
  const rule = (selector: string) => {
    const start = css.indexOf(`\n${selector} {\n`);
    if (start < 0) throw new Error(`regra ${selector} não existe em components.css`);
    return css.slice(start, css.indexOf('}', start));
  };

  it('the striped band is a class with the token colors', () => {
    const banner = rule('.faixa-zebrada');
    expect(banner).toContain('repeating-linear-gradient(');
    expect(banner).toContain('var(--cor-primaria)');
    expect(banner).toContain('var(--cor-tinta)');
  });

  it('the Show button has the touch height', () => {
    expect(rule('.campo-senha__mostrar')).toContain('min-height: var(--alvo-de-toque);');
  });
});
