import * as THREE from 'three';

// ============================================================
//  Soren の関節の位置とモーション — 作業台（workspace/soren-motion.html）と部品（soren.js）の両方がこれを使う
//  ここの数値を変えると、どちらの動きも変わる。形（soren.geo.js）は作業台から書き出す
//  単位は Soren の root の単位（足の裏から頭のてっぺんまで約 8.7）・+z が正面・左＝+x
// ============================================================

// 関節の位置（T ポーズ）。side は左右の組（右は鏡写し）。r・to・label は作業台で見せる丸と線のためのもの
export const SOREN_RIG=[
  {name:'腰',parent:null,at:[0,5.67,0]},
  {name:'胸',parent:'腰',at:[0,5.67,0],r:0.3,label:'胸（腰から上）'},
  {name:'頭',parent:'胸',at:[0,7.035,0],r:0.11,to:[0,6.4,0],label:'頭（首）'},
  {name:'うで',parent:'胸',at:[0.88,6.28,-0.09],r:0.15,side:true,label:'うで（肩）'},
  {name:'ひじ',parent:'うで',at:[1.75,6.26,-0.09],r:0.11,to:[3.15,6.17,-0.09],side:true,label:'ひじ'},
  {name:'もも',parent:'腰',at:[0.68,3.51,-0.05],r:0.18,side:true,label:'もも（脚のつけ根）'},
  {name:'すね',parent:'もも',at:[0.67,2.15,0],r:0.17,to:[0.86,0.35,-0.09],side:true,label:'ひざ'},
];
// 見た目（塗り）— 作業台と部品の両方がこれを使う
//   tone=体の色にかける倍率 [赤, 緑, 青]（1 = 作業台で付けた色のまま。小さいほど暗い。青を残すと青黒く沈む。自発光にもかける。顔の板は変えない）
//   sat=彩度の倍率（1 = そのまま。大きいほど鮮やか。tone のあとにかける）
//   glow=自発光（色に対する割合。大きいほど影が薄く、のっぺりする）
//   toon=アニメ塗りの段の明るさ（0〜255。光の当たらない側 → 当たる側。段の数 = 個数）
//   shadeGlow=影の段での自発光の割合（自発光は光の向きに関係なく明るくするので、影の段では弱めて影を暗く見せる。1 で弱めない）
//   ao=すき間の濃淡（書き出すときに頂点ごとに焼き込む）：r=調べる距離・rays=1 頂点あたりの線の数・k=いちばん暗いときに引く割合
//      tint=暗くするときの色ごとの効き [赤, 緑, 青]（1 = 同じだけ。青を小さくすると影が青黒くなる。部品で読むときにかける）
export const SOREN_LOOK={tone:[0.58,0.62,0.76], sat:1.25, glow:0.3, toon:[45,125,255], shadeGlow:0.3, ao:{r:1.1, rays:32, k:0.75, tint:[1.15,1,0.6]}};
// アニメ塗りのマテリアル（MeshToonMaterial）。color か vertexColors を渡す。色と自発光は tone 倍にして、彩度を sat 倍にして描く
//   onBeforeCompile を足すときは、元の m.onBeforeCompile も呼ぶ
let _toonMap=null;
export function sorenToonMaterial(opt){
  if(!_toonMap){
    _toonMap=new THREE.DataTexture(new Uint8Array(SOREN_LOOK.toon),SOREN_LOOK.toon.length,1,THREE.RedFormat);
    _toonMap.minFilter=_toonMap.magFilter=THREE.NearestFilter; _toonMap.generateMipmaps=false; _toonMap.needsUpdate=true;
  }
  const m=new THREE.MeshToonMaterial({...opt,gradientMap:_toonMap});
  const tone=`vec3(${SOREN_LOOK.tone.map(v=>v.toFixed(3)).join(',')})`, sat=SOREN_LOOK.sat.toFixed(3);
  const look=c=>`${c} *= ${tone}; ${c} = max(mix(vec3(dot(${c}, vec3(0.299, 0.587, 0.114))), ${c}, ${sat}), 0.0);`;
  m.onBeforeCompile=sh=>{sh.fragmentShader=sh.fragmentShader
    .replace('#include <color_fragment>',`#include <color_fragment>\n\t${look('diffuseColor.rgb')}`)
    .replace('#include <emissivemap_fragment>',`#include <emissivemap_fragment>\n\t${look('totalEmissiveRadiance')}`)
    // 影の段では自発光も弱める（いちばん強い向きの光＝1 つ目の平行光で段を決める）
    .replace('#include <aomap_fragment>',`#include <aomap_fragment>\n#if NUM_DIR_LIGHTS > 0\n\ttotalEmissiveRadiance *= mix(${SOREN_LOOK.shadeGlow.toFixed(3)}, 1.0, texture2D(gradientMap, vec2(dot(normal, directionalLights[0].direction) * 0.5 + 0.5, 0.0)).r);\n#endif`);};
  return m;
}
export const SOREN_CHAIR={seat:1.28, z:-1.3};   // 椅子：座面の高さ（床から）と、立っている所からの前後の位置

