import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// バベルの塔（babel）— ブリューゲルのバベルの塔をうんと簡略化した、らせんの塔
// いちばん下の段は平らな円筒の土台で、その根元の地面に接する所に東西南北の入り口がある
// 土台の上で 1 本のスロープ（ランプ）が塔の外まわりを ぐるぐる巻いて上がっていく。1 周するごとに壁が 1 段内側へ下がり、半径が細くなる
// らせんの壁には黒いアーチの窓を並べる。てっぺんは平らな屋上
// 原点 = 底面の中心、単位 1 = 1m。スロープは +x から始まり、上から見て反時計回り（x → z の向き）に上がる
const BABEL={
  R0:72,          // らせんの大きさを決める半径（らせんの 1 周目の壁はこれより W 内側）
  RBASE:71,       // 土台（いちばん外の壁）の半径
  TURNS:2,        // スロープの周回数（らせんの段の数はこれ＋1。土台を足すと全部で これ＋2 段）
  TIER:10,        // 1 段の高さ（土台の高さ・スロープが 1 周で上がる高さ）
  RTOP:43.2,      // 屋上（いちばん内の壁）の半径
  SINK:20,        // 土台の壁を地面の下へ伸ばす量（星の丸みと、山C の頂上の縁（半径 70m）から 1 段下がる分で縁が浮かないように）
  SEG:18,         // 1 周の分割数
  ARCH:{w:2.0,h:4.6,gap:4.8,minBand:7.5,lift:0.08},   // アーチの窓（幅・高さ・間隔・これより低い壁には付けない・壁から浮かせる量）
  DOOR:{w:4.0,h:6.5,lift:0.1,under:1.0,div:4},        // 入り口のアーチ（幅・地面からの高さ・壁から浮かせる量・地面の下へ伸ばす量・上の半円の分割数）
  COLOR:{wall:0x6b6964,ramp:0xb59d76,arch:0x2e2622,door:0x000000,roof:0xb99f78,line:0x2a2d33},
};

const TAU=Math.PI*2;

