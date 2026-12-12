import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// ============================================================
//  簡素な屋根 — 作業台 workspace/yane.html で組んだ屋根。輪郭線なし
//  createYane({ boardColor })
//    原点=地面の中心・+y が上・単位は m。板は 5.5（x）× 3（z）
//    長方形の板を対角線の梁 1 本（x+ z− の角から x− z+ の角へ）で支え、梁の下に支柱 2 本と斜めの支え木 2 本
//    板は梁の上で山折りになり、梁のない 2 つの角が下がる。下がった角に金色の三角のカバーとしずくの飾り
//    板の上の面・側面は boardColor（渡さなければパステルカラーをでたらめに選ぶ）、裏面は黒
//    支柱は全長 3.5。下の 1.09 は地面に埋まる（地面から上に 2.41）
//    動かないので、全部を 1 つのメッシュにまとめる（色は頂点の色）
// ============================================================

// 作業台で整えた配置。パーツごとの、屋根の原点から見た 4x4 行列（列優先）・色・形
//   色が null の所は板の色（boardColor）
const WOOD = '#8a6440', GOLD = '#f2c14e';
export const YANE_LAYOUT = {
  '板':      { geo: 'board', color: null, m: [1,0,0,0, 0,1,0,0, 0,0,1,0, 0,2.55,0,1] },
  '梁1':     { geo: ['box', 6.06498, 0.15, 0.15], color: WOOD, m: [0.8779,0,-0.47885,0, 0,2.11085,0,0, 0.47885,0,0.8779,0, 0,2.48413,0,1] },
  '支柱2':   { geo: ['box', 0.1, 2.35, 0.1], color: WOOD, m: [0.8779,0,-0.47885,0, 0,1.48936,0,0, 0.47885,0,0.8779,0, -2.3375,0.65736,1.275,1] },
  '支柱3':   { geo: ['box', 0.1, 2.35, 0.1], color: WOOD, m: [0.8779,0,-0.47885,0, 0,1.48936,0,0, 0.47885,0,0.8779,0, 2.3375,0.65736,-1.275,1] },
  '支え木2': { geo: ['box', 0.94853, 0.1, 0.1], color: WOOD, m: [0.61154,0.70711,-0.33376,0, -0.61154,0.70711,0.33376,0, 0.47173,0,0.86535,0, -2.0433,2.23102,1.11517,1] },
  '支え木3': { geo: ['box', 0.94853, 0.1, 0.1], color: WOOD, m: [0.61154,-0.70711,-0.33376,0, 0.61154,0.70711,-0.33376,0, 0.47173,0,0.86535,0, 2.0433,2.23102,-1.11517,1] },
  '角カバー1': { geo: 'cover', color: GOLD, m: [-1.09456,0.36651,0.00661,0, 1.40556,4.16888,1.58802,0, 0.11854,0.37361,-1.08572,0, 2.63301,1.72209,1.43692,1] },
  '角カバー3': { geo: 'cover', color: GOLD, m: [1.09456,0.36651,-0.00661,0, -1.40556,4.16888,-1.58802,0, -0.11854,0.37361,1.08572,0, -2.63301,1.72209,-1.43692,1] },
  'しずく1': { geo: 'drop', color: GOLD, m: [0.99055,0,0,0, 0,1,0,0, 0,0,0.98218,0, 2.62298,1.76509,1.41925,1] },
  'しずく2': { geo: 'drop', color: GOLD, m: [0.99055,0,0,0, 0,1,0,0, 0,0,0.98218,0, -2.62298,1.76509,-1.41925,1] },
};

// 板：BoxGeometry(5.5, 0.1, 3) の梁のない 2 つの角を下げた形（[番号, x, y, z]。板の座標）
const BOARD_VERTS = [[0,2.5078,-0.5817,1.2955],[2,2.6484,-0.7377,1.4449],[4,-2.5078,-0.5817,-1.2955],[6,-2.6484,-0.7377,-1.4449],
  [8,-2.5078,-0.5817,-1.2955],[11,2.5078,-0.5817,1.2955],[13,2.6484,-0.7377,1.4449],[14,-2.6484,-0.7377,-1.4449],
  [17,2.5078,-0.5817,1.2955],[19,2.6484,-0.7377,1.4449],[21,-2.5078,-0.5817,-1.2955],[23,-2.6484,-0.7377,-1.4449]];

// 梁の向き：ローカル X から Y まわりに回した角度（rad）。屋根の rotation.y から引くと、梁がローカル X と平行になる
//   梁の行列の 1 列目（0.8779, 0, −0.47885）＝ X 軸を atan2(3, 5.5) だけ回した向き
export const YANE_BEAM_ANGLE = Math.atan2(0.47885, 0.8779);

