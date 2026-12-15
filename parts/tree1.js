import * as THREE from 'three';

// ============================================================
//  木１ — ローポリの広葉樹。2026-05-12 に消した lowpoly_BLTree01.jsx の形を、作業台 workspace/tree1.html で整えたもの
//  createTree1()
//    原点=幹の根もとの真ん中・+y が上。高さは 3.2 ほど（モデル単位）
//    幹（六角柱・茶）と葉 3 段（二十面体・緑 3 色。頂点を動かして形を崩してある）の 4 メッシュ。flatShading・castShadow
//    配置（各パーツの、木の原点から見た 4x4 行列）と色、葉の頂点は作業台から読み出して TREE1_LAYOUT に焼き込んだもの
// ============================================================

// 葉の頂点：IcosahedronGeometry(0.9, 0) の 12 頂点を、ジオメトリの中で最初に出てくる順に並べたもの（同じ位置の頂点は一緒に動かす）
export const TREE1_LAYOUT = [
  { kind: 'trunk', color: '#9d7253',
    matrix: [1,0,0,0, 0,1,0,0, 0,0,1,0, 0,0.6,0,1] },
  { kind: 'leaf', color: '#4a7c3f',
    matrix: [1.35,0,0,0, 0,1.1,0,0, 0,0,1.35,0, 0,1.5,0,1],
    verts: [[-0.8151,-0.3057,0.4691],[0.2592,0.17,0.7742],[-0.7616,0.0797,-0.4134],[0.5719,0.4088,0.4923],[0.0275,-0.0159,-0.8107],[-0.5662,-0.643,-0.6368],[0.7656,0,0.4732],[0,-0.4732,0.7656],[-0.5194,-0.8129,-0.0141],[0.3377,-0.4711,-0.9025],[0.7656,0,-0.4732],[0.4732,-0.7656,0]] },
  { kind: 'leaf', color: '#3d6b34',
    matrix: [0.2809,0.201,-0.9916,0, 0,0.9311,0.1887,0, 1.0599,-0.0585,0.2884,0, 0,2.1,0,1],
    verts: [[-0.7656,0,0.4732],[-0.1409,0.3694,0.9074],[-0.7612,0.4595,-0.2324],[0.4732,0.7656,0],[-0.1036,0.6005,-0.7826],[-0.9326,-0.2765,-0.5079],[0.8962,-0.295,0.5874],[-0.1602,-0.9882,1.0205],[-0.9552,-1.2475,0.151],[0.4704,-0.8345,-0.5971],[0.7656,0,-0.4732],[0.9028,-0.585,0.5166]] },
  { kind: 'leaf', color: '#5a8f48',
    matrix: [-0.6427,0.1506,-0.3561,0, 0,0.7368,0.3115,0, 0.3866,0.2503,-0.5919,0, 0,2.6,0,1],
    verts: [[-0.6047,0.0058,0.6407],[-0.2282,0.2175,0.9987],[-0.412,0.6045,0.0715],[0.7318,0.6492,-0.1872],[0,0.4732,-0.7656],[-0.7656,0,-0.4732],[0.7656,0,0.4732],[-0.0725,-0.3823,0.7916],[-0.9496,-0.4075,0.5717],[0.7117,-0.4732,-1.1937],[1.1162,-0.2479,-0.3182],[0.4732,-0.7656,0]] },
];

// 二十面体を作り、12 の頂点を verts の位置へ動かす
function leafGeometry(verts) {
  const geo = new THREE.IcosahedronGeometry(0.9, 0);
  const pos = geo.attributes.position;
  const keys = [];
  for (let i = 0; i < pos.count; i++) {
    const k = [pos.getX(i), pos.getY(i), pos.getZ(i)].map(v => v.toFixed(4)).join(',');
    let j = keys.indexOf(k);
    if (j < 0) { j = keys.length; keys.push(k); }
    pos.setXYZ(i, ...verts[j]);
  }
  pos.needsUpdate = true;
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  return geo;
}

export function createTree1() {
  const group = new THREE.Group();
  for (const p of TREE1_LAYOUT) {
    const geo = p.kind === 'trunk'
      ? new THREE.CylinderGeometry(0.13, 0.22, 1.2, 6)
      : leafGeometry(p.verts);
    const mesh = new THREE.Mesh(geo, new THREE.MeshPhongMaterial({ color: p.color, flatShading: true }));
    mesh.matrix.fromArray(p.matrix);
    mesh.matrix.decompose(mesh.position, mesh.quaternion, mesh.scale);
    mesh.castShadow = true;
    group.add(mesh);
  }
  return group;
}

export default createTree1;