// groundY(x, z): ローカルの (x, z) の所の地面の高さ（ローカルの y）。入り口の下端をそこへ合わせる。省略時は 0
//   置く側（coccolith.js）が地表にレイを飛ばして渡す。星の丸みと山の段で、土台の縁の地面は原点より低い
export function createBabel({groundY=()=>0}={}){
  const B=BABEL;
  const group=new THREE.Group();
  group.name='バベルの塔';
  const W=(B.R0-B.RTOP)/(B.TURNS+2);   // スロープの幅（1 周で壁が内へ下がる量）
  const Y0=B.TIER;                      // 土台の上面（らせんの始まり）の高さ
  const T=B.TURNS*TAU;                  // スロープの終わりの角度（t）
  const END=T+TAU;                      // いちばん内の壁の終わり
  const Htop=Y0+B.TIER*(B.TURNS+1);     // 屋上の高さ
  const R=t=>B.R0-W-W*t/TAU;            // らせんの壁の半径（R0 から W 内側で始まる）
  const H=t=>Y0+B.TIER*t/TAU;
  const P=(r,t,y)=>[r*Math.cos(t),y,r*Math.sin(t)];
  const N=Math.ceil(END/TAU*B.SEG);
  const angles=n=>Array.from({length:n+1},(_,i)=>TAU*i/B.SEG);   // 1 周 SEG 分割の角度（0〜n 番目）

  const mat=c=>new THREE.MeshLambertMaterial({color:c});
  const lineMat=new THREE.LineBasicMaterial({color:B.COLOR.line});
  const add=(geo,m,name,outline=true)=>{
    const mesh=new THREE.Mesh(geo,m);
    mesh.name=name; mesh.castShadow=true; mesh.receiveShadow=true;
    if(outline){
      const line=new THREE.LineSegments(new THREE.EdgesGeometry(geo,20),lineMat);
      line.userData.outline=true; mesh.add(line);
    }
    group.add(mesh);
    return mesh;
  };
  // 帯（2 本の点の列の間を三角形でつなぐ）。表の向きが want(点) の向きになるように巻きをそろえる
  const strip=(rowA,rowB,want)=>{
    const pos=[],idx=[];
    const n=rowA.length;
    for(let i=0;i<n;i++)pos.push(...rowA[i]);
    for(let i=0;i<n;i++)pos.push(...rowB[i]);
    const v=new THREE.Vector3(),a=new THREE.Vector3(),b=new THREE.Vector3(),c=new THREE.Vector3();
    const tri=(i,j,k)=>{
      a.fromArray(pos,i*3); b.fromArray(pos,j*3); c.fromArray(pos,k*3);
      const nrm=new THREE.Vector3().subVectors(b,a).cross(v.subVectors(c,a));
      const ctr=a.clone().add(b).add(c).divideScalar(3);
      if(nrm.dot(want(ctr))>=0)idx.push(i,j,k); else idx.push(i,k,j);
    };
    for(let i=0;i<n-1;i++){tri(i,i+1,n+i); tri(i+1,n+i+1,n+i);}
    const geo=new THREE.BufferGeometry();
    geo.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    return geo;
  };
  const outward=p=>new THREE.Vector3(p.x,0,p.z);
  const up=()=>new THREE.Vector3(0,1,0);

  // 土台: 半径 RBASE の円筒の壁（地面の下から土台の上面まで）と、上面の縁（土台の縁から、らせんの 1 周目の壁まで）
  //   上面の縁は、らせんの壁が 1 周で内へ下がるぶん広がっていく（RBASE−R0+W から RBASE−R0+2W へ）。角度 0 のすき間はスロープの始まり（同じ高さ）が埋める
  const baseAng=angles(B.SEG);
  const baseWall=strip(baseAng.map(s=>P(B.RBASE,s,-B.SINK)),baseAng.map(s=>P(B.RBASE,s,Y0)),outward);
  const baseTop=strip(baseAng.map(s=>P(R(s),s,Y0)),baseAng.map(s=>P(B.RBASE,s,Y0)),up);

  // らせんの壁: 角度 s の壁は半径 R(s)、下端はその外のスロープ（s-2π）の高さ、上端はその内のスロープ（s）の高さ
  //   最初の 1 周は外にスロープが無いので土台の上面から。スロープが終わった先（s > T）は屋上の高さまで
  const wallBot=[],wallTop=[];
  for(const s of angles(N)){
    const bot=s<TAU?Y0:H(s-TAU), top=s<=T?H(s):Htop;
    wallBot.push(P(R(s),s,bot)); wallTop.push(P(R(s),s,top));
  }
  // スロープの終わり（s = T）で壁の上端が段になるので、そこで壁を切って 2 枚にする
  const iT=Math.round(T/END*N);
  const wallA=strip(wallBot.slice(0,iT+1),wallTop.slice(0,iT+1),outward);
  const wallTopB=wallBot.slice(iT).map(p=>[p[0],Htop,p[2]]);
  const wallB=strip(wallBot.slice(iT),wallTopB,outward);
  // スロープの終わり（屋上まで）の切り口
  const capEnd=strip([P(R(T+TAU),T,H(T)),P(R(T),T,H(T))],[P(R(T+TAU),T,Htop),P(R(T),T,Htop)],()=>new THREE.Vector3(-Math.sin(T),0,Math.cos(T)));
  add(mergeGeometries([baseWall,wallA,wallB,capEnd]),mat(B.COLOR.wall),'壁');

  // スロープの上面: 外の縁は R(t)、内の縁は R(t)-W。土台の上面の縁と同じ色にする
  const NR=Math.ceil(T/TAU*B.SEG);
  const rampAng=angles(NR);
  const ramp=strip(rampAng.map(t=>P(R(t),t,H(t))),rampAng.map(t=>P(R(t)-W,t,H(t))),up);
  add(mergeGeometries([ramp,baseTop]),mat(B.COLOR.ramp),'スロープ');

  // 屋上: いちばん内の壁（s = T〜END）の内側を、中心から扇で埋める
  {
    const pos=[0,Htop,0],idx=[];
    const n=wallTopB.length;
    for(const p of wallTopB)pos.push(...p);
    for(let i=1;i<n;i++)idx.push(0,i+1,i);
    const geo=new THREE.BufferGeometry();
    geo.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
    geo.setIndex(idx); geo.computeVertexNormals();
    add(geo,mat(B.COLOR.roof),'屋上');
  }

  // 土台の壁（1 周 SEG 枚の平らな板）の上の点: 角度 s の所の板の上の点を、外向きへ lift 浮かせた位置
  const onBase=(s,y,lift)=>{
    s=((s%TAU)+TAU)%TAU;
    const i=Math.min(Math.floor(s/TAU*B.SEG),B.SEG-1), s0=TAU*i/B.SEG, s1=TAU*(i+1)/B.SEG;
    const a=new THREE.Vector3(...P(B.RBASE,s0,y)), b=new THREE.Vector3(...P(B.RBASE,s1,y));
    const p=a.clone().lerp(b,(s-s0)/(s1-s0));
    const len=Math.hypot(b.x-a.x,b.z-a.z);
    p.x+=(b.z-a.z)/len*lift; p.z+=-(b.x-a.x)/len*lift;
    return p;
  };

  // 入り口のアーチ（黒い板。中の部屋は coccolith 側の src/interiors/babel.js）: 土台の根元の、地面に接する所の東西南北 4 か所
  //   下端はその所の地面の高さ（groundY）に合わせ、地面の下へ under だけ伸ばす（地面の坂で すき間が出ないように）
  //   ローカルの向き: +Z = 北、−Z = 南、+X = 西（lon+）、−X = 東（lon−）
  //   長方形の上に半円のアーチ（半円は div 個の直線に分ける。4 なら頂点は 45° ごと）。板の角（継ぎ目）にかかっても沿うように、角の所で縦に切って折る
  //   入り口ごとに別のメッシュにする（近づくと輪郭を光らせるため）。userData.entrances[i].shape(pad, lift) で、
  //   同じ形を pad だけ大きくして壁から lift 浮かせた三角形（BufferGeometry）と輪郭の点の列（光る輪郭用）を作れる
  const D=B.DOOR, doors=[];
  {
    const r=B.RBASE;
    // phi の向き・地面の高さ gy の入り口の形
    const shape=(phi,gy,pad,lift)=>{
      const rr=D.w/2+pad, hRect=D.h-D.w/2;
      // 上の半円の頂点（x は左から右へ）。topY(x) はその折れ線の高さ
      const arcPts=Array.from({length:D.div+1},(_,k)=>{const a=Math.PI*(1-k/D.div);return [rr*Math.cos(a),hRect+rr*Math.sin(a)];});
      const topY=x=>{
        for(let k=0;k<D.div;k++){
          const [xa,ya]=arcPts[k],[xb,yb]=arcPts[k+1];
          if(x<=xb+1e-9)return ya+(yb-ya)*Math.max(0,Math.min(1,(x-xa)/(xb-xa)));
        }
        return arcPts[D.div][1];
      };
      // 横の切れ目: 半円の頂点・板の角
      const xs=arcPts.map(p=>p[0]);
      for(let i=-B.SEG;i<=2*B.SEG;i++){const x=(TAU*i/B.SEG-phi)*r; if(Math.abs(x)<rr)xs.push(x);}
      xs.sort((u,v)=>u-v);
      const v=(x,y)=>onBase(phi+x/r,y,lift);
      const pos=[], loop=[v(xs[0],gy-D.under)];
      for(let k=0;k<xs.length;k++){
        loop.push(v(xs[k],gy+topY(xs[k])));
        if(k===xs.length-1)break;
        const x0=xs[k],x1=xs[k+1];
        if(x1-x0<1e-6)continue;
        const p00=v(x0,gy-D.under),p10=v(x1,gy-D.under),p11=v(x1,gy+topY(x1)),p01=v(x0,gy+topY(x0));
        // 外向きの巻き
        const nrm=p10.clone().sub(p00).cross(p11.clone().sub(p00));
        if(nrm.x*p00.x+nrm.z*p00.z>=0)pos.push(...p00.toArray(),...p10.toArray(),...p11.toArray(), ...p00.toArray(),...p11.toArray(),...p01.toArray());
        else pos.push(...p00.toArray(),...p11.toArray(),...p10.toArray(), ...p00.toArray(),...p01.toArray(),...p11.toArray());
      }
      loop.push(v(xs[xs.length-1],gy-D.under));
      const g=new THREE.BufferGeometry();
      g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
      g.computeVertexNormals();
      return {geo:g,loop};
    };
    const doorMat=mat(B.COLOR.door);
    for(const [name,phi] of [['西',0],['北',Math.PI/2],['東',Math.PI],['南',Math.PI*1.5]]){
      const c=onBase(phi,0,0);
      const gy=groundY(c.x,c.z);
      const mesh=add(shape(phi,gy,0,D.lift).geo,doorMat,`入り口（${name}）`,false);
      doors.push({name,mesh,pos:onBase(phi,gy,0),normal:new THREE.Vector3(Math.cos(phi),0,Math.sin(phi)),
        shape:(pad,lift)=>shape(phi,gy,pad,lift)});
    }
  }

  // アーチの窓: らせんの壁の帯（下端〜上端）の真ん中に、間隔 gap で並べる。帯が低いところには付けない
  {
    const A=B.ARCH, rr=A.w/2;
    const shape=new THREE.Shape();
    shape.moveTo(-rr,0); shape.lineTo(rr,0); shape.lineTo(rr,A.h-rr);
    shape.absarc(0,A.h-rr,rr,0,Math.PI,false); shape.lineTo(-rr,0);
    const archGeo=new THREE.ShapeGeometry(shape,1);   // xy 平面、+z が表。半円は 2 つに分けるだけ（てっぺんがとがった五角形）
    const geos=[];
    // 壁は 1 周 SEG 枚の平らな板なので、アーチは板ごとに板の面へ貼る（板の継ぎ目（角）にはかからないように、板の中で均等に並べる）
    const m=new THREE.Matrix4(),q=new THREE.Quaternion(),sc=new THREE.Vector3(1,1,1);
    const a=new THREE.Vector3(),b=new THREE.Vector3(),c=new THREE.Vector3();
    for(let i=0;i<N;i++){
      const s0=END*i/N, s1=END*(i+1)/N;
      a.set(...P(R(s0),s0,0)); b.set(...P(R(s1),s1,0));
      const len=a.distanceTo(b);
      const k=Math.floor((len-A.w)/A.gap);   // この板に並ぶ数
      if(k<1)continue;
      const nx=b.z-a.z, nz=-(b.x-a.x);        // 板の外向き（反時計回りに進むので右手側が外）
      q.setFromAxisAngle(new THREE.Vector3(0,1,0),Math.atan2(nx,nz));
      for(let j=0;j<k;j++){
        const f=(j+0.5)/k, s=s0+(s1-s0)*f;
        const lo=s<TAU?Y0:H(s-TAU), hi=s<=T?H(s):Htop;
        const band=hi-lo;
        if(band<A.minBand)continue;
        c.lerpVectors(a,b,f);
        c.x+=nx/len*A.lift; c.z+=nz/len*A.lift; c.y=lo+(band-A.h)/2;
        m.compose(c,q,sc);
        geos.push(archGeo.clone().applyMatrix4(m));
      }
    }
    add(mergeGeometries(geos),mat(B.COLOR.arch),'アーチ',false);
  }

  group.userData.footprint={halfW:B.RBASE,halfD:B.RBASE,radius:B.RBASE};   // 当たり判定用（土台の円）
  group.userData.height=Htop;
  group.userData.entrances=doors;   // 入り口 { name: 方角, mesh: 黒い板, pos: ローカルの地面の高さでの真ん中, normal: 外向き, shape: 光る輪郭用の形 }
  group.userData.doorLift=D.lift;
  return group;
}
