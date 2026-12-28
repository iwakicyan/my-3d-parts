import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { KAMIHIKOUKI_COLORS } from '../parts/kamihikouki.js';

// ============================================================
//  スポーン地点（北極点）の建物 — 作業台 workspace/hokkyoku.html でスケッチ（documents/sketch の 6 角形の台の建物）から組んだもの
//  createHokkyoku()
//    原点=地面の中心・+y が上・+z が正面（輪の U の字が開いている側）・x=0 が左右の鏡の面。モデル単位（全長 13・高さ約 5.8）
//    地面の帯（輪）の内側に 6 角形の台が前後に 2 つ。前の台（HOKKYOKU_SPAWN）がスポーン地点。
//    左右の壁の上を梁がなぞり、奥の壁のあいだに真ん中の箱と煙突、左右の壁を 6 角柱（窓）が貫く
//    輪と梁の上のライトは、紙ヒコーキと同じ 3 色（KAMIHIKOUKI_COLORS）の光が輪の前の真ん中から左右に分かれて流れ、梁をのぼる
//    煙突から押しつぶしたローポリの球（煙）が出て、大きくなりながら右後ろへ流れてのぼり、薄くなって消える
//    真ん中の箱の裏の面（-z）に、埋め込んだコインと「100」の表記（どちらも光る）、その下に投入口（BACK_SIGN）
//  動き：userData.update(seconds) を毎フレーム呼ぶ（光の流れと煙。seconds は経過時間[秒]）
//  ライト・煙は輪・梁・煙突の子（userData.outline=true。作業台の一覧に出さない）
//  userData.height（モデル単位の高さ。煙は入れない）・userData.spawn（前の 6 角形の台の中心。原点から見た Vector3）
//  userData.back（裏の投入口の当たりと位置）・userData.setSmokeColorful(on)（煙を緑・青・オレンジにする）
// ============================================================

// 作業台で整えた配置。パーツごとの、建物の原点から見た 4x4 行列（列優先）と色。形は kind ごとに下の hokkyokuPartGeo で作る
export const HOKKYOKU_LAYOUT = [
  { name: '輪',         kind: 'ring',    color: '#e8e8ec', m: [0.74249,0,0,0, 0,1.17753,0,0, 0,0,1,0, 0,-0.1288,0,1] },
  { name: '6角形の台',  kind: 'pad',     color: '#f8f8f8', m: [1,0,0,0, 0,2.23462,0,0, 0,0,1,0, 0,-0.86658,2.45,1] },
  { name: '6角形の台',  kind: 'pad',     color: '#f8f8f8', m: [1,0,0,0, 0,2.23462,0,0, 0,0,1,0, 0,-0.86658,-2.12079,1] },
  { name: '横の壁',     kind: 'wall',    color: '#d7e2f9', m: [0.82405,0,0,0, 0,0.8046,0,0, 0,0,1,0, -2.52446,-0.02593,0,1] },
  { name: '梁',         kind: 'beam',    color: '#eeeef2', m: [0.74249,0,0,0, 0,0.8046,0,0, 0,0,1,0, -2.52446,-0.02593,0,1] },
  { name: '横の壁',     kind: 'wall',    color: '#d7e2f9', m: [0.82405,0,0,0, 0,0.8046,0,0, 0,0,1,0, 2.52446,-0.02593,0,1] },
  { name: '梁',         kind: 'beam',    color: '#eeeef2', m: [0.74249,0,0,0, 0,0.8046,0,0, 0,0,1,0, 2.52446,-0.02593,0,1] },
  { name: '6角形の窓',  kind: 'window',  color: '#f4f6f8', m: [0.82752,0,0,0, 0,1,0,0, 0,0,1,0, 0,3.3,-3.28997,1] },
  { name: '真ん中の箱', kind: 'box',     color: '#d7e2f9', m: [0.77061,0,0,0, 0,2.16083,0,0, 0,0,1,0, 0,0.82894,-3.28997,1] },
  { name: '煙突',       kind: 'chimney', color: '#d7e2f9', m: [1.06853,0,0,0, 0,0.8046,0,0, 0,0,1,0, 0,4.01374,-3.27815,1] },
];
export const HOKKYOKU_SPAWN = new THREE.Vector3(0, 0, 2.45);   // 前の 6 角形の台の中心（スポーン地点）

