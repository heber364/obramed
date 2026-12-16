'use client';

import { useActionState } from 'react';
import type { EstadoDoFormulario } from '@/auth/acoes';

type Acao = (anterior: EstadoDoFormulario, form: FormData) => Promise<EstadoDoFormulario>;

export function Formulario({
  acao,
  textoDoBotao,
  children,
}: {
  acao: Acao;
  textoDoBotao: string;
  children: React.ReactNode;
}) {
  const [estado, enviar, enviando] = useActionState(acao, {});
  return (
    <form action={enviar}>
      {children}
      {estado.erro && (
        <p className="erro" role="alert">
          {estado.erro}
        </p>
      )}
      <button type="submit" disabled={enviando}>
        {enviando ? 'Aguarde…' : textoDoBotao}
      </button>
    </form>
  );
}
