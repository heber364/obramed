import { sair } from '@/auth/acoes';
import { exigirSessao } from '@/auth/exigir-sessao';
import { dados } from '@/infra/dados';
import { hojeEmSaoPaulo } from '@/lib/datas';
import { Formulario } from '../../formulario';
import { criarObra } from './acoes';

export default async function PaginaObras() {
  const sessao = await exigirSessao();
  // A página só conhece a interface. Quem garante que vêm só obras da empresa
  // ativa é o adaptador de dados (no Postgres, com RLS e filtro).
  const obras = await dados().naEmpresa(sessao, (repos) => repos.obras.listar());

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
        {/* Tela provisória: a tela de criar obra do design entra no próximo PR. */}
        <input type="hidden" name="inicio" value={hojeEmSaoPaulo()} />
      </Formulario>
      <form action={sair}>
        <button type="submit">Sair</button>
      </form>
    </main>
  );
}
