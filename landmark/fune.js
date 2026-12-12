import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// ============================================================
//  折り紙のボート — 作業台 workspace/fune.html で作った、真上から見ると五角形の折り紙のボート。輪郭線なし
//  createFune({ height })
//    原点=底の中心・+y が上・+z が舳先（とんがり）・-z が艫（すぼまった四角）
//    height (m) を渡すとマストのてっぺんまでをその高さに縮める（渡さなければモデル単位。高さ FUNE_HEIGHT）
//    船体（縁の五角形と小さい底の五角形を平らな面でつないだ、上の開いた器）に、細い四角柱のマストと赤い三角の旗
//    動かないので、全部を 1 つのメッシュにまとめる（色は頂点の色・面ごとに平らな陰影・両面）
//    影は落とすが受けない（両面なので、受けると自分の影が面に落ちて縞になる）
// ============================================================

// 作業台で整えた配置。パーツごとの、ボートの原点から見た 4x4 行列（列優先）と色、形（頂点 [x,y,z,...] と三角形の番号。パーツの座標）
export const FUNE_LAYOUT = {
  '船体': { color: '#ffbf66', m: [1,0,0,0, 0,1.03243,0,0, 0,0,1,0, 0,0,0,1],
            // 0..4 = 縁の五角形（y 0.6）、5..9 = 底の五角形（y 0）。舳先 → 右 → 右の艫 → 左の艫 → 左
            pos: [0,0.6,1.6, 0.85,0.6,0.35, 0.4244,0.6,-1.7751, -0.4244,0.6,-1.7751, -0.85,0.6,0.35,
                  0,0,0.992, 0.425,0,0.217, 0.3148,0,-1.2431, -0.3148,0,-1.2431, -0.425,0,0.217],
            idx: [0,5,6, 0,6,1, 1,6,7, 1,7,2, 2,7,8, 2,8,3, 3,8,9, 3,9,4, 4,9,5, 4,5,0, 5,7,6, 5,8,7, 5,9,8] },
  'マスト': { color: '#8a6a48', m: [0.67062,0,0,0, 0,1.33771,0,0, 0,0,0.69124,0, -0.37422,0.00077,0.30557,1],
            box: [0.06, 1.7, 0.06] },   // 根元が原点の四角柱（BoxGeometry を高さの半分だけ上げたもの）
  '旗':    { color: '#e53935', m: [1,0,0,0, 0,2.06303,0,0, 0,0,1.91032,0, -0.37422,1.81237,0.29517,1],
            pos: [0,0.22,0, 0,-0.22,0, 0,0,-0.6], idx: [0,1,2] },   // 柱に付く辺の真ん中が原点。-z へなびく
};

// パーツの形（作業台と同じ）
function funePartGeo({ pos, idx, box }) {
  if (box) {
    const g = new THREE.BoxGeometry(...box);
    g.translate(0, box[1] / 2, 0);
    return g;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  return g;
}

// ボートの原点から見た形（頂点の色つき・面ごとの平らな法線。position・normal・color だけにそろえる）
function funeGeometry() {
  const parts = [];
  for (const part of Object.values(FUNE_LAYOUT)) {
    const g = funePartGeo(part).toNonIndexed().applyMatrix4(new THREE.Matrix4().fromArray(part.m));
    if (g.getAttribute('uv')) g.deleteAttribute('uv');
    g.computeVertexNormals();   // 頂点が三角形ごとに分かれているので、面ごとの平らな法線になる
    const n = g.getAttribute('position').count, c = new Float32Array(n * 3), col = new THREE.Color(part.color);
    for (let i = 0; i < n; i++) col.toArray(c, i * 3);
    g.setAttribute('color', new THREE.BufferAttribute(c, 3));
    parts.push(g);
  }
  return mergeGeometries(parts);
}

// モデル単位の大きさ（高さ＝マストのてっぺんまで 約 2.27・幅 1.7・長さ 約 3.38）
export const FUNE_BOUNDS = (() => {
  const g = funeGeometry(); g.computeBoundingBox();
  const b = g.boundingBox; g.dispose();
  return { w: b.max.x - b.min.x, h: b.max.y, d: b.max.z - b.min.z, minZ: b.min.z, maxZ: b.max.z };
})();
export const FUNE_HEIGHT = FUNE_BOUNDS.h;

export function createFune({ height = null } = {}) {
  const mesh = new THREE.Mesh(funeGeometry(), new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }));
  mesh.name = '折り紙のボート'; mesh.castShadow = true; mesh.receiveShadow = false;
  const root = new THREE.Group(); root.name = 'fune';
  root.add(mesh);
  if (height) root.scale.setScalar(height / FUNE_HEIGHT);
  return root;
}

// たくさんのボートをまとめて描く（InstancedMesh 1 つ・何個でも描画 1 回）
//   set(i, matrix) で i 個目を置き（matrix はボートの原点の置き場所。height の拡大はこちらで掛ける）、置き終わったら commit()
//   毎フレーム動かしてもよい（DynamicDrawUsage。commit() で全部を囲む球を計算し直すので、画面の外なら描かない）
export function createFuneInstances(count, { height = null, castShadow = false } = {}) {
  const im = new THREE.InstancedMesh(funeGeometry(), new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), count);
  im.name = '折り紙のボート'; im.castShadow = castShadow; im.receiveShadow = false;
  im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  const k = height ? height / FUNE_HEIGHT : 1;
  const S = new THREE.Matrix4().makeScale(k, k, k), _M = new THREE.Matrix4();
  return {
    mesh: im,
    set(i, matrix) { im.setMatrixAt(i, _M.multiplyMatrices(matrix, S)); },
    commit() { im.instanceMatrix.needsUpdate = true; im.computeBoundingSphere(); },
  };
}
