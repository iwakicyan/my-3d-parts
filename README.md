# my-3d-parts
Three.js 3Dパーツライブラリ

> すべてのファイルは `createXXX()` 関数を export するファクトリー形式。`scene.add()` で使用。React 不要。

## 新しいオブジェの作り方（作業の流れ）

1. **作業台を開く**：`python3 serve.py`（ポート 5180。このフォルダを配る）で `http://localhost:5180/workspace/<名前>.html` を開く
   - `python3 -m http.server` ではなく serve.py を使う（.jsx も JavaScript として返すので、作業台から `parts/*.jsx` をそのまま import できる。キャッシュもさせない）
2. **作業台を作る**：`workspace/editor.html` を `workspace/<名前>.html` に写し、もとにする既存のオブジェ（`createXXX()`）やスケッチから作った形を置く
   - 置くコードは `// ===== ここにパーツを置く =====` の所に書く（その下の「保存があればその配置にする」より前。後ろに書くと、開いたとき保存した配置が戻らない）
   - 作業台のパーツの原点が回転・拡大縮小の中心。左右対称は x=0 が鏡の面
   - 保存（💾）はページの名前ごとにブラウザに残るので、作業台の名前を変えたら保存も写す
3. **部品にする**：作業台で整えた配置（各パーツの、オブジェの原点から見た 4x4 行列と色）を `parts/` か `landmark/` の `createXXX()` に焼き込む（例：`gondola.js` の `GONDOLA_LAYOUT`、`gondeer.js` の `GONDEER_LAYOUT`）。この README の一覧に書き足す
4. **coccolith に入れる**：coccolith ではこのフォルダがサブモジュール（`coccolith/my-3d-parts`）なので、ここで main にコミット・push してから、coccolith でサブモジュールの参照ごとコミット・push する

## parts（自然物・キャラクター）

