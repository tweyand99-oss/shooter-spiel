/** Einfacher 3D-Vektor ohne Three.js (THREE.Vector3 passt strukturell). */
export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export const vec3 = (x = 0, y = 0, z = 0): Vec3 => ({ x, y, z });
export const len = (v: Vec3) => Math.hypot(v.x, v.y, v.z);
export const dot = (a: Vec3, b: Vec3) => a.x * b.x + a.y * b.y + a.z * b.z;
export const normalize = (v: Vec3): Vec3 => {
  const l = len(v);
  return l > 0 ? { x: v.x / l, y: v.y / l, z: v.z / l } : { x: 0, y: 0, z: 0 };
};