// ── 形の寸法（パーツの座標。配置の行列で伸び縮みする前）
const RING_H = 0.35;
const RING_OUTER = [[-2.4,6],[2.4,6],[4,4.4],[4,-5],[0,-7],[-4,-5],[-4,4.4]];
const RING_INNER = [[-1.6,4.8],[1.6,4.8],[2.8,3.6],[2.8,-4.4],[0,-5.8],[-2.8,-4.4],[-2.8,3.6]];
const PAD_R = 2.3, PAD_H = 0.5;
const WALL_X = 3.4, WALL_T = 1.2;
const FOOT_Z = 1.5, TOP_FRONT_Z = -2, BACK_Z = -5, TOP_Y = 6;
const BEAM_T = 0.5, BEAM_W = 1.45;
const WIN_R = 1.25;
const BOX_W = 2 * WALL_X - WALL_T, BOX_H = 5.7 - 3.4, BOX_D = 2 * WIN_R;
const CHIMNEY_R = 0.45, CHIMNEY_H = 2.2;

// ── 光の流れ（輪と梁のライト）
//   タイルごとに「輪の前の真ん中からの道のり ÷ FLOW_STEP」（aK）を持たせ、シェーダーで時間と合わせて色と明るさを決める
//   光の頭が進み、後ろに尾を引いて消える。次の光は FLOW_GAP あとから次の色で来る（青→オレンジ→緑→青…）
const FLOW_STEP = 0.75;   // 道のりの 1 単位（だいたいタイル 1 枚分）
const FLOW_SPEED = 4;     // 光の頭が 1 秒に進む単位の数
const FLOW_GAP = 4;       // 光と光のあいだ（単位の数）
const FLOW_GLOW = 1.3;    // 光の頭の明るさ（色に対する自発光の割合）
const FLOW_BASE = 0.08;   // 光っていないときの明るさ
const FLOW_TILE_COLOR = 0xdde2ea;

// ── 煙（煙突の子。煙突の原点から見た寸法）
const SMOKE_EVERY = 9;      // 煙が出る間隔[秒]
const SMOKE_LIFE = 18;      // 1 つが出てから消えるまで[秒]
const SMOKE_RISE = 16;      // 消えるまでにのぼる高さ（出たときから同じ速さでのぼる）
const SMOKE_DRIFT = 14;     // 消えるまでに横へ流れる量（はじめはほぼ真上で、のぼるほど横へ寝る）
const SMOKE_DIR = new THREE.Vector3(1, 0, -1).normalize();   // 流れる向き：右後ろ（正面から見て右＝+x・後ろ＝-z）
const SMOKE_R0 = 0.35, SMOKE_R1 = 6.5;   // 出たときと消えるときの半径
const SMOKE_SQUASH = 0.6;   // 上下のつぶし具合（1 でつぶさない）
const SMOKE_SPIN = 0.12;    // y 軸まわりに回るいちばん速い速さ[rad/秒]
const SMOKE_COLOR = 0xffffff;

