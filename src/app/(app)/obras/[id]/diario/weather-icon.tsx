import { RainIcon, HeavyRainIcon, CloudyIcon, SunIcon } from '@/app/icons';
import type { Weather } from '@/domain/entities';

export function WeatherIcon({ weather }: { weather: Weather }) {
  switch (weather) {
    case 'sol':
      return <SunIcon />;
    case 'nublado':
      return <CloudyIcon />;
    case 'chuva':
      return <RainIcon />;
    case 'chuva_forte':
      return <HeavyRainIcon />;
  }
}
