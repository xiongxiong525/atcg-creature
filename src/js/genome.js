/* genome.js — 基因组：12 个基因座 × 3 碱基 = 36 bp
 * 规则：密码子第 1 位 = 类型，第 2 位 = 样式变体，第 3 位 = 表达量
 *       TAA / TAG / TGA = 终止密码子 → 该基因沉默；ATG = 起始密码子 → 强表达
 */
(function () {
  'use strict';
  const DNAF = window.DNAF;
  const { BASES, BASE_IDX } = DNAF;

  const EXPR = [0.72, 0.88, 1.0, 1.22];
  const POWER = [0.6, 0.8, 1.0, 1.2];
  const LEVEL_NAMES = ['低表达', '中低表达', '标准表达', '高表达'];
  const STOP = new Set(['TAA', 'TAG', 'TGA']);

  const GENES = [
    {
      id: 'axis', name: '体轴', hint: '身体的对称方式与基本体型',
      types: [
        { n: '单体', plan: 'bilateral' },
        { n: '分节', plan: 'bilateral' },
        { n: '辐射对称', plan: 'radial' },
        { n: '蠕虫', plan: 'worm' },
      ],
      variants: [
        [{ n: '水平' }, { n: '直立' }, { n: '匍匐' }, { n: '拱背' }],
        [{ n: '三节' }, { n: '四节' }, { n: '五节' }, { n: '六节' }],
        [{ n: '伞状' }, { n: '星状' }, { n: '球状' }, { n: '花瓶状' }],
        [{ n: '直线' }, { n: '蜿蜒' }, { n: '螺旋' }, { n: '盘绕' }],
      ],
    },
    {
      id: 'torso', name: '躯干', hint: '躯干的横截面形状与粗细轮廓',
      types: [
        { n: '圆筒', rx: 1.0, ry: 1.0, len: 1.0 },
        { n: '扁平', rx: 1.55, ry: 0.6, len: 1.0 },
        { n: '高耸', rx: 0.72, ry: 1.38, len: 0.95 },
        { n: '球形', rx: 1.15, ry: 1.1, len: 0.72 },
      ],
      variants: [{ n: '匀称' }, { n: '前粗后细' }, { n: '中段膨大' }, { n: '前细后粗' }],
    },
    {
      id: 'head', name: '头部', hint: '头部形态、颈部与吻部',
      types: [{ n: '无头' }, { n: '圆头' }, { n: '楔形头' }, { n: '巨颅' }],
      variants: [{ n: '短颈' }, { n: '长颈' }, { n: '长吻' }, { n: '宽颌' }],
    },
    {
      id: 'vision', name: '视觉', hint: '眼睛的类型、数量与大小',
      types: [{ n: '盲' }, { n: '单眼' }, { n: '复眼' }, { n: '相机眼' }],
      variants: [
        [{ n: '额顶' }, { n: '前置' }, { n: '巨大' }, { n: '柄眼' }],
        [{ n: '一对' }, { n: '两对' }, { n: '三对' }, { n: '柄眼' }],
        [{ n: '一对' }, { n: '两对' }, { n: '三对' }, { n: '柄眼' }],
        [{ n: '一对' }, { n: '广角' }, { n: '望远镜' }, { n: '柄眼' }],
      ],
    },
    {
      id: 'mouth', name: '口器', hint: '取食器官，决定食性与攻击方式',
      types: [{ n: '无口' }, { n: '喙' }, { n: '颚' }, { n: '吸管' }],
      variants: [
        [{ n: '体表吸收' }, { n: '触手摄食' }, { n: '共生藻' }, { n: '渗透营养' }],
        [{ n: '短锥喙' }, { n: '弯钩喙' }, { n: '扁喙' }, { n: '鹦鹉喙' }],
        [{ n: '尖牙' }, { n: '臼齿' }, { n: '巨颚' }, { n: '獠牙' }],
        [{ n: '直管' }, { n: '卷曲' }, { n: '分叉' }, { n: '吸盘' }],
      ],
    },
    {
      id: 'limbs', name: '附肢', hint: '肢体类型：足、鳍、翼或触手',
      types: [{ n: '无附肢' }, { n: '步足' }, { n: '鳍' }, { n: '翼' }],
      variants: [
        [{ n: '无', kind: 'none' }, { n: '纤毛', kind: 'cilia' }, { n: '伪足', kind: 'pseudopod' }, { n: '气囊', kind: 'bladder' }],
        [{ n: '四足', kind: 'leg', pairs: 2 }, { n: '六足', kind: 'leg', pairs: 3 }, { n: '八足', kind: 'leg', pairs: 4 }, { n: '触手', kind: 'tentacle' }],
        [{ n: '胸鳍', kind: 'fin', layout: 0 }, { n: '背鳍', kind: 'fin', layout: 1 }, { n: '扇鳍', kind: 'fin', layout: 2 }, { n: '推进鳍', kind: 'fin', layout: 3 }],
        [{ n: '膜翼', kind: 'wing', layout: 0 }, { n: '羽翼', kind: 'wing', layout: 1 }, { n: '蝠翼', kind: 'wing', layout: 2 }, { n: '蜻蜓翼', kind: 'wing', layout: 3 }],
      ],
    },
    {
      id: 'lshape', name: '肢形', hint: '肢体的粗细、长短与末端结构',
      types: [
        { n: '细长', thick: 0.62, len: 1.15, claw: false },
        { n: '粗壮', thick: 1.5, len: 0.85, claw: false },
        { n: '扁平', thick: 0.85, len: 1.0, claw: false },
        { n: '钩爪', thick: 0.95, len: 1.0, claw: true },
      ],
      variants: [{ n: '短', len: 0.7 }, { n: '中', len: 0.9 }, { n: '长', len: 1.1 }, { n: '极长', len: 1.35 }],
    },
    {
      id: 'tail', name: '尾部', hint: '尾部结构：尾鳍、骨刺、锤尾或尾须',
      types: [{ n: '无尾' }, { n: '尾鳍' }, { n: '骨刺尾' }, { n: '锤尾' }],
      variants: [
        [{ n: '无', len: 0.45 }, { n: '尾锥', len: 0.8 }, { n: '尾须', len: 1.0 }, { n: '鞭毛', len: 1.7 }],
        [{ n: '短', len: 0.7 }, { n: '中', len: 0.95 }, { n: '长', len: 1.2 }, { n: '卷尾', len: 1.2, curl: true }],
        [{ n: '短', len: 0.7 }, { n: '中', len: 0.95 }, { n: '长', len: 1.2 }, { n: '卷尾', len: 1.2, curl: true }],
        [{ n: '短', len: 0.7 }, { n: '中', len: 0.95 }, { n: '长', len: 1.2 }, { n: '卷尾', len: 1.2, curl: true }],
      ],
    },
    {
      id: 'skin', name: '体表', hint: '皮肤衍生物：鳞片、毛发、甲板与棘刺',
      types: [{ n: '光滑' }, { n: '鳞片' }, { n: '毛发' }, { n: '甲板' }],
      variants: [{ n: '稀疏', dens: 0.55 }, { n: '适中', dens: 1.0 }, { n: '致密', dens: 1.6 }, { n: '棘刺', dens: 1.0, spikes: true }],
    },
    {
      id: 'pigment', name: '色素', hint: '体色家族与花纹：纯色、渐变、斑点、条纹',
      types: [{ n: '暖色' }, { n: '绿青' }, { n: '蓝紫' }, { n: '大地' }],
      variants: [
        [{ n: '绯红' }, { n: '橙' }, { n: '金黄' }, { n: '玫粉' }],
        [{ n: '草绿' }, { n: '翠绿' }, { n: '青' }, { n: '薄荷' }],
        [{ n: '天蓝' }, { n: '钴蓝' }, { n: '紫' }, { n: '品红' }],
        [{ n: '褐' }, { n: '岩灰' }, { n: '墨黑' }, { n: '银白' }],
      ],
    },
    {
      id: 'metab', name: '代谢', hint: '能量来源、体温调节与活动节律',
      types: [{ n: '光合自养', diet: 'photo' }, { n: '化能自养', diet: 'chemo' }, { n: '食草', diet: 'herb' }, { n: '食肉', diet: 'carn' }],
      variants: [{ n: '变温' }, { n: '恒温' }, { n: '昼行' }, { n: '夜行' }],
    },
    {
      id: 'neuro', name: '神经', hint: '神经系统复杂度与社会行为',
      types: [{ n: '无神经' }, { n: '神经网' }, { n: '神经节' }, { n: '中枢脑' }],
      variants: [{ n: '独居' }, { n: '群居' }, { n: '领地' }, { n: '共生' }],
    },
  ];

  function decodeGene(def, index, codon) {
    const type = BASE_IDX[codon[0]];
    const variant = BASE_IDX[codon[1]];
    const level = BASE_IDX[codon[2]];
    const vs = Array.isArray(def.variants[0]) ? def.variants[type] : def.variants;
    const out = {
      index: index,
      id: def.id,
      name: def.name,
      hint: def.hint,
      codon: codon,
      type: type,
      variant: variant,
      level: level,
      typeName: def.types[type].n,
      variantName: vs[variant].n,
      levelName: LEVEL_NAMES[level],
      silenced: false,
      boosted: false,
      size: EXPR[level],
      power: POWER[level],
    };
    if (STOP.has(codon)) {
      out.silenced = true;
      out.size = 0;
      out.power = 0;
      out.typeName = '沉默';
      out.variantName = '终止密码子';
      out.levelName = '不表达';
    } else if (codon === 'ATG') {
      out.boosted = true;
      out.size = 1.38;
      out.power = 1.35;
      out.levelName = '强表达';
    }
    return out;
  }

  function decode(seq) {
    const out = [];
    for (let i = 0; i < GENES.length; i++) out.push(decodeGene(GENES[i], i, seq.substr(i * 3, 3)));
    return out;
  }

  function isValidSeq(s) {
    return typeof s === 'string' && /^[ATCG]{36}$/.test(s);
  }

  function randomSeq(rnd) {
    rnd = rnd || Math.random;
    let s = '';
    for (let i = 0; i < DNAF.SEQ_LEN; i++) s += BASES[(rnd() * 4) | 0];
    return s;
  }

  function mutate(seq, n, rnd) {
    rnd = rnd || Math.random;
    const arr = seq.split('');
    n = Math.max(1, n | 0);
    for (let i = 0; i < n; i++) {
      const pos = (rnd() * arr.length) | 0;
      let b;
      do { b = BASES[(rnd() * 4) | 0]; } while (b === arr[pos]);
      arr[pos] = b;
    }
    return arr.join('');
  }

  function crossover(a, b, rnd) {
    rnd = rnd || Math.random;
    const cut = 1 + ((rnd() * (DNAF.GENE_COUNT - 1)) | 0);
    return a.substr(0, cut * 3) + b.substr(cut * 3);
  }

  // 特殊序列（模体）：扫描整条链，允许跨基因座重叠
  const MOTIFS = [
    { m: 'GGGG', id: 'glow', name: '生物发光', desc: '体表长出发光器，黑暗中也能看见' },
    { m: 'ATAT', id: 'sleep', name: '休眠', desc: '可进入低代谢休眠，熬过逆境' },
    { m: 'CCGG', id: 'camo', name: '隐身拟态', desc: '体色随环境改变，融入背景' },
    { m: 'CGCG', id: 'regen', name: '断肢再生', desc: '组织能再生，受伤后可恢复' },
    { m: 'TATA', id: 'fecund', name: '高繁殖力', desc: '启动子增强，繁殖速度大增' },
    { m: 'AATT', id: 'echo', name: '回声定位', desc: '发出声波并听取回声' },
    { m: 'GCGC', id: 'venom', name: '毒腺', desc: '分泌毒素，用于捕猎与自卫' },
    { m: 'TTAA', id: 'symbio', name: '共生', desc: '与微生物共生，拓展食谱' },
    { m: 'CATG', id: 'spore', name: '孢子繁殖', desc: '产生孢子，随风远播' },
    { m: 'ACGT', id: 'apex', name: '黄金序列', desc: '稀有的四碱基排列，各项能力全面提升' },
    { m: 'AAAA', id: 'long', name: '长寿', desc: '端粒保护，衰老缓慢' },
    { m: 'TTTT', id: 'burst', name: '爆发力', desc: '肌肉快速收缩，瞬间加速' },
    { m: 'CCCC', id: 'shell', name: '钙化硬壳', desc: '体表钙化，防御大增' },
    { m: 'TGCA', id: 'magnet', name: '磁感', desc: '感知磁场，用于导航迁徙' },
  ];

  function findMotifs(seq) {
    const found = [];
    for (const mo of MOTIFS) {
      const at = [];
      let i = seq.indexOf(mo.m);
      while (i !== -1) {
        at.push(i);
        i = seq.indexOf(mo.m, i + 1);
      }
      if (at.length) found.push({ id: mo.id, m: mo.m, name: mo.name, desc: mo.desc, at: at });
    }
    return found;
  }

  // 由序列生成可读的拉丁式学名
  const SYL = {
    A: ['a', 'ka', 'la', 'na', 'ra', 'sa'],
    T: ['tu', 'ti', 'te', 'no', 'lu', 'ro'],
    C: ['ki', 'mo', 'se', 'ci', 'pa', 'ne'],
    G: ['go', 'ru', 'ba', 'gi', 'zo', 'da'],
  };
  function nameFromSeq(seq) {
    const r = DNAF.mulberry32(DNAF.hashStr(seq));
    const pick = (i) => SYL[seq[i]][(r() * 6) | 0];
    const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
    const genus = cap(pick(0) + pick(1) + pick(2));
    const species = pick(18) + pick(27) + pick(35);
    return genus + ' ' + species;
  }

  function seqId(seq) {
    return DNAF.hashStr(seq).toString(16).toUpperCase().padStart(8, '0').slice(0, 6);
  }

  DNAF.genome = {
    GENES: GENES,
    EXPR: EXPR,
    LEVEL_NAMES: LEVEL_NAMES,
    MOTIFS: MOTIFS,
    STOP: STOP,
    decode: decode,
    decodeGene: decodeGene,
    isValidSeq: isValidSeq,
    randomSeq: randomSeq,
    mutate: mutate,
    crossover: crossover,
    findMotifs: findMotifs,
    nameFromSeq: nameFromSeq,
    seqId: seqId,
  };
})();
