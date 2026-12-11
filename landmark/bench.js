import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// ============================================================
//  ベンチ — 作業台 workspace/bench.html で直方体 2 つから組んだベンチ。輪郭線なし
//  createBench({ height })
//    原点=底面の中心・+y が上・+z が正面・長い辺が x。height (m) を渡すとその高さに縮める（渡さなければモデル単位。高さ BENCH_HEIGHT）
//    台（茶の直方体 3×1×1）の上に、上の面をすぼめた薄い座面（明るい色）を左（-x）寄りに載せる
//    動かないので、全部を 1 つのメッシュにまとめる（色は頂点の色）
// ============================================================

// 作業台で整えた配置。パーツごとの、ベンチの原点から見た 4x4 行列（列優先）と色、動かした頂点（[番号, x, y, z]。パーツの座標）
//   形はどちらも BoxGeometry(3, 1, 1)
export const BENCH_LAYOUT = {
  '台':   { color: '#786b5e', m: [1,0,0,0, 0,1,0,0, 0,0,1,0, 0,0.5,0,1] },
  '座面': { color: '#f2ddd4', m: [0.69633,0,0,0, 0,0.12883,0,0, 0,0,0.98161,0, -0.41548,0.9892,0,1],
            // 上の面の 4 隅を内側へ（x ±1.5 → ±1.391、z ±0.5 → ±0.3841）
            verts: [[0,1.391,0.5,0.3841],[1,1.391,0.5,-0.3841],[4,-1.391,0.5,-0.3841],[5,-1.391,0.5,0.3841],
                    [8,-1.391,0.5,-0.3841],[9,1.391,0.5,-0.3841],[10,-1.391,0.5,0.3841],[11,1.391,0.5,0.3841],
                    [16,-1.391,0.5,0.3841],[17,1.391,0.5,0.3841],[20,1.391,0.5,-0.3841],[21,-1.391,0.5,-0.3841]] },
};

// パーツの形（作業台と同じ。頂点を動かしたものは動かした後の形）
function benchPartGeo(name) {
  const g = new THREE.BoxGeometry(3, 1, 1);
  const vs = BENCH_LAYOUT[name].verts;
  if (vs) {
    const pa = g.getAttribute('position');
    for (const [i, x, y, z] of vs) pa.setXYZ(i, x, y, z);
    g.computeVertexNormals();   // 箱は面ごとに頂点が分かれているので、面ごとの平らな法線になる
  }
  return g;
}

// ベンチの原点から見た形（頂点の色つき。position・normal・color だけにそろえる）
function benchGeometry() {
  const parts = [];
  for (const [name, { color, m }] of Object.entries(BENCH_LAYOUT)) {
    const g = benchPartGeo(name).toNonIndexed().applyMatrix4(new THREE.Matrix4().fromArray(m));
    g.deleteAttribute('uv');
    const n = g.getAttribute('position').count, c = new Float32Array(n * 3), col = new THREE.Color(color);
    for (let i = 0; i < n; i++) col.toArray(c, i * 3);
    g.setAttribute('color', new THREE.BufferAttribute(c, 3));
    parts.push(g);
  }
  return mergeGeometries(parts);
}

// モデル単位の大きさ（高さ 約 1.054・幅 3・奥行き 1）
export const BENCH_BOUNDS = (() => {
  const g = benchGeometry(); g.computeBoundingBox();
  const b = g.boundingBox; g.dispose();
  return { w: b.max.x - b.min.x, h: b.max.y, d: b.max.z - b.min.z };
})();
export const BENCH_HEIGHT = BENCH_BOUNDS.h;

export function createBench({ height = null } = {}) {
  const mesh = new THREE.Mesh(benchGeometry(), new THREE.MeshLambertMaterial({ vertexColors: true }));
  mesh.name = 'ベンチ'; mesh.castShadow = true; mesh.receiveShadow = true;
  const root = new THREE.Group(); root.name = 'bench';
  root.add(mesh);
  if (height) root.scale.setScalar(height / BENCH_HEIGHT);
  root.userData.footprint = { halfW: BENCH_BOUNDS.w / 2, halfD: BENCH_BOUNDS.d / 2 };   // 当たり判定用（root のローカル XZ の矩形。root の拡大は当たり判定の側で掛かる）
  return root;
}

// たくさんのベンチをまとめて描く（InstancedMesh 1 つ・何個でも描画 1 回）
//   set(i, matrix) で i 個目を置き（matrix はベンチの原点の置き場所。height の拡大はこちらで掛ける）、置き終わったら commit()
//   動かないので、commit() で全部を囲む球を計算し直し、画面の外なら描かない
//   当たり判定は描くものと別なので、使う側で footprint（BENCH_BOUNDS の半分）を持つ Object3D を置く
export function createBenchInstances(count, { height = null, castShadow = true } = {}) {
  const im = new THREE.InstancedMesh(benchGeometry(), new THREE.MeshLambertMaterial({ vertexColors: true }), count);
  im.name = 'ベンチ'; im.castShadow = castShadow; im.receiveShadow = false;
  const k = height ? height / BENCH_HEIGHT : 1;
  const S = new THREE.Matrix4().makeScale(k, k, k), _M = new THREE.Matrix4();
  return {
    mesh: im,
    set(i, matrix) { im.setMatrixAt(i, _M.multiplyMatrices(matrix, S)); },
    commit() { im.instanceMatrix.needsUpdate = true; im.computeBoundingSphere(); },
  };
}
