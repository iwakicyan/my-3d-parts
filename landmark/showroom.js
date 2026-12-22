import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { createKagu, KAGU, kaguRandom } from '../parts/kagu.js';

// ============================================================
//  モデルルーム — 同じ間取りに、いろんな国の世帯を想定した 10 スタイルの家具を置く（手描きの間取り図とスケッチから）
//  createShowroom({ style, wallColor, floorColor, entryColor, partition, tidy })  … 部屋と家具をまとめたもの
//    createShowroomShell(...)  … 部屋だけ（床・玄関の床・壁 8 枚・天井・スイッチパネル）。userData.setWallColor / setFloorColor / setEntryColor / setFloor / setPartition / setClosed / update(camera)
//    createShowroomKagu(style) … 家具だけ（1 点 = 1 メッシュ）
//    createShowroomNameplate(text) … 表札（外から見て出入口の右わきの外壁）
//    createShowroomExterior({ name }) … 外観だけ（外形の箱・黒い出入口・表札）。中は createShowroom を室内として使う
//  単位は m。原点=床の中心・+y が上・+z が正面（出入口のある側）
//  間取り：一辺 3.88m の正方形 2 つを斜めに 1.04m ずらして重ねた形（左手前と右奥の角が欠ける）。1.5 部屋ぶん・天井 2.8m
//    出入口（幅 1m・高さ 2m・上の角を落とした形）を入った所が玄関（SHOWROOM_ENTRY）。床の色と柄を変え、部屋との境に見切り材を敷く。玄関の右の奥まった所は部屋の続き
// ============================================================

export const SHOWROOM = { O: 2.46, I: 1.42, H: 2.8, T: 0.06, DOOR: { x: -0.19, w: 1, h: 2, cut: 0.27 } };
const { O, I, H, T, DOOR } = SHOWROOM;

// 壁（上から見て時計まわり）。a → b へ、n は部屋の内向き、end は b の角が出ていれば 1・へこんでいれば -1
export const SHOWROOM_WALLS = [
  { key: 'back',   a: [-O, -O], b: [I, -O],  n: [0, 1],  end: 1 },
  { key: 'notchS', a: [I, -O],  b: [I, -I],  n: [-1, 0], end: -1 },
  { key: 'notchF', a: [I, -I],  b: [O, -I],  n: [0, 1],  end: 1 },
  { key: 'right',  a: [O, -I],  b: [O, O],   n: [-1, 0], end: 1 },
  { key: 'front',  a: [O, O],   b: [-I, O],  n: [0, -1], end: 1 },
  { key: 'sideL',  a: [-I, O],  b: [-I, I],  n: [1, 0],  end: -1 },
  { key: 'frontL', a: [-I, I],  b: [-O, I],  n: [0, -1], end: 1 },
  { key: 'left',   a: [-O, I],  b: [-O, -O], n: [1, 0],  end: 1 },
];
// 床を重ならない長方形 3 つに分けたもの [x0, x1, z0, z1]
export const SHOWROOM_RECTS = [[-O, -I, -O, I], [-I, I, -O, O], [I, O, -I, O]];
export const SHOWROOM_ENTRY = [-I, I, I, O];   // 玄関
const ROOM_RECTS = [[-O, -I, -O, I], [-I, I, -O, I], [I, O, -I, O]];   // 玄関をのぞいた床

