// v3.3.0 午夜秘境 · 30 层镇妖塔战斗副本（手机 PWA 版 · 与 PC 端 v3.3.0 100% 同步）
window.TLR_MIDNIGHT = (function () {
  const CAT = window.TLR_CATALOG;
  const MAX_STAMINA = 10;
  const REGEN_SEC = 3600;
  const MAX_FLOOR = 30;
  const MOB_NAMES = ['熬夜史莱姆', '乱码幽灵', '加班小蝙蝠', '掉毛机械鸦', '过期泡面怪', '蓝屏死机灵', '早八迷糊兽', '暴躁键盘侠'];
  const FLOOR_POWER = [
    0,
    6000, 15000, 35000, 75000, 180000,
    320000, 520000, 760000, 980000, 1300000,
    1750000, 2250000, 2800000, 3400000, 4200000,
    5100000, 6100000, 7200000, 8200000, 9000000,
    10200000, 11500000, 12800000, 14000000, 15000000,
    16400000, 17800000, 19200000, 20600000, 22000000
  ];
  const BOSS_MAP = {
    5: { id: 'boss_laobing', name: '愤怒的老冰', title: '第 5 层守关 BOSS · 暴走机械师', skill: '🔥 狂暴扳手·豆汁灼烧', desc: '高伤暴击连砸，附加滚烫豆汁灼烧！', pts: 3000, img: '../assets/npc_laobing.jpg', aura: '#FF5630' },
    10: { id: 'boss_boge', name: '减脂的伯格', title: '第 10 层守关 BOSS · 碳水断绝猛男', skill: '💪 零卡铁壁·尖头重拳', desc: '生成厚重肌肉护盾并轰出霸道重拳！', pts: 4000, img: '../assets/npc_boge.jpg', aura: '#48BAFF' },
    15: { id: 'boss_peng', name: '早起的阿朋', title: '第 15 层守关 BOSS · 凌晨五点梦魇', skill: '⏰ 夺命双铃·迷糊连锤', desc: '震耳闹钟音波震慑并发动两段重击！', pts: 5000, img: '../assets/npc_apeng.jpg', aura: '#FFCE3E' },
    20: { id: 'boss_chen', name: '没喝咖啡的宸', title: '第 20 层守关 BOSS · 极寒低气压', skill: '☕ 咖啡因怨念·穿甲箭雨', desc: '无视护盾直穿核心并引发高额暴击！', pts: 6000, img: '../assets/npc_achen.jpg', aura: '#76B2FF' },
    25: { id: 'boss_rui', name: '感冒的阿睿', title: '第 25 层守关 BOSS · 极寒毛绒风暴', skill: '🤧 黑雾阿嚏·极寒风暴', desc: '掀起席卷全场的极寒阿嚏风暴连击！', pts: 7000, img: '../assets/npc_arui.jpg', aura: '#AC66FF' },
    30: { id: 'boss_hao', name: '破产的阿皓', title: '第 30 层最终 BOSS · 终极清仓魔王', skill: '💸 清仓大甩卖·破产核爆', desc: '绝境爆发毁天灭地的多段核爆冲击！', pts: 8000, img: '../assets/npc_ahao.jpg', aura: '#FF3E70' }
  };

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  function todayLocalKey() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }

  function getFloorInfo(floor) {
    const f = Math.max(1, Math.min(MAX_FLOOR, floor | 0));
    const recPow = FLOOR_POWER[f] || 6000;
    if (BOSS_MAP[f]) {
      const b = BOSS_MAP[f];
      return { floor: f, isBoss: true, enemyId: b.id, enemyName: b.name, enemyTitle: b.title, skillName: b.skill, skillDesc: b.desc, recPower: recPow, rewardPoints: b.pts, img: b.img, aura: b.aura };
    }
    const mi = (f - 1) % MOB_NAMES.length;
    return { floor: f, isBoss: false, enemyId: 'mob_' + mi, mobIdx: mi, enemyName: `${MOB_NAMES[mi]} Lv.${f}`, enemyTitle: `第 ${f} 层秘境守卫`, skillName: '⚡ 秘境突袭', skillDesc: '蓄力发动秘境能量突袭！', recPower: recPow, rewardPoints: 1000, aura: '#A678F2' };
  }

  function hasMidnightLordSet(engine) {
    const items = (engine && engine.data && engine.data.ShowcaseItems) || [];
    const ids = CAT.MIDNIGHT_EXCLUSIVE_IDS || [];
    if (!ids.length || items.length < ids.length) return false;
    const have = {};
    items.forEach((e) => { have[e.ItemId] = true; });
    return ids.every((id) => !!have[id]);
  }

  function calcPetBonusPower(pet) {
    if (!pet) return 0;
    const isGear = pet.SpeciesId === 'gear_beast';
    return Math.max(1, pet.Level | 0) * (isGear ? 45000 : 18000) + Math.max(0, pet.EvolutionStage | 0) * (isGear ? 300000 : 120000);
  }

  function ensureMidnight(engine) {
    if (!engine.data.Midnight || typeof engine.data.Midnight !== 'object') {
      engine.data.Midnight = { Stamina: MAX_STAMINA, LastStaminaTickUtc: new Date().toISOString(), LastNoonResetDate: '', HighestClearedFloor: 0, Points: 0, SelectedPetUid: '', ShopRefreshesUsed: 0, StrongestMarkClaimed: false, InRun: false, RunCurrentFloor: 0, RunPendingPoints: 0, LastRefillVersion: '', ShopOffers: [] };
    }
    const m = engine.data.Midnight;
    if (typeof m.InRun !== 'boolean') m.InRun = false;
    if (typeof m.RunCurrentFloor !== 'number') m.RunCurrentFloor = 0;
    if (typeof m.RunPendingPoints !== 'number') m.RunPendingPoints = 0;
    if (!Array.isArray(m.ShopOffers)) m.ShopOffers = [];
    m.Stamina = Math.max(0, Math.min(MAX_STAMINA, m.Stamina | 0));
    const now = new Date();
    const nowMs = Date.now();
    const key = todayLocalKey();

    // v3.4.0 每次版本更新自动回满午夜秘境体力至 10 点！
    if (m.LastRefillVersion !== CAT.APP_VERSION) {
      m.Stamina = MAX_STAMINA;
      m.LastRefillVersion = CAT.APP_VERSION;
      m.LastStaminaTickUtc = now.toISOString();
    }

    if (now.getHours() >= 12 && m.LastNoonResetDate !== key) {
      m.Stamina = MAX_STAMINA;
      m.LastNoonResetDate = key;
      m.LastStaminaTickUtc = now.toISOString();
    } else if (!m.LastStaminaTickUtc) {
      m.LastStaminaTickUtc = now.toISOString();
      if (m.Stamina === 0 && (m.HighestClearedFloor | 0) === 0 && (m.Points | 0) === 0) m.Stamina = MAX_STAMINA;
    } else if (m.Stamina < MAX_STAMINA) {
      const lastMs = Date.parse(m.LastStaminaTickUtc);
      if (!isNaN(lastMs)) {
        const elSec = Math.floor((nowMs - lastMs) / 1000);
        if (elSec >= REGEN_SEC) {
          const ticks = Math.floor(elSec / REGEN_SEC);
          const perTick = hasMidnightLordSet(engine) ? 2 : 1;
          m.Stamina = Math.min(MAX_STAMINA, m.Stamina + ticks * perTick);
          m.LastStaminaTickUtc = m.Stamina >= MAX_STAMINA ? now.toISOString() : new Date(lastMs + ticks * REGEN_SEC * 1000).toISOString();
        }
      } else {
        m.LastStaminaTickUtc = now.toISOString();
      }
    } else {
      m.LastStaminaTickUtc = now.toISOString();
    }

    if (m.ShopOffers.length === 0) rollShopOffers(engine, false);
    return m;
  }

  function tryProcStaminaRecovery(engine, prob) {
    const m = ensureMidnight(engine);
    if (m.Stamina >= MAX_STAMINA) return 0;
    if (Math.random() >= (prob || 0.10)) return 0;
    const add = hasMidnightLordSet(engine) ? 2 : 1;
    const before = m.Stamina;
    m.Stamina = Math.min(MAX_STAMINA, m.Stamina + add);
    if (m.Stamina >= MAX_STAMINA) m.LastStaminaTickUtc = new Date().toISOString();
    return m.Stamina - before;
  }

  function nextStaminaSec(m) {
    if (m.Stamina >= MAX_STAMINA) return 0;
    const lastMs = Date.parse(m.LastStaminaTickUtc || '');
    if (isNaN(lastMs)) return REGEN_SEC;
    return Math.max(0, REGEN_SEC - Math.floor((Date.now() - lastMs) / 1000));
  }

  function getSelectedPet(engine) {
    const pd = window.TLR_PETS ? window.TLR_PETS.ensurePets(engine) : { Pets: [] };
    const m = ensureMidnight(engine);
    let pet = pd.Pets.find((p) => p.Uid === m.SelectedPetUid) || null;
    if (!pet && pd.Pets.length) {
      pet = pd.Pets.slice().sort((a, b) => calcPetBonusPower(b) - calcPetBonusPower(a))[0];
      m.SelectedPetUid = pet.Uid;
    }
    return pet;
  }

  function rollShopOffers(engine, pity) {
    const m = engine.data.Midnight;
    m.ShopOffers = [];
    const used = {};
    const excPool = (CAT.MIDNIGHT_EXCLUSIVE_IDS || []).slice();
    const excCnt = pity ? 3 : 2;
    for (let i = 0; i < excCnt && excPool.length; i++) {
      const idx = Math.floor(Math.random() * excPool.length);
      const eid = excPool.splice(idx, 1)[0];
      used[eid] = true;
      m.ShopOffers.push({ ItemId: eid, PointPrice: 9000, Purchased: false, IsMidnightExclusive: true });
    }
    let guard = 0;
    while (m.ShopOffers.length < 4 && guard++ < 40) {
      const r = Math.random() * 100;
      const tier = r < 12 ? 7 : (r < 48 ? 6 : 5);
      const pool = (CAT.ITEMS_BY_RARITY[tier] || []).filter((it) => !it.excludeDrops && !it.casinoExclusive && !it.midnightExclusive && !used[it.id]);
      if (!pool.length) continue;
      const it = pool[Math.floor(Math.random() * pool.length)];
      used[it.id] = true;
      m.ShopOffers.push({ ItemId: it.id, PointPrice: tier === 7 ? 24000 : (tier === 6 ? 10000 : 4500), Purchased: false, IsMidnightExclusive: false });
    }
  }

  // 激情战斗 WebAudio 音效
  function playBattleBgm(isBoss) {
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      const ctx = new AC();
      const notes = isBoss
        ? [[0, 440, 0.14], [0.16, 523, 0.14], [0.32, 587, 0.16], [0.50, 659, 0.24], [0.78, 784, 0.16], [0.96, 880, 0.30], [1.30, 988, 0.18], [1.50, 1046, 0.42]]
        : [[0, 330, 0.14], [0.16, 392, 0.14], [0.32, 494, 0.16], [0.50, 659, 0.24], [0.78, 587, 0.16], [0.96, 784, 0.30]];
      notes.forEach(([t, freq, dur]) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = isBoss ? 'sawtooth' : 'triangle';
        osc.frequency.setValueAtTime(freq, ctx.currentTime + t);
        gain.gain.setValueAtTime(0.08, ctx.currentTime + t);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + t + dur);
        osc.connect(gain); gain.connect(ctx.destination);
        osc.start(ctx.currentTime + t); osc.stop(ctx.currentTime + t + dur + 0.02);
      });
    } catch (e) {}
  }

  function mobSpriteHtml(mobIdx, size) {
    const bgW = 8 * size;
    return `<span style="display:inline-block;width:${size}px;height:${size}px;background-image:url('./assets/mobs_sheet.png');background-size:${bgW}px ${size}px;background-position:-${(mobIdx % 8) * size}px 0;image-rendering:pixelated;"></span>`;
  }

  function enemyAvatarHtml(info, size) {
    if (info.isBoss) {
      return `<img src="${info.img}" style="width:${size}px;height:${size}px;object-fit:cover;border-radius:12px;border:2px solid ${info.aura};box-shadow:0 0 14px ${info.aura};" />`;
    }
    return mobSpriteHtml(info.mobIdx || 0, size);
  }

  const state = {
    subTab: 0, // 0=爬塔, 1=商城
    selectedFloor: 1,
    battle: null,
    animFlash: ''
  };

  function applyDmg(target, raw, ignoreShield) {
    raw = Math.max(1, Math.round(raw));
    let rem = raw;
    if (!ignoreShield && target.shield > 0) {
      const ab = Math.min(target.shield, rem);
      target.shield -= ab;
      rem -= ab;
    }
    target.hp = Math.max(0, target.hp - rem);
    return raw;
  }

  function executeTurn(engine, b, act) {
    if (!b || b.finished) return;
    b.turn++;
    const pAtk = Math.max(220, Math.round(b.playerPower * 0.088));
    const eAtk = Math.max(180, Math.round(b.info.recPower * (b.info.isBoss ? 0.068 : 0.056)));
    const log = { pText: '', pDmg: 0, pCrit: false, pHeal: 0, eText: '', eDmg: 0, eSkill: false };

    if (act === 1) {
      if (b.pet) {
        const gearBonus = b.pet.SpeciesId === 'gear_beast' ? 0.35 : 0;
        const mult = 1.05 + gearBonus + (b.pet.EvolutionStage | 0) * 0.14 + Math.min(20, b.pet.Level | 0) * 0.015;
        let raw = pAtk * mult * (0.94 + Math.random() * 0.16);
        const crit = Math.random() < (0.20 + (b.pet.EvolutionStage | 0) * 0.05);
        if (crit) raw *= 1.48;
        log.pDmg = applyDmg(b.enemy, raw, false);
        log.pCrit = crit;
        log.pHeal = Math.round(b.player.maxHp * (0.11 + (b.pet.EvolutionStage | 0) * 0.015));
        b.player.hp = Math.min(b.player.maxHp, b.player.hp + log.pHeal);
        b.player.shield += Math.round(b.player.maxHp * 0.06);
        b.player.rage = Math.min(100, b.player.rage + 25);
        log.pText = `🐾【${b.petName}】发动绝技！${crit ? '💥暴击！' : ''}造成 ${log.pDmg.toLocaleString()} 伤害并回血 +${log.pHeal.toLocaleString()}！`;
      } else {
        log.pHeal = Math.round(b.player.maxHp * 0.18);
        b.player.hp = Math.min(b.player.maxHp, b.player.hp + log.pHeal);
        b.player.shield += Math.round(b.player.maxHp * 0.10);
        b.player.rage = Math.min(100, b.player.rage + 45);
        log.pText = `🛡 渡鸦羽翼守护！回血 +${log.pHeal.toLocaleString()} 并获护盾，怒气大增！`;
      }
    } else {
      const ult = b.player.rage >= 100;
      const mult = ult ? 1.88 : 1.05;
      b.player.rage = ult ? 0 : Math.min(100, b.player.rage + 35);
      let raw = pAtk * mult * (0.92 + Math.random() * 0.18);
      const crit = ult || Math.random() < 0.28;
      if (crit && !ult) raw *= 1.55;
      log.pDmg = applyDmg(b.enemy, raw, false);
      log.pCrit = crit;
      log.pText = ult ? `⚡ 渡鸦终极【星鸦斩】轰出 ${log.pDmg.toLocaleString()} 毁灭伤害！` : `⚔ 渡鸦冲锋猛攻！${crit ? '💥暴击！' : ''}造成 ${log.pDmg.toLocaleString()} 伤害！`;
    }

    if (b.enemy.hp <= 0) {
      b.lastLog = log;
      finishBattle(engine, b, true);
      return;
    }

    b.enemySkillCd--;
    if (b.enemySkillCd <= 0) {
      b.enemySkillCd = b.info.isBoss ? 2 : 3;
      log.eSkill = true;
      const raw = eAtk * (b.info.isBoss ? 1.38 : 1.18) * (0.92 + Math.random() * 0.16);
      if (b.info.floor === 10) b.enemy.shield += Math.round(b.enemy.maxHp * 0.08);
      log.eDmg = applyDmg(b.player, raw, b.info.floor === 20);
      log.eText = `💢【${b.info.enemyName}】释放「${b.info.skillName}」造成 ${log.eDmg.toLocaleString()} 伤害！`;
    } else {
      const raw = eAtk * (0.90 + Math.random() * 0.20);
      log.eDmg = applyDmg(b.player, raw, false);
      log.eText = `👊【${b.info.enemyName}】反击造成 ${log.eDmg.toLocaleString()} 伤害！`;
    }
    b.lastLog = log;
    if (b.player.hp <= 0 || b.turn >= 30) finishBattle(engine, b, b.enemy.hp <= 0);
  }

  function finishBattle(engine, b, win) {
    b.finished = true;
    b.victory = win;
    const m = ensureMidnight(engine);
    if (!win) {
      const pending = Math.max(0, m.RunPendingPoints | 0);
      const half = Math.floor(pending / 2);
      const lost = pending - half;
      if (half > 0) m.Points = (m.Points | 0) + half;
      m.RunPendingPoints = 0;
      m.InRun = false;
      m.RunCurrentFloor = 0;
      b.runPendingAfter = 0;
      b.summary = half > 0
        ? `💔 挑战第 ${b.info.floor} 层【${b.info.enemyName}】失败！本轮暂存积分减半结算：带走 +${half.toLocaleString()} 分（损失 ${lost.toLocaleString()} 分），已退出秘境！`
        : `💔 惜败于第 ${b.info.floor} 层【${b.info.enemyName}】，已退出午夜秘境！`;
      engine.save();
      engine.emit();
      return;
    }

    if (engine._bumpDailyQuest) engine._bumpDailyQuest('Midnight', 1);
    if (b.info.floor > (m.HighestClearedFloor | 0)) m.HighestClearedFloor = b.info.floor;
    b.pointsEarned = b.info.rewardPoints;
    m.RunPendingPoints = (m.RunPendingPoints | 0) + b.pointsEarned;

    // 击败镇妖塔 BOSS 有小概率爆出【🌈 炫彩宠物蛋】！
    let droppedChroma = false;
    if (b.info.isBoss && window.TLR_PETS && window.TLR_PETS.tryGrantChromaticEgg) {
      const eggProb = 0.08 + (b.info.floor / 5) * 0.012;
      droppedChroma = window.TLR_PETS.tryGrantChromaticEgg(engine, eggProb);
    }
    const eggNote = droppedChroma ? ' 🌈奇迹降临！BOSS爆出【炫彩宠物蛋】！' : '';

    if (b.info.floor >= MAX_FLOOR) {
      const totalSettled = m.RunPendingPoints;
      m.Points = (m.Points | 0) + totalSettled;
      m.RunPendingPoints = 0;
      m.InRun = false;
      m.RunCurrentFloor = 0;
      b.runPendingAfter = 0;
      if (!m.StrongestMarkClaimed) {
        m.StrongestMarkClaimed = true;
        engine._addNormalItem('mr_k01');
        b.firstStrongest = true;
      }
      b.summary = (b.firstStrongest
        ? `🏆 史诗通关第 30 层！全额带走本轮 +${totalSettled.toLocaleString()} 积分，解锁【👑 最强之人】成就与专属黑色遗留【强者印记】！`
        : `🏆 完美通关第 30 层！全额结算本轮 +${totalSettled.toLocaleString()} 午夜秘境积分！`) + eggNote;
    } else {
      m.InRun = true;
      m.RunCurrentFloor = b.info.floor + 1;
      b.runPendingAfter = m.RunPendingPoints;
      b.summary = `🎉 第 ${b.info.floor} 层胜出（+${b.pointsEarned.toLocaleString()}分）！本轮暂存积分：${m.RunPendingPoints.toLocaleString()} 分 — 可【免费闯下一层】或【💰 见好就收】全额带走！${eggNote}`;
    }
    engine.save();
    engine.checkAchievements(true);
    engine.emit();
  }

  function renderMidnightTab(ctx) {
    const { engine, audio, root, showToast, render, itemSpriteHtml, uiSpriteHtml } = ctx;
    const m = ensureMidnight(engine);
    const sc = engine.evaluateShowcase();
    const pd = window.TLR_PETS ? window.TLR_PETS.ensurePets(engine) : { Pets: [] };
    const selPet = getSelectedPet(engine);
    const petBonus = calcPetBonusPower(selPet);
    const totalCombatPow = sc.TotalPower + petBonus;
    const maxUnlock = Math.min(MAX_FLOOR, (m.HighestClearedFloor | 0) + 1);
    if (state.selectedFloor < 1 || state.selectedFloor > maxUnlock) state.selectedFloor = maxUnlock;
    const remSec = nextStaminaSec(m);
    const regenTxt = m.Stamina >= MAX_STAMINA ? '已满（每日12:00刷满10点）' : `下1点 ${String(Math.floor(remSec / 60)).padStart(2, '0')}:${String(remSec % 60).padStart(2, '0')}（1h+1 · 12:00满）`;

    let bodyHtml = '';
    if (state.subTab === 1) {
      const refCost = 1000 + (m.ShopRefreshesUsed | 0) * 500;
      bodyHtml = `
        <div class="card" style="background:#211A38;border:2px solid #9E6EF0;color:#fff;">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:10px;flex-wrap:wrap;">
            <div style="font-size:13px;font-weight:900;color:#FFE288;">🏪 秘境藏品橱窗（5次刷新保底3件BOSS限定）</div>
            <button class="btn btn-xs" id="btnMrShopRef" style="background:#7C44D4;color:#fff;border-color:#C69EFF;">🔄 刷新 (${refCost.toLocaleString()}分)</button>
          </div>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:12px;">
            ${m.ShopOffers.map((off, idx) => {
              const def = CAT.ITEM_BY_ID[off.ItemId];
              if (!def) return '';
              return `
                <div style="background:${off.Purchased ? '#332C46' : (off.IsMidnightExclusive ? '#421D4A' : '#2E254C')};border:1.5px solid ${off.IsMidnightExclusive ? '#FF82C4' : '#A67CE8'};border-radius:12px;padding:8px;text-align:center;">
                  <div style="font-size:10px;font-weight:900;color:${off.IsMidnightExclusive ? '#FFB2DE' : '#FFE288'};margin-bottom:4px;">${off.IsMidnightExclusive ? '★ BOSS限定' : '高品珍藏'}</div>
                  ${itemSpriteHtml(def.id, 48, false)}
                  <div style="font-size:12px;font-weight:800;margin:4px 0;">${esc(def.name)}</div>
                  <button class="btn btn-xs mr-buy-offer" data-i="${idx}" ${off.Purchased ? 'disabled style="opacity:.45;width:100%;"' : 'style="width:100%;background:#E49E2A;color:#2E1804;border-color:#FFE288;"'}>${off.Purchased ? '已兑换' : `🏆 ${off.PointPrice.toLocaleString()}分`}</button>
                </div>
              `;
            }).join('')}
          </div>
          <div style="font-size:12px;font-weight:800;color:#98E2FF;margin-bottom:6px;">💱 秘境积分换算仿真币 & 报销单：</div>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;">
            <button class="btn btn-xs mr-ex-btn" data-k="coins_1k" style="background:#3E341C;color:#FFE288;border-color:#E8B844;">💰 1千分→1.5万币</button>
            <button class="btn btn-xs mr-ex-btn" data-k="coins_5k" style="background:#3E341C;color:#FFE288;border-color:#E8B844;">💰 5千分→8万币</button>
            <button class="btn btn-xs mr-ex-btn" data-k="slips_1k" style="background:#203A48;color:#A8E6FF;border-color:#6CCEF8;">🧾 1千分→120报销单</button>
            <button class="btn btn-xs mr-ex-btn" data-k="slips_5k" style="background:#203A48;color:#A8E6FF;border-color:#6CCEF8;">🧾 5千分→650报销单</button>
          </div>
        </div>
      `;
    } else if (state.battle) {
      const b = state.battle;
      const pPct = Math.max(0, Math.min(100, (b.player.hp / b.player.maxHp) * 100));
      const ePct = Math.max(0, Math.min(100, (b.enemy.hp / b.enemy.maxHp) * 100));
      const skinIdx = { default: 0, boge: 1, rui: 2, polar: 3, ninja: 7, pirate: 8, delta: 9, pokemon: 10 }[engine.getEffectiveRavenSkin(sc)] || 0;
      bodyHtml = `
        <div class="card" style="background:linear-gradient(180deg,#1A1430,#2B1F4C);border:2px solid #E4A838;color:#fff;">
          <div style="font-size:13.5px;font-weight:900;color:#FFE27A;margin-bottom:8px;">⚔ 第 ${b.info.floor} 层 · ${esc(b.info.enemyName)}（第 ${Math.max(1, b.turn)} 回合）</div>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:10px;">
            <div>
              <div style="font-size:10.5px;font-weight:800;margin-bottom:2px;">🦅 我方 ${b.player.hp.toLocaleString()}/${b.player.maxHp.toLocaleString()}${b.player.shield > 0 ? ` (+🛡${b.player.shield.toLocaleString()})` : ''}</div>
              <div style="height:10px;background:#34264C;border-radius:6px;overflow:hidden;"><div style="width:${pPct}%;height:100%;background:#3EC676;transition:width .25s;"></div></div>
              <div style="font-size:10px;color:#98D4FF;margin-top:3px;">⚡ 怒气 ${b.player.rage}/100${b.player.rage >= 100 ? ' 【奥义就绪!】' : ''}</div>
            </div>
            <div>
              <div style="font-size:10.5px;font-weight:800;margin-bottom:2px;">${b.info.isBoss ? '👹' : '👾'} 敌方 ${b.enemy.hp.toLocaleString()}/${b.enemy.maxHp.toLocaleString()}${b.enemy.shield > 0 ? ` (+🛡${b.enemy.shield.toLocaleString()})` : ''}</div>
              <div style="height:10px;background:#34264C;border-radius:6px;overflow:hidden;"><div style="width:${ePct}%;height:100%;background:#E8424A;transition:width .25s;"></div></div>
              <div style="font-size:10px;color:#FFB6C2;margin-top:3px;">${b.info.isBoss ? `绝技冷却：${b.enemySkillCd}回合` : '秘境守卫'}</div>
            </div>
          </div>

          <div style="display:flex;justify-content:space-around;align-items:center;padding:12px 6px;background:rgba(0,0,0,.22);border-radius:14px;margin-bottom:10px;">
            <div style="text-align:center;">
              <div style="display:flex;align-items:flex-end;gap:4px;justify-content:center;">
                ${uiSpriteHtml(skinIdx, 64)}
                ${b.pet && window.TLR_PETS ? `<span style="font-size:10px;background:#3E2E68;padding:2px 5px;border-radius:6px;border:1px solid #F6C648;">🐾${esc(b.petName.slice(0, 4))}</span>` : ''}
              </div>
              ${b.lastLog && b.lastLog.eDmg > 0 ? `<div style="font-size:12px;font-weight:900;color:#FF6E6E;margin-top:4px;">-${b.lastLog.eDmg.toLocaleString()}</div>` : ''}
            </div>
            <div style="font-size:20px;font-weight:900;color:#FFD65E;">⚡VS⚡</div>
            <div style="text-align:center;">
              ${enemyAvatarHtml(b.info, 72)}
              ${b.lastLog && b.lastLog.pDmg > 0 ? `<div style="font-size:12px;font-weight:900;color:#FFD848;margin-top:4px;">${b.lastLog.pCrit ? '💥' : ''}-${b.lastLog.pDmg.toLocaleString()}</div>` : ''}
            </div>
          </div>

          <div style="background:#2C224A;border:1px solid #6E58A4;border-radius:10px;padding:8px 10px;font-size:11.5px;line-height:1.5;margin-bottom:10px;min-height:44px;color:${b.finished ? (b.victory ? '#96FAB2' : '#FFA8A8') : '#EFE6FF'};">
            ${b.finished ? esc(b.summary) : (b.lastLog ? `${esc(b.lastLog.pText)}<br/>${esc(b.lastLog.eText)}` : '⚔ 战斗开始！请选择本回合战术操作！')}
          </div>

          ${!b.finished ? `
            <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:6px;">
              <button class="btn btn-sm mr-turn-btn" data-a="0" style="background:${b.player.rage >= 100 ? '#EC9420' : '#D84442'};color:#fff;border-color:#FFDA66;">${b.player.rage >= 100 ? '⚡ 渡鸦终极奥义!' : '⚔ 渡鸦猛攻'}</button>
              <button class="btn btn-sm mr-turn-btn" data-a="1" style="background:#2E9462;color:#fff;border-color:#80ECA8;">${b.pet ? '🐾 宠物绝技(攻+奶)' : '🛡 渡鸦蓄力疗伤'}</button>
            </div>
            <button class="btn btn-xs" id="btnMrSkip" style="width:100%;background:#483C70;color:#F2EAFF;border-color:#A88EE8;">⚡ 一键跳过战斗</button>
          ` : `
            ${b.victory && b.info.floor < MAX_FLOOR ? `
              <div style="display:flex;gap:8px;">
                <button class="btn btn-sm" id="btnMrNext" data-f="${b.info.floor + 1}" style="flex:1;background:#E44842;color:#fff;border-color:#FFD25E;">⚔ 免费闯第 ${b.info.floor + 1} 层(0体力)</button>
                <button class="btn btn-sm" id="btnMrCashOut" style="flex:1;background:#2E985C;color:#fff;border-color:#94F6BA;">💰 见好就收(+${(b.runPendingAfter || 0).toLocaleString()}分)</button>
              </div>
            ` : `
              <button class="btn btn-sm" id="btnMrExit" style="width:100%;background:#483C70;color:#fff;">${b.victory ? '🏆 凯旋返回大厅' : '🏰 退出秘境（返回大厅）'}</button>
            `}
          `}
        </div>
      `;
    } else {
      const info = getFloorInfo(state.selectedFloor);
      bodyHtml = `
        <div class="card" style="padding:10px;">
          <div style="font-size:12px;font-weight:800;margin-bottom:6px;">🐾 出战宠物（加成 +${petBonus.toLocaleString()} 秘境战力）：</div>
          ${pd.Pets.length === 0 ? '<div style="font-size:11px;color:var(--ink-sub);">尚未收养宠物，可单人上阵或去「宠物」孵化！</div>' : `
            <div style="display:flex;gap:5px;flex-wrap:wrap;">
              ${pd.Pets.map((p) => {
                const dn = window.TLR_PETS.getPetDisplayName(p);
                return `<button class="btn btn-xs mr-pick-pet" data-u="${p.Uid}" style="${p.Uid === m.SelectedPetUid ? 'background:#FFE4A0;border-color:#D89020;color:#6E3808;' : ''}">${esc(dn.slice(0, 5))} Lv${p.Level}</button>`;
              }).join('')}
            </div>`}
        </div>

        <div class="card" style="background:#231B3C;border:2px solid #D8A448;color:#fff;text-align:center;">
          <div style="margin-bottom:6px;">${enemyAvatarHtml(info, 80)}</div>
          <div style="font-size:15.5px;font-weight:900;color:${info.isBoss ? '#FFD866' : '#fff'};">${esc(info.enemyName)}</div>
          <div style="font-size:11.5px;color:#D6CAEE;margin:2px 0 6px;">${esc(info.enemyTitle)} · 绝技：${esc(info.skillName)}</div>
          <div style="font-size:12px;font-weight:800;color:#FFE288;margin-bottom:10px;">🏆 通关奖励：+${info.rewardPoints.toLocaleString()} 积分${info.floor === 30 ? ' + 👑最强之人 & 强者印记!' : ''}</div>
          ${m.InRun ? `
            <div style="display:flex;gap:8px;">
              <button class="btn btn-sm" id="btnMrStart" data-f="${Math.max(1, m.RunCurrentFloor | 0)}" style="flex:1;background:#E44842;color:#fff;border-color:#FFCE5C;">⚔ 免费闯第 ${Math.max(1, m.RunCurrentFloor | 0)} 层(0体力)</button>
              <button class="btn btn-sm" id="btnMrCashOut" style="flex:1;background:#2E985C;color:#fff;border-color:#94F6BA;">💰 见好就收(+${(m.RunPendingPoints | 0).toLocaleString()}分)</button>
            </div>
          ` : `
            <button class="btn btn-sm" id="btnMrStart" data-f="${info.floor}" ${m.Stamina <= 0 ? 'disabled style="width:100%;opacity:.5;"' : 'style="width:100%;background:#E44842;color:#fff;border-color:#FFCE5C;"'}>${m.Stamina > 0 ? `⚔ 消耗 1 体力进入秘境 · 第 ${info.floor} 层！` : '⏳ 体力不足（1h+1 / 12:00满）'}</button>
          `}
        </div>

        <div class="card" style="background:#1D1732;border:1.5px solid #7856B8;color:#fff;">
          <div style="font-size:12px;font-weight:800;color:#FFE288;margin-bottom:8px;">🗼 选择镇妖塔层数（1~30层，每5层为BOSS）：</div>
          <div style="display:grid;grid-template-columns:repeat(6,1fr);gap:5px;">
            ${Array.from({ length: 30 }, (_, i) => i + 1).map((f) => {
              const isBoss = f % 5 === 0;
              const cleared = f <= (m.HighestClearedFloor | 0);
              const unlocked = f <= maxUnlock;
              const sel = f === state.selectedFloor;
              const bg = !unlocked ? '#2E283E' : (sel ? '#ECA830' : (isBoss ? '#7C2234' : (cleared ? '#265C44' : '#3E3060')));
              const tc = !unlocked ? '#847A98' : (sel ? '#2A1606' : '#fff');
              return `<button class="btn btn-xs mr-floor-btn" data-f="${f}" ${!unlocked ? 'disabled' : ''} style="padding:6px 2px;background:${bg};color:${tc};border-color:${sel ? '#fff' : (isBoss ? '#FFC648' : '#7662A2')};">${isBoss ? `👹${f}` : `${f}${cleared ? '✓' : (unlocked ? '' : '🔒')}`}</button>`;
            }).join('')}
          </div>
        </div>
      `;
    }

    root.innerHTML = `
      <div class="card" style="background:linear-gradient(135deg,#241B40,#392664);border:2px solid #A676F2;color:#fff;">
        <div style="font-size:15px;font-weight:900;color:#FFE288;">🌙 午夜秘境 · 镇妖塔 (${m.HighestClearedFloor | 0}/${MAX_FLOOR}层)</div>
        <div style="font-size:12px;color:#98E2FF;font-weight:800;margin:4px 0;">⚡ 体力 ${m.Stamina}/${MAX_STAMINA} ｜ 🏆 积分 ${(m.Points | 0).toLocaleString()} ｜ ⚔ 战力 ${totalCombatPow.toLocaleString()}</div>
        <div style="font-size:11px;color:#D0C4EC;margin-bottom:8px;">${regenTxt}</div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">
          <button class="btn btn-xs mr-subtab" data-t="0" style="${state.subTab === 0 ? 'background:#9456EC;color:#fff;border-color:#CE9EFF;' : 'background:#382C58;color:#DDD;'}">⚔ 秘境爬塔</button>
          <button class="btn btn-xs mr-subtab" data-t="1" style="${state.subTab === 1 ? 'background:#E49E2A;color:#2E1804;border-color:#FFE288;' : 'background:#382C58;color:#FFE288;'}">🏪 积分商城</button>
        </div>
      </div>
      ${bodyHtml}
    `;

    // 绑定事件
    document.querySelectorAll('.mr-subtab').forEach((b) => { b.onclick = () => { state.subTab = Number(b.dataset.t); render(); }; });
    document.querySelectorAll('.mr-pick-pet').forEach((b) => { b.onclick = () => { m.SelectedPetUid = b.dataset.u; engine.save(); showToast('已切换出战宠物！'); render(); }; });
    document.querySelectorAll('.mr-floor-btn').forEach((b) => { b.onclick = () => { state.selectedFloor = Number(b.dataset.f); render(); }; });

    const startFight = (floor) => {
      if (m.InRun) {
        floor = Math.max(1, Math.min(MAX_FLOOR, (m.RunCurrentFloor | 0) || floor));
      } else {
        if (m.Stamina <= 0) { showToast('体力不足！每 1 小时恢复 1 点，每天 12:00 补满 10 点！'); return; }
        if (m.Stamina === MAX_STAMINA) m.LastStaminaTickUtc = new Date().toISOString();
        m.Stamina--;
        m.InRun = true;
        m.RunCurrentFloor = floor;
        m.RunPendingPoints = 0;
      }
      engine.save();
      const info = getFloorInfo(floor);
      const pPow = Math.max(1500, totalCombatPow);
      const pMaxHp = Math.max(1200, Math.round(pPow * 0.42));
      const eMaxHp = Math.max(1000, Math.round(info.recPower * (info.isBoss ? 0.36 : 0.30)));
      state.battle = {
        info, pet: selPet, petName: selPet && window.TLR_PETS ? window.TLR_PETS.getPetDisplayName(selPet) : '',
        playerPower: pPow,
        player: { hp: pMaxHp, maxHp: pMaxHp, shield: 0, rage: 25 },
        enemy: { hp: eMaxHp, maxHp: eMaxHp, shield: info.floor === 10 ? Math.round(eMaxHp * 0.12) : 0 },
        enemySkillCd: info.isBoss ? 2 : 3,
        turn: 0, finished: false, victory: false, lastLog: null, summary: ''
      };
      if (engine.data.Settings.EnableSound) playBattleBgm(info.isBoss);
      render();
    };

    const btnStart = document.getElementById('btnMrStart');
    if (btnStart) btnStart.onclick = () => startFight(Number(btnStart.dataset.f));
    const btnNext = document.getElementById('btnMrNext');
    if (btnNext) btnNext.onclick = () => startFight(Number(btnNext.dataset.f));
    const btnExit = document.getElementById('btnMrExit');
    if (btnExit) btnExit.onclick = () => { state.battle = null; render(); };
    const btnCashOut = document.getElementById('btnMrCashOut');
    if (btnCashOut) {
      btnCashOut.onclick = () => {
        const earned = Math.max(0, m.RunPendingPoints | 0);
        m.Points = (m.Points | 0) + earned;
        m.RunPendingPoints = 0;
        m.InRun = false;
        m.RunCurrentFloor = 0;
        state.battle = null;
        engine.save();
        if (engine.data.Settings.EnableSound) audio.playTap();
        showToast(`💰 见好就收！已将本轮全部 +${earned.toLocaleString()} 秘境积分落袋为安并安全退出！`);
        render();
      };
    }

    document.querySelectorAll('.mr-turn-btn').forEach((b) => {
      b.onclick = () => {
        executeTurn(engine, state.battle, Number(b.dataset.a));
        if (engine.data.Settings.EnableSound) audio.playOpen(state.battle.victory ? 4 : 2, false, false);
        render();
      };
    });
    const btnSkip = document.getElementById('btnMrSkip');
    if (btnSkip) {
      btnSkip.onclick = () => {
        const b = state.battle;
        while (b && !b.finished && b.turn < 30) {
          const act = b.player.rage >= 100 ? 0 : (b.player.hp < b.player.maxHp * 0.65 ? 1 : (b.turn % 2 === 0 ? 0 : 1));
          executeTurn(engine, b, act);
        }
        if (engine.data.Settings.EnableSound) audio.playOpen(b.victory ? 6 : 0, false, false);
        render();
      };
    }

    const btnRef = document.getElementById('btnMrShopRef');
    if (btnRef) {
      btnRef.onclick = () => {
        const cost = 1000 + (m.ShopRefreshesUsed | 0) * 500;
        if ((m.Points | 0) < cost) { showToast(`积分不足（需要 ${cost.toLocaleString()} 分）！`); return; }
        m.Points -= cost;
        m.ShopRefreshesUsed = (m.ShopRefreshesUsed | 0) + 1;
        const pity = m.ShopRefreshesUsed % 5 === 0;
        rollShopOffers(engine, pity);
        engine.save();
        showToast(pity ? '✨ 第 5 次保底触发：刷出 3 件 BOSS 专属限定！' : '🔄 秘境橱窗已刷新！');
        render();
      };
    }
    document.querySelectorAll('.mr-buy-offer').forEach((b) => {
      b.onclick = () => {
        const off = m.ShopOffers[Number(b.dataset.i)];
        if (!off || off.Purchased) return;
        if ((m.Points | 0) < off.PointPrice) { showToast(`积分不足（需要 ${off.PointPrice.toLocaleString()} 分）！`); return; }
        const def = CAT.ITEM_BY_ID[off.ItemId];
        if (!def) return;
        m.Points -= off.PointPrice;
        off.Purchased = true;
        const isNew = engine._addNormalItem(def.id);
        engine.save();
        engine.checkAchievements(true);
        if (engine.data.Settings.EnableSound) audio.playOpen(def.rarity, false, false);
        showToast(`🎉 兑换【${def.name}】成功${isNew ? ' ★新图鉴!' : ''}！`);
        render();
      };
    });
    document.querySelectorAll('.mr-ex-btn').forEach((b) => {
      b.onclick = () => {
        const k = b.dataset.k;
        const cfg = { coins_1k: [1000, 15000, 0], coins_5k: [5000, 80000, 0], slips_1k: [1000, 0, 120], slips_5k: [5000, 0, 650] }[k];
        if (!cfg) return;
        if ((m.Points | 0) < cfg[0]) { showToast(`积分不足（需要 ${cfg[0].toLocaleString()} 分）！`); return; }
        m.Points -= cfg[0];
        if (cfg[1] > 0) { engine.data.Coins += cfg[1]; engine.data.TotalCoinsEarned += cfg[1]; }
        if (cfg[2] > 0) engine.data.ReimbursementSlipCount = (engine.data.ReimbursementSlipCount | 0) + cfg[2];
        engine.save();
        if (engine.data.Settings.EnableSound) audio.playTap();
        showToast(cfg[1] > 0 ? `💰 换取 ${cfg[1].toLocaleString()} 仿真币成功！` : `🧾 换取 ${cfg[2]} 报销单成功！`);
        render();
      };
    });
  }

  return { ensureMidnight, renderMidnightTab, hasMidnightLordSet, tryProcStaminaRecovery };
})();
