import { PHOTO_SIDE, THUMBNAIL_SIDE, JPEG_QUALITY, shrunkSides } from './photo-helpers';

// Shrinking on the phone before uploading (#13): larger side at 2048 px in JPEG 0.82
// and the thumbnail at 400 px. Redrawing on the canvas already removes EXIF (and GPS) and
// converts iPhone HEIC to JPEG; the server checks again by the bytes.
// Only runs in the browser.

async function draw(image: ImageBitmap, side: number): Promise<Blob> {
  const { width, height } = shrunkSides(image.width, image.height, side);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('canvas indisponível');
  ctx.drawImage(image, 0, 0, width, height);
  const blob = await new Promise<Blob | null>((ok) => canvas.toBlob(ok, 'image/jpeg', JPEG_QUALITY));
  // Release the canvas memory right away: on a phone, several large photos weigh a lot.
  canvas.width = 0;
  canvas.height = 0;
  if (!blob) throw new Error('não deu para gerar o JPEG');
  return blob;
}

export interface ShrunkPhoto {
  photo: Blob;
  thumbnail: Blob;
}

/** Failure (a file the browser cannot open) becomes a refusal by type on screen. */
export async function shrinkPhoto(file: Blob): Promise<ShrunkPhoto> {
  // imageOrientation 'from-image' applies the EXIF rotation before erasing it.
  const image = await createImageBitmap(file, { imageOrientation: 'from-image' });
  try {
    return {
      photo: await draw(image, PHOTO_SIDE),
      thumbnail: await draw(image, THUMBNAIL_SIDE),
    };
  } finally {
    image.close();
  }
}
