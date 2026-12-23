import { IconeChuva, IconeChuvaForte, IconeNublado, IconeSol } from '@/app/icons';
import type { Clima } from '@/domain/entities';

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