// ── 10 スタイル
//   床に置く   [種類, x, z, 向き（度。0 で +z、90 で +x を向く）, 設定, 印]
//   壁に掛ける [種類, 壁の名前, 壁に沿った座標（奥・手前の壁は x、左右の壁は z）, 高さ, 設定, 印]
//   印：o = 下にある物の上に載せる（高さは真上から探して決める）／ m = 散らかり（「片づける」で隠れる。載せる高さも同じく探す）
//   段ボール（box で色の指定なし）は印がなくても片づけで隠れる。干した服・くつの半分は家具の中で分けてあり（kagu.js の mess）、同じく隠れる
//   clutter は散らかり具合 0〜5
//   entry は玄関の床：color・pattern・n（横幅に並ぶタイルの数）・dark（checker の暗いほうの明るさ）・sill（見切り材の色）
export const SHOWROOM_STYLES = [
  {
    id: 'berlin', flag: '🇩🇪', name: 'ベルリンのひとり暮らし', people: '1人', clutter: 0,
    note: '持ち物を絞ったミニマリスト。ベッド・机・明かりだけ', wall: '#f3f2ee', floor: '#c9c7c1', pattern: 'plain',
    entry: { color: '#85898b', pattern: 'tile', n: 11, sill: '#2b2d33' },
    items: [
      ['doormat', -0.19, 2.15, 0, { w: 0.8, d: 0.45, c: '#2b2d33' }],
      ['bed', -1.4, -1.72, 90, { w: 1.2, h: 0.24, head: 0, c: '#d9c7a8', cover: '#a9b0b3' }],
      ['floorlamp', -2.2, -0.85, 0, { h: 1.45 }],
      ['table', 2.08, 0, -90, { w: 1.4, d: 0.7, c: '#e6d8be', leg: '#2b2d33' }],
      ['chair', 1.42, 0, 90, { c: '#2b2d33' }],
      ['laptop', 2.05, 0, -90, {}, 'o'], ['mug', 2.0, 0.36, 0, { c: '#2b2d33' }, 'o'],
      ['plant', 2.15, 1.25, 0, { h: 1.05, kind: 'snake', pot: '#f3f2ee' }],
      ['hooks', 'sideL', 1.95, 1.65, { w: 0.5 }], ['shoes', -1.1, 2.24, 0, { cs: ['#2b2d33'] }],
    ],
  },
  {
    id: 'copenhagen', flag: '🇩🇰', name: 'コペンハーゲンの共働きカップル', people: '2人', clutter: 1,
    note: '丸テーブルと低い明かり。自転車も部屋の中', wall: '#e4e6e1', floor: '#d9bf98', pattern: 'plank',
    entry: { color: '#93a3a1', pattern: 'tile', n: 11, sill: '#dcc3a0' },
    items: [
      ['doormat', -0.19, 2.15, 0, { w: 0.8, d: 0.45, c: '#c9b48c', c2: '#7d8f92' }],
      ['rug', -1.25, -0.75, 0, { w: 1.9, d: 1.3, c: '#ece6d8', c2: '#9fb0ad' }],
      ['sofa', -1.35, -2.01, 0, { w: 1.9, c: '#7d8f92', leg: '#dcc3a0', cush: ['#e3b455', '#ece6d8', '#c98b72'], throwC: '#e9d9c3' }],
      ['roundtable', -1.25, -0.85, 0, { r: 0.38, h: 0.4, c: '#dcc3a0' }],
      ['candle', -1.35, -0.8, 0, {}, 'o'], ['books', -1.1, -0.95, 20, { n: 3, seed: 4 }, 'o'],
      ['roundchair', -1.95, 0.35, 140, {}], ['stool', -2.15, -1.15, 0, { h: 0.42, c: '#dcc3a0' }], ['tablelamp', -2.15, -1.15, 0, { c: '#d9694a' }, 'o'],
      ['shelf', 0.88, -2.29, 0, { w: 0.95, h: 1.2, n: 3, c: '#dcc3a0', seed: 7, load: 1 }], ['vase', 0.7, -2.29, 0, { c: '#7fa3bd' }, 'o'],
      ['floorlamp', 0.02, -2.2, 0, { h: 1.55, shade: '#fbf1da' }],
      ['roundtable', 1.42, 0, 0, { r: 0.52, c: '#f4f2ec', leg: '#dcc3a0' }],
      ['roundchair', 0.72, 0, 90, {}], ['roundchair', 2.13, 0, -90, {}], ['roundchair', 1.42, -0.72, 0, { c: '#3f6b62' }],
      ['pendant', 1.42, 0, 0, { drop: 1.25, r: 0.24, c: '#d9694a' }],
      ['mug', 1.3, 0.12, 0, { n: 2, c: '#7fa3bd' }, 'o'], ['fruit', 1.55, -0.12, 0, { c: '#a9c25a', basket: '#e8dcc0' }, 'o'],
      ['bicycle', 2.17, 1.6, 90, { c: '#3f7f86' }],
      ['plant', -2.15, 1.1, 0, { h: 1.2, seed: 3, pot: '#ece6d8' }], ['plant', 1.65, 2.2, 0, { h: 0.6, seed: 5, pot: '#c98b72' }],

      ['hooks', 'sideL', 1.95, 1.48, {}], ['shoes', -1.05, 2.24, 0, { cs: ['#f4f2ec', '#5a4032'] }],
      ['socks', -0.45, -0.35, 0, { c: '#d98b7b' }, 'm'],
    ],
  },
  {
    id: 'marrakech', flag: '🇲🇦', name: 'マラケシュの夫婦とおばあちゃん', people: '3人', clutter: 1,
    note: '壁ぞいの低いソファで真鍮の台を囲む。客をもてなす部屋', wall: '#e3b998', floor: '#b9694a', pattern: 'checker',
    entry: { color: '#3f9490', pattern: 'checker', n: 22, dark: 0.6, sill: '#5a4032' },
    items: [
      ['lowseat', -0.52, -2.07, 0, { w: 3.8 }], ['lowseat', -2.07, -0.4, 90, { w: 2.5 }],
      ['rug', -0.35, -0.6, 0, { w: 2.2, d: 1.6, c: '#8c3b32', c2: '#e3b455', medal: true }],
      ['roundtable', -0.45, -0.7, 0, { r: 0.45, h: 0.36, c: '#d3a84c', leg: '#5a4032', tray: true }],
      ['teaset', -0.5, -0.72, 0, { c: '#d9dde0' }, 'o'], ['tray', -0.2, -0.6, 0, { r: 0.12 }, 'o'],
      ['pouf', 0.5, -0.45, 0, {}], ['pouf', 0.05, 0.4, 0, { c: '#e8d8b8', c2: '#c06a3d' }], ['pouf', -0.85, 0.3, 0, { c: '#2f6f73', c2: '#e3b455' }],
      ['lantern', -0.45, -0.7, 0, { drop: 1.05 }], ['floorlantern', 1.15, -1.25, 0, {}], ['floorlantern', 0.92, -1.42, 0, { light: '#ff9d6a' }],
      ['cabinet', 2.23, 0.1, -90, { w: 1.3, h: 0.85, c: '#5a4032', door: '#2f6f73', n: 4, knob: '#d3a84c' }],
      ['dishes', 2.23, -0.3, 0, { n: 5 }, 'o'], ['brasspot', 2.23, 0.12, 0, {}, 'o'], ['vase', 2.23, 0.5, 0, { c: '#a83f39', flower: '#e98fa0' }, 'o'],
      ['plant', 2.1, 2.1, 0, { h: 1.6, kind: 'palm', pot: '#2f6f73', seed: 2 }], ['basket', 2.18, 1.2, 0, { c2: '#2f6f73' }], ['basket', 1.72, 2.2, 0, { r: 0.16, h: 0.45 }],
      ['mirror', 'left', -0.4, 1.6, {}],
      ['rug', 0.55, 1.95, 0, { w: 1.3, d: 0.7, c: '#e3b455', c2: '#8c3b32', stripes: 5 }], ['shoes', -0.95, 2.24, 0, { cs: ['#e3b455', '#a83f39', '#5a4032'] }],
      ['clothes', -2.0, 0.55, 0, { cs: ['#2f6f73', '#e8d8b8'], n: 2, R: 0.22 }, 'm'],
    ],
  },
  {
    id: 'nairobi', flag: '🇰🇪', name: 'ナイロビの若い夫婦と赤ちゃん', people: '3人', clutter: 2,
    note: '応接セットの真ん中に赤ちゃんの場所ができた', wall: '#f0dcb4', floor: '#dcd2c0', pattern: 'tile',
    entry: { color: '#b5654a', pattern: 'tile', n: 11, sill: '#7a4a32' },
    items: [
      ['doormat', -0.19, 2.15, 0, { w: 0.8, d: 0.45, c: '#c79a5c', c2: '#2f5d50' }],
      ['rug', -0.6, -0.55, 0, { w: 1.7, d: 1.3, c: '#2f5d50', c2: '#f0b43c', stripes: 4 }],
      ['sofa', -1.2, -2.01, 0, { w: 1.9, c: '#8c3f33', cush: ['#f0b43c', '#2f5d50', '#f0b43c'], throwC: '#f4f2ec' }],
      ['sofa', -2.01, -0.35, 90, { w: 1.4, c: '#8c3f33', cush: ['#2f5d50', '#f0b43c'] }],
      ['table', -0.55, -0.6, 0, { w: 0.95, d: 0.5, h: 0.42, c: '#7a4a32' }],
      ['teaset', -0.65, -0.6, 0, { c: '#d95a4e', glass: '#f4f2ec', n: 3 }, 'o'], ['tissue', -0.25, -0.5, 25, { c: '#f0b43c' }, 'o'],
      ['crib', 0.78, -2.1, 0, {}], ['teddy', 0.5, -2.1, 20, { s: 0.7 }, 'o'],
      ['cabinet', 2.23, -0.15, -90, { w: 1.4, h: 0.5, c: '#7a4a32', door: '#96603f' }], ['tv', 2.25, -0.15, -90, { w: 1.05, on: '#6fa88c' }, 'o'], ['speaker', 2.28, 0.78, -90, { w: 0.24, h: 0.6 }],
      ['roundrug', 0.75, 0.35, 0, { r: 0.6, cs: ['#f3c969', '#f4f2ec', '#7fb7be'] }], ['blocks', 0.75, 0.35, 0, { n: 9, R: 0.4, seed: 3 }, 'm'], ['ball', 1.2, 0.75, 0, { r: 0.11, c: '#e8604c' }, 'm'], ['teddy', 0.45, 0.65, -30, { c: '#c9a274' }, 'm'],
      ['basket', 2.15, 1.35, 0, {}], ['basket', 2.18, 1.8, 0, { r: 0.17, h: 0.36, c2: '#2f5d50' }], ['laundry', 1.85, 2.15, 0, { cs: ['#ffffff', '#f3c969', '#9ec9d3', '#f0c9b8'] }],
      ['plant', -2.15, 1.1, 0, { h: 1.1, kind: 'snake', pot: '#c06a3d' }],
      ['clock', 'left', -0.35, 1.8, {}],
      ['stroller', 1.45, 1.38, 139, {}], ['shoes', -0.95, 2.24, 0, { cs: ['#5a4032', '#f4f2ec'] }],
      ['clothes', -1.88, -0.35, 0, { n: 3, R: 0.2, cs: ['#ffffff', '#9ec9d3', '#f3c969'] }, 'm'], ['bottle', -0.2, -0.75, 0, { c: '#e9f0f2' }, 'm'], ['socks', -0.2, 0.55, 0, { c: '#9ec9d3' }, 'm'],
    ],
  },
  {
    id: 'jaipur', flag: '🇮🇳', name: 'ジャイプールの三世代', people: '5人', clutter: 2,
    note: '天井から下がるぶらんこ、祭壇、仕立て仕事のミシン', wall: '#7cc0b4', floor: '#d8c3a5', pattern: 'checker',
    entry: { color: '#d08a72', pattern: 'tile', n: 11, sill: '#8a5a3a' },
    items: [
      ['charpai', -1.92, -1.45, 0, {}], ['sofa', -0.5, -2.01, 0, { w: 1.5, c: '#c4576b', cush: ['#f0b43c', '#2f8f83', '#f0b43c'] }],
      ['cabinet', 0.92, -2.21, 0, { w: 0.92, h: 1.85, d: 0.46, c: '#8b9aa3', door: '#a3b1b8', n: 2, leg: 0.08 }], ['box', 0.75, -2.21, 0, { w: 0.4, h: 0.25, c: '#c4576b' }, 'o'],
      ['rug', -0.3, -0.45, 0, { w: 2, d: 1.5, c: '#a83f5a', c2: '#f0b43c', medal: true }],
      ['table', -0.3, -0.5, 0, { w: 0.85, d: 0.5, h: 0.3, c: '#8a5a3a' }], ['tray', -0.52, -0.5, 0, {}, 'o'], ['teaset', -0.12, -0.5, 0, { c: '#d3a84c', glass: '#e0a878', n: 3 }, 'o'],
      ['zabuton', -0.3, 0.12, 0, { c: '#f0b43c' }], ['zabuton', 0.55, -0.45, 0, { c: '#2f8f83' }], ['zabuton', -1.1, 0.0, 15, { c: '#e06a3b' }],
      ['fan', -0.3, -0.45, 0, {}], ['jhula', 1.7, 0.25, -90, {}],
      ['shrine', 1.95, -1.23, 0, {}], ['marigold', 'notchF', 1.94, 2.05, { w: 0.8, n: 10 }], ['marigold', 'back', -0.5, 2.2, { w: 1.9 }],
      ['cabinet', -1.93, 1.19, 180, { w: 0.95, h: 0.5, c: '#8a5a3a', door: '#a9744c', n: 2 }], ['tv', -1.93, 1.22, 180, { w: 0.85, on: '#d98a4a' }, 'o'],
      ['table', 1.95, 2.17, 180, { w: 0.9, d: 0.48, c: '#8a5a3a' }], ['sewing', 1.95, 2.17, 180, {}, 'o'], ['stool', 1.95, 1.7, 0, { c: '#c4576b' }],
      ['brasspot', 2.24, 1.12, 0, { r: 0.17 }], ['brasspot', 1.62, 1.5, 0, { r: 0.11 }],
      ,
      ['shoes', -0.7, 1.75, 0, { cs: ['#5a4032', '#d3a84c', '#c4576b', '#31394d'], messy: true, seed: 3 }], ['umbrellas', -1.22, 2.25, 0, {}],
      ['clothes', 2.2, 2.12, 0, { cs: ['#f0b43c', '#c4576b', '#2f8f83'], n: 3, R: 0.13 }, 'm'], ['clothes', 1.62, 1.12, 0, { cs: ['#e06a3b', '#f0b43c'], n: 3, R: 0.2, seed: 5 }, 'm'], ['clothes', -1.9, -0.95, 0, { cs: ['#7fa3bd', '#f4f2ec'], n: 2, R: 0.22 }, 'm'],
      ['papers', 0.2, 0.45, 0, { n: 4, R: 0.22, seed: 6 }, 'm'],
    ],
  },
  {
    id: 'saopaulo', flag: '🇧🇷', name: 'サンパウロのルームシェア', people: '2人', clutter: 3,
    note: 'ハンモックと緑とレコード。昨日の夜のまま', wall: '#f2c14e', floor: '#a8754c', pattern: 'plank',
    entry: { color: '#f0ebdd', pattern: 'checker', n: 22, dark: 0.3, sill: '#7a4a32' },
    items: [
      ['doormat', -0.19, 2.15, 0, { w: 0.8, d: 0.45, c: '#2f8f83', c2: '#e9b23f', stripes: 5 }],
      ['hammock', -1.95, -0.35, 90, {}],
      ['shelf', -1.75, -2.29, 0, { w: 1.2, h: 1.7, n: 4, seed: 12, c: '#7a4a32' }],
      ['speaker', -0.92, -2.28, 0, {}], ['cabinet', -0.12, -2.22, 0, { w: 1.15, h: 0.58, d: 0.42, c: '#7a4a32', door: '#2f8f83' }], ['speaker', 0.68, -2.28, 0, {}],
      ['turntable', -0.35, -2.22, 0, {}, 'o'], ['tablelamp', 0.25, -2.24, 0, { c: '#e06a3b' }, 'o'],
      ['plant', 1.1, -2.12, 0, { h: 1.65, kind: 'palm', pot: '#e06a3b', seed: 4 }],
      ['roundrug', 0.2, -0.5, 0, { r: 0.95 }], ['table', 0.3, -0.5, 90, { w: 0.9, d: 0.55, h: 0.32, c: '#c99a62', t: 0.09 }],
      ['sofa', 2.01, -0.3, -90, { w: 1.7, c: '#2f7f78', cush: ['#e9b23f', '#e06a3b', '#d94f70'], throwC: '#f3ead6' }],
      ['guitar', 2.1, 0.9, -100, {}], ['drum', 1.75, 1.2, 0, {}], ['drum', 2.2, 1.35, 0, { r: 0.14, h: 0.34, c: '#7a4a32', band: '#e9b23f' }],
      ['plant', -2.2, 1.16, 0, { h: 1, seed: 6, pot: '#f3ead6' }], ['plant', -1.72, 1.2, 0, { h: 0.55, kind: 'cactus', pot: '#2f8f83' }],
      ['plant', 2.15, 2.15, 0, { h: 1.4, kind: 'palm', pot: '#f3ead6', seed: 8 }], ['plant', 1.68, 2.22, 0, { h: 0.7, seed: 9, pot: '#d94f70' }], ['plant', 2.2, 1.73, 0, { h: 0.5, kind: 'snake', pot: '#e9b23f' }],
      ['hangplant', -2.15, -1.6, 0, { drop: 0.6 }], ['hangplant', 1.15, 1.1, 0, { drop: 0.7, seed: 3, pot: '#e06a3b' }], ['hangplant', -1.2, 1.15, 0, { drop: 0.55, seed: 7 }],
      ['bunting', 'back', -0.5, 2.45, { w: 3.4, n: 16 }],
      ['bottle', 0.25, -0.75, 0, { n: 3 }, 'm'], ['cans', 0.35, -0.35, 0, { n: 4, seed: 2, cs: ['#e9b23f', '#d95a4e'] }, 'm'], ['bowl', 0.2, -0.52, 30, { c: '#2f8f83', food: '#d98b4a' }, 'm'],
      ['records', -0.45, -1.5, 0, { n: 7, R: 0.4, seed: 3 }, 'm'], ['clothes', -0.75, 0.55, 0, { cs: ['#d94f70', '#f3ead6', '#2f5d7c'], seed: 2 }, 'm'], ['clothes', 1.95, 0.2, 0, { cs: ['#e06a3b', '#5b7fa6'], n: 3, R: 0.22, seed: 8 }, 'm'],
      ['books', 1.0, -1.5, 30, { n: 4, seed: 5 }, 'm'], ['cans', 0.95, 0.35, 0, { n: 3, seed: 7 }, 'm'], ['papers', 0.55, 0.75, 0, { n: 5, R: 0.25, cs: ['#f3ead6', '#7fb7be'] }, 'm'],
      ['shoes', 0.85, 1.85, 30, { cs: ['#d94f70', '#f4f2ec', '#e9b23f'], messy: true, seed: 5 }], ['hooks', 'sideL', 1.95, 1.65, {}],
    ],
  },
  {
    id: 'paris', flag: '🇫🇷', name: 'パリの物書きとねこ', people: '1人と1匹', clutter: 3,
    note: '本棚からあふれた本が床に積まれていく', wall: '#5f7f78', floor: '#a9804f', pattern: 'plank',
    entry: { color: '#efe9dc', pattern: 'checker', n: 11, dark: 0.12, sill: '#6d4a34' },
    items: [
      ['doormat', -0.19, 2.15, 0, { w: 0.8, d: 0.45, c: '#a98a5c' }],
      ['shelf', -1.87, -2.29, 0, { w: 1.1, h: 2.35, n: 7, fill: 'books', seed: 21, c: '#6d4a34' }], ['shelf', -0.74, -2.29, 0, { w: 1.1, h: 2.35, n: 7, fill: 'books', seed: 22, c: '#6d4a34' }], ['shelf', 0.39, -2.29, 0, { w: 1.1, h: 2.35, n: 7, fill: 'books', seed: 23, c: '#6d4a34' }],
      ['bed', -1.97, 0.38, 0, { w: 0.9, l: 1.9, h: 0.26, head: 0.3, c: '#6d4a34', cover: '#b5483a', messy: true }], ['cat', -1.9, 0.95, 60, {}, 'o'],
      ['rug', -0.05, -0.35, 0, { w: 2.1, d: 1.4, c: '#8c3b32', c2: '#d8b98a', medal: true }],
      ['sofa', -0.75, -1.05, 25, { w: 0.85, d: 0.78, seats: 1, c: '#c59a4a', cush: ['#5f7f78'] }], ['roundtable', 0.1, -1.25, 0, { r: 0.24, h: 0.5, c: '#6d4a34' }], ['bottle', 0.05, -1.3, 0, { c: '#4a2030' }, 'o'], ['mug', 0.17, -1.17, 0, {}, 'o'],
      ['arclamp', -1.55, -1.5, -20, { h: 1.75, reach: 0.65, c: '#c9a24a' }],
      ['desk', 2.13, 0, -90, { w: 1.4, d: 0.6, c: '#6d4a34' }], ['chair', 1.55, -0.05, 90, { c: '#6d4a34', seat: '#b5483a', back: 'bars' }],
      ['typewriter', 2.08, -0.05, -90, {}, 'o'], ['tablelamp', 2.22, 0.5, 0, {}, 'o'], ['books', 2.2, -0.5, 0, { n: 7, seed: 31 }, 'o'],
      ['cabinet', 1.93, -1.2, 0, { w: 0.75, h: 0.7, d: 0.36, c: '#6d4a34', door: '#7f5a40', n: 2 }], ['turntable', 1.93, -1.2, 0, {}, 'o'],
      ['plant', 2.06, 2.06, 0, { h: 1.35, seed: 11, pot: '#c98b72' }], ['box', 1.67, 1.6, 0, { open: true }],
      ['books', 0.62, -1.62, 10, { n: 11, seed: 41 }, 'm'], ['books', 0.95, -1.45, 40, { n: 6, seed: 42 }, 'm'], ['books', 1.05, -1.95, 0, { n: 14, seed: 43 }, 'm'], ['books', -1.2, 0.95, 20, { n: 9, seed: 44 }, 'm'], ['books', -1.2, 0.45, -15, { n: 4, seed: 45 }, 'm'],
      ['books', 2.2, 1.05, 0, { n: 13, seed: 46 }, 'm'], ['books', 1.8, 1.15, 30, { n: 8, seed: 47 }, 'm'], ['books', 0.35, 0.8, 50, { n: 3, seed: 48 }, 'm'],
      ['papers', 1.35, 0.6, 0, { n: 8, R: 0.35, seed: 5 }, 'm'], ['papers', 0.75, -0.45, 0, { n: 4, R: 0.3, seed: 8 }, 'm'], ['bin', 1.45, -0.68, 0, { full: true, c: '#c9a24a' }],
      ['hooks', 'sideL', 1.95, 1.65, {}], ['umbrellas', -1.2, 2.25, 0, { cs: ['#2b2d33'] }], ['shoes', -0.85, 2.24, 0, { cs: ['#5a4032'] }],
    ],
  },
  {
    id: 'seoul', flag: '🇰🇷', name: 'ソウルの大学生ワンルーム', people: '1人', clutter: 4,
    note: '試験前。届いた箱と洗濯物とカップ麺', wall: '#e7e8ee', floor: '#cbb596', pattern: 'plank',
    entry: { color: '#aab2ba', pattern: 'tile', n: 22, sill: '#f4f2ec' },
    items: [
      ['bed', -1.4, -1.93, 90, { w: 1, c: '#f4f2ec', head: 0.5, cover: '#6d7fa8', messy: true }],
      ['desk', 0.65, -2.12, 0, { w: 1.4, d: 0.65, c: '#f4f2ec' }], ['pc', 0.5, -2.15, 0, {}, 'o'], ['gamechair', 0.62, -1.35, 160, {}], ['pctower', -0.2, -2.2, 0, {}],
      ['rail', -2.17, 0.25, 90, { w: 1.25, cs: ['#2b2d33', '#6d7fa8', '#e9e4da', '#8a9096', '#d98b7b'], n: 13 }], ['backpack', -2.15, 1.18, 150, { c: '#2b2d33' }],
      ['dryrack', 1.95, 0.0, 90, { w: 1.1, cs: ['#ffffff', '#2b2d33', '#8a9096', '#6d7fa8', '#d98b7b'] }],
      ['table', -0.5, -0.25, 0, { w: 0.8, d: 0.52, h: 0.28, c: '#e6d8be' }], ['zabuton', -0.5, 0.35, 10, { c: '#6d7fa8' }],
      ['fridge', 2.14, -1.09, -90, { h: 1.25 }], ['microwave', 2.14, -1.09, -90, {}, 'o'], ['shelf', 1.82, 2.28, 180, { w: 0.59, h: 1.1, n: 3, c: '#f4f2ec', seed: 33 }],
      ['ledstrip', 'back', 0.65, 1.5, { w: 1.4 }], ['stringlights', 'left', -1.75, 2.1, { w: 1.3, n: 9 }], ['clock', 'right', 0.6, 1.9, { c: '#2b2d33' }],
      ['bowl', -0.6, -0.25, 0, {}, 'm'], ['bowl', -0.3, -0.32, 70, { c: '#f4f2ec', food: '#c2402f' }, 'm'], ['cans', -0.45, -0.1, 0, { n: 3, cs: ['#49a0d0', '#2b2d33'] }, 'm'], ['cans', 1.21, -2.05, 0, { n: 2, cs: ['#5fae74', '#d95a4e'], seed: 6 }, 'm'],
      ['clothes', -0.85, -1.05, 0, { n: 5, cs: ['#2b2d33', '#8a9096', '#e9e4da'] }, 'm'], ['clothes', -1.45, 0.3, 0, { n: 5, seed: 3, cs: ['#6d7fa8', '#e9e4da', '#d98b7b'] }, 'm'], ['clothes', 0.65, -1.33, 0, { n: 3, R: 0.2, seed: 4, cs: ['#8a9096', '#d98b7b'] }, 'm'], ['clothes', 0.35, 0.55, 0, { n: 4, seed: 6, cs: ['#ffffff', '#2b2d33'] }, 'm'],
      ['box', 1.1, 1.1, 15, {}, 'm'], ['box', 0.55, 1.15, -8, { w: 0.35, h: 0.2, d: 0.28 }, 'm'], ['box', 1.1, 1.1, -10, { w: 0.3, h: 0.16, d: 0.22 }, 'm'], ['box', 1.7, 1.3, 25, { w: 0.4, h: 0.35 }, 'm'], ['box', 0.95, 1.8, 5, { w: 0.5, h: 0.38 }, 'm'],
      ['papers', 0.1, -0.75, 0, { n: 9, R: 0.35, seed: 12 }, 'm'], ['books', 0.85, -0.55, 25, { n: 6, seed: 51 }, 'm'], ['books', -1.15, -0.45, 0, { n: 5, seed: 52 }, 'm'], ['trashbag', 1.22, 2.22, 0, {}, 'm'], ['trashbag', -1.65, 1.1, 0, { c: '#cfe3d6' }, 'm'], ['socks', -0.1, 0.95, 0, {}, 'm'], ['socks', 0.9, 0.1, 0, { c: '#2b2d33', seed: 4 }, 'm'], ['bottle', -0.95, 0.75, 0, { n: 3, c: '#4f9a6a' }, 'm'], ['bin', 1.22, -1.55, 0, { full: true }],
      ['shoes', -0.75, 1.75, 0, { cs: ['#f4f2ec', '#2b2d33', '#d95a4e', '#6d7fa8'], messy: true, seed: 8 }], ['umbrellas', -1.22, 2.25, 0, { cs: ['#dfe6ea', '#2b2d33'] }],
    ],
  },
  {
    id: 'austin', flag: '🇺🇸', name: 'オースティンの4人家族', people: '4人といぬ', clutter: 5,
    note: '大きいソファと大きいテレビ。床はぜんぶ遊び場', wall: '#c9d3d6', floor: '#b08a66', pattern: 'plank',
    entry: { color: '#7c7a78', pattern: 'tile', n: 11, sill: '#7a5638' },
    items: [
      ['doormat', -0.19, 2.15, 0, { w: 0.9, d: 0.48, c: '#a98a5c', c2: '#2b2d33' }],
      ['sofa', -1.95, -0.72, 90, { w: 2.2, d: 0.95, c: '#75808a', seats: 3, cush: ['#c23b36', '#ece6d8', '#2f5d7c', '#ece6d8'], throwC: '#c23b36' }], ['ottoman', -1.05, 0.05, 90, { c: '#75808a' }],
      ['rug', 0.2, -0.4, 0, { w: 2.2, d: 1.9, c: '#dcd6c8', c2: '#2f5d7c' }], ['table', 0.05, -0.65, 90, { w: 1.05, d: 0.55, h: 0.42, c: '#7a5638', t: 0.08 }],
      ['cabinet', 2.23, 0.05, -90, { w: 1.8, h: 0.5, c: '#7a5638', door: '#8e6645', n: 4 }], ['tv', 2.25, 0.05, -90, { w: 1.4, on: '#5fa3d6' }, 'o'],
      ['cubby', -1.15, -2.26, 0, {}], ['teddy', -1.6, -2.26, 0, { s: 0.8 }, 'o'], ['books', -0.85, -2.26, 0, { n: 6, seed: 61 }, 'o'],
      ['tent', 0.72, -1.85, 0, {}], ['sofa', -1.98, 0.92, 90, { w: 0.85, d: 0.85, seats: 1, c: '#8a5a3f' }],
      ['dog', 1.15, 0.95, -60, {}], ['laundry', 1.72, 2.12, 0, { seed: 3 }], ['laundry', 2.17, 1.72, 0, { seed: 5, c: '#7fb7be' }], ['vacuum', 2.25, 2.25, -120, {}], ['plant', 2.15, -1.15, 0, { h: 1.2, seed: 13 }],
      ['clock', 'right', 1.6, 1.95, { c: '#2b2d33' }],
      ['pizza', 0.05, -0.85, 90, {}, 'm'], ['cans', 0.02, -0.52, 0, { n: 4, seed: 9 }, 'm'], ['remotes', 0.08, -0.3, 0, {}, 'm'], ['plates', -1.05, 0.05, 0, { n: 2 }, 'm'],
      ['blocks', 0.95, -0.75, 0, { n: 22, R: 0.42, seed: 8 }, 'm'], ['train', 0.62, 0.32, 0, {}, 'm'], ['ball', -0.5, 0.75, 0, {}, 'm'], ['ball', 1.45, -0.95, 0, { r: 0.09, c: '#4b93c9' }, 'm'], ['teddy', -0.55, -1.25, 50, {}, 'm'], ['teddy', -1.85, -1.3, 80, { c: '#d9a0b0', s: 0.9 }, 'm'], ['blocks', -0.4, 1.05, 0, { n: 9, R: 0.25, seed: 15 }, 'm'],
      ['clothes', -1.85, -0.2, 0, { n: 5, seed: 7, R: 0.24 }, 'm'], ['clothes', -1.1, -1.5, 0, { n: 4, seed: 9, cs: ['#e8604c', '#f1c03f', '#4b93c9'] }, 'm'], ['clothes', 1.72, 1.5, 0, { n: 4, seed: 11 }, 'm'], ['clothes', -1.95, 0.95, 0, { n: 3, seed: 12, R: 0.2 }, 'm'], ['socks', -0.2, 0.45, 0, {}, 'm'], ['socks', 0.35, -1.2, 0, { c: '#4b93c9', seed: 3 }, 'm'],
      ['papers', -0.2, -1.55, 0, { n: 8, R: 0.3, seed: 14, cs: ['#ffffff', '#f7e3b0', '#cfe3ee'] }, 'm'], ['books', 1.45, 0.35, 20, { n: 4, seed: 62 }, 'm'], ['backpack', 0.1, 1.15, 200, { c: '#e2783a' }, 'm'], ['backpack', 0.55, 1.12, 160, { c: '#5b4b8a' }, 'm'],
      ['shoes', -0.55, 1.75, 0, { cs: ['#31394d', '#e8604c', '#f4f2ec', '#f1c03f', '#5a4032'], messy: true, seed: 11 }], ['ball', 1.15, 2.25, 0, { r: 0.12, c: '#7a4a32' }, 'm'],
    ],
  },
  {
    id: 'osaka', flag: '🇯🇵', name: '大阪の団地の4人家族', people: '4人', clutter: 5,
    note: 'こたつと二段ベッドと部屋干し。1.5 部屋に全部ある', wall: '#ece5d3', floor: '#b9b982', pattern: 'tatami',
    entry: { color: '#96897c', pattern: 'tile', n: 22, sill: '#8a6242' },
    items: [
      ['bunk', -1.42, -1.94, 90, { ladder: -1 }], ['kotatsu', -0.65, -0.45, 0, {}],
      ['zabuton', -0.65, 0.55, 5, {}], ['zabuton', 0.48, -0.5, 0, { c: '#c77f77' }], ['zabuton', -0.7, -1.18, 0, { c: '#a9a56a' }],
      ['cabinet', -2.23, -0.45, 90, { w: 1.3, h: 0.45, c: '#8a6242', door: '#a3785a' }], ['tv', -2.25, -0.5, 90, { w: 0.95, on: '#7fc0d8' }, 'o'],
      ['futon', -1.92, 0.95, 90, {}],
      ['desk', 0.38, -2.16, 0, { w: 1, d: 0.55, c: '#dcc3a0' }], ['chair', 0.3, -1.68, 180, { c: '#dcc3a0', seat: '#6d9bc3' }], ['shelf', 1.16, -2.29, 0, { w: 0.46, h: 1.6, n: 5, seed: 71, c: '#dcc3a0' }], ['tablelamp', 0.0, -2.25, 0, { c: '#f4f2ec', shade: '#fff3d0' }, 'o'], ['books', 0.7, -2.2, 10, { n: 5, seed: 72 }, 'o'],
      ['fridge', 2.14, -1.08, -90, {}], ['kitchenette', 2.17, 0.05, -90, {}], ['ricecooker', 2.2, 0.02, -90, {}, 'o'], ['dishes', 2.25, -0.18, 0, { n: 7 }, 'o'],
      ['dryrack', 1.94, 2.02, 0, { w: 0.92, d: 0.6, h: 1.15, cs: ['#ffffff', '#6d9bc3', '#e58f7b', '#f1e2b0', '#31394d'] }], ['laundry', 2.15, 1.25, 0, { seed: 17, c: '#f0c9b8' }],
      ['clock', 'back', 0.4, 2.1, {}], ['ceilinglight', -0.11, -0.1, 0, { r: 0.42 }],
      ['fruit', -0.65, -0.45, 0, {}, 'o'], ['tissue', -0.35, -0.3, 15, {}, 'm'], ['mug', -0.95, -0.6, 0, { n: 2, c: '#8fb0cf' }, 'm'], ['remotes', -0.9, -0.25, 0, {}, 'm'], ['papers', -0.35, -0.65, 0, { n: 3, R: 0.05, seed: 31 }, 'm'],
      ['backpack', 0.8, -1.72, -30, { hard: true }, 'm'], ['backpack', 1.12, -1.5, 40, { hard: true, c: '#3d6fa8' }, 'm'],
      ['train', 0.95, 0.45, 0, { r: 0.4 }, 'm'], ['blocks', 0.95, 0.42, 0, { n: 10, R: 0.22, seed: 24 }, 'm'], ['blocks', 0.6, -1.05, 0, { n: 14, R: 0.3, seed: 25 }, 'm'], ['teddy', -1.9, 0.95, 90, { s: 0.8 }, 'm'], ['ball', 0.25, 1.1, 0, { r: 0.1, c: '#d95a4e' }, 'm'],
      ['clothes', -0.15, 0.7, 0, { n: 5, seed: 26 }, 'm'], ['clothes', 1.4, 1.1, 0, { n: 4, seed: 27, cs: ['#ffffff', '#e58f7b', '#6d9bc3'] }, 'm'], ['clothes', -1.2, 0.95, 0, { n: 3, seed: 28, R: 0.22 }, 'm'], ['socks', 0.15, -0.95, 0, {}, 'm'], ['socks', 0.55, 0.95, 0, { c: '#e58f7b', seed: 5 }, 'm'], ['books', -1.67, 0.27, 25, { n: 5, seed: 74 }, 'm'], ['books', 0.95, -0.35, -20, { n: 4, seed: 75 }, 'm'], ['cans', 2.15, 0.6, 90, { n: 3, seed: 29 }, 'm'], ['trashbag', 1.62, 1.5, 0, {}, 'm'], ['vacuum', 1.55, -1.1, -90, { c: '#8fb0cf' }],
      ['shoes', -0.5, 1.72, 0, { cs: ['#2b2d33', '#d95a4e', '#6d9bc3', '#f4f2ec', '#5a4032', '#e58f7b'], messy: true, seed: 30 }], ['umbrellas', -1.22, 2.25, 0, { cs: ['#2f5d7c', '#f1c03f', '#d95a4e'] }], ['box', 1.05, 2.15, 0, { w: 0.5, h: 0.36 }], ['box', 1.05, 2.15, 8, { w: 0.42, h: 0.28 }, 'o'],
    ],
  },
];
export const showroomStyle = id => SHOWROOM_STYLES.find(s => s.id === id) || SHOWROOM_STYLES[0];

