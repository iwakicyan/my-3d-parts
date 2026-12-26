import * as THREE from 'three';
import { SOREN_GEO } from './soren.geo.js';
import { SOREN_RIG, SOREN_CHAIR, SOREN_LOOK, sorenToonMaterial, createSorenMotion } from './sorenMotion.js';

// ============================================================
//  Soren — 骨つきのキャラクター（手描きの三面図から。形と関節は作業台 workspace/soren-motion.html）
//  createSoren({ height, line })
//    原点=足の下（床）・+y が上・+z が正面・左＝+x。height (m) を渡すとその身長にする（渡さなければモデル単位。身長 SOREN_HEIGHT）
//    line: 輪郭線の太さの倍率（1 = 作業台と同じ、体に対する太さ。0 で輪郭線を作らない）
//    体（頂点の色・影を落とす）・顔（平たい色）・輪郭線（line > 0 のとき）のメッシュ。どれも同じ骨で動く SkinnedMesh
//  戻り値 { group, meshes, bones, hands, motion, scale, speed, seat, update(dt, rate) }
//    motion.play('stand' | 'walk' | 'run' | 'sit' | 'lie')（動きと数値は sorenMotion.js）。rate は歩く・走るの足の速さの倍率
//    speed: { walk, run } 足がすべらない速さ（group の外の単位／秒）/ seat: 座る高さ（同じ単位。床から）
//    hands: { 左, 右 } 手に持たせるものを足す入れ物。腕が動いても、中身の向きは体の向きのまま（まっすぐ立つ）
//  形は soren.geo.js（作業台で workspace.bakeSoren() を呼ぶと書き出せる）
// ============================================================

const G = SOREN_GEO;
export const SOREN_HEIGHT = G.top - G.floor;   // 身長（モデル単位）
const LINE = 0.028;    // 輪郭線の太さ（モデル単位）
const GLOW = SOREN_LOOK.glow;   // 自発光（色に対する割合。塗りの数値は sorenMotion.js の SOREN_LOOK）
const HAND = [3.05, 6.17, -0.09];   // 左手の位置（T ポーズ。右は鏡写し）

const bytes = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));

function readGeo({ pos, nor, col, skin, index, shade }) {
  const p = new Int16Array(bytes(pos).buffer), n = p.length / 3, g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(Float32Array.from(p, v => v * G.unit), 3));
  g.setAttribute('normal', new THREE.BufferAttribute(Float32Array.from(new Int8Array(bytes(nor).buffer), v => v / 127), 3));
  if (col) {
    const pal = G.palette.map(c => new THREE.Color(c)), c = new Float32Array(n * 3);
    bytes(col).forEach((k, i) => pal[k].toArray(c, i * 3));
    const tint = SOREN_LOOK.ao.tint;   // すき間の濃淡（書き出しで焼き込んだ明るさ）。色ごとに効きを変えて青黒く
    if (shade) bytes(shade).forEach((v, i) => { for (let j = 0; j < 3; j++) c[i * 3 + j] *= Math.pow(v / 255, tint[j]) });
    g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  }
  const s = bytes(skin), si = new Uint16Array(n * 4), sw = new Float32Array(n * 4);   // 頂点ごとに [骨A, 骨B, B の重み]
  for (let i = 0; i < n; i++) {
    si[i * 4] = s[i * 3]; si[i * 4 + 1] = s[i * 3 + 1];
    sw[i * 4 + 1] = s[i * 3 + 2] / 255; sw[i * 4] = 1 - sw[i * 4 + 1];
  }
  g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4));
  g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4));
  g.setIndex(new THREE.BufferAttribute(new Uint16Array(bytes(index).buffer), 1));
  return g;
}

