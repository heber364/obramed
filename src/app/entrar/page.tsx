import { entrar } from '@/auth/acoes';
import { FormularioEntrar } from '../formulario-entrar';
import { PlacaDeObra } from '../placa-de-obra';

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
