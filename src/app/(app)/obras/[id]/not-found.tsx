import Link from 'next/link';
import { IconeAlerta } from '@/app/icons';
import { projects } from '@/i18n/pt-BR/projects';

const T = projects.notFound;

export default function ObraNaoEncontrada() {
  return (
    <main>
      <h1 className="so-leitor">{T.heading}</h1>
      <div className="pilha">
        <div className="aviso aviso--alerta" role="alert">
          <IconeAlerta />
          <div>
            <p className="aviso__titulo">{T.title}</p>
            <p>{T.body}</p>
          </div>
        </div>
        <Link className="botao botao--secundario" href="/obras">
          {T.seeProjects}
        </Link>
      </div>
    </main>
  );
}
