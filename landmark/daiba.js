import * as THREE from 'three';
import { DAIBA_GEO } from './daiba.geo.js';

// 台場（daiba）— 海の上の人工島。workspace/daiba.html で整えた形（daiba.geo.js に焼き込み）
//   五角形の土台の後ろに円盤の土台がつながり（どちらも底が広い台形）、その上に六角柱の台。六角柱の前に筒 2 本（90 度）・左右に 6 段の階段・後ろの 2 面にアーチのへこみ（奥は黒）
//   原点 = 土台の中心の y=0、単位 1 = 1m、正面（五角形のとがった方・筒の向き）= ローカル +Z
//   土台の上の面は y≈0.24〜0.28、底は y≈-4.43、六角柱の上の面は y≈3.17。大きさは幅約 13.7m・前後約 16.8m
export const DAIBA = { TOP: 0.243, BOTTOM: -4.43 };   // TOP = 土台の上の面の低い方（五角形。円盤は 0.28）

export function createDaiba() {
  const group = new THREE.Group();
  group.name = 'daiba';
  for (const [hex, { v, i }] of Object.entries(DAIBA_GEO)) {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
    geo.setIndex(i);
    const color = parseInt(hex, 16);
    // 黒い所（筒の口・アーチの奥）は光を受けない黒。ほかは角ばった陰の Lambert
    const mat = color < 0x202020 ? new THREE.MeshBasicMaterial({ color }) : new THREE.MeshLambertMaterial({ color, flatShading: true });
    const mesh = new THREE.Mesh(geo.toNonIndexed(), mat);
    mesh.geometry.computeVertexNormals();
    mesh.name = 'daiba-' + hex;
    group.add(mesh);
  }
  return group;
}
