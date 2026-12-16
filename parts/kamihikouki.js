import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// ============================================================
//  紙ヒコーキ（workspace/kamihikouki.html で作った、いちばん基本の先のとがった形）
//    翼 2 枚（上反角を少しつけた三角）と、真ん中で下へ折った竜骨 2 枚。全長 2.4・翼幅 1.2（モデル単位）
//    色は 3 種類（KAMIHIKOUKI_COLORS。カブトムシの鉢と同じ青・オレンジ・緑）。翼の地面側（裏）だけ白（KAMIHIKOUKI_UNDER）
//    紙は薄い板なので、三角形を表と裏の 2 枚にして、それぞれに色をつける（片面のマテリアル・頂点の色・面ごとの平らな法線）
//    原点=紙ヒコーキの真ん中（全体の箱の中心）・+y が上・+z が機首・length で全長[m]
//  createKamihikoukiInstances(colors, { length })：何機でもまとめて描く（色ごとに InstancedMesh 1 つ。描画は色の数だけ）
//    colors[i] = i 機目の色（KAMIHIKOUKI_COLORS の番号）。set(i, matrix) で置いて（matrix は原点の置き場所・大きさ 1）、commit()
// ============================================================

// 形（作業台と同じ）。翼は頂点の並びで表（反時計回りに見える側）が下を向く
//   翼：0 = 機首、1 = 翼の付け根の後ろ、2 = 翼の先の後ろ / 胴：0 = 機首、1 = 竜骨の上の後ろ、2 = 竜骨の下の後ろ
export const KAMIHIKOUKI_LAYOUT = {
  '翼・右': { pos: [0,0.3,1.2, 0,0.3,-1.2, 0.6,0.38,-1.2], idx: [0,1,2], wing: true },
  '翼・左': { pos: [0,0.3,1.2, 0,0.3,-1.2, -0.6,0.38,-1.2], idx: [0,2,1], wing: true },
  '胴・右': { pos: [0,0.3,1.2, 0,0.3,-1.2, 0.11,0,-1.2], idx: [0,2,1] },
  '胴・左': { pos: [0,0.3,1.2, 0,0.3,-1.2, -0.11,0,-1.2], idx: [0,1,2] },
};
export const KAMIHIKOUKI_COLORS = [
  { name: '青', color: '#3f63b0' },
  { name: 'オレンジ', color: '#f07d56' },
  { name: '緑', color: '#57c7b0' },
];
export const KAMIHIKOUKI_UNDER = '#ffffff';
export const KAMIHIKOUKI_LENGTH = 2.4;   // モデル単位の全長
export const KAMIHIKOUKI_GLOW = 0.25;     // 自発光（色に対する割合）

// 三角形 1 枚（3 点）を、頂点の色つき・平らな法線のジオメトリに
function tri(a, b, c, color) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([...a, ...b, ...c], 3));
  g.computeVertexNormals();
  const col = new THREE.Color(color), cs = [];
  for (let i = 0; i < 3; i++) cs.push(col.r, col.g, col.b);
  g.setAttribute('color', new THREE.Float32BufferAttribute(cs, 3));
  return g;
}
// 色ごとの形（原点を全体の箱の中心へ寄せる）
function kamihikoukiGeometry(color) {
  const gs = [];
  for (const { pos, idx, wing } of Object.values(KAMIHIKOUKI_LAYOUT)) {
    const v = i => pos.slice(idx[i] * 3, idx[i] * 3 + 3);
    gs.push(tri(v(0), v(1), v(2), wing ? KAMIHIKOUKI_UNDER : color));   // 表（翼は下を向く面）
    gs.push(tri(v(0), v(2), v(1), color));                              // 裏（翼は上を向く面）
  }
  const g = mergeGeometries(gs);
  g.computeBoundingBox();
  const c = g.boundingBox.getCenter(new THREE.Vector3());
  g.translate(-c.x, -c.y, -c.z);
  g.computeBoundingSphere();
  return g;
}

let _mat = null;
const sharedMat = () => {
  if (_mat) return _mat;
  _mat = new THREE.MeshLambertMaterial({ vertexColors: true });
  _mat.onBeforeCompile = sh => {
    sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      totalEmissiveRadiance += vColor * ${KAMIHIKOUKI_GLOW.toFixed(3)};`);
  };
  _mat.customProgramCacheKey = () => 'kamihikouki-glow-' + KAMIHIKOUKI_GLOW;
  return _mat;
};

// 何機でもまとめて描く。colors[i] = i 機目の色（KAMIHIKOUKI_COLORS の番号）、length = 全長[m]
export function createKamihikoukiInstances(colors, { length = KAMIHIKOUKI_LENGTH } = {}) {
  const group = new THREE.Group(); group.name = '紙ヒコーキ';
  const k = length / KAMIHIKOUKI_LENGTH, S = new THREE.Matrix4().makeScale(k, k, k), _M = new THREE.Matrix4();
  const slot = [], used = KAMIHIKOUKI_COLORS.map(() => 0);
  colors.forEach((c, i) => { slot[i] = used[c]++; });
  const meshes = KAMIHIKOUKI_COLORS.map(({ name, color }, ci) => {
    if (!used[ci]) return null;
    const m = new THREE.InstancedMesh(kamihikoukiGeometry(color), sharedMat(), used[ci]);
    m.name = '紙ヒコーキ（' + name + '）'; m.castShadow = true; m.receiveShadow = false; m.frustumCulled = false;
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    group.add(m);
    return m;
  });
  const set = (i, matrix) => meshes[colors[i]].setMatrixAt(slot[i], _M.multiplyMatrices(matrix, S));
  const commit = () => meshes.forEach(m => { if (m) m.instanceMatrix.needsUpdate = true; });
  return { group, set, commit, count: colors.length };
}
