// Vite serves these as URLs (see `assetsInclude` in vite.config.ts); vite/client has no types for them.
declare module "*.glb" {
  const url: string;
  export default url;
}

declare module "*.gltf" {
  const url: string;
  export default url;
}