- `sabchan.jsx` — サブちゃん・プレイヤーアバター・`createSabchan(scene)` / `animateSabchan(parts, t)`
- `kummo.jsx` — 雲生き物 kummo・`createKummo()`
- `gummo.jsx` — 雲生き物 gummo・`createGummo()`
- `gondola.js` — 頭に木の芽の生えた雲生き物 gondola・`createGondola()`・kummo（kummo.jsx）と芽（茎1本・葉2枚）を作業台 workspace/gondola.html で整えた配置（`GONDOLA_LAYOUT`。パーツごとの 4x4 行列と色）をジオメトリに焼き込む・原点=形の中心・+z が正面（顔）・大きさはモデル単位で幅3×長さ4×高さ1.6（`GONDOLA_BOUNDS`）・`userData.walkable` に上を歩けるメッシュ（体と十二面体）
- `gondeer.js` — 頭の左右に半円のティアラ（帯＋先を面取りしたとげ5本。角のように立てたもの）を載せた雲生き物 gondeer・`createGondeer()`・gondola から木の芽を外し、作業台 workspace/gondeer.html で整えた配置（`GONDEER_LAYOUT`。パーツごとの 4x4 行列と色）を、kummo の 5 メッシュは `GONDOLA_LAYOUT` に重ねてジオメトリに焼き込む・ティアラ2つは1色なので1メッシュにまとめる・原点=形の中心・+z が正面（顔）・大きさはモデル単位（gondola と同じ）・`userData.walkable` に上を歩けるメッシュ（体と十二面体）・`userData.bodyBox` に体と十二面体を囲む箱・`userData.walls` にティアラの帯に沿った当たり判定の線分（原点の座標の XZ。上下へ伸びた壁）
- `sneaker.js` — スニーカーに乗った小鳥・`createSneaker({bird, height})`（片足ぶん。bird: 'white' 左足の白い小鳥 / 'dark' 右足の黒い小鳥）/ `createSneakerFlap(root)`（`update(th)` で翼を上げる、`stop()` で元へ）・作業台で確定した配置（`SNEAKER_LAYOUT`。パーツごとの 4x4 行列）をジオメトリに焼き込む・翼以外は頂点の色の 1 メッシュ＋輪郭線 1 メッシュ、翼は左右 1 枚ずつ（1 足で描画 6 回）・輪郭線は倍率を掛ける前の形で押し出して焼き込む（作業台と同じ太さ）・原点=靴底の中心・+z が正面・height で全体の高さ[m]（モデル単位の高さ `SNEAKER_HEIGHT`）・一足は右足を -x、左足を +x に `SNEAKER_HOP.GAP` ずつ・飛ぶ動きの数値は `SNEAKER_HOP`（右足→左足の順に交互に飛び、相手より LEAD 前に着地）（形と動きは workspace/sneaker.html と同じ）・`createSneakerInstances(count, {height, glow})` でたくさんの片足をまとめて描く（小鳥・色の差し替えが違っても描画 9 回。足ごとに変わる色は instanceColor）
- `awadama.js` — 泡玉（きらきら目の水色の球）・`createAwadama({height})`・からだは正二十面体を 1 回細かくした 80 面のまん丸（角ばった面のまま）・目（四つ角の星）と口（半円）は青い複製を後ろに敷いて輪郭にしている・作業台で確定した配置と色（`AWADAMA_LAYOUT`）をジオメトリに焼き込む・からだ・目・口は頂点の色の 1 メッシュ＋からだの輪郭線 1 メッシュ（描画 2 回。形とマテリアルは使い回す）・原点=いちばん下・+z が正面・height で全体の高さ[m]（モデル単位の高さ `AWADAMA_HEIGHT`）（形は workspace/kirakira.html と同じ）・`kind` で種類を選べる（`AWADAMA_KINDS`：kirakira／sakasa 口が目の上／yoru 紺色／heart ピンク・ハートの目／kuma くまの耳・ωの口／oyako 小さい泡玉つき／mikan オレンジ・へた・＞＜の目／maru まんまるの目と口／coin コインをくわえる（コインは使う側で `userData.coin.anchor` に付ける）／kori 面取りした立方体の氷。スケッチは coccolith の documents/sketch/awadama.webp・awadama2.webp）
- `ebidori.js` — えびどり（えび色の鳥の浮き輪。手描きスケッチから）・`createEbidori({height})`・浮き輪（白と赤のしま 8 つ）・首（円柱）・頭（底のふたのない円すいのくちばし＋後ろの半球）・下あご（円すいを横に半分にした下の半分）・閉じた目・尾びれ（4 頂点の板 1 枚・5 頂点の板 2 枚）・作業台で確定した配置（`EBIDORI_LAYOUT`。パーツごとの 4x4 行列・色・動かした頂点）をジオメトリに焼き込み、頂点の色の 1 メッシュ＋輪郭線 1 メッシュにまとめる（描画 2 回。目は輪郭線なし）・原点=浮き輪の真ん中の底・+z が正面（くちばし）・height で全体の高さ[m]（モデル単位の高さ `EBIDORI_HEIGHT`）・浮き輪の大きさは `EBIDORI_RING`（水に浮かべるときの沈み具合に使う）（形は workspace/ebidori.html と同じ）
- `tsue.js` — 杖（手描きスケッチから）・`createTsue({height})`・作業台で確定した配置（`TSUE_LAYOUT`。パーツごとの 4x4 行列と色）をジオメトリに焼き込み、頂点の色の 1 メッシュにまとめる・輪郭線なし・原点=柄の下の端・+z が正面・height で全体の高さ[m]（モデル単位の高さ `TSUE_HEIGHT`）（形は workspace/tsue.html と同じ）
- `eda.js` — 枝（手描きスケッチから）・`createEda({scale, seed})`・先細りの四角柱の枝が xy 面に広がる束。形は乱数のシードで計算して作る（設定は `EDA`）・1 メッシュにまとめる・輪郭線なし・原点=束の中心・+z が正面（`userData.perches` に主枝ごとのとまり場所（`PERCH_TS`）。作業台用に主枝ごとに分けた `createEdaParts`。形は workspace/eda.html と同じ）
- `bird.js` — スニーカーの小鳥だけを取り出し、尾羽と足（ひし形）を足した鳥・`createBird({length})`・作業台で確定した配置（`BIRD_LAYOUT`）を焼き込み、翼以外は 1 メッシュ＋輪郭線にまとめる・原点=足の下の端・+z が正面・length で全長[m]・`createBirdInstances(count,{length})` でたくさんの鳥をまとめて描く（何羽でも描画 6 回）・`createBirdFlap` で羽ばたき（`BIRD_FLAP`：1 秒に 2 回・振れ幅 30°）（形は workspace/bird.html と同じ）
- `microraptor.js` — ローポリのミクロラプトル（手描きスケッチから）・`createMicroraptor({height})`・頭＝双五角錐・首＝五角柱・胴＝正十二面体・脚・指 3 本の足・腕と、翼・二の腕の羽・脚の羽・尾羽の板・作業台で確定した配置（`MICRORAPTOR_LAYOUT`。パーツごとの 4x4 行列と色）をジオメトリに焼き込む・輪郭線なし・動かす単位（胴と首／頭／尾／脚 左右／腕 左右／翼 左右）ごとに頂点の色のメッシュ（マテリアル 1 つ・描画 9 回）・原点=足の下の端・+z が正面・height で全体の高さ[m]（モデル単位の高さ `MICRORAPTOR_HEIGHT`）・`createMicroraptorFlight(root)` で飛ぶ動き（`start` で飛び立ち、`land` で着地してうなずいて止まる、`update(time)` を毎フレーム。数値は `MICRORAPTOR_FLIGHT`：羽ばたき 1 秒に 1.1 回・振れ幅 40°、体を前へ傾けて浮く、腕と翼の間をひらいて爪を前へ、脚を後ろへ流す）（形と動きは workspace/microraptor.html と同じ。作業台も形と配置をこのファイルから読む）
- `aominoumiushi.js` — ローポリのアオミノウミウシ・ミクロラプトルのパーツ（`microraptorPartGeo`）を作業台で組み替えたもの（胴・尾・尾羽・目、腕、脚の羽 4 枚）・`createAominoumiushi({height})`・作業台で確定した配置（`AOMINOUMIUSHI_LAYOUT`。パーツごとの形・4x4 行列・色）をジオメトリに焼き込む・輪郭線なし・動かす単位（体／後ろの羽 左右／前の羽＝脚の羽 #3・#4 と腕 左右）ごとに頂点の色のメッシュ（マテリアル 1 つ・描画 5 回）・原点=いちばん下の端・+z が正面・height で全体の高さ[m]（モデル単位の高さ `AOMINOUMIUSHI_HEIGHT`。横に平たく、幅は高さの約 9 倍）・`createAominoumiushiSwarm(count, {width})` で count 匹をまとめて描く（InstancedMesh 5 つ・何匹でも描画 5 回。`set(i, matrix, t, k)` で 1 匹ずつ置いて羽の角度を決め、`commit()`）・幅 `AOMINOUMIUSHI_WIDTH`・`createAominoumiushiFlap(root)` で羽ばたき（`start` / `stop`、`update(time)` を毎フレーム。数値は `AOMINOUMIUSHI_FLAP`：付け根を通る z 軸まわりに 1 秒に 0.35 回・振れ幅 25°、後ろの羽と前の羽が交互、左右は鏡写し）（形と動きは workspace/aominoumiushi.html と同じ。作業台も配置をこのファイルから読む）
- `kani.js` — ローポリのカニ・`createKani({height})`（1 匹）/ `createKaniSwarm(count, {height})`（count 匹をまとめて描く。InstancedMesh 11 個・何匹でも描画 11 回。`set(i, matrix, poser)` で 1 匹ずつ置いて `commit()`）・体（上を屋根のように持ち上げた直方体）・目 2 つ・はさみ 2 つ（はさみと上の指・下の指の三角錐）・あし先 4 本（三角錐）・作業台で確定した配置（`KANI_LAYOUT`。パーツごとの 4x4 行列と色、体は動かした頂点も）を、動く単位（体と目／あし先／はさみ／指 1 つずつ）ごとに頂点の色の 1 ジオメトリへ焼き込む（マテリアル 1 つ）・輪郭線なし・原点=いちばん下の真ん中・+z が正面・height で全体の高さ[m]（モデル単位の高さ `KANI_HEIGHT`）・姿勢は `createKaniPoser()` の `update(dt, {walk, snip})`（1 匹に 1 つ。返り値は前へ進む速さ（モデル単位/秒）。縦歩き：あし先の組 `KANI_RIG.step` を交互に前後へ振って持ち上げ、体を上下 / チョキチョキ：はさみ `KANI_RIG.arms` を前に持ち上げ、指を開いて閉じる。数値は `KANI_MOTION`）・1 匹なら `createKaniMotion(root)` の `update(dt, {walk, snip})`（返り値は m/s）（形と動きは workspace/kani.html と同じ）
- `ita.js` — 板（手描きスケッチから）・`createIta({width})`・板（左 1・右 2 の V 字の切れこみ）と木目（表と裏）を頂点の色の 1 メッシュにまとめ、濃い茶の輪郭線（裏返しの殻）をつける・原点=板の下の辺の真ん中・+z が正面・width で横幅[m]（モデル単位の横幅 `ITA_WIDTH`）（形は workspace/ita.html と同じ）
- `kan.js` — 缶（自販機の窓の缶）・`createKan()`・ふたのない 10 角の筒に水玉とラベルの絵（`kan.png`。左右がつながる絵を 1 周まき、ラベルを正面へ）・天面・底面は明るい灰・フチにグレーのチューブ・自発光で平たい色・原点=底面の真ん中・+z が正面（ラベル）・高さ0.405m・半径0.13m（形は workspace/jihanki.html のグループ2 と同じ）
- `forest1.jsx` — ローポリ球群の森・`createForest1()`・シード固定乱数
- `lowpoly_rock01.js` — 岩・ローポリ・`createRock01Group(seed)`
- `lowpoly-grass1.jsx` — 草・ローポリ・`createLowpolyGrass1()`
- `2dgrass.js` — 板ポリ草の房・`create2DGrass()` / `create2DGrassField(positions)`（InstancedMesh）・山1つ/2つ/3つの板3枚を10°ずつ傾けて束ねる・原点=根元の中心・下部は地面にめり込ませて使う・テクスチャはPNGをdata URIで内蔵（形は workspace/2dgrass.html と同じ）
- `2dgrass2.js` — 板ポリ草の房その2・`create2DGrass2()` / `create2DGrass2Field(positions)`（InstancedMesh）・手描きラフの板3枚（ずんぐり四角形1.5倍・V字1.2倍・縦長）を角度をつけて束ねる・原点=根元の中心・下端は地面にめり込ませて使う・テクスチャはPNGをdata URIで内蔵（形は workspace/2dgrass2.html と同じ）
- `DeadTree01.jsx` — 枯れ木・`createDeadTree(scale)`
- `GLeaf01.jsx` — 葉・`createGLeaf(scale, color)`
- `field01.jsx` — 草地フィールド・`createField01()`
- `EB_v87.jsx` — EB_v87・`createEB_v87()`
- `Frame.jsx` — ローポリ格子フレーム S/M/L・`createFrameS()` / `createFrameM()` / `createFrameL()`
- `Frame_6-4.jsx` — 6x4 ローポリフレーム・`createFrame64()`
- `Materis1.jsx` — ざらざら・`createMateris1()`・グレー/shininess:2
- `Materis2.jsx` — ツルツル・`createMateris2()`・ダークグレー/shininess:120
- `Materis3.jsx` — ライム発光・`createMateris3()`・emissive(0x88ff22)
- `Materis4.jsx` — ワイヤー・`createMateris4()`・青/wireframe:true
- `Materis5.jsx` — 頂点カラー・`createMateris5()`・赤↔青グラデーション
- `bluedog.js` — 水色の犬 bluedog・`createBluedog({colors, layout, height, merge})`（merge: true で動く部分＝脚4本・しっぽ・体ごとに頂点の色の1メッシュ＋輪郭線1メッシュへまとめる。1匹で描画12回） / `createBluedogWalk(root)`（`update(t, amp)` で歩く姿勢、`stop()` で元の形） / `createBluedogInstances(count, {height})`（たくさんの bluedog をまとめて描く。何匹でも描画 12 回。`set(i, matrix, t, amp)`）・作業台で確定した配置（`BLUEDOG_LAYOUT`。パーツごとの 4x4 行列）をジオメトリに焼き込む・原点=足元の中心・+z が正面・height で全体の高さ[m]（モデル単位の高さ `BLUEDOG_HEIGHT`=3.13）・Lambert（自発光は色の1割 `BLUEDOG.GLOW`）＋紺の輪郭線（法線方向に押し出した裏面）・歩くモーションは対角の脚を腰を軸に振り、体を上下、しっぽを左右（`userData.walk` の役割で見分ける。root の座標で計算するので root ごと動かしてよい）（形は workspace/bluedog.html と同じ）
- `mergeStatic.js` — 動かない部品のメッシュ・輪郭線をマテリアルごとに1つへまとめる・`mergeStatic(group, {keep})`・見た目はそのままで描画の回数を減らす（スマホ向け）・透明なマテリアル・隠してあるもの・`keep(obj)` が true のものはそのまま・当たり判定の Object3D は残す・Frame / Materis / forest1 / chairtree / saku_1 / bridge01 / light01 が使用

