import type { ReactNode } from 'react';
import { BarraDaObra } from './barra-da-obra';
import { carregarBarraDaObra } from './buscar-obra';

// As telas da obra, a barra de baixo e, por cima delas, a folha do Lançar.
//
// A barra fica aqui, e não em cada tela (issue 128): o Next não desmonta o
// layout ao trocar de aba, então ela não some nem pisca a cada toque. Por isso
// o "só para consulta" é lido uma vez por visita à obra; as ações que mudam o
// plano chamam revalidatePath('/obras', 'layout') para ele não ficar velho.
//
// A folha é uma rota interceptada no espaço @folha (issue 117): tocar no
// Lançar ou no Editar abre a folha na própria tela; aberta direto, a mesma rota
// mostra a página própria.

export default async function LayoutDaObra({
  children,
  folha,
  params,
}: {
  children: ReactNode;
  folha: ReactNode;
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const barra = await carregarBarraDaObra(id);
  return (
    <>
      {children}
      {barra && <BarraDaObra obraId={barra.obraId} soConsulta={barra.soConsulta} />}
      {folha}
    </>
  );
}
