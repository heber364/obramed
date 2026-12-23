import { LADO_DA_FOTO, LADO_DA_MINIATURA, QUALIDADE_JPEG, ladosReduzidos } from './photo-helpers';

// Redução no celular antes de subir (#13): lado maior com 2048 px em JPEG 0,82
// e a miniatura com 400 px. Redesenhar no canvas já tira o EXIF (e o GPS) e
// converte o HEIC do iPhone em JPEG; o servidor confere de novo pelos bytes.
// Só roda no navegador.

async function desenhar(imagem: ImageBitmap, lado: number): Promise<Blob> {
  const { largura, altura } = ladosReduzidos(imagem.width, imagem.height, lado);
  const canvas = document.createElement('canvas');
  canvas.width = largura;
  canvas.height = altura;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('canvas indisponível');
  ctx.drawImage(imagem, 0, 0, largura, altura);
  const blob = await new Promise<Blob | null>((ok) => canvas.toBlob(ok, 'image/jpeg', QUALIDADE_JPEG));
  // Solta a memória do canvas logo: no celular, várias fotos grandes pesam.
  canvas.width = 0;
  canvas.height = 0;
  if (!blob) throw new Error('não deu para gerar o JPEG');
  return blob;
}

export interface FotoReduzida {
  foto: Blob;
  miniatura: Blob;
}

/** Falha (arquivo que o navegador não abre) vira recusa por tipo na tela. */
export async function reduzirFoto(arquivo: Blob): Promise<FotoReduzida> {
  // imageOrientation 'from-image' aplica a rotação do EXIF antes de apagá-lo.
  const imagem = await createImageBitmap(arquivo, { imageOrientation: 'from-image' });
  try {
    return {
      foto: await desenhar(imagem, LADO_DA_FOTO),
      miniatura: await desenhar(imagem, LADO_DA_MINIATURA),
    };
  } finally {
    imagem.close();
  }
}