// ── 床：模様は明るさの違いだけを頂点の色で持ち、色はマテリアルの色で変える
function floorGeo(pattern, rects = ROOM_RECTS, { n = 14, dark = 0.74 } = {}) {
  const geos = [], r = kaguRandom(77);
  const quad = (x0, x1, z0, z1, y, v) => {
    const g = new THREE.PlaneGeometry(x1 - x0, z1 - z0).rotateX(-Math.PI / 2).translate((x0 + x1) / 2, y, (z0 + z1) / 2).toNonIndexed();
    g.deleteAttribute('uv');
    g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 3).fill(v), 3));
    geos.push(g);
  };
  const cell = (x0, x1, z0, z1, gap, v) => rects.forEach(([a, b, c, d]) => {   // 部屋からはみ出す分を切る
    const X0 = Math.max(x0 + gap, a), X1 = Math.min(x1 - gap, b), Z0 = Math.max(z0 + gap, c), Z1 = Math.min(z1 - gap, d);
    if (X1 - X0 > 0.002 && Z1 - Z0 > 0.002) quad(X0, X1, Z0, Z1, 0, v);
  });
  const slab = v => rects.forEach(([a, b, c, d]) => quad(a, b, c, d, -0.004, v));
  if (pattern === 'plank') {
    slab(0.5);
    const w = 0.164, l = 1.23;
    for (let i = 0; i < 30; i++) { const z = -O + i * w, off = -((i * 0.37) % 1) * l; for (let j = 0; j < 6; j++) cell(-O + off + j * l, -O + off + (j + 1) * l, z, z + w, 0.003, 0.84 + r() * 0.16); }
  } else if (pattern === 'tile' || pattern === 'checker') {
    slab(0.62);
    // 並べ始めは敷く範囲の左奥。横幅にちょうど n 枚
    const X = Math.min(...rects.map(q => q[0])), Z = Math.min(...rects.map(q => q[2])), s = (Math.max(...rects.map(q => q[1])) - X) / n;
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) cell(X + i * s, X + (i + 1) * s, Z + j * s, Z + (j + 1) * s, Math.min(0.005, s * 0.03), pattern === 'checker' ? ((i + j) % 2 ? dark : 1) : 0.94 + r() * 0.06);
  } else if (pattern === 'tatami') {
    slab(0.3);
    const s = O * 2 / 6;   // 畳 1 枚は s×2s。向きを互い違いに
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) for (let q = 0; q < 2; q++) {
      const x = -O + i * 2 * s, z = -O + j * 2 * s;
      if ((i + j) % 2) cell(x, x + 2 * s, z + q * s, z + (q + 1) * s, 0.018, 0.94 + r() * 0.06); else cell(x + q * s, x + (q + 1) * s, z, z + 2 * s, 0.018, 0.88 + r() * 0.06);
    }
  } else rects.forEach(([a, b, c, d]) => quad(a, b, c, d, 0, 1));
  return mergeGeometries(geos);
}

