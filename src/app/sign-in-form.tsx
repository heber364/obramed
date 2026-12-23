'use client';

// Formulário de login da placa de obra (issue #67). Os 4 estados:
// 1. campo inválido: conferido aqui antes de enviar; o foco vai para o primeiro;
// 2. erro do servidor: alerta vermelho, o e-mail fica, a senha é limpa e recebe o foco;
// 3. carregando: "Entrando…", campos só de leitura, "Criar conta" desativado;
// 4. bloqueado: alerta laranja e o botão desativado até trocar o e-mail.
import Link from 'next/link';
import { startTransition, useActionState, useEffect, useId, useRef, useState } from 'react';
import type { EstadoDoFormulario } from '@/auth/actions';
import { avisoDoServidor, conferirEntrar, primeiroComErro, type CampoDeEntrar, type Erros } from './access';
import { AvisoDoTopo, BotaoEnviar, CampoSenha, CampoTexto } from './access-fields';
import { auth as T } from '@/i18n/pt-BR/auth';

type Acao = (anterior: EstadoDoFormulario, form: FormData) => Promise<EstadoDoFormulario>;

const ORDEM: readonly CampoDeEntrar[] = ['email', 'senha'];

export function FormularioEntrar({ acao }: { acao: Acao }) {
  const id = useId();
  const idDo = (campo: CampoDeEntrar) => `${id}-${campo}`;
  const [email, setEmail] = useState('');
  const [senha, setSenha] = useState('');
  const [erros, setErros] = useState<Erros<CampoDeEntrar>>({});
  const [tentou, setTentou] = useState(false);
  const [emailBloqueado, setEmailBloqueado] = useState<string>();
  const focarSenha = useRef(false);

  // Depois de erro do servidor, a senha é limpa. No erro de senha ela recebe o
  // foco; no bloqueio, o botão fica desativado enquanto o e-mail for o mesmo.
  const [estado, enviar, enviando] = useActionState(async (anterior: EstadoDoFormulario, form: FormData) => {
    const resposta = await acao(anterior, form);
    const aviso = avisoDoServidor(resposta.erro);
    if (aviso) {
      setSenha('');
      if (aviso.tipo === 'bloqueado') setEmailBloqueado(String(form.get('email') ?? ''));
      else focarSenha.current = true;
    }
    return resposta;
  }, {});

  useEffect(() => {
    if (!focarSenha.current) return;
    focarSenha.current = false;
    document.getElementById(`${id}-senha`)?.focus();
  }, [estado, id]);

  const aviso = avisoDoServidor(estado.erro);
  const bloqueado = aviso?.tipo === 'bloqueado' && emailBloqueado === email;

  function mudar(campo: CampoDeEntrar, valor: string) {
    const campos = { email, senha, [campo]: valor };
    if (campo === 'email') setEmail(valor);
    else setSenha(valor);
    if (tentou) setErros(conferirEntrar(campos));
  }

  function aoEnviar(evento: React.FormEvent<HTMLFormElement>) {
    // Envio pelo JavaScript para o React não limpar o formulário depois da
    // resposta (o e-mail precisa ficar).
    evento.preventDefault();
    if (enviando || bloqueado) return;
    const encontrados = conferirEntrar({ email, senha });
    setTentou(true);
    setErros(encontrados);
    const primeiro = primeiroComErro(ORDEM, encontrados);
    if (primeiro) {
      document.getElementById(idDo(primeiro))?.focus();
      return;
    }
    const form = new FormData(evento.currentTarget);
    startTransition(() => enviar(form));
  }

  return (
    <>
      <form action={enviar} onSubmit={aoEnviar} noValidate>
        <AvisoDoTopo aviso={aviso} />
        <CampoTexto
          id={idDo('email')}
          nome="email"
          rotulo={T.fields.emailLabel}
          type="email"
          autoComplete="email"
          inputMode="email"
          placeholder={T.fields.emailPlaceholder}
          maxLength={254}
          valor={email}
          aoMudar={(v) => mudar('email', v)}
          erro={erros.email}
          somenteLeitura={enviando}
        />
        <CampoSenha
          id={idDo('senha')}
          nome="senha"
          rotulo={T.fields.passwordLabel}
          autoComplete="current-password"
          maxLength={128}
          valor={senha}
          aoMudar={(v) => mudar('senha', v)}
          erro={erros.senha}
          somenteLeitura={enviando}
        />
        <BotaoEnviar
          texto={T.signIn.submit}
          textoEnviando={T.signIn.submitting}
          enviando={enviando}
          desativado={bloqueado}
        />
      </form>
      <div className="acesso__outra-conta">
        <p>{T.signIn.noAccount}</p>
        <Link
          href="/cadastro"
          className="botao botao--secundario"
          aria-disabled={enviando || undefined}
          tabIndex={enviando ? -1 : undefined}
          onClick={(e) => {
            if (enviando) e.preventDefault();
          }}
        >
          {T.signIn.createAccount}
        </Link>
      </div>
    </>
  );
}
