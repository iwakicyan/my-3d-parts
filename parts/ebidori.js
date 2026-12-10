// ============================================================
//  ebidori — えびどり（えび色の鳥の浮き輪。手描きスケッチ coccolith/documents/sketch/ から）
//  createEbidori({height, glow}): 原点 = 浮き輪の真ん中の底・+z が正面（くちばしの向き）・x=0 で左右対称
//    浮き輪（白と赤のしま 8 つ）・首（円柱）・頭（底のふたのない円すいのくちばし＋後ろの半球）・下あご（円すいを横に半分にした下の半分）
//    ・閉じた目（細いドーナツの半分）・尾びれ（4 頂点の板 1 枚・5 頂点の板 2 枚）
//    作業台で確定した配置（EBIDORI_LAYOUT。パーツごとの 4x4 行列・色・動かした頂点）をジオメトリに焼き込む
//    頂点の色の 1 メッシュ＋輪郭線 1 メッシュ（描画 2 回）。目には輪郭線なし
//    輪郭線は法線方向に押し出した裏面。押し出しは作業台と同じく、パーツの行列を掛ける前の形で行い、ジオメトリに焼き込む
//    height: 全体の高さ [m]（浮き輪の底から頭のてっぺんまで）。null ならモデル単位のまま（高さ EBIDORI_HEIGHT）
//  createEbidoriInstances(count, {height, glow}): たくさんのえびどりをまとめて描く（InstancedMesh 2 つ。何匹でも描画 2 回。下に説明）
//  EBIDORI_RING: 浮き輪の大きさ（モデル単位）。水に浮かべるときの沈み具合に使う
//  （形は workspace/ebidori.html と同じ）
// ============================================================
import * as THREE from 'three'
import { mergeVertices, mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

export const EBIDORI = {
  OUTLINE: 0.05,      // 輪郭線の厚み（パーツの行列を掛ける前のモデル単位）
  GLOW: 0.45,         // 自発光（色に対する割合）。スケッチのような平たい色にする
  LINE: 0x3a3434,     // 輪郭線の色
}
export const EBIDORI_RING = { R: 2.2, TUBE: 1.0 }   // 浮き輪の半径・管の太さ（半径）

// ===== 形（作業台と同じ。パーツの原点のまわりの形で、配置は EBIDORI_LAYOUT で焼き込む） =====
const { R: RING_R, TUBE } = EBIDORI_RING
const SEG = 8
const NECK_H = 2.6, NECK_R = 0.75
const HEAD_R = 0.95, BEAK_L = 2.4

// 浮き輪の i 番目の弧（寝かせたドーナツを 8 つに分けたもの）
function ringGeo(i) {
  const g = new THREE.TorusGeometry(RING_R, TUBE, 7, 3, Math.PI * 2 / SEG)
  g.rotateZ(Math.PI * 2 / SEG * i + Math.PI / SEG)
  g.rotateX(-Math.PI / 2)
  return g
}
function neckGeo() {
  const g = new THREE.CylinderGeometry(NECK_R, NECK_R, NECK_H, 7)
  g.translate(0, NECK_H / 2, 0)
  return g
}
// くちばし（上）：前（+z）へとがる円すい。底のふたなし（頭の後ろの半球がふさぐ）
function beakGeo() {
  const g = new THREE.ConeGeometry(HEAD_R, BEAK_L, 8, 1, true)
  g.translate(0, BEAK_L / 2, 0); g.rotateX(Math.PI / 2); g.rotateX(0.25)
  return g
}
// 頭の後ろ：後ろ（-z）へふくらむ半球
function headBackGeo() {
  const g = new THREE.SphereGeometry(HEAD_R, 8, 4, 0, Math.PI * 2, 0, Math.PI / 2)
  g.rotateX(-Math.PI / 2); g.rotateX(0.25)
  return g
}
// 下あご：円すいを横に真っ二つにした下の半分（切り口の平らな面が上）
function jawGeo() {
  const R = HEAD_R * 0.6, L = BEAK_L * 0.75, N = 4
  const T = [0, L, 0], P = []
  for (let k = 0; k <= N; k++) { const t = -Math.PI / 2 + Math.PI * k / N; P.push([R * Math.sin(t), 0, R * Math.cos(t)]) }
  const pos = [], idx = []
  const inside = new THREE.Vector3(0, L * 0.2, R * 0.2)
  const A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3()
  const tri = (a, b, c) => {   // 外を向くように並べる
    A.fromArray(pos, a * 3); B.fromArray(pos, b * 3); C.fromArray(pos, c * 3)
    const ctr = A.clone().add(B).add(C).divideScalar(3).sub(inside)
    const n = B.clone().sub(A).cross(C.clone().sub(A))
    n.dot(ctr) >= 0 ? idx.push(a, b, c) : idx.push(a, c, b)
  }
  const put = p => { pos.push(...p); return pos.length / 3 - 1 }
  { const t = put(T), r = P.map(put); for (let k = 0; k < N; k++) tri(t, r[k], r[k + 1]) }            // 横の面
  { const c = put([0, 0, 0]), r = P.map(put); for (let k = 0; k < N; k++) tri(c, r[k], r[k + 1]) }   // 底（半円）
  tri(put(T), put(P[0]), put(P[N]))                                                                  // 切り口
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setIndex(idx); g.computeVertexNormals()
  g.rotateX(Math.PI / 2); g.rotateX(0.4)
  return g
}
// 目：閉じた目の弧（細いドーナツの下半分）。sx で左右
function eyeGeo(sx) {
  const g = new THREE.TorusGeometry(0.22, 0.04, 4, 8, Math.PI)
  g.rotateZ(Math.PI); g.rotateY(sx * Math.PI / 2)
  return g
}
// 尾びれ：yz 面の多角形を x の厚みで押し出した薄い板
function plateGeo(pts, T = 0.14) {
  const s = new THREE.Shape(); s.moveTo(pts[0][0], pts[0][1]); pts.slice(1).forEach(p => s.lineTo(p[0], p[1]))
  const g = new THREE.ExtrudeGeometry(s, { depth: T, bevelEnabled: false })
  g.translate(0, 0, -T / 2); g.rotateY(Math.PI / 2)
  return g
}
const fin4Geo = () => plateGeo([[0, 0], [2.6, 1.6], [2.4, 2.2], [0.6, 0.9]])
const fin5Geo = () => plateGeo([[0, 0], [2.0, 0.2], [2.4, 1.0], [2.0, 1.9], [0.9, 1.3]])

// 作業台で確定した配置（パーツの、えびどりの原点（作業台の原点）から見た 4x4 行列（列ごと）・色・動かした頂点 [番号, x, y, z]）
//   [名前, 形, 行列, 色, 輪郭線, 動かした頂点]
const RING_M = [1,0,0,0,0,1,0,0,0,0,1,0,0,1,0,1]
const WHITE = '#ffffff', RED = '#d88a82', EYE = '#3a3434'
export const EBIDORI_LAYOUT = [
  ...Array.from({ length: SEG }, (_, i) => [i % 2 ? '浮き輪（赤）' : '浮き輪（白）', () => ringGeo(i), RING_M, i % 2 ? RED : WHITE, true]),
  ['首', neckGeo, [1,0,0,0,0,1.0783,-0.2789,0,0,0.2504,0.9681,0,0,1.0732,2.2546,1], RED, true,
    [[1,0.5186,2.6,0.4676],[2,0.5969,2.5885,-0.0908],[3,0.3254,2.5753,-0.5123],[4,-0.3254,2.5753,-0.5123],[5,-0.5969,2.5885,-0.0908],[6,-0.5186,2.6,0.4676],[9,0.6609,-0.0246,0.5735],[10,0.9606,0,-0.1669],[11,0.3254,0.0502,-0.8918],[12,-0.3254,0.0502,-0.8918],[13,-0.9606,0,-0.1669],[14,-0.6609,-0.0246,0.5735],[24,0.5186,2.6,0.4676],[25,0.5969,2.5885,-0.0908],[26,0.3254,2.5753,-0.5123],[27,-0.3254,2.5753,-0.5123],[28,-0.5969,2.5885,-0.0908],[29,-0.5186,2.6,0.4676],[39,0.6609,-0.0246,0.5735],[40,0.9606,0,-0.1669],[41,0.3254,0.0502,-0.8918],[42,-0.3254,0.0502,-0.8918],[43,-0.9606,0,-0.1669],[44,-0.6609,-0.0246,0.5735]]],
  ['くちばし（上）', beakGeo, [1,0,0,0,0,1,0,0,0,0,1,0,0,3.9285,1.9219,1], RED, true],
  ['頭の後ろ', headBackGeo, [1,0,0,0,0,1,0,0,0,0,1,0,0,3.9285,1.9219,1], RED, true],
  ['下あご', jawGeo, [0.8993,0,0,0,0,1,0,0,0,0,0.6027,0,0,3.7399,2.8084,1], RED, true],
  ['目#1', () => eyeGeo(-1), [0.7701,-0.5051,-0.3897,0,0.4745,0.7593,-0.0466,0,0.4628,-0.2159,1.1943,0,-0.5467,4.1785,2.4449,1], EYE, false],
  ['目#2', () => eyeGeo(1), [0.7701,0.5051,0.3897,0,-0.4745,0.7593,-0.0466,0,-0.4628,-0.2159,1.1943,0,0.5467,4.1785,2.4449,1], EYE, false],
  ['尾びれ（4頂点）', fin4Geo, [1,0,0,0,0,1,0,0,0,0,1,0,0,0.8739,-1.9724,1], RED, true,
    [[4,-0.07,1.1716,-2.4488],[10,0.07,1.1716,-2.4488],[13,-0.07,1.1716,-2.4488],[15,-0.07,1.1716,-2.4488],[16,0.07,1.1716,-2.4488],[18,-0.07,1.1716,-2.4488],[20,0.07,1.1716,-2.4488],[23,0.07,1.1716,-2.4488]]],
  ['尾びれ（5頂点）#1', fin5Geo, [0.9553,0,0.2955,0,0,0.8438,0,0,-0.3668,0,1.1858,0,0.2808,1.3,-1.34,1], RED, true],
  ['尾びれ（5頂点）#2', fin5Geo, [0.9553,0,-0.2955,0,0,0.8438,0,0,0.3668,0,1.1858,0,-0.2808,1.3,-1.34,1], RED, true],
]

// パーツの形（動かした頂点を入れたもの。行列はまだ掛けない）
function partGeo(make, verts) {
  const g = make()
  if (verts) {
    const p = g.attributes.position
    for (const [i, x, y, z] of verts) p.setXYZ(i, x, y, z)
    g.computeVertexNormals()
  }
  return g
}
// 輪郭線の形：頂点をまとめてなめらかな法線にし、法線方向に d だけ押し出す（角でも割れない）
function outlineGeo(geo, d) {
  const s = geo.clone()
  for (const k of Object.keys(s.attributes)) if (k !== 'position') s.deleteAttribute(k)
  const m = mergeVertices(s, 1e-4)
  m.computeVertexNormals()
  const p = m.attributes.position, n = m.attributes.normal
  for (let i = 0; i < p.count; i++) p.setXYZ(i, p.getX(i) + n.getX(i) * d, p.getY(i) + n.getY(i) * d, p.getZ(i) + n.getZ(i) * d)
  m.deleteAttribute('normal')
  return m
}
// 位置と法線だけにして（つなげられるように index もそろえる）、頂点の色を塗る
const plain = geo => {
  const g = geo.index ? geo.clone() : mergeVertices(geo.clone(), 1e-6)
  for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k)
  return g
}
const paint = (geo, c) => {
  const n = geo.attributes.position.count, col = new Float32Array(n * 3)
  for (let i = 0; i < n; i++) { col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3))
  return geo
}