// 部屋の形の板（上から見た外形を外へ T だけ広げる）を y から h の厚みで
function planGeo(y, h) {
  const o = O + T, a = [[-o, -o], [I + T, -o], [I + T, -I - T], [o, -I - T], [o, o], [-I - T, o], [-I - T, I + T], [-o, I + T]];
  return new THREE.ExtrudeGeometry(new THREE.Shape(a.map(([x, z]) => new THREE.Vector2(x, -z))), { depth: h, bevelEnabled: false }).rotateX(-Math.PI / 2).translate(0, y, 0);
}
function wallGeo(w) {
  if (w.key === 'front') {   // 出入口のある壁
    const x0 = -I - T, x1 = O, l = DOOR.x - DOOR.w / 2, r = DOOR.x + DOOR.w / 2, c = DOOR.cut;
    const s = new THREE.Shape([[x0, 0], [l, 0], [l, DOOR.h - c], [l + c, DOOR.h], [r - c, DOOR.h], [r, DOOR.h - c], [r, 0], [x1, 0], [x1, H], [x0, H]].map(p => new THREE.Vector2(...p)));
    return new THREE.ExtrudeGeometry(s, { depth: T, bevelEnabled: false }).translate(0, 0, O);
  }
  const dx = Math.sign(w.b[0] - w.a[0]), dz = Math.sign(w.b[1] - w.a[1]);
  const bx = w.b[0] + dx * T * w.end, bz = w.b[1] + dz * T * w.end;
  const L = Math.abs(bx - w.a[0]) + Math.abs(bz - w.a[1]);
  return new THREE.BoxGeometry(dx ? L : T, H, dz ? L : T).translate((w.a[0] + bx) / 2 - w.n[0] * T / 2, H / 2, (w.a[1] + bz) / 2 - w.n[1] * T / 2);
}

