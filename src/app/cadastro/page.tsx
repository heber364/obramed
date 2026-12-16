import Link from 'next/link';
import { cadastrar } from '@/auth/acoes';
import { Formulario } from '../formulario';

export default function PaginaCadastro() {
  return (
    <main>
      <h1>Criar conta</h1>
      <Formulario acao={cadastrar} textoDoBotao="Criar conta">
        <label>
          Seu nome
          <input name="nome" autoComplete="name" required maxLength={120} />
        </label>
        <label>
          Empresa ou obra
          <input name="empresa" autoComplete="organization" required maxLength={120} />
        </label>
        <label>
          E-mail
          <input name="email" type="email" autoComplete="email" inputMode="email" required />
        </label>
        <label>
          Senha (mínimo 10 caracteres)
          <input name="senha" type="password" autoComplete="new-password" minLength={10} required />
        </label>
      </Formulario>
      <p>
        Já tem conta? <Link href="/entrar">Entrar</Link>
      </p>
    </main>
  );
}
