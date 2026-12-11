// The EC135 you jump from (scripts/prepare-jump-helicopter.py): "EC135" by NG, CC BY 4.0, with
// its pilot and two other jumpers seated inside (Microsoft Rocketbox, MIT). It hovers at the exit
// with its right sliding door open; you sit on the cabin floor in the doorway, facing out.
// The model's frame: x right, y up, z forward, origin under the mast at the skids' bottom.
import { Color3, DracoDecoder, LoadAssetContainerAsync, Mesh, MeshBuilder, Quaternion, StandardMaterial, TransformNode, Vector3 } from '@babylonjs/core';

const BASE = import.meta.env.BASE_URL;
const MODELS = `${BASE}models/`;
// Self-hosted Draco decoder (public/draco).
DracoDecoder.DefaultConfiguration = {
  wasmUrl: `${BASE}draco/draco_wasm_wrapper_gltf.js`,
  wasmBinaryUrl: `${BASE}draco/draco_decoder_gltf.wasm`,
  fallbackUrl: `${BASE}draco/draco_decoder_gltf.js`,
};

export async function createHelicopter(scene) {
  const [container, meta] = await Promise.all([
    LoadAssetContainerAsync(`${MODELS}ec135.glb`, scene),
    fetch(`${MODELS}ec135.json`).then((r) => {
      if (!r.ok) throw new Error('The helicopter could not load.');
      return r.json();
    }),
  ]);
  container.addAllToScene();
  // The yellow trim lies a hair over the black paint, too close for the depth buffer to tell them apart: drawn as if a
  // little nearer, it no longer flickers through it.
  for (const mat of container.materials) if (mat.name === 'Material.006') mat.zOffset = -2;
  const root = new TransformNode('helicopter', scene);
  for (const node of container.rootNodes) node.parent = root;
  for (const mesh of container.meshes) mesh.isPickable = false;
  const rotor = [...container.transformNodes, ...container.meshes].find((n) => n.name === 'rotor');
  const spin = rotor.rotationQuaternion?.clone() ?? Quaternion.Identity();
  rotor.rotationQuaternion ??= Quaternion.Identity();

  // The blades turn at a rate that reads as fast without strobing at 72 or 90 Hz; a faint disc
  // stands for the blur the eye would see at the real 395 rpm.
  const disc = MeshBuilder.CreateDisc('rotor-disc', { radius: meta.rotorRadius, tessellation: 64, sideOrientation: Mesh.DOUBLESIDE }, scene);
  const discMat = new StandardMaterial('rotor-disc', scene);
  discMat.diffuseColor = new Color3(0.06, 0.06, 0.07);
  discMat.specularColor = Color3.Black();
  discMat.alpha = 0.08;
  discMat.backFaceCulling = false;
  disc.material = discMat;
  disc.parent = root;
  disc.position.set(meta.rotor[0], meta.rotor[1] - 0.02, meta.rotor[2]);
  disc.rotation.x = Math.PI / 2;
  disc.isPickable = false;

  const mate = [...container.transformNodes, ...container.meshes].find((n) => n.name === 'jumper-2');
  /** Seconds since the last of you left, or -1 while it waits. */
  let gone = -1;
  const local = (p) => new Vector3(p[0], p[1], p[2]);
  const turn = new Quaternion();
  const toWorld = (p) => {
    root.computeWorldMatrix(true);
    return Vector3.TransformCoordinates(p, root.getWorldMatrix());
  };
  return {
    root,
    credit: meta.credit,
    /** Hovers at `position` (the skids' bottom) with its nose toward `heading` (radians from north). */
    place(position, heading) {
      root.position.copyFrom(position);
      root.rotation.set(0, heading, 0);
      gone = -1;
      mate?.setEnabled(true);
    },
    /** The other jumper has gone. */
    emptySeat: () => mate?.setEnabled(false),
    /** Everyone's out: it noses over and drops away home. */
    leave() {
      if (gone < 0) gone = 0;
    },
    /** World position of the cabin floor in the open doorway, where you sit. */
    seatPoint: () => toWorld(local(meta.floor)),
    /**
     * Turns the rotor. The helicopter holds a steady hover: you sit in it, and any sway of the cabin
     * around you (or of you with it) is motion your body doesn't feel, which makes people sick.
     */
    update(time, dt = 0) {
      Quaternion.RotationAxisToRef(Vector3.Up(), time * 7.3, turn);
      spin.multiplyToRef(turn, rotor.rotationQuaternion);
      if (gone < 0) return;
      gone += dt;
      if (gone < 5) return;
      const t = gone - 5, ease = Math.min(1, t / 4);
      const speed = Math.min(55, t * 4);
      const h = root.rotation.y;
      root.rotation.x = 0.16 * ease;
      root.rotation.z = -0.22 * Math.sin(Math.min(Math.PI, t * 0.35));
      root.rotation.y = h + dt * 0.1 * ease;
      root.position.addInPlaceFromFloats(Math.sin(h) * speed * dt, -9 * ease * dt, Math.cos(h) * speed * dt);
      if (gone > 70) root.setEnabled(false);
    },
    setVisible(visible) {
      root.setEnabled(visible);
    },
  };
}