// ── 裏の面のコイン・100・投入口（建物の原点から見た寸法。裏の面は z = BACK_FACE_Z、外向きは -z）
//   裏から見ると左が +x。左からコイン・1・0・0 と並べ、投入口は下の真ん中
const BACK_FACE_Z = -3.28997 - BOX_D / 2;
const BACK_SIGN = {
  y: 1.92,                                  // コインと数字の真ん中の高さ
  coin: { x: 0.9, r: 0.34, t: 0.16, out: 0.04, color: '#e3a04c', ring: '#c07a2c' },   // out：面から出る量（残りは埋まる）
  digitH: 0.58, digitT: 0.035, stroke: 0.085, color: '#a9bcc6',
  one: 0.14, zeros: [-0.45, -1.14],          // 数字の真ん中の x
  glow: 0.8,                                 // コインと数字の自発光の強さ（色に対する割合）
  slot: { x: -0.07, y: 1.06, w: 1.08, h: 0.135 },
};
const BACK_REACH_OUT = 2;   // 近づいたかを測る点の、裏の面からの距離（モデル単位）

// 数字の形（x,y 平面、真ん中が原点）を裏の面から少しだけ出す。押し出しは +z へ伸びるので -z へ向けなおす
function signDigitGeo(shape) {
  const g = new THREE.ExtrudeGeometry(shape, { depth: BACK_SIGN.digitT, bevelEnabled: false, curveSegments: 10 });
  g.rotateY(Math.PI);   // 裏から見て正しい向き（+x が左）に
  return g;
}
function zeroShape() {
  const ry = BACK_SIGN.digitH / 2, rx = ry * 0.92, s = BACK_SIGN.stroke;
  const sh = new THREE.Shape(); sh.absellipse(0, 0, rx, ry, 0, Math.PI * 2, false);
  const hole = new THREE.Path(); hole.absellipse(0, 0, rx - s, ry - s, 0, Math.PI * 2, true);
  sh.holes.push(hole);
  return sh;
}
function oneShape() {
  const h = BACK_SIGN.digitH / 2, s = BACK_SIGN.stroke / 2, f = 0.12;   // f：上の旗の長さ（裏から見て左＝押し出し前の -x 側、rotateY で +x になる）
  return new THREE.Shape([
    new THREE.Vector2(-s, -h), new THREE.Vector2(s, -h), new THREE.Vector2(s, h),
    new THREE.Vector2(-s - f * 0.2, h), new THREE.Vector2(-s - f, h - f * 0.7), new THREE.Vector2(-s - f, h - f * 0.7 - BACK_SIGN.stroke * 0.8),
    new THREE.Vector2(-s, h - BACK_SIGN.stroke * 1.4),
  ]);
}
function createBackSign() {
  const B = BACK_SIGN, z = BACK_FACE_Z, g = new THREE.Group(); g.name = '裏のコインと投入口';
  // コイン：円柱を面に埋め、少しだけ出す。表に一回り小さい輪の彫り
  const c = B.coin;
  const coinGeo = new THREE.CylinderGeometry(c.r, c.r, c.t, 20); coinGeo.rotateX(Math.PI / 2);
  const coin = new THREE.Mesh(coinGeo, new THREE.MeshLambertMaterial({ color: c.color, emissive: c.color, emissiveIntensity: B.glow }));
  coin.name = 'コイン'; coin.position.set(c.x, B.y, z - c.out + c.t / 2);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(c.r * 0.68, c.r * 0.07, 4, 20), new THREE.MeshLambertMaterial({ color: c.ring, emissive: c.ring, emissiveIntensity: B.glow }));
  ring.name = 'コインの輪'; ring.position.set(c.x, B.y, z - c.out); ring.scale.z = 0.4;
  g.add(coin, ring);
  // 100
  const dMat = new THREE.MeshLambertMaterial({ color: B.color, emissive: B.color, emissiveIntensity: B.glow });
  const one = new THREE.Mesh(signDigitGeo(oneShape()), dMat);
  one.name = '1'; one.position.set(B.one, B.y, z); g.add(one);
  const zGeo = signDigitGeo(zeroShape());
  for (const x of B.zeros) { const m = new THREE.Mesh(zGeo, dMat); m.name = '0'; m.position.set(x, B.y, z); g.add(m); }
  // 投入口：真っ黒の細長い口（光を受けない）
  const sl = B.slot;
  const slot = new THREE.Mesh(new THREE.BoxGeometry(sl.w, sl.h, 0.02), new THREE.MeshBasicMaterial({ color: 0x000000 }));
  slot.name = '投入口'; slot.position.set(sl.x, sl.y, z - 0.004);
  g.add(slot);
  // 近づいたときに点滅する光（ドアの光る輪郭と同じ作り：userData.glow = { group, halo, edges }。main.js の setDoorGlow で点ける）
  //   口よりひと回り大きい薄い板を口の裏（壁のすぐ外）に置くので、口のまわりだけ光って見える
  const GLOW = 0xBFF4FF, pad = 0.07;
  const halo = new THREE.Mesh(new THREE.BoxGeometry(sl.w + pad * 2, sl.h + pad * 2, 0.008),
    new THREE.MeshBasicMaterial({ color: GLOW, transparent: true, opacity: 0.6, blending: THREE.AdditiveBlending, depthWrite: false }));
  halo.position.z = 0.0045;   // 口（厚み 0.02）の表より奥・壁の面より外
  const edges = new THREE.LineSegments(new THREE.EdgesGeometry(slot.geometry), new THREE.LineBasicMaterial({ color: GLOW, transparent: true }));
  const glow = new THREE.Group(); glow.name = '投入口の光'; glow.userData.outline = true; glow.visible = false;
  glow.add(halo, edges); slot.add(glow);
  slot.userData.glow = { group: glow, halo, edges };
  // コインを入れるときの投入口の位置と向き（ローカル +z が外向きの法線。coinDrop.js の slot）
  const anchor = new THREE.Object3D(); anchor.name = '投入口の前'; anchor.position.set(sl.x, sl.y, z); anchor.rotation.y = Math.PI;
  g.add(anchor);
  g.userData.slotMesh = slot; g.userData.slotAnchor = anchor;
  return g;
}