// Soren の立ち姿（骨の向き。書いていない骨はまっすぐ）。モーションの基本の形にもなる
export const SOREN_STAND={
  左うで:[0.00747,0.01137,-0.54899,0.83572], 右うで:[0.00747,-0.01137,0.54899,0.83572],
  左ひじ:[0.19932,-0.13611,-0.03163,0.96992], 右ひじ:[0.19932,0.13611,0.03163,0.96992],
  左もも:[-0.00231,-0.08102,-0.0518,0.99536], 右もも:[-0.00231,0.08102,0.0518,0.99536],
};
// 歩く・走るの数値（角度は度）
//   cycle=左右 1 歩ずつの秒数・duty=片足が地面についている割合（0.5 より小さいと両足が浮く間ができる）・hop=浮く高さ
//   leg=片脚の動き [位相, ももを前へ振る角, ひざを曲げる角]。位相 0=足が前で地面につく → duty で後ろで離れる → 1 で次の接地。反対の脚は半周ずれる
//   arm=腕を振る角・elbow=[ひじの曲げ, 腕が前のとき足す曲げ]・lean=前かがみ・twist=胸のひねり・yaw / roll=腰のひねり / 傾き・sway=体重ののった足へ寄る量
//   inner=立ち姿の内股をどれだけ残すか（1=立ち姿と同じ・0=まっすぐ）
//   knee=ひざを外へ開く角（ももを縦の軸で外へひねる。振る向き・ひざの曲がる向きも一緒に外へ）・spread=脚を横へ開く角
export const SOREN_MOTION={
  walk:{cycle:1.0,duty:0.5,hop:0,arm:24,elbow:[8,14],lean:2,twist:6,yaw:3,roll:1.5,sway:0.06,inner:1,knee:7,spread:1.5,
    leg:[[0,22,4],[0.12,14,12],[0.25,3,6],[0.4,-12,4],[0.5,-19,10],[0.6,-16,36],[0.72,4,54],[0.85,22,30],[0.95,25,8]]},
  run:{cycle:0.62,duty:0.35,hop:0.24,arm:38,elbow:[70,14],lean:10,twist:9,yaw:4,roll:2,sway:0.03,inner:0.25,knee:7,spread:1.5,
    leg:[[0,27,28],[0.1,19,46],[0.18,11,48],[0.26,-2,30],[0.35,-17,5],[0.45,-24,45],[0.6,-3,92],[0.75,26,86],[0.88,36,56]]},
};
// 座る・寝そべる（立ち姿 → その姿勢へ 1 回動いて、そのあとは小さな動きをくり返す）
//   sit：drop / back=腰を下ろす・うしろへ引く量・bow=途中の前かがみ・arm=腕を前へ出す角
//   lie：右を下にした横向き（しゃがむ → ひざをつく → 右手をついて横座り → ひじをついて頭を手で支える）
//     keys=[時刻 0〜1, 腰の [横へたおす, ひねり, 前かがみ], 胸の同じ 3 つ, 頭の同じ 3 つ（どれも床から見た角度）, 左ももの [前へ, 内へ] と ひざ, 右の同じ 3 つ]
//     rise=起き上がるときにかける時間の倍率（time × rise 秒。寝るときと同じかゆっくり）・slide=横へずれる量・head=右手をそえる所（首から見た頭の上の位置）・sink=床で服がつぶれて見えるよう沈めてよい量
// 立っているときの待機：breath=息で胸が前後する角・head=首をかしげる角（座っているときは 3）・arm=腕が息に合わせて開く角・time=1 呼吸の秒数
export const SOREN_IDLE={breath:0.8,head:1,arm:1.2,time:3.2};
export const SOREN_ACT={
  sit:{time:1.3,drop:1.33,back:1.3,bow:26,arm:14},
  lie:{time:2.6,keys:[
      //  時刻   腰           胸            頭          左もも・ひざ   右もも・ひざ
      [0,     0,0,0,       0,0,0,        0,0,0,      0,0,0,        0,0,0],
      [0.2,   0,0,12,      0,0,24,       0,0,12,     57,0,85,      57,0,85],
      [0.4,   0,0,8,       0,0,16,       0,0,6,      5,0,88,       5,0,88],
      [0.66,  46,-12,0,    64,-22,8,     40,-5,8,    56,-10,122,   54,0,122],
      [1,     88,-15,0,    75,-35,0,     74,-5,4,    35,-22,62,    8,-8,12]],
    rise:1.3,slide:-1.2,head:[-1.02,0.75,0.35],sink:{ワンピース:0.4,ケープ:0.3,リボン:0.3,うしろのすそ:0.8}},
};
// createSorenMotion(rig)：play('stand' | 'walk' | 'run' | 'sit' | 'lie') で切り替え（0.25 秒でなめらかにつなぐ）、update(dt) で動かす、rest() ですぐ立ち姿
//   その場で動く。前へ進ませるときは speed[名前]（root の単位／秒）で動かすと足がすべらない（ほかの速さなら update の rate で足を合わせる）
//   体の高さは、ついている足の裏がちょうど床にくるように毎回決める
export function createSorenMotion(rig){
  const {bones,pos,soles,floor}=rig, D=Math.PI/180, TAU=Math.PI*2, names=Object.keys(bones);
  const X=new THREE.Vector3(1,0,0), Y=new THREE.Vector3(0,1,0), Z=new THREE.Vector3(0,0,1);
  const rot=(ax,deg)=>new THREE.Quaternion().setFromAxisAngle(ax,deg*D);
  const stand=n=>SOREN_STAND[n]?new THREE.Quaternion().fromArray(SOREN_STAND[n]).normalize():new THREE.Quaternion();
  const S=Object.fromEntries(names.map(n=>[n,stand(n)]));
  const hipOff={}, kneeOff={};
  for(const s of ['左','右']){hipOff[s]=pos[s+'もも'].clone().sub(pos['腰']);kneeOff[s]=pos[s+'すね'].clone().sub(pos[s+'もも']);}
  // くり返す点の間をなめらかに結ぶ（k 列め）
  const curve=(keys,p,k)=>{
    const n=keys.length, at=i=>{const w=Math.floor(i/n),e=keys[i-w*n];return [e[0]+w,e[k]];};
    let i=n-1; while(i>0&&p<keys[i][0])i--;
    const a=at(i-1),b=at(i),c=at(i+1),d=at(i+2), h=c[0]-b[0], t=(p-b[0])/h;
    const mb=(c[1]-a[1])/(c[0]-a[0])*h, mc=(d[1]-b[1])/(d[0]-b[0])*h;
    return (2*t**3-3*t*t+1)*b[1]+(t**3-2*t*t+t)*mb+(3*t*t-2*t**3)*c[1]+(t**3-t*t)*mc;
  };
  // 足の裏のいちばん低い点（腰の高さが T ポーズのままのとき）
  const v=new THREE.Vector3();
  const foot=(q,s)=>{
    let y=Infinity,z=0;
    for(const p of soles[s]){
      v.copy(p).applyQuaternion(q[s+'すね']).add(kneeOff[s]).applyQuaternion(q[s+'もも']).add(hipOff[s]).applyQuaternion(q['腰']).add(pos['腰']);
      if(v.y<y){y=v.y;z=v.z;}
    }
    return {y,z};
  };
  const wrap=p=>p-Math.floor(p);
  // 位相 ph（左足が前でつく所が 0）での骨の向き
  const angles=(m,ph)=>{
    const q={}, c=Math.cos(ph*TAU), sn=Math.sin(ph*TAU);
    q['腰']=rot(Y,-m.yaw*c).multiply(rot(Z,m.roll*sn));
    q['胸']=rot(X,m.lean).multiply(rot(Y,(m.twist+m.yaw)*c)).multiply(rot(Z,-m.roll*sn));
    q['頭']=rot(X,-m.lean*0.8).multiply(rot(Y,-m.twist*0.9*c));   // 顔は前を向いたまま
    for(const [s,o] of [['左',0],['右',0.5]]){
      const p=wrap(ph+o), a=Math.cos(p*TAU), out=s==='左'?1:-1;   // a=1 で脚が前・腕はうしろ。out：外へ開く向き（左＝+x）
      q[s+'もも']=rot(Y,out*(m.knee||0)).multiply(rot(X,-curve(m.leg,p,1))).multiply(rot(Z,out*(m.spread||0))).multiply(new THREE.Quaternion().slerp(S[s+'もも'],m.inner));
      q[s+'すね']=S[s+'すね'].clone().multiply(rot(X,Math.max(0,curve(m.leg,p,2))));
      const U=S[s+'うで'];
      q[s+'うで']=rot(X,m.arm*a).multiply(U);
      // ひじは体の横向きの軸で前へ曲げる（腕の骨の向きに直してからかける）
      q[s+'ひじ']=U.clone().invert().multiply(rot(X,-(m.elbow[0]+m.elbow[1]*(0.5-0.5*a)))).multiply(U).multiply(S[s+'ひじ']);
    }
    return q;
  };
  const support=(m,ph,s)=>foot(angles(m,wrap(ph)),s).y;   // その位相での足の低さ
  const sample=(name,ph)=>{
    if(name==='stand'){const q=S;return {q,y:floor-Math.min(foot(q,'左').y,foot(q,'右').y),x:0};}
    const m=SOREN_MOTION[name], q=angles(m,ph);
    let y;
    if(m.duty>=0.5){   // 歩き：低いほうの足を床に。入れかわる所は角が立たないよう少しならす
      const a=-foot(q,'左').y, b=-foot(q,'右').y, k=0.05, h=Math.max(0,k-Math.abs(a-b))/k;
      y=floor+Math.max(a,b)+h*h*k*0.25;
    }else{             // 走り：ついている足を床に。どちらもついていない間は、離れた高さから次につく高さまで山なりに飛ぶ
      const s=wrap(ph)<0.5?'左':'右', p=wrap(ph)%0.5;
      if(p<=m.duty)y=floor-foot(q,s).y;
      else{
        const u=(p-m.duty)/(0.5-m.duty), base=s==='左'?0:0.5, other=s==='左'?'右':'左';
        const y0=floor-support(m,base+m.duty,s), y1=floor-support(m,base+0.5,other);
        y=y0+(y1-y0)*u+m.hop*4*u*(1-u);
      }
    }
    return {q,y,x:m.sway*Math.sin(ph*TAU)};
  };
  // --- 座る・寝そべる ---
  const parent=Object.fromEntries(names.map(n=>[n,bones[n].parent.isBone?bones[n].parent.name:null]));
  const ease=t=>{t=Math.max(0,Math.min(1,t));return t*t*(3-2*t);};
  // 骨ごとの、root の座標での位置と向き
  const fk=(q,off)=>{
    const o={};
    names.forEach(n=>{
      const u=parent[n];
      if(!u){o[n]={p:pos[n].clone().add(off),q:q[n].clone()};return;}
      o[n]={p:pos[n].clone().sub(pos[u]).applyQuaternion(o[u].q).add(o[u].p),q:o[u].q.clone().multiply(q[n])};
    });
    return o;
  };
  const at=(w,n,p)=>p.clone().applyQuaternion(w[n].q).add(w[n].p);
  const mean=Object.fromEntries(['左','右'].map(s=>[s,soles[s].reduce((a,p)=>a.add(p),new THREE.Vector3()).divideScalar(soles[s].length)]));
  const standY=floor-Math.min(foot(S,'左').y,foot(S,'右').y), stood=fk(S,new THREE.Vector3(0,standY,0));
  const plant=Object.fromEntries(['左','右'].map(s=>[s,at(stood,s+'すね',mean[s])]));   // 立ち姿での足の場所
  const leg=(q,s,a,k)=>{q[s+'もも']=rot(X,-a).multiply(S[s+'もも']);q[s+'すね']=S[s+'すね'].clone().multiply(rot(X,k));};
  // 足が plant の場所にくるように、もも と ひざ の角度をさがす
  const plantLeg=(q,s,off)=>{
    const hip=at(fk(q,off),'腰',hipOff[s]), t=plant[s], d=Math.min(3.1,Math.hypot(t.y-hip.y,t.z-hip.z));
    const A=kneeOff[s].length(), B=mean[s].length();
    const err=(a,k)=>{leg(q,s,a,k);const f=at(fk(q,off),s+'すね',mean[s]);return [f.y-t.y,f.z-t.z];};
    let k=180-Math.acos(Math.max(-1,Math.min(1,(A*A+B*B-d*d)/(2*A*B))))/D, a=k/2;
    for(let i=0;i<8;i++){
      const e=err(a,k); if(Math.hypot(e[0],e[1])<1e-4)break;
      const h=0.5, ea=err(a+h,k), ek=err(a,k+h), m=[(ea[0]-e[0])/h,(ek[0]-e[0])/h,(ea[1]-e[1])/h,(ek[1]-e[1])/h], det=m[0]*m[3]-m[1]*m[2];
      if(Math.abs(det)<1e-7)break;
      const lim=x=>Math.max(-25,Math.min(25,x));
      a-=lim((m[3]*e[0]-m[1]*e[1])/det); k=Math.max(0,k-lim((m[0]*e[1]-m[2]*e[0])/det));
    }
    leg(q,s,a,k);
  };
  const base=()=>Object.fromEntries(names.map(n=>[n,S[n].clone()]));
  const swingArm=(q,s,a)=>{q[s+'うで']=rot(X,-a).multiply(S[s+'うで']);};
  let sitLow=0;   // 低い椅子のとき、腰をさらに下ろす量（play の low）
  // t=0（立ち姿）〜1（座った姿）。idle=座ったあとの小さな動きの強さ・c=その時計
  const sit=(t,idle,c)=>{
    const m=SOREN_ACT.sit, q=base(), z=ease(t*1.15), y=ease((t-0.06)/0.94), mid=Math.sin(Math.PI*ease(t));
    const br=idle*Math.sin(c*TAU/3.2);
    q['腰']=rot(X,mid*8); q['胸']=rot(X,mid*(m.bow-8)+2*y+br*0.8); q['頭']=rot(X,-mid*14-br*0.6).multiply(rot(Z,idle*3*Math.sin(c*TAU/6.4)));
    // 腰の骨は高い所にあるので、脚のつけ根がねらった場所にくるように合わせる
    const d=new THREE.Vector3(0,pos['左もも'].y-pos['腰'].y,0), off=d.clone().sub(d.clone().applyQuaternion(q['腰'])).add(new THREE.Vector3(0,standY-(m.drop+sitLow+standY)*y,-m.back*z));
    for(const s of ['左','右']){swingArm(q,s,m.arm*y+mid*12);plantLeg(q,s,off);}
    return {q,x:off.x,y:off.y,z:off.z};
  };
  // 腕：手を to に置く（ひじは pole の向きへ出る）
  const armOff={}, handOff={};
  for(const [s,k] of [['左',1],['右',-1]]){armOff[s]=pos[s+'ひじ'].clone().sub(pos[s+'うで']);handOff[s]=new THREE.Vector3((3.15-pos['左ひじ'].x)*k,-0.09,0);}
  const reach=(q,w,s,to,pole,mix)=>{
    const a=armOff[s].length(), b=handOff[s].length(), sh=w[s+'うで'].p, v=to.clone().sub(sh), L=a+b, r0=v.length()/L, d=L*(r0<0.85?r0:0.85+0.14*(1-Math.exp(-(r0-0.85)/0.14))); v.normalize();   // 伸びきる手前からゆるやかに（ひじが急に伸びないように）
    const h=(a*a-b*b+d*d)/(2*d), up=pole.clone().addScaledVector(v,-pole.dot(v)).normalize();
    const e=v.clone().multiplyScalar(h).addScaledVector(up,Math.sqrt(Math.max(0,a*a-h*h)));
    const f=v.clone().multiplyScalar(d).sub(e).normalize(); e.normalize();
    const U=new THREE.Quaternion().setFromUnitVectors(armOff[s].clone().normalize(),e), F=new THREE.Quaternion().setFromUnitVectors(handOff[s].clone().normalize(),f);
    q[s+'うで'].slerp(w['胸'].q.clone().invert().multiply(U),mix); q[s+'ひじ'].slerp(U.clone().invert().multiply(F),mix);
  };
  const keyed=(keys,t,k)=>{   // くり返さない版。両端は止まる
    let i=0; while(i<keys.length-2&&t>keys[i+1][0])i++;
    const g=j=>(j<=0||j>=keys.length-1)?0:(keys[j+1][k]-keys[j-1][k])/(keys[j+1][0]-keys[j-1][0]);
    const h=keys[i+1][0]-keys[i][0], u=(t-keys[i][0])/h;
    return (2*u**3-3*u*u+1)*keys[i][k]+(u**3-2*u*u+u)*h*g(i)+(3*u*u-2*u**3)*keys[i+1][k]+(u**3-u*u)*h*g(i+1);
  };
  const lieBody=(t,idle,c)=>{
    const K=k=>keyed(SOREN_ACT.lie.keys,t,k), q=base(), br=idle*Math.sin(c*TAU/3.4), sw=idle*Math.sin(c*TAU/4.6);
    const turn=(k,add=0)=>rot(Z,K(k)+add).multiply(rot(Y,K(k+1))).multiply(rot(X,K(k+2)));
    const P=turn(1), C=turn(4,br*0.8), H=turn(7,sw*2);
    q['腰']=P; q['胸']=P.clone().invert().multiply(C); q['頭']=C.clone().invert().multiply(H);
    for(const [s,k,w] of [['左',10,sw*7],['右',13,0]]){
      leg(q,s,K(k),Math.max(0,K(k+2)+w));
      q[s+'もも']=rot(Z,K(k+1)).multiply(q[s+'もも']);
    }
    return q;
  };
  // 前後の位置：しゃがむまでは足、ひざをつくまでは ひざ の場所を動かさない。そのあとは横へたおれるだけ
  const zero=new THREE.Vector3(), [,{0:T1},{0:T2}]=SOREN_ACT.lie.keys;
  const footZ=(w)=>(at(w,'左すね',mean['左']).z+at(w,'右すね',mean['右']).z)/2, kneeZ=w=>(w['左すね'].p.z+w['右すね'].p.z)/2;
  const crouch=fk(lieBody(T1,0,0),zero), kneeAt=kneeZ(crouch)+footZ(stood)-footZ(crouch), endZ=kneeAt-kneeZ(fk(lieBody(T2,0,0),zero));
  const lie=(t,idle,c)=>{
    const q=lieBody(t,idle,c), w=fk(q,zero), soft=ease((t-0.45)/0.55), m=SOREN_ACT.lie, sink=m.sink, k2=ease((t-0.3)/0.3);
    const z=(t<=T1?footZ(stood)-footZ(w):kneeAt-kneeZ(w))*(1-k2)+endZ*k2, x=m.slide*ease((t-T2)/(1-T2));
    let low=Infinity;
    for(const k of rig.contacts){
      if(/うで|ひじ/.test(k.bone))continue;
      const f=Object.keys(sink).find(n=>k.part.startsWith(n));
      low=Math.min(low,v.copy(k.p).applyQuaternion(w[k.bone].q).add(w[k.bone].p).y+(f?sink[f]*soft:0));
    }
    const y=floor-low, W=fk(q,new THREE.Vector3(x,y,z)), R=W['右うで'].p, L=W['左うで'].p;
    // 右手：まず横の床について体を支え、ひじを床に下ろしながら頭の下へ
    const up=ease((t-0.66)/0.34), a=ease((t-0.4)/0.24), b=ease((t-0.55)/0.4);
    if(a>0)reach(q,W,'右',new THREE.Vector3(R.x-1.0,floor+0.2,R.z+0.3).lerp(at(W,'頭',new THREE.Vector3(...m.head)),up),new THREE.Vector3(0,-1,0.25),a);
    // 左手：おなかの前の床へ
    if(b>0)reach(q,W,'左',new THREE.Vector3(L.x+0.45,floor,L.z+0.8),new THREE.Vector3(0.2,0.3,1),b);
    return {q,x,y,z};
  };
  // 立ち姿の待機。腰と脚は動かさないので、足は床についたまま
  const standIdle=(i,c)=>{
    const m=SOREN_IDLE, q=base(), b=i*Math.sin(c*TAU/m.time);
    q['胸']=rot(X,b*m.breath); q['頭']=rot(X,-b*m.breath*0.75).multiply(rot(Z,i*m.head*Math.sin(c*TAU/(m.time*2))));
    for(const [s,k] of [['左',1],['右',-1]])q[s+'うで']=rot(Z,k*b*m.arm).multiply(S[s+'うで']);
    return {q,x:0,y:standY};
  };
  const acts={sit,lie};
  const apply=r=>{names.forEach(n=>bones[n].quaternion.copy(r.q[n]));bones['腰'].position.set(pos['腰'].x+r.x,pos['腰'].y+r.y,pos['腰'].z+(r.z||0));};
  const speed={stand:0};
  for(const k of ['walk','run']){
    const m=SOREN_MOTION[k]; speed[k]=(foot(angles(m,0),'左').z-foot(angles(m,m.duty),'左').z)/(m.duty*m.cycle);
  }
  let now='stand', phase=0, from=null, fade=1;
  let t=0, dir=1, idle=0, clock=0, next=null;   // 座る・寝そべる：進み具合・向き（-1 で起き上がる）・着いたあとの小さな動き・起きたあとの動き
  const FADE=0.25;
  const sway={amount:1,speed:1};   // 待機の揺れ（息・首や足の小さな動き）の幅と速さの倍率
  const start=name=>{
    const b=bones['腰'].position, o=pos['腰'];
    from={q:Object.fromEntries(names.map(n=>[n,bones[n].quaternion.clone()])),x:b.x-o.x,y:b.y-o.y,z:b.z-o.z};
    fade=0; if(now==='stand'||acts[now])phase=0.2; now=name; next=null; t=0; dir=1; idle=0; clock=0;   // 立ち姿からは、片足で立っている所から歩き出す
  };
  return {
    speed, sway, sample:(name,p,i=0,c=0)=>name==='stand'?standIdle(i,c):acts[name]?acts[name](p,i,c):sample(name,p),
    get current(){return now;},
    get progress(){return acts[now]?t:0;},   // 座る・寝そべるの進み具合（0〜1）
    get rising(){return !!acts[now]&&dir<0;},   // 座る・寝そべるから起き上がっている途中か
    // low：座るとき、椅子が SOREN_CHAIR.seat より低い分（足は床に着けたまま、ひざを深く曲げる）
    // quick=true なら起き上がる動きをはさまず、すぐ次の動きへつなぐ
    play(name,{quick=false,low=0}={}){
      if(name==='sit')sitLow=low;
      if(quick&&name===now&&!(acts[now]&&dir<0))return;
      if(!acts[now]||quick){start(name);return;}
      if(name===now){dir=1;next=null;}else{dir=-1;next=name;}   // 座って・寝そべっているときは、起き上がってから次へ
    },
    rest(){now='stand';from=null;fade=1;t=0;idle=0;next=null;apply(sample('stand',0));},
    // rate：歩く・走るの足の速さの倍率（進む速さに足を合わせるとき）
    update(dt,rate=1){
      let r;
      if(acts[now]){
        clock+=dt*sway.speed; idle=Math.max(0,Math.min(1,idle+(dir>0&&t>=1?dt/0.8:-dt/0.3)));
        t=Math.max(0,Math.min(1,t+dir*dt/(SOREN_ACT[now].time*(dir<0?SOREN_ACT[now].rise||1:1))));
        if(dir<0&&t===0){start(next);}
      }
      if(acts[now])r=acts[now](t,idle*sway.amount,clock);
      else if(now==='stand'){clock+=dt*sway.speed;idle=Math.min(1,idle+dt/0.8);r=standIdle(idle*sway.amount,clock);}
      else{phase=wrap(phase+dt*rate/SOREN_MOTION[now].cycle);r=sample(now,phase);}
      if(from){
        fade=Math.min(1,fade+dt/FADE); const w=fade*fade*(3-2*fade);
        r={q:Object.fromEntries(names.map(n=>[n,from.q[n].clone().slerp(r.q[n],w)])),x:from.x+(r.x-from.x)*w,y:from.y+(r.y-from.y)*w,z:from.z+((r.z||0)-from.z)*w};
        if(fade===1)from=null;
      }
      apply(r);
    },
  };
}
