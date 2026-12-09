import * as THREE from 'three'

// ============================================================
//  sphere — 地球儀のように経線・緯線で分けた球（形は workspace/sphere.html と同じ）
//  外側：前（+z）の半分は透明（描かない）、後ろ（-z）の半分は黒
//  内側：球全体の裏面を青で塗る。前の半分が透明なので、前から中が見える
//  経度 16 分割・緯度 8 分割（22.5° ごと）。陰影は滑らか
//  経度の分割が偶数なので経線が z=0 の面を通り、どの面もどちらかの半分にきれいに入る
//
//  createSphere({radius}) — 原点=球の中心・+z が正面（開いた側）・radius で半径[m]（モデル単位の半径 SPHERE_RADIUS）
//  メッシュは 2 つ（後ろの半分の外側・内側）。マテリアルは 1 つずつ
// ============================================================

export const SPHERE_RADIUS = 6   // 作業台での半径
export const SPHERE = {
  WIDTH_SEGMENTS: 16,
  HEIGHT_SEGMENTS: 8,
  OUTER: '#000000',   // 後ろの半分の外側
  INNER: '#557be6',   // 内側
}

export function createSphere({ radius = SPHERE_RADIUS } = {}) {
  const root = new THREE.Group()
  root.name = 'sphere'

  const sphere = new THREE.SphereGeometry(radius, SPHERE.WIDTH_SEGMENTS, SPHERE.HEIGHT_SEGMENTS)
  const pos = sphere.attributes.position, idx = sphere.index.array
  const front = [], back = []
  for (let i = 0; i < idx.length; i += 3) {
    const z = pos.getZ(idx[i]) + pos.getZ(idx[i + 1]) + pos.getZ(idx[i + 2])
    ;(z >= 0 ? front : back).push(idx[i], idx[i + 1], idx[i + 2])
  }
  const part = (tri, mat, name) => {
    const g = new THREE.BufferGeometry()
    for (const k of ['position', 'normal', 'uv']) g.setAttribute(k, sphere.attributes[k])
    g.setIndex(tri)
    g.computeBoundingSphere()
    const m = new THREE.Mesh(g, mat)
    m.name = name
    root.add(m)
    return m
  }
  part(back, new THREE.MeshPhongMaterial({ color: SPHERE.OUTER }), '後ろの半分（外）')
  part([...front, ...back], new THREE.MeshPhongMaterial({ color: SPHERE.INNER, side: THREE.BackSide }), '内側')
  return root
}
