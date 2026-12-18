import { redirect } from 'next/navigation';
import { exigirSessao } from '@/auth/exigir-sessao';
import { dados } from '@/infra/dados';
import { hojeEmSaoPaulo } from '@/lib/datas';
import { planoDaTela } from '@/app/planos/carregar';
import { lerVolta } from '@/app/planos/faixa-da-cobranca';
import { FormularioDeObra } from './formulario-obra';

// /obras: com obra ativa, vai direto para ela; sem obra ativa, abre "Nova obra".
export default async function PaginaObras({
  searchParams,
}: {
  searchParams: Promise<{ arquivada?: string; plano?: string }>;
}) {
  const sessao = await exigirSessao();
  // A página só conhece a interface. Quem garante que vêm só obras da empresa
  // ativa é o adaptador de dados (no Postgres, com RLS e filtro).
  const { ativas, plano } = await dados().naEmpresa(sessao, async (repos) => ({
    ativas: await repos.obras.listarAtivas(),
    plano: await planoDaTela(repos),
  }));
  const { arquivada, plano: volta } = await searchParams;
  const [ativa] = ativas;
  // A volta do Asaas (#79) segue para o Início da obra, que mostra o aviso.
  if (ativa) redirect(`/obras/${ativa.id}${lerVolta(volta) ? `?plano=${volta}` : ''}`);

  return (
    <FormularioDeObra
      modo="criar"
      avisoArquivada={arquivada === '1'}
      plano={{ testeUsado: plano.testeUsado, podeAssinar: plano.podeAssinar }}
      valoresIniciais={{ nome: '', inicio: hojeEmSaoPaulo(), endereco: '', valorPrevisto: '' }}
    />
  );
}
