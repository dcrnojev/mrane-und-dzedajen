import { Euler, Matrix4, Quaternion, Vector3 } from "three";

export type Triple = readonly [number, number, number];

export interface Pose {
  position: Triple;
  /** Radians around x, y and z, applied with y outermost: pitch and roll first, then turn. */
  rotation?: Triple;
  scale?: number | Triple;
}

const euler = new Euler();
const quaternion = new Quaternion();
const position = new Vector3();
const scale = new Vector3();

/** A transform matrix for instanced meshes, written into `target`. */
export function poseMatrix(pose: Pose, target = new Matrix4()): Matrix4 {
  const [rotationX, rotationY, rotationZ] = pose.rotation ?? [0, 0, 0];
  euler.set(rotationX, rotationY, rotationZ, "YXZ");
  quaternion.setFromEuler(euler);
  position.set(...pose.position);

  if (typeof pose.scale === "number" || pose.scale === undefined)
    scale.setScalar(pose.scale ?? 1);
  else scale.set(...pose.scale);

  return target.compose(position, quaternion, scale);
}
