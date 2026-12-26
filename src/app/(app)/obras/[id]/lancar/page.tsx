import Link from 'next/link';
import { CloseIcon } from '@/app/icons';
import { requireEditableProject } from '@/app/plans/read-only';
import { money as T } from '@/i18n/pt-BR/money';
import { loadChoice } from './load-screens';
import { CategoryChoice } from './category-picker';

// Taps 1 and 2: type and category. Tapping the category already opens the amount.
// With ?editar=<id>, the same screen changes the category of a saved entry and
// goes back to its edit. The entry is checked in the session's company.
// This is the own page (saved link, reload); tapping Post, the same
// screen opens in a sheet (@folha/(.)lancar).

export default async function Post({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ tipo?: string; editar?: string }>;
}) {
  const { id } = await params;
  const {
    project: project,
    entry: entry,
    destination: destination,
    close: close,
    initialType: initialType,
  } = await loadChoice(id, await searchParams);
  //   // Read-only project on Free (#75): this screen only serves to change.
  await requireEditableProject(project.id);

  return (
    <main>
      <header className="cabecalho-tela cabecalho-tela--com-acao">
        <div className="cabecalho-tela__texto">
          <h1>{entry ? T.flow.changeCategoryTitle : T.flow.title}</h1>
          <p className="cabecalho-tela__sub cabecalho-tela__titulo-curto">{project.name}</p>
        </div>
        <Link
          className="botao-icone"
          href={close}
          aria-label={entry ? T.flow.backWithoutChanging : T.flow.closeWithoutSaving}
        >
          <CloseIcon />
        </Link>
      </header>
      <CategoryChoice destination={destination} initialType={initialType} />
    </main>
  );
}
