// 渡鸦大赌场 & 每日任务 · 手机 PWA 完整模块（100% 同步 PC v3.0.0 机制与存档结构）
(function () {
  const CAT = window.TLR_CATALOG;
  const ENG = window.TLR_ENGINE;
  const Proto = ENG.MobileGameEngine.prototype;

  const MIN_ENTRY_CHIPS = 8888;
  const MIN_BET = 1000;
  const MAX_BET = 5000;
  const CASHOUT_TAX_RATE = 0.10;
  const MAX_SHOP_REFRESH = 5;
  const EXQ_PRICES = { 5: 15000, 6: 25000, 7: 50000 };
  const EXQ_DAILY_LIMITS = { 5: 5, 6: 2, 7: 1 };
  const ZJH_TIERS = [
    { name: '初级局', ante: 1000, cap: 7000, step: 500, maxUnit: 2000 },
    { name: '中级局', ante: 2000, cap: 18000, step: 1000, maxUnit: 4500 },
    { name: 'VIP豪赌局', ante: 5000, cap: 36000, step: 2500, maxUnit: 10000 }
  ];

  let _audioCtx = null;
  function playGunshot(isLive) {
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      if (!_audioCtx) _audioCtx = new AC();
      if (_audioCtx.state === 'suspended') _audioCtx.resume();
      const ctx = _audioCtx, now = ctx.currentTime;
      if (isLive) {
        const dur = 0.34;
        const buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * dur), ctx.sampleRate);
        const d = buf.getChannelData(0);
        for (let i = 0; i < d.length; i++) {
          const t = i / ctx.sampleRate;
          const env = Math.exp(-t * 14);
          d[i] = ((Math.random() * 2 - 1) * 0.85 + Math.sin(t * 2 * Math.PI * (120 - t * 240)) * 0.7) * env;
        }
        const src = ctx.createBufferSource();
        src.buffer = buf;
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.45, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + dur);
        src.connect(g); g.connect(ctx.destination); src.start(now);
      } else {
        const osc = ctx.createOscillator(), g = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(1450, now);
        osc.frequency.exponentialRampToValueAtTime(420, now + 0.055);
        g.gain.setValueAtTime(0.22, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
        osc.connect(g); g.connect(ctx.destination);
        osc.start(now); osc.stop(now + 0.065);
      }
    } catch (_) {}
  }

  const NPC_QUOTES = {
    hippo: {
      win: ['哼哧——！全归我了！这些亮晶晶的筹码，闻起来比你那些破收藏品香多了！', '啊呜！又一口吞下！我就喜欢看你爆牌时那副肉痛的表情！'],
      lose: ['呃啊啊！吐出来……居然要我从嘴里把金币吐出来！这绝对是发牌机坏了！', '哼哧！别得意，你只是暂时替我保管这些筹码，下一把我就连本带利吞回来！'],
      taunt: ['就押500？塞我牙缝都不够！你仓库里那些宝贝是用来供着的吗？', '那只黑渡鸦没教过你吗？在我的牌桌上，贪心的人才会赢得盆满钵满。'],
      allin: ['哦豁！！5000仿真币！好大一顿美餐！来吧，让我看看你有没有命把它们带走！', '哈哈哈哈！这才像个赌徒！把你的全部家当都推过来，我一口吃下！'],
      standoff: ['才这点点数就敢停牌？再来一张吧，万一正好21点呢……哼哧。', '快点决定，我的大嘴都已经张开等着接你的筹码了。']
    },
    vulture: {
      win: ['嘎哈哈哈哈！砰！正中眉心！早就说过你这种软脚虾撑不过三枪！', '抬走！下一个！把桌上的筹码全扫进老子的口袋里！'],
      lose: ['咳……呸！该死的臭运气！你小子是把那只黑渡鸦的幸运全偷来了吗？！', '可恶！这把破枪绝对卡壳了！别走，重新装弹，老子不服！'],
      taunt: ['连扣扳机的胆子都没有，还敢来我的桌子上赌命？滚回去敲你的破键盘吧！', '朝自己开枪啊！是空包弹就能连开两枪，你敢不敢赌啊，懦夫？！'],
      allin: ['嘎！终于有点血性了！全押是吧？来啊，今天咱俩必须倒下一个！', '好！老子就喜欢你这种不要命的疯子！把子弹上满，干就完了！'],
      standoff: ['磨蹭什么呢？！枪都要生锈了！要么崩了我，要么崩了你自己，快点！', '手在抖啊，小家伙？听听这转轮的声音，下一发绝对是实弹！']
    },
    snake: {
      win: ['嘶嘶……真可惜，你那些漂亮的收集品，现在归我了。凭什么只有你能拥有它们？', '你的眼神早就出卖了你的烂牌，嘶……乖乖把筹码交出来吧。'],
      lose: ['嘶！！不可能！你怎么会有这么好的牌运？！这不公平，凭什么好运都在你那边！', '该死……连那只黑渡鸦都偏心你，连发牌员都在帮你是吗？！'],
      taunt: ['闷牌不敢看？还是看了牌吓得不敢加注了？你配得上你仓库里的那些宝贝吗？', '我赌你手里连个对子都没有，嘶……有种就开牌看看啊。'],
      allin: ['嘶嘶嘶……全都押上了？好啊，我就等着看你一无所有、跌进泥潭的样子！', '疯了吧你！把所有筹码都推出来……如果我赢了，你一定会痛不欲生吧？我跟了！'],
      standoff: ['嘶……我在想，你到底是在虚张声势，还是真的拿到了好牌呢？', '跟注？还是弃牌？听听我尾巴摇响的声音，你心跳加速了哦……']
    },
    dove: {
      win: ['咕咕，真遗憾呀，我这只和平的鸽子从来不说谎呢……承让了，筹码我就收下了。', '哎呀，怎么能轻易怀疑一位绅士的话呢？下次记得多信任我一点哦，咕咕。'],
      lose: ['咕……！失算了。呵呵，真没想到，你撒起谎来比我还要面不改色呢。', '哎呀呀，看来今天圣光没有眷顾我。不过没关系，鸽子的记性可是很好的……'],
      taunt: ['你那只黑渡鸦朋友看起来凶巴巴的，你该不会也像它一样，连演戏都不会吧？', '咕咕，不敢开我的盅吗？只要掀开盖子，说不定就能抓到我撒谎哦——如果你敢的话。'],
      allin: ['咕咕……真是令人动容的孤注一掷。愿和平与你同在，虽然你的筹码马上就要归我了。', '把全部身家押在一场谎言游戏上？呵呵，多么迷人的愚蠢，我接受你的挑战。'],
      standoff: ['咕咕，你确定要喊这个数字吗？我手里可是有6颗骰子哦，要不要再想想？', '信任是这世上最美妙的东西，但我觉得……你刚才好像在骗我呢。']
    }
  };

  function pickQuote(npc, mood) {
    const arr = (NPC_QUOTES[npc] && NPC_QUOTES[npc][mood]) || (NPC_QUOTES[npc] && NPC_QUOTES[npc].standoff) || [''];
    return arr[Math.floor(Math.random() * arr.length)];
  }
  function todayKey() {
    const d = new Date();
    const p = (n) => (n < 10 ? '0' + n : '' + n);
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
  }
  function uid() { return (Date.now().toString(16) + Math.random().toString(16).slice(2, 10)).slice(0, 16); }

  // ==================== 每日任务引擎扩展 ====================
  Proto._ensureDailyQuestToday = function () {
    if (!this.data.DailyQuests) this.data.DailyQuests = { DateKey: '', BoxesUsed: 0, CasinoGames: 0, SynthsDone: 0, SlotSpins: 0, MidnightWins: 0, ClaimedIds: [] };
    if (typeof this.data.DailyQuests.MidnightWins !== 'number') this.data.DailyQuests.MidnightWins = 0;
    if (!Array.isArray(this.data.DailyQuests.ClaimedIds)) this.data.DailyQuests.ClaimedIds = [];
    const tk = todayKey();
    if (this.data.DailyQuests.DateKey !== tk) {
      this.data.DailyQuests = { DateKey: tk, BoxesUsed: 0, CasinoGames: 0, SynthsDone: 0, SlotSpins: 0, MidnightWins: 0, ClaimedIds: [] };
    }
  };
  Proto._bumpDailyQuest = function (cat, n) {
    this._ensureDailyQuestToday();
    if (cat === 'Boxes') this.data.DailyQuests.BoxesUsed += (n || 1);
    else if (cat === 'Casino') this.data.DailyQuests.CasinoGames += (n || 1);
    else if (cat === 'Synth') this.data.DailyQuests.SynthsDone += (n || 1);
    else if (cat === 'Slot') this.data.DailyQuests.SlotSpins += (n || 1);
    else if (cat === 'Midnight') this.data.DailyQuests.MidnightWins = (this.data.DailyQuests.MidnightWins | 0) + (n || 1);
  };
  Proto.getDailyQuestStatuses = function () {
    this._ensureDailyQuestToday();
    const dq = this.data.DailyQuests;
    const progOf = (c) => (c === 'Boxes' ? dq.BoxesUsed : (c === 'Casino' ? dq.CasinoGames : (c === 'Synth' ? dq.SynthsDone : (c === 'Midnight' ? (dq.MidnightWins | 0) : dq.SlotSpins))));
    return (CAT.DAILY_QUESTS || []).map((q) => {
      const progress = progOf(q.category) || 0;
      const claimed = dq.ClaimedIds.indexOf(q.id) >= 0;
      return { def: q, progress, claimed, canClaim: !claimed && progress >= q.target };
    });
  };
  Proto.getClaimableDailyQuestCount = function () {
    return this.getDailyQuestStatuses().filter((x) => x.canClaim).length;
  };
  Proto._grantDailyReward = function (q) {
    this.data.DailyQuests.ClaimedIds.push(q.id);
    if (q.coins > 0) { this.data.Coins += q.coins; this.data.TotalCoinsEarned += q.coins; }
    if (q.slips > 0) this.data.ReimbursementSlipCount += q.slips;
    if (q.pinkVouchers > 0) this.data.PinkVoucherCount = (this.data.PinkVoucherCount || 0) + q.pinkVouchers;
    for (let i = 0; i < (q.goldBoxes || 0); i++) this._createBox(4, '每日任务奖励');
    for (let i = 0; i < (q.redBoxes || 0); i++) this._createBox(5, '每日任务奖励');
    for (let i = 0; i < (q.pinkBoxes || 0); i++) this._createBox(6, '每日任务奖励');
  };
  Proto.claimDailyQuest = function (qid) {
    this._ensureDailyQuestToday();
    const st = this.getDailyQuestStatuses().find((x) => x.def.id === qid);
    if (!st) return { ok: false, message: '未找到该任务' };
    if (st.claimed) return { ok: false, message: '今日已领取过该任务奖励' };
    if (!st.canClaim) return { ok: false, message: `尚未达标（${st.progress}/${st.def.target}）` };
    this._grantDailyReward(st.def);
    this.save(); this.emit();
    return { ok: true, message: `🎁 领取成功！获得：${st.def.rewardText}` };
  };
  Proto.claimAllDailyQuests = function () {
    const list = this.getDailyQuestStatuses().filter((x) => x.canClaim);
    if (list.length === 0) return { ok: false, count: 0, message: '暂无可领取的每日任务奖励' };
    list.forEach((x) => this._grantDailyReward(x.def));
    this.save(); this.emit();
    return { ok: true, count: list.length, message: `🎁 一键领取了 ${list.length} 项每日任务奖励！` };
  };

  // ==================== 赌场引擎扩展 ====================
  Proto._ensureCasino = function () {
    if (!this.data.Casino) {
      this.data.Casino = {
        InSession: false, Chips: 0, WonChips: 0, WinStreak: 0, BestWinStreak: 0,
        ShopRefreshesUsed: 0, TotalShopRefreshesLifetime: 0,
        HippoWins: 0, VultureWins: 0, SnakeWins: 0, DoveWins: 0,
        WesternRangerRewardClaimed: false, GamblingGodStreakAwarded: false,
        PawnedItems: [], ShopOffers: [], ActiveDebtNote: null
      };
    }
    const c = this.data.Casino;
    if (!Array.isArray(c.PawnedItems)) c.PawnedItems = [];
    if (!Array.isArray(c.ShopOffers)) c.ShopOffers = [];
    if (c.ActiveDebtNote && c.ActiveDebtNote.ExpiresUtc && Date.now() > Date.parse(c.ActiveDebtNote.ExpiresUtc)) {
      c.ActiveDebtNote = null;
    }
    return c;
  };
  Proto.getCasinoPawnValue = function (def, lv) { return ENG.getSellBaseValue(def, lv || 0); };

  Proto._rollCasinoShop = function (forceBlack, forceExcl) {
    const c = this._ensureCasino();
    c.ShopOffers = [];
    const exclPool = CAT.ITEMS.filter((it) => it.casinoExclusive && it.id !== 'c_d01');
    const used = {};
    const pickHigh = (rar, incBlackExcl) => {
      let pool = (CAT.ITEMS_BY_RARITY[rar] || []).filter((it) => it.id !== 'k_11' && (!it.casinoExclusive || rar !== 7 || incBlackExcl) && !used[it.id]);
      if (pool.length === 0) pool = (CAT.ITEMS_BY_RARITY[rar] || []).filter((it) => it.id !== 'k_11' && (!it.casinoExclusive || rar !== 7 || incBlackExcl));
      return pool[Math.floor(Math.random() * pool.length)] || CAT.ITEMS[0];
    };
    for (let slot = 0; slot < 4; slot++) {
      let it = null;
      if (slot === 0 && forceBlack) it = pickHigh(7, true);
      else if (slot === (forceBlack ? 1 : 0) && forceExcl && exclPool.length > 0) it = exclPool[Math.floor(Math.random() * exclPool.length)];
      else if (Math.random() < 0.28 && exclPool.length > 0) it = exclPool[Math.floor(Math.random() * exclPool.length)];
      else {
        const r = Math.random();
        const rar = r < 0.48 ? 4 : (r < 0.80 ? 5 : (r < 0.94 ? 6 : 7));
        it = pickHigh(rar, false);
      }
      used[it.id] = true;
      const price = Math.max(it.price, it.casinoExclusive ? Math.round(it.price * 1.25) : it.price);
      c.ShopOffers.push({ ItemId: it.id, ChipPrice: price, Purchased: false, IsCasinoExclusive: !!it.casinoExclusive });
    }
  };

  Proto.enterCasino = function (pawnSlots, coinBuyIn) {
    const c = this._ensureCasino();
    if (c.InSession) return { ok: false, message: '你已在赌场中！' };
    coinBuyIn = Math.max(0, Math.floor(Number(coinBuyIn) || 0));
    if (coinBuyIn > this.data.Coins) return { ok: false, message: '仿真币余额不足！' };
    const slots = pawnSlots || [];
    if (slots.length > 5) return { ok: false, message: '最多抵押 5 件物品！' };
    if (coinBuyIn === 0 && slots.length < 3) return { ok: false, message: '纯物品抵押入场需选 3~5 件物品（或直接用仿真币买筹码）！' };

    const matchedF = [];
    const needN = {};
    const pawns = [];
    let pawnVal = 0;
    for (const sl of slots) {
      const def = CAT.ITEM_BY_ID[sl.ItemId];
      if (!def) return { ok: false, message: '存在无效物品' };
      if (sl.Uid) {
        const fi = this.data.ForgedItems.find((x) => x.Uid === sl.Uid && matchedF.indexOf(x) < 0);
        if (!fi) return { ok: false, message: '仓库中未找到该强化物品' };
        matchedF.push(fi);
        const v = this.getCasinoPawnValue(def, fi.EnhanceLevel || 0);
        pawnVal += v;
        pawns.push(Object.assign({}, fi, { PawnValue: v, Redeemed: false }));
      } else {
        needN[def.id] = (needN[def.id] || 0) + 1;
        const v = this.getCasinoPawnValue(def, 0);
        pawnVal += v;
        pawns.push({ Uid: null, ItemId: def.id, EnhanceLevel: 0, PawnValue: v, Redeemed: false });
      }
    }
    for (const k in needN) if (this._getNormalCount(k) < needN[k]) return { ok: false, message: '仓库普通物品数量不足' };
    const total = pawnVal + coinBuyIn;
    if (total < MIN_ENTRY_CHIPS) return { ok: false, message: `总筹码须 ≥ ${MIN_ENTRY_CHIPS.toLocaleString()}（当前 ${total.toLocaleString()}）！` };

    matchedF.forEach((fi) => { const idx = this.data.ForgedItems.indexOf(fi); if (idx >= 0) this.data.ForgedItems.splice(idx, 1); });
    for (const k in needN) this._consumeNormal(k, needN[k]);
    if (coinBuyIn > 0) this.data.Coins -= coinBuyIn;

    c.InSession = true;
    c.Chips = total;
    c.WonChips = 0;
    c.WinStreak = 0;
    c.ShopRefreshesUsed = 0;
    c.PawnedItems = pawns;
    this._rollCasinoShop(false, false);
    this._casinoGame = null;
    this.save(); this.emit();
    return { ok: true, message: `🎰 欢迎进入渡鸦大赌场！已兑换 ${total.toLocaleString()} 筹码！` };
  };

  Proto.buyCasinoChipsWithCoins = function (amt) {
    const c = this._ensureCasino();
    if (!c.InSession) return { ok: false, message: '请先进入赌场' };
    amt = Math.floor(Number(amt) || 0);
    if (amt <= 0 || amt > this.data.Coins) return { ok: false, message: '仿真币余额不足！' };
    this.data.Coins -= amt;
    c.Chips += amt;
    this.save(); this.emit();
    return { ok: true, message: `💰 购入 +${amt.toLocaleString()} 筹码成功！` };
  };

  Proto._returnPawned = function (p) {
    if (p.Uid || (p.EnhanceLevel || 0) > 0 || p.ChenFreeShieldUsed || (p.DragonScaleShieldsUsed || 0) > 0 || (p.BogeSuccessStacks || 0) > 0 || p.RegretWatchUsed) {
      this.data.ForgedItems.push({
        Uid: p.Uid || uid(), ItemId: p.ItemId, EnhanceLevel: p.EnhanceLevel || 0,
        ChenFreeShieldUsed: !!p.ChenFreeShieldUsed, DragonScaleShieldsUsed: p.DragonScaleShieldsUsed || 0,
        BogeSuccessStacks: p.BogeSuccessStacks || 0, RegretWatchUsed: !!p.RegretWatchUsed
      });
    } else {
      this._addNormalItem(p.ItemId);
    }
  };

  Proto.redeemPawnedItem = function (idx) {
    const c = this._ensureCasino();
    const p = c.PawnedItems[idx];
    if (!p || p.Redeemed) return { ok: false, message: '已赎回或无效项' };
    if (c.Chips < p.PawnValue) return { ok: false, message: `筹码不足（需 ${p.PawnValue.toLocaleString()}）` };
    c.Chips -= p.PawnValue;
    if ((c.WonChips || 0) > c.Chips) c.WonChips = c.Chips;
    p.Redeemed = true;
    this._returnPawned(p);
    this.save(); this.emit();
    return { ok: true, message: `✓ 已赎回「${(CAT.ITEM_BY_ID[p.ItemId] || {}).name || p.ItemId}」！` };
  };

  Proto.leaveCasino = function () {
    const c = this._ensureCasino();
    if (!c.InSession) return { ok: false, message: '未在赌场中' };
    if (this._casinoGame && !this._casinoGame.finished) return { ok: false, message: '请先完成当前对局再离场！' };
    let redCnt = 0;
    const forfeited = [];
    let forfVal = 0;
    c.PawnedItems.forEach((p) => {
      if (p.Redeemed) return;
      if (c.Chips >= p.PawnValue) {
        c.Chips -= p.PawnValue; p.Redeemed = true; this._returnPawned(p); redCnt++;
      } else {
        forfeited.push(p); forfVal += p.PawnValue;
      }
    });
    const rawChips = c.Chips;
    const taxFee = rawChips > 0 ? Math.round(rawChips * CASHOUT_TAX_RATE) : 0;
    const cash = Math.max(0, rawChips - taxFee);
    if (cash > 0) { this.data.Coins += cash; this.data.TotalCoinsEarned += cash; }
    let debtMsg = '';
    if (forfeited.length > 0 && rawChips < MIN_BET) {
      const debtCost = Math.round(forfVal * 2.5);
      c.ActiveDebtNote = { ExpiresUtc: new Date(Date.now() + 24 * 3600 * 1000).toISOString(), TotalRedeemCoins: debtCost, Items: forfeited };
      debtMsg = ` 已签发 24 小时翻身欠条（${debtCost.toLocaleString()} 币(原值2.5倍)赎回 ${forfeited.length} 件）！`;
    }
    c.InSession = false; c.Chips = 0; c.WonChips = 0; c.WinStreak = 0; c.ShopRefreshesUsed = 0; c.PawnedItems = []; c.ShopOffers = [];
    this._casinoGame = null;
    this.save(); this.emit();
    return { ok: true, message: `🚪 离场结算完成！赎回 ${redCnt} 件，余 ${rawChips.toLocaleString()} 筹码扣 10% 赌场台费(${taxFee.toLocaleString()})后返还 ${cash.toLocaleString()} 仿真币。${debtMsg}` };
  };

  Proto.redeemCasinoDebtNote = function () {
    const c = this._ensureCasino();
    const note = c.ActiveDebtNote;
    if (!note || !note.Items || note.Items.length === 0) return { ok: false, message: '无有效欠条' };
    if (this.data.Coins < note.TotalRedeemCoins) return { ok: false, message: `仿真币不足（需 ${note.TotalRedeemCoins.toLocaleString()}）` };
    this.data.Coins -= note.TotalRedeemCoins;
    const n = note.Items.length;
    note.Items.forEach((p) => this._returnPawned(p));
    c.ActiveDebtNote = null;
    this.save(); this.emit();
    return { ok: true, message: `🎉 绝地翻身！成功赎回全部 ${n} 件抵押藏品！` };
  };

  Proto.refreshCasinoShop = function () {
    const c = this._ensureCasino();
    if (!c.InSession) return { ok: false, message: '请先进入赌场' };
    if (c.ShopRefreshesUsed >= MAX_SHOP_REFRESH) return { ok: false, message: '本场刷新次数已达上限 (5/5)！' };
    const cost = 1000 + c.ShopRefreshesUsed * 500;
    const wonAvail = Math.max(0, Math.min(c.WonChips || 0, c.Chips || 0));
    if (wonAvail < cost) return { ok: false, message: `暗市仅限使用【赢来的筹码】刷新！需 ${cost.toLocaleString()}（当前仅 ${wonAvail.toLocaleString()}，本金筹码不可兑换）` };
    c.Chips -= cost;
    c.WonChips = Math.max(0, wonAvail - cost);
    c.ShopRefreshesUsed++;
    c.TotalShopRefreshesLifetime = (c.TotalShopRefreshesLifetime || 0) + 1;
    const sc = this.evaluateShowcase();
    const forceBlack = c.ShopRefreshesUsed === MAX_SHOP_REFRESH;
    const forceExcl = sc.HasCasinoKingSet && (c.TotalShopRefreshesLifetime % 3 === 0);
    this._rollCasinoShop(forceBlack, forceExcl);
    this.save(); this.emit();
    return {
      ok: true,
      message: forceBlack ? '✨ 第 5 次刷新保底必出【黑色·遗留】！'
        : (forceExcl ? '👑 【赌场之王】每 3 次刷新必出赌场限定！' : `🔄 已刷新暗市橱窗 (${c.ShopRefreshesUsed}/5)`)
    };
  };

  Proto.buyCasinoShopOffer = function (idx) {
    const c = this._ensureCasino();
    const off = c.ShopOffers[idx];
    if (!off || off.Purchased) return { ok: false, message: '已兑换' };
    const wonAvail = Math.max(0, Math.min(c.WonChips || 0, c.Chips || 0));
    if (wonAvail < off.ChipPrice) return { ok: false, message: `暗市仅限使用【赢来的筹码】兑换！需 ${off.ChipPrice.toLocaleString()}（当前仅 ${wonAvail.toLocaleString()}，本金筹码不可兑换）` };
    const def = CAT.ITEM_BY_ID[off.ItemId];
    if (!def) return { ok: false, message: '未知物品' };
    c.Chips -= off.ChipPrice;
    c.WonChips = Math.max(0, wonAvail - off.ChipPrice);
    off.Purchased = true;
    const isNew = this._addNormalItem(def.id);
    this.save(); this.emit();
    return { ok: true, item: def, isNew, message: `💎 兑换成功！「${def.name}」${isNew ? ' ★新图鉴' : ''}` };
  };

  Proto._grantExquisiteUnowned = function (rarity) {
    const owned = {};
    (this.data.Codex || []).forEach((x) => { owned[x.ItemId] = true; });
    const eligible = (CAT.ITEMS_BY_RARITY[rarity] || []).filter((it) => it.id !== 'k_11');
    const unowned = eligible.filter((it) => !owned[it.id]);
    const pool = unowned.length > 0 ? unowned : eligible;
    if (pool.length === 0) return null;
    const picked = pool[Math.floor(Math.random() * pool.length)];
    const isNew = this._addNormalItem(picked.id);
    return { item: picked, isNew, wasUnowned: unowned.length > 0 };
  };

  Proto._ensureExquisiteDaily = function () {
    const c = this._ensureCasino();
    const tk = todayKey();
    if (c.ExquisiteDateKey !== tk) {
      c.ExquisiteDateKey = tk;
      c.ExquisiteRedBoughtToday = 0;
      c.ExquisitePinkBoughtToday = 0;
      c.ExquisiteBlackBoughtToday = 0;
    }
    return c;
  };
  Proto.getExquisiteBoughtToday = function (rarity) {
    const c = this._ensureExquisiteDaily();
    if (rarity === 5) return c.ExquisiteRedBoughtToday || 0;
    if (rarity === 6) return c.ExquisitePinkBoughtToday || 0;
    if (rarity === 7) return c.ExquisiteBlackBoughtToday || 0;
    return 0;
  };
  Proto.buyExquisiteBox = function (rarity) {
    const c = this._ensureExquisiteDaily();
    const price = EXQ_PRICES[rarity];
    const limit = EXQ_DAILY_LIMITS[rarity] || 0;
    if (!c.InSession || !price || !limit) return { ok: false, message: '无法兑换' };
    const bought = this.getExquisiteBoughtToday(rarity);
    if (bought >= limit) {
      const cname = rarity === 5 ? '红色' : (rarity === 6 ? '粉色' : '黑色');
      return { ok: false, message: `精致${cname}礼盒今日已达兑换上限（${limit}/${limit}），明天 00:00 重置！` };
    }
    const wonAvail = Math.max(0, Math.min(c.WonChips || 0, c.Chips || 0));
    if (wonAvail < price) return { ok: false, message: `精致礼盒仅限使用【赢来的筹码】兑换！需 ${price.toLocaleString()}（当前仅 ${wonAvail.toLocaleString()}，本金筹码不可兑换）` };
    c.Chips -= price;
    c.WonChips = Math.max(0, wonAvail - price);
    if (rarity === 5) c.ExquisiteRedBoughtToday = (c.ExquisiteRedBoughtToday || 0) + 1;
    else if (rarity === 6) c.ExquisitePinkBoughtToday = (c.ExquisitePinkBoughtToday || 0) + 1;
    else if (rarity === 7) c.ExquisiteBlackBoughtToday = (c.ExquisiteBlackBoughtToday || 0) + 1;
    const r = this._grantExquisiteUnowned(rarity);
    this.save(); this.emit();
    return { ok: true, item: r.item, isNew: r.isNew, message: `🎁 精致礼盒开启！获得「${r.item.name}」${r.wasUnowned ? ' ★100%必新' : ''}` };
  };

  Proto._grantRandomFigurine = function () {
    const figs = CAT.ITEMS.filter((it) => it.id !== 'k_11' && (it.theme === '手办' || it.name.indexOf('手办') >= 0));
    if (figs.length === 0) return null;
    const p = figs[Math.floor(Math.random() * figs.length)];
    this._addNormalItem(p.id);
    return p;
  };

  Proto._grantRandomUnownedRare = function () {
    const owned = {};
    (this.data.Codex || []).forEach((x) => { owned[x.ItemId] = true; });
    let pool = CAT.ITEMS.filter((it) => !it.excludeDrops && it.rarity >= 3 && it.rarity <= 6 && !owned[it.id]);
    if (pool.length === 0) pool = CAT.ITEMS.filter((it) => !it.excludeDrops && it.rarity === 4);
    const p = pool[Math.floor(Math.random() * pool.length)];
    if (p) this._addNormalItem(p.id);
    return p || null;
  };

  Proto._settleCasinoRound = function (npc, won, totalRet, wager) {
    const c = this._ensureCasino();
    this._bumpDailyQuest('Casino', 1);
    const bonuses = [];
    let net = -wager;
    if (won) {
      c.WinStreak = (c.WinStreak || 0) + 1;
      if (c.WinStreak > (c.BestWinStreak || 0)) c.BestWinStreak = c.WinStreak;
      const profit = Math.max(0, totalRet - wager);
      const sc = this.evaluateShowcase();
      if (sc.HasCasinoKingSet && profit > 0) {
        const kb = Math.round(profit * 0.15);
        totalRet += kb;
        bonuses.push(`👑赌场之王+15%(+${kb})`);
      }
      if (c.WinStreak >= 3 && profit > 0) {
        const sb = Math.round(profit * 0.15);
        totalRet += sb;
        bonuses.push(`🔥${c.WinStreak}连胜+15%(+${sb})`);
      }
      c.Chips += totalRet;
      net = totalRet - wager;
      c.WonChips = Math.min(c.Chips, Math.max(0, c.WonChips || 0) + Math.max(0, net));
      if (npc === 'hippo') c.HippoWins = (c.HippoWins || 0) + 1;
      else if (npc === 'vulture') c.VultureWins = (c.VultureWins || 0) + 1;
      else if (npc === 'snake') c.SnakeWins = (c.SnakeWins || 0) + 1;
      else if (npc === 'dove') c.DoveWins = (c.DoveWins || 0) + 1;

      if (c.WinStreak === 5 && !c.GamblingGodStreakAwarded) {
        c.GamblingGodStreakAwarded = true;
        const g = this._grantRandomUnownedRare();
        if (g) bonuses.push(`🏆5连胜赌神赠「${g.name}」`);
      }
      if (!c.WesternRangerRewardClaimed && c.HippoWins >= 6 && c.VultureWins >= 6 && c.SnakeWins >= 6 && c.DoveWins >= 6) {
        c.WesternRangerRewardClaimed = true;
        this._addNormalItem('c_d01');
        bonuses.push('🤠四王全6胜解锁「西部游侠勋章」');
      }
    } else {
      c.WinStreak = 0;
      c.WonChips = Math.min(c.Chips, Math.max(0, (c.WonChips || 0) - wager));
    }
    return { net, bonusText: bonuses.length ? ` [${bonuses.join(' · ')}]` : '' };
  };

  // ==================== 四大博弈游戏逻辑 ====================
  function makeDeck(decks) {
    const arr = [];
    for (let d = 0; d < decks; d++) for (let s = 0; s < 4; s++) for (let r = 1; r <= 13; r++) arr.push({ s, r });
    for (let i = arr.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); const t = arr[i]; arr[i] = arr[j]; arr[j] = t; }
    return arr;
  }
  function cardLabel(c) {
    const suits = ['♠', '♥', '♣', '♦'];
    const r = c.r === 1 ? 'A' : (c.r === 11 ? 'J' : (c.r === 12 ? 'Q' : (c.r === 13 ? 'K' : String(c.r))));
    return suits[c.s & 3] + r;
  }
  function bjScore(hand) {
    let t = 0, a = 0;
    hand.forEach((c) => { if (c.r === 1) { t += 11; a++; } else if (c.r >= 10) t += 10; else t += c.r; });
    while (t > 21 && a > 0) { t -= 10; a--; }
    return { total: t, soft: a > 0 };
  }

  // 1) 21点（v3.0.4：渡鸦窥牌 + A牌买保险 + 实时爆牌风险% + 2~3张战术加倍）
  function bjBustChance(st) {
    if (!st || st.finished || !st.deck || st.deck.length === 0) return 0;
    let busts = 0;
    for (let i = 0; i < st.deck.length; i++) {
      if (bjScore(st.player.concat([st.deck[i]])).total > 21) busts++;
    }
    return Math.round((busts * 100) / st.deck.length);
  }
  Proto.startBlackjack = function (bet) {
    const c = this._ensureCasino();
    bet = Math.floor(Number(bet) || 0);
    if (!c.InSession || bet < MIN_BET || bet > MAX_BET || c.Chips < bet) return { ok: false, message: '下注额无效或筹码不足' };
    c.Chips -= bet;
    const deck = makeDeck(6);
    const st = {
      type: 'blackjack', finished: false, bet, doubled: false, deck,
      player: [deck.pop(), deck.pop()], dealer: [deck.pop(), deck.pop()],
      reveal: false, won: false, banner: '',
      insuranceBet: 0, insuranceSettled: false, peekUsed: false, peekHint: '',
      quote: pickQuote('hippo', bet >= MAX_BET ? 'allin' : (bet <= MIN_BET ? 'taunt' : 'standoff'))
    };
    const ps = bjScore(st.player), ds = bjScore(st.dealer);
    if (ps.total === 21) {
      st.reveal = true; st.finished = true;
      if (ds.total === 21) {
        this._settleCasinoRound('hippo', false, 0, bet);
        st.banner = '双方起手 21 点！按庄家铁律【平局庄家胜】，河马吞下筹码！';
        st.quote = pickQuote('hippo', 'win');
      } else {
        st.won = true;
        const r = this._settleCasinoRound('hippo', true, bet + bet * 2, bet);
        st.banner = `★ 黑杰克 BLACKJACK！净赢 +${r.net.toLocaleString()} 筹码！${r.bonusText}`;
        st.quote = pickQuote('hippo', 'lose');
      }
    }
    this._casinoGame = st;
    this.save(); this.emit();
    return { ok: true };
  };
  Proto.bjPeek = function () {
    const c = this._ensureCasino();
    const st = this._casinoGame;
    if (!st || st.type !== 'blackjack' || st.finished) return { ok: false };
    if (st.peekUsed) return { ok: false, message: '本局已使用过渡鸦窥牌！' };
    if (!st.deck || st.deck.length === 0) return { ok: false, message: '牌堆已空' };
    if (c.Chips < 300) return { ok: false, message: '筹码不足（渡鸦窥牌需 300 筹码）' };
    c.Chips -= 300;
    if ((c.WonChips || 0) > c.Chips) c.WonChips = c.Chips;
    st.peekUsed = true;
    const nxt = st.deck[st.deck.length - 1];
    if (nxt.r === 1 || nxt.r >= 10) st.peekHint = '🔴 大牌区 (10 / J / Q / K / A)';
    else if (nxt.r >= 7) st.peekHint = '🟡 中牌区 (7 ~ 9)';
    else st.peekHint = '🟢 安全小牌区 (2 ~ 6)';
    st.quote = pickQuote('hippo', 'taunt');
    this.save(); this.emit();
    return { ok: true, message: `👁 渡鸦窥牌：下一张位于 ${st.peekHint}` };
  };
  Proto.bjInsurance = function () {
    const c = this._ensureCasino();
    const st = this._casinoGame;
    if (!st || st.type !== 'blackjack' || st.finished) return { ok: false };
    if (st.insuranceSettled || st.player.length !== 2 || !st.dealer[0] || st.dealer[0].r !== 1) {
      return { ok: false, message: '仅限河马明牌为 A 且未要牌时可买保险！' };
    }
    const ins = Math.max(500, Math.floor(st.bet / 2));
    if (c.Chips < ins) return { ok: false, message: `筹码不足（买保险需 ${ins.toLocaleString()}）` };
    c.Chips -= ins;
    st.insuranceBet = ins;
    st.insuranceSettled = true;
    const ds = bjScore(st.dealer);
    if (ds.total === 21) {
      const insRet = ins * 3;
      c.Chips += insRet;
      c.WonChips = Math.min(c.Chips, Math.max(0, c.WonChips || 0) + ins * 2);
      st.reveal = true; st.finished = true; st.won = false;
      this._settleCasinoRound('hippo', false, 0, st.bet);
      st.banner = `🛡 保险立大功！河马暗牌成 21 点，保险 2:1 赔付 +${insRet.toLocaleString()} 保本止损！`;
      st.quote = pickQuote('hippo', 'lose');
    } else {
      if ((c.WonChips || 0) > c.Chips) c.WonChips = c.Chips;
      st.quote = pickQuote('hippo', 'taunt');
      this.save(); this.emit();
      return { ok: true, message: `🛡 河马非黑杰克，保险费 -${ins.toLocaleString()}，牌局继续！` };
    }
    this.save(); this.emit();
    return { ok: true };
  };
  Proto.bjHit = function () {
    const st = this._casinoGame;
    if (!st || st.type !== 'blackjack' || st.finished) return { ok: false };
    st.peekHint = '';
    st.insuranceSettled = true;
    st.player.push(st.deck.pop());
    const ps = bjScore(st.player);
    if (ps.total > 21) {
      st.reveal = true; st.finished = true; st.won = false;
      this._settleCasinoRound('hippo', false, 0, st.bet);
      st.banner = `💥 爆牌 (${ps.total}点)！输掉 ${st.bet.toLocaleString()} 筹码！`;
      st.quote = pickQuote('hippo', 'win');
    } else if (st.player.length >= 5) {
      st.reveal = true; st.finished = true; st.won = true;
      const r = this._settleCasinoRound('hippo', true, st.bet + Math.round(st.bet * 2.5), st.bet);
      st.banner = `🐉 五小龙神迹 (${ps.total}点)！净赢 +${r.net.toLocaleString()} 筹码！${r.bonusText}`;
      st.quote = pickQuote('hippo', 'lose');
    } else {
      st.quote = pickQuote('hippo', 'standoff');
    }
    this.save(); this.emit();
    return { ok: true };
  };
  Proto._bjResolveDealer = function (st) {
    st.reveal = true; st.finished = true;
    let ds = bjScore(st.dealer);
    while (ds.total < 17 || (ds.total === 17 && ds.soft)) { st.dealer.push(st.deck.pop()); ds = bjScore(st.dealer); }
    const ps = bjScore(st.player);
    if (ds.total > 21 || ps.total > ds.total) {
      st.won = true;
      const r = this._settleCasinoRound('hippo', true, st.bet * 2, st.bet);
      st.banner = `🎉 获胜！你 ${ps.total} 点 vs 河马 ${ds.total}${ds.total > 21 ? '(爆)' : ''} 点，净赢 +${r.net.toLocaleString()}！${r.bonusText}`;
      st.quote = pickQuote('hippo', 'lose');
    } else {
      st.won = false;
      this._settleCasinoRound('hippo', false, 0, st.bet);
      st.banner = ps.total === ds.total ? `⚖ 同为 ${ps.total} 点，平局庄家胜！` : `💀 惜败！你 ${ps.total} 点 vs 河马 ${ds.total} 点！`;
      st.quote = pickQuote('hippo', 'win');
    }
  };
  Proto.bjStand = function () {
    const st = this._casinoGame;
    if (!st || st.type !== 'blackjack' || st.finished) return { ok: false };
    this._bjResolveDealer(st);
    this.save(); this.emit();
    return { ok: true };
  };
  Proto.bjDouble = function () {
    const c = this._ensureCasino();
    const st = this._casinoGame;
    if (!st || st.type !== 'blackjack' || st.finished || st.player.length < 2 || st.player.length > 3 || st.doubled) return { ok: false, message: '仅限 2~3 张手牌发动战术加倍' };
    const add = Math.min(st.bet, MAX_BET - st.bet);
    if (add <= 0 || c.Chips < add) return { ok: false, message: '筹码不足或已达5000上限' };
    c.Chips -= add; st.bet += add; st.doubled = true;
    st.peekHint = '';
    st.insuranceSettled = true;
    st.player.push(st.deck.pop());
    const ps = bjScore(st.player);
    if (ps.total > 21) {
      st.reveal = true; st.finished = true; st.won = false;
      this._settleCasinoRound('hippo', false, 0, st.bet);
      st.banner = `💥 战术加倍后爆牌 (${ps.total}点)！`;
      st.quote = pickQuote('hippo', 'win');
    } else {
      this._bjResolveDealer(st);
    }
    this.save(); this.emit();
    return { ok: true };
  };

  // 2) 恶魔左轮
  function reloadRevolver(st) {
    st.round++;
    const tot = 4 + Math.floor(Math.random() * 3);
    let live = 1 + Math.floor(Math.random() * (tot - 1));
    if (tot >= 5 && live === 1 && Math.random() < 0.5) live = 2;
    const blank = tot - live;
    st.chambers = [];
    for (let i = 0; i < live; i++) st.chambers.push(true);
    for (let i = 0; i < blank; i++) st.chambers.push(false);
    for (let i = st.chambers.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); const t = st.chambers[i]; st.chambers[i] = st.chambers[j]; st.chambers[j] = t; }
    st.idx = 0; st.live = live; st.blank = blank; st.dealerTurn = (st.round % 2 === 1);
    st.log = `🔄 第 ${st.round} 轮装弹：${live} 实弹 + ${blank} 空包弹！${st.dealerTurn ? '秃鹫先手！' : '本轮你抢得先手！'}`;
  }
  Proto._checkRevEnd = function (st) {
    if (st.dHp <= 0) {
      st.finished = true; st.won = true;
      const r = this._settleCasinoRound('vulture', true, st.bet + Math.round(st.bet * 1.5), st.bet);
      let perf = '';
      if (st.pHp >= 3) {
        const g = this._grantExquisiteUnowned(6);
        perf = g ? ` + 🎁隐藏彩蛋【精致粉色礼盒】开出「${g.item.name}」！` : '';
      }
      st.banner = `🔫 击倒秃鹫！净赢 +${r.net.toLocaleString()} 筹码！${perf}${r.bonusText}`;
      st.quote = pickQuote('vulture', 'lose');
    } else if (st.pHp <= 0) {
      st.finished = true; st.won = false;
      this._settleCasinoRound('vulture', false, 0, st.bet);
      st.banner = `💀 倒在荒野枪口下！输掉 ${st.bet.toLocaleString()} 筹码！`;
      st.quote = pickQuote('vulture', 'win');
    }
  };
  Proto._runVultureTurn = function (st) {
    while (!st.finished && st.dealerTurn) {
      if (st.idx >= st.chambers.length) reloadRevolver(st);
      const isLive = st.chambers[st.idx++];
      let usedEye = false;
      let shootSelf;
      if (st.eye && st.live > 0 && st.blank > 0 && (st.dHp <= 2 || st.pHp === 1 || st.live === st.blank)) {
        st.eye = false; usedEye = true; shootSelf = !isLive;
      } else {
        shootSelf = st.live < st.blank;
      }
      if (isLive) st.live--; else st.blank--;
      const tag = usedEye ? '【👁秃鹫之眼】' : '';
      let shotMsg;
      if (shootSelf) {
        if (isLive) { st.dHp--; shotMsg = `💥 ${tag}秃鹫打自己——实弹！秃鹫-1血！`; st.dealerTurn = false; }
        else { shotMsg = `💨 ${tag}秃鹫打自己——空弹连动！`; st.dealerTurn = true; }
      } else {
        if (isLive) { st.pHp--; shotMsg = `💥 ${tag}秃鹫朝你开枪——实弹命中！你-1血！`; }
        else { shotMsg = `💨 ${tag}秃鹫朝你开枪——空弹！轮到你反击！`; }
        st.dealerTurn = false;
      }
      st.log += `\n${shotMsg}`;
      st.recentShots.push({ shooterIsDealer: true, targetIsPlayer: !shootSelf, isLive, usedEye, text: shotMsg, pHpAfter: st.pHp, dHpAfter: st.dHp });
      this._checkRevEnd(st);
      if (!st.finished && st.idx >= st.chambers.length) reloadRevolver(st);
    }
  };
  Proto.startRevolver = function (bet) {
    const c = this._ensureCasino();
    bet = Math.floor(Number(bet) || 0);
    if (!c.InSession || bet < MIN_BET || bet > MAX_BET || c.Chips < bet) return { ok: false, message: '押注无效或筹码不足' };
    c.Chips -= bet;
    const st = {
      type: 'revolver', finished: false, bet, pHp: 3, dHp: 3, round: 0, eye: true,
      chambers: [], idx: 0, live: 0, blank: 0, dealerTurn: true, won: false, log: '', banner: '',
      recentShots: [],
      quote: pickQuote('vulture', bet >= MAX_BET ? 'allin' : 'standoff')
    };
    reloadRevolver(st);
    if (st.dealerTurn) this._runVultureTurn(st);
    this._casinoGame = st;
    this.save(); this.emit();
    return { ok: true };
  };
  Proto.revShoot = function (shootSelf) {
    const st = this._casinoGame;
    if (!st || st.type !== 'revolver' || st.finished) return { ok: false };
    st.recentShots = [];
    if (st.idx >= st.chambers.length) { reloadRevolver(st); if (st.dealerTurn) this._runVultureTurn(st); this.save(); this.emit(); return { ok: true }; }
    const isLive = st.chambers[st.idx++];
    if (isLive) st.live--; else st.blank--;
    if (shootSelf) {
      if (isLive) { st.pHp--; st.log = '💥 你朝自己开枪——实弹！自身-1血！'; st.dealerTurn = true; }
      else { st.log = '💨 你朝自己开枪——空弹！继续由你行动！'; st.dealerTurn = false; }
    } else {
      if (isLive) { st.dHp--; st.log = '🎯 你朝秃鹫开枪——砰！实弹重创秃鹫！'; }
      else { st.log = '💨 你朝秃鹫开枪——咔哒，空包弹！'; }
      st.dealerTurn = true;
    }
    st.recentShots.push({ shooterIsDealer: false, targetIsPlayer: shootSelf, isLive, usedEye: false, text: st.log, pHpAfter: st.pHp, dHpAfter: st.dHp });
    this._checkRevEnd(st);
    if (!st.finished) {
      if (st.idx >= st.chambers.length) { reloadRevolver(st); if (st.dealerTurn) this._runVultureTurn(st); }
      else if (st.dealerTurn) this._runVultureTurn(st);
      else st.quote = pickQuote('vulture', 'taunt');
    }
    this.save(); this.emit();
    return { ok: true };
  };

  // 3) 炸金花（v3.0.4：三档牌局与高封顶 1000/7000 · 2000/18000 · 5000/36000）
  function evalZjh(cards) {
    const v = cards.map((c) => (c.r === 1 ? 14 : c.r)).sort((a, b) => a - b);
    const flush = cards[0].s === cards[1].s && cards[1].s === cards[2].s;
    const straight = (v[0] + 1 === v[1] && v[1] + 1 === v[2]) || (v[0] === 2 && v[1] === 3 && v[2] === 14);
    const hi = (v[0] === 2 && v[1] === 3 && v[2] === 14) ? 3 : v[2];
    if (v[0] === v[1] && v[1] === v[2]) return { cat: 5, label: '豹子', score: 5000000 + v[2] * 10000 };
    if (flush && straight) return { cat: 4, label: '同花顺', score: 4000000 + hi * 10000 };
    if (flush) return { cat: 3, label: '金花', score: 3000000 + v[2] * 400 + v[1] * 20 + v[0] };
    if (straight) return { cat: 2, label: '顺子', score: 2000000 + hi * 10000 };
    if (v[0] === v[1] || v[1] === v[2]) {
      const k = v[0] === v[1] ? v[2] : v[0];
      return { cat: 1, label: '对子', score: 1000000 + v[1] * 400 + k };
    }
    return { cat: 0, label: '散牌', score: v[2] * 400 + v[1] * 20 + v[0] };
  }
  Proto.startZjh = function (tierIdx) {
    const c = this._ensureCasino();
    const ti = Math.max(0, Math.min(ZJH_TIERS.length - 1, Number(tierIdx) || 0));
    const t = ZJH_TIERS[ti];
    if (!c.InSession || c.Chips < t.ante) return { ok: false, message: `筹码不足【${t.name}】底注 ${t.ante.toLocaleString()}！` };
    c.Chips -= t.ante;
    const deck = makeDeck(1);
    this._casinoGame = {
      type: 'zjh', finished: false, round: 1, tierIdx: ti, tierName: t.name,
      ante: t.ante, cap: t.cap, step: t.step, maxUnit: t.maxUnit,
      unit: t.ante, invested: t.ante, pot: t.ante * 2,
      pSeen: false, dSeen: false, dBluff: Math.random() < 0.35, venomAvail: true,
      player: [deck.pop(), deck.pop(), deck.pop()], dealer: [deck.pop(), deck.pop(), deck.pop()],
      reveal: false, won: false,
      log: `🐍【${t.name}】底注 ${t.ante.toLocaleString()} / 封顶 ${t.cap.toLocaleString()}（底池 ${(t.ante * 2).toLocaleString()}）！⚠ 第 1 轮必须闷牌！`,
      banner: '', quote: pickQuote('snake', ti === 2 ? 'allin' : 'taunt')
    };
    this.save(); this.emit();
    return { ok: true };
  };
  Proto.zjhPeek = function () {
    const st = this._casinoGame;
    if (!st || st.type !== 'zjh' || st.finished) return { ok: false };
    if (st.round <= 1) return { ok: false, message: '第 1 轮必须闷牌，第 2 轮起才可看牌！' };
    st.pSeen = true;
    const ev = evalZjh(st.player);
    st.log = `👀 你掀开了暗牌：【${ev.label}】（跟注将需 2x 注额）`;
    st.quote = pickQuote('snake', 'standoff');
    this.emit();
    return { ok: true };
  };
  Proto._resolveZjh = function (st, forcedR5) {
    st.reveal = true; st.finished = true;
    const pe = evalZjh(st.player), de = evalZjh(st.dealer);
    const win = (!forcedR5 || pe.cat >= 1) && pe.score > de.score;
    if (win) {
      st.won = true;
      let ret = st.pot;
      let crit = '';
      if (pe.cat === 5) {
        ret += Math.round(st.pot * 1.5);
        const fig = this._grantRandomFigurine();
        crit = ` ★隐藏彩蛋·豹子暴击${fig ? `+私藏手办「${fig.name}」` : ''}！`;
      } else if (pe.cat === 3 || pe.cat === 4) {
        ret += Math.round(st.pot * 0.35);
        crit = ` ★${pe.label}暴击+35%底池！`;
      }
      const r = this._settleCasinoRound('snake', true, ret, st.invested);
      st.banner = `🃏 大胜！你的【${pe.label}】击败【${de.label}】，净赢 +${r.net.toLocaleString()}！${crit}${r.bonusText}`;
      st.quote = pickQuote('snake', 'lose');
    } else {
      st.won = false;
      this._settleCasinoRound('snake', false, 0, st.invested);
      const reason = (forcedR5 && pe.cat < 1) ? '(5轮强开不足对子)' : (pe.score === de.score ? '(同牌庄家胜)' : '');
      st.banner = `🐍 惜败！你的【${pe.label}】不敌【${de.label}】${reason}！`;
      st.quote = pickQuote('snake', 'win');
    }
  };
  Proto.zjhAct = function (act) {
    const c = this._ensureCasino();
    const st = this._casinoGame;
    if (!st || st.type !== 'zjh' || st.finished) return { ok: false };
    const cap = st.cap || 7000;
    const step = st.step || 500;
    const maxUnit = st.maxUnit || 2000;
    const halfStep = Math.max(250, Math.round(step / 2));
    if (act === 'fold') {
      st.reveal = true; st.finished = true; st.won = false;
      this._settleCasinoRound('snake', false, 0, st.invested);
      st.banner = `🏳 弃牌止损，损失 ${st.invested.toLocaleString()} 筹码`;
      st.quote = pickQuote('snake', 'win');
    } else if (act === 'compare') {
      const cost = Math.min(st.pSeen ? st.unit * 2 : st.unit, Math.min(c.Chips, cap - st.invested));
      if (cost > 0) { c.Chips -= cost; st.invested += cost; st.pot += cost; }
      this._resolveZjh(st, false);
    } else {
      if (act === 'raise') st.unit = Math.min(maxUnit, st.unit + step);
      const need = st.pSeen ? st.unit * 2 : st.unit;
      const pay = Math.min(need, cap - st.invested);
      if (pay <= 0) { this._resolveZjh(st, false); }
      else if (c.Chips < pay) return { ok: false, message: `筹码不足（需 ${pay.toLocaleString()}，可比牌或弃牌）` };
      else {
        c.Chips -= pay; st.invested += pay; st.pot += pay;
        if (st.invested >= cap) {
          st.pot += pay; st.quote = pickQuote('snake', 'allin'); this._resolveZjh(st, false);
        } else {
          const de = evalZjh(st.dealer);
          if (st.round >= 2) st.dSeen = true;
          if (de.cat === 0 && !st.dBluff && st.round >= 4 && Math.random() < 0.10) {
            st.reveal = true; st.finished = true; st.won = true;
            const r = this._settleCasinoRound('snake', true, st.pot, st.invested);
            st.banner = `🐍 响尾蛇弃牌认输！净赢 +${r.net.toLocaleString()}！${r.bonusText}`;
            st.quote = pickQuote('snake', 'lose');
          } else {
            if ((st.dBluff && de.cat === 0) || (de.cat >= 1 && Math.random() < 0.55)) {
              st.unit = Math.min(maxUnit, st.unit + halfStep);
              st.quote = pickQuote('snake', 'taunt');
            } else {
              st.quote = pickQuote('snake', 'standoff');
            }
            const sp = st.dSeen ? st.unit * 2 : st.unit;
            st.pot += sp;
            st.log = `🐍 第 ${st.round} 轮响尾蛇应战，底池升至 ${st.pot.toLocaleString()}！`;
            st.round++;
            if (st.venomAvail && st.round >= 2 && st.round <= 4 && (!st.pSeen || st.round >= 3)) {
              st.venomAvail = false;
              st.pSeen = true;
              const pev = evalZjh(st.player);
              st.unit = Math.min(maxUnit, st.unit + halfStep);
              st.pot += (st.dSeen ? st.unit * 2 : st.unit);
              const skipR = st.round;
              st.round++;
              st.log = `☠【麻痹毒素发动】阻止你第 ${skipR} 轮操作并强制看牌（【${pev.label}】）！毒蛇趁机加注至 ${st.unit.toLocaleString()}！`;
              st.quote = pickQuote('snake', 'taunt');
            }
            if (st.round > 5) this._resolveZjh(st, true);
          }
        }
      }
    }
    this.save(); this.emit();
    return { ok: true };
  };

  // 4) 吹牛骰子
  function binomTail(n, k, p) {
    if (k <= 0) return 1;
    if (k > n) return 0;
    let sum = 0;
    for (let i = k; i <= n; i++) {
      let cb = 1;
      for (let j = 1; j <= i; j++) cb = cb * (n - j + 1) / j;
      sum += cb * Math.pow(p, i) * Math.pow(1 - p, n - i);
    }
    return sum;
  }
  function countDice(arr, face) { return arr.filter((x) => x === 1 || x === face).length; }
  Proto.startDice = function (bet) {
    const c = this._ensureCasino();
    bet = Math.floor(Number(bet) || 0);
    if (!c.InSession || bet < MIN_BET || bet > MAX_BET || c.Chips < bet) return { ok: false, message: '押注无效或筹码不足' };
    c.Chips -= bet;
    const roll = (n) => Array.from({ length: n }, () => 1 + Math.floor(Math.random() * 6)).sort((a, b) => a - b);
    this._casinoGame = {
      type: 'dice', finished: false, bet, player: roll(5), dealer: roll(8),
      bidCount: 0, bidFace: 2, lastDealer: false, reveal: false, won: false,
      log: '🎩【绅士礼发动】白鸽额外多扔 2 颗骰子！你 5 骰 vs 白鸽 8 骰（★1万能），请先叫点 2~6！',
      banner: '', quote: pickQuote('dove', bet >= MAX_BET ? 'allin' : 'standoff')
    };
    this.save(); this.emit();
    return { ok: true };
  };
  Proto._resolveDice = function (st, openedByDealer) {
    st.reveal = true; st.finished = true;
    const actual = countDice(st.player, st.bidFace) + countDice(st.dealer, st.bidFace);
    const holds = actual >= st.bidCount;
    const win = openedByDealer ? holds : !holds;
    if (win) {
      st.won = true;
      let ret = st.bet + Math.round(st.bet * 1.6);
      let sharp = '';
      if (!openedByDealer && (st.bidCount - actual) >= 3) { ret += 1500; sharp = ' 🎯精准抓谎赏金+1,500！'; }
      const r = this._settleCasinoRound('dove', true, ret, st.bet);
      st.banner = `🎲 ${openedByDealer ? '白鸽质疑失败' : '抓谎成功'}！实际 ${actual} 个 ${st.bidFace} 点，净赢 +${r.net.toLocaleString()}！${sharp}${r.bonusText}`;
      st.quote = pickQuote('dove', 'lose');
    } else {
      st.won = false;
      this._settleCasinoRound('dove', false, 0, st.bet);
      st.banner = `🕊 ${openedByDealer ? '白鸽精准抓谎' : '开盅误判'}！实际 ${actual} 个 ${st.bidFace} 点！`;
      st.quote = pickQuote('dove', 'win');
    }
  };
  Proto.diceBid = function (cnt, face) {
    const st = this._casinoGame;
    if (!st || st.type !== 'dice' || st.finished) return { ok: false };
    const valid = st.bidCount === 0 || cnt > st.bidCount || (cnt === st.bidCount && face > st.bidFace);
    if (!valid || face < 2 || face > 6 || cnt < 1 || cnt > 13) return { ok: false, message: '叫点必须数量更大，或数量相同点数更大！' };
    st.bidCount = cnt; st.bidFace = face; st.lastDealer = false;
    const dm = countDice(st.dealer, face);
    const pTrue = binomTail(5, cnt - dm, 1 / 3);
    if (pTrue < 0.42 || (cnt === 13 && face === 6)) {
      this._resolveDice(st, true);
    } else {
      let bc = cnt, bf = face, best = -1;
      for (let c = cnt; c <= Math.min(13, cnt + 2); c++) {
        for (let f = 2; f <= 6; f++) {
          if (c === cnt && f <= face) continue;
          const sc = binomTail(5, c - countDice(st.dealer, f), 1 / 3) - (c - cnt) * 0.09;
          if (sc > best) { best = sc; bc = c; bf = f; }
        }
      }
      if (best < 0.24) this._resolveDice(st, true);
      else {
        st.bidCount = bc; st.bidFace = bf; st.lastDealer = true;
        st.log = `🕊 你喊 ${cnt}个${face}点 → 白鸽微笑加码：【${bc} 个 ${bf} 点】！`;
        st.quote = pickQuote('dove', bc >= 7 ? 'taunt' : 'standoff');
      }
    }
    this.save(); this.emit();
    return { ok: true };
  };
  Proto.diceOpen = function () {
    const st = this._casinoGame;
    if (!st || st.type !== 'dice' || st.finished || !st.lastDealer) return { ok: false, message: '白鸽尚未叫点' };
    this._resolveDice(st, false);
    this.save(); this.emit();
    return { ok: true };
  };

  // ==================== 手机端交互式 UI（赌场 + 每日任务弹窗） ====================
  const cui = { pawns: [], buyIn: 0, sub: 'tables', game: '', bet: 1000, zjhTier: 0, dCnt: 4, dFace: 5, idleQuote: '' };

  // 《骗子酒馆》风恶魔左轮开枪逐枪动画状态机
  const revAnim = { active: false, queue: [], cur: null, phase: 'idle', timer: null };
  function clearRevAnim() {
    if (revAnim.timer) { clearTimeout(revAnim.timer); revAnim.timer = null; }
    revAnim.active = false; revAnim.queue = []; revAnim.cur = null; revAnim.phase = 'idle';
  }
  function startRevAnimQueue(shots, renderFn) {
    clearRevAnim();
    if (!shots || shots.length === 0) return;
    revAnim.queue = shots.slice();
    revAnim.active = true;
    const stepNext = () => {
      if (revAnim.queue.length === 0) {
        clearRevAnim();
        if (renderFn) renderFn();
        return;
      }
      revAnim.cur = revAnim.queue.shift();
      revAnim.phase = 'aim';
      if (renderFn) renderFn();
      revAnim.timer = setTimeout(() => {
        revAnim.phase = 'fire';
        playGunshot(!!revAnim.cur.isLive);
        if (renderFn) renderFn();
        revAnim.timer = setTimeout(stepNext, revAnim.cur.isLive ? 620 : 460);
      }, 360);
    };
    stepNext();
  }

  function renderRevolverStageHtml(st, h) {
    const cur = revAnim.cur;
    const phase = revAnim.phase;
    const aimPlayer = cur ? !!cur.targetIsPlayer : false;
    const isFiring = cur && phase === 'fire';
    const isAiming = cur && phase === 'aim';
    const isLiveHit = isFiring && cur.isLive;
    const isBlank = isFiring && !cur.isLive;
    const shakeStyle = isLiveHit ? 'animation:tlrShake 0.28s linear 2;' : '';
    const gunFlip = aimPlayer ? 'scaleX(-1)' : 'scaleX(1)';
    const gunAnim = isAiming ? 'translateY(-2px) rotate(-4deg)' : (isLiveHit ? 'translateY(-4px) rotate(-14deg)' : (isBlank ? 'rotate(-3deg)' : ''));
    const pHitGlow = (isLiveHit && aimPlayer) ? 'box-shadow:0 0 18px 4px rgba(255,60,50,0.95);border-color:#FF5248;background:#5C1618;' : 'border-color:#E4B244;background:rgba(255,255,255,0.06);';
    const dHitGlow = (isLiveHit && !aimPlayer) ? 'box-shadow:0 0 18px 4px rgba(255,60,50,0.95);border-color:#FF5248;background:#5C1618;' : (cur && cur.usedEye ? 'box-shadow:0 0 14px 2px rgba(255,210,70,0.85);border-color:#FFE066;background:rgba(255,204,64,0.14);' : 'border-color:#E4B244;background:rgba(255,255,255,0.06);');
    const dispPHp = cur ? (isFiring ? cur.pHpAfter : (cur.isLive && cur.targetIsPlayer ? cur.pHpAfter + 1 : cur.pHpAfter)) : st.pHp;
    const dispDHp = cur ? (isFiring ? cur.dHpAfter : (cur.isLive && !cur.targetIsPlayer ? cur.dHpAfter + 1 : cur.dHpAfter)) : st.dHp;
    const stageCaption = cur
      ? (isAiming
        ? `${cur.usedEye ? '👁秃鹫之眼发动！' : ''}${cur.shooterIsDealer ? '秃鹫' : '你'}举起黄金左轮瞄准【${aimPlayer ? '你自己' : '秃鹫'}】……`
        : cur.text)
      : (st.finished ? '枪声已歇，胜负已分！' : '请选择扣动扳机的目标：朝秃鹫或赌命朝自己！');

    return `
      <style>
        @keyframes tlrShake { 0%,100%{transform:translate(0,0)} 25%{transform:translate(-5px,3px)} 50%{transform:translate(5px,-3px)} 75%{transform:translate(-3px,-2px)} }
      </style>
      <div style="position:relative;margin:8px 0;padding:10px 8px;border-radius:12px;background:radial-gradient(circle at 50% 45%,#4A261B 0%,#1E100E 85%);border:1.8px solid ${isLiveHit ? '#FF5848' : '#C88438'};overflow:hidden;${shakeStyle}">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;">
          <div style="width:76px;text-align:center;padding:6px 4px;border-radius:10px;border:1.8px solid;${pHitGlow}position:relative;">
            <div style="font-size:26px;line-height:1;">🐦‍⬛</div>
            <div style="font-size:10.5px;font-weight:900;color:#FFE8B8;margin-top:2px;">渡鸦(你)</div>
            <div style="font-size:11px;color:#FF7272;letter-spacing:1px;">${'♥'.repeat(Math.max(0, dispPHp))}${'♡'.repeat(Math.max(0, 3 - dispPHp))}</div>
            ${isLiveHit && aimPlayer ? '<div style="position:absolute;top:2px;right:4px;font-size:12px;font-weight:900;color:#FF5248;text-shadow:0 1px 4px #000;">-1♥</div>' : ''}
          </div>
          <div style="flex:1;display:flex;flex-direction:column;align-items:center;justify-content:center;position:relative;min-height:76px;">
            <div style="transform:${gunFlip} ${gunAnim};transition:transform 0.16s ease;display:flex;align-items:center;justify-content:center;">
              <svg width="92" height="52" viewBox="0 0 92 52" aria-hidden="true">
                <path d="M18 30 L10 47 L22 48 L28 32 Z" fill="#6E3B22" stroke="#2A140B" stroke-width="2"/>
                <rect x="26" y="16" width="22" height="16" rx="3" fill="#D8A23A" stroke="#3A220A" stroke-width="2"/>
                <circle cx="37" cy="24" r="5" fill="#7D5618" stroke="#FFE18A" stroke-width="1.3"/>
                <rect x="46" y="17" width="32" height="8" rx="2" fill="#E6BC54" stroke="#3A220A" stroke-width="2"/>
                <rect x="73" y="13" width="4" height="5" fill="#FFE69A"/>
                <path d="M28 31 Q35 39 43 31" fill="none" stroke="#D8A23A" stroke-width="2.2"/>
                ${isLiveHit ? '<polygon points="79,14 91,10 85,20 92,26 80,25 84,32 77,23" fill="#FFCE42" stroke="#FF4A2A" stroke-width="1.5"/>' : ''}
                ${isBlank ? '<circle cx="84" cy="18" r="5" fill="rgba(220,235,245,0.65)"/><circle cx="88" cy="13" r="3.5" fill="rgba(210,225,235,0.45)"/>' : ''}
              </svg>
            </div>
            <div style="font-size:10.5px;font-weight:900;margin-top:2px;color:${isLiveHit ? '#FF8A72' : (isBlank ? '#B8D8EA' : '#FFE496')};">
              ${isLiveHit ? '💥 BANG!! 实弹命中！' : (isBlank ? '💨 CLICK · 空包弹！' : (isAiming ? '🎯 扣动扳机中…' : '🔫 黄金魔轮'))}
            </div>
          </div>
          <div style="width:76px;text-align:center;padding:6px 4px;border-radius:10px;border:1.8px solid;${dHitGlow}position:relative;">
            <img src="./assets/npc_vulture.jpg" style="width:34px;height:34px;border-radius:50%;border:1.5px solid #F2C45A;object-fit:cover;" />
            <div style="font-size:10.5px;font-weight:900;color:#FFE8B8;">暴脾气秃鹫</div>
            <div style="font-size:11px;color:#FF7272;letter-spacing:1px;">${'♥'.repeat(Math.max(0, dispDHp))}${'♡'.repeat(Math.max(0, 3 - dispDHp))}</div>
            ${isLiveHit && !aimPlayer ? '<div style="position:absolute;top:2px;left:4px;font-size:12px;font-weight:900;color:#FF5248;text-shadow:0 1px 4px #000;">-1♥</div>' : ''}
          </div>
        </div>
        <div style="margin-top:7px;padding:6px 8px;border-radius:8px;background:rgba(0,0,0,0.42);font-size:11.5px;font-weight:700;color:${isLiveHit ? '#FFB2A4' : '#FFEAD2'};text-align:center;">
          ${h.esc(stageCaption)}
        </div>
      </div>`;
  }

  function renderCasinoTab(main, engine, h) {
    if (CAT.CASINO_CLOSED) {
      main.innerHTML = `
        <div class="card" style="background:linear-gradient(145deg,#2E1524,#1A0D18);border:2px solid #E4B244;color:#FFF0D6;text-align:center;padding:24px 16px;">
          <div style="font-size:28px;margin-bottom:8px;">🚧</div>
          <div style="font-size:16px;font-weight:900;color:#FFE286;">渡鸦大赌场 · 暂时休业整顿中</div>
          <div style="font-size:12.5px;color:#E6CCD4;margin-top:10px;line-height:1.65;">
            四位庄家正在接受渡鸦工坊停业整改。<br/>
            您原有的赌场筹码与抵押藏品，均已自动 1:1 无损全额退还至仿真币与仓库！<br/>
            欢迎前往全新开放的【🐾 宠物乐园】孵化可爱萌宠、畅玩互动小游戏！
          </div>
          <button class="btn btn-coral" style="width:100%;margin-top:16px;" id="btnCasGoPets">🐾 前往渡鸦宠物乐园</button>
        </div>`;
      const b = document.getElementById('btnCasGoPets');
      if (b && h.openPetsTab) b.onclick = () => h.openPetsTab();
      return;
    }
    const cas = engine._ensureCasino();
    const sc = engine.evaluateShowcase();
    if (!cas.InSession) {
      renderEntryLobby(main, engine, cas, h);
    } else {
      renderInSession(main, engine, cas, sc, h);
    }
  }

  function renderEntryLobby(main, engine, cas, h) {
    let pawnSum = 0;
    cui.pawns.forEach((p) => { const d = CAT.ITEM_BY_ID[p.ItemId]; if (d) pawnSum += engine.getCasinoPawnValue(d, p.EnhanceLevel || 0); });
    const total = pawnSum + cui.buyIn;
    const valid = total >= MIN_ENTRY_CHIPS && (cui.buyIn > 0 || (cui.pawns.length >= 3 && cui.pawns.length <= 5));

    const usedU = {}, usedN = {};
    cui.pawns.forEach((p) => { if (p.Uid) usedU[p.Uid] = true; else usedN[p.ItemId] = (usedN[p.ItemId] || 0) + 1; });
    const owned = engine.getOwnedItems().map((ov) => {
      if (ov.Uid) return usedU[ov.Uid] ? null : ov;
      const rem = ov.Count - (usedN[ov.ItemId] || 0);
      return rem > 0 ? Object.assign({}, ov, { Count: rem }) : null;
    }).filter(Boolean).sort((a, b) => engine.getCasinoPawnValue(CAT.ITEM_BY_ID[b.ItemId], b.EnhanceLevel) - engine.getCasinoPawnValue(CAT.ITEM_BY_ID[a.ItemId], a.EnhanceLevel));

    const debtHtml = (cas.ActiveDebtNote && cas.ActiveDebtNote.Items && cas.ActiveDebtNote.Items.length > 0) ? `
      <div class="card" style="background:linear-gradient(135deg,#4B1A1E,#2E1118);border-color:#FF885A;color:#FFE8D2;">
        <div style="font-size:12.5px;font-weight:800;margin-bottom:6px;">📜 24小时赌场翻身欠条（${cas.ActiveDebtNote.Items.length} 件待赎）</div>
        <button class="btn btn-sm btn-coral" style="width:100%;" id="btnCasRedeemDebt">花费 ${cas.ActiveDebtNote.TotalRedeemCoins.toLocaleString()} 币赎回全部</button>
      </div>` : '';

    const npcs = [
      { img: './assets/npc_hippo.jpg', name: '河马 · 21点', w: cas.HippoWins || 0 },
      { img: './assets/npc_vulture.jpg', name: '秃鹫 · 左轮', w: cas.VultureWins || 0 },
      { img: './assets/npc_rattlesnake.jpg', name: '响尾蛇 · 金花', w: cas.SnakeWins || 0 },
      { img: './assets/npc_dove.jpg', name: '白鸽 · 骰子', w: cas.DoveWins || 0 }
    ];

    main.innerHTML = `
      <div class="card" style="background:linear-gradient(145deg,#2B1320,#190D18);border:2px solid #E4B244;color:#FFECC4;">
        <div style="font-size:15.5px;font-weight:900;color:#FFE286;">🎰 渡鸦大赌场 · 2.0 大更新</div>
        <div style="font-size:11.5px;color:#E2C9CE;margin-top:4px;line-height:1.5;">
          抵押 3~5 件藏品或直接用仿真币买筹码（总值 ≥ 8,888）入场！四位庄家全胜 6 次解锁赌场遗留「西部游侠勋章」！
        </div>
        <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:6px;margin-top:10px;">
          ${npcs.map((n) => `
            <div style="text-align:center;background:rgba(255,255,255,0.06);border:1px solid ${n.w >= 6 ? '#5CE298' : 'rgba(232,184,78,0.4)'};border-radius:10px;padding:6px 4px;">
              <img src="${n.img}" style="width:44px;height:44px;border-radius:50%;border:1.5px solid #F2C45A;object-fit:cover;" />
              <div style="font-size:10px;font-weight:800;margin-top:3px;">${n.name}</div>
              <div style="font-size:10px;color:${n.w >= 6 ? '#76F2A8' : '#F4C676'};">${n.w}/6胜</div>
            </div>`).join('')}
        </div>
      </div>
      ${debtHtml}
      <div class="card" style="background:#261320;border:1.8px solid ${valid ? '#6CE296' : '#E4B244'};color:#FFF0D6;">
        <div style="font-size:12.5px;font-weight:800;color:#FFE286;">
          入场总筹码：${total.toLocaleString()} / 8,888（抵押 ${cui.pawns.length} 件 ${pawnSum.toLocaleString()} + 购币 ${cui.buyIn.toLocaleString()}）
        </div>
        <div style="display:flex;gap:5px;flex-wrap:wrap;margin-top:8px;">
          ${[1000, 2000, 5000, 8888].map((a) => `<button class="btn btn-xs cas-add-coin" data-a="${a}" style="background:#4C3018;color:#FFE294;border-color:#E2B044;">+${a}币</button>`).join('')}
          <button class="btn btn-xs" id="btnCasClr" style="background:#3A2230;color:#E2C4CE;border-color:#8A6876;">清空</button>
        </div>
        ${cui.pawns.length > 0 ? `<div style="display:flex;gap:5px;flex-wrap:wrap;margin-top:7px;">
          ${cui.pawns.map((p, i) => `<button class="btn btn-xs cas-rem-p" data-i="${i}" style="background:#4A2442;color:#FFE8B2;border-color:#E4B244;">✕ ${h.esc(CAT.ITEM_BY_ID[p.ItemId].name)}</button>`).join('')}
        </div>` : ''}
        <button class="btn ${valid ? 'btn-coral' : 'btn-muted'}" style="width:100%;margin-top:10px;" id="btnCasEnter" ${valid ? '' : 'disabled'}>
          ${valid ? '🎰 兑换筹码 · 进入渡鸦大赌场！' : '筹码未满 8,888'}
        </button>
      </div>
      <div style="font-size:12px;font-weight:800;color:var(--ink-sub);margin:6px 4px;">点击下方仓库藏品加入抵押（可选 3~5 件）：</div>
      <div class="item-grid">
        ${owned.slice(0, 60).map((ov) => {
          const it = CAT.ITEM_BY_ID[ov.ItemId], m = ENG.getMeta(it.rarity), val = engine.getCasinoPawnValue(it, ov.EnhanceLevel || 0);
          return `<div class="item-card cas-pick-p" data-id="${it.id}" data-uid="${ov.Uid || ''}" data-lv="${ov.EnhanceLevel || 0}" style="cursor:pointer;background:${m.cardBg};border-color:${m.border};color:${m.dark ? m.badgeText : 'var(--ink)'};">
            <div class="top-row"><span class="tag-mini" style="background:${m.badgeBg};color:${m.badgeText};">${m.label}</span><span style="font-size:10px;font-weight:800;">${val}</span></div>
            ${h.itemSpriteHtml(it.id, 44, false)}
            <div class="item-name">${h.esc(it.name)}</div>
          </div>`;
        }).join('')}
      </div>`;

    const bDebt = document.getElementById('btnCasRedeemDebt');
    if (bDebt) bDebt.onclick = () => { const r = engine.redeemCasinoDebtNote(); h.showToast(r.message); h.render(); };
    main.querySelectorAll('.cas-add-coin').forEach((el) => { el.onclick = () => { cui.buyIn = Math.min(engine.data.Coins, cui.buyIn + Number(el.dataset.a)); h.render(); }; });
    document.getElementById('btnCasClr').onclick = () => { cui.buyIn = 0; cui.pawns = []; h.render(); };
    main.querySelectorAll('.cas-rem-p').forEach((el) => { el.onclick = () => { cui.pawns.splice(Number(el.dataset.i), 1); h.render(); }; });
    main.querySelectorAll('.cas-pick-p').forEach((el) => {
      el.onclick = () => {
        if (cui.pawns.length >= 5) { h.showToast('最多抵押 5 件'); return; }
        cui.pawns.push({ ItemId: el.dataset.id, Uid: el.dataset.uid || null, EnhanceLevel: Number(el.dataset.lv) || 0 });
        h.render();
      };
    });
    document.getElementById('btnCasEnter').onclick = () => {
      const r = engine.enterCasino(cui.pawns.slice(), cui.buyIn);
      h.showToast(r.message);
      if (r.ok) { cui.pawns = []; cui.buyIn = 0; cui.sub = 'tables'; cui.game = ''; }
      h.render();
    };
  }

  function renderInSession(main, engine, cas, sc, h) {
    const wonChips = Math.max(0, Math.min(cas.WonChips || 0, cas.Chips || 0));
    const header = `
      <div class="card" style="background:linear-gradient(145deg,#2E1220,#1B0D18);border:2px solid #F0BE48;color:#FFF0D0;">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;flex-wrap:wrap;">
          <div>
            <div style="font-size:16px;font-weight:900;color:#FFE282;">🪙 总筹码：${cas.Chips.toLocaleString()}</div>
            <div style="font-size:12px;font-weight:800;color:#82FAAE;margin-top:2px;">🏆 赢来筹码（暗市可兑）：${wonChips.toLocaleString()}</div>
          </div>
          <div style="display:flex;gap:5px;">
            <button class="btn btn-xs cas-topup" data-a="1000" style="background:#4E3218;color:#FFE294;border-color:#E4B244;">+1000币</button>
            <button class="btn btn-xs cas-topup" data-a="5000" style="background:#4E3218;color:#FFE294;border-color:#E4B244;">+5000币</button>
          </div>
        </div>
        <div style="font-size:11px;color:#E6C8CE;margin-top:4px;">
          🔥 连胜 ${cas.WinStreak}（3连胜+15% · 5连胜【赌神】）${sc.HasCasinoKingSet ? ' · 👑赌场之王+15%' : ''}
        </div>
      </div>
      <div class="subtabs">
        <button class="subtab${cui.sub === 'tables' ? ' active' : ''}" data-csub="tables">🎰 牌桌</button>
        <button class="subtab${cui.sub === 'shop' ? ' active' : ''}" data-csub="shop">💎 暗市橱窗</button>
        <button class="subtab${cui.sub === 'redeem' ? ' active' : ''}" data-csub="redeem">🚪 赎回/离场</button>
      </div>`;

    let body = '';
    if (cui.sub === 'tables') {
      if (!cui.game) {
        const tbls = [
          { k: 'blackjack', img: './assets/npc_hippo.jpg', t: '🃏 21点 · 贪婪的河马', w: cas.HippoWins || 0, hint: '✨ 传闻：起手见顶或连摸五张仍不爆时，河马会气得把金库底吐出来……' },
          { k: 'revolver', img: './assets/npc_vulture.jpg', t: '🔫 恶魔左轮 · 暴脾气秃鹫', w: cas.VultureWins || 0, hint: '✨ 传闻：若能毫发无伤放倒老兵，说不定能搜出粉嫩嫩的宝贝……' },
          { k: 'zjh', img: './assets/npc_rattlesnake.jpg', t: '🐍 炸金花 · 嫉妒的响尾蛇', w: cas.SnakeWins || 0, hint: '✨ 传闻：响尾蛇最恨三张一样的奇牌，吓得连私藏手办都抖出来……' },
          { k: 'dice', img: './assets/npc_dove.jpg', t: '🎲 吹牛骰子 · 阴险的白鸽', w: cas.DoveWins || 0, hint: '✨ 传闻：当场戳穿它太离谱的弥天大谎，它会羞愤甩出封口费……' }
        ];
        body = tbls.map((t) => `
          <div class="card cas-open-g" data-g="${t.k}" style="cursor:pointer;background:linear-gradient(135deg,#2E1524,#1F101B);border:1.8px solid #C89642;color:#FFF0D6;display:flex;gap:10px;align-items:center;">
            <img src="${t.img}" style="width:62px;height:62px;border-radius:50%;border:2px solid #F2C45A;flex-shrink:0;" />
            <div style="flex:1;min-width:0;">
              <div style="font-size:13.5px;font-weight:900;color:#FFE286;">${t.t} <span style="font-size:11px;color:${t.w >= 6 ? '#76F2A8' : '#F4B678'};">(${t.w}/6胜)</span></div>
              <div style="font-size:11px;color:#B4DEFF;margin-top:4px;line-height:1.4;">${t.hint}</div>
            </div>
          </div>`).join('');
      } else {
        body = renderActiveGameHtml(engine, cas, h);
      }
    } else if (cui.sub === 'shop') {
      const nextCost = 1000 + (cas.ShopRefreshesUsed || 0) * 500;
      const canRef = (cas.ShopRefreshesUsed || 0) < MAX_SHOP_REFRESH;
      body = `
        <div class="card" style="background:#261320;border:1.8px solid #E4B244;color:#FFF0D6;">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;">
            <div style="font-size:13px;font-weight:900;color:#FFE286;">💎 暗市橱窗 (${cas.ShopRefreshesUsed || 0}/5)</div>
            <button class="btn btn-xs ${canRef ? 'btn-coral' : 'btn-muted'}" id="btnCasRef" ${canRef ? '' : 'disabled'}>🔄 ${canRef ? `刷新(${nextCost})` : '已满5次'}</button>
          </div>
          <div style="font-size:11px;color:#DFC4CE;margin-top:4px;">⚠ 仅限【赢来的筹码】兑换与刷新（当前可兑 ${wonChips.toLocaleString()}，本金筹码不可兑）！第 5 次保底必出遗留！${sc.HasCasinoKingSet ? ' 👑赌场之王每3次必出限定！' : ''}</div>
          <div class="item-grid" style="margin-top:8px;">
            ${(cas.ShopOffers || []).map((off, idx) => {
              const it = CAT.ITEM_BY_ID[off.ItemId]; if (!it) return '';
              const m = ENG.getMeta(it.rarity);
              return `<div class="item-card" style="background:${m.cardBg};border-color:${off.IsCasinoExclusive ? '#FFB834' : m.border};color:${m.dark ? m.badgeText : 'var(--ink)'};">
                <div class="top-row"><span class="tag-mini" style="background:${off.IsCasinoExclusive ? '#C8243E' : m.badgeBg};color:${off.IsCasinoExclusive ? '#fff' : m.badgeText};">${off.IsCasinoExclusive ? '赌场限定' : m.label}</span></div>
                ${h.itemSpriteHtml(it.id, 46, false)}
                <div class="item-name">${h.esc(it.name)}</div>
                <div class="item-sub">🪙 ${off.ChipPrice.toLocaleString()}</div>
                <button class="btn btn-xs ${off.Purchased ? 'btn-muted' : 'btn-coral'} cas-buy-off" data-i="${idx}" style="width:100%;margin-top:4px;" ${off.Purchased ? 'disabled' : ''}>${off.Purchased ? '已兑' : '兑换'}</button>
              </div>`;
            }).join('')}
          </div>
        </div>
        <div class="card" style="background:#261320;border:1.8px solid #E4B244;color:#FFF0D6;">
          <div style="font-size:13px;font-weight:900;color:#FFE286;margin-bottom:6px;">🎁 精致礼盒（100% 必出未拥有 · 每日限购 红5/粉2/黑1）</div>
          <div style="display:flex;flex-direction:column;gap:7px;">
            ${(() => {
              const rB = engine.getExquisiteBoughtToday(5), pB = engine.getExquisiteBoughtToday(6), bB = engine.getExquisiteBoughtToday(7);
              return `
                <button class="btn btn-sm cas-exq" data-r="5" style="background:${rB >= 5 ? '#483842' : '#A8242C'};color:#fff;border-color:#F4B662;" ${rB >= 5 ? 'disabled' : ''}>🟥 精致红色礼盒 · 15,000 筹码（今日 ${rB}/5）</button>
                <button class="btn btn-sm cas-exq" data-r="6" style="background:${pB >= 2 ? '#483842' : '#B83276'};color:#fff;border-color:#FFD2E8;" ${pB >= 2 ? 'disabled' : ''}>🩷 精致粉色礼盒 · 25,000 筹码（今日 ${pB}/2）</button>
                <button class="btn btn-sm cas-exq" data-r="7" style="background:${bB >= 1 ? '#483842' : '#1F1B28'};color:#FFE286;border-color:#F2C45A;" ${bB >= 1 ? 'disabled' : ''}>⬛ 精致黑色礼盒 · 50,000 筹码（今日 ${bB}/1）</button>`;
            })()}
          </div>
        </div>`;
    } else {
      body = `
        <div class="card" style="background:#261320;border:1.8px solid #E4B244;color:#FFF0D6;">
          <div style="font-size:13.5px;font-weight:900;color:#FFE286;margin-bottom:6px;">🚪 赎回抵押藏品 & 离场结算</div>
          <div style="font-size:11.5px;color:#DFC4CE;margin-bottom:10px;">优先按原估值 1:1 赎回抵押藏品（免税）；剩余筹码换回仿真币将抽取 10% 赌场台费！若输光无法赎回，24小时欠条按原值 2.5 倍赎回。</div>
          <button class="btn btn-leaf" style="width:100%;margin-bottom:10px;" id="btnCasLeave">✓ 优先赎回并离场结算</button>
          ${(cas.PawnedItems || []).map((p, i) => {
            const it = CAT.ITEM_BY_ID[p.ItemId];
            return `<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;padding:7px;border-radius:10px;background:rgba(255,255,255,0.06);margin-bottom:6px;">
              <div style="font-size:12px;font-weight:800;">${h.esc(it ? it.name : p.ItemId)} (${p.PawnValue.toLocaleString()})</div>
              <button class="btn btn-xs ${p.Redeemed ? 'btn-muted' : 'btn-gold'} cas-red-one" data-i="${i}" ${p.Redeemed ? 'disabled' : ''}>${p.Redeemed ? '已赎回' : '赎回'}</button>
            </div>`;
          }).join('')}
        </div>`;
    }

    main.innerHTML = header + body;
    main.querySelectorAll('.cas-topup').forEach((el) => { el.onclick = () => { const r = engine.buyCasinoChipsWithCoins(Number(el.dataset.a)); h.showToast(r.message); h.render(); }; });
    main.querySelectorAll('[data-csub]').forEach((el) => { el.onclick = () => { cui.sub = el.dataset.csub; h.render(); }; });
    main.querySelectorAll('.cas-open-g').forEach((el) => {
      el.onclick = () => {
        cui.game = el.dataset.g;
        const nk = cui.game === 'blackjack' ? 'hippo' : (cui.game === 'revolver' ? 'vulture' : (cui.game === 'zjh' ? 'snake' : 'dove'));
        cui.idleQuote = pickQuote(nk, 'taunt');
        h.render();
      };
    });
    const bRef = document.getElementById('btnCasRef');
    if (bRef) bRef.onclick = () => { const r = engine.refreshCasinoShop(); h.showToast(r.message); h.render(); };
    main.querySelectorAll('.cas-buy-off').forEach((el) => {
      el.onclick = () => {
        const r = engine.buyCasinoShopOffer(Number(el.dataset.i));
        h.showToast(r.message);
        if (r.ok && r.item) h.showItemRevealModal(r.item, 0, false, r.isNew, false, null);
        h.render();
      };
    });
    main.querySelectorAll('.cas-exq').forEach((el) => {
      el.onclick = () => {
        const r = engine.buyExquisiteBox(Number(el.dataset.r));
        h.showToast(r.message);
        if (r.ok && r.item) h.showItemRevealModal(r.item, 0, false, r.isNew, false, null);
        h.render();
      };
    });
    main.querySelectorAll('.cas-red-one').forEach((el) => { el.onclick = () => { const r = engine.redeemPawnedItem(Number(el.dataset.i)); h.showToast(r.message); h.render(); }; });
    const bLeave = document.getElementById('btnCasLeave');
    if (bLeave) bLeave.onclick = () => { const r = engine.leaveCasino(); h.showToast(r.message); cui.game = ''; h.render(); };
    bindActiveGameEvents(main, engine, h);
  }

  function renderActiveGameHtml(engine, cas, h) {
    const st = engine._casinoGame;
    const betBar = `<div style="display:flex;gap:5px;flex-wrap:wrap;margin:8px 0;">
      ${[1000, 2000, 3000, 4000, 5000].map((b) => `<button class="btn btn-xs cas-bet" data-b="${b}" style="background:${cui.bet === b ? '#E4A228' : '#3A2030'};color:${cui.bet === b ? '#24140A' : '#FFE8C8'};border-color:#E4B244;">${b}</button>`).join('')}
    </div>`;
    const backBtn = `<button class="btn btn-xs" id="btnCasBack" style="background:#3A2030;color:#FFE4A8;border-color:#C89642;margin-bottom:8px;">← 返回四大牌桌</button>`;
    const npcMeta = {
      blackjack: { img: './assets/npc_hippo.jpg', t: '🃏 21点 · 贪婪的河马', w: cas.HippoWins || 0, q: (st && st.type === 'blackjack' && st.quote) || cui.idleQuote },
      revolver: { img: './assets/npc_vulture.jpg', t: '🔫 恶魔左轮 · 暴脾气秃鹫', w: cas.VultureWins || 0, q: (st && st.type === 'revolver' && st.quote) || cui.idleQuote },
      zjh: { img: './assets/npc_rattlesnake.jpg', t: '🐍 炸金花 · 嫉妒的响尾蛇', w: cas.SnakeWins || 0, q: (st && st.type === 'zjh' && st.quote) || cui.idleQuote },
      dice: { img: './assets/npc_dove.jpg', t: '🎲 吹牛骰子 · 阴险的白鸽', w: cas.DoveWins || 0, q: (st && st.type === 'dice' && st.quote) || cui.idleQuote }
    }[cui.game];

    const hdr = `${backBtn}
      <div class="card" style="background:#2A1422;border:1.8px solid #E4B244;color:#FFF0D6;display:flex;gap:10px;align-items:center;">
        <img src="${npcMeta.img}" style="width:56px;height:56px;border-radius:50%;border:2px solid #F2C45A;flex-shrink:0;" />
        <div style="flex:1;min-width:0;">
          <div style="font-size:13px;font-weight:900;color:#FFE286;">${npcMeta.t} (${npcMeta.w}/6胜)</div>
          <div style="font-size:11.5px;color:#FFEAD0;margin-top:3px;">「${h.esc(npcMeta.q)}」</div>
        </div>
      </div>`;

    const cardPill = (c, hide) => `<span style="display:inline-block;padding:6px 9px;margin:2px;border-radius:8px;font-weight:900;font-size:13.5px;background:${hide ? '#5C182A' : '#FCF9F2'};color:${hide ? '#F2C45A' : ((c.s === 1 || c.s === 3) ? '#C82632' : '#221E2A')};border:1.5px solid #C89642;">${hide ? '♠' : cardLabel(c)}</span>`;

    if (cui.game === 'blackjack') {
      if (!st || st.type !== 'blackjack') {
        return `${hdr}<div class="card" style="background:#123C2C;border:1.8px solid #E4B244;color:#E8F8EE;">
          <div style="font-size:12px;line-height:1.5;">平局河马胜 · 软17必抓 · 新增【👁渡鸦窥牌(300)】偷看下张区间 +【🛡A牌买保险(2:1)】+【⚡2~3张战术加倍】+ 实时爆牌风险%！</div>${betBar}
          <button class="btn btn-coral" style="width:100%;" id="btnBjStart">🃏 押 ${cui.bet} 发牌！</button></div>`;
      }
      const ps = bjScore(st.player), ds = bjScore(st.dealer);
      const bustPct = bjBustChance(st);
      const bustCol = bustPct >= 60 ? '#FF8B82' : (bustPct >= 35 ? '#FFD472' : '#7AF2A8');
      const canIns = !st.finished && !st.insuranceSettled && st.player.length === 2 && st.dealer[0] && st.dealer[0].r === 1;
      const insCost = Math.max(500, Math.floor(st.bet / 2));
      const canDbl = !st.finished && st.player.length >= 2 && st.player.length <= 3 && !st.doubled && st.bet < MAX_BET;
      return `${hdr}<div class="card" style="background:#123C2C;border:1.8px solid #E4B244;color:#E8F8EE;">
        <div style="font-size:12px;font-weight:800;color:#FFE286;">河马 (${st.reveal ? ds.total + '点' : '1明1暗'})：</div>
        <div style="margin:5px 0;">${st.dealer.map((c, i) => cardPill(c, i === 1 && !st.reveal)).join('')}</div>
        <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;flex-wrap:wrap;margin-top:8px;">
          <div style="font-size:12px;font-weight:800;color:#FFE286;">你的手牌 (${ps.total}点 · ${st.player.length}/5张五小龙 · 押 ${st.bet})：</div>
          ${!st.finished ? `<span style="font-size:11px;font-weight:900;padding:2px 7px;border-radius:99px;background:rgba(0,0,0,0.35);color:${bustCol};">📊 爆牌风险 ${bustPct}%</span>` : ''}
        </div>
        <div style="margin:5px 0;">${st.player.map((c) => cardPill(c, false)).join('')}</div>
        ${st.peekHint ? `<div style="margin:6px 0;padding:5px 8px;border-radius:8px;background:rgba(255,222,120,0.16);border:1px solid #F2C45A;font-size:11.5px;font-weight:800;color:#FFE698;">👁 渡鸦窥牌提示：下张处于 ${h.esc(st.peekHint)}</div>` : ''}
        ${!st.finished ? `<div style="display:flex;gap:6px;margin-top:10px;">
          <button class="btn btn-sm btn-leaf" style="flex:1;" id="btnBjHit">要牌</button>
          <button class="btn btn-sm btn-coral" style="flex:1;" id="btnBjStand">停牌</button>
          ${canDbl ? `<button class="btn btn-sm btn-gold" style="flex:1;" id="btnBjDbl">⚡战术加倍</button>` : ''}
        </div>
        <div style="display:flex;gap:6px;margin-top:6px;">
          <button class="btn btn-xs" style="flex:1;background:${st.peekUsed ? '#2A3A34' : '#3C2862'};color:#FFE8B2;border-color:#C6A2F8;" id="btnBjPeek" ${st.peekUsed ? 'disabled' : ''}>${st.peekUsed ? '👁 窥牌已用' : '👁 渡鸦窥牌(300)'}</button>
          ${canIns ? `<button class="btn btn-xs" style="flex:1;background:#6E4616;color:#FFE8A4;border-color:#F2C45A;" id="btnBjIns">🛡 买保险(${insCost})</button>` : ''}
        </div>` : `<div style="margin-top:8px;font-weight:900;color:${st.won ? '#82FAAE' : '#FF9A92'};">${h.esc(st.banner)}</div>${betBar}
        <button class="btn btn-coral" style="width:100%;" id="btnBjStart">再来一把 (${cui.bet})</button>`}</div>`;
    }

    if (cui.game === 'revolver') {
      if (!st || st.type !== 'revolver') {
        return `${hdr}<div class="card" style="background:#2E1C16;border:1.8px solid #E4983E;color:#F8E2D0;">
          <div style="font-size:12px;">你 3 血 vs 秃鹫 3 血 · 奇偶轮交替先手 · 秃鹫之眼透视弹巢 · 实装《骗子酒馆》风开枪动画与枪声！</div>${betBar}
          <button class="btn btn-coral" style="width:100%;" id="btnRevStart">🔫 押 ${cui.bet} 装弹死斗！</button></div>`;
      }
      const busy = revAnim.active;
      return `${hdr}<div class="card" style="background:#2E1C16;border:1.8px solid #E4983E;color:#F8E2D0;">
        <div style="display:flex;justify-content:space-between;align-items:center;font-size:11.5px;font-weight:800;color:#FFE286;">
          <span>弹巢余：🔴实弹 ${st.live} | ⚪空弹 ${st.blank}</span>
          <span>👁秃鹫之眼:${st.eye ? '待发' : '已用'}</span>
        </div>
        ${renderRevolverStageHtml(st, h)}
        <div style="margin:6px 0;padding:7px 8px;border-radius:9px;background:rgba(0,0,0,0.32);font-size:11px;white-space:pre-line;line-height:1.45;color:#E6D2C2;">${h.esc(st.log)}</div>
        ${!st.finished ? `<div style="display:flex;gap:6px;">
          <button class="btn btn-sm ${busy ? 'btn-muted' : 'btn-coral'}" style="flex:1;" id="btnRevOpp" ${busy ? 'disabled' : ''}>${busy ? '开枪演绎中…' : '🎯 朝秃鹫开枪'}</button>
          <button class="btn btn-sm" style="flex:1;background:${busy ? '#3C3444' : '#4A2E62'};color:#fff;border-color:#C6A2F8;" id="btnRevSelf" ${busy ? 'disabled' : ''}>${busy ? '请稍候…' : '💀 朝自己开枪'}</button>
        </div>` : `${!busy ? `<div style="font-weight:900;color:${st.won ? '#82FAAE' : '#FF9A92'};margin-bottom:6px;">${h.esc(st.banner)}</div>${betBar}
        <button class="btn btn-coral" style="width:100%;" id="btnRevStart">再战一局 (${cui.bet})</button>` : '<div style="text-align:center;font-size:12px;color:#FFE08A;">🎬 正在演绎最后一枪…</div>'}`}</div>`;
    }

    if (cui.game === 'zjh') {
      const zjhTierBar = `<div style="display:grid;grid-template-columns:repeat(3,1fr);gap:6px;margin:8px 0;">
        ${ZJH_TIERS.map((t, idx) => `<button class="btn btn-xs cas-zjh-tier" data-ti="${idx}" style="padding:7px 4px;line-height:1.3;background:${cui.zjhTier === idx ? '#E4A228' : '#2E2246'};color:${cui.zjhTier === idx ? '#24140A' : '#EFE2FF'};border-color:${cui.zjhTier === idx ? '#FFE694' : '#9666CC'};">
          <div style="font-weight:900;">${t.name}</div>
          <div style="font-size:10px;">底${t.ante}/顶${t.cap}</div>
        </button>`).join('')}
      </div>`;
      const curTier = ZJH_TIERS[cui.zjhTier] || ZJH_TIERS[0];
      if (!st || st.type !== 'zjh') {
        return `${hdr}<div class="card" style="background:#1C162E;border:1.8px solid #AC70E8;color:#E6DCF8;">
          <div style="font-size:12px;line-height:1.5;">三档牌局高封顶畅玩 · 第1轮必须闷牌 · 毒蛇技能【☠麻痹毒素】阻一轮操作并强制看牌 · 同牌蛇胜！</div>
          ${zjhTierBar}
          <button class="btn btn-coral" style="width:100%;" id="btnZjhStart">🐍 进入【${curTier.name}】底注 ${curTier.ante.toLocaleString()}（顶 ${curTier.cap.toLocaleString()}）</button></div>`;
      }
      const callCost = st.pSeen ? st.unit * 2 : st.unit;
      const step = st.step || 500;
      const cap = st.cap || 7000;
      return `${hdr}<div class="card" style="background:#1C162E;border:1.8px solid #AC70E8;color:#E6DCF8;">
        <div style="font-size:12px;font-weight:800;color:#FFE286;">【${st.tierName || '初级局'}】第 ${Math.min(5, st.round)}/5 轮 · 底池 ${st.pot.toLocaleString()} · 投入 ${st.invested.toLocaleString()}/${cap.toLocaleString()}</div>
        <div style="font-size:11px;color:#D6B8FF;margin-top:2px;">☠麻痹毒素:${st.venomAvail ? '待发' : '已触发'} · 当前单注 ${st.unit.toLocaleString()}</div>
        <div style="font-size:11.5px;margin:4px 0;">${h.esc(st.log)}</div>
        <div style="margin:6px 0;"><span style="font-size:11px;">响尾蛇：</span>${st.dealer.map((c) => cardPill(c, !st.reveal)).join('')}</div>
        <div style="margin:6px 0;"><span style="font-size:11px;">你(${st.pSeen ? '已看' : (st.round <= 1 ? '首轮闷牌' : '闷牌')})：</span>${st.player.map((c) => cardPill(c, !st.pSeen && !st.reveal)).join('')}</div>
        ${!st.finished ? `<div style="display:flex;gap:5px;flex-wrap:wrap;margin-top:8px;">
          ${!st.pSeen ? `<button class="btn btn-xs" style="background:${st.round >= 2 ? '#4E3484' : '#3E3648'};color:#fff;border-color:#CCA8FF;" id="btnZjhPeek" ${st.round >= 2 ? '' : 'disabled'}>${st.round >= 2 ? '👀看牌' : '🔒首轮闷牌'}</button>` : ''}
          <button class="btn btn-xs btn-leaf" id="btnZjhCall">跟注(${callCost.toLocaleString()})</button>
          <button class="btn btn-xs btn-gold" id="btnZjhRaise">加注+${step.toLocaleString()}</button>
          <button class="btn btn-xs btn-coral" id="btnZjhCmp">⚔比牌</button>
          <button class="btn btn-xs btn-muted" id="btnZjhFold">弃牌</button>
        </div>` : `<div style="font-weight:900;color:${st.won ? '#82FAAE' : '#FF9A92'};margin:8px 0;">${h.esc(st.banner)}</div>
        ${zjhTierBar}
        <button class="btn btn-coral" style="width:100%;" id="btnZjhStart">再来一把【${curTier.name}】(${curTier.ante.toLocaleString()}/${curTier.cap.toLocaleString()})</button>`}</div>`;
    }

    // dice
    if (!st || st.type !== 'dice') {
      return `${hdr}<div class="card" style="background:#182230;border:1.8px solid #E4C260;color:#E2EEF8;">
        <div style="font-size:12px;">你 5 骰 vs 白鸽 6+2 骰（🎩绅士礼额外扔2颗共8骰） · ★1 万能 · 叫点 2~6 · 你先叫点！</div>${betBar}
        <button class="btn btn-coral" style="width:100%;" id="btnDiceStart">🎲 押 ${cui.bet} 摇骰开局！</button></div>`;
    }
    const diePill = (v, hide) => `<span style="display:inline-block;padding:6px 8px;margin:2px;border-radius:8px;font-weight:900;background:${hide ? '#262430' : '#FCFAF4'};color:${hide ? '#F4C64E' : (v === 1 ? '#D82E3A' : '#221E2A')};border:1.5px solid #C89642;">${hide ? '?' : (v === 1 ? '★1' : v)}</span>`;
    return `${hdr}<div class="card" style="background:#182230;border:1.8px solid #E4C260;color:#E2EEF8;">
      <div style="font-size:12px;font-weight:800;color:#FFE286;">${st.bidCount > 0 ? `当前台面：【${st.bidCount} 个 ${st.bidFace} 点】` : '请率先叫点'} · 押 ${st.bet}</div>
      <div style="font-size:11.5px;margin:4px 0;">${h.esc(st.log)}</div>
      <div style="margin:6px 0;"><div style="font-size:11px;">🎩 白鸽(6+2=8骰)：</div>${st.dealer.map((v) => diePill(v, !st.reveal)).join('')}</div>
      <div style="margin:6px 0;"><div style="font-size:11px;">你(5骰 · ★1万能)：</div>${st.player.map((v) => diePill(v, false)).join('')}</div>
      ${!st.finished ? `
        <div style="display:flex;align-items:center;gap:5px;flex-wrap:wrap;margin-top:8px;">
          <button class="btn btn-xs" id="btnDCntM" style="background:#343E52;color:#fff;">-</button>
          <span style="font-weight:900;min-width:26px;text-align:center;">${cui.dCnt}个</span>
          <button class="btn btn-xs" id="btnDCntP" style="background:#343E52;color:#fff;">+</button>
          ${[2, 3, 4, 5, 6].map((f) => `<button class="btn btn-xs d-face" data-f="${f}" style="background:${cui.dFace === f ? '#E4A228' : '#2E384E'};color:${cui.dFace === f ? '#1C1208' : '#fff'};">${f}点</button>`).join('')}
        </div>
        <div style="display:flex;gap:6px;margin-top:8px;">
          <button class="btn btn-sm btn-leaf" style="flex:1.2;" id="btnDiceBid">📣 喊 ${cui.dCnt}个${cui.dFace}点</button>
          ${st.bidCount > 0 && st.lastDealer ? `<button class="btn btn-sm btn-coral" style="flex:1;" id="btnDiceOpen">⚡ 开盅质疑</button>` : ''}
        </div>`
        : `<div style="font-weight:900;color:${st.won ? '#82FAAE' : '#FF9A92'};margin:8px 0;">${h.esc(st.banner)}</div>${betBar}
        <button class="btn btn-coral" style="width:100%;" id="btnDiceStart">再来一把 (${cui.bet})</button>`}</div>`;
  }

  function bindActiveGameEvents(main, engine, h) {
    const bk = document.getElementById('btnCasBack');
    if (bk) bk.onclick = () => { clearRevAnim(); cui.game = ''; h.render(); };
    main.querySelectorAll('.cas-bet').forEach((el) => { el.onclick = () => { cui.bet = Number(el.dataset.b); h.render(); }; });
    main.querySelectorAll('.cas-zjh-tier').forEach((el) => { el.onclick = () => { cui.zjhTier = Number(el.dataset.ti) || 0; h.render(); }; });
    const wire = (id, fn) => { const el = document.getElementById(id); if (el) el.onclick = () => { const r = fn(); if (r && r.message) h.showToast(r.message); h.render(); }; };
    wire('btnBjStart', () => engine.startBlackjack(cui.bet));
    wire('btnBjHit', () => engine.bjHit());
    wire('btnBjStand', () => engine.bjStand());
    wire('btnBjDbl', () => engine.bjDouble());
    wire('btnBjPeek', () => engine.bjPeek());
    wire('btnBjIns', () => engine.bjInsurance());
    const wireRev = (id, fn) => {
      const el = document.getElementById(id);
      if (el) el.onclick = () => {
        if (revAnim.active) return;
        const r = fn();
        if (r && r.message) h.showToast(r.message);
        const st = engine._casinoGame;
        if (r && r.ok && st && st.type === 'revolver' && st.recentShots && st.recentShots.length > 0) {
          startRevAnimQueue(st.recentShots, h.render);
        } else {
          h.render();
        }
      };
    };
    wireRev('btnRevStart', () => engine.startRevolver(cui.bet));
    wireRev('btnRevOpp', () => engine.revShoot(false));
    wireRev('btnRevSelf', () => engine.revShoot(true));
    wire('btnZjhStart', () => engine.startZjh(cui.zjhTier));
    wire('btnZjhPeek', () => engine.zjhPeek());
    wire('btnZjhCall', () => engine.zjhAct('call'));
    wire('btnZjhRaise', () => engine.zjhAct('raise'));
    wire('btnZjhCmp', () => engine.zjhAct('compare'));
    wire('btnZjhFold', () => engine.zjhAct('fold'));
    wire('btnDiceStart', () => { cui.dCnt = 4; cui.dFace = 5; return engine.startDice(cui.bet); });
    const dm = document.getElementById('btnDCntM'), dp = document.getElementById('btnDCntP');
    if (dm) dm.onclick = () => { cui.dCnt = Math.max(1, cui.dCnt - 1); h.render(); };
    if (dp) dp.onclick = () => { cui.dCnt = Math.min(13, cui.dCnt + 1); h.render(); };
    main.querySelectorAll('.d-face').forEach((el) => { el.onclick = () => { cui.dFace = Number(el.dataset.f); h.render(); }; });
    wire('btnDiceBid', () => {
      const r = engine.diceBid(cui.dCnt, cui.dFace);
      const st = engine._casinoGame;
      if (r.ok && st && !st.finished) { cui.dCnt = Math.min(13, st.bidCount + (st.bidFace >= 6 ? 1 : 0)); cui.dFace = st.bidFace >= 6 ? 2 : st.bidFace + 1; }
      return r;
    });
    wire('btnDiceOpen', () => engine.diceOpen());
  }

  function showDailyQuestsModal(engine, h) {
    const list = engine.getDailyQuestStatuses();
    const claimable = list.filter((x) => x.canClaim).length;
    const cats = [
      { k: 'Boxes', t: '🎁 礼盒使用（开盒/老虎机）' },
      { k: 'Casino', t: '🎰 渡鸦大赌场对局' },
      { k: 'Synth', t: '✨ 三合一合成' },
      { k: 'Slot', t: '🎲 老虎机 / 命运占卜' }
    ];
    h.openModal(`
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
        <h3 style="font-size:15.5px;">📋 每日任务（${todayKey()}）</h3>
        <button class="btn btn-xs btn-muted" id="btnDqClose">关闭</button>
      </div>
      <div style="font-size:11.5px;color:var(--ink-sub);margin-bottom:8px;">每天 00:00 重置，每项任务每日限领 1 次！</div>
      ${claimable > 0 ? `<button class="btn btn-sm btn-coral" style="width:100%;margin-bottom:10px;" id="btnDqAll">🎁 一键领取全部 (${claimable} 项)</button>` : ''}
      <div style="max-height:58vh;overflow-y:auto;display:flex;flex-direction:column;gap:8px;">
        ${cats.map((c) => `
          <div style="font-size:12px;font-weight:900;color:var(--raven);margin-top:4px;">${c.t}</div>
          ${list.filter((x) => x.def.category === c.k).map((st) => `
            <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;padding:8px 10px;border-radius:11px;background:${st.canClaim ? '#FFF6E4' : (st.claimed ? '#EEF8F0' : 'var(--bg)')};border:1.5px solid ${st.canClaim ? '#E48A2E' : 'var(--border)'};">
              <div style="flex:1;min-width:0;">
                <div style="font-size:12px;font-weight:800;">${h.esc(st.def.title)} (${Math.min(st.progress, st.def.target)}/${st.def.target})</div>
                <div style="font-size:11px;color:#A84E16;">奖励：${h.esc(st.def.rewardText)}</div>
              </div>
              <button class="btn btn-xs ${st.canClaim ? 'btn-coral' : (st.claimed ? 'btn-leaf' : 'btn-muted')} dq-one" data-id="${st.def.id}" ${st.canClaim ? '' : 'disabled'}>${st.claimed ? '已领' : (st.canClaim ? '领取' : '未满')}</button>
            </div>`).join('')}
        `).join('')}
      </div>
    `);
    document.getElementById('btnDqClose').onclick = h.closeModal;
    const ba = document.getElementById('btnDqAll');
    if (ba) ba.onclick = () => { const r = engine.claimAllDailyQuests(); h.showToast(r.message); showDailyQuestsModal(engine, h); h.render(); };
    document.querySelectorAll('.dq-one').forEach((el) => {
      el.onclick = () => { const r = engine.claimDailyQuest(el.dataset.id); h.showToast(r.message); showDailyQuestsModal(engine, h); h.render(); };
    });
  }

  window.TLR_CASINO_UI = { renderCasinoTab, showDailyQuestsModal };
})();
