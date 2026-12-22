import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// ============================================================
//  家具と小物（ローポリ） — モデルルーム landmark/showroom.js 用
//  createKagu(type, options)  … type は KAGU のキー。1 点 = 頂点の色の 1 メッシュ（面ごとに平らな陰影・輪郭線なし）
//    単位は m。原点=床に着く面の真ん中・+z が正面（座る人の向く方・扉や引き出しの側）
//    壁に掛けるもの（mount:'wall'）は原点=壁に着く面の真ん中、天井から下げるもの（mount:'ceil'）は原点=天井の位置
//    光る所（電球・画面）は子のメッシュ（userData.outline=true。作業台の一覧に出さず、本体と一緒に動く）
//    影は落とすだけで受けない
//  マテリアルは全部で 2 つ（kaguMaterial・kaguGlowMaterial）を使い回す
// ============================================================

export const kaguMaterial = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
export const kaguGlowMaterial = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide });

export function kaguRandom(seed) {
  let a = (seed * 2654435761) >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const UP = new THREE.Vector3(0, 1, 0);
const _c = new THREE.Color();

// 基本の形を色つきで足していき、最後に 1 つのジオメトリへまとめる
class Kit {
  constructor() { this.body = []; this.light = []; this.loose = []; this.lit = false; this.messy = false; }
  add(geo, color) {
    const g = geo.index ? geo.toNonIndexed() : geo;
    g.deleteAttribute('uv');
    g.computeVertexNormals();   // 頂点を分けてあるので面ごとに平らになる
    const n = g.attributes.position.count, col = new Float32Array(n * 3);
    _c.set(color);
    for (let i = 0; i < n; i++) { col[i * 3] = _c.r; col[i * 3 + 1] = _c.g; col[i * 3 + 2] = _c.b; }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    (this.lit ? this.light : this.messy ? this.loose : this.body).push(g);
    return this;
  }
  // 回転 r=[x,y,z]（ラジアン）は形の中心まわり。傾けて（x,z）から向きを変える（y）
  place(geo, color, x, y, z, r) {
    if (r) { if (r[0]) geo.rotateX(r[0]); if (r[2]) geo.rotateZ(r[2]); if (r[1]) geo.rotateY(r[1]); }
    geo.translate(x, y, z);
    return this.add(geo, color);
  }
  // 直方体・円柱・円錐は y が底の高さ、球は y が中心の高さ
  b(w, h, d, x, y, z, color, r) { return this.place(new THREE.BoxGeometry(w, h, d), color, x, y + h / 2, z, r); }
  c(rt, rb, h, x, y, z, color, seg = 8, r) { return this.place(new THREE.CylinderGeometry(rt, rb, h, seg), color, x, y + h / 2, z, r); }
  s(rad, x, y, z, color, sc = [1, 1, 1], detail = 0, r) {
    return this.place(new THREE.IcosahedronGeometry(rad, detail).scale(...sc), color, x, y, z, r);
  }
  // 2 点を結ぶ棒
  t(a, b, rad, color, seg = 5) {
    const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), d = B.clone().sub(A);
    const g = new THREE.CylinderGeometry(rad, rad, d.length(), seg);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, d.normalize()));
    const m = A.add(B).multiplyScalar(0.5);
    g.translate(m.x, m.y, m.z);
    return this.add(g, color);
  }
  // 輪（xy 面。r で寝かせる）
  ring(R, tube, x, y, z, color, r, seg = 10) { return this.place(new THREE.TorusGeometry(R, tube, 4, seg), color, x, y, z, r); }
  // 多角形の板（点を順に渡す）
  p(pts, color) {
    const v = [];
    for (let i = 1; i < pts.length - 1; i++) v.push(...pts[0], ...pts[i], ...pts[i + 1]);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
    return this.add(g, color);
  }
  legs(w, d, h, t, color, y = 0) {
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) this.b(t, h, t, sx * (w - t) / 2, y, sz * (d - t) / 2, color);
    return this;
  }
  glow(fn) { this.lit = true; fn(); this.lit = false; return this; }
  // 片づけると隠れる分（干した服・出しっぱなしのくつなど）。本体の子のメッシュになり userData.mess が付く
  mess(fn) { this.messy = true; fn(); this.messy = false; return this; }
}

const BOOK = ['#b5483a', '#2f5d7c', '#e0b04a', '#4f7a5b', '#ede4d3', '#7a4a6b', '#d9825b', '#31394d'];
const CLOTH = ['#5b7fa6', '#d98b7b', '#e9e4da', '#3d4557', '#c7b26a', '#7fa08a'];
const WOOD = '#b98a5e', PALE = '#dcc3a0', DARK = '#5a4032', WHITE = '#f4f2ec', STEEL = '#9aa3ab', BLACK = '#2b2d33';
const pick = (r, a) => a[Math.floor(r() * a.length)];

// 棚の 1 段に物を並べる
function fillRow(k, r, x0, x1, y, z, d, hMax, kind) {
  let x = x0;
  while (x < x1 - 0.05) {
    if (kind === 'books' || r() < 0.55) {
      const n = 3 + Math.floor(r() * 6);
      for (let i = 0; i < n; i++) {
        const w = 0.025 + r() * 0.035, h = hMax * (0.62 + r() * 0.33);
        if (x + w > x1) return;
        k.b(w * 0.94, h, d * (0.6 + r() * 0.2), x + w / 2, y, z, pick(r, BOOK));
        x += w;
      }
      x += r() * (kind === 'books' ? 0.05 : 0.12);
    } else {
      const w = 0.12 + r() * 0.12;
      if (x + w > x1) return;
      const h = Math.min(hMax * 0.8, 0.1 + r() * 0.14), cx = x + w / 2, col = pick(r, BOOK), t = r();
      if (t < 0.4) k.b(w * 0.9, h, d * 0.7, cx, y, z, col);
      else if (t < 0.75) k.c(w * 0.22, w * 0.4, h, cx, y, z, col, 6);
      else k.s(w * 0.42, cx, y + w * 0.4, z, col);
      x += w + 0.03;
    }
  }
}
const heap = (k, r, n, R, colors, y = 0) => {
  for (let i = 0; i < n; i++) {
    const a = r() * 6.28, q = r() * R * 0.6, s = R * (0.45 + r() * 0.35);
    k.s(s, Math.cos(a) * q, y + s * 0.28 + i * 0.012, Math.sin(a) * q, colors[i % colors.length], [1, 0.32, 0.75], 0, [r() * 0.4, r() * 6, r() * 0.4]);
  }
};
const garment = (k, x, y, z, color, long) => {   // 吊るした服（厚みは x）
  k.b(0.035, long ? 0.75 : 0.5, 0.34, x, y - (long ? 0.8 : 0.55), z, color);
  k.b(0.03, 0.26, 0.5, x, y - 0.34, z, color);
};