export function createSoren({ height = null, line = 1 } = {}) {
  const group = new THREE.Group(); group.name = 'Soren';
  const body = new THREE.Group(); body.position.y = -G.floor; group.add(body);   // 足の裏を原点の高さに

  // 骨
  const bones = {}, pos = {};
  for (const d of SOREN_RIG) for (const [s, k] of d.side ? [['左', 1], ['右', -1]] : [['', 1]]) {
    const b = new THREE.Bone(), up = d.parent && (SOREN_RIG.find(e => e.name === d.parent).side ? s : '') + d.parent;
    b.name = s + d.name; bones[b.name] = b;
    pos[b.name] = new THREE.Vector3(d.at[0] * k, d.at[1], d.at[2]);
    b.position.copy(pos[b.name]); if (up) b.position.sub(pos[up]);
    (up ? bones[up] : body).add(b);
  }
  group.updateMatrixWorld(true);
  const skeleton = new THREE.Skeleton(G.bones.map(n => bones[n]));

  // 体：アニメ塗り（段の影）。頂点の色で光らせる（自発光 = 色 × GLOW）
  const bodyMat = sorenToonMaterial({ vertexColors: true, emissive: new THREE.Color().setScalar(GLOW) });
  const toonCompile = bodyMat.onBeforeCompile;
  bodyMat.onBeforeCompile = sh => {
    toonCompile(sh);
    sh.fragmentShader = sh.fragmentShader.replace('vec3 totalEmissiveRadiance = emissive;', 'vec3 totalEmissiveRadiance = emissive * vColor;');
  };
  // 輪郭線：裏返した形を、カメラから見た空間で面の向きへふくらませる。太さは体の大きさ（modelMatrix の拡大）に合わせる
  const lineMat = new THREE.MeshBasicMaterial({ color: 0x113440, side: THREE.BackSide });
  lineMat.onBeforeCompile = sh => {
    sh.uniforms.lineW = { value: LINE * line };
    sh.vertexShader = 'uniform float lineW;\n' + sh.vertexShader.replace('#include <project_vertex>', `vec4 mvPosition = modelViewMatrix * vec4( transformed, 1.0 );
      mvPosition.xyz += normalize( normalMatrix * objectNormal ) * lineW * length( modelMatrix[1].xyz );
      gl_Position = projectionMatrix * mvPosition;`);
  };
  const meshes = [['体', G.body, bodyMat], ['顔', G.face, new THREE.MeshBasicMaterial({ vertexColors: true })], ...(line > 0 ? [['輪郭', G.line, lineMat]] : [])].map(([name, geo, mat]) => {
    const m = new THREE.SkinnedMesh(readGeo(geo), mat);
    m.name = name; m.castShadow = name === '体'; m.receiveShadow = false;
    m.frustumCulled = false;   // 動くと元の形からはみ出すので、画面の外の判定はしない
    m.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 4.5, 0), 20);
    if (name === '輪郭') m.userData.outline = true;
    body.add(m); m.updateMatrixWorld(true); m.bind(skeleton);
    return m;
  });

  const V = a => new THREE.Vector3(...a);
  const motion = createSorenMotion({
    bones, pos, floor: G.floor,
    soles: { 左: G.soles.左.map(V), 右: G.soles.右.map(V) },
    contacts: G.contacts.map(([bone, part, x, y, z]) => ({ bone, part, p: new THREE.Vector3(x, y, z) })),
  });

  const hands = {};
  for (const [s, k] of [['左', 1], ['右', -1]]) {
    const h = hands[s] = new THREE.Group(); h.name = s + '手';
    h.position.set(HAND[0] * k, HAND[1], HAND[2]).sub(pos[s + 'ひじ']);
    bones[s + 'ひじ'].add(h);
  }
  const _q = new THREE.Quaternion();
  const uprightHands = () => {
    for (const s in hands) hands[s].quaternion.copy(_q.copy(bones['腰'].quaternion).multiply(bones['胸'].quaternion)
      .multiply(bones[s + 'うで'].quaternion).multiply(bones[s + 'ひじ'].quaternion)).invert();
  };

  const scale = height ? height / SOREN_HEIGHT : 1;
  group.scale.setScalar(scale);
  motion.rest(); uprightHands();
  return {
    group, meshes, bones, hands, motion, scale,
    speed: { walk: motion.speed.walk * scale, run: motion.speed.run * scale },
    seat: SOREN_CHAIR.seat * scale,
    update(dt, rate = 1) { motion.update(dt, rate); uprightHands(); },
  };
}
