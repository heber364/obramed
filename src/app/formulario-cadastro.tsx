'use client';

// Formulário de cadastro da placa de obra (issue #67). Mesmos estados do login:
// campo inválido conferido antes de enviar, alerta do servidor (os campos
// continuam preenchidos e o foco vai para o e-mail) e "Criando conta…".
import Link from 'next/link';
import { startTransition, useActionState, useEffect, useId, useState } from 'react';
import type { EstadoDoFormulario } from '@/auth/acoes';
import {
  TEXTOS,
  avisoDoServidor,
  conferirCadastro,
  primeiroComErro,
  type CampoDeCadastro,
  type Erros,
} from './acesso';
import { AvisoDoTopo, BotaoEnviar, CampoSenha, CampoTexto } from './campos-de-acesso';

type Acao = (anterior: EstadoDoFormulario, form: FormData) => Promise<EstadoDoFormulario>;

const ORDEM: readonly CampoDeCadastro[] = ['nome', 'empresa', 'email', 'senha'];
const VAZIO: Record<CampoDeCadastro, string> = { nome: '', empresa: '', email: '', senha: '' };

export function FormularioCadastro({ acao }: { acao: Acao }) {
  const [estado, enviar, enviando] = useActionState(acao, {});
  const id = useId();
  const idDo = (campo: CampoDeCadastro) => `${id}-${campo}`;
  const [campos, setCampos] = useState(VAZIO);
  const [erros, setErros] = useState<Erros<CampoDeCadastro>>({});
  const [tentou, setTentou] = useState(false);

  // Erro do servidor (quase sempre o e-mail): o foco vai para o e-mail.
  useEffect(() => {
    if (estado.erro) document.getElementById(`${id}-email`)?.focus();
  }, [estado, id]);

  function mudar(campo: CampoDeCadastro, valor: string) {
    const novos = { ...campos, [campo]: valor };
    setCampos(novos);
    if (tentou) setErros(conferirCadastro(novos));
  }

  function aoEnviar(evento: React.FormEvent<HTMLFormElement>) {
    // Envio pelo JavaScript para o React não limpar os campos depois da resposta.
    evento.preventDefault();
    if (enviando) return;
    const encontrados = conferirCadastro(campos);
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

  const comum = (campo: CampoDeCadastro) => ({
    id: idDo(campo),
    nome: campo,
    valor: campos[campo],
    aoMudar: (v: string) => mudar(campo, v),
    erro: erros[campo],
    somenteLeitura: enviando,
  });

  return (
    <>
      <form action={enviar} onSubmit={aoEnviar} noValidate>
        <AvisoDoTopo aviso={avisoDoServidor(estado.erro)} />
        <CampoTexto {...comum('nome')} rotulo="Seu nome" autoComplete="name" maxLength={120} />
        <CampoTexto
          {...comum('empresa')}
          rotulo="Empresa ou obra"
          autoComplete="organization"
          placeholder="Ex.: Construtora Silva"
          maxLength={120}
        />
        <CampoTexto
          {...comum('email')}
          rotulo="E-mail"
          type="email"
          autoComplete="email"
          inputMode="email"
          placeholder="nome@email.com"
          maxLength={254}
        />
        <CampoSenha
          {...comum('senha')}
          rotulo="Senha"
          autoComplete="new-password"
          maxLength={128}
          ajuda={TEXTOS.ajudaSenha}
        />
        <BotaoEnviar texto="Criar conta" textoEnviando={TEXTOS.criandoConta} enviando={enviando} />
      </form>
      <p className="acesso__trocar">
        Já tem conta?{' '}
        <Link
          href="/entrar"
          aria-disabled={enviando || undefined}
          tabIndex={enviando ? -1 : undefined}
          onClick={(e) => {
            if (enviando) e.preventDefault();
          }}
        >
          Entrar
        </Link>
      </p>
    </>
  );
}
