// ============================================================
//  chou — 平らな五角形 6 枚のシンプルな蝶々（スケッチ documents/sketch の蝶々の形）
//    左右それぞれ：前の羽・後ろの羽・尾の 3 枚。胴はなく、真ん中にひし形のすきまがあく
//    羽は厚みのない板（両面を描く）。輪郭線なし・平たい色
//  原点 = 左右の真ん中（羽の付け根の線の上）・+z が正面（頭の側）・+y が上・羽は xz 平面に広がる・x=0 で左右対称
//  createChouSwarm(colors, { width, glow }): colors.length 匹をまとめて描く（InstancedMesh 4 つ。何匹でも描画 4 回）
//    colors: 匹ごとの色（'#rrggbb'）
//    set(i, matrix, t, k): i 匹目を置く。matrix = 置き先での向きと位置、t = 羽ばたきの時間（秒）、k = 振れ幅の強さ（0〜1）
//      全部置いたら commit()
//    group を置き先に入れる
//  CHOU_FLAP: 羽ばたきの数値
// ============================================================
import * as THREE from 'three'

export const CHOU = {
  GLOW: 0.45,   // 自発光（色に対する割合）。スケッチのような平たい色にする
}

export const CHOU_FLAP = {
  RATE: 1.5,                 // 1 秒に羽ばたく回数
  MID: 30 * Math.PI / 180,   // 羽の角度の真ん中（水平から上へ。rad）
  AMP: 50 * Math.PI / 180,   // 真ん中から上下に振れる幅（rad）。上は 80°、下は -20° まで
  LAG: 0.5,                  // 後ろの羽・尾が前の羽より遅れる分（rad。周期の中の位相）
}

// スケッチの座標（px。右半分 x ≥ 1000 を写す。左は鏡写し）。y は下向き
//   前の羽：頭の側の大きい羽。後ろの羽：その下。尾：後ろの羽の外側の下から伸びる
const SKETCH = {
  CX: 1000,
  front: [[1000, 622], [1161, 397], [1398, 430], [1336, 732], [1102, 756], [1060, 748], [1000, 660]],
  back: [[1102, 756], [1272, 817], [1240, 948], [1198, 987], [1053, 1007], [1000, 835], [1000, 805], [1060, 748]],
  tail: [[1240, 948], [1353, 1042], [1351, 1120], [1274, 1111], [1198, 987]],
}
const ALL = [...SKETCH.front, ...SKETCH.back, ...SKETCH.tail]
const SK_W = 2 * (Math.max(...ALL.map(p => p[0])) - SKETCH.CX)                       // 羽を広げた幅 (px)
const SK_YC = (Math.min(...ALL.map(p => p[1])) + Math.max(...ALL.map(p => p[1]))) / 2   // 前後の真ん中 (px)

// 片側（+x）の板。幅 1 の単位で、xz 平面（+z が頭の側）
const plate = pts => {
  const pos = []
  const v = pts.map(([x, y]) => [(x - SKETCH.CX) / SK_W, -(y - SK_YC) / SK_W])
  const tri = THREE.ShapeUtils.triangulateShape(v.map(([x, y]) => new THREE.Vector2(x, y)), [])
  for (const t of tri) for (const i of t) pos.push(v[i][0], 0, v[i][1])
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3))
  return g
}
const mirror = g => {   // -x 側（向きを裏返して面の表裏をそろえる）
  const m = g.clone().applyMatrix4(new THREE.Matrix4().makeScale(-1, 1, 1))
  const p = m.attributes.position.array
  for (let i = 0; i < p.length; i += 9) for (let k = 0; k < 3; k++) { const a = p[i + 3 + k]; p[i + 3 + k] = p[i + 6 + k]; p[i + 6 + k] = a }
  return m
}
// 動かす単位：前の羽（左右）/ 後ろの羽＋尾（左右）
const mergeTwo = (a, b) => {
  const g = new THREE.BufferGeometry()
  for (const k of ['position', 'normal']) {
    const x = a.attributes[k].array, y = b.attributes[k].array, out = new Float32Array(x.length + y.length)
    out.set(x); out.set(y, x.length)
    g.setAttribute(k, new THREE.BufferAttribute(out, 3))
  }
  return g
}
const FRONT1 = plate(SKETCH.front), BACK1 = mergeTwo(plate(SKETCH.back), plate(SKETCH.tail))
const GEOS = { front0: mirror(FRONT1), front1: FRONT1, back0: mirror(BACK1), back1: BACK1 }

let _mat = null
const sharedMat = glow => {
  const mat = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide, emissive: new THREE.Color(glow, glow, glow) })
  mat.onBeforeCompile = sh => {   // 自発光を匹ごとの色に掛ける
    sh.fragmentShader = sh.fragmentShader.replace('vec3 totalEmissiveRadiance = emissive;', 'vec3 totalEmissiveRadiance = emissive * vColor;')
  }
  return mat
}

export function createChouSwarm(colors, { width = 1.2, glow = CHOU.GLOW } = {}) {
  if (!_mat || _mat.userData.glow !== glow) { _mat = sharedMat(glow); _mat.userData.glow = glow }
  const count = colors.length
  const group = new THREE.Group(); group.name = 'chou-swarm'
  const ids = ['front0', 'front1', 'back0', 'back1']
  const meshes = Object.fromEntries(ids.map(id => {
    const m = new THREE.InstancedMesh(GEOS[id], _mat, count)
    m.name = id; m.castShadow = true; m.receiveShadow = false; m.frustumCulled = false
    colors.forEach((c, i) => m.setColorAt(i, new THREE.Color(c)))
    group.add(m)
    return [id, m]
  }))
  const F = CHOU_FLAP
  const S = new THREE.Matrix4().makeScale(width, width, width)
  const base = new THREE.Matrix4(), A = new THREE.Matrix4(), out = new THREE.Matrix4(), ZAX = new THREE.Vector3(0, 0, 1)
  const set = (i, matrix, t = 0, k = 0) => {
    base.copy(matrix).multiply(S)
    const w = 2 * Math.PI * F.RATE * t
    for (const piece of ['front', 'back']) {
      // 羽の角度（水平から上へ）。止めているとき（k = 0）は真ん中の角度で開いたまま
      const a = F.MID + F.AMP * k * Math.sin(w - (piece === 'back' ? F.LAG : 0))
      ;[-1, 1].forEach((sg, j) => {
        A.makeRotationAxis(ZAX, sg * a)   // +x 側は z 軸まわりに正（上へ）、-x 側は鏡写し
        meshes[piece + j].setMatrixAt(i, out.copy(base).multiply(A))
      })
    }
  }
  const commit = () => { for (const id of ids) meshes[id].instanceMatrix.needsUpdate = true }
  return { group, set, commit, count }
}
