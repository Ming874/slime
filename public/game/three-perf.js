/* Three.js 的省 CPU 補丁（在 three.min.js 之後、其他遊戲檔案之前載入；只改行為一樣、但少做白工的地方）
   量測（E5-2678 v3、月光谷中央平地，每次 render 的中位數）：原本約 26 ms，前兩個補丁合計約省 6～8 ms。

   1. 物件的矩陣沒變就不重算：three 每格對整個場景（約 2500 個物件）都從位置、旋轉、縮放重新組一次矩陣，
      但大部分物件（房子、樹、招牌、石頭）從來不動。這裡記下上次的位置／旋轉／縮放，十個數字都一樣就跳過 compose，
      父物件沒動的話世界矩陣也不用重乘。動過的物件照舊每格更新，所以寫法上不用改任何東西（照樣改 position、rotation、scale）。
      注意：matrixAutoUpdate 開著時若直接改 object.matrix 會被忽略到下次位置改變為止（原本則是下一格被覆寫掉），目前沒有程式這樣做。

   2. 一個都沒有的 InstancedMesh（count＝0）不畫：近景／遠景 LOD 的另一半、還沒用到的特效池，原本照樣切換著色器、
      綁定緩衝、送出 0 個實例的 draw call，主畫面和陰影貼圖各算一次（中央平地約 60＋70 次）。視錐剔除時直接當成看不到。 */
(() => {
  if (!window.THREE) return;
  const O = THREE.Object3D.prototype;
  // three 原本的 updateMatrix 每次都 compose、而且一定把 matrixWorldNeedsUpdate 設起來。getWorldPosition／getWorldQuaternion
  // （招牌淡入淡出、互動判定每格都在呼叫）會沿路對每一層父物件呼叫它，結果整個父群組（工坊、城市各有幾百個零件）下一次 render 都被迫重乘一遍。
  // 改成：十個數字都沒變就什麼都不做（矩陣本來就是用這組數字組出來的）
  O.updateMatrix = function () {
    const p = this.position, q = this.quaternion, s = this.scale; let m = this._mk;
    if (m === undefined) m = this._mk = new Float64Array(10).fill(NaN);
    else if (p.x === m[0] && p.y === m[1] && p.z === m[2] && q._x === m[3] && q._y === m[4] && q._z === m[5] && q._w === m[6] && s.x === m[7] && s.y === m[8] && s.z === m[9]) return;
    m[0] = p.x; m[1] = p.y; m[2] = p.z; m[3] = q._x; m[4] = q._y; m[5] = q._z; m[6] = q._w; m[7] = s.x; m[8] = s.y; m[9] = s.z;
    this.matrix.compose(p, q, s); this.matrixWorldNeedsUpdate = true;
  };
  O.updateMatrixWorld = function (force) {
    if (this.matrixAutoUpdate) this.updateMatrix();
    if (this.matrixWorldNeedsUpdate || force) {
      if (this.parent === null) this.matrixWorld.copy(this.matrix); else this.matrixWorld.multiplyMatrices(this.parent.matrixWorld, this.matrix);
      this.matrixWorldNeedsUpdate = false; force = true;
    }
    const ch = this.children;
    for (let i = 0, l = ch.length; i < l; i++) { const c = ch[i]; if (c.matrixWorldAutoUpdate === true || force === true) c.updateMatrixWorld(force); }
  };

  const F = THREE.Frustum.prototype, io = F.intersectsObject;
  F.intersectsObject = function (o) { return o.isInstancedMesh === true && o.count === 0 ? false : io.call(this, o); };

  // 3. 半透明＋雙面的「平面」（光圈、地上的環、平面牌子）一次畫完：three 對半透明雙面材質會先畫背面、再畫正面，
  //    兩次都把材質標成要重新挑著色器（每格多兩次 getProgram 和一次 draw call）。平面的三角形不會互相遮擋，一次畫完結果一樣。
  //    只看單一網格（不含 InstancedMesh：多個實例之間的前後順序會變）；同一個材質之後用在有厚度的形狀上，就改回分兩次畫
  const FLAT = new WeakMap(), flat = g => { let f = FLAT.get(g); if (f === undefined) { if (!g.boundingBox) g.computeBoundingBox(); const b = g.boundingBox; f = Math.min(b.max.x - b.min.x, b.max.y - b.min.y, b.max.z - b.min.z) < 1e-4; FLAT.set(g, f); } return f; };
  O.onBeforeRender = function (r, sc, cam, g, m) {
    if (this.isMesh !== true || this.isInstancedMesh === true || !m || m.transparent !== true || m.side !== THREE.DoubleSide || m._sp === false) return; // Scene 也會呼叫 onBeforeRender（參數是 renderer, scene, camera, renderTarget）
    if (m._spG === g) return; m._spG = g; // 同一個幾何只判斷一次
    if (flat(g)) { if (m._sp === undefined && m.forceSinglePass === false) { m._sp = true; m.forceSinglePass = true; } }
    else if (m._sp === true) { m._sp = false; m.forceSinglePass = false; } else m._sp = false;
  };
})();
