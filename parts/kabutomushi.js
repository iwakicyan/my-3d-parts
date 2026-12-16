import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// ============================================================
//  折り紙のカブトムシ（workspace/kabuto.html で組み、workspace/kabutomushi.html で色違いを作ったもの）
//    体（鉢・前後の折り返し・前の三角・鍬形 2 枚・目の球 2 つ）と、三角錐の脚 6 本
//    作業台で確定した配置（KABUTOMUSHI_LAYOUT。パーツごとの形・位置・回転・拡大縮小）を焼き込む。輪郭線なし
//    色は 3 種類（KABUTOMUSHI_COLORS。青・オレンジ・緑）。自発光は色の KABUTOMUSHI_GLOW（1 割）
//    原点=いちばん下の真ん中・+z が正面（鍬形の向き）・height で全体の高さ[m]（モデル単位の高さ KABUTOMUSHI_HEIGHT）
//  動き（createKabutomushiPoser）：作業台の 🐾 歩くと同じ
//    交互三脚歩行：右1・左2・右3 と 左1・右2・左3 が半周期ずれて、脚の真ん中を通る縦の軸まわりに前後へ振り、前へ出すときだけ持ち上げる
//  createKabutomushiSwarm：何匹でもまとめて描く（体は色ごとに InstancedMesh 1 つ、脚は全員の 6 本で InstancedMesh 1 つ。描画は色の数 + 1 回）
//    脚の形は 6 本とも同じ（三角錐を作業台の拡大縮小で伸ばしたもの）なので、回転と位置だけ変えて 1 つの InstancedMesh で描き、色はインスタンスの色
// ============================================================

// 形（パーツの座標）：pos / idx = 頂点と三角形、cone = 三角錐（ConeGeometry の半径・高さ・3）、sphere = ローポリの球（SphereGeometry）
const SHAPES = {
  // 0 = てっぺん、1..4 = 口（左・前・右・後ろ）
  '鉢': { pos: [0,1.6,0, -1.2,0,0, 0,0,0.6, 1.2,0,0, 0,0,-0.6], idx: [0,1,2, 0,2,3, 0,3,4, 0,4,1] },
  '前の折り返し': { pos: [-1.25,0,0, 0,0,0.63, 1.25,0,0, 0.9,0.45,0, 0,0.65,0.38, -0.9,0.45,0], idx: [0,1,4, 0,4,5, 1,2,3, 1,3,4] },
  '後ろの折り返し': { pos: [1.25,0,0, 0,0,-0.63, -1.25,0,0, -0.9,0.45,0, 0,0.65,-0.38, 0.9,0.45,0], idx: [0,1,4, 0,4,5, 1,2,3, 1,3,4] },
  '前の三角': { pos: [0,0.6,0.44, 0.4,0.6,0.2, 0,1.3,0.2, -0.4,0.6,0.2], idx: [0,1,2, 0,2,3] },
  '鍬形・右': { pos: [0.03,0.68,0.36, 0.03,1.2,0.16, 1.1,1.38,0.2], idx: [0,2,1] },
  '鍬形・左': { pos: [-0.03,0.68,0.36, -0.03,1.2,0.16, -1.1,1.38,0.2], idx: [0,1,2] },
  '球': { sphere: [0.2, 6, 4] },
  '三角錐': { cone: [0.2, 0.4, 3] },
};
const shapeOf = key => SHAPES[key] || SHAPES[key.replace(/・.*$/, '')];

