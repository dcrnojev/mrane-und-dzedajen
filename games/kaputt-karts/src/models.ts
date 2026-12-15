import { Group, InstancedMesh, Mesh, type Matrix4, type Object3D } from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";

export interface ModelLibrary {
  /** Places one instance of the named model per matrix, as one instanced mesh per material it uses. */
  instanced(
    name: string,
    matrices: readonly Matrix4[],
    options?: InstancingOptions,
  ): Group;
  names(): string[];
}

export interface InstancingOptions {
  castShadow?: boolean;
  receiveShadow?: boolean;
}

/** Loads a glTF file whose top-level objects are separate models, each with its origin at the centre of its base. */
export async function loadModelLibrary(url: string): Promise<ModelLibrary> {
  const gltf = await new GLTFLoader().loadAsync(url);
  const models = new Map<string, Mesh[]>();

  for (const node of gltf.scene.children) models.set(node.name, meshesOf(node));

  return {
    instanced(name, matrices, options = {}) {
      const group = new Group();
      group.name = name;
      const meshes = models.get(name);

      if (!meshes)
        throw new Error(`The model library has no model named "${name}".`);

      if (matrices.length === 0) return group;

      for (const mesh of meshes) {
        const instances = new InstancedMesh(
          mesh.geometry,
          mesh.material,
          matrices.length,
        );
        matrices.forEach((matrix, index) =>
          instances.setMatrixAt(index, matrix),
        );
        instances.castShadow = options.castShadow ?? true;
        instances.receiveShadow = options.receiveShadow ?? true;
        instances.computeBoundingSphere();
        group.add(instances);
      }

      return group;
    },
    names: () => [...models.keys()],
  };
}

/** A model is either one mesh or a group of meshes, one per material, all sharing the model's origin. */
function meshesOf(node: Object3D): Mesh[] {
  if (node instanceof Mesh) return [node];

  return node.children.filter((child): child is Mesh => child instanceof Mesh);
}
