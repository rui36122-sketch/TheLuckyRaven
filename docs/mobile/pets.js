// 渡鸦宠物乐园 · 手机 PWA 完整模块（100% 同步 PC v3.1.0 宠物蛋/加速孵化/6种多色萌宠/豪华饲料/3款互动小游戏）
(function () {
  const CAT = window.TLR_CATALOG;
  const ENG = window.TLR_ENGINE;
  const Proto = ENG.MobileGameEngine.prototype;

  const HATCH_SECONDS = 3600;
  const INSTANT_COINS = 80000;
  const MAX_EGGS = 12;

  function uid() { return (Date.now().toString(16) + Math.random().toString(16).slice(2, 10)).slice(0, 16); }
  function expNeed(lv) { return 100 + (Math.max(1, lv) - 1) * 90; }
  function stageLbl(lv) { return lv >= 10 ? '✦ 闪耀完全体' : (lv >= 5 ? '★ 元气少年' : '✿ 萌芽幼崽'); }
  function spDef(id) { return (CAT.PET_SPECIES || []).find((x) => x.id === id) || (CAT.PET_SPECIES && CAT.PET_SPECIES[0]) || { id: 'hajimi', col: 0, name: '哈吉咪', quotes: ['喵呜～'] }; }
  function colorName(ci) { return (CAT.PET_COLOR_NAMES && CAT.PET_COLOR_NAMES[ci]) || '经典原色'; }
  function remSec(egg) {
    const st = Date.parse(egg.HatchStartUtc || '') || Date.now();
    const el = Math.max(0, Math.floor((Date.now() - st) / 1000)) + (egg.ReducedSeconds || 0);
    return Math.max(0, HATCH_SECONDS - el);
  }
  function instantCost(rem) { return rem <= 0 ? 0 : Math.max(100, Math.ceil(INSTANT_COINS * Math.min(1, rem / HATCH_SECONDS))); }

  Proto._ensurePets = function () {
    if (!this.data.Pets) this.data.Pets = { ActivePetUid: '', Eggs: [], Pets: [], Feeds: [], TotalMiniGamesPlayed: 0, BestCatchScore: 0 };
    const p = this.data.Pets;
    if (!Array.isArray(p.Eggs)) p.Eggs = [];
    if (!Array.isArray(p.Pets)) p.Pets = [];
    if (!Array.isArray(p.Feeds)) p.Feeds = [];
    const now = Date.now();
    p.Pets.forEach((pet) => {
      if (!pet.Level || pet.Level < 1) pet.Level = 1;
      const last = Date.parse(pet.LastDecayUtc || '') || now;
      const hrs = (now - last) / 3600000;
      if (hrs >= 2) {
        const st = Math.min(18, Math.floor(hrs / 2));
        pet.Hunger = Math.max(15, (pet.Hunger || 80) - st * 4);
        pet.Mood = Math.max(20, (pet.Mood || 80) - st * 3);
        pet.LastDecayUtc = new Date(now).toISOString();
      }
    });
    return p;
  };
  Proto._tryRollPetEgg = function (boxRarity) {
    const p = this._ensurePets();
    if (p.Eggs.length >= MAX_EGGS) return false;
    const prob = boxRarity >= 4 ? 0.038 : 0.025;
    if (Math.random() >= prob) return false;
    const iso = new Date().toISOString();
    p.Eggs.push({ Uid: uid(), ObtainedAtUtc: iso, HatchStartUtc: iso, ReducedSeconds: 0 });
    return true;
  };
  Proto.getReadyEggCount = function () {
    const p = this._ensurePets();
    return p.Eggs.filter((e) => remSec(e) <= 0).length;
  };
  Proto._grantPetExp = function (pet, add) {
    let up = 0;
    pet.Exp = (pet.Exp || 0) + Math.max(0, add);
    while (pet.Exp >= expNeed(pet.Level)) { pet.Exp -= expNeed(pet.Level); pet.Level++; up++; }
    return up;
  };
  Proto.accelerateEgg = function (eggUid, spendCoins) {
    const p = this._ensurePets();
    const egg = p.Eggs.find((e) => e.Uid === eggUid);
    if (!egg) return { ok: false, message: '未找到宠物蛋' };
    const rem = remSec(egg);
    if (rem <= 0) return { ok: true, message: '宠物蛋已就绪，快点击破壳！' };
    const full = instantCost(rem);
    const pay = (!spendCoins || spendCoins >= full) ? full : spendCoins;
    if (this.data.Coins < pay) return { ok: false, message: `仿真币不足（需 ${pay.toLocaleString()} 币）` };
    this.data.Coins -= pay;
    if (pay >= full) egg.ReducedSeconds = (egg.ReducedSeconds || 0) + rem + 10;
    else egg.ReducedSeconds = (egg.ReducedSeconds || 0) + Math.max(1, Math.round(HATCH_SECONDS * (pay / INSTANT_COINS)));
    this.save(); this.emit();
    return { ok: true, message: remSec(egg) <= 0 ? `⚡ 投入 ${pay.toLocaleString()} 币，宠物蛋裂开可破壳啦！` : `⚡ 投入 ${pay.toLocaleString()} 币加速成功！` };
  };
  Proto.hatchEgg = function (eggUid) {
    const p = this._ensurePets();
    const idx = p.Eggs.findIndex((e) => e.Uid === eggUid);
    if (idx < 0) return { ok: false, message: '未找到宠物蛋' };
    const rem = remSec(p.Eggs[idx]);
    if (rem > 0) return { ok: false, message: `还需 ${Math.floor(rem / 60)}分${rem % 60}秒` };
    p.Eggs.splice(idx, 1);
    const sp = CAT.PET_SPECIES[Math.floor(Math.random() * CAT.PET_SPECIES.length)];
    const ci = Math.floor(Math.random() * CAT.PET_COLOR_NAMES.length);
    const pet = {
      Uid: uid(), SpeciesId: sp.id, ColorVariant: ci, Nickname: sp.name,
      Level: 1, Exp: 0, Hunger: 85, Mood: 90, Affinity: 10,
      HatchedAt: new Date().toLocaleString(), LastDecayUtc: new Date().toISOString()
    };
    p.Pets.push(pet);
    if (!p.ActivePetUid) p.ActivePetUid = pet.Uid;
    this.save(); this.emit();
    return { ok: true, pet, message: `🎉 咔嚓破壳！欢迎【${colorName(ci)} · ${sp.name}】！` };
  };
  Proto.buyPetFeed = function (feedId) {
    const p = this._ensurePets();
    const fd = (CAT.PET_FEEDS || []).find((x) => x.id === feedId);
    if (!fd) return { ok: false, message: '未知饲料' };
    if (this.data.Coins < fd.price) return { ok: false, message: `仿真币不足（需 ${fd.price.toLocaleString()} 币）` };
    this.data.Coins -= fd.price;
    let sl = p.Feeds.find((x) => x.FeedId === feedId);
    if (!sl) { sl = { FeedId: feedId, Count: 0 }; p.Feeds.push(sl); }
    sl.Count++;
    this.save(); this.emit();
    return { ok: true, message: `🛍 购入「${fd.name}」×1（库存 ${sl.Count}）` };
  };
  Proto.feedPet = function (petUid, feedId) {
    const p = this._ensurePets();
    const pet = p.Pets.find((x) => x.Uid === petUid) || p.Pets[0];
    if (!pet) return { ok: false, message: '还没有宠物哦' };
    const fd = (CAT.PET_FEEDS || []).find((x) => x.id === feedId);
    const sl = p.Feeds.find((x) => x.FeedId === feedId);
    if (!fd || !sl || sl.Count <= 0) return { ok: false, message: '库存不足，请先购买饲料！' };
    sl.Count--;
    pet.Hunger = Math.min(100, (pet.Hunger || 0) + fd.hunger);
    pet.Mood = Math.min(100, (pet.Mood || 0) + fd.mood);
    pet.Affinity = (pet.Affinity || 0) + fd.affinity;
    const up = this._grantPetExp(pet, fd.exp);
    this.save(); this.emit();
    return { ok: true, up, message: up > 0 ? `✨ 喂食升级！【${pet.Nickname}】升至 Lv.${pet.Level}！` : `🍖 喂食「${fd.name}」成功！经验 +${fd.exp}` };
  };
  Proto.touchPet = function (petUid) {
    const p = this._ensurePets();
    const pet = p.Pets.find((x) => x.Uid === petUid) || p.Pets[0];
    if (!pet) return { ok: false, message: '先孵化一只宠物吧！' };
    const sp = spDef(pet.SpeciesId);
    const quote = sp.quotes[Math.floor(Math.random() * sp.quotes.length)];
    pet.Mood = Math.min(100, (pet.Mood || 0) + 5);
    pet.Affinity = (pet.Affinity || 0) + 2;
    this._grantPetExp(pet, 6);
    this.save(); this.emit();
    return { ok: true, quote, message: `💕 【${pet.Nickname}】开心地蹭了蹭你！` };
  };
  Proto.playPetRps = function (petUid, mv) {
    const p = this._ensurePets();
    const pet = p.Pets.find((x) => x.Uid === petUid) || p.Pets[0];
    if (!pet) return { ok: false, message: '请先拥有宠物' };
    if ((pet.Hunger || 0) < 8) return { ok: false, message: '宠物肚子饿啦（饱食不足8），先喂点零食吧！' };
    pet.Hunger -= 8;
    const pm = Math.floor(Math.random() * 3);
    const out = mv === pm ? 0 : (((mv === 0 && pm === 2) || (mv === 1 && pm === 0) || (mv === 2 && pm === 1)) ? 1 : -1);
    const exp = out === 1 ? 45 : (out === 0 ? 25 : 18);
    pet.Mood = Math.min(100, (pet.Mood || 0) + (out === 1 ? 14 : 6));
    pet.Affinity = (pet.Affinity || 0) + (out === 1 ? 10 : 5);
    p.TotalMiniGamesPlayed = (p.TotalMiniGamesPlayed || 0) + 1;
    const up = this._grantPetExp(pet, exp);
    let bonus = '';
    if (out === 1 && Math.random() < 0.18) { this._createBox(Math.random() < 0.35 ? 2 : 1, '宠物猜拳彩蛋'); bonus = ' + 🎁宠物叼来1个礼盒！'; }
    this.save(); this.emit();
    const ns = ['✌剪刀', '✊石头', '🖐布'];
    return { ok: true, message: `你${ns[mv]} vs 宠物${ns[pm]} → ${out === 1 ? '🎉你赢啦' : (out === 0 ? '🤝平局' : '😜宠物赢')}！经验+${exp}${up > 0 ? ` ★Lv.${pet.Level}` : ''}${bonus}` };
  };
  Proto.playPetShell = function (petUid, cup) {
    const p = this._ensurePets();
    const pet = p.Pets.find((x) => x.Uid === petUid) || p.Pets[0];
    if (!pet) return { ok: false, message: '请先拥有宠物' };
    if ((pet.Hunger || 0) < 10) return { ok: false, message: '饱食度不足 10，先喂食吧！' };
    pet.Hunger -= 10;
    const prize = Math.floor(Math.random() * 3);
    const won = cup === prize;
    const exp = won ? 75 : 22;
    pet.Mood = Math.min(100, (pet.Mood || 0) + (won ? 20 : 6));
    pet.Affinity = (pet.Affinity || 0) + (won ? 16 : 6);
    p.TotalMiniGamesPlayed = (p.TotalMiniGamesPlayed || 0) + 1;
    const up = this._grantPetExp(pet, exp);
    let bonus = '';
    if (won && Math.random() < 0.22) { this._createBox(2, '宠物藏零食寻宝彩蛋'); bonus = ' + 🎁翻出1个蓝礼盒！'; }
    this.save(); this.emit();
    return { ok: true, message: won ? `🎯 猜中 ${prize + 1} 号杯！经验+${exp}${up > 0 ? ` ★Lv.${pet.Level}` : ''}${bonus}` : `😅 零食在 ${prize + 1} 号杯！经验+${exp}` };
  };
  Proto.submitPetCatch = function (petUid, score) {
    const p = this._ensurePets();
    const pet = p.Pets.find((x) => x.Uid === petUid) || p.Pets[0];
    if (!pet) return { ok: false, message: '请先拥有宠物' };
    if ((pet.Hunger || 0) < 12) return { ok: false, message: '饱食度不足 12，先喂食吧！' };
    pet.Hunger -= 12;
    score = Math.max(0, Math.min(40, score || 0));
    const exp = 20 + score * 12;
    pet.Mood = Math.min(100, (pet.Mood || 0) + Math.min(35, 10 + score * 2));
    pet.Affinity = (pet.Affinity || 0) + 6 + score * 2;
    p.TotalMiniGamesPlayed = (p.TotalMiniGamesPlayed || 0) + 1;
    if (score > (p.BestCatchScore || 0)) p.BestCatchScore = score;
    const up = this._grantPetExp(pet, exp);
    let bonus = '';
    if (score >= 10 && Math.random() < 0.30) { this._createBox(score >= 16 ? 3 : 2, '宠物反应挑战彩蛋'); bonus = ' + 🎁高分赠礼盒！'; }
    this.save(); this.emit();
    return { ok: true, message: `⭐ 拍拍乐得分 ${score}！经验+${exp}${up > 0 ? ` ★Lv.${pet.Level}` : ''}${bonus}` };
  };

  // ==================== 手机端宠物乐园 UI ====================
  const pui = { sub: 'games', game: 'rps', bubble: '主人来陪我玩啦～记得买点豪华饲料喂我哦！', msg: '', catchOn: false, catchSec: 10, catchScore: 0, catchCell: -1, timer: null };

  function petSpriteHtml(speciesId, colorIdx, size, level) {
    const sp = spDef(speciesId);
    const x = -(sp.col || 0) * size;
    const y = -(colorIdx || 0) * size;
    const crown = level >= 10 ? '<span style="position:absolute;top:-6px;left:50%;transform:translateX(-50%);font-size:14px;">👑</span>' : (level >= 5 ? '<span style="position:absolute;top:-4px;right:-2px;font-size:12px;">⭐</span>' : '');
    return `<span style="position:relative;display:inline-block;width:${size}px;height:${size}px;background:url('./assets/pets_sheet.png') no-repeat ${x}px ${y}px;background-size:${6 * size}px ${6 * size}px;image-rendering:pixelated;">${crown}</span>`;
  }

  function stopCatchTimer() {
    if (pui.timer) { clearInterval(pui.timer); pui.timer = null; }
    pui.catchOn = false; pui.catchCell = -1;
  }

  function renderPetsTab(main, engine, h) {
    const p = engine._ensurePets();
    const active = p.Pets.find((x) => x.Uid === p.ActivePetUid) || p.Pets[0] || null;
    const feedMap = {};
    p.Feeds.forEach((f) => { feedMap[f.FeedId] = f.Count; });

    const heroHtml = active ? `
      <div class="card" style="background:linear-gradient(135deg,#FFF9EB,#FFF1D6);border:2px solid #E4A238;">
        <div style="display:flex;gap:12px;align-items:center;">
          <div id="btnPetTouch" style="cursor:pointer;padding:6px;border-radius:14px;background:#FFF4DC;border:1.8px solid #E4A238;">
            ${petSpriteHtml(active.SpeciesId, active.ColorVariant, 74, active.Level)}
          </div>
          <div style="flex:1;min-width:0;">
            <div style="font-size:14px;font-weight:900;">🐾 ${h.esc(active.Nickname)} <span style="font-size:11px;color:#A85416;">[${colorName(active.ColorVariant)} · Lv.${active.Level}]</span></div>
            <div style="font-size:11px;color:var(--ink-sub);margin-top:2px;">${stageLbl(active.Level)} · 经验 ${active.Exp}/${expNeed(active.Level)}</div>
            <div style="font-size:11px;font-weight:800;margin-top:4px;">🍖 饱食 ${active.Hunger}/100 · 😊 心情 ${active.Mood}/100 · 💕 亲密 ${active.Affinity}</div>
          </div>
        </div>
        <div style="margin-top:8px;padding:7px 9px;border-radius:10px;background:rgba(255,255,255,0.75);font-size:11.5px;color:#8A4A18;font-weight:700;">💬 「${h.esc(pui.bubble)}」</div>
        ${pui.msg ? `<div style="margin-top:5px;font-size:11.5px;font-weight:800;color:var(--leaf-dark);">${h.esc(pui.msg)}</div>` : ''}
        ${p.Pets.length > 1 ? `<div style="display:flex;gap:5px;flex-wrap:wrap;margin-top:8px;">
          ${p.Pets.map((pi) => `<button class="btn btn-xs ${pi.Uid === active.Uid ? 'btn-gold' : 'btn-muted'} pet-pick" data-u="${pi.Uid}">${h.esc(pi.Nickname)} Lv.${pi.Level}</button>`).join('')}
        </div>` : ''}
      </div>` : `
      <div class="card" style="background:#FFF8E8;border:2px solid #E4A238;text-align:center;">
        <div style="font-size:14.5px;font-weight:900;">🥚 渡鸦宠物乐园 · 还没有萌宠哦！</div>
        <div style="font-size:12px;color:var(--ink-sub);margin-top:6px;line-height:1.5;">开礼盒有小概率掉神秘宠物蛋（当前 ${p.Eggs.length} 颗）！1 小时孵化，80,000 币直接破壳！</div>
      </div>`;

    const subBar = `
      <div class="subtabs">
        <button class="subtab${pui.sub === 'games' ? ' active' : ''}" data-psub="games">🎮 小游戏</button>
        <button class="subtab${pui.sub === 'eggs' ? ' active' : ''}" data-psub="eggs">🥚 孵化室(${p.Eggs.length})</button>
        <button class="subtab${pui.sub === 'shop' ? ' active' : ''}" data-psub="shop">🍖 饲料商店</button>
      </div>`;

    let body = '';
    if (pui.sub === 'games') {
      body = `
        <div class="card">
          <div style="display:flex;gap:6px;margin-bottom:10px;">
            <button class="btn btn-xs ${pui.game === 'rps' ? 'btn-coral' : 'btn-muted'} p-gm" data-g="rps" style="flex:1;">✌ 猜拳</button>
            <button class="btn btn-xs ${pui.game === 'shell' ? 'btn-coral' : 'btn-muted'} p-gm" data-g="shell" style="flex:1;">🥤 藏零食</button>
            <button class="btn btn-xs ${pui.game === 'catch' ? 'btn-coral' : 'btn-muted'} p-gm" data-g="catch" style="flex:1;">⭐ 拍拍乐</button>
          </div>
          ${!active ? '<div style="font-size:12px;color:var(--ink-sub);text-align:center;padding:18px;">先在孵化室孵出一只萌宠再来玩吧！</div>'
          : pui.game === 'rps' ? `
            <div style="font-size:12px;color:var(--ink-sub);margin-bottom:8px;">耗 8 饱食 · 胜出经验 +45，18% 几率让宠物叼来幸运礼盒！</div>
            <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:8px;">
              <button class="btn btn-gold p-rps" data-m="0">✌ 剪刀</button>
              <button class="btn btn-gold p-rps" data-m="1">✊ 石头</button>
              <button class="btn btn-gold p-rps" data-m="2">🖐 布</button>
            </div>`
          : pui.game === 'shell' ? `
            <div style="font-size:12px;color:var(--ink-sub);margin-bottom:8px;">耗 10 饱食 · 猜中藏零食的杯子得经验 +75，22% 几率翻出蓝礼盒！</div>
            <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:8px;">
              <button class="btn btn-leaf p-shell" data-c="0">🥤 1号杯</button>
              <button class="btn btn-leaf p-shell" data-c="1">🥤 2号杯</button>
              <button class="btn btn-leaf p-shell" data-c="2">🥤 3号杯</button>
            </div>`
          : `
            <div style="font-size:12px;color:var(--ink-sub);margin-bottom:8px;">耗 12 饱食 · 10 秒内狂点亮起的 ⭐ 星星（最高分：${p.BestCatchScore || 0}）！</div>
            ${!pui.catchOn ? '<button class="btn btn-leaf" style="width:100%;" id="btnPCatchGo">▶ 开始 10 秒反应挑战！</button>' : `
              <div style="font-size:13px;font-weight:900;color:#C83A2E;margin-bottom:8px;text-align:center;">⏱ 剩余 ${pui.catchSec} 秒 · ⭐ 得分 ${pui.catchScore}</div>
              <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:8px;">
                ${Array.from({ length: 9 }, (_, i) => `<button class="btn ${pui.catchCell === i ? 'btn-gold' : 'btn-muted'} p-ccell" data-i="${i}" style="height:48px;font-size:16px;">${pui.catchCell === i ? '⭐' : '·'}</button>`).join('')}
              </div>`}`}
        </div>`;
    } else if (pui.sub === 'eggs') {
      body = `
        <div class="card">
          <div style="font-size:12.5px;font-weight:900;margin-bottom:6px;">🥚 神秘宠物蛋（1小时自然孵化 · 80,000币直接破壳）</div>
          ${p.Eggs.length === 0 ? '<div style="font-size:12px;color:var(--ink-sub);padding:12px 0;">暂无宠物蛋，快去开礼盒获取吧！</div>'
          : p.Eggs.map((egg, i) => {
            const rem = remSec(egg), ready = rem <= 0, full = instantCost(rem);
            return `<div style="padding:10px;border-radius:12px;background:${ready ? '#ECFBF0' : 'var(--bg)'};border:1.5px solid ${ready ? 'var(--leaf-dark)' : 'var(--border)'};margin-bottom:8px;">
              <div style="display:flex;justify-content:space-between;align-items:center;">
                <span style="font-size:13px;font-weight:900;">🥚 宠物蛋 #${i + 1}</span>
                <span style="font-size:11.5px;font-weight:800;color:${ready ? 'var(--leaf-dark)' : 'var(--ink-sub)'};">${ready ? '✨ 已就绪！' : `⏳ ${Math.floor(rem / 60)}分${rem % 60}秒`}</span>
              </div>
              <div style="display:flex;gap:6px;margin-top:8px;">
                ${ready ? `<button class="btn btn-sm btn-leaf p-hatch" data-u="${egg.Uid}" style="width:100%;">🎉 立即破壳孵化！</button>`
                : `<button class="btn btn-xs btn-gold p-boost" data-u="${egg.Uid}" data-c="10000" style="flex:1;">⚡1万币加速</button>
                   <button class="btn btn-xs btn-coral p-boost" data-u="${egg.Uid}" data-c="0" style="flex:1.2;">💥${full.toLocaleString()}币破壳</button>`}
              </div>
            </div>`;
          }).join('')}
        </div>`;
    } else {
      body = `
        <div class="card">
          <div style="font-size:13px;font-weight:900;margin-bottom:8px;">🍖 渡鸦豪华宠物饲料商店</div>
          ${(CAT.PET_FEEDS || []).map((fd) => {
            const cnt = feedMap[fd.id] || 0;
            return `<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;padding:9px;border-radius:11px;background:var(--bg);border:1.5px solid var(--border);margin-bottom:7px;">
              <div style="flex:1;min-width:0;">
                <div style="font-size:12.5px;font-weight:900;">${h.esc(fd.name)} <span style="color:#A85416;">(库存 ${cnt})</span></div>
                <div style="font-size:10.8px;color:var(--ink-sub);margin-top:2px;">${h.esc(fd.desc)}</div>
              </div>
              <div style="display:flex;flex-direction:column;gap:4px;">
                <button class="btn btn-xs btn-gold p-buyf" data-f="${fd.id}">买 ${fd.price.toLocaleString()}币</button>
                <button class="btn btn-xs ${active && cnt > 0 ? 'btn-leaf' : 'btn-muted'} p-usef" data-f="${fd.id}" ${active && cnt > 0 ? '' : 'disabled'}>🍖 喂食</button>
              </div>
            </div>`;
          }).join('')}
        </div>`;
    }

    main.innerHTML = heroHtml + subBar + body;

    const bt = document.getElementById('btnPetTouch');
    if (bt && active) bt.onclick = () => { const r = engine.touchPet(active.Uid); if (r.ok) { pui.bubble = r.quote; pui.msg = r.message; } h.showToast(r.message); h.render(); };
    main.querySelectorAll('.pet-pick').forEach((el) => { el.onclick = () => { p.ActivePetUid = el.dataset.u; engine.save(); h.render(); }; });
    main.querySelectorAll('[data-psub]').forEach((el) => { el.onclick = () => { stopCatchTimer(); pui.sub = el.dataset.psub; h.render(); }; });
    main.querySelectorAll('.p-gm').forEach((el) => { el.onclick = () => { stopCatchTimer(); pui.game = el.dataset.g; h.render(); }; });
    main.querySelectorAll('.p-rps').forEach((el) => { el.onclick = () => { const r = engine.playPetRps(active.Uid, Number(el.dataset.m)); pui.msg = r.message; h.showToast(r.message); h.render(); }; });
    main.querySelectorAll('.p-shell').forEach((el) => { el.onclick = () => { const r = engine.playPetShell(active.Uid, Number(el.dataset.c)); pui.msg = r.message; h.showToast(r.message); h.render(); }; });
    main.querySelectorAll('.p-boost').forEach((el) => { el.onclick = () => { const r = engine.accelerateEgg(el.dataset.u, Number(el.dataset.c)); h.showToast(r.message); h.render(); }; });
    main.querySelectorAll('.p-hatch').forEach((el) => { el.onclick = () => { const r = engine.hatchEgg(el.dataset.u); h.showToast(r.message); if (r.ok) pui.sub = 'games'; h.render(); }; });
    main.querySelectorAll('.p-buyf').forEach((el) => { el.onclick = () => { const r = engine.buyPetFeed(el.dataset.f); h.showToast(r.message); h.render(); }; });
    main.querySelectorAll('.p-usef').forEach((el) => { el.onclick = () => { const r = engine.feedPet(active.Uid, el.dataset.f); pui.msg = r.message; h.showToast(r.message); h.render(); }; });
    const cg = document.getElementById('btnPCatchGo');
    if (cg && active) {
      cg.onclick = () => {
        stopCatchTimer();
        pui.catchOn = true; pui.catchSec = 10; pui.catchScore = 0; pui.catchCell = Math.floor(Math.random() * 9);
        pui.timer = setInterval(() => {
          pui.catchSec--;
          pui.catchCell = Math.floor(Math.random() * 9);
          if (pui.catchSec <= 0) {
            stopCatchTimer();
            const r = engine.submitPetCatch(active.Uid, pui.catchScore);
            pui.msg = r.message; h.showToast(r.message);
          }
          h.render();
        }, 1000);
        h.render();
      };
    }
    main.querySelectorAll('.p-ccell').forEach((el) => {
      el.onclick = () => {
        if (pui.catchOn && Number(el.dataset.i) === pui.catchCell) {
          pui.catchScore++;
          pui.catchCell = Math.floor(Math.random() * 9);
          h.render();
        }
      };
    });
  }

  window.TLR_PETS_UI = { renderPetsTab };
})();
