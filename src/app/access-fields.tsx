'use client';

// Pieces of the login and sign-up screen (issue 67): field with an error tied by
// aria-describedby, password field with the Show button, server alert and submit
// button with the "Signing in…" state. They do not keep the form state: the caller
// passes the value, the error and whether it is sending.
import { useState } from 'react';
import type { ServerNotice } from './access';
import { ErrorIcon, EyeIcon, ClockIcon } from './icons';
import { auth } from '@/i18n/pt-BR/auth';

const T = auth.fields;

type FieldAttributes = Pick<
  React.InputHTMLAttributes<HTMLInputElement>,
  'type' | 'autoComplete' | 'inputMode' | 'placeholder' | 'maxLength'
>;

interface FieldProps extends FieldAttributes {
  id: string;
  name: string;
  label: string;
  value: string;
  onChange: (amount: string) => void;
  error?: string;
  help?: string;
  readOnly?: boolean;
}

function description(id: string, help?: string, error?: string): string | undefined {
  const ids = [help && `${id}-ajuda`, error && `${id}-erro`].filter(Boolean);
  return ids.length > 0 ? ids.join(' ') : undefined;
}

function Input({
  id,
  name: nome,
  value: valor,
  onChange: aoMudar,
  error: erro,
  help: ajuda,
  readOnly: somenteLeitura,
  ...atributos
}: Omit<FieldProps, 'label'>) {
  return (
    <input
      id={id}
      name={nome}
      className="campo__entrada"
      value={valor}
      onChange={(e) => aoMudar(e.target.value)}
      readOnly={somenteLeitura}
      aria-invalid={erro ? true : undefined}
      aria-describedby={description(id, ajuda, erro)}
      {...atributos}
    />
  );
}

function Footer({ id, help: help, error: error }: { id: string; help?: string; error?: string }) {
  return (
    <>
      {help && (
        <span id={`${id}-ajuda`} className="campo__ajuda">
          {help}
        </span>
      )}
      {error && (
        <span id={`${id}-erro`} className="campo__erro">
          {error}
        </span>
      )}
    </>
  );
}

export function TextField({ label: label, ...props }: FieldProps) {
  return (
    <div className="campo">
      <label className="campo__rotulo" htmlFor={props.id}>
        {label}
      </label>
      <Input {...props} />
      <Footer id={props.id} help={props.help} error={props.error} />
    </div>
  );
}

/** Password field with the Show/Hide button inside it. */
export function PasswordField({ label: label, ...props }: Omit<FieldProps, 'type'>) {
  const [showing, setShowing] = useState(false);
  return (
    <div className="campo">
      <label className="campo__rotulo" htmlFor={props.id}>
        {label}
      </label>
      <div className="campo-senha">
        <Input {...props} type={showing ? 'text' : 'password'} />
        <button
          type="button"
          className="campo-senha__mostrar"
          aria-label={T.showPassword}
          aria-pressed={showing}
          aria-controls={props.id}
          onClick={() => setShowing((m) => !m)}
        >
          <EyeIcon />
          {showing ? T.hide : T.show}
        </button>
      </div>
      <Footer id={props.id} help={props.help} error={props.error} />
    </div>
  );
}

/** Alert at the top of the form: red for an error, orange for a lockout. */
export function TopNotice({ notice: notice }: { notice?: ServerNotice }) {
  if (!notice) return null;
  const blocked = notice.type === 'bloqueado';
  return (
    <div className={blocked ? 'aviso aviso--alerta' : 'aviso aviso--erro'} role="alert">
      {blocked ? <ClockIcon /> : <ErrorIcon />}
      <div>
        <p className="aviso__titulo">{notice.title}</p>
        {notice.detail && <p className="aviso__detalhe">{notice.detail}</p>}
      </div>
    </div>
  );
}

/**
 * Main button: swaps the text and stays busy while sending (the caller ignores
 * a second tap in the meantime). Disabled only on lockout.
 */
export function SubmitButton({
  text: texto,
  sendingText: textoEnviando,
  sending: sending,
  disabled: desativado,
}: {
  text: string;
  sendingText: string;
  sending: boolean;
  disabled?: boolean;
}) {
  return (
    <div className="acesso__enviar">
      <button type="submit" className="botao" aria-busy={sending || undefined} disabled={desativado}>
        {sending ? textoEnviando : texto}
      </button>
    </div>
  );
}
