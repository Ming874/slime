'use strict';
/* ===== 第 7 章 遊戲系統：存檔、事件、任務旗標、對話樹、經濟、日夜 =====
   畫面背後還有一堆「看不見的規則」：進度怎麼存、誰該知道發生了什麼、任務什麼時候亮、錢從哪來、天什麼時候黑。
   每個場景都對照遊戲真正的寫法（game.js 的 save／load、slime:ui、sky-quest.js、talk.js、HOSPITAL_FEE、DAY_LEN）。 */
(() => {
  const { clamp, lerp, rnd, esc, std, ring, disc, line, bulb, tree, rrect, species } = TEACH.lib;
  const V3 = THREE.Vector3;

  // 2D 畫布：寫一行字，太長就自動縮小
  function fitText(g, text, x, y, maxW, px, weight = '') {
    g.font = `${weight}${px}px system-ui`;
    const w = g.measureText(text).width;
    if (w > maxW) g.font = `${weight}${Math.max(7, (px * maxW) / w).toFixed(1)}px system-ui`;
    g.fillText(text, x, y);
  }

  // 找出 JSON 哪裡寫錯（每家瀏覽器的錯誤訊息都不一樣，有的連第幾個字都不說，所以自己找）
  // 回傳 null（沒錯）或 { at: 第幾個字, msg }
  function jsonErr(s) {
    const n = s.length;
    let i = 0;
    const isWs = (ch) => ch === ' ' || ch === '\t' || ch === '\n' || ch === '\r';
    const ws = () => { while (i < n && isWs(s[i])) i++; };
    const prevEnd = () => { let j = i - 1; while (j > 0 && isWs(s[j])) j--; return Math.max(0, j); };
    const FW = '，：“”「」｛｝［］＂＇';
    const bad = (msg, at = i) => {
      if (s[i] && FW.includes(s[i])) throw { at: i, msg: `「${s[i]}」是全形符號，要切成英文輸入法打半形的` };
      throw { at, msg };
    };
    const str = () => {
      i++; // 開頭的 "
      while (i < n && s[i] !== '"') {
        if (s[i] === '\n') bad('文字少了結尾的 "');
        if (s[i] === '\\') i++;
        i++;
      }
      if (i >= n) bad('文字少了結尾的 "');
      i++;
    };
    const val = () => {
      ws();
      const ch = s[i];
      if (ch === '{' || ch === '[') {
        const obj = ch === '{', close = obj ? '}' : ']';
        i++; ws();
        if (s[i] === close) { i++; return; }
        for (;;) {
          ws();
          if (s[i] === close) bad('最後一項後面多了一個逗號', prevEnd());
          if (obj) {
            if (s[i] === "'") bad('名字要用雙引號 " 包起來，不能用單引號');
            if (s[i] !== '"') bad(i >= n ? `少了 ${close}` : '這裡應該是用 " 包起來的名字');
            str(); ws();
            if (s[i] !== ':') bad('名字後面少了冒號 :');
            i++;
          }
          val(); ws();
          if (s[i] === ',') { i++; continue; }
          if (s[i] === close) { i++; return; }
          if (i >= n) bad(`少了 ${close}`);
          bad('這一行最後面少了逗號 , 嗎？', prevEnd());
        }
      }
      if (ch === '"') { str(); return; }
      if (ch === "'") bad('文字要用雙引號 "，不能用單引號');
      if (ch === '-' || (ch >= '0' && ch <= '9')) {
        const m = /^-?(0|[1-9]\d*)(\.\d+)?([eE][+-]?\d+)?/.exec(s.slice(i, i + 40));
        if (!m) bad('數字寫錯了');
        i += m[0].length;
        return;
      }
      for (const w of ['true', 'false', 'null']) if (s.startsWith(w, i)) { i += w.length; return; }
      if (i >= n) bad('還沒寫完就結束了');
      bad(`看不懂這個字：${ch}`);
    };
    try {
      val(); ws();
      if (i < n) bad('最後面多了東西');
      return null;
    } catch (e) {
      if (e && typeof e.at === 'number') return e;
      return { at: i, msg: '看不懂' };
    }
  }

  TEACH.chapter(6, { title: '遊戲系統', sub: '存檔 · 事件 · 任務 · 對話 · 經濟 · 日夜' }, [
    // ------------------------------------------------------------ 01
    {
      id: 'json', title: '存檔：一串文字',
      say: '遊戲關掉再打開，進度還在，是因為它把整個存檔變成<b>一串文字</b>（JSON）收進瀏覽器。右邊就是那串文字：改一改再按「讀檔」，架子上的東西就跟著變。',
      task: '只改右邊的文字，在 <code>"gel"</code> 裡加上 <code>"aurora": 3</code>（3 份極光凝膠），按「讀檔」成功',
      fact: '遊戲的存檔就是 <code>JSON.stringify(S)</code>，收在瀏覽器的 localStorage（名字叫 <code>slime_world_v1</code>），讀檔時還會先「消毒」一遍（sanitize）。登入的話，有變動每 30 秒就傳一份到雲端（lib/cloud.ts）。',
      studio: { cam: [0, 1.9, 7.4], target: [0, 1.15, 0] },
      run(T) {
        const X0 = -1.25;
        const ZONE = [['forest', '森林', 0x34d399], ['coast', '海岸', 0x38bdf8], ['volcano', '火山', 0xf97316], ['snow', '雪原', 0xbae6fd]];
        const AVA = new Map([['mint', ['薄荷', 0x6ee7b7]], ['sky', ['天空', 0x7dd3fc]], ['peach', ['蜜桃', 0xfda4af]], ['lemon', ['檸檬', 0xfde047]],
          ['grape', ['葡萄', 0xc4b5fd]], ['ember', ['熔岩', 0xfb923c]], ['frost', ['雪球', 0xe0f2fe]], ['glow', ['螢光', 0xa7f3d0]]]);
        const SP_IDS = ['grass', 'honey', 'salt', 'coral', 'lava', 'obsid', 'ice', 'aurora', 'glowgrass', 'nightcoral', 'ember', 'saltc', 'charc', 'frostb', 'moonl'];
        const COMMON = ['grass', 'honey', 'salt', 'lava', 'ice'];
        const isSp = (id) => {
          try { if (typeof SP !== 'undefined' && SP) return Object.prototype.hasOwnProperty.call(SP, id); } catch (e) { /* 遊戲還沒載入 */ }
          return SP_IDS.includes(id);
        };
        const short = (id) => species(id).name.replace(/史萊姆$/, '');
        // 欄位名字跟遊戲的存檔一樣（game.js 的 fresh()：money、gel、zones、avatar）
        const fresh = () => ({ money: 60, gel: { grass: 3, salt: 1 }, zones: ['forest'], avatar: 'mint' });
        const sv = fresh();

        // ---- 架子 ----
        const wood = std(0xa47148, { roughness: 0.85 }), poleMat = std(0xe7e5e4, { roughness: 0.6 });
        const shelf = new THREE.Group();
        shelf.position.x = X0;
        T.add(shelf);
        for (const y of [0.06, 0.8, 1.54, 2.28]) {
          const b = new THREE.Mesh(new THREE.BoxGeometry(3.02, 0.06, 0.6), wood);
          b.position.y = y; b.castShadow = b.receiveShadow = true; shelf.add(b);
        }
        for (const s of [-1, 1]) {
          const p = new THREE.Mesh(new THREE.BoxGeometry(0.08, 2.34, 0.6), wood);
          p.position.set(s * 1.55, 1.17, 0); p.castShadow = true; shelf.add(p);
        }
        const back = new THREE.Mesh(new THREE.BoxGeometry(3.02, 2.3, 0.03), std(0x6b4a33, { roughness: 0.95 }));
        back.position.set(0, 1.17, -0.29); back.receiveShadow = true; shelf.add(back);
        // 凝膠罐：上兩層各 10 罐（先做好，存檔變了只換顏色、開關）
        const jarGeo = new THREE.CylinderGeometry(0.1, 0.1, 0.2, 16).translate(0, 0.1, 0);
        const lidGeo = new THREE.CylinderGeometry(0.108, 0.108, 0.045, 16).translate(0, 0.22, 0);
        const lidMat = std(0xf1e4c8, { roughness: 0.7 });
        const mats = new Map();
        const matOf = (id) => { let m = mats.get(id); if (!m) { m = std(species(id).color, { roughness: 0.22 }); mats.set(id, m); } return m; };
        T.onDispose(() => { for (const m of mats.values()) m.dispose(); });
        const JARS = 20, jars = [];
        for (let i = 0; i < JARS; i++) {
          const g = new THREE.Group();
          const jelly = new THREE.Mesh(jarGeo, matOf('grass')), lid = new THREE.Mesh(lidGeo, lidMat);
          jelly.castShadow = lid.castShadow = true;
          g.add(jelly, lid);
          g.position.set(-1.26 + (i % 10) * 0.28, i < 10 ? 1.57 : 0.83, 0.02);
          g.visible = false;
          g.userData.jelly = jelly; g.userData.pop = 1;
          shelf.add(g); jars.push(g);
        }
        // 金幣：最下層 6 疊，每 ¥10 一枚
        const coinGeo = new THREE.CylinderGeometry(0.1, 0.1, 0.034, 18);
        const gold = std(0xfbbf24, { metalness: 0.55, roughness: 0.3 });
        const COINS = 60, coins = [];
        for (let i = 0; i < COINS; i++) {
          const m = new THREE.Mesh(coinGeo, gold);
          m.position.set(-1.1 + Math.floor(i / 10) * 0.44 + rnd(-0.012, 0.012), 0.107 + (i % 10) * 0.035, 0.05 + rnd(-0.012, 0.012));
          m.rotation.y = rnd(0, 6); m.castShadow = true; m.visible = false;
          shelf.add(m); coins.push(m);
        }
        // 最上面：4 面區域旗子＋頭像牌
        const flags = ZONE.map((z, i) => {
          const g = new THREE.Group();
          const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.55, 6).translate(0, 0.275, 0), poleMat);
          const mat = std(z[2], { roughness: 0.7, side: THREE.DoubleSide });
          const cloth = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.19).translate(0.15, 0, 0), mat);
          cloth.position.y = 0.44;
          g.add(pole, cloth);
          g.position.set([-1.25, -0.8, 0.8, 1.25][i], 2.31, 0);
          shelf.add(g);
          return { g, mat, cloth, col: z[2] };
        });
        const badgeMat = std(0x6ee7b7, { roughness: 0.4 });
        const badge = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.06, 32).rotateX(Math.PI / 2), badgeMat);
        badge.position.set(0, 2.69, 0.02); badge.castShadow = true;
        const eyeMat = new THREE.MeshBasicMaterial({ color: 0x1c1917 });
        for (const s of [-1, 1]) { const e = new THREE.Mesh(new THREE.SphereGeometry(0.035, 10, 8), eyeMat); e.position.set(s * 0.09, 0.03, 0.035); badge.add(e); }
        const stand = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.05, 0.1, 8).translate(0, 0.05, 0), poleMat);
        stand.position.set(0, 2.31, 0);
        shelf.add(stand, badge);
        const legend = T.label(new V3(X0, -0.7, 0.6), '', {});
        let over = false, jump = 0;

        const rebuild = () => {
          let j = 0;
          for (const id of Object.keys(sv.gel)) {
            for (let k = 0; k < sv.gel[id] && j < JARS; k++, j++) {
              const jar = jars[j];
              if (!jar.visible) { jar.visible = true; jar.userData.pop = 0; jar.scale.setScalar(0.01); }
              jar.userData.jelly.material = matOf(id);
            }
          }
          over = Object.values(sv.gel).reduce((a, b) => a + b, 0) > JARS;
          for (; j < JARS; j++) jars[j].visible = false;
          const nc = sv.money <= 0 ? 0 : clamp(Math.ceil(sv.money / 10), 1, COINS);
          coins.forEach((m, i) => { m.visible = i < nc; });
          ZONE.forEach((z, i) => {
            const on = sv.zones.includes(z[0]), f = flags[i];
            f.mat.color.setHex(on ? f.col : 0x4b5070);
            f.cloth.scale.set(1, on ? 1 : 0.55, 1);
            f.cloth.position.y = on ? 0.44 : 0.2;
          });
          const av = AVA.get(sv.avatar) || AVA.get('mint');
          badgeMat.color.setHex(av[1]);
          jump = 1;
          const ids = Object.keys(sv.gel);
          const gl = ids.slice(0, 6).map((id) => `<b style="color:${species(id).color}">●</b>${esc(short(id))} ×${sv.gel[id]}`).join('　') + (ids.length > 6 ? '　…' : '');
          const zn = sv.zones.map((z) => (ZONE.find((x) => x[0] === z) || [z, z])[1]).join('、');
          legend.set(`💰 ¥${sv.money.toLocaleString('en-US')}　${gl || '（沒有凝膠）'}${over ? '<br><span style="color:#fb7185">架子只放得下 20 罐</span>' : ''}<br>解鎖區域：${zn || '（沒有）'}　頭像：${av[0]}`);
        };

        // 讀檔：清掉怪怪的值（像 game.js 的 sanitize）
        const clean = (o) => {
          const notes = [], out = { money: 0, gel: {}, zones: [], avatar: 'mint' };
          let m = +o.money;
          if (!isFinite(m) || m < 0) { notes.push('money 怪怪的，改成 0'); m = 0; }
          out.money = Math.floor(Math.min(m, 1e9));
          const g = o.gel && typeof o.gel === 'object' && !Array.isArray(o.gel) ? o.gel : {};
          for (const [id, v] of Object.entries(g)) {
            if (!isSp(id)) { notes.push(`不認識「${esc(id)}」，丟掉`); continue; }
            const k = Math.floor(+v);
            if (!isFinite(k) || k < 0) { notes.push(`${esc(id)} 的數量怪怪的，丟掉`); continue; }
            out.gel[id] = Math.min(k, 999);
          }
          for (const z of Array.isArray(o.zones) ? o.zones : []) {
            if (ZONE.some((x) => x[0] === z)) { if (!out.zones.includes(z)) out.zones.push(z); } else notes.push(`沒有「${esc(String(z))}」這個區域`);
          }
          if (AVA.has(o.avatar)) out.avatar = o.avatar; else notes.push('不認識的頭像，換成薄荷');
          return { out, notes };
        };

        // ---- 右邊：存檔的文字 ----
        const box = T.html({ w: 320, place: 'right' }, `
          <h4>存檔（JSON）</h4>
          <textarea rows="9" spellcheck="false" wrap="off" style="font-size:12.5px;line-height:1.4"></textarea>
          <div style="display:flex;gap:6px;margin-top:8px;flex-wrap:wrap">
            <button type="button" data-a="load" class="on">讀檔</button>
            <button type="button" data-a="save">存檔（蓋掉文字）</button>
            <button type="button" data-a="reset">重來</button>
          </div>
          <div class="msg" style="margin-top:6px;min-height:20px;font-size:13px;line-height:1.45"></div>`);
        const ta = box.querySelector('textarea'), msg = box.querySelector('.msg');
        const note = (html, cls = '') => { msg.className = 'msg ' + cls; msg.innerHTML = html; };
        let indent = 2, saved = '', dirty = false, c = null, won = false;
        const write = () => {
          saved = JSON.stringify(sv, null, indent);
          ta.value = saved; dirty = false;
          if (c) c.mark(1);
        };
        const pickLine = (ln) => {
          const lines = ta.value.split('\n');
          let a = 0;
          for (let k = 0; k < ln - 1 && k < lines.length; k++) a += lines[k].length + 1;
          try { ta.focus(); ta.setSelectionRange(a, a + (lines[ln - 1] || '').length); } catch (e) { /* 選不到也沒關係 */ }
        };
        const load = () => {
          const text = ta.value;
          if (c) c.mark(5);
          const er = jsonErr(text);
          if (er) {
            const ln = text.slice(0, er.at).split('\n').length;
            note(`✗ 第 ${ln} 行：${esc(er.msg)}<br><small style="opacity:.75">真的遊戲讀不懂存檔時，會直接開新遊戲！</small>`, 'bad');
            pickLine(ln);
            return;
          }
          let o;
          try { o = JSON.parse(text); } catch (err) { note('✗ 讀不了：' + esc(err && err.message), 'bad'); return; }
          if (!o || typeof o !== 'object' || Array.isArray(o)) { note('✗ 存檔最外面要用 { } 包起來', 'bad'); return; }
          const { out, notes } = clean(o);
          Object.assign(sv, out);
          rebuild();
          saved = ta.value = JSON.stringify(sv, null, indent); dirty = false;
          const got = (sv.gel.aurora || 0) >= 3;
          note(`✓ 讀檔成功！${got ? '極光凝膠 ×' + sv.gel.aurora + ' 到手' : ''}${notes.length ? '<br><small style="opacity:.75">消毒：' + notes.slice(0, 2).join('；') + '</small>' : ''}`, 'good');
          if (got) { T.done(); if (!won) { won = true; T.toast('✨ 只改一串文字，就多了 3 份極光凝膠（所以遊戲要檢查存檔）', 2800); } }
        };
        box.addEventListener('click', (e) => {
          const b = e.target.closest('button[data-a]');
          if (!b) return;
          const a = b.dataset.a;
          if (a === 'load') load();
          else if (a === 'save') { write(); note('把遊戲裡的東西重新存成文字了', ''); }
          else if (a === 'reset') { Object.assign(sv, fresh()); rebuild(); write(); note('回到一開始的存檔', ''); }
        });
        ta.addEventListener('input', () => { dirty = ta.value !== saved; if (dirty) note('改好了就按「讀檔」', ''); });

        c = T.code(`// 存檔：物件 → 一串文字，收進瀏覽器
const text = JSON.stringify(S, null, {indent})
localStorage.setItem('slime_world_v1', text)

// 讀檔：一串文字 → 物件
S = JSON.parse(text)   // 少一個逗號就讀不了
S = sanitize(S)        // 怪怪的值先修掉`, { indent: { value: 2, options: [0, 2, 4] } }, (v) => {
          indent = v.indent;
          if (!dirty) { write(); return; }
          try { ta.value = JSON.stringify(JSON.parse(ta.value), null, indent); dirty = ta.value !== saved; } catch (e) { note('文字有錯，先修好才能重新排版', 'bad'); }
        }, { title: 'game.js · save() 與 load()', hint: '<b>黃色</b>的值點一下：每一層要空幾格（0 就擠成一行）' });
        rebuild();
        note('改改看上面的數字，再按「讀檔」');

        // ---- 下方：在遊戲裡「玩一下」，存檔跟著變 ----
        const changed = () => {
          rebuild();
          if (!dirty) { write(); note('遊戲裡變了 → 自動存檔，文字也跟著變', 'good'); }
          else note('遊戲裡變了，但文字裡有你還沒讀檔的修改，所以先不自動存檔', '');
        };
        T.button('💰 賺錢 +¥50', () => { sv.money += 50; changed(); });
        T.button('🫧 捏到一份凝膠', () => { const id = COMMON[Math.floor(Math.random() * COMMON.length)]; sv.gel[id] = (sv.gel[id] || 0) + 1; changed(); });
        T.button('🗺️ 解鎖下一區', () => {
          const z = ZONE.find((x) => !sv.zones.includes(x[0]));
          if (!z) { T.toast('四個區域都解鎖了'); return; }
          sv.zones.push(z[0]); changed();
        });
        T.stat('存檔大小', () => `${saved.length} 個字`);

        return {
          update(dt, t) {
            for (const jar of jars) {
              if (!jar.visible || jar.userData.pop >= 1) continue;
              jar.userData.pop = Math.min(1, jar.userData.pop + dt * 4);
              const k = jar.userData.pop;
              jar.scale.setScalar(0.01 + (1 - (1 - k) ** 3) * 0.99 + Math.sin(k * Math.PI) * 0.15);
            }
            flags.forEach((f, i) => { f.cloth.rotation.y = Math.sin(t * 3 + i * 1.3) * 0.35; });
            jump = Math.max(0, jump - dt * 2.5);
            badge.position.y = 2.69 + Math.sin(jump * Math.PI) * 0.12;
            badge.rotation.y = Math.sin(t * 1.2) * 0.25;
          },
        };
      },
    },
    // ------------------------------------------------------------ 02
    {
      id: 'events', title: '事件：喊一聲，大家都聽到',
      say: "史萊姆被捏的時候，不用一個一個去通知音效、粒子、圖鑑……它只要<b>喊一聲</b> <code>emit('squish')</code>，有<b>訂閱</b>的聽眾自己會收到。點史萊姆（或按空白鍵）捏捏看。",
      task: '取消<b>音效</b>、訂閱<b>成就</b>（點黃色的字或點台子），再安安靜靜地捏 <b>5 下</b>解鎖成就',
      fact: "遊戲也這樣喊：game.js 的 <code>ui('inv')</code> 會發出一個 <code>CustomEvent('slime:ui')</code>，用 React 寫的背包介面聽到了，就自己重畫。喊的人不用知道誰在聽。",
      studio: { cam: [0, 3.8, 8.2], target: [0, 0.75, -0.8] },
      run(T) {
        const SX = 0, SZ = 0.7;
        const sl = T.slime('grass', { scale: 1.05 });
        sl.g.position.set(SX, 0, SZ);
        const from = new V3(SX, 1.0, SZ);
        const LS = [
          { k: 'snd', icon: '🔊', n: '音效', col: 0x7dd3fc },
          { k: 'goo', icon: '💦', n: '黏液粒子', col: 0x6ee7a8 },
          { k: 'dex', icon: '📖', n: '圖鑑', col: 0xc4b5fd },
          { k: 'quest', icon: '📋', n: '任務', col: 0xffd166 },
          { k: 'ach', icon: '🏆', n: '成就', col: 0xfb7185 },
        ];
        const pedMat = std(0x3a3f6e, { roughness: 0.8 });
        const pedGeo = new THREE.CylinderGeometry(0.4, 0.48, 0.5, 24).translate(0, 0.25, 0);
        const gemGeo = new THREE.OctahedronGeometry(0.24);
        const st = LS.map((L, i) => {
          const a = THREE.MathUtils.degToRad(-68 + 34 * i);
          const x = SX + Math.sin(a) * 3.2, z = SZ - Math.cos(a) * 3.2;
          const g = new THREE.Group();
          g.position.set(x, 0, z);
          const ped = new THREE.Mesh(pedGeo, pedMat);
          ped.castShadow = ped.receiveShadow = true;
          const mat = new THREE.MeshStandardMaterial({ color: L.col, emissive: L.col, emissiveIntensity: 0.4, roughness: 0.3 });
          const gem = new THREE.Mesh(gemGeo, mat);
          gem.position.y = 0.85; gem.castShadow = true;
          g.add(ped, gem);
          T.add(g);
          const rg = T.add(ring(0.62, L.col, { opacity: 0.75 }));
          rg.position.set(x, 0.012, z);
          const top = new V3(x, 0.85, z);
          const ln = T.add(line([from.clone(), top.clone()], L.col, { dashed: true, opacity: 0.55 }));
          const lab = T.label(new V3(x, 1.3, z), '', {});
          return { ...L, g, gem, mat, rg, ln, lab, top, flash: 0, on: false, cls: '' };
        });
        const paint = () => {
          for (const s of st) {
            s.ln.visible = s.on;
            s.rg.material.opacity = s.on ? 0.75 : 0.12;
            s.mat.color.setHex(s.on ? s.col : 0x555a7a);
            s.mat.emissive.setHex(s.on ? s.col : 0x000000);
          }
        };
        const opt = (v) => ({ value: v, options: [true, false], fmt: (x) => (x ? 'bus.on' : 'bus.off') });
        const c = T.code(`// 史萊姆被捏的時候，只要喊一聲：
bus.emit('squish', 史萊姆)

// 想知道的，自己來訂閱（點黃色的字切換）
{snd}('squish', 播放音效)
{goo}('squish', 噴黏液)
{dex}('squish', 圖鑑加一)
{quest}('squish', 任務計數)
{ach}('squish', 解鎖成就)

// 要加新功能？多訂閱一行就好，
// 史萊姆的程式一個字都不用改`, { snd: opt(true), goo: opt(true), dex: opt(true), quest: opt(true), ach: opt(false) }, (v) => {
          for (const s of st) s.on = !!v[s.k];
          paint();
        }, { title: '事件匯流排（event bus）', hint: '點<b>黃色</b>的 bus.on／bus.off：訂閱或取消' });

        // ---- 聽眾收到之後做的事 ----
        let emits = 0, sndN = 0, gooN = 0, dexN = 0, questN = 0, achN = 0, quietN = 0, unlocked = false, won = false, markT = 0;
        let sq = 1, sqV = 0, dentV = 0; // 被捏扁再彈回來（rig 不會自己把凹陷彈回去）
        const boing = () => {
          const ac = T.audio();
          if (!ac) return;
          try {
            const t0 = ac.currentTime, o = ac.createOscillator(), g = ac.createGain();
            o.type = 'sine';
            o.frequency.setValueAtTime(620, t0);
            o.frequency.exponentialRampToValueAtTime(240, t0 + 0.18);
            g.gain.setValueAtTime(0.0001, t0);
            g.gain.exponentialRampToValueAtTime(0.12, t0 + 0.015);
            g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.22);
            o.connect(g).connect(ac.destination);
            o.start(t0); o.stop(t0 + 0.25);
          } catch (e) { /* 沒有聲音也沒關係 */ }
        };
        const gooGeo = new THREE.SphereGeometry(0.07, 10, 8), gooMat = std(0x6ee7a8, { roughness: 0.25 });
        const goo = [];
        for (let i = 0; i < 48; i++) { const m = new THREE.Mesh(gooGeo, gooMat); m.visible = false; T.add(m); goo.push({ m, v: new V3(), life: 0 }); }
        const spray = () => {
          let n = 0;
          for (const p of goo) {
            if (p.life > 0) continue;
            const a = Math.random() * Math.PI * 2, sp = rnd(1.2, 2.6);
            p.m.position.set(SX + Math.cos(a) * 0.3, 1.1, SZ + Math.sin(a) * 0.3);
            p.v.set(Math.cos(a) * sp, rnd(2.5, 4.2), Math.sin(a) * sp);
            p.life = rnd(0.9, 1.3); p.m.visible = true; p.m.scale.setScalar(1);
            if (++n >= 12) break;
          }
        };
        const arrive = (i, quiet) => {
          const s = st[i];
          s.flash = 1;
          if (s.k === 'snd') { sndN++; boing(); }
          else if (s.k === 'goo') { gooN++; spray(); }
          else if (s.k === 'dex') dexN++;
          else if (s.k === 'quest') questN = Math.min(10, questN + 1);
          else if (s.k === 'ach') {
            achN++;
            if (quiet) quietN++;
            const first = achN >= 5 && !unlocked;
            if (first) unlocked = true;
            if (quietN >= 5 && !won) { won = true; T.done(); T.toast('🏆 安安靜靜地解鎖成就！聽眾換來換去，史萊姆的程式一行都沒改', 3000); }
            else if (first) T.toast('🏆 成就解鎖：捏捏達人！', 2200);
          }
        };
        // ---- 光點：從史萊姆飛到每一個有訂閱的聽眾 ----
        const FLY = 0.5;
        const dotGeo = new THREE.SphereGeometry(0.08, 12, 10), dotMat = new THREE.MeshBasicMaterial({ color: 0xfff3b0 });
        const dots = [];
        for (let i = 0; i < 24; i++) { const m = new THREE.Mesh(dotGeo, dotMat); m.visible = false; T.add(m); dots.push({ m, t: 0, live: false, i: 0, quiet: false }); }
        const launch = (i, delay, quiet) => {
          const d = dots.find((x) => !x.live);
          if (!d) { arrive(i, quiet); return; } // 光點不夠用：直接送到
          d.live = true; d.t = -delay / FLY; d.i = i; d.quiet = quiet;
        };
        const squish = (pt) => {
          sl.poke(pt || sl.g.localToWorld(new V3(0, 1.2, 0.3)), 0.8);
          sl.surprise = 1;
          sq = 0.72; sqV = 0;
          emits++;
          c.mark(1); markT = 0.4;
          const quiet = !st[0].on;
          let d = 0;
          for (let i = 0; i < st.length; i++) if (st[i].on) { launch(i, d, quiet); d += 0.07; }
        };
        T.click([sl.g, ...st.map((s) => s.g)], (h) => {
          if (h.target === sl.g) { squish(h.point); return; }
          const s = st.find((x) => x.g === h.target);
          if (s) c.set(s.k, !c.get(s.k));
        });
        T.key((e) => { if (e.code === 'Space') { squish(); return true; } return false; });
        T.button('捏！（空白鍵）', () => squish(), 'hot');
        T.button('重來', () => { emits = sndN = gooN = dexN = questN = achN = quietN = 0; unlocked = false; won = false; });
        T.stat('喊了', () => `${emits} 次`);
        T.stat('在聽的', () => `${st.filter((s) => s.on).length} 個`);
        const status = (s) => {
          if (s.k === 'snd') return `響了 ${sndN} 次`;
          if (s.k === 'goo') return `噴了 ${gooN} 次`;
          if (s.k === 'dex') return `捏過 ${dexN} 次`;
          if (s.k === 'quest') return questN >= 10 ? '任務完成 ✓' : `捏 10 下：${questN}/10`;
          return unlocked ? '捏捏達人 ✓' : `捏 5 下：${Math.min(achN, 5)}/5`;
        };
        const mid = new V3();
        return {
          update(dt, t) {
            for (const d of dots) {
              if (!d.live) continue;
              d.t += dt / FLY;
              if (d.t < 0) { d.m.visible = false; continue; }
              if (d.t >= 1) { d.live = false; d.m.visible = false; arrive(d.i, d.quiet); continue; }
              const s = st[d.i], k = d.t;
              mid.copy(from).add(s.top).multiplyScalar(0.5); mid.y += 1.4;
              d.m.position.copy(from).multiplyScalar((1 - k) * (1 - k)).addScaledVector(mid, 2 * k * (1 - k)).addScaledVector(s.top, k * k);
              d.m.visible = true;
            }
            for (const p of goo) {
              if (p.life <= 0) continue;
              p.life -= dt;
              p.v.y -= 9.8 * dt;
              p.m.position.addScaledVector(p.v, dt);
              if (p.m.position.y < 0.06) { p.m.position.y = 0.06; p.v.y *= -0.3; p.v.x *= 0.6; p.v.z *= 0.6; }
              p.m.scale.setScalar(clamp(p.life * 3, 0.01, 1));
              if (p.life <= 0) p.m.visible = false;
            }
            for (const s of st) {
              s.flash = Math.max(0, s.flash - dt * 2.5);
              s.gem.rotation.y += dt * (s.on ? 1.2 : 0.3);
              s.gem.scale.setScalar(1 + s.flash * 0.6);
              s.gem.position.y = 0.85 + Math.sin(t * 2 + s.g.position.x) * 0.04 + s.flash * 0.15;
              s.mat.emissiveIntensity = s.on ? 0.35 + s.flash * 2.2 : 0;
              s.lab.set(`${s.icon} ${s.n}${s.on ? '' : '（沒訂閱）'}<br>${status(s)}`);
              const cls = s.flash > 0.3 ? 'acc' : s.on ? 'ok' : '';
              if (cls !== s.cls) { s.cls = cls; s.lab.el.className = 'tl ' + cls; }
            }
            let left = dt;
            while (left > 1e-6) {
              const h = Math.min(left, 1 / 120);
              sqV += (-(sq - 1) * 160 - sqV * 8) * h; sq += sqV * h;
              dentV += (-sl.dent * 120 - dentV * 9) * h; sl.dent += dentV * h;
              left -= h;
            }
            sl.sq = clamp(sq, 0.5, 1.5);
            sl.dent = Math.max(0, sl.dent);
            sl.surprise = Math.max(0, sl.surprise - dt * 2);
            if (markT > 0) { markT -= dt; if (markT <= 0) c.mark(null); }
          },
        };
      },
    },
    // ------------------------------------------------------------ 03
    {
      id: 'flags', title: '任務 = 旗標 + 條件',
      say: '遊戲記得你做過什麼，靠的是一排<b>旗標</b>（有／沒有）。每個任務都有<b>條件</b>：需要的旗標都有了，它才會亮起來；完成它，又會打勾一個新的旗標。點右邊亮黃框的任務。',
      task: '只點任務（不手動打勾旗標），用<b>最少的步數</b>完成「博物館開館」',
      fact: '遊戲的空島主線（sky-quest.js）用一個數字 <code>S.sky.st</code>（0～8）記走到第幾步，每秒檢查一次條件；像「拿過奶奶的明信片了沒」這種一次性的小事，則記在 <code>qfx</code> 這個數字的一個一個位元裡。',
      studio: { cam: [3.4, 2.1, 5.4], target: [-0.7, 0.85, 0] },
      run(T) {
        const sl = T.slime('aurora', { scale: 1.1 });
        sl.g.position.set(-1.2, 0, 0);
        sl.g.rotation.y = 0.3;
        const F = ['橋①', '傘', '橋②', '弓', '藍圖', '核心', '粉絲', '開館'];                       // 旗標 i ← 任務 i 完成時打勾
        const QN = ['蓋雲橋①', '買雲朵傘', '蓋雲橋②', '買弓', '找藍圖', '打倒風暴王', '開直播', '博物館開館'];
        const POS = [[0, 0], [2, 0], [0, 1], [1, 1], [0, 2], [2, 2], [0, 3], [1, 3]];         // [第幾欄, 第幾列]
        let op1 = '&&', op2 = '&&', bits = 0, steps = 0, cheat = false, minS = 6, hover = -1, won = false, celebrate = 0;
        let hint = '點亮黃框的任務來完成它';
        const has = (b, i) => (b & (1 << i)) !== 0;
        const OP = (o, a, b) => (o === '&&' ? a && b : a || b);
        const word = (o) => (o === '&&' ? '且' : '或');
        const need = (i, b) => {
          switch (i) {
            case 2: case 3: return has(b, 0);
            case 4: return has(b, 2);
            case 5: return OP(op1, has(b, 3), has(b, 2) || has(b, 1));
            case 6: return has(b, 4);
            case 7: return OP(op2, has(b, 5), has(b, 4));
            default: return true;
          }
        };
        const cond = (i) => ['隨時可做', '隨時可做', '要：橋①', '要：橋①', '要：橋②', `要：弓${word(op1)}（橋②或傘）`, '要：藍圖', `要：核心${word(op2)}藍圖`][i];
        // 畫連線用：任務 i 需要哪些旗標（[旗標, 是不是「或」]）
        const deps = (i) => {
          if (i === 2 || i === 3) return [[0, false]];
          if (i === 4) return [[2, false]];
          if (i === 5) return [[2, true], [3, op1 === '||'], [1, true]]; // 照左到右排，線才不會打結
          if (i === 6) return [[4, false]];
          if (i === 7) return [[4, op2 === '||'], [5, op2 === '||']];
          return [];
        };
        // 最少幾步：從「什麼旗標都沒有」一層一層試（廣度優先搜尋），8 個旗標最多 256 種組合
        const minSteps = () => {
          const seen = new Set([0]);
          let q = [0];
          for (let d = 0; q.length && d < 9; d++) {
            const nq = [];
            for (const b of q) {
              if (has(b, 7)) return d;
              for (let i = 0; i < 8; i++) if (!has(b, i) && need(i, b)) { const nb = b | (1 << i); if (!seen.has(nb)) { seen.add(nb); nq.push(nb); } }
            }
            q = nq;
          }
          return 8;
        };
        const reset = (why) => { bits = 0; steps = 0; cheat = false; celebrate = 0; hint = why || '點亮黃框的任務來完成它'; };

        T.code(`// 任務 = 需要哪些旗標（條件）＋ 完成後打勾哪個旗標
const 打倒風暴王 = {
  need: f => f.弓 {op1} (f.橋② || f.傘),
  give: '核心',
}
const 博物館開館 = {
  need: f => f.核心 {op2} f.藍圖,
  give: '開館',
}
// 每一格都檢查：need(f) 是 true 的任務就亮起來
// && 是「而且」，|| 是「或者」`, {
          op1: { value: '&&', options: ['&&', '||'] },
          op2: { value: '&&', options: ['&&', '||'] },
        }, (v, key) => {
          op1 = v.op1; op2 = v.op2;
          minS = minSteps();
          if (key) { reset('規則改了，從頭開始！'); T.toast(`規則改了：現在最少要 ${minS} 步`, 2000); }
        }, { title: '任務資料（空島主線的簡化版）', hint: '點<b>黃色</b>的 && ／ || 換規則（會從頭開始）' });

        // ---- 右邊：任務關係圖 ----
        const P = T.panel({ w: 340, h: 260, place: 'right' });
        const g = P.g;
        const CX = [58, 170, 282], CY = [68, 118, 168, 218], BW = 104, BH = 30;
        const nodeXY = (i) => [CX[POS[i][0]], CY[POS[i][1]]];
        const chipXY = (i) => [8 + (i % 4) * 82, 4 + Math.floor(i / 4) * 21];
        const shake = new Array(8).fill(0);
        const hitNode = (x, y) => { for (let i = 0; i < 8; i++) { const [nx, ny] = nodeXY(i); if (Math.abs(x - nx) <= BW / 2 && Math.abs(y - ny) <= BH / 2) return i; } return -1; };
        const hitChip = (x, y) => { for (let i = 0; i < 8; i++) { const [cx, cy] = chipXY(i); if (x >= cx && x <= cx + 78 && y >= cy && y <= cy + 17) return i; } return -1; };
        // 史萊姆：完成任務跳一下
        let hy = 0, hv = 0;
        const hop = () => { if (hy <= 0.001) hv = 3.4; sl.happy = 1; };
        const finish = () => {
          if (cheat) { T.toast('開館了！不過這一輪手動改過旗標，不算喔（按「重來」）', 2600); return; }
          if (steps <= minS) { celebrate = 2.2; if (!won) { won = true; T.toast(`🎉 ${steps} 步就開館，一步都沒浪費！`, 2600); } T.done(); }
          else T.toast(`開館了！走了 ${steps} 步，最少只要 ${minS} 步（按「重來」再試）`, 3000);
        };
        P.on((type, x, y) => {
          if (type === 'move' || type === 'drag') { hover = hitNode(x, y); return; }
          if (type !== 'down') return;
          const ci = hitChip(x, y);
          if (ci >= 0) { bits ^= 1 << ci; cheat = true; hint = '手動改旗標＝偷改存檔，這一輪不算（按「重來」）'; return; }
          const i = hitNode(x, y);
          if (i < 0) return;
          if (has(bits, i)) { hint = `「${QN[i]}」已經完成了`; return; }
          if (!need(i, bits)) { shake[i] = 1; sl.surprise = 1; hint = `還不能做「${QN[i]}」，${cond(i)}`; return; }
          bits |= 1 << i; steps++; hop();
          hint = `完成「${QN[i]}」→ 旗標「${F[i]}」打勾`;
          if (i === 7) finish();
        });
        P.cv.addEventListener('pointerleave', () => { hover = -1; });
        const draw = (t) => {
          P.clear('#161834');
          g.textBaseline = 'middle';
          // 旗標（存檔裡的一排是／否）
          for (let i = 0; i < 8; i++) {
            const [x, y] = chipXY(i), on = has(bits, i);
            g.fillStyle = on ? 'rgba(110,231,168,.22)' : 'rgba(255,255,255,.05)';
            rrect(g, x, y, 78, 17, 6); g.fill();
            g.strokeStyle = on ? 'rgba(110,231,168,.7)' : 'rgba(255,255,255,.12)'; g.lineWidth = 1; g.stroke();
            g.fillStyle = on ? '#6ee7a8' : '#8b87b5'; g.textAlign = 'left';
            g.font = '11px system-ui';
            g.fillText(`${on ? '☑' : '☐'} ${F[i]}`, x + 6, y + 9);
          }
          // 連線：實線＝一定要，虛線＝「或」其中一個就好
          for (let i = 0; i < 8; i++) {
            const ds = deps(i), [x2, y2] = nodeXY(i);
            ds.forEach(([f, or], k) => {
              const [x1, y1] = nodeXY(f);
              const ax = x2 + (k - (ds.length - 1) / 2) * 16, a = y1 + BH / 2, b = y2 - BH / 2;
              g.strokeStyle = has(bits, f) ? 'rgba(110,231,168,.8)' : 'rgba(190,196,255,.3)';
              g.lineWidth = 1.6; g.setLineDash(or ? [4, 4] : []);
              g.beginPath(); g.moveTo(x1, a); g.bezierCurveTo(x1, a + 12, ax, b - 12, ax, b); g.stroke();
            });
          }
          g.setLineDash([]);
          // 任務
          for (let i = 0; i < 8; i++) {
            const [x0, y] = nodeXY(i), x = x0 + Math.sin(t * 50) * 4 * shake[i];
            const done = has(bits, i), can = !done && need(i, bits);
            g.fillStyle = done ? 'rgba(110,231,168,.2)' : can ? 'rgba(255,209,102,.16)' : 'rgba(255,255,255,.04)';
            rrect(g, x - BW / 2, y - BH / 2, BW, BH, 8); g.fill();
            g.lineWidth = (can ? 2 : 1.2) + (hover === i ? 1 : 0);
            g.strokeStyle = done ? '#6ee7a8' : can ? `rgba(255,209,102,${(0.6 + 0.4 * Math.sin(t * 5)).toFixed(2)})` : 'rgba(255,255,255,.14)';
            g.stroke();
            g.textAlign = 'center';
            g.fillStyle = done ? '#6ee7a8' : can ? '#ffd166' : '#8b87b5';
            fitText(g, (done ? '✓ ' : '') + QN[i], x, y - 6, BW - 8, 12, 'bold ');
            g.fillStyle = done ? 'rgba(110,231,168,.7)' : 'rgba(220,216,244,.55)';
            fitText(g, cond(i), x, y + 8, BW - 8, 9.5);
          }
          g.textAlign = 'left'; g.fillStyle = '#dcd8f4';
          fitText(g, hover >= 0 ? `「${QN[hover]}」${cond(hover)}` : hint, 8, 248, P.w - 16, 11);
        };

        T.button('重來', () => reset());
        T.stat('步數', () => `${steps}`);
        T.stat('最少要', () => `${minS} 步`);
        T.stat('旗標存成一個數字', () => `${bits} <small style="opacity:.55">(${bits.toString(2).padStart(8, '0')})</small>`);
        return {
          update(dt, t) {
            for (let i = 0; i < 8; i++) shake[i] = Math.max(0, shake[i] - dt * 3);
            if (celebrate > 0) { celebrate -= dt; if (hy <= 0.001 && hv <= 0) { hv = 3; sl.happy = 1; } }
            let left = dt;
            while (left > 1e-6) {
              const h = Math.min(left, 1 / 120);
              hv -= 12 * h; hy += hv * h;
              if (hy < 0) { hy = 0; hv = 0; }
              left -= h;
            }
            sl.lift = hy;
            sl.sq = 1 + clamp(hv * 0.05, -0.15, 0.15);
            sl.happy = Math.max(0, sl.happy - dt * 0.6);
            sl.surprise = Math.max(0, sl.surprise - dt * 1.5);
            draw(t);
          },
        };
      },
    },
    // ------------------------------------------------------------ 04
    {
      id: 'dialog', title: '對話樹',
      say: '遊戲裡的對話是一棵<b>樹</b>：每一句話是一個節點，每個選項是一條路。選項可以加<b>好感</b>、設<b>旗標</b>；也有選項要條件夠了才會出現。按 <b>1～4</b> 或點選項回話。',
      task: '找到<b>隱藏結局</b>（提示：看程式碼裡，哪個選項寫著「要」什麼）',
      fact: "遊戲的對話（talk.js）裡，選項也是一筆資料，像 game.js 醫院櫃台的 <code>{ t: '看醫生', ok: () => S.money >= HOSPITAL_FEE }</code>：<code>ok</code> 不成立，回話卡就變灰。還有一條規則：<b>E 永遠不花錢</b>，花錢的選項一定要按數字或點卡片。",
      studio: { cam: [3.4, 2.1, 5.4], target: [-0.7, 0.85, 0] },
      run(T) {
        const npc = T.slime('honey', { scale: 1.25 });
        npc.g.position.set(-1.2, 0, 0);
        npc.g.rotation.y = 0.35;
        const N = {
          start: { name: '開場', t: '哎呀，年輕人，又來找我啦？想聊什麼呢？', o: [
            { t: '我想學捏史萊姆！', go: 'learn' },
            { t: '森林那棵大樹是什麼？', go: 'tree' },
            { t: '沒事，路過而已。', go: 'bye' },
            { t: '婆婆，樹洞裡藏了什麼？', go: 'secret', need: true },
          ] },
          learn: { name: '學捏', t: '捏的時候要輕輕的，像捏棉花糖一樣。', o: [
            { t: '像這樣嗎？（輕輕捏）', go: 'praise', love: 1 },
            { t: '用力捏比較快吧！', go: 'ouch', love: -1 },
          ] },
          praise: { name: '誇獎', t: '對對對！你很有天分喔。', o: [{ t: '謝謝婆婆！', go: 'start' }] },
          ouch: { name: '生氣', t: '哎唷！史萊姆會痛的啦！', o: [{ t: '對不起……', go: 'start' }] },
          tree: { name: '大樹', t: '那是月光巨木。聽說到了晚上，樹洞會亮起來呢。', o: [
            { t: '樹洞裡有什麼？', go: 'hole', flag: true },
            { t: '喔，好喔。', go: 'start' },
          ] },
          hole: { name: '樹洞', t: '嘿嘿……我年輕的時候，在裡面藏了一樣東西。', o: [{ t: '（記下來）回去', go: 'start' }] },
          bye: { name: '道別', end: '普通結局', t: '慢走喔～路上小心。', o: [{ t: '再聊一次', go: 'start' }] },
          secret: { name: '捏捏', end: '隱藏結局', t: '你記得啊……是我做的第一個捏捏。送給你吧。', o: [{ t: '再聊一次', go: 'start' }] },
        };
        const POS = { start: [40, 120], learn: [125, 54], praise: [218, 30], ouch: [218, 78], tree: [125, 120], hole: [218, 120], bye: [125, 186], secret: [290, 206] };
        const EDGES = [['start', 'learn'], ['learn', 'praise'], ['learn', 'ouch'], ['start', 'tree'], ['tree', 'hole'], ['start', 'bye'], ['start', 'secret']];
        const BACK = { praise: 1, ouch: 1, hole: 1 }; // 說完回到開場
        let cur = 'start', love = 0, asked = false, needLove = 2, typed = 0, last = null, found = false, c = null, optEls = [];
        const visited = new Set(['start']);
        const secretOk = () => asked && love >= needLove;
        const visibleOpts = () => N[cur].o.filter((o) => !o.need || secretOk());
        // 程式碼面板：顯示「現在這一句」的資料
        const nodeSrc = (id) => {
          const n = N[id];
          const L = [`// 節點「${n.name}」：婆婆說的話＋你的選項`, `${id}: {`, `  說: '${n.t}',`];
          if (n.end) L.push(`  結局: '${n.end}',`);
          L.push('  選項: [');
          for (const o of n.o) {
            let s = `    { 字: '${o.t}', 去: '${o.go}'`;
            if (o.love) s += `, 好感: ${o.love > 0 ? '+' : ''}${o.love}`;
            if (o.flag) s += ", 旗標: '問過樹洞'";
            if (o.need) { L.push(s + ','); L.push('      要: f => f.問過樹洞 && f.好感 >= {need} },'); } else L.push(s + ' },');
          }
          L.push('  ],', '}');
          return L.join('\n');
        };
        // 說話泡泡（跟著婆婆）
        const bubP = new V3();
        const bub = T.label(() => bubP.copy(npc.g.position).setY(1.95 + npc.lift), '', {});
        Object.assign(bub.el.style, { whiteSpace: 'normal', width: '220px', padding: '8px 12px', fontSize: '15px', lineHeight: '1.5' });

        const choose = (i) => {
          const o = visibleOpts()[i];
          if (!o) return false;
          if (o.love) love = clamp(love + o.love, -3, 5);
          if (o.flag) asked = true;
          last = [cur, o.go];
          go(o.go);
          return true;
        };
        const buildOpts = () => {
          for (const e of optEls) e.remove();
          optEls = visibleOpts().map((o, i) => T.button(`<b style="color:#ffd166">${i + 1}</b>&nbsp;${esc(o.t)}${o.need ? '　✨' : ''}`, () => choose(i), o.need ? 'hot' : '').el);
        };
        const go = (id) => {
          cur = id; visited.add(id); typed = 0;
          if (c) c.src(nodeSrc(id));
          buildOpts();
          npc.surprise = id === 'ouch' ? 1 : 0;
          if (id === 'praise' || id === 'secret') npc.happy = 1;
          if (id === 'secret') {
            if (!found) T.toast('🎉 隱藏結局：婆婆的第一個捏捏！', 2600);
            found = true; T.done();
          } else if (id === 'bye') T.toast('普通結局。好像還有別的結局……看看程式碼裡的「要」', 2600);
        };
        const reset = () => { love = 0; asked = false; last = null; visited.clear(); visited.add('start'); go('start'); };

        c = T.code(nodeSrc('start'), { need: { value: 2, min: 0, max: 5, step: 1 } }, (v, key) => {
          needLove = v.need;
          if (key && cur === 'start') buildOpts();
        }, { title: '對話資料（現在這一句）', hint: '<b>黃色</b>的數字可以改：隱藏選項要多少好感' });
        T.stat('好感', () => { const h = clamp(love, 0, 5); return `<span style="color:#fb7185">${'♥'.repeat(h)}</span><span style="opacity:.4">${'♡'.repeat(5 - h)}</span>${love < 0 ? ` <small>(${love})</small>` : ''}`; });
        T.stat('旗標', () => (asked ? '問過樹洞 ✓' : '<span style="opacity:.5">（還沒有）</span>'));
        T.button('全部重來', reset);
        T.row();
        T.key((e) => {
          const m = /^(?:Digit|Numpad)([1-4])$/.exec(e.code);
          return m ? choose(+m[1] - 1) : false;
        });
        go('start');

        // ---- 右邊：整棵對話樹 ----
        const P = T.panel({ w: 340, h: 260, place: 'right' });
        const g = P.g;
        const bez = (p0, p1, p2, p3, k) => (1 - k) ** 3 * p0 + 3 * (1 - k) ** 2 * k * p1 + 3 * (1 - k) * k * k * p2 + k ** 3 * p3;
        const draw = (t) => {
          P.clear('#161834');
          g.textBaseline = 'middle'; g.textAlign = 'left'; g.fillStyle = '#a9a7cf'; g.font = '11px system-ui';
          g.fillText('對話樹（黃色＝現在這一句）', 8, 11);
          const open = secretOk();
          for (const [a, b] of EDGES) {
            const [x1, y1] = POS[a], [x2, y2] = POS[b];
            const lock = b === 'secret', hot = last && last[0] === a && last[1] === b;
            g.strokeStyle = hot ? '#ffd166' : lock ? (open ? 'rgba(251,113,133,.9)' : 'rgba(251,113,133,.35)') : visited.has(b) ? 'rgba(190,196,255,.55)' : 'rgba(190,196,255,.22)';
            g.lineWidth = hot ? 2.5 : 1.5;
            g.setLineDash(lock ? [4, 4] : []);
            g.beginPath();
            if (lock) {
              const P0 = [x1, y1 + 13], P1 = [x1, 250], P2 = [x2 - 120, 250], P3 = [x2 - 32, y2];
              g.moveTo(P0[0], P0[1]); g.bezierCurveTo(P1[0], P1[1], P2[0], P2[1], P3[0], P3[1]); g.stroke();
              g.setLineDash([]); g.textAlign = 'center'; g.font = '13px system-ui';
              g.fillText(open ? '🔓' : '🔒', bez(P0[0], P1[0], P2[0], P3[0], 0.5), bez(P0[1], P1[1], P2[1], P3[1], 0.5));
            } else {
              const ax = x1 + 32, bx = x2 - 32;
              g.moveTo(ax, y1); g.bezierCurveTo(ax + 16, y1, bx - 16, y2, bx, y2); g.stroke();
            }
          }
          g.setLineDash([]);
          g.textAlign = 'right'; g.font = '10px system-ui'; g.fillStyle = open ? '#fb7185' : 'rgba(251,113,133,.6)';
          g.fillText(`要：問過樹洞 且 好感 ≥ ${needLove}`, 334, 184);
          for (const id in POS) {
            const [x, y] = POS[id], isCur = id === cur, seen = visited.has(id), hid = id === 'secret' && !found;
            const pulse = isCur ? 1 + Math.sin(t * 5) * 0.04 : 1;
            const w = 64 * pulse, h = 26 * pulse;
            g.fillStyle = isCur ? 'rgba(255,209,102,.92)' : seen ? 'rgba(255,255,255,.1)' : 'rgba(255,255,255,.03)';
            rrect(g, x - w / 2, y - h / 2, w, h, 8); g.fill();
            g.lineWidth = isCur ? 2 : 1;
            g.setLineDash(hid ? [3, 3] : []);
            g.strokeStyle = isCur ? '#ffd166' : id === 'secret' ? 'rgba(251,113,133,.75)' : N[id].end ? 'rgba(196,181,253,.6)' : 'rgba(255,255,255,.2)';
            g.stroke(); g.setLineDash([]);
            g.textAlign = 'center';
            g.fillStyle = isCur ? '#2a1d00' : seen ? '#f6f2ff' : '#6f6c95';
            const name = hid ? '？？？' : N[id].name + (N[id].end ? ' ★' : BACK[id] ? ' ↩' : '');
            fitText(g, name, x, y + 0.5, 58, 12, isCur ? 'bold ' : '');
          }
          g.textAlign = 'left'; g.font = '10px system-ui'; g.fillStyle = '#8b87b5';
          g.fillText('↩ 說完回到開場　★ 結局', 8, 252);
        };
        return {
          update(dt, t) {
            const n = N[cur];
            typed = Math.min(n.t.length, typed + dt * 26);
            const shown = n.t.slice(0, Math.floor(typed));
            bub.set(`<b style="color:#fbbf24">蜂蜜婆婆</b>${n.end ? `　<small style="color:#c4b5fd">★ ${n.end}</small>` : ''}<br>${esc(shown)}`);
            npc.mouth = typed < n.t.length ? 0.25 + 0.25 * Math.sin(t * 22) : 0;
            npc.happy = Math.max(love >= 2 ? 0.45 : 0, npc.happy - dt * 0.4);
            npc.surprise = Math.max(0, npc.surprise - dt * 0.8);
            npc.blush = 0.42 + clamp(love, 0, 5) * 0.1;
            npc.sleepy = cur === 'secret' ? 0 : 0.25;
            draw(t);
          },
        };
      },
    },
    // ------------------------------------------------------------ 05
    {
      id: 'economy', title: '錢從哪來、往哪去',
      say: '玩家<b>賺</b>的錢從「水龍頭」流進遊戲，<b>花掉</b>的錢從「排水口」消失。流進來的比流出去的多，市場上的錢越堆越高，東西就越來越貴——這叫<b>通貨膨脹</b>。',
      task: '水龍頭不能關小（<b>sell ≥ 40</b>），調整排水口，讓一罐凝膠的價格 <b>30 天內都在 ±10% 以內</b>（圖上的綠色帶子）',
      fact: '遊戲裡也有排水口：凍僵了去醫院，診療費 <code>HOSPITAL_FEE = 20</code>，付了就從世界上消失。線上遊戲《EVE Online》還請過真正的經濟學家，幫忙看遊戲裡的經濟。',
      studio: { cam: [3.6, 2.7, 6.8], target: [-0.8, 1.35, 0] },
      run(T) {
        const TX = -1.35, PLAYERS = 100, M0 = 100000, BASE = 100, DAYS = 30, LV = 0.9; // 一開始每人 ¥1,000；一罐凝膠原價 ¥100
        const yen = (n) => '¥' + Math.round(n).toLocaleString('en-US');
        let sell = 60, fee = 20, tax = 0, sim = null, dayT = 0, holdT = 0, ended = false, won = false;
        // 一天一天算 30 天（每次改數字就重算一次）
        const simulate = () => {
          const days = [{ m: M0, p: BASE, inF: 0, outF: 0 }];
          let m = M0, p = BASE, worst = 0;
          for (let d = 1; d <= DAYS; d++) {
            const inF = PLAYERS * sell;
            const fe = Math.min(m + inF, PLAYERS * fee);   // 錢不夠就付不出來
            const tx = (m + inF - fe) * tax;
            m = m + inF - fe - tx;
            const target = (BASE * m) / M0;
            p += (target - p) * 0.5;                     // 商人慢慢跟上
            worst = Math.max(worst, Math.abs(p / BASE - 1));
            days.push({ m, p, inF, outF: fe + tx });
          }
          return { days, worst };
        };
        T.code(`// 每一天（遊戲裡有 100 個玩家）
錢 += 100 * {sell}   // 水龍頭：賣捏捏、任務獎勵
錢 -= 100 * {fee}    // 排水口：醫院、修理、升級
錢 -= 錢 * {tax}     // 排水口：交易稅（錢越多扣越多）

// 錢變多、東西沒變多 → 商人就喊更高的價
目標價 = 100 * 錢 / 100000
價格 += (目標價 - 價格) * 0.5`, {
          sell: { value: 60, min: 0, max: 120, step: 1 },
          fee: { value: 20, min: 0, max: 120, step: 1 },
          tax: { value: 0, min: 0, max: 0.2, step: 0.01 },
        }, (v) => {
          sell = v.sell; fee = v.fee; tax = v.tax;
          sim = simulate();
          dayT = 0; holdT = 0; ended = false;
        }, { title: '遊戲經濟（每人每天）' });

        // ---- 3D：一桶金幣（市場上的錢）、上面水龍頭、下面排水口 ----
        const glass = T.add(new THREE.Mesh(new THREE.CylinderGeometry(0.92, 0.92, 2.5, 40, 1, true).translate(0, 1.37, 0),
          new THREE.MeshStandardMaterial({ color: 0xcfe8ff, transparent: true, opacity: 0.16, roughness: 0.1, side: THREE.DoubleSide, depthWrite: false })));
        glass.position.x = TX;
        const base = T.add(new THREE.Mesh(new THREE.CylinderGeometry(1.02, 1.08, 0.12, 40).translate(0, 0.06, 0), std(0x4b5590)));
        base.position.x = TX;
        const goldMat = std(0xfbbf24, { metalness: 0.45, roughness: 0.35, emissive: 0x3a2500 });
        const liquid = T.add(new THREE.Mesh(new THREE.CylinderGeometry(0.88, 0.88, 1, 40).translate(0, 0.5, 0), goldMat));
        liquid.position.set(TX, 0.12, 0);
        const band = T.add(new THREE.Mesh(new THREE.CylinderGeometry(0.95, 0.95, 1, 40, 1, true).translate(0, 0.5, 0),
          new THREE.MeshBasicMaterial({ color: 0x6ee7a8, transparent: true, opacity: 0.22, side: THREE.DoubleSide, depthWrite: false })));
        band.position.set(TX, 0.12 + LV * 0.9, 0);
        band.scale.y = LV * 0.2;
        const pipeMat = std(0x94a3b8, { metalness: 0.6, roughness: 0.35 });
        const pipe1 = T.add(new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 1.0, 14).rotateZ(Math.PI / 2), pipeMat));
        pipe1.position.set(TX + 0.75, 3.1, 0);
        const spout = T.add(new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.09, 0.3, 14), pipeMat));
        spout.position.set(TX + 0.25, 2.98, 0);
        const valve = T.add(new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.06, 0.06), std(0x6ee7a8)));
        valve.position.set(TX + 0.8, 3.3, 0);
        const pipe2 = T.add(new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.8, 14).rotateZ(Math.PI / 2), pipeMat));
        pipe2.position.set(TX - 1.3, 0.32, 0);
        const plug = T.add(new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.3, 0.06), std(0xfb7185)));
        plug.position.set(TX - 1.25, 0.52, 0);
        const tag = T.label(new V3(TX, 3.7, 0), '', { cls: 'big' });
        const inL = T.label(new V3(TX + 1.0, 3.42, 0), '', { cls: 'dot' });
        const outL = T.label(new V3(TX - 1.75, 0.62, 0), '', { cls: 'dot' });
        let tagCls = '';

        // 掉進去、流出來的金幣（一個 InstancedMesh：90 枚一次畫完）
        const COINS = 90;
        const im = T.add(new THREE.InstancedMesh(new THREE.CylinderGeometry(0.075, 0.075, 0.022, 12), goldMat, COINS));
        im.frustumCulled = false;
        T.onDispose(() => im.dispose());
        const cp = Array.from({ length: COINS }, () => ({ live: false, kind: 0, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, r: 0, life: 0 }));
        const dummy = new THREE.Object3D();
        let accIn = 0, accOut = 0, level = LV, curM = M0, curP = BASE;
        const spawn = (kind) => {
          const p = cp.find((q) => !q.live);
          if (!p) return;
          p.live = true; p.kind = kind; p.r = rnd(0, 6);
          if (kind === 0) { p.x = TX + 0.25 + rnd(-0.04, 0.04); p.y = 2.8; p.z = rnd(-0.04, 0.04); p.vx = rnd(-0.1, 0.1); p.vy = -0.5; p.vz = rnd(-0.1, 0.1); p.life = 3; }
          else { p.x = TX - 1.72; p.y = 0.32; p.z = rnd(-0.05, 0.05); p.vx = rnd(-1.3, -0.8); p.vy = rnd(0.2, 0.8); p.vz = rnd(-0.4, 0.4); p.life = 2.2; }
        };
        const stepCoins = (dt) => {
          for (let i = 0; i < COINS; i++) {
            const p = cp[i];
            if (p.live) {
              p.life -= dt; p.vy -= 9.8 * dt;
              p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.r += dt * 6;
              if (p.kind === 0 && p.y < 0.12 + level) p.live = false; // 掉進金幣池
              if (p.kind === 1 && p.y < 0.012) { p.y = 0.012; p.vy = 0; p.vx *= 0.9; p.vz *= 0.9; }
              if (p.life <= 0) p.live = false;
            }
            dummy.position.set(p.x, p.y, p.z);
            dummy.rotation.set(p.r, p.r * 0.7, 0);
            dummy.scale.setScalar(p.live ? (p.kind === 1 ? clamp(p.life * 2, 0.01, 1) : 1) : 0.0001);
            dummy.updateMatrix();
            im.setMatrixAt(i, dummy.matrix);
          }
          im.instanceMatrix.needsUpdate = true;
        };
        stepCoins(0);

        // ---- 右邊：30 天的價格曲線 ----
        const P = T.panel({ w: 340, h: 260, place: 'right' });
        const drawChart = () => {
          const g = P.g, w = P.w, days = sim.days, upto = Math.floor(dayT);
          P.clear('#161834');
          const L = 40, R = w - 10, top = 26, bot = 168;
          let hi = 130, lo = 70;
          for (const d of days) { hi = Math.max(hi, d.p, (100 * d.m) / M0); lo = Math.min(lo, d.p, (100 * d.m) / M0); }
          hi = Math.min(2000, Math.ceil(hi / 10) * 10); lo = Math.max(0, Math.floor(lo / 10) * 10);
          const X = (i) => L + (i / DAYS) * (R - L), Y = (v) => bot - ((clamp(v, lo, hi) - lo) / (hi - lo || 1)) * (bot - top);
          g.fillStyle = 'rgba(110,231,168,.16)'; g.fillRect(L, Y(110), R - L, Y(90) - Y(110));
          g.font = '10px system-ui'; g.textAlign = 'right'; g.textBaseline = 'middle';
          for (const v of [lo, 100, hi]) {
            g.strokeStyle = 'rgba(255,255,255,.08)'; g.lineWidth = 1;
            g.beginPath(); g.moveTo(L, Y(v)); g.lineTo(R, Y(v)); g.stroke();
            g.fillStyle = '#a9a7cf'; g.fillText('¥' + v, L - 4, Y(v));
          }
          const path = (key, n, color, dash, alpha) => {
            g.save(); g.globalAlpha = alpha; g.strokeStyle = color; g.lineWidth = 2; g.setLineDash(dash);
            g.beginPath();
            for (let i = 0; i <= n; i++) { const v = key === 'p' ? days[i].p : (100 * days[i].m) / M0; if (i) g.lineTo(X(i), Y(v)); else g.moveTo(X(i), Y(v)); }
            g.stroke(); g.restore();
          };
          path('m', DAYS, '#fbbf24', [4, 4], 0.22); path('p', DAYS, '#fb7185', [], 0.22);
          path('m', upto, '#fbbf24', [4, 4], 0.9); path('p', upto, '#fb7185', [], 1);
          // 每天流進（綠）流出（紅）
          const mid = 216;
          let mx = 1;
          for (const d of days) mx = Math.max(mx, d.inF, d.outF);
          for (let i = 1; i <= upto; i++) {
            const d = days[i], x = X(i) - 2.5;
            g.fillStyle = 'rgba(110,231,168,.8)'; g.fillRect(x, mid - (26 * d.inF) / mx, 5, (26 * d.inF) / mx);
            g.fillStyle = 'rgba(251,113,133,.8)'; g.fillRect(x, mid, 5, (26 * d.outF) / mx);
          }
          g.strokeStyle = 'rgba(255,255,255,.15)'; g.beginPath(); g.moveTo(L, mid); g.lineTo(R, mid); g.stroke();
          g.strokeStyle = 'rgba(255,209,102,.7)'; g.beginPath(); g.moveTo(X(dayT), top - 4); g.lineTo(X(dayT), 246); g.stroke();
          g.textAlign = 'left'; g.fillStyle = '#f6f2ff'; g.font = 'bold 11px system-ui'; g.fillText('一罐凝膠的價格', 8, 12);
          g.font = '10px system-ui'; g.fillStyle = '#fb7185'; g.fillText('— 價格', 150, 12);
          g.fillStyle = '#fbbf24'; g.fillText('┄ 市場上的錢', 200, 12);
          g.fillStyle = '#6ee7a8'; g.fillText('流進', 6, mid - 12);
          g.fillStyle = '#fb7185'; g.fillText('流出', 6, mid + 12);
          g.fillStyle = '#a9a7cf'; g.textAlign = 'right'; g.fillText(`第 ${Math.floor(dayT)} 天`, R, 252);
        };

        T.button('⏩ 快轉 30 天', () => { dayT = 0; holdT = 0; ended = false; }, 'hot');
        T.stat('市場上的錢', () => yen(curM));
        T.stat('最大漲跌', () => { const ok = sim.worst <= 0.1 + 1e-9; return `<span style="color:${ok ? '#6ee7a8' : '#fb7185'}">±${(sim.worst * 100).toFixed(1)}%</span>`; });
        return {
          update(dt, t) {
            if (dayT < DAYS) dayT = Math.min(DAYS, dayT + dt * 5);
            else {
              if (!ended) {
                ended = true;
                if (sim.worst <= 0.1 + 1e-9 && sell >= 40) { T.done(); if (!won) { won = true; T.toast('📈 30 天物價都很穩：水龍頭和排水口平衡了！', 2600); } }
              }
              holdT += dt;
              if (holdT > 1.6) { dayT = 0; holdT = 0; ended = false; }
            }
            const days = sim.days, d0 = Math.min(DAYS - 1, Math.floor(dayT)), k = clamp(dayT - d0, 0, 1);
            curM = lerp(days[d0].m, days[d0 + 1].m, k);
            curP = lerp(days[d0].p, days[d0 + 1].p, k);
            level = clamp((LV * curM) / M0, 0.02, 2.3);
            liquid.scale.y = level;
            const fl = days[Math.min(DAYS, d0 + 1)];
            accIn += (14 * fl.inF) / (PLAYERS * 100) * dt;
            accOut += Math.min(22, (14 * fl.outF) / (PLAYERS * 100)) * dt;
            while (accIn >= 1) { spawn(0); accIn -= 1; }
            while (accOut >= 1) { spawn(1); accOut -= 1; }
            stepCoins(dt);
            valve.rotation.x = t * (sell / 20);
            plug.position.y = 0.52 + Math.min(0.25, (fee + tax * 300) / 200);
            const pct = (curP / BASE - 1) * 100, ok = Math.abs(pct) <= 10 + 1e-9;
            tag.set(`一罐凝膠 ${yen(curP)} <small>(${pct >= 0 ? '+' : ''}${pct.toFixed(0)}%)</small>`);
            const cls = ok ? 'ok' : 'hot';
            if (cls !== tagCls) { tagCls = cls; tag.el.className = 'tl big ' + cls; }
            inL.set(`水龍頭 +${yen(fl.inF)}/天`);
            outL.set(`排水口 −${yen(fl.outF)}/天`);
            drawChart();
          },
        };
      },
    },
    // ------------------------------------------------------------ 06
    {
      id: 'daynight', title: '時間決定天空的顏色',
      say: '天空不是一張圖，是一張<b>顏色表</b>：幾個時間點各有一個顏色，中間的時間就把前後兩個顏色<b>混</b>起來。太陽、環境光、史萊姆的夜光，也都跟著時間算。',
      task: '把<b>黃昏</b>的顏色換成<b>粉紅色</b>，再把時間從白天拉到深夜，看史萊姆發光',
      fact: '遊戲的一天只有 600 秒（<code>DAY_LEN = 600</code>）：白天 5 分鐘、黃昏 1 分鐘、夜晚 3 分鐘、黎明 1 分鐘。時間不存檔，照真實的時鐘算，所以同一間教室看到同一個天色（多人連線時跟房主對時，netclock.js）。',
      studio: { cam: [0.6, 2.6, 8.4], target: [0.3, 1.1, 0], floorColor: 0x4f8f4c, grid: false, env: false },
      run(T) {
        const KEYS = [[5, 'night'], [6, 'dawn'], [9, 'day'], [16, 'day'], [18, 'dusk'], [20, 'night']]; // [幾點, 哪一個顏色]
        const PINK = 0xf472b6;
        const OPTS = {
          night: [0x0a1130, 0x1e1b4b, 0x000000, 0x123047],
          dawn: [0x7a8fd0, 0xf2b9c8, 0xfcd34d, 0xa78bfa],
          day: [0x5ea7d6, 0x7dd3fc, 0xbfe3f5, 0x93c5fd],
          dusk: [0xe9a07a, PINK, 0xa78bfa, 0xfbbf24],
        };
        const SUNC = { night: 0xb8c6ff, dawn: 0xffd2c2, day: 0xfff4e0, dusk: 0xffb27a }; // 陽光（遊戲 DNC 表裡的 dawnSun、duskSun）
        // 小小的世界：幾棵樹、三隻史萊姆
        for (const [x, z, h] of [[-3.4, -1.6, 1.9], [3.6, -2.2, 2.2], [-1.6, -3.4, 1.6], [1.9, -3.8, 2.0], [4.6, 0.4, 1.5], [-4.4, 0.8, 1.4]]) {
          const tr = T.add(tree(h));
          tr.position.set(x, 0, z); tr.rotation.y = rnd(0, 6);
        }
        const SL = [['grass', -1.6, 0.6], ['salt', 0.3, -0.4], ['aurora', 2.0, 0.7]].map(([id, x, z], i) => {
          const r = T.slime(id, { scale: 0.62 });
          r.g.position.set(x, 0, z); r.g.rotation.y = rnd(-0.4, 0.4);
          const gl = T.add(disc(0.75, species(id).color, 0));
          gl.position.set(x, 0.015, z);
          gl.material.blending = THREE.AdditiveBlending;
          return { r, gl, ph: i * 1.7 };
        });
        const sunB = T.add(bulb(0xfff1c1, 0.9)), moonB = T.add(bulb(0xe0e7ff, 0.6));
        const NS = 320, sp = new Float32Array(NS * 3), rr = TEACH.lib.rng(7);
        for (let i = 0; i < NS; i++) {
          const a = rr() * Math.PI * 2, e = 0.12 + rr() * 1.3;
          sp[i * 3] = Math.cos(a) * Math.cos(e) * 34; sp[i * 3 + 1] = Math.sin(e) * 34; sp[i * 3 + 2] = Math.sin(a) * Math.cos(e) * 34;
        }
        const sg = new THREE.BufferGeometry();
        sg.setAttribute('position', new THREE.BufferAttribute(sp, 3));
        const starMat = new THREE.PointsMaterial({ color: 0xffffff, size: 0.16, transparent: true, opacity: 0, depthWrite: false });
        const stars = T.add(new THREE.Points(sg, starMat));
        const bg = new THREE.Color(OPTS.day[0]);
        T.scene.background = bg;

        let pal = null, clock = 12, goal = null, auto = false, setting = false, sawDay = false, won = false, mk = -1, night = 0;
        const col = (k) => ({ value: OPTS[k][0], type: 'color', options: OPTS[k] });
        const c = T.code(`// 一天裡幾個時間點的天空顏色（點黃色的顏色換掉）
const 天色 = [
  [ 5, {night}],   // 夜晚
  [ 6, {dawn}],    // 黎明
  [ 9, {day}],     // 白天
  [16, {day}],
  [18, {dusk}],    // 黃昏
  [20, {night}],   // 又是夜晚
]
// 現在幾點 → 找前後兩個時間點，把兩個顏色混起來
天空 = 混色(天色, 時間)
太陽.角度 = (時間 - 6) / 12 * 180   // 6 點日出、18 點日落
史萊姆.發光 = 夜晚有多深 * {glow}`, { night: col('night'), dawn: col('dawn'), day: col('day'), dusk: col('dusk'), glow: { value: 1, min: 0, max: 1.5, step: 0.1 } }, (v) => { pal = v; },
        { title: 'game.js · 日夜（dnUpdate 與顏色表 DNC）', hint: '顏色<b>點一下</b>換下一個；數字左右拖' });

        // 現在在哪兩個時間點之間：回傳 [前一個, 後一個, 混多少]
        const seg = (h) => {
          const n = KEYS.length;
          let i = n - 1;
          for (let k = 0; k < n; k++) if (KEYS[k][0] <= h) i = k;
          const j = (i + 1) % n, h0 = KEYS[i][0];
          let h1 = KEYS[j][0], hh = h;
          if (h1 <= h0) h1 += 24;
          if (hh < h0) hh += 24;
          const k = clamp((hh - h0) / (h1 - h0), 0, 1);
          return [i, j, k * k * (3 - 2 * k)];
        };
        const sky = new THREE.Color(), sunC = new THREE.Color(), tmp = new THREE.Color(), white = new THREE.Color(0xffffff);
        const fmtH = (v) => { const m = Math.round(v * 60) % 1440; return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`; };
        const phase = (h) => (h < 5 || h >= 20 ? '🌙 夜晚' : h < 8 ? '🌅 黎明' : h < 17 ? '☀️ 白天' : '🌇 黃昏');
        const sl = T.slider({ label: '時間', min: 0, max: 24, step: 0.1, value: 12, fmt: fmtH, on: (v) => { if (!setting) { clock = v % 24; goal = null; } } });
        const push = () => { setting = true; sl.set(+clock.toFixed(2)); setting = false; };
        T.toggle({ label: '時間自己跑', value: false, on: (v) => { auto = v; } });
        T.button('☀️ 中午', () => { goal = 12; });
        T.button('🌇 黃昏', () => { goal = 18.6; });
        T.button('🌙 深夜', () => { goal = 23; });
        T.stat('現在', () => phase(clock));
        T.stat('夜晚有多深', () => `${Math.round(night * 100)}%`);
        return {
          update(dt, t) {
            if (goal != null) {
              const d = (((goal - clock) % 24) + 24) % 24, step = Math.min(d, dt * 9);
              clock = (clock + step) % 24;
              if (d - step < 1e-3) { clock = goal % 24; goal = null; }
              push();
            } else if (auto) { clock = (clock + dt * 1.2) % 24; push(); }
            const [i, j, s] = seg(clock), ki = KEYS[i][1], kj = KEYS[j][1];
            sky.setHex(pal[ki]).lerp(tmp.setHex(pal[kj]), s);
            night = lerp(ki === 'night' ? 1 : 0, kj === 'night' ? 1 : 0, s);
            sunC.setHex(SUNC[ki]).lerp(tmp.setHex(SUNC[kj]), s).lerp(sky, 0.35);
            bg.copy(sky);
            if (2 + i !== mk) { mk = 2 + i; c.mark(mk); }
            // 太陽：6 點從右邊升起、12 點在頭頂、18 點從左邊落下；月亮在對面
            const th = ((clock - 6) / 12) * Math.PI, sx = Math.cos(th), sy = Math.sin(th);
            sunB.position.set(sx * 12, sy * 8 - 0.5, -16); sunB.visible = sy > -0.05;
            moonB.position.set(-sx * 12, -sy * 8 - 0.5, -16); moonB.visible = sy < 0.05;
            if (T.sun) {
              if (sy > 0) { T.sun.position.set(sx * 10, sy * 10, 3); T.sun.color.copy(sunC); T.sun.intensity = 2.2 * clamp(sy * 4, 0, 1); }
              else { T.sun.position.set(-sx * 10, Math.max(0.5, -sy * 10), 3); T.sun.color.setHex(0xb8c6ff); T.sun.intensity = 0.35 * night; }
            }
            if (T.hemi) { T.hemi.color.copy(sky).lerp(white, 0.3); T.hemi.intensity = 0.18 + 0.8 * (1 - night); }
            starMat.opacity = night;
            stars.rotation.y = t * 0.01;
            for (const o of SL) {
              const r = o.r;
              if (r.U && r.U.uNight) r.U.uNight.value = night * pal.glow;
              r.sleepy = night * 0.75;
              r.sq = 1 + Math.sin(t * 2 + o.ph) * 0.025;
              o.gl.material.opacity = 0.32 * night * pal.glow;
            }
            // 小任務：黃昏是粉紅色，而且從白天一路到深夜
            if (pal.dusk !== PINK) sawDay = false;
            else {
              if (clock >= 9 && clock <= 16) sawDay = true;
              if (sawDay && night >= 0.95 && pal.glow >= 0.5 && !won) { won = true; T.done(); T.toast('🌙 粉紅色的黃昏過後，史萊姆亮起來了', 2400); }
            }
          },
        };
      },
    },
  ]);
})();