// 支柱の地面での位置（当たり判定などに。屋根の原点から見た x, z）と太さ
export const YANE_POSTS = [[-2.3375, 1.275], [2.3375, -1.275]];
export const YANE_POST_SIZE = 0.1;
// 支柱の下の端の高さ（地面＝0 より下。支柱 2 の行列の高さ 0.65736 − 全長 3.5 の半分）
export const YANE_POST_BOTTOM = 0.65736 - 1.75;

// パステルカラーをでたらめに 1 つ選ぶ（'#rrggbb'）。作業台で塗った水色 #93d1f0（彩度 0.75・明るさ 0.76）くらいの濃さ
export function randomPastel(rand = Math.random) {
  return '#' + new THREE.Color().setHSL(rand(), 0.6 + rand() * 0.2, 0.76 + rand() * 0.06, THREE.SRGBColorSpace).getHexString();
}

// パーツの形（作業台と同じ）。色は頂点の色で入れる
function partGeo(name, boardColor) {
  const { geo, color } = YANE_LAYOUT[name];
  const col = new THREE.Color(color || boardColor);
  let g, black = null;
  if (geo === 'board') {
    g = new THREE.BoxGeometry(5.5, 0.1, 3);
    // 裏面（下向きの面）は黒
    const n = g.getAttribute('normal');
    black = i => n.getY(i) < -0.5;
    const pa = g.getAttribute('position');
    // 折れ目を梁の上にする：上下の面の四角を、梁が通る対角線（x と z の符号が逆の角どうし）で三角に分ける
    //   BoxGeometry は四角 a,b,c,d を (a,b,d),(b,c,d) に分ける（折れ目は b–d）。b が梁の線上になければ (a,b,c),(a,c,d) に分け直す
    const idx = g.index.array;
    for (const gi of [2, 3]) {
      const st = g.groups[gi].start, [a, b, d, , c] = idx.slice(st, st + 6);
      if (pa.getX(b) * pa.getZ(b) > 0) idx.set([a, b, c, a, c, d], st);
    }
    for (const [i, x, y, z] of BOARD_VERTS) pa.setXYZ(i, x, y, z);
  } else if (geo === 'cover') {
    // 直角二等辺三角形の板：原点=直角の所の下。x と z の向きに 0.35 の辺、上へ 0.02 の厚み
    const sh = new THREE.Shape([new THREE.Vector2(0, 0), new THREE.Vector2(0.35, 0), new THREE.Vector2(0, 0.35)]);
    g = new THREE.ExtrudeGeometry(sh, { depth: 0.02, bevelEnabled: false });
    g.rotateX(Math.PI / 2); g.translate(0, 0.02, 0);
  } else if (geo === 'drop') {
    // ローポリのしずく（六角の回転体）：原点=とがった先（上）
    g = new THREE.LatheGeometry([[0,-0.36],[0.07,-0.34],[0.1,-0.27],[0.09,-0.19],[0.05,-0.1],[0,0]].map(([r, y]) => new THREE.Vector2(r, y)), 6);
  } else {
    g = new THREE.BoxGeometry(geo[1], geo[2], geo[3]);
  }
  const cnt = g.getAttribute('position').count, c = new Float32Array(cnt * 3);
  for (let i = 0; i < cnt; i++) (black && black(i) ? new THREE.Color(0, 0, 0) : col).toArray(c, i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  // 面ごとの平らな法線（ローポリの見た目）。position・normal・color だけにそろえる
  if (g.index) g = g.toNonIndexed();
  for (const k of Object.keys(g.attributes)) if (!['position', 'color'].includes(k)) g.deleteAttribute(k);
  g.computeVertexNormals();
  return g;
}

// 屋根の原点から見た形（頂点の色つき）
function yaneGeometry(boardColor) {
  const parts = Object.entries(YANE_LAYOUT).map(([name, { m }]) =>
    partGeo(name, boardColor).applyMatrix4(new THREE.Matrix4().fromArray(m)));
  return mergeGeometries(parts);
}

export function createYane({ boardColor = null } = {}) {
  const color = boardColor || randomPastel();
  const mesh = new THREE.Mesh(yaneGeometry(color), new THREE.MeshLambertMaterial({ vertexColors: true }));
  mesh.name = '屋根'; mesh.castShadow = true; mesh.receiveShadow = true;
  const root = new THREE.Group(); root.name = 'yane';
  root.userData.boardColor = color;
  root.add(mesh);
  return root;
}
