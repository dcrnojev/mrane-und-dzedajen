import { InstancedMesh, Line, Mesh, Points, ShaderMaterial, Texture, type Object3D } from "three";

export function disposeTree(root: Object3D) {
  const resources = new Set<{ dispose(): void }>();
  root.traverse((node) => {
    if (node instanceof InstancedMesh) resources.add(node);
    if (!(node instanceof Mesh || node instanceof Line || node instanceof Points)) return;
    resources.add(node.geometry);
    for (const material of Array.isArray(node.material) ? node.material : [node.material]) {
      if (resources.has(material)) continue;
      resources.add(material);
      for (const value of Object.values(material)) if (value instanceof Texture) resources.add(value);
      if (material instanceof ShaderMaterial)
        for (const { value } of Object.values(material.uniforms)) if (value instanceof Texture) resources.add(value);
    }
  });
  for (const resource of resources) resource.dispose();
  root.clear();
}
