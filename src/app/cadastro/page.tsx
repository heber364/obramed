import { cadastrar } from '@/auth/actions';
import { FormularioCadastro } from '../sign-up-form';
import { PlacaDeObra } from '../project-sign';

// Cadastro com a placa compacta (issue #67).
export default function PaginaCadastro() {
  return (
    <>
      <PlacaDeObra compacta />
      <main className="acesso">
        <h1>Criar conta</h1>
        <FormularioCadastro acao={cadastrar} />
      </main>
    </>
  );
}