// 玄関と部屋の境（奥と右の 2 辺）に沿った箱
const entryEdge = (h, t) => mergeGeometries([
  new THREE.BoxGeometry(I * 2 + t / 2, h, t).translate(t / 4, h / 2, I),
  new THREE.BoxGeometry(t, h, O - I - t / 2).translate(I, h / 2, (I + O) / 2 + t / 4),
]);
export const SHOWROOM_PARTITIONS = ['none', 'low'];   // 玄関の仕切り：なし／腰の高さの壁

// ── スイッチパネル：出入口の右わき（出入口の壁の内側。入ってきた人から見て右うしろ）。縦長で、上から
//   壁（長方形）と床（台形）のスイッチ（スイッチそのものをいまの色で塗る）／明かりの暖かさ・明るさ（上半分で上げる・下半分で下げる。外側に縦のゲージ）／小さな TIDY ボタン（ふだんダーク・片付け中ライト）。表記は英語
//   createShowroomShell が作って userData.panel に入れる。押すのは使う側：レイが当たったメッシュを panel.userData.press(mesh) に渡すと
//   { key: 'wall' | 'floor' | 'warm' | 'bright' | 'tidy', dir: 1 | -1 } が返る（壁・床は色を選ぶパネルを出すのも使う側）。表示は panel.userData.setState({ wall, floor, warm, bright, tidy })
export const SHOWROOM_PANEL = { x: DOOR.x + DOOR.w / 2 + 0.26, y: 0.85, s: 1.5 };   // s：パネルの倍率（中の寸法は 1 倍で書いてある）
// 壁・床の色のプリセット：10 スタイルの壁の色・床の色を全部集めたもの（スタイルの順）に、前から選べた色を足したもの（減らさない）
export const SHOWROOM_WALL_COLORS = [...new Set([...SHOWROOM_STYLES.map(s => s.wall), '#f3f2ee', '#ece5d3', '#e6d6c3', '#d7e3dd', '#cfdbe6', '#efd3cb', '#6b7b8c', '#3c4250'])];
export const SHOWROOM_FLOOR_COLORS = [...new Set([...SHOWROOM_STYLES.map(s => s.floor), '#c9c7c1', '#e0cfae', '#b88a5e', '#8a6242', '#6d5a4a', '#9aa0a3', '#b9b982'])];
// 明かり：6 段。warm は光の色（青白い → 電球色 → 赤み）、bright は明るさの倍率（いちばん暗い段から）。ふだんの段は start
export const SHOWROOM_LIGHT = { warm: ['#cfe0ff', '#e9f0ff', '#fff8f0', '#ffe2b8', '#ffc98a', '#ffa860'], bright: [0.25, 0.45, 0.7, 1, 1.3, 1.6], start: { warm: 2, bright: 3 } };
// 文字だけのキャンバス（背景は透明）。色を変えたら draw し直す
function textPlane(w, h, px = 128) {
  const cv = document.createElement('canvas'); cv.width = px; cv.height = Math.round(px * h / w);
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false }));
  m.userData.draw = (items, color, size) => {
    const cx = cv.getContext('2d'); cx.clearRect(0, 0, cv.width, cv.height);
    cx.fillStyle = color; cx.font = `bold ${size}px sans-serif`; cx.textAlign = 'center'; cx.textBaseline = 'middle';
    items.forEach(([t, x]) => cx.fillText(t, x * cv.width, cv.height / 2));
    tex.needsUpdate = true;
  };
  return m;
}
function createShowroomPanel() {
  const g = new THREE.Group();
  g.name = 'スイッチパネル';
  const lam = c => new THREE.MeshLambertMaterial({ color: c });
  const W = 0.2, Hp = 0.42, D = 0.014, Z = 0.012 + D + 0.0005;   // Z：スイッチの表の面
  g.add(new THREE.Mesh(new THREE.BoxGeometry(W, Hp, 0.012).translate(0, 0, 0.006), lam('#f7f6f2')));
  const keys = [], dots = {}, faces = {};
  const addKey = (geo, x, y, info, c = '#ffffff') => {
    const m = new THREE.Mesh(geo, lam(c));
    m.position.set(x, y, 0.012); m.userData.panel = info; m.name = 'スイッチ';
    g.add(m); keys.push(m); return m;
  };
  const box = (w, h, d = D) => new THREE.BoxGeometry(w, h, d).translate(0, 0, d / 2);
  // 上：壁（長方形）と床（台形）。絵のとおり、床は下が広い
  const ww = 0.14, wh = 0.08, wy = Hp / 2 - 0.022 - wh / 2;
  faces.wall = addKey(box(ww, wh), 0, wy, { key: 'wall', dir: 1 });
  const ft = ww * 0.84, fb = ww * 1.24, fh = 0.07, fy = wy - wh / 2 - 0.008 - fh;
  const tr = new THREE.Shape([[-fb / 2, 0], [fb / 2, 0], [ft / 2, fh], [-ft / 2, fh]].map(p => new THREE.Vector2(...p)));
  faces.floor = addKey(new THREE.ExtrudeGeometry(tr, { depth: D, bevelEnabled: false }), 0, fy, { key: 'floor', dir: 1 });
  const wallText = textPlane(ww, wh), floorText = textPlane(fb, fh);
  wallText.position.set(0, wy, Z); floorText.position.set(0, fy + fh / 2, Z);
  g.add(wallText, floorText);
  // 真ん中：暖かさ・明るさ。ゲージ（6 段）はスイッチの外側に縦に、下が 0
  const kw = 0.06, kh = 0.1, MX = [-0.035, 0.035], GX = [-0.077, 0.077], ly = fy - 0.022, ky = ly - 0.016 - kh / 2;
  const offDot = '#d8d6d0';
  const label = textPlane(W, 0.022, 256);
  label.position.set(0, ly, 0.0125);
  label.userData.draw(['WARM', 'BRIGHT'].map((t, i) => [t, 0.5 + MX[i] / W]), '#6b6b6b', 18);
  g.add(label);
  ['warm', 'bright'].forEach((k, i) => {
    const x = MX[i];
    for (const d of [1, -1]) {
      addKey(box(kw, kh / 2 - 0.002), x, ky + d * (kh / 4 + 0.001), { key: k, dir: d });
      const t = new THREE.Mesh(new THREE.CircleGeometry(0.009, 3).rotateZ(d * Math.PI / 2), lam('#9a9a9a'));
      t.position.set(x, ky + d * kh / 4, Z); g.add(t);
    }
    const n = SHOWROOM_LIGHT[k].length;
    dots[k] = Array.from({ length: n }, (_, j) => {
      const m = new THREE.Mesh(new THREE.CircleGeometry(0.0055, 8), new THREE.MeshBasicMaterial({ color: offDot }));
      m.position.set(GX[i], ky + (j - (n - 1) / 2) * 0.017, 0.0125); g.add(m); return m;
    });
  });
  // 下：小さな TIDY ボタン。ふだんはダーク、片付け中はライト
  const tw = 0.1, th = 0.034, ty = -Hp / 2 + 0.02 + th / 2, TD = 0.008, DARK_KEY = '#3a3d44', LIGHT_KEY = '#f4f2ec';
  const tidyKey = addKey(box(tw, th, TD), 0, ty, { key: 'tidy', dir: 1 });
  const tidyText = textPlane(tw, th);
  tidyText.position.set(0, ty, 0.012 + TD + 0.0005);
  g.add(tidyText);
  g.traverse(o => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = false; } });
  const ink = c => new THREE.Color(c).getHSL({}).l > 0.55 ? '#4a4a4a' : '#f4f2ec';   // 明るい色なら濃い字
  const u = g.userData;
  u.keys = keys;
  u.press = m => (m && m.userData.panel) || null;
  u.setState = ({ wall = '#f3f2ee', floor = '#c9c7c1', warm = SHOWROOM_LIGHT.start.warm, bright = SHOWROOM_LIGHT.start.bright, tidy = false } = {}) => {
    faces.wall.material.color.set(wall); faces.floor.material.color.set(floor);
    wallText.userData.draw([['WALL', 0.5]], ink(wall), 30); floorText.userData.draw([['FLOOR', 0.5]], ink(floor), 26);
    tidyKey.material.color.set(tidy ? LIGHT_KEY : DARK_KEY); tidyText.userData.draw([['TIDY', 0.5]], tidy ? '#4a4a4a' : '#f4f2ec', 22);
    dots.warm.forEach((d, j) => d.material.color.set(j <= warm ? SHOWROOM_LIGHT.warm[j] : offDot));
    dots.bright.forEach((d, j) => d.material.color.set(j <= bright ? '#ffd36a' : offDot));
  };
  u.setState();
  g.position.set(SHOWROOM_PANEL.x, SHOWROOM_PANEL.y, O);
  g.scale.setScalar(SHOWROOM_PANEL.s);
  g.rotation.y = Math.PI;   // 部屋の中（-z）を向く
  return g;
}

