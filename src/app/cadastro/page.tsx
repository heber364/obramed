import { cadastrar } from '@/auth/acoes';
import { FormularioCadastro } from '../formulario-cadastro';
import { PlacaDeObra } from '../placa-de-obra';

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