// 上から見た形（x,z）を y 方向に h だけ押し出す（底が y=0）
function extrudeXZ(outer, holes, h) {
  const sh = new THREE.Shape(outer.map(([x, z]) => new THREE.Vector2(x, -z)));
  (holes || []).forEach(hl => sh.holes.push(new THREE.Path(hl.map(([x, z]) => new THREE.Vector2(x, -z)))));
  const g = new THREE.ExtrudeGeometry(sh, { depth: h, bevelEnabled: false });
  g.rotateX(-Math.PI / 2);
  return g;
}
// 横から見た形（z,y）を x 方向に t の厚みで押し出す（x の真ん中が 0）
function extrudeZY(pts, t) {
  const g = new THREE.ExtrudeGeometry(new THREE.Shape(pts.map(([z, y]) => new THREE.Vector2(z, y))), { depth: t, bevelEnabled: false });
  g.rotateY(-Math.PI / 2);
  g.translate(t / 2, 0, 0);
  return g;
}

// 梁：壁のてっぺんの斜めと水平の所をなぞる帯
const SLOPE_D = new THREE.Vector2(TOP_FRONT_Z - FOOT_Z, TOP_Y).normalize();   // 斜めの向き（z,y）
const SLOPE_N = new THREE.Vector2(SLOPE_D.y, -SLOPE_D.x);                     // 斜めの外向きの法線（前・上）
function beamProfile() {
  const o0 = new THREE.Vector2(FOOT_Z, 0).addScaledVector(SLOPE_N, BEAM_T);
  const footZ = o0.x - SLOPE_D.x * (o0.y / SLOPE_D.y);
  const cornerZ = o0.x + SLOPE_D.x * ((TOP_Y + BEAM_T - o0.y) / SLOPE_D.y);
  return [[FOOT_Z,0],[footZ,0],[cornerZ,TOP_Y+BEAM_T],[BACK_Z,TOP_Y+BEAM_T],[BACK_Z,TOP_Y],[TOP_FRONT_Z,TOP_Y]];
}