export function createShowroomShell({ wallColor = '#f3f2ee', floorColor = '#c9c7c1', entryColor, pattern = 'plain', entry = {}, partition = 'none', closed = false } = {}) {
  const root = new THREE.Group();
  root.name = '部屋';
  const wallMat = new THREE.MeshLambertMaterial({ color: wallColor });
  const roofMat = new THREE.MeshLambertMaterial({ color: '#ffffff' });
  const floorMat = new THREE.MeshLambertMaterial({ color: floorColor, vertexColors: true });
  const slab = new THREE.Mesh(planGeo(-0.1, 0.09), new THREE.MeshLambertMaterial({ color: '#4a4e58' }));
  slab.name = '床の台';
  const floor = new THREE.Mesh(new THREE.BufferGeometry(), floorMat);
  floor.name = '床'; floor.receiveShadow = true;
  root.add(slab, floor);
  const entryMat = new THREE.MeshLambertMaterial({ vertexColors: true });
  const entryFloor = new THREE.Mesh(new THREE.BufferGeometry(), entryMat);
  entryFloor.name = '玄関の床'; entryFloor.receiveShadow = true;
  const sill = new THREE.Mesh(entryEdge(0.018, 0.06), new THREE.MeshLambertMaterial());
  sill.name = '見切り'; sill.receiveShadow = true;
  root.add(entryFloor, sill);
  const walls = SHOWROOM_WALLS.map(w => {
    const m = new THREE.Mesh(wallGeo(w), wallMat);
    m.name = '壁'; m.userData.wall = w.key; m.receiveShadow = true;
    root.add(m);
    return m;
  });
  const roof = new THREE.Mesh(planGeo(H, T), roofMat);
  roof.name = '天井';
  root.add(roof);
  const panel = createShowroomPanel();
  root.add(panel);
  let part = null;
  const u = root.userData;
  u.closed = closed;
  u.setWallColor = c => { wallMat.color.set(c); roofMat.color.set(c).lerp(new THREE.Color('#ffffff'), 0.5); };
  u.setFloorColor = c => floorMat.color.set(c);
  u.setEntryColor = c => entryMat.color.set(c);
  // 床の柄と玄関（スタイルの entry）を敷き直す
  u.setFloor = (p, e = {}) => {
    floor.geometry.dispose(); floor.geometry = floorGeo(p);
    entryFloor.geometry.dispose(); entryFloor.geometry = floorGeo(e.pattern || 'plain', [SHOWROOM_ENTRY], e);
    entryMat.color.set(e.color || '#9a9a98'); sill.material.color.set(e.sill || '#8a6242');
  };
  u.setPartition = kind => {
    if (part) { root.remove(part); part.geometry.dispose(); part = null; }
    if (kind === 'low') { part = new THREE.Mesh(entryEdge(0.9, 0.08), wallMat); part.name = '仕切り'; part.receiveShadow = true; root.add(part); }
    u.partition = kind;
  };
  u.setClosed = on => { u.closed = on; };
  // カメラに背を向けた壁（外側から見ている壁）と天井を隠して、模型のように中を見せる。closed なら全部出す
  const p = new THREE.Vector3();
  u.wallShown = {};
  u.update = camera => {
    camera.getWorldPosition(p); root.worldToLocal(p);
    SHOWROOM_WALLS.forEach((w, i) => { u.wallShown[w.key] = walls[i].visible = u.closed || (p.x - w.a[0]) * w.n[0] + (p.z - w.a[1]) * w.n[1] > 0; });
    roof.visible = u.closed || p.y < H;
    panel.visible = u.wallShown.front;
  };
  u.panel = panel;
  u.setWallColor(wallColor);
  u.setFloor(pattern, entry);
  if (entryColor) u.setEntryColor(entryColor);
  u.setPartition(partition);
  return root;
}

