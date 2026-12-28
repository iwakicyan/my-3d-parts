// ============================================================
//  baibai — 雲の形の頭の、白くてまるい 4 本脚の生き物（形は workspace/baibai.html で整えたもの。baibai.geo.js）
//  色違い：BAIBAI_VARIANTS（white 白い体・紺の顔 / pink ピンクの体・白い顔）
//  createBaibai({variant, height}): 原点 = 足元の中心（地面）・+z が正面。パーツごとのメッシュ（name・userData.role）
//    height: 全体の高さ [m]（足の裏から頭のてっぺんまで）。null ならモデル単位のまま（高さ BAIBAI_HEIGHT）
//  baibaiPose(role, t, amp, out): 歩くモーションの、動く部分（role）ごとの変形（モデルの座標の 4x4 行列）
//    脚：対角の 2 本ずつ（右前と左後ろ / 左前と右後ろ）が交互に、脚のいちばん上を軸に前後へ振れる
//    体：一歩ごとに少し上下。頭（顔ごと）は左右にゆらゆら傾き、しっぽは付け根のまわりで左右にふりふり
//    t: 秒 / amp: 動きの大きさ（0〜1。0 で元の形。立ち止まるときに 0 へ寄せると、なめらかに戻る）
//  createBaibaiWalk(root): createBaibai の 1 匹を歩かせる。update(t, amp)・stop()
//  createBaibaiInstances(count, {height}): たくさんの baibai をまとめて描く（描画 8 回）
//    set(i, matrix, t, amp) で i 匹目を置いて歩く姿勢に、setVariant(i, name) で色違いを選ぶ、commit() で送る
// ============================================================
import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { BAIBAI_GEO } from './baibai.geo.js'

export const BAIBAI_HEIGHT = BAIBAI_GEO.height   // 足の裏から頭のてっぺんまで（モデル単位）
export const BAIBAI_VARIANTS = {
  white: { skin: 0xffffff, face: 0x1b2233 },   // 白い体・紺の顔
  pink:  { skin: 0xf9bebe, face: 0xffffff },   // ピンクの体・白い顔
}
const GLOW = 0.1   // 体の自発光（色に対する割合）

// パーツの形
function partGeometry(p) {
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(p.pos, 3))
  g.setAttribute('normal', new THREE.Float32BufferAttribute(p.nor, 3))
  if (p.index) g.setIndex(p.index)
  return g
}

export function createBaibai({ variant = 'white', height = null } = {}) {
  const V = BAIBAI_VARIANTS[variant] || BAIBAI_VARIANTS.white
  const g = new THREE.Group(); g.name = 'baibai'
  const skin = new THREE.MeshLambertMaterial({ color: V.skin, emissive: new THREE.Color(V.skin).multiplyScalar(GLOW) })
  skin.userData.emissiveK = GLOW
  const face = new THREE.MeshBasicMaterial({ color: V.face })
  for (const p of BAIBAI_GEO.parts) {
    const m = new THREE.Mesh(partGeometry(p), p.mat === 'face' ? face : skin)
    m.name = p.name; m.userData.role = p.role; m.castShadow = true
    g.add(m)
  }
  if (height) g.scale.setScalar(height / BAIBAI_HEIGHT)
  return g
}

// ===== 歩くモーション =====
export const BAIBAI_WALK = { period: 2.6, swing: 0.42, bob: 0.035, sway: 0.06, tail: 0.45 }   // 1 周期（2 歩）[秒]・脚の振れ [rad]・体の上下・頭の傾き [rad]・しっぽの振れ [rad]（長さはモデル単位）

// 振る軸（モデルの座標）：脚はいちばん上の真ん中、しっぽは胴にいちばん近い頂点、頭は下の端の真ん中
const PIVOTS = (() => {
  const box = new THREE.Box3(), v = new THREE.Vector3(), out = {}
  const boxOf = parts => { box.makeEmpty(); for (const p of parts) for (let i = 0; i < p.pos.length; i += 3) box.expandByPoint(v.fromArray(p.pos, i)); return box.clone() }
  for (const role of ['FR', 'FL', 'BR', 'BL']) {
    const b = boxOf(BAIBAI_GEO.parts.filter(p => p.role === role))
    out[role] = new THREE.Vector3((b.min.x + b.max.x) / 2, b.max.y, (b.min.z + b.max.z) / 2)
  }
  const hb = boxOf(BAIBAI_GEO.parts.filter(p => p.role === 'head'))
  out.head = new THREE.Vector3((hb.min.x + hb.max.x) / 2, hb.min.y, (hb.min.z + hb.max.z) / 2)
  const bodyC = boxOf(BAIBAI_GEO.parts.filter(p => p.role === 'body')).getCenter(new THREE.Vector3())
  const tail = BAIBAI_GEO.parts.find(p => p.role === 'tail')
  let best = null, bd = Infinity
  for (let i = 0; i < tail.pos.length; i += 3) { v.fromArray(tail.pos, i); const d = v.distanceTo(bodyC); if (d < bd) { bd = d; best = v.clone() } }
  out.tail = best
  return out
})()
const PHASE = { FR: 0, BL: 0, FL: Math.PI, BR: Math.PI }
const _X = new THREE.Vector3(1, 0, 0), _Y = new THREE.Vector3(0, 1, 0), _Z = new THREE.Vector3(0, 0, 1)
const _R = new THREE.Matrix4(), _T = new THREE.Matrix4()

