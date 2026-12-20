import type { ReactNode } from 'react';

// As telas da obra e, por cima delas, a folha do Lançar (issue 117). A folha é
// uma rota interceptada no espaço @folha: tocar no Lançar ou no Editar abre a
// folha na própria tela; aberta direto, a mesma rota mostra a página própria.

export default function LayoutDaObra({ children, folha }: { children: ReactNode; folha: ReactNode }) {
  return (
    <>
      {children}
      {folha}
    </>
  );
}