// 作業台で確定した配置（カブトムシの原点（作業台の原点）から見た位置 p・回転 q（クォータニオン）・拡大縮小 s）
//   鍬形・右／鍬形・左は兜のときの名前のまま（作業台で入れ替えて、鍬形・右は x マイナス側にある）
export const KABUTOMUSHI_LAYOUT = [
  { key: '鉢', p: [0,0.11285,0.00177], q: [0,0,0,1], s: [0.65632,0.70516,1.55795] },
  { key: '前の折り返し', p: [0,0.07104,0.0799], q: [0,0,0,1], s: [0.72067,0.78143,1.92528] },
  { key: '後ろの折り返し', p: [0,0.07104,0.0799], q: [0,0,0,1], s: [0.72067,0.78143,1.86507] },
  { key: '前の三角', p: [0,0.06817,-0.00834], q: [0.03761,0,0,0.99929], s: [0.92765,0.63259,2.07774] },
  { key: '鍬形・右', p: [-0.48189,-0.49935,0.90007], q: [-0.24448,0.1984,-0.26835,0.91041], s: [0.51892,1.46088,0.96951] },
  { key: '鍬形・左', p: [0.48189,-0.49935,0.90007], q: [-0.23432,-0.18989,0.25721,0.91808], s: [0.51402,1.44453,0.96136] },
  { key: '球・右', p: [0.19173,0.26654,0.88833], q: [-0.00418,-0.17485,0.00074,0.98459], s: [0.33902,0.3003,0.4251] },
  { key: '球・左', p: [-0.19173,0.26654,0.88833], q: [-0.00418,0.17485,-0.00074,0.98459], s: [0.33902,0.3003,0.4251] },
  { key: '三角錐・右1', p: [0.44289,0.10156,0.77415], q: [0,0.98915,0,-0.1469], s: [0.3846,0.49462,1.78736] },
  { key: '三角錐・右2', p: [0.73581,0.10156,0.23743], q: [0,-0.83506,0,0.55016], s: [0.3846,0.49462,1.78736] },
  { key: '三角錐・右3', p: [0.39285,0.10156,-0.68392], q: [0,-0.20278,0,0.97922], s: [0.3846,0.49462,1.78736] },
  { key: '三角錐・左1', p: [-0.44289,0.10156,0.77415], q: [0,0.98915,0,0.1469], s: [0.3846,0.49462,1.78736] },
  { key: '三角錐・左2', p: [-0.73581,0.10156,0.23743], q: [0,0.83506,0,0.55016], s: [0.3846,0.49462,1.78736] },
  { key: '三角錐・左3', p: [-0.39285,0.10156,-0.68392], q: [0,0.20278,0,0.97922], s: [0.3846,0.49462,1.78736] },
];
const isLeg = key => key.startsWith('三角錐');
const LEG_SCALE = KABUTOMUSHI_LAYOUT.find(p => isLeg(p.key)).s;   // 脚の拡大縮小（6 本とも同じ）

// 色（workspace/kabutomushi.html の カブトムシ1・2・3）。脚はどれも 1 色
const BASE_COLORS = { '前の折り返し': '#ddedee', '後ろの折り返し': '#ddedee', '前の三角': '#ffffff', '球・右': '#363d4e', '球・左': '#363d4e' };
export const KABUTOMUSHI_COLORS = [
  { name: '青', ...BASE_COLORS, '鉢': '#3f63b0', '鍬形・右': '#363d4e', '鍬形・左': '#363d4e', '脚': '#3f63b0' },
  { name: 'オレンジ', ...BASE_COLORS, '鉢': '#f07d56', '前の折り返し': '#eedddd', '鍬形・右': '#ffdf6b', '鍬形・左': '#ffdf6b', '脚': '#f07d56' },
  { name: '緑', ...BASE_COLORS, '鉢': '#57c7b0', '鍬形・右': '#5388c1', '鍬形・左': '#5388c1', '脚': '#57c7b0' },
];

// 歩き方（作業台の 🐾 歩くと同じ）
export const KABUTOMUSHI_WALK = {
  PERIOD: 1.2,     // 1 歩（両方の組が 1 回ずつ振る）の時間[秒]
  YAW: 0.35,       // 脚を前後に振る角度[rad]
  LIFT: 0.08,      // 前へ振るときに持ち上げる高さ（モデル単位）
  REACH: 0.36,     // 脚の真ん中から先までの長さ（進む速さの見積もり用・モデル単位）
  EASE: 0.5,       // 歩き出し・止まりにかける時間[秒]
};
const GAIT_A = ['三角錐・右1', '三角錐・左2', '三角錐・右3'];

