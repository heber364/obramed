// The "Dinheiro" tab became "Financeiro" (20/12/2026), and the route went along:
// /obras/<id>/dinheiro/... became /obras/<id>/financeiro/.... A saved link or
// bookmark on the phone with the old path lands in the same place as the new one, with the
// same parameters (month, filter, notice).

type Search = Record<string, string | string[] | undefined>;

export function financePath(projectId: string, rest: string[] | undefined, search: Search): string {
  // "." and ".." do not become a folder: the path always stays inside the project's Financeiro.
  const parts = [projectId, 'financeiro', ...(rest ?? [])]
    .filter((p) => p !== '.' && p !== '..')
    .map((p) => encodeURIComponent(p));
  const query = new URLSearchParams();
  for (const [name, amount] of Object.entries(search)) {
    for (const v of Array.isArray(amount) ? amount : amount === undefined ? [] : [amount])
      query.append(name, v);
  }
  const text = query.toString();
  return `/obras/${parts.join('/')}${text ? `?${text}` : ''}`;
}