// pivot を通る axis まわりに angle 回して、dy だけ上へ
function turnAbout(out, pivot, axis, angle, dy) {
  _R.makeRotationAxis(axis, angle)
  return out.makeTranslation(pivot.x, pivot.y + dy, pivot.z).multiply(_R).multiply(_T.makeTranslation(-pivot.x, -pivot.y, -pivot.z))
}
export function baibaiPose(role, t, amp, out = new THREE.Matrix4()) {
  const W = BAIBAI_WALK
  if (!(amp > 0)) return out.identity()
  const ph = t / W.period * Math.PI * 2
  const bob = amp * W.bob * Math.abs(Math.cos(ph))
  if (role in PHASE) return turnAbout(out, PIVOTS[role], _X, amp * W.swing * Math.sin(ph + PHASE[role]), 0)   // 足は地面に残す（体だけ上下）
  if (role === 'tail') return turnAbout(out, PIVOTS.tail, _Y, amp * W.tail * Math.sin(ph * 2), bob)
  if (role === 'head') return turnAbout(out, PIVOTS.head, _Z, amp * W.sway * Math.sin(ph), bob)
  return out.makeTranslation(0, bob, 0)
}

export function createBaibaiWalk(root) {
  const meshes = root.children.filter(c => c.isMesh && c.userData.role)
  const base = meshes.map(m => m.matrix.clone())
  const M = new THREE.Matrix4()
  return {
    update(t, amp = 1) {
      meshes.forEach((m, i) => { baibaiPose(m.userData.role, t, amp, M).multiply(base[i]); M.decompose(m.position, m.quaternion, m.scale) })
    },
    stop() { meshes.forEach((m, i) => base[i].decompose(m.position, m.quaternion, m.scale)) },
  }
}

// ===== たくさんの baibai をまとめて描く（インスタンス描画） =====
// 動く部分（脚 4 本・しっぽ・胴・頭）ごとに、色（体 / 顔）ごとの InstancedMesh を 1 つ。描画 8 回
// 色違いはインスタンスの色で出す（マテリアルは白。自発光も体の色 × GLOW になるようにする）
// 画面の外でも描く（frustumCulled = false。星じゅうに散らばるので、まとめた外接球では外せない）。影は落とさない
export function createBaibaiInstances(count, { height = 1 } = {}) {
  const S = new THREE.Matrix4().makeScale(height / BAIBAI_HEIGHT, height / BAIBAI_HEIGHT, height / BAIBAI_HEIGHT)
  const skinMat = new THREE.MeshLambertMaterial({ color: 0xffffff, emissive: new THREE.Color(GLOW, GLOW, GLOW) })
  skinMat.onBeforeCompile = sh => {
    sh.fragmentShader = sh.fragmentShader.replace('vec3 totalEmissiveRadiance = emissive;', 'vec3 totalEmissiveRadiance = emissive * vColor;')
  }
  const faceMat = new THREE.MeshBasicMaterial({ color: 0xffffff })
  const group = new THREE.Group(); group.name = 'baibais'
  const units = []
  const byKey = {}
  for (const p of BAIBAI_GEO.parts) (byKey[p.role + '/' + p.mat] = byKey[p.role + '/' + p.mat] || []).push(partGeometry(p))
  for (const [key, geos] of Object.entries(byKey)) {
    const [role, mat] = key.split('/')
    const im = new THREE.InstancedMesh(geos.length > 1 ? mergeGeometries(geos) : geos[0], mat === 'face' ? faceMat : skinMat, count)
    im.name = 'baibai ' + key
    im.frustumCulled = false; im.castShadow = false; im.receiveShadow = false
    im.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
    const c = new THREE.Color(BAIBAI_VARIANTS.white[mat])
    for (let i = 0; i < count; i++) im.setColorAt(i, c)
    group.add(im)
    units.push({ role, mat, im })
  }
  const _M = new THREE.Matrix4(), _P = new THREE.Matrix4(), _c = new THREE.Color()
  return {
    group,
    set(i, matrix, t = 0, amp = 0) {
      _M.multiplyMatrices(matrix, S)
      for (const u of units) u.im.setMatrixAt(i, _P.multiplyMatrices(_M, baibaiPose(u.role, t, amp, _P)))
    },
    setVariant(i, name) {
      const V = BAIBAI_VARIANTS[name] || BAIBAI_VARIANTS.white
      for (const u of units) { u.im.setColorAt(i, _c.set(V[u.mat])); u.im.instanceColor.needsUpdate = true }
    },
    commit() { for (const u of units) u.im.instanceMatrix.needsUpdate = true },
  }
}
