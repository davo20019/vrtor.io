// The parts of Babylon.js this place uses, imported one by one. `@babylonjs/core` itself (the whole library, 6.5 MB
// of script) is aliased to this file in vite.config.js, for this app and for the xr-shell it uses, so the page only
// downloads what it runs: on a slow line that is most of the wait before the steps appear.
export { Color3, Color4 } from '@babylonjs/core/Maths/math.color.js';
export { Matrix, Quaternion, Vector3 } from '@babylonjs/core/Maths/math.vector.js';
export { Constants } from '@babylonjs/core/Engines/constants.js';
export { Engine } from '@babylonjs/core/Engines/engine.js';
export { ShaderStore } from '@babylonjs/core/Engines/shaderStore.js';
export { Scene } from '@babylonjs/core/scene.js';
export { VertexBuffer } from '@babylonjs/core/Buffers/buffer.js';
export { FreeCamera } from '@babylonjs/core/Cameras/freeCamera.js';
export { UniversalCamera } from '@babylonjs/core/Cameras/universalCamera.js';
export { Ray } from '@babylonjs/core/Culling/ray.js';
export { PointerEventTypes } from '@babylonjs/core/Events/pointerEvents.js';
export { DirectionalLight } from '@babylonjs/core/Lights/directionalLight.js';
export { HemisphericLight } from '@babylonjs/core/Lights/hemisphericLight.js';
export { PointLight } from '@babylonjs/core/Lights/pointLight.js';
export { SpotLight } from '@babylonjs/core/Lights/spotLight.js';
export { ShadowGenerator } from '@babylonjs/core/Lights/Shadows/shadowGenerator.js';
export { LoadAssetContainerAsync } from '@babylonjs/core/Loading/sceneLoader.js';
export { Effect } from '@babylonjs/core/Materials/effect.js';
export { ImageProcessingConfiguration } from '@babylonjs/core/Materials/imageProcessingConfiguration.js';
export { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial.js';
export { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial.js';
export { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial.js';
export { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture.js';
export { RenderTargetTexture } from '@babylonjs/core/Materials/Textures/renderTargetTexture.js';
export { Texture } from '@babylonjs/core/Materials/Textures/texture.js';
export { DracoDecoder } from '@babylonjs/core/Meshes/Compression/dracoDecoder.js';
export { Mesh } from '@babylonjs/core/Meshes/mesh.js';
export { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData.js';
export { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder.js';
export { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
export { KhronosTextureContainer2 } from '@babylonjs/core/Misc/khronosTextureContainer2.js';
export { ParticleSystem } from '@babylonjs/core/Particles/particleSystem.js';
export { ReflectionProbe } from '@babylonjs/core/Probes/reflectionProbe.js';
export { WebXRFeatureName } from '@babylonjs/core/XR/webXRFeaturesManager.js';
export { WebXRState } from '@babylonjs/core/XR/webXRTypes.js';
// What those need to work and register by side effect: picking, shadows, particles, KTX2, the XR helper and its
// features, animation (the tracked hands), the default render pipeline's pieces.
import '@babylonjs/core/Culling/ray.js';
import '@babylonjs/core/Lights/Shadows/shadowGeneratorSceneComponent.js';
import '@babylonjs/core/Particles/particleSystemComponent.js';
import '@babylonjs/core/Materials/Textures/Loaders/ktxTextureLoader.js';
import '@babylonjs/core/Helpers/sceneHelpers.js';
import '@babylonjs/core/XR/index.js';
import '@babylonjs/core/Animations/index.js';
import '@babylonjs/core/Meshes/Builders/index.js';
import '@babylonjs/core/Collisions/index.js';
import '@babylonjs/core/Gamepads/index.js';
// For packages/nature: its ground, weathering and stones.
export { MaterialPluginBase } from '@babylonjs/core/Materials/materialPluginBase.js';
export { MaterialDefines } from '@babylonjs/core/Materials/materialDefines.js';
import '@babylonjs/core/Meshes/thinInstanceMesh.js';
