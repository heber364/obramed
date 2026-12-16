import Link from 'next/link';
import { entrar } from '@/auth/acoes';
import { Formulario } from '../formulario';

export default function PaginaEntrar() {
  return (
    <main>
      <h1>Entrar</h1>
      <Formulario acao={entrar} textoDoBotao="Entrar">
        <label>
          E-mail
          <input name="email" type="email" autoComplete="email" inputMode="email" required />
        </label>
        <label>
          Senha
          <input name="senha" type="password" autoComplete="current-password" required />
        </label>
      </Formulario>
      <p>
        Ainda não tem conta? <Link href="/cadastro">Criar conta</Link>
      </p>
    </main>
  );
}
