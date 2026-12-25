'use client';

import { useFormStatus } from 'react-dom';
import { IconeSair } from '@/app/icons';
import { signOut } from '@/auth/actions';
import { projects } from '@/i18n/pt-BR/projects';

const T = projects.signOut;

// Botão "Sair da conta" (#62). É o único lugar que liga a tela à ação sair():
// mudar o botão de lugar ou de formato é trocar onde <SairDaConta /> aparece
// ou o formato abaixo.
//
// O formulário manda um POST para a Server Action, que confere a origem da
// requisição (proteção contra CSRF), apaga a sessão no banco e o cookie e volta
// para /entrar. Nunca vira link (GET): um link pode ser aberto por outro site.
// Sem confirmação: sair não apaga nada e entrar de novo é só digitar a senha.

export type FormatoDoSair = 'botao' | 'cabecalho';

export function SairDaConta({ formato = 'botao' }: { formato?: FormatoDoSair }) {
  return (
    <form action={signOut}>
      <BotaoDeSair formato={formato} />
    </form>
  );
}

function BotaoDeSair({ formato }: { formato: FormatoDoSair }) {
  const { pending: saindo } = useFormStatus();
  const texto = saindo ? T.signingOut : formato === 'botao' ? T.button : T.header;
  return (
    <button
      type="submit"
      className={formato === 'botao' ? 'botao botao--secundario' : 'cabecalho-tela__link'}
      disabled={saindo}
      aria-busy={saindo || undefined}
    >
      {formato === 'botao' && <IconeSair />}
      {texto}
    </button>
  );
}