// 本体と輪郭線のジオメトリ（モデル単位）。一度だけ作って使い回す
let _geos = null
function buildGeos() {
  if (_geos) return _geos
  const body = [], lines = []
  for (const [, make, m, color, outline, verts] of EBIDORI_LAYOUT) {
    const M = new THREE.Matrix4().fromArray(m)
    const geo = partGeo(make, verts)
    body.push(paint(plain(geo).applyMatrix4(M), new THREE.Color(color)))
    if (outline) lines.push(outlineGeo(geo, EBIDORI.OUTLINE).applyMatrix4(M))
  }
  const b = mergeGeometries(body), l = mergeGeometries(lines)
  b.computeBoundingBox()
  _geos = { body: b, line: l, box: b.boundingBox.clone() }
  return _geos
}

// モデル単位の高さ（浮き輪の底から頭のてっぺんまで）
export const EBIDORI_HEIGHT = (() => buildGeos().box.max.y)()

export function createEbidori({ height = null, glow = EBIDORI.GLOW } = {}) {
  const { body, line } = buildGeos()
  const root = new THREE.Group(); root.name = 'ebidori'
  // 色は頂点の色で持ち、白の Lambert に掛ける。自発光も頂点の色 × glow
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true, emissive: new THREE.Color(glow, glow, glow) })
  mat.onBeforeCompile = sh => {
    sh.fragmentShader = sh.fragmentShader.replace('vec3 totalEmissiveRadiance = emissive;', 'vec3 totalEmissiveRadiance = emissive * vColor;')
  }
  const lineMat = new THREE.MeshBasicMaterial({ color: EBIDORI.LINE, side: THREE.BackSide })
  const b = new THREE.Mesh(body, mat); b.name = 'えびどり'
  const o = new THREE.Mesh(line, lineMat); o.name = 'えびどり(線)'; o.userData.outline = true
  root.add(b, o)
  if (height) root.scale.setScalar(height / EBIDORI_HEIGHT)
  return root
}

