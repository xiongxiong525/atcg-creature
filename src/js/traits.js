/* traits.js — 表型：基因 → 形态参数 + 生理性状 + 环境适应度 + 演化 */
(function () {
  'use strict';
  const DNAF = window.DNAF;
  const THREE = window.THREE;
  const { clamp, lerp } = DNAF;
  const G = DNAF.genome;

  const LOCO_NAMES = { walk: '行走', swim: '游泳', fly: '飞行', crawl: '爬行', float: '浮游', drift: '漂浮', cilia: '纤毛游动', amoeba: '变形运动' };
  const DIET_NAMES = { photo: '光合自养', chemo: '化能自养', herb: '食草', carn: '食肉' };

  // 身体部位 → 控制它的基因（用于高亮与点击定位）
  const FAMILY_GENES = {
    body: [0, 1, 9],
    head: [2, 11],
    eyes: [3],
    mouth: [4],
    limbs: [5, 6],
    fin: [5, 6],
    tail: [7],
    skin: [8],
    glow: [],
  };

  const ENVS = {
    abyss: {
      name: '深海', desc: '永恒黑暗 · 高压 · 寒冷',
      ideal: { speed: 35, strength: 55, defense: 70, metab: 22, intel: 35, senses: 75 },
      w: { speed: 0.8, strength: 1.0, defense: 1.3, metab: 1.3, intel: 0.6, senses: 1.3 },
      loco: ['swim', 'float', 'drift', 'cilia'],
      diet: ['chemo', 'carn'],
      checks: [
        { label: '耐压体表（光滑 / 鳞片 / 甲板）', test: (p) => [0, 1, 3].indexOf(p.skin.type) >= 0 },
        { label: '不依赖视觉的感知（感知 ≥ 55）', test: (p) => p.traits.senses >= 55 },
        { label: '低代谢（代谢 ≤ 45）', key: true, test: (p) => p.traits.metab <= 45 },
      ],
    },
    reef: {
      name: '珊瑚礁', desc: '阳光充足 · 食物丰富 · 竞争激烈',
      ideal: { speed: 58, strength: 45, defense: 52, metab: 60, intel: 52, senses: 68 },
      w: { speed: 1.2, strength: 0.8, defense: 1.0, metab: 1.0, intel: 0.8, senses: 1.0 },
      loco: ['swim', 'crawl', 'float', 'cilia'],
      diet: ['photo', 'herb', 'carn'],
      checks: [
        { label: '会游泳、浮游或爬行', test: (p) => ['swim', 'float', 'cilia', 'crawl'].indexOf(p.loco) >= 0 },
        { label: '有视觉或强感知（感知 ≥ 50）', test: (p) => p.traits.senses >= 50 },
        { label: '有防御（防御 ≥ 45）', test: (p) => p.traits.defense >= 45 },
      ],
    },
    grass: {
      name: '草原', desc: '开阔 · 阳光充足 · 捕食者众多',
      ideal: { speed: 70, strength: 50, defense: 48, metab: 65, intel: 55, senses: 70 },
      w: { speed: 1.4, strength: 0.9, defense: 0.9, metab: 1.0, intel: 0.8, senses: 1.1 },
      loco: ['walk', 'crawl', 'fly'],
      diet: ['photo', 'herb', 'carn'],
      checks: [
        { label: '有腿或翅膀', key: true, test: (p) => p.limbs.kind === 'leg' || p.limbs.kind === 'wing' },
        { label: '能快速移动（速度 ≥ 60）', test: (p) => p.traits.speed >= 60 },
        { label: '有视觉（感知 ≥ 55）', test: (p) => p.traits.senses >= 55 },
      ],
    },
    sky: {
      name: '天空', desc: '开阔空域 · 无处藏身 · 能耗高',
      ideal: { speed: 85, strength: 28, defense: 32, metab: 80, intel: 60, senses: 80 },
      w: { speed: 1.6, strength: 0.5, defense: 0.7, metab: 1.2, intel: 0.8, senses: 1.2 },
      loco: ['fly'],
      diet: ['photo', 'herb', 'carn'],
      checks: [
        { label: '有翅膀', key: true, test: (p) => p.limbs.kind === 'wing' },
        { label: '体重轻（≤ 8 kg）', test: (p) => p.mass <= 8 },
        { label: '高代谢（代谢 ≥ 60）', test: (p) => p.traits.metab >= 60 },
      ],
    },
    polar: {
      name: '冰原', desc: '极寒 · 食物稀少 · 冰雪覆盖',
      ideal: { speed: 50, strength: 60, defense: 80, metab: 55, intel: 50, senses: 60 },
      w: { speed: 0.9, strength: 1.0, defense: 1.5, metab: 0.9, intel: 0.7, senses: 0.9 },
      loco: ['walk', 'swim', 'fly'],
      diet: ['carn', 'herb', 'chemo'],
      checks: [
        { label: '保温（恒温或毛发）', key: true, test: (p) => p.temp === 1 || p.skin.type === 2 },
        { label: '高防御（防御 ≥ 65）', test: (p) => p.traits.defense >= 65 },
        { label: '有足够力量（力量 ≥ 50）', test: (p) => p.traits.strength >= 50 },
      ],
    },
    desert: {
      name: '沙漠', desc: '酷热 · 缺水 · 昼夜温差大',
      ideal: { speed: 60, strength: 45, defense: 65, metab: 35, intel: 45, senses: 65 },
      w: { speed: 1.1, strength: 0.8, defense: 1.3, metab: 1.3, intel: 0.7, senses: 1.0 },
      loco: ['walk', 'crawl', 'fly'],
      diet: ['photo', 'herb'],
      checks: [
        { label: '保水体表（光滑 / 鳞片 / 甲板）', key: true, test: (p) => [0, 1, 3].indexOf(p.skin.type) >= 0 },
        { label: '低代谢（代谢 ≤ 50）', test: (p) => p.traits.metab <= 50 },
        { label: '有腿或翅膀', test: (p) => p.limbs.kind === 'leg' || p.limbs.kind === 'wing' },
      ],
    },
    volcano: {
      name: '火山', desc: '高温 · 缺氧 · 富含化学能',
      ideal: { speed: 40, strength: 65, defense: 85, metab: 30, intel: 30, senses: 55 },
      w: { speed: 0.7, strength: 1.1, defense: 1.5, metab: 1.1, intel: 0.5, senses: 0.9 },
      loco: ['walk', 'crawl', 'drift', 'amoeba'],
      diet: ['chemo'],
      checks: [
        { label: '化能合成', key: true, test: (p) => p.diet === 'chemo' },
        { label: '耐热体表（鳞片 / 甲板）', test: (p) => p.skin.type === 1 || p.skin.type === 3 },
        { label: '变温', test: (p) => p.temp === 0 },
      ],
    },
  };

  const ENV_KEYS = Object.keys(ENVS);

  function hsl(h, s, l) {
    return new THREE.Color().setHSL((((h % 360) + 360) % 360) / 360, s, l, THREE.SRGBColorSpace);
  }

  function buildPhenotype(seq) {
    const genes = G.decode(seq);
    const axis = genes[0], torso = genes[1], head = genes[2], vision = genes[3], mouth = genes[4], limbs = genes[5];
    const lshape = genes[6], tail = genes[7], skin = genes[8], pigm = genes[9], metab = genes[10], neuro = genes[11];
    const lethal = axis.silenced;

    // ---- 体轴 ----
    const plan = ['bilateral', 'bilateral', 'radial', 'worm'][axis.type];
    const posture = axis.type === 1 ? 0 : axis.variant;
    const folds = axis.type === 2 ? [4, 5, 6, 8][axis.variant] : 1;
    const segments = axis.type === 1 ? axis.variant + 3 : axis.type === 3 ? axis.variant + 9 : 1;
    const upright = plan === 'bilateral' && posture === 1;

    const size = (lethal ? 0.3 : axis.size) * (torso.silenced ? 0.5 : 0.8 + 0.2 * torso.size);
    const tf = torso.type;
    const torsoShape = { rx: [1.0, 1.55, 0.72, 1.15][tf], ry: [1.0, 0.6, 1.38, 1.1][tf], len: [1.0, 1.0, 0.95, 0.72][tf] };
    const baseLen = plan === 'worm' ? 4.2 : plan === 'radial' ? 1.8 : axis.type === 0 ? 2.5 : 3.1;
    const bodyLen = baseLen * torsoShape.len * size * (upright ? 0.74 : 1);
    const girth = 0.5 * (torso.silenced ? 0.55 : torso.size) * size;

    // ---- 头部 ----
    const headPresent = !lethal && !head.silenced && head.type > 0 && plan !== 'radial';
    const headShape = head.type - 1;
    const headR = headPresent ? 0.4 * head.size * size * [1, 0.92, 1.28][headShape] : 0;

    // ---- 视觉 ----
    const eyeType = vision.silenced ? 0 : vision.type;
    const eyePairs = eyeType === 1 ? 1 : [1, 2, 3, 1][vision.variant];
    const eyeStalk = eyeType > 0 && vision.variant === 3 ? 0.55 : 0;
    const eyeBig = eyeType === 1 && vision.variant === 2 ? 1.5 : 1;
    const eyeR = eyeType > 0 ? 0.125 * vision.size * size * eyeBig * (eyeType === 2 ? 1.35 : 1) : 0;

    // ---- 口器 ----
    const mouthType = mouth.silenced ? 0 : mouth.type;
    const mouthSize = mouth.silenced ? 0 : mouth.size * size;

    // ---- 附肢 ----
    let limbKind = 'none', limbPairs = 0, limbLayout = 0;
    if (!lethal && !limbs.silenced) {
      const v = limbs.variant;
      if (limbs.type === 0) limbKind = ['none', 'cilia', 'pseudopod', 'bladder'][v];
      else if (limbs.type === 1) { limbKind = v === 3 ? 'tentacle' : 'leg'; limbPairs = v === 3 ? 0 : v + 2; }
      else if (limbs.type === 2) { limbKind = 'fin'; limbLayout = v; }
      else { limbKind = 'wing'; limbLayout = v; }
    }
    const lsT = lshape.type;
    const shapeThick = lshape.silenced ? 0.5 : [0.62, 1.5, 0.85, 0.95][lsT] * (0.7 + 0.3 * lshape.size);
    const shapeLen = lshape.silenced ? 0.5 : [1.15, 0.85, 1.0, 1.0][lsT] * [0.7, 0.9, 1.1, 1.35][lshape.variant];
    const claw = !lshape.silenced && lsT === 3;
    const limbLen = 1.15 * (limbs.silenced ? 0 : limbs.size) * shapeLen * size;
    const limbRad = 0.085 * shapeThick * size;
    const limbFlat = lsT === 2 && !lshape.silenced;

    // ---- 尾部 ----
    let tailKind = 'none';
    if (!lethal && !tail.silenced) {
      if (tail.type === 0) tailKind = ['none', 'cone', 'cerci', 'whip'][tail.variant];
      else tailKind = ['fin', 'spike', 'club'][tail.type - 1];
    }
    const tailCurl = !tail.silenced && tail.type > 0 && tail.variant === 3;
    const tailLenK = tail.silenced ? 0 : tail.type === 0 ? [0.45, 0.8, 1.0, 1.7][tail.variant] : [0.7, 0.95, 1.2, 1.2][tail.variant];
    const tailLen = 1.25 * tailLenK * (tail.silenced ? 0 : tail.size) * size;

    // ---- 体表 ----
    const skinType = skin.silenced ? 0 : skin.type;
    const skinDens = skin.silenced ? 0.4 : [0.55, 1.0, 1.6, 1.0][skin.variant];
    const skinSpikes = !skin.silenced && skin.variant === 3;
    const skinThick = skin.silenced ? 0.4 : skin.size;

    // ---- 色素 ----
    let hue, sat, light;
    if (pigm.type < 3) {
      hue = [[352, 24, 48, 322], [96, 150, 178, 162], [205, 228, 268, 300]][pigm.type][pigm.variant];
      sat = [0.74, 0.62, 0.68][pigm.type];
      light = 0.52;
    } else {
      hue = [28, 215, 0, 205][pigm.variant];
      sat = [0.46, 0.08, 0.06, 0.08][pigm.variant];
      light = [0.4, 0.52, 0.17, 0.84][pigm.variant];
    }
    let pattern = pigm.level;
    if (pigm.silenced) { sat = 0.05; light = 0.88; pattern = 0; }
    const c1 = hsl(hue, sat, light);
    const c2 = pattern === 1 ? hsl(hue + 40, sat, Math.min(0.8, light + 0.14))
      : pattern === 2 ? hsl(hue + 170, sat * 0.85, light * 0.38)
      : pattern === 3 ? hsl(hue, sat, light * 0.42)
      : c1.clone();
    const belly = hsl(hue, sat * 0.55, Math.min(0.93, light + 0.28));
    const c3 = light < 0.3 ? hsl(hue + 30, 0.5, 0.72) : light > 0.7 ? hsl(35, 0.45, 0.42) : hsl(42, 0.38, 0.84);
    const pigment = { c1: c1, c2: c2, c3: c3, belly: belly, pattern: pattern, hue: hue, sat: sat, light: light };

    // ---- 代谢 / 神经 ----
    const diet = ['photo', 'chemo', 'herb', 'carn'][metab.type];
    const temp = metab.variant === 1 ? 1 : 0;
    const rhythm = [0, 1, 2][metab.variant];
    const metabPower = metab.silenced ? 0 : metab.power;
    const neuroType = neuro.silenced ? 0 : neuro.type;
    const social = neuro.variant;
    const neuroPower = neuro.silenced ? 0 : neuro.power;

    // ---- 运动方式 ----
    let loco;
    if (limbKind === 'wing') loco = 'fly';
    else if (limbKind === 'fin') loco = 'swim';
    else if (limbKind === 'leg') loco = plan === 'radial' ? 'crawl' : 'walk';
    else if (limbKind === 'tentacle') loco = plan === 'radial' && posture !== 1 ? 'float' : 'crawl';
    else if (limbKind === 'cilia') loco = 'cilia';
    else if (limbKind === 'pseudopod') loco = 'amoeba';
    else if (limbKind === 'bladder') loco = 'float';
    else if (plan === 'radial') loco = posture === 0 ? 'float' : posture === 1 ? 'crawl' : 'drift';
    else if (plan === 'worm') loco = 'crawl';
    else loco = tailKind === 'fin' ? 'swim' : 'crawl';

    const ryMax = girth * torsoShape.ry * 1.25;
    let bodyY;
    if (loco === 'walk') bodyY = upright ? limbLen * 0.8 : ryMax * 0.45 + limbLen * (posture === 2 ? 0.28 : 0.55);
    else if (loco === 'swim') bodyY = 1.35;
    else if (loco === 'fly') bodyY = 1.9;
    else if (loco === 'float') bodyY = plan === 'radial' ? 1.0 : 1.25;
    else if (loco === 'drift' || loco === 'cilia') bodyY = plan === 'radial' ? 0.95 : 1.0;
    else bodyY = ryMax * 0.95;
    if (limbKind === 'bladder' && bodyY < 1.0) bodyY = 1.0;

    // ---- 体重 (kg) ----
    const vol = Math.PI * girth * girth * torsoShape.rx * torsoShape.ry * bodyLen * 0.72 * (plan === 'radial' ? 0.6 : plan === 'worm' ? 0.5 : 1);
    let mass = vol * 15.6;
    if (limbKind === 'leg') mass += limbPairs * 2 * limbRad * limbRad * limbLen * 30;
    if (skinType === 3) mass *= 1.25;
    mass = Math.max(0.02, mass);

    // ---- 特殊能力 ----
    const abilities = G.findMotifs(seq);
    const has = (id) => abilities.some((a) => a.id === id);

    // ---- 性状 ----
    const lvl = (g) => (g.silenced ? 0 : g.power);
    const massF = clamp(Math.pow(mass, 0.25), 0.4, 3.5);

    let speed = { walk: 50, swim: 56, fly: 80, crawl: 22, float: 28, drift: 14, cilia: 36, amoeba: 10 }[loco];
    if (limbKind === 'leg' || limbKind === 'fin' || limbKind === 'wing') speed *= 0.7 + 0.3 * lvl(limbs);
    if (limbKind === 'leg') speed += [12, -6, 2, 8][lsT] * (lshape.silenced ? 0.3 : lshape.power) * (limbPairs >= 3 ? 1 : 0.7);
    if (limbKind === 'wing' && limbLayout === 3) speed += 8;
    if (tailKind === 'fin' && (loco === 'swim' || loco === 'fly')) speed += 6;
    if (tailKind === 'club' || tailKind === 'spike') speed -= 4;
    if (upright) speed -= 4;
    speed += (metabPower - 1) * 18;
    if (temp === 1) speed += 6;
    speed /= Math.pow(massF, 0.35);

    let strength = 18 + massF * 16;
    if (mouthType === 2) strength += 20 * lvl(mouth);
    else if (mouthType === 1) strength += 9 * lvl(mouth);
    else if (mouthType === 3) strength += 3;
    if (diet === 'carn') strength += 10;
    if (limbKind === 'leg') strength += (lsT === 1 ? 12 : lsT === 3 ? 9 : 2) * (lshape.silenced ? 0.3 : 1) * lvl(limbs);
    if (tailKind === 'club') strength += 12;
    if (tailKind === 'spike') strength += 8;
    strength *= 0.8 + 0.2 * metabPower;

    let defense = 12 + ([0, 18, 14, 32][skinType] + (skinSpikes ? 14 : 0)) * (0.55 + 0.45 * (skin.silenced ? 0.3 : skin.power));
    defense += Math.min(18, massF * 6);
    if (tailKind === 'club') defense += 6;
    defense *= 0.85 + 0.15 * metabPower;

    let metabRate = { photo: 24, chemo: 20, herb: 56, carn: 66 }[diet] * (0.55 + 0.45 * metabPower);
    if (temp === 1) metabRate += 24;
    if (neuroType === 3) metabRate += 4;
    if (rhythm === 2) metabRate -= 4;
    metabRate /= Math.pow(massF, 0.2);

    let intel = [0, 16, 40, 66][neuroType] * (0.6 + 0.4 * neuroPower);
    if (eyeType === 3) intel += 9;
    else if (eyeType === 2) intel += 4;
    intel += (eyePairs - 1) * 2;
    if (headPresent && headShape === 2) intel += 8;
    if (social === 1 || social === 3) intel += 5;
    if (mouthType === 3) intel -= 3;

    let senses = 10;
    if (eyeType === 3) senses += 24;
    else if (eyeType === 2) senses += 27;
    else if (eyeType === 1) senses += 14;
    senses *= 0.72 + 0.28 * (vision.silenced ? 0.3 : vision.size);
    if (eyeStalk) senses += 8;
    senses += (eyePairs - 1) * 4;
    if (tailKind === 'cerci') senses += 12;
    if (limbKind === 'tentacle') senses += 8;
    if (skinType === 2) senses += 4;
    if (rhythm === 2) senses += 7;
    senses += neuroPower * 7;

    let adapt = 38;
    if (temp === 1) adapt += 9;
    if (diet === 'herb') adapt += 5;
    if (diet === 'carn') adapt -= 4;
    if (skinType === 0) adapt += 4;
    if (social === 1 || social === 3) adapt += 5;
    if (rhythm === 0) adapt += 4;
    adapt += intel * 0.14;
    adapt += clamp((1.6 - massF) * 9, -8, 10);

    let reproMode;
    if (has('spore')) reproMode = '孢子繁殖';
    else if (diet === 'photo' || diet === 'chemo') reproMode = '无性繁殖';
    else if (plan === 'radial') reproMode = '裂殖';
    else if (plan === 'worm' && has('regen')) reproMode = '断裂再生';
    else reproMode = '卵生';
    let repro = 58 - massF * 9 + (metabPower - 1) * 22;
    if (reproMode === '无性繁殖') repro += 12;
    if (reproMode === '裂殖') repro += 8;

    let life = (2.5 + massF * 3.2) * (diet === 'photo' || diet === 'chemo' ? 2.2 : 1) * (temp === 1 ? 1.25 : 1) / (0.75 + 0.25 * metabPower);

    // 特殊序列对性状的影响
    if (has('glow')) senses += 6;
    if (has('sleep')) { adapt += 18; metabRate -= 8; }
    if (has('camo')) defense += 14;
    if (has('regen')) { adapt += 10; repro += 8; life *= 1.2; }
    if (has('fecund')) repro += 25;
    if (has('echo')) senses += 18;
    if (has('venom')) { strength += 10; defense += 6; }
    if (has('symbio')) adapt += 10;
    if (has('burst')) speed += 14;
    if (has('shell')) { defense += 18; mass *= 1.1; }
    if (has('magnet')) { senses += 9; adapt += 6; }
    if (has('long')) life *= 1.7;
    if (has('apex')) {
      speed += 10; strength += 10; defense += 10; intel += 10; senses += 10; adapt += 10; repro += 10;
    }

    const r1 = (x) => clamp(Math.round(x), 1, 99);
    const traits = {
      speed: r1(speed), strength: r1(strength), defense: r1(defense), metab: r1(metabRate),
      intel: r1(intel), senses: r1(senses), adapt: r1(adapt), repro: r1(repro),
    };
    const clutch = clamp(Math.round((reproMode === '无性繁殖' || reproMode === '裂殖' ? 2 : 4) + (26 / Math.pow(massF, 1.6)) * (has('fecund') ? 2 : 1)), 1, 200);
    life = clamp(life, 0.3, 300);

    let dietName = DIET_NAMES[diet];
    if (metab.silenced) dietName = '代谢抑制';
    else if (has('symbio')) dietName = '杂食';

    // ---- 名称 ----
    const name = G.nameFromSeq(seq);
    const common = [];
    common.push(axis.typeName);
    if (eyeType === 1) common.push('独眼');
    else if (eyeType === 2) common.push('复眼');
    else if (eyeType === 3) common.push(eyePairs >= 2 ? '多眼' : '有眼');
    else common.push('盲眼');
    if (limbKind === 'leg') common.push(plan === 'worm' || plan === 'radial' ? '多足' : ['', '二足', '四足', '六足', '八足'][limbPairs]);
    else if (limbKind === 'tentacle') common.push('触手');
    else if (limbKind === 'wing') common.push('有翼');
    else if (limbKind === 'fin') common.push('有鳍');
    common.push(dietName);
    const commonName = common.join('·') + '生物';

    return {
      seq: seq,
      genes: genes,
      lethal: lethal,
      plan: plan,
      posture: posture,
      folds: folds,
      segments: segments,
      upright: upright,
      size: size,
      bodyLen: bodyLen,
      girth: girth,
      bodyY: bodyY,
      torso: { type: tf, profile: torso.variant, rx: torsoShape.rx, ry: torsoShape.ry, len: torsoShape.len, expr: torso.size },
      head: { present: headPresent, shape: headShape, variant: head.variant, r: headR },
      eyes: { type: eyeType, pairs: eyePairs, stalk: eyeStalk, r: eyeR },
      mouth: { type: mouthType, variant: mouth.variant, size: mouthSize },
      limbs: { kind: limbKind, pairs: limbPairs, layout: limbLayout, len: limbLen, rad: limbRad, flat: limbFlat, claw: claw, expr: limbs.silenced ? 0 : limbs.size },
      tail: { kind: tailKind, curl: tailCurl, len: tailLen, rad: tail.silenced ? 0.5 : tail.size },
      skin: { type: skinType, dens: skinDens, spikes: skinSpikes, thick: skinThick },
      pigment: pigment,
      diet: diet,
      dietName: dietName,
      temp: temp,
      rhythm: rhythm,
      neuroType: neuroType,
      social: social,
      loco: loco,
      locoName: LOCO_NAMES[loco],
      mass: mass,
      life: life,
      reproMode: reproMode,
      clutch: clutch,
      traits: traits,
      abilities: abilities,
      glow: has('glow'),
      name: name,
      commonName: commonName,
      id: G.seqId(seq),
    };
  }

  function fitness(p, envKey) {
    const E = ENVS[envKey];
    if (!E) return { score: 0, items: [], traitMatch: 0 };
    if (p.lethal) {
      return { score: 0, traitMatch: 0, items: [{ ok: false, label: '体轴基因被终止密码子沉默，胚胎无法发育' }] };
    }
    let num = 0, den = 0;
    for (const k in E.ideal) {
      const m = 1 - Math.min(1, Math.abs(p.traits[k] - E.ideal[k]) / 70);
      num += E.w[k] * m;
      den += E.w[k];
    }
    const traitMatch = num / den;
    const items = E.checks.map((c) => ({ ok: !!c.test(p), label: c.label }));
    let s = traitMatch * 100;
    const passed = items.filter((i) => i.ok).length;
    s *= [0.55, 0.8, 0.92, 1][passed];
    if (E.checks.some((c) => c.key && !c.test(p))) s *= 0.6; // 关键项不满足：大幅扣分
    const locoOk = E.loco.indexOf(p.loco) >= 0;
    if (!locoOk) s *= 0.7;
    const dietOk = E.diet.indexOf(p.diet) >= 0;
    if (!dietOk) s *= 0.85;
    items.push({ ok: locoOk, label: '运动方式匹配（' + LOCO_NAMES[p.loco] + '）' });
    items.push({ ok: dietOk, label: '食性匹配（' + DIET_NAMES[p.diet] + '）' });
    return { score: clamp(Math.round(s), 1, 99), traitMatch: traitMatch, items: items };
  }

  function habitats(p) {
    if (p.lethal) return [];
    const list = ENV_KEYS.map((k) => ({ key: k, name: ENVS[k].name, score: fitness(p, k).score }));
    list.sort((a, b) => b.score - a.score);
    return list;
  }

  // 自然选择：在指定环境里演化若干代，返回最优个体
  function evolve(startSeq, envKey, gens, popSize, rnd) {
    rnd = rnd || Math.random;
    gens = gens || 24;
    popSize = popSize || 28;
    const startScore = fitness(buildPhenotype(startSeq), envKey).score;
    let pop = [startSeq];
    while (pop.length < popSize) pop.push(G.mutate(startSeq, 2 + ((rnd() * 4) | 0), rnd));
    const hist = [];
    let best = null;
    for (let g = 0; g <= gens; g++) {
      const scored = pop.map((s) => ({ s: s, f: fitness(buildPhenotype(s), envKey).score }));
      scored.sort((a, b) => b.f - a.f);
      best = scored[0];
      hist.push(best.f);
      if (g === gens) break;
      const elites = scored.slice(0, 6).map((x) => x.s);
      const next = elites.slice(0, 2);
      while (next.length < popSize) {
        const a = elites[(rnd() * elites.length) | 0];
        const b = elites[(rnd() * elites.length) | 0];
        let child = G.crossover(a, b, rnd);
        if (rnd() < 0.85) child = G.mutate(child, 1 + ((rnd() * 3) | 0), rnd);
        next.push(child);
      }
      pop = next;
    }
    return { best: best.s, score: best.f, hist: hist, startScore: startScore };
  }

  // 示例物种
  const PRESETS = [
    { name: '鱼', seq: 'AACTCCTACGACCACCACCTCTCCTTCCACGACCTC' },
    { name: '鸟', seq: 'ATCAAATACGACTTCGTGATCTCCCTCACCGTCGCC' },
    { name: '昆虫', seq: 'TACAACTACCACCCCTTCACCACCGTCTTCCACCAC' },
    { name: '水母', seq: 'CACGACAACAACATCTGGACCAACAACCACGACTTC' },
    { name: '猫', seq: 'AACAACTACGACCACTACGTTTGCCTCGCCGTCGCC' },
    { name: '蜗牛', seq: 'GCCGCCTACTGCCTCAACCACAACATCGACCACCAC' },
    { name: '海星', seq: 'CTCTACAACAACAACAACTACAACAGCATCGACTAC' },
    { name: '蜈蚣', seq: 'GACAACTACCACCACTCCACCACCGTCGACGGGCAC' },
  ];

  DNAF.traits = {
    LOCO_NAMES: LOCO_NAMES,
    DIET_NAMES: DIET_NAMES,
    FAMILY_GENES: FAMILY_GENES,
    ENVS: ENVS,
    ENV_KEYS: ENV_KEYS,
    PRESETS: PRESETS,
    hsl: hsl,
    buildPhenotype: buildPhenotype,
    fitness: fitness,
    habitats: habitats,
    evolve: evolve,
  };
})();
