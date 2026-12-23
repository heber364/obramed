import { entrar } from '@/auth/actions';
import { FormularioEntrar } from '../sign-in-form';
import { PlacaDeObra } from '../project-sign';

// Login com a marca OBRAMED (issue #67, direção "Placa de obra").
export default function PaginaEntrar() {
  return (
    <>
      <PlacaDeObra />
      <main className="acesso">
        <h1>Entrar</h1>
        <FormularioEntrar acao={entrar} />
      </main>
    </>
  );
}