// ============================================================
//  createEbidoriInstances(count, {height, glow}): たくさんのえびどりをまとめて描く（InstancedMesh 2 つ。何匹でも描画 2 回）
//    set(i, matrix): i 匹目を matrix（浮き輪の真ん中の底・+z が正面の、世界での行列。大きさは height で決まるので入れない）に置く
//    commit(): set のあとに 1 回（行列を GPU へ送る）
//    画面の外でも描く（frustumCulled = false）。影は落とさない
// ============================================================
export function createEbidoriInstances(count, { height = 1, glow = EBIDORI.GLOW } = {}) {
  const { body, line } = buildGeos()
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true, emissive: new THREE.Color(glow, glow, glow) })
  mat.onBeforeCompile = sh => {
    sh.fragmentShader = sh.fragmentShader.replace('vec3 totalEmissiveRadiance = emissive;', 'vec3 totalEmissiveRadiance = emissive * vColor;')
  }
  const lineMat = new THREE.MeshBasicMaterial({ color: EBIDORI.LINE, side: THREE.BackSide })
  const group = new THREE.Group(); group.name = 'ebidoris'
  const make = (geo, m, name) => {
    const im = new THREE.InstancedMesh(geo, m, count); im.name = name
    im.frustumCulled = false; im.castShadow = false; im.receiveShadow = false
    im.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
    group.add(im); return im
  }
  const bodyIM = make(body, mat, 'えびどり')
  const lineIM = make(line, lineMat, 'えびどり(線)'); lineIM.userData.outline = true
  const k = height / EBIDORI_HEIGHT
  const S = new THREE.Matrix4().makeScale(k, k, k), _M = new THREE.Matrix4()
  return {
    group,
    set(i, matrix) {
      _M.multiplyMatrices(matrix, S)
      bodyIM.setMatrixAt(i, _M); lineIM.setMatrixAt(i, _M)
    },
    commit() { bodyIM.instanceMatrix.needsUpdate = true; lineIM.instanceMatrix.needsUpdate = true },
  }
}
