import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Reflector } from 'three/addons/objects/Reflector.js';

// ============================================================
//  クローゼット（手描きスケッチから） — 作業台 workspace/closet.html と同じ形。輪郭線なし
//  createCloset({ height, colors, reflect, mirrorSize })
//    原点=床に着く面の真ん中・+y が上・+z が正面。height (m) を渡すとその高さに縮める（渡さなければモデル単位。高さ CLOSET.height）
//    左右の扉は外側の縁を軸に手前へ開く。中は光を受けない真っ黒で空っぽ。引き出しは動かない
//    右の扉は鏡。画面に入っているあいだ、まわりをもう 1 回描いて映す（Reflector）ので重い
//      reflect: false で映さない水色の板だけにする。あとから切り替えるときは userData.mirror.visible
//      mirrorSize は映す絵の大きさ [横, 縦]（px）
//    userData.toggle() で開け閉め（閉じている扉があれば全部開け、全部開いていれば閉める）。toggle('left')／toggle('right') で片方だけ
//    userData.setOpen(左, 右) で開き具合（0〜1）をすぐ決める
//    userData.update(dt) を毎フレーム呼ぶと、扉が 0.9 秒かけて動く（dt は秒）
//    影は落とすだけで受けない
// ============================================================

export const CLOSET_COLOR = { wood: '#c8b28f', crown: '#c8b28f', carve: '#b7a180', handle: '#5f5b58', knob: '#d7a55f', mirror: '#a4bbc1' };
export const CLOSET_REFLECT = 0.9;     // 鏡に映るものの濃さ（0=水色だけ / 1=ふつうの鏡）
const DOOR_ANGLE = THREE.MathUtils.degToRad(110), DOOR_TIME = 0.9;

// 寸法（モデル単位。スケッチの 100px = 1）
const W = 6.2, H = 9.9, D = 3, T = 0.2;                 // 本体の幅・高さ・奥行・板の厚み
const FR = D / 2, FT = 0.25;                            // 前枠の表の z・厚み
const OX = 2.85, DY0 = 1.65, DY1 = 9.75, ARC = 0.23;    // 扉の口：半分の幅・下・上（真ん中）・両端で下がる量
const RY0 = 0.23, RY1 = 1.4;                            // 引き出しの口
const GAP = 0.05, DT = 0.18, DF = FR + 0.08;            // すきま・扉の厚み・扉の表の z
const CW = 3.15, CF = DF + 0.02;                        // 上の飾りの半分の幅・表の z
export const CLOSET = { width: CW * 2, height: 10.6514, depth: D };

const V = (x, y) => new THREE.Vector2(x, y);
const rect = (x0, x1, y0, y1) => [V(x0, y0), V(x1, y0), V(x1, y1), V(x0, y1)];
const box = (x0, x1, y0, y1, z0, z1) => new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0).translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
const slab = (shape, z0, z1) => new THREE.ExtrudeGeometry(shape, { depth: z1 - z0, bevelEnabled: false, curveSegments: 1 }).translate(0, 0, z0);
// 上の辺がゆるい弓形の輪郭（扉の口・扉・鏡で共通）。inset は口の縁から内側へ
function arch(x0, x1, inset) {
  const p = [V(x0, DY0 + inset), V(x1, DY0 + inset)], n = 14;
  for (let i = 0; i <= n; i++) { const x = x1 + (x0 - x1) * i / n; p.push(V(x, DY1 - ARC * (x / OX) ** 2 - inset)); }
  return p;
}
// 彫りの模様（スケッチの線を px でなぞったもの。左の分。右は鏡写し）
const CARVE = [
  [[638, 284], [650, 275], [668, 274], [672, 265], [685, 259], [699, 266], [710, 254], [728, 247], [743, 250], [725, 265], [708, 281]],
  [[638, 284], [670, 286], [700, 286]],
  [[712, 282], [760, 283], [785, 284], [808, 281], [824, 272], [828, 258], [820, 247], [803, 245], [790, 251], [792, 260], [803, 261], [810, 254]],
  [[735, 281], [745, 270], [765, 262], [792, 259]],
];
const carving = s => CARVE.flatMap(l => {
  const pts = l.map(([px, py]) => new THREE.Vector3(s * (842 - px) / 100, (1290 - py) / 100, CF + 0.015));
  return [
    new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, false, 'centripetal'), l.length * 5, 0.036, 6),
    ...[pts[0], pts[pts.length - 1]].map(p => new THREE.SphereGeometry(0.036, 6, 4).translate(p.x, p.y, p.z)),
  ];
});