const _q = new THREE.Quaternion(), _v = new THREE.Vector3(), _s = new THREE.Vector3();
const layoutMatrix = (p, withScale = true) =>
  new THREE.Matrix4().compose(_v.fromArray(p.p), _q.fromArray(p.q), withScale ? _s.fromArray(p.s) : _s.set(1, 1, 1));

function shapeGeo(key) {
  const sh = shapeOf(key);
  if (sh.cone) return new THREE.ConeGeometry(...sh.cone);
  if (sh.sphere) return new THREE.SphereGeometry(...sh.sphere);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(sh.pos, 3));
  g.setIndex(sh.idx);
  return g;
}
// 面ごとの平らな法線・頂点の色をつけて、position・normal・color だけにそろえる
function finish(g, color) {
  g = g.index ? g.toNonIndexed() : g;
  for (const k of Object.keys(g.attributes)) if (k !== 'position') g.deleteAttribute(k);
  g.computeVertexNormals();
  const n = g.attributes.position.count, c = new Float32Array(n * 3), col = new THREE.Color(color);
  for (let i = 0; i < n; i++) col.toArray(c, i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  return g;
}
// 体（脚のほか）を色ごとに 1 つのジオメトリに（カブトムシの原点の座標）
const BODY_GEOS = KABUTOMUSHI_COLORS.map(colors => mergeGeometries(KABUTOMUSHI_LAYOUT.filter(p => !isLeg(p.key))
  .map(p => finish(shapeGeo(p.key).applyMatrix4(layoutMatrix(p)), colors[p.key]))));
// 脚 1 本（拡大縮小だけ焼き込む。回転・位置はインスタンスの行列で。色は白でインスタンスの色を掛ける）
const LEG_GEO = finish(shapeGeo('三角錐').scale(...LEG_SCALE), '#ffffff');
const LEGS = KABUTOMUSHI_LAYOUT.filter(p => isLeg(p.key)).map(p => ({
  key: p.key, pivot: new THREE.Vector3().fromArray(p.p), rot: layoutMatrix(p, false).setPosition(0, 0, 0),
  side: p.p[0] >= 0 ? 1 : -1, phase: GAIT_A.includes(p.key) ? 0 : Math.PI,
}));

// 作業台の原点から見た全体の箱（原点を下の真ん中へ寄せる・高さを合わせる用）
const _box = new THREE.Box3();
BODY_GEOS[0].computeBoundingBox(); _box.union(BODY_GEOS[0].boundingBox);
{
  const g = LEG_GEO.clone();
  LEGS.forEach(l => { const b = g.clone().applyMatrix4(new THREE.Matrix4().copy(l.rot).setPosition(l.pivot)); b.computeBoundingBox(); _box.union(b.boundingBox); b.dispose(); });
  g.dispose();
}
export const KABUTOMUSHI_HEIGHT = _box.max.y - _box.min.y;
const OFFSET = new THREE.Vector3(-(_box.min.x + _box.max.x) / 2, -_box.min.y, -(_box.min.z + _box.max.z) / 2);
// 作業台の原点の座標 → カブトムシの原点（いちばん下の真ん中）の座標で height[m] の大きさ
const placeMatrix = height => new THREE.Matrix4().makeScale(height / KABUTOMUSHI_HEIGHT, height / KABUTOMUSHI_HEIGHT, height / KABUTOMUSHI_HEIGHT)
  .multiply(new THREE.Matrix4().makeTranslation(OFFSET.x, OFFSET.y, OFFSET.z));

// 自発光（色に対する割合）。頂点の色 × インスタンスの色に合わせて光らせる（カニと同じやり方）
export const KABUTOMUSHI_GLOW = 0.1;
let _mat = null;
const sharedMat = () => {
  if (_mat) return _mat;
  _mat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  _mat.onBeforeCompile = sh => {
    sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      totalEmissiveRadiance += vColor * ${KABUTOMUSHI_GLOW.toFixed(3)};`);
  };
  _mat.customProgramCacheKey = () => 'kabutomushi-glow-' + KABUTOMUSHI_GLOW;
  return _mat;
};

// 姿勢：update(dt, { walk }) で動きを進め（歩き出し・止まりは EASE 秒でなめらかに）、legs に脚 6 本の行列（作業台の原点の座標）を入れる
//   返り値は前（+z）へ進む速さ（モデル単位/秒）
export function createKabutomushiPoser(M = KABUTOMUSHI_WALK) {
  const legs = LEGS.map(() => new THREE.Matrix4());
  const _R = new THREE.Matrix4();
  let w = 0, ph = Math.random() * Math.PI * 2;
  const smooth = t => t * t * (3 - 2 * t);
  function update(dt, { walk = false } = {}) {
    w = walk ? Math.min(1, w + dt / M.EASE) : Math.max(0, w - dt / M.EASE);
    if (w > 0) ph += dt * 2 * Math.PI / M.PERIOD;
    const k = smooth(w);
    LEGS.forEach((l, i) => {
      const th = ph + l.phase;
      // 右（x+）の脚は -y 回転で先が前（+z）へ。前へ振っている間（cos > 0）だけ持ち上げる
      _R.makeRotationY(-l.side * M.YAW * k * Math.sin(th));
      legs[i].makeTranslation(l.pivot.x, l.pivot.y + M.LIFT * k * Math.max(0, Math.cos(th)), l.pivot.z).multiply(_R).multiply(l.rot);
    });
    return M.REACH * M.YAW * 4 / M.PERIOD * k;
  }
  update(0);
  return { update, legs };
}

// 何匹でもまとめて描く。colors[i] = i 匹目の色（KABUTOMUSHI_COLORS の番号）
//   set(i, matrix, poser) で 1 匹ずつ置いて（matrix はカブトムシの原点＝いちばん下の真ん中・+z が前・大きさ 1）、commit()
//   speedOf(v) で poser.update の返り値（モデル単位/秒）を m/s にする
export function createKabutomushiSwarm(colors, { height = KABUTOMUSHI_HEIGHT } = {}) {
  const count = colors.length;
  const group = new THREE.Group(); group.name = 'カブトムシの群れ';
  const place = placeMatrix(height), scale = height / KABUTOMUSHI_HEIGHT;
  const white = new THREE.Color(1, 1, 1);
  // 体：色ごとに InstancedMesh。i 匹目が何番目に入るか
  const slot = [], bodies = KABUTOMUSHI_COLORS.map((_, ci) => {
    const n = colors.filter(c => c === ci).length;
    if (!n) return null;
    const m = new THREE.InstancedMesh(BODY_GEOS[ci], sharedMat(), n);
    m.name = 'カブトムシの体（' + KABUTOMUSHI_COLORS[ci].name + '）'; m.castShadow = true; m.receiveShadow = true; m.frustumCulled = false;
    for (let j = 0; j < n; j++) m.setColorAt(j, white);   // 脚と同じシェーダーにする（インスタンスの色あり）
    group.add(m);
    return m;
  });
  const used = KABUTOMUSHI_COLORS.map(() => 0);
  colors.forEach((c, i) => { slot[i] = used[c]++; });
  // 脚：全員の 6 本で 1 つ。色はインスタンスの色
  const legs = new THREE.InstancedMesh(LEG_GEO, sharedMat(), count * LEGS.length);
  legs.name = 'カブトムシの脚'; legs.castShadow = true; legs.receiveShadow = true; legs.frustumCulled = false;
  const legColor = new THREE.Color();
  colors.forEach((c, i) => { legColor.set(KABUTOMUSHI_COLORS[c]['脚']); for (let k = 0; k < LEGS.length; k++) legs.setColorAt(i * LEGS.length + k, legColor); });
  group.add(legs);

  const base = new THREE.Matrix4(), out = new THREE.Matrix4();
  const set = (i, matrix, poser) => {
    base.multiplyMatrices(matrix, place);
    bodies[colors[i]].setMatrixAt(slot[i], base);
    for (let k = 0; k < LEGS.length; k++) legs.setMatrixAt(i * LEGS.length + k, out.multiplyMatrices(base, poser.legs[k]));
  };
  const commit = () => { bodies.forEach(m => { if (m) m.instanceMatrix.needsUpdate = true; }); legs.instanceMatrix.needsUpdate = true; };
  return { group, set, commit, count, speedOf: v => v * scale };
}