## landmark（建造物）

- `TORCH.js` — 惑星 coccolith ランドマーク #01・三角錐クリップ構造・発光あり・`createTORCH()`
- `lowpoly_torii01.js` — 鳥居・ローポリ・`createTorii()`
- `lowpoly_lighthouse01.js` — 灯台・ローポリ・`createLighthouse()`
- `lowpoly_windmill01.js` — 風車・ローポリ・`createWindmill()`・`update()` で羽根回転
- `tou.js` — 塔・`createTou()`・原点=底面中心・幅9m×高さ12.6m・`userData.footprint` 付き（形は workspace/tou.html と同じ）
- `treehouse.js` — ツリーハウス・`createTreehouse()`・原点=幹の根元・高さ約11m・`userData.footprint` は幹のまわりのみ・`userData.doorPanel` が扉の板のメッシュ（形は workspace/treehouse.html と同じ）
- `kanban.js` — 看板・`createKanban()`・原点=脚の間の中心・高さ1.2m・表(+z)に黒板、中央が前へ出る弓なり・`userData.footprint` 付き・`userData.board` が黒板のメッシュ（UV は正面に 0〜1。表示を貼る用）（形は workspace/kanban.html と同じ）
- `saku_1.js` — 柵・`createSaku1({spans})` / `createSaku1Corner({spansA, spansB})`・原点=端（角）の杭の根元・杭の高さ1.1m・間隔1.2m（`SAKU1.SPAN`）・横板2段が杭の真ん中を貫通・角はL字で横板が角で重なりはみ出しなし（形は workspace/saku.html と同じ）
- `kaidan_palace.js` — 階段の館・`createKaidanPalace()`・原点=底面の中心・+z が正面（低い側）・高さ3m×幅3.6m×奥行き4.7m・3段の板を重ねた階段形で下は空洞（背面が開く）・四隅に円筒の柱・輪郭線は階段状の角だけ・`userData.footprint` 付き（形は workspace/kaidan_palace.html と同じ）
- `easel.js` — イーゼル・`createEasel({image})`・原点=足元の中心・+z が正面・高さ1.7m・前の脚2本＋中央のマスト＋後ろの脚・棚に絵を貼ったキャンバスを立てかける（image で絵を差し替え、null でキャンバスなし。`userData.canvas` がキャンバスのメッシュ）・`userData.footprint` 付き（形は workspace/easel.html と同じ）
- `bridge01.js` — 橋・`createBridge01({cut, stepSink})`（水の上に架けるときは削る高さ・ステップを沈める量を水面より下に。既定の `cut:'axis'` は軸より下の半分を削る）・原点=地面の高さで橋の真ん中・円柱（軸=x）の両端に円錐を付けた形の上2mだけを出し、歩く向きは z（円柱のアーチを乗り越える）・アーチの縁に先端が正十二面体の棒・z の両端に高さ50cmのステップ・軸（円錐の先端の高さ）より下の半分は削ってある・`userData.walkable` に上を歩けるメッシュ（本体とステップ）・`userData.rails` に両側の柱の列に沿った手すりの当たり判定（`userData.footprint` を持つ Object3D）・`userData.footprint` 付き（形は workspace/bridge01.html と同じ）
- `coinbox.js` — コイン箱・`createCoinbox()`・原点=台の底面の中心・+z が正面・高さ1.08m（茶色の台 0.7×0.6×0.7m + 前が斜めの金色の箱）・斜めの面に投入口（12角形の円盤、中心に10角形のくぼみ、縦のスロット）・`userData.slot` が投入口のグループ（ローカル +z が面の法線・+y がスロットの向き）・`userData.footprint` 付き（形は workspace/coinbox.html と同じ）
- `jihanki.js` — 自販機（手描きスケッチから）・`createJihanki()`・水色の箱（1.21×1.8×0.65m）の正面に白い枠の窓（奥に `parts/kan.js` の缶）・センサー・金の帯・コイン投入口（コイン箱と同じ形の 16 角の円盤・10 角のくぼみ・切れこみ）・凹んだ取り出し口・ボタン・輪郭線なし・自発光で平たい色・作業台の配置を `JIHANKI_LAYOUT` に焼き込み・`userData.kan` が窓の缶・`userData.slot` が投入口の面（+z が法線。コイン箱と同じ）・`userData.slotMeshes` が投入口のメッシュ・`userData.tray` が取り出し口の底・`userData.dispenseKan()` で取り出し口に缶を寝かせて出す（`hasKan()`・`takeKan()` で出ているか見る・外す。`trayHit` が出た缶の見えない当たり）・`userData.base`／`baseSize` が本体の底と幅・奥行き・`userData.footprint` 付き・原点=底面の真ん中・+z が正面（形は workspace/jihanki.html と同じ）
- `dote.js` — 土手・`createDote({size})` / `createDote({tsubo})`（天面の幅の真ん中を結ぶ四角形の一辺[m]か面積[坪]で大きさを指定。既定は一辺10m）・正方形の輪になった台形柱（天面の幅0.8m・y=0から天面まで1.2m・外の斜面は水平0.9m）・外の斜面は同じ勾配で y=-1m まで延ばして地面に埋める・内側は天面の内縁から中心の1点へ同じ勾配で下りるすり鉢（穴なし。大きいほど深い）・既定の色は m 指定 #316B57、坪指定 #357884（`color` で変更）・原点=y=0 の裾の高さで中心・`userData.footprint` 付き（形は workspace/dote.html と同じ）
- `sshall.js` — SShall・`createSShall()`・原点=塔の中心の地面・+z が正面（扉の向き）・高さ7.5m（塔の円錐屋根の先）・円筒の塔（12分割）の手前に正面の棟（アーチの両開き扉と石段）、奥の右に棟・`userData.colliders` に当たり判定の矩形3つ（棟2つと塔。`userData.footprint` を持つ Object3D。原点が外形の中心ではないので分けて渡す）（形は workspace/sshall.html と同じ）
- `light01.js` — ライト・`createLight01()` / `createLight01Pole()`（棒だけ）/ `createLight01Head()`（頭だけ＝棒以外）・サブちゃんの頭（顔なし・耳付き）を横のリングに載せ、四角柱の棒で立てた形・頭がサブちゃんと同じ大きさになるようモデル単位を 0.168 倍（coccolith の SAB_SCALE と同じ）・全体の高さ約4.2m（棒3.1m＋頭1.1m）・頭（球）は発光（emissive）・`userData.lamp` が光の位置（頭の中心。ローカル座標。光源を置く用）・棒の原点=下端で `userData.top` が上端の高さ・頭の原点=リングの中心（棒の上端に合わせる点）・`createLight01()` の原点=棒の下端・`userData.footprint` は棒のまわりのみ・頭と組み合わせは mergeStatic で色ごとに4メッシュにまとめる（形は workspace/light01.html と同じ）
- `hoisun.js` — hoisun（ほいすん・白）/ hoason（ほあそん・暗い紫）・`createHoisun()` / `createHoason()`（`createHoisun(HOISUN_COLORS.xxx)` で色を指定）・形は同じで色違い・顔の付いた箱に台形の屋根、下に壁の並ぶ台と床板、左右の扉から U 字のすべり台・原点=地面、左右の中央、正面から1.8m奥・+z が正面・幅3.8m（すべり台を含めて約6.7m）×奥行き3.5m（床板まで）×高さ3.45m・`userData.colliders` に当たり判定の矩形3つ（建物と左右のすべり台。`userData.footprint` を持つ Object3D）・mergeStatic でマテリアルごとにまとめる（形は workspace/hoisun.html と同じ）
- `gojunoto.js` — 五重塔・`createGojunoto()`・原点=底面の中心・+z が正面（どの面も同じ形）・高さ約12m（`userData.height`。基壇は原点より下へも沈めてある）・基壇（上面は浅い屋根の形）の上にこげ茶の胴と軒先の四隅が反る屋根を3段、いちばん上は先のとがった四角錐の屋根・胴4段は1メッシュ・屋根の裏（下面）は黒で1メッシュ・作業台で整えた位置と倍率は `LAYOUT`・角と屋根の稜線に輪郭線（EdgesGeometry）・寸法と色は `GOJUNOTO_SIZE`・`userData.footprint` は基壇（形は workspace/gojunoto.html と同じ）
- `cakestand.js` — ケーキスタンド・`createCakestand()`・原点=台座の底の中心・どの向きも同じ形・高さ約5.4m（`userData.height`）・灰色の丸い台座とラッパ形の脚から細い軸が立ち、軸から4本に枝分かれした支えで大小2枚の皿（縁が反り上がる）を受け、皿にそれぞれ丸いケーキ、てっぺんに縦長の輪を4枚組んだ飾り・皿の裏（床を向いた面）は黒で皿の子（`userData.outline=true`）・角が30°以上折れたところに輪郭線（EdgesGeometry）・寸法と色は `CAKESTAND_SIZE`・`userData.footprint` は台座のみで、円の当たり判定用に `radius` も持つ（形は workspace/cakestand.html と同じ）
- `rasen.js` — 螺旋階段・`createRasen()`・原点=底面の中心・実寸で高さ80m（踊り場の上面。`userData.height` は芯柱の先まで）・六角柱の芯柱のまわりを三角形の踏み板（外半径8m・1周24段・1段約0.3m・11周）が回って上がり、外側に帯（側桁）が螺旋に付く・てっぺんは90°の扇の踊り場・踊り場の端から120°おきに四角柱の柱3本・寸法と色は `RASEN`・`userData.colliders` は芯柱（円）と柱3本・上を歩く床の高さは `rasenFloor(x, z, y)`（螺旋は上下に重なるので、今の足の高さから登れるいちばん高い段を返す）（形は workspace/rasen.html と同じ）
- `mujin.js` — 無人販売所（手描きスケッチから）・`createMujin()`・4 本柱の台（横幅1.5m×奥行き0.85m×柱の高さ1.87m）に棚板と幕板、奥に黒い背板、左右の側面にカーテン、前が高く前へ 0.3m せり出す波板の屋根（横に 14 山・山 1 つを 4 分割）を斜めの支えで受ける・棚板の上に木のバット（ふたのない浅い箱）2 つ、棚の下の地面に木の箱・作業台で整えた配置（`MUJIN_LAYOUT`。パーツごとの 4x4 行列と色）を焼き込む・角に輪郭線（EdgesGeometry）・原点=床の真ん中・+z が正面・高さ約2m（`userData.height`）・`userData.footprint` 付き（形は workspace/mujin.html と同じ）
- `sphere.js` — 地球儀のように経線・緯線で分けた球・`createSphere({radius})`・経度 16 分割・緯度 8 分割（22.5° ごと）・陰影は滑らか・外側は前（+z）の半分が透明（描かない）、後ろの半分が黒・内側は球全体を青（#557be6）で塗る（前から中が見える）・メッシュ 2 つ（後ろの半分の外側・内側）・原点=球の中心・+z が正面（開いた側）・radius で半径[m]（モデル単位の半径 `SPHERE_RADIUS`=6）・色と分割は `SPHERE`（形は workspace/sphere.html と同じ）

