import {
  IconeCaixa,
  IconeCarteira,
  IconeEquipamento,
  IconeMaoDeObra,
  IconeMaterial,
  IconeOutros,
  IconeProjeto,
} from '@/app/icons';
import type { Category } from '@/domain/entities';

const ICONS: Record<Category, () => React.JSX.Element> = {
  material: IconeMaterial,
  mao_de_obra: IconeMaoDeObra,
  projeto_e_taxas: IconeProjeto,
  equipamento: IconeEquipamento,
  outros: IconeOutros,
  parcela_caixa: IconeCaixa,
  recurso_proprio: IconeCarteira,
};

export function CategoryIcon({ category }: { category: Category }) {
  const Icon = ICONS[category];
  return <Icon />;
}
