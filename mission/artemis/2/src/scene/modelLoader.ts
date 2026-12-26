import { asset } from '../mission/coordinates';
import type { WebGLRenderer } from 'three';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { KTX2Loader } from 'three/addons/loaders/KTX2Loader.js';

export function modelLoader(renderer: WebGLRenderer) {
  const draco = new DRACOLoader().setDecoderPath(asset('decoders/draco/')).setWorkerLimit(2);
  const ktx = new KTX2Loader().setTranscoderPath(asset('decoders/basis/')).setWorkerLimit(2);
  ktx.detectSupport(renderer);
  return new GLTFLoader().setDRACOLoader(draco).setKTX2Loader(ktx);
}
