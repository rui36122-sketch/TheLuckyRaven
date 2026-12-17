// v3.2.0 渡鸦宠物乐园（手机 PWA 版 · 与 PC 端 v3.2.0 100% 同步：10宠上限/9宠6色/五阶酷炫进化/双分支皮包王&无皮包者/宠物打工带货/仿真战力/超级德鲁伊）
window.TLR_PETS = (function () {
  const CAT = window.TLR_CATALOG;
  const HATCH_TOTAL_SEC = 3600;
  const INSTANT_HATCH_COINS = 80000;
  const MAX_EGGS = 12;
  const MAX_ADOPTED = CAT.PET_MAX_ADOPTED || 10;
  const EVO_REQ_LEVELS = CAT.PET_EVO_REQ_LEVELS || [1, 3, 6, 10, 15];
  const EVO_COSTS = CAT.PET_EVO_COSTS || [0, 15000, 45000, 100000, 250000];
  const GEAR_EVO_DEVOUR = [0, 25000, 100000, 250000, 500000];
  function getGearDevouredValue(pet) {
    if (!pet) return 0;
    return Math.max(0, pet.DarkFeedScore | 0) + Math.max(0, pet.LightFeedScore | 0);
  }
  const STAGE_NAMES = CAT.PET_STAGE_NAMES || ['幼年体', '成长体', '完全体', '究极进化体', '终极进化体'];
  const SHEET_COLS = CAT.PET_SHEET_COLS || 6;
  const SHEET_ROWS = CAT.PET_SHEET_ROWS || 46;

  function uid() {
    return (Date.now().toString(36) + Math.random().toString(36).slice(2, 10)).replace(/[^a-z0-9]/gi, '');
  }

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  function getSpecies(id) {
    return (CAT.PET_SPECIES || []).find((s) => s.id === id) || (CAT.PET_SPECIES && CAT.PET_SPECIES[0]) || {
      id: 'hajimi', idx: 0, name: '哈吉咪', stageNames: ['哈吉咪'], quotes: ['喵呜～'], aura: '#FF86B8'
    };
  }

  function getFeed(id) {
    return (CAT.PET_FEEDS || []).find((f) => f.id === id) || null;
  }

  function getColorName(ci) {
    const arr = CAT.PET_COLOR_NAMES || ['经典原色'];
    return arr[(ci >= 0 && ci < arr.length) ? ci : 0];
  }

  function expToNext(lv) {
    return 100 + Math.max(0, (lv || 1) - 1) * 90;
  }

  function stageLabel(stage) {
    const st = Math.max(0, Math.min(4, stage | 0));
    return ['✿ 幼年体', '★ 成长体', '✦ 完全体', '🔥 究极进化体', '👑 终极进化体'][st];
  }

  function getPetDisplayName(pet) {
    if (!pet) return '神秘宠物';
    const sp = getSpecies(pet.SpeciesId);
    const st = Math.max(0, Math.min(4, pet.EvolutionStage | 0));
    if (st === 4 && sp.hasDualBranch) {
      return (pet.UltimateBranch === 2) ? (sp.lightName || '无皮包者') : (sp.darkName || '皮包王');
    }
    if (sp.stageNames && sp.stageNames[st]) return sp.stageNames[st];
    return sp.name;
  }

  function hasSuperDruid(engine) {
    return ((engine && engine.data && engine.data.Achievements) || []).some((a) => a.Id === 'ach_super_druid');
  }

  function calcSinglePetPower(pet, druidActive) {
    if (!pet) return 0;
    const lv = Math.max(1, pet.Level | 0);
    const st = Math.max(0, Math.min(4, pet.EvolutionStage | 0));
    let base = 500 + lv * 120;
    if (pet.SpeciesId === 'gear_beast') {
      base = 1500 + lv * 350;
      if (st === 1) base = 6000 + lv * 1000;
      else if (st === 2) base = 18000 + lv * 2200;
      else if (st === 3) base = 48000 + lv * 4500;
      else if (st >= 4) base = 110000 + lv * 8500;
    } else {
      if (st === 1) base = 2000 + lv * 350;
      else if (st === 2) base = 6000 + lv * 800;
      else if (st === 3) base = 18000 + lv * 1800;
      else if (st >= 4) base = 45000 + lv * 3500;
    }
    return druidActive ? Math.round(base * 1.20) : base;
  }

  function ensurePets(engine) {
    if (!engine.data.Pets || typeof engine.data.Pets !== 'object') {
      engine.data.Pets = { ActivePetUid: '', Eggs: [], Pets: [], Feeds: [], TotalMiniGamesPlayed: 0, BestCatchScore: 0 };
    }
    const pd = engine.data.Pets;
    if (!Array.isArray(pd.Eggs)) pd.Eggs = [];
    if (!Array.isArray(pd.Pets)) pd.Pets = [];
    if (!Array.isArray(pd.Feeds)) pd.Feeds = [];
    const now = Date.now();
    pd.Pets.forEach((p) => {
      if (!p.Level || p.Level < 1) p.Level = 1;
      if (typeof p.EvolutionStage !== 'number') p.EvolutionStage = 0;
      p.EvolutionStage = Math.max(0, Math.min(4, p.EvolutionStage | 0));
      if (typeof p.UltimateBranch !== 'number') p.UltimateBranch = 0;
      if (!p.Nickname) p.Nickname = getPetDisplayName(p);
      const last = p.LastDecayUtc ? Date.parse(p.LastDecayUtc) : 0;
      if (!last || isNaN(last)) {
        p.LastDecayUtc = new Date(now).toISOString();
      } else {
        const hrs = (now - last) / 3600000;
        if (hrs >= 2) {
          const steps = Math.min(18, Math.floor(hrs / 2));
          p.Hunger = Math.max(15, (p.Hunger | 0) - steps * 4);
          p.Mood = Math.max(20, (p.Mood | 0) - steps * 3);
          p.LastDecayUtc = new Date(now).toISOString();
        }
      }
    });
    return pd;
  }

  function countSuperDruidReadySpecies(engine) {
    const pd = ensurePets(engine);
    const set = {};
    pd.Pets.forEach((p) => {
      if (p && (p.EvolutionStage | 0) >= 3 && p.SpeciesId) set[p.SpeciesId] = true;
    });
    return (CAT.PET_SPECIES || []).filter((s) => !s.isChromaticRare && !!set[s.id]).length;
  }

  function checkSuperDruidCondition(engine) {
    const regs = (CAT.PET_SPECIES || []).filter((s) => !s.isChromaticRare);
    return regs.length > 0 && countSuperDruidReadySpecies(engine) >= regs.length;
  }

  function getTotalPetsPower(engine) {
    const pd = ensurePets(engine);
    const druid = hasSuperDruid(engine);
    return pd.Pets.reduce((acc, p) => acc + calcSinglePetPower(p, druid), 0);
  }

  function rollWorkRarityByStage(stage) {
    const r = Math.random() * 100;
    if (stage <= 0) return r < 55 ? 0 : (r < 87 ? 1 : (r < 98 ? 2 : 3));
    if (stage === 1) return r < 42 ? 1 : (r < 78 ? 2 : (r < 95 ? 3 : 4));
    if (stage === 2) return r < 35 ? 2 : (r < 70 ? 3 : (r < 93 ? 4 : 5));
    if (stage === 3) return r < 28 ? 3 : (r < 66 ? 4 : (r < 92 ? 5 : 6));
    return r < 35 ? 4 : (r < 77 ? 5 : (r < 96 ? 6 : 7));
  }

  function tryRollPetWorkFind(engine, baseChance) {
    const pd = ensurePets(engine);
    if (!pd.Pets.length) return null;
    let chance = (baseChance || 0.012) + Math.max(0, pd.Pets.length - 1) * 0.0008;
    if (hasSuperDruid(engine)) chance *= 1.5;
    if (Math.random() >= chance) return null;

    let totalW = 0;
    pd.Pets.forEach((p) => { totalW += 1 + (p.EvolutionStage | 0) * 1.5; });
    let pick = Math.random() * totalW;
    let chosen = pd.Pets[0];
    for (let i = 0; i < pd.Pets.length; i++) {
      pick -= (1 + (pd.Pets[i].EvolutionStage | 0) * 1.5);
      if (pick <= 0) { chosen = pd.Pets[i]; break; }
    }

    const tier = rollWorkRarityByStage(chosen.EvolutionStage | 0);
    const pool = (CAT.ITEMS_BY_RARITY[tier] || []).filter((it) => !it.excludeDrops && !it.casinoExclusive);
    const list = pool.length ? pool : (CAT.ITEMS_BY_RARITY[tier] || []);
    if (!list.length) return null;
    const item = list[Math.floor(Math.random() * list.length)];
    const isNew = engine._addNormalItem(item.id);
    return { petName: getPetDisplayName(chosen), petStage: chosen.EvolutionStage | 0, item, isNew };
  }

  function eggRemainingSec(egg) {
    const start = egg.HatchStartUtc ? Date.parse(egg.HatchStartUtc) : Date.now();
    const elapsed = Math.max(0, Math.floor((Date.now() - (isNaN(start) ? Date.now() : start)) / 1000)) + Math.max(0, egg.ReducedSeconds | 0);
    return Math.max(0, HATCH_TOTAL_SEC - elapsed);
  }

  function instantCost(remSec) {
    if (remSec <= 0) return 0;
    return Math.max(100, Math.ceil(INSTANT_HATCH_COINS * Math.min(1, remSec / HATCH_TOTAL_SEC)));
  }

  function grantExp(pet, add, engine) {
    let up = 0;
    let actual = Math.max(0, add | 0);
    if (engine && window.TLR_MIDNIGHT && window.TLR_MIDNIGHT.hasMidnightLordSet && window.TLR_MIDNIGHT.hasMidnightLordSet(engine)) {
      actual = Math.round(actual * 1.5);
    }
    pet.Exp = (pet.Exp | 0) + actual;
    while (pet.Exp >= expToNext(pet.Level)) {
      pet.Exp -= expToNext(pet.Level);
      pet.Level++;
      up++;
    }
    return up;
  }

  function petSpriteHtml(speciesId, colorVariant, size, stage, branch) {
    const sp = getSpecies(speciesId);
    const st = Math.max(0, Math.min(4, stage | 0));
    const br = branch | 0;
    let col = Math.max(0, Math.min(SHEET_COLS - 1, colorVariant | 0));
    let row = (sp.idx | 0) * 5 + st;
    if (st === 4 && sp.hasDualBranch) {
      row = SHEET_ROWS - 1;
      if (sp.id === 'gear_beast') col = (br === 2) ? 3 : 2;
      else col = (br === 2) ? 1 : 0;
    }
    const bgW = SHEET_COLS * size;
    const bgH = SHEET_ROWS * size;
    const aura = (st === 4 && sp.hasDualBranch)
      ? (br === 2 ? '#84E0FF' : (sp.id === 'gear_beast' ? '#F83452' : '#AC3EFF'))
      : (sp.aura || '#FFB84C');
    const fxStyle = st >= 4
      ? `filter:drop-shadow(0 0 8px ${aura}) drop-shadow(0 0 14px rgba(255,220,96,.85));`
      : (st === 3 ? `filter:drop-shadow(0 0 6px ${aura});` : '');
    return `<span style="display:inline-block;width:${size}px;height:${size}px;background-image:url('./assets/pets_sheet.png');background-size:${bgW}px ${bgH}px;background-position:-${col * size}px -${row * size}px;image-rendering:pixelated;${fxStyle}"></span>`;
  }

  function eggSpriteHtml(size, isChromatic) {
    const bgW = 14 * size;
    const idx = isChromatic ? 13 : 12;
    return `<span style="display:inline-block;width:${size}px;height:${size}px;background-image:url('./assets/ui_sheet.png');background-size:${bgW}px ${size}px;background-position:-${idx * size}px 0;image-rendering:pixelated;"></span>`;
  }

  // 运行时 UI 状态
  const state = {
    subTab: 0, // 0=小游戏, 1=孵化室, 2=豪华饲料
    gameMode: 0, // 0=猜拳, 1=藏零食, 2=10秒拍拍乐
    speech: '主人来陪我玩啦～进化到究极/终极形态会有超帅粒子焰云光带哦！',
    status: '点击小宠物抚摸互动，或选择下方趣味小游戏陪它升级进化吧！',
    catchRunning: false,
    catchTimeLeft: 10.0,
    catchScore: 0,
    catchActiveCell: -1,
    catchTimer: null,
    catchCellTimer: null
  };

  function getActivePet(engine) {
    const pd = ensurePets(engine);
    let active = pd.Pets.find((p) => p.Uid === pd.ActivePetUid) || pd.Pets[0] || null;
    if (active && pd.ActivePetUid !== active.Uid) pd.ActivePetUid = active.Uid;
    return active;
  }

  function stopCatchGame() {
    state.catchRunning = false;
    state.catchActiveCell = -1;
    if (state.catchTimer) { clearInterval(state.catchTimer); state.catchTimer = null; }
    if (state.catchCellTimer) { clearInterval(state.catchCellTimer); state.catchCellTimer = null; }
  }

  function renderPetsTab(ctx) {
    const { engine, audio, root, showToast, openModal, closeModal, render } = ctx;
    const pd = ensurePets(engine);
    const active = getActivePet(engine);
    const druidActive = hasSuperDruid(engine);
    const druidReady = countSuperDruidReadySpecies(engine);
    const druidTotal = (CAT.PET_SPECIES || []).length;
    const totalPetPower = getTotalPetsPower(engine);

    const feedMap = {};
    pd.Feeds.forEach((f) => { feedMap[f.FeedId] = f.Count | 0; });

    let heroHtml = '';
    if (active) {
      const sp = getSpecies(active.SpeciesId);
      const dispName = getPetDisplayName(active);
      const st = active.EvolutionStage | 0;
      const needExp = expToNext(active.Level);
      const petPow = calcSinglePetPower(active, druidActive);
      const isUlt = st >= 4;
      const isMega = st >= 3;
      const stageBg = isUlt
        ? (active.UltimateBranch === 2
          ? 'background:linear-gradient(135deg,#F0FAFF,#D8F1FF);border:2px solid #68C6FF;box-shadow:0 0 18px rgba(104,198,255,.55);'
          : 'background:linear-gradient(135deg,#231A38,#3B2358);border:2px solid #F6C648;box-shadow:0 0 18px rgba(172,72,255,.55);')
        : (isMega
          ? 'background:linear-gradient(135deg,#2E2346,#46306B);border:2px solid #B676FF;box-shadow:0 0 14px rgba(182,118,255,.45);'
          : 'background:#FFF2D6;border:2px solid #EAA844;');

      let evoBtnHtml = '';
      if (st < 4) {
        const reqLv = EVO_REQ_LEVELS[st + 1] || 99;
        const cost = EVO_COSTS[st + 1] || 0;
        const canEvo = active.Level >= reqLv && engine.data.Coins >= cost;
        const nextShort = (STAGE_NAMES[st + 1] || '').replace('进化体', '');
        evoBtnHtml = `<button class="btn btn-xs" id="btnPetEvolve" style="${canEvo ? 'background:linear-gradient(90deg,#8E42E8,#C852D8);color:#fff;border-color:#6C22B8;' : 'background:#E4DDD2;color:#786E62;border-color:#C8BFA8;'}">${active.Level >= reqLv ? `⚡ 进化→${nextShort} (${cost.toLocaleString()}币)` : `🔒 Lv.${reqLv}可进化`}</button>`;
      } else {
        evoBtnHtml = `<span style="font-size:11px;font-weight:900;color:#B86B10;background:#FFF0BE;padding:4px 8px;border-radius:8px;border:1px solid #E4A832;">👑 终极形态满阶</span>`;
      }

      heroHtml = `
        <div class="card" style="background:linear-gradient(135deg,#FFF9EB,#FDEEC9);border:2px solid #E8A844;">
          <div style="display:flex;justify-content:space-between;align-items:center;font-size:11px;font-weight:800;color:#2E7D4E;margin-bottom:8px;flex-wrap:wrap;gap:6px;">
            <span>⚔ 全宠战力 +${totalPetPower.toLocaleString()}${druidActive ? ' (德鲁伊+20%)' : ''}</span>
            <span>🌿 超级德鲁伊 ${druidReady}/${druidTotal} · 🏠 ${pd.Pets.length}/${MAX_ADOPTED}只</span>
          </div>
          <div style="display:flex;gap:12px;align-items:center;">
            <div id="petTouchAvatar" style="width:90px;height:90px;border-radius:16px;${stageBg}display:flex;align-items:center;justify-content:center;cursor:pointer;flex-shrink:0;">
              ${petSpriteHtml(active.SpeciesId, active.ColorVariant, 74, st, active.UltimateBranch)}
            </div>
            <div style="flex:1;min-width:0;">
              <div style="font-size:15px;font-weight:900;color:#4E2C12;">🐾 ${esc(dispName)} <span style="font-size:11px;color:#A65A1A;">[${esc(getColorName(active.ColorVariant))}]</span></div>
              <div style="font-size:11.5px;font-weight:800;color:#7C38B8;margin-top:2px;">Lv.${active.Level} · ${stageLabel(st)} · 战力 +${petPow.toLocaleString()}</div>
              <div style="font-size:11.5px;color:#9A4E16;margin:4px 0;background:#FFF4DC;padding:4px 8px;border-radius:8px;">💬 「${esc(state.speech)}」</div>
              <div style="font-size:11px;color:#5B432E;">🍖 饱食 ${active.Hunger}/100 · 😊 心情 ${active.Mood}/100 · 💕 亲密 ${active.Affinity} · ⭐ ${active.Exp}/${needExp}</div>
            </div>
          </div>
          <div style="display:flex;gap:6px;margin-top:10px;flex-wrap:wrap;align-items:center;">
            <button class="btn btn-gold btn-xs" id="btnPetTouch">👋 摸摸</button>
            ${evoBtnHtml}
            <button class="btn btn-xs" id="btnPetRelease" style="background:#FCEAE8;color:#B2322E;border-color:#DF9692;">🍃 放生</button>
          </div>
          ${pd.Pets.length > 1 ? `
            <div style="display:flex;gap:5px;flex-wrap:wrap;margin-top:8px;">
              ${pd.Pets.map((p) => {
                const dn = getPetDisplayName(p);
                const icon = (p.EvolutionStage | 0) >= 4 ? '👑' : ((p.EvolutionStage | 0) === 3 ? '🔥' : ((p.EvolutionStage | 0) === 2 ? '✦' : ''));
                return `<button class="btn btn-xs pet-switch-btn" data-uid="${p.Uid}" style="${p.Uid === active.Uid ? 'background:#FFE4A0;border-color:#D89020;color:#6E3808;' : ''}">${icon}${esc(dn.slice(0, 5))}</button>`;
              }).join('')}
            </div>` : ''}
          <div style="font-size:11.5px;color:#6A523B;margin-top:8px;">${esc(state.status)}</div>
        </div>
      `;
    } else {
      heroHtml = `
        <div class="card" style="background:linear-gradient(135deg,#FFF9EB,#FDEEC9);border:2px solid #E8A844;text-align:center;">
          <div style="margin-bottom:6px;">${eggSpriteHtml(64)}</div>
          <div style="font-size:16px;font-weight:900;color:#5B3212;">🥚 渡鸦宠物乐园 · 还没有萌宠哦！</div>
          <div style="font-size:12px;color:#7B5B3E;margin:6px 0 10px;">开礼盒掉宠物蛋（1h自然孵化 / 80,000币直破），最多收养 ${MAX_ADOPTED} 只！<br/>9种多色神宠（含黑洞狼/太阳鸟/小树人），五阶酷炫进化、打工带货、高额战力！</div>
          <button class="btn btn-coral btn-sm" id="btnGoHatch">🥚 前往孵化室 (${pd.Eggs.length} 颗蛋)</button>
        </div>
      `;
    }

    let bodyHtml = '';
    if (state.subTab === 0) {
      if (!active) {
        bodyHtml = `<div class="card" style="text-align:center;color:var(--ink-sub);padding:24px;">先在「孵化室」破壳一只可爱宠物，就能解锁 3 款互动小游戏啦！</div>`;
      } else {
        let mgHtml = '';
        if (state.gameMode === 0) {
          mgHtml = `
            <div style="font-size:13px;font-weight:800;margin-bottom:4px;">✌ 猜拳大作战（耗 8 饱食 · 胜得 +45 经验 & 18% 掉礼盒）</div>
            <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin-top:10px;">
              <button class="btn btn-gold pet-rps-btn" data-m="0">✌ 剪刀</button>
              <button class="btn btn-gold pet-rps-btn" data-m="1">✊ 石头</button>
              <button class="btn btn-gold pet-rps-btn" data-m="2">🖐 布</button>
            </div>
          `;
        } else if (state.gameMode === 1) {
          mgHtml = `
            <div style="font-size:13px;font-weight:800;margin-bottom:4px;">🥤 藏零食魔术（耗 10 饱食 · 猜中 +75 经验 & 22% 掉蓝盒）</div>
            <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin-top:10px;">
              <button class="btn pet-shell-btn" data-c="0" style="background:#ECF4FE;border-color:#5C98DC;color:#204E88;">🥤 1号杯</button>
              <button class="btn pet-shell-btn" data-c="1" style="background:#ECF4FE;border-color:#5C98DC;color:#204E88;">🥤 2号杯</button>
              <button class="btn pet-shell-btn" data-c="2" style="background:#ECF4FE;border-color:#5C98DC;color:#204E88;">🥤 3号杯</button>
            </div>
          `;
        } else {
          mgHtml = `
            <div style="font-size:13px;font-weight:800;margin-bottom:4px;">⭐ 10秒反应拍拍乐（最高分 ${pd.BestCatchScore || 0} · 共玩 ${pd.TotalMiniGamesPlayed || 0} 场）</div>
            <div style="font-size:11.5px;color:var(--ink-sub);margin-bottom:8px;">耗 12 饱食；10 秒内狂点亮起的 ⭐ 星星，得分越高经验越多，≥10 分几率送蓝/紫礼盒！</div>
            ${!state.catchRunning
              ? `<button class="btn btn-leaf" id="btnCatchStart" style="width:100%;">▶ 开始 10 秒反应挑战！</button>`
              : `<div style="font-size:13px;font-weight:900;color:#C8462E;margin-bottom:8px;">⏱ 剩余 ${Math.max(0, state.catchTimeLeft).toFixed(1)} 秒 ｜ ⭐ 得分：${state.catchScore}</div>
                 <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:8px;">
                   ${[0, 1, 2, 3, 4, 5, 6, 7, 8].map((i) => `
                     <button class="btn pet-catch-cell" data-i="${i}" style="height:54px;font-size:15px;${i === state.catchActiveCell ? 'background:#FFD64E;border-color:#D87C18;color:#763408;' : 'background:#F4EFE4;'}">${i === state.catchActiveCell ? '⭐ 点我!' : '·'}</button>
                   `).join('')}
                 </div>`}
          `;
        }
        bodyHtml = `
          <div class="card">
            <div style="display:flex;gap:6px;margin-bottom:12px;">
              <button class="btn btn-xs pet-mg-tab" data-m="0" style="${state.gameMode === 0 ? 'background:#FFE096;border-color:#D89020;' : ''}">✌ 猜拳</button>
              <button class="btn btn-xs pet-mg-tab" data-m="1" style="${state.gameMode === 1 ? 'background:#FFE096;border-color:#D89020;' : ''}">🥤 藏零食</button>
              <button class="btn btn-xs pet-mg-tab" data-m="2" style="${state.gameMode === 2 ? 'background:#FFE096;border-color:#D89020;' : ''}">⭐ 拍拍乐</button>
            </div>
            ${mgHtml}
          </div>
        `;
      }
    } else if (state.subTab === 1) {
      bodyHtml = `
        <div class="card">
          <div style="font-size:13.5px;font-weight:900;margin-bottom:4px;">🥚 神秘宠物蛋孵化室 (${pd.Eggs.length}/${MAX_EGGS} · 已收养 ${pd.Pets.length}/${MAX_ADOPTED}只)</div>
          <div style="font-size:11px;color:var(--ink-sub);margin-bottom:10px;">1小时自然孵化 · 投入仿真币按比例加速（80,000币直接破壳）· 9种神宠随机获得（含黑洞狼/太阳鸟/小树人）！</div>
          ${pd.Eggs.length === 0 ? '<div style="text-align:center;color:var(--ink-sub);padding:18px;">暂无宠物蛋，快去开礼盒或击败镇妖塔 BOSS 掉蛋吧！</div>' : pd.Eggs.map((egg, idx) => {
            const rem = eggRemainingSec(egg);
            const ready = rem <= 0;
            const cost = instantCost(rem);
            const chroma = !!egg.IsChromatic;
            const mm = String(Math.floor(rem / 60)).padStart(2, '0');
            const ss = String(rem % 60).padStart(2, '0');
            return `
              <div style="display:flex;gap:10px;align-items:center;background:${chroma ? 'linear-gradient(135deg,#2C1E4A,#442868)' : (ready ? '#ECFCF0' : '#FAF6EE')};border:1.5px solid ${chroma ? '#FF92E0' : (ready ? '#48A866' : 'var(--border)')};border-radius:12px;padding:10px;margin-bottom:8px;color:${chroma ? '#fff' : 'inherit'};">
                ${eggSpriteHtml(50, chroma)}
                <div style="flex:1;">
                  <div style="font-size:13px;font-weight:800;color:${chroma ? '#FFE276' : 'inherit'};">${chroma ? `🌈 炫彩机械宠物蛋 #${idx + 1}` : `🥚 神秘宠物蛋 #${idx + 1}`}</div>
                  <div style="font-size:11.5px;color:${chroma ? '#A4E8FF' : (ready ? '#2C8A4B' : 'var(--ink-sub)')};margin:2px 0 6px;">${ready ? '✨ 已就绪！点击立刻破壳！' : `⏳ 剩余 ${mm}:${ss}`}</div>
                  <div style="display:flex;gap:6px;flex-wrap:wrap;">
                    ${ready
                      ? `<button class="btn btn-leaf btn-xs pet-egg-hatch" data-uid="${egg.Uid}">🎉 立即破壳孵化！</button>`
                      : `<button class="btn btn-gold btn-xs pet-egg-boost" data-uid="${egg.Uid}" data-amt="10000">⚡ 1万币加速</button>
                         <button class="btn btn-coral btn-xs pet-egg-boost" data-uid="${egg.Uid}" data-amt="0">💥 ${cost.toLocaleString()}币直接破壳</button>`}
                  </div>
                </div>
              </div>
            `;
          }).join('')}
        </div>
      `;
    } else if (active && active.SpeciesId === 'gear_beast') {
      const inv = (engine.data.Inventory || []).filter((s) => (s.Count | 0) > 0).slice().sort((a, b) => {
        const da = CAT.ITEM_BY_ID[a.ItemId], db = CAT.ITEM_BY_ID[b.ItemId];
        return ((db && db.price) || 0) - ((da && da.price) || 0);
      }).slice(0, 16);
      const curDev = getGearDevouredValue(active);
      const nextDev = (active.EvolutionStage | 0) < 4 ? (GEAR_EVO_DEVOUR[(active.EvolutionStage | 0) + 1] || 500000) : 500000;
      bodyHtml = `
        <div class="card">
          <div style="font-size:13px;font-weight:900;color:#2E62A8;margin-bottom:4px;">⚙ 齿轮兽吞噬舱（已吞噬 ${curDev.toLocaleString()} / 终极需 500,000 币 · 下阶需 ${nextDev.toLocaleString()} 币）</div>
          <div style="font-size:11px;color:var(--ink-sub);margin-bottom:10px;">吞噬的藏品品质与价值越高，经验暴涨越快！✨ 传闻核心反应炉会铭记它吞噬过的藏品气息，悄然指引终极觉醒的命运……</div>
          ${inv.length === 0 ? '<div style="text-align:center;color:var(--ink-sub);padding:16px;">仓库暂无未强化藏品可供投喂！</div>' : `
            <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;">
              ${inv.map((sl) => {
                const def = CAT.ITEM_BY_ID[sl.ItemId];
                if (!def) return '';
                return `<button class="btn btn-xs pet-gear-feed" data-id="${def.id}" style="text-align:left;padding:7px 8px;">⚙ ${esc(def.name.slice(0, 8))} <span style="opacity:.75;">×${sl.Count} (${def.price}币)</span></button>`;
              }).join('')}
            </div>`}
        </div>
      `;
    } else {
      bodyHtml = `
        <div class="card">
          <div style="font-size:13.5px;font-weight:900;margin-bottom:4px;">🍖 渡鸦豪华宠物饲料商店</div>
          <div style="font-size:11px;color:var(--ink-sub);margin-bottom:10px;">高阶定制营养餐，助宠物冲级解锁 Lv.3成长 → Lv.6完全 → Lv.10究极 → Lv.15终极进化！</div>
          ${(CAT.PET_FEEDS || []).map((fd) => {
            const owned = feedMap[fd.id] || 0;
            return `
              <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;background:#FAF6EE;border:1px solid var(--border);border-radius:10px;padding:8px 10px;margin-bottom:8px;">
                <div style="flex:1;min-width:0;">
                  <div style="font-size:13px;font-weight:800;">${esc(fd.name)} <span style="font-size:11px;color:#8E5C22;">(库存 ${owned})</span></div>
                  <div style="font-size:11px;color:var(--ink-sub);">${esc(fd.desc)}</div>
                </div>
                <div style="display:flex;gap:5px;flex-shrink:0;">
                  <button class="btn btn-gold btn-xs pet-feed-buy" data-id="${fd.id}">买 ${fd.price.toLocaleString()}币</button>
                  <button class="btn btn-leaf btn-xs pet-feed-use" data-id="${fd.id}" ${(!active || owned <= 0) ? 'disabled style="opacity:.45;"' : ''}>🍖 喂食</button>
                </div>
              </div>
            `;
          }).join('')}
        </div>
      `;
    }

    root.innerHTML = `
      ${heroHtml}
      <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:6px;margin-bottom:10px;">
        <button class="btn btn-xs pet-sub-tab" data-t="0" style="${state.subTab === 0 ? 'background:#3A3248;color:#fff;' : ''}">🎮 小游戏</button>
        <button class="btn btn-xs pet-sub-tab" data-t="1" style="${state.subTab === 1 ? 'background:#3A3248;color:#fff;' : ''}">🥚 孵化室 (${pd.Eggs.length})</button>
        <button class="btn btn-xs pet-sub-tab" data-t="2" style="${state.subTab === 2 ? 'background:#3A3248;color:#fff;' : ''}">🍖 饲料商店</button>
      </div>
      ${bodyHtml}
    `;

    // 绑定事件
    const goHatch = document.getElementById('btnGoHatch');
    if (goHatch) goHatch.onclick = () => { state.subTab = 1; render(); };

    document.querySelectorAll('.pet-sub-tab').forEach((b) => {
      b.onclick = () => { stopCatchGame(); state.subTab = Number(b.dataset.t); render(); };
    });
    document.querySelectorAll('.pet-switch-btn').forEach((b) => {
      b.onclick = () => { pd.ActivePetUid = b.dataset.uid; engine.save(); state.status = '已切换陪伴宠物！'; render(); };
    });

    const doTouch = () => {
      if (!active) return;
      const sp = getSpecies(active.SpeciesId);
      state.speech = sp.quotes[Math.floor(Math.random() * sp.quotes.length)];
      active.Mood = Math.min(100, (active.Mood | 0) + 5);
      active.Affinity = (active.Affinity | 0) + 2;
      const up = grantExp(active, 6, engine);
      state.status = up > 0 ? `💕 抚摸让【${getPetDisplayName(active)}】升至 Lv.${active.Level}！` : `💕 【${getPetDisplayName(active)}】开心地蹭了蹭你！`;
      engine.save();
      if (engine.data.Settings.EnableSound) audio.playTap();
      render();
    };
    const av = document.getElementById('petTouchAvatar');
    if (av) av.onclick = doTouch;
    const bt = document.getElementById('btnPetTouch');
    if (bt) bt.onclick = doTouch;

    const btnRel = document.getElementById('btnPetRelease');
    if (btnRel && active) {
      btnRel.onclick = () => {
        openModal(`
          <h3 style="font-size:15px;margin-bottom:8px;">🍃 确认放生宠物</h3>
          <div style="font-size:12.5px;color:var(--ink-sub);margin-bottom:12px;">确定温柔放生 <b>【${esc(getPetDisplayName(active))}】</b>（Lv.${active.Level} · ${stageLabel(active.EvolutionStage)}）吗？放生后无法找回，但会腾出 1 个收养栏位。</div>
          <div style="display:flex;gap:8px;">
            <button class="btn btn-coral btn-sm" id="btnConfirmRel" style="flex:1;">确认放生</button>
            <button class="btn btn-sm" id="btnCancelRel" style="flex:1;">取消</button>
          </div>
        `);
        document.getElementById('btnCancelRel').onclick = closeModal;
        document.getElementById('btnConfirmRel').onclick = () => {
          const nm = getPetDisplayName(active);
          pd.Pets = pd.Pets.filter((p) => p.Uid !== active.Uid);
          pd.ActivePetUid = pd.Pets.length ? pd.Pets[0].Uid : '';
          engine.save();
          closeModal();
          showToast(`🍃 已将【${nm}】温柔放生回森林！`);
          render();
        };
      };
    }

    const btnEvo = document.getElementById('btnPetEvolve');
    if (btnEvo && active) {
      btnEvo.onclick = () => {
        const st = active.EvolutionStage | 0;
        if (st >= 4) return;
        const nextSt = st + 1;
        const reqLv = EVO_REQ_LEVELS[nextSt] || 99;
        const cost = EVO_COSTS[nextSt] || 0;
        if (active.Level < reqLv) { showToast(`等级不足！进化至【${stageLabel(nextSt)}】需要 Lv.${reqLv}！`); return; }
        const sp = getSpecies(active.SpeciesId);
        if (sp.feedsOnCollectibles) {
          const reqDev = GEAR_EVO_DEVOUR[nextSt] || 100000;
          const curDev = getGearDevouredValue(active);
          if (curDev < reqDev) {
            showToast(`⚙ 吞噬藏品总价值不足！进化至【${stageLabel(nextSt)}】至少需累计吞噬价值 ${reqDev.toLocaleString()} 币藏品（当前 ${curDev.toLocaleString()} 币）！`);
            return;
          }
        }
        if (engine.data.Coins < cost) { showToast(`仿真币不足！进化需要 ${cost.toLocaleString()} 币！`); return; }

        const doEvolve = (branchChoice) => {
          const oldName = getPetDisplayName(active);
          engine.data.Coins -= cost;
          active.EvolutionStage = nextSt;
          if (nextSt === 4 && sp.hasDualBranch && !sp.feedsOnCollectibles) {
            if (sp.feedsOnCollectibles) {
              active.UltimateBranch = ((active.LightFeedScore | 0) > (active.DarkFeedScore | 0)) ? 2 : 1;
            } else {
              active.UltimateBranch = branchChoice === 2 ? 2 : 1;
            }
          }
          const newName = getPetDisplayName(active);
          active.Nickname = newName;
          active.Mood = 100;
          active.Hunger = 100;
          active.Affinity = (active.Affinity | 0) + 30 * nextSt;
          engine.save();
          engine.checkAchievements(true);
          if (engine.data.Settings.EnableSound) audio.playOpen(nextSt >= 4 ? 7 : 6, false, false);
          state.speech = nextSt >= 3 ? '轰！！究极能量觉醒！感受我的粒子焰云与光带吧！' : '哇！！我进化变强啦，现在能帮你带回更好的宝物！';
          state.status = `⚡ 进化成功！${oldName} → 【${newName}】(${stageLabel(nextSt)})！战力飙升至 +${calcSinglePetPower(active, hasSuperDruid(engine)).toLocaleString()}！`;
          showToast(state.status);
          closeModal();
          render();
        };

        if (nextSt === 4 && sp.hasDualBranch && !sp.feedsOnCollectibles) {
          openModal(`
            <h3 style="font-size:15.5px;color:#5B2A8E;margin-bottom:6px;">👑 终极双分支觉醒（消耗 ${cost.toLocaleString()} 币）</h3>
            <div style="font-size:12px;color:var(--ink-sub);margin-bottom:10px;">为 <b>【${esc(getPetDisplayName(active))}】</b> 选择一黑一白终极形态：</div>
            <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-bottom:10px;">
              <div id="pickDarkBranch" style="cursor:pointer;background:linear-gradient(135deg,#1D172C,#35224E);border:2px solid #F6C648;border-radius:12px;padding:10px;text-align:center;color:#FFE8A4;">
                ${petSpriteHtml(active.SpeciesId, active.ColorVariant, 66, 4, 1)}
                <div style="font-size:13.5px;font-weight:900;margin-top:4px;">🖤 皮包王</div>
                <div style="font-size:10.5px;color:#DCC8F6;">暗黑玄金 · 紫金暗焰</div>
              </div>
              <div id="pickLightBranch" style="cursor:pointer;background:linear-gradient(135deg,#F4FAFF,#DDF2FF);border:2px solid #66C2FF;border-radius:12px;padding:10px;text-align:center;color:#1D527A;">
                ${petSpriteHtml(active.SpeciesId, active.ColorVariant, 66, 4, 2)}
                <div style="font-size:13.5px;font-weight:900;margin-top:4px;">🤍 无皮包者</div>
                <div style="font-size:10.5px;color:#4C7E9E;">纯白圣光 · 冰蓝羽翼</div>
              </div>
            </div>
            <button class="btn btn-sm" id="btnCancelEvo" style="width:100%;">暂缓进化</button>
          `);
          document.getElementById('pickDarkBranch').onclick = () => doEvolve(1);
          document.getElementById('pickLightBranch').onclick = () => doEvolve(2);
          document.getElementById('btnCancelEvo').onclick = closeModal;
        } else {
          const nextName = (sp.stageNames && sp.stageNames[nextSt]) || sp.name;
          openModal(`
            <h3 style="font-size:15.5px;margin-bottom:6px;">⚡ 宠物进化确认</h3>
            <div style="text-align:center;margin:8px 0;">${petSpriteHtml(active.SpeciesId, active.ColorVariant, 74, nextSt, 0)}</div>
            <div style="font-size:12.5px;color:var(--ink-sub);margin-bottom:12px;">确定消耗 <b>${cost.toLocaleString()} 仿真币</b>，将【${esc(getPetDisplayName(active))}】进化为 <b>${stageLabel(nextSt)}【${esc(nextName)}】</b>吗？</div>
            <div style="display:flex;gap:8px;">
              <button class="btn btn-gold btn-sm" id="btnDoEvo" style="flex:1;">⚡ 确认进化</button>
              <button class="btn btn-sm" id="btnCancelEvo" style="flex:1;">取消</button>
            </div>
          `);
          document.getElementById('btnDoEvo').onclick = () => doEvolve(0);
          document.getElementById('btnCancelEvo').onclick = closeModal;
        }
      };
    }

    document.querySelectorAll('.pet-mg-tab').forEach((b) => {
      b.onclick = () => { stopCatchGame(); state.gameMode = Number(b.dataset.m); render(); };
    });

    document.querySelectorAll('.pet-rps-btn').forEach((b) => {
      b.onclick = () => {
        if (!active) return;
        if ((active.Hunger | 0) < 8) { showToast(`【${getPetDisplayName(active)}】饿啦（饱食不足8），先喂食吧！`); return; }
        active.Hunger = Math.max(0, active.Hunger - 8);
        const pm = Number(b.dataset.m);
        const em = Math.floor(Math.random() * 3);
        const out = pm === em ? 0 : (((pm === 0 && em === 2) || (pm === 1 && em === 0) || (pm === 2 && em === 1)) ? 1 : -1);
        const exp = out === 1 ? 45 : (out === 0 ? 25 : 18);
        const aff = out === 1 ? 10 : 5;
        active.Mood = Math.min(100, (active.Mood | 0) + (out === 1 ? 14 : (out === 0 ? 8 : 5)));
        active.Affinity = (active.Affinity | 0) + aff;
        pd.TotalMiniGamesPlayed = (pd.TotalMiniGamesPlayed | 0) + 1;
        const up = grantExp(active, exp, engine);
        let bonus = '';
        if (out === 1 && Math.random() < 0.18) { engine._createBox(Math.random() < 0.35 ? 2 : 1, '宠物猜拳彩蛋'); bonus = ' + 🎁叼来幸运礼盒!'; }
        const mv = ['✌剪刀', '✊石头', '🖐布'];
        state.speech = out === 1 ? '呜哇主人好厉害！' : (out === 0 ? '咱俩心有灵犀！' : '耶！我猜拳赢啦！');
        state.status = `你出${mv[pm]} vs 宠物出${mv[em]} → ${out === 1 ? '🎉你赢了!' : (out === 0 ? '🤝平局' : '😜宠物赢了')} 经验+${exp}${up ? ` ★Lv.${active.Level}` : ''}${bonus}`;
        engine.save();
        if (engine.data.Settings.EnableSound) audio.playTap();
        render();
      };
    });

    document.querySelectorAll('.pet-shell-btn').forEach((b) => {
      b.onclick = () => {
        if (!active) return;
        if ((active.Hunger | 0) < 10) { showToast(`【${getPetDisplayName(active)}】饿啦（饱食不足10），先喂食吧！`); return; }
        active.Hunger = Math.max(0, active.Hunger - 10);
        const pick = Number(b.dataset.c);
        const prize = Math.floor(Math.random() * 3);
        const won = pick === prize;
        const exp = won ? 75 : 22;
        active.Mood = Math.min(100, (active.Mood | 0) + (won ? 20 : 6));
        active.Affinity = (active.Affinity | 0) + (won ? 16 : 6);
        pd.TotalMiniGamesPlayed = (pd.TotalMiniGamesPlayed | 0) + 1;
        const up = grantExp(active, exp, engine);
        let bonus = '';
        if (won && Math.random() < 0.22) { engine._createBox(2, '宠物藏零食彩蛋'); bonus = ' + 🎁翻出蓝礼盒!'; }
        state.speech = won ? '居然一眼看穿啦，太神了！' : '嘻嘻，我的魔术手法不错吧～';
        state.status = won ? `🎯 猜中 ${prize + 1}号杯！经验+${exp}${up ? ` ★Lv.${active.Level}` : ''}${bonus}` : `😅 零食藏在 ${prize + 1}号杯！经验+${exp}`;
        engine.save();
        if (engine.data.Settings.EnableSound) audio.playOpen(won ? 4 : 0, false, false);
        render();
      };
    });

    const btnCatch = document.getElementById('btnCatchStart');
    if (btnCatch && active) {
      btnCatch.onclick = () => {
        if ((active.Hunger | 0) < 12) { showToast(`【${getPetDisplayName(active)}】饱食不足 12，先喂食吧！`); return; }
        stopCatchGame();
        state.catchRunning = true;
        state.catchTimeLeft = 10.0;
        state.catchScore = 0;
        state.catchActiveCell = Math.floor(Math.random() * 9);
        state.catchCellTimer = setInterval(() => {
          if (!state.catchRunning) return;
          state.catchActiveCell = Math.floor(Math.random() * 9);
          render();
        }, 850);
        state.catchTimer = setInterval(() => {
          state.catchTimeLeft -= 0.2;
          if (state.catchTimeLeft <= 0) {
            stopCatchGame();
            active.Hunger = Math.max(0, (active.Hunger | 0) - 12);
            const sc = Math.min(40, state.catchScore);
            const exp = 20 + sc * 12;
            active.Mood = Math.min(100, (active.Mood | 0) + Math.min(35, 10 + sc * 2));
            active.Affinity = (active.Affinity | 0) + 6 + sc * 2;
            pd.TotalMiniGamesPlayed = (pd.TotalMiniGamesPlayed | 0) + 1;
            const newRec = sc > (pd.BestCatchScore | 0);
            if (newRec) pd.BestCatchScore = sc;
            const up = grantExp(active, exp, engine);
            let bonus = '';
            if (sc >= 10 && Math.random() < 0.30) { engine._createBox(sc >= 16 ? 3 : 2, '宠物拍拍乐彩蛋'); bonus = sc >= 16 ? ' + 🎁赠紫礼盒!' : ' + 🎁赠蓝礼盒!'; }
            state.speech = sc >= 10 ? '哇！！主人手速太神啦！！' : '嘿嘿，下次再拍更多星星！';
            state.status = `⭐ 拍拍乐结束！得分 ${sc}${newRec ? '(🏆新纪录!)' : ''} → 经验+${exp}${up ? ` ★Lv.${active.Level}` : ''}${bonus}`;
            engine.save();
            if (engine.data.Settings.EnableSound) audio.playOpen(2, false, false);
          }
          render();
        }, 200);
        render();
      };
    }
    document.querySelectorAll('.pet-catch-cell').forEach((b) => {
      b.onclick = () => {
        if (!state.catchRunning) return;
        if (Number(b.dataset.i) === state.catchActiveCell) {
          state.catchScore++;
          state.catchActiveCell = Math.floor(Math.random() * 9);
          if (engine.data.Settings.EnableSound) audio.playTap();
          render();
        }
      };
    });

    document.querySelectorAll('.pet-egg-boost').forEach((b) => {
      b.onclick = () => {
        const egg = pd.Eggs.find((e) => e.Uid === b.dataset.uid);
        if (!egg) return;
        const rem = eggRemainingSec(egg);
        if (rem <= 0) { showToast('这颗蛋已经就绪啦！'); render(); return; }
        const full = instantCost(rem);
        const amt = Number(b.dataset.amt);
        const spend = (amt <= 0 || amt >= full) ? full : amt;
        if (engine.data.Coins < spend) { showToast(`仿真币不足（需要 ${spend.toLocaleString()} 币）！`); return; }
        engine.data.Coins -= spend;
        if (spend >= full) {
          egg.ReducedSeconds = (egg.ReducedSeconds | 0) + rem + 10;
          showToast(`⚡ 已投入 ${spend.toLocaleString()} 币，宠物蛋咔嚓裂开，快去破壳！`);
        } else {
          const sec = Math.max(1, Math.round(HATCH_TOTAL_SEC * (spend / INSTANT_HATCH_COINS)));
          egg.ReducedSeconds = (egg.ReducedSeconds | 0) + sec;
          showToast(`⚡ 投入 ${spend.toLocaleString()} 币加速了 ${Math.floor(sec / 60)}分${sec % 60}秒！`);
        }
        engine.save();
        if (engine.data.Settings.EnableSound) audio.playTap();
        render();
      };
    });

    document.querySelectorAll('.pet-egg-hatch').forEach((b) => {
      b.onclick = () => {
        if (pd.Pets.length >= MAX_ADOPTED) {
          showToast(`宠物乐园已满（最多收养 ${MAX_ADOPTED} 只），请先放生不需要的宠物再孵化！`);
          return;
        }
        const idx = pd.Eggs.findIndex((e) => e.Uid === b.dataset.uid);
        if (idx < 0) return;
        if (eggRemainingSec(pd.Eggs[idx]) > 0) { showToast('还没孵化完成哦！'); return; }
        const egg = pd.Eggs.splice(idx, 1)[0];
        let sp;
        if (egg && egg.IsChromatic) {
          sp = getSpecies('gear_beast');
        } else {
          const regs = CAT.PET_SPECIES.filter((s) => !s.isChromaticRare);
          sp = regs[Math.floor(Math.random() * regs.length)];
        }
        const ci = Math.floor(Math.random() * CAT.PET_COLOR_NAMES.length);
        const pet = {
          Uid: uid(), SpeciesId: sp.id, ColorVariant: ci, Nickname: sp.name,
          Level: 1, Exp: 0, EvolutionStage: 0, UltimateBranch: 0, DarkFeedScore: 0, LightFeedScore: 0,
          Hunger: 85, Mood: 90, Affinity: 10,
          HatchedAt: new Date().toLocaleString(), LastDecayUtc: new Date().toISOString()
        };
        pd.Pets.push(pet);
        if (!pd.ActivePetUid) pd.ActivePetUid = pet.Uid;
        engine.save();
        if (engine.data.Settings.EnableSound) audio.playOpen(6, false, false);
        state.subTab = 0;
        state.speech = '主人你好呀！今后请多多关照我哦～';
        state.status = `🎉 咔嚓破壳！欢迎【${getColorName(ci)} · ${sp.name}】（幼年体）来到渡鸦宠物乐园！`;
        showToast(state.status);
        render();
      };
    });

    document.querySelectorAll('.pet-feed-buy').forEach((b) => {
      b.onclick = () => {
        const fd = getFeed(b.dataset.id);
        if (!fd) return;
        if (engine.data.Coins < fd.price) { showToast(`仿真币不足（需要 ${fd.price.toLocaleString()} 币）！`); return; }
        engine.data.Coins -= fd.price;
        let slot = pd.Feeds.find((f) => f.FeedId === fd.id);
        if (!slot) { slot = { FeedId: fd.id, Count: 0 }; pd.Feeds.push(slot); }
        slot.Count++;
        engine.save();
        if (engine.data.Settings.EnableSound) audio.playTap();
        showToast(`🛍 购入「${fd.name}」×1（库存 ${slot.Count}）`);
        render();
      };
    });

    document.querySelectorAll('.pet-feed-use').forEach((b) => {
      b.onclick = () => {
        if (!active) return;
        const fd = getFeed(b.dataset.id);
        if (!fd) return;
        const slot = pd.Feeds.find((f) => f.FeedId === fd.id);
        if (!slot || slot.Count <= 0) { showToast('库存不足，请先购买！'); return; }
        slot.Count--;
        active.Hunger = Math.min(100, (active.Hunger | 0) + fd.hunger);
        active.Mood = Math.min(100, (active.Mood | 0) + fd.mood);
        active.Affinity = (active.Affinity | 0) + fd.affinity;
        const up = grantExp(active, fd.exp, engine);
        const stGain = window.TLR_MIDNIGHT && window.TLR_MIDNIGHT.tryProcStaminaRecovery ? window.TLR_MIDNIGHT.tryProcStaminaRecovery(engine, 0.10) : 0;
        const stTag = stGain > 0 ? ` + ⚡恢复秘境体力+${stGain}!` : '';
        engine.save();
        if (engine.data.Settings.EnableSound) audio.playOpen(up ? 4 : 1, false, false);
        const dn = getPetDisplayName(active);
        const canEvoTip = (active.EvolutionStage < 4 && active.Level >= (EVO_REQ_LEVELS[active.EvolutionStage + 1] || 99)) ? ' ⚡可进化!' : '';
        state.speech = up ? '耶！！我吃饱升级变强啦！' : '唔姆唔姆～好好吃，谢谢主人！';
        state.status = up ? `✨ 喂食「${fd.name}」成功！【${dn}】升至 Lv.${active.Level}${canEvoTip}${stTag}` : `🍖 喂食「${fd.name}」成功！经验+${fd.exp}${canEvoTip}${stTag}`;
        showToast(state.status);
        render();
      };
    });

    document.querySelectorAll('.pet-gear-feed').forEach((b) => {
      b.onclick = () => {
        if (!active || active.SpeciesId !== 'gear_beast') return;
        const itemId = b.dataset.id;
        const def = CAT.ITEM_BY_ID[itemId];
        if (!def) return;
        const sl = (engine.data.Inventory || []).find((s) => s.ItemId === itemId && (s.Count | 0) > 0);
        if (!sl) { showToast('仓库中该藏品数量不足！'); return; }
        sl.Count--;
        if (sl.Count <= 0) engine.data.Inventory = engine.data.Inventory.filter((s) => (s.Count | 0) > 0);
        const exp = Math.max(2, Math.round(def.price * (0.014 + def.rarity * 0.002)));
        const w = Math.max(1, def.price);
        const isDark = def.rarity === 7 || def.rarity === 5 || ['CF', 'APEX', '赌场', '秘境', '三角洲', '数码', '工具'].includes(def.theme);
        if (isDark) active.DarkFeedScore = (active.DarkFeedScore | 0) + w;
        else active.LightFeedScore = (active.LightFeedScore | 0) + w;
        active.Hunger = Math.min(100, (active.Hunger | 0) + 20 + def.rarity * 8);
        active.Mood = Math.min(100, (active.Mood | 0) + 15);
        active.Affinity = (active.Affinity | 0) + 8 + def.rarity * 4;
        const up = grantExp(active, exp, engine);
        const stGain = window.TLR_MIDNIGHT && window.TLR_MIDNIGHT.tryProcStaminaRecovery ? window.TLR_MIDNIGHT.tryProcStaminaRecovery(engine, 0.10) : 0;
        const stTag = stGain > 0 ? ` + ⚡恢复秘境体力+${stGain}!` : '';
        engine.save();
        if (engine.data.Settings.EnableSound) audio.playOpen(up ? 6 : 4, false, false);
        const hint = isDark ? '（核心深处传来低沉的暗影轰鸣…）' : '（核心闪烁了一丝圣洁的微光…）';
        state.speech = up ? '轰！！吞噬藏品能量飙升，我升级啦！' : '咔嚓咔嚓……美味的藏品能量，核心正在共鸣！';
        state.status = `⚙ 吞噬「${def.name}」！经验+${exp}${up ? ` ★Lv.${active.Level}!` : ''}${stTag} ${hint}`;
        showToast(state.status);
        render();
      };
    });
  }

  return {
    ensurePets,
    eggRemainingSec,
    getPetDisplayName,
    calcSinglePetPower,
    getTotalPetsPower,
    countSuperDruidReadySpecies,
    checkSuperDruidCondition,
    tryRollPetWorkFind,
    renderPetsTab,
    tryRollPetEgg(engine, boxRarity) {
      const pd = ensurePets(engine);
      if (pd.Eggs.length >= MAX_EGGS) return false;
      const p = boxRarity >= 4 ? 0.038 : 0.025;
      if (Math.random() >= p) return false;
      const iso = new Date().toISOString();
      pd.Eggs.push({ Uid: uid(), ObtainedAtUtc: iso, HatchStartUtc: iso, ReducedSeconds: 0, IsChromatic: false });
      return true;
    },
    tryGrantChromaticEgg(engine, prob) {
      const pd = ensurePets(engine);
      if (pd.Eggs.length >= MAX_EGGS) return false;
      if (Math.random() >= (prob || 0.10)) return false;
      const iso = new Date().toISOString();
      pd.Eggs.push({ Uid: uid(), ObtainedAtUtc: iso, HatchStartUtc: iso, ReducedSeconds: 0, IsChromatic: true });
      return true;
    }
  };
})();
