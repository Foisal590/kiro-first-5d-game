import * as THREE from 'three';

// three.js draws shadows of plain, instanced and skinned meshes with one shared depth material. Each
// time the shadow pass switches between those kinds it re-derives the program (parameters plus a cache
// key string) for every draw, which costs CPU time and garbage each frame. Separate depth materials
// per kind keep each program stable.
export const DEPTH_INSTANCED = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
export const DEPTH_SKINNED = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