// 壁に掛けるものの置き場所
function wallSpot(key, t) {
  const w = SHOWROOM_WALLS.find(q => q.key === key);
  return { x: w.n[0] ? w.a[0] : t, z: w.n[0] ? t : w.a[1], ry: Math.atan2(w.n[0], w.n[1]) };
}

export function createShowroomKagu(style) {
  const st = typeof style === 'string' ? showroomStyle(style) : style;
  const root = new THREE.Group();
  root.name = st.name;
  const ray = new THREE.Raycaster(), down = new THREE.Vector3(0, -1, 0), base = [];
  st.items.forEach(([type, a, b, c, opt = {}, mark = '']) => {
    const m = createKagu(type, opt), mount = KAGU[type].mount;
    if (typeof a === 'string') {
      const s = wallSpot(a, b);
      m.position.set(s.x, c, s.z); m.rotation.y = s.ry; m.userData.wall = a;
    } else {
      m.position.set(a, mount === 'ceil' ? H : 0, b); m.rotation.y = THREE.MathUtils.degToRad(c);
      if (mark) {
        ray.set(new THREE.Vector3(a, H, b), down);
        const hit = ray.intersectObjects(base, false)[0];
        if (hit) m.position.y = hit.point.y;
      }
      if (mount !== 'ceil') { m.updateMatrixWorld(true); base.push(m); }
    }
    if (mark.includes('m') || (type === 'box' && !opt.c)) m.userData.mess = true;   // 段ボール（色の指定なし）は印がなくても片づける
    root.add(m);
  });
  return root;
}

// 掛けてある壁が隠れているもの・片づけたもの（tidy）を隠す
export function updateShowroomKagu(kagu, shell, tidy = false) {
  const shown = shell.userData.wallShown;
  kagu.traverse(o => {
    if (o.userData.wall || o.userData.mess) o.visible = !(tidy && o.userData.mess) && (!o.userData.wall || shown[o.userData.wall] !== false);
  });
}

