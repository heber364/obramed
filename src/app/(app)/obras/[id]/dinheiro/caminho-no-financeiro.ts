// A aba "Dinheiro" virou "Financeiro" (20/12/2026), e a rota foi junto:
// /obras/<id>/dinheiro/... passou a /obras/<id>/financeiro/.... Link salvo ou
// favorito no celular com o caminho antigo cai no mesmo lugar do novo, com os
// mesmos parâmetros (mês, filtro, aviso).

type Busca = Record<string, string | string[] | undefined>;

export function caminhoNoFinanceiro(obraId: string, resto: string[] | undefined, busca: Busca): string {
  // "." e ".." não viram pasta: o caminho fica sempre dentro do Financeiro da obra.
  const partes = [obraId, 'financeiro', ...(resto ?? [])]
    .filter((p) => p !== '.' && p !== '..')
    .map((p) => encodeURIComponent(p));
  const consulta = new URLSearchParams();
  for (const [nome, valor] of Object.entries(busca)) {
    for (const v of Array.isArray(valor) ? valor : valor === undefined ? [] : [valor])
      consulta.append(nome, v);
  }
  const texto = consulta.toString();
  return `/obras/${partes.join('/')}${texto ? `?${texto}` : ''}`;
}
