import { redirect } from 'next/navigation';
import { exigirSessao } from '@/auth/exigir-sessao';
import { dados } from '@/infra/dados';
import { hojeEmSaoPaulo } from '@/lib/datas';
import { FormularioDeObra } from './formulario-obra';

// /obras: com obra ativa, vai direto para ela; sem obra ativa, abre "Nova obra".
export default async function PaginaObras({
  searchParams,
}: {
  searchParams: Promise<{ arquivada?: string }>;
}) {
  const sessao = await exigirSessao();
  // A página só conhece a interface. Quem garante que vêm só obras da empresa
  // ativa é o adaptador de dados (no Postgres, com RLS e filtro).
  const [ativa] = await dados().naEmpresa(sessao, (repos) => repos.obras.listarAtivas());
  if (ativa) redirect(`/obras/${ativa.id}`);

  const { arquivada } = await searchParams;
  return (
    <FormularioDeObra
      modo="criar"
      avisoArquivada={arquivada === '1'}
      valoresIniciais={{ nome: '', inicio: hojeEmSaoPaulo(), endereco: '', valorPrevisto: '' }}
    />
  );
}