export const KAGU = {
  // ── 寝る
  bed: { n: 'ベッド', f(k, { w = 1, l = 2, h = 0.28, c = WOOD, sheet = WHITE, cover = '#8aa0b5', pillow = '#ffffff', n = 1, head = 0.45, messy = false }) {
    if (h > 0.1) { k.legs(w, l, h - 0.1, 0.07, c); k.b(w, 0.1, l, 0, h - 0.1, 0, c); }
    if (head) k.b(w, h + head, 0.05, 0, 0, -l / 2 + 0.025, c);
    k.b(w - 0.04, 0.18, l - 0.08, 0, h, 0.02, sheet);
    const y = h + 0.18;
    for (let i = 0; i < n; i++) k.b(w / n * 0.72, 0.1, 0.34, (i - (n - 1) / 2) * w / n, y, -l / 2 + 0.29, pillow, [0.12, messy ? 0.3 : 0, 0]);
    if (!messy) { k.b(w, 0.05, l * 0.62, 0, y, l * 0.17, cover); k.b(w + 0.005, 0.055, 0.2, 0, y + 0.005, -l * 0.1, sheet); }
    else {   // 起きたままの掛け布団
      k.b(w * 0.8, 0.07, l * 0.4, w * 0.06, y, l * 0.24, cover, [0, 0.12, 0]);
      k.s(w * 0.4, -w * 0.08, y + 0.09, 0.02, cover, [1, 0.4, 0.7], 0, [0, 0.4, 0]);
      k.s(w * 0.3, w * 0.16, y + 0.09, l * 0.2, cover, [1, 0.42, 1.1], 0, [0, 1, 0]);
    }
  } },
  bunk: { n: '二段ベッド', f(k, { w = 0.95, l = 2, h = 1.65, c = PALE, covers = ['#6d9bc3', '#e58f7b'], ladder = 1 }) {   // ladder：はしごを付ける側（1 で +x、-1 で -x）
    k.legs(w, l, h, 0.07, c);
    [0.25, 1.1].forEach((y, i) => {
      k.b(w, 0.1, l, 0, y, 0, c); k.b(w - 0.1, 0.12, l - 0.1, 0, y + 0.1, 0, WHITE);
      k.b(w - 0.09, 0.05, l * 0.6, 0, y + 0.22, l * 0.15, covers[i]);
      k.b(w * 0.65, 0.08, 0.3, 0, y + 0.22, -l / 2 + 0.28, '#ffffff');
    });
    for (const s of [-1, 1]) k.b(0.03, 0.08, l, s * (w / 2 - 0.02), 1.5, 0, c);
    for (let i = 0; i < 4; i++) k.b(0.03, 0.04, 0.4, ladder * (w / 2 + 0.02), 0.35 + i * 0.3, l / 2 - 0.3, WOOD);   // はしご
    for (const s of [-1, 1]) k.b(0.03, 1.5, 0.04, ladder * (w / 2 + 0.02), 0, l / 2 - 0.3 + s * 0.2, WOOD);
  } },
  charpai: { n: 'チャールパーイー', f(k, { w = 0.95, l = 1.85, c = DARK, net = '#e6d3a8', cover = '#d6553f' }) {
    k.legs(w, l, 0.45, 0.07, c);
    for (const s of [-1, 1]) { k.b(0.05, 0.06, l, s * (w / 2 - 0.035), 0.36, 0, c); k.b(w, 0.06, 0.05, 0, 0.36, s * (l / 2 - 0.035), c); }
    k.b(w - 0.1, 0.02, l - 0.1, 0, 0.39, 0, net);
    k.b(w - 0.12, 0.05, l * 0.5, 0, 0.41, l * 0.18, cover); k.b(w - 0.12, 0.052, 0.08, 0, 0.41, l * 0.36, '#f0b43c');
    k.c(0.1, 0.1, w * 0.7, 0, 0.41 + 0.1 - w * 0.35, -l / 2 + 0.25, '#f0b43c', 7, [0, 0, Math.PI / 2]);
  } },
  crib: { n: 'ベビーベッド', f(k, { w = 1.15, d = 0.62, c = WHITE, cover = '#f3c969' }) {
    k.legs(w, d, 0.95, 0.05, c);
    k.b(w - 0.06, 0.06, d - 0.06, 0, 0.35, 0, c); k.b(w - 0.1, 0.1, d - 0.1, 0, 0.41, 0, '#ffffff'); k.b(w * 0.5, 0.04, d - 0.12, w * 0.18, 0.51, 0, cover);
    for (const s of [-1, 1]) {
      k.b(w, 0.04, 0.03, 0, 0.9, s * (d / 2 - 0.025), c); k.b(0.03, 0.04, d, s * (w / 2 - 0.025), 0.9, 0, c);
      for (let i = 1; i < 9; i++) k.b(0.02, 0.52, 0.02, -w / 2 + i * w / 9, 0.38, s * (d / 2 - 0.025), c);
    }
  } },
  futon: { n: 'たたんだ布団', f(k, { w = 0.95, d = 0.65, cs = ['#ffffff', '#8fb0cf', '#f0c9b8', '#ffffff'] }) {
    cs.forEach((c, i) => k.b(w - (i % 2) * 0.05, 0.11, d - (i % 2) * 0.04, (i % 2) * 0.02, i * 0.115, 0, c));
    k.b(w * 0.5, 0.1, d * 0.5, -0.1, cs.length * 0.115, 0, '#f6f1e4', [0, 0.2, 0]);
  } },

  // ── 座る
  sofa: { n: 'ソファ', f(k, { w = 1.9, d = 0.85, c = '#8c9aa3', seats = 2, cush = [], leg = DARK, throwC }) {
    k.legs(w - 0.1, d - 0.1, 0.12, 0.05, leg);
    k.b(w, 0.2, d, 0, 0.12, 0, c); k.b(w, 0.62, 0.2, 0, 0.14, -d / 2 + 0.1, c);
    for (const s of [-1, 1]) k.b(0.14, 0.44, d, s * (w / 2 - 0.07), 0.13, 0, c);
    const iw = w - 0.28, sc = '#' + _c.set(c).lerp(new THREE.Color('#ffffff'), 0.12).getHexString();
    for (let i = 0; i < seats; i++) {
      const x = -iw / 2 + (i + 0.5) * iw / seats;
      k.b(iw / seats - 0.015, 0.13, d - 0.22, x, 0.32, 0.1, sc); k.b(iw / seats - 0.03, 0.34, 0.12, x, 0.44, -d / 2 + 0.26, sc, [-0.15, 0, 0]);
    }
    cush.forEach((q, i) => k.b(0.36, 0.36, 0.1, -iw / 2 + 0.2 + i * (iw - 0.4) / Math.max(1, cush.length - 1), 0.46, -d / 2 + 0.4, q, [-0.3, 0, i % 2 ? 0.15 : -0.1]));
    if (throwC) { k.b(0.4, 0.03, d - 0.2, iw * 0.28, 0.45, 0.11, throwC); k.b(0.4, 0.3, 0.02, iw * 0.28, 0.16, d / 2 + 0.012, throwC); }
  } },
  lowseat: { n: '低いソファ', f(k, { w = 2.4, d = 0.72, base = WOOD, c = '#a83f39', trim = '#e3b455', cush = ['#e3b455', '#a83f39', '#2f6f73'] }) {
    k.b(w, 0.16, d, 0, 0, 0, base); k.b(w, 0.2, d - 0.02, 0, 0.16, 0, c); k.b(w + 0.002, 0.04, d - 0.01, 0, 0.24, 0, trim);
    const n = Math.max(2, Math.round(w / 0.55));
    for (let i = 0; i < n; i++) k.b(w / n - 0.03, 0.36, 0.14, -w / 2 + (i + 0.5) * w / n, 0.36, -d / 2 + 0.11, cush[i % cush.length], [-0.12, 0, 0]);
  } },
  chair: { n: 'いす', f(k, { c = WOOD, seat, back = 'board' }) {
    k.legs(0.42, 0.42, 0.43, 0.035, c); k.b(0.44, 0.04, 0.44, 0, 0.43, 0, seat || c);
    for (const s of [-1, 1]) k.b(0.035, 0.42, 0.035, s * 0.19, 0.46, -0.19, c);
    if (back === 'board') k.b(0.42, 0.2, 0.03, 0, 0.67, -0.19, c);
    else { k.b(0.42, 0.05, 0.035, 0, 0.84, -0.19, c); for (let i = -1; i < 2; i++) k.b(0.02, 0.38, 0.02, i * 0.09, 0.47, -0.19, c); }
  } },
  roundchair: { n: '丸い背のいす', f(k, { c = PALE, seat = '#e8dcc0' }) {
    for (const [x, z] of [[-1, 1], [1, 1], [-1, -1], [1, -1]]) k.t([x * 0.21, 0, z * 0.2], [x * 0.18, z < 0 ? 0.68 : 0.44, z * 0.17], 0.018, c);
    k.c(0.23, 0.22, 0.04, 0, 0.42, 0, seat, 8);
    for (let i = 0; i < 6; i++) {
      const a = Math.PI * (1 + i / 6), b = Math.PI * (1 + (i + 1) / 6);
      k.t([Math.cos(a) * 0.24, 0.69, Math.sin(a) * 0.22], [Math.cos(b) * 0.24, 0.69, Math.sin(b) * 0.22], 0.02, c);
    }
    k.t([0, 0.45, -0.17], [0, 0.69, -0.22], 0.018, c);
  } },
  gamechair: { n: 'ゲーミングチェア', f(k, { c = BLACK, c2 = '#e2493b' }) {
    for (let i = 0; i < 5; i++) { const a = i * 1.2566; k.t([0, 0.09, 0], [Math.cos(a) * 0.27, 0.05, Math.sin(a) * 0.27], 0.02, BLACK); k.s(0.03, Math.cos(a) * 0.27, 0.03, Math.sin(a) * 0.27, STEEL); }
    k.c(0.03, 0.03, 0.34, 0, 0.08, 0, STEEL, 6); k.b(0.5, 0.1, 0.48, 0, 0.42, 0, c);
    k.b(0.46, 0.76, 0.09, 0, 0.5, -0.24, c, [-0.14, 0, 0]); k.b(0.12, 0.7, 0.1, 0, 0.52, -0.235, c2, [-0.14, 0, 0]);
    for (const s of [-1, 1]) { k.b(0.05, 0.2, 0.05, s * 0.27, 0.48, 0, BLACK); k.b(0.07, 0.03, 0.28, s * 0.27, 0.68, 0.02, BLACK); }
  } },
  stool: { n: 'スツール', f(k, { r = 0.17, h = 0.45, c = WOOD }) {
    k.c(r, r, 0.04, 0, h - 0.04, 0, c, 8);
    for (let i = 0; i < 3; i++) { const a = i * 2.094 + 0.5; k.t([Math.cos(a) * r, 0, Math.sin(a) * r], [Math.cos(a) * r * 0.5, h - 0.03, Math.sin(a) * r * 0.5], 0.016, c); }
  } },
  pouf: { n: 'プフ', f(k, { r = 0.26, h = 0.32, c = '#c06a3d', c2 = '#e8d8b8' }) {
    k.c(r * 0.82, r, h / 2, 0, h / 2, 0, c, 8); k.c(r, r * 0.86, h / 2, 0, 0, 0, c, 8); k.c(r * 0.4, r * 0.4, 0.012, 0, h, 0, c2, 8);
  } },
  ottoman: { n: 'オットマン', f(k, { w = 0.8, d = 0.7, c = '#6f7f8c' }) { k.b(w, 0.33, d, 0, 0, 0, c); k.b(w - 0.02, 0.12, d - 0.02, 0, 0.33, 0, '#' + _c.set(c).lerp(new THREE.Color('#fff'), 0.12).getHexString()); } },
  zabuton: { n: '座布団', f(k, { w = 0.5, c = '#7f95b8' }) { k.b(w, 0.05, w, 0, 0.01, 0, c); k.b(w * 0.8, 0.03, w * 0.8, 0, 0.05, 0, c); k.s(0.018, 0, 0.082, 0, WHITE); } },
  jhula: { n: 'ジューラー（ぶらんこ）', mount: 'ceil', f(k, { w = 1.1, d = 0.5, drop = 2.35, c = DARK, seat = '#e0a030' }) {
    for (const x of [-1, 1]) for (const z of [-1, 1]) k.t([x * (w / 2 - 0.05), 0, z * 0.05], [x * (w / 2 - 0.05), -drop + 0.05, z * (d / 2 - 0.04)], 0.012, '#c9a24a');
    k.b(w, 0.05, d, 0, -drop, 0, c); k.b(w - 0.1, 0.06, d - 0.08, 0, -drop + 0.05, 0, seat);
    k.b(w, 0.05, 0.03, 0, -drop + 0.42, -d / 2 + 0.05, c);
    for (let i = 0; i < 7; i++) k.b(0.025, 0.4, 0.025, -w / 2 + 0.1 + i * (w - 0.2) / 6, -drop + 0.05, -d / 2 + 0.05, c);
  } },
  hammock: { n: 'ハンモック', f(k, { l = 2.3, w = 0.75, cs = ['#e9b23f', '#2f8f83', '#e06a3b', '#f3ead6'], c = WOOD }) {
    const n = 10, hang = x => 0.42 + 0.72 * Math.pow(Math.abs(x) / (l / 2), 2);
    k.b(l * 0.8, 0.07, 0.08, 0, 0, 0, c);
    for (const s of [-1, 1]) { k.t([s * l * 0.32, 0.04, 0], [s * (l / 2 - 0.03), 1.2, 0], 0.035, c); k.b(0.08, 0.07, w, s * l * 0.32, 0, 0, c); }
    for (let i = 0; i < n; i++) {
      const L = l * 0.96, x0 = -L / 2 + i * L / n, x1 = x0 + L / n;
      const wd = x => w / 2 * Math.pow(Math.max(0, 1 - Math.pow(Math.abs(x) / (L / 2), 3)), 0.6) + 0.015;
      const a = wd(x0), b = wd(x1), y0 = hang(x0), y1 = hang(x1), col = cs[i % cs.length];
      // 両わきが少し持ち上がった布
      k.p([[x0, y0 + a * 0.35, -a], [x1, y1 + b * 0.35, -b], [x1, y1, 0], [x0, y0, 0]], col);
      k.p([[x0, y0, 0], [x1, y1, 0], [x1, y1 + b * 0.35, b], [x0, y0 + a * 0.35, a]], col);
    }
  } },

  // ── 机・台
  table: { n: 'テーブル', f(k, { w = 1.2, d = 0.7, h = 0.72, c = WOOD, leg, t = 0.045 }) { k.legs(w - 0.06, d - 0.06, h - 0.04, t, leg || c); k.b(w, 0.04, d, 0, h - 0.04, 0, c); } },
  roundtable: { n: '丸テーブル', f(k, { r = 0.5, h = 0.72, c = WOOD, leg, tray = false }) {
    k.c(r, r, 0.035, 0, h - 0.035, 0, c, 12);
    if (tray) k.ring(r, 0.015, 0, h, 0, c, [Math.PI / 2, 0, 0], 12);
    for (let i = 0; i < 4; i++) { const a = i * 1.5708 + 0.785; k.t([Math.cos(a) * r * 0.75, 0, Math.sin(a) * r * 0.75], [Math.cos(a) * r * 0.45, h - 0.03, Math.sin(a) * r * 0.45], 0.02, leg || c); }
  } },
  desk: { n: 'デスク', f(k, { w = 1.3, d = 0.6, h = 0.72, c = WOOD, dr = 1 }) {
    k.b(w, 0.035, d, 0, h - 0.035, 0, c); k.legs(w - 0.04, d - 0.04, h - 0.035, 0.04, c);
    if (dr) { k.b(0.36, h - 0.15, d - 0.06, w / 2 - 0.22, 0.1, 0, c); for (let i = 0; i < 3; i++) { k.b(0.32, 0.15, 0.015, w / 2 - 0.22, 0.13 + i * 0.175, d / 2 - 0.022, WHITE); k.b(0.08, 0.015, 0.02, w / 2 - 0.22, 0.2 + i * 0.175, d / 2 - 0.01, BLACK); } }
  } },
  kotatsu: { n: 'こたつ', f(k, { w = 1, d = 0.8, c = WOOD, quilt = '#b9524a', q2 = '#f0dfc0' }) {
    const h = 0.36, e = 0.32, a = w / 2, b = d / 2;
    k.b(w, 0.035, d, 0, h + 0.01, 0, c); k.b(w + 0.03, 0.03, d + 0.03, 0, h - 0.02, 0, q2);
    // 四方へ広がる掛け布団
    const T = [[-a, h, -b], [a, h, -b], [a, h, b], [-a, h, b]], B = [[-a - e, 0.03, -b - e], [a + e, 0.03, -b - e], [a + e, 0.03, b + e], [-a - e, 0.03, b + e]];
    const M = T.map((t, i) => t.map((v, j) => v + (B[i][j] - v) * 0.7));
    for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; k.p([T[i], T[j], M[j], M[i]], quilt); k.p([M[i], M[j], B[j], B[i]], q2); }
    k.b(w + e * 2, 0.03, d + e * 2, 0, 0, 0, quilt);
  } },
  cabinet: { n: 'キャビネット', f(k, { w = 1.2, h = 0.6, d = 0.4, c = WOOD, door, n = 3, leg = 0.1, knob = BLACK }) {
    if (leg) k.legs(w - 0.06, d - 0.06, leg, 0.04, c);
    k.b(w, h - leg, d, 0, leg, 0, c);
    for (let i = 0; i < n; i++) { const x = -w / 2 + (i + 0.5) * w / n; k.b(w / n - 0.025, h - leg - 0.04, 0.012, x, leg + 0.02, d / 2 + 0.004, door || WHITE); k.b(0.015, 0.09, 0.02, x + (i % 2 ? -1 : 1) * (w / n / 2 - 0.05), leg + (h - leg) * 0.5, d / 2 + 0.015, knob); }
  } },
  shelf: { n: '棚', f(k, { w = 0.9, h = 1.8, d = 0.3, n = 5, c = WOOD, fill = 'mix', seed = 1, back = true, load = 1 }) {
    const r = kaguRandom(seed), t = 0.025, g = (h - t) / n;
    for (const s of [-1, 1]) k.b(t, h, d, s * (w - t) / 2, 0, 0, c);
    if (back) k.b(w - t, h, 0.01, 0, 0, -d / 2 + 0.005, c);
    for (let i = 0; i <= n; i++) k.b(w - t * 2, t, d, 0, i * g, 0, c);
    if (fill !== 'empty') for (let i = 0; i < n; i++) if (r() < load) fillRow(k, r, -w / 2 + 0.04, w / 2 - 0.04 - r() * w * 0.3 * (fill === 'books' ? 0.4 : 1), i * g + t, 0, d, Math.min(0.3, g - t - 0.02), fill);
  } },
  cubby: { n: 'おもちゃ棚', f(k, { nx = 4, ny = 2, s = 0.37, d = 0.36, c = WHITE, bins = ['#e8604c', '#4b93c9', '#f1c03f', '#5fae74'] }) {
    const w = nx * s, h = ny * s;
    for (let i = 0; i <= nx; i++) k.b(0.025, h, d, -w / 2 + i * s, 0, 0, c);
    for (let j = 0; j <= ny; j++) k.b(w + 0.025, 0.025, d, 0, j * s, 0, c);
    k.b(w, h, 0.01, 0, 0, -d / 2, c);
    for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) if ((i * 3 + j * 5) % 7 !== 3) k.b(s * 0.82, s * 0.68, d * 0.9, -w / 2 + (i + 0.5) * s, j * s + 0.026, 0.01, bins[(i + j * 3) % bins.length]);
  } },

  // ── 台所・家電
  kitchenette: { n: 'ミニキッチン', f(k, { w = 1.6, d = 0.55, c = '#e9e2d2', top = STEEL }) {
    k.b(w, 0.8, d - 0.03, 0, 0, -0.015, c); k.b(w, 0.04, d, 0, 0.8, 0, top);
    const n = Math.round(w / 0.4); for (let i = 0; i < n; i++) { k.b(w / n - 0.02, 0.66, 0.012, -w / 2 + (i + 0.5) * w / n, 0.09, d / 2 - 0.028, WHITE); k.b(0.1, 0.015, 0.02, -w / 2 + (i + 0.5) * w / n, 0.68, d / 2 - 0.015, STEEL); }
    k.b(0.46, 0.006, 0.36, -w / 2 + 0.36, 0.838, 0, '#5f6870');
    k.t([-w / 2 + 0.36, 0.84, -0.22], [-w / 2 + 0.36, 1.06, -0.22], 0.014, STEEL); k.t([-w / 2 + 0.36, 1.06, -0.22], [-w / 2 + 0.36, 1.03, -0.06], 0.014, STEEL);
    k.b(0.52, 0.03, 0.4, w / 2 - 0.34, 0.84, 0, BLACK); for (const s of [-1, 1]) k.ring(0.075, 0.01, w / 2 - 0.34 + s * 0.13, 0.875, 0, STEEL, [Math.PI / 2, 0, 0], 8);
  } },
  fridge: { n: '冷蔵庫', f(k, { w = 0.58, h = 1.6, d = 0.6, c = '#e6e9ea', memo = true }) {
    k.b(w, h, d - 0.04, 0, 0, -0.02, c); k.b(w - 0.01, h * 0.62, 0.035, 0, 0.03, d / 2 - 0.022, c); k.b(w - 0.01, h * 0.32, 0.035, 0, h * 0.655, d / 2 - 0.022, c);
    k.b(0.02, 0.35, 0.03, -w / 2 + 0.06, h * 0.35, d / 2 + 0.005, STEEL); k.b(0.02, 0.2, 0.03, -w / 2 + 0.06, h * 0.7, d / 2 + 0.005, STEEL);
    if (memo) [['#f4d35e', 0.08, 0.78], ['#ee964b', 0.18, 0.72], ['#7fb7be', 0.02, 0.86], ['#ffffff', 0.12, 0.5]].forEach(([q, x, y]) => k.b(0.08, 0.1, 0.004, x, h * y, d / 2 - 0.001, q, [0, 0, x]));
  } },
  microwave: { n: '電子レンジ', f(k, { c = WHITE }) { k.b(0.44, 0.26, 0.34, 0, 0, 0, c); k.b(0.29, 0.19, 0.01, -0.06, 0.035, 0.171, BLACK); k.b(0.02, 0.18, 0.02, 0.11, 0.04, 0.178, STEEL); } },
  ricecooker: { n: '炊飯器', f(k, { c = WHITE }) { k.c(0.12, 0.13, 0.17, 0, 0, 0, c, 8); k.c(0.08, 0.12, 0.04, 0, 0.17, 0, '#cfd4d6', 8); k.b(0.09, 0.06, 0.02, 0, 0.05, 0.125, BLACK); } },
  tv: { n: 'テレビ', f(k, { w = 1.1, on = '#5d86ad' }) {
    const h = w * 0.57; k.b(w, h, 0.04, 0, 0.07, 0, BLACK); k.b(w * 0.4, 0.015, 0.2, 0, 0, 0, BLACK); k.b(0.08, 0.08, 0.03, 0, 0, 0, BLACK);
    k.glow(() => k.b(w - 0.04, h - 0.04, 0.004, 0, 0.09, 0.021, on));
  } },
  pc: { n: 'パソコン一式', f(k, { screens = 2, on = '#7a63d8', led = '#49e0d0' }) {
    for (let i = 0; i < screens; i++) {
      const s = screens === 1 ? 0 : (i ? 1 : -1), x = s * 0.29, a = -s * 0.2;
      k.b(0.54, 0.33, 0.03, x, 0.12, -0.12, BLACK, [0, a, 0]); k.c(0.02, 0.08, 0.14, x, 0, -0.14, BLACK, 6);
      k.glow(() => k.b(0.51, 0.3, 0.004, x + Math.sin(a) * 0.018, 0.135, -0.12 + Math.cos(a) * 0.018, i ? '#2f3e63' : on, [0, a, 0]));
    }
    k.b(0.42, 0.02, 0.14, -0.05, 0, 0.14, BLACK); k.b(0.06, 0.03, 0.1, 0.25, 0, 0.14, BLACK); k.glow(() => k.b(0.4, 0.004, 0.12, -0.05, 0.02, 0.14, led));
  } },
  pctower: { n: 'PC本体', f(k, { led = '#49e0d0' }) { k.b(0.2, 0.44, 0.42, 0, 0, 0, BLACK); k.glow(() => { for (let i = 0; i < 3; i++) k.ring(0.05, 0.008, 0, 0.09 + i * 0.13, 0.212, led, null, 8); }); } },
  laptop: { n: 'ノートPC', f(k, { on = '#dfe8ee' }) { k.b(0.32, 0.015, 0.22, 0, 0, 0, STEEL); k.b(0.32, 0.21, 0.01, 0, 0.012, -0.14, STEEL, [-0.3, 0, 0]); k.b(0.27, 0.003, 0.1, 0, 0.015, -0.03, BLACK); k.glow(() => k.b(0.29, 0.18, 0.003, 0, 0.028, -0.133, on, [-0.3, 0, 0])); } },
  typewriter: { n: 'タイプライター', f(k, { c = '#3f6b62' }) { k.b(0.34, 0.09, 0.3, 0, 0, 0, c); k.b(0.3, 0.07, 0.12, 0, 0.09, -0.07, c); k.c(0.025, 0.025, 0.4, 0, -0.02, -0.08, BLACK, 6, [0, 0, Math.PI / 2]); k.b(0.21, 0.22, 0.004, 0, 0.17, -0.09, WHITE, [-0.15, 0, 0]); for (let i = 0; i < 3; i++) k.b(0.26 - i * 0.02, 0.015, 0.025, 0, 0.09, 0.03 + i * 0.04, WHITE); } },
  sewing: { n: 'ミシン', f(k, { c = BLACK }) { k.b(0.42, 0.05, 0.18, 0, 0, 0, WOOD); k.b(0.09, 0.22, 0.09, 0.14, 0.05, 0, c); k.b(0.32, 0.08, 0.08, 0.01, 0.23, 0, c); k.b(0.05, 0.16, 0.05, -0.13, 0.09, 0, c); k.ring(0.065, 0.014, 0.21, 0.23, 0, '#c9a24a', [0, Math.PI / 2, 0], 8); } },
  speaker: { n: 'スピーカー', f(k, { w = 0.28, h = 0.75, c = DARK }) { k.b(w, h, 0.28, 0, 0, 0, c); k.c(w * 0.38, w * 0.38, 0.015, 0, h * 0.32 - 0.007, 0.143, BLACK, 10, [Math.PI / 2, 0, 0]); k.c(w * 0.2, w * 0.2, 0.015, 0, h * 0.74 - 0.007, 0.143, BLACK, 8, [Math.PI / 2, 0, 0]); } },
  turntable: { n: 'レコードプレーヤー', f(k, { c = WOOD }) { k.b(0.44, 0.1, 0.35, 0, 0, 0, c); k.c(0.15, 0.15, 0.012, -0.05, 0.1, 0, BLACK, 12); k.c(0.045, 0.045, 0.014, -0.05, 0.1, 0, '#e06a3b', 8); k.t([0.17, 0.13, -0.12], [0.06, 0.125, 0.06], 0.008, STEEL); k.c(0.02, 0.02, 0.04, 0.17, 0.1, -0.12, STEEL, 6); } },
  vacuum: { n: '掃除機', f(k, { c = '#d95a4e' }) { k.b(0.26, 0.06, 0.14, 0, 0, 0.05, BLACK); k.t([0, 0.05, 0.03], [0, 1.05, -0.16], 0.018, STEEL); k.c(0.06, 0.06, 0.34, 0, 0.6, -0.04, c, 7, [-0.18, 0, 0]); } },
  fan: { n: '天井扇', mount: 'ceil', f(k, { c = '#e9e4da', r = 0.6 }) { k.c(0.02, 0.02, 0.3, 0, -0.3, 0, c, 6); k.c(0.1, 0.08, 0.1, 0, -0.38, 0, c, 8); for (let i = 0; i < 3; i++) { const a = i * 2.094; k.b(r - 0.08, 0.012, 0.13, Math.cos(a) * (r / 2 + 0.05), -0.35, -Math.sin(a) * (r / 2 + 0.05), c, [0.18, a, 0]); } } },

  // ── 明かり
  floorlamp: { n: 'フロアランプ', f(k, { h = 1.5, c = BLACK, shade = '#f2e3c2' }) { k.c(0.13, 0.13, 0.025, 0, 0, 0, c, 8); k.c(0.012, 0.012, h - 0.2, 0, 0.02, 0, c, 5); k.glow(() => k.c(0.11, 0.19, 0.26, 0, h - 0.26, 0, shade, 8)); } },
  arclamp: { n: 'アームランプ', f(k, { h = 1.7, reach = 0.7, c = STEEL, shade = '#f7efdc' }) { k.c(0.14, 0.14, 0.05, 0, 0, 0, c, 8); const P = [[0, 0, 0], [0, h * 0.7, 0], [reach * 0.3, h, 0], [reach * 0.75, h, 0], [reach, h * 0.86, 0]]; for (let i = 0; i < 4; i++) k.t(P[i], P[i + 1], 0.013, c); k.c(0.05, 0.17, 0.12, reach, h * 0.86 - 0.1, 0, c, 8); k.glow(() => k.s(0.06, reach, h * 0.86 - 0.1, 0, shade)); } },
  tablelamp: { n: '卓上ランプ', f(k, { c = '#3f6b62', shade = '#f2d79a' }) { k.c(0.07, 0.08, 0.02, 0, 0, 0, c, 8); k.c(0.02, 0.035, 0.22, 0, 0.02, 0, c, 6); k.glow(() => k.c(0.07, 0.13, 0.16, 0, 0.23, 0, shade, 8)); } },
  pendant: { n: 'ペンダントライト', mount: 'ceil', f(k, { drop = 1.1, r = 0.22, c = '#d9694a' }) { k.c(0.006, 0.006, drop - 0.1, 0, -drop + 0.1, 0, BLACK, 4); k.c(0.04, r, 0.17, 0, -drop, 0, c, 10); k.glow(() => k.s(0.06, 0, -drop + 0.02, 0, '#fff1c9')); } },
  ceilinglight: { n: 'シーリングライト', mount: 'ceil', f(k, { r = 0.28, c = '#f4f2ec', light = '#fff6e0' }) { k.c(r * 0.95, r * 0.95, 0.025, 0, -0.025, 0, c, 16); k.glow(() => k.c(r, r * 0.8, 0.07, 0, -0.095, 0, light, 16)); } },
  lantern: { n: 'ランタン', mount: 'ceil', f(k, { drop = 1, c = '#c9a24a', light = '#ffd98a' }) { k.c(0.006, 0.006, drop - 0.4, 0, -drop + 0.4, 0, c, 4); lanternBody(k, -drop, c, light); } },
  floorlantern: { n: '置きランタン', f(k, { c = '#c9a24a', light = '#ffd98a' }) { lanternBody(k, 0, c, light); } },
  ledstrip: { n: 'LEDテープ', mount: 'wall', f(k, { w = 1.9, c = '#b06cff' }) { k.b(w, 0.02, 0.012, 0, -0.012, 0.007, BLACK); k.glow(() => k.b(w - 0.02, 0.014, 0.006, 0, -0.007, 0.016, c)); } },
  stringlights: { n: 'ガーランドライト', mount: 'wall', f(k, { w = 2.4, sag = 0.18, n = 12, cs = ['#ffd98a'] }) { swag(w, sag, n).forEach(([a, b], i) => { k.t(a, b, 0.004, BLACK, 3); k.glow(() => k.s(0.022, b[0], b[1] - 0.03, b[2], cs[i % cs.length])); }); } },

  // ── 敷く・掛ける
  rug: { n: 'ラグ', mount: 'flat', f(k, { w = 2, d = 1.4, c = '#c9bfae', c2, stripes = 0, medal = false }) {
    k.b(w, 0.01, d, 0, 0, 0, c);
    if (c2) for (const s of [-1, 1]) { k.b(w - 0.1, 0.004, 0.05, 0, 0.01, s * (d / 2 - 0.08), c2); k.b(0.05, 0.004, d - 0.21, s * (w / 2 - 0.08), 0.01, 0, c2); }
    for (let i = 0; i < stripes; i++) k.b(w * 0.72 / stripes * 0.45, 0.004, d - 0.3, -w * 0.36 + (i + 0.5) * w * 0.72 / stripes, 0.01, 0, c2 || WHITE);
    if (medal) { k.c(0.34 * d, 0.34 * d, 0.005, 0, 0.01, 0, c2 || WHITE, 8); k.c(0.2 * d, 0.2 * d, 0.006, 0, 0.012, 0, c, 4); for (const s of [-1, 1]) k.c(0.1 * d, 0.1 * d, 0.005, s * w * 0.35, 0.01, 0, c2 || WHITE, 4); }
  } },
  roundrug: { n: '丸ラグ', mount: 'flat', f(k, { r = 0.8, cs = ['#e06a3b', '#f3ead6', '#2f8f83', '#e9b23f'] }) { cs.forEach((c, i) => k.c(r * (1 - i / cs.length), r * (1 - i / cs.length), 0.008 + i * 0.003, 0, 0, 0, c, 16)); } },
  picture: { n: '額', mount: 'wall', f(k, { w = 0.5, h = 0.7, frame = BLACK, bg = WHITE, art = 'sun', cs = ['#d9694a', '#2f5d7c'] }) {
    k.b(w, h, 0.025, 0, -h / 2, 0.013, frame); k.b(w - 0.04, h - 0.04, 0.004, 0, -h / 2 + 0.02, 0.027, bg);
    const z = 0.031, u = Math.min(w, h);
    if (art === 'sun') { k.c(u * 0.24, u * 0.24, 0.004, 0, h * 0.12, z, cs[0], 10, [Math.PI / 2, 0, 0]); k.b(w * 0.7, h * 0.22, 0.004, 0, -h * 0.36, z, cs[1]); }
    if (art === 'block') { k.b(w * 0.36, h * 0.5, 0.004, -w * 0.16, -h * 0.32, z, cs[0]); k.b(w * 0.3, h * 0.3, 0.004, w * 0.2, 0.04 * h, z, cs[1]); k.b(w * 0.3, h * 0.12, 0.004, w * 0.2, -h * 0.3, z, frame); }
    if (art === 'face') { k.b(w * 0.5, h * 0.22, 0.004, 0, -h * 0.4, z, cs[1]); k.c(u * 0.18, u * 0.18, 0.004, 0, h * 0.03, z, cs[0], 8, [Math.PI / 2, 0, 0]); }
    if (art === 'hill') { k.p([[-w * 0.44, -h * 0.42, z], [w * 0.44, -h * 0.42, z], [w * 0.1, h * 0.2, z]], cs[1]); k.p([[-w * 0.44, -h * 0.42, z + 0.002], [w * 0.3, -h * 0.42, z + 0.002], [-w * 0.2, 0, z + 0.002]], cs[0]); }
  } },
  photos: { n: '家族写真', mount: 'wall', f(k, { seed = 1, n = 6, frame = DARK, cs = ['#e8b08a', '#7fa3bd', '#d8c27a', '#a5b88f'] }) { const r = kaguRandom(seed); for (let i = 0; i < n; i++) { const w = 0.18 + r() * 0.1, h = 0.2 + r() * 0.08, x = (i % 3 - 1) * 0.34, y = (i < 3 ? 0.02 : -0.32); k.b(w, h, 0.02, x, y, 0.011, frame); k.b(w - 0.04, h - 0.04, 0.004, x, y + 0.02, 0.023, WHITE); k.c(0.035, 0.035, 0.004, x - 0.03, y + h * 0.5, 0.027, cs[i % 4], 6, [Math.PI / 2, 0, 0]); k.c(0.03, 0.03, 0.004, x + 0.04, y + h * 0.42, 0.027, cs[(i + 1) % 4], 6, [Math.PI / 2, 0, 0]); } } },
  drawings: { n: '子どもの絵', mount: 'wall', f(k, { seed = 1, n = 5 }) { const r = kaguRandom(seed), cs = ['#e8604c', '#4b93c9', '#f1c03f', '#5fae74']; for (let i = 0; i < n; i++) { const x = (i - (n - 1) / 2) * 0.3, y = (r() - 0.5) * 0.25, a = (r() - 0.5) * 0.3; k.b(0.25, 0.19, 0.004, x, y, 0.004, WHITE, [0, 0, a]); k.s(0.035, x - 0.04, y + 0.12, 0.007, pick(r, cs), [1, 1, 0.08]); k.b(0.09, 0.05, 0.003, x + 0.04, y + 0.05, 0.008, pick(r, cs), [0, 0, a]); } } },
  tapestry: { n: '布の壁掛け', mount: 'wall', f(k, { w = 1.1, h = 0.8, c = '#a83f39', cs = ['#e3b455', '#2f6f73', '#f3ead6'], zig = true }) {
    k.t([-w / 2 - 0.05, h / 2, 0.02], [w / 2 + 0.05, h / 2, 0.02], 0.012, WOOD); k.b(w, h, 0.012, 0, -h / 2, 0.012, c);
    cs.forEach((q, j) => { const y = h * (0.28 - j * 0.28), n = 7, s = w * 0.9 / n; for (let i = 0; i < n; i++) { const x = -w * 0.45 + (i + 0.5) * s; if (zig) k.p([[x - s / 2, y - s * 0.35, 0.021], [x + s / 2, y - s * 0.35, 0.021], [x, y + s * 0.45, 0.021]], q); else k.b(s * 0.6, s * 0.6, 0.004, x, y - s * 0.3, 0.02, q, [0, 0, 0.785]); } });
    for (let i = 0; i < 9; i++) k.b(0.015, 0.07, 0.008, -w * 0.45 + i * w * 0.1125, -h / 2 - 0.07, 0.012, cs[0]);
  } },
  bunting: { n: '三角旗', mount: 'wall', f(k, { w = 2.6, sag = 0.2, n = 13, cs = ['#e9b23f', '#2f8f83', '#e06a3b', '#d94f70', '#4b93c9'] }) { swag(w, sag, n).forEach(([a, b], i) => { k.t(a, b, 0.004, WHITE, 3); k.p([[a[0] + 0.01, a[1], 0.025], [b[0] - 0.01, b[1], 0.025], [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2 - 0.2, 0.025]], cs[i % cs.length]); }); } },
  marigold: { n: 'マリーゴールドの花飾り', mount: 'wall', f(k, { w = 1.6, sag = 0.22, n = 18, cs = ['#f39a1f', '#f6c02c'] }) { swag(w, sag, n).forEach(([, b], i) => k.s(0.045, b[0], b[1], 0.045, cs[i % 2])); for (const s of [-1, 1]) for (let i = 0; i < 6; i++) k.s(0.04, s * w / 2, -i * 0.08, 0.045, cs[i % 2]); } },
  mirror: { n: '鏡', mount: 'wall', f(k, { r = 0.32, c = '#c9a24a' }) { k.c(r, r, 0.03, 0, -0.015, 0.016, c, 12, [Math.PI / 2, 0, 0]); k.c(r * 0.84, r * 0.84, 0.005, 0, -0.0025, 0.034, '#cfe0e6', 12, [Math.PI / 2, 0, 0]); } },
  clock: { n: '掛け時計', mount: 'wall', f(k, { r = 0.15, c = WOOD }) { k.c(r, r, 0.03, 0, -0.015, 0.016, c, 12, [Math.PI / 2, 0, 0]); k.c(r * 0.86, r * 0.86, 0.005, 0, -0.0025, 0.034, WHITE, 12, [Math.PI / 2, 0, 0]); k.b(0.012, r * 0.6, 0.004, 0, 0, 0.04, BLACK); k.b(r * 0.45, 0.012, 0.004, r * 0.2, -0.006, 0.04, BLACK); } },
  calendar: { n: 'カレンダー', mount: 'wall', f(k, {}) { k.b(0.34, 0.24, 0.01, 0, 0, 0.006, '#7fb7be'); k.b(0.34, 0.26, 0.01, 0, -0.26, 0.006, WHITE); for (let i = 0; i < 7; i++) for (let j = 0; j < 4; j++) k.b(0.026, 0.026, 0.002, -0.135 + i * 0.045, -0.06 - j * 0.055, 0.012, i === 0 ? '#d95a4e' : '#8a9096'); } },
  wallshelf: { n: '壁の棚', mount: 'wall', f(k, { w = 0.9, d = 0.2, c = WOOD, fill = 'mix', seed = 1 }) { k.b(w, 0.025, d, 0, -0.025, d / 2, c); if (fill !== 'empty') fillRow(k, kaguRandom(seed), -w / 2 + 0.03, w / 2 - 0.05, 0, d / 2, d, 0.24, fill); } },
  hooks: { n: 'コート掛け', mount: 'wall', f(k, { w = 0.7, coats = [], c = WOOD }) { k.b(w, 0.07, 0.02, 0, 0, 0.011, c); const n = Math.max(3, coats.length); for (let i = 0; i < n; i++) { const x = -w / 2 + (i + 0.5) * w / n; k.t([x, 0.03, 0.02], [x, 0.05, 0.07], 0.008, BLACK, 4); if (coats[i]) { k.b(w / n * 0.8, 0.68, 0.09, x, -0.68, 0.075, coats[i]); k.b(w / n * 0.35, 0.05, 0.08, x, 0, 0.07, coats[i]); } } } },

  // ── 緑
  plant: { n: '観葉植物', f(k, { h = 0.9, kind = 'bush', pot = '#d8cbb8', c = '#4f8a5b', c2 = '#6ba36a', seed = 1 }) {
    const r = kaguRandom(seed), ph = Math.min(0.3, h * 0.3), pr = ph * 0.55;
    k.c(pr, pr * 0.72, ph, 0, 0, 0, pot, 8); k.c(pr * 0.88, pr * 0.88, 0.01, 0, ph - 0.005, 0, '#5b4636', 8);
    const H = h - ph;
    if (kind === 'bush') { k.t([0, ph, 0], [0, ph + H * 0.5, 0], 0.018, '#7b5b41'); [[0, 0.72, 0, 0.3], [0.13, 0.5, 0.07, 0.22], [-0.12, 0.55, -0.08, 0.22]].forEach(([x, y, z, s], i) => k.s(H * s * 0.9, x * H * 1.3, ph + H * y, z * H * 1.3, i ? c2 : c, [1, 1, 1], 0, [r(), r() * 3, 0])); }
    if (kind === 'palm') for (let i = 0; i < 7; i++) {   // 根もとから広がって垂れる葉
      const a = i * 0.8976 + r() * 0.4, R = H * (0.17 + r() * 0.05), y = ph + H * (0.7 + r() * 0.3), dx = Math.cos(a), dz = Math.sin(a), w = H * 0.07;
      const P = t => [dx * R * t, ph + (y - ph) * Math.sin(Math.min(1, t * 1.15) * 1.9) / 1, dz * R * t];
      const A = P(0), B = P(0.45), C = P(1), S = [-dz * w, 0, dx * w];
      k.p([A, B.map((v, j) => v + S[j]), C], i % 2 ? c : c2); k.p([A, C, B.map((v, j) => v - S[j])], i % 2 ? c2 : c);
    }
    if (kind === 'snake') for (let i = 0; i < 7; i++) { const a = i * 0.9, q = pr * 0.5; k.place(new THREE.ConeGeometry(0.035, H * (0.65 + r() * 0.35), 4).scale(1, 1, 0.4), i % 2 ? c : c2, Math.cos(a) * q, ph + H * 0.36, Math.sin(a) * q, [Math.sin(a) * 0.12, 0, -Math.cos(a) * 0.12]); }
    if (kind === 'cactus') { k.c(0.07, 0.08, H * 0.92, 0, ph, 0, c, 7); k.s(0.07, 0, ph + H * 0.92, 0, c); k.t([0.05, ph + H * 0.45, 0], [0.17, ph + H * 0.5, 0], 0.035, c2); k.t([0.17, ph + H * 0.48, 0], [0.17, ph + H * 0.75, 0], 0.035, c2); }
  } },
  hangplant: { n: '吊り鉢', mount: 'ceil', f(k, { drop = 0.7, pot = '#e8dcc0', c = '#5b9a62', seed = 1 }) { const r = kaguRandom(seed); for (let i = 0; i < 3; i++) { const a = i * 2.094; k.t([0, 0, 0], [Math.cos(a) * 0.11, -drop + 0.14, Math.sin(a) * 0.11], 0.004, WHITE, 3); } k.c(0.13, 0.08, 0.14, 0, -drop, 0, pot, 8); k.s(0.15, 0, -drop + 0.17, 0, c, [1, 0.6, 1]); for (let i = 0; i < 6; i++) { const a = i * 1.05, l = 0.2 + r() * 0.35, x = Math.cos(a) * 0.15, z = Math.sin(a) * 0.15; k.p([[x, -drop + 0.16, z], [x * 1.25, -drop + 0.05 - l * 0.5, z * 1.25 + 0.03], [x * 1.1, -drop - l, z * 1.1]], c); } } },
  vase: { n: '花びん', f(k, { c = '#7fa3bd', flower = '#f1c03f' }) { k.c(0.035, 0.05, 0.16, 0, 0, 0, c, 7); for (let i = 0; i < 4; i++) { const a = i * 1.57, x = Math.cos(a) * 0.07, z = Math.sin(a) * 0.07; k.t([0, 0.14, 0], [x, 0.3 + i * 0.015, z], 0.005, '#4f8a5b', 3); k.s(0.035, x, 0.31 + i * 0.015, z, flower); } } },

  // ── 卓上のもの
  mug: { n: 'マグ', f(k, { c = WHITE, n = 1 }) { for (let i = 0; i < n; i++) { const x = (i - (n - 1) / 2) * 0.15, z = (i % 2) * 0.09; k.c(0.038, 0.034, 0.085, x, 0, z, c, 7); k.b(0.02, 0.045, 0.012, x + 0.045, 0.02, z, c); } } },
  teaset: { n: 'お茶のセット', f(k, { c = STEEL, glass = '#8fc7a8', n = 4 }) { k.c(0.05, 0.08, 0.12, 0, 0, 0, c, 8); k.c(0.012, 0.05, 0.05, 0, 0.12, 0, c, 8); k.t([0.06, 0.05, 0], [0.14, 0.13, 0], 0.012, c); k.ring(0.045, 0.008, -0.08, 0.075, 0, c, null, 6); for (let i = 0; i < n; i++) { const a = 0.7 + i * 1.3; k.c(0.026, 0.02, 0.07, Math.cos(a) * 0.2, 0, Math.sin(a) * 0.2, glass, 6); } } },
  bottle: { n: 'びん', f(k, { c = '#3c6b4a', n = 1 }) { for (let i = 0; i < n; i++) { const x = (i - (n - 1) / 2) * 0.1, z = (i % 2) * 0.07; k.c(0.034, 0.034, 0.17, x, 0, z, c, 7); k.c(0.012, 0.03, 0.05, x, 0.17, z, c, 7); k.c(0.012, 0.012, 0.05, x, 0.22, z, '#d8b25a', 6); } } },
  cans: { n: '空き缶', f(k, { n = 3, cs = ['#d95a4e', '#4b93c9', STEEL], seed = 1 }) { const r = kaguRandom(seed); for (let i = 0; i < n; i++) { const x = (i - (n - 1) / 2) * 0.12, z = (r() - 0.5) * 0.12; if (i % 3 === 2) k.c(0.032, 0.032, 0.12, x, -0.028, z, cs[i % cs.length], 7, [Math.PI / 2, r() * 3, 0]); else k.c(0.032, 0.032, 0.12, x, 0, z, cs[i % cs.length], 7); } } },
  plates: { n: '食器', f(k, { n = 4, c = WHITE, food = '#d98b4a' }) { for (let i = 0; i < n; i++) { const a = i * 6.283 / n + 0.4, R = n > 1 ? 0.2 : 0, x = Math.cos(a) * R, z = Math.sin(a) * R; k.c(0.085, 0.06, 0.02, x, 0, z, c, 9); if (i % 3 !== 2) k.s(0.045, x, 0.025, z, food, [1, 0.45, 1]); } } },
  dishes: { n: '重ねた食器', f(k, { n = 6, c = WHITE }) { for (let i = 0; i < n; i++) k.c(0.09 - (i > 3 ? 0.03 : 0), 0.06 - (i > 3 ? 0.02 : 0), 0.025, (i % 2) * 0.008, i * 0.022, 0, i % 3 ? c : '#7fa3bd', 9); } },
  bowl: { n: 'どんぶり', f(k, { c = '#d95a4e', food = '#f0c25a' }) { k.c(0.1, 0.05, 0.08, 0, 0, 0, c, 9); k.c(0.085, 0.085, 0.006, 0, 0.078, 0, food, 9); for (const s of [0, 0.02]) k.t([-0.12, 0.09, 0.03 + s], [0.13, 0.095, -0.02 + s * 2], 0.004, DARK, 4); } },
  fruit: { n: 'かごの果物', f(k, { c = '#f39a2f', basket = '#b98a5e' }) { k.c(0.14, 0.1, 0.07, 0, 0, 0, basket, 9); [[0, 0], [0.07, 0.02], [-0.06, 0.04], [0.01, -0.07], [-0.03, 0.08]].forEach(([x, z], i) => k.s(0.042, x, 0.09 + (i === 0 ? 0.03 : 0), z, c)); } },
  candle: { n: 'キャンドル', f(k, { n = 3, c = WHITE }) { for (let i = 0; i < n; i++) { const h = 0.08 + (i * 5 % 3) * 0.04, x = (i - (n - 1) / 2) * 0.09, z = (i % 2) * 0.05; k.c(0.028, 0.028, h, x, 0, z, c, 7); k.glow(() => k.place(new THREE.ConeGeometry(0.01, 0.035, 5), '#ffb84a', x, h + 0.02, z)); } } },
  tissue: { n: 'ティッシュ', f(k, { c = '#8fc1d4' }) { k.b(0.23, 0.07, 0.12, 0, 0, 0, c); k.p([[-0.05, 0.07, 0], [0.05, 0.07, 0.01], [0.02, 0.14, 0.02], [-0.04, 0.12, -0.02]], '#ffffff'); } },
  pizza: { n: 'ピザの箱', f(k, {}) { k.b(0.38, 0.035, 0.38, 0, 0, 0, '#cfae83'); k.b(0.38, 0.38, 0.012, 0, 0.02, -0.25, '#cfae83', [-0.45, 0, 0]); k.c(0.16, 0.16, 0.012, 0, 0.034, 0, '#e8b04a', 10); [[0.06, 0.05], [-0.07, 0.03], [0.01, -0.08], [-0.02, 0.1]].forEach(([x, z]) => k.c(0.022, 0.022, 0.006, x, 0.045, z, '#c2402f', 6)); } },
  remotes: { n: 'リモコン・コントローラー', f(k, {}) { k.b(0.045, 0.02, 0.16, -0.12, 0, 0, BLACK, [0, 0.4, 0]); k.b(0.13, 0.03, 0.07, 0.06, 0, 0.02, '#e8604c', [0, -0.3, 0]); k.b(0.13, 0.03, 0.07, 0.1, 0, -0.12, '#4b93c9', [0, 0.8, 0]); } },
  tray: { n: '真鍮の皿', f(k, { c = '#d3a84c', r = 0.16 }) { k.c(r, r * 0.86, 0.02, 0, 0, 0, c, 10); [[0, 0.05], [0.07, -0.04], [-0.07, -0.03]].forEach(([x, z], i) => { k.c(0.035, 0.025, 0.03, x, 0.02, z, c, 7); k.s(0.028, x, 0.055, z, ['#d95a4e', '#e9e4da', '#6ba36a'][i], [1, 0.6, 1]); }); } },

  // ── 趣味のもの
  bicycle: { n: '自転車', f(k, { c = '#3f7f86' }) {
    const R = 0.32, A = [-0.5, R, 0], B = [0.5, R, 0], P = [-0.05, 0.3, 0], S = [-0.18, 0.78, 0], H = [0.36, 0.8, 0];
    for (const w of [A, B]) { k.ring(R - 0.02, 0.02, ...w, BLACK, null, 12); for (let i = 0; i < 4; i++) { const a = i * 0.785; k.t([w[0] - Math.cos(a) * 0.29, w[1] - Math.sin(a) * 0.29, 0], [w[0] + Math.cos(a) * 0.29, w[1] + Math.sin(a) * 0.29, 0], 0.004, STEEL, 3); } }
    [[A, P], [A, S], [P, S], [P, H], [S, H], [H, B]].forEach(([a, b]) => k.t(a, b, 0.018, c));
    k.t(H, [0.33, 0.96, 0], 0.016, STEEL); k.t([0.33, 0.96, -0.24], [0.33, 0.96, 0.24], 0.014, BLACK); k.t(S, [-0.2, 0.88, 0], 0.014, STEEL); k.b(0.24, 0.05, 0.13, -0.2, 0.88, 0, DARK);
    k.t([-0.05, 0.3, -0.12], [-0.05, 0.3, 0.12], 0.012, STEEL); k.t([-0.1, 0.28, 0.03], [-0.16, 0.01, 0.2], 0.01, STEEL);
  } },
  guitar: { n: 'ギター', f(k, { c = '#c98644' }) {
    const T = -0.16; const add = (g, col, y, z) => { g.rotateX(T); g.translate(0, y, z); k.add(g, col); };
    add(new THREE.CylinderGeometry(0.19, 0.19, 0.09, 9).rotateX(Math.PI / 2), c, 0.23, 0.03); add(new THREE.CylinderGeometry(0.145, 0.145, 0.09, 9).rotateX(Math.PI / 2), c, 0.47, -0.01);
    add(new THREE.CylinderGeometry(0.05, 0.05, 0.092, 8).rotateX(Math.PI / 2), BLACK, 0.4, 0.002); add(new THREE.BoxGeometry(0.05, 0.5, 0.03), DARK, 0.79, -0.03); add(new THREE.BoxGeometry(0.08, 0.14, 0.03), DARK, 1.08, -0.077);
    for (const s of [-1, 1]) k.t([s * 0.13, 0, 0.12], [s * 0.05, 0.5, -0.14], 0.012, BLACK); k.t([0, 0, -0.24], [0, 0.5, -0.14], 0.012, BLACK); k.t([-0.12, 0.05, 0.1], [0.12, 0.05, 0.1], 0.012, BLACK);
  } },
  drum: { n: '太鼓', f(k, { r = 0.17, h = 0.5, c = '#c98644', band = '#2f8f83' }) { k.c(r, r * 0.68, h, 0, 0, 0, c, 9); k.c(r * 1.03, r * 1.03, 0.03, 0, h - 0.05, 0, band, 9); k.c(r * 0.96, r * 0.96, 0.01, 0, h, 0, '#f3ead6', 9); } },
  records: { n: '散らばったレコード', mount: 'flat', f(k, { n = 5, seed = 1, R = 0.35 }) { const r = kaguRandom(seed); for (let i = 0; i < n; i++) { const x = (r() - 0.5) * 2 * R, z = (r() - 0.5) * 2 * R; if (i % 3 === 2) { k.c(0.15, 0.15, 0.004, x, i * 0.004, z, BLACK, 12); k.c(0.045, 0.045, 0.005, x, i * 0.004, z, '#e06a3b', 8); } else k.b(0.31, 0.004, 0.31, x, i * 0.004, z, pick(r, BOOK), [0, r() * 3, 0]); } } },
  books: { n: '本の山', f(k, { n = 6, seed = 1, s = 1 }) { const r = kaguRandom(seed); let y = 0; for (let i = 0; i < n; i++) { const h = (0.022 + r() * 0.03) * s; k.b((0.15 + r() * 0.07) * s, h, (0.21 + r() * 0.07) * s, (r() - 0.5) * 0.04, y, (r() - 0.5) * 0.04, pick(r, BOOK), [0, (r() - 0.5) * 0.9, 0]); y += h; } } },
  papers: { n: '散らばった紙', mount: 'flat', f(k, { n = 7, seed = 1, R = 0.35, cs = [WHITE] }) { const r = kaguRandom(seed); for (let i = 0; i < n; i++) k.b(0.21, 0.002, 0.29, (r() - 0.5) * 2 * R, i * 0.002, (r() - 0.5) * 2 * R, cs[i % cs.length], [0, r() * 6, 0]); } },
  cat: { n: 'ねこ', f(k, { c = '#4a4a52', c2 = '#f1ede4' }) { k.s(0.15, 0, 0.1, 0, c, [1.35, 0.66, 0.85]); k.s(0.085, 0.17, 0.13, 0.05, c); for (const s of [-1, 1]) k.place(new THREE.ConeGeometry(0.03, 0.06, 4), c, 0.17 + s * 0.045, 0.215, 0.05); k.s(0.035, 0.2, 0.11, 0.115, c2); k.t([-0.17, 0.05, 0.03], [-0.08, 0.04, 0.17], 0.024, c); k.t([-0.08, 0.04, 0.17], [0.06, 0.035, 0.17], 0.02, c); } },
  dog: { n: 'いぬ', f(k, { c = '#c99a62', c2 = '#7b5537', bed = '#7f95b8' }) { k.c(0.38, 0.4, 0.1, 0, 0, 0, bed, 10); k.s(0.2, -0.03, 0.18, 0, c, [1.4, 0.6, 0.85]); k.s(0.11, 0.22, 0.2, 0.08, c); k.b(0.1, 0.06, 0.08, 0.31, 0.14, 0.11, c2); for (const s of [-1, 1]) k.b(0.03, 0.1, 0.06, 0.2, 0.15, 0.08 + s * 0.11, c2); k.t([-0.26, 0.17, 0], [-0.3, 0.16, 0.17], 0.025, c); } },

  // ── 子どものもの
  blocks: { n: 'つみき', f(k, { n = 12, seed = 1, R = 0.35 }) { const r = kaguRandom(seed), cs = ['#e8604c', '#4b93c9', '#f1c03f', '#5fae74']; for (let i = 0; i < n; i++) { const x = (r() - 0.5) * 2 * R, z = (r() - 0.5) * 2 * R, a = r() * 3, q = pick(r, cs); if (i % 4 === 3) k.c(0.028, 0.028, 0.07, x, 0, z, q, 7); else if (i % 4 === 2) k.b(0.12, 0.03, 0.05, x, 0, z, q, [0, a, 0]); else k.b(0.055, 0.055, 0.055, x, 0, z, q, [0, a, 0]); } k.b(0.07, 0.07, 0.07, 0, 0, 0, cs[0]); k.b(0.07, 0.07, 0.07, 0.01, 0.07, 0, cs[1], [0, 0.4, 0]); k.b(0.07, 0.07, 0.07, 0, 0.14, 0, cs[2], [0, 0.9, 0]); } },
  ball: { n: 'ボール', f(k, { r = 0.12, c = '#e2783a' }) { k.s(r, 0, r, 0, c, [1, 1, 1], 1); } },
  teddy: { n: 'ぬいぐるみ', f(k, { c = '#b98357', c2 = '#e8cfa8', s = 1 }) { k.s(0.11 * s, 0, 0.12 * s, 0, c); k.s(0.085 * s, 0, 0.28 * s, 0, c); k.s(0.035 * s, 0, 0.265 * s, 0.075 * s, c2); for (const t of [-1, 1]) { k.s(0.034 * s, t * 0.065 * s, 0.355 * s, 0, c); k.s(0.045 * s, t * 0.075 * s, 0.045 * s, 0.1 * s, c, [1, 1, 1.4]); k.s(0.036 * s, t * 0.115 * s, 0.17 * s, 0.03 * s, c, [1, 1.5, 1]); } } },
  train: { n: '電車のおもちゃ', mount: 'flat', f(k, { r = 0.42 }) { const n = 12; for (let i = 0; i < n; i++) { const a = i * 6.283 / n; k.b(0.09, 0.012, r * 0.5, Math.cos(a) * r, 0, Math.sin(a) * r, i % 2 ? '#4b93c9' : '#5fa3d6', [0, -a, 0]); } ['#e8604c', '#f4f2ec', '#5fae74'].forEach((c, i) => { const a = 0.6 + i * 0.36; k.b(0.055, 0.07, 0.13, Math.cos(a) * r, 0.012, Math.sin(a) * r, c, [0, -a, 0]); }); } },
  tent: { n: '子どものテント', f(k, { w = 0.95, h = 1.35, c = '#f0e2c4', c2 = '#e8604c' }) {
    const a = w / 2, T = [0, h, 0], P = [[-a, 0, a], [a, 0, a], [a, 0, -a], [-a, 0, -a]], L = (p, q, t) => p.map((v, i) => v + (q[i] - v) * t);
    k.p([P[1], P[2], T], c); k.p([P[2], P[3], T], c2); k.p([P[3], P[0], T], c);
    const m0 = L(P[0], P[1], 0.28), m1 = L(P[0], P[1], 0.72), top = L([0, 0, a], T, 0.68);   // 正面は入口を開ける
    k.p([P[0], m0, top, T], c2); k.p([m1, P[1], T, top], c2);
    P.forEach(p => k.t(p, L(p, T, 1.12), 0.012, WOOD));
    k.b(w * 0.8, 0.04, w * 0.8, 0, 0, 0, '#7fb7be');
  } },
  stroller: { n: 'ベビーカー', f(k, { c = '#3e6f8e' }) { for (const x of [-1, 1]) { for (const z of [-0.3, 0.3]) k.ring(0.1, 0.02, x * 0.22, 0.12, z, BLACK, [0, Math.PI / 2, 0], 8); k.t([x * 0.21, 0.12, 0.3], [x * 0.21, 0.98, -0.4], 0.014, STEEL); k.t([x * 0.21, 0.12, -0.3], [x * 0.21, 0.55, 0.12], 0.014, STEEL); } k.t([-0.21, 0.98, -0.4], [0.21, 0.98, -0.4], 0.02, BLACK); k.b(0.4, 0.06, 0.36, 0, 0.42, 0.06, c); k.b(0.4, 0.45, 0.05, 0, 0.44, -0.13, c, [-0.25, 0, 0]); k.c(0.24, 0.24, 0.4, 0, 0.62, -0.08, c, 6, [0, 0, Math.PI / 2]); } },
  backpack: { n: 'リュック', f(k, { c = '#c23b36', hard = false }) { k.b(0.26, 0.32, 0.17, 0, 0, 0, c); k.b(0.262, hard ? 0.24 : 0.12, 0.03, 0, hard ? 0.07 : 0.04, 0.09, hard ? '#a8302c' : BLACK); k.c(0.085, 0.085, 0.26, 0, 0.19, 0, c, 7, [0, 0, Math.PI / 2]); for (const s of [-1, 1]) k.b(0.035, 0.28, 0.03, s * 0.07, 0.02, -0.1, BLACK); } },

  // ── 生活感
  clothes: { n: '脱いだ服', f(k, { cs = CLOTH, n = 4, R = 0.26, seed = 1 }) { heap(k, kaguRandom(seed), n, R, cs); } },
  socks: { n: 'くつ下', mount: 'flat', f(k, { c = WHITE, seed = 1 }) { const r = kaguRandom(seed); for (let i = 0; i < 2; i++) { const x = (i - 0.5) * 0.25, a = r() * 6; k.b(0.075, 0.025, 0.16, x, 0, 0, c, [0, a, 0]); k.b(0.075, 0.025, 0.1, x + Math.sin(a + 1.2) * 0.07, 0, Math.cos(a + 1.2) * 0.07, c, [0, a + 1.2, 0]); } } },
  laundry: { n: '洗濯かご', f(k, { c = '#dfe6ea', cs = CLOTH, full = true, seed = 1 }) { k.c(0.26, 0.2, 0.36, 0, 0, 0, c, 9); k.c(0.275, 0.275, 0.03, 0, 0.34, 0, c, 9); if (full) heap(k, kaguRandom(seed), 5, 0.26, cs, 0.34); } },
  dryrack: { n: '室内物干し', f(k, { w = 1, d = 0.55, h = 1, cs = CLOTH, c = STEEL }) { for (const x of [-1, 1]) { k.t([x * w / 2, 0, -d / 2], [x * w / 2, h, d / 2], 0.012, c); k.t([x * w / 2, 0, d / 2], [x * w / 2, h, -d / 2], 0.012, c); } for (let i = 0; i < 4; i++) { const z = -d / 2 + i * d / 3; k.t([-w / 2, h, z], [w / 2, h, z], 0.009, c); let x = -w / 2 + 0.08 + (i % 2) * 0.05; for (let j = 0; x < w / 2 - 0.2; j++) { const cw = 0.16 + ((i * 3 + j * 5) % 4) * 0.05, ch = 0.3 + ((i + j * 2) % 3) * 0.13; if (x + cw > w / 2) break; k.mess(() => k.b(cw, ch, 0.02, x + cw / 2, h - ch, z, cs[(i * 2 + j) % cs.length])); x += cw + 0.03; } } } },
  rail: { n: 'ハンガーラック', f(k, { w = 1.2, h = 1.55, cs = CLOTH, n = 11, c = BLACK }) { for (const s of [-1, 1]) { k.t([s * w / 2, 0.03, 0], [s * w / 2, h, 0], 0.015, c); k.b(0.04, 0.04, 0.45, s * w / 2, 0, 0, c); } k.t([-w / 2, h, 0], [w / 2, h, 0], 0.015, c); k.b(w, 0.02, 0.4, 0, 0.12, 0, c); for (let i = 0; i < n; i++) garment(k, -w / 2 + 0.1 + i * (w - 0.2) / (n - 1) , h, 0, cs[i % cs.length], i % 4 === 1); } },
  shoes: { n: 'くつ', f(k, { cs = ['#31394d'], messy = false, seed = 1 }) { const r = kaguRandom(seed); const keep = Math.ceil(cs.length / 2); cs.forEach((c, i) => { k.messy = i >= keep; for (const s of [-1, 1]) { const x = (i - (cs.length - 1) / 2) * 0.27 + s * 0.055 * (messy ? 1.25 : 1), z = messy ? (r() - 0.5) * 0.18 : 0, a = messy ? (r() - 0.5) * 1.1 : 0; k.b(0.085, 0.05, 0.25, x, 0, z, c, [0, a, 0]); k.b(0.08, 0.05, 0.12, x - Math.sin(a) * 0.06, 0.05, z - Math.cos(a) * 0.06, c, [0, a, 0]); } }); k.messy = false; } },
  box: { n: '段ボール箱', f(k, { w = 0.42, h = 0.3, d = 0.32, c = '#c9a274', open = false }) { k.b(w, h, d, 0, 0, 0, c); if (open) { for (const s of [-1, 1]) { k.b(w, 0.008, d * 0.45, 0, h + d * 0.13, s * (d / 2 + d * 0.13), c, [s * 0.7, 0, 0]); } k.b(w - 0.03, 0.01, d - 0.03, 0, h - 0.004, 0, '#6d5236'); } else k.b(0.05, 0.004, d + 0.004, 0, h, 0, '#e6d2a4'); } },
  trashbag: { n: 'ごみ袋', f(k, { c = '#dfe6ea' }) { k.s(0.22, 0, 0.17, 0, c, [1, 0.85, 1]); k.place(new THREE.ConeGeometry(0.08, 0.14, 6), c, 0, 0.38, 0, [Math.PI, 0, 0]); } },
  bin: { n: 'ごみ箱', f(k, { c = '#8a9096', full = false }) { k.c(0.14, 0.11, 0.32, 0, 0, 0, c, 8); if (full) for (let i = 0; i < 4; i++) k.s(0.06, Math.cos(i * 1.7) * 0.06, 0.33 + i * 0.015, Math.sin(i * 1.7) * 0.06, WHITE); } },
  basket: { n: 'かご', f(k, { r = 0.2, h = 0.3, c = '#c79a5c', c2 = '#8c3b32' }) { k.c(r, r * 0.8, h * 0.4, 0, 0, 0, c, 9); k.c(r * 1.04, r, h * 0.2, 0, h * 0.4, 0, c2, 9); k.c(r * 0.98, r * 1.04, h * 0.4, 0, h * 0.6, 0, c, 9); k.c(r * 0.86, r * 0.86, 0.005, 0, h, 0, '#5b4636', 9); } },
  brasspot: { n: '真鍮のつぼ', f(k, { r = 0.15, c = '#d3a84c' }) { k.c(r, r * 0.55, r * 0.8, 0, 0, 0, c, 9); k.c(r * 0.5, r, r * 0.55, 0, r * 0.8, 0, c, 9); k.c(r * 0.66, r * 0.5, r * 0.28, 0, r * 1.35, 0, c, 9); } },
  umbrellas: { n: 'かさ立て', f(k, { cs = ['#2f5d7c', '#e8604c'] }) { k.c(0.12, 0.12, 0.42, 0, 0, 0, STEEL, 8); cs.forEach((c, i) => { const a = i * 2.4; k.t([0, 0.05, 0], [Math.cos(a) * 0.09, 0.72, Math.sin(a) * 0.09], 0.028, c, 6); k.t([Math.cos(a) * 0.09, 0.72, Math.sin(a) * 0.09], [Math.cos(a) * 0.1, 0.85, Math.sin(a) * 0.1], 0.012, DARK, 5); }); } },
  shrine: { n: '家庭の祭壇', f(k, { c = '#d9743a', c2 = '#f3e2b8' }) { k.b(0.5, 0.65, 0.34, 0, 0, 0, DARK); k.b(0.46, 0.04, 0.32, 0, 0.65, 0, c); for (const s of [-1, 1]) k.c(0.02, 0.025, 0.36, s * 0.19, 0.69, 0.1, c2, 6); k.b(0.44, 0.36, 0.02, 0, 0.69, -0.13, c2); k.b(0.46, 0.04, 0.3, 0, 1.05, 0, c); k.c(0.02, 0.24, 0.2, 0, 1.09, 0, c, 4, [0, 0.785, 0]); k.c(0.03, 0.03, 0.12, 0, 0.69, -0.03, '#d3a84c', 6); for (const s of [-1, 1]) { k.c(0.025, 0.015, 0.02, s * 0.1, 0.69, 0.07, '#d3a84c', 6); k.glow(() => k.place(new THREE.ConeGeometry(0.01, 0.035, 5), '#ffb84a', s * 0.1, 0.73, 0.07)); } } },
};

