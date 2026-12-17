// 幸运渡鸦 Mobile PWA 核心游戏引擎（100% 兼容 PC 端 SaveData JSON，内置离线巡逻、隐藏主动互动机制、iOS/安卓统一计步与 WebAudio 音效）
window.TLR_ENGINE = (function () {
  const CAT = window.TLR_CATALOG;
  const STORAGE_KEY = 'the_lucky_raven_save_v1';

  const PATROL_INTERVAL_MS = 5 * 60 * 1000; // 每 5 分钟巡逻一次
  const MAX_OFFLINE_PATROLS = 72;           // 单次离线最多补结算 72 轮（6 小时）
  const STEPS_PER_ROLL = 20;                // 每走 20 步触发 1 次礼盒掉落判定（iOS 与安卓完全统一）
  const SHOP_REFRESH_COST = 50;
  const MAX_MANUAL_SHOP_REFRESHES = 10;
  const SHOP_REFRESH_EVERY_BOXES = 30;
  const DRAGON_SCALE_PRICE = 300;
  const REGRET_WATCH_PRICE = 500;
  const LUCKY_CANDLE_PRICE = 60000;
  const POKEMON_SET_SYNTH_BONUS = 10.0;
  const MAX_DRAGON_SCALES_PER_ITEM = 3;
  const MAX_BOGE_STACKS = 3;
  const BOGE_BONUS_PER_STACK = 7.0;
  const BOGE_DOUBLE_DROP_CHANCE = 0.25;
  const RUI_DOUBLE_OPEN_CHANCE = 0.22;
  const SLOT_PITY_RED = 99;
  const SLOT_PITY_PINK = 199;
  const MAX_NORMAL_SHOWCASE = 42;
  const EXPANDED_NORMAL_SHOWCASE = 60;
  const ANIME_TRIO_SYNTH_BONUS = 6.66;
  const MAX_SET_SHOWCASE = 300;
  const MAX_FIGURINE_SHOWCASE = 36;

  const UPGRADE_DIFF = [0.0, 8.0, 2.5, 0.80, 0.25, 0.06, 0.015, 0.002];
  const FORGE_CHANCE = [82.0, 68.0, 55.0, 44.0, 34.0, 25.0, 18.0, 12.0, 8.0, 5.0];

  function uid() {
    return 'xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx'.replace(/x/g, () => Math.floor(Math.random() * 16).toString(16));
  }

  function formatNow(includeSec) {
    const d = new Date();
    const p = (n) => (n < 10 ? '0' + n : '' + n);
    const base = `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
    return includeSec ? `${base}:${p(d.getSeconds())}` : base;
  }

  // ==================== 数值公式（与 PC 端 100% 一致） ====================
  function getMeta(rarity) {
    return CAT.RARITIES[Math.max(0, Math.min(7, rarity | 0))] || CAT.RARITIES[0];
  }

  function getItemStars(lv) {
    if (lv >= 6) return 3;
    if (lv >= 3) return 2;
    return 1;
  }

  function getStarBadge(lv) {
    const s = getItemStars(lv);
    return s >= 3 ? '★★★' : (s === 2 ? '★★' : '');
  }

  function getRoleSetsForItem(itemId) {
    return CAT.ROLE_SETS.filter((s) => s.itemIds.indexOf(itemId) >= 0);
  }

  function isRoleSetItem(itemId) {
    return getRoleSetsForItem(itemId).length > 0;
  }

  function isFigurineItem(itemId) {
    const it = CAT.ITEM_BY_ID[itemId];
    if (!it) return false;
    return it.theme === '手办' || (it.name && it.name.indexOf('手办') >= 0);
  }

  function getRoleSetLabelForItem(itemId) {
    return getRoleSetsForItem(itemId).map((s) => s.name).join(' / ');
  }

  function getEnhancedValue(item, lv) {
    if (!item) return 0;
    if (!lv || lv <= 0) return item.price;
    let mult = 1.0 + 0.35 * lv + 0.08 * lv * lv;
    const st = getItemStars(lv);
    if (st === 2) mult *= 1.15;
    else if (st >= 3) mult *= 1.35;
    return Math.round(item.price * mult);
  }

  // 防无限刷仿真币：强化物品售出折旧回收价
  function getSellBaseValue(item, lv) {
    if (!item) return 0;
    if (!lv || lv <= 0) return item.price;
    const capped = Math.min(7, lv);
    return Math.round(item.price * (1.0 + 0.05 * capped));
  }

  function getDisassembleSlips(rarity, lv) {
    const table = [1, 2, 5, 12, 30, 80, 180, 400];
    const base = table[Math.max(0, Math.min(7, rarity | 0))] || 1;
    const bonus = lv > 0 ? Math.min(16, lv * 2) : 0;
    return base + bonus;
  }

  function getForgeSlipCost(rarity, curLv) {
    const baseTable = [1, 2, 4, 8, 16, 35, 70, 120];
    const base = baseTable[Math.max(0, Math.min(7, rarity | 0))] || 1;
    const lv = Math.max(0, curLv | 0);
    const mults = [1.0, 1.5, 2.2, 3.2, 4.5, 6.0, 8.0, 10.0];
    const m = lv < mults.length ? mults[lv] : (10.0 + (lv - 7) * 2.5);
    return Math.max(1, Math.round(base * m));
  }

  function getEnhancedSynthSuccessChance(targetLv) {
    if (targetLv <= 4) return 80.0;
    if (targetLv === 5) return 72.0;
    if (targetLv === 6) return 64.0;
    if (targetLv === 7) return 55.0;
    if (targetLv === 8) return 46.0;
    return 38.0;
  }

  function getShopBuyPrice(item) {
    if (!item) return 0;
    let p = Math.ceil(item.price * 1.25);
    if (p <= item.price) p = item.price + 1;
    return p;
  }

  function applyGoldSellBonus(val) {
    if (val <= 0) return 0;
    const b = Math.round(val * 1.15);
    return b > val ? b : val + 1;
  }

  function createDefaultSave() {
    return {
      SchemaVersion: 5,
      Coins: 0,
      TotalInteractions: 0,
      TotalBoxesDropped: 0,
      TotalBoxesOpened: 0,
      TotalCoinsEarned: 0,
      LastShopRefreshUtc: new Date().toISOString(),
      BoxesOpenedSinceShopRefresh: 0,
      ManualShopRefreshCount: 0,
      DragonScaleCount: 0,
      RegretWatchCount: 0,
      LuckyCandleCount: 0,
      ShopSpecialItemType: 0,
      ReimbursementSlipCount: 0,
      PinkVoucherCount: 0,
      BlackVoucherCount: 0,
      ShopHasDragonScale: false,
      ShopDragonScalePurchased: false,
      LastFailure: null,
      SlotTotalSpins: 0,
      SlotPityRed: 0,
      SlotPityPink: 0,
      SlotTargetRedItemId: '',
      SlotTargetPinkItemId: '',
      SlotWishItemId: '',
      PermanentCabbageForgeBonus: false,
      ClaimedV280WinterGift: false,
      LastClaimedUpdateRewardVersion: '',
      LastSeenNoticeVersion: '',
      SelectedRavenSkin: '',
      ShowcaseSetDedupDone: false,
      MobilePatrolLastUtc: new Date().toISOString(),
      MobileTotalSteps: 0,
      PendingBoxes: [],
      Inventory: [],
      ForgedItems: [],
      ShowcaseItems: [],
      Achievements: [],
      Codex: [],
      ShopOffers: [],
      Casino: {
        InSession: false, Chips: 0, WonChips: 0, WinStreak: 0, BestWinStreak: 0,
        ShopRefreshesUsed: 0, TotalShopRefreshesLifetime: 0,
        HippoWins: 0, VultureWins: 0, SnakeWins: 0, DoveWins: 0,
        WesternRangerRewardClaimed: false, GamblingGodStreakAwarded: false,
        PawnedItems: [], ShopOffers: [], ActiveDebtNote: null
      },
      DailyQuests: { DateKey: '', BoxesUsed: 0, CasinoGames: 0, SynthsDone: 0, SlotSpins: 0, MidnightWins: 0, ClaimedIds: [] },
      Settings: {
        DropChancePercent: 1.0,
        ShowDropToast: true,
        EnableSound: true,
        MinimizeToTrayOnClose: true
      }
    };
  }

  function normalizeSave(raw) {
    const def = createDefaultSave();
    const d = Object.assign({}, def, raw || {});
    d.SchemaVersion = 5;
    d.Coins = Math.max(0, Number(d.Coins) || 0);
    d.TotalInteractions = Math.max(0, Number(d.TotalInteractions) || 0);
    d.TotalBoxesDropped = Math.max(0, Number(d.TotalBoxesDropped) || 0);
    d.TotalBoxesOpened = Math.max(0, Number(d.TotalBoxesOpened) || 0);
    d.TotalCoinsEarned = Math.max(0, Number(d.TotalCoinsEarned) || 0);
    d.BoxesOpenedSinceShopRefresh = Math.max(0, Number(d.BoxesOpenedSinceShopRefresh) || 0);
    d.DragonScaleCount = Math.max(0, Number(d.DragonScaleCount) || 0);
    d.RegretWatchCount = Math.max(0, Number(d.RegretWatchCount) || 0);
    d.ShopSpecialItemType = (d.ShopSpecialItemType === 1 || d.ShopSpecialItemType === 2 || d.ShopSpecialItemType === 3) ? d.ShopSpecialItemType : (d.ShopHasDragonScale ? 1 : 0);
    d.ReimbursementSlipCount = Math.max(0, Number(d.ReimbursementSlipCount) || 0);
    d.PinkVoucherCount = Math.max(0, Number(d.PinkVoucherCount) || 0);
    d.BlackVoucherCount = Math.max(0, Number(d.BlackVoucherCount) || 0);
    if (!d.LastFailure || !Array.isArray(d.LastFailure.RestoredItems)) d.LastFailure = null;
    d.SlotTotalSpins = Math.max(0, Number(d.SlotTotalSpins) || 0);
    d.SlotPityRed = Math.max(0, Number(d.SlotPityRed) || 0);
    d.SlotPityPink = Math.max(0, Number(d.SlotPityPink) || 0);
    d.MobileTotalSteps = Math.max(0, Number(d.MobileTotalSteps) || 0);
    d.PendingBoxes = Array.isArray(d.PendingBoxes) ? d.PendingBoxes : [];
    d.Inventory = Array.isArray(d.Inventory) ? d.Inventory : [];
    d.ForgedItems = Array.isArray(d.ForgedItems) ? d.ForgedItems : [];
    d.ShowcaseItems = Array.isArray(d.ShowcaseItems) ? d.ShowcaseItems : [];
    d.Achievements = Array.isArray(d.Achievements) ? d.Achievements : [];
    d.Codex = Array.isArray(d.Codex) ? d.Codex : [];
    d.ShopOffers = Array.isArray(d.ShopOffers) ? d.ShopOffers : [];
    d.Casino = Object.assign({}, def.Casino, d.Casino || {});
    d.Casino.PawnedItems = Array.isArray(d.Casino.PawnedItems) ? d.Casino.PawnedItems : [];
    d.Casino.ShopOffers = Array.isArray(d.Casino.ShopOffers) ? d.Casino.ShopOffers : [];
    d.DailyQuests = Object.assign({}, def.DailyQuests, d.DailyQuests || {});
    d.DailyQuests.ClaimedIds = Array.isArray(d.DailyQuests.ClaimedIds) ? d.DailyQuests.ClaimedIds : [];
    d.Settings = Object.assign({}, def.Settings, d.Settings || {});
    d.SchemaVersion = 6;
    d.Settings.DropChancePercent = 1.0;
    if (!d.MobilePatrolLastUtc) d.MobilePatrolLastUtc = new Date().toISOString();
    return d;
  }

  // ==================== Web Audio API 内存合成音效 ====================
  const CozyAudio = (function () {
    let ctx = null;
    function getCtx() {
      if (!ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (AC) ctx = new AC();
      }
      if (ctx && ctx.state === 'suspended') {
        try { ctx.resume(); } catch (e) {}
      }
      return ctx;
    }
    function tone(freq, startOff, dur, gainVal, type) {
      const c = getCtx();
      if (!c) return;
      const now = c.currentTime + startOff;
      const osc = c.createOscillator();
      const g = c.createGain();
      osc.type = type || 'triangle';
      osc.frequency.setValueAtTime(freq, now);
      g.gain.setValueAtTime(0.0001, now);
      g.gain.exponentialRampToValueAtTime(Math.max(0.001, gainVal), now + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
      osc.connect(g);
      g.connect(c.destination);
      osc.start(now);
      osc.stop(now + dur + 0.02);
    }
    return {
      playDrop(rarity, epic, coolRui, isDouble) {
        if (isDouble) {
          [392, 523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((f, i) => tone(f, i * 0.075, 0.26, 0.14, coolRui ? 'sawtooth' : 'triangle'));
          return;
        }
        if (coolRui) {
          [440, 554.37, 659.25, 880, 1174.66].forEach((f, i) => tone(f, i * 0.07, 0.25, 0.12, 'sawtooth'));
          return;
        }
        const notes = rarity >= 4 ? [587.3, 740, 880, 1174.7] : (rarity >= 2 ? [523.25, 659.25, 784] : [523.25, 659.25]);
        notes.forEach((f, i) => tone(f, i * 0.07, epic ? 0.36 : 0.24, epic ? 0.15 : 0.12, epic ? 'sawtooth' : 'triangle'));
      },
      playOpen(rarity, softHao, coolRui) {
        const t = coolRui ? 'sawtooth' : (softHao ? 'sine' : 'triangle');
        const notes = rarity >= 6 ? [440, 523.25, 659.25, 784, 1046.5, 1318.5]
                    : rarity >= 4 ? [392, 493.9, 587.3, 784, 1046.5]
                    : [523.25, 659.25, 784, 987.8];
        notes.forEach((f, i) => tone(f, i * 0.075, softHao ? 0.42 : 0.30, softHao ? 0.10 : 0.13, t));
      },
      playCoin() {
        tone(987.77, 0, 0.18, 0.11, 'sine');
        tone(1318.51, 0.06, 0.26, 0.12, 'sine');
      },
      playForge(ok, shielded) {
        if (ok) {
          [698.5, 1046.5, 1396.9].forEach((f, i) => tone(f, i * 0.08, 0.30, 0.13, 'triangle'));
        } else if (shielded) {
          [392, 523.25, 659.25].forEach((f, i) => tone(f, i * 0.09, 0.28, 0.11, 'sine'));
        } else {
          tone(250, 0, 0.20, 0.13, 'sawtooth');
          tone(160, 0.14, 0.26, 0.12, 'sawtooth');
        }
      },
      playTap() {
        tone(540 + Math.random() * 140, 0, 0.08, 0.07, 'sine');
      },
      playAchievementBgm(style) {
        const c = getCtx();
        if (!c) return;
        const playVoice = (freq, startOff, dur, gainVal, mode) => {
          const now = c.currentTime + startOff;
          const filter = c.createBiquadFilter();
          filter.type = 'lowpass';
          filter.frequency.setValueAtTime(
            mode === 'organ' ? 1900
            : (mode === 'whistle' ? 2800
            : (mode === 'twang' ? 3800
            : (mode === 'harp' ? 4200
            : (mode === 'bigband' || mode === 'brass' ? 2600 : 3400)))), now);
          const g = c.createGain();
          g.gain.setValueAtTime(0.0001, now);
          const atk = mode === 'choir' ? 0.12 : (mode === 'whistle' ? 0.055 : (mode === 'organ' ? 0.05 : (mode === 'twang' || mode === 'harp' ? 0.008 : 0.018)));
          g.gain.exponentialRampToValueAtTime(Math.max(0.001, gainVal), now + atk);
          g.gain.exponentialRampToValueAtTime(Math.max(0.0008, gainVal * (mode === 'twang' ? 0.28 : 0.62)), now + dur * 0.72);
          g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
          filter.connect(g);
          g.connect(c.destination);
          const mults = mode === 'organ' ? [[1, 'sawtooth'], [2, 'triangle']]
                      : mode === 'choir' ? [[1, 'triangle'], [1.004, 'sine']]
                      : mode === 'bell' ? [[1, 'sine'], [2.75, 'sine']]
                      : mode === 'whistle' ? [[1, 'sine'], [2, 'sine']]
                      : mode === 'twang' ? [[1, 'triangle'], [2, 'sawtooth']]
                      : mode === 'harp' ? [[1, 'sine'], [2, 'triangle']]
                      : mode === 'bigband' ? [[1, 'sawtooth'], [1.004, 'sawtooth']]
                      : [[1, 'sawtooth'], [1.003, 'triangle']];
          mults.forEach(([m, t], idx) => {
            const osc = c.createOscillator();
            osc.type = t;
            osc.frequency.setValueAtTime(freq * m, now);
            if (mode === 'whistle' && idx === 0) {
              const lfo = c.createOscillator();
              const lg = c.createGain();
              lfo.frequency.setValueAtTime(5.8, now);
              lg.gain.setValueAtTime(freq * 0.012, now);
              lfo.connect(lg); lg.connect(osc.frequency);
              lfo.start(now); lfo.stop(now + dur + 0.05);
            }
            const og = c.createGain();
            og.gain.value = idx === 0 ? 0.72 : (mode === 'whistle' ? 0.14 : 0.28);
            osc.connect(og);
            og.connect(filter);
            osc.start(now);
            osc.stop(now + dur + 0.05);
          });
        };
        const scores = {
          CasinoKingTheme: [
            [65.41,0,0.55,0.13,'bigband'],[77.78,0.50,0.45,0.12,'bigband'],[87.31,0.95,0.50,0.12,'bigband'],[98,1.45,0.60,0.13,'bigband'],
            [103.83,2.05,0.55,0.13,'bigband'],[98,2.60,0.55,0.13,'bigband'],
            [261.63,0.05,0.32,0.12,'bigband'],[311.13,0.32,0.26,0.12,'bigband'],[392,0.55,0.45,0.13,'bigband'],[466.16,0.98,0.26,0.12,'bigband'],
            [392,1.22,0.25,0.11,'bigband'],[523.25,1.48,0.52,0.14,'bigband'],[622.25,2.08,0.32,0.13,'bigband'],[587.33,2.38,0.26,0.12,'bigband'],
            [523.25,2.62,0.28,0.12,'bigband'],[587.33,2.88,0.32,0.13,'bigband'],
            [65.41,3.22,1.95,0.14,'organ'],[261.63,3.22,1.85,0.11,'bigband'],[622.25,3.24,1.75,0.12,'bigband'],[783.99,3.26,1.70,0.11,'bigband'],[1046.5,3.45,1.45,0.09,'harp']
          ],
          WesternRangerTheme: [
            [146.83,0,0.40,0.11,'twang'],[220,0.32,0.32,0.09,'twang'],[146.83,0.55,0.38,0.11,'twang'],[174.61,0.95,0.38,0.10,'twang'],
            [130.81,1.30,0.42,0.11,'twang'],[196,1.65,0.35,0.09,'twang'],[116.54,1.98,0.45,0.11,'twang'],[110,2.42,0.50,0.12,'twang'],[146.83,2.90,0.45,0.11,'twang'],
            [440,0.18,0.22,0.12,'whistle'],[587.33,0.40,0.48,0.14,'whistle'],[440,0.88,0.36,0.12,'whistle'],
            [349.23,1.26,0.24,0.11,'whistle'],[392,1.50,0.24,0.12,'whistle'],[440,1.74,0.46,0.13,'whistle'],
            [523.25,2.22,0.26,0.13,'whistle'],[466.16,2.48,0.24,0.12,'whistle'],[440,2.72,0.28,0.12,'whistle'],
            [392,3.00,0.22,0.11,'whistle'],[349.23,3.22,0.22,0.11,'whistle'],[329.63,3.44,0.24,0.11,'whistle'],
            [73.42,3.68,1.70,0.12,'organ'],[293.66,3.68,1.60,0.12,'whistle'],[440,3.70,1.50,0.10,'twang'],[587.33,3.84,1.40,0.10,'twang'],[739.99,4.02,1.25,0.08,'bell']
          ],
          GamblingGodTheme: [
            [110,0,0.28,0.13,'bigband'],[110,0.28,0.16,0.11,'bigband'],[110,0.45,0.30,0.13,'bigband'],[130.81,0.80,0.35,0.13,'bigband'],
            [146.83,1.20,0.40,0.13,'bigband'],[164.81,1.65,0.45,0.14,'bigband'],
            [440,0.02,0.32,0.12,'brass'],[440,0.36,0.18,0.11,'brass'],[523.25,0.56,0.26,0.12,'brass'],[587.33,0.84,0.32,0.13,'brass'],
            [659.25,1.22,0.40,0.13,'bigband'],[783.99,1.68,0.26,0.13,'bigband'],[659.25,1.96,0.24,0.12,'bigband'],[880,2.22,0.55,0.14,'bigband'],
            [783.99,2.82,0.24,0.12,'brass'],[880,3.06,0.24,0.12,'brass'],
            [110,3.32,1.80,0.14,'organ'],[1046.5,3.32,1.70,0.13,'bigband'],[1318.51,3.38,1.55,0.09,'bell']
          ],
          AnimeTrioTheme: [
            [164.81,0,0.90,0.11,'brass'],[659.25,0,0.16,0.12,'twang'],[587.33,0.16,0.16,0.11,'twang'],[493.88,0.32,0.16,0.11,'twang'],
            [440,0.48,0.16,0.10,'twang'],[493.88,0.64,0.16,0.12,'twang'],[587.33,0.80,0.18,0.12,'twang'],[659.25,0.98,0.34,0.13,'brass'],
            [196,1.38,1.10,0.12,'bigband'],[392,1.40,0.20,0.12,'brass'],[493.88,1.60,0.20,0.12,'brass'],[587.33,1.80,0.22,0.13,'brass'],
            [783.99,2.02,0.34,0.14,'bigband'],[739.99,2.36,0.18,0.12,'bigband'],[783.99,2.54,0.20,0.12,'bigband'],[880,2.74,0.36,0.14,'bigband'],
            [98,3.15,1.90,0.14,'organ'],[987.77,3.18,1.70,0.13,'bigband'],[1174.66,3.26,1.60,0.11,'brass'],[1567.98,3.38,1.50,0.09,'harp']
          ],
          LaobingTrilogyTheme: [
            [174.61,0,0.30,0.11,'twang'],[220,0.32,0.30,0.11,'twang'],[261.63,0.64,0.30,0.11,'twang'],[220,0.96,0.30,0.11,'twang'],
            [523.25,0.02,0.22,0.12,'bigband'],[587.33,0.24,0.18,0.11,'bigband'],[698.46,0.44,0.32,0.13,'bigband'],
            [587.33,0.80,0.18,0.11,'twang'],[698.46,1.00,0.22,0.12,'bigband'],[783.99,1.26,0.34,0.13,'bigband'],[880,1.64,0.38,0.13,'bigband'],
            [783.99,2.06,0.20,0.11,'harp'],[698.46,2.30,0.22,0.12,'bigband'],
            [174.61,2.58,1.70,0.13,'organ'],[1046.5,2.58,1.60,0.12,'bigband'],[1396.91,2.70,1.45,0.09,'bell']
          ],
          GroupMeetingAnthem: [
            [116.54,0,1.45,0.12,'organ'],[233.08,0,1.4,0.09,'choir'],[466.16,0.04,0.34,0.11,'brass'],[587.33,0.34,0.34,0.11,'brass'],
            [698.46,0.66,0.5,0.12,'brass'],[155.56,1.20,1.25,0.11,'organ'],[622.25,1.24,0.45,0.11,'brass'],[698.46,1.66,0.45,0.12,'brass'],
            [783.99,2.08,0.48,0.12,'brass'],[116.54,2.55,1.95,0.13,'organ'],[293.66,2.55,1.9,0.10,'choir'],[932.33,2.58,1.8,0.12,'brass'],[1396.91,2.78,1.5,0.07,'bell']
          ],
          HeroicMarch: [
            [146.83,0,1.3,0.12,'organ'],[220,0,1.25,0.09,'organ'],[293.66,0,0.34,0.11,'brass'],[293.66,0.32,0.18,0.10,'brass'],
            [369.99,0.48,0.42,0.11,'brass'],[440,0.88,0.5,0.12,'brass'],[110,1.25,1.3,0.11,'organ'],[587.33,1.32,0.42,0.12,'brass'],
            [554.37,1.72,0.28,0.10,'brass'],[587.33,1.98,0.36,0.11,'brass'],[659.25,2.32,0.45,0.12,'brass'],
            [146.83,2.70,1.8,0.13,'organ'],[293.66,2.70,1.75,0.10,'choir'],[739.99,2.72,1.6,0.11,'brass'],[1174.66,2.85,1.4,0.07,'bell']
          ],
          RoyalGoldenChime: [
            [98,0,1.6,0.12,'organ'],[196,0,1.5,0.09,'choir'],[783.99,0.02,0.7,0.09,'bell'],[987.77,0.18,0.7,0.09,'bell'],
            [1174.66,0.34,0.85,0.10,'bell'],[392,0.56,0.65,0.11,'brass'],[493.88,0.95,0.65,0.11,'brass'],
            [130.81,1.38,1.25,0.11,'organ'],[587.33,1.42,0.55,0.11,'brass'],[659.25,1.88,0.65,0.11,'brass'],
            [98,2.45,1.95,0.13,'organ'],[293.66,2.45,1.85,0.10,'choir'],[783.99,2.48,1.7,0.11,'brass'],[1567.98,2.72,1.5,0.07,'bell']
          ],
          GrandOverture: [
            [87.31,0,1.45,0.12,'organ'],[174.61,0,1.4,0.10,'brass'],[349.23,0.06,0.45,0.11,'brass'],[440,0.45,0.45,0.11,'brass'],
            [523.25,0.84,0.6,0.12,'brass'],[116.54,1.38,1.15,0.11,'organ'],[466.16,1.40,0.5,0.10,'choir'],[587.33,1.80,0.5,0.11,'brass'],
            [659.25,2.22,0.42,0.11,'brass'],[87.31,2.58,1.9,0.13,'organ'],[698.46,2.60,1.7,0.12,'brass'],[1046.5,2.66,1.45,0.08,'bell']
          ],
          PolarAuroraHymn: [
            [82.41,0,1.8,0.11,'organ'],[164.81,0,1.8,0.10,'choir'],[246.94,0.08,1.4,0.09,'choir'],[659.25,0.24,0.85,0.08,'bell'],
            [783.99,0.55,0.85,0.08,'bell'],[987.77,0.90,1.0,0.08,'bell'],[130.81,1.45,1.35,0.11,'organ'],[523.25,1.48,0.65,0.11,'brass'],
            [587.33,2.00,0.6,0.11,'brass'],[98,2.55,2.0,0.13,'organ'],[196,2.55,1.95,0.10,'choir'],[783.99,2.58,1.8,0.11,'brass'],[1567.98,2.8,1.5,0.07,'bell']
          ],
          CosmicLaunchAnthem: [
            [110,0,1.5,0.12,'organ'],[220,0,0.55,0.10,'brass'],[329.63,0.32,0.45,0.10,'brass'],[440,0.64,0.45,0.11,'brass'],
            [523.25,0.96,0.45,0.11,'brass'],[146.83,1.30,1.15,0.11,'organ'],[587.33,1.34,0.45,0.11,'brass'],[659.25,1.74,0.55,0.11,'brass'],
            [164.81,2.20,0.65,0.11,'organ'],[783.99,2.24,0.45,0.11,'brass'],[110,2.62,1.95,0.13,'organ'],[220,2.62,1.9,0.10,'choir'],
            [880,2.64,1.8,0.12,'brass'],[1108.73,2.70,1.65,0.09,'choir'],[1318.51,2.82,1.55,0.08,'bell']
          ],
          GrayFogCathedral: [
            [73.42,0,2.45,0.12,'organ'],[146.83,0,2.35,0.09,'choir'],
            [293.66,0.06,0.90,0.11,'harp'],[349.23,0.26,0.90,0.11,'harp'],[440,0.46,0.95,0.12,'harp'],[554.37,0.66,1.05,0.12,'harp'],
            [587.33,0.88,1.15,0.13,'harp'],[1174.66,0.88,1.35,0.07,'bell'],[698.46,1.12,1.10,0.12,'harp'],[659.25,1.38,1.00,0.11,'harp'],[554.37,1.62,1.00,0.10,'harp'],
            [116.54,1.92,1.45,0.12,'organ'],[466.16,1.96,1.25,0.10,'choir'],[587.33,2.04,0.95,0.11,'harp'],[698.46,2.28,0.95,0.11,'harp'],[880,2.52,1.05,0.12,'harp'],[830.61,2.84,0.85,0.10,'choir'],
            [73.42,3.38,2.15,0.14,'organ'],[293.66,3.38,2.05,0.10,'choir'],[739.99,3.40,1.90,0.12,'harp'],[880,3.54,1.80,0.11,'harp'],[1174.66,3.68,1.75,0.09,'bell']
          ],
          RavenKingCoronation: [
            [65.41,0,1.65,0.13,'organ'],[130.81,0,1.6,0.11,'organ'],[261.63,0.02,0.38,0.11,'brass'],[392,0.36,0.38,0.11,'brass'],
            [523.25,0.70,0.65,0.12,'brass'],[659.25,0.72,0.7,0.10,'choir'],[116.54,1.35,1.15,0.12,'organ'],[587.33,1.38,0.5,0.11,'brass'],
            [698.46,1.85,0.55,0.12,'brass'],[98,2.35,0.65,0.12,'organ'],[783.99,2.38,0.55,0.12,'brass'],[987.77,2.45,0.55,0.09,'bell'],
            [65.41,2.90,2.1,0.14,'organ'],[523.25,2.92,2.0,0.11,'choir'],[1046.5,2.94,1.9,0.12,'brass'],[1318.51,3.00,1.8,0.10,'choir'],[1567.98,3.10,1.7,0.08,'bell']
          ],
          SymphonicFanfare: [
            [130.81,0,1.5,0.12,'organ'],[196,0,1.45,0.10,'choir'],[392,0.04,0.36,0.11,'brass'],[523.25,0.36,0.42,0.12,'brass'],
            [659.25,0.76,0.52,0.12,'brass'],[87.31,1.26,1.25,0.12,'organ'],[698.46,1.28,0.55,0.12,'brass'],[783.99,1.80,0.65,0.12,'brass'],
            [130.81,2.40,1.95,0.13,'organ'],[261.63,2.40,1.9,0.10,'choir'],[1046.5,2.42,1.75,0.12,'brass'],[1567.98,2.60,1.55,0.08,'bell']
          ]
        };
        const seq = scores[style] || scores.SymphonicFanfare;
        seq.forEach(([f, st, du, gv, md]) => playVoice(f, st, du, gv, md));
      }
    };
  })();

  // ==================== 游戏状态引擎实例 ====================
  class MobileGameEngine {
    constructor() {
      this.data = createDefaultSave();
      this.recentTaps = []; // 隐藏机制：追踪最近 120 秒内主动互动频率
      this.stepBuffer = 0;  // 距离下一次走路判定已累计的步数
      this.listeners = [];
      this.achievementListeners = [];
      this.load();
    }

    onChange(fn) { this.listeners.push(fn); }
    onAchievementUnlocked(fn) { this.achievementListeners.push(fn); }
    emit() {
      this.evaluateAchievements(true);
      this.listeners.forEach((fn) => { try { fn(); } catch (e) {} });
    }

    getAchievementMap() {
      const map = {};
      (this.data.Achievements || []).forEach((r) => { if (r && r.Id && !map[r.Id]) map[r.Id] = r; });
      return map;
    }

    getUnlockedAchievementCount() {
      return Object.keys(this.getAchievementMap()).length;
    }

    evaluateAchievements(fireEvents) {
      if (!Array.isArray(this.data.Achievements)) this.data.Achievements = [];
      const unlocked = {};
      this.data.Achievements.forEach((r) => { if (r && r.Id) unlocked[r.Id] = true; });
      const codexSet = {};
      (this.data.Codex || []).forEach((c) => { if (c && c.ItemId) codexSet[c.ItemId] = true; });
      const sc = this.evaluateShowcase();
      const cas = this.data.Casino || {};

      // 1.0 成就（精准按 1.0 原始 297 件图鉴 & 9 套判定，暂不冻结！）
      const v1Ids = CAT.V1_CODEX_IDS || CAT.ITEMS.map((x) => x.id);
      const allCodexV1 = v1Ids.every((id) => !!codexSet[id]);
      const allSetsV1 = sc.HasLaoBing1 && sc.HasLaoBing2 && sc.HasHaoSet && sc.HasChenSet
        && sc.HasBogeSet && sc.HasRuiSet && sc.HasPengSet && sc.HasCabbageSet && sc.HasGoldSet;
      const coins100k = (this.data.Coins || 0) >= 100000;
      const slips2000 = (this.data.ReimbursementSlipCount || 0) >= 2000;
      const northeast = sc.HasBogeSet && sc.HasRuiSet;
      const tigers = sc.HasRuiSet && sc.HasHaoSet && sc.HasChenSet;
      const allTarot = (CAT.TAROT_IDS || []).length > 0 && CAT.TAROT_IDS.every((tid) => !!codexSet[tid]);
      const groupMeeting = sc.HasLaoBing1 && sc.HasLaoBing2 && sc.HasHaoSet && sc.HasChenSet
        && sc.HasBogeSet && sc.HasRuiSet && sc.HasPengSet;

      const nowStr = formatNow(true);
      const newly = [];
      const grant = (id, ok) => {
        if (!ok || unlocked[id]) return;
        const def = CAT.ACHIEVEMENT_BY_ID && CAT.ACHIEVEMENT_BY_ID[id];
        if (!def) return;
        this.data.Achievements.push({ Id: id, UnlockedAt: nowStr });
        unlocked[id] = true;
        newly.push(def);
      };

      grant('ach_codex_1', allCodexV1);
      grant('ach_sets_1', allSetsV1);
      grant('ach_coins_100k', coins100k);
      grant('ach_slips_2000', slips2000);
      grant('ach_northeast_1', northeast);
      grant('ach_aerospace_tigers', tigers);
      grant('ach_tarot_club', allTarot);
      grant('ach_group_meeting', groupMeeting);

      const allOthersV1 = (CAT.ACHIEVEMENTS || []).filter((a) => a.versionTag === '1.0' && a.id !== 'ach_raven_king_1').every((a) => !!unlocked[a.id]);
      grant('ach_raven_king_1', allOthersV1);

      // 2.0 时代全新成就
      const allCodexV2 = CAT.ITEMS.every((it) => !!codexSet[it.id]);
      const allSetsV2 = allSetsV1 && sc.HasLaoBing3 && sc.HasTarotClubSet && sc.HasCasinoKingSet;
      const gambleGod = (cas.BestWinStreak || 0) >= 5 || (cas.WinStreak || 0) >= 5;
      const westRanger = (cas.HippoWins || 0) >= 6 && (cas.VultureWins || 0) >= 6 && (cas.SnakeWins || 0) >= 6 && (cas.DoveWins || 0) >= 6;
      const laobingTrilogy = sc.HasLaoBing1 && sc.HasLaoBing2 && sc.HasLaoBing3;
      const animeTrio = sc.HasNinjaGodSet && sc.HasPirateKingSet && sc.HasDeltaOpsSet;
      const superDruid = window.TLR_PETS && window.TLR_PETS.checkSuperDruidCondition ? window.TLR_PETS.checkSuperDruidCondition(this) : false;
      const strongestPerson = !!(this.data.Midnight && (this.data.Midnight.HighestClearedFloor | 0) >= 30);

      grant('ach_codex_2', allCodexV2);
      grant('ach_sets_2', allSetsV2);
      grant('ach_gamble_god', gambleGod);
      grant('ach_west_ranger', westRanger);
      grant('ach_casino_king', sc.HasCasinoKingSet);
      grant('ach_laobing_trilogy', laobingTrilogy);
      grant('ach_anime_trio', animeTrio);
      grant('ach_super_druid', superDruid);
      grant('ach_strongest_person', strongestPerson);

      const allOthersV2 = (CAT.ACHIEVEMENTS || []).filter((a) => a.versionTag === '2.0' && a.id !== 'ach_raven_king_2').every((a) => !!unlocked[a.id]);
      grant('ach_raven_king_2', allOthersV2);

      if (newly.length > 0) {
        this.save();
        if (fireEvents) {
          newly.forEach((def) => {
            this.achievementListeners.forEach((fn) => { try { fn(def); } catch (e) {} });
          });
        }
      }
      return newly;
    }

    load() {
      let isFirst = false;
      try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (!raw) {
          isFirst = true;
          this.data = createDefaultSave();
        } else {
          this.data = normalizeSave(JSON.parse(raw));
        }
      } catch (e) {
        isFirst = true;
        this.data = createDefaultSave();
      }
      if (isFirst) {
        this._createBox(0, '渡鸦初遇赠礼');
      }
      if (this.data.ShopOffers.length !== 3) {
        this._refreshShop();
      }
      this._deduplicateShowcaseSetItems();
      this._forceRefundIfCasinoClosed();
      this.evaluateAchievements(false);
      this.save();
    }

    _forceRefundIfCasinoClosed() {
      if (!CAT.CASINO_CLOSED) return;
      const c = this.data.Casino;
      if (!c || !c.InSession) return;
      (c.PawnedItems || []).forEach((p) => {
        if (!p || p.Redeemed) return;
        if (p.Uid || (p.EnhanceLevel || 0) > 0 || p.ChenFreeShieldUsed || (p.DragonScaleShieldsUsed || 0) > 0 || (p.BogeSuccessStacks || 0) > 0 || p.RegretWatchUsed) {
          this.data.ForgedItems.push({
            Uid: p.Uid || uid(), ItemId: p.ItemId, EnhanceLevel: p.EnhanceLevel || 0,
            ChenFreeShieldUsed: !!p.ChenFreeShieldUsed, DragonScaleShieldsUsed: p.DragonScaleShieldsUsed || 0,
            BogeSuccessStacks: p.BogeSuccessStacks || 0, RegretWatchUsed: !!p.RegretWatchUsed
          });
        } else {
          this._addNormalItem(p.ItemId);
        }
        p.Redeemed = true;
      });
      if ((c.Chips || 0) > 0) {
        this.data.Coins += c.Chips;
        this.data.TotalCoinsEarned += c.Chips;
      }
      c.InSession = false; c.Chips = 0; c.WonChips = 0; c.WinStreak = 0; c.ShopRefreshesUsed = 0; c.PawnedItems = []; c.ShopOffers = [];
    }

    _deduplicateShowcaseSetItems() {
      if (this.data.ShowcaseSetDedupDone) return;
      this.data.ShowcaseSetDedupDone = true;
      const list = this.data.ShowcaseItems || [];
      if (list.length === 0) return;
      const byId = {};
      list.forEach((e, idx) => {
        if (isFigurineItem(e.ItemId) || !isRoleSetItem(e.ItemId)) return;
        if (!byId[e.ItemId]) byId[e.ItemId] = [];
        byId[e.ItemId].push(idx);
      });
      const toReturn = {};
      Object.keys(byId).forEach((id) => {
        const idxs = byId[id];
        if (idxs.length <= 1) return;
        let keepIdx = idxs[0];
        let bestLv = list[keepIdx].EnhanceLevel || 0;
        for (let j = 1; j < idxs.length; j++) {
          const lv = list[idxs[j]].EnhanceLevel || 0;
          if (lv > bestLv) { bestLv = lv; keepIdx = idxs[j]; }
        }
        idxs.forEach((idx) => { if (idx !== keepIdx) toReturn[idx] = true; });
      });
      if (Object.keys(toReturn).length > 0) {
        const kept = [];
        list.forEach((e, idx) => {
          if (toReturn[idx]) {
            if ((e.EnhanceLevel || 0) > 0 || e.ChenFreeShieldUsed || (e.DragonScaleShieldsUsed || 0) > 0 || (e.BogeSuccessStacks || 0) > 0 || e.RegretWatchUsed) {
              this.data.ForgedItems.push({
                Uid: e.Uid || uid(), ItemId: e.ItemId, EnhanceLevel: e.EnhanceLevel || 0,
                ChenFreeShieldUsed: !!e.ChenFreeShieldUsed, DragonScaleShieldsUsed: e.DragonScaleShieldsUsed || 0,
                BogeSuccessStacks: e.BogeSuccessStacks || 0, RegretWatchUsed: !!e.RegretWatchUsed
              });
            } else {
              this._addNormalItem(e.ItemId);
            }
          } else {
            kept.push(e);
          }
        });
        this.data.ShowcaseItems = kept;
      }
    }

    save() {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(this.data));
      } catch (e) {}
    }

    // ==================== 存档互通（PC↔PC / 手机↔电脑） ====================
    exportSaveJson() {
      this.save();
      return JSON.stringify(this.data);
    }

    exportSaveCode() {
      const json = this.exportSaveJson();
      const utf8Bytes = new TextEncoder().encode(json);
      let bin = '';
      for (let i = 0; i < utf8Bytes.length; i++) bin += String.fromCharCode(utf8Bytes[i]);
      return 'TLR_SAVE:' + btoa(bin);
    }

    importSaveText(rawText) {
      if (!rawText || !rawText.trim()) return { ok: false, message: '存档内容为空' };
      try {
        let s = rawText.trim().replace(/^\uFEFF/, '');
        if (s.toUpperCase().startsWith('TLR_SAVE:')) {
          const b64 = s.slice('TLR_SAVE:'.length).trim();
          const bin = atob(b64);
          const bytes = new Uint8Array(bin.length);
          for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
          s = new TextDecoder('utf-8').decode(bytes).trim().replace(/^\uFEFF/, '');
        }
        if (!s.startsWith('{') || !s.endsWith('}')) {
          return { ok: false, message: '不是有效的《幸运渡鸦》JSON 存档或存档码' };
        }
        const parsed = JSON.parse(s);
        if (typeof parsed !== 'object' || parsed === null) return { ok: false, message: '存档结构无效' };
        // 先在本地备份旧存档
        try { localStorage.setItem(STORAGE_KEY + '_backup', JSON.stringify(this.data)); } catch (e) {}
        this.data = normalizeSave(parsed);
        if (this.data.ShopOffers.length !== 3) this._refreshShop();
        this.data.MobilePatrolLastUtc = new Date().toISOString();
        this.save();
        this.emit();
        return {
          ok: true,
          message: `导入成功！已同步 ${this.data.Coins.toLocaleString()} 仿真币 · ${this.data.PendingBoxes.length} 个礼盒 · 图鉴 ${this.data.Codex.length}/${CAT.ITEMS.length}`
        };
      } catch (e) {
        return { ok: false, message: '存档解析失败：' + (e.message || e) };
      }
    }

    // ==================== 版本奖励 & 公告状态 ====================
    tryClaimV280WinterGift() {
      if (this.data.ClaimedV280WinterGift) return null;
      this.data.ClaimedV280WinterGift = true;
      for (let i = 0; i < 3; i++) this._createBox(5, 'v2.8.0 冬季更新赠礼');
      this._addNormalItem('k_11');
      this.save();
      this.emit();
      return '🎁 已领取冬季限定赠礼：红色神话礼盒 × 3 + 冬季粉色限定「雪人手办」× 1！';
    }

    isCurrentRewardClaimed() {
      return (this.data.LastClaimedUpdateRewardVersion || '') === CAT.APP_VERSION;
    }

    hasChoiceUpdateReward() {
      const rw = CAT.CURRENT_UPDATE_REWARD;
      return !!(rw && Array.isArray(rw.choiceIds) && rw.choiceIds.length > 0);
    }

    tryClaimCurrentUpdateReward() {
      if (this.isCurrentRewardClaimed()) return null;
      if (this.hasChoiceUpdateReward()) return null;
      const rw = CAT.CURRENT_UPDATE_REWARD;
      this.data.LastClaimedUpdateRewardVersion = CAT.APP_VERSION;
      const src = `v${CAT.APP_VERSION} 版本更新奖励`;
      if (rw.coins > 0) {
        this.data.Coins += rw.coins;
        this.data.TotalCoinsEarned += rw.coins;
      }
      if (rw.blackVouchers > 0) this.data.BlackVoucherCount = (this.data.BlackVoucherCount || 0) + rw.blackVouchers;
      if (rw.pinkVouchers > 0) this.data.PinkVoucherCount = (this.data.PinkVoucherCount || 0) + rw.pinkVouchers;
      for (let i = 0; i < (rw.pink || 0); i++) this._createBox(6, src);
      for (let i = 0; i < (rw.red || 0); i++) this._createBox(5, src);
      for (let i = 0; i < (rw.gold || 0); i++) this._createBox(4, src);
      if (rw.bonusItemId && CAT.ITEM_BY_ID[rw.bonusItemId]) {
        this._addNormalItem(rw.bonusItemId);
      }
      this.save();
      this.emit();
      return `🎁 已自动发放 v${CAT.APP_VERSION} 版本更新奖励：${rw.summary}！`;
    }

    claimCurrentUpdateChoiceReward(itemId) {
      if (this.isCurrentRewardClaimed()) return { ok: false, message: '本次版本更新奖励已领取过啦！' };
      const rw = CAT.CURRENT_UPDATE_REWARD;
      const ids = (rw && rw.choiceIds) || [];
      if (ids.indexOf(itemId) < 0) return { ok: false, message: '请选择有效的自选奖励！' };
      const def = CAT.ITEM_BY_ID[itemId];
      if (!def) return { ok: false, message: '未找到该藏品' };
      const lv = Number(rw.choiceLevel) || 9;
      this.data.LastClaimedUpdateRewardVersion = CAT.APP_VERSION;
      this.data.ForgedItems.push({
        Uid: uid(),
        ItemId: def.id,
        EnhanceLevel: lv,
        ChenFreeShieldUsed: false,
        DragonScaleShieldsUsed: 0,
        BogeSuccessStacks: 0,
        RegretWatchUsed: false
      });
      const isNew = this._recordCodexOnly(def.id);
      this.evaluateAchievements(true);
      this.save();
      this.emit();
      return { ok: true, item: def, isNew, message: `🎁 领取成功！已将【${def.name} +${lv}】存入仓库${isNew ? '（★新图鉴）' : ''}！` };
    }

    isRavenSkinUnlocked(skinId, sc) {
      if (!skinId || skinId === 'default') return true;
      sc = sc || this.evaluateShowcase();
      if (skinId === 'boge') return !!sc.HasBogeSet;
      if (skinId === 'rui') return !!sc.HasRuiSet;
      if (skinId === 'polar') return !!(sc.HasBogeSet && sc.HasRuiSet);
      if (skinId === 'ninja') return !!sc.HasNinjaGodSet;
      if (skinId === 'pirate') return !!sc.HasPirateKingSet;
      if (skinId === 'delta') return !!sc.HasDeltaOpsSet;
      if (skinId === 'pokemon') return !!sc.HasPokemonSet;
      return false;
    }

    getEffectiveRavenSkin(sc) {
      sc = sc || this.evaluateShowcase();
      const chosen = this.data.SelectedRavenSkin || '';
      if (chosen && this.isRavenSkinUnlocked(chosen, sc)) return chosen;
      if (sc.HasBogeSet && sc.HasRuiSet) return 'polar';
      if (sc.HasPokemonSet) return 'pokemon';
      if (sc.HasDeltaOpsSet) return 'delta';
      if (sc.HasPirateKingSet) return 'pirate';
      if (sc.HasNinjaGodSet) return 'ninja';
      if (sc.HasRuiSet) return 'rui';
      if (sc.HasBogeSet) return 'boge';
      return 'default';
    }

    hasAnimeTrioAchievement() {
      return (this.data.Achievements || []).some((a) => a.Id === 'ach_anime_trio');
    }

    getMaxNormalShowcaseCapacity() {
      return this.hasAnimeTrioAchievement() ? EXPANDED_NORMAL_SHOWCASE : MAX_NORMAL_SHOWCASE;
    }

    getEffectiveEnhancedSynthSuccessChance(targetLv) {
      let rate = getEnhancedSynthSuccessChance(targetLv);
      if (this.hasAnimeTrioAchievement()) rate += ANIME_TRIO_SYNTH_BONUS;
      if (this.evaluateShowcase().HasPokemonSet) rate += POKEMON_SET_SYNTH_BONUS;
      return Math.min(100, Math.round(rate * 100) / 100);
    }

    setSelectedRavenSkin(skinId) {
      const sc = this.evaluateShowcase();
      if (!this.isRavenSkinUnlocked(skinId, sc)) {
        return { ok: false, message: '该渡鸦形象尚未解锁，请先在收藏室集齐对应套装！' };
      }
      this.data.SelectedRavenSkin = skinId || 'default';
      const meta = (CAT.RAVEN_SKINS || []).find((x) => x.id === this.data.SelectedRavenSkin);
      this.save();
      this.emit();
      return { ok: true, message: `👕 已为小渡鸦换装：【${meta ? meta.name : '经典守护渡鸦'}】！` };
    }

    redeemBlackVoucher(itemId) {
      if ((this.data.BlackVoucherCount || 0) <= 0) return { ok: false, message: '当前没有可用的黑色·遗留自选兑换券' };
      const def = CAT.ITEM_BY_ID[itemId];
      if (!def || def.rarity !== 7 || def.casinoExclusive || def.midnightExclusive || def.excludeDrops) return { ok: false, message: '请选择有效的常规黑色·遗留物品（赌场/秘境限定不可用兑换券兑换）' };
      this.data.BlackVoucherCount--;
      const isNew = this._addNormalItem(def.id);
      this.save();
      this.emit();
      return { ok: true, item: def, isNew, message: `🎟 兑换成功！获得黑色·遗留「${def.name}」${isNew ? ' ★新图鉴' : ''}！` };
    }

    redeemPinkVoucher(itemId) {
      if ((this.data.PinkVoucherCount || 0) <= 0) return { ok: false, message: '当前没有可用的限定物品自选兑换券' };
      const def = CAT.ITEM_BY_ID[itemId];
      if (!def || def.rarity !== 6 || def.casinoExclusive || def.midnightExclusive) return { ok: false, message: '请选择有效的粉色·限定物品（赌场/秘境限定不可用兑换券兑换）' };
      this.data.PinkVoucherCount--;
      const isNew = this._addNormalItem(def.id);
      this.save();
      this.emit();
      return { ok: true, item: def, isNew, message: `🎟 兑换成功！获得粉色·限定「${def.name}」${isNew ? ' ★新图鉴' : ''}！` };
    }

    redeemGiftCode(rawCode) {
      const code = String(rawCode || '').trim().toUpperCase();
      if (!code) return { ok: false, message: '请输入有效的兑换码！' };
      if (!Array.isArray(this.data.RedeemedCodes)) this.data.RedeemedCodes = [];
      if (this.data.RedeemedCodes.includes(code)) {
        return { ok: false, message: `兑换码「${code}」当前存档已经领取过啦（限领 1 次）！` };
      }

      if (code === 'RAVEN-SORRY-1200W') {
        const forgedMap = {
          t_00: 9, t_20: 15, t_21: 15, t_19: 15, t_17: 15,
          t_18: 12, t_13: 12, t_10: 12, t_09: 12, t_01: 12,
          cas_09: 12, pk_01: 12, pk_02: 12, k_18: 12, k_10: 10, k_01: 10
        };
        let restored = 0;
        for (let i = 0; i < CAT.ITEMS.length; i++) {
          const def = CAT.ITEMS[i];
          if (def.id === 'pk_68' || def.id === 'pk_69') continue;
          if (def.id.startsWith('me_')) continue;
          if (forgedMap[def.id]) {
            this.data.ForgedItems.push({
              Uid: (Date.now().toString(36) + Math.random().toString(36).slice(2, 10)),
              ItemId: def.id,
              EnhanceLevel: forgedMap[def.id],
              ChenFreeShieldUsed: false,
              DragonScaleShieldsUsed: 0,
              BogeSuccessStacks: 0,
              RegretWatchUsed: false
            });
            this._recordCodexOnly(def.id);
          } else {
            this._addNormalItem(def.id);
          }
          restored++;
        }
        this.data.Coins += 200000;
        this.data.TotalCoinsEarned += 200000;
        this.data.ReimbursementSlipCount = (this.data.ReimbursementSlipCount | 0) + 20000;
        this.data.DragonScaleCount = (this.data.DragonScaleCount | 0) + 20;
        this.data.RegretWatchCount = (this.data.RegretWatchCount | 0) + 10;
        this.data.LuckyCandleCount = (this.data.LuckyCandleCount | 0) + 3;

        if (window.TLR_PETS && window.TLR_PETS.ensurePets) {
          const pd = window.TLR_PETS.ensurePets(this);
          const iso = new Date().toISOString();
          for (let e = 0; e < 6 && pd.Eggs.length < 12; e++) {
            pd.Eggs.push({ Uid: (Date.now().toString(36) + Math.random().toString(36).slice(2, 10)), ObtainedAtUtc: iso, HatchStartUtc: iso, ReducedSeconds: 3610 });
          }
        }
        const c = this.data.Casino;
        if (c) {
          if ((c.HippoWins | 0) < 6) c.HippoWins = 6;
          if ((c.VultureWins | 0) < 6) c.VultureWins = 6;
          if ((c.SnakeWins | 0) < 6) c.SnakeWins = 6;
          if ((c.DoveWins | 0) < 6) c.DoveWins = 6;
          if ((c.BestWinStreak | 0) < 5) c.BestWinStreak = 5;
          c.WesternRangerRewardClaimed = true;
          c.GamblingGodStreakAwarded = true;
        }
        this.data.RedeemedCodes.push(code);
        this.save();
        this.checkAchievements(true);
        this.emit();
        return {
          ok: true,
          message: `🎉 兑换成功！【老玩家至尊档案恢复包】已到账：恢复 ${restored} 件全图鉴藏品 + 愚者+9/审判+15/世界+15等 16 件高强神装（一键放收藏室即达 1,200万+ 战力）+ 20万仿真币 + 2万报销单 + 6 颗立即可破壳宠物蛋！`
        };
      }

      if (code === 'RAVEN-GIFT-322') {
        this.data.Coins += 50000;
        this.data.TotalCoinsEarned += 50000;
        this.data.ReimbursementSlipCount = (this.data.ReimbursementSlipCount | 0) + 500;
        for (let i = 0; i < 5; i++) this._createBox(5, 'v3.2.2 暖心补偿兑换码');
        for (let i = 0; i < 2; i++) this._createBox(6, 'v3.2.2 暖心补偿兑换码');
        if (window.TLR_PETS && window.TLR_PETS.ensurePets) {
          const pd = window.TLR_PETS.ensurePets(this);
          const iso = new Date().toISOString();
          for (let e = 0; e < 3 && pd.Eggs.length < 12; e++) {
            pd.Eggs.push({ Uid: (Date.now().toString(36) + Math.random().toString(36).slice(2, 10)), ObtainedAtUtc: iso, HatchStartUtc: iso, ReducedSeconds: 3610 });
          }
        }
        this.data.RedeemedCodes.push(code);
        this.save();
        this.emit();
        return { ok: true, message: '🎉 兑换成功！获得 50,000 仿真币 + 500 报销单 + 5 红礼盒 + 2 粉礼盒 + 3 颗立即可破壳宠物蛋！' };
      }

      return { ok: false, message: '兑换码无效或已过期，请检查拼写后重试！' };
    }

    hasUnseenNotice() {
      return (this.data.LastSeenNoticeVersion || '') !== CAT.APP_VERSION;
    }

    markNoticeSeen() {
      if (this.hasUnseenNotice()) {
        this.data.LastSeenNoticeVersion = CAT.APP_VERSION;
        this.save();
        this.emit();
      }
    }

    // ==================== 手机版三大掉盒引擎 ====================
    // 1) 渡鸦离线巡逻挂机（常规每 5 分钟 1 次；激活【朋套】巡逻间隔缩短一半为 2 分 30 秒！）
    getEffectivePatrolIntervalMs() {
      const sc = this.evaluateShowcase();
      return sc.HasPengSet ? (PATROL_INTERVAL_MS / 2) : PATROL_INTERVAL_MS;
    }

    settleOfflinePatrol() {
      const nowMs = Date.now();
      const intervalMs = this.getEffectivePatrolIntervalMs();
      let lastMs = Date.parse(this.data.MobilePatrolLastUtc);
      if (isNaN(lastMs) || lastMs > nowMs) {
        this.data.MobilePatrolLastUtc = new Date(nowMs).toISOString();
        this.save();
        return { cycles: 0, boxes: [], doubleCount: 0, nextMs: intervalMs };
      }
      const elapsed = nowMs - lastMs;
      const rawCycles = Math.floor(elapsed / intervalMs);
      if (rawCycles <= 0) {
        return { cycles: 0, boxes: [], doubleCount: 0, nextMs: intervalMs - elapsed };
      }

      const cycles = Math.min(MAX_OFFLINE_PATROLS, rawCycles);
      // 推进时间戳（保留余数，确保倒计时丝滑精准）
      const remainder = elapsed - rawCycles * intervalMs;
      this.data.MobilePatrolLastUtc = new Date(nowMs - remainder).toISOString();

      const sc = this.evaluateShowcase();
      // 隐藏优势：离线巡逻爆率显著高于主动连点（每次巡逻基础 40%，老冰套 2.0 高达 58%）
      const patrolDropChance = sc.HasLaoBing2 ? 0.58 : 0.40;
      const dropped = [];
      let doubleCount = 0;
      for (let i = 0; i < cycles; i++) {
        this.data.TotalInteractions++;
        if (Math.random() < patrolDropChance) {
          const r = this._rollBoxRarity(sc.HasLaoBing2, sc.HasGoldSet);
          dropped.push(this._createBox(r, sc.HasPengSet ? '渡鸦极速巡逻(朋套)' : '渡鸦离线巡逻'));
          if (sc.HasBogeSet && Math.random() < BOGE_DOUBLE_DROP_CHANCE) {
            const r2 = this._rollBoxRarity(sc.HasLaoBing2, sc.HasGoldSet);
            dropped.push(this._createBox(r2, '渡鸦巡逻·伯格双倍'));
            doubleCount++;
          }
        }
      }
      this.save();
      if (dropped.length > 0) this.emit();
      return { cycles, boxes: dropped, doubleCount, nextMs: intervalMs - remainder };
    }

    getPatrolRemainingMs() {
      const nowMs = Date.now();
      const intervalMs = this.getEffectivePatrolIntervalMs();
      const lastMs = Date.parse(this.data.MobilePatrolLastUtc);
      if (isNaN(lastMs)) return intervalMs;
      const elapsed = Math.max(0, nowMs - lastMs);
      const rem = intervalMs - (elapsed % intervalMs);
      return rem;
    }

    // 2) 主动与渡鸦互动 + 隐藏疲劳机制（不向玩家暴露公式，频繁戳会温和降低爆率，但最低仍保底不低）
    interactWithRaven() {
      const now = Date.now();
      this.recentTaps = this.recentTaps.filter((t) => now - t <= 120000);
      this.recentTaps.push(now);
      const recentCount = this.recentTaps.length;

      const sc = this.evaluateShowcase();
      const baseTapRate = sc.HasLaoBing2 ? 0.042 : 0.026;
      // 温和衰减系数：0~15次=1.0，16~40次缓降至0.78，41~80次缓降至0.62，80+次封底0.50（绝不会降到太低）
      let factor = 1.0;
      if (recentCount > 80) factor = 0.50;
      else if (recentCount > 40) factor = 0.78 - ((recentCount - 40) / 40) * 0.16;
      else if (recentCount > 15) factor = 1.0 - ((recentCount - 15) / 25) * 0.22;

      const effectiveRate = baseTapRate * factor;
      this.data.TotalInteractions++;

      let dropped = null;
      let isDouble = false;
      if (Math.random() < effectiveRate) {
        const r = this._rollBoxRarity(sc.HasLaoBing2, sc.HasGoldSet);
        dropped = this._createBox(r, '逗弄小渡鸦');
        if (sc.HasBogeSet && Math.random() < BOGE_DOUBLE_DROP_CHANCE) {
          const r2 = this._rollBoxRarity(sc.HasLaoBing2, sc.HasGoldSet);
          const extra = this._createBox(r2, '逗弄·伯格双倍');
          if (extra.RarityValue > dropped.RarityValue) dropped = extra;
          isDouble = true;
        }
      }
      let petFind = null;
      if (window.TLR_PETS && window.TLR_PETS.tryRollPetWorkFind) {
        petFind = window.TLR_PETS.tryRollPetWorkFind(this, 0.012);
      }
      this.save();
      this.emit();

      // 俏皮反馈台词（绝不暴露具体数值，只在高频互动时偶尔给一句可爱暗示）
      const cozyLines = [
        '嘎呜！小渡鸦蹭了蹭你的指尖～',
        '小渡鸦歪着脑袋，嘴里叼着亮晶晶的小星星！',
        '扑棱棱～小渡鸦抖了抖蓬松的黑羽毛。',
        '渡鸦正在观察你的手机屏幕，看起来心情不错！'
      ];
      const subtleHints = [
        '呼呼…戳得有点晕啦，让我自己出去巡逻一会儿说不定收获更大哦～',
        '小渡鸦打了个哈欠：放我去后台散散步，每 5 分钟都会努力给你叼宝藏哒！'
      ];
      let bubble = cozyLines[Math.floor(Math.random() * cozyLines.length)];
      if (recentCount >= 28 && Math.random() < 0.35) {
        bubble = subtleHints[Math.floor(Math.random() * subtleHints.length)];
      }
      return { dropped, isDouble, bubble, petFind };
    }

    // 3) 走路掉落礼盒（苹果 iOS 与安卓完全统一算法与概率！）
    recordSteps(deltaSteps) {
      if (!deltaSteps || deltaSteps <= 0) return { dropped: null, isDouble: false };
      this.data.MobileTotalSteps += deltaSteps;
      this.stepBuffer += deltaSteps;
      let dropped = null;
      let isDouble = false;

      const sc = this.evaluateShowcase();
      const stepChance = sc.HasLaoBing2 ? 0.34 : 0.22; // 每满 20 步判定一次

      while (this.stepBuffer >= STEPS_PER_ROLL) {
        this.stepBuffer -= STEPS_PER_ROLL;
        this.data.TotalInteractions++;
        if (Math.random() < stepChance) {
          const r = this._rollBoxRarity(sc.HasLaoBing2, sc.HasGoldSet);
          const b = this._createBox(r, '散步计步掉落');
          if (!dropped || b.RarityValue > dropped.RarityValue) dropped = b;
          if (sc.HasBogeSet && Math.random() < BOGE_DOUBLE_DROP_CHANCE) {
            const r2 = this._rollBoxRarity(sc.HasLaoBing2, sc.HasGoldSet);
            const ex = this._createBox(r2, '散步·伯格双倍');
            if (ex.RarityValue > dropped.RarityValue) dropped = ex;
            isDouble = true;
          }
        }
      }
      this.save();
      this.emit();
      return { dropped, isDouble };
    }

    // ==================== 礼盒与开箱 ====================
    _createBox(rarity, source) {
      const box = {
        Id: uid(),
        RarityValue: Math.max(0, Math.min(7, rarity | 0)),
        DroppedAt: formatNow(true),
        Source: source || '日常探索'
      };
      this.data.PendingBoxes.push(box);
      this.data.TotalBoxesDropped++;
      return box;
    }

    _rollBoxRarity(hasLaoBing2, hasGoldSet, hasLaoBing3) {
      if (hasLaoBing3 === undefined && this.data) {
        try { hasLaoBing3 = this.evaluateShowcase().HasLaoBing3; } catch (e) {}
      }
      let total = 0;
      const weights = CAT.RARITIES.map((r, i) => {
        let w = r.weight;
        if (hasLaoBing2) {
          const lbMult = [0.88, 0.96, 1.15, 1.32, 1.45, 1.55, 1.60, 1.60][i] || 1.0;
          w *= lbMult;
        }
        if (hasGoldSet && i === 4) w *= 2.0;
        if (hasLaoBing3 && i === 5) w *= 1.35;
        if (hasLaoBing3 && i === 6) w *= 1.45;
        total += w;
        return w;
      });
      let roll = Math.random() * total;
      let acc = 0;
      for (let i = 0; i < weights.length; i++) {
        acc += weights[i];
        if (roll <= acc) return i;
      }
      return 0;
    }

    getBoxOutcomeProbabilities(boxRarity, hasHaoBonus) {
      const probs = new Array(8).fill(0);
      const minTier = boxRarity | 0;
      const scale = hasHaoBonus ? 1.05 : 1.0;
      let upSum = 0;
      for (let i = minTier + 1; i < 8; i++) {
        const diff = i - minTier;
        let p = (diff >= 1 && diff < UPGRADE_DIFF.length) ? (UPGRADE_DIFF[diff] * scale) : 0;
        if (i === 6) p *= 0.35;
        else if (i === 7) p *= 0.25;
        probs[i] = p;
        upSum += p;
      }
      probs[minTier] = Math.max(0, 100.0 - upSum);
      return probs;
    }

    _pickRandomItemOfRarity(rarity) {
      const raw = CAT.ITEMS_BY_RARITY[rarity] || CAT.ITEMS_BY_RARITY[0];
      const pool = raw.filter((it) => !it.excludeDrops);
      const list = pool.length > 0 ? pool : raw;
      return list[Math.floor(Math.random() * list.length)];
    }

    _rollItemRarityForBox(boxRarity, hasHao) {
      const probs = this.getBoxOutcomeProbabilities(boxRarity, hasHao);
      const roll = Math.random() * 100.0;
      let acc = 0;
      for (let i = boxRarity; i < 8; i++) {
        acc += probs[i];
        if (roll <= acc) return i;
      }
      return boxRarity;
    }

    _advanceShopCounter() {
      if (this._bumpDailyQuest) this._bumpDailyQuest('Boxes', 1);
      this.data.BoxesOpenedSinceShopRefresh++;
      if (this.data.BoxesOpenedSinceShopRefresh >= SHOP_REFRESH_EVERY_BOXES) {
        this.data.BoxesOpenedSinceShopRefresh %= SHOP_REFRESH_EVERY_BOXES;
        this._refreshShop();
        return true;
      }
      return false;
    }

    openBox(boxId) {
      const idx = this.data.PendingBoxes.findIndex((b) => b.Id === boxId);
      if (idx < 0) return null;
      const box = this.data.PendingBoxes.splice(idx, 1)[0];
      this.data.TotalBoxesOpened++;
      const shopRefreshed = this._advanceShopCounter();
      const sc = this.evaluateShowcase();

      const boxRarity = box.RarityValue | 0;
      const itemRarity = this._rollItemRarityForBox(boxRarity, sc.HasHaoSet);
      const item = this._pickRandomItemOfRarity(itemRarity);
      const isNew = this._addNormalItem(item.id);

      let bonusItem = null;
      let bonusIsNew = false;
      let ruiDouble = false;
      if (sc.HasRuiSet && Math.random() < RUI_DOUBLE_OPEN_CHANCE) {
        bonusItem = this._pickRandomItemOfRarity(boxRarity);
        bonusIsNew = this._addNormalItem(bonusItem.id);
        ruiDouble = true;
      }

      const droppedPetEgg = this._tryRollPetEgg ? this._tryRollPetEgg(boxRarity) : false;
      this.save();
      this.emit();
      return { box, item, isNew, isUpgraded: itemRarity > boxRarity, shopRefreshed, bonusItem, bonusIsNew, ruiDouble, droppedPetEgg };
    }

    openAllBoxes() {
      const all = this.data.PendingBoxes.slice();
      if (all.length === 0) return [];
      this.data.PendingBoxes = [];
      const sc = this.evaluateShowcase();
      const results = [];
      for (let i = 0; i < all.length; i++) {
        const box = all[i];
        this.data.TotalBoxesOpened++;
        const shopRefreshed = this._advanceShopCounter();
        const boxRarity = box.RarityValue | 0;
        const itemRarity = this._rollItemRarityForBox(boxRarity, sc.HasHaoSet);
        const item = this._pickRandomItemOfRarity(itemRarity);
        const isNew = this._addNormalItem(item.id);

        let bonusItem = null, bonusIsNew = false, ruiDouble = false;
        if (sc.HasRuiSet && Math.random() < RUI_DOUBLE_OPEN_CHANCE) {
          bonusItem = this._pickRandomItemOfRarity(boxRarity);
          bonusIsNew = this._addNormalItem(bonusItem.id);
          ruiDouble = true;
        }
        const droppedPetEgg = this._tryRollPetEgg ? this._tryRollPetEgg(boxRarity) : false;
        results.push({ box, item, isNew, isUpgraded: itemRarity > boxRarity, shopRefreshed, bonusItem, bonusIsNew, ruiDouble, droppedPetEgg });
      }
      this.save();
      this.emit();
      return results;
    }

    // ==================== 仓库、售卖、分解报销单 ====================
    _getNormalCount(itemId) {
      const s = this.data.Inventory.find((x) => x.ItemId === itemId);
      return s ? s.Count : 0;
    }

    _consumeNormal(itemId, count) {
      const idx = this.data.Inventory.findIndex((x) => x.ItemId === itemId);
      if (idx < 0) return;
      this.data.Inventory[idx].Count -= count;
      if (this.data.Inventory[idx].Count <= 0) this.data.Inventory.splice(idx, 1);
    }

    _recordCodexOnly(itemId) {
      let c = this.data.Codex.find((x) => x.ItemId === itemId);
      if (!c) {
        this.data.Codex.push({ ItemId: itemId, TotalObtained: 1, FirstObtainedAt: formatNow(false) });
        return true;
      }
      c.TotalObtained++;
      return false;
    }

    _addNormalItem(itemId) {
      let s = this.data.Inventory.find((x) => x.ItemId === itemId);
      if (!s) this.data.Inventory.push({ ItemId: itemId, Count: 1 });
      else s.Count++;
      return this._recordCodexOnly(itemId);
    }

    getOwnedItems() {
      const list = [];
      this.data.ForgedItems.forEach((f) => {
        if (!CAT.ITEM_BY_ID[f.ItemId]) return;
        list.push({
          Uid: f.Uid, ItemId: f.ItemId, Count: 1,
          EnhanceLevel: f.EnhanceLevel || 0,
          ChenFreeShieldUsed: !!f.ChenFreeShieldUsed,
          DragonScaleShieldsUsed: f.DragonScaleShieldsUsed || 0,
          BogeSuccessStacks: f.BogeSuccessStacks || 0,
          RegretWatchUsed: !!f.RegretWatchUsed,
          IsShowcaseEntry: false
        });
      });
      this.data.Inventory.forEach((s) => {
        if (s.Count > 0 && CAT.ITEM_BY_ID[s.ItemId]) {
          list.push({
            Uid: null, ItemId: s.ItemId, Count: s.Count,
            EnhanceLevel: 0, ChenFreeShieldUsed: false,
            DragonScaleShieldsUsed: 0, BogeSuccessStacks: 0,
            RegretWatchUsed: false,
            IsShowcaseEntry: false
          });
        }
      });
      return list;
    }

    getAllForgeableItems() {
      const list = [];
      this.data.ShowcaseItems.forEach((e) => {
        if (!CAT.ITEM_BY_ID[e.ItemId]) return;
        list.push({
          Uid: e.Uid, ItemId: e.ItemId, Count: 1,
          EnhanceLevel: e.EnhanceLevel || 0,
          ChenFreeShieldUsed: !!e.ChenFreeShieldUsed,
          DragonScaleShieldsUsed: e.DragonScaleShieldsUsed || 0,
          BogeSuccessStacks: e.BogeSuccessStacks || 0,
          RegretWatchUsed: !!e.RegretWatchUsed,
          IsShowcaseEntry: true
        });
      });
      return list.concat(this.getOwnedItems());
    }

    getEffectiveSellUnitPrice(item, lv) {
      const base = getSellBaseValue(item, lv);
      return this.evaluateShowcase().HasGoldSet ? applyGoldSellBonus(base) : base;
    }

    sellNormalItem(itemId, count) {
      const item = CAT.ITEM_BY_ID[itemId];
      if (!item || count <= 0) return 0;
      const avail = this._getNormalCount(itemId);
      const actual = Math.min(count, avail);
      if (actual <= 0) return 0;
      this._consumeNormal(itemId, actual);
      const unit = this.getEffectiveSellUnitPrice(item, 0);
      const earned = unit * actual;
      this.data.Coins += earned;
      this.data.TotalCoinsEarned += earned;
      this.save();
      this.emit();
      return earned;
    }

    sellForgedItem(uidStr) {
      const idx = this.data.ForgedItems.findIndex((f) => f.Uid === uidStr);
      if (idx < 0) return 0;
      const f = this.data.ForgedItems[idx];
      const item = CAT.ITEM_BY_ID[f.ItemId];
      if (!item) return 0;
      this.data.ForgedItems.splice(idx, 1);
      const earned = this.getEffectiveSellUnitPrice(item, f.EnhanceLevel || 0);
      this.data.Coins += earned;
      this.data.TotalCoinsEarned += earned;
      this.save();
      this.emit();
      return earned;
    }

    sellDuplicates() {
      const goldBonus = this.evaluateShowcase().HasGoldSet;
      let earned = 0;
      this.data.Inventory.forEach((s) => {
        if (s.Count > 1 && CAT.ITEM_BY_ID[s.ItemId]) {
          const item = CAT.ITEM_BY_ID[s.ItemId];
          const extra = s.Count - 1;
          s.Count = 1;
          earned += extra * (goldBonus ? applyGoldSellBonus(item.price) : item.price);
        }
      });
      if (earned > 0) {
        this.data.Coins += earned;
        this.data.TotalCoinsEarned += earned;
        this.save();
        this.emit();
      }
      return earned;
    }

    disassembleNormalItem(itemId, count) {
      const item = CAT.ITEM_BY_ID[itemId];
      if (!item || count <= 0) return { ok: false, slips: 0, message: '无效物品' };
      const avail = this._getNormalCount(itemId);
      const actual = Math.min(count, avail);
      if (actual <= 0) return { ok: false, slips: 0, message: '数量不足' };
      this._consumeNormal(itemId, actual);
      const slips = getDisassembleSlips(item.rarity, 0) * actual;
      this.data.ReimbursementSlipCount += slips;
      this.save();
      this.emit();
      return { ok: true, slips, message: `分解「${item.name}」×${actual}，获得 +${slips} 张报销单！` };
    }

    disassembleForgedItem(uidStr) {
      const idx = this.data.ForgedItems.findIndex((f) => f.Uid === uidStr);
      if (idx < 0) return { ok: false, slips: 0, message: '未找到物品' };
      const f = this.data.ForgedItems[idx];
      const item = CAT.ITEM_BY_ID[f.ItemId];
      if (!item) return { ok: false, slips: 0, message: '未知物品' };
      this.data.ForgedItems.splice(idx, 1);
      const slips = getDisassembleSlips(item.rarity, f.EnhanceLevel || 0);
      this.data.ReimbursementSlipCount += slips;
      this.save();
      this.emit();
      return { ok: true, slips, message: `分解「${item.name} +${f.EnhanceLevel}」，获得 +${slips} 张报销单！` };
    }

    disassembleByMaxRarity(maxRarity, skipSets) {
      let destroyed = 0, slips = 0;
      for (let i = this.data.Inventory.length - 1; i >= 0; i--) {
        const s = this.data.Inventory[i];
        const item = CAT.ITEM_BY_ID[s.ItemId];
        if (!item || item.rarity > maxRarity || s.Count <= 0) continue;
        if (skipSets && isRoleSetItem(item.id)) continue;
        destroyed += s.Count;
        slips += getDisassembleSlips(item.rarity, 0) * s.Count;
        this.data.Inventory.splice(i, 1);
      }
      if (slips > 0) {
        this.data.ReimbursementSlipCount += slips;
        this.save();
        this.emit();
      }
      return { destroyed, slips };
    }

    // ==================== 商店（阶梯手动刷新最高10次 + 每使用30礼盒自动刷新重置） ====================
    getNextManualShopRefreshCost() {
      const n = this.data.ManualShopRefreshCount || 0;
      if (n <= 0) return 50;
      if (n === 1) return 100;
      return n * 100;
    }

    _refreshShop(resetManual) {
      if (resetManual !== false) this.data.ManualShopRefreshCount = 0;
      this.data.ShopOffers = [];
      const used = {};
      let guard = 0;
      while (this.data.ShopOffers.length < 3 && guard < 40) {
        guard++;
        const r = this._rollBoxRarity(false, false);
        const it = this._pickRandomItemOfRarity(r);
        if (used[it.id] && guard < 25) continue;
        used[it.id] = true;
        this.data.ShopOffers.push({ ItemId: it.id, Purchased: false });
      }
      const spRoll = Math.random();
      this.data.ShopSpecialItemType = spRoll < 0.24 ? 1 : (spRoll < 0.46 ? 2 : (spRoll < 0.64 ? 3 : 0));
      this.data.ShopHasDragonScale = (this.data.ShopSpecialItemType === 1);
      this.data.ShopDragonScalePurchased = false;
      this.data.LastShopRefreshUtc = new Date().toISOString();
    }

    getEffectiveShopSpecialType() {
      if (this.data.ShopSpecialItemType === 1 || this.data.ShopSpecialItemType === 2 || this.data.ShopSpecialItemType === 3)
        return this.data.ShopSpecialItemType;
      return this.data.ShopHasDragonScale ? 1 : 0;
    }

    buyShopOffer(idx) {
      const offer = this.data.ShopOffers[idx];
      if (!offer || offer.Purchased) return { ok: false, message: '商品已售罄' };
      const item = CAT.ITEM_BY_ID[offer.ItemId];
      if (!item) return { ok: false, message: '未知商品' };
      const cost = getShopBuyPrice(item);
      if (this.data.Coins < cost) return { ok: false, message: `仿真币不足，还差 ${cost - this.data.Coins} 币` };
      this.data.Coins -= cost;
      offer.Purchased = true;
      const isNew = this._addNormalItem(item.id);
      this.save();
      this.emit();
      return { ok: true, isNew, message: `成功购入「${item.name}」！${isNew ? ' ★新图鉴' : ''}` };
    }

    buyDragonScale() {
      return this.buySpecialShopItem();
    }

    buySpecialShopItem() {
      const spType = this.getEffectiveShopSpecialType();
      if (spType === 0) return { ok: false, message: '本轮商店第 4 格空空如也' };
      if (this.data.ShopDragonScalePurchased) return { ok: false, message: '本轮特殊道具已售罄' };
      const cost = spType === 3 ? LUCKY_CANDLE_PRICE : (spType === 2 ? REGRET_WATCH_PRICE : DRAGON_SCALE_PRICE);
      const name = spType === 3 ? '幸运蜡烛' : (spType === 2 ? '悔恨的怀表' : '开裂的龙鳞');
      if (this.data.Coins < cost) return { ok: false, message: `仿真币不足，购买「${name}」需要 ${cost.toLocaleString()} 币` };
      this.data.Coins -= cost;
      if (spType === 3) this.data.LuckyCandleCount = (this.data.LuckyCandleCount || 0) + 1;
      else if (spType === 2) this.data.RegretWatchCount = (this.data.RegretWatchCount || 0) + 1;
      else this.data.DragonScaleCount++;
      this.data.ShopDragonScalePurchased = true;
      this.save();
      this.emit();
      return {
        ok: true,
        message: spType === 3
          ? `购入「🕯 幸运蜡烛」×1（当前 ${this.data.LuckyCandleCount} 根，下次强化合成 100% 必成！）`
          : (spType === 2
            ? `购入「悔恨的怀表」×1（当前 ${this.data.RegretWatchCount} 个，可撤回上次失败的锻造或合成）`
            : `购入「开裂的龙鳞」×1（当前 ${this.data.DragonScaleCount} 片）`)
      };
    }

    useRegretWatch() {
      if ((this.data.RegretWatchCount || 0) <= 0) return { ok: false, message: '没有「悔恨的怀表」（商店第 4 格 500 币几率刷出）' };
      const snap = this.data.LastFailure;
      if (!snap || !Array.isArray(snap.RestoredItems) || snap.RestoredItems.length === 0) {
        return { ok: false, message: '当前没有可撤回的失败锻造或合成记录' };
      }
      if (snap.RestoredItems.some((x) => !!x.RegretWatchUsed)) {
        this.data.LastFailure = null;
        this.save();
        return { ok: false, message: '该物品已使用过「悔恨的怀表」，每件物品终身仅限撤回 1 次！' };
      }
      this.data.RegretWatchCount--;
      this.data.LastFailure = null;
      snap.RestoredItems.forEach((it) => {
        const clone = Object.assign({}, it, { Uid: it.Uid || uid(), RegretWatchUsed: true });
        if (snap.FromShowcase && snap.Kind === 'Forge') this.data.ShowcaseItems.push(clone);
        else this.data.ForgedItems.push(clone);
      });
      this.save();
      this.emit();
      return { ok: true, message: `⏳ 时光逆转！已消耗 1 个「悔恨的怀表」撤回【${snap.Summary}】！` };
    }

    manualRefreshShop() {
      const used = this.data.ManualShopRefreshCount || 0;
      if (used >= MAX_MANUAL_SHOP_REFRESHES) {
        const rem = SHOP_REFRESH_EVERY_BOXES - (this.data.BoxesOpenedSinceShopRefresh % SHOP_REFRESH_EVERY_BOXES);
        return { ok: false, message: `本轮已达手动刷新上限 (${MAX_MANUAL_SHOP_REFRESHES}次)，再使用 ${rem} 个礼盒（开启或占卜）自动刷新并重置！` };
      }
      const cost = this.getNextManualShopRefreshCost();
      if (this.data.Coins < cost) return { ok: false, message: `本次手动刷新需要 ${cost} 仿真币` };
      this.data.Coins -= cost;
      this.data.ManualShopRefreshCount = used + 1;
      this._refreshShop(false);
      this.save();
      this.emit();
      const spNow = this.getEffectiveShopSpecialType();
      return {
        ok: true,
        message: spNow === 1
          ? `已刷新神秘货架 (${this.data.ManualShopRefreshCount}/${MAX_MANUAL_SHOP_REFRESHES})！稀有「开裂的龙鳞」上架啦！`
          : spNow === 2
            ? `已刷新神秘货架 (${this.data.ManualShopRefreshCount}/${MAX_MANUAL_SHOP_REFRESHES})！稀有「悔恨的怀表」上架啦！`
            : `已刷新神秘货架 (${this.data.ManualShopRefreshCount}/${MAX_MANUAL_SHOP_REFRESHES})！`
      };
    }

    // ==================== 合成台（支持二星/已强化同类累加升星 + 悔恨怀表撤回） ====================
    synthesizeSlots(slots, useLuckyCandle) {
      if (!slots || slots.length !== 3) return { ok: false, executed: false, message: '请放入恰好 3 件同品质物品' };
      const first = CAT.ITEM_BY_ID[slots[0].ItemId];
      if (!first) return { ok: false, executed: false, message: '包含无效材料' };
      const tier = first.rarity;
      let hasAnyEnhanced = false, allSame = true, targetLv = 0, anyRegretUsed = false;
      const usedUids = {}, needNormal = {}, matchedForged = [];

      for (let i = 0; i < 3; i++) {
        const sl = slots[i];
        const d = CAT.ITEM_BY_ID[sl.ItemId];
        if (!d || d.rarity !== tier) return { ok: false, executed: false, message: '3 件材料必须同品质！' };
        if (d.id !== first.id) allSame = false;
        if (sl.Uid) {
          if (usedUids[sl.Uid]) return { ok: false, executed: false, message: '同一强化件不能重复放入！' };
          const fi = this.data.ForgedItems.find((x) => x.Uid === sl.Uid && x.ItemId === d.id);
          if (!fi) return { ok: false, executed: false, message: '未找到选中的强化物品！' };
          usedUids[sl.Uid] = true;
          matchedForged.push(fi);
          if ((fi.EnhanceLevel || 0) > 0) hasAnyEnhanced = true;
          if (fi.RegretWatchUsed) anyRegretUsed = true;
          targetLv += Math.max(1, fi.EnhanceLevel || 0);
        } else {
          needNormal[d.id] = (needNormal[d.id] || 0) + 1;
          targetLv += 1;
        }
      }
      for (const k in needNormal) {
        if (this._getNormalCount(k) < needNormal[k]) return { ok: false, executed: false, message: '仓库中普通材料不足！' };
      }

      if (hasAnyEnhanced) {
        if (useLuckyCandle && (this.data.LuckyCandleCount || 0) <= 0) {
          return { ok: false, executed: false, message: '当前没有可用的「🕯 幸运蜡烛」！' };
        }
        const backup = matchedForged.map((fi) => Object.assign({}, fi));
        for (const k in needNormal) {
          for (let n = 0; n < needNormal[k]; n++) {
            backup.push({ Uid: uid(), ItemId: k, EnhanceLevel: 0, ChenFreeShieldUsed: false, DragonScaleShieldsUsed: 0, BogeSuccessStacks: 0, RegretWatchUsed: false });
          }
        }
        matchedForged.forEach((fi) => {
          const i = this.data.ForgedItems.indexOf(fi);
          if (i >= 0) this.data.ForgedItems.splice(i, 1);
        });
        for (const k in needNormal) this._consumeNormal(k, needNormal[k]);
        let consumedCandle = false;
        if (useLuckyCandle) {
          this.data.LuckyCandleCount = Math.max(0, (this.data.LuckyCandleCount || 0) - 1);
          consumedCandle = true;
        }
        if (this._bumpDailyQuest) this._bumpDailyQuest('Synth', 1);

        const rate = this.getEffectiveEnhancedSynthSuccessChance(targetLv);
        if (consumedCandle || Math.random() * 100.0 < rate) {
          this.data.LastFailure = null;
          const outItem = allSame ? first : pickRandomItemOfRarity(tier);
          this.data.ForgedItems.push({
            Uid: uid(), ItemId: outItem.id, EnhanceLevel: targetLv,
            ChenFreeShieldUsed: false, DragonScaleShieldsUsed: 0, BogeSuccessStacks: 0, RegretWatchUsed: anyRegretUsed
          });
          const isNew = this._recordCodexOnly(outItem.id);
          this.save(); this.emit();
          const cTag = consumedCandle ? '（🕯 幸运蜡烛100%必成！）' : '';
          return {
            ok: true, executed: true, isTwoStar: true, item: outItem, enhanceLevel: targetLv, isNew,
            message: allSame
              ? `★ 强化合成成功！「${outItem.name}」升华至 ${getStarBadge(targetLv)} +${targetLv}！${cTag}`
              : `★ 跨品强化合成成功！随机铸得「${outItem.name}」${getStarBadge(targetLv)} +${targetLv}！${cTag}`
          };
        } else {
          if (!anyRegretUsed) {
            this.data.LastFailure = { Kind: 'Synth', FromShowcase: false, Summary: `合成失败：「${first.name}」目标 +${targetLv}`, RestoredItems: backup };
          } else {
            this.data.LastFailure = null;
          }
          this.save(); this.emit();
          return {
            ok: false, executed: true, failedDestroyed: true,
            message: !anyRegretUsed
              ? `强化合成失败（成功率 ${rate}%）！3 件「${first.name}」已损毁，可用「悔恨的怀表」撤回！`
              : `强化合成失败（成功率 ${rate}%）！参与材料已使用过悔恨的怀表，无法再次撤回。`
          };
        }
      }

      const isTwoStarSame = tier >= 4 && allSame;
      const isPinkRandomTwoStar = tier === 6 && !allSame;
      if (tier === 7 && !isTwoStarSame) return { ok: false, executed: false, message: '黑色遗留仅支持 3 件相同直合 2 星！' };
      matchedForged.forEach((fi) => { const i = this.data.ForgedItems.indexOf(fi); if (i >= 0) this.data.ForgedItems.splice(i, 1); });
      for (const k in needNormal) this._consumeNormal(k, needNormal[k]);
      this.data.LastFailure = null;
      if (this._bumpDailyQuest) this._bumpDailyQuest('Synth', 1);

      if (isTwoStarSame || isPinkRandomTwoStar) {
        const targetItem = isPinkRandomTwoStar ? this._pickRandomItemOfRarity(6) : first;
        this.data.ForgedItems.push({
          Uid: uid(), ItemId: targetItem.id, EnhanceLevel: 3,
          ChenFreeShieldUsed: false, DragonScaleShieldsUsed: 0, BogeSuccessStacks: 0, RegretWatchUsed: anyRegretUsed
        });
        const isNew = this._recordCodexOnly(targetItem.id);
        this.save(); this.emit();
        return {
          ok: true, executed: true, isTwoStar: true, item: targetItem, enhanceLevel: 3, isNew,
          message: isPinkRandomTwoStar
            ? `★★ 粉色融合成功！随机获得 2 星限定「${targetItem.name} ★★ (+3)」`
            : `★★ 升星合成成功！「${targetItem.name} ★★ (+3)」`
        };
      }
      const nextTier = Math.min(6, tier + 1);
      const resItem = this._pickRandomItemOfRarity(nextTier);
      const isNew = this._addNormalItem(resItem.id);
      this.save(); this.emit();
      return { ok: true, executed: true, isTwoStar: false, item: resItem, enhanceLevel: 0, isNew, message: `合成成功！获得 [${getMeta(resItem.rarity).label}] ${resItem.name}` };
    }

    // ==================== 老虎机（按品质一键抽 + 朋套红/粉保底定轨） ====================
    lockSlotPityTarget(tier, itemId) {
      if (tier !== 5 && tier !== 6) return { ok: false, message: '仅支持定轨红色·神话或粉色·限定物品' };
      const sc = this.evaluateShowcase();
      if (!sc.HasPengSet) return { ok: false, message: '需先激活【传奇NPC · 朋套】才能使用保底定轨！' };
      const def = CAT.ITEM_BY_ID[itemId];
      if (!def || def.rarity !== tier || def.excludeDrops) return { ok: false, message: '请选择有效的可掉落目标物品' };
      if (tier === 5) {
        if (this.data.SlotTargetRedItemId) return { ok: false, message: '本轮红色保底定轨已锁定，触发保底前不可更改！' };
        this.data.SlotTargetRedItemId = def.id;
      } else {
        if (this.data.SlotTargetPinkItemId) return { ok: false, message: '本轮粉色保底定轨已锁定，触发保底前不可更改！' };
        this.data.SlotTargetPinkItemId = def.id;
      }
      this.save();
      this.emit();
      return { ok: true, message: `已锁定本轮${getMeta(tier).colorName}保底定轨为「${def.name}」（触发前不可更改）！` };
    }

    spinSlotMachine(boxId) {
      const idx = this.data.PendingBoxes.findIndex((b) => b.Id === boxId);
      if (idx < 0) return { ok: false, message: '请先选择一个未开封礼盒！' };
      const box = this.data.PendingBoxes.splice(idx, 1)[0];
      const sc = this.evaluateShowcase();
      const res = this._spinSingleBox(box, sc);
      this.save();
      this.emit();
      return res;
    }

    spinAllBoxesOfRarity(targetRarity) {
      const batch = [];
      for (let i = this.data.PendingBoxes.length - 1; i >= 0; i--) {
        if ((this.data.PendingBoxes[i].RarityValue | 0) === (targetRarity | 0)) {
          batch.push(this.data.PendingBoxes.splice(i, 1)[0]);
        }
      }
      if (batch.length === 0) return [];
      const sc = this.evaluateShowcase();
      const results = [];
      for (let i = 0; i < batch.length; i++) results.push(this._spinSingleBox(batch[i], sc));
      this.save();
      this.emit();
      return results;
    }

    setSlotWishItem(itemId) {
      if (!this.evaluateShowcase().HasTarotClubSet) {
        return { ok: false, message: '需先在收藏室激活【秘境圣殿 · 塔罗会】套装，才能将老虎机升华为「命运占卜」并许愿！' };
      }
      if (!itemId) {
        this.data.SlotWishItemId = '';
        this.save(); this.emit();
        return { ok: true, message: '已清除当前命运占卜许愿目标' };
      }
      const def = CAT.ITEM_BY_ID[itemId];
      if (!def || def.excludeDrops) return { ok: false, message: '请选择有效的可掉落物品' };
      this.data.SlotWishItemId = def.id;
      this.save(); this.emit();
      const m = getMeta(def.rarity);
      return { ok: true, message: `✨ 命运许愿已设定为「${def.name}」！投入【${m.colorName}·${m.label}礼盒】占卜有 50% 概率直接获得！` };
    }

    _spinSingleBox(box, sc) {
      const boxRarity = box.RarityValue | 0;
      this.data.SlotTotalSpins++;
      this.data.SlotPityRed++;
      this.data.SlotPityPink++;

      // 命运占卜/老虎机使用礼盒同样计入商店自动刷新与每日任务（礼盒使用 + 老虎机次数）
      if (this._bumpDailyQuest) { this._bumpDailyQuest('Boxes', 1); this._bumpDailyQuest('Slot', 1); }
      this.data.BoxesOpenedSinceShopRefresh++;
      if (this.data.BoxesOpenedSinceShopRefresh >= SHOP_REFRESH_EVERY_BOXES) {
        this.data.BoxesOpenedSinceShopRefresh = 0;
        this._refreshShop(true);
      }

      // 塔罗会套装专属命运许愿：仅激活【塔罗会】后生效，投入同品质礼盒 50% 直接获得愿望物品！
      if (sc.HasTarotClubSet && this.data.SlotWishItemId) {
        const wDef = CAT.ITEM_BY_ID[this.data.SlotWishItemId];
        if (wDef && !wDef.excludeDrops && wDef.rarity === boxRarity && Math.random() < 0.50) {
          const isNew = this._addNormalItem(wDef.id);
          return {
            ok: true, isMiss: false, item: wDef, isNew, triggeredWish: true,
            redPity: false, pinkPity: false, pengTarget: false,
            message: `✨ 命运许愿应验！直接占卜获得「${wDef.name}」！`
          };
        }
      }

      let rolled = null;
      let redPity = false, pinkPity = false, pengTarget = false;
      if (this.data.SlotPityPink >= SLOT_PITY_PINK) {
        rolled = 6; this.data.SlotPityPink = 0; pinkPity = true;
        if (this.data.SlotPityRed >= SLOT_PITY_RED) this.data.SlotPityRed = SLOT_PITY_RED - 1;
      } else if (this.data.SlotPityRed >= SLOT_PITY_RED) {
        rolled = 5; this.data.SlotPityRed = 0; redPity = true;
      } else {
        rolled = this._rollSlotRarity(boxRarity, sc.HasPolarEasterEgg);
        if (rolled === 6) this.data.SlotPityPink = 0;
        else if (rolled === 5) this.data.SlotPityRed = 0;
      }

      let isMiss = false, item = null, isNew = false, lbFloor = false, msg = '';
      if (rolled === null) {
        if (sc.HasLaoBing1) {
          item = CAT.ITEM_BY_ID['w_01'];
          isNew = this._addNormalItem(item.id);
          lbFloor = true;
          msg = '老冰套1.0守护触发！保底获得「蓝海点8」';
        } else {
          isMiss = true;
          msg = '「下次好远哦」—— 已累计保底进度！';
        }
      } else {
        if (pinkPity && sc.HasPengSet && this.data.SlotTargetPinkItemId) {
          const td = CAT.ITEM_BY_ID[this.data.SlotTargetPinkItemId];
          if (td && td.rarity === 6 && !td.excludeDrops) { item = td; pengTarget = true; }
          this.data.SlotTargetPinkItemId = '';
        } else if (redPity && sc.HasPengSet && this.data.SlotTargetRedItemId) {
          const td = CAT.ITEM_BY_ID[this.data.SlotTargetRedItemId];
          if (td && td.rarity === 5 && !td.excludeDrops) { item = td; pengTarget = true; }
          this.data.SlotTargetRedItemId = '';
        }
        if (!item) item = this._pickRandomItemOfRarity(rolled);
        isNew = this._addNormalItem(item.id);
        msg = pengTarget ? `★ 朋套定轨必出！「${item.name}」！` : `恭喜抽中「${item.name}」！`;
      }
      return { ok: true, isMiss, item, isNew, redPity, pinkPity, pengTarget, lbFloor, message: msg };
    }

    _rollSlotRarity(boxRarity, polarEgg) {
      // 下次版本大更新前限时：有小概率直接刷新出「黑色·遗留」(索引8 -> rarity=7)
      const tbl = [
        [57.97, 29.0, 10.0, 2.5, 0.42, 0.069, 0.01, 0.001, 0.03],
        [45.94, 20.0, 24.0, 8.2, 1.5, 0.256, 0.04, 0.004, 0.06],
        [31.88, 0.0, 23.0, 35.0, 8.5, 1.3, 0.18, 0.02, 0.12],
        [17.75, 0.0, 0.0, 26.0, 46.0, 8.92, 1.0, 0.08, 0.25],
        [0.0, 0.0, 0.0, 0.0, 71.5, 24.5, 3.25, 0.25, 0.50],
        [0.0, 0.0, 0.0, 0.0, 49.0, 38.2, 11.0, 0.8, 1.00],
        [0.0, 0.0, 0.0, 0.0, 26.0, 47.5, 22.0, 2.5, 2.00],
        [0.0, 0.0, 0.0, 0.0, 24.5, 47.5, 22.0, 2.5, 3.50]
      ];
      const w = (tbl[boxRarity] || tbl[0]).slice();
      if (polarEgg) {
        if (w[0] > 0) {
          const delta = Math.min(w[0], 10.0);
          w[0] -= delta;
          let winSum = 0;
          for (let i = 1; i < w.length; i++) winSum += w[i];
          if (winSum > 0) for (let i = 1; i < w.length; i++) if (w[i] > 0) w[i] += delta * (w[i] / winSum);
        } else {
          const shift = Math.min(w[4], 10.0);
          w[4] -= shift;
          const hi = w[5] + w[6] + w[7];
          if (hi > 0) { w[5] += shift * (w[5] / hi); w[6] += shift * (w[6] / hi); w[7] += shift * (w[7] / hi); }
        }
      }
      const roll = Math.random() * 100.0;
      let acc = 0;
      for (let i = 0; i < w.length; i++) {
        acc += w[i];
        if (roll <= acc) return i === 0 ? null : (i - 1);
      }
      return boxRarity >= 4 ? 3 : null;
    }

    // ==================== 锻造（报销单消耗 + 收藏室原地强化） ====================
    getEffectiveForgeChance(curLv, bogeStacks) {
      let rate = curLv < FORGE_CHANCE.length ? FORGE_CHANCE[Math.max(0, curLv)] : 3.0;
      const sc = this.evaluateShowcase();
      if (this.data.PermanentCabbageForgeBonus || sc.HasCabbageSet) rate += 5.0;
      if (sc.HasBogeSet && bogeStacks > 0) rate += Math.min(MAX_BOGE_STACKS, bogeStacks) * BOGE_BONUS_PER_STACK;
      return Math.min(100.0, rate);
    }

    forgeItem(uidStr, itemId, isShowcase, useDragonScale) {
      const sc = this.evaluateShowcase();
      let entry = null, idx = -1;
      if (isShowcase) {
        idx = this.data.ShowcaseItems.findIndex((x) => x.Uid === uidStr);
        if (idx < 0) return { executed: false, message: '收藏室中未找到该藏品' };
        entry = this.data.ShowcaseItems[idx];
        itemId = entry.ItemId;
      } else if (uidStr) {
        idx = this.data.ForgedItems.findIndex((x) => x.Uid === uidStr);
        if (idx < 0) return { executed: false, message: '仓库中未找到该强化物品' };
        entry = this.data.ForgedItems[idx];
        itemId = entry.ItemId;
      } else {
        if (this._getNormalCount(itemId) <= 0) return { executed: false, message: '仓库中没有该物品' };
      }

      const def = CAT.ITEM_BY_ID[itemId];
      if (!def) return { executed: false, message: '未知物品' };

      const curLv = entry ? (entry.EnhanceLevel || 0) : 0;
      const slipCost = getForgeSlipCost(def.rarity, curLv);
      if (this.data.ReimbursementSlipCount < slipCost) {
        return { executed: false, message: `报销单不足！需要 ${slipCost} 张（当前 ${this.data.ReimbursementSlipCount} 张），请去仓库分解藏品获取。` };
      }
      this.data.ReimbursementSlipCount -= slipCost;

      const prevStars = getItemStars(curLv);
      const scaleUsed = entry ? (entry.DragonScaleShieldsUsed || 0) : 0;
      const bogeStacks = entry ? (entry.BogeSuccessStacks || 0) : 0;
      const chenAvail = sc.HasChenSet && (!entry || !entry.ChenFreeShieldUsed);
      const canScale = !chenAvail && useDragonScale && this.data.DragonScaleCount > 0 && scaleUsed < MAX_DRAGON_SCALES_PER_ITEM;
      const chance = this.getEffectiveForgeChance(curLv, bogeStacks);
      if (sc.HasCabbageSet) this.data.PermanentCabbageForgeBonus = true;

      const ok = (Math.random() * 100.0) < chance;
      const res = { executed: true, succeeded: false, destroyed: false, shielded: false, ascended: false, ascendedItem: null, isNew: false, resultUid: null, isShowcase };

      if (ok) {
        const nextLv = curLv + 1;
        if (nextLv >= 8 && def.rarity < 7) {
          if (isShowcase) this.data.ShowcaseItems.splice(idx, 1);
          else if (entry) this.data.ForgedItems.splice(idx, 1);
          else this._consumeNormal(itemId, 1);

          const asc = this._pickRandomItemOfRarity(def.rarity + 1);
          res.succeeded = true; res.ascended = true; res.ascendedItem = asc;
          res.isNew = this._addNormalItem(asc.id);
          res.message = `★ +8 锻造升阶！「${def.name}」飞升为 [${getMeta(asc.rarity).label}] ${asc.name}（已收入仓库）！`;
        } else {
          if (!entry) {
            this._consumeNormal(itemId, 1);
            entry = { Uid: uid(), ItemId: itemId, EnhanceLevel: 1, ChenFreeShieldUsed: false, DragonScaleShieldsUsed: 0, BogeSuccessStacks: sc.HasBogeSet ? 1 : 0 };
            this.data.ForgedItems.push(entry);
          } else {
            entry.EnhanceLevel = nextLv;
            if (sc.HasBogeSet && (entry.BogeSuccessStacks || 0) < MAX_BOGE_STACKS) entry.BogeSuccessStacks = (entry.BogeSuccessStacks || 0) + 1;
          }
          const newStars = getItemStars(entry.EnhanceLevel);
          res.succeeded = true; res.resultUid = entry.Uid;
          const starTag = newStars > prevStars ? ` ★晋升${newStars}星！` : '';
          res.message = `强化成功！「${def.name}」升至 +${entry.EnhanceLevel}${starTag}（战力估值 ${getEnhancedValue(def, entry.EnhanceLevel)}）`;
        }
      } else {
        if (chenAvail) {
          if (!entry) {
            this._consumeNormal(itemId, 1);
            entry = { Uid: uid(), ItemId: itemId, EnhanceLevel: 0, ChenFreeShieldUsed: true, DragonScaleShieldsUsed: 0, BogeSuccessStacks: 0 };
            this.data.ForgedItems.push(entry);
          } else {
            entry.ChenFreeShieldUsed = true;
          }
          res.shielded = true; res.resultUid = entry.Uid;
          res.message = `强化失败，但「宸套」免费保护生效！保住了「${def.name} +${entry.EnhanceLevel}」`;
        } else if (canScale) {
          this.data.DragonScaleCount--;
          if (!entry) {
            this._consumeNormal(itemId, 1);
            entry = { Uid: uid(), ItemId: itemId, EnhanceLevel: 0, ChenFreeShieldUsed: false, DragonScaleShieldsUsed: 1, BogeSuccessStacks: 0 };
            this.data.ForgedItems.push(entry);
          } else {
            entry.DragonScaleShieldsUsed = (entry.DragonScaleShieldsUsed || 0) + 1;
          }
          res.shielded = true; res.resultUid = entry.Uid;
          res.message = `强化失败，消耗 1 片「开裂的龙鳞」保住了「${def.name}」（已用 ${entry.DragonScaleShieldsUsed}/3）`;
        } else {
          const alreadyWatch = !!(entry && entry.RegretWatchUsed);
          const lostSnap = {
            Uid: (entry && entry.Uid) ? entry.Uid : uid(),
            ItemId: def.id,
            EnhanceLevel: entry ? (entry.EnhanceLevel || 0) : 0,
            ChenFreeShieldUsed: !!(entry && entry.ChenFreeShieldUsed),
            DragonScaleShieldsUsed: entry ? (entry.DragonScaleShieldsUsed || 0) : 0,
            BogeSuccessStacks: entry ? (entry.BogeSuccessStacks || 0) : 0,
            RegretWatchUsed: alreadyWatch
          };
          if (isShowcase) this.data.ShowcaseItems.splice(idx, 1);
          else if (entry) this.data.ForgedItems.splice(idx, 1);
          else this._consumeNormal(itemId, 1);
          res.destroyed = true;
          if (!alreadyWatch) {
            this.data.LastFailure = {
              Kind: 'Forge', FromShowcase: !!isShowcase,
              Summary: `${isShowcase ? '收藏室' : '仓库'}强化失败：「${def.name} +${lostSnap.EnhanceLevel}」`,
              RestoredItems: [lostSnap]
            };
            res.message = `强化失败！「${def.name}」已碎裂丢失…（可用「悔恨的怀表」撤回）`;
          } else {
            this.data.LastFailure = null;
            res.message = `强化失败！「${def.name}」已碎裂丢失（该物品已使用过悔恨的怀表）`;
          }
        }
      }

      this.save();
      this.emit();
      return res;
    }

    // ==================== 收藏室（自由 36 / 套装 60 独立计数） ====================
    moveToShowcase(uidStr, itemId) {
      let fIdx = -1;
      if (uidStr) {
        fIdx = this.data.ForgedItems.findIndex((x) => x.Uid === uidStr);
        if (fIdx < 0) return { ok: false, message: '仓库中未找到该物品' };
        itemId = this.data.ForgedItems[fIdx].ItemId;
      } else {
        if (this._getNormalCount(itemId) <= 0) return { ok: false, message: '仓库中数量不足' };
      }
      const def = CAT.ITEM_BY_ID[itemId];
      if (!def) return { ok: false, message: '未知物品' };

      const isFig = isFigurineItem(itemId);
      const isSetDef = !isFig && isRoleSetItem(itemId);
      let normCnt = 0, setCnt = 0, figCnt = 0;
      const existingSetIds = {};
      this.data.ShowcaseItems.forEach((e) => {
        if (isFigurineItem(e.ItemId)) figCnt++;
        else if (isRoleSetItem(e.ItemId) && !existingSetIds[e.ItemId]) {
          existingSetIds[e.ItemId] = true;
          setCnt++;
        } else normCnt++;
      });
      const goesToSet = isSetDef && !existingSetIds[itemId];
      const maxNormCap = this.getMaxNormalShowcaseCapacity();
      if (isFig && figCnt >= MAX_FIGURINE_SHOWCASE) return { ok: false, message: `手办展柜已满（${MAX_FIGURINE_SHOWCASE}格）` };
      if (goesToSet && setCnt >= MAX_SET_SHOWCASE) return { ok: false, message: `套装藏品展位已满（${MAX_SET_SHOWCASE}格）` };
      if (!isFig && !goesToSet && normCnt >= maxNormCap) {
        return { ok: false, message: isSetDef ? `套装展柜同款限放1件，且自由展柜已满（${maxNormCap}格）` : `自由收藏室已满（${maxNormCap}格）` };
      }

      let entry;
      if (uidStr) {
        const f = this.data.ForgedItems.splice(fIdx, 1)[0];
        entry = {
          Uid: f.Uid, ItemId: f.ItemId, EnhanceLevel: f.EnhanceLevel || 0,
          ChenFreeShieldUsed: !!f.ChenFreeShieldUsed, DragonScaleShieldsUsed: f.DragonScaleShieldsUsed || 0,
          BogeSuccessStacks: f.BogeSuccessStacks || 0, RegretWatchUsed: !!f.RegretWatchUsed
        };
      } else {
        this._consumeNormal(itemId, 1);
        entry = { Uid: uid(), ItemId: itemId, EnhanceLevel: 0, ChenFreeShieldUsed: false, DragonScaleShieldsUsed: 0, BogeSuccessStacks: 0, RegretWatchUsed: false };
      }
      this.data.ShowcaseItems.push(entry);
      const after = this.evaluateShowcase();
      if (after.HasCabbageSet) this.data.PermanentCabbageForgeBonus = true;
      this.evaluateAchievements(true);
      this.save();
      this.emit();
      return { ok: true, message: `已将「${def.name}」放入${isFig ? '手办展柜' : (goesToSet ? '套装展位' : (isSetDef ? '自由展柜（套装同款限1件）' : '自由收藏室'))}！` };
    }

    removeFromShowcase(entryUid) {
      const idx = this.data.ShowcaseItems.findIndex((e) => e.Uid === entryUid);
      if (idx < 0) return { ok: false, message: '收藏室中未找到该藏品' };
      const e = this.data.ShowcaseItems.splice(idx, 1)[0];
      if ((e.EnhanceLevel || 0) > 0 || e.ChenFreeShieldUsed || (e.DragonScaleShieldsUsed || 0) > 0 || (e.BogeSuccessStacks || 0) > 0 || e.RegretWatchUsed) {
        this.data.ForgedItems.push({
          Uid: e.Uid, ItemId: e.ItemId, EnhanceLevel: e.EnhanceLevel || 0,
          ChenFreeShieldUsed: !!e.ChenFreeShieldUsed, DragonScaleShieldsUsed: e.DragonScaleShieldsUsed || 0,
          BogeSuccessStacks: e.BogeSuccessStacks || 0, RegretWatchUsed: !!e.RegretWatchUsed
        });
      } else {
        this._addNormalItem(e.ItemId);
      }
      this.save();
      this.emit();
      const def = CAT.ITEM_BY_ID[e.ItemId];
      return { ok: true, message: `已将「${def ? def.name : e.ItemId}」取回仓库！` };
    }

    autoFillRoleSet(setId) {
      const set = CAT.ROLE_SETS.find((s) => s.id === setId);
      if (!set) return { ok: false, added: 0, message: '未找到该套装' };
      const placed = {};
      const countedSet = {};
      let curSetCnt = 0, curFigCnt = 0;
      this.data.ShowcaseItems.forEach((e) => {
        placed[e.ItemId] = true;
        if (isFigurineItem(e.ItemId)) curFigCnt++;
        else if (isRoleSetItem(e.ItemId) && !countedSet[e.ItemId]) { countedSet[e.ItemId] = true; curSetCnt++; }
      });

      let added = 0;
      set.itemIds.forEach((itemId) => {
        if (placed[itemId]) return;
        const isFig = isFigurineItem(itemId);
        if (isFig && curFigCnt >= MAX_FIGURINE_SHOWCASE) return;
        if (!isFig && curSetCnt >= MAX_SET_SHOWCASE) return;

        let bestIdx = -1;
        for (let i = 0; i < this.data.ForgedItems.length; i++) {
          if (this.data.ForgedItems[i].ItemId === itemId) {
            if (bestIdx < 0 || (this.data.ForgedItems[i].EnhanceLevel || 0) > (this.data.ForgedItems[bestIdx].EnhanceLevel || 0)) bestIdx = i;
          }
        }
        let entry = null;
        if (bestIdx >= 0) {
          const fi = this.data.ForgedItems.splice(bestIdx, 1)[0];
          entry = {
            Uid: fi.Uid, ItemId: fi.ItemId, EnhanceLevel: fi.EnhanceLevel || 0,
            ChenFreeShieldUsed: !!fi.ChenFreeShieldUsed, DragonScaleShieldsUsed: fi.DragonScaleShieldsUsed || 0,
            BogeSuccessStacks: fi.BogeSuccessStacks || 0, RegretWatchUsed: !!fi.RegretWatchUsed
          };
        } else if (this._getNormalCount(itemId) > 0) {
          this._consumeNormal(itemId, 1);
          entry = { Uid: uid(), ItemId: itemId, EnhanceLevel: 0, ChenFreeShieldUsed: false, DragonScaleShieldsUsed: 0, BogeSuccessStacks: 0, RegretWatchUsed: false };
        }
        if (entry) {
          this.data.ShowcaseItems.push(entry);
          placed[itemId] = true;
          if (isFig) curFigCnt++; else curSetCnt++;
          added++;
        }
      });

      if (added <= 0) return { ok: false, added: 0, message: '仓库中没有该套装尚未放入的新组件（或套装展位已满）' };
      const after = this.evaluateShowcase();
      if (after.HasCabbageSet) this.data.PermanentCabbageForgeBonus = true;
      this.save();
      this.emit();
      const haveNow = set.itemIds.filter((id) => !!placed[id]).length;
      const active = haveNow === set.itemIds.length;
      return {
        ok: true, added,
        message: active
          ? `✨ 一键补齐成功！放入 ${added} 件，【${set.name}】已集齐并激活！`
          : `✨ 已一键放入 ${added} 件【${set.name}】组件（进度 ${haveNow}/${set.itemIds.length}）！`
      };
    }

    evaluateShowcase() {
      const sum = {
        TotalPower: 0, NormalItemCount: 0, SetItemCount: 0, FigurineItemCount: 0,
        HasLaoBing1: false, HasLaoBing2: false, HasLaoBing3: false, HasHaoSet: false, HasChenSet: false,
        HasCabbageSet: false, HasGoldSet: false, HasBogeSet: false, HasRuiSet: false, HasPengSet: false,
        HasTarotClubSet: false, HasCasinoKingSet: false, HasNinjaGodSet: false, HasPirateKingSet: false, HasDeltaOpsSet: false, HasPokemonSet: false, HasMidnightLordSet: false,
        HasPolarEasterEgg: false, Items: [], ActiveSynergyTags: []
      };
      const present = {};
      const themeUnique = {};
      const rarityCounts = {};
      this.data.ShowcaseItems.forEach((e) => {
        const d = CAT.ITEM_BY_ID[e.ItemId];
        if (!d) return;
        present[d.id] = true;
        if (d.theme) {
          if (!themeUnique[d.theme]) themeUnique[d.theme] = {};
          themeUnique[d.theme][d.id] = true;
        }
        rarityCounts[d.rarity] = (rarityCounts[d.rarity] || 0) + 1;
      });

      const bestFullSet = {};
      const progMap = {};
      CAT.ROLE_SETS.forEach((set) => {
        let have = 0;
        set.itemIds.forEach((id) => { if (present[id]) have++; });
        progMap[set.id] = have;
        if (have === set.itemIds.length) {
          if (set.id === 'laobing_1') sum.HasLaoBing1 = true;
          else if (set.id === 'laobing_2') sum.HasLaoBing2 = true;
          else if (set.id === 'laobing_3') sum.HasLaoBing3 = true;
          else if (set.id === 'hao_set') sum.HasHaoSet = true;
          else if (set.id === 'chen_set') sum.HasChenSet = true;
          else if (set.id === 'cabbage_set') sum.HasCabbageSet = true;
          else if (set.id === 'gold_set') sum.HasGoldSet = true;
          else if (set.id === 'boge_set') sum.HasBogeSet = true;
          else if (set.id === 'rui_set') sum.HasRuiSet = true;
          else if (set.id === 'peng_set') sum.HasPengSet = true;
          else if (set.id === 'tarot_club_set') sum.HasTarotClubSet = true;
          else if (set.id === 'casino_king_set') sum.HasCasinoKingSet = true;
          else if (set.id === 'ninja_god_set') sum.HasNinjaGodSet = true;
          else if (set.id === 'pirate_king_set') sum.HasPirateKingSet = true;
          else if (set.id === 'delta_ops_set') sum.HasDeltaOpsSet = true;
          else if (set.id === 'pokemon_master_set') sum.HasPokemonSet = true;
          else if (set.id === 'midnight_lord_set') sum.HasMidnightLordSet = true;
          sum.ActiveSynergyTags.push(`★ ${set.name} (${set.mult}x)`);
          set.itemIds.forEach((id) => {
            if (!bestFullSet[id] || set.mult > bestFullSet[id].mult) bestFullSet[id] = set;
          });
        }
      });
      sum.HasPolarEasterEgg = sum.HasBogeSet && sum.HasRuiSet;
      if (sum.HasPolarEasterEgg) sum.ActiveSynergyTags.push('❄ 极寒之地 · 双人共鸣');

      const seenSetIds = {};
      this.data.ShowcaseItems.forEach((e) => {
        const d = CAT.ITEM_BY_ID[e.ItemId];
        if (!d) return;
        let mult = 1.0, label = '独立陈列 1.0x', activeSetId = null;
        if (bestFullSet[d.id]) {
          mult = bestFullSet[d.id].mult;
          label = `${bestFullSet[d.id].name} ${mult}x`;
          activeSetId = bestFullSet[d.id].id;
        } else {
          CAT.ROLE_SETS.forEach((set) => {
            const p = progMap[set.id];
            if (p >= 2 && set.itemIds.indexOf(d.id) >= 0) {
              const pm = Math.min(1.70, 1.15 + 0.12 * p);
              if (pm > mult) { mult = pm; label = `${set.name}羁绊(${p}/${set.itemIds.length}) ${pm.toFixed(2)}x`; }
            }
          });
          if (d.theme && themeUnique[d.theme]) {
            const cnt = Object.keys(themeUnique[d.theme]).length;
            if (cnt >= 2) {
              const tm = Math.min(1.85, 1.10 + 0.12 * (cnt - 1));
              if (tm > mult) { mult = tm; label = `${d.theme}关联 ${tm.toFixed(2)}x`; }
            }
          }
          if ((rarityCounts[d.rarity] || 0) >= 3) { mult += 0.10; label += '+共振'; }
        }
        const baseVal = getEnhancedValue(d, e.EnhanceLevel || 0);
        const power = Math.round(baseVal * mult);
        sum.TotalPower += power;
        const isFig = isFigurineItem(d.id);
        const isSet = !isFig && isRoleSetItem(d.id) && !seenSetIds[d.id];
        if (isFig) sum.FigurineItemCount++;
        else if (isSet) {
          seenSetIds[d.id] = true;
          sum.SetItemCount++;
        } else sum.NormalItemCount++;
        sum.Items.push({ Entry: e, Def: d, BaseValue: baseVal, Multiplier: mult, Power: power, SynergyLabel: label, ActiveSetId: activeSetId, IsSetItem: isSet, IsFigurineItem: isFig });
      });
      sum.PetPower = (window.TLR_PETS && window.TLR_PETS.getTotalPetsPower) ? window.TLR_PETS.getTotalPetsPower(this) : 0;
      sum.TotalPower += sum.PetPower;
      return sum;
    }
  }

  // ==================== iOS 与安卓完全统一的加速度计走路计步器 ====================
  class UnifiedStepPedometer {
    constructor(onStep) {
      this.onStep = onStep;
      this.active = false;
      this.gx = 0; this.gy = 0; this.gz = 9.8;
      this.lastStepAt = 0;
      this.prevMag = 0;
      this.rising = false;
      this.wakeLock = null;
      this._handler = this._onMotion.bind(this);
    }

    async toggle() {
      if (this.active) {
        this.stop();
        return { active: false, message: '已关闭走路计步掉盒' };
      }
      if (typeof window.DeviceMotionEvent === 'undefined') {
        return { active: false, message: '当前设备或浏览器不支持运动传感器（请用手机 Safari / Chrome 打开）' };
      }
      // iOS 13+ Safari 需用户点击手势显式请求传感器权限
      if (typeof window.DeviceMotionEvent.requestPermission === 'function') {
        try {
          const perm = await window.DeviceMotionEvent.requestPermission();
          if (perm !== 'granted') {
            return { active: false, message: '未授予运动与方向权限，无法计步（可在 Safari 设置中允许）' };
          }
        } catch (e) {
          return { active: false, message: '传感器权限请求失败：' + (e.message || e) };
        }
      }
      window.addEventListener('devicemotion', this._handler, true);
      this.active = true;
      // 尝试申请屏幕防休眠锁，让苹果和安卓在散步时都能稳定计步
      if (navigator.wakeLock && navigator.wakeLock.request) {
        try { this.wakeLock = await navigator.wakeLock.request('screen'); } catch (e) {}
      }
      return { active: true, message: '走路掉盒已开启！保持页面亮屏散步，每走 20 步就有几率掉落礼盒（iOS/安卓标准完全一致）' };
    }

    stop() {
      window.removeEventListener('devicemotion', this._handler, true);
      this.active = false;
      if (this.wakeLock) {
        try { this.wakeLock.release(); } catch (e) {}
        this.wakeLock = null;
      }
    }

    _onMotion(e) {
      const a = e.accelerationIncludingGravity;
      if (!a || (a.x === null && a.y === null && a.z === null)) return;
      const x = a.x || 0, y = a.y || 0, z = a.z || 0;
      // 低通滤波分离重力，确保苹果与安卓坐标系符号差异不影响合加速度模长
      this.gx = 0.85 * this.gx + 0.15 * x;
      this.gy = 0.85 * this.gy + 0.15 * y;
      this.gz = 0.85 * this.gz + 0.15 * z;
      const dx = x - this.gx, dy = y - this.gy, dz = z - this.gz;
      const mag = Math.sqrt(dx * dx + dy * dy + dz * dz);

      const now = Date.now();
      // 峰值检测 + 步频过滤（360ms~1400ms 且排除暴力甩手机 >16）
      if (mag > 2.0 && mag < 16.0 && mag > this.prevMag) {
        this.rising = true;
      } else if (this.rising && mag < this.prevMag && this.prevMag > 2.15) {
        this.rising = false;
        if (now - this.lastStepAt >= 360) {
          this.lastStepAt = now;
          if (this.onStep) this.onStep(1);
        }
      }
      this.prevMag = mag;
    }
  }

  return {
    PATROL_INTERVAL_MS, STEPS_PER_ROLL, SHOP_REFRESH_COST, MAX_MANUAL_SHOP_REFRESHES, SHOP_REFRESH_EVERY_BOXES,
    DRAGON_SCALE_PRICE, REGRET_WATCH_PRICE, LUCKY_CANDLE_PRICE, MAX_DRAGON_SCALES_PER_ITEM, MAX_NORMAL_SHOWCASE, MAX_SET_SHOWCASE, MAX_FIGURINE_SHOWCASE,
    SLOT_PITY_RED, SLOT_PITY_PINK,
    getMeta, getItemStars, getStarBadge, getRoleSetsForItem, isRoleSetItem, isFigurineItem, getRoleSetLabelForItem,
    getEnhancedValue, getSellBaseValue, getDisassembleSlips, getForgeSlipCost, getEnhancedSynthSuccessChance, getShopBuyPrice,
    CozyAudio, MobileGameEngine, UnifiedStepPedometer
  };
})();
