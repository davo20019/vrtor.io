// Loading: Draco models and KTX2 pictures, their decoders served from here and not from somebody else's server.
import { DracoDecoder, KhronosTextureContainer2, LoadAssetContainerAsync, Logger, Texture } from '@babylonjs/core';
import '@babylonjs/loaders/glTF';
import { putInOrder } from './order.js';

// Draco and glTF each say whether a number is a fraction; where they differ Babylon takes glTF's word, rightly, and warns.
const warn = Logger.Warn;
Logger.Warn = (message, ...rest) => /^Normalized flag from Draco/.test(message) || warn(message, ...rest);

export const BASE = import.meta.env.BASE_URL;
DracoDecoder.DefaultConfiguration = {
  wasmUrl: `${BASE}draco/draco_wasm_wrapper_gltf.js`,
  wasmBinaryUrl: `${BASE}draco/draco_decoder_gltf.wasm`,
  fallbackUrl: `${BASE}draco/draco_decoder_gltf.js`,
};
const ktx2 = (file) => new URL(`${BASE}ktx2/${file}`, location.href).href;
KhronosTextureContainer2.URLConfig = {
  ...KhronosTextureContainer2.URLConfig,
  jsDecoderModule: ktx2('babylon.ktx2Decoder.js'),
  jsMSCTranscoder: ktx2('msc_basis_transcoder.js'),
  wasmMSCTranscoder: ktx2('msc_basis_transcoder.wasm'),
  wasmZSTDDecoder: ktx2('zstddec.wasm'),
};

/** Loads a model; its own materials are thrown away, and nothing in it can be pointed at unless asked. */
export async function model(scene, name) {
  const c = await LoadAssetContainerAsync(`${BASE}models/${name}.glb`, scene);
  c.addAllToScene();
  for (const m of c.meshes) {
    m.isPickable = false;
    m.hasVertexAlpha = false;
    m.material = null;
    putInOrder(m);
  }
  for (const m of c.materials) m.dispose();
  return { root: c.meshes[0], meshes: Object.fromEntries(c.meshes.slice(1).map((m) => [m.name.replace(/_primitive0$/, ''), m])), nodes: c.transformNodes, skeletons: c.skeletons };
}

export function tex(scene, file, { aniso = 8, wrap = true } = {}) {
  const t = new Texture(`${BASE}tex/${file}`, scene, { invertY: false, noMipmap: false, samplingMode: Texture.TRILINEAR_SAMPLINGMODE });
  t.anisotropicFilteringLevel = aniso;
  if (!wrap) t.wrapU = t.wrapV = Texture.CLAMP_ADDRESSMODE;
  return t;
}
