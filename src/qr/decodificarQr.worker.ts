import { leerPixeles } from './decodificarQrImagen';

self.onmessage = ({ data }: MessageEvent<ImageData>) => {
  self.postMessage(leerPixeles(data.data, data.width, data.height));
};