KAGU.doormat = { ...KAGU.rug, n: '玄関マット' };

function lanternBody(k, y, c, light) {
  k.c(0.1, 0.12, 0.04, 0, y, 0, c, 6); k.glow(() => k.c(0.105, 0.09, 0.22, 0, y + 0.04, 0, light, 6));
  for (let i = 0; i < 6; i++) { const a = i * 1.0472; k.t([Math.sin(a) * 0.1, y + 0.03, Math.cos(a) * 0.1], [Math.sin(a) * 0.115, y + 0.27, Math.cos(a) * 0.115], 0.008, c, 4); }
  k.c(0.02, 0.14, 0.13, 0, y + 0.26, 0, c, 6);
}
// たるんだひも：区間ごとの両端の点
function swag(w, sag, n) {
  const P = i => { const t = i / n; return [-w / 2 + t * w, -sag * 4 * t * (1 - t), 0.02]; };
  return Array.from({ length: n }, (_, i) => [P(i), P(i + 1)]);
}

export function createKagu(type, options = {}) {
  const def = KAGU[type];
  if (!def) throw new Error('家具がありません: ' + type);
  const k = new Kit();
  def.f(k, options);
  const mesh = new THREE.Mesh(mergeGeometries(k.body), kaguMaterial);
  mesh.name = def.n;
  mesh.castShadow = true;
  mesh.receiveShadow = false;
  mesh.userData.kagu = type;
  if (def.mount) mesh.userData.mount = def.mount;
  if (k.light.length) {
    const g = new THREE.Mesh(mergeGeometries(k.light), kaguGlowMaterial);
    g.name = '光'; g.userData.outline = true;
    mesh.add(g);
  }
  if (k.loose.length) {
    const g = new THREE.Mesh(mergeGeometries(k.loose), kaguMaterial);
    g.name = '散らかり'; g.userData.outline = true; g.userData.mess = true;
    g.castShadow = true; g.receiveShadow = false;
    mesh.add(g);
  }
  return mesh;
}
