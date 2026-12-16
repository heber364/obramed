import { sair } from '@/auth/acoes';
import { exigirSessao } from '@/auth/exigir-sessao';
import { comEmpresa } from '@/db/contexto';
import { Formulario } from '../../formulario';
import { criarObra } from './acoes';

export default async function PaginaObras() {
  const sessao = await exigirSessao();
  // Sem WHERE empresa_id: o RLS do banco já devolve só as obras da empresa ativa.
  const obras = await comEmpresa(sessao, (trx) =>
    trx.selectFrom('obras').select(['id', 'nome']).orderBy('criado_em', 'desc').execute(),
  );

  return (
    <main>
      <h1>Obras</h1>
      {obras.length === 0 ? (
        <p>Nenhuma obra ainda.</p>
      ) : (
        <ul>
          {obras.map((obra) => (
            <li key={obra.id}>{obra.nome}</li>
          ))}
        </ul>
      )}
      <Formulario acao={criarObra} textoDoBotao="Adicionar obra">
        <label>
          Nova obra
          <input name="nome" required maxLength={200} />
        </label>
      </Formulario>
      <form action={sair}>
        <button type="submit">Sair</button>
      </form>
    </main>
  );
}
