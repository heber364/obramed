import { redirect } from 'next/navigation';
import { requireSession } from '@/auth/require-session';
import { lerPrimeirosPassos } from '@/domain/rules/first-steps';
import { dados } from '@/infra/data';
import { todayInSaoPaulo } from '@/lib/dates';
import { planoDaTela } from '@/app/plans/load';
import { lerVolta } from '@/app/plans/billing-banner';
import { ListaDePrimeirosPassos } from '../primeiros-passos/list';
import { rotasDosPassos } from '../primeiros-passos/routes';
import { SairDaConta } from '../sign-out-button';
import { FormularioDeObra } from './project-form';
import { projects as T } from '@/i18n/pt-BR/projects';

// /obras: com obra ativa, vai direto para ela. Sem nenhuma obra ainda (o
// primeiro login), abre as boas-vindas com os primeiros passos (#77, board
// P-boas-vindas); o "Criar obra" delas abre o formulário. Com obras só
// arquivadas, abre direto "Nova obra".
export default async function PaginaObras({
  searchParams,
}: {
  searchParams: Promise<{ arquivada?: string; nova?: string; plano?: string }>;
}) {
  const sessao = await requireSession();
  const { arquivada, nova, plano: volta } = await searchParams;
  // A página só conhece a interface. Quem garante que vêm só obras da empresa
  // ativa é o adaptador de dados (no Postgres, com RLS e filtro).
  const achado = await dados().naEmpresa(sessao, async (repos) => {
    const [ativa] = await repos.obras.listarAtivas();
    if (ativa) return { tipo: 'ativa' as const, obraId: ativa.id };
    const boasVindas = nova !== '1' && arquivada !== '1' && (await repos.obras.listar()).length === 0;
    return {
      tipo: 'nova' as const,
      boasVindas: boasVindas ? await lerPrimeirosPassos(repos) : undefined,
      plano: await planoDaTela(repos),
    };
  });
  // A volta do Asaas (#79) segue para o Início da obra, que mostra o aviso.
  const voltaDoAsaas = lerVolta(volta);
  if (achado.tipo === 'ativa') {
    redirect(`/obras/${achado.obraId}${voltaDoAsaas ? `?plano=${voltaDoAsaas}` : ''}`);
  }

  if (achado.boasVindas) {
    return (
      <main>
        <header className="cabecalho-tela cabecalho-tela--com-acao">
          <div className="cabecalho-tela__texto">
            <h1>{T.welcome.title}</h1>
          </div>
          <SairDaConta formato="cabecalho" />
        </header>
        <div className="pilha">
          <ListaDePrimeirosPassos passos={achado.boasVindas} rotas={rotasDosPassos(null)} />
        </div>
      </main>
    );
  }

  return (
    <FormularioDeObra
      modo="criar"
      avisoArquivada={arquivada === '1'}
      plano={{ testeUsado: achado.plano.testeUsado, podeAssinar: achado.plano.podeAssinar }}
      valoresIniciais={{ nome: '', inicio: todayInSaoPaulo(), endereco: '', valorPrevisto: '' }}
    />
  );
}
