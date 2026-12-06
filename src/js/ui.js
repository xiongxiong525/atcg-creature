/* ui.js — 界面：DNA 拨盘编辑条、基因座列表、性状面板、对话框 */
(function () {
  'use strict';
  const DNAF = window.DNAF;
  const G = DNAF.genome, T = DNAF.traits;
  const { BASES, BASE_IDX, COMPLEMENT, BASE_COLORS } = DNAF;
  const $ = (s) => document.querySelector(s);
  const el = (tag, cls, html) => {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (html !== undefined) e.innerHTML = html;
    return e;
  };
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const mod = (n) => ((n % 4) + 4) % 4;
  const DIAL_H = 36;
  const fmtMass = (kg) => (kg < 1 ? Math.round(kg * 1000) + ' g' : kg < 10 ? kg.toFixed(1) + ' kg' : kg < 1000 ? Math.round(kg) + ' kg' : (kg / 1000).toFixed(2) + ' t');
  const fmtLife = (y) => (y < 1 ? Math.round(y * 12) + ' 个月' : y < 10 ? y.toFixed(1) + ' 年' : Math.round(y) + ' 年');
  const TRAITS = [['speed', '速度'], ['strength', '力量'], ['defense', '防御'], ['metab', '代谢'], ['intel', '智力'], ['senses', '感知'], ['adapt', '适应'], ['repro', '繁殖']];

  const UI = { app: null, dials: [], codons: [], genes: [], traits: [], hot: -1, toastTimer: 0, spinning: false, lastEvo: null };

  // ---------- 构建 ----------
  function buildGeneList() {
    const ol = $('#geneList');
    G.GENES.forEach((def, gi) => {
      const li = el('li', 'gene');
      li.innerHTML = '<div class="g-top"><i>' + String(gi + 1).padStart(2, '0') + '</i><b>' + def.name + '</b><span class="pill"></span></div>' +
        '<div class="g-desc"></div><div class="g-bar"><span></span></div>';
      li.title = def.hint;
      li.addEventListener('mouseenter', () => UI.hoverGene(gi));
      li.addEventListener('mouseleave', () => UI.hoverGene(-1));
      li.addEventListener('click', () => UI.focusGene(gi));
      ol.appendChild(li);
      UI.genes.push({ el: li, pill: li.querySelector('.pill'), desc: li.querySelector('.g-desc'), bar: li.querySelector('.g-bar span') });
    });
  }

  function buildStrand() {
    const wrap = $('#codons');
    G.GENES.forEach((def, gi) => {
      const g = el('div', 'codon');
      const lab = el('div', 'codon-label', '<i>' + (gi + 1) + '</i>' + def.name);
      const row = el('div', 'dial-row');
      for (let k = 0; k < 3; k++) {
        const pos = gi * 3 + k;
        const d = el('div', 'dial');
        d.tabIndex = 0;
        d.dataset.pos = pos;
        d.setAttribute('role', 'slider');
        d.setAttribute('aria-label', def.name + ' 第 ' + (k + 1) + ' 位碱基');
        const roller = el('div', 'roller', '<span class="b p"></span><span class="b c"></span><span class="b n"></span>');
        d.appendChild(roller);
        const st = { el: d, roller: roller, pos: pos, gene: gi, off: 0, frac: 0, dragging: false, spinning: false };
        UI.dials.push(st);
        row.appendChild(d);
        bindDial(st);
      }
      const comp = el('div', 'comp-row', '<span class="comp"></span><span class="comp"></span><span class="comp"></span>');
      g.appendChild(lab); g.appendChild(row); g.appendChild(comp);
      g.addEventListener('mouseenter', () => UI.hoverGene(gi));
      g.addEventListener('mouseleave', () => UI.hoverGene(-1));
      wrap.appendChild(g);
      UI.codons.push({ el: g, comps: Array.from(comp.children) });
    });
  }

  function renderDial(st) {
    const idx = mod(st.off);
    const b = BASES[idx];
    const sp = st.roller.children;
    sp[0].textContent = BASES[(idx + 3) % 4];
    sp[1].textContent = b;
    sp[2].textContent = BASES[(idx + 1) % 4];
    st.el.style.setProperty('--c', BASE_COLORS[b]);
    if (!st.dragging) st.roller.style.transform = 'translateY(0)';
    return b;
  }

  function stepDial(st, dir) {
    st.off += dir;
    const idx = mod(st.off);
    st.frac = 0;
    renderDial(st);
    st.roller.style.transition = 'none';
    st.roller.style.transform = 'translateY(' + dir * DIAL_H + 'px)';
    void st.roller.offsetWidth;
    st.roller.style.transition = 'transform .14s ease-out';
    st.roller.style.transform = 'translateY(0)';
    UI.app.setBase(st.pos, BASES[idx]);
    UI.app.commit();
    DNAF.audio.base(idx);
    if (navigator.vibrate) navigator.vibrate(6);
  }

  function bindDial(st) {
    const d = st.el;
    let startY = 0, startOff = 0, moved = false, pid = null;
    d.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      if (st.spinning) return;
      pid = e.pointerId;
      try { d.setPointerCapture(pid); } catch (_) {}
      st.dragging = true;
      startY = e.clientY;
      startOff = st.off;
      moved = false;
      st.roller.style.transition = 'none';
      d.classList.add('active');
      e.preventDefault();
    });
    d.addEventListener('pointermove', (e) => {
      if (!st.dragging || e.pointerId !== pid) return;
      const dy = startY - e.clientY;
      if (Math.abs(dy) > 4) moved = true;
      const off = startOff + dy / DIAL_H;
      st.frac = off - Math.round(off);
      const k = Math.round(off);
      if (k !== st.off) {
        st.off = k;
        const idx = mod(k);
        UI.app.setBase(st.pos, BASES[idx]);
        DNAF.audio.base(idx);
        if (navigator.vibrate) navigator.vibrate(6);
      }
      st.roller.style.transform = 'translateY(' + -st.frac * DIAL_H + 'px)';
      e.preventDefault();
    });
    const end = (e) => {
      if (!st.dragging || e.pointerId !== pid) return;
      st.dragging = false;
      d.classList.remove('active');
      try { d.releasePointerCapture(pid); } catch (_) {}
      pid = null;
      if (!moved) stepDial(st, 1);
      else {
        st.frac = 0;
        st.roller.style.transition = 'transform .12s ease-out';
        st.roller.style.transform = 'translateY(0)';
        UI.app.commit();
      }
    };
    d.addEventListener('pointerup', end);
    d.addEventListener('pointercancel', end);
    d.addEventListener('wheel', (e) => { e.preventDefault(); if (!st.spinning) stepDial(st, e.deltaY > 0 ? 1 : -1); }, { passive: false });
    d.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowUp' || e.key === 'ArrowRight') { e.preventDefault(); if (!st.spinning) stepDial(st, 1); }
      else if (e.key === 'ArrowDown' || e.key === 'ArrowLeft') { e.preventDefault(); if (!st.spinning) stepDial(st, -1); }
    });
    d.addEventListener('focus', () => UI.hoverGene(st.gene));
    d.addEventListener('blur', () => UI.hoverGene(-1));
  }

  function buildTraits() {
    const box = $('#traits');
    TRAITS.forEach((t) => {
      const row = el('div', 'tr', '<span>' + t[1] + '</span><div class="bar"><i></i></div><b>0</b>');
      box.appendChild(row);
      UI.traits.push({ key: t[0], bar: row.querySelector('i'), num: row.querySelector('b') });
    });
  }

  function buildEnvChips() {
    const box = $('#envChips');
    const mk = (key, name) => {
      const b = el('button', '', name);
      b.dataset.env = key;
      b.addEventListener('click', () => UI.app.setEnv(key));
      box.appendChild(b);
    };
    mk('auto', '自动');
    T.ENV_KEYS.forEach((k) => mk(k, T.ENVS[k].name));
  }

  function buildHelp() {
    const tb = $('#codeTable');
    let h = '<thead><tr><th>基因座</th>' + BASES.map((b) => '<th><em style="color:' + BASE_COLORS[b] + '">' + b + '</em>类型（样式）</th>').join('') + '</tr></thead><tbody>';
    G.GENES.forEach((def) => {
      h += '<tr><td>' + def.name + '</td>' + def.types.map((t, i) => {
        const vs = Array.isArray(def.variants[0]) ? def.variants[i] : def.variants;
        return '<td><em style="color:' + BASE_COLORS[BASES[i]] + '">' + BASES[i] + '</em>' + t.n + '<br><span style="color:var(--faint)">' + vs.map((v) => v.n).join(' / ') + '</span></td>';
      }).join('') + '</tr>';
    });
    tb.innerHTML = h + '</tbody>';
    $('#motifList').innerHTML = G.MOTIFS.map((m) => '<div><code>' + m.m + '</code><b>' + m.name + '</b> ' + m.desc + '</div>').join('');
    const pl = $('#presetList');
    T.PRESETS.forEach((p) => {
      const b = el('button', 'btn', p.name);
      b.addEventListener('click', () => { UI.app.setSequence(p.seq); UI.app.commit(); $('#dlgHelp').close(); });
      pl.appendChild(b);
    });
  }

  function bindButtons() {
    const app = UI.app;
    $('#btnRandom').addEventListener('click', () => UI.spinRandom());
    $('#btnMutate').addEventListener('click', () => app.mutate());
    $('#btnEvolve').addEventListener('click', () => UI.evolve());
    $('#btnUndo').addEventListener('click', () => app.undo());
    $('#btnRedo').addEventListener('click', () => app.redo());
    $('#btnSave').addEventListener('click', () => UI.save());
    $('#btnGallery').addEventListener('click', () => UI.openGallery());
    $('#btnShare').addEventListener('click', () => UI.share());
    $('#btnHelp').addEventListener('click', () => $('#dlgHelp').showModal());
    const snd = $('#btnSound');
    const paintSound = () => snd.classList.toggle('off', !DNAF.audio.enabled);
    snd.addEventListener('click', () => {
      DNAF.audio.enabled = !DNAF.audio.enabled;
      try { localStorage.setItem('dna-forge-sound', DNAF.audio.enabled ? '1' : '0'); } catch (_) {}
      paintSound();
      if (DNAF.audio.enabled) DNAF.audio.play('tick');
    });
    try { DNAF.audio.enabled = localStorage.getItem('dna-forge-sound') !== '0'; } catch (_) {}
    paintSound();
    document.querySelectorAll('dialog').forEach((d) => {
      d.addEventListener('click', (e) => { if (e.target === d) d.close(); });
      d.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', () => d.close()));
    });
    $('#evAdopt').addEventListener('click', () => {
      const r = UI.lastEvo;
      if (!r) return;
      app.setSequence(r.best);
      app.commit();
      $('#dlgEvolve').close();
      UI.toast('已采纳演化 ' + r.gens + ' 代后的最优个体');
    });
  }

  function bindKeys() {
    window.addEventListener('keydown', (e) => {
      if (document.querySelector('dialog[open]')) return;
      const tag = e.target && e.target.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      const k = e.key.toLowerCase();
      if ((e.ctrlKey || e.metaKey) && k === 'z') { e.preventDefault(); if (e.shiftKey) UI.app.redo(); else UI.app.undo(); return; }
      if ((e.ctrlKey || e.metaKey) && k === 'y') { e.preventDefault(); UI.app.redo(); return; }
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const onBtn = e.target && e.target.closest && e.target.closest('button, .dial');
      if (k === ' ' && !onBtn) { e.preventDefault(); UI.spinRandom(); }
      else if (k === 'm') UI.app.mutate();
      else if (k === 'e') UI.evolve();
      else if (k === 's') UI.save();
      else if (k === 'h' || k === '?') $('#dlgHelp').showModal();
    });
  }

  // ---------- 渲染 ----------
  UI.render = function () {
    const app = UI.app, p = app.pheno, seq = app.seq;
    if (!p) return;
    $('#spName').textContent = p.name;
    $('#spId').textContent = '#' + p.id;
    $('#spCommon').textContent = p.commonName;
    $('#seqText').textContent = seq.replace(/(.{3})/g, '$1 ').trim();
    for (const st of UI.dials) {
      if (!st.dragging && !st.spinning) st.off = BASE_IDX[seq[st.pos]];
      const b = renderDial(st);
      const c = UI.codons[st.gene].comps[st.pos % 3];
      c.textContent = COMPLEMENT[b];
      c.style.setProperty('--c', BASE_COLORS[COMPLEMENT[b]]);
      c.className = 'comp ' + (b === 'A' || b === 'T' ? 'b2' : 'b3');
    }
    p.genes.forEach((g, i) => {
      const cd = UI.codons[i];
      cd.el.classList.toggle('stop', g.silenced);
      cd.el.classList.toggle('boost', g.boosted);
      const row = UI.genes[i];
      row.pill.innerHTML = g.codon.split('').map((b) => '<em style="--c:' + BASE_COLORS[b] + '">' + b + '</em>').join('');
      row.desc.innerHTML = esc(g.typeName + ' · ' + g.variantName) + ' · <span class="lv">' + esc(g.levelName) + '</span>';
      row.bar.style.width = Math.round(Math.min(1, g.size / 1.38) * 100) + '%';
      row.el.classList.toggle('sil', g.silenced);
      row.el.classList.toggle('bst', g.boosted);
    });
    if (p.lethal) {
      ['pfMass', 'pfLife', 'pfLoco', 'pfDiet', 'pfTemp', 'pfRepro', 'pfHab'].forEach((id) => { $('#' + id).textContent = '—'; });
    } else {
      const hab = T.habitats(p);
      $('#pfMass').textContent = fmtMass(p.mass);
      $('#pfLife').textContent = '约 ' + fmtLife(p.life);
      $('#pfLoco').textContent = p.locoName;
      $('#pfDiet').textContent = p.dietName;
      $('#pfTemp').textContent = (p.temp ? '恒温' : '变温') + (p.rhythm === 1 ? ' · 昼行' : p.rhythm === 2 ? ' · 夜行' : '');
      const egg = p.reproMode === '卵生' || p.reproMode === '孢子繁殖';
      $('#pfRepro').textContent = p.reproMode + ' · ' + (egg ? '每胎 ' : '每次 ') + p.clutch + ' 个';
      $('#pfHab').textContent = hab.slice(0, 2).map((h) => h.name + ' ' + h.score + '%').join(' · ');
    }
    for (const t of UI.traits) {
      const v = p.lethal ? 0 : p.traits[t.key];
      t.bar.style.width = v + '%';
      t.num.textContent = v;
    }
    const ab = $('#abilities');
    if (p.abilities.length) {
      ab.innerHTML = p.abilities.map((a) => '<div class="ab"><span class="motif">' + a.m + '</span><div><b>' + a.name + '</b><p>' + a.desc + '</p></div></div>').join('');
    } else {
      ab.innerHTML = '<p class="none">未发现特殊序列。在链里凑出 GGGG、ATAT、ACGT 等 4 碱基组合即可解锁能力。</p>';
    }
    const envKey = app.resolvedEnv, E = T.ENVS[envKey];
    document.querySelectorAll('#envChips button').forEach((b) => b.classList.toggle('on', b.dataset.env === app.envKey));
    const f = T.fitness(p, envKey);
    const C = 163.4;
    const arc = $('#fitArc');
    arc.style.strokeDashoffset = (C * (1 - f.score / 100)).toFixed(1);
    const col = f.score >= 70 ? 'var(--good)' : f.score >= 45 ? 'var(--warn)' : 'var(--bad)';
    arc.style.stroke = col;
    $('#fitNum').textContent = f.score + '%';
    $('#fitNum').style.color = col;
    $('#fitLabel').textContent = E.name + ' · 适应度';
    $('#fitChecks').innerHTML = f.items.map((it) => '<li class="' + (it.ok ? 'ok' : '') + '">' + esc(it.label) + '</li>').join('');
    $('#hudEnv').innerHTML = E.name + ' · 适应度 <b>' + f.score + '%</b>' + (app.envKey === 'auto' ? '<br><span style="opacity:.6">自动匹配栖息地</span>' : '');
    $('#btnUndo').disabled = !app.history.length;
    $('#btnRedo').disabled = !app.future.length;
  };

  // ---------- 交互 ----------
  UI.hoverGene = function (gi) {
    UI.hot = gi;
    UI.app.setHighlight(gi);
    UI.genes.forEach((g, i) => g.el.classList.toggle('hot', i === gi));
    UI.codons.forEach((c, i) => c.el.classList.toggle('hot', i === gi));
  };

  UI.focusGene = function (gi) {
    const row = UI.genes[gi].el;
    row.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    row.classList.remove('flash');
    void row.offsetWidth;
    row.classList.add('flash');
    UI.hoverGene(gi);
    clearTimeout(UI.focusTimer);
    UI.focusTimer = setTimeout(() => UI.hoverGene(-1), 1800);
  };

  UI.toast = function (msg) {
    const t = $('#toast');
    t.textContent = msg;
    t.classList.add('on');
    clearTimeout(UI.toastTimer);
    UI.toastTimer = setTimeout(() => t.classList.remove('on'), 2200);
  };

  UI.spinRandom = function () {
    if (UI.spinning) return;
    const app = UI.app;
    const target = G.randomSeq();
    UI.spinning = true;
    let left = UI.dials.length;
    DNAF.audio.play('random');
    UI.dials.forEach((st, i) => {
      const delay = 60 + i * 26 + Math.random() * 60;
      const dur = 520 + Math.random() * 260;
      const t0 = performance.now() + delay;
      let last = 0;
      st.spinning = true;
      st.el.classList.add('active');
      const tick = (now) => {
        if (now < t0) { requestAnimationFrame(tick); return; }
        const k = (now - t0) / dur;
        if (k >= 1) {
          st.spinning = false;
          st.el.classList.remove('active');
          st.off = BASE_IDX[target[st.pos]];
          renderDial(st);
          app.setBase(st.pos, target[st.pos]);
          if (--left === 0) { app.commit(); UI.spinning = false; }
          return;
        }
        if (now - last > 40 + 120 * k * k) { last = now; st.off += 1; renderDial(st); }
        requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    });
  };

  UI.save = function () {
    const ok = UI.app.save();
    UI.toast(ok ? '已存入图鉴：' + UI.app.pheno.name : '图鉴已满或浏览器存储不可用');
    if (ok) DNAF.audio.play('save');
  };

  UI.openGallery = function () {
    const list = UI.app.galleryLoad();
    $('#galCount').textContent = list.length ? list.length + ' 个物种' : '';
    const grid = $('#galGrid');
    grid.innerHTML = '';
    if (!list.length) grid.innerHTML = '<div class="gal-empty">还没有收藏。搓出满意的生物后点「存图鉴」。</div>';
    list.forEach((it) => {
      const card = el('div', 'gal-card', '<img alt="" src="' + it.thumb + '"><button class="del" title="删除">×</button><div class="meta"><b>' + esc(it.name) + '</b><span>' + esc(it.common) + '</span></div>');
      card.querySelector('.del').addEventListener('click', (e) => { e.stopPropagation(); UI.app.galleryRemove(it.id); UI.openGallery(); });
      card.addEventListener('click', () => { UI.app.loadEntry(it); $('#dlgGallery').close(); });
      grid.appendChild(card);
    });
    const dlg = $('#dlgGallery');
    if (!dlg.open) dlg.showModal();
  };

  UI.share = function () {
    const url = UI.app.shareUrl();
    const done = () => UI.toast('分享链接已复制到剪贴板');
    const fallback = () => {
      const ta = document.createElement('textarea');
      ta.value = url;
      document.body.appendChild(ta);
      ta.select();
      try { document.execCommand('copy'); done(); } catch (_) { UI.toast('复制失败，请手动复制地址栏链接'); }
      ta.remove();
    };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(url).then(done, fallback);
    else fallback();
  };

  function drawSpark(hist) {
    const svg = $('#evSpark');
    const W = 320, H = 96, pad = 8;
    if (!hist.length) { svg.innerHTML = ''; return; }
    const n = Math.max(1, hist.length - 1);
    const pts = hist.map((v, i) => [pad + (i / n) * (W - pad * 2), H - pad - (v / 100) * (H - pad * 2)]);
    const line = pts.map((p) => p[0].toFixed(1) + ',' + p[1].toFixed(1)).join(' ');
    const area = pts[0][0].toFixed(1) + ',' + (H - pad) + ' ' + line + ' ' + pts[pts.length - 1][0].toFixed(1) + ',' + (H - pad);
    const last = pts[pts.length - 1];
    svg.innerHTML = '<defs><linearGradient id="sg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#8f7bff" stop-opacity=".55"/><stop offset="1" stop-color="#8f7bff" stop-opacity="0"/></linearGradient></defs>' +
      '<polygon points="' + area + '" fill="url(#sg)"/><polyline points="' + line + '" fill="none" stroke="#5ad1ff" stroke-width="2" stroke-linejoin="round"/>' +
      '<circle cx="' + last[0].toFixed(1) + '" cy="' + last[1].toFixed(1) + '" r="3.5" fill="#fff"/>';
  }

  UI.evolve = function () {
    const app = UI.app;
    const envKey = app.resolvedEnv, gens = 24;
    const dlg = $('#dlgEvolve');
    $('#evEnv').textContent = '环境：' + T.ENVS[envKey].name;
    $('#evGens').textContent = gens;
    $('#evStart').textContent = '...';
    $('#evBest').textContent = '...';
    $('#evGen').textContent = '0';
    $('#evAdopt').disabled = true;
    $('#evDiff').innerHTML = '';
    UI.lastEvo = null;
    drawSpark([]);
    if (!dlg.open) dlg.showModal();
    DNAF.audio.play('evolve');
    const before = app.pheno;
    app.evolveAsync(envKey, gens, (hist, g) => {
      $('#evGen').textContent = g;
      $('#evBest').textContent = hist[hist.length - 1] + '%';
      drawSpark(hist);
    }, (res) => {
      UI.lastEvo = res;
      $('#evStart').textContent = res.startScore + '%';
      $('#evBest').textContent = res.score + '%';
      $('#evAdopt').disabled = false;
      const after = T.buildPhenotype(res.best);
      $('#evDiff').innerHTML = TRAITS.map((t) => {
        const a = before.lethal ? 0 : before.traits[t[0]], b = after.lethal ? 0 : after.traits[t[0]];
        const cls = b > a ? 'up' : b < a ? 'down' : '';
        return '<div class="' + cls + '">' + t[1] + ' ' + a + ' → <b>' + b + '</b></div>';
      }).join('');
    });
  };

  UI.showPopover = function (x, y, family) {
    const genes = T.FAMILY_GENES[family] || [];
    const pop = $('#popover');
    if (!genes.length) { pop.classList.remove('on'); return; }
    pop.innerHTML = '<span class="ttl">控制这个部位的基因</span>' + genes.map((gi) => '<button data-g="' + gi + '">' + (gi + 1) + ' ' + G.GENES[gi].name + '</button>').join('');
    pop.classList.add('on');
    const r = $('#stageArea').getBoundingClientRect();
    const w = pop.offsetWidth, h = pop.offsetHeight;
    let left = x - r.left + 12, top = y - r.top + 12;
    if (left + w > r.width - 6) left = r.width - w - 6;
    if (top + h > r.height - 6) top = y - r.top - h - 12;
    pop.style.left = Math.max(6, left) + 'px';
    pop.style.top = Math.max(6, top) + 'px';
    pop.querySelectorAll('button').forEach((b) => b.addEventListener('click', () => { UI.focusGene(+b.dataset.g); pop.classList.remove('on'); }));
  };

  UI.hidePopover = function () { $('#popover').classList.remove('on'); };

  UI.init = function (app) {
    UI.app = app;
    buildGeneList();
    buildStrand();
    buildTraits();
    buildEnvChips();
    buildHelp();
    bindButtons();
    bindKeys();
    app.onChange(() => UI.render());
    if (window.ResizeObserver) new ResizeObserver(() => app.resize()).observe($('#stageArea'));
  };

  DNAF.ui = UI;
})();
