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

const ICONES: Record<Category, () => React.JSX.Element> = {
  material: IconeMaterial,
  mao_de_obra: IconeMaoDeObra,
  projeto_e_taxas: IconeProjeto,
  equipamento: IconeEquipamento,
  outros: IconeOutros,
  parcela_caixa: IconeCaixa,
  recurso_proprio: IconeCarteira,
};

export function IconeDaCategoria({ categoria }: { categoria: Category }) {
  const Icone = ICONES[categoria];
  return <Icone />;
}