// [形, 色] の並びを、頂点の色の 1 つのジオメトリにまとめる
function paint(list) {
  const col = new THREE.Color();
  return mergeGeometries(list.map(([geo, color]) => {
    const g = geo.index ? geo.toNonIndexed() : geo;
    g.deleteAttribute('uv');
    const n = g.getAttribute('position').count, c = new Float32Array(n * 3);
    col.set(color);
    for (let i = 0; i < n; i++) col.toArray(c, i * 3);
    g.setAttribute('color', new THREE.BufferAttribute(c, 3));
    return g;
  }));
}

function bodyGeometry(C) {
  const front = new THREE.Shape(rect(-W / 2, W / 2, 0, H));
  front.holes.push(new THREE.Path(arch(-OX, OX, 0)), new THREE.Path(rect(-OX, OX, RY0, RY1)));
  const ky = (RY0 + RY1) / 2;
  // 上の飾り：波形の前板と、奥へ低くなる横板
  const wave = new THREE.SplineCurve([[-3.15, 10.45], [-2.98, 10.46], [-2.74, 10.28], [-2.42, 10.27], [-1.97, 10.4], [-1.42, 10.52], [-0.97, 10.62], [-0.57, 10.65], [-0.22, 10.58], [0, 10.42]].map(q => V(...q))).getPoints(30);
  const top = wave.concat(wave.slice(0, -1).reverse().map(p => V(-p.x, p.y)));
  const crown = new THREE.Shape([V(CW, H), ...top.reverse(), V(-CW, H)]);
  const side = x => new THREE.ExtrudeGeometry(new THREE.Shape([V(D / 2, H), V(-(CF - 0.3), H), V(-(CF - 0.3), 10.45), V(D / 2, 10.18)]), { depth: 0.2, bevelEnabled: false }).rotateY(Math.PI / 2).translate(x, 0, 0);
  return paint([
    [slab(front, FR - FT, FR), C.wood],
    [box(-W / 2, -W / 2 + T, 0, H, -D / 2, FR - FT), C.wood],
    [box(W / 2 - T, W / 2, 0, H, -D / 2, FR - FT), C.wood],
    [box(-W / 2 + T, W / 2 - T, 0, H, -D / 2, -D / 2 + T), C.wood],
    [box(-W / 2 + T, W / 2 - T, H - 0.12, H, -D / 2 + T, FR - FT), C.wood],
    [box(-W / 2 + T, W / 2 - T, 0, T, -D / 2 + T, FR - FT), C.wood],
    [box(-OX, OX, RY0, RY1, FR - FT, FR - 0.06), '#000000'],     // 引き出しのまわりのすきま
    [box(-OX + GAP, OX - GAP, RY0 + GAP, RY1 - GAP, FR - 0.05, DF), C.wood],
    [new THREE.CylinderGeometry(0.1, 0.13, 0.16, 12).rotateX(Math.PI / 2).translate(0, ky, DF + 0.06), C.knob],
    [new THREE.SphereGeometry(0.25, 16, 10).scale(1, 1, 0.7).translate(0, ky, DF + 0.24), C.knob],
    [slab(crown, CF - 0.3, CF), C.crown],
    [side(-CW), C.crown], [side(CW - 0.2), C.crown],
    ...carving(-1).map(g => [g, C.carve]), ...carving(1).map(g => [g, C.carve]),
  ]);
}