## workspace（作業台）

- `index.html` — パーツ確認用の空の作業台・軸ポイント/地面/ライト付き・ドラッグ回転/ホイールズーム・`allMeshes` に追加したメッシュを HUD に一覧表示
- `editor.html` — パーツを編集できる作業台（bluedog.html の編集機能だけを取り出した空の作業台）・`addObject(obj)` で置いたオブジェクトの中のメッシュが構成パーツになる・オブジェクト一覧は画面の左端に細い帯で表示（◀ でしまう・操作の説明は ⓘ）・パーツはクリックか一覧の行で選択（Shift / ⌘ / Ctrl＋クリックで複数選択・Esc で解除）・右側のボタン（G / R / S キー）で移動・回転・拡大縮小を切り替え、選んだパーツに XYZ の矢印・輪・箱のギズモ（TransformControls）を出してつかんだ軸だけ変形、直接ドラッグで自由に変形・一覧の上の ⧉ 複製（⌘/Ctrl+D）で選んだパーツ・グループを同じ位置に複製（パーツは新しい #番号）、🗑 削除（Delete / Backspace）で消す（左右対称 ON なら相手も一緒・1つ戻す・全部戻すで元に戻り、複製と削除も保存・JSON に入る）・2つ以上選んでグループ化（⌘/Ctrl+G、解除は ⌘/Ctrl+Shift+G）・左右対称 ON で x=0 に鏡写しの相手も一緒に変わる・右下の折りたたみにパーツごとの元の位置・向き・倍率からのずれを表示しコピー（JSON）・1つ戻す（⌘/Ctrl+Z）・全部戻す・🎨 で選んだパーツの色を変える（自発光は material.userData.emissiveK があれば色に合わせる）・💾 保存（⌘/Ctrl+S）でグループ・位置・向き・倍率・色をブラウザの localStorage に保存し、次に開いたとき自動で戻す（もともとあるグループの変形も保存）・⬇ / ⬆ で配置を JSON ファイルに書き出し・読み込み・輪郭線などの補助のメッシュは `userData.outline=true` にして本体の子にすると一覧に出ず一緒に動く・パーツの原点が回転・拡大縮小の中心・three はモジュール読み込み（import map）
- `coin.html` — 作業台ベースの猫エンブレムコイン・`createCoin()`・穴はコインを貫通・エンブレムは浮き彫り
- `tou.html` — 作業台ベースの塔・`createTou()`・3x3 グリッドの基壇（角は低く辺の中央は高い）+ 帯状の板 + 円筒 + 円錐屋根（12分割）・角の切り欠きに対角線上の両開き扉
- `treehouse.html` — 作業台ベースのツリーハウス・`createTreehouse()`・ローポリの木（六角柱の幹・地面に潜る根・正二十面体/正八面体の葉、半数ちょっと黄緑寄り）+ 真ん中で折れて別々の角度を向く2部屋（窓・扉・急勾配の赤屋根）+ 扉に立てかけたはしご
- `2dgrass.html` — 作業台ベースの板ポリ草・`create2DGrass()`・1房を6倍で中央に表示
- `2dgrass2.html` — 作業台ベースの板ポリ草その2・`create2DGrass2()`・1房を6倍で中央に表示
- `kanban.html` — 作業台ベースの看板・`createKanban()`・二本脚の板看板（実寸 高さ1.2m）を6倍で表示・弓なりの凸側(+z)が表で黒板・板の継ぎ目8本をメッシュの辺にしてそこで折り、中央が前(+z)へ出る弓なり（表裏の陰影は元の曲線から法線を作るので、継ぎ目の角は見えずなめらか）・黒い輪郭線付き
- `saku.html` — 作業台ベースの柵・`createSaku({spans})` / `createSakuCorner({spansA, spansB})`・細い角柱の杭（実寸 高さ1.1m・間隔1.2m）の真ん中を厚い横板2段が貫通し、杭の頭は上の板より上に出る・横板は端の杭からはみ出す・角は両側の横板が角の杭を貫通して重なり、外へのはみ出しは切り揃えたL字・3倍で直線と角を並べて表示・濃い紺の輪郭線付き
- `kaidan_palace.html` — 作業台ベースの階段の館・`createKaidanPalace()`・3段の階段の形の建物（実寸 高さ3m・幅3.6m・奥行き4.7m）を2倍で表示・段は厚い板を前から重ねた形で、下は空洞・背面が開き左右に壁・四隅に円筒の柱（角から少し内側・前2本は1段目の高さ、後ろ2本は最上段の高さ）・1段目の正面に小さな暗い両開き扉・コンクリート色・輪郭線は階段状の角（段を横切る線と側面の階段形）だけ
- `easel.html` — 作業台ベースのイーゼル・`createEasel()`・実寸 高さ1.7mを4倍で表示・前の脚2本を「ハ」の字に開き下半分は外へしなる・中央のマストは前の脚より上へ出て下は棚の下端で止まる・後ろの脚は上の横木の高さでマストの背面に当てて奥へ開く・上の横木は脚の間、下の横木はキャンバスを載せる棚で脚より外へはみ出す・棚に絵（PNG を data URI で内蔵）を貼った正方形のキャンバスを載せて上の横木に立てかける（`createEasel({image})`、null でキャンバスなし。絵は少し自発光）・木の色・黒い輪郭線付き
- `bridge01.html` — 作業台ベースの橋・`createBridge01()`・円柱（半径5m・長さ6m）の両端に円錐（長さ4.2m）を付けた形を横に寝かせ（軸=x。歩く向きは z）、地面から2mだけ出してほかは地面に埋める・軸（円錐の先端の高さ）より下の半分は削る・円柱/円錐とも16分割で平らな面が真上・原点=地面の高さで橋の真ん中・歩く向きは軸と直角（z）で円柱のアーチを乗り越える・円柱と円錐の境目（アーチ形の縁）の0.15m内側に沿って、四角柱の棒（間隔0.6m）を円柱の面に垂直に（x軸まわりだけ傾けて）地面に入るところまで並べ、先端に正十二面体を付ける・昇り降りするところ（z の両端）に高さ50cmのステップ（幅は柱の列より内側）・本体の色 #D6DBDA・フラットシェーディング・輪郭線は円柱と円錐の境目だけ
- `coinbox.html` — 作業台ベースのコイン箱・`createCoinbox()`・実寸 高さ1.08mを8倍で表示・茶色の四角い台（幅0.7m×高さ0.6m×奥行き0.7m）の上に、台の縁より少し内側へ寄せた金色の箱（正面の下0.13mは垂直、そこから天面まで前が斜めに傾く）を載せる・斜めの面の真ん中に投入口（直径0.4mの丸い円盤。中心を球面で丸くえぐり、そこに縦の黒いスロット）・原点=台の底面の中心・+z が正面・`userData.footprint` 付き・輪郭線付き
- `jihanki.html` — 自販機の作業台・手描きスケッチ（coccolith の documents/sketch/jihanki.PNG）から箱・円盤で組んだもの・缶はグループ2（`parts/kan.js`）・缶の絵は `parts/kan.png` を読む
- `dote.html` — 作業台ベースの土手・`createDote({size})` / `createDote({tsubo})`・正方形の輪になった台形柱（天面の幅0.8m・高さ1.2m）・外の斜面は y=0 より下へ同じ勾配で1m延ばす・内側は中心の1点へ収束するすり鉢・奥の列に一辺10m/20m/30m（#316B57）、手前の列に10坪/20坪/30坪/40坪（#357884）を実寸で並べる（大きさは天面の幅の真ん中を結ぶ四角形）・床は y=-22 に下げてすり鉢の底まで見えるようにしている・フラットシェーディング・輪郭線付き
- `sshall.html` — 作業台ベースの SShall・`createSShall()`・円筒の塔（半径2m・壁の高さ6m・紫の円錐屋根）の手前に正面の棟（幅5.95m×奥行き3.6m×高さ3.4m、正面の真ん中にアーチ形の茶色の両開き扉と前の段）、奥の右に同じ高さの棟を付けた建物・棟の屋根は軒の板の上に低い勾配の寄棟（紫）・壁はクリーム色、足元にグレーの基壇・塔の上の方に横長の暗い窓4つ（茶色の枠）・原点=塔の中心の地面・+z が正面・輪郭線付き
- `light01.html` — 作業台ベースのライト・`createLight01()`（`createLight01Pole()` + `createLight01Head()`）・サブちゃんのモデルから顔・胴・縦の襟・首・胸の飾りを外し、分割数を約半分にした頭（発光。耳の当て球も頭と同じ色）を、半径を縮めて下げた横のリングに載せる・リングの中心に暗い球・暗い四角柱の棒で立てる・サブちゃんと同じ単位で作り1.54倍で表示
- `hoisun.html` — 作業台ベースの hoisun（ほいすん・白）/ hoason（ほあそん・暗い紫）・`createHoisun(HOISUN_COLORS.hoisun)` / `createHoisun(HOISUN_COLORS.hoason)`・形は同じで色違い・顔（茶色の枠の窓2つと口）の付いた箱（幅3.8m×奥行き3.1m×高さ2.2m、下端に濃い帯）の上に高さ0.4mの台形の屋根・下に高さ0.5mの台（奥の濃い箱の前に厚み0.7mの壁4枚が奥行きいっぱいに並び、すき間が溝に見える）と正面だけ前に出た床板・左右の側面の奥行き中央に暗い扉があり、そこから U 字のすべり台が外へ下りる（縁の上面に帯と同じ色の板、先端の縁の上の角は45°で面取り、すべり台だけ輪郭線なし）・原点=地面、左右の中央・+z が正面・輪郭線付き
- `bluedog.html` — 作業台ベースの水色の犬のキャラクター（仮名）・`createBluedog()`・原点=足元の中心・+z が正面・大きな頭（球）に暗い穴の目2つと横の小さな点2つ（楕円の板を頭の表面に沿わせて貼ったもの）、口を平たい楕円の両手でおさえ、すき間から白い牙（爪と同じ王冠の形の板を左右に1枚ずつ、頭のまるみに沿って曲げたもの）がのぞく・頭の後ろに胴・脚4本は手と同じ平たい楕円を立てた形（前脚は頭の横へ開く）でつま先に王冠の形の白い爪の板1枚（BLUEDOG.CLAW）・手/脚/しっぽ（先に玉）は灰色の棒でつなぐ・Lambert・紺の輪郭線（法線方向に押し出した裏面）・ローポリ（球の分割数は各パーツの `seg` で指定：頭 8×6・胴 6×5・手足 6×4・しっぽの玉 5×3、目と点は6角形。球と棒は継ぎ目の重なった頂点をまとめ、棒は両端のふたなし）・各パーツの原点は形の中心・three はモジュール読み込み（import map）で TransformControls を使う・オブジェクト一覧は画面の左端に細い帯で表示し ◀ でしまえる（▶ 一覧 で出す）・操作の説明は一覧の ⓘ に収納・パーツはクリックかオブジェクト一覧の行で選択（Shift / ⌘ / Ctrl＋クリックで複数選択・Esc で解除）・2つ以上選んでグループ化（⌘/Ctrl+G、解除は ⌘/Ctrl+Shift+G）・グループは中心に置いた THREE.Group で、一覧では入れ子に表示・画面のクリックはグループごと、一覧からは中の1つも選べる・左右対称 ON なら相手どうしの鏡写しのグループも一緒に作る・右側のボタン（G / R / S キー）で移動・回転・拡大縮小を切り替え、選んだパーツに XYZ の矢印・輪・箱のギズモを出してつかんだ軸だけ変形、パーツを直接ドラッグすると自由に変形・左右対称 ON で x=0 に鏡写しの相手も一緒に変わる（真ん中のパーツは左右にずれない）・右下の折りたたみ（最初は閉じている）にパーツごとの元の位置・向き・倍率からのずれ（グループで動かした分も含む）を表示し、コピー（JSON）・1つ戻す（⌘/Ctrl+Z。グループ化・解除も戻せる）・全部戻す（グループと色も戻す）ができる・🎨 で選んだパーツの色を変える（マテリアルはそのパーツ用に複製。左右対称 ON なら相手も同じ色）・💾 保存（⌘/Ctrl+S）でグループ・位置・向き・倍率・色をブラウザの localStorage に保存し、次に開いたとき自動で戻す（保存を開く・保存を消す もある。パーツの元の原点も保存し、あとで形が変わって原点が動いても形の置き場所を保つ）・⬇ JSON 書き出し / ⬆ JSON 読み込み で配置（保存と同じ形）をファイルにして別のブラウザへ受け渡す・🚶 歩く（Space）でその場で歩くモーション（`createBluedogWalk(root)` の update(t) / stop()。いまの配置を基本の形にし、対角の脚2本ずつを腰を軸に前後へ振って前へ振る間は足を上げ、体は一歩ごとに上下、しっぽは左右に振る。脚・爪・棒・しっぽ・胴は `userData.walk` で見分ける。数値は `BLUEDOG_WALK`）・編集すると止まって元の配置に戻る・2.2倍で表示
- `gojunoto.html` — 五重塔の作業台・editor.html に `createGojunoto()` を実寸で置いたもの（パーツを選んで動かす・色・保存がそのまま使える）
- `cakestand.html` — ケーキスタンドの作業台・editor.html に `createCakestand()` を実寸で置いたもの
- `rasen.html` — 螺旋階段の作業台・editor.html に `createRasen()` を実寸で置いたもの（スケッチ documents/sketch/柱.PNG の右）
- `gondola.html` — gondola の作業台・editor.html に顔のある雲生き物 `createKummo()` を1体、真ん中に置き、頭のてっぺんに木の芽（sprout：緑の6角柱の茎1本と、つぶした20面体の葉2枚をV字に開いたもの。各パーツの原点は根元）を生やしたもの（新しいオブジェのたたき台）・芽は保存した配置を読み込んだあとの kummo の高さに合わせて載せ直す・.jsx は http.server が JavaScript として返さないので fetch して blob の URL から import する
- `gondeer.html` — gondeer の作業台・editor.html に `createGondola()` を真ん中に置き、木の芽を外して、頭の x のプラス側とマイナス側に半円のティアラ（帯1つ＋とげ5本を1グループ。左右のグループは鏡写しの相手どうし）を正面どうし向かい合わせに載せたもの・頭のてっぺんを見るカメラで 0.8 まで寄れる・gondola.js が import する kummo.jsx は blob の URL に差し替えて読み込む
- `aominoumiushi.html` — アオミノウミウシの作業台・editor.html（複製・削除つき）に parts/aominoumiushi.js の配置（`AOMINOUMIUSHI_LAYOUT`）と microraptor.js の形でパーツごとに置いたもの（もとはミクロラプトルを置いて組み替えた）・▶ 羽ばたく（Space）で脚の羽を付け根を通る z 軸まわりにゆっくり振って上下にパタパタ往復させる（1 秒に 0.35 回・振れ幅 25°。#1・#2 の組と #3・#4 の組を交互に、左右は鏡写し。腕は同じ側の #3・#4 と同じ付け根で一緒に振る）・保存は部品にする前と別の名前（`:v2`）
