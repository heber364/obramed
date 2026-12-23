import { cadastrar } from '@/auth/actions';
import { FormularioCadastro } from '../sign-up-form';
import { PlacaDeObra } from '../project-sign';
import { auth } from '@/i18n/pt-BR/auth';

const T = auth.signUp;

// Cadastro com a placa compacta (issue #67).
export default function PaginaCadastro() {
  return (
    <>
      <PlacaDeObra compacta />
      <main className="acesso">
        <h1>{T.title}</h1>
        <FormularioCadastro acao={cadastrar} />
      </main>
    </>
  );
}
