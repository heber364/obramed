import { IconeChuva, IconeChuvaForte, IconeNublado, IconeSol } from '@/app/icones';
import type { Clima } from '@/dominio/entidades';

export function IconeDoClima({ clima }: { clima: Clima }) {
  switch (clima) {
    case 'sol':
      return <IconeSol />;
    case 'nublado':
      return <IconeNublado />;
    case 'chuva':
      return <IconeChuva />;
    case 'chuva_forte':
      return <IconeChuvaForte />;
  }
}