function hokkyokuPartGeo(kind) {
  switch (kind) {
    case 'ring': return extrudeXZ(RING_OUTER, [RING_INNER], RING_H);
    case 'pad': { const g = new THREE.CylinderGeometry(PAD_R, PAD_R, PAD_H, 6); g.translate(0, PAD_H / 2, 0); return g; }
    case 'wall': return extrudeZY([[FOOT_Z,0],[BACK_Z,0],[BACK_Z,TOP_Y],[TOP_FRONT_Z,TOP_Y]], WALL_T);
    case 'beam': return extrudeZY(beamProfile(), BEAM_W);
    case 'window': { const g = new THREE.CylinderGeometry(WIN_R, WIN_R, 2 * (WALL_X + WALL_T / 2 + 0.07), 6); g.rotateZ(Math.PI / 2); return g; }
    case 'box': return new THREE.BoxGeometry(BOX_W, BOX_H, BOX_D);
    case 'chimney': { const g = new THREE.CylinderGeometry(CHIMNEY_R, CHIMNEY_R, CHIMNEY_H, 10); g.translate(0, CHIMNEY_H / 2, 0); return g; }
  }
}

// ライト 1 枚（中心 p・面の向き n・並ぶ向き d）。道のり k を頂点に持たせる
function tileGeo(p, n, d, k, s = 0.42) {
  const g = new THREE.BoxGeometry(s, 0.06, s);
  const N = n.clone().normalize(), D = d.clone().normalize(), X = new THREE.Vector3().crossVectors(N, D).normalize();
  g.applyMatrix4(new THREE.Matrix4().makeBasis(X, N, D).setPosition(p));
  g.setAttribute('aK', new THREE.Float32BufferAttribute(new Array(g.attributes.position.count).fill(k), 1));
  return g;
}

// 輪の真ん中の線（右半分）：前の真ん中 → 右前の角 → 右の帯 → 後ろ。左は鏡写しで同じ道のり
const RING_MID = RING_OUTER.map((o, i) => new THREE.Vector3((o[0] + RING_INNER[i][0]) / 2, RING_H + 0.03, (o[1] + RING_INNER[i][1]) / 2));
const RING_PATH = [new THREE.Vector3(0, RING_MID[0].y, RING_MID[0].z), RING_MID[1], RING_MID[2], RING_MID[3], RING_MID[4]];
function ringArc(p) {
  const q = new THREE.Vector3(Math.abs(p.x), RING_PATH[0].y, p.z), seg = new THREE.Line3(), c = new THREE.Vector3();
  let best = Infinity, arc = 0, cum = 0;
  for (let i = 0; i < RING_PATH.length - 1; i++) {
    seg.set(RING_PATH[i], RING_PATH[i + 1]);
    const t = seg.closestPointToPointParameter(q, true); seg.at(t, c);
    const dd = c.distanceTo(q); if (dd < best) { best = dd; arc = cum + t * seg.distance(); }
    cum += seg.distance();
  }
  return arc;
}
// 輪の上のライト（壁の下に入る所は出さない）。戻り値の last は輪のいちばん先のタイルの道のり（梁はここから続ける）
function ringTilesGeo() {
  const gs = []; let last = 0;
  for (let i = 0; i < RING_MID.length; i++) {
    const a = RING_MID[i], b = RING_MID[(i + 1) % RING_MID.length], n = Math.max(1, Math.round(a.distanceTo(b) / 0.75));
    const d = b.clone().sub(a);
    for (let k = 0; k < n; k++) {
      const p = a.clone().lerp(b, (k + 0.5) / n);
      if (p.z < 2.1) continue;
      const pk = ringArc(p) / FLOW_STEP; last = Math.max(last, pk);
      gs.push(tileGeo(p, new THREE.Vector3(0, 1, 0), d, pk));
    }
  }
  return { geo: mergeGeometries(gs), last };
}
// 梁の上のライト：斜めの所に並べる。道のりは輪のいちばん先のタイルの続き（タイルの間隔ずつ進める）
function beamTilesGeo(startK) {
  const gs = [];
  const n = new THREE.Vector3(0, SLOPE_N.y, SLOPE_N.x), d = new THREE.Vector3(0, SLOPE_D.y, SLOPE_D.x);
  const a = new THREE.Vector3(0, 0, FOOT_Z).addScaledVector(n, BEAM_T + 0.03);
  const L = TOP_Y / SLOPE_D.y, N = Math.round(L / 0.7);
  for (let k = 1; k < N; k++) gs.push(tileGeo(a.clone().addScaledVector(d, (k + 0.5) * L / N), n, d, startK + k * (L / N) / FLOW_STEP));
  return mergeGeometries(gs);
}

