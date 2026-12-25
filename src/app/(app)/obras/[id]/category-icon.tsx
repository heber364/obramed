import {
  BoxIcon,
  WalletIcon,
  EquipmentIcon,
  LaborIcon,
  MaterialIcon,
  OtherIcon,
  ProjectIcon,
} from '@/app/icons';
import type { Category } from '@/domain/entities';

const ICONS: Record<Category, () => React.JSX.Element> = {
  material: MaterialIcon,
  mao_de_obra: LaborIcon,
  projeto_e_taxas: ProjectIcon,
  equipamento: EquipmentIcon,
  outros: OtherIcon,
  parcela_caixa: BoxIcon,
  recurso_proprio: WalletIcon,
};

export function CategoryIcon({ category }: { category: Category }) {
  const Icon = ICONS[category];
  return <Icon />;
}
