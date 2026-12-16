import {
  IconeCaixa,
  IconeCarteira,
  IconeEquipamento,
  IconeMaoDeObra,
  IconeMaterial,
  IconeOutros,
  IconeProjeto,
} from '@/app/icones';
import type { Categoria } from '@/dominio/entidades';

const ICONES: Record<Categoria, () => React.JSX.Element> = {
  material: IconeMaterial,
  mao_de_obra: IconeMaoDeObra,
  projeto_e_taxas: IconeProjeto,
  equipamento: IconeEquipamento,
  outros: IconeOutros,
  parcela_caixa: IconeCaixa,
  recurso_proprio: IconeCarteira,
};

export function IconeDaCategoria({ categoria }: { categoria: Categoria }) {
  const Icone = ICONES[categoria];
  return <Icone />;
}