// 光の流れのマテリアル（輪と梁のライトで 1 つ）。uTime を進めると流れる
function flowMaterial() {
  const uniforms = { uTime: { value: 0 }, uColors: { value: KAMIHIKOUKI_COLORS.map(({ color }) => new THREE.Color(color)) } };
  const mat = new THREE.MeshLambertMaterial({ color: FLOW_TILE_COLOR });
  mat.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, uniforms);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aK;\nvarying float vK;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvK=aK;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uTime; uniform vec3 uColors[3]; varying float vK;')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
{ float ph=(uTime*${FLOW_SPEED.toFixed(3)}-vK)/${FLOW_GAP.toFixed(3)};
  float f=fract(ph);
  int ci=int(mod(floor(ph),3.0));
  vec3 c=ci==0?uColors[0]:(ci==1?uColors[1]:uColors[2]);
  float g=pow(1.0-f,2.5);
  diffuseColor.rgb=mix(diffuseColor.rgb,c,g);
  totalEmissiveRadiance+=c*(${FLOW_BASE.toFixed(3)}+${FLOW_GLOW.toFixed(3)}*g); }`);
  };
  mat.customProgramCacheKey = () => 'hokkyoku-flow';
  return { mat, uniforms };
}

// 煙：SMOKE_EVERY 秒ごとに 1 つ出す。使い回す球を parent（煙突）の子にして、update(seconds) で動かす
//   setColorful(true) で、煙を 1 つずつ緑・青・オレンジ（紙ヒコーキの 3 色）の順に色を付け、少し光らせる
const SMOKE_COLORFUL = [2, 0, 1].map(i => new THREE.Color(KAMIHIKOUKI_COLORS[i].color));   // 緑・青・オレンジ
const SMOKE_COLORFUL_GLOW = 0.5;   // 色付きの煙の自発光（色に対する割合）
function createSmoke(parent) {
  const top = CHIMNEY_H;   // 煙突の口の高さ（煙突の原点から）
  const sg = new THREE.IcosahedronGeometry(1, 0);
  const N = Math.ceil(SMOKE_LIFE / SMOKE_EVERY);
  const puffs = [];
  for (let i = 0; i < N; i++) {
    const m = new THREE.Mesh(sg, new THREE.MeshLambertMaterial({ color: SMOKE_COLOR, flatShading: true, transparent: true, depthWrite: false }));
    m.name = '煙'; m.userData.outline = true; m.userData.born = -1; m.renderOrder = 1; m.visible = false;
    parent.add(m); puffs.push(m);
  }
  const smooth = x => x * x * (3 - 2 * x);
  let colorful = false;
  const paint = (m, n) => {
    if (!colorful) { m.material.color.set(SMOKE_COLOR); m.material.emissive.setRGB(0, 0, 0); return; }
    const c = SMOKE_COLORFUL[((n % 3) + 3) % 3];
    m.material.color.copy(c); m.material.emissive.copy(c).multiplyScalar(SMOKE_COLORFUL_GLOW);
  };
  const update = T => {
    const last = Math.floor(T / SMOKE_EVERY);   // いちばん新しい煙の番号
    for (let n = last; n > last - N; n--) {
      const m = puffs[((n % N) + N) % N], t = (T - n * SMOKE_EVERY) / SMOKE_LIFE;   // t：出てから消えるまで 0→1
      if (n < 0 || t >= 1) { m.visible = false; continue; }
      if (m.userData.born !== n) {   // 出なおすたびに向きと回る速さを変える（回すのは y 軸まわりだけ。x・z で回すとつぶす向きが傾く）
        m.userData.born = n;
        m.userData.rot0 = Math.random() * Math.PI * 2;
        m.userData.spin = (Math.random() * 2 - 1) * SMOKE_SPIN;
        paint(m, n);
      }
      const r = SMOKE_R0 + (SMOKE_R1 - SMOKE_R0) * Math.sqrt(t), h = SMOKE_DRIFT * Math.pow(t, 1.5);
      m.visible = true;
      m.rotation.set(0, m.userData.rot0 + m.userData.spin * t * SMOKE_LIFE, 0);
      m.scale.set(r, r * SMOKE_SQUASH, r);
      m.position.set(SMOKE_DIR.x * h, top + SMOKE_R0 * SMOKE_SQUASH + SMOKE_RISE * t, SMOKE_DIR.z * h);
      m.material.opacity = Math.min(1, t / 0.08) * (1 - smooth(Math.max(0, (t - 0.45) / 0.55)));
    }
  };
  const setColorful = on => { colorful = on; for (const m of puffs) if (m.userData.born >= 0) paint(m, m.userData.born); };   // 出ている煙もすぐ塗りなおす
  return { update, setColorful };
}

export function createHokkyoku() {
  const root = new THREE.Group(); root.name = 'スポーン地点';
  const { mat: flowMat, uniforms: flowU } = flowMaterial();
  const ringTiles = ringTilesGeo();
  const beamTiles = beamTilesGeo(ringTiles.last);
  let smoke = { update: () => {}, setColorful: () => {} };
  let boxMesh = null;
  for (const { name, kind, color, m } of HOKKYOKU_LAYOUT) {
    const mat = new THREE.MeshLambertMaterial({ color, flatShading: kind === 'window' });
    const mesh = new THREE.Mesh(hokkyokuPartGeo(kind), mat);
    mesh.name = name; mesh.castShadow = true; mesh.receiveShadow = true;
    new THREE.Matrix4().fromArray(m).decompose(mesh.position, mesh.quaternion, mesh.scale);
    const tiles = kind === 'ring' ? ringTiles.geo : kind === 'beam' ? beamTiles : null;
    if (tiles) { const t = new THREE.Mesh(tiles, flowMat); t.name = 'ライト'; t.userData.outline = true; mesh.add(t); }
    if (kind === 'chimney') smoke = createSmoke(mesh);
    if (kind === 'box') boxMesh = mesh;
    root.add(mesh);
  }
  const sign = createBackSign();
  root.add(sign);
  root.updateMatrixWorld(true);
  const box = new THREE.Box3();
  root.traverse(o => { if (o.isMesh && o.name !== '煙') box.expandByObject(o); });
  root.userData.height = box.max.y;
  root.userData.spawn = HOKKYOKU_SPAWN.clone();
  root.userData.update = seconds => { flowU.uTime.value = seconds; smoke.update(seconds); };
  root.userData.setSmokeColorful = smoke.setColorful;
  // 裏の投入口：sign（コイン・100・投入口。コインを入れる当たり）、slotMesh（点滅する口）、slotAnchor（コインが出る位置と向き）、
  //   box（真ん中の箱。タップの当たり）、backPoint（近づいたか測る点。裏の面から BACK_REACH_OUT 外。原点から見た Vector3）
  root.userData.back = {
    sign, slotMesh: sign.userData.slotMesh, slotAnchor: sign.userData.slotAnchor, box: boxMesh,
    backPoint: new THREE.Vector3(0, 0, BACK_FACE_Z - BACK_REACH_OUT),
  };
  return root;
}
