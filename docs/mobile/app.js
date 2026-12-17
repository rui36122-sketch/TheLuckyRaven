(function () {
  const CAT = window.TLR_CATALOG;
  const ENG = window.TLR_ENGINE;
  const engine = new ENG.MobileGameEngine();
  const audio = ENG.CozyAudio;

  // UI 状态
  const ui = {
    tab: 'gifts',
    shopSub: 'shop',        // 'shop' | 'slot'
    forgeSub: 'forge',      // 'forge' | 'synth'
    showcaseSub: 'cabinet', // 'cabinet' | 'sets' | 'pick' | 'codex'
    whFilter: -1,
    cxFilter: -1,
    synthFilter: -1,
    selectedBoxId: null,
    slotBoxId: null,
    slotBatchRarity: 0,
    slotSpinning: false,
    slotReels: ['w_01', 'g_10', 'k_01'],
    slotLastMsg: '投入未开封礼盒，按下拉杆搏取「粉色·限定」珍品！',
    forgeUid: null,
    forgeItemId: null,
    forgeIsShowcase: false,
    forgeUseScale: true,
    forgeBanner: '',
    synthSlots: [],
    setPage: 0,
    expandedSets: {},
    ravenBubble: '点我可以摸摸渡鸦！切后台放我每 5 分钟自由巡逻，或开启走路掉盒哦～',
    toastTimer: null
  };

  // 苹果/安卓统一计步器
  const pedometer = new ENG.UnifiedStepPedometer((stepDelta) => {
    const res = engine.recordSteps(stepDelta);
    if (res.dropped) {
      const sc = engine.evaluateShowcase();
      const m = ENG.getMeta(res.dropped.RarityValue);
      if (engine.data.Settings.EnableSound) audio.playDrop(res.dropped.RarityValue, sc.HasLaoBing2, sc.HasRuiSet, res.isDouble);
      showToast(`🚶 散步掉盒！获得 [${m.colorName}·${m.label}] 礼盒${res.isDouble ? ' ×2 (伯格双倍!)' : ''}！`);
    }
    if (ui.tab === 'gifts') updatePatrolAndStepLive();
  });

  // 工具渲染函数
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  function itemSpriteHtml(itemId, size, silhouette) {
    const it = CAT.ITEM_BY_ID[itemId];
    if (!it) return '';
    const bgW = CAT.SHEET_COLS * size;
    const bgH = CAT.SHEET_ROWS * size;
    const x = -it.col * size;
    const y = -it.row * size;
    return `<span class="item-sprite${silhouette ? ' silhouette' : ''}" style="width:${size}px;height:${size}px;background-size:${bgW}px ${bgH}px;background-position:${x}px ${y}px;"></span>`;
  }

  function uiSpriteHtml(idx, size, silhouette) {
    return `<span class="ui-sprite${silhouette ? ' silhouette' : ''}" style="width:${size}px;height:${size}px;background-size:${13 * size}px ${size}px;background-position:${-idx * size}px 0;"></span>`;
  }

  function getRavenSpriteIdx(sc) {
    const skinId = engine.getEffectiveRavenSkin(sc);
    if (skinId === 'boge') return 1;
    if (skinId === 'rui') return 2;
    if (skinId === 'polar') return 3;
    if (skinId === 'ninja') return 7;
    if (skinId === 'pirate') return 8;
    if (skinId === 'delta') return 9;
    if (skinId === 'pokemon') return 10;
    return 0;
  }

  function getRavenSkinName(skinId) {
    const sk = (CAT.RAVEN_SKINS || []).find((x) => x.id === skinId);
    return sk ? sk.name : '经典守护渡鸦';
  }

  function formatCountdown(ms) {
    const totalSec = Math.max(0, Math.ceil(ms / 1000));
    const m = Math.floor(totalSec / 60);
    const s = totalSec % 60;
    return `${m < 10 ? '0' + m : m}:${s < 10 ? '0' + s : s}`;
  }

  function showToast(msg) {
    const el = document.getElementById('toastBar');
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(ui.toastTimer);
    ui.toastTimer = setTimeout(() => el.classList.remove('show'), 2600);
  }

  function openModal(html, boxCls) {
    const root = document.getElementById('modalRoot');
    root.innerHTML = `<div class="modal-box${boxCls ? ' ' + boxCls : ''}">${html}</div>`;
    root.classList.remove('hidden');
  }

  function closeModal() {
    const root = document.getElementById('modalRoot');
    root.classList.add('hidden');
    root.innerHTML = '';
  }

  function confirmDialog(title, bodyHtml, confirmLabel, confirmCls, onYes) {
    openModal(`
      <h3 style="font-size:16px;margin-bottom:10px;">${esc(title)}</h3>
      <div style="font-size:13px;line-height:1.6;color:var(--ink-sub);margin-bottom:16px;">${bodyHtml}</div>
      <div style="display:flex;gap:8px;justify-content:flex-end;">
        <button class="btn btn-muted" id="dlgNo">取消</button>
        <button class="btn ${confirmCls || 'btn-coral'}" id="dlgYes">${esc(confirmLabel || '确定')}</button>
      </div>
    `);
    document.getElementById('dlgNo').onclick = closeModal;
    document.getElementById('dlgYes').onclick = () => { closeModal(); if (onYes) onYes(); };
  }

  function compareOwned(a, b) {
    const e = (b.EnhanceLevel || 0) - (a.EnhanceLevel || 0);
    if (e !== 0) return e;
    const da = CAT.ITEM_BY_ID[a.ItemId];
    const db = CAT.ITEM_BY_ID[b.ItemId];
    const r = (db ? db.rarity : -1) - (da ? da.rarity : -1);
    return r !== 0 ? r : ((db ? db.price : 0) - (da ? da.price : 0));
  }

  // ==================== 顶栏与底栏状态刷新 ====================
  function updateChrome() {
    const d = engine.data;
    const sc = engine.evaluateShowcase();
    document.body.classList.toggle('polar-snow', sc.HasPolarEasterEgg);

    document.getElementById('pillCoins').textContent = `🪙 ${d.Coins.toLocaleString()}`;
    document.getElementById('pillSlips').textContent = `🧾 ${d.ReimbursementSlipCount}单`;

    const btnAch = document.getElementById('btnAchievements');
    if (btnAch) {
      btnAch.textContent = `🏆 ${engine.getUnlockedAchievementCount()}/${(CAT.ACHIEVEMENTS || []).length}`;
    }

    const btnDaily = document.getElementById('btnDaily');
    if (btnDaily && engine.getClaimableDailyQuestCount) {
      const dc = engine.getClaimableDailyQuestCount();
      btnDaily.textContent = dc > 0 ? `📋 任务(${dc})` : '📋 任务';
      btnDaily.style.borderColor = dc > 0 ? '#E44636' : '#E48A2E';
    }

    const bCas = document.getElementById('badgeCasino');
    if (bCas) {
      if (CAT.CASINO_CLOSED) { bCas.textContent = '休'; bCas.classList.remove('hidden'); }
      else { bCas.textContent = '赌'; bCas.classList.toggle('hidden', !(d.Casino && d.Casino.InSession)); }
    }
    const btnMidnight = document.getElementById('btnMidnight');
    if (btnMidnight && window.TLR_MIDNIGHT) {
      const ms = window.TLR_MIDNIGHT.ensureMidnight(engine);
      btnMidnight.textContent = `🌙 秘境(${ms.Stamina})`;
    }
    const btnPets = document.getElementById('btnPets');
    if (btnPets && engine.getReadyEggCount) {
      const rEgg = engine.getReadyEggCount();
      const tEgg = (d.Pets && d.Pets.Eggs && d.Pets.Eggs.length) || 0;
      btnPets.textContent = rEgg > 0 ? `🐾 宠物(破!)` : (tEgg > 0 ? `🐾 宠物(${tEgg})` : '🐾 宠物');
    }

    const btnNotice = document.getElementById('btnNotice');
    btnNotice.classList.toggle('unread', engine.hasUnseenNotice() || !engine.isCurrentRewardClaimed());

    const bBoxes = document.getElementById('badgeBoxes');
    const boxCnt = d.PendingBoxes.length;
    bBoxes.textContent = boxCnt > 99 ? '99+' : String(boxCnt);
    bBoxes.classList.toggle('hidden', boxCnt === 0);

    const bBag = document.getElementById('badgeBag');
    const bagCnt = d.ForgedItems.length + d.Inventory.reduce((s, x) => s + x.Count, 0);
    bBag.textContent = bagCnt > 99 ? '99+' : String(bagCnt);
    bBag.classList.toggle('hidden', bagCnt === 0);

    document.querySelectorAll('#tabBar .tab-item').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.tab === ui.tab);
    });
  }

  function renderPinkVoucherBanner() {
    let html = '';
    const bCnt = engine.data.BlackVoucherCount || 0;
    if (bCnt > 0) {
      html += `<div class="card btn-open-black-voucher" style="cursor:pointer;background:linear-gradient(135deg,#201C2C,#110E19);border:2px solid #F2C44E;color:#FFF4D6;display:flex;align-items:center;justify-content:space-between;gap:10px;padding:11px 13px;">
        <div>
          <div style="font-size:13.5px;font-weight:900;color:#FFE288;">🎟 黑色·遗留自选兑换券 × ${bCnt}</div>
          <div style="font-size:11px;color:#CFC4E2;margin-top:2px;">可在全部黑色·遗留至宝中任选 1 件直接获得！</div>
        </div>
        <span class="btn btn-xs" style="background:#E4B03C;color:#1A140A;border-color:#FFF0B8;flex-shrink:0;">立即自选 ›</span>
      </div>`;
    }
    const cnt = engine.data.PinkVoucherCount || 0;
    if (cnt > 0) {
      html += `<div class="card btn-open-pink-voucher" style="cursor:pointer;background:linear-gradient(135deg,#3A1A36,#201228);border:2px solid #F080B6;color:#FFF0F8;display:flex;align-items:center;justify-content:space-between;gap:10px;padding:11px 13px;">
        <div>
          <div style="font-size:13.5px;font-weight:900;color:#FFD6EC;">🎟 限定物品自选兑换券 × ${cnt}</div>
          <div style="font-size:11px;color:#E6BED6;margin-top:2px;">可在全部粉色·限定物品中任选 1 件直接获得！</div>
        </div>
        <span class="btn btn-xs" style="background:#E45698;color:#fff;border-color:#FFD28A;flex-shrink:0;">立即自选 ›</span>
      </div>`;
    }
    return html;
  }

  function showBlackVoucherModal() {
    const cnt = engine.data.BlackVoucherCount || 0;
    if (cnt <= 0) { showToast('当前没有可用的黑色·遗留自选兑换券'); return; }
    const codexSet = {};
    engine.data.Codex.forEach((c) => { codexSet[c.ItemId] = true; });
    const blacks = (CAT.ITEMS_BY_RARITY[7] || []).filter((it) => !it.casinoExclusive && !it.excludeDrops).sort((a, b) => {
      const an = !codexSet[a.id], bn = !codexSet[b.id];
      if (an !== bn) return an ? -1 : 1;
      return b.price - a.price;
    });
    openModal(`
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
        <h3 style="font-size:15.5px;color:#FFE288;">🎟 黑色·遗留自选兑换中心 (剩 ${cnt} 张)</h3>
        <button class="btn btn-xs" id="btnCloseBv" style="background:#2A2240;color:#FFE48A;border-color:#D8A438;">关闭</button>
      </div>
      <div style="font-size:11.5px;color:#D8C4E4;margin-bottom:8px;">在全部黑色·遗留至宝中任选 1 件直接获得（★未收录 已自动置顶）：</div>
      <div class="item-grid" style="max-height:56vh;overflow-y:auto;">
        ${blacks.map((it) => {
          const m = ENG.getMeta(it.rarity);
          const isNew = !codexSet[it.id];
          return `<div class="item-card bv-pick-item" data-id="${it.id}" style="cursor:pointer;background:${m.cardBg};border-color:${isNew ? '#FFE288' : m.border};color:${m.badgeText};">
            <div class="top-row">
              <span class="tag-mini" style="background:${isNew ? '#E4B03C' : m.badgeBg};color:${isNew ? '#1A140A' : m.badgeText};">${isNew ? '★未收录' : '已收录'}</span>
              <span style="font-size:10px;font-weight:800;">${it.price}币</span>
            </div>
            ${itemSpriteHtml(it.id, 46, false)}
            <div class="item-name">${esc(it.name)}</div>
            <div class="item-sub" style="font-size:10px;">${esc(ENG.getRoleSetLabelForItem(it.id) || it.subtitle)}</div>
          </div>`;
        }).join('')}
      </div>
    `, 'ach-hall');
    document.getElementById('btnCloseBv').onclick = closeModal;
    document.querySelectorAll('.bv-pick-item').forEach((el) => {
      el.onclick = () => {
        const it = CAT.ITEM_BY_ID[el.dataset.id];
        if (!it) return;
        confirmDialog('确认自选兑换黑色遗留',
          `确定消耗 1 张「黑色·遗留自选兑换券」，直接获得黑色·遗留 <b>【${esc(it.name)}】</b>（价值 ${it.price.toLocaleString()} 仿真币）吗？`,
          '确认兑换', 'btn-gold', () => {
            const r = engine.redeemBlackVoucher(it.id);
            if (!r.ok) { showToast(r.message); return; }
            if (engine.data.Settings.EnableSound) audio.playOpen(7, false, false);
            showToast(r.message);
            showItemRevealModal(r.item, 0, false, r.isNew, true, null);
            render();
          });
      };
    });
  }

  function confirmRegretWatchUndo() {
    const snap = engine.data.LastFailure;
    if (!snap || !snap.RestoredItems || !snap.RestoredItems.length) { showToast('当前没有可撤回的失败记录'); return; }
    if ((engine.data.RegretWatchCount || 0) <= 0) { showToast('没有「悔恨的怀表」（商店第 4 格 500 币几率刷出）'); return; }
    confirmDialog('⏳ 悔恨的怀表 · 时光逆转确认',
      `确定消耗 1 个「悔恨的怀表」撤回：<br/><b>${esc(snap.Summary)}</b><br/><br/><span style="color:#9C2C24;">⚠ 每件物品终身仅限撤回 1 次（锻造与合成共享限额）！</span>`,
      '确认撤回', 'btn-gold', () => {
        const r = engine.useRegretWatch();
        if (r.ok && engine.data.Settings.EnableSound) audio.playForge(false, true);
        showToast(r.message);
        render();
      });
  }

  function showPinkVoucherModal() {
    const cnt = engine.data.PinkVoucherCount || 0;
    if (cnt <= 0) { showToast('当前没有可用的限定物品自选兑换券'); return; }
    const codexSet = {};
    engine.data.Codex.forEach((c) => { codexSet[c.ItemId] = true; });
    const pinks = (CAT.ITEMS_BY_RARITY[6] || []).filter((it) => !it.casinoExclusive).sort((a, b) => {
      const an = !codexSet[a.id], bn = !codexSet[b.id];
      if (an !== bn) return an ? -1 : 1;
      return b.price - a.price;
    });
    openModal(`
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
        <h3 style="font-size:15.5px;color:#FFD6EC;">🎟 限定物品自选兑换中心 (剩 ${cnt} 张)</h3>
        <button class="btn btn-xs" id="btnClosePv" style="background:#2A2240;color:#FFE48A;border-color:#D8A438;">关闭</button>
      </div>
      <div style="font-size:11.5px;color:#D8C4E4;margin-bottom:8px;">在全部粉色·限定珍品中任选 1 件直接获得（★未收录 已为你自动置顶）：</div>
      <div class="item-grid" style="max-height:56vh;overflow-y:auto;">
        ${pinks.map((it) => {
          const m = ENG.getMeta(it.rarity);
          const isNew = !codexSet[it.id];
          return `<div class="item-card pv-pick-item" data-id="${it.id}" style="cursor:pointer;background:${m.cardBg};border-color:${isNew ? '#FFD28A' : m.border};color:var(--ink);">
            <div class="top-row">
              <span class="tag-mini" style="background:${isNew ? '#E25698' : m.badgeBg};color:${isNew ? '#fff' : m.badgeText};">${isNew ? '★未收录' : '已收录'}</span>
              <span style="font-size:10px;font-weight:800;">${it.price}币</span>
            </div>
            ${itemSpriteHtml(it.id, 46, false)}
            <div class="item-name">${esc(it.name)}</div>
            <div class="item-sub" style="font-size:10px;">${esc(ENG.getRoleSetLabelForItem(it.id) || it.subtitle)}</div>
          </div>`;
        }).join('')}
      </div>
    `, 'ach-hall');
    document.getElementById('btnClosePv').onclick = closeModal;
    document.querySelectorAll('.pv-pick-item').forEach((el) => {
      el.onclick = () => {
        const it = CAT.ITEM_BY_ID[el.dataset.id];
        if (!it) return;
        confirmDialog('确认自选兑换粉色限定',
          `确定消耗 1 张「限定物品自选兑换券」，直接获得粉色·限定 <b>【${esc(it.name)}】</b>（价值 ${it.price.toLocaleString()} 仿真币）吗？`,
          '确认兑换', 'btn-leaf', () => {
            const r = engine.redeemPinkVoucher(it.id);
            if (!r.ok) { showToast(r.message); return; }
            if (engine.data.Settings.EnableSound) audio.playOpen(6, false, false);
            showToast(r.message);
            showItemRevealModal(r.item, 0, false, r.isNew, true, null);
            render();
          });
      };
    });
  }

  function getCasinoHelpers() {
    return { esc, itemSpriteHtml, showToast, openModal, closeModal, showItemRevealModal, render };
  }

  function render() {
    updateChrome();
    const main = document.getElementById('mainView');
    if (ui.tab === 'gifts') renderGifts(main);
    else if (ui.tab === 'warehouse') renderWarehouse(main);
    else if (ui.tab === 'shop') renderShopOrSlot(main);
    else if (ui.tab === 'casino' && window.TLR_CASINO_UI) window.TLR_CASINO_UI.renderCasinoTab(main, engine, Object.assign(getCasinoHelpers(), { openPetsTab: () => { ui.tab = 'pets'; render(); } }));
    else if (ui.tab === 'pets' && window.TLR_PETS) window.TLR_PETS.renderPetsTab({ engine, audio, root: main, showToast, openModal, closeModal, render });
    else if (ui.tab === 'midnight' && window.TLR_MIDNIGHT) window.TLR_MIDNIGHT.renderMidnightTab({ engine, audio, root: main, showToast, openModal, closeModal, render, itemSpriteHtml, uiSpriteHtml });
    else if (ui.tab === 'forge') renderForgeOrSynth(main);
    else if (ui.tab === 'showcase') renderShowcaseOrCodex(main);
    main.querySelectorAll('.btn-open-pink-voucher').forEach((el) => { el.onclick = showPinkVoucherModal; });
    main.querySelectorAll('.btn-open-black-voucher').forEach((el) => { el.onclick = showBlackVoucherModal; });
  }

  // ==================== Tab 1: 礼盒 + 离线巡逻 + 渡鸦互动 + 走路掉盒 ====================
  function renderGifts(main) {
    const d = engine.data;
    const sc = engine.evaluateShowcase();
    const boxes = d.PendingBoxes.slice().sort((a, b) => b.RarityValue - a.RarityValue);
    let sel = boxes.find((b) => b.Id === ui.selectedBoxId) || boxes[0] || null;
    ui.selectedBoxId = sel ? sel.Id : null;

    const ravenIdx = getRavenSpriteIdx(sc);
    const patrolCd = formatCountdown(engine.getPatrolRemainingMs());
    const walkOn = pedometer.active;
    const stepsProg = `${engine.stepBuffer}/${ENG.STEPS_PER_ROLL}`;

    const bannerHtml = renderPinkVoucherBanner();
    let boxSectionHtml = bannerHtml;
    if (!sel) {
      boxSectionHtml += `
        <div class="card" style="text-align:center;padding:18px 12px;">
          <div style="font-size:15px;font-weight:800;margin-bottom:6px;">当前没有待开启的礼盒</div>
          <div style="font-size:12px;color:var(--ink-sub);line-height:1.6;">
            把网页切到后台或添加到主屏幕，渡鸦每 <b>5 分钟</b> 会自动离线巡逻衔回礼盒；<br/>也可以点击上方小渡鸦互动，或开启「走路掉盒」出门散步！
          </div>
        </div>`;
    } else {
      const m = ENG.getMeta(sel.RarityValue);
      const cabMode = sc.HasCabbageSet;
      boxSectionHtml += `
        <div class="card box-hero" style="background:${m.cardBg};border-color:${m.border};color:${m.dark ? m.badgeText : 'var(--ink)'};">
          <div style="font-size:12px;font-weight:800;padding:2px 10px;border-radius:999px;background:${m.badgeBg};color:${m.badgeText};">
            ${cabMode ? '🥬 卷心菜·' : ''}${m.colorName} · ${m.label}礼盒（队列共 ${boxes.length} 个）
          </div>
          <div class="gift-visual" id="heroGiftBox" style="background:${m.boxBody};border-color:${m.border};">
            <div class="gift-ribbon-v" style="background:${m.boxRibbon};"></div>
            <div class="gift-ribbon-h" style="background:${m.boxRibbon};"></div>
            <div class="gift-bow">${cabMode ? '🥬' : '🎀'}</div>
          </div>
          <div style="font-size:11.5px;opacity:0.85;margin-bottom:10px;">
            来源：${esc(sel.Source)} · ${esc(sel.DroppedAt)}
          </div>
          <div style="display:flex;gap:8px;width:100%;">
            <button class="btn btn-leaf" style="flex:1.4;" id="btnOpenOne">拆开这个礼盒</button>
            <button class="btn btn-gold" style="flex:1;" id="btnOpenAll">一键全开 (${boxes.length})</button>
          </div>
        </div>
        <div class="card" style="padding:10px;">
          <div style="font-size:12px;font-weight:800;margin-bottom:6px;">待开启礼盒队列（点击切换）</div>
          <div class="box-queue">
            ${boxes.slice(0, 30).map((b) => {
              const bm = ENG.getMeta(b.RarityValue);
              const isSel = b.Id === sel.Id;
              return `<div class="box-chip${isSel ? ' selected' : ''}" data-box-id="${b.Id}" style="background:${bm.cardBg};border-color:${isSel ? 'var(--wood)' : bm.border};color:${bm.dark ? bm.badgeText : 'var(--ink)'};">
                <div style="font-size:20px;">${cabMode ? '🥬' : '🎁'}</div>
                <div>${bm.colorName}·${bm.label}</div>
              </div>`;
            }).join('')}
          </div>
        </div>`;
    }

    const activeSkinId = engine.getEffectiveRavenSkin(sc);
    main.innerHTML = `
      <div class="card raven-stage">
        <div style="width:100%;display:flex;justify-content:space-between;align-items:center;margin-bottom:2px;">
          <span style="font-size:13px;font-weight:800;">🐦 渡鸦巡逻站</span>
          <span style="font-size:11px;font-weight:800;color:var(--leaf-dark);">仿真战力 ${sc.TotalPower.toLocaleString()}</span>
        </div>
        <div class="raven-tap-zone" id="ravenTapBtn" title="点击换装">${uiSpriteHtml(ravenIdx, 82)}</div>
        <div style="display:flex;gap:8px;align-items:center;justify-content:center;flex-wrap:wrap;margin:-2px 0 4px;">
          <button class="btn btn-xs btn-gold" id="btnRavenWardrobe">👕 ${esc(getRavenSkinName(activeSkinId))} · 换装</button>
          <button class="btn btn-xs btn-leaf" id="btnRavenPet">🖐 摸摸互动掉礼盒</button>
        </div>
        <div class="speech-bubble" id="ravenBubble">${esc(ui.ravenBubble)}</div>
        <div class="patrol-grid">
          <div class="mini-stat">
            <div class="k">⏳ 离线巡逻倒计时 (${sc.HasPengSet ? '朋套2.5分!' : '每5分'})</div>
            <div class="v" id="livePatrolCd">${patrolCd}</div>
          </div>
          <div class="mini-stat">
            <div class="k">📊 累计互动 / 掉盒</div>
            <div class="v">${d.TotalInteractions} 次 / ${d.TotalBoxesDropped} 盒</div>
          </div>
        </div>
        <div class="walk-bar${walkOn ? '' : ' off'}">
          <div style="text-align:left;">
            <div style="font-size:12.5px;font-weight:800;">🚶 走路掉礼盒（iOS / 安卓统一标准）</div>
            <div style="font-size:11px;color:var(--ink-sub);" id="liveStepStat">
              ${walkOn ? `计步中！本轮进度 ${stepsProg} 步 · 累计 ${d.MobileTotalSteps} 步` : `未开启 · 累计 ${d.MobileTotalSteps} 步（每满20步判定掉盒）`}
            </div>
          </div>
          <button class="btn btn-sm ${walkOn ? 'btn-coral' : 'btn-leaf'}" id="btnToggleWalk">${walkOn ? '停止计步' : '开启走路'}</button>
        </div>
      </div>
      ${boxSectionHtml}
    `;

    const doPetRaven = () => {
      const zone = document.getElementById('ravenTapBtn');
      if (zone) {
        zone.classList.remove('hop');
        void zone.offsetWidth;
        zone.classList.add('hop');
      }
      const res = engine.interactWithRaven();
      ui.ravenBubble = res.bubble;
      const bEl = document.getElementById('ravenBubble');
      if (bEl) bEl.textContent = res.bubble;
      if (res.petFind && res.petFind.item) {
        const pm = ENG.getMeta(res.petFind.item.rarity);
        if (engine.data.Settings.EnableSound) audio.playOpen(res.petFind.item.rarity, false, false);
        showToast(`🐾 宠物【${res.petFind.petName}】打工叼回了 ${pm.colorName}·${pm.label}「${res.petFind.item.name}」${res.petFind.isNew ? ' ★新图鉴!' : ''}！`);
        render();
      } else if (res.dropped) {
        const m = ENG.getMeta(res.dropped.RarityValue);
        if (engine.data.Settings.EnableSound) audio.playDrop(res.dropped.RarityValue, sc.HasLaoBing2, sc.HasRuiSet, res.isDouble);
        showToast(`🎁 互动掉落 [${m.colorName}·${m.label}] 礼盒${res.isDouble ? ' ×2 (伯格双倍!)' : ''}！`);
        render();
      } else if (engine.data.Settings.EnableSound) {
        audio.playTap();
      }
    };
    document.getElementById('ravenTapBtn').onclick = () => showRavenSkinModal();
    document.getElementById('btnRavenWardrobe').onclick = () => showRavenSkinModal();
    document.getElementById('btnRavenPet').onclick = doPetRaven;

    document.getElementById('btnToggleWalk').onclick = async () => {
      const r = await pedometer.toggle();
      showToast(r.message);
      render();
    };

    if (sel) {
      const openFn = () => {
        const boxEl = document.getElementById('heroGiftBox');
        if (boxEl) boxEl.classList.add('shake');
        setTimeout(() => {
          const res = engine.openBox(sel.Id);
          if (!res) return;
          const scNow = engine.evaluateShowcase();
          if (engine.data.Settings.EnableSound) audio.playOpen(res.item.rarity, scNow.HasHaoSet, scNow.HasRuiSet);
          showItemRevealModal(res.item, 0, true, res.isNew, res.isUpgraded, null, () => {
            if (res.ruiDouble && res.bonusItem) {
              showItemRevealModal(res.bonusItem, 0, true, res.bonusIsNew, false, null, null, '★ 睿套双倍附赠');
            }
          });
          if (res.droppedPetEgg) showToast('🥚 惊喜掉落【神秘宠物蛋】！快去顶部【🐾 宠物】孵化吧！');
          else if (res.shopRefreshed) showToast('已满 50 盒，商店货架已自动更新！');
          render();
        }, 220);
      };
      document.getElementById('heroGiftBox').onclick = openFn;
      document.getElementById('btnOpenOne').onclick = openFn;
      document.getElementById('btnOpenAll').onclick = () => {
        const list = engine.openAllBoxes();
        if (list.length === 0) return;
        const scNow = engine.evaluateShowcase();
        let best = 0, newCnt = 0, bonusCnt = 0, eggCnt = 0;
        const flat = [];
        list.forEach((r) => {
          if (r.item.rarity > best) best = r.item.rarity;
          if (r.isNew) newCnt++;
          if (r.droppedPetEgg) eggCnt++;
          flat.push({ item: r.item, isNew: r.isNew, rui: false });
          if (r.ruiDouble && r.bonusItem) {
            bonusCnt++;
            if (r.bonusItem.rarity > best) best = r.bonusItem.rarity;
            if (r.bonusIsNew) newCnt++;
            flat.push({ item: r.bonusItem, isNew: r.bonusIsNew, rui: true });
          }
        });
        if (engine.data.Settings.EnableSound) audio.playOpen(best, scNow.HasHaoSet, scNow.HasRuiSet);
        if (eggCnt > 0) showToast(`🥚 一键拆盒惊喜掉落 ${eggCnt} 枚【神秘宠物蛋】！快去【🐾 宠物】孵化！`);
        flat.sort((a, b) => b.item.rarity - a.item.rarity || b.item.price - a.item.price);
        openModal(`
          <h3 style="font-size:16px;margin-bottom:6px;">🎁 一键拆盒收获清单</h3>
          <div style="font-size:12.5px;color:var(--ink-sub);margin-bottom:10px;">
            共拆开 <b>${list.length}</b> 个礼盒，收获 <b>${flat.length}</b> 件藏品${bonusCnt ? `（含睿套双倍 +${bonusCnt}）` : ''}，新收录图鉴 <b>${newCnt}</b> 件！${eggCnt ? `<br/><span style="color:#E65C00;font-weight:800;">🥚 额外掉落神秘宠物蛋 ×${eggCnt}！</span>` : ''}
          </div>
          <div style="display:flex;flex-direction:column;gap:6px;max-height:50vh;overflow-y:auto;margin-bottom:12px;">
            ${flat.slice(0, 24).map((x) => {
              const m = ENG.getMeta(x.item.rarity);
              return `<div style="display:flex;align-items:center;gap:8px;padding:6px 8px;border-radius:10px;background:${m.cardBg};border:1.5px solid ${m.border};color:${m.dark ? m.badgeText : 'var(--ink)'};">
                ${itemSpriteHtml(x.item.id, 34, false)}
                <div style="flex:1;min-width:0;">
                  <div style="font-size:12.5px;font-weight:800;">${esc(x.item.name)} ${x.isNew ? '<span style="color:#D96055;">★新</span>' : ''}${x.rui ? ' [睿双倍]' : ''}</div>
                  <div style="font-size:11px;opacity:0.8;">${m.colorName}·${m.label} · ${x.item.price} 币</div>
                </div>
              </div>`;
            }).join('')}
            ${flat.length > 24 ? `<div style="text-align:center;font-size:12px;color:var(--ink-sub);">……其余 ${flat.length - 24} 件已存入仓库</div>` : ''}
          </div>
          <button class="btn btn-leaf" style="width:100%;" id="btnCloseBulk">全部收入仓库</button>
        `);
        document.getElementById('btnCloseBulk').onclick = closeModal;
        render();
      };
      main.querySelectorAll('.box-chip').forEach((ch) => {
        ch.onclick = () => { ui.selectedBoxId = ch.dataset.boxId; render(); };
      });
    }
  }

  function updatePatrolAndStepLive() {
    const cdEl = document.getElementById('livePatrolCd');
    if (cdEl) cdEl.textContent = formatCountdown(engine.getPatrolRemainingMs());
    const stEl = document.getElementById('liveStepStat');
    if (stEl) {
      stEl.textContent = pedometer.active
        ? `计步中！本轮进度 ${engine.stepBuffer}/${ENG.STEPS_PER_ROLL} 步 · 累计 ${engine.data.MobileTotalSteps} 步`
        : `未开启 · 累计 ${engine.data.MobileTotalSteps} 步（每满20步判定掉盒）`;
    }
  }

  // ==================== Tab 2: 仓库（售卖 + 分解报销单 + 放入收藏室） ====================
  function renderWarehouse(main) {
    const raw = engine.getOwnedItems().filter((x) => {
      const it = CAT.ITEM_BY_ID[x.ItemId];
      return it && (ui.whFilter < 0 || it.rarity === ui.whFilter);
    }).sort(compareOwned);

    main.innerHTML = `
      <div class="card" style="padding:10px;">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;margin-bottom:8px;">
          <span style="font-size:13px;font-weight:800;">🎒 仓库藏品 (${raw.length})</span>
          <div style="display:flex;gap:6px;">
            <button class="btn btn-xs btn-dis" id="btnDisCom">分解白/绿</button>
            <button class="btn btn-xs btn-gold" id="btnSellDup">卖重复</button>
          </div>
        </div>
        ${renderRarityFilters(ui.whFilter, 'wh')}
      </div>
      ${raw.length === 0
        ? `<div class="card" style="text-align:center;padding:28px 12px;color:var(--ink-sub);font-size:13px;">仓库里暂无这类藏品，去拆礼盒或逛商店吧～</div>`
        : `<div class="item-grid">${raw.map((slot) => {
            const it = CAT.ITEM_BY_ID[slot.ItemId];
            const m = ENG.getMeta(it.rarity);
            const sellVal = engine.getEffectiveSellUnitPrice(it, slot.EnhanceLevel);
            const slips = ENG.getDisassembleSlips(it.rarity, slot.EnhanceLevel);
            const setLbl = ENG.getRoleSetLabelForItem(it.id);
            const stars = ENG.getStarBadge(slot.EnhanceLevel);
            const rightTag = slot.EnhanceLevel > 0 ? `${stars}+${slot.EnhanceLevel}` : `×${slot.Count}`;
            return `<div class="item-card" style="background:${m.cardBg};border-color:${m.border};color:${m.dark ? m.badgeText : 'var(--ink)'};">
              <div class="top-row">
                <span class="tag-mini" style="background:${m.badgeBg};color:${m.badgeText};">${m.label}</span>
                <span class="tag-mini" style="background:${slot.EnhanceLevel > 0 ? 'var(--gold)' : 'var(--raven)'};color:${slot.EnhanceLevel > 0 ? '#3B2D23' : '#fff'};">${rightTag}</span>
              </div>
              <div class="wh-inspect" data-id="${it.id}" data-lv="${slot.EnhanceLevel}" style="cursor:pointer;">${itemSpriteHtml(it.id, 54, false)}</div>
              <div class="item-name">${esc(it.name)}${slot.EnhanceLevel > 0 ? ` +${slot.EnhanceLevel}` : ''}</div>
              <div class="item-sub" style="color:${setLbl ? (m.dark ? '#E4BAFF' : '#743EB2') : 'inherit'};">
                ${setLbl ? `✦ ${esc(setLbl.split(' / ')[0])}` : (slot.EnhanceLevel > 0 ? `战力 ${ENG.getEnhancedValue(it, slot.EnhanceLevel)}` : esc(it.subtitle))}
              </div>
              <div class="card-btns">
                <button class="btn btn-xs btn-gold wh-sell" data-uid="${slot.Uid || ''}" data-id="${it.id}" data-lv="${slot.EnhanceLevel}">卖+${sellVal}</button>
                <button class="btn btn-xs btn-dis wh-dis" data-uid="${slot.Uid || ''}" data-id="${it.id}" data-lv="${slot.EnhanceLevel}">拆+${slips}单</button>
                <button class="btn btn-xs btn-leaf wh-put" data-uid="${slot.Uid || ''}" data-id="${it.id}">收藏</button>
              </div>
            </div>`;
          }).join('')}</div>`}
    `;

    bindRarityFilters(main, 'wh', (val) => { ui.whFilter = val; render(); });

    document.getElementById('btnDisCom').onclick = () => {
      confirmDialog('一键分解白/绿藏品', '将分解仓库中全部<b>白色/绿色非套装藏品</b>以换取锻造材料「报销单」（自动保护所有套装组件）。确定继续吗？', '确认分解', 'btn-coral', () => {
        const r = engine.disassembleByMaxRarity(1, true);
        if (r.slips > 0) {
          if (engine.data.Settings.EnableSound) audio.playCoin();
          showToast(`已分解 ${r.destroyed} 件，获得 +${r.slips} 张报销单！`);
        } else showToast('没有可分解的白/绿非套装藏品');
        render();
      });
    };

    document.getElementById('btnSellDup').onclick = () => {
      confirmDialog('卖掉多余重复藏品', '每种普通堆叠藏品保留 1 件，其余重复件全部售出换取仿真币（不含已强化珍品）。确定吗？', '全部售出', 'btn-gold', () => {
        const earned = engine.sellDuplicates();
        if (earned > 0) {
          if (engine.data.Settings.EnableSound) audio.playCoin();
          showToast(`已售出重复藏品，获得 +${earned} 仿真币！`);
        } else showToast('当前没有多余的重复藏品');
        render();
      });
    };

    main.querySelectorAll('.wh-inspect').forEach((el) => {
      el.onclick = () => {
        const it = CAT.ITEM_BY_ID[el.dataset.id];
        if (it) showItemRevealModal(it, Number(el.dataset.lv) || 0, false, false, false, null);
      };
    });

    main.querySelectorAll('.wh-sell').forEach((btn) => {
      btn.onclick = () => {
        const uidStr = btn.dataset.uid, id = btn.dataset.id, lv = Number(btn.dataset.lv) || 0;
        const it = CAT.ITEM_BY_ID[id];
        if (!it) return;
        const val = engine.getEffectiveSellUnitPrice(it, lv);
        const doSell = () => {
          const earned = uidStr ? engine.sellForgedItem(uidStr) : engine.sellNormalItem(id, 1);
          if (earned > 0) {
            if (engine.data.Settings.EnableSound) audio.playCoin();
            showToast(`售出「${it.name}」获得 +${earned} 仿真币！`);
          }
          render();
        };
        if (it.rarity >= 4 || lv > 0 || ENG.isRoleSetItem(id)) {
          const setLbl = ENG.getRoleSetLabelForItem(id);
          confirmDialog('珍品售卖确认',
            `藏品：<b>${esc(it.name)}${lv > 0 ? ` +${lv}` : ''}</b><br/>可获得：<b>${val} 仿真币</b>${setLbl ? `<br/><span style="color:#9C2C24;">⚠ 属于套装【${esc(setLbl)}】组件！</span>` : ''}`,
            '确定售出', 'btn-coral', doSell);
        } else doSell();
      };
    });

    main.querySelectorAll('.wh-dis').forEach((btn) => {
      btn.onclick = () => {
        const uidStr = btn.dataset.uid, id = btn.dataset.id, lv = Number(btn.dataset.lv) || 0;
        const it = CAT.ITEM_BY_ID[id];
        if (!it) return;
        const slips = ENG.getDisassembleSlips(it.rarity, lv);
        const doDis = () => {
          const r = uidStr ? engine.disassembleForgedItem(uidStr) : engine.disassembleNormalItem(id, 1);
          if (r.ok && engine.data.Settings.EnableSound) audio.playCoin();
          showToast(r.message);
          render();
        };
        if (it.rarity >= 4 || lv > 0 || ENG.isRoleSetItem(id)) {
          const setLbl = ENG.getRoleSetLabelForItem(id);
          confirmDialog('珍品分解确认',
            `将分解：<b>${esc(it.name)}${lv > 0 ? ` +${lv}` : ''}</b><br/>获得：<b>+${slips} 张报销单</b>${setLbl ? `<br/><span style="color:#9C2C24;">⚠ 属于套装【${esc(setLbl)}】组件！</span>` : ''}`,
            '确认分解', 'btn-coral', doDis);
        } else doDis();
      };
    });

    main.querySelectorAll('.wh-put').forEach((btn) => {
      btn.onclick = () => {
        const r = engine.moveToShowcase(btn.dataset.uid || null, btn.dataset.id);
        if (r.ok && engine.data.Settings.EnableSound) audio.playCoin();
        showToast(r.message);
        render();
      };
    });
  }

  // ==================== Tab 3: 商店 + 老虎机 ====================
  function renderShopOrSlot(main) {
    const hasTarot = engine.evaluateShowcase().HasTarotClubSet;
    const subBar = `
      <div class="subtabs">
        <button class="subtab${ui.shopSub === 'shop' ? ' active' : ''}" id="subShop">🏪 神秘商店</button>
        <button class="subtab${ui.shopSub === 'slot' ? ' active' : ''}" id="subSlot">${hasTarot ? '🔮 命运占卜' : '🎰 幸运老虎机'}</button>
      </div>`;
    if (ui.shopSub === 'shop') renderShopBody(main, subBar);
    else renderSlotBody(main, subBar);
    document.getElementById('subShop').onclick = () => { ui.shopSub = 'shop'; render(); };
    document.getElementById('subSlot').onclick = () => { ui.shopSub = 'slot'; render(); };
  }

  function renderShopBody(main, subBar) {
    const d = engine.data;
    const codexSet = {};
    d.Codex.forEach((c) => { codexSet[c.ItemId] = true; });
    const prog = d.BoxesOpenedSinceShopRefresh % ENG.SHOP_REFRESH_EVERY_BOXES;
    const refUsed = d.ManualShopRefreshCount || 0;
    const refCap = refUsed >= ENG.MAX_MANUAL_SHOP_REFRESHES;
    const nextCost = engine.getNextManualShopRefreshCost();

    main.innerHTML = `${subBar}
      <div class="card">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:8px;">
          <div>
            <div style="font-size:13.5px;font-weight:800;">渡鸦神秘货架</div>
            <div style="font-size:11px;color:var(--ink-sub);">每使用 ${ENG.SHOP_REFRESH_EVERY_BOXES} 盒(含占卜)自动刷新 (${prog}/${ENG.SHOP_REFRESH_EVERY_BOXES}) · 手动 ${refUsed}/${ENG.MAX_MANUAL_SHOP_REFRESHES}</div>
          </div>
          <button class="btn btn-sm ${refCap ? 'btn-muted' : 'btn-gold'}" id="btnShopRef" ${refCap ? 'disabled' : ''}>${refCap ? '已上限(10/10)' : `刷新 (${nextCost}币)`}</button>
        </div>
        <div class="item-grid">
          ${d.ShopOffers.map((off, idx) => {
            const it = CAT.ITEM_BY_ID[off.ItemId];
            if (!it) return '';
            const m = ENG.getMeta(it.rarity);
            const price = ENG.getShopBuyPrice(it);
            const uncol = !codexSet[it.id] && !off.Purchased;
            return `<div class="item-card" style="background:${off.Purchased ? 'var(--sub)' : m.cardBg};border-color:${off.Purchased ? 'var(--border)' : m.border};color:${m.dark && !off.Purchased ? m.badgeText : 'var(--ink)'};">
              <div class="top-row">
                <span class="tag-mini" style="background:${m.badgeBg};color:${m.badgeText};">${m.label}</span>
                ${uncol ? `<span class="tag-mini" style="background:var(--coral);color:#fff;">★未收录</span>` : ''}
              </div>
              ${itemSpriteHtml(it.id, 52, false)}
              <div class="item-name">${esc(it.name)}</div>
              <div class="item-sub">${esc(it.subtitle)}</div>
              <button class="btn btn-xs ${off.Purchased ? 'btn-muted' : (d.Coins >= price ? 'btn-leaf' : 'btn-muted')} shop-buy" style="width:100%;margin-top:8px;" data-idx="${idx}" ${off.Purchased ? 'disabled' : ''}>
                ${off.Purchased ? '已购入' : `购买 · ${price} 币`}
              </button>
            </div>`;
          }).join('')}
          ${(() => {
            const spType = engine.getEffectiveShopSpecialType();
            const bought = !!d.ShopDragonScalePurchased;
            if (spType === 0) {
              return `<div class="item-card" style="background:var(--sub);border-color:var(--border);justify-content:center;">
                <div class="top-row"><span class="tag-mini" style="background:#E0DAD0;color:var(--ink-sub);">特殊道具</span></div>
                <div style="font-size:15px;font-weight:900;color:var(--ink-sub);margin:14px 0 4px;">空空如也</div>
                <div class="item-sub">刷新几率出龙鳞/怀表/蜡烛</div>
                <button class="btn btn-xs btn-muted" style="width:100%;margin-top:10px;" disabled>空空如也</button>
              </div>`;
            }
            const isW = spType === 2;
            const isC = spType === 3;
            const cost = isC ? ENG.LUCKY_CANDLE_PRICE : (isW ? ENG.REGRET_WATCH_PRICE : ENG.DRAGON_SCALE_PRICE);
            const owned = isC ? (d.LuckyCandleCount || 0) : (isW ? (d.RegretWatchCount || 0) : (d.DragonScaleCount || 0));
            const avail = !bought;
            return `<div class="item-card" style="background:${avail ? (isC ? '#FFF6E0' : (isW ? '#ECE8FA' : '#E8F8F2')) : 'var(--sub)'};border-color:${avail ? (isC ? '#E49824' : (isW ? '#7C54C6' : '#38947C')) : 'var(--border)'};">
              <div class="top-row">
                <span class="tag-mini" style="background:${isC ? '#FEE8B2' : (isW ? '#DDD2F8' : '#CCEFE2')};color:${isC ? '#9C540C' : (isW ? '#5834A2' : '#1E6654')};">${isC ? '合成必成' : (isW ? '时光撤回' : '锻造保护')}</span>
                <span style="font-size:10.5px;font-weight:800;color:var(--ink-sub);">持有 ${owned}</span>
              </div>
              ${uiSpriteHtml(isC ? 11 : (isW ? 6 : 4), 52)}
              <div class="item-name">${isC ? '🕯 幸运蜡烛' : (isW ? '悔恨的怀表' : '开裂的龙鳞')}</div>
              <div class="item-sub">${isC ? '下次强化合成100%成功' : (isW ? '撤回上次失败锻造/合成' : '锻造失败防碎保底')}</div>
              <button class="btn btn-xs ${avail && d.Coins >= cost ? 'btn-leaf' : 'btn-muted'}" style="width:100%;margin-top:8px;" id="btnBuyScale" ${bought ? 'disabled' : ''}>
                ${bought ? '已购入' : `购买 · ${cost.toLocaleString()} 币`}
              </button>
            </div>`;
          })()}
        </div>
      </div>`;

    document.getElementById('btnShopRef').onclick = () => {
      const r = engine.manualRefreshShop();
      if (r.ok && engine.data.Settings.EnableSound) audio.playDrop(2, false, false, false);
      showToast(r.message);
      render();
    };
    main.querySelectorAll('.shop-buy').forEach((btn) => {
      btn.onclick = () => {
        const r = engine.buyShopOffer(Number(btn.dataset.idx));
        if (r.ok && engine.data.Settings.EnableSound) audio.playCoin();
        showToast(r.message);
        render();
      };
    });
    const bs = document.getElementById('btnBuyScale');
    if (bs) bs.onclick = () => {
      const r = engine.buyDragonScale();
      if (r.ok && engine.data.Settings.EnableSound) audio.playCoin();
      showToast(r.message);
      render();
    };
  }

  function renderSlotBody(main, subBar) {
    const d = engine.data;
    const sc = engine.evaluateShowcase();
    const boxes = d.PendingBoxes.slice().sort((a, b) => a.RarityValue - b.RarityValue);
    const sel = boxes.find((b) => b.Id === ui.slotBoxId) || boxes[0] || null;
    ui.slotBoxId = sel ? sel.Id : null;

    const countsByR = [0, 0, 0, 0, 0, 0, 0, 0];
    boxes.forEach((b) => { countsByR[b.RarityValue | 0]++; });
    const batchCnt = countsByR[ui.slotBatchRarity] || 0;
    const batchMeta = ENG.getMeta(ui.slotBatchRarity);

    const redTargetDef = d.SlotTargetRedItemId ? CAT.ITEM_BY_ID[d.SlotTargetRedItemId] : null;
    const pinkTargetDef = d.SlotTargetPinkItemId ? CAT.ITEM_BY_ID[d.SlotTargetPinkItemId] : null;
    const wishDef = (sc.HasTarotClubSet && d.SlotWishItemId) ? CAT.ITEM_BY_ID[d.SlotWishItemId] : null;

    main.innerHTML = `${subBar}
      <div class="card"${sc.HasTarotClubSet ? ' style="background:linear-gradient(180deg,#1B1430,#110D20);border-color:#D87AFF;color:#F4EEFF;"' : ''}>
        <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;">
          <div style="font-size:14.5px;font-weight:900;${sc.HasTarotClubSet ? 'color:#FFE48A;' : ''}">${sc.HasTarotClubSet ? '🔮 命运占卜 · 塔罗会 5.0×' : '🎰 渡鸦幸运老虎机'}</div>
          ${sc.HasTarotClubSet ? `<button class="btn btn-xs" id="btnPickWish" style="background:#38265E;color:#FFE48A;border-color:#E4B64A;">${wishDef ? `✨ 许愿:${esc(wishDef.name)}` : '✨ 许愿指定物品'}</button>` : ''}
        </div>
        <div style="font-size:11px;color:${sc.HasTarotClubSet ? '#C8BFE0' : 'var(--ink-sub)'};margin-top:4px;">
          ${sc.HasTarotClubSet
            ? '投入与愿望同品质礼盒有 <b style="color:#FFE286;">50% 概率直接获得</b>！每次占卜同步计入 30 盒商店自动刷新。'
            : '每抽 1 次同步计入 30 盒商店自动刷新；集齐 78 张塔罗牌激活【塔罗会】可蜕变为「🔮 命运占卜」！'}
        </div>
          ${sc.HasLaoBing1 ? `<span class="tag-mini" style="background:#E4F5FF;color:#1A629C;">★老冰1.0保底不空</span>` : ''}
        </div>
        <div style="font-size:11.5px;color:var(--ink-sub);margin-top:3px;">金色及以上礼盒保底出紫 · 99抽必出神话 · 199抽必出限定</div>
        <div class="slot-reels">
          ${ui.slotReels.map((id) => {
            const it = CAT.ITEM_BY_ID[id] || CAT.ITEMS[0];
            return `<div class="slot-reel">${itemSpriteHtml(it.id, 52, false)}<div class="item-name" style="margin-top:6px;">${esc(it.name)}</div></div>`;
          }).join('')}
        </div>
        <div style="text-align:center;font-size:12.5px;font-weight:800;color:var(--raven);margin-bottom:10px;">${esc(ui.slotLastMsg)}</div>
        <div style="margin-bottom:8px;">
          <div style="display:flex;justify-content:space-between;font-size:11px;font-weight:800;"><span>红色神话保底</span><span>${d.SlotPityRed}/${ENG.SLOT_PITY_RED}</span></div>
          <div class="progress-bar"><div class="progress-fill" style="width:${Math.min(100, d.SlotPityRed * 100 / ENG.SLOT_PITY_RED)}%;background:#D84A48;"></div></div>
        </div>
        <div style="margin-bottom:10px;">
          <div style="display:flex;justify-content:space-between;font-size:11px;font-weight:800;"><span>粉色限定保底</span><span>${d.SlotPityPink}/${ENG.SLOT_PITY_PINK}</span></div>
          <div class="progress-bar"><div class="progress-fill" style="width:${Math.min(100, d.SlotPityPink * 100 / ENG.SLOT_PITY_PINK)}%;background:#E460A0;"></div></div>
        </div>
        <div style="padding:8px;border-radius:12px;background:${sc.HasPengSet ? '#FFF4EE' : 'var(--sub)'};border:1.5px solid ${sc.HasPengSet ? '#EE6C30' : 'var(--border)'};margin-bottom:10px;">
          <div style="font-size:11.5px;font-weight:800;color:${sc.HasPengSet ? '#B84210' : 'var(--ink-sub)'};margin-bottom:6px;">
            ${sc.HasPengSet ? '🎯 朋套保底定轨（确认锁定后触发保底前不可更改）' : '🔒 激活【传奇NPC·朋套】即可解锁红/粉保底定轨必出'}
          </div>
          ${sc.HasPengSet ? `<div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;">
            <button class="btn btn-xs ${redTargetDef ? 'btn-muted' : 'btn-dis'}" id="btnPickRedTarget" ${redTargetDef ? 'disabled' : ''}>
              ${redTargetDef ? `🔒红:${esc(redTargetDef.name)}` : '🎯选红保底定轨'}
            </button>
            <button class="btn btn-xs ${pinkTargetDef ? 'btn-muted' : 'btn-gold'}" id="btnPickPinkTarget" ${pinkTargetDef ? 'disabled' : ''}>
              ${pinkTargetDef ? `🔒粉:${esc(pinkTargetDef.name)}` : '🎯选粉保底定轨'}
            </button>
          </div>` : ''}
        </div>
        <button class="btn ${sel && !ui.slotSpinning ? 'btn-coral' : 'btn-muted'}" style="width:100%;" id="btnSpinSlot" ${!sel || ui.slotSpinning ? 'disabled' : ''}>
          ${!sel ? '暂无未开封礼盒可投入' : (ui.slotSpinning ? '滚轮飞速旋转中...' : `投入 ${ENG.getMeta(sel.RarityValue).colorName}·${ENG.getMeta(sel.RarityValue).label}盒 单抽！`)}
        </button>
      </div>
      <div class="card" style="padding:10px;">
        <div style="font-size:12.5px;font-weight:800;margin-bottom:6px;">⚡ 按品质一键抽取（选择品质 → 全部抽完）</div>
        <div class="filter-row" style="margin-bottom:8px;">
          ${CAT.RARITIES.map((r) => `<button class="filter-pill${ui.slotBatchRarity === r.tier ? ' active' : ''}" data-sbatch="${r.tier}">${r.colorName[0]}(${countsByR[r.tier]})</button>`).join('')}
        </div>
        <button class="btn btn-sm ${batchCnt > 0 && !ui.slotSpinning ? 'btn-leaf' : 'btn-muted'}" style="width:100%;margin-bottom:10px;" id="btnSpinBatch" ${batchCnt <= 0 || ui.slotSpinning ? 'disabled' : ''}>
          ${batchCnt > 0 ? `一键抽取全部【${batchMeta.colorName}·${batchMeta.label}】礼盒 (${batchCnt}个)` : `暂无${batchMeta.colorName}礼盒可抽`}
        </button>
        <div style="font-size:12px;font-weight:800;margin-bottom:6px;">或单选 1 个礼盒投入（共 ${boxes.length} 个 · 累计已抽 ${d.SlotTotalSpins} 次）</div>
        ${boxes.length === 0 ? `<div style="font-size:12px;color:var(--ink-sub);text-align:center;padding:12px;">暂无礼盒，让渡鸦出去巡逻一会儿吧～</div>`
          : `<div class="box-queue">${boxes.slice(0, 24).map((b) => {
              const bm = ENG.getMeta(b.RarityValue);
              return `<div class="box-chip${sel && b.Id === sel.Id ? ' selected' : ''}" data-sbox="${b.Id}" style="background:${bm.cardBg};border-color:${sel && b.Id === sel.Id ? 'var(--wood)' : bm.border};color:${bm.dark ? bm.badgeText : 'var(--ink)'};">
                <div style="font-size:18px;">🎁</div><div>${bm.colorName}·${bm.label}</div>
              </div>`;
            }).join('')}</div>`}
      </div>`;

    main.querySelectorAll('[data-sbatch]').forEach((el) => {
      el.onclick = () => { ui.slotBatchRarity = Number(el.dataset.sbatch); render(); };
    });
    const batchBtn = document.getElementById('btnSpinBatch');
    if (batchBtn && batchCnt > 0 && !ui.slotSpinning) {
      batchBtn.onclick = () => {
        confirmDialog('老虎机一键抽取确认',
          `确定一键投入全部 <b>${batchCnt} 个【${batchMeta.colorName}·${batchMeta.label}礼盒】</b> 抽取吗？<br/>双保底进度、朋套定轨与老冰套1.0保底均完整生效！`,
          '立即全抽', 'btn-leaf', () => {
            const list = engine.spinAllBoxesOfRarity(ui.slotBatchRarity);
            if (!list.length) return;
            let hitCnt = 0, missCnt = 0, redP = 0, pinkP = 0, pengT = 0, newC = 0, bestR = 0;
            const hits = [];
            list.forEach((r) => {
              if (r.isMiss || !r.item) { missCnt++; return; }
              hitCnt++;
              if (r.item.rarity > bestR) bestR = r.item.rarity;
              if (r.redPity) redP++;
              if (r.pinkPity) pinkP++;
              if (r.pengTarget) pengT++;
              if (r.isNew) newC++;
              hits.push(r);
            });
            if (engine.data.Settings.EnableSound) audio.playOpen(hitCnt > 0 ? bestR : 0, false, false);
            hits.sort((a, b) => b.item.rarity - a.item.rarity || b.item.price - a.item.price);
            openModal(`
              <h3 style="font-size:16px;margin-bottom:6px;">🎰 一键抽取收获清单</h3>
              <div style="font-size:12.5px;color:var(--ink-sub);margin-bottom:8px;">
                共投入 <b>${list.length}</b> 个${batchMeta.colorName}盒：命中 <b>${hitCnt}</b> 件 · 未中 ${missCnt} 次 · 新图鉴 <b>${newC}</b> 件
                ${(redP || pinkP || pengT) ? `<br/><b style="color:#C8322C;">★ 保底触发：红 ${redP} / 粉 ${pinkP}${pengT ? `（含朋套定轨必出 ${pengT} 次！）` : ''}</b>` : ''}
              </div>
              <div style="display:flex;flex-direction:column;gap:6px;max-height:48vh;overflow-y:auto;margin-bottom:12px;">
                ${hits.slice(0, 24).map((x) => {
                  const m = ENG.getMeta(x.item.rarity);
                  return `<div style="display:flex;align-items:center;gap:8px;padding:6px 8px;border-radius:10px;background:${m.cardBg};border:1.5px solid ${m.border};color:${m.dark ? m.badgeText : 'var(--ink)'};">
                    ${itemSpriteHtml(x.item.id, 34, false)}
                    <div style="flex:1;min-width:0;">
                      <div style="font-size:12.5px;font-weight:800;">${esc(x.item.name)}${x.pengTarget ? ' [朋套定轨]' : (x.isNew ? ' ★新' : '')}</div>
                      <div style="font-size:11px;opacity:0.8;">${m.colorName}·${m.label} · ${x.item.price} 币</div>
                    </div>
                  </div>`;
                }).join('')}
                ${hits.length === 0 ? `<div style="text-align:center;font-size:12.5px;color:var(--ink-sub);padding:16px;">下次好远哦 ～ 已全部累计保底进度！</div>` : ''}
                ${hits.length > 24 ? `<div style="text-align:center;font-size:12px;color:var(--ink-sub);">……其余 ${hits.length - 24} 件已存入仓库</div>` : ''}
              </div>
              <button class="btn btn-leaf" style="width:100%;" id="btnCloseBatchSlot">全部收入仓库</button>
            `);
            document.getElementById('btnCloseBatchSlot').onclick = closeModal;
            render();
          });
      };
    }

    const btnPickWish = document.getElementById('btnPickWish');
    if (btnPickWish) btnPickWish.onclick = () => showWishPickerModal();
    const pRed = document.getElementById('btnPickRedTarget');
    if (pRed) pRed.onclick = () => openSlotTargetPickerModal(5);
    const pPink = document.getElementById('btnPickPinkTarget');
    if (pPink) pPink.onclick = () => openSlotTargetPickerModal(6);

    main.querySelectorAll('[data-sbox]').forEach((el) => {
      el.onclick = () => { ui.slotBoxId = el.dataset.sbox; render(); };
    });
    const spinBtn = document.getElementById('btnSpinSlot');
    if (spinBtn && sel && !ui.slotSpinning) {
      spinBtn.onclick = () => {
        const res = engine.spinSlotMachine(sel.Id);
        if (!res.ok) { showToast(res.message); return; }
        ui.slotSpinning = true;
        ui.slotLastMsg = '滚轮飞速旋转中，好运降临…';
        let ticks = 0;
        const timer = setInterval(() => {
          ticks++;
          ui.slotReels = [0, 1, 2].map(() => CAT.ITEMS[Math.floor(Math.random() * (CAT.ITEMS.length - 7))].id);
          if (ticks >= 8) {
            clearInterval(timer);
            ui.slotSpinning = false;
            ui.slotReels = res.isMiss ? ['w_05', 'w_08', 'w_15'] : [res.item.id, res.item.id, res.item.id];
            ui.slotLastMsg = res.message;
            if (engine.data.Settings.EnableSound) audio.playOpen(res.isMiss ? 0 : res.item.rarity, false, false);
            showToast(res.message);
          }
          if (ui.tab === 'shop' && ui.shopSub === 'slot') render();
        }, 70);
      };
    }
  }

  function showWishPickerModal() {
    const pool = CAT.ITEMS.filter((it) => !it.excludeDrops).sort((a, b) => (b.rarity - a.rarity) || (b.price - a.price));
    openModal(`
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
        <h3 style="font-size:15.5px;color:#FFE48A;">✨ 命运占卜 · 许愿指定物品</h3>
        <button class="btn btn-xs" id="btnWishClose" style="background:#2A2240;color:#FFE48A;border-color:#D8A438;">关闭</button>
      </div>
      <div style="font-size:11.5px;color:#C8BFE0;margin-bottom:8px;">投入与愿望物品相同品质的礼盒占卜，有 <b>50% 概率直接获得</b>！随时可更改或取消。</div>
      ${engine.data.SlotWishItemId ? `<button class="btn btn-xs btn-muted" id="btnWishClear" style="width:100%;margin-bottom:8px;">取消当前许愿</button>` : ''}
      <div class="item-grid" style="max-height:54vh;overflow-y:auto;">
        ${pool.map((it) => {
          const m = ENG.getMeta(it.rarity);
          const isCur = it.id === engine.data.SlotWishItemId;
          return `<div class="item-card pick-wish-item" data-id="${it.id}" style="cursor:pointer;background:${m.cardBg};border-color:${isCur ? '#FFE48A' : m.border};color:${m.dark ? m.badgeText : 'var(--ink)'};${isCur ? 'box-shadow:0 0 12px #FFE48A;' : ''}">
            <div class="top-row"><span class="tag-mini" style="background:${m.badgeBg};color:${m.badgeText};">${m.label}</span><span style="font-size:10px;font-weight:800;">${it.price}币</span></div>
            ${itemSpriteHtml(it.id, 44, false)}
            <div class="item-name">${esc(it.name)}</div>
          </div>`;
        }).join('')}
      </div>
    `, 'ach-hall');
    document.getElementById('btnWishClose').onclick = closeModal;
    const clr = document.getElementById('btnWishClear');
    if (clr) clr.onclick = () => { const r = engine.setSlotWishItem(''); showToast(r.message); closeModal(); render(); };
    document.querySelectorAll('.pick-wish-item').forEach((el) => {
      el.onclick = () => {
        const r = engine.setSlotWishItem(el.dataset.id);
        showToast(r.message);
        closeModal();
        render();
      };
    });
  }

  function openSlotTargetPickerModal(tier) {
    const m = ENG.getMeta(tier);
    const pool = (CAT.ITEMS_BY_RARITY[tier] || []).filter((it) => !it.excludeDrops);
    openModal(`
      <h3 style="font-size:16px;margin-bottom:4px;">🎯 锁定本轮${m.colorName}保底定轨</h3>
      <div style="font-size:12px;color:#B82626;font-weight:800;margin-bottom:10px;">⚠ 注意：确认锁定后，在触发本次${m.colorName}保底前将无法更改！</div>
      <div style="display:flex;flex-direction:column;gap:6px;max-height:52vh;overflow-y:auto;margin-bottom:12px;">
        ${pool.map((it) => `
          <div class="pick-target-row" data-tid="${it.id}" style="display:flex;align-items:center;gap:8px;padding:7px 9px;border-radius:11px;cursor:pointer;background:${m.cardBg};border:1.5px solid ${m.border};">
            ${itemSpriteHtml(it.id, 36, false)}
            <div style="flex:1;min-width:0;">
              <div style="font-size:12.5px;font-weight:800;">${esc(it.name)}</div>
              <div style="font-size:11px;color:var(--ink-sub);">${it.price} 币 ${ENG.getRoleSetLabelForItem(it.id) ? '· ' + esc(ENG.getRoleSetLabelForItem(it.id)) : ''}</div>
            </div>
            <span class="btn btn-xs btn-coral">选择</span>
          </div>`).join('')}
      </div>
      <button class="btn btn-muted" style="width:100%;" id="btnCancelTargetPick">先不选</button>
    `);
    document.getElementById('btnCancelTargetPick').onclick = closeModal;
    document.querySelectorAll('.pick-target-row').forEach((row) => {
      row.onclick = () => {
        const it = CAT.ITEM_BY_ID[row.dataset.tid];
        if (!it) return;
        confirmDialog('定轨最终确认',
          `确定将本轮 <b>${m.colorName}保底定轨</b> 锁定为 <b>「${esc(it.name)}」</b> 吗？<br/><br/><span style="color:#C8322C;">确认选择后，在触发本次保底前无法更改！</span>`,
          '确认锁定', 'btn-coral', () => {
            const r = engine.lockSlotPityTarget(tier, it.id);
            showToast(r.message);
            render();
          });
      };
    });
  }

  // ==================== Tab 4: 锻造（报销单 + 原地强化）+ 合成台 ====================
  function renderForgeOrSynth(main) {
    const subBar = `
      <div class="subtabs">
        <button class="subtab${ui.forgeSub === 'forge' ? ' active' : ''}" id="subForge">🔨 渡鸦锻造炉</button>
        <button class="subtab${ui.forgeSub === 'synth' ? ' active' : ''}" id="subSynth">✨ 三合一合成</button>
      </div>`;
    if (ui.forgeSub === 'forge') renderForgeBody(main, subBar);
    else renderSynthBody(main, subBar);
    document.getElementById('subForge').onclick = () => { ui.forgeSub = 'forge'; render(); };
    document.getElementById('subSynth').onclick = () => { ui.forgeSub = 'synth'; render(); };
  }

  function renderForgeBody(main, subBar) {
    const d = engine.data;
    const sc = engine.evaluateShowcase();
    const list = engine.getAllForgeableItems().sort((a, b) => (a.IsShowcaseEntry !== b.IsShowcaseEntry ? (a.IsShowcaseEntry ? -1 : 1) : compareOwned(a, b)));
    let target = list.find((x) => ui.forgeUid && x.Uid === ui.forgeUid && x.IsShowcaseEntry === ui.forgeIsShowcase)
      || list.find((x) => !ui.forgeUid && !x.Uid && x.ItemId === ui.forgeItemId)
      || list[0] || null;
    if (target) {
      ui.forgeUid = target.Uid;
      ui.forgeItemId = target.ItemId;
      ui.forgeIsShowcase = target.IsShowcaseEntry;
    }

    const canUndoForge = !!(d.LastFailure && d.LastFailure.Kind === 'Forge');
    const forgeUndoHtml = canUndoForge ? `
      <div class="card" style="background:linear-gradient(135deg,#F2ECFF,#E4DCFF);border:1.8px solid #7C5CE0;padding:10px 12px;">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;">
          <div style="font-size:12px;font-weight:800;color:#462C96;flex:1;min-width:160px;">
            ⏳ ${esc(d.LastFailure.Summary || '上次锻造碎裂可撤回')}（怀表：${d.RegretWatchCount || 0} 块）
          </div>
          <button class="btn btn-xs" id="btnForgeUndoWatch" style="background:#6C4AD6;color:#fff;border-color:#5334B5;">⏳ 怀表撤回</button>
        </div>
      </div>` : '';

    let stageHtml = `<div class="card" style="text-align:center;color:var(--ink-sub);padding:20px;">暂无可锻造物品，先拆礼盒收集吧～</div>`;
    if (target) {
      const def = CAT.ITEM_BY_ID[target.ItemId];
      const m = ENG.getMeta(def.rarity);
      const curLv = target.EnhanceLevel || 0;
      const nextLv = curLv + 1;
      const slipCost = ENG.getForgeSlipCost(def.rarity, curLv);
      const enough = d.ReimbursementSlipCount >= slipCost;
      const chance = engine.getEffectiveForgeChance(curLv, target.BogeSuccessStacks || 0);
      const chenFree = sc.HasChenSet && !target.ChenFreeShieldUsed;
      const scaleRem = Math.max(0, ENG.MAX_DRAGON_SCALES_PER_ITEM - (target.DragonScaleShieldsUsed || 0));
      const willAscend = nextLv >= 8 && def.rarity < 7;

      stageHtml = `
        <div class="card">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;flex-wrap:wrap;margin-bottom:8px;">
            <span class="res-pill slip" style="font-size:11px;">${uiSpriteHtml(5, 15)} 报销单：${d.ReimbursementSlipCount}</span>
            <span class="res-pill" style="font-size:11px;background:#E8F8F2;border-color:#38947C;color:#1E6654;">${uiSpriteHtml(4, 15)} 龙鳞：${d.DragonScaleCount}</span>
            <span class="res-pill" style="font-size:11px;background:#EFE8FF;border-color:#7C5CE0;color:#462C96;">${uiSpriteHtml(6, 15)} 怀表：${d.RegretWatchCount || 0}</span>
          </div>
          <div style="display:flex;gap:12px;align-items:center;padding:10px;border-radius:14px;background:${m.cardBg};border:2px solid ${target.IsShowcaseEntry ? '#945CD4' : m.border};color:${m.dark ? m.badgeText : 'var(--ink)'};">
            ${itemSpriteHtml(def.id, 64, false)}
            <div style="flex:1;min-width:0;">
              <div style="font-size:14px;font-weight:800;">
                ${target.IsShowcaseEntry ? '<span class="tag-mini" style="background:#8456CC;color:#fff;margin-right:4px;">展柜</span>' : ''}${esc(def.name)} +${curLv} ${ENG.getStarBadge(curLv)}
              </div>
              <div style="font-size:12px;margin-top:3px;">
                ${willAscend ? `★ +8 飞升为【${ENG.getMeta(def.rarity + 1).label}】随机品！` : `收藏室战力估值：${ENG.getEnhancedValue(def, curLv)} → <b>${ENG.getEnhancedValue(def, nextLv)}</b>`}
              </div>
              <div style="font-size:12.5px;font-weight:800;margin-top:3px;color:${chance >= 50 ? 'var(--leaf-dark)' : 'var(--coral)'};">
                成功率：${chance.toFixed(1)}% · 消耗报销单 ×${slipCost} 张
              </div>
              ${target.RegretWatchUsed ? `<div style="font-size:11px;color:#8B4C9E;font-weight:800;margin-top:2px;">⏳ 本件已使用过悔恨的怀表（不可再撤回）</div>` : ''}
            </div>
          </div>
          <div style="margin-top:8px;padding:8px 10px;border-radius:11px;font-size:12px;font-weight:700;cursor:pointer;background:${chenFree ? '#F2EAFE' : (ui.forgeUseScale && d.DragonScaleCount > 0 && scaleRem > 0 ? '#E8F8F2' : '#FEECEB')};border:1.5px solid ${chenFree ? '#846CE0' : (ui.forgeUseScale && d.DragonScaleCount > 0 && scaleRem > 0 ? '#38947C' : 'var(--coral)')};" id="btnToggleScale">
            ${chenFree ? `★ 宸套免费防碎保护生效中（不扣龙鳞 · 龙鳞余 ${scaleRem}/3）`
              : (scaleRem <= 0 ? '⚠ 本件龙鳞保护次数已用尽 (3/3)，失败将直接碎裂！'
                : (d.DragonScaleCount > 0 ? (ui.forgeUseScale ? `☑ 已启用「开裂的龙鳞」防碎保护（本件余 ${scaleRem}/3）` : `☐ 点击启用龙鳞保护（不勾选失败将碎裂！）`)
                  : `⚠ 暂无龙鳞（商店300币），本次无保护失败将碎裂！`))}
          </div>
          ${ui.forgeBanner ? `<div style="margin-top:7px;font-size:12px;font-weight:800;color:var(--raven);">${esc(ui.forgeBanner)}</div>` : ''}
          <button class="btn ${enough ? 'btn-coral' : 'btn-muted'}" style="width:100%;margin-top:10px;" id="btnExecForge">
            ${target.IsShowcaseEntry ? `原地强化 (+${curLv}→+${nextLv} · 耗${slipCost}单)` : `立即锻造 (+${curLv}→+${nextLv} · 耗${slipCost}单)`}
          </button>
        </div>`;
    }

    main.innerHTML = `${subBar}${forgeUndoHtml}${stageHtml}
      <div class="item-grid">
        ${list.map((ov) => {
          const it = CAT.ITEM_BY_ID[ov.ItemId];
          const m = ENG.getMeta(it.rarity);
          const isSel = target && target.ItemId === ov.ItemId && (target.Uid || '') === (ov.Uid || '') && target.IsShowcaseEntry === ov.IsShowcaseEntry;
          return `<div class="item-card forge-pick" data-uid="${ov.Uid || ''}" data-id="${it.id}" data-sc="${ov.IsShowcaseEntry ? '1' : '0'}" style="cursor:pointer;background:${m.cardBg};border-color:${isSel ? 'var(--coral)' : (ov.IsShowcaseEntry ? '#945CD4' : m.border)};color:${m.dark ? m.badgeText : 'var(--ink)'};">
            <div class="top-row">
              <span class="tag-mini" style="background:${ov.IsShowcaseEntry ? '#8456CC' : m.badgeBg};color:${ov.IsShowcaseEntry ? '#fff' : m.badgeText};">${ov.IsShowcaseEntry ? '展柜' : m.label}</span>
              <span class="tag-mini" style="background:${ov.EnhanceLevel > 0 ? 'var(--gold)' : 'var(--raven)'};color:${ov.EnhanceLevel > 0 ? '#3B2D23' : '#fff'};">${ov.EnhanceLevel > 0 ? `+${ov.EnhanceLevel}` : (ov.IsShowcaseEntry ? '+0' : `×${ov.Count}`)}</span>
            </div>
            ${itemSpriteHtml(it.id, 46, false)}
            <div class="item-name">${esc(it.name)}</div>
            <div class="item-sub">耗${ENG.getForgeSlipCost(it.rarity, ov.EnhanceLevel)}单 · 战力${ENG.getEnhancedValue(it, ov.EnhanceLevel)}</div>
          </div>`;
        }).join('')}
      </div>`;

    const fUndo = document.getElementById('btnForgeUndoWatch');
    if (fUndo) fUndo.onclick = confirmRegretWatchUndo;

    const tg = document.getElementById('btnToggleScale');
    if (tg) tg.onclick = () => { ui.forgeUseScale = !ui.forgeUseScale; render(); };

    const ex = document.getElementById('btnExecForge');
    if (ex && target) {
      ex.onclick = () => {
        if (target.IsShowcaseEntry) {
          confirmShowcaseInPlaceForge(target.Uid, () => render());
        } else {
          runForgeAndNotify(target.Uid, target.ItemId, false);
        }
      };
    }

    main.querySelectorAll('.forge-pick').forEach((el) => {
      el.onclick = () => {
        ui.forgeUid = el.dataset.uid || null;
        ui.forgeItemId = el.dataset.id;
        ui.forgeIsShowcase = el.dataset.sc === '1';
        ui.forgeBanner = '';
        render();
      };
    });
  }

  function runForgeAndNotify(uidStr, itemId, isShowcase) {
    const res = engine.forgeItem(uidStr, itemId, isShowcase, ui.forgeUseScale);
    if (!res.executed) { showToast(res.message); return; }
    ui.forgeBanner = res.message;
    if (res.destroyed || res.ascended) {
      ui.forgeUid = null; ui.forgeIsShowcase = false;
      ui.forgeItemId = res.ascendedItem ? res.ascendedItem.id : null;
    } else if (res.resultUid) {
      ui.forgeUid = res.resultUid; ui.forgeIsShowcase = isShowcase;
    }
    if (engine.data.Settings.EnableSound) {
      if (res.ascended && res.ascendedItem) audio.playOpen(res.ascendedItem.rarity, false, false);
      else audio.playForge(res.succeeded, res.shielded);
    }
    showToast(res.message);
    if (res.ascended && res.ascendedItem) {
      showItemRevealModal(res.ascendedItem, 0, true, res.isNew, true, null);
    }
    render();
  }

  // 收藏室/套装原地强化防误点确认弹窗
  function confirmShowcaseInPlaceForge(entryUid, onDone) {
    const sc = engine.evaluateShowcase();
    const ev = sc.Items.find((x) => x.Entry.Uid === entryUid);
    if (!ev) { showToast('收藏室中未找到该藏品'); return; }
    const curLv = ev.Entry.EnhanceLevel || 0;
    const slipCost = ENG.getForgeSlipCost(ev.Def.rarity, curLv);
    if (engine.data.ReimbursementSlipCount < slipCost) {
      showToast(`报销单不足！需要 ${slipCost} 张（当前 ${engine.data.ReimbursementSlipCount} 张），请去仓库分解获取。`);
      return;
    }
    const chance = engine.getEffectiveForgeChance(curLv, ev.Entry.BogeSuccessStacks || 0);
    const chenFree = sc.HasChenSet && !ev.Entry.ChenFreeShieldUsed;
    const scaleRem = Math.max(0, ENG.MAX_DRAGON_SCALES_PER_ITEM - (ev.Entry.DragonScaleShieldsUsed || 0));
    const useScale = !chenFree && ui.forgeUseScale && engine.data.DragonScaleCount > 0 && scaleRem > 0;
    const shieldTxt = chenFree ? '★ 宸套免费保护生效（不碎、不扣龙鳞）'
      : (useScale ? `已启用「开裂的龙鳞」保底（本件余 ${scaleRem}/3 次）` : '<span style="color:#C8322C;">⚠ 当前无防碎保护，失败将直接碎裂丢失！</span>');
    const setLbl = ENG.getRoleSetLabelForItem(ev.Def.id);
    const body = `
      该物品正陈列在 <b>【${ev.IsSetItem ? '套装展位' : '自由收藏室'}】</b> 中（尚未取出）：<br/><br/>
      · 藏品：<b>${esc(ev.Def.name)} (+${curLv})</b><br/>
      · 目标：<b>+${curLv} → +${curLv + 1}</b>（成功率 <b>${chance.toFixed(1)}%</b>）<br/>
      · 消耗：<b>报销单 ×${slipCost} 张</b>（当前 ${engine.data.ReimbursementSlipCount} 张）<br/>
      · 保护：${shieldTxt}
      ${setLbl ? `<br/><br/><span style="color:#9C2C24;">⚠ 防误点提醒：该物品属于【${esc(setLbl)}】，若升阶或碎裂将导致套装效果暂时失效！</span>` : ''}
    `;
    confirmDialog('收藏室原地强化确认（防误点）', body, '确认原地强化', 'btn-coral', () => {
      runForgeAndNotify(entryUid, ev.Def.id, true);
      if (onDone) onDone();
    });
  }

  function renderSynthBody(main, subBar) {
    // 兼容旧结构：统一规范为 { Uid, ItemId, EnhanceLevel }
    ui.synthSlots = (ui.synthSlots || []).map((x) => (typeof x === 'string' ? { Uid: null, ItemId: x, EnhanceLevel: 0 } : x)).filter((x) => x && CAT.ITEM_BY_ID[x.ItemId]);

    const usedNormal = {};
    const usedUids = {};
    ui.synthSlots.forEach((s) => {
      if (s.Uid) usedUids[s.Uid] = true;
      else usedNormal[s.ItemId] = (usedNormal[s.ItemId] || 0) + 1;
    });

    const firstSlot = ui.synthSlots[0] || null;
    const slotTier = firstSlot ? CAT.ITEM_BY_ID[firstSlot.ItemId].rarity : null;
    const hasAnyEnhanced = ui.synthSlots.some((s) => (s.EnhanceLevel || 0) > 0);
    const allSame = ui.synthSlots.length === 3 && ui.synthSlots[0].ItemId === ui.synthSlots[1].ItemId && ui.synthSlots[1].ItemId === ui.synthSlots[2].ItemId;
    const isEnhancedMode = ui.synthSlots.length === 3 && hasAnyEnhanced;
    const sumTargetLv = ui.synthSlots.reduce((acc, s) => acc + Math.max(1, s.EnhanceLevel || 0), 0);
    const candleCnt = engine.data.LuckyCandleCount || 0;
    const candleOn = !!(ui.useLuckyCandle && candleCnt > 0);
    const enhRate = candleOn ? 100 : engine.getEffectiveEnhancedSynthSuccessChance(sumTargetLv);
    const isTwoStarSame = !hasAnyEnhanced && slotTier !== null && slotTier >= 4 && allSame;
    const isPinkTwoStar = !hasAnyEnhanced && slotTier === 6 && ui.synthSlots.length === 3;
    const ready = ui.synthSlots.length === 3 && (isEnhancedMode || (!hasAnyEnhanced && (isTwoStarSame || isPinkTwoStar || (slotTier !== null && slotTier < 7))));

    const mats = [];
    engine.getOwnedItems().forEach((ov) => {
      const it = CAT.ITEM_BY_ID[ov.ItemId];
      if (!it) return;
      if (ov.Uid) {
        if (usedUids[ov.Uid]) return;
      } else {
        const rem = ov.Count - (usedNormal[ov.ItemId] || 0);
        if (rem <= 0) return;
        ov = Object.assign({}, ov, { Count: rem });
      }
      if (ui.synthFilter >= 0 && it.rarity !== ui.synthFilter) return;
      if (slotTier !== null && it.rarity !== slotTier) return;
      mats.push(ov);
    });
    mats.sort((a, b) => {
      const ra = CAT.ITEM_BY_ID[a.ItemId].rarity, rb = CAT.ITEM_BY_ID[b.ItemId].rarity;
      if (rb !== ra) return rb - ra;
      if ((b.EnhanceLevel || 0) !== (a.EnhanceLevel || 0)) return (b.EnhanceLevel || 0) - (a.EnhanceLevel || 0);
      return CAT.ITEM_BY_ID[b.ItemId].price - CAT.ITEM_BY_ID[a.ItemId].price;
    });

    const d = engine.data;
    const canUndoSynth = !!(d.LastFailure && d.LastFailure.Kind === 'Synth');
    const synthUndoHtml = canUndoSynth ? `
      <div class="card" style="background:linear-gradient(135deg,#F2ECFF,#E4DCFF);border:1.8px solid #7C5CE0;padding:10px 12px;">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;">
          <div style="font-size:12px;font-weight:800;color:#462C96;flex:1;min-width:160px;">
            ⏳ ${esc(d.LastFailure.Summary || '上次合成失败可撤回')}（怀表：${d.RegretWatchCount || 0} 块）
          </div>
          <button class="btn btn-xs" id="btnSynthUndoWatch" style="background:#6C4AD6;color:#fff;border-color:#5334B5;">⏳ 怀表撤回</button>
        </div>
      </div>` : '';

    let previewHtml = '';
    if (isEnhancedMode) {
      previewHtml = `<div style="margin-bottom:8px;padding:7px 10px;border-radius:10px;background:#FFF4E5;border:1.5px solid #E59836;font-size:12px;font-weight:800;color:#9A4C0C;">
        ★ 强化升星合成：目标 <b>${ENG.getStarBadge(sumTargetLv)} +${sumTargetLv}</b> · 成功率 <b>${enhRate}%</b>（显著高于锻造；失败可用悔恨怀表撤回，每件限 1 次）
      </div>`;
    } else if (hasAnyEnhanced) {
      previewHtml = `<div style="margin-bottom:8px;padding:7px 10px;border-radius:10px;background:#F3EEFF;border:1.5px solid #8A6BE0;font-size:11.5px;font-weight:800;color:#4B3299;">
        已放入已强化物品：请继续放入 <b>相同物品「${esc(CAT.ITEM_BY_ID[firstSlot.ItemId].name)}」</b>，等级将直接相加！
      </div>`;
    }

    const goLabel = isEnhancedMode ? `合成 +${sumTargetLv} (${enhRate}%)`
      : ((isTwoStarSame || isPinkTwoStar) ? '合成 2 星 ★★' : '开始合成');

    main.innerHTML = `${subBar}${synthUndoHtml}
      <div class="card">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;margin-bottom:4px;">
          <div style="font-size:13px;font-weight:800;">三合一合成台 · 强化等级叠加</div>
          <span class="res-pill" style="font-size:11px;background:#EFE8FF;border-color:#7C5CE0;color:#462C96;">${uiSpriteHtml(6, 14)} 怀表：${d.RegretWatchCount || 0}</span>
        </div>
        <div style="font-size:11.5px;color:var(--ink-sub);margin-bottom:8px;line-height:1.45;">
          · 普通 3 件同品质升 1 阶；金/红/粉/黑 3 件相同直合 2★ (+3)；<br/>
          · <b>2★ / 已强化物品</b>只能与<b>相同物品</b>合成，强化等级相加（如 +3+1+1→+5、+3+3+1→+7），成功率高于锻造！
        </div>
        ${previewHtml}
        <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin-bottom:10px;">
          ${[0, 1, 2].map((i) => {
            const sl = ui.synthSlots[i];
            const it = sl ? CAT.ITEM_BY_ID[sl.ItemId] : null;
            if (!it) return `<div class="set-slot" style="min-height:82px;justify-content:center;color:var(--ink-sub);font-size:11.5px;">材料 ${i + 1}</div>`;
            const m = ENG.getMeta(it.rarity);
            const lv = sl.EnhanceLevel || 0;
            return `<div class="set-slot syn-rem" data-i="${i}" style="cursor:pointer;background:${m.cardBg};border-color:${lv > 0 ? '#D89620' : m.border};color:${m.dark ? m.badgeText : 'var(--ink)'};">
              <div style="font-size:10px;font-weight:900;color:${lv > 0 ? '#B86A08' : 'var(--ink-sub)'};">${lv > 0 ? `${ENG.getStarBadge(lv)} +${lv}` : '★ +0 (计1)'}</div>
              ${itemSpriteHtml(it.id, 40, false)}<div class="item-name">${esc(it.name)}</div>
            </div>`;
          }).join('')}
        </div>
        <div style="display:flex;gap:6px;">
          <button class="btn btn-sm ${ready ? (isEnhancedMode ? 'btn-coral' : 'btn-leaf') : 'btn-muted'}" style="flex:1.4;" id="btnSynGo" ${ready ? '' : 'disabled'}>${goLabel}</button>
          <button class="btn btn-sm btn-gold" id="btnSynAuto">自动选3件</button>
          <button class="btn btn-sm btn-muted" id="btnSynClr">清空</button>
        </div>
        <button class="btn btn-xs ${candleOn ? 'btn-gold' : 'btn-muted'}" style="width:100%;margin-top:6px;" id="btnSynCandle">🕯 幸运蜡烛（持有 ${candleCnt} 根）· ${candleOn ? '✓ 已启用(下次强化合成100%必成!)' : '点击启用'}</button>
      </div>
      <div class="card" style="padding:10px;">${renderRarityFilters(ui.synthFilter, 'syn')}</div>
      <div class="item-grid">
        ${mats.map((ov) => {
          const it = CAT.ITEM_BY_ID[ov.ItemId];
          const m = ENG.getMeta(it.rarity);
          const lv = ov.EnhanceLevel || 0;
          return `<div class="item-card syn-add" data-uid="${ov.Uid || ''}" data-id="${it.id}" data-lv="${lv}" style="cursor:pointer;background:${m.cardBg};border-color:${lv > 0 ? '#D89620' : m.border};color:${m.dark ? m.badgeText : 'var(--ink)'};">
            <div class="top-row">
              <span class="tag-mini" style="background:${m.badgeBg};color:${m.badgeText};">${m.label}</span>
              <span class="tag-mini" style="background:${lv > 0 ? 'var(--gold)' : 'var(--raven)'};color:${lv > 0 ? '#3B2D23' : '#fff'};">${lv > 0 ? `+${lv}` : `剩${ov.Count}`}</span>
            </div>
            ${itemSpriteHtml(it.id, 46, false)}
            <div class="item-name">${esc(it.name)}</div>
            ${lv > 0 ? `<div class="item-sub" style="color:#A05A08;font-weight:800;">${ENG.getStarBadge(lv)} 计 +${lv} 级${ov.RegretWatchUsed ? ' · 已用怀表' : ''}</div>` : ''}
          </div>`;
        }).join('')}
      </div>`;

    const sUndo = document.getElementById('btnSynthUndoWatch');
    if (sUndo) sUndo.onclick = confirmRegretWatchUndo;

    bindRarityFilters(main, 'syn', (val) => { ui.synthFilter = val; render(); });
    main.querySelectorAll('.syn-rem').forEach((el) => { el.onclick = () => { ui.synthSlots.splice(Number(el.dataset.i), 1); render(); }; });
    main.querySelectorAll('.syn-add').forEach((el) => {
      el.onclick = () => {
        if (ui.synthSlots.length >= 3) return;
        ui.synthSlots.push({ Uid: el.dataset.uid || null, ItemId: el.dataset.id, EnhanceLevel: Number(el.dataset.lv) || 0 });
        render();
      };
    });
    document.getElementById('btnSynClr').onclick = () => { ui.synthSlots = []; render(); };
    document.getElementById('btnSynAuto').onclick = () => {
      ui.synthSlots = [];
      for (let r = 0; r < 7; r++) {
        if (ui.synthFilter >= 0 && ui.synthFilter !== r) continue;
        const pick = [];
        for (const s of engine.data.Inventory) {
          const itDef = CAT.ITEM_BY_ID[s.ItemId];
          if (!itDef || itDef.rarity !== r) continue;
          const take = Math.min(s.Count, 3 - pick.length);
          for (let k = 0; k < take; k++) pick.push({ Uid: null, ItemId: itDef.id, EnhanceLevel: 0 });
          if (pick.length === 3) break;
        }
        if (pick.length === 3) { ui.synthSlots = pick; render(); return; }
      }
      showToast('没有凑满 3 件的同品质普通材料');
    };
    document.getElementById('btnSynCandle').onclick = () => {
      if ((engine.data.LuckyCandleCount || 0) <= 0) { ui.useLuckyCandle = false; showToast('当前没有「🕯 幸运蜡烛」（商店第4格 60,000 币刷新）'); return; }
      ui.useLuckyCandle = !ui.useLuckyCandle;
      showToast(ui.useLuckyCandle ? '🕯 已启用幸运蜡烛：下次强化合成 100% 必定成功！' : '已取消启用幸运蜡烛');
      render();
    };
    document.getElementById('btnSynGo').onclick = () => {
      const r = engine.synthesizeSlots(ui.synthSlots.slice(), !!(ui.useLuckyCandle && (engine.data.LuckyCandleCount || 0) > 0));
      if (!r.executed) { showToast(r.message); return; }
      ui.synthSlots = [];
      ui.useLuckyCandle = false;
      if (r.ok && r.item) {
        if (engine.data.Settings.EnableSound) audio.playOpen(r.item.rarity, false, false);
        showToast(r.message);
        showItemRevealModal(r.item, r.enhanceLevel, !r.isTwoStar, r.isNew, true, null);
      } else {
        if (engine.data.Settings.EnableSound) audio.playForge(false, false);
        showToast(r.message);
      }
      render();
    };
  }

  // ==================== Tab 5: 收藏室（展柜 + 手办柜 + 9大套装）+ 博物图鉴 ====================
  function renderShowcaseOrCodex(main) {
    const sc = engine.evaluateShowcase();
    const activeSets = [sc.HasLaoBing1, sc.HasLaoBing2, sc.HasLaoBing3, sc.HasHaoSet, sc.HasChenSet, sc.HasBogeSet, sc.HasRuiSet, sc.HasPengSet, sc.HasCabbageSet, sc.HasGoldSet, sc.HasTarotClubSet, sc.HasCasinoKingSet, sc.HasNinjaGodSet, sc.HasPirateKingSet, sc.HasDeltaOpsSet, sc.HasPokemonSet].filter(Boolean).length;
    const subBar = `
      <div class="subtabs" style="gap:4px;">
        <button class="subtab${ui.showcaseSub === 'cabinet' ? ' active' : ''}" data-scsub="cabinet" style="font-size:11px;padding:7px 2px;">展柜(${sc.NormalItemCount})</button>
        <button class="subtab${ui.showcaseSub === 'figurines' ? ' active' : ''}" data-scsub="figurines" style="font-size:11px;padding:7px 2px;">手办(${sc.FigurineItemCount})</button>
        <button class="subtab${ui.showcaseSub === 'sets' ? ' active' : ''}" data-scsub="sets" style="font-size:11px;padding:7px 2px;">套装(${activeSets}/${CAT.ROLE_SETS.length})</button>
        <button class="subtab${ui.showcaseSub === 'pick' ? ' active' : ''}" data-scsub="pick" style="font-size:11px;padding:7px 2px;">+放入</button>
        <button class="subtab${ui.showcaseSub === 'codex' ? ' active' : ''}" data-scsub="codex" style="font-size:11px;padding:7px 2px;">图鉴(${engine.data.Codex.length})</button>
      </div>`;

    if (ui.showcaseSub === 'codex') {
      renderCodexBody(main, subBar);
    } else {
      const head = `
        <div class="card${sc.HasGoldSet ? ' gold-palace' : ''}">
          <div style="display:flex;justify-content:space-between;align-items:baseline;">
            <span style="font-size:12px;font-weight:800;color:var(--ink-sub);">${sc.HasGoldSet ? '✦ 黄金殿堂总仿真战力' : '收藏室总仿真战力'}</span>
            <span style="font-size:22px;font-weight:900;color:#C6780C;">${sc.TotalPower.toLocaleString()}</span>
          </div>
          <div style="font-size:11px;font-weight:800;color:#744A22;margin-top:4px;">
            自由 ${sc.NormalItemCount}/${engine.getMaxNormalShowcaseCapacity()} · 套装 ${sc.SetItemCount}/${ENG.MAX_SET_SHOWCASE} · 手办柜 ${sc.FigurineItemCount}/${ENG.MAX_FIGURINE_SHOWCASE}
          </div>
          <div style="font-size:11px;color:var(--ink-sub);margin-top:4px;">
            ${sc.ActiveSynergyTags.length > 0 ? sc.ActiveSynergyTags.join(' · ') : '自由、套装与手办柜分开独立计数；已放入藏品支持直接原地强化！'}
          </div>
        </div>`;

      if (ui.showcaseSub === 'cabinet') renderCabinetBody(main, subBar + head, sc, false);
      else if (ui.showcaseSub === 'figurines') renderCabinetBody(main, subBar + head, sc, true);
      else if (ui.showcaseSub === 'sets') renderSetsBody(main, subBar + head, sc);
      else renderShowcasePickBody(main, subBar + head);
    }

    main.querySelectorAll('[data-scsub]').forEach((b) => {
      b.onclick = () => { ui.showcaseSub = b.dataset.scsub; render(); };
    });
  }

  function renderCabinetBody(main, topHtml, sc, figurineOnly) {
    // 自由展柜不再显示套装物品，且全部按品质从高到低排序！
    const list = sc.Items
      .filter((ev) => (figurineOnly ? ev.IsFigurineItem : (!ev.IsFigurineItem && !ev.IsSetItem)))
      .slice()
      .sort((a, b) => (b.Def.rarity - a.Def.rarity) || ((b.Entry.EnhanceLevel || 0) - (a.Entry.EnhanceLevel || 0)) || (b.Power - a.Power));

    main.innerHTML = `${topHtml}
      ${list.length === 0
        ? `<div class="card" style="text-align:center;padding:26px 12px;color:var(--ink-sub);font-size:13px;${figurineOnly ? 'background:#FFF5FA;border-color:#E25E9E;' : ''}">${figurineOnly ? '手办专属展柜还是空的～收集典藏手办后点「+放入」即可摆进玻璃手办柜！' : '自由展柜还是空的～套装组件已在「套装」分页独立收纳，点「+放入」可陈列非套装珍宝！'}</div>`
        : `<div class="item-grid">${list.map((ev) => {
            const m = ENG.getMeta(ev.Def.rarity);
            const kBg = ev.IsFigurineItem ? '#E25E9E' : 'var(--sub)';
            const kFg = ev.IsFigurineItem ? '#fff' : 'var(--ink-sub)';
            const kTxt = ev.IsFigurineItem ? '手办' : '自由';
            return `<div class="item-card" style="background:${m.cardBg};border-color:${figurineOnly ? '#E25E9E' : m.border};color:${m.dark ? m.badgeText : 'var(--ink)'};">
              <div class="top-row">
                <span class="tag-mini" style="background:${kBg};color:${kFg};">${kTxt}</span>
                <span class="tag-mini" style="background:${ev.Entry.EnhanceLevel > 0 ? 'var(--gold)' : m.badgeBg};color:${ev.Entry.EnhanceLevel > 0 ? '#3B2D23' : m.badgeText};">${ev.Entry.EnhanceLevel > 0 ? `${ENG.getStarBadge(ev.Entry.EnhanceLevel)}+${ev.Entry.EnhanceLevel}` : m.label}</span>
              </div>
              ${itemSpriteHtml(ev.Def.id, 52, false)}
              <div class="item-name">${esc(ev.Def.name)}</div>
              <div class="item-sub" style="font-weight:800;color:${m.dark ? '#FAD670' : 'var(--leaf-dark)'};">战力 ${ev.Power.toLocaleString()}</div>
              <div class="item-sub" style="font-size:10px;">${esc(ev.SynergyLabel)}</div>
              <div class="card-btns-2">
                <button class="btn btn-xs sc-rem" data-uid="${ev.Entry.Uid}">取回</button>
                <button class="btn btn-xs btn-gold sc-enh" data-uid="${ev.Entry.Uid}">原地强化</button>
              </div>
            </div>`;
          }).join('')}</div>`}`;

    main.querySelectorAll('.sc-rem').forEach((b) => { b.onclick = () => { const r = engine.removeFromShowcase(b.dataset.uid); showToast(r.message); render(); }; });
    main.querySelectorAll('.sc-enh').forEach((b) => { b.onclick = () => confirmShowcaseInPlaceForge(b.dataset.uid, () => render()); });
  }

  function renderSetsBody(main, topHtml, sc) {
    const placedMap = {};
    sc.Items.forEach((ev) => {
      if (!placedMap[ev.Def.id] || (ev.Entry.EnhanceLevel || 0) > (placedMap[ev.Def.id].Entry.EnhanceLevel || 0)) placedMap[ev.Def.id] = ev;
    });
    const bestOwned = {};
    engine.getOwnedItems().forEach((ov) => {
      if (!bestOwned[ov.ItemId] || ov.EnhanceLevel > bestOwned[ov.ItemId].EnhanceLevel) bestOwned[ov.ItemId] = ov;
    });

    const perPage = 4;
    const totalPages = Math.max(1, Math.ceil(CAT.ROLE_SETS.length / perPage));
    if (ui.setPage < 0) ui.setPage = 0;
    if (ui.setPage >= totalPages) ui.setPage = totalPages - 1;
    const pageSets = CAT.ROLE_SETS.slice(ui.setPage * perPage, (ui.setPage + 1) * perPage);

    const pagerHtml = `
      <div class="card" style="padding:8px 10px;display:flex;align-items:center;justify-content:space-between;gap:6px;background:#FCF9F1;">
        <button class="btn btn-xs ${ui.setPage > 0 ? '' : 'btn-muted'}" id="btnSetPrev" ${ui.setPage > 0 ? '' : 'disabled'}>‹ 上一页</button>
        <div style="display:flex;align-items:center;gap:4px;">
          ${Array.from({ length: totalPages }, (_, p) => `
            <button class="btn btn-xs set-pg-btn" data-pg="${p}" style="min-width:28px;${p === ui.setPage ? 'background:#241F30;color:#FFE48A;border-color:#E4B242;' : ''}">${p + 1}</button>
          `).join('')}
        </div>
        <button class="btn btn-xs ${ui.setPage < totalPages - 1 ? '' : 'btn-muted'}" id="btnSetNext" ${ui.setPage < totalPages - 1 ? '' : 'disabled'}>下一页 ›</button>
      </div>`;

    main.innerHTML = `${topHtml}${pagerHtml}
      ${pageSets.map((set) => {
        const have = set.itemIds.filter((id) => !!placedMap[id]).length;
        const canFill = set.itemIds.filter((id) => !placedMap[id] && !!bestOwned[id]).length;
        const active = have === set.itemIds.length;
        const expanded = !!ui.expandedSets[set.id];
        const pct = Math.round((have / Math.max(1, set.itemIds.length)) * 100);
        const sortedIds = set.itemIds.slice().sort((a, b) => {
          const da = CAT.ITEM_BY_ID[a], db = CAT.ITEM_BY_ID[b];
          return ((db ? db.rarity : 0) - (da ? da.rarity : 0)) || ((db ? db.price : 0) - (da ? da.price : 0));
        });
        return `<div class="set-card" style="border-color:${active ? set.aura : 'var(--border)'};background:${active ? '#FFFBEF' : 'var(--card)'};border-left:5px solid ${set.aura};">
          <div class="set-head set-toggle-head" data-sid="${set.id}" style="cursor:pointer;margin-bottom:${expanded ? '8px' : '0'};">
            ${set.npc ? `<img class="npc-avatar" src="${set.npc}" style="border-color:${set.aura};width:48px;height:48px;" alt="${esc(set.name)}" />` : ''}
            <div style="flex:1;min-width:0;">
              <div style="display:flex;align-items:center;justify-content:space-between;gap:4px;">
                <div style="display:flex;align-items:center;gap:5px;flex-wrap:wrap;">
                  <span style="font-size:13.5px;font-weight:800;">${esc(set.name)}</span>
                  <span class="tag-mini" style="background:var(--gold-bg);color:#8A4F0A;">${set.mult}×</span>
                </div>
                <div style="display:flex;align-items:center;gap:4px;flex-shrink:0;">
                  ${canFill > 0 ? `<button class="btn btn-xs btn-leaf set-autofill" data-sid="${set.id}" style="padding:3px 7px;font-size:10.5px;">+补齐(${canFill})</button>` : ''}
                  <span class="tag-mini" style="background:${expanded ? '#241F30' : 'var(--sub)'};color:${expanded ? '#FFE48A' : 'var(--ink)'};border:1px solid ${expanded ? '#E4B242' : 'var(--border)'};">${expanded ? '收起 ▴' : '展开 ▾'}</span>
                </div>
              </div>
              <div style="display:flex;align-items:center;gap:6px;margin-top:4px;">
                <span class="tag-mini" style="background:${active ? set.aura : 'var(--sub)'};color:${active ? '#fff' : 'var(--ink-sub)'};">${active ? '★已激活' : `${have}/${set.itemIds.length}`}</span>
                <div class="progress-bar" style="flex:1;margin-top:0;height:6px;"><div class="progress-fill" style="width:${pct}%;background:${set.aura};"></div></div>
              </div>
              <div style="font-size:11px;font-weight:700;color:${active ? 'var(--leaf-dark)' : 'var(--ink-sub)'};margin-top:4px;">${esc(set.bonus)}</div>
            </div>
          </div>
          ${expanded ? `<div class="set-slots" style="border-top:1px solid var(--border);padding-top:8px;">
            ${sortedIds.map((id) => {
              const it = CAT.ITEM_BY_ID[id];
              if (!it) return '';
              const m = ENG.getMeta(it.rarity);
              const pl = placedMap[id];
              const bag = !pl ? bestOwned[id] : null;
              return `<div class="set-slot" style="background:${pl ? m.cardBg : (bag ? '#FFF9E6' : '#F1ECE0')};border-color:${pl ? m.border : (bag ? 'var(--leaf)' : 'var(--border)')};color:${pl && m.dark ? m.badgeText : 'var(--ink)'};">
                <div style="width:100%;display:flex;justify-content:space-between;font-size:9.5px;font-weight:800;margin-bottom:2px;">
                  <span>${m.label}</span>
                  <span style="color:${pl ? (pl.Entry.EnhanceLevel > 0 ? '#CC760C' : 'var(--leaf-dark)') : (bag ? 'var(--leaf-dark)' : 'var(--ink-sub)')};">${pl ? (pl.Entry.EnhanceLevel > 0 ? `+${pl.Entry.EnhanceLevel}` : '✓已放') : (bag ? '+放入' : '缺件')}</span>
                </div>
                ${itemSpriteHtml(it.id, 38, !pl && !bag)}
                <div class="item-name" style="font-size:10.5px;">${esc(it.name)}</div>
                ${pl ? `<div class="card-btns-2" style="margin-top:4px;gap:3px;">
                  <button class="btn btn-xs btn-gold set-enh" data-uid="${pl.Entry.Uid}" style="font-size:10px;padding:3px 2px;">强化</button>
                  <button class="btn btn-xs set-rem" data-uid="${pl.Entry.Uid}" style="font-size:10px;padding:3px 2px;">取回</button>
                </div>` : (bag ? `<button class="btn btn-xs btn-leaf set-put" data-uid="${bag.Uid || ''}" data-id="${it.id}" style="width:100%;margin-top:4px;font-size:10px;padding:3px;">放入</button>` : '')}
              </div>`;
            }).join('')}
          </div>` : ''}
        </div>`;
      }).join('')}`;

    const prevB = document.getElementById('btnSetPrev');
    if (prevB) prevB.onclick = () => { if (ui.setPage > 0) { ui.setPage--; render(); } };
    const nextB = document.getElementById('btnSetNext');
    if (nextB) nextB.onclick = () => { if (ui.setPage < totalPages - 1) { ui.setPage++; render(); } };
    main.querySelectorAll('.set-pg-btn').forEach((b) => { b.onclick = () => { ui.setPage = Number(b.dataset.pg); render(); }; });
    main.querySelectorAll('.set-autofill').forEach((b) => {
      b.onclick = (e) => {
        e.stopPropagation();
        const r = engine.autoFillRoleSet(b.dataset.sid);
        if (r.ok && engine.data.Settings.EnableSound) audio.playCoin();
        showToast(r.message);
        render();
      };
    });
    main.querySelectorAll('.set-toggle-head').forEach((el) => {
      el.onclick = () => {
        const sid = el.dataset.sid;
        ui.expandedSets[sid] = !ui.expandedSets[sid];
        render();
      };
    });
    main.querySelectorAll('.set-put').forEach((b) => { b.onclick = () => { const r = engine.moveToShowcase(b.dataset.uid || null, b.dataset.id); if (r.ok && engine.data.Settings.EnableSound) audio.playCoin(); showToast(r.message); render(); }; });
    main.querySelectorAll('.set-rem').forEach((b) => { b.onclick = () => { const r = engine.removeFromShowcase(b.dataset.uid); showToast(r.message); render(); }; });
    main.querySelectorAll('.set-enh').forEach((b) => { b.onclick = () => confirmShowcaseInPlaceForge(b.dataset.uid, () => render()); });
  }

  function renderShowcasePickBody(main, topHtml) {
    const owned = engine.getOwnedItems().sort(compareOwned);
    main.innerHTML = `${topHtml}
      ${owned.length === 0 ? `<div class="card" style="text-align:center;color:var(--ink-sub);padding:24px;">仓库里暂无可放入藏品</div>`
        : `<div class="item-grid">${owned.map((ov) => {
            const it = CAT.ITEM_BY_ID[ov.ItemId];
            const m = ENG.getMeta(it.rarity);
            const isFig = ENG.isFigurineItem(it.id);
            const isSet = !isFig && ENG.isRoleSetItem(it.id);
            return `<div class="item-card sc-pick-put" data-uid="${ov.Uid || ''}" data-id="${it.id}" style="cursor:pointer;background:${m.cardBg};border-color:${m.border};color:${m.dark ? m.badgeText : 'var(--ink)'};">
              ${itemSpriteHtml(it.id, 50, false)}
              <div class="item-name">${esc(it.name)}${ov.EnhanceLevel > 0 ? ` +${ov.EnhanceLevel}` : ''}</div>
              <div class="item-sub" style="font-weight:800;color:${isFig ? '#BA3076' : (isSet ? '#7C3EC0' : 'var(--leaf-dark)')};">${isFig ? '+ 放入手办展柜' : (isSet ? '+ 放入套装展位' : '+ 放入自由展柜')}</div>
            </div>`;
          }).join('')}</div>`}`;
    main.querySelectorAll('.sc-pick-put').forEach((el) => {
      el.onclick = () => { const r = engine.moveToShowcase(el.dataset.uid || null, el.dataset.id); if (r.ok && engine.data.Settings.EnableSound) audio.playCoin(); showToast(r.message); render(); };
    });
  }

  function renderCodexBody(main, subBar) {
    const map = {};
    engine.data.Codex.forEach((c) => { map[c.ItemId] = c; });
    const list = CAT.ITEMS.filter((it) => ui.cxFilter < 0 || it.rarity === ui.cxFilter);
    const pct = ((engine.data.Codex.length / CAT.ITEMS.length) * 100).toFixed(1);

    main.innerHTML = `${subBar}
      <div class="card" style="padding:10px;">
        <div style="display:flex;justify-content:space-between;font-size:12.5px;font-weight:800;">
          <span>📖 渡鸦博物图鉴</span><span>${engine.data.Codex.length} / ${CAT.ITEMS.length} (${pct}%)</span>
        </div>
        <div class="progress-bar" style="margin:6px 0 8px;"><div class="progress-fill" style="width:${pct}%;background:var(--leaf);"></div></div>
        <div style="font-size:11px;color:var(--ink-sub);margin-bottom:8px;">点击任意已点亮卡片，可查看详细档案与「累计出过几个」</div>
        ${renderRarityFilters(ui.cxFilter, 'cx')}
      </div>
      <div class="codex-grid">
        ${list.map((it) => {
          const m = ENG.getMeta(it.rarity);
          const entry = map[it.id];
          if (!entry) {
            return `<div class="item-card" style="background:#ECE5D7;border-color:var(--border);padding:7px 4px;">
              <div class="top-row"><span class="tag-mini" style="background:#DED6C6;color:var(--ink-sub);">${m.label}</span></div>
              ${itemSpriteHtml(it.id, 44, true)}
              <div class="item-name" style="color:var(--ink-sub);">？？？</div>
            </div>`;
          }
          // 右上角不显示数量角标，点进详情才显示出过几个！
          return `<div class="item-card cx-open" data-id="${it.id}" style="cursor:pointer;background:${m.cardBg};border-color:${m.border};color:${m.dark ? m.badgeText : 'var(--ink)'};padding:7px 4px;">
            <div class="top-row"><span class="tag-mini" style="background:${m.badgeBg};color:${m.badgeText};">${m.label}</span></div>
            ${itemSpriteHtml(it.id, 46, false)}
            <div class="item-name" style="font-size:11px;">${esc(it.name)}</div>
          </div>`;
        }).join('')}
      </div>`;

    bindRarityFilters(main, 'cx', (val) => { ui.cxFilter = val; render(); });
    main.querySelectorAll('.cx-open').forEach((el) => {
      el.onclick = () => {
        const it = CAT.ITEM_BY_ID[el.dataset.id];
        const entry = map[el.dataset.id];
        if (it && entry) showItemRevealModal(it, 0, false, false, false, entry);
      };
    });
  }

  function renderRarityFilters(active, key) {
    return `<div class="filter-row">
      <button class="filter-pill${active < 0 ? ' active' : ''}" data-flt-${key}="-1">全部</button>
      ${CAT.RARITIES.map((r) => `<button class="filter-pill${active === r.tier ? ' active' : ''}" data-flt-${key}="${r.tier}">${r.label}</button>`).join('')}
    </div>`;
  }

  function bindRarityFilters(root, key, onPick) {
    root.querySelectorAll(`[data-flt-${key}]`).forEach((b) => {
      b.onclick = () => onPick(Number(b.getAttribute(`data-flt-${key}`)));
    });
  }

  // ==================== 物品揭晓 & 图鉴详情弹窗 ====================
  function showItemRevealModal(item, enhLv, canSell, isNew, isUp, codexEntry, onAfterClose, extraBadge) {
    const m = ENG.getMeta(item.rarity);
    const setLbl = ENG.getRoleSetLabelForItem(item.id);
    const val = ENG.getEnhancedValue(item, enhLv);
    const sellVal = engine.getEffectiveSellUnitPrice(item, enhLv);
    const slips = ENG.getDisassembleSlips(item.rarity, enhLv);

    openModal(`
      <div style="text-align:center;padding:6px 4px;border-radius:14px;background:${m.cardBg};border:2px solid ${m.border};color:${m.dark ? m.badgeText : 'var(--ink)'};">
        <div style="display:flex;gap:5px;justify-content:center;flex-wrap:wrap;margin-bottom:10px;">
          <span class="tag-mini" style="background:${m.badgeBg};color:${m.badgeText};">${m.colorName}·${m.label}</span>
          ${enhLv > 0 ? `<span class="tag-mini" style="background:var(--gold-bg);color:#8A4F0A;">${ENG.getStarBadge(enhLv)} +${enhLv}</span>` : ''}
          ${isNew ? `<span class="tag-mini" style="background:var(--gold-bg);color:#94560A;">★新图鉴</span>` : ''}
          ${isUp ? `<span class="tag-mini" style="background:#FEE0EC;color:#A62462;">↑越级惊喜</span>` : ''}
          ${extraBadge ? `<span class="tag-mini" style="background:#FEE2E2;color:#B62230;">${esc(extraBadge)}</span>` : ''}
        </div>
        <div style="margin:6px 0;">${itemSpriteHtml(item.id, 84, false)}</div>
        <div style="font-size:18px;font-weight:900;margin-top:6px;">${esc(item.name)}${enhLv > 0 ? ` +${enhLv}` : ''}</div>
        <div style="font-size:12.5px;opacity:0.85;margin-top:2px;">「${esc(item.subtitle)}」</div>
        <div style="font-size:12.5px;opacity:0.88;margin:8px 10px 10px;line-height:1.55;">${esc(item.flavor)}</div>
        ${setLbl ? `<div style="display:inline-block;padding:4px 10px;border-radius:999px;background:#F2E8FF;border:1.5px solid #945CD4;color:#5C2A9C;font-size:11.5px;font-weight:800;margin-bottom:8px;">✦ 套装组件：${esc(setLbl)}</div>` : ''}
        <div style="font-size:12.5px;font-weight:800;padding:5px 10px;border-radius:999px;display:inline-block;background:${m.dark ? '#3A322A' : 'var(--gold-bg)'};color:${m.dark ? '#F8DA88' : '#8A4F0A'};">
          ${enhLv > 0 ? `战力估值 ${val} · 回收 ${sellVal} 币` : `基础价值 ${val} 币 · 分解得 ${slips} 张报销单`}
        </div>
        ${codexEntry ? `<div style="margin-top:8px;padding:6px 10px;border-radius:10px;background:${m.dark ? '#303A48' : '#E8F4FC'};border:1.5px solid #5892CE;color:${m.dark ? '#C6E4FF' : '#24568E'};font-size:12.5px;font-weight:800;">
          ✦ 累计共出过：${codexEntry.TotalObtained} 个 · 首次收录：${esc(codexEntry.FirstObtainedAt || '已收录')}
        </div>` : ''}
      </div>
      <div style="display:flex;gap:8px;margin-top:12px;">
        <button class="btn btn-leaf" style="flex:1;" id="revKeep">${codexEntry ? '关闭详情' : '收入仓库'}</button>
        ${canSell ? `<button class="btn btn-gold" style="flex:1;" id="revSell">当场售出 +${sellVal}</button>` : ''}
      </div>
    `);

    const finish = () => { closeModal(); if (onAfterClose) onAfterClose(); };
    document.getElementById('revKeep').onclick = finish;
    const bs = document.getElementById('revSell');
    if (bs) {
      bs.onclick = () => {
        const doSell = () => {
          const earned = engine.sellNormalItem(item.id, 1);
          if (earned > 0 && engine.data.Settings.EnableSound) audio.playCoin();
          showToast(`当场售出 +${earned} 仿真币！`);
          finish();
          render();
        };
        if (item.rarity >= 4 || setLbl) {
          confirmDialog('高阶/套装售卖确认', `确定售出 <b>${esc(item.name)}</b> 换取 ${sellVal} 仿真币吗？${setLbl ? `<br/><span style="color:#9C2C24;">⚠ 属于【${esc(setLbl)}】组件</span>` : ''}`, '确定售出', 'btn-coral', doSell);
        } else doSell();
      };
    }
  }

  // ==================== 渡鸦形象自选衣橱弹窗 ====================
  function showRavenSkinModal() {
    const sc = engine.evaluateShowcase();
    const curSkin = engine.getEffectiveRavenSkin(sc);
    const skins = CAT.RAVEN_SKINS || [];
    openModal(`
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">
        <h3 style="font-size:15.5px;">👕 小渡鸦形象衣橱</h3>
        <button class="btn btn-xs btn-muted" id="btnSkinClose">关闭</button>
      </div>
      <div style="font-size:11.5px;color:var(--ink-sub);margin-bottom:10px;">在所有已激活的形象中任选换装；集齐对应套装可解锁更多酷炫形态！</div>
      <div style="display:grid;grid-template-columns:repeat(2,1fr);gap:8px;max-height:60vh;overflow-y:auto;">
        ${skins.map((sk) => {
          const unlocked = engine.isRavenSkinUnlocked(sk.id, sc);
          const active = curSkin === sk.id;
          return `
            <div class="skin-card" data-skin="${sk.id}" style="padding:10px 8px;border-radius:12px;text-align:center;background:${active ? '#ECFBF0' : (unlocked ? 'var(--card)' : '#EFEAE3')};border:2px solid ${active ? 'var(--leaf-dark)' : (unlocked ? sk.accent : 'var(--border)')};cursor:${unlocked ? 'pointer' : 'default'};">
              <div style="display:flex;justify-content:center;margin-bottom:4px;">${uiSpriteHtml(sk.uiIdx, 60, !unlocked)}</div>
              <div style="font-size:12.5px;font-weight:900;color:${unlocked ? 'var(--ink)' : 'var(--ink-sub)'};">${esc(sk.name)}</div>
              <div style="font-size:10.5px;color:${unlocked ? 'var(--ink-sub)' : '#9C5C36'};margin:4px 0 7px;min-height:28px;line-height:1.35;">${unlocked ? esc(sk.desc) : '🔒 ' + esc(sk.unlockHint)}</div>
              <button class="btn btn-xs ${active ? 'btn-leaf' : (unlocked ? 'btn-coral' : 'btn-muted')}" style="width:100%;" ${active || !unlocked ? 'disabled' : ''}>${active ? '✓ 当前穿戴' : (unlocked ? '👕 立即换装' : '🔒 未激活')}</button>
            </div>`;
        }).join('')}
      </div>
    `);
    document.getElementById('btnSkinClose').onclick = closeModal;
    document.querySelectorAll('.skin-card').forEach((el) => {
      el.onclick = () => {
        const sid = el.dataset.skin;
        if (!engine.isRavenSkinUnlocked(sid, sc)) {
          showToast('请先在收藏室集齐对应套装解锁该形象！');
          return;
        }
        const r = engine.setSelectedRavenSkin(sid);
        showToast(r.message);
        if (r.ok) {
          if (engine.data.Settings.EnableSound) audio.playOpen(4, false, false);
          closeModal();
          render();
        }
      };
    });
  }

  // ==================== 公告栏弹窗 ====================
  function showNoticeModal() {
    engine.markNoticeSeen();
    updateChrome();
    const claimed = engine.isCurrentRewardClaimed();
    const rw = CAT.CURRENT_UPDATE_REWARD;
    const isChoice = engine.hasChoiceUpdateReward();
    const choiceBtnsHtml = (isChoice && !claimed) ? `
      <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:6px;margin-top:8px;">
        ${rw.choiceIds.map((cid, idx) => {
          const it = CAT.ITEM_BY_ID[cid];
          if (!it) return '';
          const cols = ['#D44448', '#E49022', '#9C4ED4'];
          const ems = ['🌍', '☀', '✨'];
          return `<button class="btn btn-xs btn-choice-rw" data-cid="${cid}" style="background:${cols[idx % cols.length]};color:#fff;border-color:#7E2844;padding:8px 4px;line-height:1.3;">${ems[idx % ems.length]} 选 ${esc(it.name)}<br/>+${rw.choiceLevel || 9}</button>`;
        }).join('')}
      </div>` : '';
    openModal(`
      <h3 style="font-size:16.5px;margin-bottom:4px;">📜 渡鸦工坊更新公告栏</h3>
      <div style="font-size:11.5px;color:var(--ink-sub);margin-bottom:10px;">每次更新均清晰记录改动并赠送专属礼盒或自选福利</div>
      <div style="padding:10px;border-radius:12px;background:#FEF0F7;border:1.5px solid var(--pink);color:#94225C;margin-bottom:12px;">
        <div style="font-size:12.5px;font-weight:800;">🎁 本次 v${CAT.APP_VERSION} 特别更新奖励</div>
        <div style="font-size:12px;margin-top:3px;">${esc(rw.summary)}</div>
        ${claimed
          ? '<div style="font-size:11.5px;margin-top:4px;font-weight:800;">✓ 已领取并存入你的账号！</div>'
          : (isChoice ? `<div style="font-size:11px;margin-top:4px;">请在下方三选一（直接以 +${rw.choiceLevel || 9} 存入仓库）：</div>${choiceBtnsHtml}` : '<div style="font-size:11.5px;margin-top:4px;font-weight:800;"><button class="btn btn-xs btn-coral" id="btnClaimInNotice">立即领取</button></div>')}
      </div>
      <div style="display:flex;flex-direction:column;gap:10px;margin-bottom:14px;">
        ${CAT.ANNOUNCEMENTS.map((a) => `
          <div style="padding:10px;border-radius:12px;background:var(--bg);border:1.5px solid var(--border);">
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:4px;">
              <span style="font-size:13px;font-weight:900;">${esc(a.version)} · ${esc(a.title)}</span>
            </div>
            <div style="font-size:11px;font-weight:800;color:#9C4418;margin-bottom:5px;">福利：${esc(a.reward)}</div>
            <ul style="padding-left:16px;font-size:12px;line-height:1.55;color:var(--ink-sub);">
              ${a.items.map((line) => `<li>${esc(line)}</li>`).join('')}
            </ul>
          </div>
        `).join('')}
      </div>
      <button class="btn btn-leaf" style="width:100%;" id="btnCloseNotice">我知道了</button>
    `);
    document.getElementById('btnCloseNotice').onclick = closeModal;
    document.querySelectorAll('.btn-choice-rw').forEach((btn) => {
      btn.onclick = () => {
        const cid = btn.dataset.cid;
        const it = CAT.ITEM_BY_ID[cid];
        const lv = rw.choiceLevel || 9;
        confirmDialog('确认三选一奖励', `确定领取 <b>${esc(it ? it.name : cid)} +${lv}</b> 作为 v${CAT.APP_VERSION} 更新奖励吗？（每个账号仅限三选一领取 1 次）`, '确定领取', 'btn-coral', () => {
          const r = engine.claimCurrentUpdateChoiceReward(cid);
          showToast(r.message);
          if (r.ok && engine.data.Settings.EnableSound) audio.playOpen(6, false, false);
          showNoticeModal();
          render();
        });
      };
    });
    const cl = document.getElementById('btnClaimInNotice');
    if (cl) {
      cl.onclick = () => {
        const msg = engine.tryClaimCurrentUpdateReward();
        if (msg) {
          if (engine.data.Settings.EnableSound) audio.playOpen(6, false, false);
          showToast(msg);
          showNoticeModal();
          render();
        }
      };
    }
  }

  // ==================== 设置 & 全平台存档互通弹窗 ====================
  function showSettingsModal() {
    const s = engine.data.Settings;
    openModal(`
      <h3 style="font-size:16.5px;margin-bottom:10px;">⚙ 设置与全平台存档互通 (v${CAT.APP_VERSION})</h3>
      <div style="padding:10px;border-radius:12px;background:var(--bg);border:1.5px solid var(--border);margin-bottom:10px;display:flex;justify-content:space-between;align-items:center;">
        <span style="font-size:13px;font-weight:800;">🔊 开启开箱与互动提示音</span>
        <button class="btn btn-sm ${s.EnableSound ? 'btn-leaf' : 'btn-muted'}" id="btnTogSound">${s.EnableSound ? '已开启' : '已静音'}</button>
      </div>

      <div style="padding:10px;border-radius:12px;background:#FFF9EA;border:1.5px solid var(--gold);margin-bottom:10px;">
        <div style="font-size:13px;font-weight:800;color:#8A4F0A;margin-bottom:4px;">🔄 全平台存档互通（电脑↔手机 / 手机↔手机）</div>
        <div style="font-size:11.5px;color:var(--ink-sub);margin-bottom:8px;line-height:1.5;">
          手机版与 Windows 电脑版使用 100% 同一套 JSON 存档结构！导出文件或复制存档码，发微信就能无缝接力游玩。
        </div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;margin-bottom:8px;">
          <button class="btn btn-sm" id="btnExpJson">📤 导出 .json 文件</button>
          <button class="btn btn-sm btn-gold" id="btnImpJson">📥 导入 .json 文件</button>
          <button class="btn btn-sm" id="btnCopyCode">📋 复制存档码</button>
          <button class="btn btn-sm btn-leaf" id="btnShowPaste">📥 粘贴存档码导入</button>
        </div>
        <div id="pasteAreaWrap" class="hidden" style="margin-top:6px;">
          <textarea class="save-ta" id="pasteSaveTa" placeholder="在此粘贴电脑或手机导出的 TLR_SAVE:... 存档码或完整 JSON 文本"></textarea>
          <button class="btn btn-sm btn-leaf" style="width:100%;margin-top:6px;" id="btnDoPasteImp">校验并覆盖导入</button>
        </div>
      </div>

      <div style="padding:10px;border-radius:12px;background:#FFF4DE;border:1.5px solid #E2A238;margin-bottom:10px;">
        <div style="font-size:13px;font-weight:800;color:#8E4C0E;margin-bottom:6px;">🎟 礼包 / 档案恢复兑换码</div>
        <div style="display:flex;gap:6px;">
          <input id="inpGiftCode" type="text" placeholder="输入官方兑换码（如 RAVEN-...）" style="flex:1;padding:7px 10px;border-radius:8px;border:1.5px solid #D8A448;font-family:Consolas,monospace;font-weight:800;font-size:13px;" />
          <button class="btn btn-sm btn-gold" id="btnRedeemGift">🎟 立即兑换</button>
        </div>
      </div>

      <div style="padding:10px;border-radius:12px;background:#EDF8EE;border:1.5px solid var(--leaf);margin-bottom:12px;font-size:11.5px;line-height:1.6;color:#24603A;">
        <b>📱 添加到手机桌面当 App 玩：</b><br/>
        · <b>iPhone (Safari)</b>：点底部「分享 ⬆」→「添加到主屏幕」<br/>
        · <b>安卓 (Chrome/Edge)</b>：点右上角菜单「⋮」→「安装应用 / 添加到主屏幕」
      </div>

      <button class="btn btn-raven" style="width:100%;" id="btnCloseSet">完成关闭</button>
    `);

    document.getElementById('btnCloseSet').onclick = closeModal;
    document.getElementById('btnRedeemGift').onclick = () => {
      const inp = document.getElementById('inpGiftCode');
      const r = engine.redeemGiftCode(inp ? inp.value : '');
      if (r.ok && engine.data.Settings.EnableSound) audio.playOpen(7, false, false);
      showToast(r.message);
      if (r.ok) {
        if (inp) inp.value = '';
        closeModal();
        render();
      }
    };
    document.getElementById('btnTogSound').onclick = () => {
      engine.data.Settings.EnableSound = !engine.data.Settings.EnableSound;
      engine.save();
      showSettingsModal();
    };
    document.getElementById('btnExpJson').onclick = () => {
      const json = engine.exportSaveJson();
      const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `TheLuckyRaven_Save_${Date.now()}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 1500);
      showToast('存档 .json 已导出！可在电脑版「设置 → 导入 .json」直接导入');
    };
    document.getElementById('btnImpJson').onclick = () => {
      const inp = document.getElementById('hiddenFileInput');
      inp.value = '';
      inp.onchange = () => {
        const f = inp.files && inp.files[0];
        if (!f) return;
        const reader = new FileReader();
        reader.onload = () => {
          const r = engine.importSaveText(String(reader.result || ''));
          showToast(r.message);
          if (r.ok) { closeModal(); render(); }
        };
        reader.readAsText(f, 'utf-8');
      };
      inp.click();
    };
    document.getElementById('btnCopyCode').onclick = async () => {
      const code = engine.exportSaveCode();
      try {
        await navigator.clipboard.writeText(code);
        showToast('已复制通用存档码！发微信到电脑或其他手机即可粘贴导入');
      } catch (e) {
        const wrap = document.getElementById('pasteAreaWrap');
        const ta = document.getElementById('pasteSaveTa');
        wrap.classList.remove('hidden');
        ta.value = code;
        ta.select();
        showToast('请长按下方输入框全选复制存档码');
      }
    };
    document.getElementById('btnShowPaste').onclick = () => {
      document.getElementById('pasteAreaWrap').classList.toggle('hidden');
    };
    document.getElementById('btnDoPasteImp').onclick = () => {
      const val = document.getElementById('pasteSaveTa').value;
      const r = engine.importSaveText(val);
      showToast(r.message);
      if (r.ok) { closeModal(); render(); }
    };
  }

  // ==================== 黑金星辉 · 至尊成就殿堂弹窗 ====================
  function showAchievementsModal() {
    const map = engine.getAchievementMap();
    const list = CAT.ACHIEVEMENTS || [];
    const unlockedCnt = Object.keys(map).length;
    const pct = list.length > 0 ? Math.round((unlockedCnt / list.length) * 100) : 0;

    openModal(`
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;">
        <h3 style="font-size:16.5px;color:#FFE48A;letter-spacing:0.4px;">🏆 至尊成就殿堂</h3>
        <button class="btn btn-xs" id="btnCloseAch" style="background:#2A2240;color:#FFE48A;border-color:#D8A438;">关闭</button>
      </div>
      <div class="ach-banner">
        <div style="display:flex;justify-content:space-between;align-items:center;font-size:12.5px;font-weight:800;">
          <span style="color:#FFE48A;">✦ 荣耀星辉进度</span>
          <span style="color:#FFF3C4;">${unlockedCnt} / ${list.length} (${pct}%)</span>
        </div>
        <div class="ach-bar-track"><div class="ach-bar-fill" style="width:${pct}%;"></div></div>
        <div style="font-size:11px;color:#BDB6D6;margin-top:6px;">
          点击已激活勋章可鉴赏精确获得时间与条件，并奏响独一无二的宏大交响 BGM；未激活勋章仅隐藏神秘线索。
        </div>
      </div>
      <div>
        ${list.map((a) => {
          const rec = map[a.id];
          if (rec) {
            return `<div class="ach-card unlocked" data-ach="${a.id}" style="--ach-col:${a.color};--ach-glow:${a.glow};">
              <div class="ach-medal">${esc(a.badge)}</div>
              <div style="flex:1;min-width:0;">
                <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;">
                  <span style="font-size:13.5px;font-weight:900;color:#FFF4D6;">[${a.versionTag || '1.0'}] ${esc(a.name)}</span>
                  <span class="tag-mini" style="background:rgba(244,196,68,0.2);color:${a.glow};border:1px solid ${a.color};">✦ 已觉醒</span>
                </div>
                <div style="font-size:11.5px;color:#CFC9E4;margin-top:3px;line-height:1.45;">${esc(a.lore)}</div>
                <div style="display:flex;justify-content:space-between;align-items:center;margin-top:5px;">
                  <span style="font-size:10.5px;color:${a.glow};font-weight:700;">⏱ ${esc(rec.UnlockedAt || '已激活')}</span>
                  <span style="font-size:10.5px;color:#FFE286;font-weight:800;">🎵 点此鉴赏与奏乐 ›</span>
                </div>
              </div>
            </div>`;
          }
          return `<div class="ach-card locked" data-ach-lock="${a.id}">
            <div class="ach-medal">🔒</div>
            <div style="flex:1;min-width:0;">
              <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;">
                <span style="font-size:13px;font-weight:800;color:#ACA6C4;">[${a.versionTag || '1.0'}] ${esc(a.name)}</span>
                <span class="tag-mini" style="background:#262138;color:#8E88AC;">未激活</span>
              </div>
              <div style="font-size:11.5px;color:#8E88AC;margin-top:4px;line-height:1.45;">神秘线索：${esc(a.lockedHint)}</div>
              <div style="font-size:10px;color:#6E688A;margin-top:4px;">激活条件已封印 · 达成后解锁专属宏大 BGM</div>
            </div>
          </div>`;
        }).join('')}
      </div>
    `, 'ach-hall');

    document.getElementById('btnCloseAch').onclick = closeModal;
    document.querySelectorAll('[data-ach]').forEach((el) => {
      el.onclick = () => {
        const def = CAT.ACHIEVEMENT_BY_ID[el.dataset.ach];
        const rec = map[el.dataset.ach];
        if (def && rec) showAchievementDetailModal(def, rec);
      };
    });
    document.querySelectorAll('[data-ach-lock]').forEach((el) => {
      el.onclick = () => showToast('🔒 该荣耀成就尚未觉醒！请仔细参悟神秘线索，达成后解锁专属宏大交响 BGM！');
    });
  }

  function showAchievementDetailModal(def, rec) {
    if (engine.data.Settings.EnableSound) {
      audio.playAchievementBgm(def.musicStyle);
    }
    openModal(`
      <div style="text-align:center;--ach-col:${def.color};--ach-glow:${def.glow};">
        <div style="font-size:11px;font-weight:800;color:#FFE288;letter-spacing:0.6px;margin-bottom:6px;">✦ 至尊成就已觉醒 · 专属史诗乐章奏响中 ✦</div>
        <div class="ach-detail-medal">${esc(def.badge)}</div>
        <h3 style="font-size:19px;font-weight:900;color:#FFF5D6;margin-bottom:4px;">${esc(def.name)}</h3>
        <div style="font-size:12.5px;color:#D0C9E6;line-height:1.5;">${esc(def.lore)}</div>
        <div class="ach-info-box">
          <div style="color:${def.glow};font-weight:800;margin-bottom:4px;">⏱ 获得时间：${esc(rec.UnlockedAt || '已解锁')}</div>
          <div style="color:#FFE288;font-weight:800;">📜 达成条件：</div>
          <div style="color:#EFEBF9;margin-top:2px;">${esc(def.condition)}</div>
        </div>
        <div style="display:flex;gap:8px;margin-top:12px;">
          <button class="btn" id="btnReplayAchBgm" style="flex:1.15;background:#2C2444;color:#FFE48A;border-color:${def.color};">🎵 重播专属宏大 BGM</button>
          <button class="btn" id="btnBackAchHall" style="flex:0.85;background:${def.color};color:#1B140C;border-color:#FFF0B8;">返回殿堂</button>
        </div>
      </div>
    `, 'ach-hall');

    document.getElementById('btnReplayAchBgm').onclick = () => audio.playAchievementBgm(def.musicStyle);
    document.getElementById('btnBackAchHall').onclick = showAchievementsModal;
  }

  // ==================== 启动初始化与巡逻定时 ====================
  function checkOfflinePatrolAndNotify() {
    const res = engine.settleOfflinePatrol();
    if (res.cycles > 0 && res.boxes.length > 0) {
      const sc = engine.evaluateShowcase();
      const topR = res.boxes.reduce((mx, b) => Math.max(mx, b.RarityValue), 0);
      if (engine.data.Settings.EnableSound) audio.playDrop(topR, sc.HasLaoBing2, sc.HasRuiSet, res.doubleCount > 0);
      showToast(`🐦 渡鸦巡逻 ${res.cycles} 次归来，衔回了 ${res.boxes.length} 个彩色礼盒！`);
      render();
    } else if (res.cycles > 0) {
      updatePatrolAndStepLive();
    }
  }

  function init() {
    // 绑定顶栏与底栏
    const btnMidnight = document.getElementById('btnMidnight');
    if (btnMidnight) btnMidnight.onclick = () => { ui.tab = 'midnight'; render(); };
    const btnPets = document.getElementById('btnPets');
    if (btnPets) btnPets.onclick = () => { ui.tab = 'pets'; render(); };
    const btnDaily = document.getElementById('btnDaily');
    if (btnDaily && window.TLR_CASINO_UI) btnDaily.onclick = () => window.TLR_CASINO_UI.showDailyQuestsModal(engine, getCasinoHelpers());
    const btnAch = document.getElementById('btnAchievements');
    if (btnAch) btnAch.onclick = showAchievementsModal;
    document.getElementById('btnNotice').onclick = showNoticeModal;
    document.getElementById('btnSettings').onclick = showSettingsModal;

    engine.onAchievementUnlocked((def) => {
      if (engine.data.Settings.EnableSound) audio.playAchievementBgm(def.musicStyle);
      showToast(`🏆 荣耀成就觉醒：【${def.name}】！点击顶栏「🏆」鉴赏专属乐章与勋章！`);
      updateChrome();
    });
    document.getElementById('modalRoot').onclick = (e) => {
      if (e.target.id === 'modalRoot') closeModal();
    };
    document.querySelectorAll('#tabBar .tab-item').forEach((btn) => {
      btn.onclick = () => { ui.tab = btn.dataset.tab; render(); };
    });

    // 注册离线 PWA Service Worker
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('./sw.js').catch(() => {});
    }

    // 发放老版本冬季限定（未领则补发）+ 本次 v2.10.0 更新奖励（2 粉盒 + 5 金盒）
    const wMsg = engine.tryClaimV280WinterGift();
    const uMsg = engine.tryClaimCurrentUpdateReward();
    if (uMsg) showToast(uMsg);
    else if (wMsg) showToast(wMsg);

    // 结算离线巡逻
    checkOfflinePatrolAndNotify();
    render();

    // 新版本首次打开或三选一更新奖励未领取时，自动展示公告栏
    if (engine.hasUnseenNotice() || (engine.hasChoiceUpdateReward() && !engine.isCurrentRewardClaimed())) {
      setTimeout(showNoticeModal, 350);
    }

    // 每秒更新巡逻倒计时并自动触发整 5 分钟巡逻结算
    setInterval(() => {
      checkOfflinePatrolAndNotify();
      if (ui.tab === 'gifts') updatePatrolAndStepLive();
    }, 1000);

    // 切回前台时立即结算离线巡逻
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) checkOfflinePatrolAndNotify();
    });
  }

  init();
})();