// 鏡の面：映ったものに水色を重ねる
function mirrorSurface(geo, color, [w, h]) {
  const shader = {
    name: 'ClosetMirror',
    uniforms: { color: { value: null }, tDiffuse: { value: null }, textureMatrix: { value: null },
      tint: { value: new THREE.Color(color) }, reflectK: { value: CLOSET_REFLECT } },
    vertexShader: `
      uniform mat4 textureMatrix; varying vec4 vUv4;
      #include <common>
      #include <logdepthbuf_pars_vertex>
      void main(){
        vUv4=textureMatrix*vec4(position,1.0); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);
        #include <logdepthbuf_vertex>
      }`,
    fragmentShader: `
      uniform vec3 tint; uniform float reflectK; uniform sampler2D tDiffuse; varying vec4 vUv4;
      #include <common>
      #include <logdepthbuf_pars_fragment>
      void main(){
        #include <logdepthbuf_fragment>
        gl_FragColor=vec4(mix(tint,texture2DProj(tDiffuse,vUv4).rgb,reflectK),1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  };
  const m = new Reflector(geo, { textureWidth: w, textureHeight: h, clipBias: 0.003, shader });
  m.name = '鏡の映り込み';
  return m;
}

export function createCloset({ height = null, colors = {}, reflect = true, mirrorSize = [1024, 2048] } = {}) {
  const C = { ...CLOSET_COLOR, ...colors };
  const root = new THREE.Group(); root.name = 'closet';
  const wood = new THREE.MeshLambertMaterial({ vertexColors: true });
  const add = (parent, name, geo, mat, shadow) => {
    const m = new THREE.Mesh(geo, mat); m.name = name;
    m.castShadow = shadow; m.receiveShadow = false;
    parent.add(m); return m;
  };
  add(root, '本体', bodyGeometry(C), wood, true);
  // 中：裏の面だけ描く真っ黒の箱（手前は開いて見える）。扉のすきまも黒い線になる
  add(root, '中', slab(new THREE.Shape(arch(-OX + 0.01, OX - 0.01, 0.01)), -D / 2 + T + 0.02, FR - 0.01),
    new THREE.MeshBasicMaterial({ color: 0x000000, side: THREE.BackSide }), false);

  // 扉：蝶番のグループの原点が外側の縁（s：左 -1・右 1）
  const door = (name, s) => {
    const hinge = new THREE.Group(); hinge.name = name;
    const p = [s * (OX - 0.02), (DY0 + DY1) / 2, DF];
    hinge.position.set(...p); root.add(hinge);
    const x0 = s < 0 ? -OX + GAP : 0.03, x1 = s < 0 ? -0.03 : OX - GAP;
    const grip = s < 0 ? box(-1.09, -0.24, 4.79, 5.78, DF, DF + 0.2) : box(0.23, 0.61, 4.75, 5.82, DF, DF + 0.2);
    add(hinge, name + '板', paint([[slab(new THREE.Shape(arch(x0, x1, GAP)), DF - DT, DF), C.wood], [grip, C.handle]]).translate(-p[0], -p[1], -p[2]), wood, true);
    return { hinge, x0, x1, p, s, open: 0, target: 0 };
  };
  const left = door('左の扉', -1), right = door('右の扉', 1), doors = [left, right];

  // 鏡：水色の板と、その少し手前の映り込み。映り込みは面の +z を向きとして使うので、z=0 の平らな形を position で置く
  const mg = new THREE.ShapeGeometry(new THREE.Shape(arch(right.x0 + 0.05, right.x1 - 0.05, GAP + 0.05))).translate(-right.p[0], -right.p[1], 0);
  const plate = add(right.hinge, '鏡', mg, new THREE.MeshLambertMaterial({ color: C.mirror }), false);
  plate.position.z = 0.01;
  let surface = null;
  if (reflect) { surface = mirrorSurface(mg, C.mirror, mirrorSize); surface.position.z = 0.01; plate.add(surface); }

  const pose = d => { d.hinge.rotation.y = d.s * DOOR_ANGLE * d.open * d.open * (3 - 2 * d.open); };
  const U = root.userData;
  U.mirror = surface;                                   // 映り込みの面（reflect: false なら null）
  U.doors = { left: left.hinge, right: right.hinge };   // クリックの当たりを見る用
  U.setOpen = (l, r = l) => { [l, r].forEach((v, i) => { doors[i].open = doors[i].target = THREE.MathUtils.clamp(v, 0, 1); pose(doors[i]); }); };
  U.toggle = side => {
    const ds = side === 'left' ? [left] : side === 'right' ? [right] : doors;
    const t = ds.every(d => d.target === 1) ? 0 : 1;
    ds.forEach(d => { d.target = t; });
  };
  U.update = dt => {
    for (const d of doors) {
      if (d.open === d.target) continue;
      const v = dt / DOOR_TIME;
      d.open = d.target > d.open ? Math.min(d.target, d.open + v) : Math.max(d.target, d.open - v);
      pose(d);
    }
  };
  U.dispose = () => {
    const mats = new Set();
    root.traverse(o => { if (o.isMesh) { o.geometry.dispose(); if (o !== surface) mats.add(o.material); } });
    mats.forEach(m => m.dispose());
    if (surface) surface.dispose();                     // 映す絵とそのマテリアル
  };
  U.footprint = { halfW: CW, halfD: CF };               // 当たり判定用（root のローカル XZ の矩形。閉じた扉まで）
  const k = height ? height / CLOSET.height : 1;
  root.scale.setScalar(k);
  U.height = CLOSET.height * k;
  return root;
}
