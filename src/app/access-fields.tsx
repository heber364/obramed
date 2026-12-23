'use client';

// Peças da tela de login e de cadastro (issue #67): campo com erro ligado por
// aria-describedby, campo de senha com o botão Mostrar, alerta do servidor e
// botão de enviar com o estado "Entrando…". Não guardam o estado do
// formulário: quem usa passa o valor, o erro e se está enviando.
import { useState } from 'react';
import type { AvisoDoServidor } from './access';
import { IconeErro, IconeOlho, IconeRelogio } from './icons';
import { auth } from '@/i18n/pt-BR/auth';

const T = auth.fields;

type AtributosDoCampo = Pick<
  React.InputHTMLAttributes<HTMLInputElement>,
  'type' | 'autoComplete' | 'inputMode' | 'placeholder' | 'maxLength'
>;

interface PropsDoCampo extends AtributosDoCampo {
  id: string;
  nome: string;
  rotulo: string;
  valor: string;
  aoMudar: (valor: string) => void;
  erro?: string;
  ajuda?: string;
  somenteLeitura?: boolean;
}

function descricao(id: string, ajuda?: string, erro?: string): string | undefined {
  const ids = [ajuda && `${id}-ajuda`, erro && `${id}-erro`].filter(Boolean);
  return ids.length > 0 ? ids.join(' ') : undefined;
}

function Entrada({
  id,
  nome,
  valor,
  aoMudar,
  erro,
  ajuda,
  somenteLeitura,
  ...atributos
}: Omit<PropsDoCampo, 'rotulo'>) {
  return (
    <input
      id={id}
      name={nome}
      className="campo__entrada"
      value={valor}
      onChange={(e) => aoMudar(e.target.value)}
      readOnly={somenteLeitura}
      aria-invalid={erro ? true : undefined}
      aria-describedby={descricao(id, ajuda, erro)}
      {...atributos}
    />
  );
}

function Rodape({ id, ajuda, erro }: { id: string; ajuda?: string; erro?: string }) {
  return (
    <>
      {ajuda && (
        <span id={`${id}-ajuda`} className="campo__ajuda">
          {ajuda}
        </span>
      )}
      {erro && (
        <span id={`${id}-erro`} className="campo__erro">
          {erro}
        </span>
      )}
    </>
  );
}

export function CampoTexto({ rotulo, ...props }: PropsDoCampo) {
  return (
    <div className="campo">
      <label className="campo__rotulo" htmlFor={props.id}>
        {rotulo}
      </label>
      <Entrada {...props} />
      <Rodape id={props.id} ajuda={props.ajuda} erro={props.erro} />
    </div>
  );
}

/** Campo de senha com o botão Mostrar/Ocultar dentro dele. */
export function CampoSenha({ rotulo, ...props }: Omit<PropsDoCampo, 'type'>) {
  const [mostrando, setMostrando] = useState(false);
  return (
    <div className="campo">
      <label className="campo__rotulo" htmlFor={props.id}>
        {rotulo}
      </label>
      <div className="campo-senha">
        <Entrada {...props} type={mostrando ? 'text' : 'password'} />
        <button
          type="button"
          className="campo-senha__mostrar"
          aria-label={T.showPassword}
          aria-pressed={mostrando}
          aria-controls={props.id}
          onClick={() => setMostrando((m) => !m)}
        >
          <IconeOlho />
          {mostrando ? T.hide : T.show}
        </button>
      </div>
      <Rodape id={props.id} ajuda={props.ajuda} erro={props.erro} />
    </div>
  );
}

/** Alerta do topo do formulário: vermelho para erro, laranja para bloqueio. */
export function AvisoDoTopo({ aviso }: { aviso?: AvisoDoServidor }) {
  if (!aviso) return null;
  const bloqueado = aviso.tipo === 'bloqueado';
  return (
    <div className={bloqueado ? 'aviso aviso--alerta' : 'aviso aviso--erro'} role="alert">
      {bloqueado ? <IconeRelogio /> : <IconeErro />}
      <div>
        <p className="aviso__titulo">{aviso.titulo}</p>
        {aviso.detalhe && <p className="aviso__detalhe">{aviso.detalhe}</p>}
      </div>
    </div>
  );
}

/** Botão principal: troca o texto e fica ocupado enquanto envia (quem usa ignora
 * um segundo toque nesse meio tempo). Desativado só no bloqueio. */
export function BotaoEnviar({
  texto,
  textoEnviando,
  enviando,
  desativado,
}: {
  texto: string;
  textoEnviando: string;
  enviando: boolean;
  desativado?: boolean;
}) {
  return (
    <div className="acesso__enviar">
      <button type="submit" className="botao" aria-busy={enviando || undefined} disabled={desativado}>
        {enviando ? textoEnviando : texto}
      </button>
    </div>
  );
}