// 出入口の形（上の角を落とした五角形）。pad だけ外へ広げる。外の壁の面の上（xy 面、y=0 が床）
export function showroomDoorPoints(pad = 0) {
  const l = DOOR.x - DOOR.w / 2 - pad, r = DOOR.x + DOOR.w / 2 + pad, h = DOOR.h + pad, c = DOOR.cut;
  return [[l, 0], [r, 0], [r, h - c], [r - c, h], [l + c, h], [l, h - c]].map(p => new THREE.Vector2(...p));
}
// 外観だけ（軽い）：外形の箱＋黒い出入口＋表札。中は室内として別に作る（createShowroom）
//   curtain を渡すと、出入口にその色のカーテン（ひだのある布と棒。右半分をちょっとめくった形）を掛ける。外から見る出入口だけ
//   userData.door = 黒い出入口のメッシュ（外の壁の面より少し手前、+z 向き。カーテンはその子）、userData.footprint = 外形の半分の幅
export function createShowroomExterior({ name, color = '#f1efe9', curtain } = {}) {
  const g = new THREE.Group();
  g.name = 'モデルルームの外観';
  const body = new THREE.Mesh(planGeo(-0.1, H + T + 0.1), new THREE.MeshLambertMaterial({ color }));
  body.name = '外壁';
  const door = new THREE.Mesh(new THREE.ShapeGeometry(new THREE.Shape(showroomDoorPoints())), new THREE.MeshBasicMaterial({ color: '#101014' }));
  door.name = '出入口';
  door.position.z = O + T + 0.01;
  g.add(body, door);
  if (curtain) door.add(createDoorCurtain(curtain));
  if (name) g.add(createShowroomNameplate(name));
  g.userData.door = door;
  g.userData.footprint = { halfW: O + T, halfD: O + T };
  return g;
}

// 出入口のカーテン（door の子。door の面から手前へ）：棒は出入口の上端、布は上端から床まで（上の角を落とした所は外の壁に掛かる）
//   左半分はまっすぐ垂らし、右半分は右の縁の低いところ（TIE）でまとめて、ちょっとめくった形。めくれた所から奥の黒い出入口が見える
//   ひだは縦のジグザグ（z の出っ張り）
function createDoorCurtain(c) {
  const g = new THREE.Group();
  g.name = 'カーテン';
  const L = DOOR.x - DOOR.w / 2, R = DOOR.x + DOOR.w / 2, M = DOOR.x, top = DOOR.h, Z = 0.03, AMP = 0.025;
  const TIE = top * 0.38;            // 右半分をまとめる高さ
  const TIE_W = 0.04, FOOT_W = 0.14;  // まとめた所・裾での右半分の幅
  const mat = new THREE.MeshLambertMaterial({ color: c, side: THREE.DoubleSide });
  // 格子 cols × rows の点 f(i, j) → [x, y, z] から布を作る（面ごとに平ら）
  const sheet = (cols, rows, f) => {
    const v = [], idx = [];
    for (let j = 0; j <= rows; j++) for (let i = 0; i <= cols; i++) v.push(...f(i, j));
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
      const a = j * (cols + 1) + i, b = a + 1, d = a + cols + 1, e = d + 1;
      idx.push(a, d, b, b, d, e);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
    geo.setIndex(idx);
    const ng = geo.toNonIndexed(); ng.computeVertexNormals();
    return new THREE.Mesh(ng, mat);
  };
  // 左半分：まっすぐ
  const LC = 8;
  const left = sheet(LC, 1, (i, j) => [L + (M - L) * i / LC, j ? 0 : top, Z + (i % 2) * AMP]);
  // 右半分：上は M〜R に広がり、TIE で右の縁に寄せてまとめ、その下は細く垂れて裾で少し広がる
  const RC = 8, UP = 10, DN = 4;
  const right = sheet(RC, UP + DN, (i, j) => {
    const u = i / RC, fold = (i % 2) * AMP;
    if (j <= UP) {
      const t = j / UP, k = Math.pow(t, 1.6);        // 上から TIE まで。下ほど強く寄せる
      const x0 = M + (R - M) * u, x1 = R - TIE_W * (1 - u);
      const y = top + (TIE - top) * t;
      return [x0 + (x1 - x0) * k, y, Z + fold * (1 - 0.5 * k) + 0.03 * k];   // まとめた所は少し手前にふくらむ
    }
    const t = (j - UP) / DN;
    const w = TIE_W + (FOOT_W - TIE_W) * t;
    return [R - w * (1 - u), TIE * (1 - t), Z + fold * 0.5 + 0.03 * (1 - t)];
  });
  left.name = right.name = 'カーテンの布';
  const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, DOOR.w + 0.06, 6).rotateZ(Math.PI / 2).translate(DOOR.x, top + 0.01, 0.04), new THREE.MeshLambertMaterial({ color: '#5a5e66' }));
  rod.name = 'カーテンの棒';
  g.add(left, right, rod);
  return g;
}

// 表札の字：イ〜ヌを、まっすぐな棒（一画 = 直線をつないだ折れ線）だけで描く記号のような字。座標は 0〜1 の正方形（x 右・y 下）
const PLATE_GLYPHS = {
  'イ': [[[0.78, 0.08], [0.18, 0.56]], [[0.55, 0.34], [0.55, 0.94]]],
  'ロ': [[[0.18, 0.18], [0.18, 0.86], [0.82, 0.86], [0.82, 0.18], [0.18, 0.18]]],
  'ハ': [[[0.38, 0.22], [0.12, 0.86]], [[0.62, 0.22], [0.9, 0.86]]],
  'ニ': [[[0.24, 0.24], [0.76, 0.24]], [[0.1, 0.8], [0.9, 0.8]]],
  'ホ': [[[0.1, 0.34], [0.9, 0.34]], [[0.5, 0.06], [0.5, 0.94]], [[0.3, 0.56], [0.1, 0.82]], [[0.7, 0.56], [0.9, 0.82]]],
  'ヘ': [[[0.06, 0.62], [0.34, 0.3], [0.94, 0.82]]],
  'ト': [[[0.34, 0.06], [0.34, 0.94]], [[0.34, 0.42], [0.82, 0.64]]],
  'チ': [[[0.76, 0.08], [0.24, 0.22]], [[0.08, 0.46], [0.92, 0.46]], [[0.5, 0.18], [0.5, 0.7], [0.28, 0.94]]],
  'リ': [[[0.28, 0.14], [0.28, 0.62]], [[0.72, 0.08], [0.72, 0.64], [0.44, 0.94]]],
  'ヌ': [[[0.18, 0.18], [0.82, 0.18], [0.2, 0.9]], [[0.36, 0.5], [0.84, 0.86]]],
};
// 表札：外から見て出入口の右わきの外壁に貼る（出入口の壁の外の面）。枠のない濃いグレーの板に、白い棒の字（PLATE_GLYPHS）。text は 1 文字（棟の名前）
export function createShowroomNameplate(text) {
  const PLATE_BG = '#3a3d44';   // 板は濃いグレー、字は白
  const w = 0.34, h = 0.48, d = 0.02;
  const cv = document.createElement('canvas'); cv.width = 128; cv.height = Math.round(128 * h / w);
  const cx = cv.getContext('2d');
  cx.fillStyle = PLATE_BG; cx.fillRect(0, 0, cv.width, cv.height);
  const s = cv.width * 0.72, ox = (cv.width - s) / 2, oy = (cv.height - s) / 2;
  cx.strokeStyle = '#f4f2ec'; cx.lineWidth = s * 0.11; cx.lineCap = 'square'; cx.lineJoin = 'miter';
  for (const stroke of PLATE_GLYPHS[text] || []) {
    cx.beginPath();
    stroke.forEach(([x, y], i) => (i ? cx.lineTo : cx.moveTo).call(cx, ox + x * s, oy + y * s));
    cx.stroke();
  }
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
  const plate = new THREE.Mesh(new THREE.BoxGeometry(w, h, d).translate(0, 0, d / 2), [
    ...Array(4).fill(new THREE.MeshLambertMaterial({ color: PLATE_BG })), new THREE.MeshLambertMaterial({ map: tex }), new THREE.MeshLambertMaterial({ color: PLATE_BG }),
  ]);
  plate.name = '表札';
  plate.position.set(DOOR.x + DOOR.w / 2 + 0.3, 1.5, O + T);
  return plate;
}

export function createShowroom({ style = 'berlin', wallColor, floorColor, entryColor, partition = 'none', tidy = false } = {}) {
  const st = showroomStyle(style), root = new THREE.Group();
  const shell = createShowroomShell({ wallColor: wallColor || st.wall, floorColor: floorColor || st.floor, entryColor, pattern: st.pattern, entry: st.entry, partition, closed: true });
  const kagu = createShowroomKagu(st);
  root.add(shell, kagu);
  updateShowroomKagu(kagu, shell, tidy);
  root.userData = { shell, kagu, style: st };
  return root;
}
