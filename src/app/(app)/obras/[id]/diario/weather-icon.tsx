import { IconeChuva, IconeChuvaForte, IconeNublado, IconeSol } from '@/app/icons';
import type { Weather } from '@/domain/entities';

export function IconeDoClima({ clima }: { clima: Weather }) {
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
