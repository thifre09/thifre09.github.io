/*
 * ThifreVTT: todo o código da mesa. O src/pages/thifreVTT/thifreVTT.html tem só a estrutura e o estilo.
 *
 * Cada parte é uma função vtt...(root) que pendura um objeto em window (E, S, M, D, U...). A ordem importa, porque cada
 * uma usa as anteriores: ela está em vttLiga(), no fim do arquivo. As partes estão escritas nessa mesma ordem.
 *
 * De fora vêm só o global.ts e o auth.ts (em vttConta). Eles entram por import() e não no topo do arquivo: o Supabase
 * vem da internet, e com o import no topo a mesa nem abriria quando ele falhasse.
 */

/*
 * Tipos do conteúdo personalizado da mesa (classes, raças, magias...).
 *
 * Definição x instância:
 * - Entidade mora na campanha (camp.conteudo) e descreve o que existe no sistema.
 * - ContPers mora no personagem (char.cont) e guarda só QUAIS entidades ele tem, os níveis e as escolhas.
 * - Resultado nunca é gravado: vttMotor calcula na hora, a partir dos dois.
 */

/** Objetos da mesa (motor, campanha, fichas) que vêm dos scripts do HTML, sem tipo. */
type Solto = any;

interface Condicoes {
  mode: "all" | "any";
  list: Solto[];
}

/** Uma ação da característica: o que ela dá ou muda. O tipo `t` é uma chave de C.CONCEDE. */
interface Concessao {
  id: string;
  t: string;
  [campo: string]: Solto;
}

interface Caracteristica {
  id: string;
  name: string;
  desc: string;
  /** Nível em que chega: o da classe, ou o do personagem em categorias sem nível próprio. */
  n: number;
  g: Concessao[];
  req?: Condicoes;
  /** Ids de características anteriores que esta substitui. */
  troca?: string[];
  /** Características com a mesma chave contam uma vez só, mesmo vindas de classes diferentes. */
  unica?: string;
  /** "primeira": só se esta foi a primeira classe. "outra": só ao entrar por multiclasse. */
  so?: "" | "primeira" | "outra";
}

interface Entidade {
  id: string;
  cat: string;
  name: string;
  desc: string;
  icon?: string;
  img?: string | null;
  /** Nome livre para organizar e filtrar (ex.: "Magias de mago"). */
  grupo?: string;
  /** Entidade principal: a classe da subclasse, a raça da sub-raça. */
  pai?: string;
  pac?: string;
  req?: Condicoes;
  reqMulti?: Condicoes;
  repete?: boolean;
  niveis?: number;
  vida?: { d: string; f: string; p: string };
  /** Colunas livres da tabela de progressão; o valor vale até a próxima linha preenchida. */
  cols?: { id: string; name: string; v: (number | string)[] }[];
  feats: Caracteristica[];
  acao?: Solto;
}

interface Categoria {
  id: string;
  name: string;
  um: string;
  icon: string;
  /** Tem níveis próprios, como uma classe. */
  niveis?: boolean;
  /** Categoria da entidade principal. */
  pai?: string;
  /** Cada personagem só tem uma. Com `pai`, uma por entidade principal. */
  uma?: boolean;
  /** Só entra em quem já tem a principal, e usa o nível dela. */
  exigePai?: boolean;
  /** Pode ter uma ação para usar na mesa. */
  acao?: boolean;
}

interface ConfigConteudo {
  multi: boolean;
  multiMax: number;
  multiReq: "nova" | "sempre" | "nunca";
  multiAtual: boolean;
  nivelMax: number;
  nivelAuto: boolean;
  vida: "troca" | "soma";
  hpMode: "media" | "rola" | "max";
  reqPerde: "mantem" | "suspende";
  trava: boolean;
  jogPoe: boolean;
  jogSobe: boolean;
  jogEscolhe: boolean;
}

interface Instancia {
  id: string;
  n: number;
  /** Dado de vida rolado em cada nível, quando o sistema rola. */
  hp?: number[];
}

interface ContPers {
  ents: Instancia[];
  /** Escolhas feitas: "entidade.concessão" → ids escolhidos, ou pontos por atributo. */
  esc: Record<string, Solto>;
  /** Requisitos livres que o mestre confirmou. */
  ok?: Record<string, boolean>;
  /** Recursos que a ficha já tinha antes de o conteúdo dar. */
  tinha?: string[];
  hist?: { t: number; x: string }[];
}

interface Posse {
  e: Entidade;
  n: number;
  /** Chave da posse: o id, com ~2, ~3... nas entidades que repetem. */
  k: string;
  via: string;
  primeira: boolean;
  inst?: Instancia;
}

interface EscolhaAtiva {
  key: string;
  g: Concessao;
  p: Posse;
  f: Caracteristica;
  n: number;
  val: Solto;
  falta: number;
}

interface Resultado {
  ents: Map<string, Posse>;
  posses: Posse[];
  feats: { f: Caracteristica; p: Posse; key: string }[];
  bloq: { f: Caracteristica; p: Posse; falta: string }[];
  fontes: Solto[];
  acoes: Solto[];
  melhoras: Solto[];
  tira: Set<string>;
  trocadas: Set<string>;
  vars: Map<string, string[]>;
  imune: Set<string>;
  resist: Map<string, number>;
  effs: string[];
  libera: Map<string, string[]>;
  esc: EscolhaAtiva[];
  vida: { p: Posse; n: number }[];
  sumidas: string[];
  s: string;
}

/** Ligação com a conta do site. A mesa espera por window.vttNuvem. */
interface NuvemVTT {
  usuario(): Promise<string | null>;
  carregar(id: string): Promise<unknown>;
  salvar(id: string, dados: unknown): Promise<void>;
  nomeDaConta(): Promise<string | null>;
  guardaImagens(): Promise<boolean>;
}

interface Window {
  vttNuvem?: NuvemVTT;
  vttNuvemPronta?: (nuvem: NuvemVTT) => void;
  [global: string]: Solto;
}

/* Geometria do tabuleiro: distâncias, linha de visão, luz, áreas e caminhos.
   Unidade: casas do grid. Não usa DOM. */
function vttGeo(root: Solto) {
  'use strict';
  const G: Solto = {};
  const EPS = 1e-9;

  G.center = (c: Solto) => ({ x: c.x + (c.size || 1) / 2, y: c.y + (c.size || 1) / 2 });
  G.cellsOf = (c: Solto) => { const o = [], s = Math.max(1, Math.round(c.size || 1)), x = Math.round(c.x), y = Math.round(c.y); for (let j = 0; j < s; j++)for (let i = 0; i < s; i++)o.push([x + i, y + j]); return o };
  /* vão entre duas peças, em casas, na horizontal e na vertical (vizinhas = 1) */
  G.gap = (a: Solto, b: Solto) => { const as = (a.size || 1) - 1, bs = (b.size || 1) - 1; return [Math.max(0, b.x - (a.x + as), a.x - (b.x + bs)), Math.max(0, b.y - (a.y + as), a.y - (b.y + bs))] };
  /* vão na vertical: alt é a altura da base da peça, em casas (0 = chão). Uma peça ocupa tantas casas para cima quanto o tamanho dela */
  G.vgap = (a: Solto, b: Solto) => { const p = +a.alt || 0, q = +b.alt || 0; return Math.max(0, q - (p + (a.size || 1) - 1), p - (q + (b.size || 1) - 1)) };
  /* forma de medir padrão: diagonal vale 1. As outras vêm de E.metric, com o mesmo formato */
  G.PLAIN = { fn: (dx: Solto, dy: Solto) => Math.max(dx, dy), step: 1, diag: [1], slow: 2 };
  G.cross = (ax: Solto, ay: Solto, bx: Solto, by: Solto, cx: Solto, cy: Solto, dx: Solto, dy: Solto) => {
    const r1 = bx - ax, r2 = by - ay, s1 = dx - cx, s2 = dy - cy, den = r1 * s2 - r2 * s1;
    if (Math.abs(den) < EPS) return false;
    const t = ((cx - ax) * s2 - (cy - ay) * s1) / den, u = ((cx - ax) * r2 - (cy - ay) * r1) / den;
    return t >= -EPS && t <= 1 + EPS && u >= -EPS && u <= 1 + EPS
  };

  const kindMap = (kinds: Solto) => { const m: Solto = {}; for (const k of kinds || []) m[k.id] = k; return m };
  G.kindMap = kindMap;
  /* pisos com efeito: são tipos em camp.kinds com "tile" (a letra do piso). "off" desliga sem perder o que foi ajustado */
  const floorMap = G.floorMap = (kinds: Solto) => { const m: Solto = {}; for (const k of kinds || []) if (k.tile && !k.off) m[k.tile] = k; return m };
  /* piso que barra: quem está no alto passa por cima, a não ser que ele também pegue quem voa */
  const floorStop = G.floorStop = (k: Solto, c: Solto) => !!k?.solid && (!(c?.alt > 0) || !!k.air);
  /* luz de pisos: uma luz por grupo de casas vizinhas, para um lago inteiro não virar centenas de luzes */
  const luzMemo = new WeakMap<Solto, Solto>();
  const floorLights = (scene: Solto, kinds: Solto) => {
    const fm: Solto = floorMap(kinds); if (!scene.tiles || !Object.values<Solto>(fm).some((k: Solto) => +k.light > 0)) return []; let e = luzMemo.get(scene.tiles); if (e && e.kinds === kinds) return e.l; const g = new Map<Solto, Solto>();
    scene.tiles.forEach((row: Solto, y: Solto) => { for (let x = 0; x < row.length; x++) { const k = fm[row[x]], R = +k?.light; if (!(R > 0)) continue; const n = Math.max(1, Math.min(5, Math.floor(R))), q = k.id + '|' + Math.floor(x / n) + '|' + Math.floor(y / n); (g.get(q) || g.set(q, { k, n, c: [] }).get(q)).c.push([x, y]) } });
    const l = [...g.values()].map(({ k, n, c }) => { const mx = c.reduce((a: Solto, q: Solto) => a + q[0], 0) / c.length, my = c.reduce((a: Solto, q: Solto) => a + q[1], 0) / c.length, d = (q: Solto) => Math.hypot(q[0] - mx, q[1] - my), b = c.reduce((a: Solto, q: Solto) => d(q) < d(a) ? q : a); return { x: b[0] + .5, y: b[1] + .5, bright: .6, dim: +k.light + (n - 1) / 2, color: k.color } });
    luzMemo.set(scene.tiles, { kinds, l }); return l
  };
  const boxSegs = (x: Solto, y: Solto, out: Solto) => { out.push([x, y, x + 1, y], [x + 1, y, x + 1, y + 1], [x + 1, y + 1, x, y + 1], [x, y + 1, x, y]) };
  const memo = new WeakMap<Solto, Solto>(), noWalls: Solto = [];
  function segs(scene: Solto, kinds: Solto, want: Solto) {
    const walls = scene.walls || noWalls, blocks = scene.blocks || noWalls;
    let e = memo.get(walls);
    if (!e || e.blocks !== blocks || e.kinds !== kinds || e.tiles !== scene.tiles) { e = { blocks, kinds, tiles: scene.tiles }; memo.set(walls, e) }
    if (e[want]) return e[want];
    const out = [], km: Solto = kindMap(kinds);
    for (const w of walls) {
      if (w.t === 'porta' && w.open) continue;
      if (want === 'sight' && w.t === 'janela') continue;
      out.push([w.x1, w.y1, w.x2, w.y2]);
    }
    if (want === 'sight') {
      for (const b of blocks) if (km[b.k]?.opaque) boxSegs(b.x, b.y, out);
      /* piso que tapa a visão: só o contorno da mancha. Quem está dentro enxerga dentro dela */
      const fm: Solto = floorMap(kinds); if (scene.tiles?.length && Object.values<Solto>(fm).some((k: Solto) => k.opaque)) for (const w of G.autoWalls(scene.tiles.map((q: Solto) => [...q].map(c => fm[c]?.opaque ? 'x' : ' ').join('')))) out.push([w.x1, w.y1, w.x2, w.y2])
    }
    return e[want] = out;
  }
  G.sightSegs = (scene: Solto, kinds: Solto) => segs(scene, kinds, 'sight');
  G.moveSegs = (scene: Solto, kinds: Solto) => segs(scene, kinds, 'move');
  G.clear = (ax: Solto, ay: Solto, bx: Solto, by: Solto, sg: Solto) => { for (const s of sg) if (G.cross(ax, ay, bx, by, s[0], s[1], s[2], s[3])) return false; return true };
  /* a vê b? testa o centro e quatro pontos internos */
  G.sees = (scene: Solto, kinds: Solto, a: Solto, b: Solto) => {
    const sg = G.sightSegs(scene, kinds), p = G.center(a), s = (b.size || 1), h = .32;
    const q = [[b.x + s / 2, b.y + s / 2], [b.x + h, b.y + h], [b.x + s - h, b.y + h], [b.x + h, b.y + s - h], [b.x + s - h, b.y + s - h]];
    return q.some(([x, y]) => G.clear(p.x, p.y, x, y, sg))
  };

  /* polígono de visibilidade por lançamento de raios */
  G.visPoly = (px: Solto, py: Solto, R: Solto, sg: Solto, W: Solto, H: Solto) => {
    const x0 = Math.max(-1, px - R), y0 = Math.max(-1, py - R), x1 = Math.min(W + 1, px + R), y1 = Math.min(H + 1, py + R);
    const L = [[x0, y0, x1, y0], [x1, y0, x1, y1], [x1, y1, x0, y1], [x0, y1, x0, y0]];
    for (const s of sg) {
      if (Math.max(s[0], s[2]) < x0 || Math.min(s[0], s[2]) > x1 || Math.max(s[1], s[3]) < y0 || Math.min(s[1], s[3]) > y1) continue;
      L.push(s)
    }
    const ang = [];
    for (const s of L) for (const [x, y] of [[s[0], s[1]], [s[2], s[3]]]) { const a = Math.atan2(y - py, x - px); ang.push(a - 1e-4, a, a + 1e-4) }
    ang.sort((a, b) => a - b);
    const out = []; let last = null;
    for (const a of ang) {
      if (last !== null && a - last < 1e-7) continue; last = a;
      const dx = Math.cos(a), dy = Math.sin(a); let best = Infinity;
      for (const s of L) {
        const sx = s[2] - s[0], sy = s[3] - s[1], den = dx * sy - dy * sx; if (Math.abs(den) < 1e-12) continue;
        const t = ((s[0] - px) * sy - (s[1] - py) * sx) / den, u = ((s[0] - px) * dy - (s[1] - py) * dx) / den;
        if (t > 1e-6 && u >= -1e-7 && u <= 1 + 1e-7 && t < best) best = t
      }
      if (best < Infinity) out.push(px + dx * best, py + dy * best)
    }
    return out
  };
  G.inPoly = (p: Solto, x: Solto, y: Solto) => {
    let c = false; for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) {
      const xi = p[i], yi = p[i + 1], xj = p[j], yj = p[j + 1];
      if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) c = !c
    } return c
  };

  /* todas as fontes de luz da cena, fixas, de blocos e carregadas por peças */
  G.lights = (scene: Solto, kinds: Solto, chars: Solto) => {
    const out = [];
    for (const l of scene.lights || []) if (l.on !== false) out.push({ x: l.x, y: l.y, bright: +l.bright || 0, dim: +l.dim || 0, color: l.color || '#ffcf87', flick: l.flick });
    const km: Solto = kindMap(kinds);
    for (const b of scene.blocks || []) { const k = km[b.k]; if (k?.light) out.push({ x: b.x + .5, y: b.y + .5, bright: 0.6, dim: +k.light, color: k.color, flick: true }) }
    out.push(...floorLights(scene, kinds));
    for (const c of chars) { if (c.light?.on && !c.down) { const p = G.center(c); out.push({ x: p.x, y: p.y, bright: +c.light.bright || 0, dim: +c.light.dim || 0, color: c.light.color || '#ffcf87', flick: c.light.flick, id: c.id }) } }
    return out
  };
  G.lightAt = (scene: Solto, kinds: Solto, chars: Solto, x: Solto, y: Solto) => {
    let v = +scene.ambient || 0; const sg = G.sightSegs(scene, kinds);
    for (const l of G.lights(scene, kinds, chars)) {
      const d = Math.hypot(l.x - x, l.y - y), max = Math.max(l.bright, l.dim); if (d > max) continue;
      const k = d <= l.bright ? 1 : 1 - (d - l.bright) / Math.max(.01, max - l.bright);
      if (k <= v) continue; if (G.clear(l.x, l.y, x, y, sg)) v = Math.max(v, k)
    }
    return v
  };

  /* o ponto X,Y está dentro da área? pt é o canto da casa mirada (centro = pt + .5) */
  G.inArea = (shape: Solto, origin: Solto, pt: Solto, size: Solto, width: Solto, X: Solto, Y: Solto) => {
    const cx = pt.x + .5, cy = pt.y + .5, R = +size || 1;
    if (shape === 'quadrado') return Math.abs(X - cx) <= R + .01 && Math.abs(Y - cy) <= R + .01;
    if (shape === 'cone' || shape === 'linha') {
      const o = G.center(origin), a = Math.atan2(cy - o.y, cx - o.x), ca = Math.cos(a), sa = Math.sin(a), u = (X - o.x) * ca + (Y - o.y) * sa, v = -(X - o.x) * sa + (Y - o.y) * ca, half = (origin.size || 1) / 2;
      return shape === 'cone' ? u > half * .6 && Math.hypot(u, v) <= R + half + .1 && Math.abs(v) <= u * .62 + .25 : u > half * .6 && u <= R + half + .1 && Math.abs(v) <= (+width || 1) / 2 + .05
    }
    return Math.hypot(X - cx, Y - cy) <= R + .15
  };
  G.areaCells = (shape: Solto, origin: Solto, pt: Solto, size: Solto, width: Solto, W: Solto, H: Solto) => {
    const out = [], R = +size || 1, ray = shape === 'cone' || shape === 'linha', o = G.center(origin), bx = ray ? o.x : pt.x + .5, by = ray ? o.y : pt.y + .5, reach = Math.ceil(R) + 2;
    for (let y = Math.max(0, Math.floor(by - reach)); y < Math.min(H, by + reach); y++)for (let x = Math.max(0, Math.floor(bx - reach)); x < Math.min(W, bx + reach); x++)if (G.inArea(shape, origin, pt, size, width, x + .5, y + .5)) out.push([x, y]);
    return out
  };
  /* gira um padrão de blocos (lista de textos com 0/1) em passos de 90° */
  G.rotate = (pat: Solto, n: Solto) => { let g = pat.map((r: Solto) => [...r]); for (let k = 0; k < ((n % 4) + 4) % 4; k++)g = g[0].map((_: Solto, i: Solto) => g.map((r: Solto) => r[i]).reverse()); return g.map((r: Solto) => r.join('')) };
  G.patCells = (pat: Solto, rot: Solto, pt: Solto) => {
    const g = G.rotate(pat, rot || 0), h = g.length, w = g[0].length, o: Solto = [];
    const ox = Math.floor(w / 2), oy = Math.floor(h / 2);
    g.forEach((r: Solto, j: Solto) => [...r].forEach((v, i) => { if (v === '1') o.push([pt.x + i - ox, pt.y + j - oy]) })); return o
  };

  /* o que atrapalha o passo na cena: casas sólidas, casas lentas e casas ocupadas */
  const ground = (scene: Solto, kinds: Solto, others: Solto, free: Solto, c: Solto) => {
    const W = scene.w, H = scene.h, km: Solto = kindMap(kinds), fm: Solto = floorMap(kinds), solid = new Uint8Array(W * H), hard = new Uint8Array(W * H), occ = new Uint8Array(W * H);
    for (const b of scene.blocks || []) { if (b.x < 0 || b.y < 0 || b.x >= W || b.y >= H) continue; const k = km[b.k]; if (k?.solid) solid[b.y * W + b.x] = 1; if (k?.slow) hard[b.y * W + b.x] = 1 }
    for (const o of others) for (const [x, y] of G.cellsOf(o)) if (x >= 0 && y >= 0 && x < W && y < H) occ[y * W + x] = o.block ? 2 : 1;
    if (!free) for (let y = 0; y < H; y++)for (let x = 0; x < W; x++) { const ch = scene.tiles?.[y]?.[x] || '.'; if (ch === ' ' || floorStop(fm[ch], c)) solid[y * W + x] = 1; else if (fm[ch]?.slow) hard[y * W + x] = 1 }
    return { W, H, solid, hard, occ }
  };
  /* caminhos mais baratos a partir de uma peça, com a forma de medir mt.
     d0 = diagonais já andadas no turno (para regras que alternam o custo) */
  G.reach = (scene: Solto, kinds: Solto, c: Solto, others: Solto, max = 999, free = false, mt = G.PLAIN, d0 = 0) => {
    const { W, H, solid, hard, occ } = ground(scene, kinds, others, free, c), sg = G.moveSegs(scene, kinds), s = Math.max(1, Math.round(c.size || 1)), P = mt.diag.length, sx = Math.round(c.x), sy = Math.round(c.y);
    const N = W * H, cs = new Float64Array(N * P).fill(Infinity), prev = new Int32Array(N * P).fill(-1), cost = new Float64Array(N).fill(Infinity), best = new Int32Array(N).fill(-1);
    const hp: Solto = [], put = (d: Solto, i: Solto) => { let k = hp.length; hp.push([d, i]); while (k) { const q = (k - 1) >> 1; if (hp[q][0] <= d) break; hp[k] = hp[q]; k = q } hp[k] = [d, i] }, pop = () => { const t = hp[0], z = hp.pop(); if (hp.length) { let k = 0; for (; ;) { let q = 2 * k + 1; if (q >= hp.length) break; if (q + 1 < hp.length && hp[q + 1][0] < hp[q][0]) q++; if (hp[q][0] >= z[0]) break; hp[k] = hp[q]; k = q } hp[k] = z } return t };
    if (sx < 0 || sy < 0 || sx >= W || sy >= H) return { W, cost, occ, can: () => false, path: () => [] };
    /* eu: comprimento de verdade do caminho (diagonal ~1,41). Entre caminhos de mesmo custo fica o mais curto: sem isso,
       quando a diagonal vale 1 (D&D 5e), o caminho podia subir e descer em zigue-zague até uma casa na mesma linha */
    const eu = new Float64Array(N * P), st = (sy * W + sx) * P + ((d0 % P) + P) % P; cs[st] = 0; put(0, st); const edge = new Map<Solto, Solto>();
    /* dá para passar da casa x,y para a vizinha nx,ny? 0 = não, 1 = sim, 2 = sim, por terreno lento */
    const pass = (x: Solto, y: Solto, nx: Solto, ny: Solto) => {
      const ek = (y * W + x) * 9 + (ny - y + 1) * 3 + nx - x + 1; let e = edge.get(ek);
      if (e === undefined) { let slow = 0; e = 1; if (!free) for (let b = 0; b < s && e; b++)for (let a = 0; a < s && e; a++) { const q = (ny + b) * W + nx + a; if (solid[q] || occ[q] === 2) e = 0; else if (hard[q] && !(c.alt > 0)) slow = 1; if (e && !G.clear(x + a + .5, y + b + .5, nx + a + .5, ny + b + .5, sg)) e = 0 } if (e && slow) e = 2; edge.set(ek, e) } return e
    };
    while (hp.length) {
      const [d, i] = pop(); if (d > cs[i] + 1e-9) continue; const cell = (i / P) | 0, k = i % P, x = cell % W, y = (cell / W) | 0; if (d < cost[cell] - 1e-9) { cost[cell] = d; best[cell] = i } else if (d <= cost[cell] + 1e-9 && eu[i] < eu[best[cell]] - 1e-9) best[cell] = i;
      for (let dy = -1; dy <= 1; dy++)for (let dx = -1; dx <= 1; dx++) {
        if (!dx && !dy) continue; const dg = dx && dy; if (dg && mt.nodiag) continue; const nx = x + dx, ny = y + dy; if (nx < 0 || ny < 0 || nx + s > W || ny + s > H) continue;
        const e = pass(x, y, nx, ny); if (!e) continue; const nk = dg ? (k + 1) % P : k, nc = d + (dg ? mt.diag[k] : mt.step) * (e === 2 ? mt.slow : 1), n = (ny * W + nx) * P + nk, ne = eu[i] + (dg ? Math.SQRT2 : 1);
        if (nc > max + 1e-6) continue; if (nc < cs[n] - 1e-9) { cs[n] = nc; eu[n] = ne; prev[n] = i; put(nc, n) } else if (nc <= cs[n] + 1e-9 && ne < eu[n] - 1e-9) { eu[n] = ne; prev[n] = i }
      }
    }
    /* a linha mais reta até tx,ty, casa por casa, se der para passar e custar o mesmo que o melhor caminho (opt) */
    const reta = (tx: Solto, ty: Solto, opt: Solto) => {
      const dx = tx - sx, dy = ty - sy, ax = Math.abs(dx), ay = Math.abs(dy), ux = Math.sign(dx), uy = Math.sign(dy), pts = [];
      if (mt.nodiag) { let i = 0, j = 0; while (i < ax || j < ay) { if (j >= ay || (i < ax && (i + .5) * ay < (j + .5) * ax)) i++; else j++; pts.push([sx + ux * i, sy + uy * j]) } }
      else { const n = Math.max(ax, ay); for (let t = 1; t <= n; t++)pts.push([sx + Math.round(dx * t / n), sy + Math.round(dy * t / n)]) }
      let px = sx, py = sy, k = ((d0 % P) + P) % P, c = 0;
      for (const [nx, ny] of pts) { const e = pass(px, py, nx, ny); if (!e) return null; const dg = nx !== px && ny !== py; c += (dg ? mt.diag[k] : mt.step) * (e === 2 ? mt.slow : 1); if (dg) k = (k + 1) % P; px = nx; py = ny }
      return c <= opt + 1e-9 ? pts : null
    };
    /* medidas em linha reta: sem nada no caminho, vale a reta, não a soma dos passos */
    if (mt.straight && !free) { const line = lineFree(scene, kinds, { W, H, solid, hard, occ }); for (let i = 0; i < N; i++)if (cost[i] < Infinity && cost[i] > 0) { const x = i % W, y = (i / W) | 0; if (line(sx + s / 2, sy + s / 2, x + s / 2, y + s / 2)) cost[i] = Math.min(cost[i], mt.fn(Math.abs(x - sx), Math.abs(y - sy))) } }
    return {
      W, cost, occ,
      can(x: Solto, y: Solto) { if (x < 0 || y < 0 || x >= W || y >= H || cost[y * W + x] === Infinity) return false; for (let b = 0; b < s; b++)for (let a = 0; a < s; a++)if (occ[(y + b) * W + x + a] && !free) return false; return true },
      /* caminho desenhado e andado: a reta quando ela vale o mesmo que o melhor caminho; senão, o melhor caminho */
      path(x: Solto, y: Solto) { const b = best[y * W + x]; if (b < 0) return []; const r = reta(x, y, cs[b]); if (r) return r; const p = []; let i = b; while (i !== -1 && i !== st) { const q = (i / P) | 0; p.push([q % W, (q / W) | 0]); i = prev[i] } return p.reverse() }
    }
  };
  /* reta livre de paredes, de casas sólidas e de terreno lento */
  const lineFree: Solto = (scene: Solto, kinds: Solto, gr: Solto) => { const sg = G.moveSegs(scene, kinds); return (ax: Solto, ay: Solto, bx: Solto, by: Solto, slowOk?: Solto) => { if (!G.clear(ax, ay, bx, by, sg)) return false; const L = Math.hypot(bx - ax, by - ay), n = Math.max(1, Math.ceil(L / .2)); for (let i = 1; i <= n; i++) { const u = Math.floor(ax + (bx - ax) * i / n), v = Math.floor(ay + (by - ay) * i / n); if (u < 0 || v < 0 || u >= gr.W || v >= gr.H) return false; const q = v * gr.W + u; if (gr.solid[q] || gr.occ[q] === 2 || (!slowOk && gr.hard[q])) return false } return true } };
  /* custo de um caminho já escolhido: {cost, diag} */
  G.pathCost = (scene: Solto, kinds: Solto, c: Solto, path: Solto, mt = G.PLAIN, d0 = 0, free = false) => {
    const km: Solto = kindMap(kinds), fm: Solto = floorMap(kinds), slowAt = (x: Solto, y: Solto) => !(c.alt > 0) && (!!fm[scene.tiles?.[y]?.[x]]?.slow || (scene.blocks || []).some((b: Solto) => km[b.k]?.slow && b.x === x && b.y === y)); let n = 0, dg = 0, px = c.x, py = c.y;
    if (free) { for (const [x, y] of path) { const dx = x - px, dy = y - py, L = Math.hypot(dx, dy), k = Math.max(1, Math.ceil(L / .2)), h = (c.size || 1) / 2; let s = 0; for (let i = 1; i <= k; i++)if (slowAt(Math.floor(px + dx * i / k + h), Math.floor(py + dy * i / k + h))) s++; n += mt.fn(Math.abs(dx), Math.abs(dy)) * (1 + (mt.slow - 1) * s / k); px = x; py = y } return { cost: Math.round(n * 100) / 100, diag: 0 } }
    let slow = false; px = Math.round(px); py = Math.round(py); const x0 = px, y0 = py, P = mt.diag.length;
    for (const [x, y] of path) { const d = x !== px && y !== py, w = G.cellsOf({ x, y, size: c.size }).some((q: Solto) => slowAt(q[0], q[1])); if (w) slow = true; n += (d ? mt.diag[(d0 + dg) % P] : mt.step) * (w ? mt.slow : 1); if (d) dg++; px = x; py = y }
    if (mt.straight && !slow && path.length) { const s = (c.size || 1) / 2; if (lineFree(scene, kinds, ground(scene, kinds, [], false, c))(x0 + s, y0 + s, px + s, py + s)) n = Math.min(n, mt.fn(Math.abs(px - x0), Math.abs(py - y0))) }
    return { cost: Math.round(n * 100) / 100, diag: dg }
  };
  /* movimento livre: rota até um ponto qualquer, reta se der, senão contornando paredes */
  G.freeWalk = (scene: Solto, kinds: Solto, c: Solto, others: Solto, mt = G.PLAIN) => {
    const gr = ground(scene, kinds, [], false, c), sg = G.moveSegs(scene, kinds), line = lineFree(scene, kinds, gr), h = (c.size || 1) / 2, off = Math.min(.27, h * .6), foes = others.filter((o: Solto) => o.block).map((o: Solto) => ({ ...G.center(o), r: ((o.size || 1) / 2 + h) * .8 })); let R: Solto = null;
    const pd = (p: Solto, ax: Solto, ay: Solto, bx: Solto, by: Solto) => { const dx = bx - ax, dy = by - ay, q = Math.max(0, Math.min(1, ((p.x - ax) * dx + (p.y - ay) * dy) / (dx * dx + dy * dy || 1))); return Math.hypot(ax + dx * q - p.x, ay + dy * q - p.y) };
    const seg = (ax: Solto, ay: Solto, bx: Solto, by: Solto) => { ax += h; ay += h; bx += h; by += h; const L = Math.hypot(bx - ax, by - ay) || 1, nx = -(by - ay) / L * off, ny = (bx - ax) / L * off; if (!line(ax, ay, bx, by, true) || !G.clear(ax + nx, ay + ny, bx + nx, by + ny, sg) || !G.clear(ax - nx, ay - ny, bx - nx, by - ny, sg)) return false; return !foes.some((f: Solto) => pd(f, ax, ay, bx, by) < f.r && Math.hypot(ax - f.x, ay - f.y) >= pd(f, ax, ay, bx, by) + .02) };
    const free = (x: Solto, y: Solto) => !others.some((o: Solto) => { const p = G.center(o); return Math.hypot(p.x - x - h, p.y - y - h) < ((o.size || 1) / 2 + h) * .7 });
    return {
      seg, free, route(x: Solto, y: Solto) {
        if (x < 0 || y < 0 || x + 2 * h > scene.w + .01 || y + 2 * h > scene.h + .01) return null; if (seg(c.x, c.y, x, y)) return [[x, y]];
        R = R || G.reach(scene, kinds, c, others, 999, false, { ...mt, straight: false }); const u = Math.round(x), v = Math.round(y); if (!(R.cost[v * scene.w + u] < Infinity)) return null;
        const pts = [...R.path(u, v), [x, y]], out = []; let ax = c.x, ay = c.y, i = 0; while (i < pts.length) { let j = pts.length - 1; while (j > i && !seg(ax, ay, pts[j][0], pts[j][1])) j--; out.push(pts[j]);[ax, ay] = pts[j]; i = j + 1 } return out
      }
    }
  };
  root.G = G;
}
/* paredes em toda borda entre piso e vazio, juntando trechos contínuos */
function vttAreas(G: Solto) {
  G.autoWalls = (tiles: Solto) => {
    const H = tiles.length, W = tiles[0].length, f = (x: Solto, y: Solto) => y >= 0 && x >= 0 && y < H && x < W && tiles[y][x] !== ' ', o = [];
    for (let y = 0; y <= H; y++) { let s = -1; for (let x = 0; x <= W; x++) { const e = x < W && f(x, y) !== f(x, y - 1); if (e && s < 0) s = x; if (!e && s >= 0) { o.push({ x1: s, y1: y, x2: x, y2: y, t: 'parede' }); s = -1 } } }
    for (let x = 0; x <= W; x++) { let s = -1; for (let y = 0; y <= H; y++) { const e = y < H && f(x, y) !== f(x - 1, y); if (e && s < 0) s = y; if (!e && s >= 0) { o.push({ x1: x, y1: s, x2: x, y2: y, t: 'parede' }); s = -1 } } }
    return o
  };
}

/* Motor de regras da Mesa: dados, fórmulas, atributos finais, variáveis de acúmulo,
   ações, efeitos, combate, descanso e comércio. Não usa DOM (testável em Node). */
function vttRegras(root: Solto) {
  'use strict';
  const G = root.G;
  const E: Solto = {};
  /* conteúdo personalizado (vttMotor, em thifreVTT.ts): o que as entidades dão a cada ficha. Sem o módulo, nada muda */
  const SEMCONT = { ents: new Map<Solto, Solto>(), fontes: [], acoes: [], effs: [], vars: new Map<Solto, Solto>(), imune: new Set<Solto>(), resist: new Map<Solto, Solto>(), esc: [] };
  E.concede = () => SEMCONT; E.nivel = (w: Solto, c: Solto) => +c.level || 1; E.contAcoes = (w: Solto, c: Solto, l: Solto) => l; E.contRes = (w: Solto, c: Solto, dt: Solto, v: Solto) => v; E.contMax = () => null; E.contVida = () => null; E.nomesExtra = () => []; E.valExtra = () => undefined; E.chaves = () => ({});
  const clone = E.clone = (o: Solto) => o === undefined ? undefined : JSON.parse(JSON.stringify(o));
  const rid = E.rid = () => Math.random().toString(36).slice(2, 10);
  const plain = E.plain = (s: Solto) => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const slug = E.slug = (s: Solto) => plain(s).replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '') || 'x';
  const clamp = E.clamp = (v: Solto, a: Solto, b: Solto) => Math.max(a, Math.min(b, v));
  const r6 = (n: Solto) => Math.round(n * 1e6) / 1e6;
  E.rng = Math.random;
  const die = (s: Solto) => 1 + Math.floor(E.rng() * s);

  /* ---------- fórmulas: 2d6+for+ciclo*2, 4d6kh3, max(1,nivel) ---------- */
  const FN: Solto = { min: Math.min, max: Math.max, piso: Math.floor, teto: Math.ceil, floor: Math.floor, ceil: Math.ceil, abs: Math.abs, round: Math.round };
  const cache = new Map<Solto, Solto>();
  function parse(src: Solto) {
    const key = String(src ?? '').trim() || '0'; let hit = cache.get(key); if (hit) return hit;
    const s = plain(key).replace(/×/g, '*').replace(/÷/g, '/');
    const re = /\s*(?:(\d+(?:\.\d+)?)|(d\d+(?:k[hl]\d+)?(?![a-z0-9_]))|([a-z_][a-z0-9_]*(?:\.[a-z_][a-z0-9_]*)?)|([-+*\/(),%]))/y;
    const T: Solto = []; let i = 0;
    try {
      while (i < s.length) {
        if (/^\s*$/.test(s.slice(i))) break; re.lastIndex = i; const m = re.exec(s); if (!m) throw Error('não entendi “' + s.slice(i).trim().slice(0, 12) + '”');
        T.push(m[1] ? { n: +m[1] } : m[2] ? { d: m[2] } : m[3] ? { v: m[3] } : { o: m[4] }); i = re.lastIndex
      }
      let p = 0; const is = (o: Solto) => T[p] && T[p].o === o;
      const dice = (n: Solto) => { const m: Solto = /d(\d+)(?:k([hl])(\d+))?/.exec(T[p++].d); if (+m[1] < 1 || +m[1] > 1000) throw Error('dado inválido'); return { t: 'd', n, s: +m[1], k: m[2], kn: +m[3] } };
      const atom: Solto = () => {
        const t = T[p]; if (!t) throw Error('fórmula incompleta'); let a;
        if (t.d) return dice({ t: 'n', v: 1 });
        p++;
        if (t.n !== undefined) a = { t: 'n', v: t.n };
        else if (t.v) { if (is('(')) { if (!FN[t.v]) throw Error('função “' + t.v + '” não existe'); p++; const args: Solto = [ex()]; while (is(',')) { p++; args.push(ex()) } if (!is(')')) throw Error('falta fechar parêntese'); p++; a = { t: 'f', f: t.v, args } } else a = { t: 'v', v: t.v } }
        else if (t.o === '(') { a = ex(); if (!is(')')) throw Error('falta fechar parêntese'); p++ }
        else throw Error('símbolo “' + t.o + '” fora de lugar');
        if (T[p]?.d) a = dice(a); return a
      };
      const un: Solto = () => { if (is('-')) { p++; return { t: 'u', a: un() } } if (is('+')) { p++; return un() } return atom() };
      const te: Solto = () => { let a: Solto = un(); while (is('*') || is('/') || is('%')) { const o = T[p++].o; a = { t: 'b', o, a, b: un() } } return a };
      const ex: Solto = () => { let a: Solto = te(); while (is('+') || is('-')) { const o = T[p++].o; a = { t: 'b', o, a, b: te() } } return a };
      const ast = ex(); if (p < T.length) throw Error('sobrou “' + (T[p].o || T[p].v || T[p].d || T[p].n) + '” no fim');
      hit = { ast }
    } catch (e) { hit = { ast: { t: 'n', v: 0 }, err: (e as Solto).message } }
    if (cache.size > 2000) cache.clear(); cache.set(key, hit); return hit
  }
  function ev(a: Solto, x: Solto): Solto {
    switch (a.t) {
      case 'n': return a.v;
      case 'v': return +x.get(a.v) || 0;
      case 'u': return -ev(a.a, x);
      case 'f': return FN[a.f](...a.args.map((q: Solto) => ev(q, x)));
      case 'b': { const l: Solto = ev(a.a, x), r: Solto = ev(a.b, x); return a.o === '+' ? l + r : a.o === '-' ? l - r : a.o === '*' ? l * r : a.o === '/' ? (r ? l / r : 0) : (r ? l % r : 0) }
      case 'd': {
        let n = clamp(Math.floor(ev(a.n, x)), 0, 200); const kn = a.k ? a.kn * (x.crit || 1) : 0; n *= x.crit || 1;
        if (x.avg) return (a.k ? Math.min(kn, n) : n) * (a.s + 1) / 2;
        const r = Array.from({ length: n }, () => die(a.s)); let keep = r.map(() => 1);
        if (a.k) { const o = r.map((v, i) => [v, i]).sort((p, q) => a.k === 'h' ? q[0] - p[0] : p[0] - q[0]); keep = r.map(() => 0); o.slice(0, kn).forEach(q => keep[q[1]] = 1) }
        x.dice.push({ s: a.s, r, k: keep }); return r.reduce((t, v, i) => t + (keep[i] ? v : 0), 0)
      }
    }
  }
  E.roll = (src: Solto, get = () => 0, o: Solto = {}) => { const x = { get, dice: [], crit: o.crit || 1, avg: o.avg }; const v = ev(parse(src).ast, x); return { total: x.avg ? v : Math.trunc(v), dice: x.dice } };
  E.formulaError = (src: Solto, camp: Solto) => {
    const p = parse(src); if (p.err) return p.err; if (!camp) return ''; const known = new Set<Solto>(E.names(camp).map((n: Solto) => n[0])); let bad = '';
    (function w(a) { if (!a || typeof a !== 'object') return; if (a.t === 'v' && !known.has(a.v.replace(/^alvo\./, ''))) bad = bad || a.v; for (const k of ['a', 'b', 'n']) if (a[k]?.t) w(a[k]); (a.args || []).forEach(w) })(p.ast);
    return bad ? '“' + bad + '” não é um nome conhecido' : ''
  };
  /* nomes aceitos nas fórmulas */
  E.names = (camp: Solto) => [...(camp.attrs || []).map((a: Solto) => [a.id, a.name]), ...(camp.vars || []).map((v: Solto) => [v.id, v.name]), ...[...E.sheetIndex(camp).all].map(([id, f]) => [id, f.label || id]),
  ['nivel', 'Nível'], ['vida', 'Vida atual'], ['vidamax', 'Vida máxima'], ['vidapct', 'Vida em %'], ['perdida', 'Vida perdida'], ['ca', 'CA'], ['desloc', 'Deslocamento'], ['rodada', 'Rodada atual'], ['alvos', 'Número de alvos'], ['dist', 'Distância até o alvo'], ['acumulos', 'Acúmulos do efeito'], ['quantia', 'Valor do gatilho'], ...E.nomesExtra(camp)];

  /* ---------- estatísticas finais ---------- */
  const FIELD: Solto = { hpMax: 'hpMax', ca: 'ca', move: 'move', init: 'init', vision: 'vision' };
  const BASE: Solto = { actions: 1, adv: 0, crit: 0 };
  let depth = 0;
  E.statList = (camp: Solto) => [['hpMax', 'Vida máxima'], ['ca', 'CA'], ['atk', 'Acerto'], ['dmg', 'Dano causado'], ['dmgTaken', 'Dano sofrido'], ['heal', 'Cura feita'], ['healTaken', 'Cura recebida'], ['move', 'Deslocamento'], ['init', 'Iniciativa'], ['crit', 'Margem de crítico'], ['critDmg', 'Dados extras no crítico'], ['range', 'Alcance'], ['actions', 'Ações por turno'], ['actionsFirst', 'Ações extras na 1ª rodada'], ['adv', 'Vantagem nos ataques'], ['advAgainst', 'Vantagem de quem o ataca'], ['save', 'Todos os testes'], ['vision', 'Visão'], ['price', 'Preço nas lojas'],
  ...E.actKinds(camp).filter((k: Solto) => k.id !== 'tp_acao' && k.id !== 'tp_livre').map((k: Solto) => ['ak:' + k.id, k.name + ': quantas por turno']),
  ...(camp.attrs || []).flatMap((a: Solto) => [['attr:' + a.id, a.name]]), ...(camp.attrs || []).map((a: Solto) => ['save:' + a.id, 'Teste de ' + a.name]),
  ...(camp.vars || []).flatMap((v: Solto) => [['gain:' + v.id, 'Ganho de ' + v.name], ['loss:' + v.id, 'Perda de ' + v.name], ['max:' + v.id, 'Máximo de ' + v.name]]),
  ...(camp.dtypes || []).map((d: Solto) => ['res:' + d.id, 'Dano de ' + d.name + ' sofrido']), ...[...E.sheetIndex(camp).all].map(([id, f]) => ['f:' + id, 'Ficha: ' + (f.label || id)])];
  const byId = (l: Solto, id: Solto) => (l || []).find((x: Solto) => x.id === id); E.byId = byId;
  E.team = (w: Solto, c: Solto) => byId(w.camp.teams, c?.team);
  E.rel = (w: Solto, a: Solto, b: Solto) => { if (!a || !b) return 'neutral'; if (a.id === b.id || a.team === b.team) return 'ally'; const t = byId(w.camp.teams, a.team), u = byId(w.camp.teams, b.team); return t?.rel?.[b.team] || u?.rel?.[a.team] || 'enemy' };
  const relOk = (who: Solto, rel: Solto) => who === 'any' || (who === 'allies' && rel === 'ally') || (who === 'enemies' && rel === 'enemy');
  const alive = (c: Solto) => c && !c.down && !c.tpl; E.alive = alive;
  E.effDef = (w: Solto, e: Solto) => e.def ? byId(w.camp.effects, e.def) || { name: e.name || 'Efeito', mods: [], triggers: [], flags: {} } : e;

  /* ---------- formas de medir distância ---------- */
  E.METRICS = [{ id: 'dnd5', name: 'D&D 5e', desc: 'Diagonal vale 1 casa.', diag: '1' }, { id: 'dnd35', name: 'D&D 3.5 e Pathfinder', desc: 'Diagonais valem 1, depois 2, e assim por diante.', diag: '1, 2' }, { id: 't20', name: 'Tormenta20', desc: 'Diagonal vale 2 casas.', diag: '2' }, { id: 'euc', name: 'Euclidiana', desc: 'Linha reta de verdade, com decimais.', euc: true }, { id: 'man', name: 'Manhattan', desc: 'Não anda na diagonal, só linhas e colunas.', diag: '2', nodiag: true }];
  E.metricList = (camp: Solto) => [...E.METRICS, ...(camp.metrics || [])];
  const mMemo = new WeakMap<Solto, Solto>(), ROUND: Solto = { baixo: Math.floor, cima: Math.ceil, perto: Math.round };
  E.metric = (def: Solto) => {
    let m = mMemo.get(def); if (m) return m; const num = (v: Solto) => Math.max(.05, +String(v).replace(',', '.') || 1), slow = Math.max(1, +def.slow || 2);
    if (def.euc) m = { fn: Math.hypot, step: 1, diag: [Math.SQRT2], slow, straight: true };
    else if (def.mode === 'formula') {
      const rd = ROUND[def.round] || ((x: Solto) => x), raw = (dx: Solto, dy: Solto) => { const a = Math.max(dx, dy), b = Math.min(dx, dy), v: Solto = { dx, dy, maior: a, menor: b, reto: a - b, diag: b, linha: Math.hypot(dx, dy) }; return Math.max(0, rd(E.roll(def.f || 'maior', (k: Solto) => v[k] ?? 0, { avg: true }).total)) };
      let l: Solto = []; for (let i = 0; i < 12; i++)l.push(Math.max(.05, Math.round((raw(i + 1, i + 1) - raw(i, i)) * 1000) / 1000)); for (let p = 1; p < 12; p++)if (l.every((x: Solto, i: Solto) => x === l[i % p])) { l = l.slice(0, p); break }
      m = { fn: raw, step: Math.max(.05, raw(1, 0)), diag: l, slow, straight: true }
    }
    else {
      const step = num(def.step ?? 1), dg = (Array.isArray(def.diag) ? def.diag.join(' ') : String(def.diag || '1')).split(/[;\s]+|,(?=\s|\d+(?:,|$|\s))/).filter((x: Solto) => x && x !== ',').map(num), avg = dg.reduce((a: Solto, b: Solto) => a + b, 0) / dg.length;
      m = { fn: (dx: Solto, dy: Solto) => { const a = Math.max(dx, dy), b = Math.min(dx, dy); if (Number.isInteger(a) && Number.isInteger(b)) { let n = (a - b) * step; for (let i = 0; i < b; i++)n += dg[i % dg.length]; return n } return (a - b) * step + b * avg }, step, diag: dg, slow, nodiag: !!def.nodiag }
    }
    mMemo.set(def, m); return m
  };
  E.metricDef = (w: Solto, sid: Solto) => { const id = w.scenes?.[sid]?.metric || w.camp.settings?.metric || 'dnd5'; return byId(E.METRICS, id) || byId(w.camp.metrics, id) || E.METRICS[0] };
  E.metricOf = (w: Solto, sid: Solto) => E.metric(E.metricDef(w, sid));
  /* a altura entra como mais uma direção: a distância no chão e a diferença de altura são medidas com a mesma regra da diagonal */
  E.junta = (mt: Solto, n: Solto, dz: Solto) => dz ? mt.fn(n / (mt.step || 1), dz) : n;
  E.dist = (w: Solto, a: Solto, b: Solto) => { const [dx, dy] = G.gap(a, b), mt = E.metricOf(w, a.scene || b.scene); return Math.round(E.junta(mt, mt.fn(dx, dy), G.vgap(a, b)) * 100) / 100 };
  /* está ao alcance r? corpo a corpo (1) sempre pega a vizinhança, inclusive na diagonal */
  E.within = (w: Solto, a: Solto, b: Solto, r: Solto) => { const [dx, dy] = G.gap(a, b), free = !!w.scenes?.[a.scene || b.scene]?.free; if (Math.max(dx, dy) <= (free ? 1.35 : 1.001) && G.vgap(a, b) <= 1.001 && r >= 1) return true; return E.dist(w, a, b) <= r + (free ? .1 : 1e-6) };
  const dist = E.dist, within = E.within;

  /* todas as fontes de bônus de um personagem: [{src, mods, triggers, stacks}] */
  E.sources = (w: Solto, c: Solto) => {
    const o = [];
    for (const t of c.traits || []) { const d = t.ref ? byId(w.camp.traits, t.ref) : t; if (d) o.push({ src: d.name, mods: d.mods, triggers: d.triggers, key: 't' + (t.ref || t.id), stacks: 1 }) }
    for (const e of c.effects || []) { const d = E.effDef(w, e); o.push({ src: d.name, mods: d.mods, triggers: d.triggers, key: 'e' + (e.def || e.id), stacks: e.stacks || 1, by: e.by }) }
    for (const i of c.inv || []) if (i.on || (!i.equip && i.mods?.length && i.kind !== 'consumivel')) o.push({ src: i.name, mods: i.mods, triggers: i.triggers, key: 'i' + i.id, stacks: 1 });
    o.push(...E.concede(w, c).fontes); if (c.fase) o.push(...E.faseFontes(c));
    if (c.scene) for (const id in w.chars) {
      const a = w.chars[id]; if (a.scene !== c.scene || !alive(a) || !a.auras?.length) continue;
      for (const u of a.auras) if (u.on !== false && relOk(u.who || 'allies', E.rel(w, a, c)) && within(w, a, c, +u.r || 1) && (!u.notSelf || a.id !== c.id)) o.push({ src: u.name || a.name, mods: u.mods, triggers: u.triggers, key: 'a' + a.id + u.id, stacks: 1, by: a.id })
    }
    return o
  };
  E.modSum = (w: Solto, c: Solto, key: Solto) => {
    let flat = 0, pct = 0, set = null; const why: Solto = []; if (!c || depth > 3) return { flat, pct, set, why }; depth++;
    try {
      for (const s of E.sources(w, c)) for (const m of s.mods || []) {
        if (m.s !== key) continue; if (m.conds?.list?.length && !E.condsOk(w, m.conds, c, null)) continue;
        let v = typeof m.v === 'number' ? m.v : E.roll(m.v, E.getter(w, c, null, { acumulos: s.stacks }), { avg: true }).total; v *= s.stacks;
        if (m.op === '%') pct += v; else if (m.op === '=') set = v; else flat += v; why.push(s.src + ' ' + (m.op === '=' ? '=' : v >= 0 ? '+' : '') + v + (m.op === '%' ? '%' : ''))
      }
    } finally { depth-- }
    return { flat, pct, set, why }
  };
  E.stat = (w: Solto, c: Solto, key: Solto) => {
    if (!c) return 0; const f = FIELD[key]; let b = f ? +c[f] || 0 : key.startsWith('attr:') ? +c.attrs?.[key.slice(5)] || 0 : BASE[key] ?? 0; if (key === 'hpMax' && c.cont) { const v = E.contVida(w, c); if (v) b = v.soma ? b + v.v : v.v } if (c.fase) b = E.faseBase(c, key, b);
    const m = E.modSum(w, c, key); if (m.set !== null) return m.set; return Math.round((b + m.flat) * (1 + m.pct / 100))
  };
  /* ---------- fichas personalizadas: modelos em camp.sheets, valores em c.fields ---------- */
  const NUMF = new Set<Solto>(['num', 'calc', 'cont', 'check']), shMemo = new WeakMap<Solto, Solto>(), none: Solto = [];
  E.sheetIndex = (camp: Solto) => { const l = camp.sheets || none; let m = shMemo.get(l); if (!m) { m = { by: {}, all: new Map<Solto, Solto>() }; for (const s of l) { const f: Solto = m.by[s.id] = {}; for (const q of s.sections || []) for (const x of q.fields || []) if (x.id) { f[x.id] = x; if (NUMF.has(x.type) && !m.all.has(x.id)) m.all.set(x.id, x) } } shMemo.set(l, m) } return m };
  E.sheetOf = (camp: Solto, c: Solto) => c.sheet === 'std' ? null : byId(camp.sheets, c.sheet) || (c.kind === 'pj' ? byId(camp.sheets, camp.settings?.sheet) : null) || null;
  E.fieldDef = (camp: Solto, c: Solto, k: Solto) => { const x = E.sheetIndex(camp), s = E.sheetOf(camp, c); return (s && x.by[s.id]?.[k]) || x.all.get(k) || null };
  let fdeep = 0;
  E.fieldVal = (w: Solto, c: Solto, k: Solto) => {
    const f = E.fieldDef(w.camp, c, k); if (!f) return 0; let v; if (f.type === 'calc') { if (fdeep > 8) return 0; fdeep++; try { v = E.roll(f.f || '0', E.getter(w, c), { avg: true }).total } finally { fdeep-- } } else if (f.type === 'check') v = c.fields?.[k] ? 1 : 0; else v = +(c.fields?.[k] ?? f.def ?? 0) || 0;
    const m = E.modSum(w, c, 'f:' + k); return m.set !== null ? m.set : Math.round((v + m.flat) * (1 + m.pct / 100) * 100) / 100
  };
  E.fieldMax = (w: Solto, c: Solto, f: Solto) => f.max === '' || f.max == null ? Infinity : Math.max(0, Math.trunc(E.roll(f.max, E.getter(w, c), { avg: true }).total));
  E.varDef = (w: Solto, id: Solto) => byId(w.camp.vars, id);
  E.hasVar = (c: Solto, v: Solto, w: Solto) => !!v && !c.noVars && (v.scope === 'all' ? (c.vars?.[v.id] !== null) : c.vars?.[v.id] != null || (!!w && E.concede(w, c).vars.has(v.id)));
  E.varMax = (w: Solto, c: Solto, v: Solto) => { const k = E.contMax(w, c, v.id); if (k == null && (v.max === '' || v.max == null)) return Infinity; return (k ?? E.roll(v.max, E.getter(w, c), { avg: true }).total) + E.modSum(w, c, 'max:' + v.id).flat };
  E.varVal = (w: Solto, c: Solto, id: Solto) => { const v = E.varDef(w, id); if (!v) return 0; return +(c.vars?.[id] ?? E.varStart(w, c, v)) || 0 };
  /* valor inicial: o número escolhido ou, no recurso que começa cheio, o máximo */
  E.varStart = (w: Solto, c: Solto, v: Solto) => { const m = v.cheio ? E.varMax(w, c, v) : Infinity; return m < Infinity ? m : +v.start || 0 };
  E.val = (w: Solto, c: Solto, k: Solto) => {
    if (!c) return 0;
    if (byId(w.camp.attrs, k)) return E.stat(w, c, 'attr:' + k);
    if (E.varDef(w, k)) return E.varVal(w, c, k);
    switch (k) { case 'nivel': return E.nivel(w, c); case 'vida': return c.hp; case 'vidamax': return E.stat(w, c, 'hpMax'); case 'vidapct': return 100 * c.hp / Math.max(1, E.stat(w, c, 'hpMax')); case 'perdida': return Math.max(0, E.stat(w, c, 'hpMax') - c.hp); case 'ca': return E.stat(w, c, 'ca'); case 'desloc': return E.stat(w, c, 'move'); case 'rodada': return w.camp.combat?.on ? w.camp.combat.round : 0 }
    const x = E.valExtra(w, c, k); return x !== undefined ? x : E.fieldVal(w, c, k)
  };
  E.getter = (w: Solto, c: Solto, t: Solto, extra: Solto) => (k: Solto) => { if (extra && k in extra) return extra[k]; if (k === 'dist') return c && t ? dist(w, c, t) : 0; if (k.startsWith('alvo.')) return E.val(w, t, k.slice(5)); return E.val(w, c, k) };

  /* ---------- condições ---------- */
  const OPS: Solto = { '<': (a: Solto, b: Solto) => a < b, '<=': (a: Solto, b: Solto) => a <= b, '>': (a: Solto, b: Solto) => a > b, '>=': (a: Solto, b: Solto) => a >= b, '=': (a: Solto, b: Solto) => a === b, '!=': (a: Solto, b: Solto) => a !== b };
  E.OPS = [['<', 'abaixo de'], ['<=', 'até'], ['>=', 'pelo menos'], ['>', 'acima de'], ['=', 'igual a'], ['!=', 'diferente de']];
  E.CONDS = { hpPct: { n: 'Vida em %', num: 1 }, hp: { n: 'Vida', num: 1 }, var: { n: 'Variável', num: 1, key: 'var' }, attr: { n: 'Atributo', num: 1, key: 'attr' }, field: { n: 'Campo da ficha', num: 1, key: 'field' }, eff: { n: 'Tem o efeito', key: 'eff' }, noeff: { n: 'Não tem o efeito', key: 'eff' }, round: { n: 'Rodada', num: 1 }, turn: { n: 'É o turno dele' }, combat: { n: 'Está em combate' }, allies: { n: 'Aliados por perto', num: 1, r: 1 }, enemies: { n: 'Inimigos por perto', num: 1, r: 1 }, dark: { n: 'Está no escuro' }, lit: { n: 'Está na luz' }, kind: { n: 'Está sobre o bloco', key: 'kind' }, trait: { n: 'Tem a característica', key: 'trait' }, item: { n: 'Tem o item (nome)', key: 'text' }, team: { n: 'É do time', key: 'team' }, dist: { n: 'Distância até o alvo', num: 1 }, down: { n: 'Está caído' } };
  const near = (w: Solto, c: Solto, rel: Solto, r: Solto) => { let n = 0; for (const id in w.chars) { const o = w.chars[id]; if (o.id !== c.id && o.scene === c.scene && alive(o) && o.kind !== 'objeto' && E.rel(w, c, o) === rel && within(w, c, o, +r || 1)) n++ } return n };
  E.condOk = (w: Solto, q: Solto, self: Solto, tgt: Solto) => {
    const c = q.of === 'target' ? tgt : self; if (!c) return q.of !== 'target' ? false : true; if (E.CONDS[q.t]?.ok) return E.CONDS[q.t].ok(w, q, c); const n = +q.v || 0, o = OPS[q.op || '>='];
    switch (q.t) {
      case 'hpPct': return o(E.val(w, c, 'vidapct'), n); case 'hp': return o(c.hp, n); case 'var': return o(E.varVal(w, c, q.k), n); case 'attr': return o(E.stat(w, c, 'attr:' + q.k), n); case 'field': return o(E.fieldVal(w, c, q.k), n);
      case 'eff': case 'noeff': return ((c.effects || []).some((e: Solto) => e.def === q.k) || E.concede(w, c).effs.includes(q.k)) === (q.t === 'eff');
      case 'round': return !!w.camp.combat?.on && o(w.camp.combat.round, n); case 'turn': return E.turnId(w) === c.id; case 'combat': return !!w.camp.combat?.on;
      case 'allies': return o(near(w, c, 'ally', q.r), n); case 'enemies': return o(near(w, c, 'enemy', q.r), n);
      case 'dark': case 'lit': { const s = w.scenes?.[c.scene]; if (!s) return false; const p = G.center(c), l = G.lightAt(s, w.camp.kinds, Object.values<Solto>(w.chars).filter((x: Solto) => x.scene === c.scene), p.x, p.y); return q.t === 'dark' ? l < .35 : l >= .35 }
      case 'kind': { const s = w.scenes?.[c.scene]; return !!s && G.cellsOf(c).some(([x, y]: Solto) => G.floorMap(w.camp.kinds)[s.tiles?.[y]?.[x]]?.id === q.k || (s.blocks || []).some((b: Solto) => b.x === x && b.y === y && b.k === q.k)) }
      case 'trait': return (c.traits || []).some((t: Solto) => t.ref === q.k || t.id === q.k); case 'item': return (c.inv || []).some((i: Solto) => slug(i.name) === slug(q.k || '') && i.qty > 0);
      case 'team': return c.team === q.k; case 'dist': return self && tgt ? o(dist(w, self, tgt), n) : false; case 'down': return !!c.down
    }
    return true
  };
  E.condsOk = (w: Solto, cs: Solto, self: Solto, tgt: Solto) => { const l = cs?.list; if (!l?.length) return true; return cs.mode === 'any' ? l.some((q: Solto) => E.condOk(w, q, self, tgt)) : l.every((q: Solto) => E.condOk(w, q, self, tgt)) };
  E.fieldList = (camp: Solto) => [...E.sheetIndex(camp).all].map(([id, f]) => ({ id, name: f.label || id }));
  E.condText = (camp: Solto, q: Solto) => {
    const d = E.CONDS[q.t]; if (!d) return ''; const who = q.of === 'target' ? 'alvo: ' : ''; let s = d.n;
    const nm = { var: camp.vars, attr: camp.attrs, eff: camp.effects, kind: camp.kinds, trait: camp.traits, team: camp.teams, field: E.fieldList(camp), ...E.chaves(camp) }[d.key]; if (q.t === 'livre') return who + (q.k || 'requisito livre'); if (q.t === 'classe') return who + (byId(nm, q.k)?.name || '?') + ' ' + ((q.op || '>=') === '>=' ? 'nível ' + q.v : E.OPS.find((o: Solto) => o[0] === q.op)[1] + ' ' + q.v);
    if (q.t === 'var' || q.t === 'attr' || q.t === 'field') s = byId(nm, q.k)?.name || q.k; else if (d.key) s += ' ' + (nm ? byId(nm, q.k)?.name || '?' : q.k || '?');
    if (d.r) s += ' (' + (q.r || 1) + ' casas)'; if (d.num) s += ' ' + (E.OPS.find((o: Solto) => o[0] === (q.op || '>='))[1]) + ' ' + q.v + (q.t === 'hpPct' ? '%' : ''); return who + s
  };

  /* ---------- acontecimentos ---------- */
  /* [id, texto quando soma, texto quando conta vezes] */
  E.EVENTS = [['dmgDealt', 'de dano causado', 1], ['healDone', 'de cura feita', 1], ['dmgTaken', 'de dano sofrido', 1], ['healTaken', 'de cura recebida', 1], ['move', 'casas andadas', 1], ['spent', 'moedas gastas', 1], ['hit', 'ataques acertados'], ['miss', 'ataques errados'], ['crit', 'acertos críticos'], ['critTaken', 'críticos sofridos'], ['attacked', 'vezes atacado'], ['dodge', 'ataques esquivados'], ['kill', 'inimigos derrubados'], ['downed', 'vezes que cai'], ['allyDown', 'aliados caídos'], ['useAction', 'ações usadas'], ['turnStart', 'inícios de turno'], ['turnEnd', 'fins de turno'], ['roundStart', 'rodadas'], ['combatStart', 'inícios de combate'], ['testPass', 'testes vencidos'], ['testFail', 'testes falhados'], ['effGiven', 'efeitos aplicados'], ['effGot', 'efeitos recebidos'], ['varFull', 'variáveis no máximo'], ['rest', 'descansos'], ['levelUp', 'níveis ganhos'], ['entGot', 'conteúdos recebidos (classe, talento...)'], ['equip', 'itens equipados'], ['unequip', 'itens tirados do corpo'], ['fase', 'mudanças de estágio']];
  E.eventText = (id: Solto) => E.EVENTS.find((e: Solto) => e[0] === id)?.[1] || id;
  const ONE: Solto = { hit: 'por acerto', miss: 'por erro', crit: 'por crítico', critTaken: 'por crítico sofrido', attacked: 'cada vez que é atacado', dodge: 'por ataque esquivado', kill: 'por inimigo derrubado', downed: 'ao cair', allyDown: 'por aliado caído', useAction: 'por ação usada', turnStart: 'no início do turno', turnEnd: 'no fim do turno', roundStart: 'a cada rodada', combatStart: 'no início do combate', testPass: 'por teste vencido', testFail: 'por teste falhado', effGiven: 'por efeito aplicado', effGot: 'por efeito recebido', varFull: 'quando uma variável enche', rest: 'por descanso', move: 'por casa andada', levelUp: 'ao subir de nível', entGot: 'ao receber um conteúdo', equip: 'ao equipar um item', unequip: 'ao tirar um item', fase: 'ao mudar de estágio' };
  /* acontecimentos que podem valer só para uma ação ou um efeito, pelo nome */
  E.FILTRO = { useAction: ['ação', 'act'], effGot: ['efeito', 'eff'], effGiven: ['efeito', 'eff'], equip: ['item', 'item'], unequip: ['item', 'item'] };
  E.eventOne = (k: Solto) => ONE[k] || 'a cada 1 ' + E.eventText(k);
  E.ruleText = (r: Solto) => { const g = +r.gain || 0, p = +r.per || 1; return (g >= 0 ? '+' : '−') + Math.abs(g) + ' ' + (p === 1 && ONE[r.on] ? ONE[r.on] : 'a cada ' + p + ' ' + E.eventText(r.on)) + (r.to === 'allies' ? ' (time inteiro)' : '') };

  /* ---------- transação: rascunho do mundo que vira lista de mudanças ---------- */
  class Tx {
    constructor(w: Solto) {
      (this as Solto).base = w; (this as Solto).camp = w.camp; (this as Solto).chars = {}; for (const id in w.chars) (this as Solto).chars[id] = clone(w.chars[id]);
      (this as Solto).scenes = {}; for (const id in w.scenes) (this as Solto).scenes[id] = { ...w.scenes[id] }; (this as Solto).combat = clone(w.camp.combat || { on: false });
      (this as Solto).camp = { ...w.camp, combat: (this as Solto).combat }; (this as Solto).lines = []; (this as Solto).fx = []; (this as Solto).deep = 0; (this as Solto).made = []; (this as Solto).gone = []
    }
    say(k: Solto, o = {}) { (this as Solto).lines.push({ k, ...o }) }
    name(id: Solto) { return (this as Solto).chars[id]?.name || (this as Solto).ghost?.[id] || '?' }
    add(c: Solto) { (this as Solto).chars[c.id] = c; (this as Solto).made.push(c.id) }
    drop(id: Solto) {
      ((this as Solto).ghost = (this as Solto).ghost || {})[id] = (this as Solto).chars[id]?.name; delete (this as Solto).chars[id]; const i = (this as Solto).made.indexOf(id); if (i >= 0) (this as Solto).made.splice(i, 1); else (this as Solto).gone.push(id);
      const cb = (this as Solto).combat; if (cb.on) { const k = cb.order.findIndex((o: Solto) => o.id === id); if (k >= 0) { cb.order.splice(k, 1); if (k < cb.i) cb.i--; else if (k === cb.i) cb.pend = true; if (cb.i >= cb.order.length) cb.i = 0 } }
    }
    done() {
      const p: Solto = { chars: {}, make: [], del: (this as Solto).gone, scenes: {}, undo: { chars: {}, del: (this as Solto).made.slice(), make: [], scenes: {} } };
      for (const id in (this as Solto).chars) {
        const b = (this as Solto).base.chars[id], n: Solto = (this as Solto).chars[id]; if (!b) { p.make.push(n); continue }
        const d: Solto = {}, u: Solto = {}; let any = false; for (const k of new Set<Solto>([...Object.keys(b), ...Object.keys(n)])) if (JSON.stringify(b[k]) !== JSON.stringify(n[k])) { d[k] = n[k] === undefined ? null : n[k]; u[k] = b[k] === undefined ? null : clone(b[k]); any = true }
        if (any) { (p.chars as Solto)[id] = d; (p.undo.chars as Solto)[id] = u }
      }
      for (const id of (this as Solto).gone) if ((this as Solto).base.chars[id]) p.undo.make.push((clone((this as Solto).base.chars[id]) as Solto));
      for (const id in (this as Solto).scenes) { const b = (this as Solto).base.scenes[id], n = (this as Solto).scenes[id], d: Solto = {}, u: Solto = {}; let any = false; for (const k in n) if (n[k] !== b[k]) { d[k] = n[k]; u[k] = b[k] ?? null; any = true } if (any) { (p.scenes as Solto)[id] = d; (p.undo.scenes as Solto)[id] = u } }
      if (JSON.stringify((this as Solto).combat) !== JSON.stringify((this as Solto).base.camp.combat || { on: false })) { p.combat = (this as Solto).combat; (p.undo as Solto).combat = clone((this as Solto).base.camp.combat || { on: false }) }
      p.lines = (this as Solto).lines; p.fx = (this as Solto).fx; return p
    }
  }
  E.Tx = Tx;

  /* ---------- acumuladores e gatilhos ---------- */
  function setVar(tx: Solto, id: Solto, vid: Solto, val: Solto, why?: Solto) {
    const c = tx.chars[id], v = E.varDef(tx, vid); if (!c || !v || !E.hasVar(c, v, tx)) return 0;
    const old = E.varVal(tx, c, vid), mx = E.varMax(tx, c, v), n = r6(clamp(val, v.min === '' || v.min == null ? -Infinity : +v.min, mx)); if (n === old) return 0;
    c.vars = { ...c.vars, [vid]: n }; tx.say('var', { t: id, v: vid, d: r6(n - old), n, why }); tx.fx.push({ k: 'var', t: id, v: vid, d: r6(n - old) });
    if (n === mx && n > old) emit(tx, 'varFull', id, 1, { v: vid }); return n - old
  }
  const addVar = (tx: Solto, id: Solto, vid: Solto, d: Solto, why?: Solto) => setVar(tx, id, vid, E.varVal(tx, tx.chars[id], vid) + d, why);
  E.addVar = addVar; E.setVar = setVar;
  function emit(tx: Solto, evn: Solto, id: Solto, amt: Solto, ctx: Solto = {}) {
    if (tx.deep > 5 || !(amt > 0)) return; const c = tx.chars[id]; if (!c || c.tpl) return; tx.deep++;
    try {
      for (const v of tx.camp.vars || []) {
        for (const r of v.rules || []) {
          if (r.on !== evn) continue;
          const own = E.hasVar(c, v, tx); if (!own && r.to !== 'allies') continue;
          if (!E.condsOk(tx, r.conds, c, tx.chars[ctx.other])) continue;
          const m = E.modSum(tx, c, (+r.gain >= 0 ? 'gain:' : 'loss:') + v.id), mult = Math.max(0, 1 + m.pct / 100), per = +r.per || 1, key = v.id + '.' + r.id;
          const pr = r6((+c.prog?.[key] || 0) + amt * mult), n = Math.floor(pr / per + 1e-9);
          c.prog = { ...c.prog, [key]: r6(pr - n * per) };
          if (n) {
            const g = n * ((+r.gain || 0) + Math.sign(+r.gain || 0) * m.flat), why = E.ruleText(r) + (mult !== 1 ? ' (' + (mult > 1 ? '+' : '') + Math.round((mult - 1) * 100) + '%)' : '');
            if (r.to === 'allies') { for (const o of Object.values<Solto>(tx.chars)) if ((o as Solto).scene === c.scene && alive(o) && E.rel(tx, c, o) === 'ally') addVar(tx, (o as Solto).id, v.id, g, why) } else addVar(tx, id, v.id, g, why)
          }
        }
      }
      for (const s of E.sources(tx, c)) for (const t of s.triggers || []) {
        if (t.on !== evn || !t.blocks?.length) continue; if (t.so && E.FILTRO[evn] && slug(ctx[E.FILTRO[evn][1]] || '') !== slug(t.so)) continue;
        const me = tx.chars[id]; if (!me) return; const other = tx.chars[ctx.other] || null; if (!E.condsOk(tx, t.conds, me, other)) continue;
        const key = s.key + '.' + t.id; let n = 1;
        if (+t.per > 1) { const pr = (+me.prog?.[key] || 0) + amt; n = Math.min(20, Math.floor(pr / t.per)); me.prog = { ...me.prog, [key]: r6(pr - Math.floor(pr / t.per) * t.per) }; if (!n) continue }
        if (t.once) { const cb = tx.combat, st = t.once === 'turno' ? 't' + cb.round + '.' + cb.i : 'c' + (cb.n || 0); if (me.fired?.[key] === st) continue; me.fired = { ...me.fired, [key]: st } }
        tx.say('trig', { t: id, n: s.src });
        for (let i = 0; i < n; i++)runBlocks(tx, t.blocks, { src: s.by && tx.chars[s.by] && s.key[0] === 'e' ? s.by : id, self: id, tgt: ctx.other && tx.chars[ctx.other] ? ctx.other : id, extra: { acumulos: s.stacks, quantia: amt }, when: 'cast', trig: true })
      }
    } finally { tx.deep-- }
  }
  E.emit = emit;
  /* estágios (fases.ts) e reações (reacoes.ts) trocam estas funções; sem eles, nada muda */
  E.faseBase = (c: Solto, k: Solto, b: Solto) => b; E.faseFontes = () => []; E.faseAcoes = (c: Solto) => c.actions || []; E.faseCai = () => false; E.faseZera = () => { };

  /* ---------- dano, cura, efeitos ---------- */
  function damage(tx: Solto, src: Solto, id: Solto, amt: Solto, dt: Solto, o: Solto = {}) {
    const c = tx.chars[id]; if (!c || c.down || c.tpl) return 0;
    const type = byId(tx.camp.dtypes, dt), rm = E.modSum(tx, c, 'res:' + dt), res = Math.max(0, E.contRes(tx, c, dt, +(c.res?.[dt] ?? 100)) + rm.pct + rm.flat);
    const tk = E.modSum(tx, c, 'dmgTaken'); let n = (amt + tk.flat) * (1 + tk.pct / 100) * res / 100; n = amt > 0 ? Math.max(0, Math.round(n)) : 0;
    const abs = Math.min(+c.tmp || 0, n); if (abs) c.tmp -= abs; const before = c.hp; let left = n - abs;
    if (left >= c.hp && E.flag(tx, c, 'undying')) left = Math.max(0, c.hp - 1);
    c.hp = Math.max(0, c.hp - left); const real = before - c.hp + abs;
    tx.say('dmg', { t: id, a: real, dt, raw: amt, res: res !== 100 ? res : undefined, abs: abs || undefined, f: o.f, dice: o.dice, crit: o.crit, hp: c.hp }); tx.fx.push({ k: 'dmg', t: id, a: real, dt, hp: c.hp, f: o.f, dice: o.dice });
    if (real > 0) { if (src && src !== id) emit(tx, 'dmgDealt', src, real, { other: id }); if (tx.chars[id]) emit(tx, 'dmgTaken', id, real, { other: src }) }
    const now = tx.chars[id]; if (now && !now.down && now.fases?.length) E.faseCai(tx, id, src); if (tx.chars[id]?.hp <= 0 && !tx.chars[id].down) fall(tx, id, src); return real
  }
  function fall(tx: Solto, id: Solto, src: Solto) {
    const c = tx.chars[id]; c.down = true; tx.say('down', { t: id, n: c.name }); tx.fx.push({ k: 'down', t: id });
    emit(tx, 'downed', id, 1, { other: src }); if (tx.chars[id] && tx.chars[id].hp > 0) { tx.chars[id].down = false; return }
    if (src && src !== id) emit(tx, 'kill', src, 1, { other: id });
    for (const o of Object.values<Solto>(tx.chars)) if ((o as Solto).id !== id && (o as Solto).scene === c.scene && alive(o) && E.rel(tx, c, o) === 'ally') emit(tx, 'allyDown', (o as Solto).id, 1, { other: id });
    if (tx.chars[id] && c.vanish) tx.drop(id)
  }
  function heal(tx: Solto, src: Solto, id: Solto, amt: Solto, o: Solto = {}) {
    const c = tx.chars[id]; if (!c || c.tpl) return 0; const mx = E.stat(tx, c, 'hpMax'), k = E.modSum(tx, c, 'healTaken');
    const n = Math.max(0, Math.round((amt + k.flat) * (1 + k.pct / 100))), b = c.hp; c.hp = Math.min(mx, c.hp + n); const real = c.hp - b; if (c.hp > 0 && c.down) { c.down = false; tx.say('up', { t: id }) }
    tx.say('heal', { t: id, a: real, f: o.f, dice: o.dice, over: n - real || undefined, hp: c.hp }); tx.fx.push({ k: 'heal', t: id, a: real, hp: c.hp, f: o.f, dice: o.dice });
    if (real > 0) { if (src) emit(tx, 'healDone', src, real, { other: id }); emit(tx, 'healTaken', id, real, { other: src }) } return real
  }
  E.flag = (w: Solto, c: Solto, f: Solto) => (c?.effects || []).some((e: Solto) => E.effDef(w, e).flags?.[f]) || (!!c && E.concede(w, c).effs.some((i: Solto) => byId(w.camp.effects, i)?.flags?.[f]));
  function giveEffect(tx: Solto, src: Solto, id: Solto, def: Solto, rounds: Solto, stacks: Solto) {
    const c = tx.chars[id], d = byId(tx.camp.effects, def); if (!c || !d) return;
    if ((c.immune || []).includes(def) || E.concede(tx, c).imune.has(def)) { tx.say('text', { t: id, x: 'é imune a ' + d.name }); return }
    const cur = (c.effects || []).find((e: Solto) => e.def === def), n = +stacks || 1, mx = +d.maxStacks || (d.stack ? 99 : 1), rd = rounds === '' || rounds == null ? +d.rounds || 0 : +rounds;
    if (cur) { cur.stacks = clamp((cur.stacks || 1) + (d.stack ? n : 0), 1, mx); cur.rounds = Math.max(cur.rounds || 0, rd); if (src) cur.by = src } else c.effects = [...(c.effects || []), { id: rid(), def, rounds: rd, stacks: clamp(n, 1, mx), by: src || null }];
    tx.say('eff', { t: id, e: def, n: d.name, r: rd, s: cur ? cur.stacks : n }); tx.fx.push({ k: 'eff', t: id, e: def });
    if (src) emit(tx, 'effGiven', src, 1, { other: id, eff: d.name }); emit(tx, 'effGot', id, 1, { other: src, eff: d.name })
  }
  E.giveEffect = giveEffect; E.damage = damage; E.heal = heal;

  /* ---------- testes e rolagem de acerto ---------- */
  /* quantos dados e de quantas faces: padrão da mesa ou o da própria ação */
  E.pool = (camp: Solto, k: Solto) => ({ n: Math.max(1, +camp.settings?.[k + 'N'] || 1), d: Math.max(2, +camp.settings?.[k + 'D'] || 20) });
  const isD20 = (p: Solto) => p.n === 1 && p.d === 20;
  const toss = (p: Solto, adv?: Solto) => { const one = () => { const r = Array.from({ length: p.n }, () => die(p.d)); return { r, s: r.reduce((a, b) => a + b, 0) } }, a = one(); if (!adv) return { nat: a.s, r: a.r }; const b = one(), k = (adv > 0 ? b.s > a.s : b.s < a.s) ? b : a; return { nat: k.s, r: k.r, two: [a.s, b.s], adv } };
  /* só guarda os dados quando a rolagem não é um dado só */
  const pooled = (p: Solto, r: Solto) => p.n > 1 ? { r: r.r, pd: p.d } : p.d !== 20 ? { pd: p.d } : {};
  /* chance de cada soma de n dados de d faces */
  const sums = new Map<Solto, Solto>(), sumP = E.sumP = (n: Solto, d: Solto) => { const k = n + 'd' + d; let a = sums.get(k); if (a) return a; a = [1]; for (let i = 0; i < n; i++) { const b = new Array(a.length + d).fill(0); let w = 0; for (let s = 1; s < b.length; s++) { w += a[s - 1] || 0; if (s - 1 - d >= 0) w -= a[s - 1 - d] || 0; b[s] = w / d } a = b } if (sums.size > 60) sums.clear(); sums.set(k, a); return a };
  function test(tx: Solto, id: Solto, attr: Solto, dc: Solto, o: Solto = {}) {
    const c = tx.chars[id], pl = E.pool(tx.camp, 'test'), r = toss(pl, Math.sign(o.adv || 0)), b = E.stat(tx, c, 'attr:' + attr) + E.stat(tx, c, 'save:' + attr) + E.stat(tx, c, 'save') + (+o.bonus || 0), total = r.nat + b, ok = dc == null ? null : total >= dc, x = pooled(pl, r);
    tx.say('test', { t: id, attr, nat: r.nat, two: r.two, b, total, dc, ok, ...x }); tx.fx.push({ k: 'roll', t: id, nat: r.nat, total, vs: dc, ok, test: attr, ...x });
    if (ok !== null) emit(tx, ok ? 'testPass' : 'testFail', id, 1, { other: o.other }); return { ok, total, nat: r.nat }
  }
  E.test = test;
  /* dados do ataque: o que o jogador trocou na hora, o da ação ou o padrão da mesa */
  E.hitPool = (w: Solto, a: Solto, act: Solto, p: Solto = {}, t: Solto) => { const h = act.hit || {}, df = E.pool(w.camp, 'hit'), n0 = h.n === '' || h.n == null ? null : Math.trunc(E.roll(h.n, E.getter(w, a, t), { avg: true }).total), n = clamp(+p.dn || n0 || df.n, 1, 60), d = clamp(Math.trunc(+p.dd || +h.d || df.d), 2, 1000); return { n, d, def: n0 == null && !+h.d, over: !!((+p.dn && +p.dn !== (n0 || df.n)) || (+p.dd && +p.dd !== (+h.d || df.d))) } };
  E.hitText = (camp: Solto, h: Solto) => { const df = E.pool(camp, 'hit'), b = String(h.bonus || '0').trim(); return (h.n || df.n) + 'd' + (+h.d || df.d) + (b && b !== '0' ? (b[0] === '-' ? ' − ' + b.slice(1) : ' + ' + b) : '') };
  E.hitInfo = (w: Solto, a: Solto, act: Solto, t: Solto, p: Solto = {}) => {
    const h = act.hit || { mode: 'auto' }, g = E.getter(w, a, t);
    if (h.mode === 'ca') {
      const adv = Math.sign((+h.adv || 0) + (+p.adv || 0) + E.stat(w, a, 'adv') + E.stat(w, t, 'advAgainst')), b = E.roll(h.bonus || '0', g, { avg: true }).total + E.stat(w, a, 'atk') + (+p.bonus || 0), ca = E.stat(w, t, 'ca'), pl = E.hitPool(w, a, act, p, t), top = pl.n * pl.d, own = !pl.over && h.crit !== '' && h.crit != null && !(+h.crit === 20 && !isD20(pl) && pl.def), cr = Math.max(pl.n + 1, (own ? +h.crit : top) - E.stat(w, a, 'crit'));
      let p1 = 0; sumP(pl.n, pl.d).forEach((q: Solto, n: Solto) => { if (q && (n >= cr || (n + b >= ca && !(n === pl.n && w.camp.settings?.crit !== false)))) p1 += q });
      return { adv, b: Math.trunc(b), ca, cr, pl, p: adv > 0 ? 1 - (1 - p1) ** 2 : adv < 0 ? p1 * p1 : p1 }
    }
    if (h.mode === 'test') { const dc = E.roll(h.dc || '10', g, { avg: true }).total, b = E.stat(w, t, 'attr:' + h.attr) + E.stat(w, t, 'save:' + h.attr) + E.stat(w, t, 'save'); const pl = E.pool(w.camp, 'test'); let q = 0; sumP(pl.n, pl.d).forEach((v: Solto, n: Solto) => { if (n + b < Math.trunc(dc)) q += v }); return { dc, b, p: clamp(q, 0, 1) } }
    return { p: 1 }
  };
  function tryHit(tx: Solto, a: Solto, act: Solto, t: Solto, p: Solto) {
    const h = act.hit || { mode: 'auto' };
    if (h.mode === 'auto') return { ok: true };
    if (h.mode === 'test') { const dc = Math.trunc(E.roll(h.dc || '10', E.getter(tx, a, t)).total), r = test(tx, t.id, h.attr, dc, { other: a.id }); return { ok: !r.ok } }
    const i = E.hitInfo(tx, a, act, t, p), r = p?.pre?.[t.id]?.shift() || toss(i.pl, i.adv), total = r.nat + i.b, crit = r.nat >= i.cr, ok = crit || (total >= i.ca && !(r.nat === i.pl.n && tx.camp.settings?.crit !== false)), x = pooled(i.pl, r);
    tx.say('hit', { t: t.id, nat: r.nat, two: r.two, b: i.b, total, ca: i.ca, ok, crit, ...x }); tx.fx.push({ k: 'roll', s: a.id, t: t.id, nat: r.nat, total, vs: i.ca, ok, crit, ca: true, ...x }); return { ok, crit }
  }

  /* ---------- passos de uma ação ---------- */
  E.TYPES = { damage: { n: 'Causar dano', d: { f: '1d8', dt: 'fisico' } }, heal: { n: 'Curar', d: { f: '1d8' } }, shield: { n: 'Dar vida temporária', d: { f: '10' } }, effect: { n: 'Aplicar efeito', d: { eff: '', rounds: 3, stacks: 1 } }, cleanse: { n: 'Remover efeitos', d: { eff: '*bad' } }, vari: { n: 'Mudar variável', d: { v: '', op: '+', f: '1' } }, campo: { n: 'Mudar campo da ficha', d: { k: '', op: '-', f: '1' } }, test: { n: 'Pedir um teste', d: { attr: 'agi', dc: '13', pass: [], fail: [] } }, blocks: { n: 'Gerar blocos', d: { kind: '', place: 'pattern', pat: ['111'], n: 4, rounds: 3 }, pt: 1 }, clear: { n: 'Destruir blocos', d: { r: 1 }, pt: 1 }, summon: { n: 'Invocar personagem', d: { tpl: '', f: '1', rounds: 0 }, pt: 1 }, push: { n: 'Empurrar ou puxar', d: { n: 2, dir: 'away' } }, teleport: { n: 'Teleportar para o ponto', d: {}, pt: 1 }, light: { n: 'Criar luz', d: { bright: 2, dim: 5, color: '#ffcf87', rounds: 5 }, pt: 1 }, coins: { n: 'Moedas', d: { f: '10', mode: 'steal' } }, extra: { n: 'Dar ação extra', d: { what: 'acts', f: '1' } }, chain: { n: 'Usar outra habilidade', d: { act: '' } }, say: { n: 'Narrar um texto', d: { x: '' } } };
  E.WHEN = [['hit', 'Se acertar'], ['miss', 'Se errar'], ['always', 'Acertando ou não'], ['crit', 'Se for crítico'], ['kill', 'Se derrubar o alvo'], ['cast', 'Uma vez, ao usar']];
  E.TO = [['target', 'o alvo'], ['self', 'quem usa'], ['allies', 'aliados em volta de quem usa'], ['enemies', 'inimigos em volta de quem usa'], ['tallies', 'aliados em volta do alvo'], ['tenemies', 'inimigos em volta do alvo']];
  function whoOf(tx: Solto, b: Solto, x: Solto) {
    const me = x.self || x.src; if (!b.to || b.to === 'target') return x.tgt ? [x.tgt] : [me]; if (b.to === 'self') return [me];
    const around = b.to[0] === 't' ? tx.chars[x.tgt] : tx.chars[me], c = tx.chars[me], rel = b.to.endsWith('allies') ? 'ally' : 'enemy'; if (!around || !c) return [];
    return Object.values<Solto>(tx.chars).filter((o: Solto) => o.scene === c.scene && alive(o) && o.kind !== 'objeto' && E.rel(tx, c, o) === rel && (!+b.r || within(tx, around, o, +b.r)) && !(b.to[0] === 't' && o.id === x.tgt)).map((o: Solto) => o.id)
  }
  function runBlocks(tx: Solto, blocks: Solto, x: Solto) {
    if ((x.lvl || 0) > 6) return;
    for (const b of blocks || []) {
      const a = tx.chars[x.src] || tx.chars[x.self] || null;
      if (+b.chance && +b.chance < 100) { const r = die(100); if (r > +b.chance) { tx.say('text', { x: (E.TYPES[b.type]?.n || '') + ': chance de ' + b.chance + '% falhou (' + r + ')' }); continue } }
      if (b.conds?.list?.length && !E.condsOk(tx, b.conds, a, tx.chars[x.tgt])) continue;
      if (E.TYPES[b.type]?.pt) { place(tx, b, x); continue }
      for (const id of whoOf(tx, b, x)) { const t = tx.chars[id]; if (!t) continue; const g = E.getter(tx, a || t, t, x.extra); step(tx, b, x, a, t, g) }
    }
  }
  function step(tx: Solto, b: Solto, x: Solto, a: Solto, t: Solto, g: Solto) {
    const id = t.id, src = x.src && tx.chars[x.src] ? x.src : null;
    switch (b.type) {
      case 'damage': {
        const cm = x.crit ? (+x.critMult || 2) : 1, r = E.roll(b.f, g, { crit: cm }); let n = r.total; const own = src && !x.block;
        if (own) { const m = E.modSum(tx, a, 'dmg'); n = (n + (x.used ? 0 : m.flat)) * (1 + m.pct / 100); x.used = true; if (x.crit) { const k = E.stat(tx, a, 'critDmg'); for (let i = 0; i < k; i++)n += die(r.dice[0]?.s || 6) } }
        if (+b.mult) n *= b.mult / 100; const real = damage(tx, src, id, Math.max(0, Math.floor(n)), b.dt, { f: b.f, dice: r.dice, crit: x.crit });
        if (+b.drain && src && real) heal(tx, src, src, Math.floor(real * b.drain / 100)); break
      }
      case 'heal': { const r = E.roll(b.f, g); let n = r.total; if (src) { const m = E.modSum(tx, a, 'heal'); n = (n + m.flat) * (1 + m.pct / 100) } heal(tx, src, id, n, { f: b.f, dice: r.dice }); break }
      case 'shield': { const n = E.roll(b.f, g).total; t.tmp = Math.max(+t.tmp || 0, n); tx.say('text', { t: id, x: 'recebe ' + n + ' de vida temporária' }); tx.fx.push({ k: 'eff', t: id, e: 'tmp' }); break }
      case 'effect': giveEffect(tx, src, id, b.eff, b.rounds, E.roll(b.stacks || 1, g).total); break;
      case 'cleanse': { const l = t.effects || [], keep = l.filter((e: Solto) => { const d = E.effDef(tx, e); return b.eff === '*all' ? false : b.eff === '*bad' ? d.good : b.eff === '*good' ? !d.good : e.def !== b.eff }); if (keep.length < l.length) { t.effects = keep; tx.say('text', { t: id, x: 'perde ' + l.filter((e: Solto) => !keep.includes(e)).map((e: Solto) => E.effDef(tx, e).name).join(', ') }) } break }
      case 'vari': {
        const n = E.roll(b.f, g).total, v = E.varDef(tx, b.v); if (!v) break; if (b.op === '=') { setVar(tx, id, b.v, n); break }
        const m = E.modSum(tx, t, (b.op === '-' ? 'loss:' : 'gain:') + b.v); addVar(tx, id, b.v, Math.round(((b.op === '-' ? -1 : 1) * n) * Math.max(0, 1 + m.pct / 100))); break
      }
      case 'campo': { const d = E.fieldDef(tx.camp, t, b.k); if (!d || d.type === 'calc') break; const n = E.roll(b.f, g).total, cur = d.type === 'check' ? (t.fields?.[b.k] ? 1 : 0) : +(t.fields?.[b.k] ?? d.def ?? 0) || 0; let v = b.op === '=' ? n : b.op === '-' ? cur - n : cur + n; if (d.type === 'cont') v = clamp(v, 0, E.fieldMax(tx, t, d)); if (v === cur) break; t.fields = { ...t.fields, [b.k]: d.type === 'check' ? v > 0 : r6(v) }; tx.say('text', { t: id, x: d.type === 'check' ? (v > 0 ? 'marca ' : 'desmarca ') + d.label : d.label + ' ' + (v > cur ? '+' : '−') + Math.abs(r6(v - cur)) + ', agora ' + r6(v) }); break }
      case 'test': { const dc = Math.trunc(E.roll(b.dc, g).total), r = test(tx, id, b.attr, dc, { other: src }); runBlocks(tx, r.ok ? b.pass : b.fail, { ...x, tgt: id, lvl: (x.lvl || 0) + 1 }); break }
      case 'push': {
        if (!a) break; const s = tx.scenes[t.scene], o = Object.values<Solto>(tx.chars).filter((c: Solto) => c.id !== id && c.scene === t.scene && !c.down).map((c: Solto) => ({ ...c, block: 1 })); const from = x.point && x.area ? { x: x.point.x, y: x.point.y, size: 1 } : a; let k = 0;
        if (s.free) {
          const p = G.center(t), q = G.center(from), L = Math.hypot(p.x - q.x, p.y - q.y); if (L < .05) break; const sg = b.dir === 'pull' ? -1 : 1, ux = (p.x - q.x) / L * sg, uy = (p.y - q.y) / L * sg, wk = G.freeWalk(s, tx.camp.kinds, t, o); let far = 0; const max = b.dir === 'pull' ? Math.min(+b.n || 1, Math.max(0, L - ((t.size || 1) + (from.size || 1)) / 2)) : +b.n || 1; for (let d = .25; d <= max + .01; d += .25) { const nx = t.x + ux * d, ny = t.y + uy * d; if (nx < 0 || ny < 0 || nx + (t.size || 1) > s.w || ny + (t.size || 1) > s.h || !wk.seg(t.x, t.y, nx, ny) || !wk.free(nx, ny)) break; far = d }
          if (far) { const de = G.cellsOf(t); t.x = Math.round((t.x + ux * far) * 100) / 100; t.y = Math.round((t.y + uy * far) * 100) / 100; enter(tx, id, [[t.x, t.y]], null, 'onEnter', de); tx.say('text', { t: id, x: (b.dir === 'pull' ? 'é puxado ' : 'é empurrado ') + String(far).replace('.', ',') + (far > 1 ? ' casas' : ' casa') }) } break
        }
        for (let i = 0; i < (+b.n || 1); i++) {
          const p = G.center(t), q = G.center(from), sg = b.dir === 'pull' ? -1 : 1, dx = Math.sign(Math.round((p.x - q.x) * 2)) * sg, dy = Math.sign(Math.round((p.y - q.y) * 2)) * sg; if (!dx && !dy) break; const nx = t.x + dx, ny = t.y + dy;
          const rc = G.reach(s, tx.camp.kinds, t, o, 2); if (!rc.can(nx, ny) || rc.cost[ny * s.w + nx] > 2) break; const de = G.cellsOf(t); t.x = nx; t.y = ny; k++; enter(tx, id, [[nx, ny]], null, 'onEnter', de); if (!tx.chars[id] || tx.chars[id].down) break
        }
        if (k) tx.say('text', { t: id, x: (b.dir === 'pull' ? 'é puxado ' : 'é empurrado ') + k + (k > 1 ? ' casas' : ' casa') }); break
      }
      case 'coins': {
        const cur = b.cur || tx.camp.currencies[0].id; let n = Math.max(0, E.roll(b.f, g).total); t.coins = { ...t.coins }; const have = +t.coins[cur] || 0;
        if (b.mode === 'steal' || b.mode === 'lose') { n = Math.min(n, have); t.coins[cur] = have - n; if (b.mode === 'steal' && a) { a.coins = { ...a.coins }; a.coins[cur] = (+a.coins[cur] || 0) + n } } else t.coins[cur] = have + n;
        tx.say('text', { t: id, x: (b.mode === 'steal' || b.mode === 'lose' ? 'perde ' : 'ganha ') + n + ' ' + (byId(tx.camp.currencies, cur)?.short || '') }); break
      }
      case 'extra': { const n = E.roll(b.f, g).total; if (String(b.what).startsWith('k:')) { const k = byId(E.actKinds(tx.camp), b.what.slice(2)); if (k) { E.kindSpend(t, k.id, -n); tx.say('text', { t: id, x: 'ganha +' + n + ' ' + k.name.toLowerCase() }) } break } t.turn = { ...t.turn }; t.turn[b.what] = (+t.turn[b.what] || 0) - n; tx.say('text', { t: id, x: 'ganha ' + n + (b.what === 'acts' ? (n > 1 ? ' ações extras' : ' ação extra') : ' casas de movimento') }); break }
      case 'chain': { const k = byId(tx.camp.actions, b.act); if (k && a) resolve(tx, a.id, k, [id], { ...x, pre: null, lvl: (x.lvl || 0) + 1, used: false }); break }
      case 'say': tx.say('text', { x: String(b.x || '').replace(/\{alvo\}/g, t.name).replace(/\{eu\}/g, a?.name || '') }); break
    }
  }
  /* passos que mexem no mapa */
  function place(tx: Solto, b: Solto, x: Solto) {
    const a = tx.chars[x.self || x.src], t = tx.chars[x.tgt], sid = (a || t)?.scene, s = tx.scenes[sid]; if (!s) return;
    const pt = x.when !== 'cast' && t ? { x: t.x, y: t.y } : x.point || (t && t !== a ? { x: t.x, y: t.y } : a ? { x: a.x, y: a.y } : null); if (!pt) return; const rd = tx.combat.on ? tx.combat.round : 0, until = (n: Solto) => +n > 0 ? rd + +n : null;
    if (b.type === 'blocks') {
      const k = byId(tx.camp.kinds, b.kind); if (!k) return; const cells = (b.place === 'free' && x.cells?.length ? x.cells : G.patCells(b.pat || ['1'], x.rot, pt)).filter(([u, v]: Solto) => u >= 0 && v >= 0 && u < s.w && v < s.h && (s.tiles?.[v]?.[u] || '.') !== ' ');
      const occ = new Set<Solto>(); if (k.solid) for (const c of Object.values<Solto>(tx.chars)) if ((c as Solto).scene === sid && !(c as Solto).down) for (const [u, v] of G.cellsOf(c)) occ.add(u + ',' + v);
      const put = cells.filter(([u, v]: Solto) => !occ.has(u + ',' + v)), ks = new Set<Solto>(put.map((c: Solto) => c.join())); s.blocks = [...(s.blocks || []).filter((q: Solto) => !ks.has(q.x + ',' + q.y)), ...put.map(([u, v]: Solto) => ({ x: u, y: v, k: b.kind, until: until(b.rounds), by: a?.id || null }))];
      tx.say('text', { x: 'cria ' + put.length + ' ' + (put.length === 1 ? 'bloco' : 'blocos') + ' de ' + k.name + (+b.rounds ? ' por ' + b.rounds + ' rodadas' : '') }); tx.fx.push({ k: 'cells', c: put, dt: k.color });
      if (!k.solid) for (const c of Object.values<Solto>(tx.chars)) if ((c as Solto).scene === sid && alive(c) && G.cellsOf(c).some((q: Solto) => ks.has(q.join()))) enter(tx, (c as Solto).id, [[(c as Solto).x, (c as Solto).y]], b.kind)
    }
    else if (b.type === 'clear') { const n = (s.blocks || []).length; s.blocks = (s.blocks || []).filter((q: Solto) => Math.hypot(q.x - pt.x, q.y - pt.y) > (+b.r || 0) + .1); if (n > s.blocks.length) tx.say('text', { x: 'destrói ' + (n - s.blocks.length) + ' blocos' }) }
    else if (b.type === 'summon') {
      const tpl = tx.chars[b.tpl]; if (!tpl) { tx.say('text', { x: 'invocação sem modelo definido' }); return } const n = clamp(E.roll(b.f || 1, E.getter(tx, a, t, x.extra)).total, 0, 12);
      for (let i = 0; i < n; i++) {
        const c = clone(tpl); c.id = 'c' + rid(); c.tpl = false; c.scene = sid; c.kind = tpl.kind === 'totem' ? 'totem' : 'invocado'; c.vanish = true; c.owner = a?.id; c.team = a?.team || tpl.team; c.controllers = clone(a?.controllers || []); c.until = until(b.rounds); c.turn = { acts: 0, moved: 0 };
        const lv = E.getter(tx, a, t, x.extra); if (tpl.hpF) c.hpMax = Math.max(1, E.roll(tpl.hpF, lv).total); c.hp = c.hpMax;
        const o = Object.values<Solto>(tx.chars).filter((q: Solto) => q.scene === sid && !q.down).map((q: Solto) => ({ ...q, block: 1 })), free = freeSpot(s, tx.camp.kinds, { ...c, ...pt }, o); if (!free) { tx.say('text', { x: 'não há espaço para invocar' }); break }
        c.x = free.x; c.y = free.y; c.name = n > 1 ? tpl.name + ' ' + (i + 1) : tpl.name; tx.add(c); tx.say('text', { x: 'invoca ' + c.name + (+b.rounds ? ' por ' + b.rounds + ' rodadas' : '') }); tx.fx.push({ k: 'cells', c: [[c.x, c.y]], dt: '#fff' });
        if (tx.combat.on && !c.noTurn) { const at = tx.combat.order.findIndex((q: Solto) => q.id === a?.id); tx.combat.order.splice(at < 0 ? tx.combat.order.length : at + 1 + i, 0, { id: c.id, v: tx.combat.order[at]?.v || 0 }) }
      }
    }
    else if (b.type === 'teleport') { if (!a) return; const o = Object.values<Solto>(tx.chars).filter((q: Solto) => q.scene === sid && !q.down && q.id !== a.id).map((q: Solto) => ({ ...q, block: 1 })), f = freeSpot(s, tx.camp.kinds, { ...a, ...pt }, o); if (f) { a.x = f.x; a.y = f.y; tx.say('text', { t: a.id, x: 'se teleporta' }); enter(tx, a.id, [[a.x, a.y]]) } }
    else if (b.type === 'light') { s.lights = [...(s.lights || []), { id: rid(), x: pt.x + .5, y: pt.y + .5, bright: +b.bright, dim: +b.dim, color: b.color, until: until(b.rounds), magic: true }]; tx.say('text', { x: 'cria uma luz' }) }
  }
  function freeSpot(s: Solto, kinds: Solto, c: Solto, others: Solto) {
    const ok = (x: Solto, y: Solto) => { const z = c.size || 1; if (x < 0 || y < 0 || x + z > s.w || y + z > s.h) return false; const km = G.kindMap(kinds), fm = G.floorMap(kinds); for (const [u, v] of G.cellsOf({ x, y, size: z })) { const ch = s.tiles?.[v]?.[u] || '.'; if (ch === ' ' || G.floorStop(fm[ch], c)) return false; if ((s.blocks || []).some((b: Solto) => b.x === u && b.y === v && km[b.k]?.solid)) return false; if (others.some((o: Solto) => G.cellsOf(o).some((q: Solto) => q[0] === u && q[1] === v))) return false } return true };
    const sg = G.moveSegs(s, kinds); for (let r = 0; r < 7; r++)for (let dy = -r; dy <= r; dy++)for (let dx = -r; dx <= r; dx++)if (Math.max(Math.abs(dx), Math.abs(dy)) === r && ok(c.x + dx, c.y + dy) && (!r || G.clear(c.x + .5, c.y + .5, c.x + dx + .5, c.y + dy + .5, sg))) return { x: c.x + dx, y: c.y + dy }; return null
  }
  E.freeSpot = freeSpot;
  /* blocos e pisos com efeito ao entrar / começar o turno. Na mesma casa, o bloco vale no lugar do piso.
     de: casas onde a peça estava. O efeito de entrar num piso só acontece vindo de fora dele, não a cada casa andada */
  function enter(tx: Solto, id: Solto, path: Solto, only?: Solto, field = 'onEnter', de?: Solto) {
    const s = tx.scenes[tx.chars[id]?.scene]; if (!s) return; const fm = only ? {} : G.floorMap(tx.camp.kinds); if (!s.blocks?.length && !Object.keys(fm).length) return; const km = G.kindMap(tx.camp.kinds), til: Solto = (u: Solto, v: Solto) => s.tiles?.[v]?.[u], tinha = new Set<Solto>((de || []).map((q: Solto) => til(...q))); let last = null;
    const vale = (k: Solto, c: Solto) => k?.[field]?.length && (!(c.alt > 0) || k.air), piso = (u: Solto, v: Solto, c: Solto) => { const k = fm[til(u, v)]; return vale(k, c) && !tinha.has(k.tile) ? { k: k.id } : null };
    for (const [px, py] of path) {
      const c = tx.chars[id]; if (!c || c.down) return; const hit = G.cellsOf({ x: px, y: py, size: c.size }).map(([u, v]: Solto) => (s.blocks || []).find((b: Solto) => b.x === u && b.y === v && (!only || b.k === only) && vale(km[b.k], c)) || piso(u, v, c)).find(Boolean);
      if (hit && !(last && last.k === hit.k)) { tx.say('text', { t: id, x: (field === 'onEnter' ? 'entra em ' : 'começa o turno em ') + km[hit.k].name }); runBlocks(tx, km[hit.k][field], { src: hit.by && tx.chars[hit.by] ? hit.by : null, self: hit.by && tx.chars[hit.by] ? hit.by : id, tgt: id, when: 'hit', block: true }) } last = hit
    }
  }

  /* ---------- usar uma ação ---------- */
  E.runBlocks = runBlocks; E.settle = (tx: Solto) => settle(tx); E.toss = toss;
  /* ---------- tipos de ação ----------
     camp.actKinds = [{id, name, cor, n, fora}]. n = quantas por turno ('' = sem limite); fora = vale fora do próprio turno.
     A ação guarda cost.k (o tipo) e cost.act (quantas gasta). Sem cost.k, vale o de antes dos tipos: gasta ação, ou é livre
     se não custa nada. Três tipos são fixos, porque têm conta própria: Ação (limite na ficha), Reação (settings.reacoes) e livre.
     Gasto: turn.acts, turn.reac e, nos outros, turn.k[id]. */
  const AK: Solto[] = [{ id: 'tp_acao', name: 'Ação', cor: '#6ea8fe', n: 1 }, { id: 'tp_bonus', name: 'Ação bônus', cor: '#ffb454', n: 1 }, { id: 'tp_reacao', name: 'Reação', cor: '#b792e8', n: 1, fora: true }, { id: 'tp_livre', name: 'Ação livre', cor: '#7fd1a0', n: '' }];
  E.KFIXO = ['tp_acao', 'tp_reacao', 'tp_livre'];
  E.actKinds = (camp: Solto): Solto[] => {
    const l = Array.isArray(camp?.actKinds) ? camp.actKinds.filter((k: Solto) => k?.id) : AK;
    return [...l, ...AK.filter(k => E.KFIXO.includes(k.id) && !byId(l, k.id))].map((k: Solto) => ({ ...k, name: String(k.name || 'Sem nome'), cor: /^#[0-9a-f]{6}$/i.test(k.cor || '') ? k.cor : '#6ea8fe' }))
  };
  E.kindOf = (camp: Solto, a: Solto): Solto => { const l = E.actKinds(camp), k = a?.cost?.k; return byId(l, k) || byId(l, !k && (a?.react || +(a?.cost?.act ?? 1) === 0) ? 'tp_livre' : 'tp_acao') };
  E.kindCost = (camp: Solto, a: Solto): number => E.kindOf(camp, a).id === 'tp_livre' || (!a.cost?.k && a.react) ? 0 : Math.max(0, +(a.cost?.act ?? 1) || 0);
  E.kindUsed = (c: Solto, id: Solto): number => +(id === 'tp_acao' ? c.turn?.acts : id === 'tp_reacao' ? c.turn?.reac : c.turn?.k?.[id]) || 0;
  E.kindMax = (w: Solto, c: Solto, k: Solto): number => {
    if (k.id === 'tp_acao') return E.maxActs(w, c); if (k.id === 'tp_livre') return Infinity;
    const n = k.id === 'tp_reacao' ? +(w.camp.settings?.reacoes ?? 1) || Infinity : k.n === '' || k.n == null ? Infinity : +k.n || 0, m = E.modSum(w, c, 'ak:' + k.id);
    return Math.max(0, m.set !== null ? m.set : n === Infinity ? n : Math.round((n + m.flat) * (1 + m.pct / 100)))
  };
  /* soma n ao gasto; n negativo devolve */
  E.kindSpend = (c: Solto, id: Solto, n: Solto) => { if (!n) return; const v = E.kindUsed(c, id) + n; c.turn = id === 'tp_acao' ? { ...c.turn, acts: v } : id === 'tp_reacao' ? { ...c.turn, reac: v } : { ...c.turn, k: { ...c.turn?.k, [id]: v } } };
  E.maxActs = (w: Solto, c: Solto) => E.stat(w, c, 'actions') + (w.camp.combat?.round === 1 ? E.stat(w, c, 'actionsFirst') : 0);
  E.turnId = (w: Solto) => { const cb = w.camp.combat; return cb?.on ? cb.order[cb.i]?.id || null : null };
  E.moveLeft = (w: Solto, c: Solto) => r6(E.stat(w, c, 'move') - (+c.turn?.moved || 0));
  E.usable = (w: Solto, c: Solto, act: Solto, o: Solto = {}) => {
    const why = [], cs = act.cost || {}, kd = o.reacao ? byId(E.actKinds(w.camp), 'tp_reacao') : E.kindOf(w.camp, act), gasta = o.reacao ? 1 : E.kindCost(w.camp, act);
    if (c.down) why.push('está caído'); if (E.flag(w, c, 'stun')) why.push('não pode agir agora');
    if (act.magic && E.flag(w, c, 'silence')) why.push('está silenciado');
    const cb = w.camp.combat, inC = cb?.on && cb.order.some((q: Solto) => q.id === c.id);
    if (inC && w.camp.settings?.turns !== false && !o.gm) { if (E.turnId(w) !== c.id && !act.react && !kd.fora && !o.reacao) why.push('não é o turno dele') }
    if (inC && gasta && E.kindUsed(c, kd.id) + gasta > E.kindMax(w, c, kd)) why.push(kd.id === 'tp_reacao' ? 'já reagiu nesta rodada' : 'sem ' + kd.name.toLowerCase() + ' neste turno');
    for (const v of cs.vars || []) { const d = E.varDef(w, v.v); if (d && E.varVal(w, c, v.v) < +v.n) why.push('precisa de ' + v.n + ' de ' + d.name) }
    if (+cs.hp && c.hp <= +cs.hp) why.push('precisa de mais de ' + cs.hp + ' de vida');
    if (+cs.coins && (+(c.coins?.[w.camp.currencies[0]?.id]) || 0) < +cs.coins) why.push('precisa de ' + cs.coins + ' moedas');
    if (+c.cd?.[act.id] > 0) why.push('volta em ' + c.cd[act.id] + (c.cd[act.id] > 1 ? ' rodadas' : ' rodada'));
    if (+cs.uses && (+c.uses?.[act.id] || 0) >= +cs.uses) why.push('sem usos (' + (cs.reset === 'combate' ? 'volta no próximo combate' : w.camp.rest?.[cs.reset || 'longo'] ? 'volta com ' + w.camp.rest[cs.reset || 'longo'].name.toLowerCase() : 'esgotada') + ')');
    const l = act.conds?.list || []; if (l.length) { const bad = l.filter((q: Solto) => q.of !== 'target' && !E.condOk(w, q, c, null)), selfs = l.filter((q: Solto) => q.of !== 'target'); if (act.conds.mode === 'any' ? selfs.length === l.length && bad.length === l.length : bad.length) why.push('exige ' + (act.conds.mode === 'any' ? bad.map((q: Solto) => E.condText(w.camp, q)).join(' ou ') : bad.map((q: Solto) => E.condText(w.camp, q)).join(' e '))) }
    return { ok: !why.length, why }
  };
  E.rangeOf = (w: Solto, c: Solto, act: Solto) => { const r = +act.target?.range || 0; return r <= 1 ? Math.max(1, r) : r + E.stat(w, c, 'range') };
  E.canTarget = (w: Solto, a: Solto, act: Solto, t: Solto) => {
    const g = act.target || {}; if (!t || t.tpl || t.scene !== a.scene) return 'fora da cena'; if (!!t.down !== !!g.down) return g.down ? 'só funciona em caídos' : 'está caído';
    const self = t.id === a.id; if (self && g.who !== 'any' && g.who !== 'allies') return 'não pode mirar em si'; if (!relOk(g.who || 'enemies', E.rel(w, a, t))) return 'não é um alvo válido'; if (t.immortal && g.who !== 'allies') return 'não pode ser atacado';
    if (!self && E.rel(w, a, t) === 'enemy' && E.flag(w, t, 'invisible') && !within(w, a, t, 1)) return 'está invisível';
    if (['single', 'multi'].includes(g.mode) && !self && !within(w, a, t, E.rangeOf(w, a, act))) return 'fora de alcance';
    const s = w.scenes[a.scene]; if (g.los !== false && !self && !G.sees(s, w.camp.kinds, a, t)) return 'sem linha de visão';
    const ta = (a.effects || []).find((e: Solto) => E.effDef(w, e).flags?.taunt && e.by && alive(w.chars[e.by]) && w.chars[e.by].scene === a.scene); if (ta && E.rel(w, a, t) === 'enemy' && t.id !== ta.by && g.mode === 'single') return 'está provocado: só pode mirar em ' + w.chars[ta.by].name;
    const tc = (act.conds?.list || []).filter((q: Solto) => q.of === 'target'); if (tc.length && !(act.conds.mode === 'any' ? act.conds.list.some((q: Solto) => E.condOk(w, q, a, t)) : tc.every((q: Solto) => E.condOk(w, q, a, t)))) return 'exige ' + tc.map((q: Solto) => E.condText(w.camp, q)).join(' e ');
    return ''
  };
  E.areaOf = (w: Solto, a: Solto, act: Solto, pt: Solto) => {
    const g = act.target, s = w.scenes[a.scene]; const cells = g.mode === 'around' ? (() => { const o = [], R = +g.size || 1, z = (a.size || 1) - 1, ax = Math.round(a.x), ay = Math.round(a.y), A = { ...a, x: ax, y: ay, alt: 0 }; for (let y = ay - R; y <= ay + z + R; y++)for (let x = ax - R; x <= ax + z + R; x++)if (x >= 0 && y >= 0 && x < s.w && y < s.h && within(w, A, { x, y, size: 1 }, R)) o.push([x, y]); return o })() : G.areaCells(g.shape || 'circulo', a, pt, g.size, g.width, s.w, s.h);
    if (g.los === false) return cells; const sg = G.sightSegs(s, w.camp.kinds), o = g.mode === 'around' || g.shape === 'cone' || g.shape === 'linha' ? G.center(a) : { x: pt.x + .5, y: pt.y + .5 }; return cells.filter(([x, y]: Solto) => G.clear(o.x, o.y, x + .5, y + .5, sg))
  };
  /* a peça c está na altura que a área alcança? pt.alt é a altura do ponto mirado. Esferas afinam para cima e para baixo;
     cones e linhas sobem ou descem de quem usa até o ponto */
  E.naAltura = (w: Solto, a: Solto, act: Solto, pt: Solto, c: Solto) => {
    const g = act.target, R = +g.size || 1; if (g.mode === 'around') return !G.vgap(a, c) || within(w, a, c, R);
    const zp = +pt.alt || 0, za = +a.alt || 0, z0 = +c.alt || 0, s = c.size || 1, vao = (z: Solto, m: Solto) => Math.max(0, z0 - z - m, z - m - (z0 + s - 1)); if (!zp && !za && !z0) return true;
    if (g.shape === 'cone' || g.shape === 'linha') {
      const o = G.center(a), q = G.center(c), px = pt.x + .5 - o.x, py = pt.y + .5 - o.y, U = Math.hypot(px, py) || 1, u = Math.max(0, ((q.x - o.x) * px + (q.y - o.y) * py) / U), z = za + (zp - za) * Math.min(1, u / U);
      return vao(z, g.shape === 'cone' ? u * .62 + .25 : (+g.width || 1) / 2) <= .5 && Math.hypot(u, vao(za, 0)) <= R + ((a.size || 1) + s) / 2 + .1
    }
    const dz = vao(zp, 0); if (g.shape === 'quadrado') return dz <= R; if (!dz) return true;
    return G.cellsOf(c).some(([x, y]: Solto) => Math.hypot(x - pt.x, y - pt.y, dz) <= R + .15)
  };
  E.targetsOf = (w: Solto, a: Solto, act: Solto, p: Solto) => {
    const g = act.target || { mode: 'self' }, all = Object.values<Solto>(w.chars).filter((c: Solto) => c.scene === a.scene && !c.tpl);
    if (g.mode === 'self') return [a.id]; if (g.mode === 'single' || g.mode === 'multi') return p.targets || [];
    if (g.mode === 'allies' || g.mode === 'enemies') return all.filter(c => !E.canTarget(w, a, { ...act, target: { ...g, who: g.mode } }, c) && (!+g.range || within(w, a, c, E.rangeOf(w, a, act)))).map((c: Solto) => c.id);
    if (g.mode === 'area' || g.mode === 'around') {
      const S0 = w.scenes[a.scene], pt = p.point || { x: a.x, y: a.y }; let hit;
      if (S0.free) { const sg = G.sightSegs(S0, w.camp.kinds), ray = g.mode === 'around' || g.shape === 'cone' || g.shape === 'linha', o = ray ? G.center(a) : { x: pt.x + .5, y: pt.y + .5 }; hit = (c: Solto) => { const z = c.size || 1, m = z * .28; return [[z / 2, z / 2], [m, m], [z - m, m], [m, z - m], [z - m, z - m]].some(([i, j]) => (g.mode === 'around' ? within(w, a, c, +g.size || 1) : G.inArea(g.shape || 'circulo', a, pt, g.size, g.width, c.x + i, c.y + j)) && (g.los === false || G.clear(o.x, o.y, c.x + i, c.y + j, sg))) } }
      else { const k = new Set<Solto>((p.area || E.areaOf(w, a, act, pt)).map((c: Solto) => c.join())); hit = (c: Solto) => G.cellsOf(c).some((q: Solto) => k.has(q.join())) }
      return all.filter((c: Solto) => c.kind !== 'objeto' && !!c.down === !!g.down && !c.immortal && relOk(g.who || 'any', E.rel(w, a, c)) && (c.id !== a.id || (g.who === 'allies' || g.incSelf)) && hit(c) && E.naAltura(w, a, act, pt, c)).map((c: Solto) => c.id)
    }
    return []
  };
  const PT = (t: Solto) => E.TYPES[t]?.pt;
  function resolve(tx: Solto, aid: Solto, act: Solto, ids: Solto, x: Solto) {
    const a0 = tx.chars[aid]; if (!a0) return; const base = { ...x, src: aid, self: aid, critMult: act.hit?.mult, extra: { ...x.extra, alvos: ids.length } };
    const cast = (act.steps || []).filter((b: Solto) => (b.when || (PT(b.type) ? 'cast' : 'hit')) === 'cast'); runBlocks(tx, cast, { ...base, when: 'cast', tgt: ids[0] || null });
    const rest = (act.steps || []).filter((b: Solto) => !cast.includes(b)); if (!rest.length && act.hit?.mode !== 'ca') return;
    const reps = clamp(E.roll(act.repeat || 1, E.getter(tx, tx.chars[aid] || a0)).total, 1, 30);
    for (const id of ids) for (let r = 0; r < reps; r++) {
      const a = tx.chars[aid], t = tx.chars[id]; if (!a || a.down && aid !== id) return; if (!t || (t.down && !act.target?.down && r > 0)) break; if (t.down && !act.target?.down) break;
      const foe = act.hit?.mode === 'ca' || E.rel(tx, a, t) === 'enemy'; if (foe && act.hit?.mode !== 'auto') tx.fx.push({ k: 'go', s: aid, t: id, m: act.anim, c: act.animCor || undefined }); else if (aid !== id || String(act.anim || '').startsWith('v:')) tx.fx.push({ k: 'go', s: aid, t: id, m: act.anim || 'aura', c: act.animCor || undefined });
      const h = tryHit(tx, a, act, t, x), was = t.down;
      if (act.hit?.mode === 'ca') { emit(tx, h.ok ? 'hit' : 'miss', aid, 1, { other: id }); if (tx.chars[id]) { emit(tx, 'attacked', id, 1, { other: aid }); if (!h.ok) emit(tx, 'dodge', id, 1, { other: aid }) } if (h.crit) { emit(tx, 'crit', aid, 1, { other: id }); if (tx.chars[id]) emit(tx, 'critTaken', id, 1, { other: aid }) } }
      const pick = (k: Solto) => rest.filter((b: Solto) => (b.when || 'hit') === k), cx = { ...base, tgt: id, crit: h.crit, used: false, when: 'hit' };
      for (const b of rest) { const k = b.when || 'hit'; if (k === 'always' || (k === 'hit' && h.ok) || (k === 'miss' && !h.ok) || (k === 'crit' && h.crit)) runBlocks(tx, [b], cx) }
      if (!was && (!tx.chars[id] || tx.chars[id].down)) runBlocks(tx, pick('kill'), cx)
    }
  }
  E.use = (w: Solto, p: Solto) => {
    const tx: Solto = new Tx(w), a = tx.chars[p.actor], act = p.act, cs = act.cost || {}; if (!a) return null;
    const inC = tx.combat.on && tx.combat.order.some((q: Solto) => q.id === a.id);
    if (inC) p.reacao ? E.kindSpend(a, 'tp_reacao', 1) : E.kindSpend(a, E.kindOf(tx.camp, act).id, E.kindCost(tx.camp, act));
    for (const v of cs.vars || []) if (+v.n && E.varDef(tx, v.v)) addVar(tx, a.id, v.v, -v.n, 'custo');
    if (+cs.hp) { a.hp -= +cs.hp; tx.say('text', { t: a.id, x: 'paga ' + cs.hp + ' de vida' }); tx.fx.push({ k: 'dmg', t: a.id, a: +cs.hp, hp: a.hp }) }
    if (+cs.coins) { const k = tx.camp.currencies[0].id; a.coins = { ...a.coins, [k]: (+a.coins?.[k] || 0) - cs.coins } }
    if (+cs.cd) a.cd = { ...a.cd, [act.id]: +cs.cd }; if (+cs.uses) a.uses = { ...a.uses, [act.id]: (+a.uses?.[act.id] || 0) + 1 };
    if (p.item) { const i = (a.inv || []).findIndex((q: Solto) => q.id === p.item); if (i >= 0) { a.inv[i].qty--; if (a.inv[i].qty <= 0) a.inv.splice(i, 1) } }
    const area = ['area', 'around'].includes(act.target?.mode) ? E.areaOf(tx, a, act, p.point || { x: a.x, y: a.y }) : null, ids = E.targetsOf(tx, a, act, { ...p, area });
    if (area) tx.fx.push({ k: 'cells', c: area, an: { m: act.target.mode, s: act.target.shape || 'circulo', o: { x: a.x, y: a.y, size: a.size || 1 } }, ...(tx.scenes[a.scene].free && { sh: { m: act.target.mode, s: act.target.shape || 'circulo', r: +act.target.size || 1, w: +act.target.width || 1, p: p.point || null, o: { x: a.x, y: a.y, size: a.size } } }), dt: byId(tx.camp.dtypes, (act.steps || []).find((b: Solto) => b.type === 'damage')?.dt)?.color || '#fff' });
    resolve(tx, a.id, act, ids, { point: p.point, cells: p.cells, rot: p.rot, adv: p.adv, bonus: p.bonus, dn: p.dn, dd: p.dd, pre: p.pre, area: !!area });
    if (!tx.lines.length) tx.say('text', { x: ids.length ? 'nada acontece' : 'não atinge ninguém' });
    if (tx.chars[a.id]) emit(tx, 'useAction', a.id, 1, { other: ids[0], act: act.name });
    settle(tx); const out: Solto = tx.done(); out.head = { actor: a.id, name: a.name, team: a.team, title: (p.reacao ? 'Reação: ' : '') + act.name, desc: act.desc, targets: ids.map((i: Solto) => tx.name(i)) }; return out
  };
  /* se quem estava no turno sumiu, passa a vez */
  function settle(tx: Solto) { const cb = tx.combat; if (!cb.on) return; if (!cb.order.length) { cb.on = false; return } if (cb.pend) { delete cb.pend; begin(tx) } }

  /* ---------- movimento ---------- */
  E.pathCost = (w: Solto, c: Solto, path: Solto) => G.pathCost(w.scenes[c.scene], w.camp.kinds, c, path, E.metricOf(w, c.scene), +c.turn?.diag || 0, !!w.scenes[c.scene].free);
  E.move = (w: Solto, id: Solto, path: Solto, o: Solto = {}) => {
    const tx: Solto = new Tx(w), c = tx.chars[id]; if (!c || !path.length) return null; const s = tx.scenes[c.scene], from = { x: c.x, y: c.y, size: c.size, scene: c.scene, turn: c.turn }, went = [];
    go: for (const [x, y] of path) {
      if (s.free && !o.free) { const ax = c.x, ay = c.y, k = Math.max(1, Math.ceil(Math.hypot(x - ax, y - ay) / .25)); let de = G.cellsOf(c), last = de.join(';'); for (let i = 1; i <= k; i++) { c.x = Math.round((ax + (x - ax) * i / k) * 1000) / 1000; c.y = Math.round((ay + (y - ay) * i / k) * 1000) / 1000; const now = G.cellsOf(c).join(';'); if (now !== last) { last = now; enter(tx, id, [[c.x, c.y]], null, 'onEnter', de); if (tx.chars[id]) de = G.cellsOf(c); if (!tx.chars[id] || c.down || E.flag(tx, c, 'root')) { went.push([c.x, c.y]); break go } } } went.push([c.x, c.y]); continue }
      const de = G.cellsOf(c); c.x = x; c.y = y; went.push([x, y]); if (!o.free) { enter(tx, id, [[x, y]], null, 'onEnter', de); if (!tx.chars[id] || c.down || E.flag(tx, c, 'root')) break }
    }
    const { cost: n, diag } = o.free ? { cost: 0, diag: 0 } : E.pathCost(w, from, went);
    if (tx.combat.on && tx.combat.order.some((q: Solto) => q.id === id) && !o.free) c.turn = { ...c.turn, moved: r6((+c.turn?.moved || 0) + n), diag: (+c.turn?.diag || 0) + diag };
    if (!o.free) emit(tx, 'move', id, n, {}); settle(tx); const out: Solto = tx.done(); out.steps = n; out.head = { actor: id, name: c.name, team: c.team, title: 'Movimento' }; return out
  };

  /* subir ou descer: no combate gasta deslocamento, uma casa de altura vale uma casa andada */
  E.climb = (w: Solto, id: Solto, to: Solto, o: Solto = {}) => {
    const b = w.chars[id]; if (!b) return null; const from = +b.alt || 0; to = clamp(Math.round(+to || 0), -99, 999); if (to === from) return null;
    const cb = w.camp.combat, inC = !!cb?.on && cb.order.some((q: Solto) => q.id === id), st = w.camp.settings || {}, n = r6(Math.abs(to - from) * (E.metricOf(w, b.scene).step || 1));
    if (!o.gm) {
      if (b.down) return { err: b.name + ' está caído.' }; if (E.flag(w, b, 'root')) return { err: b.name + ' não consegue se mover.' }; if (inC && st.turns !== false && E.turnId(w) !== id) return { err: 'Espere a sua vez.' }; if (inC && st.moves !== false && n > E.moveLeft(w, b) + 1e-6) return { err: 'Sem deslocamento para isso neste turno.' };
      if (b.scene && Object.values<Solto>(w.chars).some((q: Solto) => q.id !== id && !q.tpl && !q.down && !q.hidden && q.scene === b.scene && !G.vgap({ ...b, alt: to }, q) && G.gap(b, q).every((v: Solto) => v < 1))) return { err: 'Já tem alguém nessa altura, bem ali.' };
      const sc = w.scenes[b.scene], fm = G.floorMap(w.camp.kinds); if (sc && from > 0 && to <= 0 && G.cellsOf(b).some(([x, y]: Solto) => fm[sc.tiles?.[y]?.[x]]?.solid)) return { err: 'Não dá para pousar nesse piso.' }
    }
    const tx: Solto = new Tx(w), c = tx.chars[id]; c.alt = to; if (inC) c.turn = { ...c.turn, moved: r6((+c.turn?.moved || 0) + n) }; if (to <= 0 && from > 0 && c.scene) enter(tx, id, [[c.x, c.y]], null); if (tx.chars[id]) emit(tx, 'move', id, n, {});
    settle(tx); const out: Solto = tx.done(); out.head = { actor: id, name: b.name, team: b.team, title: 'Altura' }; return out
  };

  /* ---------- combate ---------- */
  const resetVars = (tx: Solto, c: Solto, when: Solto) => { for (const v of tx.camp.vars || []) if (E.hasVar(c, v, tx) && (v.reset || 'combate') !== 'nunca' && when.includes(v.reset || 'combate')) { c.vars = { ...c.vars, [v.id]: E.varStart(tx, c, v) }; c.prog = Object.fromEntries(Object.entries<Solto>(c.prog || {}).map(([k, n]) => [k, k.startsWith(v.id + '.') ? 0 : n])) } };
  /* quem entra sozinho na lista: visível, de pé e com turno próprio */
  E.fights = (c: Solto) => !c.tpl && !c.down && !c.noTurn && !c.hidden && c.kind !== 'objeto';
  /* rola (ou recebe pronta) a iniciativa e prepara o personagem para lutar */
  function enlist(tx: Solto, c: Solto, fixed: Solto) {
    let v; if (fixed !== undefined && fixed !== '' && fixed !== null && !isNaN(+fixed)) { v = +fixed; tx.say('init', { t: c.id, total: v, fixed: true }) } else { const pl = E.pool(tx.camp, 'test'), r = toss(pl).nat, b = E.stat(tx, c, 'init'); v = r + b; tx.say('init', { t: c.id, nat: r, b, total: v }) }
    c.turn = { acts: 0, moved: 0 }; c.cd = {}; resetVars(tx, c, ['combate']); c.uses = dropUses(tx, c, ['combate']); return v
  }
  const offer = (tx: Solto, id: Solto) => { const c = tx.chars[id]; if (!c) return; for (const t of c.traits || []) { const d = t.ref ? byId(tx.camp.traits, t.ref) : t; if (d?.pick?.options?.length) c.pending = [...(c.pending || []).filter((p: Solto) => p.trait !== d.id), { trait: d.id, n: Math.min(+d.pick.n || 1, d.pick.options.length), options: d.pick.options }] } };
  E.startCombat = (w: Solto, sid: Solto, ids: Solto, fixed: Solto = {}) => {
    const tx: Solto = new Tx(w), cb = tx.combat; const list = (ids ? ids.map((i: Solto) => tx.chars[i]) : Object.values<Solto>(tx.chars).filter((c: Solto) => c.scene === sid && E.fights(c))).filter(Boolean); if (!list.length) return null;
    Object.assign(cb, { on: true, scene: sid, round: 1, i: 0, n: (cb.n || 0) + 1, order: [] });
    for (const c of list) cb.order.push({ id: c.id, v: enlist(tx, c, fixed[c.id]) });
    cb.order.sort((a: Solto, b: Solto) => b.v - a.v || (tx.chars[b.id].init || 0) - (tx.chars[a.id].init || 0));
    for (const o of cb.order.slice()) emit(tx, 'combatStart', o.id, 1, {});
    for (const o of cb.order) offer(tx, o.id);
    begin(tx); const out: Solto = tx.done(); out.head = { title: 'Combate iniciado' }; return out
  };
  /* entra ou sai com o combate já em andamento, sem mudar de quem é a vez */
  E.changeCombat = (w: Solto, join: Solto, leave: Solto, fixed: Solto = {}) => {
    const tx: Solto = new Tx(w), cb = tx.combat; if (!cb.on) return null;
    for (const id of leave) { const k = cb.order.findIndex((o: Solto) => o.id === id); if (k < 0) continue; cb.order.splice(k, 1); if (k < cb.i) cb.i--; else if (k === cb.i) cb.pend = true; if (cb.i >= cb.order.length) cb.i = 0; const c = tx.chars[id]; if (c) { c.turn = { acts: 0, moved: 0 }; c.pending = []; c.picked = []; tx.say('text', { t: id, x: 'sai do combate' }) } }
    for (const id of join) { const c = tx.chars[id]; if (!c || cb.order.some((o: Solto) => o.id === id)) continue; const v = enlist(tx, c, fixed[id]); let k = cb.order.findIndex((o: Solto) => o.v < v); if (k < 0) k = cb.order.length; cb.order.splice(k, 0, { id, v }); if (k <= cb.i && cb.order.length > 1 && !cb.pend) cb.i++; emit(tx, 'combatStart', id, 1, {}); offer(tx, id) }
    settle(tx); const out: Solto = tx.done(); out.head = { title: join.length ? 'Entrada no combate' : 'Saída do combate' }; return out
  };
  const allActs = (w: Solto, c: Solto) => E.contAcoes(w, c, [...(c.fase ? E.faseAcoes(c) : c.actions || []), ...(c.picked || []).map((i: Solto) => byId(w.camp.actions, i)).filter(Boolean), ...(c.inv || []).filter((i: Solto) => i.act && (i.on || (!i.equip && i.qty > 0))).map((i: Solto) => ({ ...i.act, id: 'i_' + i.id, name: i.act.name || i.name, icon: i.icon || i.act.icon, item: i.kind === 'consumivel' ? i.id : null, qty: i.kind === 'consumivel' ? i.qty : undefined }))]);
  E.actionsOf = allActs;
  function dropUses(tx: Solto, c: Solto, when: Solto) { const u = { ...c.uses }; for (const a of allActs(tx, c)) if (when.includes(a.cost?.reset || 'longo')) u[a.id] = 0; return u }
  E.choose = (w: Solto, id: Solto, trait: Solto, picks: Solto) => { const tx: Solto = new Tx(w), c = tx.chars[id]; c.pending = (c.pending || []).filter((p: Solto) => p.trait !== trait); c.picked = [...(c.picked || []), ...picks]; tx.say('text', { t: id, x: 'escolhe ' + picks.map((p: Solto) => byId(tx.camp.actions, p)?.name).join(', ') }); const out: Solto = tx.done(); out.head = { actor: id, name: c.name, team: c.team, title: byId(tx.camp.traits, trait)?.name || 'Escolha' }; return out };
  function begin(tx: Solto, guard = 0) {
    const cb = tx.combat, o = cb.order[cb.i]; if (!o || guard > 60) return; const c = tx.chars[o.id]; if (!c || c.down) { return advance(tx, guard + 1) }
    c.turn = { acts: 0, moved: 0 }; if (c.cd) c.cd = Object.fromEntries(Object.entries<Solto>(c.cd).map(([k, n]: Solto) => [k, Math.max(0, n - 1)])); tx.say('turn', { t: c.id });
    enter(tx, c.id, [[c.x, c.y]], null, 'onTurn'); if (tx.chars[c.id]) emit(tx, 'turnStart', c.id, 1, {});
    if (cb.pend) { delete cb.pend; return begin(tx, guard + 1) }
    const n = tx.chars[c.id]; if (n && n.down) return advance(tx, guard + 1);
    if (n && E.flag(tx, n, 'stun')) { tx.say('text', { t: n.id, x: 'perde o turno' }); finish(tx, n.id); if (cb.pend) { delete cb.pend; return begin(tx, guard + 1) } return advance(tx, guard + 1) }
  }
  function finish(tx: Solto, id: Solto) {
    const c = tx.chars[id]; if (!c) return; emit(tx, 'turnEnd', id, 1, {}); const d = tx.chars[id]; if (!d) return;
    for (const e of (d.effects || []).slice()) { const f = E.effDef(tx, e); let end = false; if (f.end?.attr) { const r = test(tx, id, f.end.attr, +f.end.dc || 12); if (r.ok) end = true } if (!end && e.rounds > 0) { e.rounds--; if (!e.rounds) end = true } if (end) { d.effects = d.effects.filter((q: Solto) => q.id !== e.id); tx.say('text', { t: id, x: 'não está mais sob ' + f.name }) } }
    const mx = E.stat(tx, d, 'hpMax'); if (d.hp > mx) d.hp = mx
  }
  function advance(tx: Solto, guard = 0) {
    const cb = tx.combat; if (!cb.order.length) { cb.on = false; return } if (guard > 60 || !cb.order.some((o: Solto) => alive(tx.chars[o.id]))) return; cb.i++;
    if (cb.i >= cb.order.length) {
      cb.i = 0; cb.round++; tx.say('round', { n: cb.round }); for (const s of Object.values<Solto>(tx.scenes)) { if (((s as Solto).blocks || []).some((b: Solto) => b.until && b.until <= cb.round)) (s as Solto).blocks = (s as Solto).blocks.filter((b: Solto) => !b.until || b.until > cb.round); if (((s as Solto).lights || []).some((b: Solto) => b.until && b.until <= cb.round)) (s as Solto).lights = (s as Solto).lights.filter((b: Solto) => !b.until || b.until > cb.round) }
      for (const c of Object.values<Solto>(tx.chars)) if ((c as Solto).until && (c as Solto).until <= cb.round && !(c as Solto).tpl) { tx.say('text', { x: (c as Solto).name + ' desaparece' }); tx.drop((c as Solto).id) } delete cb.pend;
      for (const o of cb.order.slice()) emit(tx, 'roundStart', o.id, 1, {}); delete cb.pend; if (cb.i >= cb.order.length) cb.i = 0
    }
    begin(tx, guard)
  }
  E.nextTurn = (w: Solto) => { const tx: Solto = new Tx(w), cb = tx.combat; if (!cb.on) return null; const cur = cb.order[cb.i]?.id; if (cur) finish(tx, cur); if (cb.pend) { delete cb.pend; begin(tx) } else advance(tx); const out: Solto = tx.done(); out.head = { title: 'Próximo turno' }; return out };
  E.endCombat = (w: Solto) => {
    const tx: Solto = new Tx(w), cb = tx.combat; for (const o of cb.order || []) { const c = tx.chars[o.id]; if (!c) continue; c.turn = { acts: 0, moved: 0 }; c.cd = {}; c.pending = []; c.picked = []; c.effects = (c.effects || []).filter((e: Solto) => !e.rounds); c.uses = dropUses(tx, c, ['combate']); resetVars(tx, c, ['combate']); if (c.until && c.vanish) tx.drop(c.id) }
    for (const s of Object.values<Solto>(tx.scenes)) if (((s as Solto).blocks || []).some((b: Solto) => b.until) || ((s as Solto).lights || []).some((b: Solto) => b.until)) { (s as Solto).blocks = ((s as Solto).blocks || []).filter((b: Solto) => !b.until); (s as Solto).lights = ((s as Solto).lights || []).filter((b: Solto) => !b.until) }
    Object.assign(cb, { on: false, order: [], i: 0, round: 0 }); delete cb.pend; const out: Solto = tx.done(); out.head = { title: 'Fim do combate' }; return out
  };

  /* ---------- descanso ---------- */
  E.restList = (camp: Solto) => Object.entries<Solto>(camp.rest || {}).map(([id, r]: Solto) => ({ id, ...r }));
  /* um descanso pode valer também por outros: o longo renova o que o curto renova */
  E.restCovers = (camp: Solto, id: Solto, seen: Solto[] = []) => { if (seen.includes(id) || !camp.rest?.[id]) return seen; seen.push(id); for (const k of camp.rest[id].inc || (id === 'longo' ? ['curto'] : [])) E.restCovers(camp, k, seen); return seen };
  E.resetOpts = (camp: Solto) => [['combate', 'a cada combate'], ...E.restList(camp).map((r: Solto) => [r.id, 'com ' + r.name.toLowerCase()]), ['nunca', 'nunca']];
  E.restText = (camp: Solto, r: Solto) => { const o = []; if (+r.hp) o.push('recupera ' + r.hp + '% da vida'); if (r.f) o.push((+r.hp ? 'mais ' : 'recupera ') + r.f + ' de vida'); if (r.clear === 'bad') o.push('tira efeitos ruins'); if (r.clear === 'all') o.push('tira todos os efeitos'); if (r.revive) o.push('levanta quem caiu'); for (const b of r.steps || []) o.push(E.stepText(camp, b)); if (+r.coins) o.push('custa ' + r.coins + ' ' + (camp.currencies[0]?.short || '') + ' por pessoa'); if (r.item) o.push('gasta 1 ' + r.item + ' por pessoa'); return o.length ? o.join(', ') : 'só renova usos e variáveis' };
  E.rest = (w: Solto, ids: Solto, kind: Solto) => {
    const tx: Solto = new Tx(w), cf = tx.camp.rest?.[kind]; if (!cf) return { err: 'Este tipo de descanso não existe mais.' }; const cov = E.restCovers(tx.camp, kind); let any = 0;
    for (const id of ids) {
      const c = tx.chars[id]; if (!c) continue; if (c.down && !cf.revive) { tx.say('text', { t: id, x: 'está caído e não descansa' }); continue }
      if (+cf.coins) { const k = tx.camp.currencies[0].id; if ((+c.coins?.[k] || 0) < +cf.coins) { tx.say('text', { t: id, x: 'não tem moedas para este descanso' }); continue } c.coins = { ...c.coins, [k]: c.coins[k] - cf.coins } }
      if (cf.item) { const i = (c.inv || []).findIndex((q: Solto) => slug(q.name) === slug(cf.item) && q.qty > 0); if (i < 0) { tx.say('text', { t: id, x: 'não tem ' + cf.item }); continue } c.inv = c.inv.slice(); c.inv[i] = { ...c.inv[i], qty: c.inv[i].qty - 1 }; if (!c.inv[i].qty) c.inv.splice(i, 1) }
      any++; if (cf.clear === 'all') c.effects = []; else if (cf.clear === 'bad') c.effects = (c.effects || []).filter((e: Solto) => E.effDef(tx, e).good);
      const mx = E.stat(tx, c, 'hpMax'), b = c.hp, x = cf.f ? Math.max(0, E.roll(cf.f, E.getter(tx, c)).total) : 0; c.hp = clamp(Math.round(c.hp + mx * (+cf.hp || 0) / 100 + x), 0, mx); if (c.hp > 0) c.down = false;
      c.uses = dropUses(tx, c, [...cov, 'combate']); c.cd = {}; resetVars(tx, c, cov); if (cf.tmp ?? kind === 'longo') c.tmp = 0; c.turn = { acts: 0, moved: 0 };
      if (c.hp !== b || !cf.steps?.length) { tx.say('heal', { t: id, a: c.hp - b, hp: c.hp, f: cf.f || undefined }); tx.fx.push({ k: 'heal', t: id, a: c.hp - b, hp: c.hp }) }
      if (cf.steps?.length) runBlocks(tx, cf.steps, { src: id, self: id, tgt: id, when: 'hit', block: true }); if (tx.chars[id]) emit(tx, 'rest', id, 1, {})
    }
    if (!any && !tx.lines.length) return { err: 'Ninguém descansou.' }; const out: Solto = tx.done(); out.head = { title: cf.name || 'Descanso' }; return out
  };

  /* ---------- comércio ---------- */
  E.price = (w: Solto, buyer: Solto, item: Solto, rate = 100) => Math.max(0, Math.ceil((+item.price || 0) * rate / 100 * (1 + E.modSum(w, buyer, 'price').pct / 100)));
  E.trade = (w: Solto, { buyer, seller, item, qty = 1, sell }: Solto) => {
    const tx: Solto = new Tx(w), b = tx.chars[buyer], s = tx.chars[seller]; if (!b || !s) return { err: 'personagem não encontrado' };
    const cat = sell ? b.inv : s.shop?.stock, i = (cat || []).findIndex((q: Solto) => q.id === item), it = cat?.[i]; if (!it) return { err: 'o item acabou' }; const cur = it.cur || tx.camp.currencies[0].id, sh = byId(tx.camp.currencies, cur)?.short || '';
    const lim = it.qty === '' || it.qty == null ? Infinity : +it.qty; qty = Math.min(qty, lim); if (qty < 1) return { err: 'o item acabou' };
    const cost = sell ? Math.floor((+it.price || 0) * (+s.shop?.rate || 50) / 100) * qty : E.price(tx, b, it) * qty, pay = sell ? s : b, get = sell ? b : s;
    if ((+pay.coins?.[cur] || 0) < cost && !(sell && s.shop?.endless !== false)) return { err: sell ? s.name + ' não tem moedas suficientes' : 'faltam ' + (cost - (+pay.coins?.[cur] || 0)) + ' ' + sh };
    pay.coins = { ...pay.coins, [cur]: Math.max(0, (+pay.coins?.[cur] || 0) - cost) }; get.coins = { ...get.coins, [cur]: (+get.coins?.[cur] || 0) + cost };
    if (lim !== Infinity) { it.qty = lim - qty; if (!it.qty) cat.splice(i, 1) }
    const copy = { ...clone(it), qty, on: false }; if (sell) { s.shop.stock = addItem(s.shop.stock, copy) } else { b.inv = addItem(b.inv, copy); emit(tx, 'spent', b.id, cost, { other: seller }) }
    tx.say('text', { x: (sell ? 'vende ' : 'compra ') + qty + '× ' + it.name + ' por ' + cost + ' ' + sh }); const out: Solto = tx.done(); out.head = { actor: b.id, name: b.name, team: b.team, title: sell ? 'Venda' : 'Compra', targets: [s.name] }; return out
  };
  const addItem = E.addItem = (list: Solto, it: Solto) => { list = [...(list || [])]; const same = list.find((q: Solto) => q.name === it.name && !q.equip && !it.equip && q.qty !== '' && q.qty != null); if (same) same.qty = +same.qty + +it.qty; else { if (list.some((q: Solto) => q.id === it.id)) it.id = rid(); list.push(it) } return list };
  E.give = (w: Solto, { from, to, item, qty = 1, cur, amt }: Solto) => {
    const tx: Solto = new Tx(w), a = tx.chars[from], b = tx.chars[to]; if (!a || !b) return { err: 'personagem não encontrado' };
    if (cur) { amt = Math.floor(+amt); if (!(amt > 0)) return { err: 'informe um valor' }; if ((+a.coins?.[cur] || 0) < amt) return { err: 'moedas insuficientes' }; a.coins = { ...a.coins, [cur]: a.coins[cur] - amt }; b.coins = { ...b.coins, [cur]: (+b.coins?.[cur] || 0) + amt }; tx.say('text', { x: 'entrega ' + amt + ' ' + (byId(tx.camp.currencies, cur)?.short || '') + ' para ' + b.name }) }
    else { const i = (a.inv || []).findIndex((q: Solto) => q.id === item); if (i < 0) return { err: 'item não encontrado' }; const it = a.inv[i]; qty = Math.min(qty, it.qty || 1); b.inv = addItem(b.inv, { ...clone(it), qty, on: false }); it.qty -= qty; if (it.qty <= 0) a.inv.splice(i, 1); tx.say('text', { x: 'entrega ' + qty + '× ' + it.name + ' para ' + b.name }) }
    const out: Solto = tx.done(); out.head = { actor: from, name: a.name, team: a.team, title: 'Entrega' }; return out
  };

  /* ajuste direto pelo mestre, com os mesmos avisos e gatilhos opcionais */
  E.adjust = (w: Solto, id: Solto, d: Solto, events: Solto) => { const tx: Solto = new Tx(w), c = tx.chars[id]; if (!c) return null; if (events) { d < 0 ? damage(tx, null, id, -d, '', {}) : heal(tx, null, id, d) } else { c.hp = clamp(c.hp + d, 0, E.stat(tx, c, 'hpMax')); tx.say(d < 0 ? 'dmg' : 'heal', { t: id, a: Math.abs(d), hp: c.hp }); tx.fx.push({ k: d < 0 ? 'dmg' : 'heal', t: id, a: Math.abs(d), hp: c.hp }); if (d < 0 && c.fases?.length) E.faseCai(tx, id, null); c.down = c.hp <= 0 } settle(tx); const out: Solto = tx.done(); out.head = { title: 'Ajuste de vida', actor: id, name: c.name, team: c.team }; return out };
  E.sheetTest = (w: Solto, id: Solto, attr: Solto, o: Solto) => { const tx: Solto = new Tx(w), c = tx.chars[id]; test(tx, id, attr, o?.dc ?? null, o); const out: Solto = tx.done(); out.head = { actor: id, name: c.name, team: c.team, title: 'Teste de ' + (byId(tx.camp.attrs, attr)?.name || attr) }; return out };
  E.freeRoll = (w: Solto, c: Solto, f: Solto, extra: Solto) => { const er = E.formulaError(f); if (er) return { err: er }; const r = E.roll(f, E.getter(w, c, null, extra)); return r };

  /* ---------- valores padrão ---------- */
  E.newChar = (o: Solto) => ({ id: 'c' + rid(), name: 'Novo personagem', kind: 'npc', art: 'guerreiro', img: null, forma: '', scene: null, x: 0, y: 0, alt: 0, size: 1, rot: 0, team: 'viloes', controllers: [], hidden: false, level: 1, hp: 20, hpMax: 20, tmp: 0, ca: 12, move: 6, init: 0, attrs: {}, res: {}, vars: {}, prog: {}, traits: [], effects: [], actions: [], auras: [], inv: [], coins: {}, vision: 12, dark: 0, light: { on: false, bright: 3, dim: 6, color: '#ffcf87' }, turn: { acts: 0, moved: 0 }, notes: '', down: false, tpl: false, ...o });
  E.newAction = (o: Solto) => ({ id: 'a' + rid(), name: 'Nova ação', icon: 'espada', desc: '', cost: { act: 1, vars: [], hp: 0, coins: 0, cd: 0, uses: 0, reset: 'longo' }, conds: { mode: 'all', list: [] }, target: { mode: 'single', who: 'enemies', range: 1, n: 3, shape: 'circulo', size: 2, width: 1, los: true }, repeat: '1', hit: { mode: 'ca', n: '', d: 0, bonus: '0', adv: 0, crit: '', mult: 2, attr: 'agi', dc: '13' }, steps: [], ...o });
  E.newStep = (type: Solto, o: Solto) => ({ id: rid(), type, when: E.TYPES[type].pt ? 'cast' : 'hit', to: 'target', r: 0, chance: 100, ...clone(E.TYPES[type].d), ...o });
  E.stepText = (camp: Solto, b: Solto) => { const T = E.TYPES[b.type]?.n || ''; switch (b.type) { case 'damage': return b.f + ' de dano' + (byId(camp.dtypes, b.dt) ? ' (' + byId(camp.dtypes, b.dt).name.toLowerCase() + ')' : '') + (+b.mult && +b.mult !== 100 ? ' × ' + b.mult + '%' : ''); case 'heal': return 'cura ' + b.f; case 'shield': return b.f + ' de vida temporária'; case 'effect': return (byId(camp.effects, b.eff)?.name || 'efeito') + (+b.stacks > 1 ? ' ×' + b.stacks : ''); case 'vari': { const n = E.varDef({ camp }, b.v)?.name || 'variável'; return b.op === '=' ? n + ' fica em ' + b.f : b.op + b.f + ' ' + n } case 'campo': return (b.op === '=' ? (E.fieldList(camp).find((q: Solto) => q.id === b.k)?.name || 'campo') + ' fica em ' + b.f : b.op + b.f + ' ' + (E.fieldList(camp).find((q: Solto) => q.id === b.k)?.name || 'campo')); case 'test': return 'teste de ' + (byId(camp.attrs, b.attr)?.name || '') + ' CD ' + b.dc; case 'blocks': return 'blocos de ' + (byId(camp.kinds, b.kind)?.name || '?'); case 'summon': return 'invoca personagem'; case 'push': return (b.dir === 'pull' ? 'puxa ' : 'empurra ') + b.n; case 'chain': return byId(camp.actions, b.act)?.name || T }return T.toLowerCase() };
  E.actionText = (camp: Solto, a: Solto) => { const g = a.target || {}, t = ({ self: 'em si', single: '1 alvo', multi: 'até ' + g.n + ' alvos', area: (({ circulo: 'círculo', quadrado: 'quadrado', cone: 'cone', linha: 'linha' } as Solto)[g.shape] || 'área') + ' ' + g.size, around: 'em volta, ' + g.size, point: 'um ponto', allies: 'todos os aliados', enemies: 'todos os inimigos' } as Solto)[g.mode]; const o = [t]; if (['single', 'multi', 'area', 'point'].includes(g.mode)) o.push('alcance ' + (g.range || 1)); if (String(a.repeat || '1') !== '1') o.push(a.repeat + ' vezes'); const k = E.kindOf(camp, a); if (k.id !== 'tp_acao' || a.cost?.act > 1) o.unshift((a.cost?.act > 1 && k.id !== 'tp_livre' ? a.cost.act + '× ' : '') + k.name.toLowerCase()); if (a.reage && k.id !== 'tp_reacao') o.push('reação'); return o.join(', ') };
  root.E = E;
}

/*
 * Conteúdo personalizado: motor.
 *
 * E.concede(mundo, personagem) lê as entidades da campanha e o que a ficha tem, e devolve tudo que elas dão:
 * bônus, gatilhos, ações, recursos, resistências, escolhas. Nada disso é gravado na ficha. Por isso subir ou
 * descer de nível, remover uma classe ou recarregar a página nunca deixa sobra nem aplica em dobro.
 *
 * Para criar um tipo novo de ação de característica: C.CONCEDE.meuTipo = {n, d, texto, aplica} aqui
 * e C.FORMAS.meuTipo em vttEditor.
 */
function vttMotor(root: Solto) {
  "use strict";
  const E = root.E;
  const C: Solto = (root.C = {});
  const porId = E.byId;

  /* ---------- categorias e regras do sistema ---------- */
  const CATS: Categoria[] = [
    { id: "classe", name: "Classes", um: "Classe", icon: "espada", niveis: true },
    { id: "subclasse", name: "Subclasses", um: "Subclasse", icon: "escudo", pai: "classe", uma: true, exigePai: true },
    { id: "raca", name: "Raças", um: "Raça", icon: "folha", uma: true },
    { id: "subraca", name: "Sub-raças", um: "Sub-raça", icon: "folha", pai: "raca", uma: true },
    { id: "habilidade", name: "Habilidades", um: "Habilidade", icon: "raio", acao: true },
    { id: "talento", name: "Talentos", um: "Talento", icon: "estrela", acao: true },
    { id: "magia", name: "Magias", um: "Magia", icon: "espiral", acao: true },
    { id: "antecedente", name: "Antecedentes", um: "Antecedente", icon: "coruja", uma: true },
    { id: "proficiencia", name: "Proficiências", um: "Proficiência", icon: "punho" },
    { id: "outro", name: "Outros", um: "Outro conteúdo", icon: "totem", acao: true },
  ];
  const CFG: ConfigConteudo = {
    multi: false, multiMax: 0, multiReq: "nova", multiAtual: true, nivelMax: 20, nivelAuto: true, vida: "troca",
    hpMode: "media", reqPerde: "mantem", trava: true, jogPoe: false, jogSobe: false, jogEscolhe: true,
  };
  C.CATS = CATS;
  C.CFG = CFG;
  C.cats = (camp: Solto): Categoria[] => (camp?.contCats?.length ? camp.contCats : CATS);
  C.cat = (camp: Solto, id: string): Categoria =>
    porId(C.cats(camp), id) || { id, name: "Sem categoria", um: "Conteúdo", icon: "totem", acao: true };
  C.cfg = (camp: Solto): ConfigConteudo => ({ ...CFG, ...camp?.contCfg });

  const NADA: Entidade[] = [];
  C.lista = (camp: Solto): Entidade[] => camp?.conteudo || NADA;
  const indices = new WeakMap<object, Map<string, Entidade>>();
  const indice = (camp: Solto): Map<string, Entidade> => {
    const l = C.lista(camp);
    let m = indices.get(l);
    if (!m) indices.set(l, (m = new Map(l.map((e: Entidade) => [e.id, e]))));
    return m;
  };
  C.ent = (camp: Solto, id: string): Entidade | null => indice(camp).get(id) || null;
  C.nome = (camp: Solto, id: string): string => C.ent(camp, id)?.name || "conteúdo apagado";
  /** Pacotes desligados somem das opções, mas quem já tem o conteúdo continua com ele. */
  C.ligada = (camp: Solto, e: Entidade) => !(e.pac && porId(camp.contPacs, e.pac)?.off);
  C.novoId = (nome: string) => E.slug(nome).slice(0, 18).replace(/^(\d)/, "x$1") + "_" + E.rid().slice(0, 5);
  C.nova = (cat: string, o: Solto = {}): Entidade => ({ id: "", cat, name: "", desc: "", feats: [], ...o });
  C.novaFeat = (o: Solto = {}): Caracteristica => ({ id: "f" + E.rid(), name: "", desc: "", n: 1, g: [], ...o });
  C.novaConc = (t: string, o: Solto = {}): Concessao => ({ id: "g" + E.rid(), t, ...E.clone(C.CONCEDE[t].d), ...o });

  /** Troca "nivelclasse" pelo nível de quem dá a característica, em qualquer fórmula do objeto. */
  const comNivel = (o: Solto, n: number) =>
    o === undefined ? o : JSON.parse(JSON.stringify(o).replace(/\bnivelclasse\b/g, String(n)));
  const media = (w: Solto, c: Solto, f: string) => E.roll(f || "0", E.getter(w, c), { avg: true }).total;

  /** Níveis nas classes que ainda existem. */
  const niveisDe = (camp: Solto, c: Solto): number =>
    (c.cont?.ents || []).reduce((t: number, i: Instancia) => {
      const e = C.ent(camp, i.id);
      return t + (e && C.cat(camp, e.cat).niveis ? +i.n || 0 : 0);
    }, 0);
  /** Nível do personagem: a soma das classes, ou o número da ficha quando não há classes. */
  E.nivel = (w: Solto, c: Solto): number => {
    const n = c.cont ? niveisDe(w.camp, c) : 0;
    return n && C.cfg(w.camp).nivelAuto ? n : +c.level || 1;
  };
  C.coluna = (e: Entidade, id: string, n: number): number => {
    const v = porId(e.cols, id)?.v || [];
    for (let i = Math.min(n, v.length) - 1; i >= 0; i--) if (v[i] !== "" && v[i] != null) return +v[i] || 0;
    return 0;
  };

  /* ---------- o que uma característica pode fazer ---------- */
  /* aplica(g, r, x): r é o Resultado em montagem; x tem {w, c, p, f, mods, triggers, poe, n} */
  const nomeDe = (l: Solto[], id: string) => porId(l, id)?.name || "?";
  const alvoTxt = (camp: Solto, a: string) =>
    a === "*" ? "todas as ações" : a === "*ca" ? "todos os ataques" : a?.startsWith("e:") ? C.nome(camp, a.slice(2)) : nomeDe(camp.actions, a?.slice(2));
  C.MELHORA = [
    ["kind", "tipo de ação (passa a ser)"],
    ["repeat", "vezes que acontece"], ["dmg", "dano"], ["bonus", "acerto"], ["range", "alcance"], ["size", "tamanho da área"],
    ["uses", "limite de usos"], ["cd", "espera entre usos"],
  ];
  C.modTxt = (camp: Solto, m: Solto) =>
    (E.statList(camp).find((s: Solto) => s[0] === m.s)?.[1] || "?") + " " + (m.op === "=" ? "= " : +m.v < 0 ? "" : "+") + m.v + (m.op === "%" ? "%" : "");
  C.CONCEDE = {
    mod: {
      n: "Mudar valores (atributos, vida, CA, testes...)", d: { mods: [] },
      texto: (camp: Solto, g: Solto) => (g.mods || []).map((m: Solto) => C.modTxt(camp, m)).join(", "),
      aplica: (g: Solto, _r: Resultado, x: Solto) => x.mods.push(...(g.mods || [])),
    },
    ent: {
      n: "Dar outro conteúdo (habilidade, magia, talento...)", d: { ent: "" },
      texto: (camp: Solto, g: Solto) => "dá " + C.nome(camp, g.ent),
      aplica: (g: Solto, _r: Resultado, x: Solto) => x.poe(g.ent, x.f.name),
    },
    prof: {
      n: "Dar proficiências", d: { ents: [] },
      texto: (camp: Solto, g: Solto) => "proficiência em " + (g.ents || []).map((i: string) => C.nome(camp, i)).join(", "),
      aplica: (g: Solto, _r: Resultado, x: Solto) => (g.ents || []).forEach((i: string) => x.poe(i, x.f.name)),
    },
    acao: {
      n: "Dar uma ação da biblioteca", d: { act: "" },
      texto: (camp: Solto, g: Solto) => "dá a ação " + nomeDe(camp.actions, g.act),
      aplica: (g: Solto, r: Resultado, x: Solto) => daAcao(x.w, r, g.act),
    },
    tira: {
      n: "Tirar uma habilidade ou ação", d: { alvo: "" },
      texto: (camp: Solto, g: Solto) => "tira " + alvoTxt(camp, g.alvo),
      aplica: (g: Solto, r: Resultado) => g.alvo && r.tira.add(g.alvo),
    },
    melhora: {
      n: "Melhorar uma ação", d: { alvo: "*ca", what: "dmg", v: "1" },
      texto: (camp: Solto, g: Solto) =>
        g.what === "kind" ? alvoTxt(camp, g.alvo) + " passa a ser " + (E.byId(E.actKinds(camp), g.v)?.name.toLowerCase() || "?") :
          C.MELHORA.find((m: Solto) => m[0] === g.what)?.[1] + " " + (String(g.v)[0] === "-" ? "" : "+") + g.v + " em " + alvoTxt(camp, g.alvo),
      aplica: (g: Solto, r: Resultado) => r.melhoras.push(g),
    },
    recurso: {
      n: "Dar um recurso (com limite)", d: { v: "", max: "" },
      texto: (camp: Solto, g: Solto) => "recurso " + nomeDe(camp.vars, g.v) + (g.max !== "" ? ", até " + g.max : ""),
      aplica: (g: Solto, r: Resultado) => {
        if (g.v) r.vars.set(g.v, [...(r.vars.get(g.v) || []), ...(g.max === "" || g.max == null ? [] : [String(g.max)])]);
      },
    },
    resist: {
      n: "Dar resistência, imunidade ou fraqueza a dano", d: { dt: "", v: 50 },
      texto: (camp: Solto, g: Solto) => (+g.v === 0 ? "imune a dano " : +g.v < 100 ? "resiste a dano " : "fraco contra dano ") + nomeDe(camp.dtypes, g.dt).toLowerCase() + " (" + g.v + "%)",
      aplica: (g: Solto, r: Resultado) => {
        /* resistências não se somam: vale a melhor */
        const v = +g.v, a = r.resist.get(g.dt);
        r.resist.set(g.dt, a == null ? v : Math.min(a, v) < 100 ? Math.min(a, v) : Math.max(a, v));
      },
    },
    imune: {
      n: "Dar imunidade a condições", d: { effs: [] },
      texto: (camp: Solto, g: Solto) => "imune a " + (g.effs || []).map((i: string) => nomeDe(camp.effects, i)).join(", "),
      aplica: (g: Solto, r: Resultado) => (g.effs || []).forEach((i: string) => r.imune.add(i)),
    },
    efeito: {
      n: "Deixar sob uma condição", d: { eff: "" },
      texto: (camp: Solto, g: Solto) => "sempre sob " + nomeDe(camp.effects, g.eff),
      aplica: (g: Solto, r: Resultado) => g.eff && !r.effs.includes(g.eff) && r.effs.push(g.eff),
    },
    esc: {
      n: "Pedir uma escolha", d: { name: "", tipo: "ent", cat: "talento", lista: [], n: "1", obrig: true, troca: false },
      texto: (camp: Solto, g: Solto) => "escolha: " + C.escNome(camp, g),
      aplica: (g: Solto, r: Resultado, x: Solto) => escolha(g, r, x),
    },
    libera: {
      n: "Abrir opções novas numa escolha", d: { esc: "", ents: [] },
      texto: (camp: Solto, g: Solto) => "abre a opção " + (g.ents || []).map((i: string) => C.nome(camp, i)).join(", "),
      aplica: (g: Solto, r: Resultado) => g.esc && r.libera.set(g.esc, [...(r.libera.get(g.esc) || []), ...(g.ents || [])]),
    },
    regra: {
      n: "Regra: quando algo acontecer, faça", d: { triggers: [] },
      texto: (camp: Solto, g: Solto) =>
        (g.triggers || []).map((t: Solto) => E.eventOne(t.on) + ": " + ((t.blocks || []).map((b: Solto) => E.stepText(camp, b)).join(", ") || "nada")).join("; "),
      aplica: (g: Solto, _r: Resultado, x: Solto) => x.triggers.push(...(g.triggers || []).map((t: Solto, i: number) => ({ ...t, id: g.id + (t.id || i) }))),
    },
  };
  C.concTxt = (camp: Solto, g: Concessao) => C.CONCEDE[g.t]?.texto(camp, g) || "";
  C.featTxt = (camp: Solto, f: Caracteristica) => f.g.map((g) => C.concTxt(camp, g)).filter(Boolean).join("; ");
  C.escNome = (camp: Solto, g: Solto): string =>
    g.name || (g.tipo === "pontos" ? "Pontos de atributo" : g.tipo === "acao" ? "Ação" : g.tipo === "opcao" ? "Opção" : C.cat(camp, g.cat).um);

  const daAcao = (w: Solto, r: Resultado, id: string) => {
    const a = porId(w.camp.actions, id);
    if (a && !r.acoes.some((q) => q.id === a.id)) r.acoes.push(a);
  };

  /* ---------- escolhas ---------- */
  const somaPontos = (v: Solto) => Object.values(v || {}).reduce((t: number, n) => t + Math.max(0, +(n as number) || 0), 0);
  const contaEsc = (g: Solto, v: Solto): number => (g.tipo === "pontos" ? somaPontos(v) : Array.isArray(v) ? v.length : 0);
  function escolha(g: Concessao, r: Resultado, x: Solto) {
    const { w, c, p, f } = x;
    const key = p.k + "." + g.id;
    const n = Math.max(0, Math.trunc(media(w, c, String(g.n ?? 1))));
    let val = c.cont?.esc?.[key];
    const suspende = C.cfg(w.camp).reqPerde === "suspende";
    if (g.tipo === "pontos") {
      val = val && !Array.isArray(val) && somaPontos(val) <= n ? val : {};
      for (const a in val) if (+val[a] > 0) x.mods.push({ s: "attr:" + a, op: "+", v: +val[a] });
    } else {
      val = (Array.isArray(val) ? val : []).filter((i: string) =>
        g.tipo === "opcao" ? porId(g.opts, i) : g.tipo === "acao" ? porId(w.camp.actions, i) : C.ent(w.camp, i)).slice(0, n);
      for (const i of val) {
        const o = g.tipo === "opcao" ? porId(g.opts, i) : g.tipo === "ent" ? C.ent(w.camp, i) : null;
        if (suspende && o && !C.reqOk(w, c, o.req, x.antes)) {
          r.bloq.push({ f: { ...f, name: o.name }, p, falta: C.faltas(w, c, o.req, x.antes).join("; ") });
          continue;
        }
        if (g.tipo === "acao") daAcao(w, r, i);
        else if (g.tipo === "opcao") aplicaTodas(comNivel(o.g || [], p.n), r, x);
        else x.poe(i, C.escNome(w.camp, g));
      }
    }
    r.esc.push({ key, g, p, f, n, val, falta: Math.max(0, n - contaEsc(g, val)) });
  }
  const aplicaTodas = (l: Concessao[], r: Resultado, x: Solto) => {
    for (const g of l) C.CONCEDE[g.t]?.aplica(g, r, x);
  };

  /* ---------- requisitos ---------- */
  /** Atributo sem efeitos passageiros: o da ficha mais o que o conteúdo dá. */
  const atributo = (w: Solto, c: Solto, a: string, r: Resultado) => {
    let v = +c.attrs?.[a] || 0;
    for (const s of r.fontes) for (const m of s.mods) if (m.s === "attr:" + a && !m.conds?.list?.length) {
      const n = typeof m.v === "number" ? m.v : media(w, c, m.v);
      v = m.op === "=" ? n : m.op === "%" ? v * (1 + n / 100) : v + n;
    }
    return Math.round(v);
  };
  const chaveLivre = (t: string) => E.slug(t || "");
  const conta = (op: string, a: number, b: number) =>
    op === "<" ? a < b : op === "<=" ? a <= b : op === ">" ? a > b : op === "=" ? a === b : op === "!=" ? a !== b : a >= b;
  const cond1 = (w: Solto, c: Solto, q: Solto, r: Resultado): boolean => {
    switch (q.t) {
      case "nivel": return conta(q.op, E.nivel(w, c), +q.v || 0);
      case "classe": return conta(q.op, r.ents.get(q.k)?.n || 0, +q.v || 0);
      case "ent": case "prof": return r.ents.has(q.k);
      case "noent": return !r.ents.has(q.k);
      case "attr": return conta(q.op, atributo(w, c, q.k, r), +q.v || 0);
      case "livre": return !!c.cont?.ok?.[chaveLivre(q.k)];
      case "acao": return E.actionsOf(w, c).some((a: Solto) => E.slug(a.name) === E.slug(q.k || ""));
    }
    return E.condOk(w, { ...q, of: "self" }, c, null);
  };
  C.reqOk = (w: Solto, c: Solto, cs?: Condicoes, r: Resultado = E.concede(w, c)): boolean => {
    const l = cs?.list;
    if (!l?.length) return true;
    return cs!.mode === "any" ? l.some((q) => cond1(w, c, q, r)) : l.every((q) => cond1(w, c, q, r));
  };
  /** O que falta, em texto. Vazio quando está tudo certo. */
  C.faltas = (w: Solto, c: Solto, cs?: Condicoes, r: Resultado = E.concede(w, c)): string[] => {
    if (C.reqOk(w, c, cs, r)) return [];
    const l = cs!.list.filter((q) => !cond1(w, c, q, r)).map((q) => E.condText(w.camp, { ...q, of: "self" }));
    return cs!.mode === "any" ? [l.join(" ou ")] : l;
  };
  C.reqTxt = (camp: Solto, cs?: Condicoes) =>
    (cs?.list || []).map((q) => E.condText(camp, { ...q, of: "self" })).join(cs?.mode === "any" ? " ou " : ", ");

  /* condições novas, que valem em toda a mesa: ações, bônus, gatilhos e pré-requisitos */
  const pelaFicha = (w: Solto, q: Solto, c: Solto) => cond1(w, c, q, E.concede(w, c));
  Object.assign(E.CONDS, {
    nivel: { n: "Nível do personagem", num: 1, ok: pelaFicha },
    classe: { n: "Nível em", num: 1, key: "classe", ok: pelaFicha },
    ent: { n: "Tem o conteúdo", key: "ent", ok: pelaFicha },
    noent: { n: "Não tem o conteúdo", key: "ent", ok: pelaFicha },
    prof: { n: "Tem a proficiência", key: "prof", ok: pelaFicha },
    acao: { n: "Tem a ação (nome)", key: "text", ok: pelaFicha },
    livre: { n: "Requisito livre, o mestre confirma", key: "text", ok: pelaFicha },
  });
  /** Condições que fazem sentido como pré-requisito (não mudam no meio de uma luta). */
  C.REQS = ["nivel", "attr", "classe", "ent", "noent", "prof", "acao", "trait", "var", "field", "item", "team", "livre"];
  E.chaves = (camp: Solto) => {
    const l = C.lista(camp), op = (q: Entidade[]) => q.map((e) => ({ id: e.id, name: e.name }));
    return {
      classe: op(l.filter((e: Entidade) => C.cat(camp, e.cat).niveis)),
      ent: l.map((e: Entidade) => ({ id: e.id, name: e.name + " (" + C.cat(camp, e.cat).um.toLowerCase() + ")" })),
      prof: op(l.filter((e: Entidade) => e.cat === "proficiencia")),
    };
  };

  /* ---------- nomes para fórmulas ---------- */
  /** Entidades abertas no editor: as colunas ainda não salvas já valem nas fórmulas. */
  C.abertos = [];
  E.nomesExtra = (camp: Solto) => {
    const o: string[][] = [["nivelclasse", "Nível na classe que dá a característica"]];
    const abertos: Entidade[] = C.abertos;
    for (const e of [...C.lista(camp).filter((q: Entidade) => !abertos.some((z) => z.id === q.id)), ...abertos]) {
      if (C.cat(camp, e.cat).niveis) o.push(["nv_" + e.id, "Nível em " + e.name]);
      for (const k of e.cols || []) o.push(["tb_" + e.id + "__" + k.id, e.name + ": " + k.name]);
    }
    return o;
  };
  /** Valor de um nome que só o conteúdo conhece, ou undefined. */
  E.valExtra = (w: Solto, c: Solto, k: string): number | undefined => {
    if (k === "nivelclasse") return E.nivel(w, c);
    if (k.startsWith("nv_")) return E.concede(w, c).ents.get(k.slice(3))?.n || 0;
    if (k.startsWith("tb_")) {
      const [id, col] = k.slice(3).split("__"), p = E.concede(w, c).ents.get(id);
      return p ? C.coluna(p.e, col, p.n) : 0;
    }
    return undefined;
  };

  /* ---------- cálculo ---------- */
  const vazio = (): Resultado => ({
    ents: new Map(), posses: [], feats: [], bloq: [], fontes: [], acoes: [], melhoras: [], tira: new Set(), trocadas: new Set(),
    vars: new Map(), imune: new Set(), resist: new Map(), effs: [], libera: new Map(), esc: [], vida: [], sumidas: [], s: "",
  });
  const VAZIO = (C.VAZIO = vazio());

  function monta(w: Solto, c: Solto, antes: Resultado): Resultado {
    const r = vazio(), camp = w.camp, total = E.nivel(w, c), fila: Posse[] = [];
    const poe = (id: string, n: number, via: string, inst?: Instancia) => {
      const e = C.ent(camp, id);
      if (!e) {
        if (inst) r.sumidas.push(id);
        return;
      }
      if (antes.tira.has("e:" + id) || r.posses.length > 400) return;
      let k = id;
      if (r.ents.has(id)) {
        /* a mesma entidade por dois caminhos conta uma vez, a não ser que ela possa repetir */
        if (!e.repete) return;
        k = id + "~" + (r.posses.filter((p) => p.e.id === id).length + 1);
      }
      const p: Posse = { e, n, k, via, primeira: false, inst };
      if (!r.ents.has(id)) r.ents.set(id, p);
      r.posses.push(p);
      fila.push(p);
    };
    let primeira = true;
    for (const i of (c.cont?.ents || []) as Instancia[]) {
      const e = C.ent(camp, i.id), classe = !!e && !!C.cat(camp, e.cat).niveis;
      poe(i.id, classe ? +i.n || 1 : total, "", i);
      if (classe) {
        const p = r.posses[r.posses.length - 1];
        if (p?.inst === i) {
          p.primeira = primeira;
          primeira = false;
          r.vida.push({ p, n: p.n });
        }
      }
    }
    for (const i of c.inv || []) if (i.ents?.length && (i.on || !i.equip)) for (const id of i.ents) poe(id, total, i.name);

    for (let q = 0; q < fila.length; q++) {
      const p = fila[q], { e } = p, cat = C.cat(camp, e.cat);
      const pai = e.pai ? r.ents.get(e.pai) : null;
      if (cat.exigePai && pai) p.n = pai.n;
      /* herança: a sub-raça traz a raça junto; a classe da subclasse já está na ficha */
      if (e.pai && !pai && !cat.exigePai) poe(e.pai, total, e.name);
      if (e.acao) {
        const a = comNivel(e.acao, p.n);
        r.acoes.push({ ...a, id: "k_" + p.k, name: e.name, icon: e.icon || a.icon, desc: a.desc || e.desc, cont: e.id });
      }
      for (const f of [...e.feats].sort((a, b) => (+a.n || 1) - (+b.n || 1))) {
        if ((+f.n || 1) > p.n) break;
        if ((f.so === "primeira" && !p.primeira) || (f.so === "outra" && p.primeira)) continue;
        if (f.unica && r.feats.some((z) => z.f.unica && E.slug(z.f.unica) === E.slug(f.unica))) continue;
        if (antes.trocadas.has(f.id)) continue;
        if (!C.reqOk(w, c, f.req, antes)) {
          r.bloq.push({ f, p, falta: C.faltas(w, c, f.req, antes).join("; ") });
          continue;
        }
        const key = p.k + "." + f.id;
        r.feats.push({ f, p, key });
        for (const t of f.troca || []) r.trocadas.add(t);
        const x: Solto = { w, c, p, f, antes, mods: [], triggers: [], poe: (id: string, via: string) => poe(id, total, via) };
        aplicaTodas(comNivel(f.g, p.n), r, x);
        if (x.mods.length || x.triggers.length) r.fontes.push({ src: f.name || e.name, mods: x.mods, triggers: x.triggers, key: "c" + key, stacks: 1 });
      }
    }
    for (const id of r.effs) {
      const d = porId(camp.effects, id);
      if (d) r.fontes.push({ src: d.name, mods: d.mods || [], triggers: d.triggers, key: "e" + id, stacks: 1 });
    }
    r.acoes = r.acoes.filter((a) => !tirada(r, a, camp));
    r.s = JSON.stringify([r.posses.map((p) => [p.k, p.n]), r.feats.map((f) => f.key), [...r.trocadas], [...r.tira], r.fontes.map((f) => f.mods)]);
    return r;
  }
  const tirada = (r: Resultado, a: Solto, camp: Solto) =>
    r.tira.size > 0 && (r.tira.has("a:" + a.id) || [...r.tira].some((t) => t.startsWith("a:") && E.slug(porId(camp.actions, t.slice(2))?.name || "") === E.slug(a.name)));

  const memo = new WeakMap<object, { k: Solto[]; r: Resultado }>();
  const andando = new WeakMap<object, Resultado>();
  const itensQueDao = (c: Solto) => (c.inv || []).filter((i: Solto) => i.ents?.length && (i.on || !i.equip)).map((i: Solto) => i.id).join();
  E.concede = (w: Solto, c: Solto): Resultado => {
    if (!c) return VAZIO;
    const it = c.inv?.length ? itensQueDao(c) : "";
    if (!c.cont?.ents?.length && !it) return VAZIO;
    /* um requisito que pergunta pela própria ficha enxerga a volta anterior do cálculo */
    const meio = andando.get(c);
    if (meio) return meio;
    const m = w.camp;
    const k = [m.conteudo, m.contCfg, m.contCats, m.actions, m.effects, m.vars, c.cont, c.attrs, c.level, c.traits, c.actions, c.vars, c.fields, c.effects, c.team, it];
    const h = memo.get(c);
    if (h && h.k.every((v, i) => v === k[i])) return h.r;
    let r = VAZIO;
    try {
      for (let i = 0; i < 8; i++) {
        andando.set(c, r);
        const n = monta(w, c, r);
        const igual = n.s === r.s;
        r = n;
        if (igual) break;
      }
    } finally {
      andando.delete(c);
    }
    memo.set(c, { k, r });
    return r;
  };

  /* ---------- ligações com o motor da mesa ---------- */
  /** Vida máxima que vem das classes, ou null se nenhuma define vida. */
  E.contVida = (w: Solto, c: Solto): { v: number; soma: boolean } | null => {
    const l = E.concede(w, c).vida.filter((q: Solto) => q.p.e.vida?.d || q.p.e.vida?.f || q.p.e.vida?.p);
    if (!l.length) return null;
    const cfg = C.cfg(w.camp);
    let t = 0;
    for (const { p, n } of l) {
      const v = p.e.vida, fixo = media(w, c, v.f), dado = Math.ceil(media(w, c, v.d)), maior = maiorDado(w, c, v.d);
      for (let i = 1; i <= n; i++) {
        const cheio = i === 1 && p.primeira;
        const x = cheio && v.p ? media(w, c, v.p) : (cheio || cfg.hpMode === "max" ? maior : (cfg.hpMode === "rola" && p.inst?.hp?.[i]) || dado) + fixo;
        t += Math.max(1, Math.trunc(x));
      }
    }
    return { v: t, soma: cfg.vida === "soma" };
  };
  const maiorDado = (w: Solto, c: Solto, d: string) => media(w, c, String(d || "0").replace(/(\d*)d(\d+)/gi, (_t, a, b) => String((+a || 1) * +b)));
  E.contMax = (w: Solto, c: Solto, id: string): number | null => {
    const l = E.concede(w, c).vars.get(id);
    return l?.length ? Math.max(...l.map((f: string) => media(w, c, f))) : null;
  };
  /** Junta o dano que a ficha já recebe (100 = normal) com as resistências do conteúdo. */
  E.contRes = (w: Solto, c: Solto, dt: string, base: number): number => {
    const v = E.concede(w, c).resist.get(dt);
    if (v == null) return base;
    return base === 100 ? v : v < 100 ? Math.min(base, v) : Math.max(base, v);
  };
  const soma = (a: Solto, b: Solto) => String(a ?? 0) + "+(" + b + ")";
  const melhora = (w: Solto, c: Solto, a: Solto, l: Solto[]) => {
    const n = E.clone(a);
    for (const { what, v } of l) {
      if (what === "kind") {
        if (E.byId(E.actKinds(w.camp), v)) n.cost = { ...n.cost, k: v, act: +n.cost?.act || 1 };
        continue;
      }
      const q = Math.trunc(media(w, c, String(v)));
      if (what === "repeat") n.repeat = soma(n.repeat || 1, v);
      else if (what === "dmg") {
        const s = (n.steps || []).find((b: Solto) => b.type === "damage");
        if (s) s.f = soma(s.f, v);
      } else if (what === "bonus" && n.hit) n.hit.bonus = soma(n.hit.bonus || 0, v);
      else if (what === "range") n.target.range = Math.max(0, (+n.target.range || 0) + q);
      else if (what === "size") n.target.size = Math.max(1, (+n.target.size || 1) + q);
      else if (what === "uses") n.cost = { ...n.cost, uses: +n.cost?.uses ? Math.max(1, +n.cost.uses + q) : 0 };
      else if (what === "cd") n.cost = { ...n.cost, cd: Math.max(0, (+n.cost?.cd || 0) + q) };
    }
    return n;
  };
  /** Lista final de ações: as da ficha mais as do conteúdo, sem as retiradas e com as melhorias. */
  E.contAcoes = (w: Solto, c: Solto, l: Solto[]): Solto[] => {
    const r: Resultado = E.concede(w, c);
    if (r === VAZIO) return l;
    l = [...l.filter((a) => !tirada(r, a, w.camp)), ...r.acoes];
    if (!r.melhoras.length) return l;
    return l.map((a) => {
      const m = r.melhoras.filter(({ alvo }) =>
        alvo === "*" || (alvo === "*ca" && a.hit?.mode === "ca") || alvo === "e:" + a.cont || alvo === "a:" + a.id ||
        (alvo?.startsWith("a:") && E.slug(porId(w.camp.actions, alvo.slice(2))?.name || "") === E.slug(a.name)));
      return m.length ? melhora(w, c, a, m) : a;
    });
  };

  /* ---------- opções de uma escolha ---------- */
  C.opcoes = (w: Solto, c: Solto, q: EscolhaAtiva): Solto[] => {
    const { g, p } = q, camp = w.camp, r: Resultado = E.concede(w, c);
    const meus = new Set<string>(Array.isArray(q.val) ? q.val : []);
    const uma = (o: Solto, tem: boolean) => ({
      id: o.id, name: o.name, desc: o.desc || "", icon: o.icon, img: o.img, txt: o.txt, on: meus.has(o.id), tem,
      faltas: [...C.faltas(w, c, o.req, r), ...(g.reqs?.[o.id] ? C.faltas(w, c, g.reqs[o.id], r) : [])],
    });
    if (g.tipo === "opcao") return (g.opts || []).map((o: Solto) => uma({ ...o, txt: C.featTxt(camp, { g: o.g || [] } as Solto) }, false));
    if (g.tipo === "acao")
      return camp.actions.filter((a: Solto) => !g.lista?.length || g.lista.includes(a.id)).map((a: Solto) => uma({ ...a, txt: E.actionText(camp, a) }, !meus.has(a.id) && r.acoes.some((z) => z.id === a.id)));
    const extra = r.libera.get(g.id) || [];
    return C.lista(camp)
      .filter((e: Entidade) =>
        meus.has(e.id) || extra.includes(e.id) ||
        (C.ligada(camp, e) && (g.lista?.length ? g.lista.includes(e.id)
          : e.cat === g.cat && (!C.cat(camp, g.cat).pai || g.cat === p.e.cat || !e.pai || e.pai === p.e.id || r.ents.has(e.pai) && !C.cat(camp, g.cat).exigePai) && (!g.grupo || E.slug(e.grupo || "") === E.slug(g.grupo)))))
      .map((e: Entidade) => uma(e, !meus.has(e.id) && r.ents.has(e.id) && !e.repete));
  };
  C.pendentes = (w: Solto, c: Solto): EscolhaAtiva[] => E.concede(w, c).esc.filter((q: EscolhaAtiva) => q.falta > 0);
  /** Escolhas obrigatórias que ainda dá para fazer: se não sobra opção possível, ela não trava ninguém. */
  C.obrigatorias = (w: Solto, c: Solto) =>
    C.pendentes(w, c).filter((q: EscolhaAtiva) => q.g.obrig !== false && (q.g.tipo === "pontos" || C.opcoes(w, c, q).some((o: Solto) => !o.on && !o.tem && !o.faltas.length)));

  /* ---------- pode receber? pode subir? ---------- */
  const diretas = (camp: Solto, c: Solto) =>
    ((c.cont?.ents || []) as Instancia[]).map((i) => ({ i, e: C.ent(camp, i.id) })).filter((q) => q.e) as { i: Instancia; e: Entidade }[];
  /** A entidade que precisa sair para esta entrar (outra raça, por exemplo), ou null. */
  C.noLugarDe = (w: Solto, c: Solto, e: Entidade): Entidade | null => {
    const cat = C.cat(w.camp, e.cat);
    if (!cat.uma) return null;
    return diretas(w.camp, c).find((q) => q.e.id !== e.id && q.e.cat === e.cat && (!cat.exigePai || q.e.pai === e.pai))?.e || null;
  };
  C.podeReceber = (w: Solto, c: Solto, e: Entidade, trocando?: string): string[] => {
    const camp = w.camp, cfg = C.cfg(camp), cat = C.cat(camp, e.cat), r: Resultado = E.concede(w, c), o: string[] = [];
    if (r.ents.has(e.id) && !e.repete) return ["já tem " + e.name];
    o.push(...C.faltas(w, c, e.req, r));
    if (cat.exigePai && e.pai && !r.ents.has(e.pai)) o.push("precisa de " + C.nome(camp, e.pai));
    if (cat.uma && cat.exigePai && [...r.ents.values()].some((p) => p.e.id !== trocando && p.e.cat === e.cat && p.e.pai === e.pai)) o.push("já tem " + cat.um.toLowerCase() + " de " + C.nome(camp, e.pai!));
    if (cat.niveis) {
      const tem = diretas(camp, c).filter((q) => C.cat(camp, q.e.cat).niveis && q.e.id !== trocando);
      if (tem.length) {
        if (!cfg.multi) o.push("a mesa não usa multiclasse");
        else {
          if (cfg.multiMax > 0 && tem.length >= cfg.multiMax) o.push("o limite é de " + cfg.multiMax + (cfg.multiMax > 1 ? " classes" : " classe"));
          if (cfg.multiReq !== "nunca") {
            o.push(...C.faltas(w, c, e.reqMulti, r));
            if (cfg.multiAtual) for (const q of tem) o.push(...C.faltas(w, c, q.e.reqMulti, r).map((f: string) => f + " (por " + q.e.name + ")"));
          }
        }
      } else if (cfg.multiReq === "sempre") o.push(...C.faltas(w, c, e.reqMulti, r));
      if (!trocando) o.push(...limites(w, c));
    }
    return [...new Set(o)];
  };
  const limites = (w: Solto, c: Solto): string[] => {
    const cfg = C.cfg(w.camp), o: string[] = [];
    if (cfg.nivelMax > 0 && niveisDe(w.camp, c) >= cfg.nivelMax) o.push("já está no nível máximo (" + cfg.nivelMax + ")");
    if (cfg.trava) {
      const p = C.obrigatorias(w, c);
      if (p.length) o.push("falta escolher: " + p.map((q: EscolhaAtiva) => C.escNome(w.camp, q.g)).join(", "));
    }
    return o;
  };
  C.podeSubir = (w: Solto, c: Solto, e: Entidade): string[] => {
    const i = diretas(w.camp, c).find((q) => q.e.id === e.id)?.i;
    if (!i) return C.podeReceber(w, c, e);
    const max = +(e.niveis || 0) || 20;
    return [...(i.n >= max ? [e.name + " vai só até o nível " + max] : []), ...limites(w, c)];
  };

  /* ---------- mudanças na ficha ---------- */
  const foto = (w: Solto, c: Solto) => {
    const r: Resultado = E.concede(w, c);
    return {
      r, hp: E.stat(w, c, "hpMax"), nivel: E.nivel(w, c), classes: niveisDe(w.camp, c),
      attrs: Object.fromEntries((w.camp.attrs || []).map((a: Solto) => [a.id, atributo(w, c, a.id, r)])) as Record<string, number>,
      acts: new Map(r.acoes.map((a) => [a.id, a.name])), feats: new Map(r.feats.map((f) => [f.key, f.f.name])),
      ents: new Map(r.posses.map((p) => [p.k, p.e.name])),
    };
  };
  const juntaTxt = (l: string[]) => (l.length > 1 ? l.slice(0, -1).join(", ") + " e " + l[l.length - 1] : l[0] || "");
  /**
   * Toda mudança passa por aqui: compara o antes e o depois, acerta a vida e os recursos, limpa o que ficou sem dono,
   * registra o que mudou e dispara os acontecimentos. Devolve um plano para S.commit, com desfazer.
   */
  function muda(w: Solto, id: string, titulo: string, fn: (c: Solto, tx: Solto) => string | void, o: Solto = {}) {
    const tx = new E.Tx(w), c = tx.chars[id];
    if (!c) return { err: "Personagem não encontrado." };
    const a = foto(tx, c), cheio = c.hp >= a.hp;
    c.cont = { ents: [], esc: {}, ...E.clone(c.cont || {}) };
    const er = fn(c, tx);
    if (er) return { err: er };
    c.cont = { ...c.cont };
    const sairam = (d: Resultado) => new Set([...a.r.ents.keys()].filter((k) => !d.ents.has(k)));
    if (!o.guarda) {
      const fora = sairam(E.concede(tx, c)), esc: Solto = {};
      /* as escolhas feitas dentro do que saiu saem junto */
      for (const k in c.cont.esc) if (!fora.has(k.split(".")[0].split("~")[0])) esc[k] = c.cont.esc[k];
      c.cont = { ...c.cont, esc };
    }
    const d = foto(tx, c), diz = (x: string) => tx.say("text", { t: id, x });
    for (const v of d.r.vars.keys()) if (!a.r.vars.has(v) && c.vars?.[v] != null) c.cont.tinha = [...new Set([...(c.cont.tinha || []), v])];
    for (const v of a.r.vars.keys()) if (!d.r.vars.has(v)) {
      if (!(c.cont.tinha || []).includes(v) && c.vars) c.vars = Object.fromEntries(Object.entries(c.vars).filter(([k]) => k !== v));
      c.cont.tinha = (c.cont.tinha || []).filter((k: string) => k !== v);
    }
    for (const [v] of d.r.vars) {
      const q = E.varDef(tx, v), mx = q ? E.varMax(tx, c, q) : Infinity;
      if (c.vars?.[v] != null && +c.vars[v] > mx) c.vars = { ...c.vars, [v]: mx };
    }
    for (const k of ["uses", "cd"]) if (c[k]) c[k] = Object.fromEntries(Object.entries(c[k]).filter(([z]) => !a.acts.has(z) || d.acts.has(z)));
    for (const k of ["prog", "fired"]) if (c[k]) c[k] = Object.fromEntries(Object.entries(c[k]).filter(([z]) => ![...a.feats.keys()].some((f) => !d.feats.has(f) && z.startsWith("c" + f + "."))));
    if (d.hp > a.hp && !c.down) c.hp = cheio ? d.hp : Math.min(d.hp, c.hp + d.hp - a.hp);
    else if (c.hp > d.hp) c.hp = d.hp;

    const novos = (p: Map<string, string>, q: Map<string, string>) => [...new Set([...q].filter(([k, v]) => v && !p.has(k)).map((z) => z[1]))];
    const sem = (l: string[], ...f: string[][]) => l.filter((x) => !f.some((z) => z.includes(x)));
    const eN = novos(a.ents, d.ents), eS = novos(d.ents, a.ents), fN = novos(a.feats, d.feats), fS = novos(d.feats, a.feats);
    const antesTam = tx.lines.length;
    if (d.nivel !== a.nivel) diz((d.nivel > a.nivel ? "chega ao nível " : "volta ao nível ") + d.nivel);
    if (eN.length || fN.length) diz("recebe " + juntaTxt([...new Set([...eN, ...fN])]));
    const perdidas = sem([...new Set([...eS, ...fS])], eN, fN);
    if (perdidas.length) diz("perde " + juntaTxt(perdidas));
    const aN = sem(novos(a.acts, d.acts), eN), aS = sem(novos(d.acts, a.acts), eS);
    if (aN.length) diz("aprende " + juntaTxt(aN));
    if (aS.length) diz("deixa de ter " + juntaTxt(aS));
    for (const k in d.attrs) if (d.attrs[k] !== a.attrs[k]) diz(nomeDe(tx.camp.attrs, k) + " passa de " + a.attrs[k] + " para " + d.attrs[k]);
    if (d.hp !== a.hp) diz("vida máxima passa de " + a.hp + " para " + d.hp);
    const pend = C.obrigatorias(tx, c);
    if (pend.length) diz("precisa escolher: " + juntaTxt(pend.map((q: EscolhaAtiva) => C.escNome(tx.camp, q.g))));
    const x = tx.lines.slice(antesTam).map((l: Solto) => l.x).filter(Boolean);
    c.cont.hist = [...(c.cont.hist || []), { t: Date.now(), x: titulo + (x.length ? ": " + x.join("; ") : "") }].slice(-40);

    const ganhos = [...d.r.ents.keys()].filter((k) => !a.r.ents.has(k)).length;
    if (d.classes > a.classes) E.emit(tx, "levelUp", id, d.classes - a.classes, {});
    if (ganhos && tx.chars[id]) E.emit(tx, "entGot", id, ganhos, {});
    const out = tx.done();
    out.head = { actor: id, name: c.name, team: c.team, title: titulo };
    return out;
  }
  const erro = (nome: string, l: string[]) => (l.length ? nome + ": " + l.join("; ") + "." : "");
  const rolaVida = (tx: Solto, c: Solto, e: Entidade, i: Instancia) => {
    if (C.cfg(tx.camp).hpMode !== "rola" || !e.vida?.d) return;
    const v = Math.max(1, E.roll(e.vida.d, E.getter(tx, c)).total);
    i.hp = Object.assign([], i.hp, { [i.n]: v });
    tx.say("text", { t: c.id, x: "rola " + v + " de vida (" + e.vida.d + ")" });
  };
  /* o.forca: o mestre passa por cima dos requisitos */
  E.contPoe = (w: Solto, id: string, ent: string, o: Solto = {}) => {
    const e = C.ent(w.camp, ent);
    if (!e) return { err: "Este conteúdo não existe mais." };
    return muda(w, id, e.name, (c, tx) => {
      const sai = C.noLugarDe(tx, c, e);
      const er = o.forca ? "" : erro(e.name, C.podeReceber(tx, c, e, sai?.id));
      if (er) return er;
      if (sai) c.cont.ents = c.cont.ents.filter((q: Instancia) => q.id !== sai.id);
      const i: Instancia = { id: ent, n: 1 };
      c.cont.ents.push(i);
      if (c.cont.ents.filter((q: Instancia) => C.cat(tx.camp, C.ent(tx.camp, q.id)?.cat).niveis).length > 1) rolaVida(tx, c, e, i);
    });
  };
  E.contSobe = (w: Solto, id: string, ent: string, o: Solto = {}) => {
    const e = C.ent(w.camp, ent), i0 = w.chars[id]?.cont?.ents?.find((q: Instancia) => q.id === ent);
    if (!e) return { err: "Este conteúdo não existe mais." };
    if (!i0) return E.contPoe(w, id, ent, o);
    return muda(w, id, e.name + " " + (i0.n + 1), (c, tx) => {
      const max = +(e.niveis || 0) || 20;
      const er = i0.n >= max ? e.name + " vai só até o nível " + max + "." : o.forca ? "" : erro(e.name, C.podeSubir(tx, c, e));
      if (er) return er;
      const i = c.cont.ents.find((q: Instancia) => q.id === ent);
      i.n++;
      rolaVida(tx, c, e, i);
    });
  };
  /** Volta um nível. As escolhas ficam guardadas: subindo de novo, elas voltam. */
  E.contDesce = (w: Solto, id: string, ent: string) => {
    const i0 = w.chars[id]?.cont?.ents?.find((q: Instancia) => q.id === ent);
    if (!i0) return { err: "Este conteúdo não está na ficha." };
    if (i0.n <= 1) return E.contTira(w, id, ent);
    return muda(w, id, C.nome(w.camp, ent) + " " + (i0.n - 1), (c) => {
      const i = c.cont.ents.find((q: Instancia) => q.id === ent);
      if (i.hp) i.hp = i.hp.slice(0, i.n);
      i.n--;
    }, { guarda: true });
  };
  /** pos: qual das repetições tirar, quando a entidade está mais de uma vez na ficha. */
  E.contTira = (w: Solto, id: string, ent: string, pos?: number) =>
    muda(w, id, "Sem " + C.nome(w.camp, ent), (c) => {
      const k = pos ?? c.cont.ents.findIndex((q: Instancia) => q.id === ent);
      if (c.cont.ents[k]?.id !== ent) return "Este conteúdo não está na ficha.";
      c.cont.ents.splice(k, 1);
      /* uma subclasse posta à mão não fica sem a classe */
      c.cont.ents = c.cont.ents.filter((q: Instancia) => {
        const e = C.ent(w.camp, q.id);
        return !(e && e.pai === ent && C.cat(w.camp, e.cat).exigePai && !c.cont.ents.some((z: Instancia) => z.id === ent));
      });
    });
  /** Troca uma entidade por outra no mesmo lugar e com os mesmos níveis. */
  E.contTroca = (w: Solto, id: string, de: string, para: string, o: Solto = {}) => {
    const e = C.ent(w.camp, para);
    if (!e) return { err: "Este conteúdo não existe mais." };
    return muda(w, id, C.nome(w.camp, de) + " vira " + e.name, (c, tx) => {
      const k = c.cont.ents.findIndex((q: Instancia) => q.id === de);
      if (k < 0) return "Este conteúdo não está na ficha.";
      const er = o.forca ? "" : erro(e.name, C.podeReceber(tx, c, e, de));
      if (er) return er;
      c.cont.ents[k] = { id: para, n: Math.min(c.cont.ents[k].n, +(e.niveis || 0) || 20) };
    });
  };
  C.checaEscolha = (w: Solto, c: Solto, q: EscolhaAtiva, val: Solto): string[] => {
    const { g, n } = q, o: string[] = [];
    if (contaEsc(g, val) > n) o.push("são no máximo " + n);
    if (g.tipo === "pontos") {
      for (const a in val) {
        const v = +val[a] || 0;
        if (v < 0 || v % 1) o.push("use números inteiros");
        if (!v) continue;
        if (g.attrs?.length && !g.attrs.includes(a)) o.push(nomeDe(w.camp.attrs, a) + " não pode receber pontos aqui");
        if (+g.cada > 0 && v > +g.cada) o.push("no máximo " + g.cada + " em cada atributo");
        if (g.teto !== "" && g.teto != null && atributo(w, c, a, E.concede(w, c)) - (+q.val?.[a] || 0) + v > +g.teto) o.push(nomeDe(w.camp.attrs, a) + " não passa de " + g.teto);
      }
    } else {
      const l = C.opcoes(w, c, q);
      for (const i of val) {
        const z = porId(l, i);
        if (!z) o.push("opção que não existe aqui");
        else if (z.tem) o.push("já tem " + z.name);
        else if (z.faltas.length && !z.on) o.push(z.name + " exige " + z.faltas.join(", "));
      }
    }
    return [...new Set(o)];
  };
  E.contEscolhe = (w: Solto, id: string, key: string, val: Solto, o: Solto = {}) => {
    const c0 = w.chars[id], q: EscolhaAtiva | undefined = c0 && E.concede(w, c0).esc.find((z: EscolhaAtiva) => z.key === key);
    if (!q) return { err: "Esta escolha não está mais disponível." };
    const nome = C.escNome(w.camp, q.g);
    return muda(w, id, nome, (c, tx) => {
      /* sem permissão de troca, só dá para completar o que falta */
      const mexeu = q.g.tipo === "pontos" ? Object.keys(q.val).some((a) => (+val[a] || 0) < +q.val[a]) : q.val.some((i: string) => !val.includes(i));
      if (mexeu && !q.g.troca && !o.forca) return nome + ": esta escolha não pode ser trocada. Peça ao mestre.";
      const er = o.forca ? (contaEsc(q.g, val) > q.n ? nome + ": são no máximo " + q.n + "." : "") : erro(nome, C.checaEscolha(tx, c, q, val));
      if (er) return er;
      c.cont.esc = { ...c.cont.esc, [key]: val };
    });
  };
  E.contConfirma = (w: Solto, id: string, texto: string, on: boolean) =>
    muda(w, id, (on ? "Requisito cumprido: " : "Requisito retirado: ") + texto, (c) => {
      c.cont.ok = { ...c.cont.ok, [chaveLivre(texto)]: on };
    });
  /** Requisitos livres que aparecem na campanha, para o mestre marcar na ficha. */
  C.livres = (camp: Solto): string[] => {
    const o = new Map<string, string>();
    (function anda(x: Solto) {
      if (!x || typeof x !== "object") return;
      if (x.t === "livre" && typeof x.k === "string" && x.k.trim()) o.set(chaveLivre(x.k), x.k.trim());
      for (const k in x) anda(x[k]);
    })(C.lista(camp));
    return [...o.values()];
  };
  /** Põe ou tira um item equipado, com requisitos e o acontecimento "ao equipar". */
  E.equip = (w: Solto, id: string, item: string, on: boolean, o: Solto = {}) => {
    const tx = new E.Tx(w), c = tx.chars[id], i = porId(c?.inv, item);
    if (!i) return { err: "O item não está mais na bolsa." };
    const er = on && !o.forca ? erro(i.name, C.faltas(tx, c, i.req)) : "";
    if (er) return { err: er };
    const cheio = c.hp >= E.stat(tx, c, "hpMax");
    c.inv = c.inv.map((q: Solto) => (q.id === item ? { ...q, on } : q));
    const mx = E.stat(tx, c, "hpMax");
    if (c.hp > mx || (cheio && !c.down)) c.hp = mx;
    E.emit(tx, on ? "equip" : "unequip", id, 1, { item: i.name });
    const out = tx.done();
    out.head = { actor: id, name: c.name, team: c.team, title: (on ? "Equipa " : "Tira ") + i.name };
    return out;
  };

  /* ---------- cuidado com o que é guardado ---------- */
  /** Quantos personagens usam a entidade, direta ou indiretamente. */
  C.quemUsa = (w: Solto, id: string): Solto[] => Object.values(w.chars).filter((c: Solto) => c.cont && (E.concede(w, c).ents.has(id) || c.cont.ents.some((i: Instancia) => i.id === id)));
  /** Primeiro erro da entidade, em texto, ou vazio. */
  C.erro = (camp: Solto, e: Entidade): string => {
    if (!e.name?.trim()) return "Dê um nome.";
    const f = (s: Solto) => (s === "" || s == null || typeof s === "number" ? "" : E.formulaError(String(s), camp));
    const testa = (onde: string, s: Solto) => (f(s) ? onde + ": " + f(s) + "." : "");
    for (const k of ["d", "f", "p"] as const) if (e.vida && f(e.vida[k])) return testa("Vida", e.vida[k]);
    for (const q of e.feats) {
      const er = C.erroConc(camp, q.g);
      if (er) return "Em “" + (q.name || "característica") + "”, " + er;
    }
    return "";
  };
  C.erroConc = (camp: Solto, l: Concessao[]): string => {
    for (const g of l || []) {
      for (const m of g.mods || []) if (typeof m.v === "string" && E.formulaError(m.v, camp)) return "corrija o valor “" + m.v + "”: " + E.formulaError(m.v, camp) + ".";
      for (const k of ["max", "n", "v"]) if (["recurso", "esc", "melhora"].includes(g.t) && !(g.t === "recurso" && k === "v") && !(g.what === "kind" && k === "v") && g[k] != null && g[k] !== "" && E.formulaError(String(g[k]), camp)) return "corrija “" + g[k] + "”: " + E.formulaError(String(g[k]), camp) + ".";
      for (const o of g.opts || []) {
        const er = C.erroConc(camp, o.g);
        if (er) return er;
      }
    }
    return "";
  };
}

/* Campanha de exemplo e regras iniciais. DEMO() devolve {camp, scenes, chars}. */
function vttExemplo(root: Solto) {
  'use strict';
  const E = root.E, G = root.G;
  const S: Solto = (type: Solto, o: Solto) => ({ ...E.newStep(type, o), id: 's' + (S.n = (S.n || 0) + 1) });
  const A = (id: Solto, name: Solto, icon: Solto, o: Solto) => { const d = E.newAction({ id, name, icon }); return { ...d, ...o, cost: { ...d.cost, ...o.cost }, target: { ...d.target, ...o.target }, hit: { ...d.hit, ...o.hit }, conds: o.conds || d.conds } };
  const all = (...list: Solto[]) => ({ mode: 'all', list });
  const grid = (w: Solto, h: Solto, rects: Solto) => { const g = Array.from({ length: h }, () => Array(w).fill(' ')); for (const [x, y, a, b, c] of rects) for (let j = y; j < y + b; j++)for (let i = x; i < x + a; i++)if (g[j] && i < w) g[j][i] = c; return g.map(r => r.join('')) };

  /* ficha de D&D 5e: é a ficha dos personagens de jogador em toda campanha nova.
     Os atributos guardam o modificador (+3), que é o que entra nas rolagens. */
  root.DND_ATTRS = [['for', 'Força'], ['des', 'Destreza'], ['con', 'Constituição'], ['int', 'Inteligência'], ['sab', 'Sabedoria'], ['car', 'Carisma']];
  root.DND_SHEET = () => {
    const T = (id: Solto, label: Solto, o?: Solto) => ({ id, type: 'texto', label, ...o }), sec = (id: Solto, kind: Solto, tab: Solto, o?: Solto) => ({ id, kind, title: '', tab, ...o }), cam = (id: Solto, title: Solto, tab: Solto, cols: Solto, fields: Solto) => ({ id, kind: 'campos', title, cols, fields, tab }),
      col = (id: Solto, label: Solto, type: Solto, o?: Solto) => ({ id, label, type, keep: true, ...o }), tabela = (id: Solto, cols: Solto, rows: Solto) => ({ id, type: 'tabela', label: '', cols, rows }),
      nome = col('nome', 'Nome', 'texto'), atr = col('atributo', 'Atr.', 'atributo'), treino = col('treino', 'Prof.', 'check'), bonus = col('bonus', 'Outros', 'num');
    return {
      id: 'dnd5e', name: 'D&D 5e', fill: true, sections: [
        sec('d_retrato', 'retrato', ''), sec('d_vida', 'vida', ''), sec('d_nums', 'nums', '', { only: ['level', 'ca', 'init', 'move'] }),
        sec('d_atrib', 'atributos', 'Principal', { title: 'Atributos (modificador)', edit: true }),
        cam('d_quem', 'Personagem', 'Principal', 3, [T('classe', 'Classe'), T('raca', 'Raça'), T('antecedente', 'Antecedente'), T('alinhamento', 'Alinhamento'), { id: 'xp', type: 'num', label: 'Experiência', def: 0 }, { id: 'prof', type: 'calc', label: 'Proficiência', f: '2+piso((nivel-1)/4)' }]),
        cam('d_rec', 'Recursos', 'Principal', 3, [{ id: 'inspiracao', type: 'check', label: 'Inspiração' }, { id: 'dadosvida', type: 'cont', label: 'Dados de vida', def: 1, max: 'nivel', color: '#6ea8fe' }, T('dadovida', 'Dado de vida', { def: 'd8' })]),
        cam('d_morte', 'Testes contra a morte', 'Principal', 3, [{ id: 'morte_ok', type: 'cont', label: 'Sucessos', def: 0, max: '3', color: '#4ade80' }, { id: 'morte_falha', type: 'cont', label: 'Falhas', def: 0, max: '3', color: '#f87171' }, { id: 'morte_teste', type: 'rolar', label: 'Rolar', roll: '1d20' }]),
        cam('d_salv', 'Salvaguardas', 'Perícias', 1, [tabela('salvaguardas', [{ ...nome, label: 'Salvaguarda' }, atr, treino, bonus, col('teste', 'Rolar', 'rolar', { f: '1d20+atributo+treino*prof+bonus' })], root.DND_ATTRS.map(([a, n]: Solto) => ({ nome: n, atributo: a, bonus: 0 })))]),
        cam('d_peric', 'Perícias', 'Perícias', 1, [tabela('pericias_dnd', [{ ...nome, label: 'Perícia' }, atr, treino, bonus, col('teste', 'Rolar', 'rolar', { f: '1d20+atributo+treino*prof+bonus' })],
          [['Acrobacia', 'des'], ['Adestrar animais', 'sab'], ['Arcanismo', 'int'], ['Atletismo', 'for'], ['Atuação', 'car'], ['Enganação', 'car'], ['Furtividade', 'des'], ['História', 'int'], ['Intimidação', 'car'], ['Intuição', 'sab'], ['Investigação', 'int'], ['Medicina', 'sab'], ['Natureza', 'int'], ['Percepção', 'sab'], ['Persuasão', 'car'], ['Prestidigitação', 'des'], ['Religião', 'int'], ['Sobrevivência', 'sab']].map(([n, a]) => ({ nome: n, atributo: a, bonus: 0 })))]),
        sec('d_acoes', 'acoes', 'Combate'), sec('d_efeitos', 'efeitos', 'Combate'), sec('d_vars', 'vars', 'Combate'), sec('d_vant', 'vantagens', 'Combate', { title: 'Habilidades e talentos' }), sec('d_bolsa', 'bolsa', 'Combate'),
        cam('d_conj', 'Conjuração', 'Magias', 3, [{ id: 'conj', type: 'num', label: 'Mod. de magia', def: 0 }, { id: 'cdmagia', type: 'calc', label: 'CD das magias', f: '8+prof+conj' }, { id: 'atqmagia', type: 'calc', label: 'Ataque mágico', f: 'prof+conj', roll: '1d20+atqmagia' }]),
        cam('d_espacos', 'Espaços de magia', 'Magias', 1, [tabela('espacos', [col('circulo', 'Círculo', 'texto'), col('total', 'Total', 'num'), col('usados', 'Usados', 'num')], Array.from({ length: 9 }, (_, i) => ({ circulo: (i + 1) + 'º', total: 0, usados: 0 })))]),
        cam('d_magias', 'Magias conhecidas', 'Magias', 1, [tabela('magias', [{ ...nome, label: 'Magia' }, col('circulo', 'Círculo', 'texto'), col('prep', 'Preparada', 'check'), col('notas', 'Notas', 'texto')], [])]),
        cam('d_hist', 'Quem é', 'Principal', 2, [T('personalidade', 'Traços de personalidade', { type: 'area' }), T('ideais', 'Ideais', { type: 'area' }), T('vinculos', 'Vínculos', { type: 'area' }), T('defeitos', 'Defeitos', { type: 'area' }), T('idiomas', 'Idiomas e outras proficiências', { type: 'area', w: 2 }), T('historia', 'Aparência e história', { type: 'area', w: 2 })]), sec('d_notas', 'notas', 'Principal')]
    }
  };

  /* efeitos com que os pisos começam. Campanhas de antes disto não têm nenhum, até o mestre ligar */
  root.PISOS = (dt = 'fogo') => [{ id: 'piso_a', tile: 'a', name: 'Água', color: '#397b9c', slow: true }, { id: 'piso_s', tile: 's', name: 'Areia', color: '#d6ba82', slow: true }, { id: 'piso_n', tile: 'n', name: 'Neve', color: '#dbe3e6', slow: true }, { id: 'piso_l', tile: 'l', name: 'Lava', color: '#c4401b', onEnter: [S('damage', { f: '2d6', dt })], onTurn: [S('damage', { f: '2d6', dt })] }];
  /* regras de base usadas também na campanha vazia */
  root.BASE_RULES = () => ({
    name: 'Nova campanha', metrics: [], sheets: [root.DND_SHEET()], unit: 'm', cell: 1.5, scene: '', gms: [],
    settings: { metric: 'dnd5', turns: true, moves: true, crit: true, shared: true, shopRange: 3, npcHp: 'barra', playersCreate: false, playersEdit: false, playersRest: false, playersDraw: true, playersVfx: true, sheet: 'dnd5e' },
    attrs: root.DND_ATTRS.map(([id, name]: Solto) => ({ id, name })),
    dtypes: [{ id: 'fisico', name: 'Físico', color: '#f1ede4' }, { id: 'fogo', name: 'Fogo', color: '#ff7a3c' }, { id: 'gelo', name: 'Gelo', color: '#8fd6ff' }, { id: 'raio', name: 'Raio', color: '#ffe24d' }, { id: 'veneno', name: 'Veneno', color: '#9bd84a' }, { id: 'sombra', name: 'Sombra', color: '#b792e8' }, { id: 'luz', name: 'Luz', color: '#fff3b0' }],
    currencies: [{ id: 'pr', name: 'Pratas', short: 'pr' }, { id: 'ou', name: 'Ouros', short: 'ou' }],
    teams: [{ id: 'herois', name: 'Heróis', color: '#6ea8fe', rel: { viloes: 'enemy', neutros: 'neutral' } }, { id: 'viloes', name: 'Vilões', color: '#8fb7a4', rel: { herois: 'enemy', neutros: 'neutral' } }, { id: 'neutros', name: 'Neutros', color: '#f2c65a', rel: { herois: 'neutral', viloes: 'neutral' } }],
    rest: { curto: { name: 'Descanso curto', hp: 30, clear: 'none', revive: true }, longo: { name: 'Descanso longo', hp: 100, clear: 'bad', revive: true, inc: ['curto'], tmp: true } },
    vars: [], traits: [], actions: [], items: [], combat: { on: false, order: [], i: 0, round: 0, n: 0 },
    effects: [
      { id: 'veneno', name: 'Veneno', icon: 'veneno', color: '#9bd84a', good: false, stack: true, maxStacks: 5, rounds: 3, mods: [], flags: {}, triggers: [{ id: 't1', on: 'turnStart', per: 1, blocks: [S('damage', { f: '1d8*acumulos', dt: 'veneno' })] }], end: { attr: 'con', dc: 14 } },
      { id: 'queimando', name: 'Queimando', icon: 'fogo', color: '#ff7a3c', good: false, stack: false, rounds: 2, mods: [], flags: {}, triggers: [{ id: 't1', on: 'turnStart', per: 1, blocks: [S('damage', { f: '2d6', dt: 'fogo' })] }] },
      { id: 'sangrando', name: 'Sangrando', icon: 'gota', color: '#e4465a', good: false, stack: true, maxStacks: 3, rounds: 3, mods: [], flags: {}, triggers: [{ id: 't1', on: 'turnEnd', per: 1, blocks: [S('damage', { f: '1d6*acumulos', dt: 'fisico' })] }] },
      { id: 'forca', name: 'Força', icon: 'punho', color: '#ff9a5c', good: true, rounds: 3, mods: [{ s: 'attr:for', op: '+', v: 3 }, { s: 'dmg', op: '%', v: 15 }], flags: {}, triggers: [] },
      { id: 'fraqueza', name: 'Fraqueza', icon: 'quebra', color: '#b9a58a', good: false, rounds: 2, mods: [{ s: 'dmg', op: '%', v: -25 }, { s: 'atk', op: '+', v: -2 }], flags: {}, triggers: [] },
      { id: 'resistencia', name: 'Resistência', icon: 'escudo', color: '#8fb7ff', good: true, rounds: 3, mods: [{ s: 'dmgTaken', op: '%', v: -30 }], flags: {}, triggers: [] },
      { id: 'vulneravel', name: 'Vulnerável', icon: 'alvo', color: '#ff6b8a', good: false, rounds: 2, mods: [{ s: 'dmgTaken', op: '%', v: 25 }, { s: 'advAgainst', op: '+', v: 1 }], flags: {}, triggers: [] },
      { id: 'acelerado', name: 'Acelerado', icon: 'bota', color: '#ffe24d', good: true, rounds: 2, mods: [{ s: 'move', op: '+', v: 3 }, { s: 'actions', op: '+', v: 1 }], flags: {}, triggers: [] },
      { id: 'lento', name: 'Lento', icon: 'lesma', color: '#8fd6ff', good: false, rounds: 2, mods: [{ s: 'move', op: '%', v: -50 }, { s: 'ca', op: '+', v: -2 }], flags: {}, triggers: [] },
      { id: 'preso', name: 'Preso', icon: 'corrente', color: '#a9a29a', good: false, rounds: 2, mods: [{ s: 'move', op: '=', v: 0 }, { s: 'advAgainst', op: '+', v: 1 }], flags: { root: true }, triggers: [], end: { attr: 'for', dc: 14 } },
      { id: 'atordoado', name: 'Atordoado', icon: 'espiral', color: '#ffd6f3', good: false, rounds: 1, mods: [{ s: 'advAgainst', op: '+', v: 1 }], flags: { stun: true }, triggers: [] },
      { id: 'cego', name: 'Cego', icon: 'olho', color: '#8b8794', good: false, rounds: 2, mods: [{ s: 'adv', op: '+', v: -1 }, { s: 'vision', op: '=', v: 1 }], flags: {}, triggers: [] },
      { id: 'medo', name: 'Amedrontado', icon: 'caveira', color: '#b792e8', good: false, rounds: 2, mods: [{ s: 'adv', op: '+', v: -1 }], flags: {}, triggers: [], end: { attr: 'sab', dc: 13 } },
      { id: 'invisivel', name: 'Invisível', icon: 'olho', color: '#d8f0ff', good: true, rounds: 2, mods: [{ s: 'adv', op: '+', v: 1 }], flags: { invisible: true }, triggers: [] },
      { id: 'regeneracao', name: 'Regeneração', icon: 'folha', color: '#7fd08b', good: true, rounds: 3, mods: [], flags: {}, triggers: [{ id: 't1', on: 'turnStart', per: 1, blocks: [S('heal', { f: '2d8', to: 'self' })] }] },
      { id: 'provocado', name: 'Provocado', icon: 'chifre', color: '#e4465a', good: false, rounds: 1, mods: [], flags: { taunt: true }, triggers: [] },
      { id: 'silencio', name: 'Silenciado', icon: 'boca', color: '#c9c1d6', good: false, rounds: 2, mods: [], flags: { silence: true }, triggers: [] },
      { id: 'imortal', name: 'Imorredouro', icon: 'sol', color: '#fff3b0', good: true, rounds: 1, mods: [], flags: { undying: true }, triggers: [] }],
    kinds: [
      { id: 'pedra', name: 'Muro de pedra', color: '#8d8478', look: 'pedra', solid: true, opaque: true },
      { id: 'gelo', name: 'Gelo', color: '#9fdcf5', look: 'cristal', solid: true, opaque: false },
      { id: 'fogo', name: 'Fogo', color: '#ff7a3c', look: 'chama', light: 3, onEnter: [S('damage', { f: '2d6', dt: 'fogo' })], onTurn: [S('damage', { f: '2d6', dt: 'fogo' })] },
      { id: 'espinho', name: 'Espinhos', color: '#6fa05a', look: 'espinho', slow: true, onEnter: [S('damage', { f: '1d8', dt: 'fisico' }), S('effect', { eff: 'sangrando', rounds: 2 })] },
      { id: 'nevoa', name: 'Névoa', color: '#c9c6d2', look: 'nevoa', opaque: true },
      { id: 'agua', name: 'Água', color: '#4a8fb5', look: 'agua', slow: true },
      { id: 'roda', name: 'Roda de cura', color: '#7fd08b', look: 'aura', light: 2, onTurn: [S('heal', { f: '3d8' })] },
      ...root.PISOS()]
  });

  root.DEMO = () => {
    S.n = 100; const camp = root.BASE_RULES();
    /* o exemplo tem sistema próprio: atributos de cinco, sem ficha de D&D */
    camp.attrs = [{ id: 'for', name: 'Força' }, { id: 'agi', name: 'Agilidade' }, { id: 'vig', name: 'Vigor' }, { id: 'men', name: 'Mente' }, { id: 'pre', name: 'Presença' }]; camp.sheets = []; delete camp.settings.sheet;
    for (const e of camp.effects) if (e.end) e.end.attr = ({ con: 'vig', sab: 'men' } as Solto)[e.end.attr] || e.end.attr;
    camp.name = 'O ciclo de Pedra Preta'; camp.scene = 'mina';
    camp.vars = [
      { id: 'ciclo', name: 'Ciclo', color: '#6ea8fe', scope: 'some', min: 0, max: '10', start: 0, reset: 'combate', desc: 'Sobe com dano e cura, cai quando o personagem apanha.', rules: [{ id: 'r1', on: 'dmgDealt', per: 50, gain: 1 }, { id: 'r2', on: 'healDone', per: 100, gain: 1 }, { id: 'r3', on: 'dmgTaken', per: 70, gain: -1 }] },
      { id: 'folego', name: 'Fôlego', color: '#8fd6ff', scope: 'some', min: 0, max: '6', start: 4, reset: 'combate', desc: 'Gasto nas habilidades. Volta um pouco a cada turno.', rules: [{ id: 'r1', on: 'turnStart', per: 1, gain: 1 }] },
      { id: 'furia', name: 'Fúria', color: '#ff9a5c', scope: 'some', min: 0, max: '5', start: 0, reset: 'combate', desc: 'Só do Dario. Cresce quando ele é atacado e quando um aliado cai.', rules: [{ id: 'r1', on: 'attacked', per: 2, gain: 1 }, { id: 'r2', on: 'allyDown', per: 1, gain: 2 }] }];
    camp.actions = [
      A('lib_chama', 'Lâmina em chamas', 'fogo', { desc: 'Escolha de início de combate.', cost: { act: 0, uses: 1, reset: 'combate' }, hit: { mode: 'auto' }, target: { mode: 'self' }, steps: [S('effect', { eff: 'forca', rounds: 4, when: 'cast', to: 'self' })] }),
      A('lib_reza', 'Bênção protetora', 'escudo', { desc: 'Escolha de início de combate.', cost: { act: 0, uses: 1, reset: 'combate' }, hit: { mode: 'auto' }, target: { mode: 'single', who: 'allies', range: 6 }, steps: [S('effect', { eff: 'resistencia', rounds: 3 }), S('shield', { f: '25' })] }),
      A('lib_vento', 'Pé de vento', 'bota', { desc: 'Escolha de início de combate.', cost: { act: 0, uses: 1, reset: 'combate' }, hit: { mode: 'auto' }, target: { mode: 'single', who: 'allies', range: 6 }, steps: [S('effect', { eff: 'acelerado', rounds: 2 })] })];
    camp.traits = [
      { id: 'casca', name: 'Casca grossa', good: true, desc: 'Mais 10 de vida.', mods: [{ s: 'hpMax', op: '+', v: 10 }], triggers: [] },
      { id: 'mao', name: 'Mão pesada', good: true, desc: 'Mais 1 de dano em todos os ataques.', mods: [{ s: 'dmg', op: '+', v: 1 }], triggers: [] },
      { id: 'largada', name: 'Sai na frente', good: true, desc: 'Ataca duas vezes na primeira rodada.', mods: [{ s: 'actionsFirst', op: '+', v: 1 }], triggers: [] },
      { id: 'preparo', name: 'Preparo', good: true, desc: 'Escolhe uma habilidade no início do combate.', mods: [], triggers: [], pick: { n: 1, options: ['lib_chama', 'lib_reza', 'lib_vento'] } },
      { id: 'acuado', name: 'Fera acuada', good: true, desc: 'Abaixo de 50% da vida, causa 25% mais dano.', mods: [{ s: 'dmg', op: '%', v: 25, conds: all({ t: 'hpPct', op: '<', v: 50 }) }], triggers: [] },
      { id: 'sede', name: 'Sede de batalha', good: true, desc: 'Cura 15 ao derrubar um inimigo.', mods: [], triggers: [{ id: 't1', on: 'kill', per: 1, blocks: [S('heal', { f: '15', to: 'self' })] }] },
      { id: 'ossos', name: 'Ossos frágeis', good: false, desc: 'Sofre 20% a mais de dano físico.', mods: [{ s: 'res:fisico', op: '%', v: 20 }], triggers: [] },
      { id: 'lerdo', name: 'Lerdo', good: false, desc: 'Menos 2 de deslocamento e menos 3 de iniciativa.', mods: [{ s: 'move', op: '+', v: -2 }, { s: 'init', op: '+', v: -3 }], triggers: [] },
      { id: 'pechincha', name: 'Pechincha', good: true, desc: 'Compra 15% mais barato.', mods: [{ s: 'price', op: '%', v: -15 }], triggers: [] }];
    const item = (id: Solto, name: Solto, icon: Solto, kind: Solto, price: Solto, o: Solto) => ({ id, name, icon, kind, price, cur: 'pr', qty: 1, desc: '', mods: [], triggers: [], ...o });
    camp.items = [
      item('garrafada', 'Poção de cura', 'pocao', 'consumivel', 25, { desc: 'Cura 5d10.', act: A('x', 'Beber poção', 'pocao', { hit: { mode: 'auto' }, target: { mode: 'single', who: 'allies', range: 1 }, steps: [S('heal', { f: '5d10' })] }) }),
      item('polvora', 'Bomba de pólvora', 'bomba', 'consumivel', 40, { desc: 'Explode em área de 2 casas.', act: A('x', 'Atirar bomba', 'bomba', { hit: { mode: 'test', attr: 'agi', dc: '14' }, target: { mode: 'area', who: 'any', range: 7, shape: 'circulo', size: 2 }, steps: [S('damage', { f: '6d8', dt: 'fogo' }), S('damage', { f: '6d8', dt: 'fogo', mult: 50, when: 'miss' }), S('clear', { r: 1 })] }) }),
      item('sal', 'Sal abençoado', 'estrela', 'consumivel', 15, { desc: 'Remove efeitos ruins.', act: A('x', 'Jogar sal', 'estrela', { hit: { mode: 'auto' }, target: { mode: 'single', who: 'allies', range: 2 }, steps: [S('cleanse', { eff: '*bad' })] }) }),
      item('facao', 'Espada afiada', 'espada', 'arma', 90, { equip: true, desc: '+3 de dano.', mods: [{ s: 'dmg', op: '+', v: 3 }] }),
      item('gibao', 'Armadura de couro', 'escudo', 'armadura', 120, { equip: true, desc: '+1 de CA.', mods: [{ s: 'ca', op: '+', v: 1 }] }),
      item('patua', 'Amuleto do ciclo', 'sol', 'acessorio', 200, { equip: true, desc: 'Acumula Ciclo 25% mais rápido.', mods: [{ s: 'gain:ciclo', op: '%', v: 25 }] }),
      item('botas', 'Botas de viagem', 'bota', 'acessorio', 70, { equip: true, desc: '+1 de deslocamento.', mods: [{ s: 'move', op: '+', v: 1 }] })];
    const it = (id: Solto, qty: Solto, o?: Solto) => ({ ...E.clone(E.byId(camp.items, id)), qty, ...o });
    const C = (id: Solto, name: Solto, art: Solto, o: Solto) => E.newChar({ id, name, art, scene: 'mina', ...o, hp: o.hp ?? o.hpMax });
    const chars = [
      C('damiao', 'Dario Ferro-Frio', 'guerreiro', {
        kind: 'pj', team: 'herois', x: 7, y: 8, level: 5, hpMax: 190, ca: 16, move: 6, init: 2, attrs: { for: 5, agi: 2, vig: 4, men: 0, pre: 2 }, vars: { ciclo: 0, folego: 4, furia: 0 }, coins: { pr: 85, ou: 2 }, light: { on: true, bright: 3, dim: 6, color: '#ffc37a', flick: true },
        traits: [{ ref: 'casca' }, { ref: 'largada' }, { ref: 'sede' }], inv: [it('facao', 1, { on: true }), it('garrafada', 2)], actions: [
          A('d1', 'Golpe de espada', 'espada', { desc: 'Um corte limpo.', hit: { mode: 'ca', bonus: 'for+4' }, steps: [S('damage', { f: '4d10+for*2', dt: 'fisico' }), S('effect', { eff: 'sangrando', rounds: 3, when: 'crit' })] }),
          A('d2', 'Roda de aço', 'giro', { desc: 'Acerta todos os inimigos em volta.', cost: { vars: [{ v: 'folego', n: 2 }] }, target: { mode: 'around', who: 'enemies', size: 1 }, hit: { mode: 'ca', bonus: 'for+3' }, steps: [S('damage', { f: '3d10+for', dt: 'fisico' })] }),
          A('d3', 'Três voltas do ciclo', 'ciclo', { desc: 'Três golpes seguidos. Só com 3 de Ciclo.', cost: { vars: [{ v: 'ciclo', n: 3 }] }, conds: all({ t: 'var', k: 'ciclo', op: '>=', v: 3 }), repeat: '3', hit: { mode: 'ca', bonus: 'for+5' }, steps: [S('damage', { f: '4d10+for', dt: 'fisico' })] }),
          A('d4', 'Último fôlego', 'coracao', { desc: 'Só abaixo de 50% da vida.', cost: { act: 0, uses: 1, reset: 'curto' }, conds: all({ t: 'hpPct', op: '<', v: 50 }), hit: { mode: 'auto' }, target: { mode: 'self' }, steps: [S('heal', { f: '6d10+perdida/5', when: 'cast', to: 'self' }), S('effect', { eff: 'resistencia', rounds: 2, when: 'cast', to: 'self' })] }),
          A('d5', 'Desafiar', 'chifre', { desc: 'Quem falhar no teste de Mente só pode atacar Dario.', cost: { vars: [{ v: 'furia', n: 1 }] }, target: { mode: 'around', who: 'enemies', size: 4 }, hit: { mode: 'test', attr: 'men', dc: '12+pre' }, steps: [S('effect', { eff: 'provocado', rounds: 1 })] })]
      }),
      C('zefa', 'Lia Lua-Cheia', 'curandeira', {
        kind: 'pj', team: 'herois', x: 4, y: 7, level: 5, hpMax: 130, ca: 13, move: 6, init: 1, attrs: { for: 0, agi: 1, vig: 2, men: 3, pre: 5 }, vars: { ciclo: 0, folego: 4 }, coins: { pr: 140, ou: 1 },
        traits: [{ ref: 'preparo' }, { ref: 'pechincha' }], inv: [it('garrafada', 1), it('sal', 2)], actions: [
          A('z1', 'Prece forte', 'coracao', { desc: 'Cura um aliado à vista.', cost: { vars: [{ v: 'folego', n: 1 }] }, hit: { mode: 'auto' }, target: { mode: 'single', who: 'allies', range: 7 }, steps: [S('heal', { f: '6d10+pre*2' })] }),
          A('z2', 'Bênção em roda', 'lua', { desc: 'Cura todos os aliados em volta e tira efeitos ruins.', cost: { vars: [{ v: 'folego', n: 3 }] }, hit: { mode: 'auto' }, target: { mode: 'around', who: 'allies', size: 3, incSelf: true }, steps: [S('heal', { f: '4d10+pre' }), S('cleanse', { eff: '*bad' })] }),
          A('z3', 'Totem do ciclo', 'totem', { desc: 'Ergue um totem. Aliados a até 6 casas acumulam Ciclo 50% mais rápido.', cost: { uses: 1, reset: 'combate' }, hit: { mode: 'auto' }, target: { mode: 'point', range: 5 }, steps: [S('summon', { tpl: 'tpl_totem', f: '1', rounds: 0 })] }),
          A('z4', 'Clarão', 'sol', { desc: 'Dano de luz. Cega quem falhar no teste.', hit: { mode: 'ca', bonus: 'pre+4' }, target: { mode: 'single', who: 'enemies', range: 8 }, steps: [S('damage', { f: '3d8+pre', dt: 'luz' }), S('test', { attr: 'vig', dc: '14', fail: [S('effect', { eff: 'cego', rounds: 1 })], pass: [] })] }),
          A('z5', 'Trazer de volta', 'folha', { desc: 'Levanta um aliado caído.', cost: { vars: [{ v: 'folego', n: 2 }], uses: 1, reset: 'longo' }, hit: { mode: 'auto' }, target: { mode: 'single', who: 'allies', range: 2, down: true }, steps: [S('heal', { f: '5d10+20' })] })]
      }),
      C('nina', 'Nina Faísca', 'maga', {
        kind: 'pj', team: 'herois', x: 5, y: 9, level: 5, hpMax: 110, ca: 12, move: 6, init: 3, attrs: { for: -1, agi: 3, vig: 1, men: 5, pre: 2 }, vars: { ciclo: 0, folego: 4 }, coins: { pr: 60, ou: 3 },
        traits: [{ ref: 'mao' }], inv: [it('patua', 1, { on: true }), it('polvora', 1)], actions: [
          A('n1', 'Faísca', 'raio', { desc: 'Raio curto e certeiro.', magic: true, hit: { mode: 'ca', bonus: 'men+4' }, target: { mode: 'single', who: 'enemies', range: 10 }, steps: [S('damage', { f: '4d8+men', dt: 'raio' })] }),
          A('n2', 'Bola de fogo', 'fogo', { desc: 'Teste de Agilidade: quem falha leva tudo e queima, quem passa leva metade.', magic: true, cost: { vars: [{ v: 'folego', n: 2 }] }, hit: { mode: 'test', attr: 'agi', dc: '11+men' }, target: { mode: 'area', who: 'any', range: 10, shape: 'circulo', size: 2 }, steps: [S('damage', { f: '7d8+men', dt: 'fogo' }), S('effect', { eff: 'queimando', rounds: 2 }), S('damage', { f: '7d8+men', dt: 'fogo', mult: 50, when: 'miss' })] }),
          A('n3', 'Muralha de gelo', 'muro', { desc: 'Ergue um muro. Gire o desenho antes de colocar.', magic: true, cost: { vars: [{ v: 'folego', n: 2 }], cd: 2 }, hit: { mode: 'auto' }, target: { mode: 'point', range: 9 }, steps: [S('blocks', { kind: 'gelo', place: 'pattern', pat: ['11111', '10001'], rounds: 3 })] }),
          A('n4', 'Rastro de brasa', 'brasa', { desc: 'Escolha até 6 casas para incendiar.', magic: true, cost: { vars: [{ v: 'folego', n: 1 }], cd: 1 }, hit: { mode: 'auto' }, target: { mode: 'point', range: 8 }, steps: [S('blocks', { kind: 'fogo', place: 'free', pat: ['1'], n: 6, rounds: 3 })] }),
          A('n5', 'Passo de raio', 'bota', { desc: 'Teleporta e deixa um clarão no lugar.', magic: true, cost: { act: 0, vars: [{ v: 'folego', n: 1 }], cd: 2 }, hit: { mode: 'auto' }, target: { mode: 'point', range: 6 }, steps: [S('teleport', {})] }),
          A('n6', 'Tempestade', 'nuvem', { desc: 'Cone de raios. Só com 5 de Ciclo.', magic: true, cost: { vars: [{ v: 'ciclo', n: 5 }] }, conds: all({ t: 'var', k: 'ciclo', op: '>=', v: 5 }), hit: { mode: 'test', attr: 'vig', dc: '13+men' }, target: { mode: 'area', who: 'enemies', range: 1, shape: 'cone', size: 6 }, steps: [S('damage', { f: '10d8+ciclo*3', dt: 'raio' }), S('effect', { eff: 'atordoado', rounds: 1 }), S('damage', { f: '5d8', dt: 'raio', when: 'miss' })] })]
      }),
      C('tonho', 'Tom Coruja', 'batedor', {
        kind: 'pj', team: 'herois', x: 3, y: 9, level: 5, hpMax: 135, ca: 14, move: 7, init: 5, dark: 7, attrs: { for: 1, agi: 5, vig: 2, men: 2, pre: 1 }, vars: { ciclo: 0, folego: 4 }, coins: { pr: 110, ou: 0 },
        traits: [{ ref: 'mao' }, { ref: 'largada' }], inv: [it('garrafada', 1)], actions: [
          A('t1', 'Tiro duplo', 'arco', { desc: 'Duas flechas no mesmo alvo.', repeat: '2', hit: { mode: 'ca', bonus: 'agi+3' }, target: { mode: 'single', who: 'enemies', range: 12 }, steps: [S('damage', { f: '2d10+agi', dt: 'fisico' })] }),
          A('t2', 'Chuva de flechas', 'chuva', { desc: 'Até 3 alvos diferentes.', cost: { vars: [{ v: 'folego', n: 2 }] }, hit: { mode: 'ca', bonus: 'agi+4' }, target: { mode: 'multi', n: 3, who: 'enemies', range: 12 }, steps: [S('damage', { f: '3d10+agi', dt: 'fisico' })] }),
          A('t3', 'Flecha de peçonha', 'veneno', { desc: 'Dano e veneno acumulado.', cost: { vars: [{ v: 'folego', n: 1 }] }, hit: { mode: 'ca', bonus: 'agi+4' }, target: { mode: 'single', who: 'enemies', range: 10 }, steps: [S('damage', { f: '2d8+agi', dt: 'veneno' }), S('effect', { eff: 'veneno', rounds: 3, stacks: 2 })] }),
          A('t4', 'Chamar a coruja', 'coruja', { desc: 'Invoca uma coruja que luta por 4 rodadas.', cost: { uses: 1, reset: 'combate' }, hit: { mode: 'auto' }, target: { mode: 'point', range: 3 }, steps: [S('summon', { tpl: 'tpl_coruja', f: '1', rounds: 4 })] }),
          A('t5', 'Sumir na sombra', 'olho', { desc: 'Só funciona no escuro.', cost: { cd: 3 }, conds: all({ t: 'dark' }), hit: { mode: 'auto' }, target: { mode: 'self' }, steps: [S('effect', { eff: 'invisivel', rounds: 2, when: 'cast', to: 'self' })] })]
      }),
      C('bartolo', 'Bartolomeu, o Mercador', 'mercador', {
        kind: 'npc', team: 'neutros', x: 3, y: 4, hpMax: 60, ca: 10, immortal: true, noTurn: true, coins: { pr: 500, ou: 20 }, light: { on: true, bright: 2, dim: 5, color: '#ffd79a', flick: true }, notes: 'Compra tudo pela metade do preço. Sabe onde fica a passagem do leste, mas cobra por isso.',
        shop: { open: true, rate: 50, endless: true, stock: [it('garrafada', 8), it('sal', 5), it('polvora', 3), it('facao', 1), it('gibao', 2), it('botas', 1), it('patua', 1)] }
      }),
      C('lobis', 'Lobisomem da Pedra', 'lobisomem', {
        team: 'viloes', x: 28, y: 12, size: 2, hpMax: 360, ca: 15, move: 7, init: 4, attrs: { for: 6, agi: 3, vig: 5, men: 1, pre: 3 }, res: { sombra: 50, luz: 140 }, dark: 12,
        traits: [{ ref: 'acuado' }], notes: 'Abaixo de 50% da vida fica mais forte.', actions: [
          A('l1', 'Garras', 'garra', { desc: 'Dois golpes.', repeat: '2', hit: { mode: 'ca', bonus: 'for+3' }, target: { mode: 'single', who: 'enemies', range: 1 }, steps: [S('damage', { f: '2d10+for', dt: 'fisico' }), S('effect', { eff: 'sangrando', rounds: 2, when: 'crit' })] }),
          A('l2', 'Bote', 'chifre', { desc: 'Derruba e empurra quem falhar no teste de Força.', cost: { cd: 2 }, hit: { mode: 'ca', bonus: 'for+4' }, target: { mode: 'single', who: 'enemies', range: 1 }, steps: [S('damage', { f: '4d10+for', dt: 'fisico' }), S('test', { attr: 'for', dc: '15', fail: [S('push', { n: 3, dir: 'away' }), S('effect', { eff: 'vulneravel', rounds: 1 })], pass: [] })] }),
          A('l3', 'Uivo', 'lua', { desc: 'Todos os inimigos a até 6 casas testam Mente.', cost: { cd: 3 }, hit: { mode: 'test', attr: 'men', dc: '14' }, target: { mode: 'around', who: 'enemies', size: 6 }, steps: [S('effect', { eff: 'medo', rounds: 2 })] }),
          A('l4', 'Carnificina', 'garra', { desc: 'Só abaixo de 50% da vida.', cost: { cd: 2 }, conds: all({ t: 'hpPct', op: '<', v: 50 }), repeat: '3', hit: { mode: 'ca', bonus: 'for+4' }, target: { mode: 'single', who: 'enemies', range: 1 }, steps: [S('damage', { f: '2d10+for', dt: 'fisico', drain: 50 })] })]
      }),
      ...[[18, 5, 'c1'], [21, 10, 'c2']].map(([x, y, id], i) => C(id, 'Esqueleto Guerreiro ' + (i + 1), 'caveira', {
        team: 'viloes', x, y, hpMax: 95, ca: 13, move: 6, init: 2, attrs: { for: 2, agi: 3, vig: 3, men: 0, pre: 0 }, res: { veneno: 0, luz: 150 }, immune: ['veneno', 'sangrando'], traits: [{ ref: 'ossos' }], coins: { pr: 18 }, actions: [
          A(id + 'a', 'Tiro de bacamarte', 'arma', { desc: 'Cone curto de chumbo.', cost: { cd: 1 }, hit: { mode: 'test', attr: 'agi', dc: '13' }, target: { mode: 'area', who: 'enemies', range: 1, shape: 'cone', size: 4 }, steps: [S('damage', { f: '4d8', dt: 'fisico' }), S('damage', { f: '2d8', dt: 'fisico', when: 'miss' })] }),
          A(id + 'b', 'Punhalada', 'espada', { desc: '', hit: { mode: 'ca', bonus: 'agi+4' }, target: { mode: 'single', who: 'enemies', range: 1 }, steps: [S('damage', { f: '3d8+agi', dt: 'fisico' })] })]
      })),
      ...[[17, 14, 'v1'], [24, 4, 'v2']].map(([x, y, id], i) => C(id, 'Assombração ' + (i + 1), 'fantasma', {
        team: 'viloes', x, y, hpMax: 70, ca: 12, move: 7, init: 3, dark: 12, attrs: { for: -2, agi: 4, vig: 0, men: 3, pre: 4 }, res: { fisico: 50, luz: 200, sombra: 0 }, immune: ['veneno', 'sangrando', 'preso'], coins: { pr: 5 }, actions: [
          A(id + 'a', 'Toque gelado', 'mao', { desc: 'Rouba vida e enfraquece.', hit: { mode: 'ca', bonus: 'pre+3' }, target: { mode: 'single', who: 'enemies', range: 1 }, steps: [S('damage', { f: '3d8+pre', dt: 'sombra', drain: 50 }), S('effect', { eff: 'fraqueza', rounds: 2 })] }),
          A(id + 'b', 'Lamento', 'boca', { desc: 'Tira 1 de Ciclo de quem falhar.', cost: { cd: 2 }, hit: { mode: 'test', attr: 'men', dc: '13' }, target: { mode: 'single', who: 'enemies', range: 6 }, steps: [S('vari', { v: 'ciclo', op: '-', f: '1' }), S('damage', { f: '2d8', dt: 'sombra' })] })]
      })),
      C('bau', 'Baú enterrado', 'bau', { kind: 'objeto', team: 'neutros', x: 30, y: 6, hpMax: 40, ca: 8, noTurn: true, coins: { pr: 160, ou: 4 }, inv: [it('patua', 1)], notes: 'Trancado. Teste de Agilidade CD 14 para abrir.' }),
      C('tpl_totem', 'Totem do ciclo', 'totem', { kind: 'totem', tpl: true, scene: null, team: 'herois', hpMax: 60, ca: 10, move: 0, noTurn: true, light: { on: true, bright: 2, dim: 6, color: '#ff9fb0' }, auras: [{ id: 'au1', name: 'Batida do ciclo', r: 6, who: 'allies', mods: [{ s: 'gain:ciclo', op: '%', v: 50 }], triggers: [] }], notes: 'Enquanto está de pé, aliados a até 6 casas acumulam Ciclo 50% mais rápido.' }),
      C('tpl_coruja', 'Coruja', 'coruja', { tpl: true, scene: null, team: 'herois', hpMax: 35, ca: 14, move: 9, dark: 12, attrs: { for: 1, agi: 4, vig: 0, men: 0, pre: 0 }, actions: [A('co1', 'Bicada', 'garra', { hit: { mode: 'ca', bonus: 'agi+3' }, target: { mode: 'single', who: 'enemies', range: 1 }, steps: [S('damage', { f: '2d8+agi', dt: 'fisico' })] })] }),
      C('tpl_cobra', 'Jararaca', 'cobra', { tpl: true, scene: null, team: 'viloes', hpMax: 28, ca: 13, move: 5, attrs: { for: 0, agi: 4, vig: 1, men: 0, pre: 0 }, actions: [A('jb1', 'Picada', 'veneno', { hit: { mode: 'ca', bonus: 'agi+4' }, target: { mode: 'single', who: 'enemies', range: 1 }, steps: [S('damage', { f: '1d8+agi', dt: 'veneno' }), S('test', { attr: 'vig', dc: '13', fail: [S('effect', { eff: 'veneno', rounds: 3, stacks: 1 })], pass: [] })] })] }),
      C('celeste', 'Irmã Celeste', 'rezadeira', { team: 'neutros', scene: 'vila', x: 19, y: 8, hpMax: 50, ca: 10, immortal: true, noTurn: true, coins: { pr: 200 }, notes: 'Vende rezas e ervas na porta de casa.', shop: { open: true, rate: 40, endless: true, stock: [it('garrafada', 10), it('sal', 10)] } })];
    const mt = grid(34, 20, [[1, 2, 8, 11, 't'], [9, 6, 5, 2, 'p'], [14, 2, 13, 14, 'p'], [16, 6, 4, 3, 'a'], [27, 9, 5, 8, 'p'], [25, 12, 3, 2, 'p'], [28, 4, 4, 4, 'm'], [29, 8, 1, 1, 'p'], [14, 15, 6, 3, 't'], [1, 15, 6, 4, 't'], [3, 13, 2, 2, 't'], [7, 16, 7, 1, 't']]);
    const walls = G.autoWalls(mt);
    walls.push({ x1: 11, y1: 6, x2: 11, y2: 8, t: 'porta', open: false }, { x1: 27, y1: 12, x2: 27, y2: 14, t: 'porta', open: false }, { x1: 29, y1: 8, x2: 30, y2: 8, t: 'porta', open: false }, { x1: 20, y1: 3, x2: 20, y2: 5, t: 'parede' }, { x1: 21, y1: 8, x2: 24, y2: 8, t: 'parede' }, { x1: 19, y1: 12, x2: 19, y2: 14, t: 'parede' });
    const scenes = [
      { id: 'mina', name: 'Mina abandonada', w: 34, h: 20, ambient: 0, tiles: mt, img: null, walls, blocks: [{ x: 22, y: 12, k: 'espinho' }, { x: 23, y: 12, k: 'espinho' }, { x: 23, y: 13, k: 'espinho' }], lights: [{ id: 'l1', x: 8.5, y: 2.5, bright: 2, dim: 6, color: '#ffb45e', flick: true, on: true }, { id: 'l2', x: 15.5, y: 3.5, bright: 2, dim: 6, color: '#ffb45e', flick: true, on: true }, { id: 'l3', x: 25.5, y: 14.5, bright: 2, dim: 6, color: '#ff8f5e', flick: true, on: true }, { id: 'l4', x: 31.5, y: 15.5, bright: 1, dim: 5, color: '#8fd6ff', on: true }] },
      (() => {
        const t = grid(30, 20, [[0, 0, 30, 20, 'g'], [0, 10, 30, 2, 'c'], [13, 0, 2, 20, 'c'], [17, 3, 6, 5, 'm'], [4, 13, 6, 5, 'm'], [22, 14, 8, 6, 'a'], [3, 2, 5, 4, 'm']]); const box = (x: Solto, y: Solto, w: Solto, h: Solto, gap: Solto) => { const o = [[x, y, x + w, y], [x + w, y, x + w, y + h], [x, y, x, y + h]].map(q => ({ x1: q[0], y1: q[1], x2: q[2], y2: q[3], t: 'parede' })); o.push({ x1: x, y1: y + h, x2: x + gap, y2: y + h, t: 'parede' }, { x1: x + gap, y1: y + h, x2: x + gap + 1, y2: y + h, t: 'porta', open: false } as Solto, { x1: x + gap + 1, y1: y + h, x2: x + w, y2: y + h, t: 'parede' }); return o };
        return { id: 'vila', name: 'Vila de Pedra Preta', w: 30, h: 20, ambient: 1, tiles: t, img: null, walls: [...box(17, 3, 6, 5, 2), ...box(4, 13, 6, 5, 3), ...box(3, 2, 5, 4, 2)], blocks: [], lights: [] }
      })()];
    for (const c of chars) c.hp = c.down ? 0 : E.stat({ camp, chars: Object.fromEntries(chars.map(q => [q.id, q])) }, c, 'hpMax');
    const books = [{ id: 'regras', name: 'Regras de Pedra Preta', desc: 'O que todo mundo na mesa precisa saber.', art: 'coruja', color: '#9ec6e8', shared: true, t: 1 }], pg = (id: Solto, name: Solto, o: Solto) => ({ id, book: 'regras', name, kind: 'texto', text: '', ...o });
    const pages = [
      pg('como', 'Como se joga', { ord: 1, text: 'Em combate, cada personagem tem **uma ação** e pode andar até o seu deslocamento. Quem rola mais alto na iniciativa começa.\n\n## Atacar\n\nRole os dados da ação e some o bônus. Se o total alcançar a CA do alvo, o ataque acerta e o dano rola em seguida. Experimente: [[1d20+5]]\n\n## Testes\n\n| Dificuldade | CD |\n| Fácil | 10 |\n| Média | 14 |\n| Difícil | 18 |\n| Quase impossível | 25 |\n\n> Na dúvida, o mestre decide na hora e a mesa confere depois.\n\n## Cair e levantar\n\n- Com 0 de vida o personagem cai e perde os turnos.\n- Qualquer cura levanta quem caiu.\n- Um descanso também levanta.' }),
      pg('ciclo', 'O Ciclo e outras variáveis', { ord: 2, kind: 'auto', auto: 'vars', text: 'Três contadores marcam o ritmo da luta. Eles sobem e descem sozinhos.' }),
      pg('efeitos', 'Efeitos', { ord: 3, kind: 'auto', auto: 'effects', text: 'Tudo que pode grudar em alguém durante a luta.' }),
      pg('vant', 'Vantagens e desvantagens', { ord: 4, kind: 'auto', auto: 'traits' }),
      pg('desc', 'Descansos', { ord: 5, kind: 'auto', auto: 'rests' }),
      pg('itens', 'Itens à venda', { ord: 6, kind: 'auto', auto: 'items' }),
      pg('segredo', 'Segredos do mestre', { ord: 7, hide: true, text: 'O lobisomem é o antigo dono da mina. Luz causa **40% a mais** de dano nele.' })];
    return { camp, scenes, chars, books, pages }
  };
}

/* Desenhos das peças (tinta K sobre o fundo P, que é a cor da peça) e ícones.
   Cada desenho cabe em 100x100. */
function vttArte(root: Solto) {
  'use strict';
  const mir = (s: Solto) => s + '<g transform="matrix(-1 0 0 1 100 0)">' + s + '</g>';
  const p = (d: Solto, f = 'K') => `<path d="${d}" fill="${f}"/>`;
  const l = (d: Solto, w = 2, f = 'P') => `<path d="${d}" fill="none" stroke="${f}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
  const c = (x: Solto, y: Solto, r: Solto, f = 'K') => `<circle cx="${x}" cy="${y}" r="${r}" fill="${f}"/>`;
  const SH = mir(p('M50 80L30 78C16 82 7 90 4 101H50Z') + l('M12 97C15 92 20 88 26 86M20 98C23 94 28 91 34 90M30 99C33 96 37 94 42 93'));
  /* capuz, por cima da cabeça de quem usa */
  const HAT = mir(p('M50 8C30 8 18 22 17 42C16 56 19 68 26 78L36 74C30 64 28 52 29 42C30 31 38 25 50 25Z') + l('M23 44C23 31 31 20 43 16M21 60C20 54 20 49 21 45', 1.8)) + p('M50 24C39 24 31 29 28 37H72C69 29 61 24 50 24Z');
  const ART: Solto = {
    guerreiro: SH + p('M50 16C54 2 72 -1 88 10C78 9 77 15 70 15C62 15 58 18 54 22Z') + l('M60 12C66 8 72 7 78 9M60 16C64 13 68 12 72 12', 1.6) + mir(p('M50 14C30 14 21 28 21 48L25 72L50 86Z') + p('M26 45L46 50V56L27 51Z', 'P') + l('M46 62V76M40 60V73M34 59V69', 2.4) + l('M28 38C29 28 36 21 44 20', 1.8)) + p('M48.6 14H51.4V44H48.6Z', 'P'),
    curandeira: SH + mir(p('M50 7C27 9 17 33 19 60C19 74 14 84 10 92L34 88L50 84Z') + p('M50 30C38 30 33 42 35 55C37 67 44 74 50 74Z', 'P') + l('M24 58C23 40 30 22 44 16M29 60C28 44 33 30 44 23', 1.7) + l('M39 51C41 54 45 54 47 51', 2.2, 'K') + l('M38 45C41 43 44 43 47 45', 1.6, 'K')) + l('M46 65C48 67 52 67 54 65', 2.2, 'K') + l('M50 54V59L48 60', 1.6, 'K') + p('M50 11A7 7 0 1 0 57 20A5.6 5.6 0 1 1 50 11Z', 'P'),
    maga: SH + mir(p('M50 40C36 40 30 48 30 60C30 74 24 82 20 88L36 86L50 82Z') + p('M50 46C40 46 37 52 38 60C39 70 45 76 50 76Z', 'P') + c(44.5, 58, 2, 'K') + l('M40 53C42 51 45 51 47 53', 1.6, 'K')) + l('M47 68H53', 2, 'K') + p('M4 46C22 36 30 36 34 30C38 20 44 8 66 2C62 8 60 12 64 26C66 34 78 38 96 46C70 40 30 40 4 46Z') + l('M36 32C46 35 56 35 64 31M44 18C48 13 53 9 58 7M42 24C46 19 51 14 56 12', 1.7) + p('M50 20C54 24 53 27 50 30C47 27 46 24 50 20Z', 'P'),
    batedor: SH + mir(p('M50 34H27C25 52 28 68 38 76L50 80Z') + p('M50 38H33C32 52 34 62 40 68L50 71Z', 'P') + c(42, 50, 5.4, 'K') + c(42, 50, 2.4, 'P') + l('M34 44C38 41 43 41 46 43', 2, 'K') + l('M30 76L42 84M27 80L38 87', 1.8)) + HAT + l('M46 63C48 61 52 61 54 63', 2.4, 'K') + l('M50 52V57', 1.6, 'K') + l('M47.4 50H52.6', 1.8, 'K'),
    lobisomem: mir(p('M50 24L36 22L20 2C15 14 16 24 19 32C10 40 6 52 7 66L14 62L13 76L21 71L23 84L32 78L38 92L50 98Z') + p('M22 14L31 25L22 30C20 24 20 19 22 14Z', 'P') + p('M27 44L43 50L40 55C33 55 29 51 27 44Z', 'P') + c(37, 50.5, 2.2, 'K') + p('M50 70L36 72L39 84L42 76L45 85L50 77Z', 'P') + l('M16 48C17 42 21 38 26 36M15 56C17 50 20 47 23 46M21 64C24 61 28 60 32 61M46 60C42 62 38 64 34 64', 1.8)) + p('M43 60H57L50 68Z', 'P') + l('M50 28V44M45 30L46 40M55 30L54 40', 1.6),
    fantasma: mir(p('M50 5C28 5 17 22 18 44C19 62 12 76 5 90C14 88 18 90 22 98C26 88 32 87 37 95C41 88 45 87 50 95Z') + p('M29 38C34 30 43 34 44 46C40 52 30 50 29 38Z', 'P') + c(38, 43, 2.6, 'K') + l('M24 58C25 68 21 78 17 84M32 66C32 74 30 80 28 84M41 72C41 79 40 83 39 86', 1.8)) + p('M50 57C43 57 42 64 44 71C46 78 54 78 56 71C58 64 57 57 50 57Z', 'P') + l('M30 20C35 13 42 11 48 11', 1.8),
    caveira: SH + mir(p('M50 32H24C22 46 25 58 31 64L33 80L50 84Z') + p('M50 36H28C27 48 30 55 35 60L37 76L50 79Z', 'P') + p('M33 45C38 41 45 44 45 51C43 57 34 57 33 45Z', 'K') + l('M42 69V77M46 70V78', 1.6, 'K') + l('M37 68H50', 1.8, 'K')) + p('M50 55L46 63H54Z') + l('M50 70V78', 1.6, 'K') + HAT,
    mercador: SH + mir(p('M50 34H29C27 52 31 68 40 76L50 79Z') + p('M50 36H34C33 50 35 62 41 69L50 72Z', 'P') + c(43, 46, 2.2, 'K') + l('M38 41C41 39 44 39 46 41', 2, 'K') + p('M50 55C44 53 36 55 31 62C38 62 45 62 50 59Z')) + l('M50 46V52', 1.8, 'K') + p('M2 38C16 26 28 28 32 24C34 10 42 6 50 6S66 10 68 24C72 28 84 26 98 38C78 34 66 33 50 33S22 34 2 38Z') + l('M33 25C44 28 56 28 67 25', 2.4) + l('M38 20C39 14 43 11 48 11M14 33C20 30 26 30 30 30M86 33C80 30 74 30 70 30', 1.6) + l('M45 66C48 68 52 68 55 66', 2, 'K'),
    rezadeira: SH + mir(p('M50 10C29 10 21 26 22 44C23 62 30 76 50 84Z') + p('M50 28C38 28 32 36 33 48C34 62 42 73 50 74Z', 'P') + l('M37 47A6 6 0 1 0 49 47A6 6 0 1 0 37 47', 2, 'K') + c(43, 47, 1.8) + l('M28 40C28 28 35 18 46 16M34 60L38 62M35 65L40 66', 1.7) + l('M34 60L37 61M36 65L39 65', 1.5, 'K') + l('M40 36C42 35 44 35 46 36', 1.6, 'K') + p('M50 80L36 78L28 92L44 90Z') + l('M38 81L33 89M43 82L40 88', 1.5)) + l('M45 65H55M50 51V56', 2, 'K'),
    totem: p('M26 6H74L80 18L74 34H26L20 18ZM22 36H78L74 64H26ZM18 66H82L76 100H24Z') + mir(p('M8 40L22 44V56L10 52Z') + p('M30 14H44V22H34Z', 'P') + c(39, 18, 2.4) + p('M31 42H45L43 51H33Z', 'P') + c(39, 46, 2.6) + c(36, 77, 6, 'P') + c(36, 77, 2.6) + l('M12 45L20 48', 1.6)) + p('M38 26H62V31H38Z', 'P') + l('M44 26V31M50 26V31M56 26V31', 1.6, 'K') + p('M42 55H58L50 62Z', 'P') + p('M36 88H64V95H36Z', 'P') + l('M43 88V95M50 88V95M57 88V95', 1.8, 'K') + p('M50 38L54 46H46Z', 'P'),
    coruja: mir(p('M50 18C40 18 32 14 22 4C20 18 18 24 17 36C10 52 10 70 20 84L34 94H50Z') + c(35, 38, 14, 'P') + c(36, 38, 8) + c(38.5, 35.5, 2.6, 'P') + l('M23 60C24 72 28 80 35 86M20 52C18 60 18 68 21 76M44 62L40 66L44 70M44 74L40 78L44 82M34 64L31 68L34 72', 1.8) + l('M26 14L30 20', 1.6) + p('M36 92H46L45 99L41 96L37 99Z')) + p('M50 42L56 52L50 60L44 52Z', 'P') + p('M50 46L53 52L50 57L47 52Z'),
    cobra: l('M22 88C70 100 96 84 82 68C70 56 24 72 22 54C20 38 60 46 66 34', 15, 'K') + l('M24 88C68 98 90 84 80 71M26 58C30 66 60 58 74 64M28 46C36 42 52 44 60 40', 1.8) + l('M34 90L36 86M46 92L47 88M58 92L58 88M70 88L69 84', 1.6) + p('M52 30C54 14 72 8 84 16C92 22 90 34 80 38C70 42 56 42 52 30Z') + c(74, 22, 3.6, 'P') + c(75, 22, 1.5) + l('M84 32C78 35 70 35 64 33', 1.7) + l('M88 26L98 24M94 25L99 30', 2, 'K'),
    bau: p('M8 44C8 24 18 18 28 18H72C82 18 92 24 92 44ZM8 48H92V86H8Z') + l('M22 22C18 28 18 36 18 42M50 22V34M78 22C82 28 82 36 82 42M18 54V80M82 54V80M30 60H40M60 60H70M26 70H42M58 70H74M30 78H70M30 28H44M58 28H72', 2) + p('M41 38H59V60H41Z', 'P') + c(50, 46, 3.4) + p('M48.6 47H51.4L53 55H47Z'),
    touro: mir(p('M50 26C40 24 34 26 30 30C18 32 8 22 6 6C-2 26 8 44 24 44L12 46C12 54 20 58 27 54C29 70 34 84 40 92L50 96Z') + p('M32 48L44 52L40 57C36 57 33 53 32 48Z', 'P') + c(39, 53, 1.8) + p('M50 78C43 77 40 81 41 86L46 85Z', 'P') + l('M12 26C15 31 20 34 26 35M36 34C38 40 40 44 46 46M37 64C39 70 41 74 45 75', 1.8)) + l('M45 90A6 6 0 1 0 55 90', 2.6),
    passaro: p('M10 20C22 14 30 20 40 32C54 34 70 24 96 10C90 34 80 48 70 56C78 60 86 70 94 88C80 78 68 74 56 72L48 92L42 90L46 70C34 68 26 58 26 44C24 34 18 30 4 32Z') + c(20, 24, 2.8, 'P') + l('M52 42C64 38 76 30 84 24M54 49C64 46 72 41 78 36M54 56C60 56 64 54 68 51M62 64C70 66 76 70 82 76', 2) + l('M34 44C32 50 35 58 42 62', 1.8),
    aranha: mir(l('M42 46L24 30L10 38M40 54L18 52L4 62M42 60L22 70L14 88M44 66L34 82L36 97', 4.2, 'K')) + c(50, 64, 17) + c(50, 40, 12) + mir(c(45, 36, 2.6, 'P') + c(41, 42, 1.7, 'P') + l('M46 50L44 55', 2.4, 'K')) + p('M50 52L56 62L50 70L58 80H42L50 70L44 62Z', 'P'),
    cacto: p('M40 98V20C40 8 60 8 60 20V98ZM12 40C12 32 24 32 24 40V54H42V66H22C14 66 12 60 12 54ZM76 28C76 20 88 20 88 28V52C88 60 84 64 76 64H58V52H76Z') + l('M47 20V94M53 20V94M18 40V56M82 28V52M28 60H40M62 58H74', 1.8) + p('M50 2L53 8L60 7L55 12H45L40 7L47 8Z') + p('M22 98C30 90 70 90 78 98Z'),
    sapo: mir(p('M50 34C42 34 40 30 38 24C34 14 20 16 20 28C20 34 16 38 12 46C6 58 10 72 20 78L6 88L12 92L22 88L20 96L34 88H50Z') + c(29, 28, 6.4, 'P') + l('M25 28H33', 3, 'K') + l('M20 56C28 64 40 66 50 66M22 70C26 76 32 79 38 80', 2) + c(28, 46, 2, 'P') + c(38, 44, 1.6, 'P') + c(33, 52, 1.5, 'P')),
    pessoa: SH + mir(p('M50 14C32 14 26 28 27 42C27 60 36 76 50 82Z') + p('M50 32C40 34 34 36 33 42C33 56 40 70 50 74Z', 'P') + c(42, 49, 2.2) + l('M38 44C40 42 44 42 46 44', 2, 'K') + l('M32 32C36 24 42 20 48 19', 1.7)) + l('M46 63C48 65 52 65 54 63M50 50V56', 2, 'K')
  };
  root.ART_LIST = Object.keys(ART);
  root.ART_NAMES = { guerreiro: 'Guerreiro', curandeira: 'Curandeira', maga: 'Maga', batedor: 'Batedor', lobisomem: 'Lobisomem', fantasma: 'Fantasma', caveira: 'Caveira', mercador: 'Mercador', rezadeira: 'Sacerdotisa', totem: 'Totem', coruja: 'Coruja', cobra: 'Cobra', bau: 'Baú', touro: 'Touro', passaro: 'Pássaro', aranha: 'Aranha', cacto: 'Cacto', sapo: 'Sapo', pessoa: 'Pessoa' };
  const INK = '#0b1120';
  /* cor padrão das peças. O rosa era a cor padrão do tema antigo: o que foi guardado com ele aparece no azul novo */
  root.COR = '#6ea8fe'; root.corTema = (x: Solto) => /^#f3a3a8$/i.test(x || '') ? root.COR : x;
  const hex = (x: Solto) => root.corTema(/^#[0-9a-f]{3,8}$/i.test(x || '') ? x : '#c9d6ea');
  /* marca do ThifreVTT: um d20 azul, usado na porta, na lista vazia e enquanto a mesa abre */
  const LOGO = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="-2 -2 70 76" width="280" height="304"><defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#60a5fa"/><stop offset="1" stop-color="#1d4ed8"/></linearGradient></defs><path d="M33 3L62 19V53L33 69 4 53V19Z" fill="url(#g)" stroke="#bfdbfe" stroke-width="2.5" stroke-linejoin="round"/><path d="M33 17L51 47H15ZM33 3V17M62 19L51 47M4 19L15 47M33 69L15 47M33 69L51 47M4 19L33 17 62 19M4 53L15 47M62 53L51 47" fill="none" stroke="#dbeafe" stroke-opacity=".75" stroke-width="1.6" stroke-linejoin="round"/></svg>';
  root.logoUri = () => 'data:image/svg+xml,' + encodeURIComponent(LOGO);
  root.artSvg = (name: Solto, paper: Solto) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="200" height="200">${(ART[name] || ART.pessoa).replace(/"K"/g, `"${INK}"`).replace(/"P"/g, `"${hex(paper)}"`)}</svg>`;
  const uris = new Map<Solto, Solto>();
  root.artUri = (name: Solto, paper: Solto) => { const k = name + paper; if (!uris.has(k)) uris.set(k, 'data:image/svg+xml,' + encodeURIComponent(root.artSvg(name, paper))); return uris.get(k) };

  /* ícones 24x24: F = preenchido, L = traço */
  const F = (d: Solto) => `<path d="${d}" fill="currentColor"/>`, L = (d: Solto, w = 2) => `<path d="${d}" fill="none" stroke="currentColor" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
  const I: Solto = {
    espada: F('M20.5 2L21.8 3.4 12 15.8 8.2 12Z') + L('M5.6 11.6L12.4 18.4M8 16L3.4 20.6', 2.4),
    giro: L('M20 12A8 8 0 1 1 15 4.6M17 12A5 5 0 1 1 13 7.2') + F('M14 1L20 5.4 13.4 8Z'),
    ciclo: L('M4.5 9A8 8 0 0 1 19 8M19.5 15A8 8 0 0 1 5 16', 2.2) + F('M20.5 3V9.6H14ZM3.5 21V14.4H10Z') + F('M12 9L15 12 12 15 9 12Z'),
    coracao: F('M12 21C4 15 2 11 2 7.6 2 3 8.6 1.4 12 6.4 15.4 1.4 22 3 22 7.6 22 11 20 15 12 21Z'),
    chifre: F('M12 11C8 11 6 10 5 4 1 9 2 16 8 17L10 22H14L16 17C22 16 23 9 19 4 18 10 16 11 12 11Z'),
    lua: F('M15 2A10 10 0 1 0 22 16 8 8 0 0 1 15 2Z'),
    totem: F('M6 2H18L19.5 7H4.5ZM5 8.4H19L18 14H6ZM4 15.4H20L18.5 22H5.5Z'),
    sol: F('M12 7A5 5 0 1 0 12 17 5 5 0 0 0 12 7Z') + L('M12 1.8V4M12 20V22.2M1.8 12H4M20 12H22.2M4.8 4.8L6.3 6.3M17.7 17.7L19.2 19.2M19.2 4.8L17.7 6.3M6.3 17.7L4.8 19.2'),
    folha: F('M21 3C10 2 3 7 4 17 8 21 20 18 21 3Z') + L('M3 21.5L8 15.5', 2.2),
    raio: F('M14 1L4 13.6H11L9 23 20 9.6H12.6Z'),
    fogo: F('M12 1.5C13 6 19 8.4 19 15A7 7 0 0 1 5 15C5 11.6 7 10 7.6 7 9.4 8 10 9.4 10 11 12 9 12.8 5.6 12 1.5Z'),
    brasa: F('M8 3C9 6 13 8 13 12.6A5 5 0 0 1 3 12.6C3 10 5 8.4 5.4 6.4 7 7 7.6 8.4 7.6 9.4 8.8 8 8.8 5.6 8 3ZM17 10C17.6 12.4 21.4 13.6 21.4 17.4A4.2 4.2 0 0 1 13 17.4C13 15.4 14.6 14.4 15 12.8 16.2 13.4 16.6 14.4 16.6 15.2 17.4 14 17.4 12 17 10Z'),
    muro: F('M2 4H10V8.6H2ZM11.6 4H22V8.6H11.6ZM2 10.2H6V14.4H2ZM7.6 10.2H16.4V14.4H7.6ZM18 10.2H22V14.4H18ZM2 16H10V20.4H2ZM11.6 16H22V20.4H11.6Z'),
    bota: F('M7 2H14V11C16 13 21 13 22 17V19H7C5.6 14 7 8 7 2ZM6 20.4H22V22H6Z'),
    nuvem: F('M7 14A5 5 0 0 1 7.4 5 6 6 0 0 1 18.6 7 3.6 3.6 0 0 1 18.4 14Z') + L('M8 17L7 21M12.5 16.5L11.5 22M17 17L16 21'),
    arco: L('M6 2.5C17 5 19 13 17.6 18M6 2.5L17.6 18') + L('M3 20L20 3.4', 1.6) + F('M22 1.4L20.8 7 16.6 2.8Z'),
    chuva: L('M4 3V13M12 2V16M20 3V13', 2) + F('M1 11H7L4 17ZM9 15H15L12 22ZM17 11H23L20 17Z'),
    veneno: F('M12 2C14 7 19 10.4 19 15.4A7 7 0 0 1 5 15.4C5 10.4 10 7 12 2ZM9.4 13A1.6 1.6 0 1 0 9.4 16.2 1.6 1.6 0 0 0 9.4 13ZM14.6 13A1.6 1.6 0 1 0 14.6 16.2 1.6 1.6 0 0 0 14.6 13ZM10 18V20H14V18Z').replace('<path', '<path fill-rule="evenodd"'),
    coruja: F('M4 2C7 4 9 5 12 5S17 4 20 2C21 8 21 20 12 22 3 20 3 8 4 2ZM8.4 7.4A2.8 2.8 0 1 0 8.4 13 2.8 2.8 0 0 0 8.4 7.4ZM15.6 7.4A2.8 2.8 0 1 0 15.6 13 2.8 2.8 0 0 0 15.6 7.4ZM12 12.4L10.6 15 12 17 13.4 15Z').replace('<path', '<path fill-rule="evenodd"'),
    olho: F('M1 12C5 5.6 9 4.4 12 4.4S19 5.6 23 12C19 18.4 15 19.6 12 19.6S5 18.4 1 12ZM12 8A4 4 0 1 0 12 16 4 4 0 0 0 12 8Z').replace('<path', '<path fill-rule="evenodd"'),
    garra: F('M4 2C8 7 9 14 7 21 3 15 2 8 4 2ZM11 2C15 7 16 15 13.6 22 9.6 16 9 8 11 2ZM18 3C21.6 8 22 14 19.6 20 16.4 15 16 9 18 3Z'),
    arma: F('M1 7H17L23 5V11L17 10H11L10 13H7L5 19H1L3.4 10.4H1Z'),
    mao: F('M7 11V5A1.5 1.5 0 0 1 10 5V9.6 3A1.5 1.5 0 0 1 13 3V9.6 4A1.5 1.5 0 0 1 16 4V11 7A1.5 1.5 0 0 1 19 7V15C19 20 16 22 12.4 22 8 22 6 19 2.6 14 2 12.4 4 11.4 5 12.4Z'),
    boca: F('M1 11C5 5 9 5 12 7 15 5 19 5 23 11 20 18 16 20 12 20S4 18 1 11ZM5 11.6C9 13.4 15 13.4 19 11.6 15 9.8 9 9.8 5 11.6Z').replace('<path', '<path fill-rule="evenodd"'),
    escudo: F('M12 1.6L21 5C21 13 18 19 12 22.6 6 19 3 13 3 5Z'),
    pocao: F('M9 1.6H15V3.6H14V8.4C18 10 20 13 19.4 17 18.8 21 16 22.4 12 22.4S5.2 21 4.6 17C4 13 6 10 10 8.4V3.6H9Z'),
    bomba: F('M10 7.4A7.6 7.6 0 1 0 10 22.6 7.6 7.6 0 0 0 10 7.4Z') + L('M14.6 8.6L17 6C18 4.6 19.4 5 20.4 6.4', 2) + F('M21.4 1.6L22 4.4 23.8 6.6 21.4 7 20.4 9 19.6 6.6Z'),
    estrela: F('M12 1.6L15 8.6 22.6 9.4 17 14.4 18.6 22 12 18 5.4 22 7 14.4 1.4 9.4 9 8.6Z'),
    gota: F('M12 1.6C14 7.4 19.4 10.6 19.4 15.6A7.4 7.4 0 0 1 4.6 15.6C4.6 10.6 10 7.4 12 1.6Z'),
    punho: F('M5 8C5 6 7.4 6 7.6 7.4 7.8 5 10.4 5 10.8 6.8 11 4.6 13.8 4.6 14 6.8 14.4 5.2 17 5.4 17.2 7.4L18.4 8.6C20 9.6 20 12 18.4 13L17 17V21H7.4V17C5 15 4.6 12 5 8Z'),
    quebra: F('M12 1.6L21 5C21 13 18 19 12 22.6L13.6 16 9.4 13 13 7.6Z') + F('M10 2.4L3 5C3 12 5.4 17.6 9.8 21.2L11 17 6.6 13.4 10.4 7.6Z'),
    alvo: L('M12 3A9 9 0 1 0 12 21 9 9 0 0 0 12 3ZM12 7.6A4.4 4.4 0 1 0 12 16.4 4.4 4.4 0 0 0 12 7.6Z') + F('M11 1H13V6H11ZM11 18H13V23H11ZM1 11H6V13H1ZM18 11H23V13H18Z'),
    lesma: F('M2 18C6 18 6 7 12.6 7 19 7 20 14 17 17H20C21.6 17 21.4 12 21 10L22.6 9.4C24 14 23.6 21 19 21H2Z'),
    corrente: L('M10 7L12.4 4.6A4.2 4.2 0 0 1 19.4 11.6L16.4 14.4M14 17L11.6 19.4A4.2 4.2 0 0 1 4.6 12.4L7.6 9.6M8.6 15.4L15.4 8.6', 2.6),
    espiral: L('M12.4 12.4C11 11.4 13 9.6 14.6 11.4 16.8 14 13 17.4 9.8 15.4 5.6 12.6 8.4 6 14 6.6 21 7.4 21.4 17.4 14 19.8 7 21.8 2 16 3.6 9.4', 2.2),
    caveira: F('M12 1.6C5.6 1.6 2.6 6 3 11 3.2 14 5 15.4 6 16.4V20H9V22H15V20H18V16.4C19 15.4 20.8 14 21 11 21.4 6 18.4 1.6 12 1.6ZM8.2 9A2.4 2.4 0 1 1 8.2 13.8 2.4 2.4 0 0 1 8.2 9ZM15.8 9A2.4 2.4 0 1 1 15.8 13.8 2.4 2.4 0 0 1 15.8 9ZM12 14L13.4 17H10.6Z').replace('<path', '<path fill-rule="evenodd"'),
    /* interface */
    cursor: F('M5 2L19 12.4 12.6 13.4 16 20.4 13 22 9.6 14.8 5 19Z'), regua: L('M3 16L16 3 21 8 8 21ZM7 12L9.4 14.4M10.4 8.6L12 10.2M13.6 5.4L16 7.8', 1.8),
    sinal: F('M12 9A3 3 0 1 0 12 15 3 3 0 0 0 12 9Z') + L('M6 6A8.5 8.5 0 0 0 6 18M18 6A8.5 8.5 0 0 1 18 18', 2),
    parede: L('M4 20V6L12 4 20 8V20', 2.6) + F('M2.4 18H5.6V22H2.4ZM18.4 18H21.6V22H18.4Z'), porta: F('M5 2H19V22H5ZM15 11A1.4 1.4 0 1 0 15 13.8 1.4 1.4 0 0 0 15 11Z').replace('<path', '<path fill-rule="evenodd"'),
    luz: F('M12 1.6C14 5 17 7 17 11A5 5 0 0 1 7 11C7 7 10 5 12 1.6Z') + F('M8 17.4H16V19.4H8ZM10 20.6H14V22.4H10Z'), piso: F('M2 2H11V11H2ZM13 13H22V22H13Z') + L('M14 3H21V10H14ZM3 14H10V21H3Z', 1.8),
    bloco: F('M12 2L21.4 7 12 12 2.6 7ZM2 8.8L11 13.6V22.6L2 17.8ZM22 8.8L13 13.6V22.6L22 17.8Z'), borracha: F('M14 3L22 11 12.4 20.6H7.6L2.4 15.4Z') + L('M10 21.4H21'),
    dado: F('M12 1.4L21.4 6.8V17.2L12 22.6 2.6 17.2V6.8ZM12 5.6L6.6 14.6H17.4Z').replace('<path', '<path fill-rule="evenodd"'),
    moeda: F('M12 2A10 10 0 1 0 12 22 10 10 0 0 0 12 2ZM12 6L15 12 12 18 9 12Z').replace('<path', '<path fill-rule="evenodd"'),
    loja: F('M3 3H21L23 9C23 11.4 19.4 11.6 19 9.4 18.6 11.6 15.6 11.6 15.2 9.4 14.8 11.6 12.4 11.8 12 9.4 11.6 11.8 9.2 11.6 8.8 9.4 8.4 11.6 5.4 11.6 5 9.4 4.6 11.6 1 11.4 1 9ZM3 13H21V22H14V16H10V22H3Z'),
    cama: F('M2 5H4.4V13H22V20H19.6V17H4.4V20H2ZM6 8H11V11.6H6ZM12.4 8H19A3 3 0 0 1 22 11V11.6H12.4Z'),
    ficha: L('M5 2.6H19V21.4H5ZM8.6 7H15.4M8.6 11H15.4M8.6 15H12.6'), registro: F('M2 3H22V17H12L6 22V17H2Z'), elenco: F('M8 3A4 4 0 1 0 8 11 4 4 0 0 0 8 3ZM1 21C1 14 4 12.6 8 12.6S15 14 15 21ZM16.4 4.4A3.4 3.4 0 1 1 15 10.8 6 6 0 0 0 15 4.6ZM16.4 21H23C23 15 20.6 13 16.4 12.8 17 15 16.8 18 16.4 21Z'),
    mestre: F('M2 18L1 6 7 10 12 2 17 10 23 6 22 18ZM2.4 19.6H21.6V22H2.4Z'),
    mais: L('M12 4V20M4 12H20', 2.6), menos: L('M4 12H20', 2.6), x: L('M5 5L19 19M19 5L5 19', 2.6), ok: L('M4 13L9.6 18.6 20 6', 2.8), editar: F('M16 2.6L21.4 8 8 21.4 2 22 2.6 16Z'), lixo: F('M8 2H16V4H22V6.4H2V4H8ZM4 8H20L18.6 22H5.4Z'), camada: F('M12 2L23 8 12 14 1 8Z') + L('M2.5 12.4L12 17.6 21.5 12.4M2.5 16.8L12 22 21.5 16.8', 2), copiar: F('M8 2H21V16H18V6H8Z') + F('M3 8H16V22H3Z'), desfazer: L('M4 9H14A6 6 0 0 1 14 21H8', 2.4) + F('M9 3V15L2 9Z'),
    dir: F('M7 3L18 12 7 21Z'), baixo: L('M5 9L12 16 19 9', 2.4), cima: L('M5 15L12 8 19 15', 2.4), oculto: L('M2 12C6 6 9 5 12 5S18 6 22 12C18 18 15 19 12 19S6 18 2 12M4 21L20 3'), baixar: L('M12 3V15M6 10L12 16 18 10M4 20.6H20', 2.2), subir: L('M12 16V4M6 9L12 3 18 9M4 20.6H20', 2.2),
    vigia: L('M2 12C6 6 9 5 12 5S18 6 22 12C18 18 15 19 12 19S6 18 2 12Z') + F('M12 9A3 3 0 1 0 12 15 3 3 0 0 0 12 9Z'), centro: L('M12 2V7M12 17V22M2 12H7M17 12H22') + F('M12 9.4A2.6 2.6 0 1 0 12 14.6 2.6 2.6 0 0 0 12 9.4Z'), ajuda: L('M8 8.6C8 2.6 17 3.4 16.4 9 16 12 12 11.6 12 15.4', 2.4) + F('M12 18.4A1.8 1.8 0 1 0 12 22 1.8 1.8 0 0 0 12 18.4Z'),
    girar: L('M20 12A8 8 0 1 1 17 5.6', 2.4) + F('M13.6 2L21 3.4 18 10Z'),
    som: F('M3 9H7.5L13 4V20L7.5 15H3Z') + L('M16.5 8.5A5 5 0 0 1 16.5 15.5M19.5 5.5A9.5 9.5 0 0 1 19.5 18.5'),
    mudo: F('M3 9H7.5L13 4V20L7.5 15H3Z') + L('M16.5 9.5L21.5 14.5M21.5 9.5L16.5 14.5', 2.2),
    nota: F('M9 5.5L21 3V16A3 3 0 1 1 19 13.2V8L11 9.7V18.5A3 3 0 1 1 9 15.7Z'),
    relogio: L('M12 2.8A9.2 9.2 0 1 1 12 21.2 9.2 9.2 0 0 1 12 2.8Z', 2.2) + L('M12 6.8V12L15.6 14.2', 2.4),
    play: F('M7 4.2L20 12 7 19.8Z'), parar: F('M6 6H18V18H6Z'),
    neve: L('M12 2V22M3.3 7L20.7 17M3.3 17L20.7 7M9.3 3.4L12 6 14.7 3.4M9.3 20.6L12 18 14.7 20.6', 1.8),
    nublado: F('M6.5 19A4.5 4.5 0 0 1 6.9 10 5.8 5.8 0 0 1 18 11.2 3.9 3.9 0 0 1 17.6 19Z'),
    neblina: L('M3 7H21M5 11H19M3 15H21M6 19H18', 2.2),
    cadeado: F('M5 10.5H19V21H5Z') + L('M8 10.5V7.5A4 4 0 0 1 16 7.5V10.5', 2.2),
    mochila: F('M8 5C8 1 16 1 16 5 20 6.4 21 9 21 13V22H3V13C3 9 4 6.4 8 5ZM10 4.6H14C14 3 10 3 10 4.6ZM7 13V18H17V13Z').replace('<path', '<path fill-rule="evenodd"')
  };
  I.livro = F('M3 3C7 2 10 3 11.2 5V21C9.6 19 7 18.4 3 19ZM21 3C17 2 14 3 12.8 5V21C14.4 19 17 18.4 21 19Z'); I.esq = F('M17 3L6 12 17 21Z'); I.campanha = L('M2 4C8 7 16 7 22 4', 1.8) + F('M5 7H11V20H5ZM13 7H19V17H13Z');
  I.janela = L('M4 4H20V20H4ZM4 9H20', 2) + F('M4 4H20V9H4Z'); I.grade = L('M3 3H21V21H3ZM9 3V21M15 3V21M3 9H21M3 15H21', 1.8);
  I.pasta = F('M2 5H9.4L12 7.6H22V20H2Z'); I.vfx = F('M10 2L12.2 8.8 19 11 12.2 13.2 10 20 7.8 13.2 1 11 7.8 8.8ZM19 1.5L20 4.5 23 5.5 20 6.5 19 9.5 18 6.5 15 5.5 18 4.5ZM19 15L20 18 23 19 20 20 19 23 18 20 15 19 18 18Z'); root.ICONS = I; root.ACTION_ICONS = 'espada giro ciclo coracao chifre lua totem sol folha raio fogo brasa muro bota nuvem arco chuva veneno coruja olho garra arma mao boca escudo pocao bomba estrela gota punho quebra alvo lesma corrente espiral caveira moeda'.split(' ');
  root.iconSvg = (n: Solto) => `<svg viewBox="0 0 24 24" aria-hidden="true">${I[n] || I.estrela}</svg>`;
}

/* Mesa sem servidor: o navegador do mestre guarda tudo e os jogadores se ligam direto nele (WebRTC).
   O servidor público do PeerJS só apresenta um navegador ao outro; as jogadas não passam por ele.
   Este arquivo oferece à mesa as mesmas funções de banco, presença e arquivos que ela já usa. */
function vttRede(root: Solto) {
  'use strict';
  const VER = 1, SINAL = root.MESA_SINAL || 'wss://0.peerjs.com/peerjs?key=peerjs', PRE = 'thifrevtt-';
  /* STUN: cada navegador descobre o próprio endereço na internet e os dois se ligam direto.
     Os retransmissores (TURN) públicos do PeerJS saíram do ar. Sem um TURN, quem está numa rede muito fechada
     (alguns dados móveis, redes de empresa ou escola) não consegue ligar. Para isso, ponha um TURN nesta lista:
     {urls:'turn:endereço:3478',username:'...',credential:'...'} */
  const ICE = root.MESA_ICE || { iceServers: [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun.cloudflare.com:3478'] }] };
  const bag = (s: Solto) => { const m: Solto = {}; return { get(k: Solto) { try { return JSON.parse(s().getItem(k)) ?? m[k] ?? null } catch { return m[k] ?? null } }, set(k: Solto, v: Solto) { m[k] = v; try { s().setItem(k, JSON.stringify(v)) } catch { } } } };
  const ls = bag(() => localStorage), ss = bag(() => sessionStorage);
  const AZ = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789', rnd = (n: Solto, a = AZ) => Array.from(crypto.getRandomValues(new Uint8Array(n)), x => a[x % a.length]).join(''), rid = (n: Solto) => rnd(n, 'abcdefghijkmnpqrstuvwxyz23456789');
  const clean = (s: Solto) => String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, ''), pretty = (c: Solto) => c.slice(0, 4) + '-' + c.slice(4);
  const sleep = (ms: Solto) => new Promise<Solto>(r => setTimeout(r, ms));
  const R: Solto = root.REDE = { role: null, code: '', state: '', online: false };
  const watch: Solto = []; R.on = (f: Solto) => watch.push(f); const tell = () => watch.forEach((f: Solto) => f());

  /* ---------- documentos em memória, com avisos por coleção ---------- */
  const DOC = /^[\w-]+\/[\w-]+(\/[\w-]+\/[\w-]+)*$/, COL = /^[\w-]+(\/[\w-]+\/[\w-]+)*$/;
  const okDoc = (p: Solto) => typeof p === 'string' && p.length < 240 && DOC.test(p) && p[0] !== '_', okCol = (p: Solto) => typeof p === 'string' && p.length < 240 && COL.test(p) && p[0] !== '_';
  const up = (p: Solto) => p.slice(0, p.lastIndexOf('/')), leaf = (p: Solto) => p.slice(p.lastIndexOf('/') + 1), META = { fromCache: false, hasPendingWrites: false };
  const cols = new Map<Solto, Solto>(), subs = new Map<Solto, Solto>(); let dirty = new Set<Solto>();
  const snap = (id: Solto, d: Solto) => d ? d.s || (d.s = { id, exists: true, data: () => d.v, metadata: META }) : { id, exists: false, data: () => undefined, metadata: META };
  const list = (m: Solto, o: Solto, l: Solto) => { let k = [...(m || [])].map(([id, d]) => snap(id, d)); k.sort((a, b) => a.id < b.id ? -1 : 1); if (o) k.sort((a, b) => ((a.data()[o[0]] ?? 0) - (b.data()[o[0]] ?? 0)) * (o[1] === 'desc' ? -1 : 1)); if (l) k = k.slice(0, l); return { docs: k, size: k.length, empty: !k.length, metadata: META } };
  const mark = (c: Solto) => { if (!subs.get(c)?.size) return; if (!dirty.size) queueMicrotask(() => { const q = dirty; dirty = new Set<Solto>(); for (const x of q) for (const s of subs.get(x) || []) s.f(list(cols.get(x), s.o, s.l)) }); dirty.add(c) };
  const has = (p: Solto) => !!cols.get(up(p))?.has(leaf(p)), value = (p: Solto) => cols.get(up(p))?.get(leaf(p))?.v;
  function put(op: Solto, p: Solto, d: Solto) { const c = up(p), id = leaf(p); let m = cols.get(c); if (op === 'del') m?.delete(id); else { if (!m) cols.set(c, m = new Map<Solto, Solto>()); m.set(id, { v: op === 'set' ? d : { ...m.get(id)?.v, ...d } }) } mark(c) }

  /* ---------- guardar no navegador do mestre ---------- */
  /* Sem conta no site, tudo fica no banco 'mesa.cordel.rede', como sempre. O nome vem da primeira versão da mesa:
     não mude, senão as campanhas já guardadas neste navegador somem. Com conta, cada conta tem o seu banco
     neste navegador e uma cópia na coluna thifreVTT do Supabase (seção logo abaixo).
     HORA guarda quando a mesa mudou pela última vez, para saber qual cópia é a mais nova. */
  const BANCO = 'mesa.cordel.rede', HORA = '_hora', banco = (u: Solto) => u ? BANCO + '.' + u : BANCO;
  let idb: Solto = null, quando = 0; const todo = new Map<Solto, Solto>(); let saveT: Solto = 0;
  const openIdb = (n = BANCO) => new Promise<Solto>((r, x) => { const q = indexedDB.open(n, 1); q.onupgradeneeded = () => { q.result.createObjectStore('docs'); q.result.createObjectStore('arq') }; q.onsuccess = () => r(q.result); q.onerror = () => x(q.error) });
  const askIn = (db: Solto, st: Solto, mode: Solto, f: Solto) => new Promise<Solto>((r, x) => { const t = db.transaction(st, mode), q = f(t.objectStore(st)); q.onsuccess = () => r(q.result); q.onerror = () => x(q.error); t.onabort = () => x(t.error) });
  const ask = (st: Solto, mode: Solto, f: Solto) => askIn(idb, st, mode, f);
  const readAll = async (db: Solto, st: Solto) => { const [k, v]: Solto = await Promise.all([askIn(db, st, 'readonly', (s: Solto) => s.getAllKeys()), askIn(db, st, 'readonly', (s: Solto) => s.getAll())]); const o: Solto = {}; k.forEach((p: Solto, i: Solto) => o[p] = v[i]); return o };
  async function loadAll() {
    nuvem = await nuvemPronta; dono = nuvem ? await nuvem.usuario().catch(() => null) : null; let docs: Solto = {};
    try { idb = await openIdb(banco(dono)); docs = await readAll(idb, 'docs'); navigator.storage?.persist?.().catch(() => { }) } catch { idb = null; R.nosave = true }
    quando = docs[HORA]?.t || 0; for (const p in docs) if (DOC.test(p)) put('set', p, docs[p]);
    if (dono) { const m = document.getElementById('loadmsg'); if (m) m.textContent = 'Buscando suas campanhas na sua conta do site.'; await juntar(!Object.keys(docs).some(p => DOC.test(p))); if (m) m.textContent = '' }
  }
  function save() { clearTimeout(saveT); saveT = 0; if (!idb || !todo.size) return; const l = [...todo]; todo.clear(); try { const t = idb.transaction('docs', 'readwrite'), s = t.objectStore('docs'); for (const [p, v] of l) v === null ? s.delete(p) : s.put(v, p); s.put({ t: quando }, HORA); t.onabort = () => { R.nosave = true; tell() } } catch { for (const [p, v] of l) if (!todo.has(p)) todo.set(p, v) } }
  const keep = (p: Solto) => { todo.set(p, value(p) ?? null); quando = Date.now(); if (!saveT) saveT = setTimeout(save, 250); subir() };
  /* troca o que está na memória (e no banco do navegador, se grava) por outra cópia: a da conta, ou a de antes de entrar nela */
  async function usar(docs: Solto, arq: Solto, t: Solto, grava = true) {
    const antes = [...cols.keys()]; cols.clear(); todo.clear(); clearTimeout(saveT); saveT = 0;
    for (const p in docs) if (DOC.test(p)) put('set', p, docs[p]); for (const c of antes) if (!cols.has(c)) mark(c); quando = t;
    if (grava && idb) try {
      await new Promise<Solto>((r, x) => {
        const tx = idb.transaction(['docs', 'arq'], 'readwrite'), s = tx.objectStore('docs'), a = tx.objectStore('arq'); s.clear(); for (const p in docs) if (DOC.test(p)) s.put(docs[p], p); s.put({ t }, HORA);
        for (const id in arq || {}) if (/^arq-[a-z0-9]+$/.test(id) && arq[id]) a.put(typeof arq[id] === 'string' ? unb64(arq[id]) : arq[id], id); tx.oncomplete = r; tx.onabort = () => x(tx.error)
      })
    } catch { R.nosave = true; tell() }
    /* quem está na mesa volta sozinho em seguida e recebe tudo de novo */
    for (const L of [...peers.values()]) L.close()
  }

  /* ---------- cópia na conta do site (Supabase, coluna thifreVTT da tabela profiles) ---------- */
  /* O src/pages/thifreVTT/thifreVTT.js entrega a ligação quando o Supabase carrega. Sem ela (sem internet, página aberta do disco), tudo fica só no navegador. */
  const nuvemPronta = new Promise<Solto>(r => { if (root.vttNuvem) return r(root.vttNuvem); root.vttNuvemPronta = r; setTimeout(() => r(null), 8000) });
  /* PDFs e figuras das páginas vão junto até 1,5 MB cada e 10 MB ao todo; os maiores ficam só neste navegador */
  /* imagens só vão para a conta se ela for de admin. Nas outras, cada imagem vira uma marca (falta- mais um resumo dela) na cópia da conta;
     o navegador que ainda tem a imagem troca a marca por ela de novo, e os outros guardam a marca sem mexer */
  const marcaDe = (s: Solto) => { let a = 0x811c9dc5, b = 0x9e3779b9; for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 16777619); b = Math.imul(b ^ c, 2246822519) ^ (b >>> 13) } return 'falta-' + (a >>> 0).toString(36) + (b >>> 0).toString(36) + '-' + s.length.toString(36) };
  const IMG = /data:image\/[^\s)]+/gi, MARCA = /falta-[a-z0-9]+-[a-z0-9]+/g;
  const trocaTexto: Solto = (x: Solto, f: Solto) => { if (typeof x === 'string') return f(x); if (!x || typeof x !== 'object') return x; if (Array.isArray(x)) return x.map(v => trocaTexto(v, f)); const o: Solto = {}; for (const k in x) o[k] = trocaTexto(x[k], f); return o };
  const semImg = (x: Solto) => trocaTexto(x, (s: Solto) => /^data:image\//i.test(s) ? marcaDe(s) : s.includes('data:image/') ? s.replace(IMG, marcaDe) : s);
  /* dos arquivos à parte, sem imagens só ficam os PDFs (JVBE é o começo de um PDF em base64) */
  const soPdf = (arq: Solto) => Object.fromEntries(Object.entries<Solto>(arq || {}).filter(([, u]) => typeof u === 'string' && /^data:[^,]*,JVBE/.test(u)));
  const pacoteSemImg = (p: Solto) => ({ ...p, ...(p.docs ? { docs: semImg(p.docs) } : {}), ...(p.arq ? { arq: soPdf(p.arq) } : {}) });
  /* devolve às marcas as imagens que este navegador tem */
  function comImg(docs: Solto) { if (!JSON.stringify(docs).match(MARCA)) return docs; const m = new Map<Solto, Solto>(); for (const c of cols.values()) for (const d of c.values()) trocaTexto(d.v, (s: Solto) => { if (/^data:image\//i.test(s)) m.set(marcaDe(s), s); else if (s.includes('data:image/')) for (const u of s.match(IMG)) m.set(marcaDe(u), u); return s }); return m.size ? trocaTexto(docs, (s: Solto) => s.includes('falta-') ? s.replace(MARCA, (k: Solto) => m.get(k) || k) : s) : docs }
  let contaImg = false; R.imgNaConta = () => !!dono && contaImg;
  const podeImg = async () => { let v = false; try { v = !!await nuvem.guardaImagens?.() } catch { } if (v !== contaImg) { contaImg = v; tell() } return v };
  const ARQ_UM = 1572864, ARQ_TUDO = 10485760, arqTexto = new Map<Solto, Solto>();
  let nuvem: Solto = null, dono: Solto = null, nuvemOk = false, nuvemT = 0, subirT: Solto = 0, desde = 0, rever: Solto = 0, enviando = false;
  R.nuvem = () => !dono ? 'sem conta' : nuvemOk ? 'ok' : 'fora';
  const prazo = (p: Solto, ms: Solto) => new Promise<Solto>((r, x) => { const t = setTimeout(() => x(Error('demorou')), ms); p.then((v: Solto) => { clearTimeout(t); r(v) }, (e: Solto) => { clearTimeout(t); x(e) }) });
  /* nome da conta de quem está no teclado (não a escolhida pelo admin), para ser o nome na mesa; null sem login */
  let contaP: Solto = null; R.conta = () => contaP || (contaP = prazo(nuvemPronta.then((n: Solto) => n?.nomeDaConta?.() ?? null), 5000).then(v => String(v || '').trim().slice(0, 24) || null, () => null));
  /* mesas em que a pessoa entrou como jogador: guardadas neste navegador e, com login, na conta do site (campo mesas).
     Tirar da lista deixa uma marca (x), para a cópia da conta não trazer a mesa de volta */
  const MINHAS = 'mesa.minhas';
  const juntaMinhas = (...ll: Solto[]) => { const m = new Map<Solto, Solto>(); for (const l of ll) for (const x of Array.isArray(l) ? l : []) if (x && typeof x.code === 'string' && /^[A-Z0-9]{8}$/.test(x.code) && +x.t > 0) { const o = m.get(x.code); if (!o || +x.t > o.t) m.set(x.code, x.x ? { code: x.code, t: +x.t, x: 1 } : { code: x.code, t: +x.t, camp: String(x.camp || '').slice(0, 60), mestre: String(x.mestre || '').slice(0, 40) }) } return [...m.values()].sort((p, q) => q.t - p.t).slice(0, 30) };
  R.minhas = () => juntaMinhas(ls.get(MINHAS)).filter(x => !x.x);
  let minhasT: Solto = 0;
  const poeMinhas = (l: Solto) => { ls.set(MINHAS, l); clearTimeout(minhasT); minhasT = setTimeout(minhasSobe, 1200) };
  async function minhasSobe() {
    const n: Solto = await nuvemPronta, u = n ? await n.usuario().catch(() => null) : null; if (!u) return;
    if (R.role === 'mestre') { if (u === dono && nuvemOk) { quando = Date.now(); subir() } return }
    try { const b = await prazo(n.carregar(u), 15000), o: Solto = b && typeof b === 'object' ? b : {}, l = juntaMinhas(o.mesas, ls.get(MINHAS)); ls.set(MINHAS, l); if (JSON.stringify(l) === JSON.stringify(juntaMinhas(o.mesas))) return; const img = await Promise.resolve(n.guardaImagens?.()).catch(() => false), v = o.docs && typeof o.docs === 'object' ? { ...o, mesas: l } : { mesas: l }; await n.salvar(u, img ? v : pacoteSemImg(v)) } catch (x) { console.warn('thifreVTT: não guardou suas mesas na conta do site.', x) }
  }
  R.lembrar = (o: Solto = {}) => { if (R.role !== 'jogador' || !R.code) return; const l = juntaMinhas(ls.get(MINHAS)), v = l.find(x => x.code === R.code && !x.x) || {}; poeMinhas(juntaMinhas(l, [{ code: R.code, t: Date.now(), camp: o.camp || v.camp || '', mestre: o.mestre || v.mestre || '' }])) };
  R.esquecer = (code: Solto) => poeMinhas(juntaMinhas(ls.get(MINHAS), [{ code, t: Date.now(), x: 1 }]));
  R.minhasDaConta = async () => { const n: Solto = await nuvemPronta, u = n ? await n.usuario().catch(() => null) : null; if (!u) return null; try { const b: Solto = await prazo(n.carregar(u), 8000), l = juntaMinhas(b?.mesas, ls.get(MINHAS)); ls.set(MINHAS, l); return l.filter(x => !x.x) } catch { return null } };
  /* grava alguns segundos depois da última mudança; numa partida agitada, no máximo 20 s depois da primeira */
  const subir = (ms = 3000) => { if (!nuvemOk) return; if (!desde) desde = Date.now(); clearTimeout(subirT); subirT = setTimeout(enviar, Math.max(0, Math.min(ms, desde + 20000 - Date.now()))) };
  async function pacote(t: Solto) {
    const docs: Solto = {}; for (const [c, m] of cols) for (const [id, d] of m) docs[c + '/' + id] = d.v; const arq: Solto = {}; let soma = 0;
    for (const id of new Set<Solto>(JSON.stringify(docs).match(/arq-[a-z0-9]{12}/g))) {
      if (!arqTexto.has(id)) { let b: Solto = null; try { b = await ask('arq', 'readonly', (s: Solto) => s.get(id)) } catch { } arqTexto.set(id, b && b.size <= ARQ_UM ? await b64(b) : null) }
      const u = arqTexto.get(id); if (u && soma + u.length <= ARQ_TUDO) { arq[id] = u; soma += u.length }
    }
    const mesas = juntaMinhas(ls.get(MINHAS)); return { versao: 1, t, docs, arq, ...(mesas.length ? { mesas } : {}) }
  }
  /* manda tudo de uma vez, uma gravação por vez */
  async function enviar() {
    clearTimeout(subirT); subirT = 0; if (enviando || !nuvemOk || quando <= nuvemT) return; enviando = true; desde = 0; const t = quando, u: Solto = dono; let erro = false;
    try { const img = await podeImg(); let p = await pacote(t); if (!img) p = pacoteSemImg(p); if (u === dono && nuvemOk) { await nuvem.salvar(u, p); if (u === dono) nuvemT = Math.max(nuvemT, t) } } catch (x) { erro = true; console.error('thifreVTT: não salvou na conta do site.', x) }
    enviando = false; if (nuvemOk && quando > nuvemT) subir(erro ? 30000 : 3000); return !erro
  }
  /* antes de sair da mesa de propósito: espera o navegador gravar e a conta receber o que falta (até 6 s) */
  async function guardar() {
    save(); await new Promise<Solto>((r: Solto) => { try { const t = idb.transaction('docs', 'readonly'); t.oncomplete = t.onabort = t.onerror = () => r() } catch { r() } });
    const ate = Date.now() + 6000; if (nuvemOk && quando > nuvemT) root.U?.toast?.('Guardando na sua conta do site.');
    while (nuvemOk && quando > nuvemT && Date.now() < ate) { if (await enviar() === false) break; if (quando > nuvemT) await new Promise<Solto>(r => setTimeout(r, 250)) }
  }
  /* compara com a cópia da conta e fica com a mais nova. vazio: esta conta ainda não tem nada neste navegador */
  async function juntar(vazio: Solto) {
    clearTimeout(rever); const u: Solto = dono; let n: Solto;
    try { n = await prazo(nuvem.carregar(u), 15000) } catch (x) { if (u === dono) { nuvemOk = false; tell(); rever = setTimeout(() => juntar(false), 30000) } console.warn('thifreVTT: sem contato com a conta do site.', x); return }
    if (u !== dono) return; if (Array.isArray(n?.mesas)) ls.set(MINHAS, juntaMinhas(ls.get(MINHAS), n.mesas)); const ok = n && typeof n === 'object' && n.docs && typeof n.docs === 'object'; nuvemT = ok ? +n.t || 0 : 0; nuvemOk = true; tell(); await podeImg(); if (u !== dono) return;
    if (ok && nuvemT > quando) await usar(comImg(n.docs), n.arq, nuvemT); else if (!ok && vazio) await semConta();
    if (quando > nuvemT) subir(0)
  }
  /* primeira vez desta conta neste navegador, e nada salvo nela: leva junto as campanhas feitas antes de entrar */
  async function semConta() { let db: Solto = null; try { db = await openIdb(BANCO); const docs = await readAll(db, 'docs'); if (Object.keys(docs).some(p => DOC.test(p))) await usar(docs, await readAll(db, 'arq'), Date.now()) } catch (x) { console.warn(x) } finally { db?.close() } }
  /* o admin escolheu outra conta no menu do site: a mesa passa a mostrar e guardar as campanhas dela */
  addEventListener('selectedUserChanged', async () => {
    if (R.role !== 'mestre' || !nuvem) return; const u = await nuvem.usuario().catch(() => dono); if (u === dono) return;
    clearTimeout(subirT); clearTimeout(rever); save(); nuvemOk = false; nuvemT = 0; desde = 0; dono = u; tell(); try { idb?.close() } catch { } idb = null; let docs: Solto = {};
    try { const db: Solto = await openIdb(banco(u)); if (u !== dono) return db.close(); idb = db; docs = await readAll(db, 'docs') } catch { }
    if (u !== dono) return; await usar(docs, null, docs[HORA]?.t || 0, false); if (u) await juntar(false)
  });

  /* ---------- ligação entre dois navegadores ---------- */
  const PART = 15000, MAX = 9e7;
  function wire(dc: Solto, got: Solto, bad: Solto) {
    const q: Solto = []; let buf: Solto = [], size = 0; dc.bufferedAmountLowThreshold = 131072;
    const pump = () => { try { while (q.length && dc.readyState === 'open' && dc.bufferedAmount < 524288) dc.send(q.shift()) } catch { bad() } }; dc.onbufferedamountlow = pump; dc.addEventListener('open', pump);
    dc.onmessage = (e: Solto) => { const s = e.data; if (typeof s !== 'string') return; const k = s[0]; size += s.length; if (size > MAX) return bad(); buf.push(s.slice(1)); if (k === 'J' || k === 'Z') { const t = buf.join(''); buf = []; size = 0; if (t.includes('"__proto__"')) return; let m; try { m = JSON.parse(t) } catch { return } try { got(m) } catch (x) { console.error(x) } } };
    return (m: Solto) => { const s = JSON.stringify(m); if (s.length <= PART) q.push('J' + s); else for (let i = 0; i < s.length;) { let j = Math.min(s.length, i + PART); const c = s.charCodeAt(j - 1); if (j < s.length && c >= 0xD800 && c <= 0xDBFF) j--; q.push((j < s.length ? 'B' : 'Z') + s.slice(i, j)); i = j } pump() }
  }
  /* pc com dois canais: jogadas e arquivos grandes, para um livro não travar a partida */
  function link(pc: Solto, on: Solto) {
    const L: Solto = { pc, send: null, file: null, seen: Date.now(), dead: false }; let lost: Solto = 0;
    L.close = () => { if (L.dead) return; L.dead = true; clearTimeout(lost); clearInterval(beat); try { pc.close() } catch { } on.close?.() };
    const add = (dc: Solto) => { if (dc.label === 'jogo') L.send = (wire(dc, (m: Solto) => { L.seen = Date.now(); on.msg(m) }, L.close) as Solto); else if (dc.label === 'arq') L.file = (wire(dc, (m: Solto) => { L.seen = Date.now(); on.msg(m) }, L.close) as Solto); dc.onclose = L.close; const go = () => { if (L.send && L.file && !L.up && chans.every((c: Solto) => c.readyState === 'open') && chans.length === 2) { L.up = true; on.open?.() } }; chans.push(dc); dc.addEventListener('open', go); go() }, chans: Solto = [];
    L.add = add; pc.ondatachannel = (e: Solto) => add(e.channel);
    pc.onconnectionstatechange = () => { const s = pc.connectionState; clearTimeout(lost); if (s === 'failed' || s === 'closed') L.close(); else if (s === 'disconnected') lost = setTimeout(L.close, 6000) };
    const beat = setInterval(() => { if (L.up && Date.now() - L.seen > 45000) L.close(); else if (L.up && on.beat) on.beat() }, 6000); return L
  }
  /* recado pelo servidor de encontro */
  function signal(id: Solto, token: Solto, on: Solto) {
    let ws: Solto, hb: Solto, tries = 0, off = false; const open = () => {
      if (off) return; try { ws = new WebSocket(SINAL + '&id=' + id + '&token=' + token + '&version=1.5.5') } catch { return again() }
      ws.onopen = () => { hb = setInterval(() => { if (ws.readyState === 1) ws.send('{"type":"HEARTBEAT"}') }, 5000); tries = 0; on.up?.() };
      ws.onmessage = (e: Solto) => { let m; try { m = JSON.parse(e.data) } catch { return } if (m.type === 'ID-TAKEN') on.taken?.(); else if (m.type === 'ERROR') on.down?.(); else if (m.type !== 'OPEN') on.msg(m) };
      ws.onclose = () => { clearInterval(hb); if (!off) { on.down?.(); again() } }
    }, again = () => setTimeout(open, Math.min(15000, 800 * 2 ** tries++) + Math.random() * 400);
    open(); return { send: (type: Solto, dst: Solto, payload: Solto) => { if (ws?.readyState === 1) ws.send(JSON.stringify({ type, dst, payload })) }, close: () => { off = true; clearInterval(hb); try { ws?.close() } catch { } } }
  }
  /* O servidor público confere cada recado e joga fora, sem avisar, o que não vier no formato da biblioteca oficial:
     todo recado leva type:'data' e connectionId; a oferta leva também label e serialization. */
  const fmt = (cid: Solto, p: Solto) => ({ ...p, type: 'data', connectionId: cid });
  const ice = (pc: Solto, sig: Solto, dst: Solto, cid: Solto) => { pc.onicecandidate = (e: Solto) => { if (e.candidate) sig.send('CANDIDATE', typeof dst === 'function' ? dst() : dst, fmt(cid, { candidate: e.candidate.toJSON() })) } };
  /* candidatos podem chegar antes da descrição da outra ponta */
  const candy = (pc: Solto) => { let l: Solto = []; const add = (c: Solto) => pc.addIceCandidate(c).catch(() => { }); return { add: (c: Solto) => { if (!c) return; l ? l.push(c) : add(c) }, go: () => { const q = l || []; l = null; q.forEach(add) } } };

  /* ---------- presença ---------- */
  const pres = new Map<Solto, Solto>(); let myPeer = '', room: Solto = [], hear: Solto = {};
  const roomTell = () => { const l = [...pres].map(([id, p]) => ({ peer: id, by: p.uid, presence: p.p, sameTab: id === myPeer, isMe: p.uid === R.uid })); room.forEach((f: Solto) => f({ peers: l, joined: [], left: [], updated: [] })); tell() };
  let roomT: Solto = 0; const roomSoon = () => { if (!roomT) roomT = setTimeout(() => { roomT = 0; roomTell() }, 40) };
  const patchPres = (id: Solto, p: Solto) => { const o = pres.get(id); if (o) { o.p = { ...o.p, ...p }; roomSoon() } };
  R.guests = () => [...pres].filter(([id]) => id !== myPeer).map(([, p]) => String(p.p?.n || 'Alguém').slice(0, 24));

  /* ---------- mestre ---------- */
  const peers = new Map<Solto, Solto>(), locks = new Map<Solto, Solto>(), early = new Map<Solto, Solto>(); let sig: Solto = null;
  const toAll = (m: Solto, not?: Solto) => { for (const [id, L] of peers) if (L.in && id !== not) L.send(m) };
  /* rolagens e recados privados só viajam para quem pode ver: quem escreveu, quem recebe e os mestres da campanha */
  const RG = /^(?:(campanhas\/[\w-]+)\/)?registro\/[\w-]+$/;
  const podeVer = (uid: Solto, p: Solto, v: Solto) => { if (!v || (!v.priv && !(Array.isArray(v.to) && v.to.length))) return true; const m = RG.exec(p); if (!m) return true; if (v.by === uid || (Array.isArray(v.to) && v.to.includes(uid))) return true; const c = value((m[1] ? m[1] + '/' : '') + 'mesa/campanha'); return !!c && (c.by === uid || (Array.isArray(c.gms) && c.gms.includes(uid))) };
  function write(op: Solto, p: Solto, d?: Solto) { if (op === 'upd' && !has(p)) return 'invalid_argument'; put(op, p, d); keep(p); const c = up(p), v = op === 'del' ? null : value(p); for (const L of peers.values()) if (L.in && L.cols.has(c) && podeVer(L.uid, p, v)) L.send({ t: 'op', op, p, d }); return '' }
  function acquire(p: Solto, holder: Solto, ttl: Solto) { const now = Date.now(), l = locks.get(p); if (l && l.exp > now && l.holder !== holder) return { acquired: false, expiresAt: new Date(l.exp).toISOString() }; const exp = now + Math.min(+ttl || 1000, 5000); locks.set(p, { holder, exp }); return { acquired: true, expiresAt: new Date(exp).toISOString() } }
  const b64 = async (b: Solto) => (await new Promise<Solto>((r, x) => { const f = new FileReader(); f.onload = () => r(f.result); f.onerror = () => x(f.error); f.readAsDataURL(b) }));
  const unb64 = (s: Solto) => { const i = s.indexOf(','), bin = atob(s.slice(i + 1)), a = new Uint8Array(bin.length); for (let j = 0; j < bin.length; j++)a[j] = bin.charCodeAt(j); return new Blob([a], { type: /^data:([^;,]*)/.exec(s)?.[1] || '' }) };
  const stash = async (blob: Solto) => { if (!idb) throw Error('Este navegador não deixou guardar o arquivo.'); if (blob.size > 33554432) throw Error('O arquivo passa de 32 MB.'); const id = 'arq-' + rid(12); await ask('arq', 'readwrite', (s: Solto) => s.put(blob, id)); return id };
  async function fromGuest(id: Solto, L: Solto, m: Solto) {
    if (m.t === 'oi') {
      if (m.ver !== VER) { L.send({ t: 'versao', ver: VER }); return } const uid = /^j-[a-z0-9]{8,20}$/.test(m.uid) ? m.uid : null, k = '_chaves/' + uid; if (!uid || (has(k) && value(k).k !== m.key)) { L.send({ t: 'troca' }); return } if (!has(k)) { put('set', k, { k: String(m.key).slice(0, 60) }); keep(k) }
      L.in = true; L.uid = uid; pres.set(id, { uid, p: { n: String(m.n || '').slice(0, 40) } }); L.send({ t: 'bem', you: id, all: [...pres].map(([i, p]) => [i, p.uid, p.p]) }); toAll({ t: 'veio', id, uid, p: pres.get(id).p }, id); roomTell(); return
    }
    if (!L.in) return; if (m.t === 'tchau') return L.close();
    switch (m.t) {
      case 'p': L.send({ t: 'q' }); break;
      case 'sub': case 'get': if (!okCol(m.c)) return; if (m.t === 'sub') L.cols.add(m.c); L.send({ t: 'col', c: m.c, n: m.n, l: [...(cols.get(m.c) || [])].filter(([i, d]) => podeVer(L.uid, m.c + '/' + i, d.v)).map(([i, d]) => [i, d.v]) }); break;
      case 'uns': L.cols.delete(m.c); break;
      case 'op': { if (!okDoc(m.p) || !['set', 'upd', 'del'].includes(m.op) || (m.op !== 'del' && (!m.d || typeof m.d !== 'object' || Array.isArray(m.d)))) return L.send({ t: 'no', n: m.n, code: 'permission_denied' }); const e = write(m.op, m.p, m.d); L.send(e ? { t: 'no', n: m.n, code: e } : { t: 'ok', n: m.n }); break }
      case 'lk': if (okDoc(m.p)) L.send({ t: 'ok', n: m.n, r: acquire(m.p, String(m.h), m.ttl) }); break;
      case 'pr': if (m.p && typeof m.p === 'object') { patchPres(id, m.p); toAll({ t: 'pr', id, p: m.p }, id) } break;
      case 'em': (hear[m.k] || []).forEach((f: Solto) => f({ data: m.d, sameTab: false })); toAll({ t: 'em', k: m.k, d: m.d }, id); break;
      case 'arq': { let b = null; try { if (/^arq-[a-z0-9]+$/.test(m.id)) b = await ask('arq', 'readonly', (s: Solto) => s.get(m.id)) } catch { } if (b) L.file({ t: 'ok', n: m.n, r: await b64(b) }); else L.send({ t: 'no', n: m.n, code: 'not_found' }); break }
      case 'sobe': try { L.send({ t: 'ok', n: m.n, r: await stash(unb64(m.d)) }) } catch (x) { L.send({ t: 'no', n: m.n, code: 'arquivo', msg: (x as Solto).message }) } break
    }
  }
  function serve() {
    sig?.close(); sig = signal(PRE + R.code.toLowerCase(), R.token, {
      up: () => { R.online = true; tell() }, down: () => { R.online = false; tell() }, taken: () => { R.taken = true; R.online = false; tell() }, msg: async (m: Solto) => {
        const id = m.src; if (m.type === 'CANDIDATE') { const q = peers.get(id); if (q) q.candy.add(m.payload?.candidate); else if (early.size < 60) { if (!early.has(id)) { early.set(id, []); setTimeout(() => early.delete(id), 15000) } early.get(id).push(m.payload?.candidate) } return } if (m.type !== 'OFFER' || !m.payload?.sdp || peers.size > 30) return;
        const cid = /^[\w-]{1,40}$/.test(m.payload.connectionId) ? m.payload.connectionId : 'dc_' + rid(10);
        peers.get(id)?.close(); const pc = new RTCPeerConnection(ICE), L: Solto = link(pc, { msg: (x: Solto) => fromGuest(id, L, x), close: () => { if (peers.get(id) === L) peers.delete(id); if (pres.delete(id)) { toAll({ t: 'foi', id }); roomTell() } } }); L.cols = new Set<Solto>(); L.candy = candy(pc); peers.set(id, L); for (const c of early.get(id) || []) L.candy.add(c); early.delete(id); ice(pc, sig, id, cid); setTimeout(() => { if (!L.up) L.close() }, 30000);
        try { await pc.setRemoteDescription(m.payload.sdp); L.candy.go(); await pc.setLocalDescription(await pc.createAnswer()); sig.send('ANSWER', id, fmt(cid, { sdp: pc.localDescription })) } catch { L.close() }
      }
    })
  }
  const hostDb = { doc: (p: Solto) => ({ id: leaf(p), path: p, get: async () => snap(leaf(p), cols.get(up(p))?.get(leaf(p))), set: async (d: Solto) => { write('set', p, JSON.parse(JSON.stringify(d))) }, update: async (d: Solto) => { const e = write('upd', p, JSON.parse(JSON.stringify(d))); if (e) throw { code: e, message: e } }, delete: async () => { write('del', p) }, acquire: async (o: Solto) => acquire(p, o.holder, o.ttlMs) }), all: async (c: Solto) => cols.get(c), listen: () => { }, quiet: () => { } };

  /* ---------- jogador ---------- */
  let H: Solto = null, seq = 0; const wait = new Map<Solto, Solto>(), ready = new Set<Solto>();
  const call = (m: Solto, file?: Solto) => new Promise<Solto>((r, x) => { const n = ++seq; wait.set(n, { m: { ...m, n }, r, x, file }); if (H?.in) (file ? H.file : H.send)({ ...m, n }) });
  const guestDb = {
    doc: (p: Solto) => ({ id: leaf(p), path: p, get: async () => { const c = up(p), l = ready.has(c) ? cols.get(c) : new Map<Solto, Solto>(((await call({ t: 'get', c })) as Solto).l.map(([i, v]: Solto) => [i, { v }])); return snap(leaf(p), l?.get(leaf(p))) }, set: (d: Solto) => call({ t: 'op', op: 'set', p, d }), update: (d: Solto) => call({ t: 'op', op: 'upd', p, d }), delete: () => call({ t: 'op', op: 'del', p }), acquire: (o: Solto) => call({ t: 'lk', p, h: o.holder, ttl: o.ttlMs }).then((x: Solto) => x.r) }),
    all: async (c: Solto) => ready.has(c) ? cols.get(c) : new Map<Solto, Solto>(((await call({ t: 'get', c })) as Solto).l.map(([i, v]: Solto) => [i, { v }])), listen: (c: Solto) => { if (H?.in) H.send({ t: 'sub', c }) }, quiet: (c: Solto) => { ready.delete(c); cols.delete(c); if (H?.in) H.send({ t: 'uns', c }) }
  };
  function fromHost(m: Solto) {
    switch (m.t) {
      case 'bem': myPeer = m.you; H.in = true; pres.clear(); for (const [i, uid, p] of m.all) pres.set(i, { uid, p }); if (mine) H.send({ t: 'pr', p: mine }); if (mine && pres.has(myPeer)) pres.get(myPeer).p = { ...pres.get(myPeer).p, ...mine }; for (const c of subs.keys()) H.send({ t: 'sub', c }); for (const w of wait.values()) (w.file ? H.file : H.send)(w.m); R.state = 'dentro'; tell(); roomTell(); break;
      case 'tchau': H?.close(); break;
      case 'troca': ls.set('mesa.rede.j', { uid: 'j-' + rid(12), key: rid(24) }); idGuest(); H.send(hello()); break;
      case 'versao': R.state = 'versao'; tell(); stopGuest(); break;
      case 'col': if (m.n) return finish(m, true); { const n = new Map<Solto, Solto>(); for (const [i, v] of m.l) n.set(i, { v }); cols.set(m.c, n); ready.add(m.c); mark(m.c) } break;
      case 'op': if (ready.has(up(m.p))) put(m.op, m.p, m.d); break;
      case 'ok': finish(m, true); break; case 'no': finish(m, false); break;
      case 'veio': pres.set(m.id, { uid: m.uid, p: m.p }); roomTell(); break; case 'foi': pres.delete(m.id); roomTell(); break;
      case 'pr': patchPres(m.id, m.p); break; case 'em': (hear[m.k] || []).forEach((f: Solto) => f({ data: m.d, sameTab: false })); break
    }
  }
  const finish = (m: Solto, ok: Solto) => { const w = wait.get(m.n); if (!w) return; wait.delete(m.n); ok ? w.r(m) : w.x({ code: m.code, message: m.msg || m.code }) };
  const idGuest = () => { let q = ls.get('mesa.rede.j'); if (!q?.uid) ls.set('mesa.rede.j', q = { uid: 'j-' + rid(12), key: rid(24) }); R.uid = q.uid; return q }, hello = () => { const q = idGuest(); return { t: 'oi', ver: VER, uid: q.uid, key: q.key, n: mine?.n || ls.get('mesa.nick')?.nick || '' } };
  let mine: Solto = null, stop: Solto = null; const stopGuest = () => { stop?.(); stop = null };
  function join(code: Solto) {
    R.code = code; idGuest(); let off = false, n = 0, cur: Solto = null, s2: Solto = null; stop = () => { off = true; s2?.close(); cur?.close() }; const host = PRE + code.toLowerCase();
    const once = () => new Promise<Solto>(res => {
      const pc = new RTCPeerConnection(ICE), c = candy(pc), t = setTimeout(() => end('lento'), 15000); let ended = false, sent = false, my: Solto = null; const cid = 'dc_' + rid(10);
      const end = (why: Solto) => { if (ended) return; ended = true; clearTimeout(t); my?.close(); if (s2 === my) s2 = null; const was = L.in; if (H === L) H = null; L.close(); res({ why, was }) };
      const L: Solto = cur = link(pc, { open: () => { clearTimeout(t); H = L; (L.send as Solto)(hello()); setTimeout(() => my?.close(), 4000) }, msg: fromHost, close: () => end('caiu'), beat: () => (L.send as Solto)({ t: 'p' }) });
      s2 = my = signal('mc-' + rid(16), rid(12), {
        up: async () => { if (sent) return; sent = true; ice(pc, my, host, cid); try { L.add(pc.createDataChannel('jogo')); L.add(pc.createDataChannel('arq')); await pc.setLocalDescription(await pc.createOffer()); my.send('OFFER', host, fmt(cid, { sdp: pc.localDescription, label: cid, reliable: false, serialization: 'binary' })) } catch { end('erro') } }, down: () => { if (!sent) end('rede') },
        msg: async (m: Solto) => { if (m.src && m.src !== host) return; if (m.type === 'ANSWER') { try { await pc.setRemoteDescription(m.payload.sdp); c.go() } catch { end('erro') } } else if (m.type === 'CANDIDATE') c.add(m.payload?.candidate); else if ((m.type === 'EXPIRE' || m.type === 'LEAVE') && !L.up) end('ausente') }
      })
    });
    (async () => { while (!off) { if (R.state !== 'dentro') R.state = n ? R.state : 'procurando'; tell(); const r: Solto = await once(); if (off) return; if (r.was) n = 0; pres.clear(); roomTell(); R.state = r.was ? 'caiu' : r.why === 'caiu' ? 'lento' : r.why; tell(); await sleep(r.was ? 700 : Math.min(8000, 1500 + n * 900)); n++ } })()
  }

  /* ---------- as funções que a mesa pede ---------- */
  const base = () => R.role === 'mestre' ? hostDb : guestDb;
  const query = (c: Solto, o?: Solto, l?: Solto) => ({
    where() { return this }, orderBy: (f: Solto, d: Solto) => query(c, [f, d], l), limit: (x: Solto) => query(c, o, x), get: async () => list(await base().all(c), o, l), doc: (id: Solto) => base().doc(c + '/' + id),
    onSnapshot(f: Solto) { let set = subs.get(c); const s = { f, o, l }; if (!set) subs.set(c, set = new Set<Solto>()); set.add(s); if (set.size === 1) base().listen(c); if (R.role === 'mestre' || ready.has(c)) queueMicrotask(() => { if (set.has(s)) f(list(cols.get(c), o, l)) }); return () => { set.delete(s); if (!set.size) { subs.delete(c); base().quiet(c) } } }
  });
  const caps: Solto = {
    db: async () => ({ doc: (p: Solto) => base().doc(p), collection: (c: Solto) => query(c) }),
    user: async () => ({ me: async () => ({ id: R.uid, isOwner: R.role === 'mestre', color: ['#9ec6e8', '#f2c65a', '#8fd18b', '#f0a267', '#c9b3e3', '#6ea8fe', '#7fd6cf'][[...R.uid].reduce((a, q) => a + q.charCodeAt(0), 0) % 7], name: '' }), can: async () => true, id: async () => R.uid }),
    room: async () => ({ presence: async (p: Solto) => { mine = { ...mine, ...p }; if (R.role === 'mestre') { patchPres(myPeer, p); toAll({ t: 'pr', id: myPeer, p }) } else { patchPres(myPeer, p); if (H?.in) H.send({ t: 'pr', p }) } }, emit: async (k: Solto, d: Solto) => { if (R.role === 'mestre') toAll({ t: 'em', k, d }); else if (H?.in) H.send({ t: 'em', k, d }) }, on: (k: Solto, f: Solto) => { (hear[k] = hear[k] || []).push(f) }, onPeers: (f: Solto) => { room.push(f); roomSoon() }, peers: () => [] }),
    /* figuras viajam dentro da própria ficha; livros em PDF e figuras de páginas ficam guardados à parte */
    assets: async () => ({ upload: async (b: Solto, o: Solto) => { if (!o?.ref && !o?.type) return { id: await b64(b) }; if (R.role === 'mestre') return { id: await stash(b) }; return { id: ((await call({ t: 'sobe', d: await b64(b) }, true)) as Solto).r } }, read: R.read }),
    downloads: async () => ({ save: async ({ filename, data }: Solto) => { const a = document.createElement('a'); a.href = URL.createObjectURL(data); a.download = filename; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000) } })
  };
  const files = new Map<Solto, Solto>();
  R.read = async (id: Solto) => { const b: Solto = R.role === 'mestre' ? await ask('arq', 'readonly', (s: Solto) => s.get(id)) : unb64(((await call({ t: 'arq', id })) as Solto).r); if (!b) throw Error('sumiu'); return b.arrayBuffer() };
  R.img = (id: Solto) => { if (!files.has(id)) files.set(id, (async () => URL.createObjectURL(new Blob([await R.read(id)])))().catch(() => { files.delete(id); return null })); return files.get(id) };
  root.claude = { use: async (n: Solto) => caps[n] ? caps[n]() : null, hot: { ready: (go: Solto) => door(go) } };

  /* ---------- porta de entrada ---------- */
  const h = (t: Solto, p: Solto, ...k: Solto[]) => { const e = document.createElement(t); for (const i in p || {}) if (p[i] != null && p[i] !== false) { if (i === 'class') e.className = p[i]; else if (i.startsWith('on')) e.addEventListener(i.slice(2), p[i]); else e.setAttribute(i, p[i] === true ? '' : p[i]) } e.append(...k.flat().filter(x => x != null && x !== false)); return e };
  const web = /^https?:$/.test(location.protocol), urlCode = () => { const c = clean(new URLSearchParams(location.search).get('sala')); return c.length === 8 ? c : '' };
  R.link = () => web ? location.origin + location.pathname + '?sala=' + R.code : '';
  const setUrl = (c: Solto) => { if (!web) return; try { history.replaceState(history.state, '', location.pathname + (c ? '?sala=' + c : '') + location.hash) } catch { } };
  const mineKey = () => { let q = ls.get('mesa.rede.m'); if (!q?.code) { q = { code: rnd(8), token: rid(16), uid: 'mestre-' + rid(10) }; ls.set('mesa.rede.m', q) } return q };
  const box = () => { let e: Solto = document.getElementById('porta'); if (!e) { e = h('div', { id: 'porta', class: 'vtt' }); document.body.append(e) } return e };
  const logo = () => h('img', { class: 'logo', src: root.logoUri(), alt: '' });
  const own = async () => { if (!navigator.locks?.request) return true; return new Promise<Solto>(r => { navigator.locks.request('thifrevtt-mestre', { ifAvailable: true }, l => { if (!l) { r(false); return } r(true); return new Promise<Solto>(() => { }) }).catch(() => r(true)) }) };
  /* volta para a porta (Sou o mestre / Vou jogar). O mestre guarda tudo antes e avisa quem está na mesa */
  let saindo = false;
  R.sair = async () => { if (saindo) return; saindo = true; if (R.role === 'mestre') { await guardar(); toAll({ t: 'tchau' }) } else stopGuest(); ss.set('mesa.papel', null); location.replace(web ? location.pathname : location.href.split('#')[0]) };
  R.inicio = () => { if (R.role === 'mestre' && peers.size) root.D.ask('Voltar à tela inicial?', 'Quem está na mesa fica esperando até você abrir de novo. Nada se perde.', 'Ir para a tela inicial', R.sair, 'Ficar na mesa'); else R.sair() };
  /* so: só o ícone, para a barra de cima da mesa (no celular ela esconde, e fica o caminho pela lista de campanhas ou pela janela da mesa) */
  R.voltar = (so: Solto) => { const t = R.role === 'mestre' ? 'Voltar à tela inicial' : 'Sair desta mesa e voltar à tela inicial'; return so ? root.btn('', R.inicio, { c: 'ic hide', i: 'porta', t }) : root.btn(h('span', { class: 'hm' }, 'Tela inicial'), R.inicio, { i: 'porta', t }) };
  async function host(go: Solto): Promise<Solto> {
    const q = mineKey(); if (!await own()) return door(go, 'aberta'); R.role = ('mestre' as Solto); R.code = q.code; R.token = q.token; R.uid = q.uid; ss.set('mesa.papel', 'mestre'); setUrl(q.code); myPeer = 'm-' + rid(8); pres.set(myPeer, { uid: q.uid, p: { n: ls.get('mesa.nick')?.nick || '' } }); (box() as Solto).hidden = true; await loadAll(); serve(); go({});
    addEventListener('beforeunload', e => { save(); if (peers.size && !saindo) { e.preventDefault(); e.returnValue = '' } }); addEventListener('pagehide', () => { save(); enviar(); toAll({ t: 'tchau' }) }); document.addEventListener('visibilitychange', () => { if (document.hidden) { save(); enviar() } })
  }
  function enter(go: Solto, code: Solto) {
    R.role = ('jogador' as Solto); ss.set('mesa.papel', code); setUrl(code); let inside = false; join(code);
    const T: Solto = { procurando: ['Procurando a mesa', 'Isso leva alguns segundos.'], ausente: ['O mestre ainda não abriu a mesa', 'Assim que ele abrir, você entra sozinho. Confira também se o código está certo.'], lento: ['A mesa foi encontrada, mas a ligação não fechou', 'Continuo tentando. Se demorar, troque de rede: Wi-Fi no lugar dos dados do celular, ou o contrário.'], rede: ['Sem internet', 'Continuo tentando.'], erro: ['A ligação falhou', 'Continuo tentando.'], versao: ['As versões são diferentes', 'O mestre está usando outra versão da mesa. Peça o arquivo mais novo para ele.'], caiu: ['A ligação com o mestre caiu', 'Tentando voltar.'] };
    const draw = () => {
      if (R.state === 'dentro') { (box() as Solto).hidden = true; if (!inside) { inside = true; R.lembrar(); go({}) } bar(''); return } const t = T[R.state] || T.procurando; if (inside) return bar(R.state === 'versao' ? t[0] + '. ' + t[1] : R.state === 'ausente' ? 'O mestre fechou a mesa. Quando ele voltar, você entra de novo sozinho.' : 'A ligação com o mestre caiu. Tentando voltar.');
      const e: Solto = box(); e.hidden = false; e.replaceChildren(h('div', { class: 'pin' }, logo(), h('h1', {}, t[0]), h('p', {}, t[1]), h('p', { class: 'cod' }, pretty(code)), h('button', { type: 'button', class: 'b', onclick: () => { ss.set('mesa.papel', null); location.replace(web ? location.pathname : location.href.split('#')[0]) } }, 'Usar outro código')))
    };
    addEventListener('pagehide', () => { if (H?.in) H.send({ t: 'tchau' }) }); R.on(draw); draw(); (document.getElementById('app') as Solto).inert = false
  }
  function bar(t: Solto) { let e: Solto = document.getElementById('queda'); if (!t) return e?.remove(); if (!e) { e = h('div', { id: 'queda', class: 'vtt', role: 'status' }); document.body.append(e) } e.textContent = t }
  function door(go: Solto, why?: Solto): Solto {
    const u = urlCode(), m = ls.get('mesa.rede.m'), last = ss.get('mesa.papel');
    if (!why) { if (last === 'mestre' || (u && m?.code === u && last !== u)) return host(go); if (u) return enter(go, u); if (typeof last === 'string' && last.length === 8) return enter(go, last) }
    if (!root.RTCPeerConnection) why = 'velho'; const inp = h('input', { id: 'codigo', autocomplete: 'off', autocapitalize: 'characters', spellcheck: 'false', maxlength: '12', placeholder: 'ABCD-2345', 'aria-label': 'Código da mesa' }), er = h('small', { role: 'alert' }), mb = h('div', { class: 'minhas' });
    const e: Solto = box(); e.hidden = false; e.replaceChildren(h('div', { class: 'pin' }, logo(), h('h1', {}, 'ThifreVTT'), h('p', {}, 'Mapa, fichas, dados e combate para jogar RPG com os amigos, direto no navegador.'),
      why === 'aberta' && h('p', { class: 'av' }, 'A sua mesa já está aberta em outra aba deste navegador.'), why === 'velho' && h('p', { class: 'av' }, 'Este navegador não consegue ligar uma mesa na outra. Use o Chrome, o Edge, o Firefox ou o Safari atualizado.'),
      h('div', { class: 'duas' }, h('section', {}, h('h2', {}, 'Sou o mestre'), h('p', {}, 'Suas campanhas ficam neste navegador. Se você entrar na sua conta do site, ficam também nela.'), h('button', { type: 'button', class: 'b dk', onclick: () => why === 'aberta' ? location.reload() : host(go) }, why === 'aberta' ? 'Tentar de novo' : 'Abrir minha mesa'), why === 'aberta' && h('button', { type: 'button', class: 'b', onclick: () => enter(go, mineKey().code) }, 'Entrar como jogador, para testar')),
        h('form', { onsubmit: (ev: Solto) => { ev.preventDefault(); const c = clean(inp.value); if (c.length !== 8) { er.textContent = 'O código tem 8 letras e números.'; inp.focus(); return } enter(go, c) } }, h('h2', {}, 'Vou jogar'), h('label', { for: 'codigo' }, 'Código que o mestre mandou'), inp, er, h('button', { type: 'submit', class: 'b dk' }, 'Entrar na mesa'), mb)))); drawMinhas(mb, go)
  }
  /* mesas em que a pessoa já entrou: um clique entra de novo */
  const faz = (t: Solto) => { const d = Math.floor((Date.now() - t) / 864e5); return d < 1 ? 'hoje' : d < 2 ? 'ontem' : 'há ' + d + ' dias' };
  function drawMinhas(box: Solto, go: Solto) {
    const pinta = (l: Solto) => box.replaceChildren(...(l.length ? [h('h3', {}, 'Mesas em que você já entrou'), h('ul', {}, ...l.slice(0, 8).map((x: Solto) => h('li', {}, h('button', { type: 'button', class: 'mm', title: 'Entrar de novo na mesa ' + pretty(x.code), onclick: () => enter(go, x.code) }, h('b', {}, x.camp || 'Mesa ' + pretty(x.code)), h('small', {}, [x.mestre && 'Mestre: ' + x.mestre, pretty(x.code), faz(x.t)].filter(Boolean).join(' · '))), h('button', { type: 'button', class: 'mx', title: 'Tirar da lista', 'aria-label': 'Tirar ' + (x.camp || pretty(x.code)) + ' da lista', onclick: () => { R.esquecer(x.code); pinta(R.minhas()) } }, '×'))))] : []));
    pinta(R.minhas()); R.minhasDaConta().then((l: Solto) => { if (l && box.isConnected) pinta(l) })
  }

  /* ---------- convite ---------- */
  const copy = async (t: Solto, ok: Solto) => { try { await navigator.clipboard.writeText(t) } catch { const a = h('textarea', { style: 'position:fixed;opacity:0' }); a.value = t; document.body.append(a); a.select(); try { document.execCommand('copy') } catch { } a.remove() } root.U.toast(ok) };
  R.invite = () => {
    const D = root.D, U = root.U, b = root.btn, gm = R.role === 'mestre'; const m = D.open({
      float: true, key: 'convite', title: gm ? 'Convidar para a mesa' : 'Esta mesa', w: 500, draft: null, body: () => [
        h('p', { class: 'cod' }, pretty(R.code)), h('div', { class: 'row' }, web && b('Copiar o link', () => copy(R.link(), 'Link copiado.'), { c: 'go', i: 'copiar' }), b('Copiar o código', () => copy(pretty(R.code), 'Código copiado.'), { i: 'copiar', c: web ? '' : 'go' })),
        h('p', {}, web ? 'Mande o link. Quem abrir entra direto, sem conta e sem instalar nada.' : 'Mande para cada amigo este mesmo arquivo (ThifreVTT.html) e o código. A pessoa abre o arquivo no navegador e escolhe “Vou jogar”.'),
        gm && h('p', { class: 'note' }, 'Deixe esta aba aberta durante o jogo. Se você fechar, os outros esperam até você voltar, e nada se perde.'),
        gm && h('small', {}, R.nuvem() === 'ok' ? R.imgNaConta() ? 'Suas campanhas ficam salvas na sua conta do site.' : 'Suas campanhas ficam salvas na sua conta do site, menos as imagens: elas ficam só neste navegador. Para levar tudo a outro computador, exporte a campanha.' : R.nuvem() === 'fora' ? 'Sem contato com a sua conta do site agora. As campanhas ficam neste navegador e sobem quando a ligação voltar.' : 'Entre na sua conta do site, no banner lá em cima, para guardar as campanhas nela.'),
        !web && gm && h('small', {}, 'Pelo celular o arquivo costuma não abrir direito. Para isso, coloque a mesa num site gratuito e mande só o link.'),
        gm && h('p', {}, R.taken ? 'Este código está em uso em outro lugar. Troque o código.' : !R.online ? 'Sem contato com a internet agora. Quem já está na mesa continua, mas ninguém novo entra.' : R.guests().length ? 'Na mesa agora: ' + R.guests().join(', ') + '.' : 'Ninguém entrou ainda.')],
      foot: () => gm ? [b('Trocar o código', () => D.ask('Trocar o código?', 'O código e o link antigos param de funcionar, e quem está na mesa precisa entrar com o novo.', 'Trocar', () => { const q = { ...mineKey(), code: rnd(8), token: rid(16) }; ls.set('mesa.rede.m', q); R.code = q.code; R.token = q.token; R.taken = false; setUrl(q.code); for (const L of [...peers.values()]) L.close(); serve(); m.refresh(); U.toast('Código novo pronto.') }), { i: 'girar' }), h('span', { class: 'sp' }), b('Voltar à tela inicial', () => { m.close(); R.inicio() }, { i: 'porta' })] : [b('Sair desta mesa', R.sair, { i: 'x' })]
    });
    if (!R.inv) { R.inv = true; R.on(() => { D.stack.find((q: Solto) => q.key === 'convite')?.refresh() }) } return m
  };
  R.button = () => root.btn(h('span', { class: 'hm' }, R.role === 'mestre' ? 'Convidar' : 'Mesa ' + pretty(R.code)), R.invite, { i: 'elenco', t: R.role === 'mestre' ? 'Convidar jogadores' : 'Código desta mesa' });
}

/* Estado compartilhado. Com o banco do artefato: tudo ao vivo para quem está na mesa.
   Sem ele: as mesmas campanhas guardadas só neste navegador.
   Cada campanha mora em campanhas/<id>/...; a primeira de todas ("principal") mora na raiz. */
function vttEstado(root: Solto) {
  'use strict';
  const E = root.E;
  /* campos-objeto vão embrulhados em lista para que uma gravação parcial os troque por inteiro */
  const enc = (o: Solto) => { const r: Solto = {}; for (const k in o) { const v = o[k]; if (v === undefined) continue; r[k] = v && typeof v === 'object' && !Array.isArray(v) ? [{ _o: v }] : v } return r };
  const dec = (o: Solto) => { const r: Solto = {}; for (const k in o) { const v = o[k]; if (v === null && k !== 'img' && k !== 'scene') continue; r[k] = Array.isArray(v) && v.length === 1 && v[0] && v[0]._o !== undefined ? v[0]._o : v } return r };
  const SECT: Solto = { vars: 'regras', effects: 'regras', traits: 'regras', kinds: 'regras', actions: 'habilidades', items: 'itens', combat: 'combate', metrics: 'regras', actKinds: 'regras', sheets: 'modelos', sounds: 'sons', playing: 'sons', clock: 'relogio', conteudo: 'conteudo', contCats: 'conteudo', contCfg: 'conteudo', contPacs: 'conteudo', criador: 'conteudo', encontros: 'encontros', tabelas: 'tabelas' };
  const sect = (k: Solto) => SECT[k] || 'campanha';
  const S: Solto = { mode: 'local', ready: false, empty: false, camp: null, scenes: {}, chars: {}, log: [], players: {}, notes: {}, books: {}, pages: {}, draws: {}, cid: null, index: {}, people: {}, idxReady: false, me: { id: 'local', nick: '', color: '#9ec6e8', owner: true }, readonly: false, canUpload: false, peers: [], status: '' };
  const subs: Solto = []; S.on = (f: Solto) => subs.push(f); let due = false, kinds = new Set<Solto>();
  const ping = (k: Solto) => { kinds.add(k); if (due) return; due = true; queueMicrotask(() => { due = false; const q = kinds; kinds = new Set<Solto>(); subs.forEach((f: Solto) => f(q)) }) }; S.ping = ping;
  const ls = { get(k: Solto) { try { return JSON.parse((localStorage.getItem(k) as Solto)) } catch { return null } }, set(k: Solto, v: Solto) { try { localStorage.setItem(k, JSON.stringify(v)); return true } catch { return false } } }; S.ls = ls;
  let db: Solto = null, room: Solto = null, user = null, assets: Solto = null, dl: Solto = null;

  /* ---------- gravação ---------- */
  const COL: Solto = { char: 'fichas', scene: 'cenas', log: 'registro', player: 'jogadores', note: 'diario', book: 'livros', page: 'paginas', draw: 'desenhos' }, MAP: Solto = { char: 'chars', scene: 'scenes', player: 'players', note: 'notes', book: 'books', page: 'pages', draw: 'draws' };
  const MAIN = S.MAIN = 'principal', base = (id: Solto) => id === MAIN ? '' : 'campanhas/' + id + '/', at = (rel: Solto) => base(S.cid) + rel;
  const Q = new Map<Solto, Solto>();
  const overlay = (path: Solto, o: Solto) => { const q = Q.get(path); if (!q) return o; for (const p of [q.fly, q.next]) if (p) { if (p.del) o = null; else if (p.set) o = { ...p.set }; else o = { ...(o || {}), ...p.patch } } return o };
  function push(path: Solto, op: Solto) {
    let q = Q.get(path); if (!q) Q.set(path, q = {}); const n = q.next;
    if (op.del || op.set || !n) q.next = op.patch ? { patch: { ...op.patch } } : op; else if (n.set) n.set = { ...n.set, ...op.patch }; else if (n.patch) n.patch = { ...n.patch, ...op.patch };
    if (!q.fly) flush(path, q)
  }
  /* no máximo 6 gravações ao mesmo tempo */
  let slots = 6; const wait: Solto = [];
  async function flush(path: Solto, q: Solto, tries = 0) {
    if (!q.fly) { if (!q.next) { Q.delete(path); return } q.fly = q.next; q.next = null }
    const ref = db.doc(path), f = q.fly; while (slots <= 0) await new Promise<Solto>(r => wait.push(r)); slots--; const free = () => { slots++; wait.shift()?.() }; let rel = false; const done = () => { if (!rel) { rel = true; free() } };
    try { if (f.del) await ref.delete(); else if (f.set) await ref.set(enc(f.set)); else await ref.update(enc(f.patch)); done(); q.fly = null; flush(path, q) }
    catch (e) {
      done();
      if ((e as Solto)?.code === 'invalid_argument' && f.patch && tries < 1) { const full = current(path); if (full) { q.fly = { set: { ...full, ...f.patch } }; return flush(path, q, tries + 1) } q.fly = null; q.next = null; Q.delete(path); return }
      if (((e as Solto)?.code === 'unavailable' || (e as Solto)?.code === 'resource_exhausted') && tries < 5) { await new Promise<Solto>(r => setTimeout(r, 400 * (tries + 1) + Math.random() * 600)); return flush(path, q, tries + 1) }
      q.fly = null; q.next = null; Q.delete(path);
      if ((e as Solto)?.code === 'invalid_argument') { S.readonly = true; S.status = 'Você está assistindo: peça ao dono da mesa para dar permissão de Editor.' } else S.status = (e as Solto)?.code === 'quota_exceeded' ? 'A mesa está cheia. Apague registros ou fichas antigas.' : 'Uma mudança não foi salva. Verifique a conexão.'; ping('status')
    }
  }
  /* cópia local de um documento, para recriá-lo se ele ainda não existir no banco */
  function current(path: Solto) {
    let m = /^campanhas\/([^/]+)$/.exec(path); if (m) return (S.index as Solto)[m[1]]; if (!S.cid) return null; const b = base(S.cid); if (b ? !path.startsWith(b) : path.startsWith('campanhas/')) return null; const [c, id] = path.slice(b.length).split('/'); if (c === 'mesa') { if (!S.camp) return null; const o: Solto = {}; for (const k in (S.camp as Solto)) if (sect(k) === id) o[k] = S.camp[k]; return o }
    const kind = Object.keys(COL).find(k => COL[k] === c); if (kind === 'log') return S.log.find((l: Solto) => l.id === id); return S[MAP[(kind as Solto)]]?.[id]
  }
  S.drain = async () => { for (let i = 0; i < 200 && Q.size; i++)await new Promise<Solto>(r => setTimeout(r, 60)) };
  let saveT: Solto = 0, bc: Solto = null;
  const lk = (id: Solto) => id === MAIN ? 'mesa.local.v1' : 'mesa.local.c.' + id;
  function saveNow() { clearTimeout(saveT); saveT = 0; if (S.mode !== 'local' || !S.camp || !S.cid) return; const ok = ls.set(lk(S.cid), { camp: S.camp, scenes: S.scenes, chars: S.chars, log: S.log.slice(-80).map((l: Solto) => ({ ...l, fx: undefined })), notes: S.notes, books: S.books, pages: S.pages, draws: S.draws }); if (!ok) { S.status = 'O navegador não deixou salvar. Use Exportar para guardar a campanha.'; ping('status') } else bc?.postMessage(S.cid) }
  function saveLocal() { if (S.mode !== 'local' || !S.camp) return; clearTimeout(saveT); saveT = setTimeout(saveNow, 350) }
  const write = (rel: Solto, op: Solto) => { if (!S.cid) return; if (S.mode === 'db') { if (!S.readonly) push(at(rel), op) } else saveLocal() };

  /* ---------- desfazer e refazer (Ctrl+Z / Ctrl+Y) ----------
     Guarda o que esta pessoa mudou em fichas, cenas, desenhos e regras: tudo que acontece no mesmo instante vira um passo só.
     doc0 e doc1 são o documento antes e depois; keys, os campos mexidos. S.calado(f) grava sem entrar no histórico (mudanças automáticas). */
  const HK: Solto = { char: 1, scene: 1, draw: 1, camp: 1, log: 1 }, FORA = new Set<Solto>(['playing', 'sounds', 'clock', 'gms', 'name', 'scene', 'by']), hist: Solto = S.hist = { volta: [], refaz: [], g: null, preso: 0, mudo: 0 };
  const docDe = (kind: Solto, id: Solto) => kind === 'camp' ? S.camp : S[MAP[kind]]?.[id] || null;
  const anota = (kind: Solto, id: Solto, keys: Solto, feito?: Solto) => { if (hist.mudo || !HK[kind] || !S.cid || S.readonly) return; if (!hist.g) { hist.g = (new Map<Solto, Solto>() as Solto); setTimeout(fecha, 0) } const k = kind + ':' + id; let q = (hist.g as Solto).get(k); if (!q) (hist.g as Solto).set(k, q = { kind, id, doc0: docDe(kind, id), doc1: null, keys: new Set<Solto>() }); for (const x of keys) if (kind !== 'camp' || !FORA.has(x)) q.keys.add(x); return q };
  /* registro de uma jogada: desfazer risca a linha, refazer tira o risco */
  const anotaLog = (id: Solto, de: Solto, para: Solto) => { const q = anota('log', id, []); if (q) { q.doc0 = q.doc0 && q.doc1 ? q.doc0 : de; q.doc1 = para } };
  function fecha() {
    if (hist.preso || !hist.g) return; const l: Solto = []; for (const q of (hist.g as Solto).values()) { if (q.kind !== 'log') { q.doc1 = docDe(q.kind, q.id); if (!q.doc0 && !q.doc1) continue; if (q.doc0 && q.doc1) { for (const k of [...q.keys]) if (JSON.stringify(q.doc0[k]) === JSON.stringify(q.doc1[k])) q.keys.delete(k); if (!q.keys.size) continue } } l.push(q) }
    hist.g = null; if (!l.some((q: Solto) => q.kind !== 'log')) return; hist.volta.push(l); if (hist.volta.length > 100) hist.volta.shift(); hist.refaz.length = 0
  }
  /* o que valia antes, quando a tela já mostrou a mudança antes de gravar (pincel, luz arrastada) */
  hist.antes = (sid: Solto, p: Solto) => { const q = anota('scene', sid, Object.keys(p)); if (q && q.doc0) q.doc0 = { ...q.doc0, ...p } };
  hist.limpa = () => { hist.volta.length = hist.refaz.length = 0; hist.g = null; hist.preso = 0 };
  hist.prende = () => { hist.preso++ }; hist.solta = () => { hist.preso = Math.max(0, hist.preso - 1); if (!hist.preso) fecha() };
  S.junta = async (f: Solto) => { hist.prende(); try { return await f() } finally { hist.solta() } };
  S.calado = (f: Solto) => { hist.mudo++; try { return f() } finally { hist.mudo-- } };
  const anda = (de: Solto, para: Solto, lado: Solto) => {
    fecha(); const g = de.pop(); if (!g) return false; S.calado(() => {
      for (const q of g) {
        const a = lado ? q.doc1 : q.doc0, b = lado ? q.doc0 : q.doc1; if (q.kind === 'log') { if (S.log.some((l: Solto) => l.id === q.id)) S.patchLog(q.id, a); continue }
        if (!a) S.del(q.kind, q.id); else if (!b) S.put(q.kind, a); else { const p: Solto = {}; for (const k of q.keys) p[k] = a[k] === undefined ? null : a[k]; q.kind === 'camp' ? S.setCamp(p) : S.patch(q.kind, q.id, p) }
      }
    }); para.push(g); return true
  };
  hist.desfaz = () => !S.readonly && anda(hist.volta, hist.refaz, 0); hist.refazer = () => !S.readonly && anda(hist.refaz, hist.volta, 1);

  S.put = (kind: Solto, o: Solto) => { const m = MAP[kind]; anota(kind, o.id, Object.keys({ ...S[m][o.id], ...o })); S[m] = { ...S[m], [o.id]: o }; write(COL[kind] + '/' + o.id, { set: o }); ping(kind) };
  S.patch = (kind: Solto, id: Solto, p: Solto) => { const m = MAP[kind], o = S[m][id]; if (!o) return; anota(kind, id, Object.keys(p)); const n = { ...o, ...p }; for (const k in p) if (p[k] === null && k !== 'img' && k !== 'scene') delete n[k]; S[m] = { ...S[m], [id]: n }; write(COL[kind] + '/' + id, { patch: p }); ping(kind) };
  S.del = (kind: Solto, id: Solto) => { anota(kind, id, []); const m = MAP[kind], c = { ...S[m] }; delete c[id]; S[m] = c; write(COL[kind] + '/' + id, { del: true }); ping(kind) };
  S.setCamp = (p: Solto) => { if (Object.keys(p).some(k => !FORA.has(k))) anota('camp', '', Object.keys(p)); S.camp = { ...(S.camp as Solto), ...p }; const by: Solto = {}; for (const k in p) (by[sect(k)] = by[sect(k)] || {})[k] = p[k]; for (const s in by) write('mesa/' + s, { patch: by[s] }); const m: Solto = {}; if (p.name !== undefined) m.name = p.name; if (p.gms) m.gms = p.gms; if (Object.keys(m).length && S.index[(S.cid as Solto)]) S.metaPatch(S.cid, m); ping('camp') };
  S.addLog = (e: Solto) => { e = { id: Date.now().toString(36) + E.rid().slice(0, 4), t: Date.now(), by: S.me.id, nick: S.me.nick, ...e }; S.log = ([...S.log, e].slice(-200) as Solto); write('registro/' + e.id, { set: e }); ping('log'); return e };
  S.patchLog = (id: Solto, p: Solto) => { S.log = (S.log.map((l: Solto) => l.id === id ? { ...l, ...p } : l) as Solto); write('registro/' + id, { patch: p }); ping('log') };
  S.clearLog = () => { const l = S.log; S.log = []; for (const e of l) write('registro/' + (e as Solto).id, { del: true }); if (S.mode === 'local') saveLocal(); ping('log') };
  S.world = () => ({ camp: S.camp, scenes: S.scenes, chars: S.chars });

  /* aplica o resultado do motor e registra */
  S.commit = (p: Solto, o: Solto = {}) => {
    if (!p || p.err) return null; const nm: Solto = {}; const see = (i: Solto) => { if (i && !nm[i]) nm[i] = (S.chars as Solto)[i]?.name || p.make.find((c: Solto) => c.id === i)?.name }; p.lines.forEach((l: Solto) => see(l.t)); p.fx.forEach((l: Solto) => { see(l.t); see(l.s) });
    for (const id in p.chars) S.patch('char', id, p.chars[id]); for (const c of p.make) S.put('char', c); for (const id of p.del) S.del('char', id); for (const id in p.scenes) S.patch('scene', id, p.scenes[id]); if (p.combat) S.setCamp({ combat: p.combat });
    if (o.silent) return null; const e = S.addLog({ k: o.k || 'act', head: p.head || {}, lines: p.lines, fx: p.fx, undo: p.undo, nm, priv: o.priv || false, ...(o.to?.length ? { to: o.to } : {}) }); if (p.undo) anotaLog(e.id, { undone: true, undo: null }, { undone: false, undo: p.undo }); return e
  };
  S.undo = (e: Solto) => { const u = e.undo; if (!u || e.undone) return; for (const id of u.del || []) if ((S.chars as Solto)[id]) S.del('char', id); for (const c of u.make || []) S.put('char', c); for (const id in u.chars || {}) S.patch('char', id, u.chars[id]); for (const id in u.scenes || {}) S.patch('scene', id, u.scenes[id]); if (u.combat) S.setCamp({ combat: u.combat }); S.patchLog(e.id, { undone: true, undo: null }); anotaLog(e.id, { undone: false, undo: u }, { undone: true, undo: null }) };

  /* ---------- várias campanhas ---------- */
  const obj = (l: Solto) => Array.isArray(l) ? Object.fromEntries(l.map(x => [x.id, x])) : l || {}, vals = (o: Solto) => Object.values<Solto>(o || {});
  S.dump = () => ({ mesa: 1, camp: S.camp, scenes: vals(S.scenes), chars: vals(S.chars), notes: vals(S.notes), books: vals(S.books), pages: vals(S.pages), draws: vals(S.draws) });
  /* mestre: quem criou a campanha, quem ele nomeou e, na primeira campanha, o dono da página */
  S.masterOf = (m: Solto, id = S.me.id) => S.mode === 'local' || (m?.by ? m.by === id : id === S.me.id && S.me.owner) || !!m?.gms?.includes(id);
  S.isGM = () => S.masterOf({ by: (S.camp as Solto)?.by, gms: (S.camp as Solto)?.gms });
  S.visible = (m: Solto) => S.me.owner || S.masterOf(m) || !m.vis || m.vis === 'todos' || (m.vis === 'lista' && (m.list || []).includes(S.me.id));
  const metaWrite = (id: Solto, op: Solto) => { if (S.mode === 'db') { if (!S.readonly) push('campanhas/' + id, op) } else ls.set('mesa.local.idx', S.index) };
  S.metaPut = (m: Solto) => { S.index = { ...S.index, [m.id]: m }; metaWrite(m.id, { set: m }); ping('index') };
  S.metaPatch = (id: Solto, p: Solto) => { const o = (S.index as Solto)[id]; if (!o) return; if (o.ghost) { const { ghost, ...n } = o; return S.metaPut({ ...n, ...p }) } S.index = { ...S.index, [id]: { ...o, ...p } }; metaWrite(id, { patch: p }); ping('index') };
  /* muda nome, capa ou quem vê; o nome também vai para dentro da campanha */
  S.editMeta = (id: Solto, p: Solto) => { S.metaPatch(id, p); if (p.name === undefined || p.name === (S.camp as Solto)?.name && id === S.cid) return; if (id === S.cid) S.setCamp({ name: p.name }); else if (S.mode === 'db') push(base(id) + 'mesa/campanha', { patch: { name: p.name } }); else { const d = ls.get(lk(id)); if (d) { d.camp.name = p.name; ls.set(lk(id), d) } } };
  S.setGm = async (id: Solto, on: Solto) => { let g = (S.index as Solto)[id]?.gms || []; g = on ? [...new Set<Solto>([...g, S.me.id])] : g.filter((q: Solto) => q !== S.me.id); if (id === S.cid) S.setCamp({ gms: g }); else { push(base(id) + 'mesa/campanha', { patch: { gms: g } }); S.metaPatch(id, { gms: g }) } };
  const COLS = ['cenas', 'fichas', 'diario', 'livros', 'paginas', 'desenhos'];
  /* lê uma campanha inteira sem abrir */
  S.fetch = async (id: Solto) => {
    if (id === S.cid && S.ready) return E.clone(S.dump()); if (S.mode === 'local') { const d = ls.get(lk(id)); return d && { mesa: 1, camp: d.camp, scenes: vals(d.scenes), chars: vals(d.chars), notes: vals(d.notes), books: vals(d.books), pages: vals(d.pages), draws: vals(d.draws) } }
    const b = base(id), [m, ...r] = await Promise.all(['mesa', ...COLS].map(c => db.collection(b + c).limit(1000).get())), camp = root.BASE_RULES(); for (const d of m.docs) if (d.id !== 'trava') Object.assign(camp, dec(d.data())); const [scenes, chars, notes, books, pages, draws] = r.map(s => s.docs.map((d: Solto) => ({ ...dec(d.data()), id: d.id }))); return E.clone({ mesa: 1, camp, scenes, chars, notes, books, pages, draws })
  };
  /* exportar leva junto figuras e PDFs; importar guarda cada um no lugar certo */
  const kindOf = (b: Solto) => { const s = String.fromCharCode(...b.slice(0, 4)); return s === '%PDF' ? 'application/pdf' : s === 'RIFF' ? 'image/webp' : s === 'GIF8' ? 'image/gif' : b[0] === 0xFF ? 'image/jpeg' : 'image/png' };
  const asData = async (id: Solto) => { if (!id || /^data:/.test(id)) return id; try { const b = new Uint8Array(await S.getFile(id)); let s = ''; for (let i = 0; i < b.length; i += 32768)s += String.fromCharCode(...b.subarray(i, i + 32768)); return 'data:' + kindOf(b) + ';base64,' + btoa(s) } catch { S.missed++; return null } };
  const asBlob = (u: Solto) => { const i = u.indexOf(','), s = atob(u.slice(i + 1)), a = new Uint8Array(s.length); for (let j = 0; j < s.length; j++)a[j] = s.charCodeAt(j); return new Blob([a], { type: /^data:([^;,]*)/.exec(u)?.[1] || '' }) };
  const swapImgs = async (t: Solto, re: Solto, f: Solto) => { let o = '', i = 0; for (const m of String(t || '').matchAll(re)) { const n = await f(m[2]); o += t.slice(i, m.index) + (n ? '![' + m[1] + '](' + n + ')' : ''); i = m.index + m[0].length } return o + String(t || '').slice(i) };
  /* tudo que guarda figura no campo img: cenas, fichas (com os estágios) e páginas do diário */
  const comFig = (d: Solto) => [...d.scenes || [], ...(d.chars || []).flatMap((c: Solto) => [c, ...c.fases || [], ...(c.fase0 ? [c.fase0] : [])]), ...d.notes || []];
  S.missed = 0; S.pack = async () => { S.missed = 0; const d = E.clone(S.dump()); for (const x of comFig(d)) if (x.img) x.img = await asData(x.img); for (const s of d.scenes) if (s.camadas) { for (const c of s.camadas) c.img = await asData(c.img); s.camadas = s.camadas.filter((c: Solto) => c.img) } for (const p of d.pages) if (/!\[[^\]]*\]\([\w-]{8,}\)/.test(p.text || '')) p.text = await swapImgs(p.text, /!\[([^\]]*)\]\(([\w-]{8,})\)/g, asData); for (const b of d.books) if (b.pdf) b.pdf = await asData(b.pdf); d.books = d.books.filter((b: Solto) => b.pdf !== null); return d };
  const unpack = async (d: Solto) => {
    d = E.clone(d); const put = async (u: Solto, ref: Solto) => { if (!assets) return u.length < 2e5 ? u : null; try { return (await assets.upload(asBlob(u), ...(root.REDE ? [{ ref }] : []))).id } catch { return null } };
    if (S.mode === 'db') { for (const x of comFig(d)) if (/^data:image\//.test(x.img || '')) x.img = await put(x.img, (d.notes || []).includes(x)); for (const s of d.scenes || []) if (Array.isArray(s.camadas)) { for (const c of s.camadas) if (/^data:image\//.test(c.img || '')) c.img = await put(c.img, true); s.camadas = s.camadas.filter((c: Solto) => c.img) } for (const p of d.pages || []) if ((p.text || '').includes('](data:image/')) p.text = await swapImgs(p.text, /!\[([^\]]*)\]\((data:image\/[^)\s]+)\)/g, (u: Solto) => put(u, true)) }
    const lost: Solto = []; for (const b of d.books || []) if (/^data:application\/pdf/.test(b.pdf || '')) try { b.pdf = await S.putFile(asBlob(b.pdf), 'application/pdf') } catch { lost.push(b.id) } d.books = (d.books || []).filter((b: Solto) => !lost.includes(b.id)); return d
  };
  S.create = async (meta: Solto, d: Solto) => {
    d = await unpack(d); const id = 'c' + E.rid(), b = base(id), camp = { ...root.BASE_RULES(), ...d.camp, name: meta.name, by: S.mode === 'db' ? S.me.id : 'local', gms: [], combat: { on: false, order: [], i: 0, round: 0, n: 0 } }; delete camp.owner;
    if (S.mode === 'db') { const by: Solto = {}; for (const k in camp) (by[sect(k)] = by[sect(k)] || {})[k] = camp[k]; for (const s in by) push(b + 'mesa/' + s, { set: by[s] }); for (const [c, l] of [['cenas', d.scenes], ['fichas', d.chars], ['diario', d.notes], ['livros', d.books], ['paginas', d.pages], ['desenhos', d.draws]]) for (const x of l || []) push(b + c + '/' + x.id, { set: x }); await S.drain() }
    else if (!ls.set(lk(id), { camp, scenes: obj(d.scenes), chars: obj(d.chars), log: [], notes: obj(d.notes), books: obj(d.books), pages: obj(d.pages), draws: obj(d.draws) })) throw Error('O navegador não tem mais espaço para outra campanha.');
    S.metaPut({ id, t: Date.now(), by: camp.by, gms: [], vis: 'todos', list: [], desc: '', ...meta }); await S.drain(); return id
  };
  S.drop = async (id: Solto) => {
    if (S.cid === id) S.close(); if (S.mode === 'local') try { localStorage.removeItem(lk(id)) } catch { }
    else { const b = base(id); await S.drain(); for (const c of ['mesa', ...COLS, 'jogadores', 'registro']) for (let k = 0; k < 12; k++) { const s = await db.collection(b + c).limit(500).get(); if (!s.docs.length) break; for (const d of s.docs) push(b + c + '/' + d.id, { del: true }); await S.drain() } }
    const n: Solto = { ...S.index }; delete n[id]; S.index = n; if (S.mode === 'db') push('campanhas/' + id, { del: true }); else ls.set('mesa.local.idx', n); ping('index')
  };
  /* arquivos grandes (PDF): armazenamento do artefato ou banco do navegador no modo local */
  const idb = () => new Promise<Solto>((r, x) => { const q = indexedDB.open('mesa', 1); q.onupgradeneeded = () => q.result.createObjectStore('arquivos'); q.onsuccess = () => r(q.result); q.onerror = () => x(q.error) });
  const tx1 = async (m: Solto, f: Solto) => { const d: Solto = await idb(); return new Promise<Solto>((r, x) => { const q = f(d.transaction('arquivos', m).objectStore('arquivos')); q.onsuccess = () => r(q.result); q.onerror = () => x(q.error) }) };
  S.putFile = async (file: Solto, type: Solto) => { if (file.size > 32 * 1048576) throw Error('O arquivo passa de 32 MB. Divida o livro em partes.'); if (S.mode === 'db') { if (!assets) throw Error('Só o dono e os Editores podem enviar arquivos.'); return (await assets.upload(file, { type })).id } const id = 'idb-' + E.rid(); await tx1('readwrite', (s: Solto) => s.put(file, id)); return id };
  S.getFile = async (id: Solto) => { if (String(id).startsWith('idb-')) { const f: Solto = await tx1('readonly', (s: Solto) => s.get(id)); if (!f) throw Error('sumiu'); return f.arrayBuffer() } if (root.REDE) return assets.read(id); const r = await fetch('/_blob/' + encodeURIComponent(id)); if (!r.ok) throw Error('HTTP ' + r.status); return r.arrayBuffer() };

  /* ---------- presença, sinais, trava ---------- */
  S.pres = (p: Solto) => { room?.presence(p).catch(() => { }) };
  S.signal = (d: Solto) => { if (room) room.emit('sinal', { ...d, cid: S.cid }).catch(() => { }) }; S.onSignal = null;
  S.others = () => S.peers.filter((p: Solto) => !p.sameTab && p.presence?.cid === S.cid);
  /* quem está dentro de uma campanha agora */
  S.inside = (id: Solto) => S.peers.filter((p: Solto) => !p.sameTab && p.presence?.cid === id);
  let lastLock = 0;
  S.lock = async () => {
    if (S.mode !== 'db' || !S.others().length || Date.now() - lastLock < 700) return; const ref = db.doc(at('mesa/trava')), holder = S.me.id + tab;
    for (let i = 0; i < 4; i++) { try { const r = await Promise.race([ref.acquire({ holder, ttlMs: 1100 }), new Promise<Solto>(f => setTimeout(() => f({ acquired: true }), 1500))]); if (r.acquired) { lastLock = Date.now(); return } await new Promise<Solto>(f => setTimeout(f, Math.min(1200, Math.max(120, (new Date(r.expiresAt) as Solto) - Date.now() || 300)))) } catch { return } }
  };
  const tab = E.rid().slice(0, 4);
  /* imagens: arquivo no armazenamento do artefato ou miniatura embutida no modo local */
  /* falta-: imagem que ficou no navegador de onde foi enviada (a conta não guarda imagens) */
  S.imgUrl = (v: Solto) => !v || /^falta-/.test(v) ? null : /^(data:image\/|blob:)/.test(v) ? v : '/_blob/' + encodeURIComponent(v);
  S.upload = async (file: Solto, max = 512, ref: Solto) => {
    const bmp = await createImageBitmap(file), k = Math.min(1, max / Math.max(bmp.width, bmp.height)), cv = document.createElement('canvas'); cv.width = Math.round(bmp.width * k); cv.height = Math.round(bmp.height * k); (cv.getContext('2d') as Solto).drawImage(bmp, 0, 0, cv.width, cv.height);
    if (S.mode === 'db') { if (!assets) throw Error('Só o dono e os Editores podem enviar imagens.'); const blob = await new Promise<Solto>(r => cv.toBlob(r, 'image/webp', .86)); const a = root.REDE ? await assets.upload(blob, { ref }) : await assets.upload(blob); return a.id }
    return cv.toDataURL('image/webp', .8)
  };
  /* tira uma imagem de dentro da ficha ou cena e guarda à parte, para não viajar de novo a cada mudança */
  S.imgSolta = async (v: Solto) => { if (S.mode !== 'db' || !assets || !root.REDE || !/^data:image\//.test(v || '')) return v; try { return (await assets.upload(asBlob(v), { ref: true })).id } catch { return v } };
  S.download = async (name: Solto, text: Solto) => { if (dl) return dl.save({ filename: name, data: new Blob([text], { type: 'application/json' }) }); throw Error('sem download') };
  /* nome na mesa: o da conta do site, até a pessoa escolher outro à mão. conta:true marca o nome que veio da conta;
     sem v, é um nome de antes desta regra e também dá lugar ao da conta */
  const segue = (z: Solto) => !z?.nick || !!z.conta || !z.v;
  S.nickConta = () => segue(ls.get('mesa.nick'));
  S.nomeConta = (n: Solto) => { if (!n || !S.nickConta()) return false; S.me = { ...S.me, nick: n }; ls.set('mesa.nick', { nick: n, color: S.me.color, v: 2, conta: true }); return true };
  S.setNick = (nick: Solto, color: Solto, conta: Solto) => { const z = ls.get('mesa.nick'); if (conta == null) conta = !!z && z.nick === nick && (!!z.conta || !z.v); S.me = { ...S.me, nick, color: color || S.me.color }; ls.set('mesa.nick', { nick, color: S.me.color, v: 2, ...(conta ? { conta: true } : {}) }); const o = { id: S.me.id, nick, color: S.me.color, seen: Date.now() }; if (S.mode === 'db') { if (S.cid) S.put('player', o); S.people = { ...S.people, [o.id]: o }; if (!S.readonly) push('pessoas/' + o.id, { set: { id: o.id, nick, color: S.me.color } }) } else S.players = { [o.id]: o }; S.pres({ n: nick, c: S.me.color }); ping('player') };

  /* ---------- início ---------- */
  const later = (p: Solto, ms: Solto, v: Solto) => Promise.race([p, new Promise<Solto>(r => setTimeout(() => r(v), ms))]);
  const PARTS = ['camp', 'scene', 'char', 'log', 'note', 'book', 'page', 'draw', 'player', 'status'];
  const fill = (d: Solto) => { S.camp = { ...root.BASE_RULES(), ...d.camp }; S.scenes = d.scenes || {}; S.chars = d.chars || {}; S.log = d.log || []; S.notes = d.notes || {}; S.books = d.books || {}; S.pages = d.pages || {}; S.draws = d.draws || {} };
  function startLocal(msg: Solto) {
    S.mode = 'local'; S.me.owner = true; S.me.id = 'local'; S.me.nick = S.me.nick || 'Mestre'; S.canUpload = true; S.status = msg || ''; S.index = ls.get('mesa.local.idx') || {};
    if (!Object.keys(S.index).length) { let d = ls.get(lk(MAIN)); if (!d?.camp) { const x = root.DEMO(); d = { camp: x.camp, scenes: obj(x.scenes), chars: obj(x.chars), books: obj(x.books), pages: obj(x.pages) }; ls.set(lk(MAIN), d) } S.index = { [MAIN]: { id: MAIN, name: d.camp.name, desc: '', art: 'lobisomem', color: '#6ea8fe', t: 1, gms: [] } }; ls.set('mesa.local.idx', S.index) }
    try { bc = new BroadcastChannel('mesa.local'); bc.onmessage = (e: Solto) => { S.index = ls.get('mesa.local.idx') || S.index; ping('index'); if (e.data !== S.cid) return; const n = ls.get(lk(S.cid)); if (n?.camp) { fill(n); PARTS.forEach(ping) } } } catch { }
    S.idxReady = true;['index', 'status'].forEach(ping)
  }
  const cache = new WeakMap<Solto, Solto>(), decode = (d: Solto) => { let v = cache.get(d); if (!v) { v = { ...dec(d.data()), id: d.id }; cache.set(d, v) } return v };
  const lost = (e: Solto) => { S.status = e?.code === 'revoked' ? 'O acesso a esta mesa mudou. Recarregue a página para entrar de novo.' : 'A conexão com a mesa caiu. Recarregue a página para voltar.'; ping('status') };
  /* lista de campanhas e de pessoas, sempre ligada */
  function startDb() {
    S.mode = 'db'; let docs: Solto = null, main: Solto, ppl = false; const SLOW = 'A mesa compartilhada está demorando para responder. Continuo tentando.', slow = setTimeout(() => { if (!S.idxReady) { S.status = SLOW; ping('status') } }, 10000);
    const mix = () => {
      if (!docs) return; const m: Solto = {}; for (const d of docs) { const v = overlay('campanhas/' + d.id, decode(d)); if (v) m[d.id] = { ...v, id: d.id } }
      if (main && !m[MAIN] && !Q.get('campanhas/' + MAIN)) m[MAIN] = { id: MAIN, name: main.name || 'Campanha', desc: '', art: 'lobisomem', color: '#6ea8fe', t: 1, gms: main.gms || [], ghost: true }; S.index = m; ping('index')
    };
    let gotIdx = false, gotMain = false; const ok = () => { if (!S.idxReady && gotIdx && gotMain) { S.idxReady = true; clearTimeout(slow); if (S.status === SLOW) S.status = ''; ping('index') } };
    db.collection('campanhas').onSnapshot((s: Solto) => { docs = s.docs; mix(); if (!s.metadata.fromCache) { gotIdx = true; ok() } }, lost);
    db.collection('mesa').onSnapshot((s: Solto) => { const d = s.docs.find((x: Solto) => x.id === 'campanha'), n = d ? decode(d) : null, ch = n?.name !== main?.name || String(n?.gms) !== String(main?.gms) || !n !== !main; main = n; if (ch) mix(); if (!s.metadata.fromCache) { gotMain = true; ok() } }, lost);
    db.collection('pessoas').onSnapshot((s: Solto) => { S.people = Object.fromEntries(s.docs.map((d: Solto) => [d.id, decode(d)])); ping('index') }, () => { })
  }
  let offs: Solto = [], turn = 0;
  /* fecha a campanha aberta e volta para a lista */
  S.close = () => { saveT && saveNow(); turn++; offs.forEach((u: Solto) => u()); offs = []; S.cid = null; S.ready = false; S.camp = null; S.scenes = {}; S.chars = {}; S.log = []; S.players = {}; S.notes = {}; S.books = {}; S.pages = {}; S.draws = {}; S.pres({ cid: null, x: null, y: null, s: null, d: null }) };
  S.open = (id: Solto) => {
    if (S.cid === id) return; S.close(); S.cid = id; ls.set('mesa.ultima', id); S.pres({ cid: id }); const my = turn;
    if (S.mode === 'local') { const d = ls.get(lk(id)); if (!d?.camp) { S.cid = null; S.status = 'Esta campanha não está neste navegador.'; ping('status'); ping('gone'); return } fill(d); S.players = { [S.me.id]: { id: S.me.id, nick: S.me.nick, color: S.me.color } }; S.ready = true; ping('ready'); PARTS.forEach(ping); return }
    const got = new Set<Solto>(), need = ['mesa', 'cenas', 'fichas', 'jogadores'], b = base(id), live = (f: Solto) => (s: Solto) => { if (my === turn) f(s) };
    const done = (k: Solto, snap: Solto) => { if (!snap.metadata.fromCache) got.add(k); if (!S.ready && need.every(n => got.has(n))) { if (!S.camp) { ping('gone'); return } S.ready = true; ping('ready') } else if (S.ready && !S.camp) ping('gone') };
    offs.push(db.collection(b + 'mesa').onSnapshot(live((s: Solto) => {
      const c: Solto = {}; let any = false; for (const d of s.docs) { if (d.id === 'trava') continue; const v = overlay(b + 'mesa/' + d.id, dec(d.data())); if (v) { any = true; Object.assign(c, v) } }
      /* parte da campanha que ainda está a caminho do banco: sem isto, ela sumiria daqui antes de ser gravada */
      if (any) for (const p of Q.keys()) if (p.startsWith(b + 'mesa/') && p !== b + 'mesa/trava' && !s.docs.some((d: Solto) => b + 'mesa/' + d.id === p)) Object.assign(c, overlay(p, null) || {});
      if (any) { for (const k of Object.keys(c)) if (S.camp && JSON.stringify(S.camp[k]) === JSON.stringify(c[k])) c[k] = S.camp[k]; S.camp = { ...root.BASE_RULES(), ...c } } else if (!s.metadata.fromCache) S.camp = null; done('mesa', s); ping('camp')
    }), lost));
    const col = (name: Solto, kind: Solto) => offs.push(db.collection(b + name).onSnapshot(live((s: Solto) => { const m: Solto = {}; for (const d of s.docs) { const v = overlay(b + name + '/' + d.id, decode(d)); if (v) m[d.id] = v } S[MAP[kind]] = m; done(name, s); ping(kind) }), lost));
    col('cenas', 'scene'); col('fichas', 'char'); col('jogadores', 'player'); col('diario', 'note'); col('livros', 'book'); col('paginas', 'page'); col('desenhos', 'draw');
    offs.push(db.collection(b + 'registro').orderBy('t', 'desc').limit(150).onSnapshot(live((s: Solto) => { S.log = s.docs.map((d: Solto) => overlay(b + 'registro/' + d.id, decode(d))).filter(Boolean).sort((a: Solto, b: Solto) => a.t - b.t); ping('log') }), lost))
  };
  S.prune = async () => { if (S.mode !== 'db' || S.readonly || !S.cid) return; const b = base(S.cid); try { const s = await db.collection(b + 'registro').orderBy('t', 'desc').limit(1000).get(); for (const d of s.docs.slice(300, 400)) await db.doc(b + 'registro/' + d.id).delete() } catch { } };
  S.goLocal = () => startLocal('As campanhas abertas assim ficam só neste navegador.');
  S.init = async () => {
    const n = ls.get('mesa.nick'); if (n) { S.me.nick = n.nick; S.me.color = n.color }
    if (!root.claude?.use) return startLocal('');
    const tooSlow = setTimeout(() => { if (!S.idxReady) { S.status = 'Ainda conectando à mesa compartilhada.'; S.slow = true; ping('status') } }, 12000);
    const dbp = root.claude.use('db').catch(() => null); user = await later(root.claude.use('user').catch(() => null), 20000, null);
    db = await dbp; clearTimeout(tooSlow); S.slow = false; if (S.idxReady) return; if (!db) return startLocal('Sem acesso à mesa compartilhada. As campanhas ficam só neste navegador.');
    let id = null, own = false, can = null, col = null; if (user) { const me = await user.me(); id = me.id; own = me.isOwner; col = me.color; can = await user.can('data.write') }
    if (!id) { id = ls.get('mesa.id') || 'v' + E.rid(); ls.set('mesa.id', id) } S.me = { ...S.me, id, owner: own, color: n?.color || col || S.me.color }; if (can === false) { S.readonly = true; S.status = 'Você está assistindo: peça ao dono da mesa para dar permissão de Editor.' }
    startDb();
    root.claude.use('assets').then((a: Solto) => { assets = a; S.canUpload = !!a; ping('status') }).catch(() => { });
    root.claude.use('downloads').then((a: Solto) => { dl = a }).catch(() => { });
    root.claude.use('room').then((r: Solto) => { room = r; if (!r) return; r.presence({ n: S.me.nick, c: S.me.color, cid: S.cid }); r.onPeers((c: Solto) => { S.peers = c.peers; ping('peers') }, () => { S.peers = []; ping('peers') }); r.on('sinal', (m: Solto) => { if (!m.sameTab && m.data?.cid === S.cid) S.onSignal?.(m) }, () => { }) }).catch(() => { })
  };
  S.hasDownload = () => !!dl;
  root.S = S;
}

/* Tabuleiro: desenho em canvas, luz dinâmica, entrada (mouse, toque, teclado) e animações. */
function vttMapa(root: Solto) {
  'use strict';
  const { S, E, G } = root, M: Solto = {}, INK = '#0b1120';
  const U: Solto = root.U = { gm: true, view: null, sel: null, tool: 'cursor', aim: null, opt: { tile: 'p', brush: 1, rect: false, kind: 'pedra', door: 'porta', light: { bright: 3, dim: 7, color: '#ffcf87', flick: true }, lightId: null, des: { k: 'livre', c: '', w: .1, f: false, x: '', gm: false } } };
  let cv: Solto, cx: Solto, W = 0, H = 0, dpr = 1, dirty = true, raf = 0, ver = 0;
  const cam = M.cam = { x: 0, y: 0, z: 42 };
  const calm = matchMedia('(prefers-reduced-motion:reduce)');
  const scene = M.scene = () => S.scenes[U.sceneId || S.camp?.scene] || S.scenes[S.camp?.scene] || Object.values<Solto>(S.scenes)[0];
  const onScene = () => { const s = scene(); return s ? Object.values<Solto>(S.chars).filter((c: Solto) => c.scene === s.id && !c.tpl) : [] };
  M.onScene = onScene;
  M.touch = () => { ver++; kick() };
  const kick = M.kick = () => { dirty = true; if (!raf) raf = requestAnimationFrame(frame) };
  const sx = (x: Solto) => (x - cam.x) * cam.z, sy = (y: Solto) => (y - cam.y) * cam.z, wx = (px: Solto) => px / cam.z + cam.x, wy = (py: Solto) => py / cam.z + cam.y;
  M.toScreen = (x: Solto, y: Solto) => [sx(x), sy(y)]; M.tela = () => ({ x0: wx(0), y0: wy(0), x1: wx(W), y1: wy(H) }); M.cur = () => cur;
  M.fit = () => {
    const s = scene(); if (!s || !W) return; let x0 = s.w, y0 = s.h, x1 = 0, y1 = 0; const own = U.gm && !U.view ? [] : M.viewers() || [];
    const mg = W < 520 ? 3.5 : 6; if (own.length) for (const c of own) { x0 = Math.min(x0, c.x - mg); y0 = Math.min(y0, c.y - mg + 1); x1 = Math.max(x1, c.x + mg + 1); y1 = Math.max(y1, c.y + mg) }
    else for (let y = 0; y < s.h; y++)for (let x = 0; x < s.w; x++)if ((s.tiles?.[y]?.[x] || '.') !== ' ') { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x + 1); y1 = Math.max(y1, y + 1) }
    if (x1 <= x0) { x0 = 0; y0 = 0; x1 = s.w; y1 = s.h } const pt = U.pad?.t || 0, pb = U.pad?.b || 0, vh = Math.max(120, H - pt - pb);
    cam.z = E.clamp(Math.min(W / (x1 - x0 + 1), vh / (y1 - y0 + 1)), 14, 90); cam.x = (x0 + x1) / 2 - W / 2 / cam.z; cam.y = (y0 + y1) / 2 - (pt + vh / 2) / cam.z; kick()
  };
  M.center = (id: Solto) => { const c = S.chars[id]; if (!c) return; const p = G.center(c); cam.x = p.x - W / 2 / cam.z; cam.y = p.y - H / 2 / cam.z; kick() };
  M.zoom = (k: Solto, px = W / 2, py = H / 2) => { const x = wx(px), y = wy(py); cam.z = E.clamp(cam.z * k, 10, 140); cam.x = x - px / cam.z; cam.y = y - py / cam.z; kick() };

  /* ---------- piso gravado ---------- */
  const TILES = M.TILES = { p: ['Pedra', '#6d665e', '#625b54', '#3b3630'], t: ['Terra', '#9b7752', '#8f6d4a', '#5c452e'], m: ['Madeira', '#99683f', '#8b5c37', '#4d3220'], g: ['Grama', '#6e9a5b', '#658f53', '#3d5c36'], c: ['Calçada', '#b5a68c', '#a99a80', '#6b604d'], a: ['Água', '#397b9c', '#33708f', '#a9d4e2'], s: ['Areia', '#d6ba82', '#ccaf76', '#98804f'], n: ['Neve', '#dbe3e6', '#cfd9dd', '#93a5ad'], l: ['Lava', '#c4401b', '#b43816', '#ffc04d'], '.': ['Imagem ou piso liso', '#7c756d', '#7c756d', '#5d574f'], ' ': ['Vazio', '#000', '#000', '#000'] };
  const rnd = (x: Solto, y: Solto, n: Solto) => { let h = (x * 374761393 + y * 668265263 + n * 1442695) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296 };
  /* pisos criados pelo mestre: tipos em camp.kinds com "own", a letra em "tile" e o desenho copiado de um piso pronto em "look" */
  const tom = (c: Solto, k: Solto) => { const n = parseInt((/^#[0-9a-f]{6}$/i.test(c || '') ? c : '#7c756d').slice(1), 16), q = (v: Solto) => Math.round(k <= 1 ? v * k : v + (255 - v) * (k - 1)); return '#' + [n >> 16, n >> 8 & 255, n & 255].map(v => q(v).toString(16).padStart(2, '0')).join('') };
  const pisoArte = M.pisoArte = (k: Solto) => [k.name, tom(k.color, 1), tom(k.color, .93), tom(k.color, 'al'.includes(k.look) ? 1.55 : .58), k.look || '.'];
  let pisosC: Solto = null; const pisos = M.pisos = () => { const ks = S.camp?.kinds; if (pisosC?.ks !== ks || !pisosC) { const own = (ks || []).filter((k: Solto) => k.own && k.tile), m: Solto = { ...TILES }; for (const k of own) m[k.tile] = pisoArte(k); pisosC = { ks, m, sig: own.map((k: Solto) => [k.tile, k.color, k.look].join()).join('|') } } return pisosC.m };
  const tileArt = M.tileArt = function (g: Solto, ch: Solto, x: Solto, y: Solto, T: Solto, plain: Solto, even: Solto, arte?: Solto) {
    const P = arte || pisos()[ch], t = P || TILES.p; if (ch === '.' && plain && !arte) return; ch = P ? t[4] || ch : 'p'; const X = x * T, Y = y * T, r = (n: Solto) => rnd(x, y, n); g.fillStyle = even || (x + y) % 2 ? t[1] : t[2]; g.fillRect(X, Y, T + .5, T + .5); if (ch === '.') return;
    g.strokeStyle = t[3]; g.lineCap = 'round'; const ln = (a: Solto, b: Solto, c: Solto, d: Solto, w = 1.4) => { g.lineWidth = w * T / 48; g.beginPath(); g.moveTo(X + a * T, Y + b * T); g.lineTo(X + c * T, Y + d * T); g.stroke() }, cu = (a: Solto, b: Solto, c: Solto, d: Solto, e: Solto, f: Solto, w = 1.4) => { g.lineWidth = w * T / 48; g.beginPath(); g.moveTo(X + a * T, Y + b * T); g.quadraticCurveTo(X + c * T, Y + d * T, X + e * T, Y + f * T); g.stroke() };
    if (ch === 'p') { g.globalAlpha = .75; const a = .3 + r(1) * .4; ln(0, 0, 1, 0, 1.6); ln(a, 0, a + (r(2) - .5) * .1, 1, 1.4); if (r(3) > .4) ln(r(4) < .5 ? 0 : a, .5 + (r(5) - .5) * .2, r(4) < .5 ? a : 1, .5, 1.3); g.globalAlpha = .45; for (let i = 0; i < 3; i++) { const u = r(6 + i) * .8 + .05, v = r(9 + i) * .8 + .1; ln(u, v, u + .12, v + .02, 1.1) } }
    else if (ch === 'm') { g.globalAlpha = .8; for (let i = 0; i < 3; i++)ln(0, i / 3, 1, i / 3, 1.5); const a = r(1); ln(a, Math.floor(r(2) * 3) / 3, a, Math.floor(r(2) * 3) / 3 + 1 / 3, 1.6); g.globalAlpha = .45; for (let i = 0; i < 3; i++) { const v = (i + .35 + r(3 + i) * .3) / 3, u = r(6 + i) * .5; ln(u, v, u + .35, v, 1) } }
    else if (ch === 'g') { g.globalAlpha = .7; for (let i = 0; i < 3; i++) { const u = .1 + r(1 + i) * .75, v = .25 + r(4 + i) * .65; ln(u, v, u - .05, v - .13); ln(u + .03, v, u + .04, v - .17); ln(u + .06, v, u + .13, v - .11) } }
    else if (ch === 't') { g.globalAlpha = .55; for (let i = 0; i < 5; i++) { const u = r(1 + i) * .85, v = r(7 + i) * .95; ln(u, v, u + .05 + r(12 + i) * .1, v + (r(17 + i) - .5) * .05, 1.5) } }
    else if (ch === 'c') { g.globalAlpha = .7; const o = y % 2 ? .25 : 0; for (let j = 0; j < 2; j++)for (let i = 0; i < 3; i++) { const u = (i * .5 + (j % 2) * .25 + o) - .25; g.lineWidth = 1.4 * T / 48; g.beginPath(); g.roundRect(X + Math.max(0, u + .03) * T, Y + (j * .5 + .04) * T, Math.min(.44, 1 - Math.max(0, u + .03)) * T, .42 * T, .12 * T); g.stroke() } }
    else if (ch === 'a') { g.globalAlpha = .5; for (let i = 0; i < 3; i++) { const v = .18 + i * .32 + (r(i) - .5) * .1, u = r(4 + i) * .35; cu(u, v, u + .15, v - .1, u + .3, v); cu(u + .3, v, u + .45, v + .1, u + .6, v) } }
    else if (ch === 's') { g.globalAlpha = .45; cu(0, .3 + r(1) * .1, .5, .15, 1, .3); cu(0, .7, .5, .6 + r(2) * .1, 1, .72); for (let i = 0; i < 4; i++) { const u = r(3 + i), v = r(8 + i); ln(u * .95, v * .95, u * .95 + .01, v * .95, 1.8) } }
    else if (ch === 'n') { g.globalAlpha = .5; cu(.1, .6 + r(1) * .2, .5, .5, .9, .7); if (r(2) > .5) ln(.3, .25, .5, .22) }
    else if (ch === 'l') { g.globalAlpha = .9; cu(0, .2 + r(1) * .6, .5, r(2), 1, .2 + r(3) * .6, 2.6); if (r(4) > .5) cu(.4, 0, .5, .4, .3 + r(5) * .5, 1, 2) }
    g.globalAlpha = 1
  };
  let floor: Solto = null, floorKey: Solto = null; const imgs = new Map<Solto, Solto>();
  const image = M.image = (src: Solto) => { if (!src) return null; let i = imgs.get(src); if (!i) { i = new Image(); i.onload = () => { i.ok = true; floorKey = null; kick() }; i.src = src; imgs.set(src, i) } return i.ok ? i : null };
  /* camadas de imagem da cena, de baixo para cima: {id, name, img, on, op (0 a 1), pos:'baixo'|'cima', x, y, w, h em casas}. Sem w, ocupa o mapa todo.
     Cenas de antes só têm s.img: vale como a primeira camada, até alguém mexer nas camadas */
  const camadas = M.camadas = (s: Solto) => Array.isArray(s?.camadas) ? s.camadas : s?.img ? [{ id: 'fundo', name: 'Imagem de fundo', img: s.img }] : [];
  const camBox = M.camBox = (s: Solto, l: Solto) => +l.w > 0 && +l.h > 0 ? { x: +l.x || 0, y: +l.y || 0, w: +l.w, h: +l.h } : { x: 0, y: 0, w: s.w, h: s.h };
  /* a figura pronta para desenhar, ou null. As guardadas à parte (arq-) chegam depois */
  const figs = new Map<Solto, Solto>();
  const figura = M.figura = (v: Solto) => { if (!/^arq-/.test(v || '') || !root.REDE) return image(S.imgUrl(v)); let f = figs.get(v); if (!f) { figs.set(v, f = {}); root.REDE.img(v).then((u: Solto) => { if (u) f.u = u; else { f.falta = true; floorKey = null; if (U.tool === 'camada') U.onTool?.(); if (root.REDE.role !== 'mestre') setTimeout(() => { if (figs.get(v) === f) figs.delete(v); kick() }, 15000) } kick() }) } return f.u ? image(f.u) : null };
  const figFalta = M.figFalta = (v: Solto) => !v || /^falta-/.test(v) || !!figs.get(v)?.falta;
  /* transparência da cena: s.pisoT e s.blocoT vão de 0 (ou ausente) a 1. Com a ferramenta de pintar na mão, o mestre sempre vê um pouco do que pinta */
  const opac = (s: Solto, k: Solto, ...tl: Solto[]) => Math.max(1 - E.clamp(+s[k] || 0, 0, 1), U.gm && !U.view && tl.includes(U.tool) ? .3 : 0);
  function buildFloor(s: Solto) {
    const T = s.w * s.h * 2304 > 9e6 ? 32 : 48, cams = camadas(s).filter((l: Solto) => l.on !== false && l.pos !== 'cima' && !figFalta(l.img)), prontas = cams.map((l: Solto) => [l, figura(l.img)]).filter((q: Solto) => q[1]), tem = cams.length > 0, bg = prontas.length > 0, cs = prontas.map(([l]: Solto) => [l.img.length > 60 ? l.img.length + l.img.slice(-40) : l.img, l.op ?? 1, ...Object.values<Solto>(camBox(s, l))].join()).join('|') + tem, op = bg ? opac(s, 'pisoT', 'piso') : 1; pisos(); if (floorKey && floorKey.k === pisosC.sig && floorKey.o === op && floorKey.t === s.tiles && floorKey.g === s.grid && floorKey.i === cs) return;
    floor = document.createElement('canvas'); floor.width = s.w * T; floor.height = s.h * T; const g: Solto = floor.getContext('2d'); for (const [l, im] of prontas) { const b = camBox(s, l); g.globalAlpha = E.clamp(l.op ?? 1, 0, 1); g.drawImage(im, b.x * T, b.y * T, b.w * T, b.h * T) } g.globalAlpha = 1;
    /* piso transparente: pinta tudo numa folha à parte e põe por cima da imagem de uma vez, para as emendas não aparecerem */
    let q: Solto = g, fl = null; if (op < 1) { fl = document.createElement('canvas'); fl.width = floor.width; fl.height = floor.height; q = fl.getContext('2d') }
    if (op > 0) for (let y = 0; y < s.h; y++)for (let x = 0; x < s.w; x++) { const ch = s.tiles?.[y]?.[x] || '.'; if (ch !== ' ') tileArt(q, ch, x, y, T, tem, s.grid === false); else if (fl) { q.fillStyle = '#070b14'; q.fillRect(x * T, y * T, T, T) } else if (bg) g.clearRect(x * T, y * T, T, T) }
    if (fl && op > 0) { g.globalAlpha = op; g.drawImage(fl, 0, 0); g.globalAlpha = 1 }
    if (s.grid !== false) { g.strokeStyle = 'rgba(23,18,15,.42)'; g.lineWidth = 1; g.beginPath(); for (let y = 0; y < s.h; y++)for (let x = 0; x < s.w; x++)if ((s.tiles?.[y]?.[x] || '.') !== ' ') g.rect(x * T + .5, y * T + .5, T, T); g.stroke() }
    floorKey = { k: pisosC.sig, o: op, t: s.tiles, g: s.grid, i: cs }
  }

  /* ---------- visão ---------- */
  M.viewers = () => {
    if (U.gm && !U.view) return null; const ids = U.view ? (U.view as Solto).ids : Object.values<Solto>(S.chars).filter((c: Solto) => c.controllers?.includes(S.me.id) && !c.tpl).map((c: Solto) => c.id), s = scene();
    let l = onScene().filter((c: Solto) => ids.includes(c.id)); if (S.camp.settings?.shared !== false && l.length) { const t = new Set<Solto>(l.map((c: Solto) => c.team)); l = onScene().filter((c: Solto) => ids.includes(c.id) || (t.has(c.team) && !c.hidden && c.kind !== 'objeto')) } return s ? l.filter((c: Solto) => !c.down || ids.includes(c.id)) : []
  };
  let vis: Solto = { ver: -1 }, polyC = new Map<Solto, Solto>(), polySeg: Solto = null;
  const poly = (x: Solto, y: Solto, R: Solto, sg: Solto, s: Solto) => { if (polySeg !== sg) { polySeg = sg; polyC.clear() } const k = x.toFixed(2) + '_' + y.toFixed(2) + '_' + R.toFixed(1); let p = polyC.get(k); if (!p) { if (polyC.size > 300) polyC.clear(); p = G.visPoly(x, y, R, sg, s.w, s.h); polyC.set(k, p) } return p };
  const expl = new Map<Solto, Solto>(), VK = (s: Solto) => 'mesa.vista.' + (S.cid && S.cid !== S.MAIN ? S.cid + '.' : '') + s.id;
  function explored(s: Solto) { let e = expl.get(s.id); if (!e || e.length !== s.w * s.h) { e = new Uint8Array(s.w * s.h); const o = S.ls.get(VK(s)); if (o?.n === e.length) for (const i of o.c) e[i] = 1; expl.set(s.id, e) } return e }
  let exT: Solto = 0; const saveEx = (s: Solto, e: Solto) => { clearTimeout(exT); const key = VK(s); exT = setTimeout(() => { const c: Solto = []; e.forEach((v: Solto, i: Solto) => v && c.push(i)); S.ls.set(key, { n: e.length, c }) }, 1500) };
  M.forget = () => { const s = scene(); if (!s) return; expl.set(s.id, new Uint8Array(s.w * s.h)); S.ls.set(VK(s), { n: 0, c: [] }); M.touch() };
  function vision(s: Solto) {
    if (vis.ver === ver && vis.s === s) return vis; const sg = G.sightSegs(s, S.camp.kinds), chars = onScene();
    const lights = G.lights(s, S.camp.kinds, chars.filter((c: Solto) => !c.hidden || (U.gm && !U.view))).map((l: Solto) => ({ ...l, R: Math.max(l.bright, l.dim) })).filter((l: Solto) => l.R > 0); for (const l of lights) l.poly = poly(l.x, l.y, l.R + .5, sg, s);
    const vw = M.viewers(); vis = { ver, s, lights, vw: null, see: null };
    if (vw) {
      const amb = +s.ambient || 0; vis.vw = vw.map((c: Solto) => { const p = G.center(c), R = Math.max(1, E.stat(S.world(), c, 'vision')); return { c, x: p.x, y: p.y, R, dark: +c.dark || 0, poly: poly(p.x, p.y, R + (c.size || 1) / 2, sg, s) } });
      const lit = (x: Solto, y: Solto, v: Solto) => amb > .12 || Math.hypot(x - v.x, y - v.y) <= Math.max(1.6, v.dark + .5) || lights.some((l: Solto) => Math.hypot(l.x - x, l.y - y) <= l.R && G.inPoly(l.poly, x, y));
      const at = (x: Solto, y: Solto) => vis.vw.some((v: Solto) => Math.hypot(x - v.x, y - v.y) <= v.R + 1 && G.inPoly(v.poly, x, y) && lit(x, y, v)); vis.at = at; vis.see = new Set<Solto>(); const w = S.world();
      for (const c of chars) {
        const mine = vw.includes(c); if (mine) { vis.see.add((c as Solto).id); continue } if ((c as Solto).hidden) continue; if (E.flag(w, c, 'invisible') && vw.every((v: Solto) => E.rel(w, v, c) !== 'ally' && !E.within(w, v, c, 1))) continue;
        const z = (c as Solto).size || 1, h = .28; if ([[z / 2, z / 2], [h, h], [z - h, h], [h, z - h], [z - h, z - h]].some(q => at((c as Solto).x + q[0], (c as Solto).y + q[1]))) vis.see.add((c as Solto).id)
      }
      for (const i of vis.see) M.met.add(i); const e = explored(s); let ch = false; for (let y = 0; y < s.h; y++)for (let x = 0; x < s.w; x++) { const i = y * s.w + x; if (!e[i] && at(x + .5, y + .5)) { e[i] = 1; ch = true } } if (ch) saveEx(s, e)
    }
    return vis
  }
  M.met = new Set<Solto>();
  M.sees = (id: Solto) => { const s = scene(); if (!s) return false; const c = S.chars[id]; if (!c) return true; if (c.scene !== s.id) return false; const v: Solto = vision(s); return !v.see || v.see.has(id) };

  /* ---------- desenho ---------- */
  const mask = document.createElement('canvas'), los = document.createElement('canvas'), blF = document.createElement('canvas');
  const pathOf = (g: Solto, p: Solto) => { g.beginPath(); for (let i = 0; i < p.length; i += 2)i ? g.lineTo(p[i], p[i + 1]) : g.moveTo(p[0], p[1]); g.closePath() };
  const rgba = (h: Solto, a: Solto) => { h = root.corTema(h); const n = parseInt((/^#[0-9a-f]{6}$/i.test(h || '') ? h : '#ffffff').slice(1), 16); return `rgba(${n >> 16},${n >> 8 & 255},${n & 255},${a})` }; M.rgba = rgba;
  const pos = new Map<Solto, Solto>(), hpShow = new Map<Solto, Solto>(), hold = new Map<Solto, Solto>(), anims: Solto = []; M.hold = hold;
  const teamColor = M.teamColor = (c: Solto) => c.color || E.byId(S.camp.teams, c.team)?.color || '#c9d6ea';
  function block(g: Solto, b: Solto, k: Solto, t: Solto) {
    const x = b.x, y = b.y, look = k.look || (k.solid ? 'pedra' : 'aura'); g.save(); g.translate(x, y); g.lineJoin = 'round'; g.lineCap = 'round';
    if (look === 'pedra') { g.fillStyle = INK; g.fillRect(0, 0, 1, 1); g.fillStyle = k.color; g.fillRect(.05, .05, .9, .78); g.strokeStyle = INK; g.lineWidth = .045; g.beginPath(); g.moveTo(.05, .44); g.lineTo(.95, .44); g.moveTo(.4, .05); g.lineTo(.4, .44); g.moveTo(.66, .44); g.lineTo(.66, .83); g.stroke(); g.strokeStyle = 'rgba(255,255,255,.4)'; g.lineWidth = .03; g.beginPath(); g.moveTo(.1, .11); g.lineTo(.34, .11); g.moveTo(.46, .11); g.lineTo(.88, .11); g.stroke() }
    else if (look === 'cristal') { g.fillStyle = rgba(k.color, .85); g.fillRect(.03, .03, .94, .94); g.strokeStyle = '#fff'; g.lineWidth = .05; g.beginPath(); g.moveTo(.15, .6); g.lineTo(.6, .15); g.moveTo(.4, .75); g.lineTo(.8, .35); g.stroke(); g.strokeStyle = INK; g.lineWidth = .05; g.strokeRect(.03, .03, .94, .94); g.beginPath(); g.moveTo(.03, .35); g.lineTo(.3, .03); g.moveTo(.7, .97); g.lineTo(.97, .68); g.stroke() }
    else if (look === 'chama') { const f = (cx: Solto, s: Solto, o: Solto, c: Solto) => { const w = calm.matches ? 0 : Math.sin(t / 140 + x * 3 + y * 5 + o) * .05; g.fillStyle = c; g.beginPath(); g.moveTo(cx, .95); g.bezierCurveTo(cx - .38 * s, .9, cx - .3 * s, .5, cx + w - .05, 1 - .95 * s); g.bezierCurveTo(cx + w + .05, .6, cx + .4 * s, .6, cx, .95); g.fill() }; g.fillStyle = rgba(k.color, .25); g.fillRect(0, 0, 1, 1); f(.5, 1, 0, INK); f(.5, .88, 0, k.color); f(.26, .55, 2, k.color); f(.76, .6, 4, k.color); f(.5, .5, 1, '#ffe28a') }
    else if (look === 'espinho') { g.fillStyle = INK; for (const [a, b2] of [[.2, .5], [.55, .42], [.82, .58], [.36, .92], [.7, .95]]) { g.beginPath(); g.moveTo(a - .13, b2); g.lineTo(a, b2 - .36); g.lineTo(a + .13, b2); g.fill(); g.fillStyle = k.color; g.beginPath(); g.moveTo(a - .07, b2 - .03); g.lineTo(a, b2 - .25); g.lineTo(a + .02, b2 - .03); g.fill(); g.fillStyle = INK } }
    else if (look === 'nevoa') { g.fillStyle = rgba(k.color, .72); g.fillRect(-.02, -.02, 1.04, 1.04); g.strokeStyle = 'rgba(23,18,15,.35)'; g.lineWidth = .04; const o = calm.matches ? 0 : Math.sin(t / 900 + y) * .06; for (let i = 0; i < 3; i++) { g.beginPath(); g.moveTo(.1 + o, .25 + i * .26); g.quadraticCurveTo(.35 + o, .12 + i * .26, .55 + o, .25 + i * .26); g.quadraticCurveTo(.72 + o, .36 + i * .26, .92 + o, .25 + i * .26); g.stroke() } }
    else if (look === 'agua') { g.fillStyle = rgba(k.color, .8); g.fillRect(0, 0, 1, 1); g.strokeStyle = 'rgba(255,255,255,.55)'; g.lineWidth = .04; for (let i = 0; i < 3; i++) { g.beginPath(); g.moveTo(.08, .25 + i * .27); g.quadraticCurveTo(.3, .12 + i * .27, .5, .25 + i * .27); g.quadraticCurveTo(.7, .38 + i * .27, .92, .25 + i * .27); g.stroke() } }
    else { g.fillStyle = rgba(k.color, .4); g.fillRect(0, 0, 1, 1); g.strokeStyle = k.color; g.lineWidth = .05; g.beginPath(); g.arc(.5, .5, .32, 0, 7); g.moveTo(.5, .18); g.lineTo(.5, .82); g.moveTo(.18, .5); g.lineTo(.82, .5); g.stroke() }
    if (k.solid && look !== 'pedra' && look !== 'cristal') { g.strokeStyle = INK; g.lineWidth = .07; g.strokeRect(.03, .03, .94, .94) }
    g.restore()
  }
  function wall(g: Solto, w: Solto) {
    const v = w.t === 'porta', j = w.t === 'janela'; g.lineCap = 'butt';
    if (v) { const dx = w.x2 - w.x1, dy = w.y2 - w.y1, L = Math.hypot(dx, dy) || 1, a = Math.atan2(dy, dx); g.save(); g.translate(w.x1, w.y1); g.rotate(a + (w.open ? -1.35 : 0)); g.fillStyle = INK; g.fillRect(-.02, -.13, L + .04, .26); g.fillStyle = w.locked ? '#8a8f99' : '#d4603c'; g.fillRect(.05, -.07, L - .1, .14); g.fillStyle = INK; g.fillRect(L * .5 - .02, -.07, .04, .14); g.beginPath(); g.arc(L - .17, 0, .045, 0, 7); g.fill(); g.restore(); return }
    g.strokeStyle = INK; g.lineCap = 'square'; g.lineWidth = .2; g.beginPath(); g.moveTo(w.x1, w.y1); g.lineTo(w.x2, w.y2); g.stroke(); g.lineCap = 'butt';
    g.strokeStyle = j ? '#9fdcf5' : '#d8cdbd'; g.lineWidth = j ? .08 : .05; if (!j) g.setLineDash([.32, .1, .16, .1]); g.beginPath(); g.moveTo(w.x1, w.y1); g.lineTo(w.x2, w.y2); g.stroke(); g.setLineDash([])
  }
  function token(g: Solto, c: Solto, t: Solto, z: Solto) {
    const P = pos.get(c.id) || c, s = c.size || 1, x = P.x + s / 2, y = P.y + s / 2, r = s * .44, col = teamColor(c), sq = c.kind === 'totem' || c.kind === 'objeto', ch = c.forma === 'cheia';
    const shape = (q: Solto, rr: Solto) => { q.beginPath(); if (sq) q.roundRect(x - rr, y - rr, rr * 2, rr * 2, rr * .28); else q.arc(x, y, rr, 0, 7) };
    const al = +c.alt || 0, sb = al > 0 ? .1 + Math.min(al, 14) * .03 : 0; g.save(); if (c.hidden) g.globalAlpha = .45; g.fillStyle = al > 0 ? 'rgba(10,8,6,.34)' : 'rgba(10,8,6,.45)'; g.beginPath(); if (ch) g.ellipse(x + sb, y + s * .42 + sb, r * .8, r * .2, 0, 0, 7); else g.ellipse(x + .05 * s + sb, y + .1 * s + sb, r * 1.03, r, 0, 0, 7); g.fill();
    const im = S.imgUrl(c.img) ? image(S.imgUrl(c.img)) : image(root.artUri(c.art, c.down ? '#a49d95' : col));
    /* giro da peça: só a figura (e a moldura) gira; vida, efeitos e nome ficam de pé */
    g.save(); if (+c.rot) { g.translate(x, y); g.rotate(c.rot * Math.PI / 180); g.translate(-x, -y) }
    if (!ch || !im) { g.fillStyle = INK; shape(g, r); g.fill(); g.fillStyle = c.down ? '#a49d95' : col; shape(g, r - .05); g.fill() }
    /* imagem inteira: sem círculo nem corte, cabendo nas casas da peça */
    if (im && ch) { const k = Math.min(s / im.width, s / im.height), w = im.width * k, h = im.height * k; g.save(); if (c.down) { g.globalAlpha *= .6; g.translate(x, y); g.rotate(1.3); g.translate(-x, -y) } g.drawImage(im, x - w / 2, y - h / 2, w, h); g.restore() }
    else if (im) { g.save(); shape(g, r - .05); g.clip(); const q = r - .05, k = Math.max(q * 2 / im.width, q * 2 / im.height), w = im.width * k, h = im.height * k; if (c.down) { g.translate(x, y); g.rotate(1.3); g.translate(-x, -y) } g.drawImage(im, x - w / 2, y - h / 2, w, h); g.restore() }
    g.restore();
    const mx = Math.max(1, E.stat(S.world(), c, 'hpMax')), hp = hpShow.get(c.id) ?? c.hp, k = E.clamp(hp / mx, 0, 1); const show = U.gm && !U.view || c.controllers?.includes(S.me.id) || S.camp.settings?.npcHp !== 'oculta' || c.team === 'herois';
    if (ch && c.kind !== 'objeto' && show && !c.down) {/* sem o círculo, a vida vira uma barra embaixo, com a cor do time na borda */const e = Math.sqrt(s), w = s * .8, a = .09 * e, X = x - w / 2, Y = P.y + s - a - .04; const b = (m: Solto, cor: Solto, q = 1) => { g.fillStyle = cor; g.fillRect(X - m, Y - m, (w + 2 * m) * q, a + 2 * m) }; b(.055, INK); b(.03, col); b(0, INK); b(0, k > .5 ? '#eef3fb' : k > .25 ? '#ffc04d' : '#ff5a45', k); if (c.tmp > 0) { g.fillStyle = '#8fb7ff'; g.fillRect(X, Y, w * E.clamp(c.tmp / mx, 0, 1), a * .4) } }
    else if (c.kind !== 'objeto' && show && !c.down) {
      g.lineCap = 'butt'; const a0 = Math.PI * .75, a1 = Math.PI * 2.25; g.lineWidth = .12 * Math.sqrt(s); g.strokeStyle = INK; g.beginPath(); g.arc(x, y, r + .02, a0 - .05, a1 + .05); g.stroke(); g.lineWidth = .07 * Math.sqrt(s); g.strokeStyle = k > .5 ? '#eef3fb' : k > .25 ? '#ffc04d' : '#ff5a45'; g.beginPath(); g.arc(x, y, r + .02, a0, a0 + (a1 - a0) * k); if (k > 0) g.stroke();
      if (c.tmp > 0) { g.strokeStyle = '#8fb7ff'; g.lineWidth = .04; g.beginPath(); g.arc(x, y, r - .05, a0, a0 + (a1 - a0) * E.clamp(c.tmp / mx, 0, 1)); g.stroke() }
    }
    if (c.down) { g.strokeStyle = '#e4465a'; g.lineWidth = .09; g.lineCap = 'round'; g.beginPath(); g.moveTo(x - r * .5, y - r * .5); g.lineTo(x + r * .5, y + r * .5); g.moveTo(x + r * .5, y - r * .5); g.lineTo(x - r * .5, y + r * .5); g.stroke() }
    const ef = c.effects || []; if (ef.length && !c.down) { const q = Math.min(ef.length, 5); for (let i = 0; i < q; i++) { const d = E.effDef(S.world(), ef[i]), a = -Math.PI / 2 + (i - (q - 1) / 2) * .5, ex = ch ? x + (i - (q - 1) / 2) * .27 : x + Math.cos(a) * (r + .02), ey = ch ? P.y + .1 : y + Math.sin(a) * (r + .02); g.fillStyle = INK; g.beginPath(); g.arc(ex, ey, .125, 0, 7); g.fill(); g.fillStyle = d.color || '#fff'; g.beginPath(); g.arc(ex, ey, .09, 0, 7); g.fill() } }
    /* no alto (ou num buraco): a sombra se afasta e uma etiqueta diz a altura */
    if (al && z > 16) { const fs = E.clamp(z * .26, 10.5, 13) / z, tx = (al > 0 ? '↑ ' : '↓ ') + M.dist(Math.abs(al)); g.font = `700 ${fs}px Archivo,sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; const tw = g.measureText(tx).width + fs * .8; g.fillStyle = al > 0 ? '#8ab4ff' : '#c9a27a'; g.beginPath(); g.roundRect(x - tw / 2, P.y - .06 - fs * 1.45, tw, fs * 1.45, fs * .4); g.fill(); g.strokeStyle = INK; g.lineWidth = .03; g.stroke(); g.fillStyle = INK; g.fillText(tx, x, P.y - .06 - fs * .68) }
    g.restore();
    if (z > 30 && (z > 46 || c.id === U.sel || c.id === hover?.id)) { g.save(); const fs = Math.min(13.5, z * .27) / z; g.font = `600 ${fs}px Archivo,sans-serif`; g.textAlign = 'center'; const tw = g.measureText(c.name).width + .18; g.fillStyle = rgba(INK, .88); g.fillRect(x - tw / 2, P.y + s + .02, tw, fs * 1.4); g.fillStyle = '#eef3fb'; g.textBaseline = 'middle'; g.fillText(c.name, x, P.y + s + .02 + fs * .74); g.restore() }
  }
  /* ---------- desenho livre: cada traço é um documento {scene, by, k, p:[x,y,...], c, w, f, x, gm} ---------- */
  const TR = new WeakMap<Solto, Solto>(), okTr = (d: Solto) => Array.isArray(d.p) && d.p.length > 1 && d.p.length <= 1200 && d.p.every((n: Solto) => Number.isFinite(n));
  const trGros = (d: Solto) => E.clamp(+d.w || .1, .03, 3), trTam = (d: Solto) => E.clamp(+d.w || .6, .3, 4), trTxt = (d: Solto) => String(d.x || '').slice(0, 80);
  function trPath(d: Solto) {
    let q = TR.get(d); if (q) return q; q = new Path2D(); const p = d.p, n = p.length, [x, y] = p;
    if (d.k === 'ret') q.rect(Math.min(x, p[2]), Math.min(y, p[3]), Math.abs(p[2] - x), Math.abs(p[3] - y)); else if (d.k === 'circ') q.arc(x, y, Math.hypot(p[2] - x, p[3] - y), 0, 7);
    else {
      q.moveTo(x, y); if (n < 4) q.lineTo(x + .001, y); else if (n < 6) q.lineTo(p[2], p[3]); else { for (let i = 2; i < n - 2; i += 2)q.quadraticCurveTo(p[i], p[i + 1], (p[i] + p[i + 2]) / 2, (p[i + 1] + p[i + 3]) / 2); q.lineTo(p[n - 2], p[n - 1]) }
      if (d.k === 'seta' && n > 3) { const a = Math.atan2(p[3] - y, p[2] - x), L = Math.max(.32, trGros(d) * 3.2); for (const k of [-.55, .55]) { q.moveTo(p[2], p[3]); q.lineTo(p[2] - Math.cos(a + k) * L, p[3] - Math.sin(a + k) * L) } }
    }
    TR.set(d, q); return q
  }
  function traco(g: Solto, d: Solto) {
    if (!okTr(d)) return; const c = rgba(d.c, 1); g.save(); g.lineJoin = 'round'; g.lineCap = 'round'; if (d.gm) g.globalAlpha = .6;
    if (d.k === 'texto') { const f = trTam(d); g.translate(d.p[0], d.p[1]); g.scale(f / 40, f / 40); g.font = '700 40px "Space Grotesk",sans-serif'; g.textBaseline = 'middle'; g.lineWidth = 9; g.strokeStyle = INK; g.strokeText(trTxt(d), 0, 0); g.fillStyle = c; g.fillText(trTxt(d), 0, 0); g.restore(); return }
    const q = trPath(d), w = trGros(d); if (d.f && (d.k === 'ret' || d.k === 'circ')) { g.fillStyle = rgba(d.c, .28); g.fill(q) } g.strokeStyle = rgba(INK, .55); g.lineWidth = w + .05; g.stroke(q); g.strokeStyle = c; g.lineWidth = w; g.stroke(q); g.restore()
  }
  const trCena = (s: Solto, gmv: Solto) => Object.values<Solto>(S.draws).filter((d: Solto) => d.scene === s.id && d.k !== 'vfx' && (!d.gm || gmv)).sort((a: Solto, b: Solto) => (a.t || 0) - (b.t || 0));
  /* o ponto x,y toca o traço? */
  function trToca(d: Solto, x: Solto, y: Solto) {
    if (!okTr(d)) return false; const p = d.p, m = .16 + trGros(d) / 2; if (d.k === 'texto') { const f = trTam(d); return x >= p[0] - .1 && x <= p[0] + trTxt(d).length * f * .58 + .1 && Math.abs(y - p[1]) <= f * .6 }
    if (d.k === 'circ') { const r = Math.hypot(p[2] - p[0], p[3] - p[1]), q = Math.hypot(x - p[0], y - p[1]); return d.f ? q <= r + m : Math.abs(q - r) <= m }
    let l = p; if (d.k === 'ret') { const [a, b, c, e] = p; if (d.f && x >= Math.min(a, c) && x <= Math.max(a, c) && y >= Math.min(b, e) && y <= Math.max(b, e)) return true; l = [a, b, c, b, c, e, a, e, a, b] }
    if (l.length < 4) return Math.hypot(x - l[0], y - l[1]) <= m; for (let i = 0; i + 3 < l.length; i += 2)if (segD({ x1: l[i], y1: l[i + 1], x2: l[i + 2], y2: l[i + 3] }, x, y) <= m) return true; return false
  }
  /* tira os pontos que quase não mudam a linha, para o traço ficar leve de mandar e guardar */
  const enxuga: Solto = (l: Solto, eps: Solto) => { if (l.length < 3) return l; const a = l[0], b = l[l.length - 1]; let k = 0, mx = 0; for (let i = 1; i < l.length - 1; i++) { const d = segD({ x1: a[0], y1: a[1], x2: b[0], y2: b[1] }, ...l[i]); if (d > mx) { mx = d; k = i } } return mx <= eps ? [a, b] : [...enxuga(l.slice(0, k + 1), eps).slice(0, -1), ...enxuga(l.slice(k), eps)] };
  const trMeu = (d: Solto) => U.gm && !U.view || d.by === S.me.id; M.trMeu = trMeu; M.trCena = trCena;
  const r2 = (n: Solto) => Math.round(n * 100) / 100;
  /* começa, continua e termina um traço */
  const DESMAX = 400; let risco: Solto = null, apagados: Solto = null;
  function desDown(s: Solto, p: Solto) {
    const o = U.opt.des; if (!U.podeDes?.()) return; if (o.k !== 'texto' || String(o.x || '').trim()) U.desRisca?.(); if (o.k === 'apagar') { apagados = []; S.hist.prende(); drag = { k: 'apaga' }; desApaga(p); return }
    if (trCena(s, true).length >= DESMAX) return U.toast('Esta cena já tem ' + DESMAX + ' desenhos. Apague alguns para continuar.'); const gm = U.gm && !U.view;
    const d = { id: 't' + E.rid(), scene: s.id, by: S.me.id, t: Date.now(), k: o.k, p: [r2(p.x), r2(p.y)], c: o.c || S.me.color, w: o.w, f: !!o.f, gm: gm && !!o.gm };
    if (o.k === 'texto') { const x = String(o.x || '').trim().slice(0, 80); if (!x) { U.toast('Escreva o texto no painel e depois clique no mapa.'); U.desFoco?.(); return } desPoe({ ...d, x, w: o.w > .2 ? 1.4 : o.w > .08 ? .8 : .5 }); return }
    if (o.k !== 'livre') d.p = p.shift ? [p.vx, p.vy] : d.p; risco = { d, l: [[p.x, p.y]] }; drag = { k: 'risco' }
  }
  const desPoe = (d: Solto) => { S.put('draw', d) };
  function desMove(p: Solto) {
    if (drag.k === 'apaga') return desApaga(p); if (!risco) return; const d = risco.d; if (d.k === 'livre') { const u = risco.l[risco.l.length - 1]; if (Math.hypot(p.x - u[0], p.y - u[1]) < Math.max(.03, 2 / cam.z) || risco.l.length > 4000) return; risco.l.push([p.x, p.y]); risco.d = { ...d, p: (risco.l.length > 590 ? enxuga(risco.l, .03) : risco.l).slice(0, 600).flat() } }
    else risco.d = { ...d, p: [d.p[0], d.p[1], ...(p.shift ? [p.vx, p.vy] : [r2(p.x), r2(p.y)])] }
  }
  function desUp() { if (apagados) { apagados = null; S.hist.solta(); return } const q: Solto = risco; risco = null; if (!q) return; let d = q.d; if (d.k === 'livre') { let e = .025, l = enxuga(q.l, e); while (l.length > 500) l = enxuga(l, e *= 1.6); d = { ...d, p: l.flat().map(r2) } } else if (d.p.length < 4 || Math.hypot(d.p[2] - d.p[0], d.p[3] - d.p[1]) < .12) return; desPoe(d) }
  function desApaga(p: Solto) { const s = scene(); for (const d of trCena(s, U.gm && !U.view)) if (trMeu(d) && trToca(d, p.x, p.y)) { apagados.push(d); S.del('draw', (d as Solto).id) } }

  /* contorno do que está a até R casas de uma peça, na forma de medir da cena */
  const zoneC = new Map<Solto, Solto>();
  function zone(g: Solto, s: Solto, c: Solto, R: Solto) {
    const mt = E.metricOf(S.world(), s.id), z = c.size || 1; g.beginPath();
    if (s.free) { const cx = c.x + z / 2, cy = c.y + z / 2, k = (z - 1) / 2; for (let i = 0; i <= 72; i++) { const a = i * Math.PI / 36, u = Math.cos(a), v = Math.sin(a), t = R / (mt.fn(Math.abs(u) * 99.99, Math.abs(v) * 99.99) / 99.99 || 1), x = cx + Math.sign(Math.round(u * 1e6)) * k + u * t, y = cy + Math.sign(Math.round(v * 1e6)) * k + v * t; i ? g.lineTo(x, y) : g.moveTo(x, y) } g.closePath(); return }
    const key = z + '|' + R + '|' + (s.metric || S.camp.settings?.metric || '') + '|' + (S.camp.metrics || []).length; let e = zoneC.get(key); if (!e || e.m !== mt) {
      const n = Math.ceil(R), w = S.world(), A = { x: 0, y: 0, size: z, scene: s.id }, on = (x: Solto, y: Solto) => x >= -n && y >= -n && x < z + n && y < z + n && E.within(w, A, { x, y, size: 1 }, R), l = [];
      for (let y = -n; y <= z + n; y++)for (let x = -n; x <= z + n; x++) { if (on(x, y) !== on(x, y - 1)) l.push([x, y, x + 1, y]); if (on(x, y) !== on(x - 1, y)) l.push([x, y, x, y + 1]) }
    /* junta as bordas num contorno só */const nx = new Map<Solto, Solto>(), K: Solto = (x: Solto, y: Solto) => x + ',' + y; for (const [a, b, q, r] of l) { for (const [i, j, u, v] of [[a, b, q, r], [q, r, a, b]]) { const k = K(i, j); (nx.get(k) || nx.set(k, []).get(k)).push([u, v]) } }
      const pts: Solto = []; let p = l.length ? [l[0][0], l[0][1]] : null, q: Solto = null, guard = 0; while (p && guard++ < 9999) { pts.push(p); const o = (nx.get(K(...p)) || []).filter((t: Solto) => !q || t[0] !== q[0] || t[1] !== q[1]); const t = o.find((t: Solto) => !pts.some((m: Solto) => m[0] === t[0] && m[1] === t[1])); q = p; p = t || null } e = { m: mt, pts }; if (zoneC.size > 60) zoneC.clear(); zoneC.set(key, e)
    }
    const X = c.x, Y = c.y; e.pts.forEach((p: Solto, i: Solto) => i ? g.lineTo(X + p[0], Y + p[1]) : g.moveTo(X + p[0], Y + p[1])); g.closePath()
  }
  /* desenho liso de uma área de efeito, para cenas sem encaixe */
  function shape(g: Solto, s: Solto, sh: Solto) {
    const o = G.center(sh.o), half = (sh.o.size || 1) / 2; if (sh.m === 'around') return zone(g, s, { ...sh.o, id: 0 }, sh.r); const p = sh.p || { x: o.x - .5, y: o.y - .5 }, cx = p.x + .5, cy = p.y + .5; g.beginPath();
    if (sh.s === 'quadrado') g.rect(cx - sh.r, cy - sh.r, 2 * sh.r, 2 * sh.r); else if (sh.s === 'cone' || sh.s === 'linha') { const a = Math.atan2(cy - o.y, cx - o.x), ca = Math.cos(a), sa = Math.sin(a), R = sh.r + half, P: Solto = (u: Solto, v: Solto) => [o.x + u * ca - v * sa, o.y + u * sa + v * ca], l = []; if (sh.s === 'linha') l.push([half * .6, -sh.w / 2], [R, -sh.w / 2], [R, sh.w / 2], [half * .6, sh.w / 2]); else { const u0 = half * .6, e = Math.atan(.62); l.push([u0, -(u0 * .62 + .2)]); for (let i = -8; i <= 8; i++)l.push([R * Math.cos(e * i / 8), R * Math.sin(e * i / 8)]); l.push([u0, u0 * .62 + .2]) } l.forEach((q, i) => i ? g.lineTo(...P(...q)) : g.moveTo(...P(...q))); g.closePath() }
    else g.arc(cx, cy, sh.r + .1, 0, 7)
  }
  const memory = (m: Solto, s: Solto, e: Solto) => { m.beginPath(); for (let y = 0; y < s.h; y++) { let a = -1; for (let x = 0; x <= s.w; x++) { const o = x < s.w && e[y * s.w + x]; if (o && a < 0) a = x; if (!o && a >= 0) { m.rect(a - .08, y, x - a + .16, 1); a = -1 } } } m.fill() };
  function frame(t: Solto) {
    raf = 0; const s = scene(); if (!cv || !s || !S.camp) return; dirty = false; let live = false;
    /* deslize das peças e das barras de vida */
    for (const c of onScene()) {
      let p = pos.get((c as Solto).id); if (!p || p.s !== (c as Solto).scene) { pos.set((c as Solto).id, { x: (c as Solto).x, y: (c as Solto).y, s: (c as Solto).scene }); p = pos.get((c as Solto).id) } const dx = (c as Solto).x - p.x, dy = (c as Solto).y - p.y; if (Math.abs(dx) + Math.abs(dy) > .01 && !calm.matches) { p.x += dx * .24; p.y += dy * .24; live = true } else { p.x = (c as Solto).x; p.y = (c as Solto).y }
      const goal = hold.has((c as Solto).id) ? hold.get((c as Solto).id) : (c as Solto).hp, h = hpShow.get((c as Solto).id) ?? goal; if (Math.abs(goal - h) > .5) { hpShow.set((c as Solto).id, h + (goal - h) * .2); live = true } else hpShow.set((c as Solto).id, goal)
    }
    const v: Solto = vision(s), g: Solto = cx, gmv = !v.vw; buildFloor(s);
    g.setTransform(dpr, 0, 0, dpr, 0, 0); g.fillStyle = '#070b14'; g.fillRect(0, 0, W, H);
    let shx = 0, shy = 0; for (const a of anims) if (a.shake) { const k = 1 - (t - a.t0) / a.dur; if (k > 0) { shx = Math.sin(t / 18) * 5 * k; shy = Math.cos(t / 23) * 4 * k } }
    const world = (q: Solto, k = 1) => q.setTransform(k * cam.z, 0, 0, k * cam.z, k * (-cam.x * cam.z + shx), k * (-cam.y * cam.z + shy)); world(g, dpr);
    g.imageSmoothingEnabled = true; g.drawImage(floor, 0, 0, s.w, s.h);
    const km = G.kindMap(S.camp.kinds), chars = onScene().filter((c: Solto) => gmv || v.see.has(c.id)).sort((a: Solto, b: Solto) => (b.down ? 1 : 0) - (a.down ? 1 : 0) || (+a.alt || 0) - (+b.alt || 0) || (b.size || 1) - (a.size || 1) || (a.id === U.sel ? 1 : 0) - (b.id === U.sel ? 1 : 0));
    for (const c of chars) if (!(c as Solto).down) for (const u of (c as Solto).auras || []) { if (u.on === false) continue; const R = +u.r || 1, z = (c as Solto).size || 1, P = pos.get((c as Solto).id) || c, col = teamColor(c); g.fillStyle = rgba(col, .1); g.strokeStyle = rgba(col, .75); g.lineWidth = .05; g.setLineDash([.25, .18]); zone(g, s, { ...(c as Solto), x: P.x, y: P.y }, R); g.fill(); g.stroke(); g.setLineDash([]) }
    const seenB = (s.blocks || []).filter((b: Solto) => gmv || explored(s)[b.y * s.w + b.x]); const bop = opac(s, 'blocoT', 'bloco', 'borracha');
    if (bop >= 1) { for (const b of seenB) if (km[b.k]) block(g, b, km[b.k], t) }
    else if (bop > 0 && seenB.length) {
      if (blF.width !== cv.width || blF.height !== cv.height) { blF.width = cv.width; blF.height = cv.height } const m: Solto = blF.getContext('2d'); m.setTransform(1, 0, 0, 1, 0, 0); m.clearRect(0, 0, blF.width, blF.height); world(m, dpr); for (const b of seenB) if (km[b.k]) block(m, b, km[b.k], t);
      g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = bop; g.drawImage(blF, 0, 0); g.restore()
    }
    for (const w of s.walls || []) wall(g, w);
    for (const d of trCena(s, gmv)) traco(g, d); if (risco) traco(g, risco.d);
    /* brilho colorido no chão, depois as peças, depois a máscara de escuridão */
    const amb = +s.ambient || 0, flk = (l: Solto, i: Solto) => l.flick && !calm.matches ? 1 + .035 * Math.sin(t / 130 + i * 2.1) + .02 * Math.sin(t / 57 + i) : 1;
    if (amb < .98) { g.save(); g.globalCompositeOperation = 'lighter'; v.lights.forEach((l: Solto, i: Solto) => { const R = l.R * flk(l, i); g.save(); pathOf(g, l.poly); g.clip(); const q = g.createRadialGradient(l.x, l.y, 0, l.x, l.y, R); q.addColorStop(0, rgba(l.color, .26 * (1 - amb))); q.addColorStop(.5, rgba(l.color, .1 * (1 - amb))); q.addColorStop(1, rgba(l.color, 0)); g.fillStyle = q; g.fillRect(l.x - R, l.y - R, 2 * R, 2 * R); g.restore() }); g.restore() }
    M.vfx?.chao(g, s, t, v, gmv); for (const c of chars) token(g, comPrev(c), t, cam.z);
    /* camadas por cima das peças (telhados, copas): ficam quase transparentes para o mestre e quando a peça de quem olha está embaixo */
    for (const l of camadas(s)) if (l.pos === 'cima' && l.on !== false) { const im = figura(l.img), b = camBox(s, l); if (!im) continue; const dentro = !gmv && v.vw.some(({ c }: Solto) => c.x < b.x + b.w && c.x + (c.size || 1) > b.x && c.y < b.y + b.h && c.y + (c.size || 1) > b.y); g.globalAlpha = E.clamp(l.op ?? 1, 0, 1) * (gmv ? .5 : dentro ? .25 : 1); g.drawImage(im, b.x, b.y, b.w, b.h); g.globalAlpha = 1 }
    const mk = .5, mw = Math.ceil(W * mk), mh = Math.ceil(H * mk);
    if (amb < .98 && mw && mh) {
      if (mask.width !== mw || mask.height !== mh) { mask.width = mw; mask.height = mh } const m: Solto = mask.getContext('2d'); m.setTransform(1, 0, 0, 1, 0, 0); m.globalCompositeOperation = 'copy'; m.fillStyle = `rgba(9,8,17,${(1 - amb) * (gmv ? .62 : .985)})`; m.fillRect(0, 0, mw, mh); m.globalCompositeOperation = 'destination-out'; world(m, mk);
      const hole = (x: Solto, y: Solto, b: Solto, R: Solto, pl: Solto, a = 1) => { m.save(); pathOf(m, pl); m.clip(); const q = m.createRadialGradient(x, y, 0, x, y, R); q.addColorStop(0, `rgba(0,0,0,${a})`); q.addColorStop(E.clamp(b / R, 0, .98), `rgba(0,0,0,${a * .94})`); q.addColorStop(1, 'rgba(0,0,0,0)'); m.fillStyle = q; m.fillRect(x - R, y - R, 2 * R, 2 * R); m.restore() };
      if (v.vw) { m.fillStyle = 'rgba(0,0,0,.3)'; memory(m, s, explored(s)) }
      v.lights.forEach((l: Solto, i: Solto) => hole(l.x, l.y, l.bright, l.R * flk(l, i), l.poly));
      M.vfx?.luz(m); if (v.vw) for (const e of v.vw) { hole(e.x, e.y, .6, 1.9 * (e.c.size || 1), e.poly, .55); if (e.dark) hole(e.x, e.y, e.dark * .7, e.dark + .5, e.poly, .62) }
      g.setTransform(dpr, 0, 0, dpr, 0, 0); g.drawImage(mask, 0, 0, W, H); world(g, dpr)
    }
    M.vfx?.cima(g); if (v.vw) {
      if (los.width !== mw || los.height !== mh) { los.width = mw; los.height = mh } const m: Solto = los.getContext('2d'); m.setTransform(1, 0, 0, 1, 0, 0); m.globalCompositeOperation = 'copy'; m.fillStyle = '#0b090e'; m.fillRect(0, 0, mw, mh); m.globalCompositeOperation = 'destination-out'; world(m, mk); const e = explored(s); m.fillStyle = 'rgba(0,0,0,.6)'; memory(m, s, e);
      m.fillStyle = '#000'; for (const q of v.vw) { pathOf(m, q.poly); m.fill() } g.setTransform(dpr, 0, 0, dpr, 0, 0); g.drawImage(los, 0, 0, W, H); world(g, dpr)
    }
    live = overlay(g, s, t, v, gmv) || live; M.vfx?.mira?.(g, drag?.k === 'vfx' && drag.moved ? drag : null); live = M.vfx?.vivo() || live;
    for (let i = anims.length - 1; i >= 0; i--) { const a = anims[i], k = (t - a.t0) / a.dur; if (k >= 1) { anims.splice(i, 1); a.end?.() } else { if (a.draw && k >= 0) { g.save(); a.draw(g, k, cam.z); g.restore() } live = true } }
    if (live) kick(); else if (M.vfx?.ligado()) { clearTimeout((frame as Solto).t); (frame as Solto).t = setTimeout(kick, 33) } else if (!calm.matches && !document.hidden && ((amb < .98 && v.lights.some((l: Solto) => l.flick)) || (s.blocks || []).some((b: Solto) => ['chama', 'nevoa'].includes(km[b.k]?.look)))) { clearTimeout((frame as Solto).t); (frame as Solto).t = setTimeout(kick, 85) }
  }
  const label = (g: Solto, txt: Solto, x: Solto, y: Solto, o: Solto = {}) => { const f = (o.s || 13) / cam.z; g.font = `${o.w || 700} ${f}px Archivo,sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; const w = g.measureText(txt).width + f * .9; g.fillStyle = o.bg || INK; g.beginPath(); g.roundRect(x - w / 2, y - f * .8, w, f * 1.6, f * .25); g.fill(); g.fillStyle = o.fg || '#eef3fb'; g.fillText(txt, x, y + f * .06) };
  function overlay(g: Solto, s: Solto, t: Solto, v: Solto, gmv: Solto) {
    let live = false; const px = 1 / cam.z, sel = S.chars[(U.sel as Solto)], w = S.world();
    const ring = (c: Solto, col: Solto, wd: Solto, dash: Solto, grow = .06) => { const z = c.size || 1, P = pos.get(c.id) || c, ch = c.forma === 'cheia', r = z * (ch ? .48 : .44) + grow, x = P.x + z / 2, y = P.y + z / 2; g.strokeStyle = col; g.lineWidth = wd; g.setLineDash(dash || []); if (dash && !calm.matches) { g.lineDashOffset = -t / 900; live = true } g.beginPath(); if (ch || c.kind === 'totem' || c.kind === 'objeto') g.roundRect(x - r, y - r, 2 * r, 2 * r, r * (ch ? .14 : .28)); else g.arc(x, y, r, 0, 7); g.stroke(); g.setLineDash([]) };
    /* camada escolhida: contorno, alça para mudar o tamanho e a prévia enquanto arrasta */
    if (gmv && U.tool === 'camada') { const l = camadas(s).find((q: Solto) => q.id === (U.opt as Solto).camada); if (l) { const b = drag?.k === 'camada' ? drag.b : camBox(s, l), im = drag?.k === 'camada' && figura(l.img); if (im) { g.globalAlpha = .7; g.drawImage(im, b.x, b.y, b.w, b.h); g.globalAlpha = 1 } g.strokeStyle = '#8ab4ff'; g.lineWidth = 2.5 * px; g.setLineDash([8 * px, 5 * px]); g.strokeRect(b.x, b.y, b.w, b.h); g.setLineDash([]); if (+l.w > 0) { g.fillStyle = '#8ab4ff'; g.strokeStyle = INK; g.lineWidth = 2 * px; g.beginPath(); g.rect(b.x + b.w - 8 * px, b.y + b.h - 8 * px, 16 * px, 16 * px); g.fill(); g.stroke() } } }
    const turn = S.chars[E.turnId(w)]; if (turn && turn.scene === s.id && (gmv || v.see.has(turn.id))) ring(turn, '#8ab4ff', Math.max(.07, 3 * px), [.3, .16], .13);
    if (sel && sel.scene === s.id && (gmv || v.see.has(sel.id))) ring(comPrev(sel), '#eef3fb', Math.max(.05, 2.5 * px), null, .07);
    const marcadas = U.selec?.() || []; if (marcadas.length > 1) for (const i of marcadas) if (i !== U.sel && (gmv || v.see.has(i))) ring(S.chars[i], '#8fd0ff', Math.max(.05, 2.5 * px), null, .07);
    const al = !drag || drag.k === 'tam' || drag.k === 'giro' ? alcas() : null; if (al) {
      const o = G.center(al.c), b = (q: Solto, f: Solto) => { g.fillStyle = '#8ab4ff'; g.strokeStyle = INK; g.lineWidth = 2 * px; g.beginPath(); f(q); g.fill(); g.stroke() }; const z = al.c.size || 1, a = (+al.c.rot || 0) * Math.PI / 180; g.strokeStyle = '#8ab4ff'; g.lineWidth = 2 * px; g.beginPath(); g.moveTo(o.x + Math.sin(a) * z * .5, o.y - Math.cos(a) * z * .5); g.lineTo(al.giro.x, al.giro.y); g.stroke(); b(al.giro, (q: Solto) => g.arc(q.x, q.y, 6.5 * px, 0, 7)); if (al.tam) b(al.tam, (q: Solto) => g.rect(q.x - 6 * px, q.y - 6 * px, 12 * px, 12 * px));
      if (drag) label(g, drag.k === 'giro' ? drag.v + '°' : M.num(z) + ' × ' + M.num(z) + (z === 1 ? ' casa' : ' casas'), o.x, al.c.y + z + 20 * px)
    }
    if (drag?.k === 'grupo' && drag.moved) { for (const i of drag.l) { const c = S.chars[i]; if (!c) continue; const z = (c.size || 1) / 2, o = pos.get(i); g.strokeStyle = '#8ab4ff'; g.lineWidth = 3 * px; g.beginPath(); g.moveTo(c.x + z, c.y + z); g.lineTo(c.x + drag.dx + z, c.y + drag.dy + z); g.stroke(); g.globalAlpha = .75; pos.set(i, { x: c.x + drag.dx, y: c.y + drag.dy, s: c.scene }); token(g, c, t, cam.z); if (o) pos.set(i, o); g.globalAlpha = 1 } }
    if (drag?.k === 'laco' && drag.moved && cur) { const x = Math.min(drag.x0, cur.x), y = Math.min(drag.y0, cur.y), w = Math.abs(cur.x - drag.x0), h = Math.abs(cur.y - drag.y0); g.fillStyle = 'rgba(59,130,246,.18)'; g.fillRect(x, y, w, h); g.strokeStyle = '#8ab4ff'; g.lineWidth = 1.5 * px; g.strokeRect(x, y, w, h) }
    if (gmv && (U.tool === 'luz' || U.tool === 'cursor')) for (const l of s.lights || []) { const on = U.tool === 'luz'; g.fillStyle = INK; g.beginPath(); g.arc(l.x, l.y, on ? .24 : .13, 0, 7); g.fill(); g.fillStyle = l.on === false ? '#777' : l.color; g.beginPath(); g.arc(l.x, l.y, on ? .17 : .08, 0, 7); g.fill(); if (on && l.id === U.opt.lightId) { g.strokeStyle = '#eef3fb'; g.lineWidth = 2 * px; g.beginPath(); g.arc(l.x, l.y, l.dim, 0, 7); g.stroke(); g.beginPath(); g.arc(l.x, l.y, l.bright, 0, 7); g.stroke() } }
    const cells = (l: Solto, fill: Solto, line: Solto) => { g.fillStyle = fill; g.beginPath(); for (const [x, y] of l) g.rect(x + .03, y + .03, .94, .94); g.fill(); if (line) { const k = new Set<Solto>(l.map((c: Solto) => c.join())); g.strokeStyle = line; g.lineWidth = 2.5 * px; g.beginPath(); for (const [x, y] of l) { if (!k.has(x + ',' + (y - 1))) { g.moveTo(x, y); g.lineTo(x + 1, y) } if (!k.has(x + ',' + (y + 1))) { g.moveTo(x, y + 1); g.lineTo(x + 1, y + 1) } if (!k.has((x - 1) + ',' + y)) { g.moveTo(x, y); g.lineTo(x, y + 1) } if (!k.has((x + 1) + ',' + y)) { g.moveTo(x + 1, y); g.lineTo(x + 1, y + 1) } } g.stroke() } };
    if (drag?.k === 'token' && drag.moved) {
      const c = S.chars[drag.id]; if (c) {
        const lim = drag.max; if (lim < 900) { if (drag.wk) { const p = drag.fan; g.beginPath(); p.forEach((q: Solto, i: Solto) => i ? g.lineTo(...q) : g.moveTo(...q)); g.closePath(); g.fillStyle = 'rgba(255,226,138,.13)'; g.strokeStyle = 'rgba(255,226,138,.7)'; g.lineWidth = 2.5 * px; g.fill(); g.stroke() } else { const l = []; for (let i = 0; i < drag.R.cost.length; i++)if (drag.R.cost[i] <= lim + 1e-6 && drag.R.cost[i] > 0) l.push([i % s.w, (i / s.w) | 0]); cells(l, 'rgba(255,226,138,.13)', 'rgba(255,226,138,.7)') } }
        const p = drag.path; g.strokeStyle = drag.ok ? '#8ab4ff' : '#ff5a45'; g.lineWidth = 4 * px; g.lineJoin = 'round'; g.lineCap = 'round'; const z = c.size || 1; g.beginPath(); g.moveTo(c.x + z / 2, c.y + z / 2); if (p.length) for (const [x, y] of p) g.lineTo(x + z / 2, y + z / 2); else g.lineTo(drag.x + z / 2, drag.y + z / 2); g.stroke();
        g.globalAlpha = .75; const o = pos.get(c.id); pos.set(c.id, { x: drag.x, y: drag.y, s: c.scene }); token(g, c, t, cam.z); if (o) pos.set(c.id, o); g.globalAlpha = 1; const n = p.length ? drag.cost : E.metricOf(w, s.id).fn(Math.abs(drag.x - c.x), Math.abs(drag.y - c.y)); label(g, drag.ok ? M.far(n) + (p.length ? '' : ', sem contar') : drag.why || 'não dá para chegar', drag.x + z / 2, drag.y - .35, drag.ok ? {} : { bg: '#c22f1f' })
      }
    }
    for (const p of S.others()) {
      const q = p.presence || {}; if (q.s !== s.id) continue; if (q.d && S.chars[q.d.i] && (gmv || v.see.has(q.d.i))) { const c = S.chars[q.d.i], z = c.size || 1; g.strokeStyle = rgba(q.c, .9); g.lineWidth = 3 * px; g.setLineDash([.2, .12]); g.beginPath(); g.moveTo(c.x + z / 2, c.y + z / 2); g.lineTo(q.d.x + z / 2, q.d.y + z / 2); g.stroke(); g.setLineDash([]); g.strokeRect(q.d.x, q.d.y, z, z) }
      if (Number.isFinite(q.x) && Date.now() - p.updatedAt < 20000) { g.save(); g.translate(q.x, q.y); g.scale(px, px); g.fillStyle = rgba(q.c, 1); g.strokeStyle = INK; g.lineWidth = 2; g.beginPath(); g.moveTo(0, 0); g.lineTo(5, 18); g.lineTo(9, 11); g.lineTo(17, 10); g.closePath(); g.fill(); g.stroke(); g.restore(); if (q.n) label(g, String(q.n).slice(0, 18), q.x + .1 + 22 * px, q.y + 30 * px, { bg: rgba(q.c, 1), fg: INK, s: 12 }) }
    }
    if (meas) { const a = meas, mt = E.metricOf(w, s.id), pa: Solto = pilha(a.x1 + .5, a.y1 + .5)[0], pb: Solto = pilha(a.x2 + .5, a.y2 + .5)[0], dz = pa === pb ? 0 : Math.abs((+pa?.alt || 0) - (+pb?.alt || 0)), n = E.junta(mt, mt.fn(Math.abs(a.x2 - a.x1), Math.abs(a.y2 - a.y1)), dz); g.strokeStyle = '#8ab4ff'; g.lineWidth = 3 * px; g.setLineDash([.3, .15]); g.beginPath(); g.moveTo(a.x1 + .5, a.y1 + .5); g.lineTo(a.x2 + .5, a.y2 + .5); g.stroke(); g.setLineDash([]); label(g, M.far(n) + (dz ? ', com a altura' : ''), a.x2 + .5, a.y2 - .3) }
    /* medida da forma que está sendo desenhada */
    if (risco && risco.d.k !== 'livre' && risco.d.p.length > 3) { const p = risco.d.p, mt = E.metricOf(w, s.id), dx = Math.abs(p[2] - p[0]), dy = Math.abs(p[3] - p[1]); label(g, risco.d.k === 'ret' ? M.dist(dx) + ' × ' + M.dist(dy) : risco.d.k === 'circ' ? 'raio ' + M.dist(Math.hypot(dx, dy)) : M.dist(mt.fn(dx, dy)), p[2], p[3] - .45) }
    /* mira */
    const A: Solto = U.aim; if (A) {
      const a = S.chars[A.actor]; if (a && a.scene === s.id) {
        const gt = A.act.target, r = E.rangeOf(w, a, A.act), z = a.size || 1;
        if (['single', 'multi', 'area', 'point'].includes(gt.mode) && !(gt.mode === 'area' && (gt.shape === 'cone' || gt.shape === 'linha'))) { g.strokeStyle = 'rgba(246,243,238,.75)'; g.lineWidth = 2 * px; g.setLineDash([.22, .14]); zone(g, s, a, r); g.stroke(); g.setLineDash([]) }
        const col = A.color || '#ffe28a'; if (A.areaCells) { if (s.free) { shape(g, s, { m: gt.mode, s: gt.shape || 'circulo', r: +gt.size || 1, w: +gt.width || 1, p: A.point, o: a }); g.fillStyle = rgba(col, .3); g.strokeStyle = rgba(col, .95); g.lineWidth = 2.5 * px; g.fill(); g.stroke() } else cells(A.areaCells, rgba(col, .3), rgba(col, .95)) } if (A.putCells && s.free && !A.pat) { const [q] = A.putCells; g.fillStyle = rgba(A.putColor || col, .5); g.strokeStyle = '#eef3fb'; g.lineWidth = 2.5 * px; g.beginPath(); g.arc(q[0] + .5, q[1] + .5, .42, 0, 7); g.fill(); g.stroke() } else if (A.putCells) cells(A.putCells, rgba(A.putColor || col, .5), '#eef3fb'); if (A.cells?.length) cells(A.cells, rgba(A.putColor || col, .6), '#eef3fb');
        for (const id in A.valid || {}) { const c = S.chars[id]; if (!c || !(gmv || v.see.has(id))) continue; const n = A.targets.filter((q: Solto) => q === id).length; if (n) ring(c, '#ff5a45', .1, null, .1); else if (!A.valid[id] && !A.areaCells) ring(c, rgba(col, .95), .06, [.2, .12], .1); const hot = hover?.id === id || n; if (hot) { const P = pos.get(id) || c, z2 = c.size || 1; if (A.valid[id]) label(g, A.valid[id], P.x + z2 / 2, P.y - .25, { bg: '#5b524a' }); else label(g, (A.info?.[id] || 'alvo') + (n > 1 ? ' ×' + n : ''), P.x + z2 / 2, P.y - .25, { bg: '#c22f1f', s: 14 }) } }
        if (A.areaCells) for (const id of A.targets) { const c = S.chars[id]; if (c && (gmv || v.see.has(id))) { ring(c, '#ff5a45', .09, null, .1); const P = pos.get(id) || c; label(g, A.info?.[id] || 'alvo', P.x + (c.size || 1) / 2, P.y - .25, { bg: '#c22f1f', s: 13 }) } }
      }
    }
    /* ferramentas do mestre */
    if (gmv && cur) {
      if (U.tool === 'parede') { g.fillStyle = '#8ab4ff'; g.beginPath(); g.arc(cur.vx, cur.vy, 5 * px, 0, 7); g.fill(); if (chain) { g.strokeStyle = '#8ab4ff'; g.lineWidth = 4 * px; g.beginPath(); g.moveTo(chain.x, chain.y); g.lineTo(cur.vx, cur.vy); g.stroke() } }
      if ((U.tool === 'porta') && cur.edge) { const e = cur.edge; g.strokeStyle = '#8ab4ff'; g.lineWidth = 6 * px; g.beginPath(); g.moveTo(e[0], e[1]); g.lineTo(e[2], e[3]); g.stroke() }
      if (U.tool === 'piso' || U.tool === 'bloco' || U.tool === 'borracha') { const l = brush(cur.cx, cur.cy); if (U.tool === 'piso' && U.opt.rect && paint) cells(rectCells(paint.x0, paint.y0, cur.cx, cur.cy), 'rgba(138,180,255,.3)', '#8ab4ff'); else cells(l, 'rgba(138,180,255,.22)', '#8ab4ff') }
    }
    return live
  }
  /* distância por extenso: com encaixe mostra casas e metros, sem encaixe só metros */
  M.num = (n: Solto) => String(Math.round(n * 10) / 10).replace('.', ',');
  M.far = (n: Solto) => scene()?.free ? M.dist(n) : M.num(n) + (Math.abs(n - 1) < .05 ? ' casa, ' : ' casas, ') + M.dist(n);
  M.dist = (n: Solto) => { const v = n * (+S.camp.cell || 1.5); return String(Math.round(v * 10) / 10).replace('.', ',') + ' ' + (S.camp.unit || 'm') };

  /* ---------- animações ---------- */
  const add = (dur: Solto, draw: Solto, o = {}) => new Promise<Solto>(r => { anims.push({ t0: performance.now(), dur: calm.matches ? Math.min(dur, 350) : dur, draw, end: r, ...o }); kick() });
  const at = (id: Solto) => { const c = S.chars[id], P = pos.get(id) || c; return P ? { x: P.x + (c?.size || 1) / 2, y: P.y + (c?.size || 1) / 2 } : null }; M.at = at;
  M.float = (id: Solto, txt: Solto, col: Solto, big: Solto) => { const p = at(id); if (!p || (S.chars[id] && !M.sees(id))) return; const off = (Math.random() - .5) * .4; add(1150, (g: Solto, k: Solto, z: Solto) => { const f = (big ? 32 : 23) / z, y = p.y - .25 - k * .95; g.globalAlpha = k > .65 ? 1 - (k - .65) / .35 : 1; const e = k < .12 ? .6 + k / .12 * .55 : k < .2 ? 1.15 - (k - .12) * 1.9 : 1; g.translate(p.x + off, y); g.scale(e, e); g.font = `${f}px "Alfa Slab One",serif`; g.textAlign = 'center'; g.lineJoin = 'round'; g.lineWidth = f * .26; g.strokeStyle = INK; g.strokeText(txt, 0, 0); g.fillStyle = col; g.fillText(txt, 0, 0) }) };
  /* efeitos visuais de ataque. Cada um: n (nome), t (grupo), cor (própria; sem ela vale a do tipo de dano), dur(d) em ms e
     draw(g, k de 0 a 1, c), com c = {p: origem, q: alvo, d: distância, an: ângulo, col: cor, r: números sorteados}.
     A ação guarda a escolha em "anim" (vazio = corte de perto, linha de longe) e a cor em "animCor". */
  const noMeio = (c: Solto, u: Solto) => ({ x: c.p.x + (c.q.x - c.p.x) * u, y: c.p.y + (c.q.y - c.p.y) * u }), fim = (k: Solto) => E.clamp((1 - k) * 3, 0, 1);
  const risca = (g: Solto, col: Solto, w: Solto, pts: Solto, borda = true) => { g.lineCap = g.lineJoin = 'round'; g.beginPath(); pts.forEach((p: Solto, i: Solto) => i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])); if (borda) { g.strokeStyle = INK; g.lineWidth = w + .09; g.stroke() } g.strokeStyle = col; g.lineWidth = w; g.stroke() };
  const bola = (g: Solto, x: Solto, y: Solto, r: Solto, col: Solto, a = 1) => { if (r <= 0 || a <= 0) return; const q = g.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, 'rgba(255,255,255,' + a + ')'); q.addColorStop(.35, rgba(col, a)); q.addColorStop(1, rgba(col, 0)); g.fillStyle = q; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill() };
  const onda = (g: Solto, x: Solto, y: Solto, r: Solto, col: Solto, a: Solto, w = .1) => { if (a <= 0) return; g.strokeStyle = rgba(col, a); g.lineWidth = w; g.beginPath(); g.arc(x, y, Math.max(0, r), 0, 7); g.stroke() };
  const noAlvo = (g: Solto, c: Solto) => { g.translate(c.q.x, c.q.y); g.rotate(c.an) };
  /* voa até o alvo na primeira parte (V) e bate na segunda */
  const V = .6, voa = (k: Solto, ida: Solto, bate: Solto) => k < V ? ida(k / V) : bate((k - V) / (1 - V)), durVoo = (d: Solto) => Math.min(520, 190 + d * 32) / V;
  const zigue = (c: Solto, vez: Solto, n = 7) => Array.from({ length: n + 1 }, (_, i) => { const p = noMeio(c, i / n), o = i && i < n ? (c.r[(i * 3 + vez * 5) % c.r.length] - .5) * .75 : 0; return [p.x - Math.sin(c.an) * o, p.y + Math.cos(c.an) * o] });
  const EFX: Solto = M.EFX = {
    corte: { n: 'Corte', t: 'Corpo a corpo', dur: () => 230, draw: (g: Solto, k: Solto, c: Solto) => { g.translate(c.q.x, c.q.y); g.rotate(c.an - .9 + k * 1.8); g.strokeStyle = c.col; g.lineWidth = .13 * (1 - k); g.lineCap = 'round'; g.beginPath(); g.arc(-.5, 0, .75, -.9, .9 * Math.min(1, k * 2)); g.stroke() } },
    cruz: { n: 'Corte duplo em X', t: 'Corpo a corpo', dur: () => 420, draw: (g: Solto, k: Solto, c: Solto) => { noAlvo(g, c); g.globalAlpha = fim(k); for (const [s, i] of [[1, 0], [-1, .3]]) { const u = E.clamp((k - i) / .3, 0, 1); if (u > 0) risca(g, c.col, .12 * (1 - k * .6), [[-.5, -.5 * s], [-.5 + u, (-.5 + u) * s]]) } } },
    estocada: { n: 'Estocada', t: 'Corpo a corpo', dur: () => 340, draw: (g: Solto, k: Solto, c: Solto) => { noAlvo(g, c); const u = k < .4 ? k / .4 : 1, x = -1.1 + u * 1.35; g.globalAlpha = fim(k); risca(g, c.col, .09, [[x - .8, 0], [x, 0]]); g.fillStyle = c.col; g.strokeStyle = INK; g.lineWidth = .04; g.beginPath(); g.moveTo(x + .22, 0); g.lineTo(x - .1, -.13); g.lineTo(x - .1, .13); g.closePath(); g.fill(); g.stroke(); if (k > .4) onda(g, .15, 0, (k - .4) * .9, c.col, 1 - k, .07) } },
    pancada: { n: 'Pancada', t: 'Corpo a corpo', dur: () => 430, draw: (g: Solto, k: Solto, c: Solto) => { noAlvo(g, c); onda(g, 0, 0, .1 + k * .75, c.col, 1 - k, .16 * (1 - k) + .02); const e = k < .25 ? k / .25 : 1; g.globalAlpha = fim(k); g.fillStyle = c.col; g.strokeStyle = INK; g.lineWidth = .05; g.beginPath(); for (let i = 0; i < 16; i++) { const a = i * Math.PI / 8, r = (i % 2 ? .2 : .38 + c.r[i] * .16) * e; g.lineTo(Math.cos(a) * r, Math.sin(a) * r) } g.closePath(); g.fill(); g.stroke() } },
    garras: { n: 'Garras', t: 'Corpo a corpo', dur: () => 440, draw: (g: Solto, k: Solto, c: Solto) => { noAlvo(g, c); g.rotate(.5); g.globalAlpha = fim(k); for (let i = -1; i <= 1; i++) { const u = E.clamp((k - (i + 1) * .08) / .35, 0, 1); if (!u) continue; const l = []; for (let j = 0; j <= 8; j++) { const v = j / 8 * u; l.push([i * .24 + Math.sin(v * Math.PI) * .12, -.55 + v * 1.1]) } risca(g, c.col, .09 * (1 - k * .4), l) } } },
    mordida: { n: 'Mordida', t: 'Corpo a corpo', dur: () => 460, draw: (g: Solto, k: Solto, c: Solto) => { g.translate(c.q.x, c.q.y); const a = k < .45 ? .55 * (1 - k / .45) : 0; g.globalAlpha = fim(k); g.fillStyle = c.col; g.strokeStyle = INK; g.lineWidth = .04; for (const s of [-1, 1]) { g.beginPath(); g.moveTo(-.5, s * (a + .36)); for (let i = 0; i < 4; i++) { g.lineTo(-.5 + i * .25 + .125, s * (a - .04)); g.lineTo(-.5 + (i + 1) * .25, s * (a + .26)) } g.lineTo(.5, s * (a + .36)); g.quadraticCurveTo(0, s * (a + .56), -.5, s * (a + .36)); g.fill(); g.stroke() } } },
    linha: { n: 'Linha', t: 'À distância', dur: (d: Solto) => Math.min(420, 120 + d * 28), draw: (g: Solto, k: Solto, c: Solto) => { const a = noMeio(c, Math.max(0, k - .22)), b = noMeio(c, k); g.strokeStyle = INK; g.lineCap = 'round'; g.lineWidth = .22; g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(b.x, b.y); g.stroke(); g.strokeStyle = c.col; g.lineWidth = .11; g.stroke() } },
    flecha: { n: 'Flecha', t: 'À distância', dur: durVoo, draw: (g: Solto, k: Solto, c: Solto) => { const b = noMeio(c, Math.min(1, k / V)); g.translate(b.x, b.y); g.rotate(c.an + (k > V ? Math.sin((k - V) * 60) * .12 * (1 - k) : 0)); g.globalAlpha = fim(k); risca(g, '#c99b62', .05, [[-.75, 0], [0, 0]]); for (const s of [-1, 1]) risca(g, c.col, .05, [[-.62, 0], [-.8, s * .12]], false); g.fillStyle = '#eef3fb'; g.strokeStyle = INK; g.lineWidth = .035; g.beginPath(); g.moveTo(.16, 0); g.lineTo(-.08, -.1); g.lineTo(-.08, .1); g.closePath(); g.fill(); g.stroke() } },
    tiro: { n: 'Tiro', t: 'À distância', cor: '#ffd166', dur: (d: Solto) => Math.min(420, 240 + d * 14), draw: (g: Solto, k: Solto, c: Solto) => { if (k < .35) { const x = c.p.x + Math.cos(c.an) * .45, y = c.p.y + Math.sin(c.an) * .45; bola(g, x, y, .5 * (1 - k), c.col, 1 - k / .35) } if (k < .5) { const a = noMeio(c, Math.max(0, k * 2 - .18)), b = noMeio(c, k * 2); risca(g, c.col, .06, [[a.x, a.y], [b.x, b.y]]) } else { const e = (k - .5) * 2; for (let i = 0; i < 6; i++) { const a = c.an + Math.PI + (c.r[i] - .5) * 2.4, r = e * .7; risca(g, rgba(c.col, 1 - e), .05, [[c.q.x + Math.cos(a) * r * .5, c.q.y + Math.sin(a) * r * .5], [c.q.x + Math.cos(a) * r, c.q.y + Math.sin(a) * r]], false) } } } },
    arremesso: { n: 'Arma arremessada', t: 'À distância', dur: durVoo, draw: (g: Solto, k: Solto, c: Solto) => { const b = noMeio(c, Math.min(1, k / V)); g.translate(b.x, b.y); g.rotate(c.an + Math.min(k, V) * 22); g.globalAlpha = fim(k); risca(g, '#a9774a', .08, [[-.34, 0], [.3, 0]]); g.fillStyle = c.col; g.strokeStyle = INK; g.lineWidth = .045; g.beginPath(); g.moveTo(.12, -.05); g.quadraticCurveTo(.05, -.32, .14, -.36); g.quadraticCurveTo(.4, -.28, .38, -.05); g.closePath(); g.fill(); g.stroke() } },
    fogo: { n: 'Bola de fogo', t: 'Magia', cor: '#ff7a2f', dur: (d: Solto) => durVoo(d) + 120, draw: (g: Solto, k: Solto, c: Solto) => voa(k, (u: Solto) => { for (let i = 7; i >= 0; i--) { const b = noMeio(c, Math.max(0, u - i * .035)); bola(g, b.x + (c.r[i] - .5) * .03 * i, b.y + (c.r[i + 8] - .5) * .03 * i, .4 - i * .035, i > 3 ? '#ff3b1f' : c.col, 1 - i * .11) } }, (e: Solto) => { bola(g, c.q.x, c.q.y, .4 + e * .9, c.col, 1 - e); onda(g, c.q.x, c.q.y, .2 + e * .9, '#ffd166', 1 - e, .1); for (let i = 0; i < 9; i++) { const a = i * .7 + c.r[i], r = .2 + e * (.6 + c.r[i + 9] * .5); bola(g, c.q.x + Math.cos(a) * r, c.q.y + Math.sin(a) * r - e * .2, .16 * (1 - e), c.col, 1 - e) } }) },
    gelo: { n: 'Estilhaço de gelo', t: 'Magia', cor: '#8fdcff', dur: (d: Solto) => durVoo(d) + 80, draw: (g: Solto, k: Solto, c: Solto) => { const caco = (x: Solto, y: Solto, a: Solto, z: Solto, al: Solto) => { g.save(); g.translate(x, y); g.rotate(a); g.globalAlpha = al; g.fillStyle = c.col; g.strokeStyle = INK; g.lineWidth = .035; g.beginPath(); g.moveTo(z, 0); g.lineTo(0, -z * .32); g.lineTo(-z * .7, 0); g.lineTo(0, z * .32); g.closePath(); g.fill(); g.stroke(); g.restore() }; voa(k, (u: Solto) => { const b = noMeio(c, u); bola(g, b.x, b.y, .42, c.col, .45); caco(b.x, b.y, c.an, .42, 1) }, (e: Solto) => { onda(g, c.q.x, c.q.y, .2 + e * .6, c.col, 1 - e, .08); for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4 + c.r[i] * .5, r = .12 + e * .7; caco(c.q.x + Math.cos(a) * r, c.q.y + Math.sin(a) * r, a, .24 * (1 - e * .5), 1 - e) } }) } },
    raio: { n: 'Relâmpago', t: 'Magia', cor: '#9fc4ff', dur: () => 480, draw: (g: Solto, k: Solto, c: Solto) => { const vez = Math.floor(k * 5), l = zigue(c, vez); g.globalAlpha = fim(k); risca(g, rgba(c.col, .35), .34, l, false); risca(g, c.col, .12, l); risca(g, '#ffffff', .045, l, false); bola(g, c.q.x, c.q.y, .55, c.col, .8) } },
    feixe: { n: 'Feixe contínuo', t: 'Magia', cor: '#c08bff', dur: () => 560, draw: (g: Solto, k: Solto, c: Solto) => { const b = noMeio(c, Math.min(1, k * 4)), w = .2 * Math.min(1, (1 - k) * 3) * (1 + Math.sin(k * 50) * .12), l = [[c.p.x, c.p.y], [b.x, b.y]]; risca(g, rgba(c.col, .3), w * 2.4, l, false); risca(g, c.col, w, l, false); risca(g, '#ffffff', w * .4, l, false); if (k > .25) bola(g, c.q.x, c.q.y, .6 * fim(k), c.col, .9) } },
    misseis: { n: 'Mísseis mágicos', t: 'Magia', cor: '#b792ff', dur: (d: Solto) => durVoo(d) + 200, draw: (g: Solto, k: Solto, c: Solto) => { for (let i = 0; i < 3; i++) { const u = (k - i * .12) / .62; if (u <= 0) continue; if (u < 1) for (let j = 4; j >= 0; j--) { const v = Math.max(0, u - j * .04), b = noMeio(c, v), o = Math.sin(v * Math.PI) * (i - 1 || .35) * .8; bola(g, b.x - Math.sin(c.an) * o, b.y + Math.cos(c.an) * o, .24 - j * .03, c.col, 1 - j * .18) } else { const e = Math.min(1, (u - 1) * 3); onda(g, c.q.x + (i - 1) * .15, c.q.y, .1 + e * .45, c.col, 1 - e, .07) } } } },
    veneno: { n: 'Ácido ou veneno', t: 'Magia', cor: '#8fd14f', dur: (d: Solto) => durVoo(d) + 220, draw: (g: Solto, k: Solto, c: Solto) => { const gota = (x: Solto, y: Solto, r: Solto, a: Solto) => { g.globalAlpha = a; g.fillStyle = c.col; g.strokeStyle = INK; g.lineWidth = .035; g.beginPath(); g.arc(x, y, Math.max(0, r), 0, 7); g.fill(); g.stroke() }; voa(k, (u: Solto) => { for (let i = 3; i >= 0; i--) { const v = Math.max(0, u - i * .06), b = noMeio(c, v); gota(b.x, b.y - Math.sin(v * Math.PI) * .5, .2 - i * .04, 1) } }, (e: Solto) => { for (let i = 0; i < 10; i++) { const a = c.r[i] * 6.28, r = .15 + c.r[i + 10] * .45; gota(c.q.x + Math.cos(a) * r, c.q.y + Math.sin(a) * r - e * .35 * c.r[i], (.07 + c.r[i + 5] * .1) * (1 - e * .6), 1 - e) } }) } },
    sombra: { n: 'Sombras', t: 'Magia', cor: '#7b4fd0', dur: () => 720, draw: (g: Solto, k: Solto, c: Solto) => { const e = Math.min(1, k * 2.2); g.translate(c.q.x, c.q.y); g.globalAlpha = fim(k); const q = g.createRadialGradient(0, 0, 0, 0, 0, .8); q.addColorStop(0, 'rgba(8,4,20,.8)'); q.addColorStop(1, 'rgba(8,4,20,0)'); g.fillStyle = q; g.beginPath(); g.arc(0, 0, .8, 0, 7); g.fill(); for (let i = 0; i < 7; i++) { const a0 = i * .9 + c.r[i], l = []; for (let j = 0; j <= 8; j++) { const r = .95 - j / 8 * .85 * e, a = a0 + j * .16 + k * 1.5; l.push([Math.cos(a) * r, Math.sin(a) * r]) } risca(g, c.col, .08, l) } } },
    luz: { n: 'Luz sagrada', t: 'Magia', cor: '#ffe28a', dur: () => 720, draw: (g: Solto, k: Solto, c: Solto) => { const w = .42 * Math.min(1, k * 5) * fim(k), x = c.q.x, y = c.q.y, q = g.createLinearGradient(0, y - 3, 0, y + .4); q.addColorStop(0, rgba(c.col, 0)); q.addColorStop(1, rgba(c.col, .85)); g.fillStyle = q; g.beginPath(); g.moveTo(x - w * .6, y - 3); g.lineTo(x + w * .6, y - 3); g.lineTo(x + w, y + .3); g.lineTo(x - w, y + .3); g.closePath(); g.fill(); bola(g, x, y, .7 * fim(k), c.col, .8); onda(g, x, y, .2 + k * .8, c.col, 1 - k, .08) } },
    nada: { n: 'Sem animação', t: 'Outros', dur: () => 0, draw: () => { } }
  };
  /* o que a ação mostra de verdade: a escolha dela, ou corte/linha conforme a distância */
  const efx = M.efx = (id: Solto) => Object.hasOwn(EFX, id || '') ? EFX[id] : M.vfx?.efx(id) || null;
  const qualEfx = M.qualEfx = (kind: Solto, d: Solto) => efx(kind) ? kind : d < 2.3 ? 'corte' : 'linha';
  M.corEfx = (kind: Solto, cor: Solto, dano: Solto) => /^#[0-9a-f]{6}$/i.test(cor || '') ? cor : efx(kind)?.cor || dano || '#eef3fb';
  const ctxEfx = (p: Solto, q: Solto, col: Solto) => ({ p, q, col, d: Math.hypot(q.x - p.x, q.y - p.y), an: Math.atan2(q.y - p.y, q.x - p.x), r: Array.from({ length: 24 }, Math.random) });
  M.shot = (a: Solto, b: Solto, col: Solto, kind: Solto, sp = 1) => {
    const p = at(a), q = at(b); if (!p || !q || (S.chars[a] && !M.sees(a) && S.chars[b] && !M.sees(b))) return Promise.resolve(); const c = ctxEfx(p, q, col), x = efx(qualEfx(kind, c.d)), ms = x.dur(c.d) * sp;
    return ms ? add(ms, (g: Solto, k: Solto) => x.draw(g, k, c)) : Promise.resolve()
  };
  /* prévia no editor de ações: repete o efeito entre duas peças enquanto o quadro estiver na tela. le() devolve {anim, col, perto} */
  M.previaEfx = (tela: Solto, le: Solto) => {
    const g = tela.getContext('2d'), Z = 48; let t0 = 0, c: Solto = null, x: Solto = null, ms = 0, chave = '';
    const passo = (t: Solto) => {
      if (!tela.isConnected) return; const o = le(), nova = o.anim + o.perto + o.col;
      if (nova !== chave || t - t0 > ms + 650) { chave = nova; t0 = t; const id = qualEfx(o.anim, o.perto ? 1 : 5), ef = efx(id), perto = o.anim && Object.hasOwn(EFX, o.anim) ? ef.t === 'Corpo a corpo' : o.perto; c = ctxEfx({ x: perto ? 2.6 : .8, y: 1.1 }, { x: perto ? 3.7 : 5.5, y: 1.1 }, o.col); x = ef; ms = x.dur(c.d) }
      g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = '#16203a'; g.fillRect(0, 0, tela.width, tela.height); g.scale(Z, Z);
      for (const [p, cor] of [[c.p, '#6ea8fe'], [c.q, '#ff8a75']]) { g.fillStyle = INK; g.beginPath(); g.arc(p.x, p.y, .44, 0, 7); g.fill(); g.fillStyle = cor; g.beginPath(); g.arc(p.x, p.y, .38, 0, 7); g.fill() }
      const k = calm.matches ? .5 : (t - t0) / (ms || 1); if (k >= 0 && k < 1) { g.save(); x.draw(g, k, c); g.restore() }
      calm.matches ? setTimeout(() => passo(performance.now()), 400) : requestAnimationFrame(passo)
    };
    setTimeout(() => passo(performance.now()))
  };
  M.flash = (cells: Solto, col: Solto, sh: Solto) => add(520, (g: Solto, k: Solto) => { if (sh && scene()?.free) { shape(g, scene(), sh); g.fillStyle = rgba(col, .55 * (1 - k)); g.fill(); return } g.fillStyle = rgba(col, .55 * (1 - k)); g.beginPath(); for (const [x, y] of cells) g.rect(x, y, 1, 1); g.fill() });
  /* efeito em área: a onda sai do centro (ou de quem usou, em cones, linhas e auras) e deixa faíscas subindo */
  M.area = (cells: Solto, col: Solto, an: Solto, sh: Solto) => {
    const s = scene(); if (!s || !cells?.length || calm.matches) return M.flash(cells || [], col, sh);
    let cx = 0, cy = 0; for (const [x, y] of cells) { cx += x + .5; cy += y + .5 } cx /= cells.length; cy /= cells.length;
    const o = an?.o ? G.center(an.o) : null, reta = an?.s === 'cone' || an?.s === 'linha', longe = o && (an.m === 'around' || reta), ox = longe ? o.x : cx, oy = longe ? o.y : cy;
    const ds = cells.map(([x, y]: Solto) => Math.hypot(x + .5 - ox, y + .5 - oy)), mx = Math.max(.8, ...ds);
    const parts = Array.from({ length: Math.min(28, 6 + cells.length * 2) }, () => { const c = cells[Math.floor(Math.random() * cells.length)]; return { x: c[0] + Math.random(), y: c[1] + Math.random(), v: .5 + Math.random() * .9, r: .05 + Math.random() * .07, d: Math.random() * .35 } });
    return add(900, (g: Solto, k: Solto) => {
      const fr = k * 1.5;
      if (sh && s.free) { shape(g, s, sh); g.fillStyle = rgba(col, .5 * Math.max(0, 1 - k * 1.2)); g.fill() }
      else for (let i = 0; i < cells.length; i++) { const q = fr - ds[i] / mx; if (q < 0) continue; const a = q < .15 ? q / .15 : Math.max(0, 1 - (q - .15) / .85); if (a <= 0) continue; g.fillStyle = rgba(col, .6 * a); g.fillRect(cells[i][0], cells[i][1], 1, 1) }
      if (k < .75 && !reta) { g.strokeStyle = rgba(col, .9 * (1 - k / .75)); g.lineWidth = .14; g.beginPath(); g.arc(ox, oy, Math.min(1, k / .75) * mx * 1.05 + .1, 0, 7); g.stroke() }
      for (const p of parts) { const q = (k - p.d) / (1 - p.d); if (q < 0 || q > 1) continue; g.fillStyle = rgba(col, 1 - q); g.beginPath(); g.arc(p.x, p.y - q * p.v, p.r * (1 - q * .5), 0, 7); g.fill() }
    })
  };
  /* golpe que acerta: riscos saindo da peça. cura: cruzinhas subindo */
  M.burst = (id: Solto, col: Solto) => { const p = at(id); if (!p || calm.matches || (S.chars[id] && !M.sees(id))) return; const n = 9, a0 = Math.random() * 6.3; add(380, (g: Solto, k: Solto) => { g.strokeStyle = rgba(col, 1 - k); g.lineWidth = .09 * (1 - k) + .02; g.lineCap = 'round'; g.beginPath(); for (let i = 0; i < n; i++) { const a = a0 + i * 6.283 / n, r1 = .25 + k * .55, r2 = r1 + .28 * (1 - k); g.moveTo(p.x + Math.cos(a) * r1, p.y + Math.sin(a) * r1); g.lineTo(p.x + Math.cos(a) * r2, p.y + Math.sin(a) * r2) } g.stroke() }) };
  M.sparkle = (id: Solto, col: Solto) => { const p = at(id); if (!p || calm.matches || (S.chars[id] && !M.sees(id))) return; const l = Array.from({ length: 8 }, () => ({ x: (Math.random() - .5) * .9, y: (Math.random() - .2) * .6, d: Math.random() * .4, s: .09 + Math.random() * .08 })); add(1000, (g: Solto, k: Solto) => { g.strokeStyle = rgba(col, 1); g.lineCap = 'round'; g.lineWidth = .05; for (const q of l) { const u = (k - q.d) / (1 - q.d); if (u < 0 || u > 1) continue; g.globalAlpha = 1 - u; const x = p.x + q.x, y = p.y + q.y - u * .8, z = q.s * (1 - u * .4); g.beginPath(); g.moveTo(x - z, y); g.lineTo(x + z, y); g.moveTo(x, y - z); g.lineTo(x, y + z); g.stroke() } }) };
  M.shake = () => { if (!calm.matches) add(260, null, { shake: true }) };
  M.ping = (x: Solto, y: Solto, col: Solto) => add(1700, (g: Solto, k: Solto) => { for (let i = 0; i < 3; i++) { const q = (k * 2.2 - i * .3); if (q < 0 || q > 1) continue; g.strokeStyle = rgba(col, 1 - q); g.lineWidth = .1; g.beginPath(); g.arc(x, y, .2 + q * 1.6, 0, 7); g.stroke() } g.fillStyle = rgba(col, 1 - k); g.beginPath(); g.arc(x, y, .16, 0, 7); g.fill() });

  /* ---------- entrada ---------- */
  let hover: Solto = null, drag: Solto = null, cur: Solto = null, chain: Solto = null, meas: Solto = null, paint: Solto = null, hoverT = 0; M.reset = () => { chain = null; meas = null; paint = null; risco = null; kick() }; M.pilha = (x: Solto, y: Solto) => pilha(x, y);
  const ptrs = new Map<Solto, Solto>(); let pinch: Solto = null, space = false, longT: Solto = 0;
  /* peças empilhadas em alturas diferentes: vale a escolhida; senão, a mais alta. Clicar de novo passa para a de baixo */
  const pilha = (x: Solto, y: Solto) => onScene().filter((c: Solto) => M.sees(c.id) && x >= c.x && y >= c.y && x < c.x + (c.size || 1) && y < c.y + (c.size || 1)).sort((a: Solto, b: Solto) => (a.down ? 1 : 0) - (b.down ? 1 : 0) || (+b.alt || 0) - (+a.alt || 0) || (a.size || 1) - (b.size || 1));
  const pick = (x: Solto, y: Solto) => { const l = pilha(x, y); return (l.some((c: Solto) => c.alt) && l.find((c: Solto) => c.id === U.sel)) || l[0] || null };
  const troca = (id: Solto, p: Solto) => { const l = pilha(p.x, p.y), i = l.findIndex((c: Solto) => c.id === U.sel); return i >= 0 && l.length > 1 && l.some((c: Solto) => c.alt) ? (l[(i + 1) % l.length] as Solto).id : id };
  const segD: Solto = (w: Solto, x: Solto, y: Solto) => { const dx = w.x2 - w.x1, dy = w.y2 - w.y1, q = E.clamp(((x - w.x1) * dx + (y - w.y1) * dy) / (dx * dx + dy * dy || 1), 0, 1); return Math.hypot(w.x1 + dx * q - x, w.y1 + dy * q - y) };
  const edgeAt = (x: Solto, y: Solto) => { const cx = Math.floor(x), cy = Math.floor(y), fx = x - cx, fy = y - cy, o = [[fy, [cx, cy, cx + 1, cy]], [1 - fy, [cx, cy + 1, cx + 1, cy + 1]], [fx, [cx, cy, cx, cy + 1]], [1 - fx, [cx + 1, cy, cx + 1, cy + 1]]]; return o.sort((a, b) => (a[0] as Solto) - (b[0] as Solto))[0][1] };
  /* tira uma borda de 1 casa das paredes retas que passam por ela */
  const cut = (walls: Solto, e: Solto) => { const o = []; for (const w of walls) { const hz = w.y1 === w.y2 && e[1] === e[3] && w.y1 === e[1], vt = w.x1 === w.x2 && e[0] === e[2] && w.x1 === e[0]; if (!hz && !vt) { o.push(w); continue } const k = hz ? 'x' : 'y', a = Math.min(w[k + 1], w[k + 2]), b = Math.max(w[k + 1], w[k + 2]), p = hz ? e[0] : e[1], q = p + 1; if (q <= a || p >= b) { o.push(w); continue } const mk = (u: Solto, v: Solto) => hz ? { ...w, x1: u, x2: v } : { ...w, y1: u, y2: v }; if (p > a) o.push(mk(a, p)); if (q < b) o.push(mk(q, b)) } return o };
  const brush = (x: Solto, y: Solto) => { const n = U.opt.brush, o = [], k = Math.floor((n - 1) / 2), s = scene(); for (let j = 0; j < n; j++)for (let i = 0; i < n; i++) { const u = x - k + i, v = y - k + j; if (u >= 0 && v >= 0 && u < s.w && v < s.h) o.push([u, v]) } return o };
  const rectCells = (a: Solto, b: Solto, c: Solto, d: Solto) => { const o = [], s = scene(); for (let y = Math.max(0, Math.min(b, d)); y <= Math.min(s.h - 1, Math.max(b, d)); y++)for (let x = Math.max(0, Math.min(a, c)); x <= Math.min(s.w - 1, Math.max(a, c)); x++)o.push([x, y]); return o };
  const setTiles = (l: Solto) => { const s = scene(), t = s.tiles.slice(); for (const [x, y] of l) t[y] = (t[y] || '').padEnd(s.w, '.').slice(0, x) + U.opt.tile + (t[y] || '').padEnd(s.w, '.').slice(x + 1); return t };
  function stroke(l: Solto) {
    const s = scene(); if (U.tool === 'piso') paint.tiles = S.scenes[s.id].tiles = (() => { const t = (paint.tiles || s.tiles).slice(); for (const [x, y] of l) t[y] = t[y].slice(0, x) + U.opt.tile + t[y].slice(x + 1); return t })();
    else { const k = new Set<Solto>(l.map((c: Solto) => c.join())), b = (paint.blocks || s.blocks || []).filter((q: Solto) => !k.has(q.x + ',' + q.y)); if (U.tool === 'bloco') for (const [x, y] of l) b.push({ x, y, k: U.opt.kind }); paint.blocks = S.scenes[s.id].blocks = b } M.touch()
  }
  const canDoor = (w: Solto) => U.gm && !U.view || ((!w.locked) && (M.viewers() || []).some((c: Solto) => U.can(c) && Math.hypot(G.center(c).x - (w.x1 + w.x2) / 2, G.center(c).y - (w.y1 + w.y2) / 2) <= 1.9 + (c.size || 1) / 2));
  function where(e: Solto) { const r = cv.getBoundingClientRect(), px = e.clientX - r.left, py = e.clientY - r.top, x = wx(px), y = wy(py); return { px, py, x, y, shift: e.shiftKey, cx: Math.floor(x), cy: Math.floor(y), ax: scene()?.free ? Math.round((x - .5) * 100) / 100 : Math.floor(x), ay: scene()?.free ? Math.round((y - .5) * 100) / 100 : Math.floor(y), vx: e.shiftKey ? Math.round(x * 4) / 4 : Math.round(x), vy: e.shiftKey ? Math.round(y * 4) / 4 : Math.round(y), edge: edgeAt(x, y) } }
  /* alças da peça escolhida: canto de baixo muda o tamanho (mestre), bolinha de cima gira */
  const alcas = () => {
    const l = U.selec?.() || [], c = l.length === 1 && S.chars[l[0]]; if (!c || U.tool !== 'cursor' || U.aim || !U.can(c) || !M.sees(c.id) || cam.z * (c.size || 1) < 20) return null; const d = comPrev(c), z = d.size || 1, a = (+d.rot || 0) * Math.PI / 180, R = z / 2 + 26 / cam.z;
    return { c: d, tam: U.gm && !U.view ? { x: d.x + z, y: d.y + z } : null, giro: { x: d.x + z / 2 + Math.sin(a) * R, y: d.y + z / 2 - Math.cos(a) * R } }
  };
  /* a peça como fica enquanto a alça é arrastada, antes de gravar */
  const comPrev = (c: Solto) => drag && drag.id === c.id && (drag.k === 'tam' || drag.k === 'giro') ? { ...c, [drag.k === 'tam' ? 'size' : 'rot']: drag.v } : c;
  const pegaAlca = (p: Solto, toque?: Solto) => { const a = alcas(), r = (toque ? 20 : 11) / cam.z, perto = (q: Solto) => q && Math.hypot(p.x - q.x, p.y - q.y) <= r; return !a ? null : perto(a.giro) ? { k: 'giro', id: a.c.id, v: +a.c.rot || 0 } : perto(a.tam) ? { k: 'tam', id: a.c.id, v: a.c.size || 1 } : null };
  /* move várias peças juntas. O mestre leva todas; na mão do jogador cada uma segue as regras dela */
  let levando = false; M.moveGrupo = async (ids: Solto, dx: Solto, dy: Solto) => {
    if (levando || (!dx && !dy)) return; levando = true; let nao = 0; try {
      await S.junta(async () => {
        const gm = U.gm && !U.view, l = ids.map((i: Solto) => S.chars[i]).filter(Boolean).sort((a: Solto, b: Solto) => (b.x - a.x) * dx + (b.y - a.y) * dy);
        for (const { id } of l) {
          const c = S.chars[id], s = c && S.scenes[c.scene]; if (!s) continue; const w = S.world(), n = (v: Solto) => s.free ? Math.round(v * 100) / 100 : Math.round(v), x = n(c.x + dx), y = n(c.y + dy), mt = E.metricOf(w, s.id), cb = S.camp.combat, inC = cb?.on && cb.order.some((o: Solto) => o.id === id);
          if (!gm && (E.flag(w, c, 'root') || (inC && S.camp.settings?.turns !== false && E.turnId(w) !== id))) { nao++; continue }
          const o = Object.values<Solto>(S.chars).filter((q: Solto) => q.scene === s.id && !q.tpl && q.id !== id && !q.down && !G.vgap(c, q) && (gm || M.sees(q.id))).map((q: Solto) => ({ x: q.x, y: q.y, size: q.size, block: E.rel(w, c, q) === 'enemy' || q.kind === 'objeto' ? 1 : 0 })); let way = null;
          if (s.free) { const k = G.freeWalk(s, S.camp.kinds, c, o, mt); way = k.free(x, y) && k.route(x, y) || null } else { const R = G.reach(s, S.camp.kinds, c, o, 999, false, mt, +c.turn?.diag || 0); way = R.can(x, y) ? R.path(x, y) : null }
          if (!gm && (!way?.length || (inC && S.camp.settings?.moves !== false && E.pathCost(w, c, way).cost > E.moveLeft(w, c) + 1e-6))) { nao++; continue }
          await U.doMove(id, way?.length ? way : [[x, y]], !way?.length)
        }
      })
    } finally { levando = false }
    if (nao) U.toast(nao > 1 ? nao + ' peças não puderam ir até lá.' : 'Uma peça não pôde ir até lá.')
  };
  M.limitaGrupo = (l: Solto, dx: Solto, dy: Solto) => { const s = scene(); for (const c of l) { dx = E.clamp(dx, -c.x, s.w - (c.size || 1) - c.x); dy = E.clamp(dy, -c.y, s.h - (c.size || 1) - c.y) } return [dx, dy] };
  M.sobre = () => hover && S.chars[hover.id] ? hover.id : null;
  M.arrasta = () => !!drag || levando;
  function down(e: Solto) {
    const p = where(e); cur = p; cv.setPointerCapture?.(e.pointerId); ptrs.set(e.pointerId, p); U.onTouch?.();
    if (ptrs.size === 2) { clearTimeout(longT); const [a, b] = [...ptrs.values()]; pinch = { d: Math.hypot(a.px - b.px, a.py - b.py), mx: (a.px + b.px) / 2, my: (a.py + b.py) / 2 }; if (apagados) desUp(); drag = null; paint = null; risco = null; return }
    if (ptrs.size > 2) return; const s = scene(); if (!s) return; const start = { px: p.px, py: p.py, cx0: cam.x, cy0: cam.y };
    if (e.button === 1 || e.button === 2 || space) { drag = { k: 'pan', ...start, btn: e.button }; return }
    if (e.altKey) { sinal(p.x, p.y, e.shiftKey); return }
    clearTimeout(longT); if (e.pointerType === 'touch' && U.tool === 'cursor' && !U.aim) longT = setTimeout(() => { if (drag && !drag.moved) { sinal(p.x, p.y); drag = null } }, 600);
    const gm = U.gm && !U.view;
    if (U.aim) { drag = { k: 'aim', ...start }; U.aimHover?.(p); return }
    switch (U.tool) {
      case 'regua': meas = { x1: p.ax, y1: p.ay, x2: p.ax, y2: p.ay }; drag = { k: 'meas' }; break;
      case 'sinal': sinal(p.x, p.y, e.shiftKey); break;
      case 'desenho': desDown(s, p); break;
      case 'vfx': drag = { k: 'vfx', ...start, x0: p.x, y0: p.y }; break;
      case 'parede': if (gm) { if (chain && (chain.x !== p.vx || chain.y !== p.vy)) { S.patch('scene', s.id, { walls: [...(s.walls || []), { x1: chain.x, y1: chain.y, x2: p.vx, y2: p.vy, t: 'parede' }] }); chain = { x: p.vx, y: p.vy } } else if (chain) chain = null; else chain = { x: p.vx, y: p.vy } } break;
      case 'porta': if (gm) { const q: Solto = p.edge; const had = (s.walls || []).find((w: Solto) => w.t === U.opt.door && segD(w, (q[0] + q[2]) / 2, (q[1] + q[3]) / 2) < .05 && Math.abs(w.x2 - w.x1) + Math.abs(w.y2 - w.y1) < 1.1); const walls = cut(s.walls || [], q); walls.push({ x1: q[0], y1: q[1], x2: q[2], y2: q[3], t: had ? 'parede' : U.opt.door, open: false }); S.patch('scene', s.id, { walls }) } break;
      case 'luz': if (gm) { const l = (s.lights || []).find((q: Solto) => Math.hypot(q.x - p.x, q.y - p.y) < .45); if (l) { U.opt.lightId = l.id; drag = { k: 'light', id: l.id, l0: s.lights }; U.onTool?.() } else { const n = { id: E.rid(), x: Math.floor(p.x) + .5, y: Math.floor(p.y) + .5, ...U.opt.light, on: true }; S.patch('scene', s.id, { lights: [...(s.lights || []), n] }); U.opt.lightId = n.id; U.onTool?.() } } break;
      case 'camada': if (gm) {
        const l = camadas(s), at = l.find((q: Solto) => q.id === (U.opt as Solto).camada && +q.w > 0), ba = at && camBox(s, at), dentro = (q: Solto) => { const b = camBox(s, q); return p.x >= b.x && p.y >= b.y && p.x <= b.x + b.w && p.y <= b.y + b.h }, al = 16 / cam.z;
        if (ba && Math.abs(p.x - ba.x - ba.w) < al && Math.abs(p.y - ba.y - ba.h) < al) { drag = { k: 'camada', id: at.id, tam: true, b: ba, b0: ba, x0: p.x, y0: p.y }; break }
        const a = at && dentro(at) ? at : l.filter((q: Solto) => +q.w > 0 && q.on !== false && dentro(q)).pop(); if (a) { if (a.id !== (U.opt as Solto).camada) { (U.opt as Solto).camada = a.id; U.onTool?.() } const b = camBox(s, a); drag = { k: 'camada', id: a.id, b, b0: b, x0: p.x, y0: p.y }; break }
      }
        drag = { k: 'pan', ...start }; break;
      case 'piso': case 'bloco': case 'borracha': if (gm) {
        if (U.tool === 'borracha') { const l = (s.lights || []).find((q: Solto) => Math.hypot(q.x - p.x, q.y - p.y) < .4); if (l) { S.patch('scene', s.id, { lights: s.lights.filter((q: Solto) => q !== l) }); break } const w = (s.walls || []).map((q: Solto) => [segD(q, p.x, p.y), q]).sort((a: Solto, b: Solto) => a[0] - b[0])[0], hasB = (s.blocks || []).some((b: Solto) => b.x === p.cx && b.y === p.cy); if (w && w[0] < .22 && !(hasB && w[0] > .12)) { const q = w[1], ax = q.x1 === q.x2 || q.y1 === q.y2, u = ax ? cut([q], p.edge) : []; S.patch('scene', s.id, { walls: [...s.walls.filter((z: Solto) => z !== q), ...u] }); break } }
        paint = { x0: p.cx, y0: p.cy, sid: s.id, ot: s.tiles, ob: s.blocks }; drag = { k: 'paint' }; if (!(U.tool === 'piso' && U.opt.rect)) stroke(brush(p.cx, p.cy))
      } break;
      default: {
        const al = pegaAlca(p, e.pointerType === 'touch'); if (al) { drag = al; break } const c: Solto = pick(p.x, p.y), soma = e.shiftKey || e.ctrlKey || e.metaKey, laco = { ...start, x0: p.x, y0: p.y, soma };
        if (soma && c && U.can(c)) { drag = { k: 'marca', id: c.id, ...laco }; break }
        const sl = U.selec?.() || []; if (c && sl.length > 1 && sl.includes(c.id)) { drag = { k: 'grupo', id: c.id, l: sl, ...laco, dx: 0, dy: 0 }; break }
        if (c && (U.can(c)) && !(E.flag(S.world(), c, 'root') && !gm)) {
          const w = S.world(), cb = S.camp.combat, inC = cb?.on && cb.order.some((o: Solto) => o.id === c.id), lim = inC && S.camp.settings?.moves !== false && !gm;
          const others = onScene().filter((o: Solto) => o.id !== c.id && !o.down && !G.vgap(c, o) && M.sees(o.id)).map((o: Solto) => ({ x: o.x, y: o.y, size: o.size, block: E.rel(w, c, o) === 'enemy' || o.kind === 'objeto' ? 1 : 0 }));
          const my = E.turnId(w) === c.id || !inC || gm || S.camp.settings?.turns === false; drag = { k: 'token', id: c.id, ...start, ox: p.x - c.x, oy: p.y - c.y, x: c.x, y: c.y, path: [], ok: true, cost: 0, ...(s.free ? { wk: G.freeWalk(s, S.camp.kinds, c, others, E.metricOf(w, s.id)) } : { R: G.reach(s, S.camp.kinds, c, others, 999, false, E.metricOf(w, s.id), +c.turn?.diag || 0) }), max: lim ? (my ? Math.max(0, E.moveLeft(w, c)) : 0) : inC && !gm ? 999 : 999, my }; if (drag.wk && drag.max < 900) drag.fan = fan(c, drag.wk, drag.max, E.metricOf(w, s.id))
        }
        else drag = e.pointerType === 'touch' ? { k: 'pan', ...start, click: c?.id || null, world: p } : { k: 'laco', ...laco, click: c?.id || null }
      }
    }
    kick()
  }
  /* até onde dá para ir em linha reta, para o desenho do alcance de movimento */
  function fan(c: Solto, wk: Solto, max: Solto, mt: Solto) { const h = (c.size || 1) / 2, o = []; for (let i = 0; i < 72; i++) { const a = i * Math.PI / 36, u = Math.cos(a), v = Math.sin(a), t = max / (mt.fn(Math.abs(u) * 99.99, Math.abs(v) * 99.99) / 99.99 || 1); let d = 0; for (let q = Math.min(.25, t); q <= t + 1e-6; q += .25) { if (!wk.seg(c.x, c.y, c.x + u * q, c.y + v * q)) break; d = q } if (d && t - d < .25 && wk.seg(c.x, c.y, c.x + u * t, c.y + v * t)) d = t; o.push([c.x + h + u * d, c.y + h + v * d]) } return o }
  /* olhe: o mestre também leva a visão de todos até o ponto (Shift + Alt + clique) */
  function sinal(x: Solto, y: Solto, olhe?: Solto) { M.ping(x, y, S.me.color); S.signal({ x, y, s: scene().id, c: S.me.color, ...(olhe && U.gm && !U.view ? { olhe: 1, by: S.me.id } : {}) }); if (olhe && U.gm && !U.view) U.toast('Todos foram levados até este ponto.') } M.signalAt = sinal;
  let presT = 0; function move(e: Solto) {
    const p = where(e); cur = p; if (ptrs.has(e.pointerId)) ptrs.set(e.pointerId, p);
    if (pinch && ptrs.size >= 2) { const [a, b] = [...ptrs.values()], d = Math.hypot(a.px - b.px, a.py - b.py), mx = (a.px + b.px) / 2, my = (a.py + b.py) / 2; M.zoom(d / pinch.d, mx, my); cam.x -= (mx - pinch.mx) / cam.z; cam.y -= (my - pinch.my) / cam.z; pinch = { d, mx, my }; kick(); return }
    if (e.pointerType !== 'touch' && performance.now() - presT > 60 && scene()) { presT = performance.now(); S.pres({ x: Math.round(p.x * 100) / 100, y: Math.round(p.y * 100) / 100, s: scene().id }) }
    if (drag) {
      const far = Math.hypot(p.px - (drag.px ?? p.px), p.py - (drag.py ?? p.py)) > 5; if (far) { drag.moved = true; clearTimeout(longT); if (drag.k === 'marca') drag.k = 'laco' }
      if (drag.k === 'pan' && drag.moved) { cam.x = drag.cx0 - (p.px - drag.px) / cam.z; cam.y = drag.cy0 - (p.py - drag.py) / cam.z; cv.style.cursor = 'grabbing' }
      else if (drag.k === 'aim') { if (drag.moved && (e.pointerType === 'touch')) { cam.x = drag.cx0 - (p.px - drag.px) / cam.z; cam.y = drag.cy0 - (p.py - drag.py) / cam.z } else U.aimHover?.(p) }
      else if (drag.k === 'grupo' && drag.moved) { const s = scene(), n = s.free ? (v: Solto) => Math.round(v * 50) / 50 : Math.round;[drag.dx, drag.dy] = M.limitaGrupo(drag.l.map((i: Solto) => S.chars[i]).filter(Boolean), n(p.x - drag.x0), n(p.y - drag.y0)) }
      else if (drag.k === 'tam') { const c = S.chars[drag.id], s = scene(); if (c) { const v = Math.max(p.x - c.x, p.y - c.y), mx = Math.min(12, s.w - c.x, s.h - c.y); drag.v = s.free ? E.clamp(Math.round(v * 20) / 20, .3, mx) : E.clamp(Math.round(v), 1, Math.max(1, Math.floor(mx))) } }
      else if (drag.k === 'giro') { const c = S.chars[drag.id]; if (c) { const o = G.center(c), q = e.shiftKey ? 1 : 15, a = Math.atan2(p.x - o.x, o.y - p.y) * 180 / Math.PI; drag.v = ((Math.round(a / q) * q) % 360 + 360) % 360 } }
      else if (drag.k === 'risco' || drag.k === 'apaga') desMove(p);
      else if (drag.k === 'camada') { const b = drag.b0, dx = p.x - drag.x0, dy = p.y - drag.y0, cs = (v: Solto) => e.shiftKey ? Math.round(v) : Math.round(v * 100) / 100; if (Math.hypot(dx, dy) * cam.z > 4) drag.moved = true; if (!drag.tam) drag.b = { ...b, x: cs(b.x + dx), y: cs(b.y + dy) }; else if (e.shiftKey) drag.b = { ...b, w: Math.max(.5, Math.round((b.w + dx) * 100) / 100), h: Math.max(.5, Math.round((b.h + dy) * 100) / 100) }; else { const k = Math.max(.5 / Math.min(b.w, b.h), ((b.w + dx) / b.w + (b.h + dy) / b.h) / 2); drag.b = { ...b, w: Math.round(b.w * k * 100) / 100, h: Math.round(b.h * k * 100) / 100 } } }
      else if (drag.k === 'meas') { meas.x2 = p.ax; meas.y2 = p.ay }
      else if (drag.k === 'light') { const s = scene(), x = e.shiftKey ? p.x : Math.floor(p.x) + .5, y = e.shiftKey ? p.y : Math.floor(p.y) + .5; S.scenes[s.id] = { ...s, lights: s.lights.map((l: Solto) => l.id === drag.id ? { ...l, x, y } : l) }; drag.moved = true; M.touch() }
      else if (drag.k === 'paint') { if (!(U.tool === 'piso' && U.opt.rect)) stroke(brush(p.cx, p.cy)) }
      else if (drag.k === 'token' && drag.moved) { const c = S.chars[drag.id]; if (!c) { drag = null; return } const gm = U.gm && !U.view, s = scene(), rd = s.free ? (v: Solto) => Math.round(v * 50) / 50 : Math.round, x = E.clamp(rd(p.x - drag.ox), 0, s.w - (c.size || 1)), y = E.clamp(rd(p.y - drag.oy), 0, s.h - (c.size || 1)); if (x !== drag.x || y !== drag.y || !drag.set) { drag.set = true; drag.x = x; drag.y = y; const same = x === c.x && y === c.y; let can, cost, way; if (drag.wk) { way = drag.wk.route(x, y); can = !!way && drag.wk.free(x, y); cost = way ? E.pathCost(S.world(), c, way).cost : Infinity } else { can = drag.R.can(x, y); cost = drag.R.cost[Math.round(y) * s.w + Math.round(x)]; way = can ? drag.R.path(x, y) : [] } drag.cost = cost; drag.path = can && !e.altKey ? way : []; drag.ok = same || (can && cost <= drag.max + 1e-6) || gm; drag.why = !drag.my ? 'espere a sua vez' : way && drag.wk && !can ? 'lugar ocupado' : can && cost > drag.max ? 'passa do deslocamento (' + M.far(cost) + ')' : ''; S.pres({ d: { i: c.id, x, y } }) } }
    } else { const al = pegaAlca(p), c: Solto = pick(p.x, p.y); if (c?.id !== hover?.id) { hover = c; U.onHover?.(c) } if (U.aim) U.aimHover?.(p); cv.style.cursor = U.aim || U.tool !== 'cursor' ? 'crosshair' : al ? (al.k === 'tam' ? 'nwse-resize' : 'grab') : c ? (U.can(c) ? 'grab' : 'pointer') : (M.doorAt(p) ? 'pointer' : 'default') }
    kick()
  }
  M.doorAt = (p: Solto) => { const s = scene(); return (s?.walls || []).find((w: Solto) => w.t === 'porta' && segD(w, p.x, p.y) < .33 && canDoor(w)) };
  async function up(e: Solto) {
    const p = where(e); ptrs.delete(e.pointerId); clearTimeout(longT); if (pinch) { if (!ptrs.size) pinch = null; return } const d: Solto = drag; drag = null; cv.style.cursor = ''; if (!d) { kick(); return } const s = scene();
    if (d.k === 'laco' && d.moved) { const x1 = Math.min(d.x0, p.x), x2 = Math.max(d.x0, p.x), y1 = Math.min(d.y0, p.y), y2 = Math.max(d.y0, p.y); U.marca?.(onScene().filter((c: Solto) => U.can(c) && M.sees(c.id) && c.x < x2 && c.y < y2 && c.x + (c.size || 1) > x1 && c.y + (c.size || 1) > y1).map((c: Solto) => c.id), d.soma ? 'soma' : '') }
    else if (d.k === 'laco' && d.soma) { }
    else if (d.k === 'marca') U.marca?.([d.id], 'troca');
    else if (d.k === 'grupo') { if (!d.moved) U.onSelect?.(troca(d.id, p)); else M.moveGrupo(d.l, d.dx, d.dy) }
    else if (d.k === 'tam' || d.k === 'giro') { const c = S.chars[d.id], k = d.k === 'tam' ? 'size' : 'rot'; if (c && (+c[k] || (k === 'size' ? 1 : 0)) !== d.v) S.patch('char', d.id, { [k]: d.v }) }
    else if ((d.k === 'pan' || d.k === 'laco') && !d.moved && d.btn !== 2 && d.btn !== 1) { if (d.click) { U.onSelect?.(troca(d.click, p)) } else { const w = M.doorAt(p); if (w) { S.patch('scene', s.id, { walls: s.walls.map((q: Solto) => q === w ? { ...q, open: !q.open } : q) }) } else U.onSelect?.(null) } }
    else if (d.k === 'pan' && !d.moved && d.btn === 2) { if (U.aim) U.cancelAim?.(); else if (chain) chain = null; else { const c = pick(p.x, p.y); if (c) U.onMenu?.(c, p); else if (U.gm && !U.view) { const w = M.doorAt(p); if (w) S.patch('scene', s.id, { walls: s.walls.map((q: Solto) => q === w ? { ...q, locked: !q.locked, open: false } : q) }) } } }
    else if (d.k === 'vfx') M.vfx.solto?.(d, p, e);
    else if (d.k === 'risco' || d.k === 'apaga') desUp();
    else if (d.k === 'aim') { if (!d.moved) U.aimClick?.(p, e.pointerType) }
    else if (d.k === 'camada') { if (d.moved) U.camadaMuda?.(d.id, d.b) }
    else if (d.k === 'light' && d.moved) { U.pushUndo({ sid: s.id, p: { lights: d.l0 } }); S.patch('scene', s.id, { lights: S.scenes[s.id].lights }) }
    else if (d.k === 'meas') { setTimeout(() => { if (!drag) { meas = null; kick() } }, 1600) }
    else if (d.k === 'paint' && paint) { const q = paint; if (U.tool === 'piso' && U.opt.rect) stroke(rectCells(q.x0, q.y0, p.cx, p.cy)); if (paint.tiles) S.patch('scene', q.sid, { tiles: paint.tiles }); if (paint.blocks) S.patch('scene', q.sid, { blocks: paint.blocks }); U.pushUndo?.({ sid: q.sid, p: paint.tiles ? { tiles: q.ot } : { blocks: q.ob || [] } }); paint = null }
    else if (d.k === 'token') { S.pres({ d: null }); if (!d.moved) U.onSelect?.(troca(d.id, p)); else { const c = S.chars[d.id]; if (c && d.ok && (d.x !== c.x || d.y !== c.y)) U.doMove(d.id, d.path.length ? d.path : [[d.x, d.y]], !d.path.length) } }
    kick()
  }
  M.step = (id: Solto, dx: Solto, dy: Solto) => {
    const c = S.chars[id], s = scene(); if (!c || c.scene !== s.id || !U.can(c)) return; const gm = U.gm && !U.view, w = S.world(), mt = E.metricOf(w, s.id), o = onScene().filter((q: Solto) => q.id !== id && !q.down && !G.vgap(c, q)).map((q: Solto) => ({ x: q.x, y: q.y, size: q.size, block: 1 })); let x = c.x + dx, y = c.y + dy;
    if (s.free) { x = Math.round((c.x + dx * .5) * 100) / 100; y = Math.round((c.y + dy * .5) * 100) / 100; const k = G.freeWalk(s, S.camp.kinds, c, o, mt); if (x < 0 || y < 0 || x + (c.size || 1) > s.w || y + (c.size || 1) > s.h || !k.seg(c.x, c.y, x, y) || !k.free(x, y)) return }
    else { const R = G.reach(s, S.camp.kinds, c, o, 8, false, mt, +c.turn?.diag || 0); if (!R.can(x, y) || R.path(x, y).length > 1) return }
    const inC = S.camp.combat?.on && S.camp.combat.order.some((q: Solto) => q.id === id); if (inC && !gm) { if (S.camp.settings?.turns !== false && E.turnId(w) !== id) return U.toast('Espere a sua vez.'); if (S.camp.settings?.moves !== false && E.pathCost(w, c, [[x, y]]).cost > E.moveLeft(w, c) + 1e-6) return U.toast('Sem deslocamento neste turno.') } U.doMove(id, [[x, y]], false)
  };
  /* limpa tudo que pertencia à campanha anterior */
  M.fresh = () => { expl.clear(); M.met.clear(); pos.clear(); hpShow.clear(); hold.clear(); anims.length = 0; M.vfx?.limpa(); hover = null; drag = null; M.reset(); M.touch() };
  M.cut = cut; M.endChain = () => { if (chain) { chain = null; kick(); return true } return false };
  M.init = (el: Solto) => {
    cv = el; cx = cv.getContext('2d'); const size = () => { const r = cv.parentElement.getBoundingClientRect(), first = !W; const ow = W, oh = H; W = r.width; H = r.height; dpr = Math.min(2, devicePixelRatio || 1); cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); if (first && S.ready) M.fit(); else if (!first) { cam.x -= (W - ow) / 2 / cam.z; cam.y -= (H - oh) / 2 / cam.z } kick() };
    const ro = new ResizeObserver(size); ro.observe(cv.parentElement); size();
    cv.addEventListener('pointerdown', down); cv.addEventListener('pointermove', move); cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', (e: Solto) => { ptrs.delete(e.pointerId); if (apagados) desUp(); drag = null; if (!ptrs.size) pinch = null; paint = null; risco = null; kick() });
    cv.addEventListener('pointerleave', () => { if (hover) { hover = null; U.onHover?.(null) } cur = null; kick() });
    cv.addEventListener('contextmenu', (e: Solto) => e.preventDefault()); cv.addEventListener('dblclick', (e: Solto) => { const p = where(e); if (chain) { chain = null; return } const c: Solto = pick(p.x, p.y); if (c && U.tool === 'cursor' && !U.aim) U.onOpen?.(c.id) });
    cv.addEventListener('wheel', (e: Solto) => { e.preventDefault(); const r = cv.getBoundingClientRect(); if (e.ctrlKey || !e.shiftKey) M.zoom(Math.exp(-e.deltaY * (e.ctrlKey ? .01 : .0014)), e.clientX - r.left, e.clientY - r.top) }, { passive: false });
    addEventListener('keydown', e => { if (e.code === 'Space' && !/INPUT|TEXTAREA|SELECT|BUTTON/.test((document.activeElement?.tagName as Solto))) { space = true; e.preventDefault() } }); addEventListener('keyup', e => { if (e.code === 'Space') space = false });
    document.addEventListener('visibilitychange', () => { if (!document.hidden) kick() }); document.fonts?.ready.then(kick)
  };
  M.drop = (id: Solto, clientX: Solto, clientY: Solto) => { const r = cv.getBoundingClientRect(); if (clientX < r.left || clientY < r.top || clientX > r.right || clientY > r.bottom) return null; return { x: Math.floor(wx(clientX - r.left)), y: Math.floor(wy(clientY - r.top)) } };
  M.middle = () => ({ x: Math.floor(wx(W / 2)), y: Math.floor(wy(H / 2)) }); M.view = () => ({ ...cam }); M.setView = (v: Solto) => { Object.assign(cam, v); kick() };
  /* o que esta tela mostra, em casas: centro e tamanho. olhar leva a câmera até lá, devagar */
  M.vista = () => ({ x: cam.x + W / 2 / cam.z, y: cam.y + H / 2 / cam.z, w: W / cam.z, h: H / cam.z });
  let olharF = 0; M.olhar = (v: Solto) => {
    if (!W || !H || !Number.isFinite(v.x) || !Number.isFinite(v.y)) return; const ok = (n: Solto) => Number.isFinite(n) && n > 0, z1 = ok(v.w) && ok(v.h) ? E.clamp(Math.min(W / v.w, H / v.h), 10, 140) : cam.z, z0 = cam.z, c0 = { x: cam.x + W / 2 / z0, y: cam.y + H / 2 / z0 }, t0 = performance.now(), dur = calm.matches ? 0 : 700; cancelAnimationFrame(olharF);
    const st = () => { const k = dur ? Math.min(1, (performance.now() - t0) / dur) : 1, e = k < .5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2, z = z0 + (z1 - z0) * e; cam.z = z; cam.x = c0.x + (v.x - c0.x) * e - W / 2 / z; cam.y = c0.y + (v.y - c0.y) * e - H / 2 / z; kick(); if (k < 1) olharF = requestAnimationFrame(st) }; st()
  };
  root.M = M;
}

/* Efeitos visuais (VFX): motor e biblioteca. A interface fica no módulo seguinte.
   Um efeito = TIPO (como se move) + ELEMENTO (cores e partículas), com id "tipo.elemento".
   Para criar um tipo:     V.tipo('id',{n:'Nome',usos:['ponto','traj','peca'],dur:segundos,chao(g,c){},cima(g,c){}})
   Para criar um elemento: V.elemento('id',{n:'Nome',de:'de nome',c:[clara,média,escura],luz:1,p(g,C,r,u,s){}})
   Os desenhos não guardam estado: dependem só do tempo e da semente. Por isso todos veem o mesmo efeito mandando só a configuração.
   Rápidos vão pelo sinal da mesa; os que ficam ligados são documentos "desenhos" com k:'vfx', e assim entram em salvar, exportar e Ctrl+Z. */
function vttEfeitos(root: Solto) {
  'use strict';
  const { S, E, G, M, U } = root, V: Solto = root.V = {}, TAU = Math.PI * 2, INK = '#0b1120', cl = E.clamp, calm = matchMedia('(prefers-reduced-motion:reduce)');
  const HEX = /^#[0-9a-f]{6}$/i, tem = (o: Solto, k: Solto) => Object.hasOwn(o, k), sai = (k: Solto) => 1 - (1 - k) ** 3;
  /* mistura de duas cores, para tirar a paleta de uma cor só */
  const mistura = (a: Solto, b: Solto, k: Solto) => { const p = (q: Solto) => parseInt(q.slice(1), 16), x = p(a), y = p(b), m = (s: Solto) => Math.round((x >> s & 255) * (1 - k) + (y >> s & 255) * k); return '#' + [16, 8, 0].map(s => m(s).toString(16).padStart(2, '0')).join('') };

  /* ---------- pincéis ---------- */
  /* manchas de luz prontas por cor: desenhar uma figura é bem mais leve que um degradê por partícula */
  const manchas = new Map<Solto, Solto>();
  const mancha = (col: Solto, cheia?: Solto) => {
    const k = col + (cheia ? 1 : 0); let m = manchas.get(k); if (!m) {
      if (manchas.size > 120) manchas.clear(); m = document.createElement('canvas'); m.width = m.height = 64; const g = m.getContext('2d'), q = g.createRadialGradient(32, 32, 0, 32, 32, 32);
      for (const [p, c, a] of cheia ? [[0, col, .95], [.5, col, .6], [1, col, 0]] : [[0, '#ffffff', 1], [.28, col, .95], [.6, col, .35], [1, col, 0]]) q.addColorStop(p, M.rgba(c, a)); g.fillStyle = q; g.fillRect(0, 0, 64, 64); manchas.set(k, m)
    } return m
  };
  const alfa = (g: Solto, c: Solto, a: Solto) => { g.globalAlpha = cl(a, 0, 1) * c.o };
  const brilho = (g: Solto, c: Solto, x: Solto, y: Solto, r: Solto, col: Solto, a: Solto, cheia?: Solto) => { if (a <= .01 || r <= 0) return; alfa(g, c, a); const soma = c.E.luz && !cheia; if (soma) g.globalCompositeOperation = 'lighter'; g.drawImage(mancha(col, cheia), x - r, y - r, 2 * r, 2 * r); if (soma) g.globalCompositeOperation = 'source-over' };
  const poli = (g: Solto, l: Solto) => { g.beginPath(); for (let i = 0; i < l.length; i += 2)i ? g.lineTo(l[i], l[i + 1]) : g.moveTo(l[0], l[1]); g.closePath() };
  /* uma partícula do elemento: r é o tamanho, u a vida (0 a 1), s o sorteio dela */
  const part = (g: Solto, c: Solto, x: Solto, y: Solto, r: Solto, a: Solto, u: Solto, s: Solto, gira = 0) => { if (a <= .02 || r <= .004) return; g.save(); alfa(g, c, a); g.translate(x, y); if (gira) g.rotate(gira); c.E.p(g, c.C, r, cl(u, 0, 1), s, c); g.restore() };
  const ELEM: Solto = V.ELEM = {}, TIPOS: Solto = V.TIPOS = {};
  V.elemento = (id: Solto, o: Solto) => { ELEM[id] = { luz: 0, ...o } }; V.tipo = (id: Solto, o: Solto) => { TIPOS[id] = { dur: 1, ...o } };
  const lum = (g: Solto, col: Solto, r: Solto) => { g.globalCompositeOperation = 'lighter'; g.drawImage(mancha(col), -r, -r, 2 * r, 2 * r); g.globalCompositeOperation = 'source-over' }, fumo = (g: Solto, col: Solto, r: Solto) => g.drawImage(mancha(col, 1), -r, -r, 2 * r, 2 * r);

  /* ---------- elementos ---------- */
  V.elemento('fogo', { n: 'Fogo', de: 'de fogo', c: ['#ffe28a', '#ff7a2f', '#c4261a'], luz: 1, p(g: Solto, C: Solto, r: Solto, u: Solto) { fumo(g, u < .55 ? C[1] : C[2], r * 1.5); if (u < .7) lum(g, u < .3 ? C[0] : C[1], r * 1.25) } });
  V.elemento('agua', { n: 'Água', de: 'de água', c: ['#d8f4ff', '#3f9fe0', '#1d5fa8'], p(g: Solto, C: Solto, r: Solto) { g.fillStyle = C[1]; g.strokeStyle = C[2]; g.lineWidth = r * .22; g.beginPath(); g.arc(0, 0, r * .75, 0, TAU); g.fill(); g.stroke(); g.fillStyle = C[0]; g.beginPath(); g.arc(-r * .22, -r * .25, r * .25, 0, TAU); g.fill() } });
  V.elemento('gelo', { n: 'Gelo', de: 'de gelo', c: ['#f2fcff', '#8fdcff', '#3f8fd0'], luz: 1, p(g: Solto, C: Solto, r: Solto, u: Solto, s: Solto) { g.rotate(s * 6); g.fillStyle = C[1]; g.strokeStyle = C[2]; g.lineWidth = r * .18; poli(g, [r * 1.3, 0, 0, -r * .5, -r * .9, 0, 0, r * .5]); g.fill(); g.stroke(); g.fillStyle = C[0]; poli(g, [r * 1.1, 0, 0, -r * .4, -r * .2, 0]); g.fill() } });
  V.elemento('eletricidade', { n: 'Eletricidade', de: 'de eletricidade', c: ['#ffffff', '#7fb4ff', '#4a5cff'], luz: 1, p(g: Solto, C: Solto, r: Solto, u: Solto, s: Solto, c: Solto) { lum(g, C[1], r * 1.6); const j = Math.floor(c.t * 16) % 5; g.rotate(s * 6 + j); g.strokeStyle = C[0]; g.lineWidth = r * .24; g.lineJoin = 'miter'; g.beginPath(); g.moveTo(-r * 1.4, 0); g.lineTo(-r * .4, -r * .6); g.lineTo(r * .2, r * .5); g.lineTo(r * 1.4, -r * .2); g.stroke() } });
  V.elemento('terra', { n: 'Terra', de: 'de terra', c: ['#d9b98a', '#9b7752', '#4d3a28'], p(g: Solto, C: Solto, r: Solto, u: Solto, s: Solto) { g.rotate(s * 6 + u * 4); g.fillStyle = s > .5 ? C[1] : C[0]; g.strokeStyle = C[2]; g.lineWidth = r * .24; poli(g, [r * .9, -r * .1, r * .35, -r * .8, -r * .55, -r * .65, -r * .9, r * .1, -r * .3, r * .8, r * .55, r * .6]); g.fill(); g.stroke() } });
  V.elemento('vento', { n: 'Vento', de: 'de vento', c: ['#ffffff', '#cfe9e4', '#7fb8ae'], p(g: Solto, C: Solto, r: Solto, u: Solto, s: Solto) { g.rotate(s * 6 + u * 3); g.strokeStyle = s > .5 ? C[0] : C[1]; g.lineWidth = r * .3; g.lineCap = 'round'; g.beginPath(); g.arc(0, 0, r * 1.2, 0, 2.4); g.stroke() } });
  V.elemento('luz', { n: 'Luz', de: 'de luz', c: ['#ffffff', '#ffe28a', '#ffb52e'], luz: 1, p(g: Solto, C: Solto, r: Solto, u: Solto, s: Solto) { lum(g, C[1], r * 1.5); g.rotate(s); g.fillStyle = C[0]; const q = r * 1.25, z = r * .2; poli(g, [q, 0, z, z, 0, q, -z, z, -q, 0, -z, -z, 0, -q, z, -z]); g.fill() } });
  V.elemento('trevas', { n: 'Trevas', de: 'de trevas', c: ['#b98cff', '#6a3fc0', '#12081f'], p(g: Solto, C: Solto, r: Solto, u: Solto, s: Solto) { fumo(g, C[2], r * 1.9); if (s > .45) fumo(g, C[1], r * .95); if (s > .8) { g.fillStyle = C[0]; g.beginPath(); g.arc(0, 0, r * .2, 0, TAU); g.fill() } } });
  V.elemento('veneno', { n: 'Veneno', de: 'de veneno', c: ['#e2ff9a', '#8fd14f', '#3f7a1e'], p(g: Solto, C: Solto, r: Solto, u: Solto, s: Solto) { if (s < .35) return fumo(g, C[1], r * 1.7); g.globalAlpha *= .85; g.fillStyle = C[1]; g.strokeStyle = C[2]; g.lineWidth = r * .2; g.beginPath(); g.arc(0, 0, r * .8, 0, TAU); g.fill(); g.stroke(); g.fillStyle = C[0]; g.beginPath(); g.arc(-r * .25, -r * .28, r * .2, 0, TAU); g.fill() } });
  V.elemento('arcana', { n: 'Energia arcana', de: 'de energia arcana', c: ['#ffffff', '#c08bff', '#6d3df0'], luz: 1, p(g: Solto, C: Solto, r: Solto, u: Solto, s: Solto) { lum(g, C[1], r * 1.5); g.rotate(s * 6 + u * 3); g.strokeStyle = C[0]; g.lineWidth = r * .2; g.strokeRect(-r * .5, -r * .5, r, r) } });

  /* ---------- ajudas dos tipos ----------
     c: k (0 a 1), t (segundos já com a velocidade), o (opacidade), C (cores), E (elemento), R(i) sorteio fixo, n(q) quantidade,
     ang e ab (direção e abertura, em radianos), s (tamanho em casas), w(v) espessura. Em ponto e peça, 1 = raio do efeito.
     Em trajetos (c.traj), as medidas são casas do mapa: c.p origem, c.q destino, c.d distância, c.an ângulo. */
  const dir = (c: Solto, i: Solto) => c.ab >= TAU ? c.R(i) * TAU : c.ang + (c.R(i) - .5) * c.ab;
  const arco = (g: Solto, c: Solto, r: Solto) => { g.beginPath(); r = Math.max(0, r); if (c.ab >= TAU) g.arc(0, 0, r, 0, TAU); else g.arc(0, 0, r, c.ang - c.ab / 2, c.ang + c.ab / 2) };
  const anel = (g: Solto, c: Solto, r: Solto, w: Solto, col: Solto, a: Solto) => { if (a <= .01 || w <= 0) return; alfa(g, c, a); g.strokeStyle = col; g.lineWidth = w; arco(g, c, r); g.stroke() };
  const no = (c: Solto, u: Solto) => [c.p.x + (c.q.x - c.p.x) * u, c.p.y + (c.q.y - c.p.y) * u];
  /* desenha outro tipo num ponto, para o fim de um projétil, por exemplo */
  const dentro = (g: Solto, c: Solto, nome: Solto, camada: Solto, p: Solto, k: Solto, s: Solto) => { const f = TIPOS[nome][camada]; if (!f || k < 0 || k > 1) return; const v = { k: c.k, s: c.s, ab: c.ab, traj: c.traj }; Object.assign(c, { k, s, ab: TAU, traj: false }); g.save(); g.translate(p.x, p.y); g.scale(s, s); f(g, c); g.restore(); Object.assign(c, v) };
  /* círculo com símbolos: ab de abertura (0 a 1) e giro */
  const selo = (g: Solto, c: Solto, r: Solto, a: Solto, giro: Solto) => {
    const w = c.w(.035), col = c.C[1], cla = c.C[0]; g.save(); g.rotate(giro); g.lineJoin = 'round'; brilho(g, c, 0, 0, r * 1.15, c.C[1], .34 * a, true); alfa(g, c, a); g.strokeStyle = INK; g.lineWidth = w * 2.6; for (const q of [.98, .76]) { g.beginPath(); g.arc(0, 0, r * q, 0, TAU); g.stroke() }
    g.strokeStyle = col; g.lineWidth = w * 1.5; for (const q of [.98, .76]) { g.beginPath(); g.arc(0, 0, r * q, 0, TAU); g.stroke() }
    g.strokeStyle = cla; g.lineWidth = w; for (let i = 0; i < 10; i++) { const b = i * TAU / 10; g.save(); g.rotate(b); g.translate(r * .87, 0); g.beginPath(); for (let j = 0; j < 4; j++) { const x = (c.R(i * 4 + j) - .5) * .12 * r, y = (j / 3 - .5) * .15 * r; j ? g.lineTo(x, y) : g.moveTo(x, y) } g.stroke(); g.restore() }
    const n = 5 + Math.floor(c.R(99) * 3), salto = n > 6 ? 3 : 2; g.rotate(-giro * 2.2); g.strokeStyle = col; g.lineWidth = w * 1.3; g.beginPath(); if (n === 6) for (const z of [0, 1]) { for (let i = 0; i <= 3; i++) { const b = (i * 2 + z) * TAU / 6; i ? g.lineTo(Math.cos(b) * r * .76, Math.sin(b) * r * .76) : g.moveTo(Math.cos(b) * r * .76, Math.sin(b) * r * .76) } } else for (let i = 0; i <= n; i++) { const b = i * salto * TAU / n; i ? g.lineTo(Math.cos(b) * r * .76, Math.sin(b) * r * .76) : g.moveTo(r * .76, 0) } g.stroke();
    g.beginPath(); g.arc(0, 0, r * .24, 0, TAU); g.stroke(); g.restore()
  };
  const sobe = (g: Solto, c: Solto, n: Solto, r: Solto, alt: Solto, a: Solto, t: Solto) => { for (let i = 0; i < n; i++) { const u = (c.R(i) + t * (.35 + c.R(i + 40) * .4)) % 1, b = c.R(i + 80) * TAU, q = Math.sqrt(c.R(i + 20)) * r; part(g, c, Math.cos(b) * q, Math.sin(b) * q - u * alt, c.w(.075) * (1 - u * .5), a * Math.sin(u * Math.PI), u, c.R(i + 60)) } };

  /* ---------- tipos ---------- */
  V.tipo('explosao', {
    n: 'Explosão', usos: ['ponto', 'peca', 'traj'], soFim: 1, dur: 1.1, s: 2, foto: .3, cima(g: Solto, c: Solto) {
      const e = sai(c.k), f = 1 - c.k;
      brilho(g, c, 0, 0, .25 + e * .8, c.C[1], c.ab < TAU ? 0 : f * .9); brilho(g, c, 0, 0, .5 * f, c.C[0], 1 - c.k * 2.2);
      const m = c.n(9); for (let i = 0; i < m; i++) { const b = dir(c, i), q = e * (.25 + .5 * c.R(i + 30)); brilho(g, c, Math.cos(b) * q, Math.sin(b) * q, (.2 + .25 * c.R(i + 50)) * (.5 + e * .6), c.C[c.k < .35 ? 1 : 2], f * .75, true) }
      anel(g, c, e, c.w(.12) * f, c.C[0], f * .9); const n = c.n(24); for (let i = 0; i < n; i++) { const b = dir(c, i + 70), v = .35 + .7 * c.R(i + 110), q = e * v; part(g, c, Math.cos(b) * q, Math.sin(b) * q, c.w(.06 + .09 * c.R(i + 90)) * (1 - c.k * .6), f * 1.4, c.k, c.R(i + 130), b) }
    }
  });
  V.tipo('projetil', {
    n: 'Projétil', usos: ['traj'], dur: (d: Solto) => (.3 + Math.min(1.1, d * .05)) / .7, s: 1, foto: .42, cima(g: Solto, c: Solto) {
      const V0 = .7, u = Math.min(1, c.k / V0), z = c.s;
      if (c.k < V0) { for (let i = c.n(16); i >= 0; i--) { const q = u - i * .012 - .01; if (q < 0) continue; const [x, y] = no(c, q), j = i * .012 * z; part(g, c, x + (c.R(i) - .5) * j * 3, y + (c.R(i + 30) - .5) * j * 3, (.2 - i * .009) * z, 1 - i * .055, i / 18, c.R(i + 60), c.an) } const [x, y] = no(c, u); brilho(g, c, x, y, .5 * z, c.C[1], .95); part(g, c, x, y, .24 * z, 1, 0, .1, c.an); if (!c.E.luz) part(g, c, x, y, .17 * z, 1, .1, .9, c.an + 2) }
      else dentro(g, c, 'explosao', 'cima', c.q, (c.k - V0) / (1 - V0), .95 * z)
    }
  });
  V.tipo('raio', {
    n: 'Raio ou feixe', usos: ['traj'], dur: 1, sust: 1, s: 1, foto: .5, cima(g: Solto, c: Solto) {
      const z = c.s, vai = Math.min(1, c.t * 7), q = no(c, vai), ele = c.el === 'eletricidade', esc = c.el === 'trevas', pul = 1 + Math.sin(c.t * 38) * .13, w = .2 * z * pul; g.lineCap = g.lineJoin = 'round';
      const N = Math.max(4, Math.min(40, Math.round(c.d * 2))), vez = Math.floor(c.t * 18), sx = -Math.sin(c.an), sy = Math.cos(c.an), linha = (amp: Solto, f: Solto) => { g.beginPath(); for (let i = 0; i <= N; i++) { const v = i / N * vai, [x, y] = no(c, v), b = i && i < N ? (ele ? (c.R(i * 3 + vez * 7 + f) - .5) * amp : Math.sin(i * .9 + c.t * 14 + f) * amp * .22) : 0; i ? g.lineTo(x + sx * b, y + sy * b) : g.moveTo(x, y) } };
      const tr = (amp: Solto, f: Solto, col: Solto, e: Solto, a: Solto) => { alfa(g, c, a); g.strokeStyle = col; g.lineWidth = e; linha(amp, f); g.stroke() };
      const A = ele ? .8 * z : c.el === 'terra' || c.el === 'gelo' ? .1 * z : .35 * z; tr(A, 0, c.C[2], w * 3, .28); tr(A, 0, c.C[1], w * 1.8, .6); tr(A, 0, esc ? c.C[2] : c.C[1], w, 1); tr(A, 0, esc ? c.C[1] : c.C[0], w * .42, 1); if (ele) for (const f of [31, 67]) tr(A * 1.5, f, c.C[1], w * .35, .8);
      const n = c.n(8 + c.d * 1.6); for (let i = 0; i < n; i++) { const u = (c.R(i) + c.t * (1 + c.R(i + 20))) % 1 * vai, [x, y] = no(c, u), b = (c.R(i + 40) - .5) * .75 * z; part(g, c, x + sx * b, y + sy * b, .09 * z * (.6 + c.R(i + 60)), .85, u * .6, c.R(i + 80), c.an) }
      brilho(g, c, c.p.x, c.p.y, .45 * z * pul, c.C[1], .8, esc); if (vai >= 1) { brilho(g, c, q[0], q[1], .75 * z * pul, c.C[1], .95, esc); for (let i = 0; i < c.n(7); i++) { const u = (c.R(i + 90) + c.t * 2.4) % 1, b = c.R(i + 100) * TAU; part(g, c, q[0] + Math.cos(b) * u * z * .8, q[1] + Math.sin(b) * u * z * .8, .1 * z * (1 - u * .5), 1 - u, u, c.R(i + 110), b) } }
    }
  });
  V.tipo('impacto', {
    n: 'Impacto', usos: ['ponto', 'peca', 'traj'], soFim: 1, dur: .55, s: 1, foto: .25, cima(g: Solto, c: Solto) {
      const e = sai(Math.min(1, c.k * 2)), f = 1 - c.k; brilho(g, c, 0, 0, .8 * f + .2, c.C[1], f); alfa(g, c, f * 1.5); g.fillStyle = c.C[0]; g.strokeStyle = c.C[2]; g.lineWidth = c.w(.05); g.lineJoin = 'round'; g.beginPath(); for (let i = 0; i < 18; i++) { const b = i * TAU / 18 + c.R(3), r = (i % 2 ? .26 : .55 + c.R(i) * .45) * e * (1 - c.k * .35); g.lineTo(Math.cos(b) * r, Math.sin(b) * r) } g.closePath(); g.fill(); g.stroke();
      const n = c.n(10); for (let i = 0; i < n; i++) { const b = dir(c, i + 20), q = .3 + e * .7 * c.R(i + 40); part(g, c, Math.cos(b) * q, Math.sin(b) * q, c.w(.1) * f, f * 1.3, c.k, c.R(i + 60), b) }
    }
  });
  V.tipo('onda', {
    n: 'Onda de choque', usos: ['ponto', 'peca', 'traj'], soFim: 1, dur: 1.2, s: 3, foto: .5, chao(g: Solto, c: Solto) { for (let i = 0; i < 3; i++) { const u = (c.k - i * .16) / .68; if (u <= 0 || u >= 1) continue; const e = sai(u); if (!i && c.ab >= TAU) brilho(g, c, 0, 0, e, c.C[1], (1 - u) * .45, true); anel(g, c, e, c.w(.2) * (1 - u) + c.w(.03), c.C[2], (1 - u) * .8); anel(g, c, e, c.w(.11) * (1 - u) + c.w(.02), c.C[i ? 1 : 0], 1 - u) } },
    cima(g: Solto, c: Solto) { const u = c.k / .68; if (u >= 1) return; const e = sai(u), n = c.n(26); for (let i = 0; i < n; i++) { const b = dir(c, i), q = e * (.86 + c.R(i + 30) * .2); part(g, c, Math.cos(b) * q, Math.sin(b) * q - Math.sin(u * Math.PI) * c.w(.2) * c.R(i + 90), c.w(.1) * (.6 + c.R(i + 60) * .7), 1 - u, u, c.R(i + 120), b) } }
  });
  V.tipo('circulo', { n: 'Círculo mágico', usos: ['ponto', 'peca'], dur: 5, sust: 1, s: 2, foto: .5, chao(g: Solto, c: Solto) { const ab = sai(Math.min(1, c.t / .7)); selo(g, c, ab, 1, c.ang + c.t * .35 + (1 - ab) * 2) }, cima(g: Solto, c: Solto) { sobe(g, c, c.n(12), .9, .5, .9, c.t) } });
  V.tipo('invocacao', {
    n: 'Invocação', usos: ['ponto', 'peca'], dur: 2.8, s: 1.6, foto: .55, chao(g: Solto, c: Solto) { const ab = sai(Math.min(1, c.k / .25)), f = c.k > .82 ? (1 - c.k) / .18 : 1; selo(g, c, ab, f, c.ang + c.k * 5) },
    cima(g: Solto, c: Solto) {
      const k = c.k, n = c.n(20); if (k < .7) for (let i = 0; i < n; i++) { const u = (c.R(i) + k * 2.2) % 1, b = c.R(i + 30) * TAU + u * 3, q = 1.15 * (1 - u); part(g, c, Math.cos(b) * q, Math.sin(b) * q, c.w(.09), Math.min(1, k * 6) * u, u * .6, c.R(i + 60), b) }
      if (k > .3 && k < .9) { const u = (k - .3) / .6, a = Math.sin(u * Math.PI), w = .5 * a, q = g.createLinearGradient(0, -2.4, 0, .3); q.addColorStop(0, M.rgba(c.C[1], 0)); q.addColorStop(1, M.rgba(c.C[1], .9)); alfa(g, c, a); g.fillStyle = q; poli(g, [-w * .8, -2.4, w * .8, -2.4, w, .2, -w, .2]); g.fill(); brilho(g, c, 0, 0, w * 1.7, c.C[0], a) }
      if (k > .62) { const u = (k - .62) / .38, e = sai(u); anel(g, { ...c, ab: TAU }, e * 1.1, c.w(.12) * (1 - u), c.C[0], 1 - u); for (let i = 0; i < n; i++) { const b = c.R(i + 90) * TAU, q = e * (.5 + .6 * c.R(i + 100)); part(g, c, Math.cos(b) * q, Math.sin(b) * q - u * .3, c.w(.08), 1 - u, u, c.R(i + 110), b) } }
    }
  });
  V.tipo('barreira', {
    n: 'Barreira', usos: ['peca', 'ponto', 'traj'], dur: 6, sust: 1, s: 1.3, foto: .5, cima(g: Solto, c: Solto) {
      const ab = sai(Math.min(1, c.t / .4)), pul = .85 + Math.sin(c.t * 3) * .15;
      if (c.traj) {
        const L = c.d * ab, h = .17 * c.s, N = Math.max(2, Math.round(c.d * 2.2)); g.save(); g.translate(c.p.x, c.p.y); g.rotate(c.an); alfa(g, c, .42 * pul); g.fillStyle = c.C[1]; g.fillRect(0, -h, L, 2 * h); g.lineCap = 'round'; for (const [w, col, a] of [[.13, c.C[2], .9], [.05, c.C[0], 1]]) { alfa(g, c, a); g.strokeStyle = col; g.lineWidth = w * Math.sqrt(c.s); g.beginPath(); for (const y of [-h, h]) { g.moveTo(0, y); g.lineTo(L, y) } for (let i = 0; i <= N; i++) { const x = i / N * L, j = Math.sin(c.t * 2 + i * 1.7) * .06; g.moveTo(x - j, -h); g.lineTo(x + j, h) } g.stroke() }
        for (let i = 0; i < c.n(5 + c.d * 2.2); i++) { const u = (c.R(i) + c.t * .6) % 1; part(g, c, c.R(i + 30) * L, (c.R(i + 60) - .5) * 3 * h - u * .3, .1 * Math.sqrt(c.s), Math.sin(u * Math.PI), u, c.R(i + 90)) } g.restore(); return
      }
      const v = { ...c, ab: TAU }; brilho(g, v, 0, 0, ab * 1.02, c.C[1], .26 * pul, true); alfa(g, c, .13); g.fillStyle = c.C[1]; g.beginPath(); g.arc(0, 0, ab * .97, 0, TAU); g.fill(); anel(g, v, ab * .97, c.w(.12), c.C[2], .75); anel(g, v, ab * .97, c.w(.055), c.C[0], pul);
      alfa(g, c, .5 * pul); g.strokeStyle = c.C[0]; g.lineWidth = c.w(.025); g.beginPath(); for (let i = 0; i < 6; i++) { const b = i * TAU / 6 + c.t * .25, b2 = b + TAU / 6; g.moveTo(Math.cos(b) * ab * .97, Math.sin(b) * ab * .97); g.lineTo(Math.cos(b) * ab * .55, Math.sin(b) * ab * .55); g.lineTo(Math.cos(b2) * ab * .55, Math.sin(b2) * ab * .55) } g.stroke();
      for (let i = 0; i < c.n(12); i++) { const b = c.R(i) * TAU + c.t * (.4 + c.R(i + 20) * .5); part(g, c, Math.cos(b) * ab * .97, Math.sin(b) * ab * .97, c.w(.075), .55 + .45 * Math.sin(c.t * 4 + i), .3, c.R(i + 40), b) }
    }
  });
  V.tipo('aura', {
    n: 'Aura', usos: ['peca', 'ponto'], dur: 6, sust: 1, s: 1.4, foto: .5, chao(g: Solto, c: Solto) {
      const ab = sai(Math.min(1, c.t / .5)), pul = 1 + Math.sin(c.t * 2.6) * .05; brilho(g, c, 0, 0, ab * pul * 1.12, c.C[1], .55, true); const v = { ...c, ab: TAU }; anel(g, v, ab * pul * .95, c.w(.06), c.C[1], .8);
      for (let i = 0; i < c.n(18); i++) { const u = (c.R(i) + c.t * (.25 + c.R(i + 20) * .3)) % 1, b = c.R(i + 40) * TAU + c.t * .7, q = (.62 + u * .36) * ab; part(g, c, Math.cos(b) * q, Math.sin(b) * q, c.w(.12) * (1 - u * .4), Math.sin(u * Math.PI), u, c.R(i + 60), b) }
    }, cima(g: Solto, c: Solto) { sobe(g, c, c.n(8), .95, .45, .85, c.t + 3) }
  });
  V.tipo('rastro', {
    n: 'Rastro de partículas', usos: ['traj', 'peca'], dur: 1.8, s: 1, mundo: 1, foto: .55, liga: 1, cima(g: Solto, c: Solto) {
      const z = c.s;
      if (c.traj) { const n = c.n(16 + c.d * 5), cab = c.k / .6; for (let i = 0; i < n; i++) { const u = i / n, id = (cab - u) * .6 * 1.7; if (id < 0) continue; const v = id / .7; if (v > 1) continue; const [x, y] = no(c, u), e = .12 + v * .4; part(g, c, x + (c.R(i) - .5) * e * z * 2, y + (c.R(i + 50) - .5) * e * z * 2 - v * .12, (.17 - .08 * v) * z * (.6 + c.R(i + 20) * .7), 1 - v, v, c.R(i + 90), c.an) } if (cab < 1) { const [x, y] = no(c, cab); brilho(g, c, x, y, .45 * z, c.C[1], .9) } return }
      /* preso a uma peça: marcas deixadas por onde ela passou */
      for (const m of c.marcas || []) { const v = (c.rel - m.t) / 1.5; if (v < 0 || v > 1) continue; for (let j = 0; j < 4; j++) { const i = m.i * 4 + j; part(g, c, m.x + (c.R(i) - .5) * (.5 + v * .5) * z, m.y + (c.R(i + 50) - .5) * (.5 + v * .5) * z - v * .15, (.16 - .07 * v) * z * (.6 + c.R(i + 20) * .7), 1 - v, v, c.R(i + 90)) } }
    }
  });
  V.tipo('cura', {
    n: 'Cura', usos: ['peca', 'ponto'], el: 'luz', dur: 1.9, s: 1, foto: .45, chao(g: Solto, c: Solto) { const e = sai(Math.min(1, c.k * 1.6)), f = 1 - c.k; brilho(g, c, 0, 0, 1.15, c.C[1], Math.sin(c.k * Math.PI) * .75, true); anel(g, { ...c, ab: TAU }, e, c.w(.09) * f + c.w(.01), c.C[0], f) },
    cima(g: Solto, c: Solto) {
      const n = c.n(9); for (let i = 0; i < n; i++) { const u = (c.k - c.R(i) * .45) / .55; if (u <= 0 || u >= 1) continue; const x = (c.R(i + 20) - .5) * 1.5, y = (c.R(i + 40) - .1) * .8 - u * 1.15, r = c.w(.13) * (.7 + c.R(i + 60) * .6), b = r * .36, a = Math.sin(u * Math.PI); alfa(g, c, a); g.fillStyle = c.C[1]; g.strokeStyle = INK; g.lineWidth = r * .3; g.lineJoin = 'round'; poli(g, [x - b, y - r, x + b, y - r, x + b, y - b, x + r, y - b, x + r, y + b, x + b, y + b, x + b, y + r, x - b, y + r, x - b, y + b, x - r, y + b, x - r, y - b, x - b, y - b]); g.stroke(); g.fill(); g.fillStyle = c.C[0]; g.fillRect(x - b * .5, y - r * .75, b, r * 1.5) }
      for (let i = 0; i < n; i++) { const u = (c.k * 1.3 + c.R(i + 80)) % 1, b = c.R(i + 90) * TAU + u * 4; part(g, c, Math.cos(b) * .85, Math.sin(b) * .35 + .4 - u * 1.4, c.w(.06), Math.sin(u * Math.PI) * Math.min(1, (1 - c.k) * 3), u, c.R(i + 100)) }
    }
  });
  const vortice = (g: Solto, c: Solto, x: Solto, y: Solto, k: Solto, abre?: Solto) => {
    if (k < 0 || k > 1) return; const z = c.traj ? c.s : 1, q = abre ? sai(k) : 1 - k * k * k, f = abre ? 1 - k : Math.min(1, k * 5), w = c.traj ? .09 * Math.sqrt(c.s) : c.w(.09); g.save(); g.translate(x, y); brilho(g, c, 0, 0, z * (abre ? 1 - k * .4 : .4 + k * .7), c.C[1], abre ? 1 - k : k, c.el === 'trevas');
    for (let i = 0; i < c.n(22); i++) { const b = c.R(i) * TAU + (abre ? q * 2.5 : k * 7), r = q * z * (.45 + .6 * c.R(i + 30)); part(g, c, Math.cos(b) * r, Math.sin(b) * r, w * (.6 + c.R(i + 60)), f * (abre ? 1 : 1.2 - k * .3), abre ? k : k * .5, c.R(i + 90), b) } alfa(g, c, f); g.strokeStyle = c.C[0]; g.lineWidth = w * .7 * (abre ? 1 - k : 1); g.beginPath(); g.arc(0, 0, Math.max(0, q * z * .95), 0, TAU); g.stroke();
    const a = abre ? 1 - k : Math.max(0, k - .5) * 2; if (a > 0) { const l = .22 * z * a; alfa(g, c, a * .9); g.fillStyle = c.C[0]; g.beginPath(); g.ellipse(0, -.3 * z, l, 1.5 * z * (abre ? 1 - k * .3 : k), 0, 0, TAU); g.fill() } g.restore()
  };
  V.tipo('teleporte', { n: 'Teletransporte', usos: ['traj', 'ponto', 'peca'], dur: 1.5, s: 1, foto: .36, cima(g: Solto, c: Solto) { const p = c.traj ? c.p : { x: 0, y: 0 }, q = c.traj ? c.q : p; if (c.k < .5) vortice(g, c, p.x, p.y, c.k * 2); else vortice(g, c, q.x, q.y, c.k * 2 - 1, true) } });
  /* os golpes das ações, reaproveitados */
  V.tipo('golpe', {
    n: 'Golpe ou disparo', usos: ['traj', 'ponto', 'peca'], dur: .5, s: 1, foto: .42, golpe: 1, mundo: 1, cima(g: Solto, c: Solto) {
      const x = M.EFX[c.el], perto = x.t === 'Corpo a corpo'; g.globalAlpha = c.o; if (c.s !== 1) { g.translate(c.q.x, c.q.y); if (perto || !c.traj) g.scale(c.s, c.s); g.translate(-c.q.x, -c.q.y) } c.col = c.C[1]; c.r = c.sorte;
      const p0 = c.p; if (!c.traj) c.p = { x: c.q.x - Math.cos(c.ang) * (perto ? 1 : 3), y: c.q.y - Math.sin(c.ang) * (perto ? 1 : 3) }; const an = c.an; if (!c.traj) c.an = c.ang; x.draw(g, cl(c.k, 0, .9999), c); c.p = p0; c.an = an
    }
  });

  /* ---------- biblioteca ---------- */
  const parteId = (i: Solto) => { const [t, e] = String(i || '').split('.'); return tem(TIPOS, t) && (TIPOS[t].golpe ? e !== 'nada' && tem(M.EFX, e) : tem(ELEM, e)) ? [t, e] : null }; V.parteId = parteId;
  const nomeDe = (i: Solto) => { const p = parteId(i); return !p ? '' : TIPOS[p[0]].golpe ? M.EFX[p[1]].n : TIPOS[p[0]].n + ' ' + ELEM[p[1]].de }; V.nomeDe = nomeDe;
  V.PRONTOS = [['sopro', 'Sopro de dragão', { i: 'explosao.fogo', s: 5, ab: 55, v: .8, n: 1.5 }], ['geada', 'Sopro de geada', { i: 'explosao.gelo', s: 5, ab: 60, v: .8, n: 1.5 }], ['corrente', 'Corrente elétrica', { i: 'raio.eletricidade', d: 1.6, n: 1.6 }], ['muralha', 'Muralha de gelo', { i: 'barreira.gelo', s: 2, l: 1 }], ['chamas', 'Muralha de chamas', { i: 'barreira.fogo', s: 2.4, l: 1, n: 1.8 }], ['escudo', 'Escudo arcano', { i: 'barreira.arcana', l: 1 }], ['nevoa', 'Névoa venenosa', { i: 'aura.veneno', s: 3, l: 1, n: 1.6, v: .6 }], ['ritual', 'Ritual sombrio', { i: 'circulo.trevas', s: 3, l: 1 }], ['tremor', 'Terremoto', { i: 'onda.terra', s: 7, n: 2, d: 2.4 }], ['bencao', 'Bênção', { i: 'cura.luz', s: 1.4, n: 1.6 }], ['nova', 'Nova de gelo', { i: 'onda.gelo', s: 4, n: 1.7 }], ['passo', 'Passo sombrio', { i: 'teleporte.trevas' }]].map(([id, n, e]) => ({ id: 'pronto.' + id, n, e, g: 'Prontos' }));
  V.itens = () => { const l = V.PRONTOS.slice(); for (const t in TIPOS) for (const e of Object.keys(TIPOS[t].golpe ? M.EFX : ELEM)) { const i = t + '.' + e; if (parteId(i)) l.push({ id: i, n: nomeDe(i), e: { i }, g: TIPOS[t].n }) } return l };
  /* o que é de cada um: do mestre fica na campanha; do jogador, no navegador dele */
  const dono = () => U.gm && !U.view; V.gm = dono;
  const chaveLs = (k: Solto) => 'mesa.' + k + '.' + S.cid;
  V.meus = (k: Solto) => { const c = (S.camp?.[k] || []).filter((q: Solto) => q && (dono() || q.todos)), l = dono() ? [] : S.ls.get(chaveLs(k)) || []; return [...c, ...l.map((q: Solto) => ({ ...q, local: true }))] };
  V.guarda = (k: Solto, o: Solto) => { const { local, ...x } = o, p = (l: Solto) => l.some((q: Solto) => q.id === x.id) ? l.map((q: Solto) => q.id === x.id ? x : q) : [...l, x]; if (dono() && !S.readonly) S.setCamp({ [k]: p(S.camp[k] || []) }); else S.ls.set(chaveLs(k), p(S.ls.get(chaveLs(k)) || [])) };
  V.tira = (k: Solto, o: Solto) => { const f = (l: Solto) => (l || []).filter((q: Solto) => q.id !== o.id); if (o.local) S.ls.set(chaveLs(k), f(S.ls.get(chaveLs(k)))); else if (dono()) S.setCamp({ [k]: f(S.camp[k]) }) };
  V.item = (id: Solto) => { const m = [...V.meus('vfxs'), ...(S.camp?.vfxs || [])].find(q => q.id === id); return m ? { ...m, g: 'Meus' } : V.PRONTOS.find((q: Solto) => q.id === id) || (parteId(id) ? { id, n: nomeDe(id), e: { i: id } } : null) };

  /* confere e limita tudo o que chega: pode vir de outra pessoa */
  V.limpa = (e: Solto) => {
    const pt = e && typeof e === 'object' && parteId(e.i); if (!pt) return null; const n = (v: Solto, a: Solto, b: Solto, d: Solto) => v !== '' && v != null && Number.isFinite(+v) ? cl(+v, a, b) : d, T = TIPOS[pt[0]];
    const o: Solto = { i: pt.join('.'), s: n(e.s, .2, 20, T.s || 1), d: n(e.d, 0, 60, 0), v: n(e.v, .1, 5, 1), n: n(e.n, .2, 3, 1), a: n(e.a, -360, 360, 0), ab: n(e.ab, 10, 360, 360), o: n(e.o, .05, 1, 1), z: Math.floor(n(e.z, 0, 1e6, 0)) };
    for (const k of ['c', 'c2']) if (HEX.test(e[k] || '')) o[k] = e[k]; if (e.l) o.l = 1; for (const k of ['tk', 'tk2']) if (typeof e[k] === 'string' && e[k].length < 60) o[k] = e[k]; for (const k of ['x', 'y', 'x2', 'y2']) if (Number.isFinite(e[k])) o[k] = cl(e[k], -20, 200); return o
  };

  /* ---------- um efeito tocando ---------- */
  const SORTE = (() => { let a = 48271; return Float32Array.from({ length: 1024 }, () => { a = a * 48271 % 2147483647; return a / 2147483647 }) })();
  let folga = 1; V.folga = () => folga;
  const cria = (e: Solto, t0: Solto, o: Solto = {}) => {
    const [tipo, el] = parteId(e.i) as Solto, T = TIPOS[tipo], base = T.golpe ? { luz: 0, c: ['#ffffff', M.EFX[el].cor || '#eef3fb', '#8a93a6'], p: () => { } } : ELEM[el], k = base.c, C = e.c ? [mistura(e.c, '#ffffff', .62), e.c, e.c2 || mistura(e.c, INK, .45)] : e.c2 ? [k[0], k[1], e.c2] : k;
    const c: Solto = { e, T, E: base, el, C, t0, o: 1, k: 0, t: 0, cyc: 0, ang: e.a * Math.PI / 180, ab: e.ab >= 360 ? TAU : e.ab * Math.PI / 180, q: { x: 0, y: 0 }, p: { x: 0, y: 0 }, d: 0, an: 0, s: e.s, marcas: null, luzes: o.luzes !== false };
    c.R = (i: Solto) => SORTE[(e.z * 13 + c.cyc * 197 + (i | 0) * 7) & 1023]; c.sorte = Array.from({ length: 24 }, (_, i) => c.R(i + 300));
    c.w = (v: Solto) => v / Math.sqrt(Math.max(.3, c.traj ? 1 : c.s)); c.n = (q: Solto) => Math.max(2, Math.min(90, Math.round(q * e.n * folga * (c.traj ? 1 : Math.sqrt(cl(c.s / 1.5, .7, 4)))))); return c
  };
  /* onde estão as pontas agora: peças levam o efeito junto. Devolve falso se não dá para desenhar */
  const pontas = (c: Solto, s: Solto) => {
    const e = c.e, pega = (id: Solto, x: Solto, y: Solto) => { if (id) { const q = S.chars[id]; return q && q.scene === s.id && !q.tpl ? M.at(id) : null } return Number.isFinite(x) && Number.isFinite(y) ? { x, y } : null }, a = pega(e.tk, e.x, e.y), dois = !!e.tk2 || Number.isFinite(e.x2), b = dois ? pega(e.tk2, e.x2, e.y2) : null; if (!a || (dois && !b)) return false;
    poe(c, a, b, e.tk && !dois ? ((S.chars[e.tk].size || 1) - 1) / 2 : 0); return true
  };
  const poe = (c: Solto, a: Solto, b: Solto, mais = 0) => { c.par = !!b; c.traj = !!b && !c.T.soFim; c.q = b && !(c.T.soFim && c.ab < TAU) ? b : a; c.p = a; if (b) { c.d = Math.hypot(b.x - a.x, b.y - a.y); c.an = Math.atan2(b.y - a.y, b.x - a.x); if (c.T.soFim) c.ang = c.an + c.e.a * Math.PI / 180 } c.s = c.e.s + mais };
  const ciclo = (c: Solto) => { if (c.ci) return c.ci; const b = c.T.golpe ? M.EFX[c.el].dur(c.d || 1) / 1000 : typeof c.T.dur === 'function' ? c.T.dur(c.d || 1) : c.T.dur; return c.ci = Math.max(.05, b / c.e.v) };
  /* quanto dura ao todo, em segundos. Rápidos com duração maior se repetem */
  const total = (c: Solto) => { const b = ciclo(c), d = c.e.d; if (c.e.l) return Infinity; if (c.T.sust || c.T.liga && c.e.tk && !c.par) return d || (c.T.liga ? 8 : b * c.e.v); if (d && d < b) { c.ci = d; return d } return Math.max(1, Math.round(d / b)) * b };
  const passo = (c: Solto, el: Solto) => {
    const T = c.tot ?? (c.tot = total(c)), parado = calm.matches; if (parado && !c.e.l && el >= Math.min(T, .35)) return false; if (!c.e.l && el >= T) return false;
    c.rel = el; c.t = parado ? 1.2 : el * c.e.v; c.o = c.e.o; if (c.T.sust) { c.k = c.e.l ? .5 : el / T; c.o *= parado ? 1 : Math.min(1, el / .25) * (c.e.l ? 1 : Math.min(1, (T - el) / .4)) } else { const b = ciclo(c); c.cyc = Math.floor(el / b + 1e-6); c.k = parado ? .4 : cl(el % b / b, 0, 1); if (c.T.liga && !c.par && !c.e.l) c.o *= Math.min(1, (T - el) / .4) } return true
  };
  const pinta = (g: Solto, c: Solto, camada: Solto) => { const f = c.T[camada]; if (!f || c.mau) return; g.save(); if (!c.traj && !c.T.mundo) { g.translate(c.q.x, c.q.y); g.scale(c.s, c.s) }/* um tipo com defeito some sozinho, sem parar o mapa */try { f(g, c) } catch (e) { c.mau = true; console.warn('Efeito ' + c.e.i + ':', e) } g.restore() };
  const fora = (c: Solto, v: Solto) => { const m = c.s * 1.3 + 3, x0 = Math.min(c.p.x, c.q.x), x1 = Math.max(c.p.x, c.q.x), y0 = Math.min(c.p.y, c.q.y), y1 = Math.max(c.p.y, c.q.y); return x1 + m < v.x0 || x0 - m > v.x1 || y1 + m < v.y0 || y0 - m > v.y1 };

  /* ---------- no mapa ---------- */
  const MAX = 60, vivos: Solto = [], fixos = new Map<Solto, Solto>(); let fixoDe: Solto = null, quadro: Solto = [], movendo = false, ligado = false, antes = 0;
  V.vivos = () => vivos.length; V.naTela = () => quadro.length;
  const novos = () => { if (fixoDe === S.draws) return; fixoDe = S.draws; const l = Object.values<Solto>(S.draws).filter((d: Solto) => d.k === 'vfx'); for (const id of fixos.keys()) if (!S.draws[id]) fixos.delete(id); for (const d of l) { const x = JSON.stringify((d as Solto).e), o = fixos.get((d as Solto).id); if (o?.x === x) continue; const e = V.limpa((d as Solto).e); if (e) fixos.set((d as Solto).id, { x, c: cria({ ...e, l: 1 }, performance.now()), scene: (d as Solto).scene }) } };
  /* os que ficam ligados nesta cena; presos a uma peça, vão com ela de uma cena para outra */
  V.ligados = () => { const s = M.scene(); return s ? Object.values<Solto>(S.draws).filter((d: Solto) => d.k === 'vfx' && d.e && (d.e.tk ? S.chars[d.e.tk]?.scene === s.id : d.scene === s.id)).sort((a: Solto, b: Solto) => (a.t || 0) - (b.t || 0)) : [] };
  /* junta o que aparece neste quadro e mede se o computador está acompanhando */
  const prepara = (s: Solto, t: Solto, v: Solto, gmv: Solto) => {
    novos(); quadro = []; movendo = false; ligado = false; if (!vivos.length && !fixos.size) { folga = 1; antes = 0; return }
    const tela = M.tela(), ve = (id: Solto) => gmv || !S.chars[id] || v.see.has(id); const um = (c: Solto, sid: Solto, rel: Solto) => {
      if (sid !== s.id && !c.e.tk || !pontas(c, s)) return c.e.l || rel < 65; movendo = movendo || !c.e.l && rel >= 0; const a = c.e.tk && !ve(c.e.tk), b = c.e.tk2 && !ve(c.e.tk2); if (!passo(c, rel)) return false; if (c.par ? (a || !c.e.tk) && (b || !c.e.tk2) && (a || b) : a) return true;
      if (c.T.liga && !c.par) { const l = c.marcas || (c.marcas = []), z = l[l.length - 1]; if (!z || Math.hypot(z.x - c.q.x, z.y - c.q.y) > .14) l.push({ x: c.q.x, y: c.q.y, t: c.rel, i: (z?.i ?? -1) + 1 }); while (l.length && c.rel - l[0].t > 1.5 && l.length > 1) l.shift(); if (l.length < 2 && c.rel - l[0].t > 1.5) return true }
      if (!fora(c, tela)) quadro.push(c); return true
    };
    for (let i = vivos.length - 1; i >= 0; i--) { const q = vivos[i]; if (q.c.mau || !um(q.c, q.s, Math.max(0, t - q.c.t0) / 1000)) vivos.splice(i, 1) }
    for (const q of fixos.values()) um(q.c, q.scene, Math.max(0, (t - q.c.t0) / 1000)); ligado = quadro.length > 0;
    /* se os quadros demoram, usa menos partículas; quando sobra tempo, volta */
    if (movendo && antes) { const d = t - antes; if (d < 400) folga = d > 30 ? Math.max(.3, folga * .94) : Math.min(1, folga * 1.015) } antes = movendo ? t : 0
  };
  /* o jogador só vê efeitos onde os personagens dele enxergam agora: o que toca atrás da parede não aparece nem apagado */
  let olhos: Solto = null; const camada = (g: Solto, q: Solto) => { if (!quadro.length) return; g.save(); if (olhos) { g.beginPath(); for (const { poly: p } of olhos) { for (let i = 0; i < p.length; i += 2)i ? g.lineTo(p[i], p[i + 1]) : g.moveTo(p[0], p[1]); g.closePath() } g.clip() } for (const c of quadro) pinta(g, c, q); g.restore() };
  M.vfx = {
    chao(g: Solto, s: Solto, t: Solto, v: Solto, gmv: Solto) { prepara(s, t, v, gmv); olhos = v.vw; camada(g, 'chao') },
    cima(g: Solto) { camada(g, 'cima') },
    /* efeitos que brilham clareiam um pouco o escuro em volta */
    luz(m: Solto) { for (const c of quadro) { if (!c.E.luz) continue; const l = c.traj ? [c.p, no2(c, .5), c.q] : [c.q], r = c.traj ? 1.2 + c.s : c.s * 1.5; for (const p of l) { const q = m.createRadialGradient(p.x, p.y, 0, p.x, p.y, r); q.addColorStop(0, 'rgba(0,0,0,' + .75 * c.o + ')'); q.addColorStop(1, 'rgba(0,0,0,0)'); m.fillStyle = q; m.fillRect(p.x - r, p.y - r, 2 * r, 2 * r) } } },
    vivo: () => movendo, ligado: () => ligado && !calm.matches && !document.hidden, limpa() { vivos.length = 0; fixos.clear(); fixoDe = null; quadro = [] },
    /* para as ações: "v:" + id da biblioteca ou de um efeito salvo */
    efx(id: Solto) {
      if (typeof id !== 'string' || !id.startsWith('v:')) return null; const it = V.item(id.slice(2)), e = it && V.limpa(it.e); if (!e) return null; delete e.l; const T = TIPOS[(parteId(e.i) as Solto)[0]]; let ul: Solto = null, c: Solto = null;
      const monta = (x: Solto) => { if (ul === x) return c; ul = x; c = cria({ ...e, ...(x.col && x.col !== ef.cor ? { c: x.col } : {}), z: Math.floor(x.r[0] * 1e6) }, 0); const dois = T.usos.includes('traj') && x.d > .3; poe(c, dois ? x.p : x.q, dois ? x.q : null); c.tot = null; return c };
      const seg = (d: Solto) => { const q = cria(e, 0); q.d = d; return Math.min(T.sust ? 1.3 : 2.8, e.d || 9, total(q)) }; const ef = { n: it.n, t: 'Biblioteca', cor: e.c || (T.golpe ? M.EFX[(parteId(e.i) as Solto)[1]].cor : ELEM[(parteId(e.i) as Solto)[1]].c[1]) || '#eef3fb', dur: (d: Solto) => seg(d) * 1000, draw(g: Solto, k: Solto, x: Solto) { const c = monta(x), d = seg(x.d); c.tot = d; if (!passo(c, Math.min(k, .999) * d)) return; pinta(g, c, 'chao'); pinta(g, c, 'cima') } }; return ef
    },
    grupos() { const m = V.meus('vfxs'), g = []; if (m.length) g.push(['Meus efeitos', m.map((q: Solto) => ['v:' + q.id, q.n])]); g.push(['Prontos', V.PRONTOS.map((q: Solto) => ['v:' + q.id, q.n])]); for (const t in TIPOS) if (!TIPOS[t].golpe) g.push([TIPOS[t].n, Object.keys(ELEM).map(e => ['v:' + t + '.' + e, nomeDe(t + '.' + e)])]); return g }
  };
  const no2 = (c: Solto, u: Solto) => ({ x: c.p.x + (c.q.x - c.p.x) * u, y: c.p.y + (c.q.y - c.p.y) * u });
  const toca = (e: Solto, sid: Solto) => { if (vivos.length >= MAX) vivos.shift(); vivos.push({ c: cria(e, performance.now()), s: sid }); M.kick() };

  /* ---------- tocar para todos ---------- */
  V.pode = () => !S.readonly && (dono() || S.camp?.settings?.playersVfx !== false);
  const LIGMAX = 40; let ult: Solto = [];
  /* e: configuração com x,y ou tk (e x2,y2 ou tk2). o.cena: outra cena; o.olhe: leva a visão de todos. Devolve se tocou */
  V.toca = (e: Solto, o: Solto = {}) => {
    if (!V.pode()) { U.toast?.('O mestre não liberou efeitos para os jogadores.'); return false } const s = S.scenes[o.cena] || M.scene(); e = V.limpa({ ...e, z: Math.floor(Math.random() * 1e6) }); if (!s || !e || !(e.tk || Number.isFinite(e.x))) return false;
    if (!TIPOS[(parteId(e.i) as Solto)[0]].usos.includes('traj')) { delete e.x2; delete e.y2; delete e.tk2 }
    const agora = Date.now(); ult = ult.filter((t: Solto) => agora - t < 1000); if (ult.length >= 20) return false; ult.push(agora);
    if (e.l) { if (Object.values<Solto>(S.draws).filter((d: Solto) => d.k === 'vfx' && d.scene === s.id).length >= LIGMAX) { U.toast('Esta cena já tem ' + LIGMAX + ' efeitos ligados. Desligue alguns.'); return false } S.put('draw', { id: 'v' + agora.toString(36) + E.rid().slice(0, 4), k: 'vfx', scene: s.id, by: S.me.id, t: agora, e }) }
    else { toca(e, s.id); S.signal({ k: 'vfx', s: s.id, by: S.me.id, e }) }
    if (o.olhe && dono()) { const p = e.tk ? S.chars[e.tk] && G.center(S.chars[e.tk]) : { x: e.x, y: e.y }; if (p) { S.signal({ k: 'olhe', s: s.id, by: S.me.id, x: p.x, y: p.y }); if (s === M.scene()) M.olhar(p) } } return true
  };
  /* só neste navegador: usado quando o efeito já veio pelo registro */
  V.soAqui = (e: Solto, sid: Solto) => { e = V.limpa({ ...e, z: Math.floor(Math.random() * 1e6) }); if (e && !e.l && !document.hidden) toca(e, sid || M.scene()?.id) };
  V.sinal = (d: Solto, mestre: Solto) => { if (d.k === 'vfxfim') { if (mestre) { vivos.length = 0; M.kick() } return } if (!mestre && S.camp?.settings?.playersVfx === false) return; const e = V.limpa(d.e); if (e && !e.l && typeof d.s === 'string' && !document.hidden) toca(e, d.s) };
  V.desliga = (l: Solto) => { for (const d of l) if (S.draws[d.id] && (dono() || d.by === S.me.id)) S.del('draw', d.id) };
  V.para = () => { vivos.length = 0; if (dono()) { S.signal({ k: 'vfxfim', s: M.scene()?.id, by: S.me.id }) } V.desliga(V.ligados()); M.kick() };
  /* efeito preso a uma ficha apagada não tem mais onde aparecer */
  let varre: Solto = 0; V.varre = () => { if (varre || !S.ready || S.readonly || !dono()) return; const orf = () => Object.values<Solto>(S.draws).filter((d: Solto) => d.k === 'vfx' && (d.e?.tk && !S.chars[d.e.tk] || d.e?.tk2 && !S.chars[d.e.tk2])); if (!orf().length) return; const cid = S.cid; varre = setTimeout(() => { varre = 0; if (S.ready && S.cid === cid) S.calado(() => { for (const d of orf()) S.del('draw', (d as Solto).id) }) }, 4000) };

  /* ---------- prévia ---------- */
  /* desenha a configuração num quadro: parada (foto) ou em movimento enquanto ele estiver na tela. le() devolve {e, traj} */
  const montaPrev = (cv: Solto, e: Solto, traj: Solto) => { const c: Solto = cria(e, 0), Z0 = cv.width, H0 = cv.height; c.traj = false; if (traj) { const Z = cl(H0 / (2.6 + Math.max(0, e.s - 1) * 1.4), 12, 60), w = Z0 / Z, h = H0 / Z; poe(c, { x: Math.min(1.15, w * .27), y: h / 2 }, { x: w - Math.min(TIPOS[(parteId(e.i) as Solto)[0]].soFim ? w * .45 : 1.2, w * .45), y: h / 2 }); c.Z = Z } else { const Z = Math.min(Z0, H0) / (2 * e.s * 1.12 + .5); poe(c, { x: Z0 / Z / 2, y: H0 / Z / 2 }, null); c.Z = Z } return c };
  const quadroPrev = (cv: Solto, c: Solto, fundo = true) => { const g = cv.getContext('2d'); g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.fillStyle = '#1b2540'; g.fillRect(0, 0, cv.width, cv.height); g.scale(c.Z, c.Z); const peca = (p: Solto, cor: Solto) => { g.globalAlpha = 1; g.fillStyle = INK; g.beginPath(); g.arc(p.x, p.y, .44, 0, TAU); g.fill(); g.fillStyle = cor; g.beginPath(); g.arc(p.x, p.y, .38, 0, TAU); g.fill() }; pinta(g, c, 'chao'); if (fundo) { if (c.par) peca(c.p, '#6ea8fe'); peca(c.q, c.par ? '#ff8a75' : '#6ea8fe') } pinta(g, c, 'cima') };
  V.foto = (cv: Solto, e: Solto) => { e = V.limpa({ ...e, z: 7 }); if (!e) return; const T = TIPOS[(parteId(e.i) as Solto)[0]], c: Solto = montaPrev(cv, e, T.usos[0] === 'traj'); c.k = T.foto ?? .5; c.t = T.sust ? 1.3 : c.k * 2; c.rel = c.t; c.o = 1; quadroPrev(cv, c, false) };
  V.previa = (cv: Solto, le: Solto) => {
    let chave = '', c: Solto = null, t0 = 0, z = 1; const f = (t: Solto) => {
      if (!cv.isConnected) return; const o = le(), e = o && V.limpa({ ...o.e, z }); if (e) {
        const k = JSON.stringify({ ...e, z: 0 }) + o.traj; if (k !== chave || !c) { chave = k; t0 = t; c = montaPrev(cv, e, o.traj) }
        const el = (t - t0) / 1000; if (c.T.liga && !c.par) { const w = cv.width / c.Z, h = cv.height / c.Z; c.q = { x: w / 2 + Math.cos(el * 1.6) * w * .3, y: h / 2 + Math.sin(el * 3.2) * h * .22 }; const l = c.marcas || (c.marcas = []); l.push({ x: c.q.x, y: c.q.y, t: el, i: l.length ? l[l.length - 1].i + 1 : 0 }); if (l.length > 90) l.shift() }
        if (passo(c, Math.max(0, el))) quadroPrev(cv, c); else if (el > total(c) + .35) { z = 1 + Math.floor(Math.random() * 999); chave = '' } else { const o0 = c.o; c.o = 0; quadroPrev(cv, c); c.o = o0 }
      }
      calm.matches ? setTimeout(() => f(performance.now()), 400) : requestAnimationFrame(f)
    }; setTimeout(() => f(performance.now()))
  };
}

/* Janelas e editores: ações, efeitos, características, variáveis, blocos, itens, personagens, cenas e regras. */
function vttEditores(root: Solto) {
  'use strict';
  const { S, E, G, M, U } = root, D: Solto = {}; root.D = D;
  /* cria elementos sem passar texto por HTML */
  const h = root.h = (t: Solto, p: Solto, ...k: Solto[]) => {
    const e = document.createElement(t); for (const a in p || {}) { const v = p[a]; if (v == null || v === false) continue; if (a.startsWith('on')) e.addEventListener(a.slice(2), v); else if (a === 'class') e.className = v; else if (a === 'style') e.style.cssText = v; else if (a in e && !['list', 'form', 'type', 'width', 'height', 'role'].includes(a)) e[a] = v; else e.setAttribute(a, v === true ? '' : v) }
    for (const c of k.flat(9)) if (c != null && c !== false) e.append(c.nodeType ? c : String(c)); return e
  };
  const ic = root.ic = (n: Solto) => { const s = document.createElement('span'); s.innerHTML = root.iconSvg(n); return s.firstChild };
  const btn = root.btn = (txt: Solto, fn: Solto, o: Solto = {}) => h('button', { type: 'button', class: 'b ' + (o.c || ''), title: o.t, disabled: o.off, 'aria-label': o.t, onclick: fn }, o.i && ic(o.i), txt);
  const disc = root.disc = (c: Solto, cls?: Solto) => { const col = M.teamColor(c), src = S.imgUrl(c.img) || root.artUri(c.art, col); return h('span', { class: 'disc ' + (c.kind === 'totem' || c.kind === 'objeto' ? 'sq ' : '') + (c.down ? 'off ' : '') + (c.forma === 'cheia' ? 'int ' : '') + (cls || ''), style: 'background:' + M.rgba(col, 1) }, h('img', { src, alt: '' })) };
  let nid = 0; const fid = () => 'f' + (++nid);
  const camp = () => S.camp;

  /* ---------- janelas ---------- */
  /* janelas soltas podem ser arrastadas pelo título e deixam o mapa livre; as outras pedem uma resposta */
  let topZ = 1;
  /* área onde a janela fica (começa embaixo do banner): left e top da janela contam a partir dela, não do canto da tela */
  D.area = (box: Solto) => { const p = box.offsetParent; if (!p) return { x: 0, y: 0, w: innerWidth, h: innerHeight }; const r = p.getBoundingClientRect(); return { x: r.left + p.clientLeft, y: r.top + p.clientTop, w: p.clientWidth, h: p.clientHeight } };
  D.drag = (box: Solto, handle: Solto, o: Solto = {}) => {
    const place = (x: Solto, y: Solto) => { const a = D.area(box), w = box.offsetWidth; x = E.clamp(x, 70 - w, a.w - 70); y = E.clamp(y, 0, a.h - 44); box.style.left = x + 'px'; box.style.top = y + 'px'; o.moved?.(x, y) };
    handle.addEventListener('pointerdown', (e: Solto) => { o.raise?.(); if (e.button || e.target.closest('button,input,select')) return; e.preventDefault(); const r = box.getBoundingClientRect(), a = D.area(box), ox = e.clientX - r.left + a.x, oy = e.clientY - r.top + a.y; handle.setPointerCapture(e.pointerId); box.classList.add('mv'); const mv = (q: Solto) => place(q.clientX - ox, q.clientY - oy), up = () => { box.classList.remove('mv'); handle.removeEventListener('pointermove', mv); handle.removeEventListener('pointerup', up); handle.removeEventListener('pointercancel', up); o.done?.() }; handle.addEventListener('pointermove', mv); handle.addEventListener('pointerup', up); handle.addEventListener('pointercancel', up) }); return place
  };
  /* canto que muda o tamanho de uma janela */
  D.grip = (box: Solto, done: Solto) => { const g = h('div', { class: 'grip', 'aria-hidden': 'true' }); g.addEventListener('pointerdown', (e: Solto) => { e.preventDefault(); e.stopPropagation(); g.setPointerCapture(e.pointerId); const x0 = e.clientX - box.offsetWidth, y0 = e.clientY - box.offsetHeight, mv = (q: Solto) => { box.style.width = E.clamp(q.clientX - x0, 290, innerWidth) + 'px'; box.style.height = E.clamp(q.clientY - y0, 200, innerHeight) + 'px' }, up = () => { g.removeEventListener('pointermove', mv); g.removeEventListener('pointerup', up); done?.() }; g.addEventListener('pointermove', mv); g.addEventListener('pointerup', up) }); return g };
  /* bordas e cantos que mudam o tamanho de uma janela solta, como no Windows */
  D.bordas = (box: Solto, done: Solto) => {
    for (const l of ['n', 's', 'e', 'w', 'ne', 'nw', 'sw', 'se']) {
      const b = h('div', { class: 'bd bd-' + l, 'aria-hidden': 'true' }); b.addEventListener('pointerdown', (e: Solto) => {
        if (e.button) return; e.preventDefault(); b.setPointerCapture(e.pointerId); const X = box.offsetLeft, Y = box.offsetTop, W = box.offsetWidth, H = box.offsetHeight, a = D.area(box), lim = (v: Solto, lo: Solto, hi: Solto) => E.clamp(v, lo, Math.max(lo, hi));
        const mv = (q: Solto) => { const dx = q.clientX - e.clientX, dy = q.clientY - e.clientY, s = box.style; if (l.includes('e')) s.width = lim(W + dx, 290, a.w - X) + 'px'; if (l.includes('w')) { const w = lim(W - dx, 290, X + W); s.width = w + 'px'; s.left = X + W - w + 'px' } if (l.includes('s')) s.height = lim(H + dy, 200, a.h - Y) + 'px'; if (l[0] === 'n') { const w = lim(H - dy, 200, Y + H); s.height = w + 'px'; s.top = Y + H - w + 'px' } };
        const up = () => { b.removeEventListener('pointermove', mv); b.removeEventListener('pointerup', up); b.removeEventListener('pointercancel', up); done?.() }; b.addEventListener('pointermove', mv); b.addEventListener('pointerup', up); b.addEventListener('pointercancel', up)
      }); box.append(b)
    }
  };
  const stack: Solto = []; D.stack = stack; D.top = () => stack[stack.length - 1];
  /* a janela de cima que impede o uso do mapa, se houver */
  D.modal = () => stack.filter((m: Solto) => !m.float).pop();
  const small = () => matchMedia('(max-width:640px)').matches; D.small = small;
  D.open = (o: Solto) => {
    const same = o.key && stack.find((m: Solto) => m.key === o.key); if (same) { same.raise(); return same }
    const back: Solto = document.activeElement, m = { ...o, draft: o.draft, base: JSON.stringify(o.draft ?? null), n: ++nwin }; const bodyEl = h('div', { class: 'mb' }), sub = h('div', { class: 'sub', role: 'tablist', hidden: !o.tabs }), foot = h('div', { class: 'mf' }), head = h('div', { class: 'mh' }, h('h2', {}, o.title), h('button', { type: 'button', title: 'Fechar', 'aria-label': 'Fechar', onclick: () => m.close(true) }, ic('x')));
    const box = h('form', { style: '--w:' + (o.w || 560) + 'px', onsubmit: (e: Solto) => { e.preventDefault(); if (o.save) m.save() }, novalidate: true, role: 'dialog', 'aria-modal': o.float ? null : 'true', 'aria-label': o.title }, head, sub, bodyEl, foot);
    if (o.cls) box.classList.add(o.cls);
    const el = h('div', { class: 'md' + (o.float ? ' fl' : ''), onpointerdown: (e: Solto) => { if (e.target === el && !o.float) m.close(true) } }, box); m.el = el; m.tab = o.tab || 0; m.raise = () => { if (o.float) el.style.zIndex = 20 + (++topZ % 9000) };
    if (o.size && !small()) { box.style.width = Math.min(o.size[0], innerWidth - 16) + 'px'; box.style.height = Math.min(o.size[1], innerHeight - 16) + 'px'; box.append(D.grip(box)) }
    if (o.float && !small()) { D.bordas(box, () => { m.moved = true }); if (!o.size) box.append(h('div', { class: 'grip', 'aria-hidden': 'true' })) }
    if (o.float) { box.addEventListener('pointerdown', m.raise); D.drag(box, head, { raise: m.raise, moved: () => { m.moved = true } }) }
    m.refresh = () => {
      nid = m.n * 1000; const y = bodyEl.scrollTop, fo = document.activeElement?.id; if (o.tabs) { sub.replaceChildren(...o.tabs.map((t: Solto, i: Solto) => h('button', { type: 'button', role: 'tab', 'aria-selected': String(i === m.tab), onclick: () => { const same = JSON.stringify(m.draft ?? null) === m.base; m.tab = i; m.refresh(); bodyEl.scrollTop = 0; if (same) m.base = JSON.stringify(m.draft ?? null) } }, t[0]))); bodyEl.replaceChildren(...[o.tabs[m.tab][1](m.draft, m.refresh)].flat(9).filter(Boolean)) } else bodyEl.replaceChildren(...[o.body(m.draft, m.refresh, m)].flat(9).filter(Boolean)); bodyEl.scrollTop = y; refocus(box, fo);
      foot.replaceChildren(...[o.del && btn(o.delText || 'Apagar', () => D.ask('Apagar “' + (m.draft?.name || o.title) + '”?', 'Isso não pode ser desfeito.', 'Apagar', () => { o.del(); m.close() }), { c: 'no', i: 'lixo' }), ...(o.foot ? [o.foot(m)].flat() : []), h('span', { class: 'sp' }), o.save && btn('Cancelar', () => m.close(true)), o.save && h('button', { type: 'submit', class: 'b go' }, o.saveText || 'Salvar')].filter(Boolean)); foot.hidden = !foot.textContent; foot.style.display = foot.textContent ? '' : 'none'; if (o.float && !m.moved && !small() && box.style.top) { const over = box.offsetTop + box.offsetHeight + 8 - D.area(box).h; if (over > 0) box.style.top = Math.max(8, box.offsetTop - over) + 'px' }
    };
    m.close = (ask: Solto) => { if (ask && o.save && JSON.stringify(m.draft ?? null) !== m.base) return D.ask('Descartar as mudanças?', 'O que você editou em “' + o.title + '” não foi salvo.', 'Descartar', () => m.close()); const i = stack.indexOf(m); if (i >= 0) stack.splice(i, 1); el.remove(); o.onclose?.(); if (back?.isConnected) back.focus?.({ preventScroll: true }) };
    m.save = () => { const er = o.check?.(m.draft); if (er) { U.toast(er); return } const r = o.save(m.draft); if (r !== false) m.close() };
    stack.push(m); (document.getElementById('modals') as Solto).append(el); m.refresh(); m.base = JSON.stringify(m.draft ?? null);
    if (o.float && !small()) { const k = stack.filter((q: Solto) => q.float).length - 1, { w: W, h: H } = D.area(box), w = box.offsetWidth, hh = box.offsetHeight; box.style.left = E.clamp((W - w) / 2 + k * 26, 8, Math.max(8, W - w - 8)) + 'px'; box.style.top = E.clamp((H - hh) / 2 + k * 26, 8, Math.max(8, H - hh - 8)) + 'px' }
    m.raise(); (box.querySelector('.mb input:not([type=color],[type=checkbox]),.mb button,.mf button') || box).focus?.({ preventScroll: true }); return m
  };
  let nwin = 0;
  /* devolve o foco e o cursor ao mesmo campo depois de redesenhar */
  const refocus = D.refocus = (box: Solto, id: Solto, a?: Solto, b?: Solto) => { if (!id) return; const f: Solto = document.getElementById(id); if (!f || !box.contains(f)) return; f.focus({ preventScroll: true }); if (a != null) try { f.setSelectionRange(a, b) } catch { } };
  D.ask = (title: Solto, text: Solto, yes: Solto, fn: Solto, no: Solto) => D.open({ title, w: 420, draft: null, body: () => h('p', {}, text), foot: (m: Solto) => [btn(no || 'Voltar', () => m.close()), h('span', { class: 'sp' }), btn(yes, () => { m.close(); fn() }, { c: 'go' })] });
  addEventListener('keydown', e => { const m = D.modal() || stack.find((q: Solto) => q.el.contains(document.activeElement)); if (!m) return; if (e.key === 'Escape') { e.stopImmediatePropagation(); m.close(true) } else if (e.key === 'Tab' && !m.float) { const f = [...m.el.querySelectorAll('button,input,select,textarea,a[href]')].filter(x => !x.disabled && x.offsetParent); if (!f.length) return; const a = f[0], z = f[f.length - 1]; if (e.shiftKey && document.activeElement === a) { z.focus(); e.preventDefault() } else if (!e.shiftKey && document.activeElement === z) { a.focus(); e.preventDefault() } } }, true);
  D.ids = (n: Solto) => { nid = n }; D.newWin = () => ++nwin;

  /* ---------- campos ligados ao rascunho ---------- */
  const f = D.f = (label: Solto, input: Solto, hint?: Solto) => { const id = input.id || (input.id = fid()); return h('label', { class: 'f', htmlFor: id }, h('span', {}, label), input, hint && h('small', {}, hint)) };
  const inp = D.inp = (o: Solto, k: Solto, p: Solto = {}) => h('input', { id: fid(), type: p.type || (p.num ? 'number' : 'text'), value: o[k] ?? '', placeholder: p.ph, min: p.min, max: p.max, step: p.step || (p.num ? 'any' : undefined), class: p.c, inputmode: p.num ? 'decimal' : undefined, 'aria-label': p.t, maxLength: p.num ? undefined : p.len || 200, oninput: (e: Solto) => { o[k] = p.num ? (e.target.value === '' ? (p.blank ? '' : 0) : +e.target.value) : e.target.value; p.on?.(e) } });
  const area = (o: Solto, k: Solto, p: Solto = {}) => h('textarea', { id: fid(), value: o[k] ?? '', placeholder: p.ph, maxLength: 4000, oninput: (e: Solto) => { o[k] = e.target.value } });
  const sel = D.sel = (o: Solto, k: Solto, opts: Solto, on?: Solto, p: Solto = {}) => { const s = h('select', { id: fid(), 'aria-label': p.t, class: p.c, onchange: (e: Solto) => { o[k] = p.num ? +e.target.value : e.target.value; on?.() } }, ...opts.map((q: Solto) => Array.isArray(q[1]) ? h('optgroup', { label: q[0] }, ...q[1].map(z => h('option', { value: z[0] }, z[1]))) : h('option', { value: q[0] }, q[1]))); s.value = o[k] ?? ''; if (s.selectedIndex < 0 && opts.length && !Array.isArray(opts[0][1])) { if (p.req) { o[k] = opts[0][0]; s.selectedIndex = 0 } else { s.prepend(h('option', { value: o[k] ?? '' }, p.none || 'Escolha')); s.selectedIndex = 0 } } return s };
  const chk = D.chk = (o: Solto, k: Solto, label: Solto, on?: Solto) => h('label', { class: 'ck' }, h('input', { type: 'checkbox', id: fid(), checked: !!o[k], onchange: (e: Solto) => { o[k] = e.target.checked; on?.() } }), label);
  const col = (o: Solto, k: Solto) => h('input', { type: 'color', id: fid(), value: /^#[0-9a-f]{6}$/i.test(o[k] || '') ? o[k] : '#6ea8fe', oninput: (e: Solto) => { o[k] = e.target.value } });
  let lastF: Solto = null;
  const form = (o: Solto, k: Solto, p: Solto = {}) => { const i = inp(o, k, { ph: p.ph || 'ex.: 2d6+for', on: () => v(), c: p.c, t: p.t }), er = h('small', { class: 'err' }); const v = () => { const e = E.formulaError(o[k], camp()); er.textContent = e; er.hidden = !e; i.setAttribute('aria-invalid', e ? 'true' : 'false') }; i.addEventListener('focus', () => { lastF = [i, o, k] }); v(); return p.bare ? h('span', { style: 'flex:1 1 110px;display:grid' }, i, er) : [i, er] };
  const ff = (label: Solto, o: Solto, k: Solto, hint?: Solto, p?: Solto) => { const [i, er] = form(o, k, p); return h('label', { class: 'f', htmlFor: i.id }, h('span', {}, label), i, er, hint && h('small', {}, hint)) };
  const nameBar = () => h('details', {}, h('summary', { class: 'lk' }, 'Nomes que você pode usar nas fórmulas'), h('div', { class: 'names', style: 'margin-top:7px' }, ...E.names(camp()).map(([id, n]: Solto) => h('button', { type: 'button', title: 'Inserir ' + id, onpointerdown: (e: Solto) => e.preventDefault(), onclick: () => { if (!lastF?.[0].isConnected) return U.toast('Clique antes no campo da fórmula.'); const [i, o, k] = lastF, a = i.selectionStart ?? i.value.length; i.setRangeText(id, a, i.selectionEnd ?? a, 'end'); o[k] = i.value; i.dispatchEvent(new Event('input')); i.focus() } }, n + ' = ' + id))), h('small', {}, 'Para ler o alvo, ponha “alvo.” antes: alvo.vida. Também valem min(), max(), piso(), teto() e 4d6kh3 (fica com os 3 maiores).'));
  const fs = (t: Solto, ...k: Solto[]) => h('fieldset', {}, h('legend', {}, t), ...k);
  const iconPick = (o: Solto, k: Solto, rf: Solto, list = root.ACTION_ICONS) => h('div', { class: 'icp', role: 'group', 'aria-label': 'Ícone' }, ...list.map((n: Solto) => h('button', { type: 'button', title: n, 'aria-label': n, 'aria-pressed': String(o[k] === n), onclick: () => { o[k] = n; rf() } }, ic(n))));
  const opt = (l: Solto) => (l || []).map((x: Solto) => [x.id, x.name]);
  const delb = (l: Solto, i: Solto, rf: Solto) => btn('', () => { l.splice(i, 1); rf() }, { c: 'sm ic', i: 'x', t: 'Tirar' });
  const newId = (name: Solto, list: Solto) => { let b = E.slug(name).slice(0, 18), i = b, n = 2; const used = new Set<Solto>([...(list || []).map((x: Solto) => x.id), ...E.names(camp()).map((x: Solto) => x[0])]); while (used.has(i) || /^d\d/.test(i)) i = b + n++; return i };

  /* ---------- condições, bônus, gatilhos ---------- */
  const keyOpts = (t: Solto) => (({ var: opt(camp().vars), attr: opt(camp().attrs), eff: opt(camp().effects), kind: camp().kinds.map((k: Solto) => [k.id, k.tile ? 'Piso: ' + k.name : k.name]), trait: opt(camp().traits), team: opt(camp().teams), field: opt(E.fieldList(camp())), ...Object.fromEntries(Object.entries<Solto>(E.chaves(camp())).map(([k, l]) => [k, opt(l)])) } as Solto)[t] || []);
  const conds = D.conds = (o: Solto, k: Solto, rf: Solto, p: Solto = {}) => {
    const c = o[k] || (o[k] = { mode: 'all', list: [] }); return h('div', { class: 'col' }, c.list.length > 1 && h('div', { class: 'rr' }, h('span', {}, 'Precisa valer'), sel(c, 'mode', [['all', 'tudo isto'], ['any', 'qualquer uma']])),
      ...c.list.map((q: Solto, i: Solto) => { const d = E.CONDS[q.t] || E.CONDS.hpPct; return h('div', { class: 'rr' }, p.target !== false && sel(q, 'of', [['self', 'Quem usa'], ['target', 'O alvo']], null, { req: 1, t: 'De quem' }), sel(q, 't', Object.entries<Solto>(E.CONDS).filter(([a]) => !p.tipos || p.tipos.includes(a)).map(([a, b]: Solto) => [a, b.n]), () => { delete q.k; rf() }, { t: 'Condição' }), d.key && (d.key === 'text' ? inp(q, 'k', q.t === 'livre' ? { t: 'Requisito', ph: 'ex.: treinou com o mestre Oran' } : q.t === 'acao' ? { t: 'Nome da ação', ph: 'nome da ação' } : { t: 'Nome do item', ph: 'nome do item' }) : sel(q, 'k', keyOpts(d.key), null, { req: 1, t: 'Qual' })), d.r && h('span', {}, 'em'), d.r && inp(q, 'r', { num: 1, c: 'n', t: 'Casas' }), d.r && h('span', {}, 'casas:'), d.num && sel(q, 'op', E.OPS, null, { req: 1, t: 'Comparação' }), d.num && inp(q, 'v', { num: 1, c: 'n', t: 'Valor' }), delb(c.list, i, rf)) }),
      h('div', {}, btn(p.nome || 'Condição', () => { c.list.push({ of: 'self', ...(p.novo || { t: 'hpPct', op: '<', v: 50 }) }); rf() }, { c: 'sm', i: 'mais' })))
  };
  const mods = D.mods = (o: Solto, k: Solto, rf: Solto) => { const l = o[k] || (o[k] = []); return h('div', { class: 'col' }, ...l.map((m: Solto, i: Solto) => h('div', { class: 'st' }, h('div', { class: 'rr' }, sel(m, 's', E.statList(camp()), null, { t: 'O que muda' }), sel(m, 'op', [['+', 'soma'], ['%', 'soma em %'], ['=', 'fixa em']], null, { t: 'Como' }), h('input', { class: 'n', value: m.v, 'aria-label': 'Valor', id: fid(), oninput: (e: Solto) => { const v = e.target.value.trim(); m.v = v !== '' && !isNaN(v) ? +v : v } }), delb(l, i, rf)), m.conds?.list?.length ? h('div', { class: 'col' }, h('small', {}, 'Só vale quando:'), conds(m, 'conds', rf, { target: false })) : h('div', {}, h('button', { type: 'button', class: 'lk', onclick: () => { m.conds = { mode: 'all', list: [{ t: 'hpPct', op: '<', v: 50 }] }; rf() } }, 'Só valer em certa condição')))), h('div', {}, btn('Bônus ou penalidade', () => { l.push({ s: 'dmg', op: '+', v: 1 }); rf() }, { c: 'sm', i: 'mais' }))) };
  const evOpts = () => E.EVENTS.map((e: Solto) => [e[0], e[1]]);
  const triggers = D.triggers = (o: Solto, k: Solto, rf: Solto) => { const l = o[k] || (o[k] = []); return h('div', { class: 'col' }, ...l.map((t: Solto, i: Solto) => h('div', { class: 'st' }, h('div', { class: 'rr' }, h('span', {}, 'A cada'), inp(t, 'per', { num: 1, c: 'n', min: 1, t: 'Quantidade' }), sel(t, 'on', evOpts(), () => { delete t.so; rf() }, { t: 'Acontecimento' }), E.FILTRO[t.on] && inp(t, 'so', { t: 'Só com este nome', ph: 'qualquer ' + E.FILTRO[t.on][0] }), sel(t, 'once', [['', 'sem limite'], ['turno', '1 vez por turno'], ['combate', '1 vez por combate']], null, { t: 'Limite' }), delb(l, i, rf)), conds(t, 'conds', rf), h('small', {}, 'Então (o alvo é quem estava do outro lado do acontecimento):'), steps(t, 'blocks', rf, { plain: 1 }))), h('div', {}, btn('Gatilho', () => { l.push({ id: E.rid(), on: 'turnStart', per: 1, once: '', blocks: [] }); rf() }, { c: 'sm', i: 'mais' }))) };

  /* ---------- desenho de blocos ---------- */
  const PW = 9, PH = 7; const grow = (p: Solto) => { const g = Array.from({ length: PH }, () => Array(PW).fill('0')), H = p.length, W = p[0].length, ox = 4 - Math.floor(W / 2), oy = 3 - Math.floor(H / 2); p.forEach((r: Solto, j: Solto) => [...r].forEach((v, i) => { if (v === '1' && g[j + oy] && i + ox >= 0 && i + ox < PW) g[j + oy][i + ox] = '1' })); return g };
  const PRE = { 'Linha': ['11111'], 'Curva': ['11111', '10001'], 'Fechado': ['11111', '10001', '10001', '10001', '11111'], 'Cruz': ['00100', '00100', '11111', '00100', '00100'], 'Cheio': ['111', '111', '111'], 'Roda': ['01110', '10001', '10001', '10001', '01110'], 'Xadrez': ['10101', '01010', '10101'] };
  const pattern = (b: Solto, rf: Solto) => {
    const g = grow(b.pat || ['1']), kind = E.byId(camp().kinds, b.kind); let on: Solto = null; const save = () => { b.pat = g.map(r => r.join('')) }; const el = h('div', { class: 'pat', style: '--c:' + M.rgba(kind?.color, 1) + ';grid-template-columns:repeat(' + PW + ',30px)' }, ...g.flatMap((r, j) => r.map((v, i) => h('button', { type: 'button', 'data-c': i + ',' + j, 'aria-label': 'Casa ' + (i + 1) + ', ' + (j + 1), class: v === '1' ? 'on' : '', onclick: (e: Solto) => { if (e.detail === 0) { g[j][i] = g[j][i] === '1' ? '0' : '1'; e.currentTarget.classList.toggle('on', g[j][i] === '1'); save() } } }, i === 4 && j === 3 ? '•' : ''))));
    const hit = (e: Solto) => { const q: Solto = document.elementFromPoint(e.clientX, e.clientY)?.closest?.('[data-c]'); if (!q || !el.contains(q)) return; const [i, j] = q.dataset.c.split(',').map(Number); if (on === null) on = g[j][i] === '1' ? '0' : '1'; g[j][i] = on; q.classList.toggle('on', on === '1'); save() };
    el.addEventListener('pointerdown', (e: Solto) => { e.preventDefault(); on = null; hit(e); const mv = (x: Solto) => hit(x), up = () => { removeEventListener('pointermove', mv); removeEventListener('pointerup', up) }; addEventListener('pointermove', mv); addEventListener('pointerup', up) });
    return h('div', { class: 'col' }, el, h('div', { class: 'row' }, ...Object.entries<Solto>(PRE).map(([n, p]) => btn(n, () => { b.pat = p.slice(); rf() }, { c: 'sm' })), btn('Limpar', () => { b.pat = ['0']; rf() }, { c: 'sm' })), h('small', {}, 'Arraste para pintar. O ponto marca onde o jogador clica; ao usar, ele ainda pode girar o desenho.'))
  };

  /* ---------- passos (o que a ação faz) ---------- */
  const params = (b: Solto, rf: Solto) => {
    const c = camp(); switch (b.type) {
      case 'damage': return [ff('Dano', b, 'f'), f('Tipo', sel(b, 'dt', opt(c.dtypes), null, { req: 1 })), f('Rouba vida (%)', inp(b, 'drain', { num: 1, min: 0 })), f('Multiplica por (%)', inp(b, 'mult', { num: 1, ph: '100' }), '50 = metade do dano')];
      case 'heal': return ff('Cura', b, 'f'); case 'shield': return ff('Vida temporária', b, 'f');
      case 'effect': return [f('Efeito', sel(b, 'eff', opt(c.effects), null, { req: 1 })), f('Rodadas', inp(b, 'rounds', { num: 1, blank: 1 }), '0 = até alguém tirar'), ff('Acúmulos', b, 'stacks')];
      case 'cleanse': return f('Remover', sel(b, 'eff', [['*bad', 'todos os ruins'], ['*good', 'todos os bons'], ['*all', 'todos'], ...opt(c.effects)]));
      case 'vari': return [f('Variável', sel(b, 'v', opt(c.vars), null, { req: 1 })), f('Como', sel(b, 'op', [['+', 'aumenta'], ['-', 'diminui'], ['=', 'fica em']])), ff('Quanto', b, 'f')];
      case 'campo': return [f('Campo', sel(b, 'k', opt(E.fieldList(c)), null, { none: 'Crie campos em Modelos de ficha' })), f('Como', sel(b, 'op', [['+', 'aumenta'], ['-', 'diminui'], ['=', 'fica em']])), ff('Quanto', b, 'f')];
      case 'test': return [f('Atributo', sel(b, 'attr', opt(c.attrs), null, { req: 1 })), ff('Dificuldade (CD)', b, 'dc')];
      case 'blocks': return [f('Bloco', sel(b, 'kind', opt(c.kinds.filter((k: Solto) => !k.tile)), rf, { req: 1 })), f('Duração em rodadas', inp(b, 'rounds', { num: 1 }), '0 = fica no mapa'), f('Como o jogador coloca', sel(b, 'place', [['pattern', 'desenho pronto, que gira'], ['free', 'escolhe casa por casa']], rf)), b.place === 'free' && f('Quantas casas', inp(b, 'n', { num: 1, min: 1 }), 'O alvo da ação precisa ser “Um ponto do mapa”.')];
      case 'clear': return f('Raio em casas', inp(b, 'r', { num: 1 }));
      case 'summon': return [f('Personagem modelo', sel(b, 'tpl', opt(Object.values<Solto>(S.chars).filter((x: Solto) => x.tpl)), null, { none: 'Escolha um modelo' }), 'Marque uma ficha como modelo para ela aparecer aqui.'), ff('Quantos', b, 'f'), f('Duração em rodadas', inp(b, 'rounds', { num: 1 }), '0 = até ser derrubado')];
      case 'push': return [f('Direção', sel(b, 'dir', [['away', 'empurra'], ['pull', 'puxa']])), f('Casas', inp(b, 'n', { num: 1, min: 1 }))];
      case 'light': return [f('Luz forte', inp(b, 'bright', { num: 1 })), f('Luz fraca até', inp(b, 'dim', { num: 1 })), f('Cor', col(b, 'color')), f('Rodadas', inp(b, 'rounds', { num: 1 }))];
      case 'coins': return [f('O que acontece', sel(b, 'mode', [['steal', 'rouba do alvo'], ['lose', 'alvo perde'], ['gain', 'alvo ganha']])), ff('Quantia', b, 'f'), f('Moeda', sel(b, 'cur', opt(c.currencies), null, { req: 1 }))];
      case 'extra': return [f('Dá', sel(b, 'what', [...E.actKinds(c).filter((k: Solto) => k.id !== 'tp_livre').map((k: Solto) => [k.id === 'tp_acao' ? 'acts' : 'k:' + k.id, k.name]), ['moved', 'casas de movimento']])), ff('Quanto', b, 'f')];
      case 'chain': return f('Habilidade da biblioteca', sel(b, 'act', opt(c.actions)));
      case 'say': return f('Texto', inp(b, 'x', { ph: 'O chão treme sob {alvo}.' }), 'Use {eu} e {alvo}.')
    }return null
  };
  const steps = D.steps = (o: Solto, k: Solto, rf: Solto, p: Solto = {}) => {
    const l = o[k] || (o[k] = []); const add = { t: '' }; return h('div', { class: 'col' }, ...l.map((b: Solto, i: Solto) => {
      const T = E.TYPES[b.type] || { n: '?' }, test = p.hit === 'test'; if (!b.id) b.id = E.rid();
      const whens = E.WHEN.map(([a, n]: Solto) => [a, test ? (({ hit: 'Se falhar no teste', miss: 'Se passar no teste', always: 'Passando ou não' } as Solto)[a] || n) : p.hit === 'auto' && a === 'hit' ? 'Em cada alvo' : n]).filter((w: Solto) => !(p.hit !== 'ca' && w[0] === 'crit') && !(p.hit === 'auto' && w[0] === 'miss'));
      return h('div', { class: 'st' }, h('div', { class: 'row' }, h('b', { class: 'sp' }, T.n), i > 0 && btn('', () => { l.splice(i - 1, 0, l.splice(i, 1)[0]); rf() }, { c: 'sm ic', i: 'subir', t: 'Subir' }), btn('', () => { const c = E.clone(b); c.id = E.rid(); l.splice(i + 1, 0, c); rf() }, { c: 'sm ic', i: 'copiar', t: 'Duplicar' }), delb(l, i, rf)),
        h('div', { class: 'rr' }, !p.plain && sel(b, 'when', whens, null, { t: 'Quando', req: 1 }), !T.pt && b.type !== 'say' && sel(b, 'to', E.TO.map((q: Solto) => ['self', 'target'].includes(q[0]) ? [q[0], 'afeta ' + q[1]] : [q[0], 'afeta ' + q[1]]), rf, { t: 'Quem', req: 1 }), !T.pt && /allies|enemies/.test(b.to || '') && h('span', {}, 'até'), !T.pt && /allies|enemies/.test(b.to || '') && inp(b, 'r', { num: 1, c: 'n', t: 'Casas, 0 = todos' }), !T.pt && /allies|enemies/.test(b.to || '') && h('span', {}, 'casas (0 = todos)')),
        h('div', { class: 'gf' }, ...[params(b, rf)].flat().filter(Boolean)), b.type === 'blocks' && b.place !== 'free' && pattern(b, rf),
        b.type === 'test' && h('div', { class: 'col' }, h('b', {}, 'Se falhar'), steps(b, 'fail', rf, { plain: 1 }), h('b', {}, 'Se passar'), steps(b, 'pass', rf, { plain: 1 })),
        h('details', { open: +b.chance < 100 || b.conds?.list?.length > 0 }, h('summary', { class: 'lk' }, 'Chance e condições deste passo'), h('div', { class: 'col', style: 'padding-top:7px' }, h('div', { class: 'rr' }, h('span', {}, 'Chance de acontecer (%)'), inp(b, 'chance', { num: 1, c: 'n', min: 1, max: 100, t: 'Chance' })), conds(b, 'conds', rf))))
    }),
      h('div', { class: 'rr' }, (() => { const s = sel(add, 't', [['', 'Adicionar um passo'], ...Object.entries<Solto>(E.TYPES).map(([a, b]: Solto) => [a, b.n])], () => { if (add.t) { l.push(E.newStep(add.t, { ...(p.plain ? { when: 'hit' } : {}), ...(add.t === 'test' && !E.byId(camp().attrs, 'agi') ? { attr: camp().attrs[0]?.id || '' } : {}) })); rf() } }, { t: 'Adicionar um passo' }); s.style.flex = '0 1 260px'; s.style.fontWeight = '650'; return s })()))
  };

  /* escolha do dado: padrão da mesa, um dos comuns ou qualquer número de faces */
  const DICE = [4, 6, 8, 10, 12, 20, 100];
  const dieSel = (o: Solto, rf: Solto, k = 'd', def = 'hit', base = true) => { const v = +o[k] || (base ? 0 : 20), odd = v && !DICE.includes(v), t = { v: odd ? -1 : v }, s = sel(t, 'v', [...(base ? [[0, 'padrão da mesa (d' + E.pool(camp(), def).d + ')']] : []), ...DICE.map(n => [n, 'd' + n]), [-1, 'outro']], () => { o[k] = t.v === -1 ? (odd ? v : 7) : t.v; if ('crit' in o && +o.crit === 20 && o[k] !== 20) o.crit = ''; rf() }, { num: 1 }); return odd ? h('span', { class: 'row nw' }, s, inp(o, k, { num: 1, min: 2, max: 1000, t: 'Faces do dado' })) : s };
  const hitNote = (x: Solto) => {
    const p = h('p', { class: 'note' }), up = () => {
      const df = E.pool(camp(), 'hit'), n = x.n === '' || x.n == null ? df.n : +x.n, d = +x.d || df.d, b: Solto = String(x.bonus || 0).trim(), t = E.hitText(camp(), x); if (!(n >= 1 && n <= 60)) { p.textContent = 'Rola ' + t + ' contra a CA.'; return } const k = isNaN(b) ? null : +b, at = (ca: Solto) => { let q = 0; const cr = x.crit === '' || x.crit == null ? n * d : +x.crit; E.sumP(n, d).forEach((v: Solto, s: Solto) => { if (v && (s >= cr || (s + k >= ca && !(s === n && camp().settings?.crit !== false)))) q += v }); return Math.round(q * 100) + '%' };
      p.textContent = 'Rola ' + t + (k === null ? '. O bônus depende da ficha.' : ': de ' + (n + k) + ' a ' + (n * d + k) + '. Acerta CA 12 em ' + at(12) + ', CA 15 em ' + at(15) + ' e CA 18 em ' + at(18) + ' das vezes.')
    }; up(); setTimeout(() => p.parentNode?.addEventListener('input', up)); return p
  };

  /* ---------- ação ---------- */
  /* o que aparece no mapa quando a ação é usada (M.EFX), com prévia */
  const visual = (x: Solto, rf: Solto) => {
    const g: Solto = {}; for (const [k, e] of Object.entries<Solto>(M.EFX)) (g[(e as Solto).t] = g[(e as Solto).t] || []).push([k, (e as Solto).n]); const o = { cor: x.animCor ? '1' : '' }, dano = () => E.byId(camp().dtypes, (x.steps || []).find((b: Solto) => b.type === 'damage')?.dt)?.color;
    const cv = h('canvas', { width: 300, height: 106, role: 'img', 'aria-label': 'Prévia do efeito', style: 'max-width:100%;border-radius:8px;border:1px solid var(--line);justify-self:start' });
    M.previaEfx(cv, () => ({ anim: x.anim || '', col: M.corEfx(x.anim, x.animCor, dano()), perto: !(+x.target.range > 1) }));
    return h('div', { class: 'col' }, h('div', { class: 'gf' }, f('Efeito', sel(x, 'anim', [['', 'Automático (corte de perto, linha de longe)'], ...Object.entries<Solto>(g), ...(M.vfx?.grupos() || [])], rf)),
      x.anim !== 'nada' && f('Cor', sel(o, 'cor', [['', M.efx(x.anim)?.cor ? 'a do efeito' : 'a do tipo de dano'], ['1', 'escolher']], () => { x.animCor = o.cor ? M.corEfx(x.anim, '', dano()) : ''; rf() })), x.anim !== 'nada' && x.animCor && f('Cor escolhida', col(x, 'animCor'))), x.anim !== 'nada' && cv)
  };
  /* ---------- tipos de ação ---------- */
  const kTxt = (k: Solto) => (k.id === 'tp_acao' ? 'Quantas por turno: na ficha de cada personagem' : k.id === 'tp_livre' ? 'Não gasta nada' : (q => q === '' || q == null ? 'Sem limite' : +q === 0 ? 'Só com o que classes, itens ou efeitos derem' : M.num(+q) + ' por turno')(k.id === 'tp_reacao' ? (camp().settings?.reacoes ?? 1) || '' : k.n)) + (k.fora ? '. Vale fora do próprio turno' : '');
  const kBola = (k: Solto) => h('i', { class: 'akb', style: 'background:' + k.cor });
  D.actKindEd = (id: Solto, then?: Solto) => {
    const l = E.actKinds(camp()), k = E.byId(l, id), fixo = E.KFIXO.includes(id), rea = id === 'tp_reacao';
    return D.open({
      float: true, title: k ? 'Tipo de ação: ' + k.name : 'Novo tipo de ação', w: 520, draft: k ? { ...k, n: rea ? (camp().settings?.reacoes ?? 1) || '' : k.n } : { name: '', cor: '#ff7a8a', n: 1, fora: false },
      check: (v: Solto) => !v.name.trim() ? 'Dê um nome para o tipo.' : l.some((q: Solto) => q.id !== id && E.slug(q.name) === E.slug(v.name)) ? 'Já existe um tipo com este nome.' : '',
      save: (v: Solto) => { const n = { ...v, id: id || 'tp_' + E.rid(), name: v.name.trim(), n: v.n === '' || v.n == null ? '' : Math.max(0, Math.trunc(+v.n || 0)) }, p: Solto = { actKinds: k ? l.map((q: Solto) => q.id === id ? n : q) : [...l, n] }; if (rea) p.settings = { ...camp().settings, reacoes: +n.n || 0 }; S.setCamp(p); then?.(n.id) },
      del: k && !fixo ? () => S.setCamp({ actKinds: l.filter((q: Solto) => q.id !== id) }) : null,
      body: (v: Solto) => [h('div', { class: 'g2' }, f('Nome', inp(v, 'name', { len: 30, ph: 'ex.: Ação lendária' })), f('Cor', col(v, 'cor'))),
      id === 'tp_acao' ? h('p', { class: 'note' }, 'O limite deste tipo é o campo Ações por turno, na ficha de cada personagem.') : id === 'tp_livre' ? h('p', { class: 'note' }, 'Ações deste tipo nunca gastam nada do turno.') : f('Quantas por turno', inp(v, 'n', { num: 1, min: 0, blank: 1, ph: 'sem limite' }), (rea ? 'Vazio ou 0' : 'Vazio') + ' = sem limite. ' + (rea ? '' : '0 = ninguém tem, a não ser que uma classe, item ou efeito dê. ') + 'Volta no começo do turno do personagem.'),
      !fixo && chk(v, 'fora', 'Pode usar fora do próprio turno'), k && !fixo && h('small', {}, 'Se apagar este tipo, as ações dele passam a gastar ' + E.byId(l, 'tp_acao').name + '.')]
    })
  };
  D.actKinds = () => {
    const m = D.open({
      float: true, key: 'actkinds', title: 'Tipos de ação', w: 560, draft: null, body: () => {
        const l = E.actKinds(camp()), anda = (i: Solto, d: Solto) => { const n = l.slice(); n.splice(i + d, 0, n.splice(i, 1)[0]); S.setCamp({ actKinds: n }) };
        return [h('p', {}, 'Cada ação pertence a um tipo, e cada tipo tem o próprio limite por turno. Esta ordem é a da barra de ações.'), h('div', {}, ...l.map((k: Solto, i: Solto) => h('div', { class: 'li' }, kBola(k), h('span', { class: 't' }, h('b', {}, k.name), h('small', {}, kTxt(k))), i > 0 && btn('', () => anda(i, -1), { c: 'sm ic', i: 'subir', t: 'Subir ' + k.name }), btn('', () => D.actKindEd(k.id), { c: 'sm ic', i: 'editar', t: 'Editar ' + k.name }))))]
      },
      foot: () => btn('Criar tipo de ação', () => D.actKindEd(null), { c: 'go', i: 'mais' })
    }); m.live = true; return m
  };
  /* campo do tipo no editor de ação; só grava cost.k quando a pessoa escolhe */
  const tipoAcao = (x: Solto, rf: Solto) => {
    const l = E.actKinds(camp()), k = E.kindOf(camp(), x), v = { k: k.id };
    return fs('Tipo de ação', h('div', { class: 'gf' }, f('Tipo', sel(v, 'k', l.map((q: Solto) => [q.id, q.name]), () => { x.cost.k = v.k; if (!+x.cost.act) x.cost.act = 1; rf() }), kTxt(k)), k.id !== 'tp_livre' && !(x.react && !x.cost.k) && f('Quantas gasta', inp(x.cost, 'act', { num: 1, min: 0, max: 20 }))),
      S.isGM() && !S.readonly && h('div', {}, btn('Criar tipo de ação', () => D.actKindEd(null, (id: Solto) => { x.cost.k = id; if (!+x.cost.act) x.cost.act = 1; rf() }), { c: 'sm', i: 'mais' })))
  };
  D.action = (a: Solto, save: Solto, del: Solto) => {
    const N = { cost: { act: 1, vars: [] }, target: { mode: 'single' }, hit: { mode: 'ca' }, conds: { mode: 'all', list: [] }, steps: [] }; const base = E.newAction({}); const d = E.clone({ ...base, ...a }); for (const k of ['cost', 'target', 'hit']) d[k] = { ...base[k], ...a?.[k] }; if (!E.byId(camp().attrs, d.hit.attr)) d.hit.attr = camp().attrs[0]?.id || '';
    return D.open({
      float: true, title: a && a.name !== 'Nova ação' ? 'Ação: ' + a.name : 'Nova ação', w: 780, draft: d, save, del, check: (x: Solto) => !x.name.trim() ? 'Dê um nome para a ação.' : D.badFormula(x) ? 'Corrija a fórmula marcada: ' + D.badFormula(x) : '', body: (x: Solto, rf: Solto) => {
        const g = x.target, t = g.mode; return [
          h('div', { class: 'g2' }, f('Nome', inp(x, 'name')), f('Descrição curta', inp(x, 'desc'))), iconPick(x, 'icon', rf),
          tipoAcao(x, rf),
          fs('Quem é atingido', h('div', { class: 'gf' }, f('Alvo', sel(g, 'mode', [['single', 'Um alvo'], ['multi', 'Vários alvos escolhidos'], ['area', 'Área no mapa'], ['around', 'Área em volta de quem usa'], ['point', 'Um ponto do mapa'], ['self', 'Quem usa'], ['allies', 'Todos os aliados'], ['enemies', 'Todos os inimigos']], rf)),
            !['self', 'point', 'allies', 'enemies'].includes(t) && f('Pode atingir', sel(g, 'who', [['enemies', 'só inimigos'], ['allies', 'só aliados'], ['any', 'qualquer um']], rf)), t === 'multi' && f('Quantos alvos', inp(g, 'n', { num: 1, min: 1 })),
            t === 'area' && f('Forma', sel(g, 'shape', [['circulo', 'Círculo'], ['quadrado', 'Quadrado'], ['cone', 'Cone'], ['linha', 'Linha']], rf)), ['area', 'around'].includes(t) && f(['cone', 'linha'].includes(g.shape) && t === 'area' ? 'Comprimento' : 'Raio em casas', inp(g, 'size', { num: 1, min: 0 })), t === 'area' && g.shape === 'linha' && f('Largura', inp(g, 'width', { num: 1, min: 1 })),
            (['single', 'multi', 'point', 'allies', 'enemies'].includes(t) || (t === 'area' && !['cone', 'linha'].includes(g.shape))) && f('Alcance em casas', inp(g, 'range', { num: 1, min: 0 }), ['allies', 'enemies'].includes(t) ? '0 = o mapa todo' : '1 = corpo a corpo'), !['self'].includes(t) && ff('Repetir quantas vezes', x, 'repeat', 'Cada vez rola de novo.')),
            h('div', { class: 'row' }, chk(g, 'los', 'Precisa de linha de visão'), ['single', 'multi', 'allies'].includes(t) && chk(g, 'down', 'Só em personagens caídos'), t === 'around' && g.who !== 'enemies' && chk(g, 'incSelf', 'Inclui quem usa'))),
          fs('Como acerta', h('div', { class: 'gf' }, f('Rolagem', sel(x.hit, 'mode', [['ca', 'Dado contra a CA do alvo'], ['test', 'O alvo faz um teste'], ['auto', 'Acerta sempre']], rf)),
            ...(x.hit.mode === 'ca' ? [ff('Quantos dados', x.hit, 'n', 'Vazio = padrão da mesa (' + E.pool(camp(), 'hit').n + ')', { ph: String(E.pool(camp(), 'hit').n) }), f('Tipo de dado', dieSel(x.hit, rf)), ff('Bônus somado', x.hit, 'bonus', 'A soma precisa alcançar a CA'), f('Vantagem', sel(x.hit, 'adv', [[0, 'normal'], [1, 'com vantagem'], [-1, 'com desvantagem']], null, { num: 1 })), f('Crítico a partir de', inp(x.hit, 'crit', { num: 1, min: 1, blank: 1, ph: 'máximo dos dados' }), 'Soma dos dados, sem o bônus'), f('Dados no crítico', inp(x.hit, 'mult', { num: 1, min: 1 }), '2 = dobra os dados')] : x.hit.mode === 'test' ? [f('Atributo', sel(x.hit, 'attr', opt(camp().attrs), null, { req: 1 })), ff('Dificuldade (CD)', x.hit, 'dc')] : [])), x.hit.mode === 'ca' && hitNote(x.hit)),
          fs('O que acontece', steps(x, 'steps', rf, { hit: x.hit.mode }), nameBar()),
          t !== 'self' && fs('Efeito visual', visual(x, rf)),
          fs('Quando pode usar', conds(x, 'conds', rf)),
          fs('Reação', f('Oferecer esta ação', sel(x, 'reage', E.REAGE || [['', 'não é reação']])), h('small', {}, 'Na hora certa, aparece um aviso para quem controla o personagem usar ou não. Quando usada assim, gasta a reação, e não o tipo escolhido acima.')),
          fs('Custo e limites', h('div', { class: 'gf' }, f('Espera entre usos', inp(x.cost, 'cd', { num: 1, min: 0 }), 'em rodadas'), f('Limite de usos', inp(x.cost, 'uses', { num: 1, min: 0 }), '0 = sem limite'), +x.cost.uses > 0 || x.cost.uses ? f('Usos voltam', sel(x.cost, 'reset', E.resetOpts(camp()))) : null, f('Custa vida', inp(x.cost, 'hp', { num: 1, min: 0 })), f('Custa moedas', inp(x.cost, 'coins', { num: 1, min: 0 }))),
            ...(x.cost.vars || []).map((v: Solto, i: Solto) => h('div', { class: 'rr' }, h('span', {}, 'Gasta'), inp(v, 'n', { num: 1, c: 'n', t: 'Quanto' }), h('span', {}, 'de'), sel(v, 'v', opt(camp().vars), null, { req: 1, t: 'Variável' }), delb(x.cost.vars, i, rf))),
            h('div', { class: 'row' }, camp().vars.length > 0 && btn('Gastar variável', () => { (x.cost.vars = x.cost.vars || []).push({ v: camp().vars[0].id, n: 1 }); rf() }, { c: 'sm', i: 'mais' }), chk(x, 'react', 'Pode usar fora do turno'), chk(x, 'magic', 'É magia (o silêncio impede)')))]
      }
    })
  };
  D.badFormula = (x: Solto) => { const w = camp(); let bad = ''; const go = (o: Solto, k: Solto) => { if (typeof o[k] === 'string' && o[k] !== '') { const e = E.formulaError(o[k], w); if (e && !bad) bad = o[k] + ' (' + e + ')' } }; const st = (l: Solto) => { for (const b of l || []) { for (const k of ['f', 'dc', 'stacks']) go(b, k); st(b.pass); st(b.fail) } }; go(x, 'repeat'); if (x.hit?.mode === 'ca') { go(x.hit, 'bonus'); go(x.hit, 'n') } if (x.hit?.mode === 'test') go(x.hit, 'dc'); st(x.steps); st(x.blocks); st(x.onEnter); st(x.onTurn); for (const t of x.triggers || []) st(t.blocks); return bad };

  /* ---------- biblioteca de regras ---------- */
  const lib: Solto = (key: Solto, fn: Solto) => (it: Solto, then: Solto) => fn(it ? E.clone(it) : null, (x: Solto) => { const l = camp()[key].slice(); if (!x.id) x.id = newId(x.name, l); const i = l.findIndex((q: Solto) => q.id === x.id); if (i >= 0) l[i] = x; else l.push(x); S.setCamp({ [key]: l }); then?.(x) }, it ? () => S.setCamp({ [key]: camp()[key].filter((q: Solto) => q.id !== it.id) }) : null);
  D.libAction = lib('actions', (a: Solto, s: Solto, d: Solto) => D.action(a || E.newAction({ hit: { mode: 'ca', bonus: '0', adv: 0, crit: 20, mult: 2, attr: camp().attrs[0]?.id, dc: '13' } }), s, d));
  D.effect = lib('effects', (x: Solto, save: Solto, del: Solto) => D.open({
    float: true, title: x ? 'Editar efeito' : 'Novo efeito', w: 760, draft: x || { name: '', icon: 'veneno', color: '#9bd84a', good: false, stack: false, maxStacks: 5, rounds: 3, mods: [], triggers: [], flags: {}, desc: '' }, save, del, check: (v: Solto) => !v.name.trim() ? 'Dê um nome para o efeito.' : D.badFormula(v), body: (v: Solto, rf: Solto) => {
      v.flags = v.flags || {}; return [h('div', { class: 'g2' }, f('Nome', inp(v, 'name')), f('Descrição', inp(v, 'desc'))), h('div', { class: 'gf' }, f('Cor', col(v, 'color')), f('Tipo', h('select', { id: fid(), onchange: (e: Solto) => { v.good = e.target.value === '1' } }, h('option', { value: '0', selected: !v.good }, 'Ruim'), h('option', { value: '1', selected: !!v.good }, 'Bom'))), f('Dura quantas rodadas', inp(v, 'rounds', { num: 1, min: 0 }), '0 = até alguém tirar'), v.stack && f('Acúmulo máximo', inp(v, 'maxStacks', { num: 1, min: 1 }))),
      h('div', { class: 'row' }, chk(v, 'stack', 'Acumula com ele mesmo', rf)), iconPick(v, 'icon', rf), fs('Enquanto dura, muda', mods(v, 'mods', rf)),
      fs('Também faz', h('div', { class: 'row' }, ...[['stun', 'Perde o turno'], ['root', 'Não sai do lugar'], ['silence', 'Não usa magia'], ['taunt', 'Só ataca quem aplicou'], ['invisible', 'Fica invisível para inimigos'], ['undying', 'Não cai abaixo de 1 de vida'], ['semreac', 'Inimigos não reagem a ele']].map(([k, n]) => chk(v.flags, k, n)))),
      fs('Gatilhos', triggers(v, 'triggers', rf), nameBar()), fs('Fim antecipado', h('label', { class: 'ck' }, h('input', { type: 'checkbox', checked: !!v.end, onchange: (e: Solto) => { v.end = e.target.checked ? { attr: camp().attrs[0]?.id, dc: 13 } : null; rf() } }), 'Faz um teste no fim de cada turno e, se passar, o efeito acaba'), v.end && h('div', { class: 'rr' }, sel(v.end, 'attr', opt(camp().attrs), null, { req: 1, t: 'Atributo' }), h('span', {}, 'CD'), inp(v.end, 'dc', { num: 1, c: 'n', t: 'CD' })))]
    }
  }));
  D.traitForm = (x: Solto, save: Solto, del: Solto, o: Solto = {}) => D.open({
    float: true, title: x ? 'Editar característica' : 'Nova vantagem ou desvantagem', w: 760, draft: { name: '', good: true, desc: '', mods: [], triggers: [], ...x }, save, del, delText: o.delText, check: (v: Solto) => !v.name.trim() ? 'Dê um nome.' : D.badFormula(v), body: (v: Solto, rf: Solto) => [o.nota && h('p', { class: 'note' }, o.nota), h('div', { class: 'g2' }, f('Nome', inp(v, 'name')), f('Tipo', h('select', { id: fid(), onchange: (e: Solto) => { v.good = e.target.value === '1' } }, h('option', { value: '1', selected: !!v.good }, 'Vantagem'), h('option', { value: '0', selected: !v.good }, 'Desvantagem')))), f('Descrição', inp(v, 'desc')), fs('Muda', mods(v, 'mods', rf)), fs('Gatilhos', triggers(v, 'triggers', rf), nameBar()),
    fs('Escolha no início do combate', h('label', { class: 'ck' }, h('input', { type: 'checkbox', checked: !!v.pick, onchange: (e: Solto) => { v.pick = e.target.checked ? { n: 1, options: [] } : null; rf() } }), 'O jogador escolhe habilidades quando o combate começa'), v.pick && f('Quantas pode escolher', inp(v.pick, 'n', { num: 1, min: 1 })), v.pick && h('div', { class: 'row' }, ...camp().actions.map((a: Solto) => h('label', { class: 'ck' }, h('input', { type: 'checkbox', checked: v.pick.options.includes(a.id), onchange: (e: Solto) => { v.pick.options = e.target.checked ? [...v.pick.options, a.id] : v.pick.options.filter((q: Solto) => q !== a.id) } }), a.name))), v.pick && !camp().actions.length && h('small', {}, 'Crie primeiro as opções em Mestre, Habilidades.'))]
  });
  D.trait = lib('traits', (x: Solto, save: Solto, del: Solto) => D.traitForm(x, save, del));
  /* na ficha, a vantagem é {ref} (a da campanha) ou uma própria, inteira. Editar uma da campanha cria a versão desta ficha, com o mesmo id, para as condições que falam dela continuarem valendo */
  D.editTrait = (t: Solto, set: Solto, del: Solto) => { const b = t.ref ? E.byId(camp().traits, t.ref) : t; if (!b) return D.ask('Tirar esta característica?', 'Ela não existe mais na campanha.', 'Tirar', del); D.traitForm(E.clone(b), (n: Solto) => set({ ...n, id: b.id }), del, { delText: 'Tirar da ficha', nota: t.ref ? 'O que você mudar aqui vale só para esta ficha.' + (U.gm && !U.view ? ' Para mudar em todas, use Mestre, Vantagens e desvantagens.' : '') : '' }) };
  D.addTrait = (l: Solto, poe: Solto, gm: Solto) => D.pickFrom('Vantagens e desvantagens', () => camp().traits.filter((t: Solto) => !l.some((q: Solto) => (q.ref || q.id) === t.id)), (t: Solto) => poe({ ref: t.id }), ['Criar nova', () => gm ? D.trait(null, (t: Solto) => poe({ ref: t.id })) : D.traitForm(null, (t: Solto) => poe({ ...t, id: 't' + E.rid() }))]);
  D.variable = lib('vars', (x: Solto, save: Solto, del: Solto) => D.open({
    float: true, title: x ? 'Editar variável' : 'Nova variável', w: 760, draft: x || { name: '', color: '#6ea8fe', scope: 'all', min: 0, max: '10', start: 0, reset: 'combate', desc: '', rules: [] }, save, del, check: (v: Solto) => !v.name.trim() ? 'Dê um nome para a variável.' : v.max !== '' && E.formulaError(v.max, camp()), body: (v: Solto, rf: Solto) => [h('div', { class: 'gf' }, f('Nome', inp(v, 'name')), f('Cor', col(v, 'color')), f('Quem tem', sel(v, 'scope', [['all', 'todos os personagens'], ['some', 'só quem eu escolher na ficha']])), f('Começa em', inp(v, 'start', { num: 1 })), f('Ao renovar', h('select', { id: fid(), onchange: (e: Solto) => { v.cheio = e.target.value === '1' } }, h('option', { value: '0', selected: !v.cheio }, 'volta ao valor inicial'), h('option', { value: '1', selected: !!v.cheio }, 'enche até o máximo'))), f('Mínimo', inp(v, 'min', { num: 1, blank: 1 })), ff('Máximo', v, 'max', 'Aceita fórmula, vazio = sem limite'), f('Volta ao início', sel(v, 'reset', E.resetOpts(camp())))), f('Descrição', inp(v, 'desc')),
    fs('Quando sobe e desce', ...v.rules.map((r: Solto, i: Solto) => h('div', { class: 'st' }, h('div', { class: 'rr' }, h('span', {}, 'Muda'), inp(r, 'gain', { num: 1, c: 'n', t: 'Quanto muda' }), h('span', {}, 'a cada'), inp(r, 'per', { num: 1, c: 'n', min: 1, t: 'A cada quanto' }), sel(r, 'on', evOpts(), null, { t: 'Acontecimento' }), sel(r, 'to', [['self', 'para ele mesmo'], ['allies', 'para o time todo']], null, { req: 1, t: 'Para quem' }), delb(v.rules, i, rf)), h('details', { open: r.conds?.list?.length > 0 }, h('summary', { class: 'lk' }, 'Só em certas condições'), h('div', { style: 'padding-top:7px' }, conds(r, 'conds', rf))))), h('div', {}, btn('Regra', () => { v.rules.push({ id: E.rid().slice(0, 5), on: 'dmgDealt', per: 50, gain: 1, to: 'self' }); rf() }, { c: 'sm', i: 'mais' })), h('small', {}, 'O que sobra fica guardado: 30 de dano mais 30 de dano já contam um ganho de “a cada 50”. Para acelerar ou frear o ganho, use “Ganho de ' + (v.name || 'variável') + '” em vantagens, efeitos, itens ou auras.'))]
  }));
  D.kind = lib('kinds', (x: Solto, save: Solto, del: Solto) => D.open({ float: true, title: x ? 'Editar bloco' : 'Novo tipo de bloco', w: 720, draft: x || { name: '', color: '#8d8478', look: 'pedra', solid: true, opaque: false }, save, del, check: (v: Solto) => !v.name.trim() ? 'Dê um nome para o bloco.' : D.badFormula(v), body: (v: Solto, rf: Solto) => [h('div', { class: 'gf' }, f('Nome', inp(v, 'name')), f('Aparência', sel(v, 'look', [['pedra', 'Pedra'], ['cristal', 'Cristal ou gelo'], ['chama', 'Chama'], ['espinho', 'Espinhos'], ['nevoa', 'Névoa'], ['agua', 'Água'], ['aura', 'Marca no chão']], null, { req: 1 })), f('Cor', col(v, 'color')), f('Ilumina até (casas)', inp(v, 'light', { num: 1, min: 0 }))), h('div', { class: 'row' }, chk(v, 'solid', 'Impede a passagem'), chk(v, 'opaque', 'Tapa a visão'), chk(v, 'slow', 'Custa o dobro para andar'), chk(v, 'air', 'Também pega quem está no alto, voando')), fs('Quem entra', steps(v, 'onEnter', rf, { plain: 1 })), fs('Quem começa o turno em cima', steps(v, 'onTurn', rf, { plain: 1 }))] }));
  /* efeito de um piso. "l" é a letra dele em M.TILES */
  const pisoRegras = (v: Solto, rf: Solto) => [h('div', { class: 'row' }, chk(v, 'solid', 'Impede a passagem'), chk(v, 'opaque', 'Tapa a visão'), chk(v, 'slow', 'Custa o dobro para andar'), chk(v, 'air', 'Também pega quem está no alto, voando')), fs('Quem entra', steps(v, 'onEnter', rf, { plain: 1 })), fs('Quem começa o turno em cima', steps(v, 'onTurn', rf, { plain: 1 }))];
  const pisoLuz = (v: Solto) => f('Ilumina até (casas)', inp(v, 'light', { num: 1, min: 0 }));
  D.piso = (l: Solto) => { const [nome, cor] = root.M.TILES[l], tem = camp().kinds.find((k: Solto) => k.tile === l); return lib('kinds', (x: Solto, save: Solto, del: Solto) => D.open({ float: true, title: 'Efeito do piso: ' + nome, w: 720, draft: x, save, del: tem ? del : null, check: D.badFormula, body: (v: Solto, rf: Solto) => [h('p', {}, 'Vale para toda casa com este piso, em todas as cenas da campanha.'), h('div', { class: 'gf' }, pisoLuz(v)), ...pisoRegras(v, rf)] }))(tem || { id: 'piso_' + l, tile: l, name: nome, color: cor }) };
  /* uma letra que nenhum piso nem cena da campanha usa */
  const letraPiso = () => { const u = new Set<Solto>([...Object.keys(root.M.TILES), ...camp().kinds.map((k: Solto) => k.tile), ...Object.values<Solto>(S.scenes).flatMap((s: Solto) => [...(s.tiles || []).join('')])]); for (const c of 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789bdefhijkoqruvwxyz') if (!u.has(c)) return c; let n = 0x100; while (u.has(String.fromCharCode(n))) n++; return String.fromCharCode(n) };
  /* piso criado pelo mestre. Ao apagar, as casas pintadas com ele voltam a um piso comum */
  D.meuPiso = (k: Solto, then: Solto) => lib('kinds', (x: Solto, save: Solto, del: Solto) => D.open({
    float: true, title: x ? 'Editar piso' : 'Novo piso', w: 720, draft: x || { name: '', color: '#7a5fa8', look: 'p', own: true }, save: (v: Solto) => { v.name = v.name.trim(); v.tile = v.tile || letraPiso(); save(v) },
    del: del && (() => { for (const s of Object.values<Solto>(S.scenes)) if (((s as Solto).tiles || []).some((q: Solto) => q.includes(x.tile))) S.patch('scene', (s as Solto).id, { tiles: (s as Solto).tiles.map((q: Solto) => q.split(x.tile).join(root.M.camadas(s).length ? '.' : 'p')) }); del() }),
    check: (v: Solto) => !v.name.trim() ? 'Dê um nome para o piso.' : D.badFormula(v), body: (v: Solto, rf: Solto) => {
      const cv = h('canvas', { width: 288, height: 96, style: 'width:288px;max-width:100%;border-radius:8px;border:1px solid var(--line)', role: 'img', 'aria-label': 'Como o piso vai ficar' }), pinta = () => { const g = cv.getContext('2d'), a = root.M.pisoArte(v); for (let y = 0; y < 2; y++)for (let x = 0; x < 6; x++)root.M.tileArt(g, '', x, y, 48, false, false, a) }; pinta();
      return [h('div', { class: 'col', oninput: pinta, onchange: pinta }, h('div', { class: 'gf' }, f('Nome', inp(v, 'name')), f('Desenho', sel(v, 'look', [...Object.entries<Solto>(root.M.TILES).filter(q => !'. '.includes(q[0])).map(([l, q]: Solto) => [l, q[0]]), ['.', 'Liso']], null, { req: 1 })), f('Cor', col(v, 'color')), pisoLuz(v)), cv), ...pisoRegras(v, rf)]
    }
  }))(k, then);
  D.pisoLigado = () => camp().kinds.some((k: Solto) => k.tile && !k.own && !k.off);
  D.pisoLiga = (on: Solto) => { const l = camp().kinds, d = camp().dtypes; S.setCamp({ kinds: l.some((k: Solto) => k.tile && !k.own) ? l.map((k: Solto) => k.tile && !k.own ? { ...k, off: !on } : k) : on ? [...l, ...root.PISOS((E.byId(d, 'fogo') || d[0])?.id)] : l }) };
  D.pisoTxt = (l: Solto) => { const k = camp().kinds.find((k: Solto) => k.tile === l), p = (q: Solto) => q.map((b: Solto) => E.stepText(camp(), b)).join(', '); return k && [k.solid && 'impede a passagem', k.opaque && 'tapa a visão', k.slow && 'custa o dobro para andar', +k.light > 0 && 'ilumina ' + k.light + ' casas', k.onEnter?.length && 'quem entra: ' + p(k.onEnter), k.onTurn?.length && 'quem começa o turno em cima: ' + p(k.onTurn)].filter(Boolean).join('; ') || 'nenhum, só visual' };
  D.itemEd = (x: Solto, save: Solto, del: Solto) => D.open({
    float: true, title: x ? 'Editar item' : 'Novo item', w: 760, draft: { name: '', icon: 'pocao', kind: 'consumivel', price: 10, cur: camp().currencies[0]?.id, qty: 1, desc: '', mods: [], triggers: [], ...x }, save, del, check: (v: Solto) => !v.name.trim() ? 'Dê um nome para o item.' : D.badFormula(v), body: (v: Solto, rf: Solto) => [h('div', { class: 'gf' }, f('Nome', inp(v, 'name')), f('Tipo', sel(v, 'kind', [['consumivel', 'Consumível'], ['arma', 'Arma'], ['armadura', 'Armadura'], ['acessorio', 'Acessório'], ['tesouro', 'Tesouro']], rf)), f('Preço', inp(v, 'price', { num: 1, min: 0 })), f('Moeda', sel(v, 'cur', opt(camp().currencies), null, { req: 1 })), f('Quantidade', inp(v, 'qty', { num: 1, min: 0, blank: 1 }), 'Na loja, vazio = sem fim')), f('Descrição', inp(v, 'desc')), iconPick(v, 'icon', rf), h('div', { class: 'row' }, chk(v, 'equip', 'Precisa equipar para funcionar')), fs('Bônus', mods(v, 'mods', rf)),
    fs('Ação do item', v.act ? h('div', { class: 'row' }, h('b', {}, v.act.name), btn('Editar ação', () => D.action(v.act, (a: Solto) => { v.act = a; rf() }), { c: 'sm', i: 'editar' }), btn('Tirar', () => { v.act = null; rf() }, { c: 'sm' })) : h('div', {}, btn('Dar uma ação ao item', () => D.action(E.newAction({ name: 'Usar ' + (v.name || 'item'), icon: v.icon }), (a: Solto) => { v.act = a; rf() }), { c: 'sm', i: 'mais' })), h('small', {}, v.kind === 'consumivel' ? 'Cada uso gasta uma unidade.' : 'Aparece na barra do personagem enquanto o item estiver com ele' + (v.equip ? ' e equipado.' : '.'))), fs('Gatilhos', triggers(v, 'triggers', rf)), D.itemConteudo?.(v, rf)]
  });
  D.item = lib('items', D.itemEd);

  /* ---------- listas do mestre ---------- */
  const LISTS: Solto = D.LISTS = { vars: ['Variáveis', D.variable, 'moeda', (v: Solto) => (v.rules || []).map(E.ruleText).join('; ') || 'sem regras ainda', 'Contadores que sobem e descem sozinhos, como o Ciclo.'], effects: ['Efeitos', D.effect, null, (e: Solto) => (e.good ? 'Bom' : 'Ruim') + (e.rounds ? ', ' + e.rounds + ' rodadas' : '') + (e.stack ? ', acumula' : ''), 'Veneno, resistência, força e tudo que gruda em alguém.'], traits: ['Vantagens e desvantagens', D.trait, 'estrela', (t: Solto) => t.desc || '', 'O que muda um personagem para sempre.'], actions: ['Habilidades', D.libAction, null, (a: Solto) => E.actionText(camp(), a), 'Ações prontas para copiar para fichas, escolher no início do combate ou encadear.'], items: ['Itens', D.item, null, (i: Solto) => i.price + ' ' + (E.byId(camp().currencies, i.cur)?.short || '') + (i.desc ? ', ' + i.desc : ''), 'Modelos para inventários e lojas.'], kinds: ['Blocos', D.kind, 'bloco', (k: Solto) => [k.solid && 'impede passagem', k.opaque && 'tapa a visão', k.slow && 'terreno difícil', k.onEnter?.length && 'afeta quem entra', k.light && 'ilumina'].filter(Boolean).join(', ') || 'só enfeite', 'Tudo que ataques podem erguer no mapa.'] };
  D.list = (key: Solto) => { const [title, ed, di, txt, why] = LISTS[key]; const m = D.open({ float: true, key: 'list:' + key, title, w: 600, draft: null, body: () => [h('p', {}, why), h('div', {}, ...camp()[key].filter((x: Solto) => !x.tile).map((x: Solto) => h('button', { type: 'button', class: 'li', onclick: () => ed(x) }, x.color ? h('i', { style: 'width:20px;height:20px;border-radius:50%;border:2px solid var(--ink);flex:none;background:' + M.rgba(x.color, 1) }) : ic(x.icon || di || 'estrela'), h('span', { class: 't' }, h('b', {}, x.name), h('small', {}, txt(x))), ic('editar')))), !camp()[key].some((x: Solto) => !x.tile) && h('p', { class: 'note' }, 'Nada aqui ainda.')], foot: () => btn('Criar', () => ed(null), { c: 'go', i: 'mais' }) }); m.live = true; return m };
  D.pickFrom = (title: Solto, list: Solto, fn: Solto, make: Solto) => { const st = { q: '' }; D.open({ title, w: 520, draft: null, body: (_: Solto, rf: Solto, m: Solto) => { const box = h('div', {}); const draw = () => { const l = list().filter((x: Solto) => E.slug(x.name).includes(st.q ? E.slug(st.q) : '')); box.replaceChildren(...l.map((x: Solto) => h('button', { type: 'button', class: 'li', onclick: () => { m.close(); fn(x) } }, x.art ? disc(x) : x.color && !x.icon ? h('i', { style: 'width:20px;height:20px;border-radius:50%;border:2px solid;background:' + M.rgba(x.color, 1) }) : ic(x.icon || 'estrela'), h('span', { class: 't' }, h('b', {}, x.name), h('small', {}, x.desc || (x.target ? E.actionText(camp(), x) : '') || ''))))); if (!l.length) box.append(h('p', { class: 'note' }, 'Nada encontrado.')) }; draw(); return [h('input', { type: 'search', id: 'pickq', placeholder: 'Procurar', 'aria-label': 'Procurar', value: st.q, oninput: (e: Solto) => { st.q = e.target.value; draw() } }), box] }, foot: (m: Solto) => make ? btn(make[0], () => { m.close(); make[1]() }, { c: 'go', i: 'mais' }) : [] }) };

  /* ---------- times ---------- */
  D.teams = () => {
    const era = camp().teams, vai: Solto = {}, gente = (id: Solto) => Object.values<Solto>(S.chars).filter((c: Solto) => c.team === id).length; return D.open({
      float: true, title: 'Times', w: 680, draft: E.clone(era), save: (d: Solto) => {
        /* ninguém some junto com o time: quem estava nele muda para o escolhido */
        for (const c of Object.values<Solto>(S.chars)) if (!d.some((t: Solto) => t.id === (c as Solto).team)) S.patch('char', (c as Solto).id, { team: d.some((t: Solto) => t.id === vai[(c as Solto).team]) ? vai[(c as Solto).team] : d[0].id });
        for (const t of d) { t.rel = t.rel || {}; for (const u of d) if (u !== t && !t.rel[u.id]) t.rel[u.id] = u.rel?.[t.id] || 'enemy' } S.setCamp({ teams: d })
      }, body: (d: Solto, rf: Solto) => [h('p', {}, 'Quem é do mesmo time é aliado. Entre times, escolha a relação. Ela decide quem os ataques, curas e auras podem atingir.'), ...d.map((t: Solto, i: Solto) => h('div', { class: 'st' }, h('div', { class: 'rr' }, col(t, 'color'), inp(t, 'name', { t: 'Nome do time' }), d.length > 1 && delb(d, i, rf)), ...d.filter((u: Solto) => u !== t && d.indexOf(u) > i).map((u: Solto) => { t.rel = t.rel || {}; u.rel = u.rel || {}; return h('div', { class: 'rr' }, h('span', { style: 'flex:1' }, 'com ' + (u.name || '?')), sel(t.rel, u.id, [['enemy', 'inimigos'], ['ally', 'aliados'], ['neutral', 'neutros']], () => { u.rel[t.id] = t.rel[u.id] }, { req: 1, t: 'Relação com ' + u.name })) }))), ...era.filter((t: Solto) => !d.some((u: Solto) => u.id === t.id) && gente(t.id)).map((t: Solto) => h('div', { class: 'st' }, h('div', { class: 'rr' }, h('span', { style: 'flex:1' }, (gente(t.id) > 1 ? 'Os ' + gente(t.id) + ' personagens' : 'O personagem') + ' de “' + t.name + '” ' + (gente(t.id) > 1 ? 'vão' : 'vai') + ' para'), sel(vai, t.id, opt(d), null, { req: 1, t: 'Novo time de quem era de ' + t.name })))), h('div', {}, btn('Time', () => { d.push({ id: E.rid().slice(0, 5), name: 'Novo time', color: ['#9ec6e8', '#d5b6e8', '#f0a267', '#cfd58a'][d.length % 4], rel: {} }); rf() }, { c: 'sm', i: 'mais' }))]
    })
  };

  /* ---------- personagem ---------- */
  const upload = (o: Solto, k: Solto, rf: Solto, max: Solto) => h('label', { class: 'b sm', style: S.canUpload ? '' : 'display:none' }, ic('subir'), 'Enviar imagem', h('input', { type: 'file', accept: 'image/*', style: 'display:none', onchange: async (e: Solto) => { const q = e.target.files[0]; if (!q) return; try { U.toast('Enviando imagem'); o[k] = await S.upload(q, max); rf() } catch (x) { U.toast((x as Solto)?.message || 'Não consegui enviar a imagem.') } } }));
  D.saveChar = (id: Solto, p: Solto) => { const cur = S.chars[id]; if (!cur || !Object.keys(p).length) return; const old = E.stat(S.world(), cur, 'hpMax'); S.patch('char', id, p); const n = S.chars[id], mx = E.stat(S.world(), n, 'hpMax'); if (!('hp' in p) && (n.hp > mx || (mx !== old && n.hp === old && !n.down))) S.patch('char', id, { hp: mx }) };
  D.char = (c: Solto, o: Solto = {}) => {
    const neu = !S.chars[c.id]; const d = E.clone({ ...E.newChar({}), ...c }); const gm = U.gm && !U.view; let tm: Solto = null;
    const save = (x: Solto) => { x.actions = x.actions || []; if (neu) { x.hp = x.hpMax; S.put('char', x); x.hp = E.stat(S.world(), x, 'hpMax'); S.patch('char', x.id, { hp: x.hp }); o.then?.(x) } else { const p: Solto = {}, b0 = JSON.parse(tm.base); for (const k in x) if (JSON.stringify(x[k]) !== JSON.stringify(b0[k])) p[k] = x[k] === undefined ? null : x[k]; D.saveChar(x.id, p) } };
    const tabs = D.charTabs(gm, neu);
    tm = D.open({ float: true, title: neu ? 'Novo personagem' : d.name, w: 820, draft: d, tab: o.tab, tabs, save, check: (x: Solto) => x.name.trim() ? '' : 'Dê um nome ao personagem.' }); return tm
  };
  /* abas de edição da ficha: usadas ao criar e na janela solta, que salva sozinha */
  D.charTabs = (gm: Solto, neu: Solto) => [
    ['Geral', (x: Solto, rf: Solto) => [h('div', { class: 'g2' }, f('Nome', inp(x, 'name', { len: 60 })), f('Tipo', sel(x, 'kind', [['pj', 'Personagem de jogador'], ['npc', 'Personagem do mestre'], ['totem', 'Totem ou máquina'], ['objeto', 'Objeto'], ['invocado', 'Invocado']]))),
    h('div', { class: 'icp' }, ...root.ART_LIST.map((n: Solto) => h('button', { type: 'button', class: 'a', title: root.ART_NAMES[n], 'aria-label': root.ART_NAMES[n], 'aria-pressed': String(!x.img && x.art === n), onclick: () => { x.art = n; x.img = null; rf() } }, disc({ ...x, art: n, img: null, forma: '', down: false })))), h('div', { class: 'row' }, upload(x, 'img', rf, 360), x.img && disc(x), x.img && btn('Voltar ao desenho', () => { x.img = null; rf() }, { c: 'sm' })),
    gm && camp().pastas?.length > 0 && f('Pasta no Elenco', sel(x, 'pasta', [['', 'Sem pasta'], ...D.pastaOpts()])),
    f('Formato no mapa', sel(x, 'forma', [['', 'Com círculo em volta'], ['cheia', 'Imagem inteira, sem círculo']], rf)),
    h('div', { class: 'gf' }, gm && f('Time', sel(x, 'team', opt(camp().teams), rf)), f('Nível', inp(x, 'level', { num: 1 }), x.cont?.ents?.length ? 'com classes, vale a soma delas' : null), f('Vida máxima', inp(x, 'hpMax', { num: 1, min: 1 }), 'sem contar bônus'), !neu && gm && f('Vida atual', inp(x, 'hp', { num: 1, min: 0 })), f('CA', inp(x, 'ca', { num: 1 })), f('Deslocamento', inp(x, 'move', { num: 1 }), 'em casas'), f('Iniciativa', inp(x, 'init', { num: 1 })), gm && f('Tamanho', sel(x, 'size', [...new Set<Solto>([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, +x.size || 1])].sort((a, b) => a - b).map(n => [n, n === 1 ? '1 casa' : M.num(n) + ' × ' + M.num(n)]), null, { num: 1 })), f('Giro', inp(x, 'rot', { num: 1, min: 0, max: 359 }), 'em graus'), gm && f('Alcance da visão', inp(x, 'vision', { num: 1 }), 'em casas'), f('Enxerga no escuro até', inp(x, 'dark', { num: 1 }), '0 = não enxerga')),
    f('Modelo de ficha', sel(x, 'sheet', root.SH.options(x), rf), gm ? 'Crie os seus em Mestre, Modelos de ficha.' : null),
    fs('Luz que carrega', h('div', { class: 'row' }, chk(x.light, 'on', 'Acesa'), chk(x.light, 'flick', 'Tremula como fogo')), h('div', { class: 'gf' }, f('Luz forte', inp(x.light, 'bright', { num: 1 })), f('Luz fraca até', inp(x.light, 'dim', { num: 1 })), f('Cor', col(x.light, 'color')))),
    gm && fs('Controle', h('p', {}, 'Quem pode mover e agir com esta ficha, além do mestre:'), h('div', { class: 'row' }, ...Object.values<Solto>(S.players).map((p: Solto) => h('label', { class: 'ck' }, h('input', { type: 'checkbox', checked: (x.controllers || []).includes(p.id), onchange: (e: Solto) => { x.controllers = e.target.checked ? [...(x.controllers || []), p.id] : x.controllers.filter((q: Solto) => q !== p.id) } }), p.nick || 'Sem nome')), !Object.keys(S.players).length && h('small', {}, 'Os jogadores aparecem aqui depois de entrar na mesa.')), h('div', { class: 'row' }, chk(x, 'tpl', 'É um modelo (para invocar ou copiar)'), chk(x, 'hidden', 'Escondido dos jogadores'), chk(x, 'noTurn', 'Fora da iniciativa'), chk(x, 'immortal', 'Não pode ser atacado'), chk(x, 'vanish', 'Some do mapa ao cair'))),
    f(gm ? 'Anotações do mestre' : 'Anotações', area(x, 'notes'))]],
    ['Atributos', (x: Solto, rf: Solto) => { const on = root.SH.attrsOf(camp(), x), out = camp().attrs.filter((a: Solto) => !on.includes(a)), one = (a: Solto) => f(a.name, inp(x.attrs, a.id, { num: 1 })); return [h('div', { class: 'gf' }, ...on.map(one)), h('small', {}, 'O número é somado direto no dado.' + (gm ? ' Para mudar quais existem, edite o modelo de ficha ou as Regras da mesa.' : '')), out.length > 0 && h('details', {}, h('summary', { class: 'lk' }, 'Outros atributos da campanha'), h('div', { class: 'gf', style: 'margin-top:8px' }, ...out.map(one))), fs('Dano que recebe, em %', h('div', { class: 'gf' }, ...camp().dtypes.map((t: Solto) => f(t.name, (() => { const i = inp(x.res, t.id, { num: 1, ph: '100', blank: 1 }); i.addEventListener('input', () => { if (x.res[t.id] === '') delete x.res[t.id] }); return i })()))), h('small', {}, '100 é normal, 50 é resistência, 0 é imunidade, 150 é fraqueza.')), fs('Imune aos efeitos', h('div', { class: 'row' }, ...camp().effects.filter((e: Solto) => !e.good).map((e: Solto) => h('label', { class: 'ck' }, h('input', { type: 'checkbox', checked: (x.immune || []).includes(e.id), onchange: (q: Solto) => { x.immune = q.target.checked ? [...(x.immune || []), e.id] : (x.immune || []).filter((z: Solto) => z !== e.id) } }), e.name))))] }],
    ['Ações', (x: Solto, rf: Solto) => [h('div', {}, ...x.actions.map((a: Solto, i: Solto) => h('div', { class: 'li' }, ic(a.icon), h('span', { class: 't' }, h('b', {}, a.name), h('small', {}, E.actionText(camp(), a) + '. ' + (a.steps || []).map((s: Solto) => E.stepText(camp(), s)).join(', '))), i > 0 && btn('', () => { x.actions.splice(i - 1, 0, x.actions.splice(i, 1)[0]); rf() }, { c: 'sm ic', i: 'subir', t: 'Subir' }), btn('', () => { const n = E.clone(a); n.id = 'a' + E.rid(); n.name += ' (cópia)'; x.actions.splice(i + 1, 0, n); rf() }, { c: 'sm ic', i: 'copiar', t: 'Duplicar' }), btn('', () => D.action(a, (n: Solto) => { const j = x.actions.findIndex((q: Solto) => q.id === a.id); if (j < 0) x.actions.push(n); else x.actions[j] = n; rf() }, () => { x.actions = x.actions.filter((q: Solto) => q.id !== a.id); rf() }), { c: 'sm ic', i: 'editar', t: 'Editar ' + a.name }))), !x.actions.length && h('p', { class: 'note' }, 'Sem ações ainda. Crie um ataque ou copie da biblioteca.')), h('div', { class: 'row' }, btn('Criar ação', () => D.action(null, (n: Solto) => { x.actions.push(n); rf() }), { c: 'go', i: 'mais' }), btn('Copiar da biblioteca', () => D.pickFrom('Habilidades', () => camp().actions, (a: Solto) => { const n = E.clone(a); n.id = 'a' + E.rid(); x.actions.push(n); rf() })), btn('Copiar de outra ficha', () => D.pickFrom('Ações de outras fichas', () => Object.values<Solto>(S.chars).filter((c2: Solto) => c2.id !== x.id && (gm || U.can(c2))).flatMap((c2: Solto) => (c2.actions || []).map((a: Solto) => ({ ...a, desc: 'de ' + c2.name }))), (a: Solto) => { const n = E.clone(a); n.id = 'a' + E.rid(); n.desc = ''; x.actions.push(n); rf() })))]],
    ['Vantagens', (x: Solto, rf: Solto) => [h('div', {}, ...x.traits.map((t: Solto, i: Solto) => { const q = t.ref ? E.byId(camp().traits, t.ref) : t; return h('div', { class: 'li' }, ic(q?.good === false ? 'quebra' : 'estrela'), h('span', { class: 't' }, h('b', {}, q?.name || 'Removida'), h('small', {}, q?.desc || '')), q && btn('', () => D.editTrait(t, (n: Solto) => { const k = x.traits.findIndex((z: Solto) => (z.ref || z.id) === (t.ref || t.id)); if (k >= 0) x.traits[k] = n; rf() }, () => { x.traits = x.traits.filter((z: Solto) => (z.ref || z.id) !== (t.ref || t.id)); rf() }), { c: 'sm ic', i: 'editar', t: 'Editar ' + q.name }), delb(x.traits, i, rf)) }), !x.traits.length && h('p', { class: 'note' }, 'Nenhuma vantagem ou desvantagem.')), btn('Adicionar', () => D.addTrait(x.traits, (t: Solto) => { x.traits.push(t); rf() }, gm), { i: 'mais' }),
    fs('Auras', h('p', {}, 'Enquanto está de pé no mapa, muda quem estiver por perto. É assim que um totem funciona.'), ...(x.auras || []).map((a: Solto, i: Solto) => h('div', { class: 'st' }, h('div', { class: 'rr' }, inp(a, 'name', { t: 'Nome da aura', ph: 'Nome da aura' }), sel(a, 'who', [['allies', 'aliados'], ['enemies', 'inimigos'], ['any', 'todos']], null, { req: 1, t: 'Quem' }), h('span', {}, 'até'), inp(a, 'r', { num: 1, c: 'n', t: 'Raio' }), h('span', {}, 'casas'), delb(x.auras, i, rf)), chk(a, 'notSelf', 'Não vale para ele mesmo'), mods(a, 'mods', rf), triggers(a, 'triggers', rf))), h('div', {}, btn('Aura', () => { (x.auras = x.auras || []).push({ id: E.rid().slice(0, 5), name: '', r: 4, who: 'allies', mods: [{ s: camp().vars[0] ? 'gain:' + camp().vars[0].id : 'dmg', op: '%', v: 50 }], triggers: [] }); rf() }, { c: 'sm', i: 'mais' })))]],
    ['Variáveis', (x: Solto, rf: Solto) => [h('p', {}, 'Marque quais variáveis este personagem acumula.'), ...camp().vars.map((v: Solto) => { const has = E.hasVar(x, v); return h('div', { class: 'rr' }, h('label', { class: 'ck', style: 'flex:1' }, h('input', { type: 'checkbox', checked: has, onchange: (e: Solto) => { x.vars = { ...x.vars }; x.vars[v.id] = e.target.checked ? +v.start || 0 : null; rf() } }), h('span', {}, h('b', {}, v.name), ' ', h('small', {}, (v.rules || []).map(E.ruleText).join('; ')))), has && inp(x.vars, v.id, { num: 1, c: 'n', t: 'Valor de ' + v.name })) }), gm && h('div', {}, btn('Criar variável', () => D.variable(null, () => rf()), { c: 'sm', i: 'mais' }))]],
    ['Itens e loja', (x: Solto, rf: Solto) => {
      const own = (l: Solto, shop?: Solto) => h('div', {}, ...l.map((it: Solto, i: Solto) => h('div', { class: 'li' }, ic(it.icon || 'mochila'), h('span', { class: 't' }, h('b', {}, it.name + (it.qty === '' || it.qty == null ? '' : ' ×' + it.qty)), h('small', {}, (shop ? it.price + ' ' + (E.byId(camp().currencies, it.cur)?.short || '') + ', ' : '') + (it.desc || ''))), btn('', () => D.itemEd(it, (n: Solto) => { const j = l.findIndex((q: Solto) => q.id === it.id); if (j < 0) l.push(n); else l[j] = n; rf() }, () => { const j = l.findIndex((q: Solto) => q.id === it.id); if (j >= 0) l.splice(j, 1); rf() }), { c: 'sm ic', i: 'editar', t: 'Editar ' + it.name }), delb(l, i, rf))));
      const add = (l: Solto) => h('div', { class: 'row' }, btn('Da lista de itens', () => D.pickFrom('Itens', () => camp().items, (it: Solto) => { l.push({ ...E.clone(it), id: E.rid() }); rf() }), { c: 'sm', i: 'mais' }), btn('Criar item', () => D.itemEd(null, (it: Solto) => { l.push({ ...it, id: E.rid() }); rf() }), { c: 'sm' }));
      return [h('div', { class: 'gf' }, ...camp().currencies.map((m: Solto) => f(m.name, inp(x.coins, m.id, { num: 1, min: 0 })))), fs('Inventário', own(x.inv), add(x.inv)), gm && fs('Loja', h('label', { class: 'ck' }, h('input', { type: 'checkbox', checked: !!x.shop?.open, onchange: (e: Solto) => { x.shop = { rate: 50, endless: true, stock: [], ...x.shop, open: e.target.checked }; rf() } }), 'Vende itens para outros personagens'), x.shop?.open && h('div', { class: 'col' }, h('div', { class: 'rr' }, h('span', {}, 'Compra dos jogadores por'), inp(x.shop, 'rate', { num: 1, c: 'n', t: 'Percentual de compra' }), h('span', {}, '% do preço')), chk(x.shop, 'endless', 'Sempre tem moedas para comprar'), own(x.shop.stock, 1), add(x.shop.stock)))]
    }],
    ...(D.fasesAba ? [['Estágios', D.fasesAba]] : [])];

  /* ---------- grade, movimento livre e formas de medir ---------- */
  D.metricOpts = () => [['', 'padrão da mesa (' + (E.byId(E.metricList(camp()), camp().settings?.metric || 'dnd5')?.name || 'D&D 5e') + ')'], ...E.metricList(camp()).map((m: Solto) => [m.id, m.name])];
  /* ao voltar para a grade, cada peça vai para a casa livre mais próxima */
  D.setFree = (sid: Solto, on: Solto) => { S.patch('scene', sid, { free: on }); if (on) return; const s = S.scenes[sid], done = []; for (const c0 of Object.values<Solto>(S.chars).filter((c: Solto) => c.scene === sid && !c.tpl)) { const c = { ...(c0 as Solto), size: Math.max(1, Math.round((c0 as Solto).size || 1)) }, p = { ...c, x: E.clamp(Math.round(c.x), 0, s.w - (c.size || 1)), y: E.clamp(Math.round(c.y), 0, s.h - (c.size || 1)) }, q: Solto = c.down ? p : E.freeSpot(s, camp().kinds, p, done) || p; if (!c.down) done.push({ ...c, x: q.x, y: q.y }); if (q.x !== c.x || q.y !== c.y || c.size !== (c0 as Solto).size) S.patch('char', c.id, { x: q.x, y: q.y, size: c.size }) } };
  /* tabela de exemplo: quanto custa ir do canto até cada casa */
  const metricGrid = (def: Solto) => { const t = h('div', { class: 'mgrid' }), m = E.metric({ ...def }); for (let y = 0; y < 5; y++)for (let x = 0; x < 8; x++)t.append(h('span', { class: !x && !y ? 'o' : x === y ? 'd' : '' }, !x && !y ? '' : M.num(m.fn(x, y)))); return t };
  const MN = [['reto', 'casas em linha reta que sobram'], ['diag', 'casas na diagonal'], ['maior', 'maior lado'], ['menor', 'menor lado'], ['linha', 'distância real'], ['dx', 'colunas'], ['dy', 'linhas']];
  const metricErr = (v: Solto) => v.mode === 'formula' ? E.formulaError(v.f || '') || ([...String(v.f).toLowerCase().matchAll(/[a-z_][a-z_0-9]*/g)].map(q => q[0]).find(w => !MN.some(n => n[0] === w) && !['min', 'max', 'piso', 'teto', 'floor', 'ceil', 'abs', 'round'].includes(w))?.replace(/^/, 'não conheço o nome ')) || '' : '';
  D.metricEd = (x: Solto, then: Solto) => D.open({
    float: true, title: x?.id && E.byId(camp().metrics, x.id) ? 'Forma de medir: ' + x.name : 'Nova forma de medir', w: 620, draft: E.clone({ name: '', mode: 'passo', step: 1, diag: [1], f: 'reto+diag*1.5', round: 'baixo', slow: 2, ...x }), check: (v: Solto) => !v.name.trim() ? 'Dê um nome para a forma de medir.' : metricErr(v) && 'Corrija a fórmula: ' + metricErr(v) + '.',
    save: (v: Solto) => { const l = (camp().metrics || []).slice(); v.name = v.name.trim(); if (!v.id) v.id = 'm' + E.rid().slice(0, 6); const i = l.findIndex((q: Solto) => q.id === v.id); if (i >= 0) l[i] = v; else l.push(v); S.setCamp({ metrics: l }); then?.(v) }, del: x?.id && E.byId(camp().metrics, x.id) ? () => { S.setCamp({ metrics: camp().metrics.filter((q: Solto) => q.id !== x.id) }); if (camp().settings.metric === x.id) S.setCamp({ settings: { ...camp().settings, metric: 'dnd5' } }); for (const s of Object.values<Solto>(S.scenes)) if ((s as Solto).metric === x.id) S.patch('scene', (s as Solto).id, { metric: '' }) } : null,
    body: (v: Solto, rf: Solto) => {
      const pv = h('div', {}), er = h('small', { class: 'err' }), up = () => { const e = metricErr(v); er.textContent = e; pv.replaceChildren(metricGrid(e ? { diag: '1' } : v)) }; up(); const num = (o: Solto, k: Solto, t: Solto) => inp(o, k, { num: 1, min: .1, step: .1, c: 'n', t, on: up }); if (!Array.isArray(v.diag)) v.diag = String(v.diag).split(/[ ,]+/).map(Number);
      return [h('div', { class: 'g2' }, f('Nome', inp(v, 'name', { len: 40 })), f('Como calcular', sel(v, 'mode', [['passo', 'custo de cada casa'], ['formula', 'uma fórmula']], rf))),
      v.mode === 'passo' ? [h('div', { class: 'rr' }, h('span', {}, 'Cada casa reta custa'), num(v, 'step', 'Custo da casa reta')), h('div', { class: 'rr' }, h('span', {}, 'As diagonais custam, em ordem'), ...v.diag.map((_: Solto, i: Solto) => h('span', { class: 'row nw', style: 'gap:3px' }, num(v.diag, i, 'Custo da ' + (i + 1) + 'ª diagonal'), v.diag.length > 1 && delb(v.diag, i, rf))), v.diag.length < 6 && btn('', () => { v.diag.push(2); rf() }, { c: 'sm ic', i: 'mais', t: 'Mais uma diagonal na sequência' })), h('small', {}, 'Com mais de um número a sequência se repete: 1 e 2 é a contagem do D&D 3.5.'), chk(v, 'nodiag', 'Não pode andar na diagonal')]
        : [h('label', { class: 'f' }, h('span', {}, 'Distância em casas'), inp(v, 'f', { on: up, ph: 'reto+diag*1.5' }), er, h('small', {}, MN.map(n => n[0] + ' = ' + n[1]).join(', ') + '. Também valem min(), max(), piso() e teto().')), f('Arredondar', sel(v, 'round', [['', 'não arredondar'], ['baixo', 'para baixo'], ['cima', 'para cima'], ['perto', 'para o mais próximo']], up))],
      h('div', { class: 'rr' }, h('span', {}, 'Terreno difícil multiplica por'), inp(v, 'slow', { num: 1, min: 1, step: .5, c: 'n', t: 'Multiplicador do terreno difícil' })), fs('Quanto custa chegar em cada casa', pv)]
    }
  });
  D.metrics = () => { const m = D.open({ float: true, key: 'metrics', title: 'Formas de medir', w: 560, draft: null, body: (_: Solto, rf: Solto) => { const cur = camp().settings?.metric || 'dnd5'; return [h('p', {}, 'A escolhida vale para movimento, alcance, auras e régua em toda a mesa. Cada cena pode usar outra. Corpo a corpo sempre alcança as casas vizinhas.'), h('div', {}, ...E.metricList(camp()).map((x: Solto) => { const own = !!E.byId(camp().metrics, x.id); return h('div', { class: 'li' }, h('label', { class: 'ck', style: 'flex:1' }, h('input', { type: 'radio', name: 'metric', checked: cur === x.id, onchange: () => S.setCamp({ settings: { ...camp().settings, metric: x.id } }) }), h('span', { class: 't' }, h('b', {}, x.name), h('small', {}, x.desc || (x.mode === 'formula' ? x.f : 'Reta ' + M.num(x.step) + ', diagonal ' + [].concat(x.diag).map(M.num).join(' e ')) + (+x.slow && +x.slow !== 2 ? ', terreno difícil × ' + M.num(x.slow) : '')))), btn('', () => own ? D.metricEd(x) : D.metricEd({ name: x.name + ' (minha)', mode: x.euc ? 'formula' : 'passo', f: 'linha', round: '', diag: x.euc ? [1] : String(x.diag).split(/, */).map(Number), nodiag: !!x.nodiag }), { c: 'sm ic', i: own ? 'editar' : 'copiar', t: own ? 'Editar ' + x.name : 'Criar uma a partir de ' + x.name })) }))] }, foot: () => btn('Criar forma de medir', () => D.metricEd(null), { c: 'go', i: 'mais' }) }); m.live = true; return m };

  /* ---------- tipos de descanso ---------- */
  D.restEd = (id: Solto, then: Solto) => {
    const r = id ? camp().rest[id] : null, all = E.restList(camp()); return D.open({
      float: true, title: r ? 'Descanso: ' + r.name : 'Novo tipo de descanso', w: 680, draft: E.clone({ name: '', desc: '', hp: 50, f: '', clear: 'none', revive: true, tmp: false, free: false, coins: 0, item: '', steps: [], hrs: id === 'longo' ? 8 : id === 'curto' ? 1 : 0, ...r, inc: r?.inc || (id === 'longo' ? ['curto'] : []).filter(k => camp().rest[k]) }),
      check: (v: Solto) => !v.name.trim() ? 'Dê um nome para o descanso.' : v.f && E.formulaError(v.f, camp()) ? 'Corrija a fórmula de cura.' : D.badFormula({ steps: v.steps }) ? 'Corrija a fórmula marcada: ' + D.badFormula({ steps: v.steps }) : '',
      save: (v: Solto) => { const k = id || 'd' + E.rid().slice(0, 6); v.name = v.name.trim(); S.setCamp({ rest: { ...camp().rest, [k]: v } }); then?.(k) }, del: r && all.length > 1 ? () => { const n = { ...camp().rest }; delete n[id]; for (const k in n) if (n[k].inc?.includes(id)) n[k] = { ...n[k], inc: n[k].inc.filter((q: Solto) => q !== id) }; S.setCamp({ rest: n }) } : null,
      body: (v: Solto, rf: Solto) => [h('div', { class: 'g2' }, f('Nome', inp(v, 'name', { len: 40, ph: 'Noite na fogueira' })), f('Descrição', inp(v, 'desc', { ph: '8 horas de sono com vigia' }))),
      f('Horas que passam no relógio do mundo', inp(v, 'hrs', { num: 1, min: 0, max: 240 }), 'só conta com o relógio ligado, na aba Mestre'),
      fs('Recupera', h('div', { class: 'gf' }, f('Parte da vida (%)', inp(v, 'hp', { num: 1, min: 0, max: 100 })), ff('Mais esta quantidade', v, 'f', 'Fórmula, ex.: nivel*2 ou 2d8+vig', { ph: 'nada' }), f('Remove efeitos', sel(v, 'clear', [['none', 'nenhum'], ['bad', 'os ruins'], ['all', 'todos']]))), h('div', { class: 'row' }, chk(v, 'revive', 'Levanta quem está caído'), chk(v, 'tmp', 'Tira a vida temporária')), nameBar()),
      all.some((q: Solto) => q.id !== id) && fs('Também renova o que volta com', h('div', { class: 'row' }, ...all.filter((q: Solto) => q.id !== id).map((q: Solto) => h('label', { class: 'ck' }, h('input', { type: 'checkbox', checked: v.inc.includes(q.id), onchange: (e: Solto) => { v.inc = e.target.checked ? [...v.inc, q.id] : v.inc.filter((z: Solto) => z !== q.id) } }), q.name))), h('small', {}, 'Usos de habilidades e variáveis escolhem com qual descanso voltam, na edição de cada uma.')),
      fs('Também faz em cada personagem', steps(v, 'steps', rf, { plain: 1 }), h('small', {}, 'Por exemplo: dar o efeito Força, mudar uma variável ou pedir um teste.')),
      fs('Custo e permissão', h('div', { class: 'gf' }, f('Moedas por pessoa', inp(v, 'coins', { num: 1, min: 0 })), f('Gasta um item', sel(v, 'item', [['', 'nenhum'], ...camp().items.map((i: Solto) => [i.name, i.name])]))), chk(v, 'free', 'Jogadores podem usar sem pedir ao mestre'))]
    })
  };
  D.rests = () => { const m = D.open({ float: true, key: 'rests', title: 'Tipos de descanso', w: 560, draft: null, body: () => [h('p', {}, 'Crie quantos quiser: cochilo, acampamento, estalagem, treino. Cada um diz o que recupera e o que renova.'), h('div', {}, ...E.restList(camp()).map((r: Solto) => h('button', { type: 'button', class: 'li', onclick: () => D.restEd(r.id) }, ic('cama'), h('span', { class: 't' }, h('b', {}, r.name), h('small', {}, (r.desc ? r.desc + '. ' : '') + E.restText(camp(), r))), ic('editar'))))], foot: () => btn('Criar tipo de descanso', () => D.restEd(null), { c: 'go', i: 'mais' }) }); m.live = true; return m };

  /* ---------- cena ---------- */
  /* tamanho de verdade da imagem de uma camada, em pixels (a guardada pode ter sido reduzida), ou null se ela ainda não chegou */
  const camPx = (c: Solto) => { if (+c.pw > 0 && +c.ph > 0) return [+c.pw, +c.ph]; const im = M.figura(c.img); return im ? [im.naturalWidth, im.naturalHeight] : null };
  /* caixa centrada no mapa, na proporção k da imagem, ocupando até "parte" dele */
  const camCabe = (W: Solto, H: Solto, k: Solto, parte: Solto) => { const w = Math.min(W * parte, H * parte * k), a = (v: Solto) => Math.round(v * 100) / 100; return { x: a((W - w) / 2), y: a((H - w / k) / 2), w: a(w), h: a(w / k) } };
  /* casas inteiras que combinam com uma imagem de proporção k. salaDe: a partir do lado maior; salaBoa: a que menos estica dentro da faixa */
  const SALA = 80, salaDe = (L: Solto, k: Solto) => k >= 1 ? [L, E.clamp(Math.round(L / k), 1, SALA)] : [E.clamp(Math.round(L * k), 1, SALA), L];
  const estica = (W: Solto, H: Solto, k: Solto) => { const q = W / H / k; return Math.max(q, 1 / q) - 1 };
  const salaBoa = (a: Solto, b: Solto, k: Solto) => { let m = null; for (let L = a; L <= b; L++) { const [W, H] = salaDe(L, k), e = estica(W, H, k); if (!m || e < m[2] - 1e-9) m = [W, H, e] } return m };
  /* janela "Ajustar a sala": aplica recebe só o que muda na cena */
  D.ajusta = (s: Solto, c: Solto, aplica: Solto) => {
    const px = camPx(c); if (!px) return U.toast(M.figFalta(c.img) ? 'Esta imagem não está neste navegador.' : 'A imagem ainda está carregando. Tente de novo daqui a pouco.'); const [pw, ph] = px, k = pw / ph, m: Solto = salaBoa(22, 32, k);
    D.open({
      float: true, title: 'Ajustar a sala à imagem', w: 460, saveText: 'Ajustar', draft: { W: m[0], H: m[1], limpa: !(+s.pisoT > 0), semPar: false }, check: (v: Solto) => v.W >= 1 && v.H >= 1 && v.W <= SALA && v.H <= SALA ? '' : 'A sala precisa ter de 1 a ' + SALA + ' casas de cada lado.',
      save: (v: Solto) => {
        const W = v.W, H = v.H, tem = (q: Solto) => q.x >= 0 && q.y >= 0 && q.x < W && q.y < H; aplica({
          w: W, h: H, img: null, camadas: M.camadas(s).map((q: Solto) => q.id === c.id ? { ...q, x: 0, y: 0, w: 0, h: 0 } : q),
          tiles: Array.from({ length: H }, (_, y) => v.limpa ? '.'.repeat(W) : (s.tiles?.[y] || '').slice(0, W).padEnd(W, '.')),
          walls: v.semPar ? [] : (s.walls || []).filter((q: Solto) => Math.max(q.x1, q.x2) <= W && Math.max(q.y1, q.y2) <= H), blocks: (s.blocks || []).filter(tem), lights: (s.lights || []).filter(tem)
        })
      },
      body: (v: Solto, rf: Solto) => {
        const out = h('p', { 'aria-live': 'polite' }), cv = h('canvas', { role: 'img', 'aria-label': 'Como a grade fica em cima da imagem', style: 'max-width:100%;border-radius:6px;justify-self:center' }), campo: Solto = {};
        const pinta = (menos?: Solto) => {
          for (const [q, val] of [['W', v.W], ['H', v.H], ['P', Math.round(pw / v.W)]]) if (q !== menos) campo[q].value = val; const e = estica(v.W, v.H, k) * 100;
          out.textContent = 'Sala de ' + v.W + ' × ' + v.H + ' casas. ' + (e < .5 ? 'A imagem encaixa sem distorcer.' : 'A imagem estica ' + M.num(e) + '% para encaixar em casas inteiras' + (e < 3 ? ', quase não dá para notar.' : '. Outro tamanho pode encaixar melhor.'));
          const z = Math.min(300 / v.W, 260 / v.H), g = cv.getContext('2d'); cv.width = Math.max(1, Math.round(v.W * z)); cv.height = Math.max(1, Math.round(v.H * z)); const im = M.figura(c.img); if (im) g.drawImage(im, 0, 0, cv.width, cv.height); g.strokeStyle = 'rgba(138,180,255,.65)'; g.lineWidth = 1; g.beginPath(); for (let x = 0; x <= v.W; x++) { g.moveTo(x * z, 0); g.lineTo(x * z, cv.height) } for (let y = 0; y <= v.H; y++) { g.moveTo(0, y * z); g.lineTo(cv.width, y * z) } g.stroke()
        };
        const num = (q: Solto, fn: Solto) => campo[q] = h('input', { type: 'number', id: 'aj-' + q, min: 1, step: 1, oninput: (e: Solto) => { const n = Math.round(+e.target.value); if (!(n >= 1)) return; const l = (x: Solto) => E.clamp(Math.round(x), 1, SALA); fn(n, l); pinta(q) }, onchange: () => pinta() });
        const el = [h('p', {}, '“' + (c.name || 'Imagem') + '” tem ' + pw + ' × ' + ph + ' pixels. A sala fica com a mesma proporção.'),
        h('div', { class: 'row' }, ...[['Pequena', 12, 18], ['Média', 22, 32], ['Grande', 40, 60]].map(([n, a, b]) => { const q: Solto = salaBoa(a, b, k); return btn(n + ' (' + q[0] + ' × ' + q[1] + ')', () => { v.W = q[0]; v.H = q[1]; pinta() }, { c: 'sm' }) })),
        h('div', { class: 'g2' }, f('Largura em casas', num('W', (n: Solto, l: Solto) => { v.W = l(n); v.H = l(v.W / k) })), f('Altura em casas', num('H', (n: Solto, l: Solto) => { v.H = l(n); v.W = l(v.H * k) }))),
        f('Pixels de cada casa na imagem', num('P', (n: Solto, l: Solto) => { v.W = l(pw / n); v.H = l(ph / n) }), 'Use este campo se a imagem já tem uma grade desenhada.'), out, cv,
        chk(v, 'limpa', 'Tirar o piso pintado, para a imagem aparecer inteira'), (s.walls || []).length > 0 && chk(v, 'semPar', 'Tirar também as paredes, portas e janelas antigas'), h('small', {}, 'Paredes, luzes e blocos que ficarem fora da sala nova são apagados.')]; pinta(); return el.filter(Boolean)
      }
    })
  };
  /* depois de encolher a cena, traz para dentro as peças que ficaram de fora */
  D.cabe = (sid: Solto) => {
    const s = S.scenes[sid], l = Object.values<Solto>(S.chars).filter((c: Solto) => c.scene === sid && !c.tpl), fora = (c: Solto) => c.x + (c.size || 1) > s.w || c.y + (c.size || 1) > s.h, done = l.filter((c: Solto) => !fora(c) && !c.down);
    for (const c of l.filter(fora)) { const p = { ...(c as Solto), x: E.clamp((c as Solto).x, 0, Math.max(0, s.w - ((c as Solto).size || 1))), y: E.clamp((c as Solto).y, 0, Math.max(0, s.h - ((c as Solto).size || 1))) }, q = (c as Solto).down ? p : E.freeSpot(s, camp().kinds, p, done) || p; done.push({ ...(c as Solto), x: q.x, y: q.y }); S.patch('char', (c as Solto).id, { x: q.x, y: q.y }) }
  };
  /* lista de camadas, da de cima para a de baixo. l: camadas; muda(lista nova); o: {s: tamanho da cena, sel, escolhe(id)} */
  D.camadas = (l: Solto, muda: Solto, o: Solto) => {
    const troca = (id: Solto, p: Solto) => muda(l.map((q: Solto) => q.id === id ? { ...q, ...p } : q)), anda = (i: Solto, d: Solto) => { const n = l.slice();[n[i], n[i + d]] = [n[i + d], n[i]]; muda(n) }, num = (c: Solto, k: Solto, n: Solto, min?: Solto) => f(n, h('input', { type: 'number', id: 'cam-' + k, step: 'any', min, value: c[k] ?? 0, onchange: (e: Solto) => { const v = +e.target.value; if (Number.isFinite(v) && (min == null || v >= min)) troca(c.id, { [k]: v }); else e.target.value = c[k] ?? 0 } }));
    const envia = async (fl: Solto, c: Solto) => {
      const novas = []; let erro = ''; U.toast(fl.length > 1 ? 'Enviando ' + fl.length + ' imagens' : 'Enviando imagem'); for (const q of fl) try {
        const b = await createImageBitmap(q), k = b.width / b.height, img = await S.upload(q, 2200, true); if (c) return troca(c.id, { img, pw: b.width, ph: b.height, ...(+c.w > 0 ? { h: Math.round(c.w / k * 100) / 100 } : {}) });
        const W = o.s.w, H = o.s.h, todo = Math.abs(k / (W / H) - 1) < .05;
        novas.push({ id: E.rid(), name: q.name.replace(/\.[^.]+$/, '').slice(0, 40) || 'Imagem', img, pw: b.width, ph: b.height, on: true, op: 1, pos: 'baixo', ...(todo ? {} : camCabe(W, H, k, l.length || novas.length ? .6 : 1)) })
      } catch (x) { erro = (x as Solto)?.message || 'Não consegui enviar a imagem.' }
      if (novas.length) { o.escolhe(novas[novas.length - 1].id); muda([...(o.atual?.() || l), ...novas], true) } if (erro) U.toast(erro)
    };
    const arq = (txt: Solto, c?: Solto) => h('label', { class: 'b sm', style: S.canUpload ? '' : 'display:none' }, ic('subir'), txt, h('input', { type: 'file', accept: 'image/*', multiple: !c, style: 'display:none', onchange: (e: Solto) => { const fl = [...e.target.files]; if (fl.length) envia(fl, c) } }));
    return h('div', { class: 'col camadas' }, h('div', {}, arq('Adicionar imagens')), !l.length && h('small', {}, 'Nenhuma imagem ainda. Dá para escolher várias de uma vez: cada uma vira uma camada.'),
      ...l.map((c: Solto, i: Solto) => {
        const s = o.sel === c.id, on = c.on !== false, n = c.name || 'Imagem'; return h('div', { class: 'st' + (s ? ' on' : '') },
          h('div', { class: 'row nw' }, btn('', () => troca(c.id, { on: !on }), { c: 'sm ic', i: on ? 'olho' : 'x', t: (on ? 'Esconder ' : 'Mostrar ') + n }), h('button', { type: 'button', class: 'cn', 'aria-expanded': String(s), onclick: () => o.escolhe(s ? null : c.id, true) }, h('b', {}, (i + 1) + '. ' + n), h('small', {}, M.figFalta(c.img) ? 'imagem não está neste navegador' : !on ? 'escondida' : c.pos === 'cima' ? 'por cima das peças' : '')),
            i < l.length - 1 && btn('', () => anda(i, 1), { c: 'sm ic', i: 'subir', t: 'Subir ' + n }), i > 0 && btn('', () => anda(i, -1), { c: 'sm ic vira', i: 'subir', t: 'Descer ' + n })),
          s && h('div', { class: 'col' }, f('Nome', h('input', { type: 'text', id: 'cam-name', maxLength: 40, value: n, onchange: (e: Solto) => troca(c.id, { name: e.target.value.trim() || 'Imagem' }) })),
            (() => { const v = Math.round((1 - (c.op ?? 1)) * 100), out = h('output', {}, v + '%'); return h('label', { class: 'f' }, h('span', {}, 'Transparência: ', out), h('input', { type: 'range', id: 'cam-op', min: 0, max: 100, step: 5, value: v, oninput: (e: Solto) => { out.textContent = e.target.value + '%' }, onchange: (e: Solto) => troca(c.id, { op: 1 - e.target.value / 100 }) })) })(),
            f('Onde fica', (() => { const q = h('select', { id: 'cam-pos', onchange: (e: Solto) => troca(c.id, { pos: e.target.value }) }, h('option', { value: 'baixo' }, 'Embaixo de tudo'), h('option', { value: 'cima' }, 'Por cima das peças')); q.value = c.pos === 'cima' ? 'cima' : 'baixo'; return q })()),
            h('label', { class: 'ck' }, h('input', { type: 'checkbox', id: 'cam-todo', checked: !(+c.w > 0), onchange: (e: Solto) => troca(c.id, e.target.checked ? { w: 0, h: 0, x: 0, y: 0 } : (q => q ? camCabe(o.s.w, o.s.h, q[0] / q[1], 1) : { x: 0, y: 0, w: o.s.w, h: o.s.h })(camPx(c))) }), 'Ocupar o mapa todo'),
            +c.w > 0 && h('div', { class: 'g2' }, num(c, 'x', 'Coluna'), num(c, 'y', 'Linha'), num(c, 'w', 'Largura', .5), num(c, 'h', 'Altura', .5)),
            btn('Ajustar a sala a esta imagem', () => o.ajusta(c), { c: 'sm', i: 'grade' }),
            h('div', { class: 'row' }, arq('Trocar', c), btn('Tirar', () => muda(l.filter((q: Solto) => q.id !== c.id)), { c: 'sm no', i: 'lixo' }))))
      }).reverse())
  };
  D.scene = (s: Solto) => {
    const neu = !s; let mexeu = false, ajustou = false; const est = { sel: null }; const d = E.clone(s || { id: 'c' + E.rid(), name: 'Nova cena', w: 26, h: 18, ambient: .15, tiles: Array(18).fill('p'.repeat(26)), img: null, walls: [], blocks: [], lights: [], grid: true }); const size = { w: d.w, h: d.h };
    return D.open({
      float: true, title: neu ? 'Nova cena' : 'Cena: ' + s.name, w: 600, draft: d, save: (x: Solto) => { const W = E.clamp(Math.round(size.w) || 10, 1, 80), H = E.clamp(Math.round(size.h) || 10, 1, 80); if (W !== x.w || H !== x.h) { const fill = M.camadas(x).length ? '.' : (x.tiles[0]?.replace(/ /g, '')[0] || 'p'); x.tiles = Array.from({ length: H }, (_, y) => (x.tiles[y] || fill.repeat(W)).slice(0, W).padEnd(W, neu ? fill : ' ')); x.w = W; x.h = H } if (neu) { S.put('scene', x); U.goScene(x.id) } else S.patch('scene', x.id, { name: x.name, w: x.w, h: x.h, ambient: x.ambient, tiles: x.tiles, ...(mexeu ? { img: null, camadas: x.camadas } : {}), ...(ajustou ? { blocks: x.blocks || [], lights: x.lights || [] } : {}), walls: x.walls, grid: x.grid, pisoT: +x.pisoT || 0, blocoT: +x.blocoT || 0, metric: x.metric || '' }); if (!neu && !!x.free !== !!s.free) D.setFree(x.id, !!x.free); if (!neu) D.cabe(x.id); setTimeout(M.fit, 60) }, del: !neu && Object.keys(S.scenes).length > 1 ? () => { for (const c of Object.values<Solto>(S.chars)) if ((c as Solto).scene === s.id) S.patch('char', (c as Solto).id, { scene: null }); for (const d of Object.values<Solto>(S.draws)) if ((d as Solto).scene === s.id) S.del('draw', (d as Solto).id); S.del('scene', s.id); const n = Object.keys(S.scenes)[0]; U.goScene(n) } : null,
      body: (x: Solto, rf: Solto) => [f('Nome', inp(x, 'name')), h('div', { class: 'g2' }, f('Largura em casas', inp(size, 'w', { num: 1, min: 1, max: 80 })), f('Altura em casas', inp(size, 'h', { num: 1, min: 1, max: 80 }))),
      f('Luz do ambiente', (() => { const o = h('output', {}, ''); const i = h('input', { type: 'range', id: fid(), min: 0, max: 100, value: Math.round((x.ambient || 0) * 100), oninput: (e: Solto) => { x.ambient = e.target.value / 100; o.textContent = t(x.ambient) } }); const t = (v: Solto) => v < .03 ? 'Escuridão total' : v < .35 ? 'Noite' : v < .75 ? 'Penumbra' : v < .98 ? 'Fim de tarde' : 'Dia claro'; o.textContent = t(x.ambient || 0); return h('span', { class: 'row nw' }, i, o) })()),
      h('div', { class: 'row' }, chk(x, 'grid', 'Mostrar a grade'), chk(x, 'free', 'Movimento livre, sem encaixar nas casas')), f('Distância medida por', sel(x, 'metric', D.metricOpts())), fs('Camadas de imagem', D.camadas(M.camadas(x), (l: Solto, add: Solto) => { if (neu && add && !M.camadas(x).length) x.tiles = x.tiles.map((r: Solto) => '.'.repeat(r.length)); x.camadas = l; x.img = null; mexeu = true; rf() }, { s: { w: +size.w || x.w, h: +size.h || x.h }, atual: () => M.camadas(x), ajusta: (c: Solto) => D.ajusta(x, c, (p: Solto) => { Object.assign(x, p); size.w = p.w; size.h = p.h; mexeu = ajustou = true; rf(); U.toast('Sala ajustada. Salve a cena para aplicar.') }), sel: est.sel, escolhe: (id: Solto, ja: Solto) => { est.sel = id; if (ja) rf() } })),
      h('div', { class: 'g2' }, M.camadas(x).length > 0 && D.transp(x, 'pisoT', 'Transparência do piso'), D.transp(x, 'blocoT', 'Transparência dos blocos')), M.camadas(x).length > 0 && h('small', {}, 'Em 100%, só as imagens aparecem. Paredes, blocos e casas vazias continuam barrando do mesmo jeito.'),
      !neu && h('div', { class: 'row' }, btn('Gerar paredes nas bordas do piso', () => { const keep = x.walls.filter((w: Solto) => w.t !== 'parede'); let l = G.autoWalls(x.tiles); for (const w of keep) if (w.x1 === w.x2 || w.y1 === w.y2) l = M.cut(l, [Math.min(w.x1, w.x2), Math.min(w.y1, w.y2), Math.max(w.x1, w.x2), Math.max(w.y1, w.y2)]); x.walls = [...l, ...keep]; U.toast('Paredes prontas. Salve para aplicar.') }, { c: 'sm', i: 'parede' }), btn('Tirar todas as paredes', () => { x.walls = []; U.toast('Salve para aplicar.') }, { c: 'sm' })), !neu && h('small', {}, 'Pinte o piso com a ferramenta Piso e deixe o resto como Vazio: as paredes nascem na borda.')]
    })
  };

  /* ---------- regras gerais ---------- */
  const simple = (l: Solto, rf: Solto, mk: Solto, extra?: Solto) => h('div', { class: 'col' }, ...l.map((a: Solto, i: Solto) => h('div', { class: 'rr' }, inp(a, 'name', { t: 'Nome' }), extra?.(a), l.length > 1 && delb(l, i, rf))), h('div', {}, btn('Adicionar', () => { l.push(mk()); rf() }, { c: 'sm', i: 'mais' })));
  D.settings = () => D.open({
    float: true, key: 'settings', title: 'Regras da mesa', w: 680, draft: E.clone({ name: camp().name, unit: camp().unit, cell: camp().cell, settings: { playersDraw: true, playersVfx: true, reacoes: 1, reageSeg: 15, ...camp().settings }, attrs: camp().attrs, dtypes: camp().dtypes, currencies: camp().currencies }), save: (d: Solto) => { for (const [k, l] of [['attrs', d.attrs], ['dtypes', d.dtypes], ['currencies', d.currencies]]) for (const a of l) if (!a.id) { a.id = newId(a.name, l.filter((q: Solto) => q.id)); if (k === 'currencies') a.short = a.short || a.name.slice(0, 3).toLowerCase() } d.settings.metric = camp().settings.metric || 'dnd5'; S.setCamp(d) }, body: (d: Solto, rf: Solto) => [h('div', { class: 'g3' }, f('Nome da campanha', inp(d, 'name')), f('Cada casa mede', inp(d, 'cell', { num: 1 })), f('Unidade', inp(d, 'unit', { len: 6 }))),
    fs('Durante o combate', chk(d.settings, 'turns', 'Jogadores só agem no próprio turno'), chk(d.settings, 'moves', 'Limitar o movimento pelo deslocamento'), chk(d.settings, 'crit', 'Tirar o mínimo nos dados sempre erra (1 no d20)'), h('div', { class: 'gf' }, f('Reações por rodada', inp(d.settings, 'reacoes', { num: 1, min: 0 }), 'de cada personagem; 0 = sem limite'), f('Tempo para reagir', inp(d.settings, 'reageSeg', { num: 1, min: 0 }), 'em segundos; 0 = espera a resposta'))),
    fs('Dados', h('div', { class: 'gf' }, f('Ataque: quantos', inp(d.settings, 'hitN', { num: 1, min: 1, max: 60, blank: 1, ph: '1' })), f('Ataque: tipo', dieSel(d.settings, rf, 'hitD', 'hit', false)), f('Testes: quantos', inp(d.settings, 'testN', { num: 1, min: 1, max: 60, blank: 1, ph: '1' })), f('Testes: tipo', dieSel(d.settings, rf, 'testD', 'test', false))), h('small', {}, 'Cada ataque pode usar outros dados na própria ação. Os testes incluem a iniciativa.')),
    fs('Jogadores', chk(d.settings, 'shared', 'O time enxerga pelos olhos de todos os aliados'), chk(d.settings, 'playersCreate', 'Podem criar os próprios personagens'), chk(d.settings, 'playersEdit', 'Podem editar a própria ficha'), chk(d.settings, 'playersRest', 'Podem descansar sem pedir'), chk(d.settings, 'playersDraw', 'Podem desenhar no mapa'), chk(d.settings, 'playersVfx', 'Podem usar efeitos visuais'), f('Barra de vida dos inimigos', sel(d.settings, 'npcHp', [['barra', 'aparece'], ['oculta', 'fica escondida']], null, { req: 1 })), h('div', { class: 'rr' }, h('span', {}, 'Loja funciona a até'), inp(d.settings, 'shopRange', { num: 1, c: 'n', t: 'Casas' }), h('span', {}, 'casas do vendedor (0 = qualquer lugar)'))),
    fs('Atributos', simple(d.attrs, rf, () => ({ id: '', name: '' }))), fs('Tipos de dano', simple(d.dtypes, rf, () => ({ id: '', name: '', color: '#ffffff' }), (a: Solto) => col(a, 'color'))), fs('Moedas', simple(d.currencies, rf, () => ({ id: '', name: '', short: '' }), (a: Solto) => inp(a, 'short', { c: 'n', ph: 'sigla', t: 'Sigla', len: 4 }))),
    fs('Ações, movimento e descanso', h('div', { class: 'row' }, btn('Tipos de ação', D.actKinds, { c: 'sm', i: 'raio' }), btn('Formas de medir', D.metrics, { c: 'sm', i: 'regua' }), btn('Tipos de descanso', D.rests, { c: 'sm', i: 'cama' })))]
  });
  D.F = { h, f, inp, sel, chk, col, area, form, ff, fs, upload, delb, nameBar, iconPick, opt };
}

/*
 * Conteúdo personalizado: pacotes.
 *
 * Exportar junta as entidades escolhidas e tudo de que elas dependem (outras entidades, ações, efeitos, recursos,
 * itens, tipos de dano, atributos). Importar confere o arquivo peça por peça antes de aceitar: ele pode ter vindo
 * de outra pessoa.
 */
function vttPacotes(root: Solto) {
  "use strict";
  const { E, S, C } = root;
  const porId = E.byId;
  const FORMATO = "thifreVTT-conteudo";
  /** Bibliotecas da campanha que podem viajar num pacote. */
  const LIBS = ["actions", "effects", "vars", "items", "traits", "kinds", "actKinds", "dtypes", "attrs"];
  C.LIBS = LIBS;
  /** Itens da biblioteca na campanha. Os tipos de ação de fábrica valem mesmo sem estarem gravados. */
  const libDe = (camp: Solto, k: string): Solto[] => (k === "actKinds" ? E.actKinds(camp) : camp[k] || []);
  /** Dados de ataque e de teste da mesa, em camp.settings. */
  const DADOS = ["hitN", "hitD", "testN", "testD"];

  /* ---------- exportar ---------- */
  /** O texto cita este id? Vale como valor inteiro, depois de "attr:" e semelhantes, ou dentro de uma fórmula. */
  const cita = (txt: string, id: string) =>
    new RegExp("(^|[^a-z0-9_])(nv_|tb_)?" + id.replace(/[^a-z0-9_-]/gi, "\\$&") + "(__|[^a-z0-9_]|$)", "i").test(txt);
  /** Só as partes mecânicas: nome e descrição não criam dependência. */
  const mecanica = (o: Solto) => JSON.stringify(o, (k, v) => (["name", "desc", "img", "x", "grupo"].includes(k) ? undefined : v)) || "";

  C.junta = (camp: Solto, ids: string[], o: Solto = {}) => {
    const ents = new Set<Entidade>(C.lista(camp).filter((e: Entidade) => ids.includes(e.id)));
    const libs: Record<string, Set<Solto>> = Object.fromEntries(LIBS.map((k) => [k, new Set()]));
    const fila: Solto[] = [...ents];
    for (let i = 0; i < fila.length; i++) {
      const t = mecanica({ ...fila[i], id: undefined });
      for (const e of C.lista(camp)) if (!ents.has(e) && cita(t, e.id)) { ents.add(e); fila.push(e); }
      for (const k of LIBS) for (const x of libDe(camp, k)) if (!x.tile && !libs[k].has(x) && cita(t, x.id)) { libs[k].add(x); fila.push(x); }
    }
    if (o.sistema) for (const k of ["attrs", "dtypes", "vars", "effects", "actKinds"]) for (const x of libDe(camp, k)) libs[k].add(x);
    const l = [...ents];
    return E.clone({
      formato: FORMATO, v: 1, name: o.name || "Conteúdo", desc: o.desc || "", autor: o.autor || "",
      ents: l, libs: Object.fromEntries(LIBS.map((k) => [k, [...libs[k]]])),
      cats: C.cats(camp).filter((q: Categoria) => o.sistema || l.some((e) => e.cat === q.id)),
      ...(o.sistema ? { cfg: C.cfg(camp), sheets: camp.sheets || [], ficha: camp.settings?.sheet || "", dados: Object.fromEntries(DADOS.map((k) => [k, camp.settings?.[k]])) } : {}),
    });
  };
  C.baixa = async (nome: string, obj: Solto) => {
    const t = JSON.stringify(obj, null, 1), arq = E.slug(nome) + ".conteudo.json";
    if (S.hasDownload()) return S.download(arq, t);
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([t], { type: "application/json" }));
    a.download = arq;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  };

  /* ---------- conferir o que chega ---------- */
  const txt = (v: Solto, n = 200) => (typeof v === "string" ? v.slice(0, n) : typeof v === "number" ? String(v) : "");
  const ident = (v: Solto): string => (typeof v === "string" && /^[a-z0-9_-]{1,60}$/i.test(v) ? v : "");
  const imagem = (v: Solto) => (typeof v === "string" && v.length < 400000 && /^data:image\/(png|jpeg|webp|gif);base64,/.test(v) ? v : null);
  /** Copia só dados simples, com limite de tamanho e profundidade. */
  const sanea = (v: Solto, p = 0): Solto => {
    if (v === null || typeof v === "boolean") return v;
    if (typeof v === "number") return Number.isFinite(v) ? v : 0;
    if (typeof v === "string") return v.slice(0, 4000);
    if (p > 14 || typeof v !== "object") return undefined;
    if (Array.isArray(v)) return v.slice(0, 400).map((x) => sanea(x, p + 1)).filter((x) => x !== undefined);
    const o: Solto = {};
    for (const k of Object.keys(v).slice(0, 80)) {
      if (k === "__proto__" || k === "constructor" || k === "prototype") continue;
      const x = sanea(v[k], p + 1);
      if (x !== undefined) o[k] = x;
    }
    return o;
  };
  const conds = (v: Solto): Condicoes | undefined =>
    Array.isArray(v?.list) && v.list.length
      ? { mode: v.mode === "any" ? "any" : "all", list: v.list.filter((q: Solto) => q && Object.prototype.hasOwnProperty.call(E.CONDS, q.t)) }
      : undefined;
  const lista = (v: Solto): Solto[] => (Array.isArray(v) ? v.filter((x) => x && typeof x === "object") : []);
  const conc = (g: Solto): Concessao | null => {
    if (!Object.prototype.hasOwnProperty.call(C.CONCEDE, g.t)) return null;
    const o: Concessao = { ...E.clone(C.CONCEDE[g.t].d), ...g, id: ident(g.id) || "g" + E.rid(), t: g.t };
    /* listas que o motor percorre precisam ser listas, seja qual for o arquivo */
    for (const k of ["mods", "ents", "effs", "lista", "attrs"]) if (o[k] !== undefined && !Array.isArray(o[k])) o[k] = [];
    for (const k of ["mods", "triggers"]) if (o[k] !== undefined) o[k] = lista(o[k]);
    for (const t of o.triggers || []) t.blocks = lista(t.blocks);
    if (g.t === "esc") {
      o.opts = lista(g.opts).map((q) => ({ ...q, id: ident(q.id) || "o" + E.rid(), name: txt(q.name), g: lista(q.g).map(conc).filter(Boolean) }));
      if (!o.opts!.length) delete o.opts;
    }
    return o;
  };
  /** Deixa a entidade no formato certo. Usada ao salvar e ao importar. */
  C.normal = (e: Solto): Entidade => {
    const o: Entidade = {
      id: ident(e.id) || C.novoId(txt(e.name) || "x"), cat: ident(e.cat) || "outro", name: txt(e.name).trim() || "Sem nome", desc: txt(e.desc, 4000),
      feats: lista(e.feats).slice(0, 300).map((f) => ({
        id: ident(f.id) || "f" + E.rid(), name: txt(f.name), desc: txt(f.desc, 4000), n: E.clamp(Math.round(+f.n || 1), 1, 200),
        g: lista(f.g).map(conc).filter(Boolean) as Concessao[],
        ...(conds(f.req) ? { req: conds(f.req) } : {}),
        ...(Array.isArray(f.troca) && f.troca.length ? { troca: f.troca.map(ident).filter(Boolean) } : {}),
        ...(f.unica ? { unica: txt(f.unica) } : {}),
        ...(f.so === "primeira" || f.so === "outra" ? { so: f.so } : {}),
      })),
    };
    if (e.icon) o.icon = txt(e.icon, 30);
    if (e.img) o.img = imagem(e.img) || (/^falta-/.test(e.img) ? txt(e.img) : null);
    if (e.grupo) o.grupo = txt(e.grupo, 60).trim();
    for (const k of ["pai", "pac"] as const) if (ident(e[k])) o[k] = ident(e[k]);
    if (conds(e.req)) o.req = conds(e.req);
    if (conds(e.reqMulti)) o.reqMulti = conds(e.reqMulti);
    if (e.repete) o.repete = true;
    if (+e.niveis > 0) o.niveis = E.clamp(Math.round(+e.niveis), 1, 200);
    if (e.vida && (e.vida.d || e.vida.f || e.vida.p)) o.vida = { d: txt(e.vida.d, 60), f: txt(e.vida.f, 60), p: txt(e.vida.p, 60) };
    const cols = lista(e.cols).filter((c) => /^[a-z0-9]+$/.test(c.id || ""));
    if (cols.length) o.cols = cols.map((c) => ({ id: c.id, name: txt(c.name, 40), v: Array.from(Array.isArray(c.v) ? c.v : [], (x: Solto) => (x === "" || x == null ? "" : +x || 0)).slice(0, 200) }));
    if (e.acao && typeof e.acao === "object" && e.acao.target) o.acao = E.newAction({ ...e.acao, cost: { ...E.newAction().cost, ...e.acao.cost }, steps: lista(e.acao.steps).filter((b) => Object.prototype.hasOwnProperty.call(E.TYPES, b.type)) });
    return o;
  };
  /** Lê o texto de um arquivo. Lança erro se ele não for um pacote. */
  C.lePacote = (texto: string): Solto => {
    let j: Solto;
    try { j = JSON.parse(texto); } catch { throw Error("Este arquivo não é um pacote de conteúdo."); }
    if (j?.formato !== FORMATO || !Array.isArray(j.ents)) throw Error("Este arquivo não é um pacote de conteúdo.");
    const p = sanea(j);
    p.ents = lista(j.ents).slice(0, 2000).map((e) => C.normal({ ...sanea(e), img: e.img }));
    p.libs = Object.fromEntries(LIBS.map((k) => [k, lista(p.libs?.[k]).filter((x) => ident(x.id) && typeof x.name === "string").map((x) => LIMPA[k]?.(x) || x)]));
    p.cats = lista(p.cats).filter((c) => ident(c.id)).map(C.normalCat);
    p.sheets = lista(p.sheets).filter((s) => ident(s.id) && Array.isArray(s.sections));
    return p;
  };
  const comBonus = (x: Solto) => ({ ...x, mods: lista(x.mods), triggers: lista(x.triggers).map((t) => ({ ...t, blocks: lista(t.blocks) })) });
  const LIMPA: Record<string, (x: Solto) => Solto> = {
    effects: comBonus, traits: comBonus, items: comBonus,
    vars: (x) => ({ ...x, rules: lista(x.rules) }),
    actions: (x) => E.newAction({ ...x, target: { ...E.newAction().target, ...x.target }, steps: lista(x.steps).filter((b) => Object.prototype.hasOwnProperty.call(E.TYPES, b.type)) }),
    actKinds: (x) => ({ id: x.id, name: txt(x.name, 30) || "Tipo de ação", cor: txt(x.cor, 7), n: x.n === "" || x.n == null ? "" : E.clamp(Math.trunc(+x.n || 0), 0, 99), fora: !!x.fora }),
    kinds: (x) => ({ ...x, tile: undefined, onEnter: lista(x.onEnter), onTurn: lista(x.onTurn) }),
  };
  C.normalCat = (c: Solto): Categoria => ({
    id: ident(c.id) || "k" + E.rid(), name: txt(c.name, 40) || "Categoria", um: txt(c.um, 40) || txt(c.name, 40) || "Conteúdo", icon: txt(c.icon, 30) || "totem",
    ...(c.niveis ? { niveis: true } : {}), ...(ident(c.pai) ? { pai: ident(c.pai) } : {}), ...(c.uma ? { uma: true } : {}),
    ...(c.exigePai ? { exigePai: true } : {}), ...(c.acao ? { acao: true } : {}),
  });

  /* ---------- importar ---------- */
  const igual = (a: Solto, b: Solto) => {
    const s = (x: Solto) => JSON.stringify(C.normal({ ...x, pac: undefined }));
    return s(a) === s(b);
  };
  /** O que vai acontecer ao importar: entidades novas, iguais às que já existem, e diferentes com o mesmo id. */
  C.compara = (camp: Solto, p: Solto) => {
    const o: Record<string, Entidade[]> = { novas: [], iguais: [], outras: [] };
    for (const e of p.ents) {
      const a = C.ent(camp, e.id);
      o[!a ? "novas" : igual(a, e) ? "iguais" : "outras"].push(e);
    }
    const faltam = Object.fromEntries(LIBS.map((k) => [k, p.libs[k].filter((x: Solto) => !porId(libDe(camp, k), x.id))])) as Record<string, Solto[]>;
    return { ...o, faltam };
  };
  /** Troca ids em todas as referências, sem mexer em nomes e descrições. */
  const renomeia = (o: Solto, de: Map<string, string>): Solto =>
    JSON.parse(JSON.stringify(o), (k, v) => {
      if (typeof v !== "string" || ["name", "desc", "img", "x", "grupo"].includes(k)) return v;
      if (de.has(v)) return de.get(v);
      for (const [a, b] of de) v = v.replace(new RegExp("\\b(nv_|e:)" + a + "(?![a-z0-9_])", "g"), "$1" + b).replace(new RegExp("\\btb_" + a + "(?=__)", "g"), "tb_" + b);
      return v;
    });
  C.renomeia = renomeia;
  /** Cópia com ids novos por dentro, para as escolhas de uma não se misturarem com as da outra. */
  C.duplica = (e: Entidade): Entidade => {
    const de = new Map<string, string>([[e.id, C.novoId(e.name)]]);
    (function anda(x: Solto) {
      if (!x || typeof x !== "object") return;
      /* características e opções têm g; ações de característica têm um tipo conhecido */
      if (typeof x.id === "string" && (Array.isArray(x.g) || C.CONCEDE[x.t])) de.set(x.id, (Array.isArray(x.g) ? "f" : "g") + E.rid());
      for (const k in x) anda(x[k]);
    })(e.feats);
    return { ...renomeia(e, de), name: e.name + " (cópia)" };
  };
  /**
   * o.modo, para entidades diferentes com o mesmo id: "manter" a da campanha, "atualizar" pela do pacote ou "copiar" com id novo.
   * o.base: traz atributos e tipos de dano que faltam. o.sistema: traz ficha, regras de evolução e dados.
   */
  C.importa = (p: Solto, o: Solto = {}): { novas: number; mudadas: number } => {
    const camp = S.camp, d = C.compara(camp, p), id = "p" + E.rid();
    let ents: Entidade[] = [...d.novas];
    const lista0: Entidade[] = C.lista(camp).slice(), por = new Map<string, string>();
    if (o.modo === "copiar") {
      for (const e of d.outras) por.set(e.id, C.novoId(e.name));
      ents = renomeia([...d.novas, ...d.outras], por);
    }
    ents = ents.map((e) => ({ ...e, pac: id }));
    if (o.modo === "atualizar") for (const e of d.outras) {
      const i = lista0.findIndex((q) => q.id === e.id);
      lista0[i] = { ...e, ...(lista0[i].pac ? { pac: lista0[i].pac } : {}) };
    }
    const q: Solto = { conteudo: [...lista0, ...ents] };
    if (ents.length) q.contPacs = [...(camp.contPacs || []), { id, name: txt(p.name, 80) || "Pacote", desc: txt(p.desc, 500), autor: txt(p.autor, 60) }];
    for (const k of LIBS) {
      if (["attrs", "dtypes"].includes(k) && o.base === false) continue;
      if (d.faltam[k].length) q[k] = [...libDe(camp, k), ...d.faltam[k]];
    }
    const cats = p.cats.filter((c: Categoria) => !porId(C.cats(camp), c.id));
    if (cats.length) q.contCats = [...C.cats(camp), ...cats];
    if (o.sistema && p.cfg) {
      const cfg: Solto = {};
      for (const k in C.CFG) if (typeof p.cfg[k] === typeof C.CFG[k]) cfg[k] = p.cfg[k];
      q.contCfg = { ...C.cfg(camp), ...cfg };
      const novasF = p.sheets.filter((s: Solto) => !porId(camp.sheets, s.id));
      if (novasF.length) q.sheets = [...(camp.sheets || []), ...novasF];
      const st = { ...camp.settings };
      if (ident(p.ficha) && porId(q.sheets || camp.sheets, p.ficha)) st.sheet = p.ficha;
      for (const k of DADOS) if (+p.dados?.[k] > 0) st[k] = +p.dados[k];
      q.settings = st;
    }
    S.setCamp(q);
    return { novas: ents.length, mudadas: o.modo === "atualizar" ? d.outras.length : 0 };
  };

  /* ---------- exemplo pronto ---------- */
  /** Uma classe com subclasses, uma raça e talentos, montados com os atributos e tipos de dano da campanha. */
  C.exemplo = (camp: Solto): Solto => {
    const a = (...l: string[]) => l.map((i) => porId(camp.attrs, i)).find(Boolean)?.id || camp.attrs[0]?.id;
    const forca = a("for", "forca"), vigor = a("con", "vig", "vigor"), agil = a("des", "agi");
    const fis = (porId(camp.dtypes, "fisico") || camp.dtypes[0])?.id;
    const f = (id: string, n: number, name: string, desc: string, g: Solto[] = [], o: Solto = {}) => ({ id: "f_" + id, n, name, desc, g: g.map((x, i) => ({ id: "g_" + id + i, ...x })), ...o });
    const mod = (s: string, v: Solto, x: Solto = {}) => ({ t: "mod", mods: [{ s, op: "+", v, ...x }] });
    const tem = (ent: string) => ({ mode: "all", list: [{ t: "ent", k: ent }] });
    const reg = (on: string, blocks: Solto[], x: Solto = {}) => ({ t: "regra", triggers: [{ id: "r1", on, per: 1, once: "", blocks, ...x }] });
    const furioso = { mode: "all", list: [{ t: "eff", k: "furia_ex" }] };
    return C.lePacote(JSON.stringify({
      formato: FORMATO, v: 1, name: "Exemplo: bárbaro", desc: "Uma classe com duas subclasses, uma raça e talentos, para usar ou estudar.",
      libs: {
        vars: [{ id: "furias_ex", name: "Fúrias", color: "#ff8a75", scope: "some", min: 0, max: "2", start: 0, cheio: true, reset: "longo", desc: "Quantas vezes ainda pode entrar em fúria.", rules: [] }],
        effects: [{ id: "furia_ex", name: "Fúria", icon: "fogo", color: "#ff8a75", good: true, rounds: 10, desc: "Bate mais forte e sente menos.", mods: [{ s: "dmg", op: "+", v: 2 }, { s: "res:" + fis, op: "+", v: -50 }], triggers: [], flags: {} }],
      },
      ents: [
        {
          id: "ex_barbaro", cat: "classe", name: "Bárbaro", icon: "punho", desc: "Luta movido por uma fúria antiga.", niveis: 10, vida: { d: "1d12", f: vigor, p: "12+" + vigor },
          reqMulti: { mode: "all", list: [{ t: "attr", k: forca, op: ">=", v: 1 }] },
          cols: [{ id: "furias", name: "Fúrias", v: [2, "", 3, "", "", 4] }],
          feats: [
            f("furia", 1, "Fúria", "Entra em fúria: mais dano e resistência.", [{ t: "recurso", v: "furias_ex", max: "tb_ex_barbaro__furias" }, { t: "ent", ent: "ex_furia" }]),
            f("defesa", 1, "Defesa sem armadura", "O vigor protege a pele.", [mod("ca", vigor)], { unica: "Defesa sem armadura" }),
            f("descuidado", 2, "Ataque descuidado", "Ataca com vantagem, mas fica exposto.", [{ t: "ent", ent: "ex_descuidado" }]),
            f("caminho", 3, "Caminho primitivo", "Escolha a sua subclasse.", [{ t: "esc", tipo: "ent", cat: "subclasse", n: "1", obrig: true, name: "Caminho primitivo" }]),
            f("instinto", 3, "Instinto selvagem", "Reage antes de todos.", [mod("init", 2)]),
            f("atributo", 4, "Aumento de atributo", "Distribua 2 pontos ou pegue um talento.", [{
              t: "esc", tipo: "opcao", n: "1", obrig: true, name: "Aumento de atributo", opts: [
                { id: "o_pontos", name: "Dois pontos de atributo", desc: "", g: [{ id: "g_pts", t: "esc", tipo: "pontos", n: "2", obrig: true, name: "Pontos de atributo" }] },
                { id: "o_talento", name: "Um talento", desc: "", g: [{ id: "g_tal", t: "esc", tipo: "ent", cat: "talento", n: "1", obrig: true, name: "Talento" }] }]
            }]),
            f("extra", 5, "Ataque extra", "Ataca duas vezes na mesma ação.", [{ t: "melhora", alvo: "*ca", what: "repeat", v: "1" }], { unica: "Ataque extra" }),
            f("rapido", 5, "Passo ligeiro", "", [mod("move", 2)]),
            f("brutal", 9, "Crítico brutal", "", [mod("critDmg", 1)]),
          ],
        },
        { id: "ex_furia", cat: "habilidade", name: "Entrar em fúria", icon: "fogo", desc: "Gasta uma fúria.", grupo: "Bárbaro", feats: [], acao: E.newAction({ name: "Entrar em fúria", icon: "fogo", cost: { act: 0, vars: [{ v: "furias_ex", n: 1 }], hp: 0, coins: 0, cd: 0, uses: 0, reset: "longo" }, target: { mode: "self", who: "allies", range: 0 }, hit: { mode: "auto" }, steps: [E.newStep("effect", { eff: "furia_ex", rounds: 10, to: "self", when: "cast" })] }) },
        { id: "ex_descuidado", cat: "habilidade", name: "Golpe descuidado", icon: "espada", desc: "Um golpe com toda a força.", grupo: "Bárbaro", feats: [], acao: E.newAction({ name: "Golpe descuidado", hit: { mode: "ca", n: "", d: 0, bonus: forca, adv: 1, crit: "", mult: 2, attr: agil, dc: "13" }, steps: [E.newStep("damage", { f: "1d12+" + forca, dt: fis })] }) },
        { id: "ex_berserker", cat: "subclasse", pai: "ex_barbaro", name: "Caminho do furioso", icon: "caveira", desc: "A fúria sem freio.", feats: [f("frenesi", 3, "Frenesi", "Em fúria, causa ainda mais dano.", [mod("dmg", "nivelclasse", { conds: furioso })]), f("mente", 6, "Fúria irracional", "Ao começar um combate, recupera o fôlego.", [reg("combatStart", [E.newStep("heal", { f: "nivelclasse", to: "self", when: "cast" })])])] },
        { id: "ex_totem", cat: "subclasse", pai: "ex_barbaro", name: "Caminho do totem", icon: "totem", desc: "Um espírito animal guia a fúria.", feats: [f("espirito", 3, "Espírito totêmico", "Escolha o seu animal.", [{ t: "esc", tipo: "opcao", n: "1", obrig: true, troca: true, name: "Animal do totem", opts: [{ id: "o_urso", name: "Urso", desc: "Aguenta mais.", g: [{ id: "g_urso", ...mod("hpMax", "2*nivelclasse") }] }, { id: "o_aguia", name: "Águia", desc: "Corre mais.", g: [{ id: "g_aguia", ...mod("move", 2) }] }] }])] },
        { id: "ex_anao", cat: "raca", name: "Anão", icon: "muro", desc: "Povo resistente das montanhas.", feats: [f("robusto", 1, "Robusto", "", [mod("attr:" + vigor, 1)]), f("anciao", 5, "Sangue antigo", "A partir do nível 5, aguenta mais.", [mod("hpMax", 5)])] },
        { id: "ex_resistente", cat: "talento", name: "Duro na queda", icon: "escudo", desc: "Ganha vida pelo nível.", feats: [f("duro", 1, "Duro na queda", "", [mod("hpMax", "nivel*2")])] },
        { id: "ex_mestre", cat: "talento", name: "Mestre da fúria", icon: "brasa", desc: "Só para quem já entra em fúria.", req: tem("ex_furia"), feats: [f("mfuria", 1, "Mestre da fúria", "", [{ t: "melhora", alvo: "e:ex_descuidado", what: "dmg", v: "2" }])] },
      ],
      cats: C.CATS,
    }));
  };
}

/*
 * Conteúdo personalizado: janelas do mestre.
 *
 * C.janela()      biblioteca, regras do sistema, categorias e pacotes
 * C.editar(e)     editor de uma entidade: dados, progressão, requisitos, ação e prévia
 * C.FORMAS[tipo]  formulário de cada tipo de ação de característica (par de C.CONCEDE no motor)
 */
function vttEditor(root: Solto) {
  "use strict";
  const { E, S, C, D, h, btn, ic } = root;
  const { f, inp, sel, chk, area, fs, ff, nameBar, iconPick, opt, delb } = D.F;
  const porId = E.byId;
  const camp = () => S.camp;
  const U = () => root.U;
  const texto = (...k: Solto[]) => h("p", {}, ...k);

  /* ---------- peças de tela ---------- */
  C.face = (e: Solto, padrao = "totem") => {
    const u = S.imgUrl(e?.img);
    return u ? h("img", { class: "ctimg", src: u, alt: "" }) : ic(e?.icon || padrao);
  };
  /** Entidades agrupadas por categoria, para um campo de escolha. */
  const opcoesEnt = (filtro: (e: Entidade) => boolean = () => true) =>
    C.cats(camp()).map((c: Categoria) => [c.name, C.lista(camp()).filter((e: Entidade) => e.cat === c.id && filtro(e)).map((e: Entidade) => [e.id, e.name])])
      .filter((g: Solto) => g[1].length);
  const escolheEnt = (o: Solto, k: string, rf: () => void, filtro?: (e: Entidade) => boolean, nada = "Escolha") => {
    const s = sel(o, k, [["", nada]], rf, { t: "Conteúdo" });
    for (const [n, l] of opcoesEnt(filtro)) s.append(h("optgroup", { label: n }, ...l.map((q: Solto) => h("option", { value: q[0] }, q[1]))));
    s.value = o[k] || "";
    return s;
  };
  const marca = (l: string[], id: string, on: boolean) => (on ? [...l.filter((q) => q !== id), id] : l.filter((q) => q !== id));
  /** Caixas de marcar ligadas a uma lista de ids em o[k]. */
  const caixas = (o: Solto, k: string, itens: Solto[], rf?: () => void) =>
    h("div", { class: "row ctcx" }, ...itens.map((i) => h("label", { class: "ck" }, h("input", { type: "checkbox", checked: (o[k] || []).includes(i.id), onchange: (e: Solto) => { o[k] = marca(o[k] || [], i.id, e.target.checked); rf?.(); } }), i.name)));
  const requisitos = (o: Solto, k: string, rf: () => void) => D.conds(o, k, rf, { target: false, tipos: C.REQS, nome: "Requisito", novo: { t: "nivel", op: ">=", v: 1 } });

  const guarda = (e: Entidade) => {
    const l = C.lista(camp()).slice(), i = l.findIndex((q: Entidade) => q.id === e.id);
    if (i >= 0) l[i] = e; else l.push(e);
    S.setCamp({ conteudo: l });
  };
  const apaga = (e: Entidade, fim?: () => void) => {
    const n = C.quemUsa(S.world(), e.id).length;
    D.ask("Apagar “" + e.name + "”?", (n ? n + (n > 1 ? " personagens usam" : " personagem usa") + " este conteúdo e vão perder tudo que ele dá. " : "") + "Ctrl+Z traz de volta enquanto a mesa estiver aberta.", "Apagar",
      () => { S.setCamp({ conteudo: C.lista(camp()).filter((q: Entidade) => q.id !== e.id) }); fim?.(); });
  };
  const novaDe = (cat: string, o: Solto, then: (e: Entidade) => void) => C.editar(C.nova(cat, o), then);

  /* ---------- formulários das ações de característica ---------- */
  const alvos = (g: Solto, k: string, rf: () => void, gerais: boolean) => {
    const s = sel(g, k, [["", "Escolha"], ...(gerais ? [["*ca", "Todos os ataques"], ["*", "Todas as ações"]] : [])], rf, { t: "Ação" });
    const hab = C.lista(camp()).filter((e: Entidade) => (gerais ? e.acao : true));
    if (camp().actions.length) s.append(h("optgroup", { label: "Ações da biblioteca" }, ...camp().actions.map((a: Solto) => h("option", { value: "a:" + a.id }, a.name))));
    if (hab.length) s.append(h("optgroup", { label: "Conteúdos" }, ...hab.map((e: Entidade) => h("option", { value: "e:" + e.id }, e.name))));
    s.value = g[k] || "";
    return s;
  };
  const vazioTxt = (t: string) => h("small", {}, t);
  C.FORMAS = {
    mod: (g: Solto, rf: () => void) => [D.mods(g, "mods", rf), h("small", {}, "O valor aceita fórmulas. “nivelclasse” é o nível na classe que dá esta característica.")],
    ent: (g: Solto, rf: () => void) => h("div", { class: "rr" }, escolheEnt(g, "ent", rf), btn("Criar habilidade", () => novaDe("habilidade", {}, (e) => { g.ent = e.id; rf(); }), { c: "sm", i: "mais" })),
    prof: (g: Solto, rf: () => void) => {
      const l = C.lista(camp()).filter((e: Entidade) => e.cat === "proficiencia");
      return [l.length ? caixas(g, "ents", l) : vazioTxt("Nenhuma proficiência criada ainda."), h("div", {}, btn("Criar proficiência", () => novaDe("proficiencia", {}, (e) => { g.ents = [...(g.ents || []), e.id]; rf(); }), { c: "sm", i: "mais" }))];
    },
    acao: (g: Solto, rf: () => void) => camp().actions.length ? f("Ação", sel(g, "act", opt(camp().actions), rf)) : vazioTxt("A biblioteca de ações está vazia. Crie em Mestre, Habilidades."),
    tira: (g: Solto, rf: () => void) => f("O que sai", alvos(g, "alvo", rf, false), "Só vale enquanto esta característica estiver ativa."),
    melhora: (g: Solto, rf: () => void) => h("div", { class: "gf" }, f("Em", alvos(g, "alvo", rf, true)), f("O que muda", sel(g, "what", C.MELHORA, () => { g.v = g.what === "kind" ? "tp_bonus" : /^tp_/.test(g.v) ? "1" : g.v; rf(); })), g.what === "kind" ? f("Para", sel(g, "v", E.actKinds(camp()).map((k: Solto) => [k.id, k.name]), null, { req: 1 })) : ff("Quanto", g, "v", "Número negativo diminui.")),
    recurso: (g: Solto, rf: () => void) => [
      h("div", { class: "gf" }, f("Recurso", sel(g, "v", opt(camp().vars), rf)), ff("Limite", g, "max", "Fórmula ou coluna da tabela. Vazio usa o do recurso.", { ph: "ex.: nivelclasse+1" })),
      h("div", {}, btn("Criar recurso", () => D.variable({ name: "", color: "#ffcf87", scope: "some", min: 0, max: "3", start: 0, cheio: true, reset: "longo", desc: "", rules: [] }, (v: Solto) => { g.v = v.id; rf(); }), { c: "sm", i: "mais" })),
    ],
    resist: (g: Solto) => h("div", { class: "gf" }, f("Tipo de dano", sel(g, "dt", opt(camp().dtypes), null, { req: 1 })), f("Recebe quanto do dano (%)", inp(g, "v", { num: 1, min: 0 }), "50 é resistência, 0 é imunidade, 200 é fraqueza")),
    imune: (g: Solto) => camp().effects.length ? caixas(g, "effs", camp().effects) : vazioTxt("A campanha não tem condições."),
    efeito: (g: Solto, rf: () => void) => f("Condição", sel(g, "eff", opt(camp().effects), rf), "Vale o tempo todo, sem contar rodadas, e sai junto com a característica."),
    esc: (g: Solto, rf: () => void, x: Solto) => formEscolha(g, rf, x),
    libera: (g: Solto, rf: () => void, x: Solto) => {
      const l = escolhasDe(x.e).filter((q) => q.g.id !== g.id && q.g.tipo === "ent"), q = l.find((z) => z.g.id === g.esc);
      if (!l.length) return vazioTxt("Crie antes a escolha que vai receber as opções, neste conteúdo ou no principal.");
      return [f("Escolha", sel(g, "esc", l.map((z) => [z.g.id, z.nome]), rf)), q ? caixas(g, "ents", C.lista(camp()).filter((e: Entidade) => e.cat === q.g.cat)) : null];
    },
    regra: (g: Solto, rf: () => void) => [D.triggers(g, "triggers", rf), nameBar()],
  };
  /** Todas as escolhas de uma entidade e da principal dela. */
  const escolhasDe = (e: Entidade): { g: Concessao; nome: string }[] => {
    const o: { g: Concessao; nome: string }[] = [];
    for (const q of [e, e.pai ? C.ent(camp(), e.pai) : null]) for (const z of q?.feats || []) {
      const anda = (l: Concessao[]) => { for (const g of l) if (g.t === "esc") { o.push({ g, nome: C.escNome(camp(), g) + " (" + (z.name || q!.name) + ")" }); (g.opts || []).forEach((p: Solto) => anda(p.g || [])); } };
      anda(z.g);
    }
    return o;
  };
  const TIPOS_ESC = [["ent", "conteúdos (subclasse, talento, magia, proficiência...)"], ["opcao", "opções que eu escrever aqui"], ["pontos", "pontos para distribuir em atributos"], ["acao", "ações da biblioteca"]];
  const formEscolha = (g: Solto, rf: () => void, x: Solto) => {
    const lista = (itens: Solto[], nome: string) => {
      g.lista = g.lista || [];
      return h("details", { open: g.lista.length > 0 }, h("summary", { class: "lk" }, "Limitar a algumas opções" + (g.lista.length ? " (" + g.lista.length + ")" : "")), h("div", { class: "col", style: "padding-top:7px" },
        itens.length ? caixas(g, "lista", itens, rf) : vazioTxt("Nada em " + nome + " ainda."),
        h("small", {}, "Sem marcar nada, valem todas as opções, inclusive as que você criar depois."),
        ...g.lista.map((id: string) => porId(itens, id)).filter(Boolean).map((i: Solto) => {
          const n = g.reqs?.[i.id]?.list?.length;
          return h("div", { class: "row" }, h("span", {}, i.name), btn(n ? "Requisitos (" + n + ")" : "Pôr requisito", () => {
            const d = { r: E.clone(g.reqs?.[i.id]) || { mode: "all", list: [] } };
            D.open({ title: "Requisitos: " + i.name, w: 560, draft: d, saveText: "Pronto", save: (v: Solto) => { g.reqs = { ...g.reqs, [i.id]: v.r }; rf(); }, body: (v: Solto, r2: () => void) => [texto("Além dos requisitos que a própria opção já tem."), requisitos(v, "r", r2)] });
          }, { c: "sm" }));
        })));
    };
    const daCat = C.lista(camp()).filter((e: Entidade) => e.cat === g.cat);
    const grupos = [...new Set(daCat.map((e: Entidade) => e.grupo).filter(Boolean))] as string[];
    return [
      h("div", { class: "gf" }, f("Nome da escolha", inp(g, "name", { ph: C.escNome(camp(), { ...g, name: "" }) })), f("Escolher entre", sel(g, "tipo", TIPOS_ESC, rf)), ff(g.tipo === "pontos" ? "Pontos para distribuir" : "Quantas", g, "n")),
      g.tipo === "ent" && [
        h("div", { class: "gf" }, f("Categoria", sel(g, "cat", opt(C.cats(camp())), () => { g.lista = []; g.grupo = ""; rf(); })), grupos.length > 0 && f("Só do grupo", sel(g, "grupo", [["", "qualquer um"], ...grupos.map((q) => [q, q])]))),
        C.cat(camp(), g.cat).exigePai && h("small", {}, "Aparecem só as que pertencem a este conteúdo."), lista(daCat, C.cat(camp(), g.cat).name)],
      g.tipo === "acao" && lista(camp().actions, "ações"),
      g.tipo === "pontos" && [h("div", { class: "gf" }, f("Máximo em cada atributo", inp(g, "cada", { num: 1, min: 0, blank: 1 }), "vazio = sem limite"), f("Atributo não passa de", inp(g, "teto", { num: 1, blank: 1 }), "vazio = sem limite")), f("Só nestes atributos", caixas(g, "attrs", camp().attrs), "nenhum marcado = todos")],
      g.tipo === "opcao" && [...(g.opts = g.opts || []).map((o: Solto, i: number) => h("div", { class: "st" },
        h("div", { class: "rr" }, inp(o, "name", { t: "Nome da opção", ph: "Nome da opção" }), delb(g.opts, i, rf)), inp(o, "desc", { t: "Descrição da opção", ph: "Descrição" }), concessoes(o, "g", rf, x),
        h("details", { open: o.req?.list?.length > 0 }, h("summary", { class: "lk" }, "Pré-requisitos desta opção"), h("div", { style: "padding-top:7px" }, requisitos(o, "req", rf))))),
      h("div", {}, btn("Opção", () => { g.opts.push({ id: "o" + E.rid(), name: "", desc: "", g: [] }); rf(); }, { c: "sm", i: "mais" }))],
      h("div", { class: "row" }, chk(g, "obrig", "Obrigatória"), chk(g, "troca", "O jogador pode trocar depois")),
    ];
  };
  /** Lista de ações de uma característica (ou de uma opção de escolha). */
  const concessoes = (o: Solto, k: string, rf: () => void, x: Solto): Solto => {
    const l: Concessao[] = o[k] || (o[k] = []);
    const novo = h("select", { "aria-label": "Adicionar ação", onchange: (e: Solto) => { if (e.target.value) { l.push(C.novaConc(e.target.value)); rf(); } } }, h("option", { value: "" }, "Adicionar o que ela faz"), ...Object.entries(C.CONCEDE).map(([t, q]: Solto) => h("option", { value: t }, q.n)));
    return h("div", { class: "col" }, ...l.map((g, i) => h("div", { class: "st" },
      h("div", { class: "row nw" }, h("b", { style: "flex:1" }, C.CONCEDE[g.t]?.n || "?"), i > 0 && btn("", () => { l.splice(i - 1, 0, l.splice(i, 1)[0]); rf(); }, { c: "sm ic", i: "subir", t: "Subir" }), delb(l, i, rf)),
      C.FORMAS[g.t]?.(g, rf, x))), h("div", {}, novo));
  };
  C.concessoes = concessoes;

  /* ---------- editor de característica ---------- */
  const editaFeat = (e: Entidade, q: Caracteristica | null, nivel: number, salva: (f: Caracteristica) => void, tira?: () => void) => {
    const cat = C.cat(camp(), e.cat), classe = !!cat.niveis, pai = e.pai ? C.ent(camp(), e.pai) : null;
    const ant = [...e.feats, ...(pai?.feats || [])].filter((z: Caracteristica) => z.id !== q?.id);
    return D.open({
      float: true, title: q ? "Característica: " + (q.name || "sem nome") : "Nova característica", w: 780, draft: q ? E.clone(q) : C.novaFeat({ n: nivel }), delText: "Tirar", del: tira,
      check: (v: Caracteristica) => (!v.name.trim() ? "Dê um nome para a característica." : C.erroConc(camp(), v.g) || D.badFormula({ triggers: v.g.flatMap((g) => g.triggers || []) })),
      save: (v: Caracteristica) => salva({ ...v, name: v.name.trim(), n: E.clamp(Math.round(+v.n) || 1, 1, 200) }),
      body: (v: Solto, rf: () => void) => [
        h("div", { class: "g2" }, f("Nome", inp(v, "name", { ph: "ex.: Fúria" })), f(classe || cat.exigePai ? "Nível da classe" : "Nível do personagem", inp(v, "n", { num: 1, min: 1 }), "quando ela chega")),
        f("Descrição", area(v, "desc", { ph: "O que o jogador lê na ficha." })),
        fs("O que ela faz", concessoes(v, "g", rf, { e }), h("small", {}, "Pode juntar quantas quiser, ou nenhuma, se for só texto.")),
        h("details", { open: !!(v.req?.list?.length || v.troca?.length || v.unica || v.so) }, h("summary", { class: "lk" }, "Pré-requisitos, melhorias e multiclasse"), h("div", { class: "col", style: "padding-top:9px" },
          fs("Só funciona se", requisitos(v, "req", rf)),
          ant.length > 0 && fs("Substitui, por ser uma versão melhor", caixas(v, "troca", ant.map((z: Caracteristica) => ({ id: z.id, name: z.name + " (nível " + z.n + ")" })))),
          f("Não acumula com outras de mesmo nome-chave", inp(v, "unica", { ph: "ex.: Ataque extra" }), "Se duas classes dão características com a mesma chave, só uma conta."),
          classe && f("Em multiclasse", sel(v, "so", [["", "vale sempre"], ["primeira", "só se esta for a primeira classe"], ["outra", "só se já tinha outra classe"]])))),
      ],
    });
  };

  /* ---------- progressão ---------- */
  const chip = (e: Entidade, q: Caracteristica, rf: () => void) => h("button", { type: "button", class: "ctchip" + (q.g.length ? "" : " so"), title: C.featTxt(camp(), q) || "Só texto", onclick: () => abreFeat(e, q, q.n, rf) }, q.g.some((g) => g.t === "esc") && ic("mao"), q.name || "Sem nome");
  const abreFeat = (e: Entidade, q: Caracteristica | null, n: number, rf: () => void) => editaFeat(e, q, n, (v) => {
    const i = e.feats.findIndex((z) => z.id === v.id);
    if (i >= 0) e.feats[i] = v; else e.feats.push(v);
    rf();
  }, q ? () => { e.feats = e.feats.filter((z) => z.id !== q.id); rf(); } : undefined);
  const tabela = (e: Solto, rf: () => void) => {
    const cat = C.cat(camp(), e.cat), pai = e.pai ? C.ent(camp(), e.pai) : null, max = +(cat.niveis ? e.niveis : pai?.niveis) || 20, cols = e.cols || [];
    const fora = e.feats.filter((q: Caracteristica) => q.n > max);
    return [
      cat.niveis && h("div", { class: "gf" }, f("Quantidade de níveis", h("input", { type: "number", id: "ctniv", min: 1, max: 200, value: max, onchange: (x: Solto) => { e.niveis = E.clamp(Math.round(+x.target.value) || 1, 1, 200); rf(); } }))),
      cat.niveis && fs("Vida por nível", h("div", { class: "gf" }, ...[["d", "Dado de vida", "1d8"], ["f", "Mais, em todo nível", "con"], ["p", "No primeiro nível de todos", "8+con"]].map(([k, n, ph]) => ff(n, (e.vida = e.vida || { d: "", f: "", p: "" }), k, "", { ph }))),
        h("small", {}, "Tudo vazio: a classe não mexe na vida. Se rola o dado ou usa a média é escolha sua, em Regras do sistema.")),
      h("div", { class: "scroll" }, h("table", { class: "tb cttab" }, h("thead", {}, h("tr", {}, h("th", {}, "Nível"), h("th", {}, "Características"), ...cols.map((c: Solto, i: number) => h("th", {}, h("span", { class: "row nw", style: "gap:4px" }, inp(c, "name", { t: "Nome da coluna", len: 40 }), delb(cols, i, rf)))))),
        h("tbody", {}, ...Array.from({ length: max }, (_, i) => i + 1).map((n) => h("tr", {}, h("th", { scope: "row" }, n), h("td", {}, h("div", { class: "row" }, ...e.feats.filter((q: Caracteristica) => q.n === n).map((q: Caracteristica) => chip(e, q, rf)), btn("", () => abreFeat(e, null, n, rf), { c: "sm ic", i: "mais", t: "Nova característica no nível " + n }))),
          ...cols.map((c: Solto) => h("td", {}, h("input", { type: "number", step: "any", class: "n", "aria-label": c.name + " no nível " + n, value: c.v[n - 1] ?? "", placeholder: n > 1 ? String(C.coluna(e, c.id, n - 1) || "") : "", onchange: (x: Solto) => { while (c.v.length < n) c.v.push(""); c.v[n - 1] = x.target.value === "" ? "" : +x.target.value; rf(); } })))))))),
      fora.length > 0 && h("p", { class: "note" }, "Acima do último nível: ", ...fora.map((q: Caracteristica) => chip(e, q, rf))),
      h("div", { class: "row" }, btn("Coluna de números", () => { (e.cols = e.cols || []).push({ id: "n" + E.rid().slice(0, 4), name: "Nova coluna", v: [] }); rf(); }, { c: "sm", i: "mais" }), h("small", {}, "Para limites que crescem, como fúrias ou espaços de magia. Casa vazia repete a de cima. Use o nome da coluna nas fórmulas.")),
    ];
  };
  const listaFeats = (e: Solto, rf: () => void) => [
    h("div", {}, ...e.feats.map((q: Caracteristica, i: number) => h("div", { class: "lie" }, h("button", { type: "button", class: "li", onclick: () => abreFeat(e, q, q.n, rf) }, ic("estrela"), h("span", { class: "t" }, h("b", {}, q.name || "Sem nome"), h("small", {}, [q.n > 1 && "a partir do nível " + q.n, C.featTxt(camp(), q) || q.desc].filter(Boolean).join(". "))), ic("editar")), delb(e.feats, i, rf)))),
    !e.feats.length && h("p", { class: "note" }, "Sem características. Crie a primeira para dizer o que este conteúdo dá ou muda."),
    h("div", {}, btn("Nova característica", () => abreFeat(e, null, 1, rf), { c: "go", i: "mais" })),
  ];

  /* ---------- imagem pequena, guardada dentro da entidade ---------- */
  const imagem = (e: Solto, rf: () => void) => h("div", { class: "row" }, e.img && C.face(e), h("label", { class: "b sm" }, ic("subir"), e.img ? "Trocar imagem" : "Usar uma imagem", h("input", {
    type: "file", accept: "image/*", style: "display:none", onchange: async (x: Solto) => {
      const q = x.target.files[0];
      if (!q) return;
      try {
        const b = await createImageBitmap(q), k = Math.min(1, 160 / Math.max(b.width, b.height)), cv = document.createElement("canvas");
        cv.width = Math.max(1, Math.round(b.width * k));
        cv.height = Math.max(1, Math.round(b.height * k));
        cv.getContext("2d")!.drawImage(b, 0, 0, cv.width, cv.height);
        e.img = cv.toDataURL("image/webp", 0.8);
        rf();
      } catch { U().toast("Não consegui abrir a imagem."); }
    }
  })), e.img && btn("Usar o ícone", () => { e.img = null; rf(); }, { c: "sm" }));

  /* ---------- prévia ---------- */
  const previa = (e: Entidade, st: Solto) => (_: Solto, rf: () => void) => {
    const cat = C.cat(camp(), e.cat), pai = e.pai ? C.ent(camp(), e.pai) : null, comNivel = !!(cat.niveis || cat.exigePai), max = +(cat.niveis ? e.niveis : pai?.niveis) || 20;
    st.n = E.clamp(+st.n || 1, 1, comNivel ? max : 200);
    const base = S.chars[st.c] || E.newChar({ name: "Personagem de teste", kind: "pj" }), usado = C.normal(e);
    const lista = [...C.lista(camp()).filter((q: Entidade) => q.id !== e.id), usado];
    const w0 = { ...S.world(), camp: { ...camp(), conteudo: lista } };
    const ents = (S.chars[st.c]?.cont?.ents || []).filter((q: Instancia) => q.id !== e.id && q.id !== e.pai);
    if (cat.exigePai && pai) ents.push({ id: pai.id, n: st.n });
    ents.push({ id: e.id, n: comNivel ? st.n : 1 });
    const c = { ...E.clone(base), id: "previa", level: comNivel ? base.level : st.n, cont: { ...E.clone(base.cont || {}), ents, esc: { ...base.cont?.esc, ...st.esc } } };
    c.hp = 1e6;
    const w = { ...w0, chars: { ...w0.chars, previa: c } };
    c.hp = E.stat(w, c, "hpMax");
    return [
      h("div", { class: "g2" }, f(comNivel ? "Nível na classe" : "Nível do personagem", h("input", { type: "number", id: "ctpn", min: 1, max: comNivel ? max : 200, value: st.n, onchange: (x: Solto) => { st.n = +x.target.value; rf(); } })),
        f("Na ficha de", sel(st, "c", [["", "um personagem em branco"], ...Object.values(S.chars).filter((q: Solto) => !q.copia).map((q: Solto) => [q.id, q.name])], rf))),
      texto("É só uma prévia, com o que está no editor agora. Nada muda nas fichas."),
      C.painel(c, w, { previa: true, escolhe: (q: EscolhaAtiva) => C.escolher(w, c, q, (v: Solto) => { st.esc = { ...st.esc, [q.key]: v }; rf(); }, true) }),
      h("div", { class: "shv" }, U().sheetBody(c, { world: w, demo: true })),
    ];
  };

  /* ---------- editor de entidade ---------- */
  C.editar = (e0: Entidade, then?: (e: Entidade) => void) => {
    const novo = !C.ent(camp(), e0.id), d: Solto = E.clone(e0);
    if (!d.id) d.id = C.novoId(d.name || C.cat(camp(), d.cat).um);
    if (C.cat(camp(), d.cat).niveis && !d.niveis) d.niveis = 20;
    const st = { n: 1, c: "", esc: {} };
    const abas = (v: Solto): Solto[] => {
      const cat = C.cat(camp(), v.cat), prog = cat.niveis || cat.exigePai;
      return [
        ["Geral", (x: Solto, rf: () => void) => {
          const filhas = C.cats(camp()).filter((q: Categoria) => q.pai === x.cat);
          const grupos = [...new Set(C.lista(camp()).map((q: Entidade) => q.grupo).filter(Boolean))];
          return [
            h("div", { class: "g2" }, f("Nome", inp(x, "name")), f("Categoria", sel(x, "cat", opt(C.cats(camp())), () => { if (C.cat(camp(), x.cat).niveis && !x.niveis) x.niveis = 20; op.tabs = abas(x); rf(); }))),
            cat.pai && f(C.cat(camp(), cat.pai).um + " a que pertence", sel(x, "pai", [["", cat.exigePai ? "Escolha" : "nenhuma"], ...opt(C.lista(camp()).filter((q: Entidade) => q.cat === cat.pai))], rf),
              cat.exigePai ? "O personagem continua com tudo da principal, e soma o que estiver aqui." : "Quem receber esta também recebe as características da principal."),
            f("Descrição", area(x, "desc")),
            f("Grupo, para organizar", h("input", { id: "ctgr", value: x.grupo || "", list: "ctgrl", maxLength: 60, placeholder: "ex.: Magias de mago, 1º círculo", oninput: (z: Solto) => { x.grupo = z.target.value; } }), "Também serve para limitar escolhas a um grupo."),
            h("datalist", { id: "ctgrl" }, ...grupos.map((q) => h("option", { value: q }))),
            fs("Ícone", iconPick(x, "icon", rf), imagem(x, rf)),
            chk(x, "repete", "Pode ser escolhido mais de uma vez pelo mesmo personagem"),
            ...filhas.map((q: Categoria) => fs(q.name, novo ? h("small", {}, "Salve primeiro para criar as que pertencem a este conteúdo.") : [
              h("div", { class: "row" }, ...C.lista(camp()).filter((z: Entidade) => z.pai === x.id && z.cat === q.id).map((z: Entidade) => h("button", { type: "button", class: "ctchip", onclick: () => C.editar(z, rf) }, z.name))),
              h("div", {}, btn("Criar " + q.um.toLowerCase(), () => novaDe(q.id, { pai: x.id }, rf), { c: "sm", i: "mais" }))])),
          ];
        }],
        [prog ? "Progressão" : "Características", prog ? tabela : listaFeats],
        ["Pré-requisitos", (x: Solto, rf: () => void) => [fs("Para receber este conteúdo", requisitos(x, "req", rf)), cat.niveis && fs("Para entrar por multiclasse", requisitos(x, "reqMulti", rf), h("small", {}, "Quando eles são cobrados é escolha sua, em Regras do sistema.")), h("small", {}, "O mestre sempre pode passar por cima de um requisito, na ficha.")]],
        ...(cat.acao ? [["Ação", (x: Solto, rf: () => void) => [texto("Se for algo que se usa na mesa, como uma magia ou um golpe, monte a ação aqui. Ela aparece na barra de quem tiver este conteúdo, sem cópias nas fichas."),
        x.acao ? h("div", { class: "row" }, ic(x.acao.icon), h("span", {}, E.actionText(camp(), x.acao)), btn("Editar ação", () => D.action(x.acao, (a: Solto) => { x.acao = a; rf(); }), { c: "sm", i: "editar" }), btn("Tirar", () => { delete x.acao; rf(); }, { c: "sm no" }))
          : h("div", { class: "row" }, btn("Criar ação", () => D.action(E.newAction({ name: x.name || "Nova ação", icon: x.icon || "espada", magic: x.cat === "magia" }), (a: Solto) => { x.acao = a; rf(); }), { c: "go", i: "mais" }), camp().actions.length > 0 && btn("Copiar da biblioteca", () => D.pickFrom("Ações da biblioteca", () => camp().actions, (a: Solto) => { x.acao = E.clone(a); rf(); })))]]] : []),
        ["Prévia", (x: Solto, rf: () => void) => previa(x, st)(x, rf)],
      ];
    };
    C.abertos.push(d);
    const op: Solto = {
      float: true, title: (novo ? "Novo conteúdo: " : "") + (d.name || C.cat(camp(), d.cat).um), w: 900, draft: d, tabs: abas(d),
      check: (v: Entidade) => (C.cat(camp(), v.cat).exigePai && !v.pai ? "Escolha a que pertence." : C.erro(camp(), v)),
      save: (v: Entidade) => { const e = C.normal(v); if (!C.cat(camp(), e.cat).pai) delete e.pai; guarda(e); then?.(e); },
      onclose: () => { C.abertos = C.abertos.filter((q: Entidade) => q !== d); },
      del: null,
      foot: (q: Solto) => novo ? [] : [btn("Apagar", () => apaga(e0, () => q.close()), { c: "no", i: "lixo" }), btn("Duplicar", () => { const n = C.duplica(C.normal(d)); guarda(n); q.close(); C.editar(n); }, { c: "sm", i: "copiar" })],
    };
    return D.open(op);
  };

  /* ---------- biblioteca ---------- */
  /** Partes que a campanha já tinha: aparecem na mesma janela, com os editores de sempre. */
  const LIGADAS: Solto[] = [
    ["itens", "Itens", "items", (x: Solto) => !x.equip, "pocao"], ["equip", "Equipamentos", "items", (x: Solto) => !!x.equip, "escudo"],
    ["cond", "Condições", "effects", () => true, "veneno"], ["rec", "Recursos", "vars", () => true, "moeda"],
    ["acoes", "Ações prontas", "actions", () => true, "espada"], ["vant", "Vantagens", "traits", () => true, "estrela"],
  ];
  const vista: Solto = { cat: "classe", q: "", grupo: "", pac: "" };
  const resumoEnt = (e: Entidade) => {
    const c = camp(), cat = C.cat(c, e.cat), n = e.feats.length;
    return [e.pai && C.nome(c, e.pai), cat.niveis && (e.niveis || 20) + " níveis", n && n + (n > 1 ? " características" : " característica"), e.acao && "tem ação", e.grupo, e.req?.list?.length && "exige " + C.reqTxt(c, e.req), e.pac && porId(c.contPacs, e.pac)?.off && "pacote desligado"].filter(Boolean).join(", ") || e.desc;
  };
  const linha = (e: Entidade) => h("div", { class: "lie" }, h("button", { type: "button", class: "li", onclick: () => C.editar(e) }, C.face(e, C.cat(camp(), e.cat).icon), h("span", { class: "t" }, h("b", {}, e.name), h("small", {}, resumoEnt(e)))),
    btn("", () => { const n = C.duplica(e); guarda(n); C.editar(n); }, { c: "sm ic", i: "copiar", t: "Duplicar " + e.name }), btn("", () => apaga(e), { c: "sm ic", i: "lixo", t: "Apagar " + e.name }));
  const linhaLib = (key: string, x: Solto, icone: string) => {
    const L = D.LISTS[key], poe = (l: Solto[]) => S.setCamp({ [key]: l });
    return h("div", { class: "lie" }, h("button", { type: "button", class: "li", onclick: () => L[1](x) }, ic(x.icon || icone), h("span", { class: "t" }, h("b", {}, x.name), h("small", {}, L[3](x)))),
      btn("", () => { const n = E.clone(x); n.id = E.slug(x.name).slice(0, 14) + "_" + E.rid().slice(0, 4); n.name += " (cópia)"; poe([...camp()[key], n]); }, { c: "sm ic", i: "copiar", t: "Duplicar " + x.name }),
      btn("", () => D.ask("Apagar “" + x.name + "”?", "Quem usa perde. Ctrl+Z traz de volta enquanto a mesa estiver aberta.", "Apagar", () => poe(camp()[key].filter((q: Solto) => q.id !== x.id))), { c: "sm ic", i: "lixo", t: "Apagar " + x.name }));
  };
  const biblioteca = (_: Solto, rf: () => void) => {
    const c = camp(), cats: Categoria[] = C.cats(c), todos: Entidade[] = C.lista(c), lig = LIGADAS.find((q) => q[0] === vista.cat);
    if (!lig && !porId(cats, vista.cat)) vista.cat = cats[0].id;
    const nav = (id: string, n: string, k: number) => h("button", { type: "button", "aria-pressed": String(!vista.q && vista.cat === id), onclick: () => { vista.cat = id; vista.q = ""; vista.grupo = ""; rf(); } }, h("span", {}, n), h("small", {}, k));
    const cat: Categoria = C.cat(c, vista.cat), bate = (x: Solto) => E.slug([x.name, x.desc, x.grupo].join(" ")).includes(E.slug(vista.q));
    const caixa = h("div", { class: "col ctlst" });
    const desenha = () => {
      const q = !!vista.q.trim();
      let l: Solto[];
      if (q) l = [...todos.filter(bate).sort(ordem).map(linha), ...LIGADAS.flatMap((g) => c[g[2]].filter((x: Solto) => g[3](x) && bate(x)).map((x: Solto) => linhaLib(g[2], x, g[4])))];
      else if (lig) l = c[lig[2]].filter(lig[3]).map((x: Solto) => linhaLib(lig[2], x, lig[4]));
      else {
        const meus = todos.filter((e) => e.cat === cat.id && (!vista.pac || (e.pac || "-") === vista.pac)).sort(ordem);
        const gs = [...new Set(meus.map((e) => (cat.pai && e.pai ? C.nome(c, e.pai) : e.grupo) || ""))].sort();
        l = gs.flatMap((g) => [gs.length > 1 && h("h3", { class: "ctg" }, g || "Sem grupo"), ...meus.filter((e) => ((cat.pai && e.pai ? C.nome(c, e.pai) : e.grupo) || "") === g).map(linha)]).filter(Boolean);
      }
      caixa.replaceChildren(...(l.length ? [h("div", {}, ...l)] : [h("p", { class: "note" }, q ? "Nada encontrado." : "Nada aqui ainda.")]));
    };
    desenha();
    const pacs = (c.contPacs || []).filter((p: Solto) => todos.some((e) => e.pac === p.id));
    return h("div", { class: "ctbib" },
      h("nav", { class: "ctnav", "aria-label": "Categorias" }, ...cats.map((q) => nav(q.id, q.name, todos.filter((e) => e.cat === q.id).length)), h("b", {}, "Já na campanha"), ...LIGADAS.map((g) => nav(g[0], g[1], c[g[2]].filter(g[3]).length))),
      h("div", { class: "col" },
        h("div", { class: "row nw" }, h("input", { type: "search", id: "ctq", placeholder: "Procurar em tudo", "aria-label": "Procurar conteúdo", value: vista.q, oninput: (e: Solto) => { vista.q = e.target.value; desenha(); } }),
          btn("Criar" + (lig ? "" : " " + cat.um.toLowerCase()), () => lig ? D.LISTS[lig[2]][1](null) : novaDe(cat.id, {}, () => { }), { c: "go", i: "mais" })),
        pacs.length > 0 && !lig && sel(vista, "pac", [["", "Todos os pacotes"], ["-", "Criados aqui"], ...opt(pacs)], rf, { t: "Pacote" }),
        !todos.length && h("div", { class: "note col" }, h("span", {}, "Comece pela classe: crie uma, monte a tabela de níveis e coloque na ficha de alguém. Ou carregue o exemplo e mude o que quiser."), h("div", {}, btn("Carregar o exemplo do bárbaro", () => { C.importa(C.exemplo(camp())); U().toast("Exemplo carregado."); }, { c: "sm", i: "baixar" }))),
        caixa));
  };
  const ordem = (a: Solto, b: Solto) => a.name.localeCompare(b.name);

  /* ---------- regras do sistema ---------- */
  const regras = (_: Solto, rf: () => void) => {
    const v = E.clone(C.cfg(camp()));
    const grava = () => { S.setCamp({ contCfg: E.clone(v) }); rf(); };
    const ch = (k: string, n: string, dica?: string) => h("div", {}, h("label", { class: "ck" }, h("input", { type: "checkbox", id: "cf" + k, checked: !!v[k], onchange: (e: Solto) => { v[k] = e.target.checked; grava(); } }), n), dica && h("small", { class: "ctd" }, dica));
    const nu = (k: string, n: string, dica: string) => f(n, h("input", { type: "number", id: "cf" + k, min: 0, value: v[k], onchange: (e: Solto) => { v[k] = Math.max(0, Math.round(+e.target.value) || 0); grava(); } }), dica);
    const se = (k: string, n: string, o: string[][], dica?: string) => f(n, sel(v, k, o, grava), dica);
    return [
      texto("Você decide como o seu sistema funciona. Tudo aqui vale na hora e pode ser mudado depois."),
      fs("Multiclasse", ch("multi", "Um personagem pode ter mais de uma classe"),
        v.multi && [h("div", { class: "gf" }, nu("multiMax", "Máximo de classes", "0 = sem limite"), se("multiReq", "Requisitos de multiclasse", [["nova", "a partir da segunda classe"], ["sempre", "também na primeira"], ["nunca", "não cobrar"]])),
        v.multiReq !== "nunca" && ch("multiAtual", "Também precisa cumprir os requisitos das classes que já tem")]),
      fs("Níveis e vida", h("div", { class: "gf" }, nu("nivelMax", "Nível máximo do personagem", "0 = sem limite"),
        se("vida", "A vida das classes", [["troca", "fica no lugar da vida da ficha"], ["soma", "soma com a vida da ficha"]]), se("hpMode", "Dado de vida ao subir", [["media", "usa a média"], ["rola", "rola o dado"], ["max", "usa o maior valor"]])),
        ch("nivelAuto", "O nível do personagem é a soma dos níveis de classe"), ch("trava", "Só sobe de nível depois de fazer as escolhas obrigatórias")),
      fs("Pré-requisitos", se("reqPerde", "Se uma opção escolhida deixar de cumprir o requisito", [["mantem", "o personagem continua com ela"], ["suspende", "ela para de funcionar até cumprir de novo"]], "Requisitos escritos dentro de uma característica sempre são conferidos.")),
      fs("Os jogadores podem", ch("jogEscolhe", "Fazer as escolhas pendentes"), ch("jogSobe", "Subir de nível sozinhos"), ch("jogPoe", "Pôr classe, raça e outros conteúdos na própria ficha")),
    ];
  };

  /* ---------- categorias ---------- */
  const categorias = (_: Solto, rf: () => void) => {
    const l: Categoria[] = C.cats(camp()), poe = (n: Categoria[]) => { S.setCamp({ contCats: n }); rf(); };
    const edita = (c: Categoria | null) => D.open({
      float: true, title: c ? "Categoria: " + c.name : "Nova categoria", w: 620, draft: c ? E.clone(c) : { id: "", name: "", um: "", icon: "totem" },
      check: (v: Solto) => (!v.name.trim() || !v.um.trim() ? "Preencha os dois nomes." : v.exigePai && !v.pai ? "Escolha a categoria principal." : ""),
      save: (v: Solto) => { const n = C.normalCat({ ...v, id: v.id || "k" + E.rid() }), k = l.findIndex((q) => q.id === n.id), z = l.slice(); if (k >= 0) z[k] = n; else z.push(n); poe(z); },
      del: c && l.length > 1 ? () => poe(l.filter((q) => q.id !== c.id)) : null,
      body: (v: Solto, r2: () => void) => [
        h("div", { class: "g2" }, f("Nome da lista", inp(v, "name", { len: 40, ph: "Linhagens" })), f("Nome de um só", inp(v, "um", { len: 40, ph: "Linhagem" }))), fs("Ícone", iconPick(v, "icon", r2)),
        h("div", { class: "col" }, chk(v, "niveis", "Tem níveis próprios, como uma classe"), chk(v, "uma", "Cada personagem só pode ter uma"), chk(v, "acao", "Pode ter uma ação para usar na mesa")),
        f("Pertence a outra categoria", sel(v, "pai", [["", "não"], ...opt(l.filter((q) => q.id !== v.id))], r2)),
        v.pai && chk(v, "exigePai", "Só entra em quem já tem a principal, e usa o nível dela (como subclasse)"),
        c && C.lista(camp()).some((e: Entidade) => e.cat === c.id) && h("small", {}, "Há conteúdos nesta categoria. Se ela for apagada, eles continuam funcionando, mas só aparecem na busca."),
      ],
    });
    return [texto("As partes do seu sistema. Mude os nomes, tire o que não usa e crie outras: linhagens, clãs, patentes, naves."),
    h("div", {}, ...l.map((c, i) => h("div", { class: "lie" }, h("button", { type: "button", class: "li", onclick: () => edita(c) }, ic(c.icon), h("span", { class: "t" }, h("b", {}, c.name), h("small", {}, [c.niveis && "tem níveis", c.pai && "pertence a " + C.cat(camp(), c.pai).name.toLowerCase(), c.uma && "só uma por personagem", c.acao && "pode ter ação"].filter(Boolean).join(", "))), ic("editar")), i > 0 && btn("", () => { const n = l.slice(); n.splice(i - 1, 0, n.splice(i, 1)[0]); poe(n); }, { c: "sm ic", i: "subir", t: "Subir " + c.name })))),
    h("div", {}, btn("Criar categoria", () => edita(null), { c: "go", i: "mais" }))];
  };

  /* ---------- pacotes ---------- */
  const exportar = (ids: string[] | null, nome: string, desc = "") => {
    const todos: Entidade[] = C.lista(camp()), d: Solto = { name: nome, desc, autor: "", sel: ids || todos.map((e) => e.id), sistema: !ids };
    D.open({
      float: true, title: "Exportar conteúdo", w: 640, draft: d, saveText: "Baixar pacote", check: (v: Solto) => (!v.name.trim() ? "Dê um nome ao pacote." : !v.sel.length && !v.sistema ? "Marque ao menos um conteúdo." : ""),
      save: (v: Solto) => { C.baixa(v.name, C.junta(camp(), v.sel, v)).then(() => U().toast("Pacote salvo."), () => U().toast("O arquivo não foi salvo.")); },
      body: (v: Solto, rf: () => void) => [h("div", { class: "g2" }, f("Nome do pacote", inp(v, "name", { len: 80 })), f("Autor", inp(v, "autor", { len: 60, ph: "opcional" }))), f("Descrição", inp(v, "desc")),
      chk(v, "sistema", "Levar o sistema completo: atributos, tipos de dano, recursos, condições, modelos de ficha, categorias e regras"),
      h("div", { class: "row" }, btn("Marcar tudo", () => { v.sel = todos.map((e) => e.id); rf(); }, { c: "sm" }), btn("Desmarcar", () => { v.sel = []; rf(); }, { c: "sm" })),
      ...C.cats(camp()).map((c: Categoria) => { const l = todos.filter((e) => e.cat === c.id); return l.length > 0 && fs(c.name, caixas(v, "sel", l)); }),
      h("small", {}, "O que os conteúdos marcados usam (magias, condições, recursos) vai junto, mesmo sem marcar.")]
    });
  };
  const importar = (p: Solto) => {
    const d = C.compara(camp(), p), base = [...d.faltam.attrs, ...d.faltam.dtypes].map((x: Solto) => x.name);
    const libs = C.LIBS.filter((k: string) => !["attrs", "dtypes"].includes(k)).reduce((t: number, k: string) => t + d.faltam[k].length, 0);
    D.open({
      float: true, title: "Importar: " + (p.name || "pacote"), w: 600, draft: { modo: "manter", base: true, sistema: !!p.cfg && !Object.keys(S.chars || {}).length }, saveText: "Importar",
      save: (v: Solto) => { const r = C.importa(p, v); U().toast(r.novas + (r.novas === 1 ? " conteúdo novo" : " conteúdos novos") + (r.mudadas ? " e " + r.mudadas + " atualizados" : "") + "."); },
      body: (v: Solto) => [p.desc && texto(p.desc), p.autor && h("small", {}, "Por " + p.autor),
      h("ul", { class: "ctul" }, h("li", {}, d.novas.length + (d.novas.length === 1 ? " conteúdo novo" : " conteúdos novos") + (d.novas.length ? ": " + d.novas.slice(0, 12).map((e: Entidade) => e.name).join(", ") + (d.novas.length > 12 ? "..." : "") : "")), d.iguais.length > 0 && h("li", {}, d.iguais.length + " já estão na campanha, iguais"), libs > 0 && h("li", {}, libs + (libs > 1 ? " ações, condições, recursos ou itens que faltam" : " ação, condição, recurso ou item que falta"))),
      d.outras.length > 0 && f("Já existem aqui, mas diferentes: " + d.outras.map((e: Entidade) => e.name).join(", "), sel(v, "modo", [["manter", "deixar os daqui"], ["atualizar", "trocar pelos do pacote (as fichas acompanham)"], ["copiar", "trazer como cópias separadas"]])),
      base.length > 0 && chk(v, "base", "Criar os atributos e tipos de dano que faltam: " + base.join(", ")),
      p.cfg && chk(v, "sistema", "Usar também as regras, os dados e a ficha deste sistema, no lugar dos desta campanha")]
    });
  };
  C.importarDlg = importar;
  const pacotes = (_: Solto, rf: () => void) => {
    const c = camp(), l = c.contPacs || [], todos: Entidade[] = C.lista(c), poe = (n: Solto[]) => { S.setCamp({ contPacs: n }); rf(); };
    const edita = (p: Solto) => D.open({
      float: true, title: p ? "Pacote: " + p.name : "Novo pacote", w: 620, draft: { name: "", desc: "", ...p, sel: todos.filter((e) => p && e.pac === p.id).map((e) => e.id) }, check: (v: Solto) => (v.name.trim() ? "" : "Dê um nome ao pacote."),
      save: (v: Solto) => { const { sel: s, ...q } = v; q.id = q.id || "p" + E.rid(); S.setCamp({ contPacs: p ? l.map((z: Solto) => (z.id === q.id ? q : z)) : [...l, q], conteudo: todos.map((e) => (s.includes(e.id) ? { ...e, pac: q.id } : e.pac === q.id ? { ...e, pac: undefined } : e)) }); rf(); },
      body: (v: Solto) => [f("Nome", inp(v, "name", { len: 80, ph: "Fantasia clássica" })), f("Descrição", inp(v, "desc")), ...C.cats(c).map((k: Categoria) => { const z = todos.filter((e) => e.cat === k.id); return z.length > 0 && fs(k.name, caixas(v, "sel", z)); })]
    });
    return [
      texto("Um pacote junta conteúdos de um sistema ou tema. Desligado, ele some das opções, mas quem já usa continua usando."),
      h("div", { class: "row" }, h("label", { class: "b go" }, ic("subir"), "Importar pacote", h("input", { type: "file", id: "ctimp", accept: ".json,application/json", style: "display:none", onchange: async (e: Solto) => { const q = e.target.files[0]; e.target.value = ""; if (q) try { importar(C.lePacote(await q.text())); } catch (x: Solto) { U().toast(x?.message || "Não consegui ler o arquivo."); } } })),
        btn("Exportar tudo", () => exportar(null, camp().name || "Meu sistema"), { i: "baixar" }), btn("Escolher o que exportar", () => exportar([], "Meu pacote")), btn("Novo pacote", () => edita(null), { i: "mais" })),
      h("div", {}, ...l.map((p: Solto) => {
        const n = todos.filter((e) => e.pac === p.id); return h("div", { class: "lie" }, h("button", { type: "button", class: "li", onclick: () => edita(p) }, ic("mochila"), h("span", { class: "t" }, h("b", {}, p.name), h("small", {}, [n.length + (n.length === 1 ? " conteúdo" : " conteúdos"), p.autor && "por " + p.autor, p.desc].filter(Boolean).join(", ")))),
          h("label", { class: "ck" }, h("input", { type: "checkbox", checked: !p.off, onchange: (e: Solto) => poe(l.map((z: Solto) => (z.id === p.id ? { ...z, off: !e.target.checked } : z))) }), "Ligado"),
          btn("", () => exportar(n.map((e) => e.id), p.name, p.desc), { c: "sm ic", i: "baixar", t: "Exportar " + p.name }),
          btn("", () => D.ask("Apagar “" + p.name + "”?", "Apaga o pacote e os " + n.length + " conteúdos dele. Ctrl+Z traz de volta enquanto a mesa estiver aberta.", "Apagar", () => S.setCamp({ contPacs: l.filter((z: Solto) => z.id !== p.id), conteudo: todos.filter((e) => e.pac !== p.id) })), { c: "sm ic", i: "lixo", t: "Apagar " + p.name }));
      })),
      !l.length && h("p", { class: "note" }, "Nenhum pacote ainda."),
      !todos.some((e) => e.id === "ex_barbaro") && h("div", {}, btn("Carregar o exemplo do bárbaro", () => { C.importa(C.exemplo(camp())); U().toast("Exemplo carregado."); }, { c: "sm", i: "baixar" })),
    ];
  };

  C.janela = (aba = 0) => {
    const m = D.open({ float: true, key: "conteudo", title: "Conteúdo do sistema", w: 940, tab: aba, draft: null, tabs: [["Biblioteca", biblioteca], ["Regras do sistema", regras], ["Categorias", categorias], ["Pacotes", pacotes]] });
    m.live = true;
    return m;
  };
  C.resumo = (c: Solto) => { const n = C.lista(c).length; return n ? n + (n > 1 ? " conteúdos" : " conteúdo") + ": classes, raças, magias e regras" : "Crie classes, raças, habilidades e magias"; };

  /* ---------- itens ---------- */
  D.itemConteudo = (v: Solto, rf: () => void) => fs("Conteúdo e requisitos", C.lista(camp()).length > 0 && [h("small", {}, "Enquanto está em uso, também dá:"), ...(v.ents || []).map((id: string, i: number) => h("div", { class: "row" }, h("span", { style: "flex:1" }, C.nome(camp(), id)), delb(v.ents, i, rf))), escolheEnt({ x: "" }, "x", () => { }, undefined, "Adicionar um conteúdo")].map((q: Solto) => { if (q?.tagName === "SELECT") q.addEventListener("change", () => { if (q.value) { v.ents = [...new Set([...(v.ents || []), q.value])]; rf(); } }); return q; }),
    v.equip ? requisitos(v, "req", rf) : h("small", {}, "Itens de equipar também podem ter pré-requisitos."));
}

/*
 * Conteúdo personalizado: na ficha do personagem.
 *
 * C.secao()     parte "Classes, raça e características" da ficha
 * C.gerencia()  janela para pôr, trocar, subir, descer e tirar
 * C.escolher()  janela de uma escolha pendente
 * C.painel()    resumo do que o conteúdo dá (também usado na prévia do editor)
 */
function vttFicha(root: Solto) {
  "use strict";
  const { E, S, C, D, h, btn, ic } = root;
  const { sel, chk, fs } = D.F;
  const porId = E.byId;
  const U = () => root.U;
  const mestre = () => U().gm && !U().view;
  const mundo = () => S.world();
  /** O mestre pode tudo; o jogador, na própria ficha, o que a mesa liberar. */
  const pode = (c: Solto, k: "jogPoe" | "jogSobe" | "jogEscolhe") => !S.readonly && (mestre() || (U().can(c) && C.cfg(S.camp)[k]));
  const roda = (fn: (w: Solto) => Solto) => U().run(fn);

  /* ---------- escolher ---------- */
  /** aplica: na prévia, recebe a escolha em vez de gravar. */
  C.escolher = (w0: Solto, c0: Solto, q0: EscolhaAtiva, aplica?: (v: Solto) => void, livre = false) => {
    const { g, n } = q0, pontos = g.tipo === "pontos", nome = C.escNome(w0.camp, g);
    const st: Solto = { v: pontos ? { ...q0.val } : [...q0.val], q: "", forca: false }, original = E.clone(q0.val);
    const trava = !g.troca && !mestre() && !livre;
    D.open({
      title: nome + (n > 1 && !pontos ? " (" + n + ")" : ""), w: 580, draft: null,
      body: (_: Solto, rf: () => void) => {
        const w = aplica ? w0 : mundo(), c = aplica ? c0 : S.chars[c0.id] || c0;
        const intro = h("p", {}, (q0.f.name && q0.f.name !== nome ? q0.f.name + ", " : "") + q0.p.e.name + ". " + (pontos ? "Distribua " + n + (n === 1 ? " ponto." : " pontos.") : "Escolha " + (n === 1 ? "uma opção." : "até " + n + " opções.")) + (trava ? " Depois de confirmar, só o mestre troca." : ""));
        if (pontos) {
          const usados = Object.values(st.v).reduce((t: number, x: Solto) => t + (+x || 0), 0) as number;
          return [intro, h("p", { "aria-live": "polite" }, h("b", {}, n - usados), n - usados === 1 ? " ponto restante" : " pontos restantes"),
            h("div", {}, ...w.camp.attrs.filter((a: Solto) => !g.attrs?.length || g.attrs.includes(a.id)).map((a: Solto) => {
              const x = +st.v[a.id] || 0, total = E.stat(w, c, "attr:" + a.id) - (+original[a.id] || 0) + x;
              const vai = (d: number) => { st.v = { ...st.v, [a.id]: x + d }; rf(); };
              const cheio = usados >= n || (+g.cada > 0 && x >= +g.cada) || (g.teto !== "" && g.teto != null && total >= +g.teto);
              return h("div", { class: "li" }, h("span", { class: "t" }, h("b", {}, a.name), h("small", {}, "fica em " + total)), btn("", () => vai(-1), { c: "sm ic", i: "menos", t: "Tirar 1 de " + a.name, off: x <= (trava ? +original[a.id] || 0 : 0) }), h("b", { class: "ctn" }, x ? "+" + x : "0"), btn("", () => vai(1), { c: "sm ic", i: "mais", t: "Pôr 1 em " + a.name, off: cheio }));
            }))];
        }
        const ops = C.opcoes(w, c, q0), caixa = h("div", {});
        const desenha = () => {
          const l = ops.filter((o: Solto) => E.slug(o.name + " " + o.desc).includes(st.q ? E.slug(st.q) : ""));
          caixa.replaceChildren(...l.map((o: Solto) => {
            const on = st.v.includes(o.id), nao = !on && (o.tem || (o.faltas.length > 0 && !st.forca)) || (on && trava && original.includes(o.id));
            return h("button", {
              type: "button", class: "li ctop", "aria-pressed": String(on), disabled: nao, onclick: () => {
                if (on) st.v = st.v.filter((i: string) => i !== o.id);
                else { if (st.v.length >= n) { const sai = [...st.v].reverse().find((i: string) => !trava || !original.includes(i)); if (!sai) return; st.v = st.v.filter((i: string) => i !== sai); } st.v = [...st.v, o.id]; }
                rf();
              }
            }, C.face(o, "estrela"), h("span", { class: "t" }, h("b", {}, o.name), h("small", {}, [o.desc, o.txt].filter(Boolean).join(" ")), (o.tem || o.faltas.length > 0) && h("small", { class: "ctfalta" }, o.tem ? "Já tem." : "Exige " + o.faltas.join(", "))), on && ic("ok"));
          }));
          if (!l.length) caixa.append(h("p", { class: "note" }, ops.length ? "Nada encontrado." : "Ainda não há opções. O mestre cria em Conteúdo do sistema."));
        };
        desenha();
        return [intro, ops.length > 8 && h("input", { type: "search", id: "ctescq", placeholder: "Procurar", "aria-label": "Procurar opção", value: st.q, oninput: (e: Solto) => { st.q = e.target.value; desenha(); } }), caixa,
          mestre() && !livre && ops.some((o: Solto) => o.faltas.length) && chk(st, "forca", "Ignorar os requisitos (mestre)", rf)];
      },
      foot: (m: Solto) => [h("span", { class: "sp" }), btn("Voltar", () => m.close()), btn("Confirmar", () => {
        m.close();
        const v = pontos ? Object.fromEntries(Object.entries(st.v).filter(([, x]) => +(x as number) > 0)) : st.v;
        if (aplica) aplica(v); else roda((w) => E.contEscolhe(w, c0.id, q0.key, v, { forca: st.forca || (mestre() && !C.checaEscolha(w, w.chars[c0.id], q0, v).length) }));
      }, { c: "go", i: "ok" })],
    });
  };

  /* ---------- resumo ---------- */
  const escTxt = (camp: Solto, q: EscolhaAtiva): string =>
    q.g.tipo === "pontos" ? Object.entries(q.val).map(([a, v]) => (porId(camp.attrs, a)?.name || a) + " +" + v).join(", ")
      : q.val.map((i: string) => (q.g.tipo === "opcao" ? porId(q.g.opts, i) : q.g.tipo === "acao" ? porId(camp.actions, i) : C.ent(camp, i))?.name).filter(Boolean).join(", ");
  const linhaEsc = (w: Solto, c: Solto, q: EscolhaAtiva, abre: ((q: EscolhaAtiva) => void) | null) => {
    const obriga = q.falta > 0 && q.g.obrig !== false;
    return h("div", { class: "li" + (obriga ? " ctpend" : "") }, ic(q.falta ? "mao" : "ok"), h("span", { class: "t" }, h("b", {}, C.escNome(w.camp, q.g)), h("small", {}, (escTxt(w.camp, q) || q.p.e.name) + (q.falta ? (escTxt(w.camp, q) ? ". Falta " : ". Escolha ") + q.falta + (obriga ? "" : ", se quiser") : ""))),
      abre && (q.falta > 0 || q.g.troca || mestre()) && btn(q.falta ? "Escolher" : "Trocar", () => abre(q), { c: "sm" + (obriga ? " go" : ""), t: (q.falta ? "Escolher " : "Trocar ") + C.escNome(w.camp, q.g) }));
  };
  const linhaFeat = (w: Solto, f: { f: Caracteristica; p: Posse }) => h("div", { class: "li" }, h("span", { class: "t" }, h("b", {}, f.f.name || f.p.e.name), h("small", {}, f.f.desc || C.featTxt(w.camp, f.f))), h("small", {}, C.cat(w.camp, f.p.e.cat).niveis || C.cat(w.camp, f.p.e.cat).exigePai ? "nível " + f.f.n : ""));
  const blocoPosse = (w: Solto, r: Resultado, p: Posse, aberto: boolean) => {
    const fs0 = r.feats.filter((f) => f.p === p), cat = C.cat(w.camp, p.e.cat), bl = r.bloq.filter((f) => f.p === p);
    return h("details", { open: aberto, class: "ctpos" }, h("summary", {}, C.face(p.e, cat.icon), h("b", {}, p.e.name + (cat.niveis ? " " + p.n : "")), h("small", {}, [cat.um, p.via && "por " + p.via].filter(Boolean).join(", "))),
      p.e.desc && h("p", {}, p.e.desc), h("div", {}, ...fs0.map((f) => linhaFeat(w, f)), ...bl.map((f) => h("div", { class: "li ctoff" }, ic("cadeado"), h("span", { class: "t" }, h("b", {}, f.f.name), h("small", {}, "Parada. Exige " + f.falta))))));
  };
  /** o.escolhe: o que fazer ao clicar numa escolha; o.previa: mostra também números e ações. */
  C.painel = (c: Solto, w: Solto, o: Solto = {}) => {
    const r: Resultado = E.concede(w, c), pend = r.esc.filter((q) => q.falta > 0);
    return h("div", { class: "col" },
      o.previa && h("div", { class: "row" }, h("span", { class: "tag" }, "Nível " + E.nivel(w, c)), h("span", { class: "tag" }, "Vida " + E.stat(w, c, "hpMax")), ...w.camp.attrs.filter((a: Solto) => E.stat(w, c, "attr:" + a.id) !== (+c.attrs?.[a.id] || 0)).map((a: Solto) => h("span", { class: "tag" }, a.name + " " + E.stat(w, c, "attr:" + a.id))),
        ...[...r.vars.keys()].map((v) => porId(w.camp.vars, v)).filter(Boolean).map((v: Solto) => h("span", { class: "tag" }, v.name + ", até " + (E.varMax(w, c, v) === Infinity ? "sem limite" : E.varMax(w, c, v)))), ...r.acoes.map((a) => h("span", { class: "tag" }, ic(a.icon || "espada"), a.name))),
      pend.length > 0 && h("div", {}, ...pend.map((q) => linhaEsc(w, c, q, o.escolhe || null))),
      ...r.posses.map((p) => blocoPosse(w, r, p, !!o.previa)));
  };

  /* ---------- parte da ficha ---------- */
  C.secao = (c: Solto, o: Solto) => {
    const w = o.w, camp = w.camp, r: Resultado = E.concede(w, c), tem = r.posses.length > 0 || c.cont?.ents?.length > 0, gere = !o.demo && (pode(c, "jogPoe") || pode(c, "jogSobe") || pode(c, "jogEscolhe"));
    if (!tem && (!C.lista(camp).length || !(pode(c, "jogPoe") && !o.demo))) return null;
    const classes = r.posses.filter((p) => C.cat(camp, p.e.cat).niveis), outros = r.posses.filter((p) => !p.via && !C.cat(camp, p.e.cat).niveis);
    const pend = r.esc.filter((q) => q.falta > 0);
    const abre = !o.demo && pode(c, "jogEscolhe") ? (q: EscolhaAtiva) => C.escolher(w, c, q) : null;
    return [
      tem ? h("div", { class: "row" }, ...classes.map((p) => h("span", { class: "tag" }, C.face(p.e, "espada"), p.e.name + " " + p.n)), ...outros.map((p) => h("span", { class: "tag" }, C.face(p.e, C.cat(camp, p.e.cat).icon), p.e.name))) : h("small", {}, "Sem classe, raça ou outros conteúdos."),
      gere && !c.tpl && h("div", { class: "row" }, classes.length > 0 && pode(c, "jogSobe") && btn("Subir de nível", () => subir(c), { c: "sm go", i: "subir" }), pode(c, "jogSobe") && classesDe(c).some((q) => q.n > 1) && btn("Descer de nível", () => descer(c), { c: "sm ctdesce", i: "subir" }), btn(tem ? "Classes e conteúdos" : "Escolher classe e raça", () => C.gerencia(c.id), { c: "sm", i: "editar" })),
      pend.length > 0 && h("div", {}, ...pend.map((q) => linhaEsc(w, c, q, abre))),
      ...r.posses.map((p) => blocoPosse(w, r, p, false)),
    ];
  };
  /** Aviso na barra de baixo quando falta escolher algo. */
  C.botaoPend = (c: Solto, w: Solto) => {
    if (!c.cont || !pode(c, "jogEscolhe")) return null;
    const l = C.obrigatorias(w, c);
    return l.length > 0 && btn("Escolher: " + C.escNome(w.camp, l[0].g) + (l.length > 1 ? " e mais " + (l.length - 1) : ""), () => C.escolher(w, c, l[0]), { c: "sm go" });
  };

  /* ---------- subir de nível ---------- */
  const listaFaltas = (l: string[]) => l.length > 0 && h("small", { class: "ctfalta" }, l.join("; "));
  /** Sobe direto se só há um caminho; pergunta qual classe quando a mesa usa multiclasse. */
  const subir = (c: Solto) => {
    const w = mundo(), camp = S.camp, minhas = (c.cont?.ents || []).map((i: Instancia) => C.ent(camp, i.id)).filter((e: Entidade | null) => e && C.cat(camp, e.cat).niveis);
    if (minhas.length === 1 && !C.cfg(camp).multi && !C.podeSubir(w, c, minhas[0]).length) return roda((v) => E.contSobe(v, c.id, minhas[0].id));
    const st = { forca: false };
    D.open({
      title: c.name + " sobe de nível", w: 540, draft: null, body: (_: Solto, rf: () => void, m: Solto) => {
        const c1 = S.chars[c.id] || c, w1 = mundo(), novas = C.cfg(camp).multi && pode(c, "jogPoe") ? C.lista(camp).filter((e: Entidade) => C.cat(camp, e.cat).niveis && C.ligada(camp, e) && !minhas.includes(e)) : [];
        const linha = (e: Entidade) => {
          const n = c1.cont?.ents?.find((i: Instancia) => i.id === e.id)?.n || 0, faltas: string[] = C.podeSubir(w1, c1, e), prox = e.feats.filter((f) => f.n === n + 1);
          return h("button", { type: "button", class: "li", disabled: faltas.length > 0 && !st.forca, onclick: () => { m.close(); roda((v) => E.contSobe(v, c.id, e.id, { forca: st.forca })); } }, C.face(e, "espada"), h("span", { class: "t" }, h("b", {}, e.name + " " + (n + 1)), h("small", {}, prox.map((f) => f.name).filter(Boolean).join(", ") || "Sem característica nova neste nível"), listaFaltas(faltas)));
        };
        return [h("div", {}, ...minhas.map(linha)), novas.length > 0 && fs("Entrar em outra classe", ...novas.map(linha)), mestre() && chk(st, "forca", "Ignorar limites e requisitos (mestre)", rf)];
      }
    });
  };
  C.subir = subir;

  /* ---------- descer de nível ---------- */
  /** Classes postas na ficha (não as dadas por outro conteúdo), com o nível de cada uma. */
  const classesDe = (c: Solto): { e: Entidade; n: number }[] =>
    (c.cont?.ents || []).map((i: Instancia) => ({ e: C.ent(S.camp, i.id), n: i.n })).filter((q: Solto) => q.e && C.cat(S.camp, q.e.cat).niveis);
  /** Volta um nível desta classe. No nível 1 ela sairia da ficha: aí pergunta antes, e só quem pode tirar conteúdo tira. */
  const desceDe = (id: string, e: Entidade, n: number) => {
    if (n > 1) return roda((v) => E.contDesce(v, id, e.id));
    if (!pode(S.chars[id], "jogPoe")) return U().toast(e.name + " já está no nível 1.");
    D.ask("Tirar " + e.name + "?", e.name + " está no nível 1. Descer mais um tira a classe da ficha, com tudo que veio dela.", "Tirar", () => roda((v) => E.contDesce(v, id, e.id)));
  };
  /** Desce direto quando há uma classe só; com mais de uma, pergunta de qual. */
  const descer = (c: Solto) => {
    const l = classesDe(c);
    if (l.length === 1) return desceDe(c.id, l[0].e, l[0].n);
    D.open({
      title: c.name + " desce de nível", w: 540, draft: null, body: (_: Solto, _rf: () => void, m: Solto) => [
        h("div", {}, ...l.map(({ e, n }) => {
          const perde = e.feats.filter((f) => f.n === n).map((f) => f.name).filter(Boolean).join(", ");
          return h("button", { type: "button", class: "li", onclick: () => { m.close(); desceDe(c.id, e, n); } }, C.face(e, "espada"), h("span", { class: "t" }, h("b", {}, n > 1 ? e.name + " " + n + " para " + (n - 1) : "Tirar " + e.name), h("small", {}, perde ? "Perde: " + perde : "Não perde nenhuma característica")));
        })),
      ]
    });
  };
  C.descer = descer;

  /* ---------- janela de gerência ---------- */
  const adicionar = (c: Solto, troca?: string) => {
    const st: Solto = { q: "", cat: troca ? C.ent(S.camp, troca)?.cat || "" : "", forca: false };
    D.open({
      title: troca ? "Trocar " + C.nome(S.camp, troca) : "Pôr na ficha de " + c.name, w: 600, draft: null, body: (_: Solto, rf: () => void, m: Solto) => {
        const w = mundo(), camp = S.camp, c1 = S.chars[c.id], r: Resultado = E.concede(w, c1), caixa = h("div", {});
        const desenha = () => {
          const l = C.lista(camp).filter((e: Entidade) => C.ligada(camp, e) && e.id !== troca && (!st.cat || e.cat === st.cat) && (!r.ents.has(e.id) || e.repete) && E.slug(e.name + " " + (e.grupo || "")).includes(st.q ? E.slug(st.q) : ""));
          caixa.replaceChildren(...l.map((e: Entidade) => {
            const cat = C.cat(camp, e.cat), sai = troca ? null : C.noLugarDe(w, c1, e), faltas: string[] = C.podeReceber(w, c1, e, troca || sai?.id);
            return h("button", { type: "button", class: "li", disabled: faltas.length > 0 && !st.forca, onclick: () => { m.close(); roda((v) => (troca ? E.contTroca(v, c.id, troca, e.id, { forca: st.forca }) : E.contPoe(v, c.id, e.id, { forca: st.forca }))); } }, C.face(e, cat.icon), h("span", { class: "t" }, h("b", {}, e.name), h("small", {}, [cat.um + (e.pai ? " de " + C.nome(camp, e.pai) : ""), e.desc].filter(Boolean).join(". ")), sai && h("small", {}, "Entra no lugar de " + sai.name), listaFaltas(faltas)));
          }));
          if (!l.length) caixa.append(h("p", { class: "note" }, "Nada para mostrar aqui."));
        };
        desenha();
        return [h("div", { class: "row nw" }, h("input", { type: "search", id: "ctaddq", placeholder: "Procurar", "aria-label": "Procurar conteúdo", value: st.q, oninput: (e: Solto) => { st.q = e.target.value; desenha(); } }), !troca && sel(st, "cat", [["", "Tudo"], ...C.cats(camp).map((q: Categoria) => [q.id, q.name])], rf, { t: "Categoria" })), caixa, mestre() && chk(st, "forca", "Ignorar limites e requisitos (mestre)", rf)];
      }
    });
  };
  C.gerencia = (id: string) => {
    const m = D.open({
      float: true, key: "cont:" + id, title: "Classes e conteúdos: " + (S.chars[id]?.name || ""), w: 640, draft: null, tabs: [
        ["Na ficha", () => {
          const c = S.chars[id];
          if (!c) return h("p", {}, "Esta ficha não existe mais.");
          const w = mundo(), camp = S.camp, r: Resultado = E.concede(w, c), poe = pode(c, "jogPoe"), sobe = pode(c, "jogSobe"), esc = pode(c, "jogEscolhe"), livres = C.livres(camp);
          return [
            h("div", {}, ...(c.cont?.ents || []).map((i: Instancia, k: number) => {
              const e: Entidade | null = C.ent(camp, i.id), cat = C.cat(camp, e?.cat || "");
              return h("div", { class: "li" }, C.face(e, cat.icon), h("span", { class: "t" }, h("b", {}, e ? e.name + (cat.niveis ? " " + i.n : "") : "Conteúdo apagado"), h("small", {}, e ? cat.um + (cat.niveis ? ", de " + (e.niveis || 20) + " níveis" : "") : "O mestre apagou este conteúdo da campanha.")),
                e && cat.niveis && sobe && [btn("", () => desceDe(id, e, S.chars[id].cont.ents.find((q: Instancia) => q.id === i.id)?.n || 1), { c: "sm ic", i: "menos", t: "Voltar um nível de " + e.name }), btn("", () => { const f: string[] = C.podeSubir(mundo(), S.chars[id], e); if (f.length) subir(S.chars[id]); else roda((v) => E.contSobe(v, id, i.id)); }, { c: "sm ic", i: "mais", t: "Subir um nível de " + e.name })],
                e && poe && btn("Trocar", () => adicionar(S.chars[id], i.id), { c: "sm" }),
                poe && btn("", () => D.ask("Tirar " + (e?.name || "conteúdo apagado") + "?", "Tudo que veio daqui sai da ficha: características, ações, recursos e escolhas.", "Tirar", () => roda((v) => E.contTira(v, id, i.id, k))), { c: "sm ic", i: "lixo", t: "Tirar " + (e?.name || "conteúdo apagado") }));
            })),
            !c.cont?.ents?.length && h("p", { class: "note" }, "Nada ainda. Comece pela raça ou pela classe."),
            poe && h("div", {}, btn("Pôr classe, raça ou outro", () => adicionar(S.chars[id]), { c: "go", i: "mais" })),
            r.esc.length > 0 && fs("Escolhas", ...r.esc.map((q) => linhaEsc(w, c, q, esc ? (z) => C.escolher(w, S.chars[id], z) : null))),
            livres.length > 0 && mestre() && fs("Requisitos confirmados pelo mestre", ...livres.map((t: string) => h("label", { class: "ck" }, h("input", { type: "checkbox", checked: !!c.cont?.ok?.[E.slug(t)], onchange: (e: Solto) => roda((v) => E.contConfirma(v, id, t, e.target.checked)) }), t))),
          ];
        }],
        ["O que recebe", () => { const c = S.chars[id]; return c ? (E.concede(mundo(), c).posses.length ? C.painel(c, mundo(), { previa: true }) : h("p", { class: "note" }, "Nada ainda.")) : null; }],
        ["Histórico", () => { const l = [...(S.chars[id]?.cont?.hist || [])].reverse(); return l.length ? h("div", {}, ...l.map((q: Solto) => h("div", { class: "li" }, h("span", { class: "t" }, h("span", {}, q.x), h("small", {}, new Date(q.t).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })))))) : h("p", { class: "note" }, "As mudanças de nível, escolhas e conteúdos aparecem aqui."); }],
      ]
    });
    m.live = true;
    return m;
  };
}

/*
 * Estágios: um personagem que muda no meio da luta (chefe com várias fases).
 *
 * char.fases = [{id, name, quando, ...}]   char.fase = quantos já passaram (0 = forma inicial)
 * char.fase0 = aparência original, guardada enquanto um estágio está valendo
 *
 * Vida máxima, CA, deslocamento, bônus e golpes são calculados na hora, sem mexer na ficha. Só a aparência (imagem,
 * formato, tamanho e nome) é gravada na peça, porque o mapa inteiro lê dali; voltar ao começo a devolve.
 * Campo vazio num estágio quer dizer "igual ao anterior".
 */
function vttFases(root: Solto) {
  "use strict";
  const E = root.E;

  /* ---------- motor ---------- */
  const APARENCIA = ["img", "art", "forma", "size", "name"];
  const vazio = (v: Solto) => v === "" || v == null;
  const QUANDO = [["cai", "a vida chega a 0"], ["pct", "a vida fica baixa"], ["mao", "o mestre passar à mão"]];
  E.faseNova = (o: Solto = {}): Solto => ({ id: "s" + E.rid(), name: "", quando: "cai", pct: 50, segura: true, vida: 100, limpa: true, hpMax: "", ca: "", move: "", img: null, forma: "", size: "", nome: "", anim: "", fala: "", golpes: "soma", actions: [], mods: [], triggers: [], blocks: [], ...o });
  E.faseAtual = (c: Solto): Solto | null => (c?.fase > 0 ? c.fases?.[c.fase - 1] || null : null);
  /** O último valor escrito, do estágio atual para trás. */
  const herda = (c: Solto, n: number, k: string): Solto => {
    for (let i = Math.min(n, c.fases?.length || 0) - 1; i >= 0; i--) if (!vazio(c.fases[i][k])) return c.fases[i][k];
    return "";
  };
  E.faseBase = (c: Solto, k: string, b: number): number => {
    if (k !== "hpMax" && k !== "ca" && k !== "move") return b;
    const v = herda(c, c.fase, k);
    return vazio(v) ? b : +v;
  };
  E.faseFontes = (c: Solto): Solto[] => {
    const f = E.faseAtual(c);
    return f ? [{ src: f.name || "Estágio " + (c.fase + 1), mods: f.mods || [], triggers: f.triggers || [], key: "s" + f.id, stacks: 1 }] : [];
  };
  E.faseAcoes = (c: Solto): Solto[] => {
    const f = E.faseAtual(c);
    return !f ? c.actions || [] : f.golpes === "so" ? f.actions || [] : [...(c.actions || []), ...(f.actions || [])];
  };
  const veste = (c: Solto, n: number) => {
    const o = c.fase0 || (c.fase0 = Object.fromEntries(APARENCIA.map((k) => [k, c[k] ?? null])));
    const forma = herda(c, n, "forma");
    c.img = herda(c, n, "img") || o.img;
    c.forma = forma === "circulo" ? "" : forma || o.forma || "";
    c.size = +herda(c, n, "size") || o.size || 1;
    c.name = herda(c, n, "nome") || o.name;
  };
  /** Volta à forma inicial, sem mexer na vida. */
  E.faseZera = (c: Solto) => {
    if (c.fase0) for (const k of APARENCIA) c[k] = c.fase0[k];
    delete c.fase0;
    delete c.fase;
  };
  /** Se cresceu, procura um lugar em que caiba. */
  const acomoda = (tx: Solto, c: Solto) => {
    const s = tx.scenes[c.scene];
    if (!s) return;
    c.x = E.clamp(c.x, 0, Math.max(0, s.w - c.size));
    c.y = E.clamp(c.y, 0, Math.max(0, s.h - c.size));
    if (s.free) return;
    const p = E.freeSpot(s, tx.camp.kinds, c, Object.values(tx.chars).filter((q: Solto) => q.scene === c.scene && q.id !== c.id && !q.down && !q.tpl));
    if (p) { c.x = p.x; c.y = p.y; }
  };
  const entra = (tx: Solto, id: string, n: number, src: string | null) => {
    const c = tx.chars[id], f = c.fases[n - 1], parte = c.hp / Math.max(1, E.stat(tx, c, "hpMax")), nome = c.name, tam = c.size;
    c.fase = n;
    veste(c, n);
    if (f.limpa) c.effects = (c.effects || []).filter((e: Solto) => E.effDef(tx, e).good);
    const mx = E.stat(tx, c, "hpMax"), p = vazio(f.vida) ? (parte > 0 ? parte * 100 : 100) : +f.vida;
    c.hp = E.clamp(Math.round((mx * p) / 100), 1, Math.max(1, mx));
    c.down = false;
    if (c.size > tam) acomoda(tx, c);
    /* escondido do mestre: nada no registro, que todos leem */
    if (!c.hidden) tx.say("text", { x: nome + " passa para o estágio " + (n + 1) + (f.name ? ": " + f.name : "") });
    if (f.fala && !c.hidden) tx.say("text", { x: "“" + f.fala + "”" });
    tx.fx.push({ k: "fase", t: id, n: f.name || "Estágio " + (n + 1), a: f.anim || "", hp: c.hp });
    E.emit(tx, "fase", id, 1, { other: src });
    if (tx.chars[id] && f.blocks?.length) E.runBlocks(tx, f.blocks, { src: id, self: id, tgt: src && tx.chars[src] ? src : id, when: "cast", trig: true });
  };
  /** Depois de perder vida: passa de estágio se for a hora. Devolve se passou. */
  E.faseCai = (tx: Solto, id: string, src: string | null): boolean => {
    let passou = false;
    for (let k = 0; k < 20; k++) {
      const c = tx.chars[id], n = c?.fase || 0, f = c?.fases?.[n];
      if (!f || c.down || f.quando === "mao") break;
      const mx = E.stat(tx, c, "hpMax");
      if (f.quando === "pct") {
        if (c.hp > 0 ? (c.hp / mx) * 100 > +f.pct : f.segura === false) break;
        /* o golpe foi forte demais: segura no limite em vez de derrubar */
        if (c.hp <= 0) c.hp = Math.max(1, Math.floor((mx * +f.pct) / 100));
      } else if (c.hp > 0) break;
      entra(tx, id, n + 1, src);
      passou = true;
    }
    return passou;
  };
  /** O mestre escolhe o estágio; 0 volta ao começo, com a vida cheia. */
  E.fase = (w: Solto, id: string, n: number) => {
    const tx = new E.Tx(w), c = tx.chars[id];
    if (!c || n < 0 || n > (c.fases?.length || 0)) return null;
    if (n > 0) entra(tx, id, n, null);
    else {
      E.faseZera(c);
      c.hp = E.stat(tx, c, "hpMax");
      c.down = false;
      tx.say("text", { t: id, x: "volta à forma inicial" });
    }
    E.settle(tx);
    const out = tx.done();
    out.head = { actor: id, name: c.name, team: c.team, title: "Estágio" };
    return out;
  };
  E.CONDS.fase = {
    n: "Está no estágio (número)", num: 1, ok: (_w: Solto, q: Solto, c: Solto) => {
      const a = (c.fase || 0) + 1, b = +q.v || 0;
      return ({ "<": a < b, "<=": a <= b, ">": a > b, "=": a === b, "!=": a !== b } as Record<string, boolean>)[q.op] ?? a >= b;
    }
  };
  if (!root.D) return;

  /* ---------- editor ---------- */
  const { S, D, M, h, btn, ic, disc } = root;
  const { f, inp, sel, chk, fs, upload, area, nameBar } = D.F;
  const quandoTxt = (q: Solto) => (q.quando === "pct" ? "Quando a vida fica em " + q.pct + "% ou menos" : q.quando === "mao" ? "Quando o mestre passar à mão" : "Quando a vida chega a 0");
  const resumo = (q: Solto) => [quandoTxt(q), !vazio(q.hpMax) && q.hpMax + " de vida", q.img && "imagem própria", q.actions?.length && q.actions.length + (q.actions.length > 1 ? " golpes" : " golpe"), q.mods?.length && q.mods.length + " bônus"].filter(Boolean).join(", ");
  const acoes = (d: Solto, x: Solto, rf: () => void) => {
    const poe = (a: Solto) => { d.actions.push({ ...E.clone(a), id: "a" + E.rid() }); rf(); };
    return [
      f("Os golpes deste estágio", sel(d, "golpes", [["soma", "somam com os da ficha"], ["so", "ficam no lugar dos da ficha"]], rf)),
      h("div", {}, ...d.actions.map((a: Solto, i: number) => h("div", { class: "li" }, ic(a.icon || "espada"), h("span", { class: "t" }, h("b", {}, a.name), h("small", {}, E.actionText(S.camp, a))),
        btn("", () => D.action(a, (n: Solto) => { const j = d.actions.findIndex((q: Solto) => q.id === a.id); if (j >= 0) d.actions[j] = n; else d.actions.push(n); rf(); }), { c: "sm ic", i: "editar", t: "Editar " + a.name }), D.F.delb(d.actions, i, rf))),
        !d.actions.length && h("p", { class: "note" }, "Nenhum golpe novo neste estágio.")),
      h("div", { class: "row" }, btn("Criar golpe", () => D.action(null, (n: Solto) => { d.actions.push(n); rf(); }), { c: "go", i: "mais" }), btn("Copiar da biblioteca", () => D.pickFrom("Habilidades", () => S.camp.actions, poe)), x.actions?.length > 0 && btn("Copiar desta ficha", () => D.pickFrom("Golpes de " + x.name, () => x.actions, poe))),
    ];
  };
  const edita = (x: Solto, q: Solto | null, i: number, salva: (n: Solto) => void) => D.open({
    float: true, title: q ? "Estágio: " + (q.name || i + 2) : "Novo estágio", w: 720, draft: E.clone(E.faseNova(q || {})), save: salva,
    check: (d: Solto) => D.badFormula({ triggers: d.triggers, blocks: d.blocks }),
    tabs: [
      ["Geral", (d: Solto, rf: () => void) => [
        h("div", { class: "g2" }, f("Nome do estágio", inp(d, "name", { ph: "ex.: Fúria final", len: 60 })), f("Começa quando", sel(d, "quando", QUANDO, () => { if (d.quando !== "cai" && d.vida === 100) d.vida = ""; else if (d.quando === "cai" && d.vida === "") d.vida = 100; rf(); }))),
        d.quando === "pct" && h("div", { class: "gf" }, f("Vida em % ou menos", inp(d, "pct", { num: 1, min: 1, max: 99 }))),
        d.quando === "pct" && chk(d, "segura", "Um golpe forte demais não pula este estágio: a vida para no limite"),
        h("div", { class: "gf" }, f("Vida ao entrar, em %", inp(d, "vida", { num: 1, min: 1, max: 100, blank: 1, ph: "como está" }), "100 = cheia"), f("Vida máxima", inp(d, "hpMax", { num: 1, min: 1, blank: 1, ph: "igual" })), f("CA", inp(d, "ca", { num: 1, blank: 1, ph: "igual" })), f("Deslocamento", inp(d, "move", { num: 1, blank: 1, ph: "igual" }), "em casas")),
        h("small", {}, "Campo vazio fica igual ao estágio anterior."),
        chk(d, "limpa", "Perde os efeitos ruins ao entrar"),
        f("Fala ou narração", inp(d, "fala", { ph: "ex.: Vocês ainda não viram nada!", len: 200 }), "aparece no registro da mesa"),
      ]],
      ["Aparência", (d: Solto, rf: () => void) => [
        h("div", { class: "row" }, upload(d, "img", rf, 360), d.img && disc({ ...x, img: d.img, down: false }), d.img && btn("Usar a imagem anterior", () => { d.img = null; rf(); }, { c: "sm" })),
        h("div", { class: "gf" }, f("Nome na mesa", inp(d, "nome", { ph: "igual", len: 60 })), f("Tamanho", sel(d, "size", [["", "igual"], ...[1, 2, 3, 4, 5, 6, 8, 10, 12].map((n) => [n, n === 1 ? "1 casa" : n + " × " + n])])), f("Formato no mapa", sel(d, "forma", [["", "igual"], ["circulo", "com círculo em volta"], ["cheia", "imagem inteira"]]))),
        f("Efeito visual ao entrar", sel(d, "anim", [["", "Explosão de luz (padrão)"], ["nada", "Nenhum"], ...(M.vfx?.grupos() || [])])),
      ]],
      ["Golpes", (d: Solto, rf: () => void) => acoes(d, x, rf)],
      ["Bônus e regras", (d: Solto, rf: () => void) => [
        fs("Enquanto está neste estágio", D.mods(d, "mods", rf)), fs("Gatilhos deste estágio", D.triggers(d, "triggers", rf)),
        fs("Ao entrar neste estágio", h("small", {}, "Acontece uma vez, na hora da troca. Dá para invocar ajudantes, causar dano em volta ou aplicar efeitos. O alvo é quem causou a troca."), D.steps(d, "blocks", rf, { plain: 1 }), nameBar()),
      ]],
    ],
  });
  /** Aba "Estágios" da edição da ficha. */
  D.fasesAba = (x: Solto, rf: () => void) => {
    const l: Solto[] = x.fases || [];
    const muda = (fn: (l: Solto[]) => void) => { const n = [...(x.fases || [])]; fn(n); x.fases = n; rf(); };
    const volta = () => { E.faseZera(x); rf(); };
    return [
      h("p", {}, "Para chefes que mudam no meio da luta. A ficha é o estágio 1; crie os próximos aqui e a troca acontece sozinha."),
      x.fase > 0 && h("div", { class: "note row" }, h("span", { style: "flex:1" }, "Agora está no estágio " + (x.fase + 1) + ". Para mudar a aparência da ficha, volte antes à forma inicial."), btn("Voltar à forma inicial", volta, { c: "sm" })),
      h("div", {}, h("div", { class: "li" }, h("b", { class: "ctn" }, "1"), h("span", { class: "t" }, h("b", {}, "Forma inicial"), h("small", {}, "O que está no resto da ficha"))),
        ...l.map((q, i) => h("div", { class: "li" }, h("b", { class: "ctn" }, i + 2), h("span", { class: "t" }, h("b", {}, q.name || "Estágio " + (i + 2)), h("small", {}, resumo(q))),
          i > 0 && !x.fase && btn("", () => muda((n) => n.splice(i - 1, 0, n.splice(i, 1)[0])), { c: "sm ic", i: "subir", t: "Subir" }),
          btn("", () => edita(x, q, i, (n) => muda((z) => { const j = z.findIndex((k) => k.id === q.id); if (j >= 0) z[j] = n; else z.push(n); })), { c: "sm ic", i: "editar", t: "Editar estágio " + (i + 2) }),
          btn("", () => { if (x.fase > i) E.faseZera(x); muda((n) => n.splice(i, 1)); }, { c: "sm ic", i: "lixo", t: "Tirar estágio " + (i + 2) })))),
      h("div", {}, btn("Criar estágio", () => edita(x, null, l.length, (n) => muda((z) => z.push(n))), { c: "go", i: "mais" })),
    ];
  };
  /** Linha da ficha: em que estágio está e, para quem pode, os botões de troca. */
  D.faseLinha = (c: Solto, mexe: boolean) => {
    if (!c.fases?.length || c.tpl) return null;
    const n = c.fase || 0, vai = (k: number) => root.U.run((w: Solto) => E.fase(w, c.id, k));
    return h("div", { class: "row", style: "margin-top:8px" }, h("span", { style: "flex:1 1 150px" }, h("b", {}, "Estágio " + (n + 1) + " de " + (c.fases.length + 1)), n > 0 && c.fases[n - 1]?.name ? ": " + c.fases[n - 1].name : ""),
      mexe && n > 0 && btn("Voltar ao começo", () => vai(0), { c: "sm" }), mexe && n < c.fases.length && btn("Próximo estágio", () => vai(n + 1), { c: "sm", i: "ciclo" }));
  };
  /** Animação da troca, para todos. */
  D.faseMostra = (x: Solto) => {
    const c = S.chars[x.t], V = root.V;
    if (!c) return;
    M.hold.delete(x.t);
    const it = x.a === "nada" ? null : (x.a && V.item(String(x.a).replace(/^v:/, ""))) || { e: { i: "explosao.luz", s: 2.4 } };
    if (it) V.soAqui({ ...it.e, l: 0, tk: x.t }, c.scene);
    M.float(x.t, x.n, "#ffe28a", true);
    M.shake();
    M.kick();
  };
}

/*
 * Reações: ações que o personagem pode usar fora do turno, quando algo acontece com ele.
 *
 * A ação guarda reage = um dos E.REAGE. Quem está atacando (ou andando) confere, no próprio navegador, quem poderia
 * reagir, pergunta a quem controla esse personagem por um sinal e espera a resposta. A resposta é só sim ou não: quem
 * perguntou é que executa tudo, na ordem, para o resultado não depender de qual gravação chega primeiro.
 */
function vttReacoes(root: Solto) {
  "use strict";
  const E = root.E;

  /* ---------- motor ---------- */
  E.REAGE = [["", "não é reação"], ["alvo", "quando um inimigo mirar nele"], ["acerto", "quando um ataque for acertar"], ["aliado", "quando um ataque for acertar um aliado"], ["dano", "depois de sofrer dano de um inimigo"], ["errou", "quando um ataque errar nele"], ["sai", "quando um inimigo sair do alcance"]];
  const vivo = (c: Solto) => !!c && !c.down && !c.tpl;
  E.temReacao = (w: Solto, cena: string, ...quando: string[]): boolean =>
    Object.values(w.chars).some((c: Solto) => c.scene === cena && vivo(c) && E.actionsOf(w, c).some((a: Solto) => (quando.length ? quando.includes(a.reage) : !!a.reage)));
  /** Em quem a reação cai: quem atacou, o próprio ou o aliado protegido. null se não alcança. */
  E.reacaoAlvo = (w: Solto, c: Solto, act: Solto, de: Solto, em: Solto): Solto | null => {
    const g = act.target || {}, m = g.mode || "self";
    if (m === "area" || m === "point") return E.within(w, c, de, E.rangeOf(w, c, act)) ? { targets: [], point: { x: Math.round(de.x), y: Math.round(de.y) } } : null;
    if (m !== "single" && m !== "multi") return { targets: [] };
    const t = g.who === "allies" ? em : de;
    return E.canTarget(w, c, act, t) ? null : { targets: [t.id] };
  };
  /** Ofertas: [{c, act, alvo, quando, de, em, total}]. de = quem ataca ou anda; em = quem sofre. */
  E.reacoes = (w: Solto, quando: string, de: string, em: string, x: Solto = {}): Solto[] => {
    const d = w.chars[de], e = w.chars[em], o: Solto[] = [];
    if (!vivo(d) || E.flag(w, d, "semreac")) return o;
    const quem: Solto[] = quando === "aliado" ? Object.values(w.chars).filter((c: Solto) => c.id !== em && c.scene === d.scene && e && E.rel(w, c, e) === "ally") : e ? [e] : [];
    for (const c of quem) {
      if (!vivo(c) || c.id === de || c.scene !== d.scene || E.rel(w, c, d) !== "enemy") continue;
      for (const act of E.actionsOf(w, c)) {
        if (act.reage !== quando || !E.usable(w, c, act, { reacao: true }).ok) continue;
        const alvo = E.reacaoAlvo(w, c, act, d, e);
        if (alvo) o.push({ c: c.id, act, alvo, quando, de, em, ...x });
      }
    }
    return o;
  };
  /** Rola o acerto antes da hora, para saber quem seria atingido. Os mesmos dados valem no ataque de verdade. */
  E.preRola = (w: Solto, p: Solto, ids: string[]): { pre: Solto; vai: Solto[] } => {
    const a = w.chars[p.actor], pre: Solto = {}, vai: Solto[] = [];
    if (p.act.hit?.mode !== "ca") return { pre, vai };
    const n = E.clamp(Math.trunc(+p.act.repeat || 1), 1, 30);
    for (const id of ids) {
      const i = E.hitInfo(w, a, p.act, w.chars[id], p);
      pre[id] = Array.from({ length: n }, () => E.toss(i.pl, i.adv));
      const bons = pre[id].filter((r: Solto) => r.nat >= i.cr || (r.nat + i.b >= i.ca && !(r.nat === i.pl.n && w.camp.settings?.crit !== false)));
      if (bons.length) vai.push({ id, total: Math.max(...bons.map((r: Solto) => r.nat + i.b)), ca: i.ca, crit: bons.some((r: Solto) => r.nat >= i.cr) });
    }
    return { pre, vai };
  };
  /** Quem pode reagir porque este personagem está saindo de perto. */
  E.reacoesSaida = (w: Solto, id: string, path: number[][]): Solto[] => {
    const c = w.chars[id], cb = w.camp.combat;
    if (!vivo(c) || c.hidden || !cb?.on || !cb.order.some((q: Solto) => q.id === id)) return [];
    const pos = [c, ...path.map(([x, y]) => ({ ...c, x, y }))];
    return Object.values(w.chars).filter((o: Solto) => o.scene === c.scene && o.id !== id && vivo(o)).flatMap((o: Solto) =>
      E.reacoes(w, "sai", id, o.id).filter((q: Solto) => { const r = E.rangeOf(w, o, q.act); return E.within(w, o, pos[0], r) && pos.some((z) => !E.within(w, o, z, r)); }));
  };
  E.reage = (w: Solto, q: Solto) => {
    const c = w.chars[q.c];
    if (!c || !E.usable(w, c, q.act, { reacao: true }).ok) return null;
    return E.use(w, { actor: q.c, act: q.act, ...q.alvo, item: q.act.item, reacao: true });
  };
  if (!root.D) return;

  /* ---------- perguntar e esperar ---------- */
  const { S, M, h, btn, ic, disc } = root;
  const R: Solto = (root.REAGE = {});
  const U = () => root.U;
  let ocupado = false;
  R.ocupado = () => ocupado;
  const espera = new Map<string, (i: number) => void>();
  const segundos = () => Math.max(0, +(S.camp?.settings?.reageSeg ?? 15) || 0);
  const caixa = () => { let e = document.getElementById("reacoes"); if (!e) { e = h("div", { id: "reacoes", class: "vtt" }); document.body.append(e as HTMLElement); } return e as HTMLElement; };
  /* quem responde por este personagem: o jogador que o controla, se estiver na mesa; senão, o mestre */
  const ehMestre = (id: string) => /^mestre-/.test(id) || S.masterOf(S.camp, id);
  const dono = (c: Solto): string | null => {
    const on: string[] = S.others().map((p: Solto) => p.by), l: string[] = c.controllers || [];
    if (S.mode === "local") return S.me.id;
    return l.find((i) => i === S.me.id && !U().gm) || l.find((i) => on.includes(i)) || (U().gm || l.includes(S.me.id) ? S.me.id : on.find(ehMestre)) || null;
  };
  const nome = (id: string) => { const c = S.chars[id]; return !c ? "Alguém" : U().gm || U().can(c) || M.met.has(id) || M.sees(id) ? c.name : "Alguém"; };
  const texto = (q: Solto): string => {
    const d = nome(q.de), rol = q.total != null ? " (" + (q.crit ? "crítico, " : "") + q.total + (U().gm || U().can(S.chars[q.em]) ? " contra CA " + q.ca : "") + ")" : "";
    switch (q.quando) {
      case "alvo": return d + " mirou em " + nome(q.em) + ".";
      case "acerto": return "O ataque de " + d + " vai acertar" + rol + ".";
      case "aliado": return "O ataque de " + d + " vai acertar " + nome(q.em) + rol + ".";
      case "dano": return d + " causou dano em " + nome(q.em) + ".";
      case "errou": return "O ataque de " + d + " errou.";
      default: return d + " está saindo de perto.";
    }
  };
  /** Aviso na tela de quem decide. Devolve o número da oferta, ou -1. */
  const pergunta = (l: Solto[], seg: number): { fim: Promise<number>; fecha: () => void } => {
    let fecha = () => { };
    const fim = new Promise<number>((ok) => {
      const c = S.chars[l[0].c];
      let t: ReturnType<typeof setTimeout> | undefined;
      const el: HTMLElement = h("section", { class: "reac", role: "alertdialog", "aria-label": "Reação de " + (c?.name || "") },
        h("div", { class: "row nw" }, c && disc(c), h("p", {}, h("b", {}, (c?.name || "") + " pode reagir"), h("span", { "aria-live": "assertive" }, texto(l[0])))),
        h("div", { class: "row" }, ...l.map((q, i) => btn(q.act.name, () => sai(i), { c: "go", i: q.act.icon || "escudo", t: "Reagir com " + q.act.name })), btn("Não reagir", () => sai(-1))),
        seg > 0 && h("i", { class: "tempo", style: "animation-duration:" + seg + "s" }));
      const sai = (i: number) => { clearTimeout(t); el.remove(); ok(i); };
      fecha = () => sai(-1);
      if (seg > 0) t = setTimeout(fecha, seg * 1000);
      caixa().append(el);
    });
    return { fim, fecha: () => fecha() };
  };
  /* o pedido viaja sem a ação inteira: quem recebe acha a mesma ação na ficha */
  const leve = (q: Solto) => ({ c: q.c, a: q.act.id, quando: q.quando, de: q.de, em: q.em, total: q.total, ca: q.ca, crit: q.crit });
  /** Pergunta a todos ao mesmo tempo e devolve as reações aceitas, uma por personagem. */
  const oferece = async (todas: Solto[]): Promise<Solto[]> => {
    const por = new Map<string, Solto[]>();
    for (const q of todas) { const l = por.get(q.c) || []; if (!l.some((z) => z.act.id === q.act.id)) l.push(q); por.set(q.c, l); }
    const seg = segundos();
    const resp = await Promise.all([...por].map(async ([id, l]): Promise<Solto | null> => {
      const quem = dono(S.chars[id]);
      if (!quem) return null;
      if (quem === S.me.id) return l[await pergunta(l, seg).fim] || null;
      const k = E.rid();
      const i = await new Promise<number>((ok) => {
        let t: ReturnType<typeof setTimeout> | undefined;
        const p = S.others().find((z: Solto) => z.by === quem);
        const el: HTMLElement = h("section", { class: "reac", role: "status" }, h("div", { class: "row nw" }, ic("relogio"), h("p", { style: "flex:1" }, ehMestre(quem) ? "Esperando uma reação" : "Esperando a reação de " + String(p?.presence?.n || "jogador").slice(0, 24)), btn("Continuar sem esperar", () => sai(-1), { c: "sm" })));
        const sai = (n: number) => { clearTimeout(t); espera.delete(k); el.remove(); S.signal({ k: "reage", q: k, para: quem, fim: 1 }); ok(n); };
        espera.set(k, sai);
        if (seg > 0) t = setTimeout(() => sai(-1), (seg + 3) * 1000);
        caixa().append(el);
        S.signal({ k: "reage", q: k, para: quem, seg, l: l.map(leve) });
      });
      return l[i] || null;
    }));
    return resp.filter(Boolean) as Solto[];
  };
  const abertas = new Map<string, () => void>();
  R.sinal = async (d: Solto) => {
    if (d.k === "reagiu") { espera.get(d.q)?.(Number.isInteger(d.i) ? d.i : -1); return; }
    if (d.para !== S.me.id || typeof d.q !== "string") return;
    if (d.fim) { abertas.get(d.q)?.(); return; }
    if (!Array.isArray(d.l) || abertas.has(d.q)) return;
    const w = S.world(), nums: number[] = [];
    const l = d.l.slice(0, 12).map((q: Solto, i: number) => { const c = S.chars[q?.c], act = c && U().can(c) && E.actionsOf(w, c).find((a: Solto) => a.id === q.a); if (act) nums.push(i); return act && { ...q, act }; }).filter(Boolean);
    if (!l.length) return S.signal({ k: "reagiu", q: d.q, i: -1 });
    const p = pergunta(l, Math.max(0, +d.seg || 0));
    abertas.set(d.q, p.fecha);
    const i = await p.fim;
    abertas.delete(d.q);
    S.signal({ k: "reagiu", q: d.q, i: i < 0 ? -1 : nums[i] });
  };
  /** Oferece e executa. */
  const rodada = async (l: Solto[]) => {
    if (!l.length) return;
    for (const q of await oferece(l)) await U().run((w: Solto) => E.reage(w, q), { force: true });
  };
  const preso = async <T>(fn: () => Promise<T>): Promise<T> => { ocupado = true; try { return await fn(); } finally { ocupado = false; } };

  /* ---------- onde entra ---------- */
  /** A: a mira pronta. faz(extra) executa o ataque. */
  R.ataque = (A: Solto, faz: (x?: Solto) => Promise<Solto>) => {
    const w0 = S.world(), a = w0.chars[A.actor];
    if (!a || !E.temReacao(w0, a.scene) || !E.usable(w0, a, A.act, { gm: U().gm }).ok) return faz();
    return preso(async () => {
      const p = { actor: A.actor, act: A.act, targets: A.targets.filter((i: string) => w0.chars[i]), point: A.point, adv: A.adv, bonus: A.bonus, dn: A.dn, dd: A.dd };
      const area = ["area", "around"].includes(A.act.target?.mode) ? E.areaOf(w0, a, A.act, A.point || { x: a.x, y: a.y }) : null;
      const ids: string[] = E.targetsOf(w0, a, A.act, { ...p, area }), { pre, vai } = E.preRola(w0, p, ids);
      const antes = [...ids.flatMap((i) => E.reacoes(w0, "alvo", a.id, i)), ...vai.flatMap((v: Solto) => [...E.reacoes(w0, "acerto", a.id, v.id, v), ...E.reacoes(w0, "aliado", a.id, v.id, v)])];
      await rodada(antes);
      const b = S.chars[a.id];
      if (antes.length && (!vivo(b) || b.scene !== a.scene)) { U().toast(a.name + " não consegue mais agir."); return; }
      const plano = await faz({ pre });
      if (!plano) return;
      const w = S.world(), feriu = new Set<string>(plano.fx.filter((x: Solto) => x.k === "dmg" && x.a > 0 && x.t !== a.id && w.chars[x.t]).map((x: Solto) => x.t));
      const errou = new Set<string>(plano.lines.filter((l: Solto) => l.k === "hit" && !l.ok && !feriu.has(l.t)).map((l: Solto) => l.t));
      const depois = [...[...feriu].flatMap((i) => E.reacoes(w, "dano", a.id, i)), ...[...errou].flatMap((i) => E.reacoes(w, "errou", a.id, i))];
      if (depois.length) { /* deixa a animação terminar antes de perguntar */ await Promise.race([U().animFim(), new Promise((r) => setTimeout(r, 6000))]); await rodada(depois); }
      return plano;
    });
  };
  /** Antes de andar: quem estava perto pode reagir à saída. */
  R.anda = (id: string, path: number[][], vai: () => Promise<Solto>) => {
    const w = S.world(), c = w.chars[id];
    if (!c || !w.camp.combat?.on || !E.temReacao(w, c.scene, "sai")) return vai();
    if (ocupado) { U().toast("Espere a reação terminar."); return; }
    const l = E.reacoesSaida(w, id, path);
    if (!l.length) return vai();
    /* solta a trava antes de andar, para não segurar a mesa durante a animação */
    return preso(() => rodada(l)).then(() => {
      const n = S.chars[id];
      if (!vivo(n) || n.scene !== c.scene || n.x !== c.x || n.y !== c.y || (E.flag(S.world(), n, "root") && !U().gm)) return;
      return vai();
    });
  };
}

/*
 * Criador de personagem: monta a ficha em passos (quem é, raça, classe, atributos, escolhas, conferir).
 *
 * O personagem fica só na memória até o último passo. Classe e raça entram pelas mesmas funções da ficha (E.contPoe),
 * num mundo de mentira com ele dentro. camp.criador guarda o que o mestre configurou.
 */
function vttCriador(root: Solto) {
  "use strict";
  const E = root.E, C = root.C;

  /* ---------- motor ---------- */
  const CFG = { on: true, manual: true, passos: {} as Record<string, string>, metodo: "", valores: "2, 2, 1, 1, 0, -1", pontos: 6, min: 0, max: 3, rola: "4d6kh3", conv: true, nivel: 1 };
  const K: Solto = (root.CRIA = { CFG });
  K.cfg = (camp: Solto): Solto => { const c = { ...CFG, ...camp?.criador }; return { ...c, metodo: c.metodo || (camp?.attrs?.length === 6 ? "valores" : "livre") }; };
  /** Categorias que viram passo: as que cada personagem tem uma só, e as que têm níveis. */
  const ORDEM = ["raca", "subraca", "classe"];
  const pos = (id: string) => (ORDEM.indexOf(id) < 0 ? 9 : ORDEM.indexOf(id));
  K.cats = (camp: Solto): Categoria[] => C.cats(camp).filter((c: Solto) => (c.niveis || c.uma) && !c.exigePai).sort((a: Solto, b: Solto) => pos(a.id) - pos(b.id));
  K.opcoes = (camp: Solto, cat: Solto, sel: Solto): Entidade[] => C.lista(camp).filter((e: Entidade) => e.cat === cat.id && C.ligada(camp, e) && (!cat.pai || !e.pai || Object.values(sel).includes(e.pai)));
  const mundoCom = (w: Solto, d: Solto) => ({ ...w, chars: { ...w.chars, [d.id]: d } });
  K.mundo = mundoCom;
  const aplica = (d: Solto, plano: Solto) => { const p = plano?.chars?.[d.id] || {}; for (const k in p) if (p[k] === null && k !== "img" && k !== "scene") delete d[k]; else d[k] = p[k]; };
  /** Refaz o conteúdo do zero a partir do que está escolhido, guardando as escolhas que ainda valem. Devolve os erros. */
  K.monta = (w: Solto, d: Solto, sel: Solto): string[] => {
    const camp = w.camp, velhas = d.cont?.esc || {}, erros: string[] = [], nivel = Math.max(1, Math.trunc(+K.cfg(camp).nivel || 1));
    delete d.cont;
    for (const k of ["vars", "prog", "fired", "uses", "cd"]) d[k] = {};
    for (const cat of K.cats(camp)) {
      const id = sel[cat.id];
      if (!id) continue;
      const p = E.contPoe(mundoCom(w, d), d.id, id);
      if (p.err) { erros.push(p.err); continue; }
      aplica(d, p);
      if (cat.niveis) for (let n = 1; n < nivel; n++) { const q = E.contSobe(mundoCom(w, d), d.id, id, { forca: true }); if (q.err) break; aplica(d, q); }
    }
    /* uma escolha pode abrir outra: repete até nada mudar */
    for (let k = 0; k < 6 && d.cont; k++) {
      const falta = E.concede(mundoCom(w, d), d).esc.filter((q: EscolhaAtiva) => velhas[q.key] != null && d.cont.esc[q.key] == null);
      if (!falta.length) break;
      d.cont = { ...d.cont, esc: { ...d.cont.esc, ...Object.fromEntries(falta.map((q: EscolhaAtiva) => [q.key, velhas[q.key]])) } };
    }
    return erros;
  };
  K.valores = (cfg: Solto): number[] => String(cfg.valores).split(/[,;\s]+/).filter(Boolean).map(Number).filter(Number.isFinite);
  K.final = (cfg: Solto, v: number) => (cfg.metodo === "rola" && cfg.conv ? Math.floor((v - 10) / 2) : v);
  if (!root.D || !root.document) return;

  /* ---------- assistente ---------- */
  const { S, D, h, btn, ic, disc } = root;
  const { f, inp, sel, chk, fs, upload } = D.F;
  const U = () => root.U, mestre = () => U().gm && !U().view;
  K.ativo = () => !!K.cfg(S.camp).on;
  /* quem fecha no meio encontra tudo como deixou */
  const parados = new Map<string, Solto>();
  const comSinal = (n: number) => (n > 0 ? "+" + n : String(n));
  K.abre = (novo: Solto, op: Solto) => {
    const chave = S.cid + (mestre() ? "m" : "j");
    const st: Solto = parados.get(chave) || { d: { ...novo, name: "" }, sel: {}, val: {}, rol: null, n: 0, erros: [] };
    parados.set(chave, st);
    const d = st.d, w = () => mundoCom(S.world(), d), cfg = () => K.cfg(S.camp);
    const remonta = () => { st.erros = K.monta(S.world(), d, st.sel); };
    const poeAttrs = () => { const c = cfg(), l = c.metodo === "rola" ? st.rol || [] : K.valores(c); if (c.metodo === "valores" || c.metodo === "rola") d.attrs = Object.fromEntries(S.camp.attrs.map((a: Solto) => [a.id, st.val[a.id] == null || l[st.val[a.id]] == null ? 0 : K.final(c, l[st.val[a.id]])])); };

    /* ---------- passos ---------- */
    const quem = (rf: () => void) => [
      h("div", { class: "g2" }, f("Nome", inp(d, "name", { len: 60, ph: "Como ele se chama?" })), mestre() && Object.keys(S.players).length > 0 && f("Quem vai jogar com ele", (() => { const o = { p: d.controllers?.[0] || "" }; return sel(o, "p", [["", "só o mestre"], ...Object.values(S.players).map((p: Solto) => [p.id, p.nick || "Jogador"])], () => { d.controllers = o.p ? [o.p] : []; }); })())),
      h("div", { class: "icp" }, ...root.ART_LIST.map((n: string) => h("button", { type: "button", class: "a", title: root.ART_NAMES[n], "aria-label": root.ART_NAMES[n], "aria-pressed": String(!d.img && d.art === n), onclick: () => { d.art = n; d.img = null; rf(); } }, disc({ ...d, art: n, img: null, forma: "" })))),
      h("div", { class: "row" }, upload(d, "img", rf, 360), d.img && disc(d), d.img && btn("Voltar ao desenho", () => { d.img = null; rf(); }, { c: "sm" })),
      d.img && f("Formato no mapa", sel(d, "forma", [["", "Com círculo em volta"], ["cheia", "Imagem inteira, sem círculo"]], rf)),
    ];
    const escolheCat = (cat: Solto) => (rf: () => void) => {
      const ops = K.opcoes(S.camp, cat, st.sel);
      return [h("div", {}, ...ops.map((e: Entidade) => {
        const on = st.sel[cat.id] === e.id, sem = { ...st.sel, [cat.id]: "" }, prova = E.clone(d);
        K.monta(S.world(), prova, sem);
        const faltas: string[] = on ? [] : C.podeReceber(mundoCom(S.world(), prova), prova, e);
        return h("button", {
          type: "button", class: "li ctop criop", "aria-pressed": String(on), disabled: faltas.length > 0, onclick: () => {
            st.sel[cat.id] = on ? "" : e.id;
            /* trocar a raça tira a sub-raça que era dela */
            for (const k in st.sel) { const s = C.ent(S.camp, st.sel[k]); if (s?.pai && C.cat(S.camp, s.cat).pai === cat.id && s.pai !== st.sel[cat.id]) st.sel[k] = ""; }
            remonta(); rf();
          }
        }, C.face(e, cat.icon), h("span", { class: "t" }, h("b", {}, e.name), h("small", {}, e.desc || e.feats.filter((q) => (q.n || 1) <= 1).map((q) => q.name).filter(Boolean).join(", ")), faltas.length > 0 && h("small", { class: "ctfalta" }, faltas.join("; "))), on && ic("ok"));
      }))];
    };
    const atributos = (rf: () => void) => {
      const c = cfg(), as: Solto[] = S.camp.attrs, mundo = w(), bonus = (a: Solto) => { const t = E.stat(mundo, d, "attr:" + a.id); return t !== (+d.attrs[a.id] || 0) ? h("small", {}, "com bônus: " + comSinal(t)) : null; };
      if (c.metodo === "livre") return [h("p", {}, "O número é somado direto no dado."), h("div", { class: "gf" }, ...as.map((a) => f(a.name, inp(d.attrs, a.id, { num: 1 }), null)))];
      if (c.metodo === "pontos") {
        const gasto = as.reduce((t, a) => t + (+d.attrs[a.id] || 0) - +c.min, 0), resta = +c.pontos - gasto;
        return [h("p", { "aria-live": "polite" }, h("b", {}, resta), resta === 1 ? " ponto para distribuir" : " pontos para distribuir"), h("div", {}, ...as.map((a) => { const v = +d.attrs[a.id] || 0, vai = (n: number) => { d.attrs = { ...d.attrs, [a.id]: v + n }; remonta(); rf(); }; return h("div", { class: "li" }, h("span", { class: "t" }, h("b", {}, a.name), bonus(a)), btn("", () => vai(-1), { c: "sm ic", i: "menos", t: "Tirar 1 de " + a.name, off: v <= +c.min }), h("b", { class: "ctn" }, comSinal(v)), btn("", () => vai(1), { c: "sm ic", i: "mais", t: "Pôr 1 em " + a.name, off: resta <= 0 || v >= +c.max })); }))];
      }
      const l: number[] = c.metodo === "rola" ? st.rol || [] : K.valores(c);
      const rola = () => {
        st.val = {};
        st.rol = as.map(() => E.roll(c.rola || "4d6kh3", () => 0).total);
        S.addLog({ k: "chat", as: d.name.trim() || S.me.nick || "Alguém", x: "rola os atributos (" + (c.rola || "4d6kh3") + "): " + st.rol.join(", ") });
        poeAttrs(); remonta(); rf();
      };
      if (c.metodo === "rola" && !st.rol) return [h("p", {}, "Role os dados e depois diga qual número vai em cada atributo. O resultado aparece na conversa para todos."), h("div", {}, btn("Rolar " + as.length + " vezes " + (c.rola || "4d6kh3"), rola, { c: "go", i: "dado" }))];
      const mostra = (v: number) => (c.metodo === "rola" && c.conv ? v + " (" + comSinal(K.final(c, v)) + ")" : c.metodo === "rola" ? String(v) : comSinal(v));
      return [h("p", {}, "Diga onde vai cada número: " + l.map(mostra).join(", ") + ". Escolher um número já usado troca os dois de lugar."),
      h("div", { class: "gf" }, ...as.map((a) => {
        const o = { v: st.val[a.id] ?? "" };
        return f(a.name, sel(o, "v", [["", "escolha"], ...l.map((v, i) => { const dono = as.find((q) => q.id !== a.id && st.val[q.id] === i); return [i, mostra(v) + (dono ? " (em " + dono.name + ")" : "")]; })], () => {
          const i = String(o.v) === "" ? null : +o.v, outro = as.find((q) => q.id !== a.id && i != null && st.val[q.id] === i);
          if (outro) st.val[outro.id] = st.val[a.id] ?? null;
          st.val[a.id] = i; poeAttrs(); remonta(); rf();
        }), (() => { const t = E.stat(mundo, d, "attr:" + a.id); return t !== (+d.attrs[a.id] || 0) ? "com bônus: " + comSinal(t) : null; })());
      })),
      c.metodo === "rola" && mestre() && h("div", {}, btn("Rolar de novo", rola, { c: "sm", i: "dado" }))];
    };
    const pend = () => (d.cont ? E.concede(w(), d).esc : []) as EscolhaAtiva[];
    const abreEsc = (rf: () => void) => (q: EscolhaAtiva) => C.escolher(w(), d, q, (v: Solto) => { d.cont = { ...d.cont, esc: { ...d.cont.esc, [q.key]: v } }; remonta(); rf(); }, true);
    const escolhas = (rf: () => void) => [h("p", {}, "Sua raça e sua classe pedem estas escolhas."), h("div", {}, ...pend().map((q) => {
      const n = C.escNome(S.camp, q.g), l = Array.isArray(q.val) ? q.val.map((i: string) => (q.g.tipo === "opcao" ? E.byId(q.g.opts, i) : q.g.tipo === "acao" ? E.byId(S.camp.actions, i) : C.ent(S.camp, i))?.name).filter(Boolean).join(", ") : Object.entries(q.val).map(([a, v]) => (E.byId(S.camp.attrs, a)?.name || a) + " +" + v).join(", ");
      return h("div", { class: "li" + (q.falta && q.g.obrig !== false ? " ctpend" : "") }, ic(q.falta ? "mao" : "ok"), h("span", { class: "t" }, h("b", {}, n), h("small", {}, l || (q.g.obrig === false ? q.p.e.name + ", se quiser" : q.p.e.name))), btn(q.falta ? "Escolher" : "Trocar", () => abreEsc(rf)(q), { c: "sm" + (q.falta ? " go" : ""), t: (q.falta ? "Escolher " : "Trocar ") + n }));
    }))];
    const conferir = () => {
      const mundo = w(); return [
        h("div", { class: "row nw" }, disc(d), h("div", {}, h("h3", {}, d.name || "Sem nome"), h("p", {}, Object.values(st.sel).map((i) => (i ? C.nome(S.camp, i as string) : "")).filter(Boolean).join(", ") || "Sem classe nem raça"))),
        h("div", { class: "row" }, h("span", { class: "tag" }, "Vida " + E.stat(mundo, d, "hpMax")), h("span", { class: "tag" }, "CA " + E.stat(mundo, d, "ca")), h("span", { class: "tag" }, "Deslocamento " + E.stat(mundo, d, "move")), ...S.camp.attrs.map((a: Solto) => h("span", { class: "tag" }, a.name + " " + comSinal(E.stat(mundo, d, "attr:" + a.id))))),
        ...st.erros.map((x: string) => h("p", { class: "ctfalta" }, x)), d.cont && C.painel(d, mundo, {}),
      ];
    };

    type Passo = { t: string; corpo: (rf: () => void) => Solto; erro: () => string };
    const passos = (): Passo[] => {
      const c = cfg(), l: Passo[] = [{ t: "Quem é", corpo: quem, erro: () => (d.name.trim() ? "" : "Dê um nome ao personagem.") }];
      for (const cat of K.cats(S.camp)) if (c.passos[cat.id] !== "off" && K.opcoes(S.camp, cat, st.sel).length) l.push({ t: cat.um, corpo: escolheCat(cat), erro: () => (c.passos[cat.id] === "livre" || st.sel[cat.id] ? "" : "Escolha: " + cat.um.toLowerCase() + ".") });
      if (S.camp.attrs.length) l.push({ t: "Atributos", corpo: atributos, erro: () => (c.metodo === "rola" && !st.rol ? "Role os atributos." : (c.metodo === "valores" || c.metodo === "rola") && S.camp.attrs.some((a: Solto) => st.val[a.id] == null) && S.camp.attrs.filter((a: Solto) => st.val[a.id] != null).length < (c.metodo === "rola" ? st.rol : K.valores(c)).length ? "Falta pôr números nos atributos." : "") });
      if (pend().length) l.push({ t: "Escolhas", corpo: escolhas, erro: () => (pend().some((q) => q.falta > 0 && q.g.obrig !== false && C.opcoes(w(), d, q).some((o: Solto) => !o.tem && !o.faltas.length)) ? "Ainda falta escolher." : "") });
      l.push({ t: "Conferir", corpo: conferir, erro: () => st.erros[0] || "" });
      return l;
    };
    d.attrs = { ...d.attrs };
    for (const a of S.camp.attrs) if (d.attrs[a.id] == null) d.attrs[a.id] = cfg().metodo === "pontos" ? +cfg().min : 0;
    remonta();
    const m: Solto = D.open({
      float: true, key: "criador", title: mestre() ? "Novo personagem, passo a passo" : "Criar meu personagem", w: 680, draft: null,
      body: (_: Solto, rf: () => void) => {
        const l = passos(); st.n = E.clamp(st.n, 0, l.length - 1); return [
          h("ol", { class: "passos" }, ...l.map((p, i) => h("li", { class: i === st.n ? "on" : i < st.n ? "ok" : "" }, h("button", { type: "button", "aria-current": i === st.n ? "step" : null, disabled: i > st.n && l.slice(0, i).some((q) => !!q.erro()), onclick: () => { st.n = i; rf(); } }, h("i", {}, i + 1), p.t)))),
          h("div", { class: "col" }, l[st.n].corpo(rf))];
      },
      foot: (z: Solto) => {
        const l = passos(), i = Math.min(st.n, l.length - 1), ult = i === l.length - 1; return [
          i > 0 && btn("Voltar", () => { st.n = i - 1; z.refresh(); }), i === 0 && (mestre() || cfg().manual) && btn("Preencher à mão", () => { parados.delete(chave); z.close(); D.char({ ...novo, name: d.name || novo.name, art: d.art, img: d.img }, op); }), h("span", { class: "sp" }),
          btn(ult ? "Criar personagem" : "Avançar", () => {
            const l1 = passos(), er = ult ? l1.map((p) => p.erro()).find(Boolean) : l1[i].erro();
            if (er) return U().toast(er);
            if (!ult) { st.n = i + 1; z.refresh(); return; }
            parados.delete(chave); z.close();
            const x = E.clone(d);
            x.name = x.name.trim();
            if (x.cont) x.cont.hist = [{ t: Date.now(), x: "Criado no passo a passo" }];
            x.hp = E.stat(mundoCom(S.world(), x), x, "hpMax");
            S.put("char", x);
            op.then?.(x);
          }, { c: "go", i: ult ? "ok" : undefined })].filter(Boolean);
      },
    });
    return m;
  };

  /* ---------- configuração do mestre ---------- */
  const METODOS = [["valores", "distribuir números prontos"], ["pontos", "gastar pontos"], ["rola", "rolar dados"], ["livre", "escrever o que quiser"]];
  K.resumo = (camp: Solto) => (K.cfg(camp).on ? "Passo a passo ligado, atributos: " + METODOS.find((q) => q[0] === K.cfg(camp).metodo)?.[1] : "Desligado: os jogadores preenchem a ficha à mão");
  K.config = () => D.open({
    float: true, key: "criacfg", title: "Criador de personagem", w: 600, draft: E.clone(K.cfg(S.camp)), save: (d: Solto) => S.setCamp({ criador: d }),
    check: (d: Solto) => d.metodo === "rola" ? E.formulaError(d.rola || "", S.camp) || "" : d.metodo === "valores" && !K.valores(d).length ? "Escreva os números dos atributos." : d.metodo === "pontos" && +d.max < +d.min ? "O máximo precisa ser maior que o mínimo." : "",
    body: (d: Solto, rf: () => void) => [
      !S.camp.settings?.playersCreate && h("p", { class: "note" }, "Os jogadores ainda não podem criar personagens. Ligue isso na aba Mestre, em Pessoas."),
      chk(d, "on", "Os jogadores criam o personagem passo a passo", rf), d.on && chk(d, "manual", "Eles também podem preencher a ficha à mão"),
      fs("O que o personagem escolhe", h("div", { class: "gf" }, ...K.cats(S.camp).map((c: Solto) => { d.passos[c.id] = d.passos[c.id] || "obrig"; return f(c.um, sel(d.passos, c.id, [["obrig", "precisa escolher"], ["livre", "pode pular"], ["off", "não aparece"]])); })), h("small", {}, "Um passo só aparece se houver opções em Conteúdo do sistema."), h("div", { class: "gf" }, f("Nível inicial da classe", inp(d, "nivel", { num: 1, min: 1 })))),
      fs("Atributos", h("div", { class: "gf" }, f("Como são definidos", sel(d, "metodo", METODOS, rf)),
        d.metodo === "pontos" && [f("Pontos", inp(d, "pontos", { num: 1, min: 0 })), f("Mínimo de cada", inp(d, "min", { num: 1 })), f("Máximo de cada", inp(d, "max", { num: 1 }))], d.metodo === "rola" && f("Dados de cada um", inp(d, "rola", { ph: "4d6kh3" }), "4d6kh3 = fica com os 3 maiores")),
        d.metodo === "valores" && f("Números para distribuir", inp(d, "valores"), "Separe com vírgula. São os bônus, já prontos para somar no dado."), d.metodo === "rola" && chk(d, "conv", "Transformar em bônus como no D&D (15 vira +2)")),
    ],
  });
}

/*
 * Encontros prontos: grupos de personagens que o mestre monta antes e põe no mapa de uma vez.
 *
 * camp.encontros = [{id, name, desc, l: [{id, c, n, hid, pos}], time, luta}]
 * c = ficha ou modelo do Elenco; n = quantidade (aceita dados); pos = lugares guardados, a partir do ponto clicado.
 * Cada peça posta é uma cópia (char.copia), como o botão + do Elenco: Delete tira de vez e o original fica.
 */
function vttEncontros(root: Solto) {
  "use strict";
  const E = root.E;

  /* ---------- motor ---------- */
  /** Monta as peças sem gravar. Devolve {novos, faltou, sumidos}. */
  E.encontro = (w: Solto, enc: Solto, cena: string, at: { x: number; y: number }): Solto => {
    const s = w.scenes[cena], novos: Solto[] = [];
    let faltou = 0, sumidos = 0;
    const ali: Solto[] = Object.values(w.chars).filter((c: Solto) => c.scene === cena && !c.tpl && !c.down);
    const maior = (base: string) => [...Object.values(w.chars), ...novos].reduce((m: number, c: Solto) => (c.tpl ? m : c.name === base ? Math.max(m, 1) : c.name.startsWith(base + " ") && /^\d+$/.test(c.name.slice(base.length + 1)) ? Math.max(m, +c.name.slice(base.length + 1)) : m), 0) as number;
    for (const q of enc.l || []) {
      const o = w.chars[q.c];
      if (!o) { sumidos++; continue; }
      const n = E.clamp(Math.trunc(q.pos?.length || E.roll(String(q.n || 1), () => 0).total), 0, 40);
      for (let i = 0; i < n; i++) {
        const c = E.clone(o), [dx, dy] = q.pos?.[i] || [0, 0];
        E.faseZera(c);
        const base = c.name.replace(/ \d+$/, ""), k = maior(base);
        Object.assign(c, { id: "c" + E.rid(), copia: o.copia && w.chars[o.copia] ? o.copia : o.id, tpl: false, name: k || n > 1 ? base + " " + (k + 1) : base, scene: cena, team: enc.time || o.team, hidden: !!(q.hid || o.hidden), controllers: [], effects: [], tmp: 0, down: false, turn: { acts: 0, moved: 0 }, pending: [], picked: [] });
        delete c.pasta;
        delete c.dono;
        const p = E.freeSpot(s, w.camp.kinds, { ...c, x: E.clamp(Math.round(at.x + dx), 0, s.w - 1), y: E.clamp(Math.round(at.y + dy), 0, s.h - 1) }, [...ali, ...novos]);
        if (!p) { faltou++; continue; }
        c.x = p.x;
        c.y = p.y;
        novos.push(c);
        c.hp = E.stat({ ...w, chars: { ...w.chars, [c.id]: c } }, c, "hpMax");
      }
    }
    return { novos, faltou, sumidos };
  };
  if (!root.D) return;

  /* ---------- mesa ---------- */
  const { S, D, M, h, btn, disc, ic } = root;
  const { f, inp, sel, chk, delb } = D.F;
  const N: Solto = (root.ENC = {}), U = () => root.U;
  const lista = (): Solto[] => S.camp?.encontros || [];
  const grava = (e: Solto) => S.setCamp({ encontros: lista().some((q) => q.id === e.id) ? lista().map((q) => (q.id === e.id ? e : q)) : [...lista(), e] });
  const texto = (e: Solto) => (e.l || []).map((q: Solto) => { const n = q.pos?.length || q.n || 1; return (String(n) === "1" ? "" : n + " × ") + (S.chars[q.c]?.name || "personagem apagado"); }).join(", ") || "vazio";
  N.resumo = (c: Solto) => (c.encontros?.length ? c.encontros.map((e: Solto) => e.name).join(", ") : "Monte grupos de inimigos e ponha todos de uma vez");
  /** Espera um clique no mapa. Esc ou o botão desistem. */
  const ondeNoMapa = (aviso: string): Promise<{ x: number; y: number } | null> => new Promise((ok) => {
    document.querySelector(".lugar")?.remove();
    const fim = (p: { x: number; y: number } | null) => { el.remove(); removeEventListener("keydown", tecla, true); ok(p); };
    const tecla = (e: KeyboardEvent) => { if (e.key === "Escape") { e.preventDefault(); e.stopImmediatePropagation(); fim(null); } };
    const el: HTMLElement = h("div", { class: "lugar", onclick: (e: MouseEvent) => { if ((e.target as Element).closest("button")) return; const p = M.drop(null, e.clientX, e.clientY); if (p) fim(p); } }, h("p", {}, aviso, btn("Cancelar", () => fim(null), { c: "sm" })));
    document.getElementById("stage")!.append(el);
    addEventListener("keydown", tecla, true);
  });
  N.poe = async (id: string) => {
    const e = E.byId(lista(), id), s = M.scene();
    if (!e || !s) return;
    if (!e.l.some((q: Solto) => S.chars[q.c])) return U().toast("Este encontro não tem ninguém. Edite e escolha os personagens.");
    for (const m of D.stack.slice()) if (m.key === "encontros") m.close();
    document.getElementById("panel")?.classList.toggle("open", matchMedia("(min-width:941px)").matches);
    const at = await ondeNoMapa("Clique onde “" + e.name + "” aparece.");
    if (!at || M.scene()?.id !== s.id) return;
    const r = E.encontro(S.world(), e, s.id, at);
    await S.junta(async () => {
      for (const c of r.novos) S.put("char", c);
      if (e.luta && S.camp.combat?.on && S.camp.combat.scene === s.id && r.novos.length) await U().run((w: Solto) => E.changeCombat(w, r.novos.map((c: Solto) => c.id), []), { force: true });
    });
    if (r.novos.length) U().marca(r.novos.map((c: Solto) => c.id));
    const aviso = [r.faltou && r.faltou + (r.faltou > 1 ? " não couberam ali" : " não coube ali"), r.sumidos && "havia personagens apagados do Elenco"].filter(Boolean).join("; ");
    if (aviso) U().toast("Encontro: " + aviso + ".");
  };
  const originais = () => Object.values(S.chars).filter((c: Solto) => !S.chars[c.copia]).sort((a: Solto, b: Solto) => a.name.localeCompare(b.name, "pt")) as Solto[];
  N.edita = (e: Solto | null) => D.open({
    float: true, title: e?.id ? "Encontro: " + e.name : "Novo encontro", w: 660, draft: E.clone({ id: "", name: "", desc: "", l: [], time: "", luta: true, ...e }),
    check: (d: Solto) => !d.name.trim() ? "Dê um nome ao encontro." : !d.l.length ? "Ponha ao menos um personagem." : d.l.map((q: Solto) => (q.pos ? "" : E.formulaError(String(q.n || 1), S.camp))).find(Boolean) || "",
    save: (d: Solto) => grava({ ...d, id: d.id || "e" + E.rid() }), del: e?.id ? () => S.setCamp({ encontros: lista().filter((q) => q.id !== e.id) }) : null,
    body: (d: Solto, rf: () => void) => [
      h("div", { class: "g2" }, f("Nome", inp(d, "name", { len: 60, ph: "ex.: Emboscada na ponte" })), f("Anotação", inp(d, "desc"))),
      h("div", {}, ...d.l.map((q: Solto, i: number) => {
        const c = S.chars[q.c]; return h("div", { class: "li" }, c ? disc(c) : ic("x"), h("span", { class: "t" }, h("b", {}, c?.name || "Personagem apagado"), q.pos && h("small", {}, "Nos lugares guardados ", h("button", { type: "button", class: "lk", onclick: () => { q.n = String(q.pos.length); delete q.pos; rf(); } }, "esquecer os lugares"))),
          q.pos ? h("b", {}, "× " + q.pos.length) : inp(q, "n", { c: "encn", t: "Quantos " + (c?.name || ""), ph: "1", len: 20 }), chk(q, "hid", "Escondido"), delb(d.l, i, rf));
      }),
        !d.l.length && h("p", { class: "note" }, "Ninguém ainda.")),
      h("div", { class: "row" }, btn("Pôr personagem", () => D.pickFrom("Personagens do Elenco", originais, (c: Solto) => { d.l.push({ id: "q" + E.rid(), c: c.id, n: "1", hid: false }); rf(); }), { c: "go", i: "mais" })),
      h("small", {}, "A quantidade aceita dados, como 1d4+1. Cada um entra como cópia, com vida própria."),
      h("div", { class: "gf" }, f("Time", sel(d, "time", [["", "o de cada um"], ...S.camp.teams.map((t: Solto) => [t.id, t.name])]))),
      chk(d, "luta", "Entram no combate, se houver um em andamento"),
    ],
  });
  /** Guarda as peças escolhidas no mapa, com os lugares delas. */
  N.daCena = () => {
    const l: Solto[] = U().selec().map((i: string) => S.chars[i]);
    if (!l.length) return U().toast("Escolha as peças no mapa primeiro: arraste no vazio para cercar todas.");
    const x = Math.round(l.reduce((t, c) => t + c.x, 0) / l.length), y = Math.round(l.reduce((t, c) => t + c.y, 0) / l.length), por = new Map<string, Solto>();
    for (const c of l) { const o = S.chars[c.copia] ? c.copia : c.id, k = o + (c.hidden ? "h" : ""), q = por.get(k) || { id: "q" + E.rid(), c: o, n: "1", hid: !!c.hidden, pos: [] }; q.pos.push([Math.round(c.x) - x, Math.round(c.y) - y]); por.set(k, q); }
    N.edita({ l: [...por.values()] });
  };
  N.janela = () => {
    const m = D.open({
      float: true, key: "encontros", title: "Encontros prontos", w: 600, draft: null,
      body: () => [
        h("p", {}, "Monte o grupo antes da sessão. Na hora, clique em Pôr e escolha o lugar no mapa."),
        h("div", {}, ...lista().map((e) => h("div", { class: "li" }, ic("caveira"), h("span", { class: "t" }, h("b", {}, e.name), h("small", {}, texto(e) + (e.desc ? ". " + e.desc : ""))), btn("Pôr", () => N.poe(e.id), { c: "sm go", t: "Pôr " + e.name + " no mapa" }),
          btn("", () => N.edita({ ...E.clone(e), id: "", name: e.name + " (cópia)" }), { c: "sm ic", i: "copiar", t: "Duplicar " + e.name }), btn("", () => N.edita(e), { c: "sm ic", i: "editar", t: "Editar " + e.name })))),
        !lista().length && h("p", { class: "note" }, "Nenhum encontro ainda."),
      ],
      foot: () => [btn("Guardar as peças escolhidas", N.daCena, {}), h("span", { class: "sp" }), btn("Criar encontro", () => N.edita(null), { c: "go", i: "mais" })],
    });
    m.live = true;
    return m;
  };
}

/*
 * Tabelas aleatórias: tesouro, encontros, nomes, clima...
 *
 * camp.tabelas = [{id, name, desc, modo, dado, l: [{id, p, de, ate, x, t}], semrep, usados, jog, priv}]
 * modo "peso": p é a chance relativa. modo "dado": rola o dado e procura de–ate.
 * No texto, [[2d6]] vira o resultado da conta; t = id de outra tabela, sorteada junto.
 */
function vttTabelas(root: Solto) {
  "use strict";
  const E = root.E;

  /* ---------- motor ---------- */
  E.tabelaPeso = (q: Solto) => Math.max(0, q.p === "" || q.p == null ? 1 : +q.p || 0);
  /** Sorteia uma vez. Devolve {x, i, rolou} ou {err}. fora: linhas que já saíram. */
  E.sorteia = (w: Solto, id: string, fora: string[] = [], fundo = 0): Solto => {
    const tab = E.byId(w.camp.tabelas, id);
    if (!tab) return { err: "Esta tabela não existe mais." };
    if (fundo > 6) return { err: "As tabelas chamam umas às outras sem parar." };
    const l: Solto[] = tab.l || [];
    let q: Solto | undefined, rolou = "";
    if (tab.modo === "dado") {
      const n = E.roll(tab.dado || "1d20", () => 0).total;
      rolou = (tab.dado || "1d20") + ": " + n;
      q = l.find((z) => n >= +z.de && n <= +(z.ate === "" || z.ate == null ? z.de : z.ate));
      if (!q) return { x: "nada (tirou " + n + ")", rolou };
    } else {
      const livres = l.filter((z) => E.tabelaPeso(z) > 0 && !fora.includes(z.id)), soma = livres.reduce((t, z) => t + E.tabelaPeso(z), 0);
      if (!livres.length) return { err: l.length ? "Tudo desta tabela já saiu." : "Esta tabela está vazia." };
      let n = Math.random() * soma;
      q = livres.find((z) => (n -= E.tabelaPeso(z)) < 0) || livres[livres.length - 1];
    }
    let x = String(q.x || "").replace(/\[\[([^\]]+)\]\]/g, (_m: string, f: string) => { try { return String(E.roll(f, () => 0).total); } catch { return f; } });
    if (q.t) { const r = E.sorteia(w, q.t, [], fundo + 1); x = [x, r.err || r.x].filter(Boolean).join(": "); }
    return { x: x || "nada", i: q.id, rolou };
  };
  /** Várias vezes. Com "sem repetir", devolve também a nova lista do que já saiu. */
  E.sorteiaVarias = (w: Solto, id: string, n = 1): Solto => {
    const tab = E.byId(w.camp.tabelas, id), o: string[] = [];
    let usados: string[] = tab?.semrep ? [...(tab.usados || [])] : [];
    for (let k = 0; k < E.clamp(Math.trunc(n) || 1, 1, 20); k++) {
      if (tab?.semrep && tab.modo !== "dado" && tab.l.length && !tab.l.some((z: Solto) => E.tabelaPeso(z) > 0 && !usados.includes(z.id))) usados = [];
      const r = E.sorteia(w, id, usados);
      if (r.err) return o.length ? { l: o, usados } : r;
      o.push(r.x + (r.rolou ? " (" + r.rolou + ")" : ""));
      if (tab.semrep && r.i) usados.push(r.i);
    }
    return { l: o, usados };
  };
  /** "1-4 texto", "5: texto" ou só o texto, uma linha por resultado. */
  E.tabelaTexto = (t: string): { modo: string; l: Solto[] } => {
    const ls = t.split(/\r?\n/).map((x) => x.trim()).filter(Boolean), num = ls.map((x) => /^(\d+)(?:\s*[-–a]\s*(\d+))?\s*[.:)\-–\t ]\s*(\D.*)$/.exec(x));
    const dado = ls.length > 0 && num.every(Boolean);
    return { modo: dado ? "dado" : "peso", l: ls.map((x, i) => dado ? { id: "l" + E.rid(), p: 1, de: +num[i]![1], ate: +(num[i]![2] || num[i]![1]), x: num[i]![3].trim(), t: "" } : { id: "l" + E.rid(), p: 1, x, t: "" }) };
  };
  if (!root.D) return;

  /* ---------- mesa ---------- */
  const { S, D, h, btn, ic } = root;
  const { f, inp, sel, chk, area } = D.F;
  const T: Solto = (root.TAB = {}), U = () => root.U, mestre = () => U().gm && !U().view;
  const lista = (): Solto[] => S.camp?.tabelas || [];
  T.resumo = (c: Solto) => (c.tabelas?.length ? c.tabelas.map((t: Solto) => t.name).join(", ") : "Tesouro, nomes, encontros, clima");
  const grava = (t: Solto) => S.setCamp({ tabelas: lista().some((q) => q.id === t.id) ? lista().map((q) => (q.id === t.id ? t : q)) : [...lista(), t] });
  T.rola = (id: string, n = 1, segredo?: boolean) => {
    const t = E.byId(lista(), id);
    if (!t) return U().toast("Esta tabela não existe mais.");
    const r = E.sorteiaVarias(S.world(), id, n);
    if (r.err) return U().toast(r.err);
    if (t.semrep && mestre()) S.calado(() => grava({ ...t, usados: r.usados }));
    S.addLog({ k: "chat", as: t.name, x: r.l.length > 1 ? r.l.map((x: string, i: number) => i + 1 + ". " + x).join("  ") : r.l[0], ...(segredo ?? (t.priv && mestre()) ? { priv: true } : U().privOf()) });
    if (U().tab !== "registro") U().toast(t.name + ": " + r.l.join("; "), 5200);
  };
  /** /t tesouro 3 rola três vezes; /gt rola em segredo; /t sozinho abre a lista. */
  T.comando = (x: string): boolean => {
    const m = /^\/(t|tabela|gt)(?:\s+(.*))?$/i.exec(x.trim());
    if (!m) return false;
    const vejo = lista().filter((t) => mestre() || t.jog);
    let r = (m[2] || "").trim(), n = 1;
    if (!r) { mestre() ? T.janela() : U().toast(vejo.length ? "Tabelas: " + vejo.map((t) => t.name).join(", ") : "Nenhuma tabela liberada."); return true; }
    const acha = (s: string) => { const k = E.slug(s); return vejo.find((t) => E.slug(t.name) === k) || vejo.find((t) => E.slug(t.name).startsWith(k)); };
    let t = acha(r);
    const q = /^(.*\S)\s+(\d+)$/.exec(r);
    if (!t && q) { t = acha(q[1]); n = +q[2]; }
    if (!t) U().toast("Não achei a tabela “" + r + "”."); else T.rola(t.id, n, m[1].toLowerCase() === "gt" || undefined);
    return true;
  };

  /* ---------- editor ---------- */
  const PRONTAS: [string, string, string][] = [
    ["Tesouro", "O que havia no baú", "[[2d6]] moedas\nUma poção de cura\nUma pedra preciosa que vale [[2d10*10]] moedas\nUm mapa rasgado\nUma arma bem cuidada\nSó poeira e teias"],
    ["Nomes", "Para quem apareceu de surpresa", "Alba\nBento\nCaio\nDalva\nElísio\nFlora\nGaspar\nHelena\nIgor\nJandira\nLázaro\nMorgana"],
    ["Clima", "O tempo hoje", "1-8 Céu limpo\n9-12 Nublado\n13-16 Chuva fraca\n17-18 Vento forte\n19 Neblina\n20 Tempestade"],
    ["Encontro na estrada", "Quem cruza o caminho", "[[1d4+1]] bandidos à espreita\nUm mercador com a roda quebrada\nUma patrulha desconfiada\n[[1d6]] lobos famintos\nUm viajante ferido\nNinguém, só um silêncio estranho"],
  ];
  const daLista = (name: string, desc: string, txt: string): Solto => { const r = E.tabelaTexto(txt); return { id: "", name, desc, dado: "1d20", ...r }; };
  T.edita = (t: Solto | null) => D.open({
    float: true, title: t?.id ? "Tabela: " + t.name : "Nova tabela", w: 740, draft: E.clone({ id: "", name: "", desc: "", modo: "peso", dado: "1d20", l: [{ id: "l" + E.rid(), p: 1, x: "", t: "" }], semrep: false, jog: false, priv: false, ...t }),
    check: (d: Solto) => !d.name.trim() ? "Dê um nome à tabela." : !d.l.length ? "Ponha ao menos um resultado." : d.modo === "dado" ? E.formulaError(d.dado, S.camp) || "" : "",
    save: (d: Solto) => grava({ ...d, id: d.id || "t" + E.rid(), usados: (d.usados || []).filter((i: string) => d.l.some((q: Solto) => q.id === i)) }),
    del: t?.id ? () => S.setCamp({ tabelas: lista().filter((q) => q.id !== t.id) }) : null,
    body: (d: Solto, rf: () => void) => {
      const soma = d.l.reduce((s: number, q: Solto) => s + E.tabelaPeso(q), 0) || 1, outras = lista().filter((q) => q.id !== d.id), dado = d.modo === "dado";
      const pct = (q: Solto) => Math.round((E.tabelaPeso(q) / soma) * 1000) / 10 + "%";
      return [
        h("div", { class: "g2" }, f("Nome", inp(d, "name", { len: 60 })), f("Descrição", inp(d, "desc"))),
        h("div", { class: "gf" }, f("Como sorteia", sel(d, "modo", [["peso", "pela chance de cada um"], ["dado", "rolando um dado"]], rf)), dado && f("Dado", inp(d, "dado", { ph: "1d100" }))),
        h("div", { class: "col tabl" }, ...d.l.map((q: Solto, i: number) => h("div", { class: "rr" },
          dado ? [inp(q, "de", { num: 1, c: "n", t: "De" }), h("span", {}, "a"), inp(q, "ate", { num: 1, c: "n", blank: 1, t: "Até" })] : [(() => { const e = inp(q, "p", { num: 1, c: "n", min: 0, t: "Chance" }); e.addEventListener("change", rf); return e; })(), h("small", { style: "min-width:46px" }, pct(q))],
          h("span", { style: "flex:1 1 200px;display:grid" }, inp(q, "x", { t: "Resultado", ph: "O que aparece. [[2d6]] vira número", len: 400 })),
          outras.length > 0 && sel(q, "t", [["", "só o texto"], ...outras.map((o) => [o.id, "e rola " + o.name])], null, { t: "Rolar outra tabela junto" }), D.F.delb(d.l, i, rf)))),
        h("div", { class: "row" }, btn("Resultado", () => { const u = d.l[d.l.length - 1], n = u && dado ? (+u.ate || +u.de || 0) + 1 : 1; d.l.push({ id: "l" + E.rid(), p: 1, de: n, ate: n, x: "", t: "" }); rf(); }, { c: "sm", i: "mais" }),
          btn("Colar uma lista", () => { const o = { x: "" }; D.open({ title: "Colar uma lista", w: 520, draft: o, saveText: "Pôr na tabela", save: () => { const r = E.tabelaTexto(o.x); if (!r.l.length) return; d.l = [...d.l.filter((q: Solto) => String(q.x).trim() || q.t), ...r.l]; if (r.modo === "dado") d.modo = "dado"; rf(); }, body: () => [h("p", {}, "Um resultado por linha. Se as linhas começarem com números, como “1-4 Lobos”, eles viram as faixas do dado."), (() => { const a = area(o, "x"); a.maxLength = 40000; a.style.minHeight = "200px"; return a; })()] }); }, { c: "sm" })),
        !dado && chk(d, "semrep", "Não repetir até todos saírem"), chk(d, "priv", "Quando o mestre rola, só ele vê"), chk(d, "jog", "Os jogadores também podem rolar, com /t " + (d.name || "nome")),
      ];
    },
  });
  T.janela = () => {
    const m = D.open({
      float: true, key: "tabelas", title: "Tabelas aleatórias", w: 600, draft: null,
      body: () => [
        h("p", {}, "Clique em Rolar, ou escreva /t e o nome na conversa. /t tesouro 3 rola três vezes, e /gt rola em segredo."),
        h("div", {}, ...lista().map((t) => h("div", { class: "li" }, ic("dado"), h("span", { class: "t" }, h("b", {}, t.name), h("small", {}, [t.desc, t.l.length + (t.l.length === 1 ? " resultado" : " resultados"), t.semrep && t.usados?.length ? t.usados.length + " já saíram" : ""].filter(Boolean).join(", "))),
          btn("Rolar", () => T.rola(t.id), { c: "sm go", t: "Rolar " + t.name }), t.usados?.length > 0 && btn("", () => grava({ ...t, usados: [] }), { c: "sm ic", i: "ciclo", t: "Pôr de volta o que já saiu de " + t.name }),
          btn("", () => T.edita({ ...E.clone(t), id: "", name: t.name + " (cópia)", usados: [] }), { c: "sm ic", i: "copiar", t: "Duplicar " + t.name }), btn("", () => T.edita(t), { c: "sm ic", i: "editar", t: "Editar " + t.name })))),
        !lista().length && h("p", { class: "note" }, "Nenhuma tabela ainda. Crie a sua ou comece por um exemplo."),
        PRONTAS.some((p) => !lista().some((t) => t.name === p[0])) && h("div", { class: "row" }, h("span", {}, "Exemplos:"), ...PRONTAS.filter((p) => !lista().some((t) => t.name === p[0])).map((p) => btn(p[0], () => grava({ ...daLista(...p), id: "t" + E.rid() }), { c: "sm", i: "mais" }))),
      ],
      foot: () => btn("Criar tabela", () => T.edita(null), { c: "go", i: "mais" }),
    });
    m.live = true;
    return m;
  };
}

/*
 * Mostrar imagem: o mestre abre uma figura grande na tela dos jogadores.
 *
 * A figura vira uma página do diário (note.img), então quem entra depois também a encontra lá. O sinal só avisa qual
 * página abrir. note.para = [ids] quando é só para algumas pessoas.
 */
function vttMostrar(root: Solto) {
  "use strict";
  const { E, S, D, h, btn } = root;
  const { f, inp, sel, area } = D.F;
  const X: Solto = (root.MOSTRA = {}), U = () => root.U;
  const poe = (im: HTMLImageElement, v: string) => {
    const some = () => im.replaceWith(h("p", { class: "note" }, "Esta imagem não está disponível agora."));
    if (/^arq-/.test(v) && root.REDE) root.REDE.img(v).then((u: string | null) => (u ? (im.src = u) : some()));
    else { const u = S.imgUrl(v); if (u) im.src = u; else setTimeout(some); }
    return im;
  };
  const sobe = async (file: File) => S.upload(file, S.mode === "local" ? 1000 : 1600, true);
  const aberta = () => D.stack.find((m: Solto) => m.key === "mostra");
  /** A figura grande. */
  X.abre = (n: Solto, mestre = false) => {
    aberta()?.close();
    return D.open({
      float: mestre, key: "mostra", cls: "mostra", title: n.name || "Imagem", w: mestre ? 560 : 1100, draft: null, body: () => [poe(h("img", { alt: n.name || "Imagem mostrada pelo mestre" }), n.img), n.text && h("p", { style: "white-space:pre-wrap;overflow-wrap:anywhere" }, n.text)],
      foot: (m: Solto) => (mestre ? [btn("Fechar para todos", () => { S.signal({ k: "mostrafim", by: S.me.id }); m.close(); }, { c: "go" })] : [h("small", { style: "flex:1" }, "Fica guardada no diário, em Livros."), btn("Fechar", () => m.close(), { c: "go" })])
    });
  };
  /** Figura pequena, na página do diário. */
  X.figura = (n: Solto) => h("div", { class: "figd" }, h("button", { type: "button", title: "Ver maior", "aria-label": "Ver " + n.name + " maior", onclick: () => X.abre(n) }, poe(h("img", { alt: n.name, loading: "lazy" }), n.img)), U().gm && !U().view && !S.readonly && btn("Mostrar a todos", () => X.mostra(n.id), { c: "sm", i: "olho" }));
  /** Campo de figura no editor de páginas do diário. */
  X.campo = (d: Solto) => {
    const box = h("div", { class: "row" });
    const pinta = () => box.replaceChildren(...[d.img && poe(h("img", { class: "figm", alt: "" }), d.img), S.canUpload && h("label", { class: "b sm" }, d.img ? "Trocar imagem" : "Pôr imagem", h("input", { type: "file", accept: "image/*", style: "display:none", onchange: async (e: Solto) => { const q = e.target.files[0]; if (!q) return; try { U().toast("Enviando imagem"); d.img = await sobe(q); pinta(); } catch (x: Solto) { U().toast(x?.message || "Não consegui enviar a imagem."); } } })), d.img && btn("Tirar imagem", () => { d.img = null; pinta(); }, { c: "sm" })].filter(Boolean));
    pinta();
    return box;
  };
  X.mostra = (id: string) => {
    const n = S.notes[id];
    if (!n?.img) return;
    /* só para algumas pessoas: o aviso vai para cada uma; para todos, a página passa a ser de todos */
    if (!n.para?.length && !n.shared) S.put("note", { ...n, shared: true });
    S.signal({ k: "mostra", id, by: S.me.id, para: n.shared || !n.para?.length ? [] : n.para });
    X.abre(n, true);
  };
  X.sinal = (d: Solto) => {
    if (d.k === "mostrafim") { aberta()?.close(); return; }
    if (typeof d.id !== "string" || (Array.isArray(d.para) && d.para.length && !d.para.includes(S.me.id))) return;
    /* o aviso pode chegar antes da página */
    const cid = S.cid;
    let k = 0;
    const tenta = () => { if (S.cid !== cid) return; const n = S.notes[d.id]; if (n?.img) X.abre(n); else if (k++ < 40) setTimeout(tenta, 250); };
    tenta();
  };
  X.janela = () => {
    const jog = Object.values(S.players).filter((p: Solto) => p.id !== S.me.id) as Solto[];
    const st: Solto = { name: "", text: "", img: null, para: "" }, fotos = (Object.values(S.chars) as Solto[]).filter((c) => c.img && !S.chars[c.copia]);
    return D.open({
      float: true, key: "mostrar", title: "Mostrar imagem", w: 560, draft: st, saveText: "Mostrar agora", check: (d: Solto) => (d.img ? "" : "Escolha uma imagem."),
      save: (d: Solto) => { const n = { id: "n" + E.rid(), name: d.name.trim() || "Imagem", text: d.text, img: d.img, shared: !d.para, ...(d.para ? { para: [d.para] } : {}), by: S.me.id, t: Date.now() }; S.put("note", n); X.mostra(n.id); },
      body: (d: Solto, rf: () => void) => [
        h("p", {}, "Uma carta, um retrato ou uma pista: abre grande na tela dos jogadores e fica guardada no diário."),
        X.campo(d), fotos.length > 0 && !d.img && h("details", {}, h("summary", { class: "lk" }, "Usar a imagem de um personagem"), h("div", { class: "icp" }, ...fotos.map((c) => h("button", { type: "button", class: "a", title: c.name, "aria-label": c.name, onclick: () => { d.img = c.img; d.name = d.name || c.name; rf(); } }, root.disc(c))))),
        f("Título", inp(d, "name", { len: 80 })), f("Texto embaixo", area(d, "text", { ph: "opcional" })), jog.length > 0 && f("Quem vê", sel(d, "para", [["", "todos"], ...jog.map((p) => [p.id, "só " + (p.nick || "jogador")])])),
      ],
    });
  };
}

/* Fichas personalizadas: desenho dos campos na ficha e editor de modelos. */
function vttFichas(root: Solto) {
  'use strict';
  const { S, E, M, U, D, h, ic, btn } = root, { f, inp, sel, chk, area, fs } = D.F, SH: Solto = root.SH = {};
  /* seções prontas que um modelo pode usar, além de campos livres */
  SH.KINDS = { campos: 'Campos que eu criar', retrato: 'Retrato e nome', conteudo: 'Classes, raça e características', vida: 'Vida', nums: 'CA, deslocamento e iniciativa', atributos: 'Atributos', vars: 'Variáveis', efeitos: 'Efeitos', acoes: 'Ações', vantagens: 'Vantagens e desvantagens', auras: 'Auras', bolsa: 'Bolsa', notas: 'Anotações' };
  /* números que a seção de CA e deslocamento pode mostrar; os quatro primeiros são o padrão */
  SH.NUMS = [['ca', 'CA'], ['move', 'Casas'], ['init', 'Iniciativa'], ['dmg', 'Dano'], ['atk', 'Acerto'], ['level', 'Nível'], ['hpMax', 'Vida máxima'], ['actions', 'Ações por turno'], ['vision', 'Visão']];
  /* atributos que a ficha deste personagem mostra */
  SH.attrsOf = (camp: Solto, c: Solto) => { const l = (E.sheetOf(camp, c)?.sections || []).filter((q: Solto) => q.kind === 'atributos'); if (!l.length || l.some((q: Solto) => !q.only)) return camp.attrs; const on = new Set<Solto>(l.flatMap((q: Solto) => q.only)), r = camp.attrs.filter((a: Solto) => on.has(a.id)); return r.length ? r : camp.attrs };
  SH.STD = ['conteudo', 'vida', 'nums', 'vars', 'efeitos', 'atributos', 'acoes', 'vantagens', 'auras', 'bolsa', 'notas'];
  const TYPES = { texto: 'Texto curto', area: 'Texto longo', num: 'Número', cont: 'Contador com máximo', check: 'Marcação', lista: 'Lista de opções', calc: 'Conta automática', rolar: 'Botão de rolagem', tabela: 'Tabela', titulo: 'Texto fixo' };
  const CT = { texto: 'texto', num: 'número', check: 'marcação', atributo: 'atributo', rolar: 'rolagem' };
  const num = (v: Solto) => Number.isFinite(v) ? String(Math.round(v * 100) / 100).replace('.', ',') : '∞';

  /* ---------- desenho dos campos ---------- */
  /* o: {can: pode preencher, gm, pre: prefixo de id, demo: prévia do editor} */
  /* rolagem de um campo da ficha: vai para o registro (com o "Para" escolhido na conversa) e os dados rolam na tela */
  SH.roll = (c: Solto, lab: Solto, fm: Solto, extra: Solto) => { const n = S.chars[c.id] || c, r = E.freeRoll(S.world(), n, fm, extra); if (r.err) return U.toast(lab + ': ' + r.err + '.'); U.playRoll(S.addLog({ k: 'roll', f: fm, lab, total: r.total, dice: r.dice, as: n.name, ...(U.privOf?.() || {}) })) };
  /* números de uma linha de tabela que a fórmula da rolagem pode usar */
  SH.rowExtra = (c: Solto, cs: Solto, r: Solto) => { const ex: Solto = {}; for (const z of cs) if (z.type === 'num' || z.type === 'check') ex[z.id] = +r[z.id] || 0; else if (z.type === 'atributo') ex[z.id] = r[z.id] ? E.stat(S.world(), S.chars[c.id] || c, 'attr:' + r[z.id]) : 0; return ex };
  /* tudo que a ficha deixa rolar, para os favoritos da barra. Linhas de tabela pelo número da linha */
  SH.quickList = (c: Solto, gm: Solto) => {
    const md = E.sheetOf(S.camp, c), l = []; for (const q of md?.sections || []) if (q.kind === 'campos') for (const x of q.fields || []) {
      if (x.gm && !gm) continue;
      if (x.type === 'rolar') l.push({ k: 'f:' + x.id, n: x.label || 'Rolar', f: x.roll || '1d20' }); else if ((x.type === 'num' || x.type === 'calc') && x.roll) l.push({ k: 'f:' + x.id, n: x.label || 'Rolar', f: x.roll });
      else if (x.type === 'tabela') { const cs = x.cols || [], t = cs.find((z: Solto) => z.type === 'texto'), rc = cs.filter((z: Solto) => z.type === 'rolar'), rows = c.fields?.[x.id] || x.rows || []; rows.forEach((r: Solto, i: Solto) => { for (const z of rc) l.push({ k: 't:' + x.id + ':' + z.id + ':' + i, n: String((t && r[t.id]) || x.label || 'Linha ' + (i + 1)) + (rc.length > 1 ? ' (' + z.label + ')' : ''), f: z.f || '1d20', ex: () => SH.rowExtra(c, cs, r) }) }) }
    } return l
  };
  SH.fields = (c: Solto, sec: Solto, o: Solto) => {
    const w = o.world || S.world(), cols = E.clamp(+sec.cols || 2, 1, 4);
    const set = (k: Solto, v: Solto) => { if (o.demo) return; const n = S.chars[c.id]; if (n) S.patch('char', c.id, { fields: { ...n.fields, [k]: v } }) }, raw = (x: Solto) => c.fields?.[x.id];
    const roll = (lab: Solto, fm: Solto, extra?: Solto) => { if (o.demo) return U.toast('Na ficha, este botão rola ' + fm + '.'); SH.roll(c, lab, fm, extra) };
    const die = (x: Solto, extra?: Solto) => x.roll && btn('', () => roll(x.label, x.roll, extra), { c: 'sm ic', i: 'dado', t: 'Rolar ' + x.label + ': ' + x.roll });
    const one = (x: Solto) => {
      const id = o.pre + x.id, ro = !o.can, lab = x.label || '', wrap = (...k: Solto[]) => h('div', { class: 'fd', style: 'grid-column:span ' + Math.min(cols, +x.w || 1) }, ...k), L = (t: Solto) => h('label', { class: 'flb', htmlFor: id }, t);
      switch (x.type) {
        case 'titulo': return h('p', { class: 'fd ft', style: 'grid-column:1/-1' }, x.text || lab);
        case 'texto': return wrap(L(lab), h('input', { id, value: raw(x) ?? x.def ?? '', readOnly: ro, maxLength: 300, onchange: (e: Solto) => set(x.id, e.target.value) }));
        case 'area': return wrap(L(lab), h('textarea', { id, value: raw(x) ?? x.def ?? '', readOnly: ro, maxLength: 8000, onchange: (e: Solto) => set(x.id, e.target.value) }));
        case 'num': { const m = E.modSum(w, c, 'f:' + x.id), v = raw(x) ?? x.def ?? 0, t = E.fieldVal(w, c, x.id); return wrap(L(lab), h('span', { class: 'row nw', style: 'gap:4px' }, h('input', { id, type: 'number', step: 'any', value: v, readOnly: ro, onchange: (e: Solto) => set(x.id, e.target.value === '' ? 0 : +e.target.value) }), t !== +v && h('b', { title: m.why.join('\n') }, '= ' + num(t)), die(x))) }
        case 'calc': { const er = E.formulaError(x.f || '0', w.camp); return wrap(h('span', { class: 'flb' }, lab), h('span', { class: 'row nw', style: 'gap:6px' }, h('b', { class: 'fc', title: x.f }, er ? '?' : num(E.fieldVal(w, c, x.id))), die(x))) }
        case 'check': return wrap(h('label', { class: 'ck' }, h('input', { id, type: 'checkbox', checked: !!raw(x), disabled: ro, onchange: (e: Solto) => set(x.id, e.target.checked) }), lab));
        case 'lista': return wrap(L(lab), h('select', { id, disabled: ro, onchange: (e: Solto) => set(x.id, e.target.value) }, h('option', { value: '' }, '—'), ...String(x.opts || '').split(/\n|,/).map(q => q.trim()).filter(Boolean).map(q => h('option', { value: q, selected: (raw(x) ?? x.def) === q }, q))));
        case 'cont': { const v = E.fieldVal(w, c, x.id), base = +(raw(x) ?? x.def ?? 0) || 0, mx = E.fieldMax(w, c, x), go = (d: Solto) => set(x.id, E.clamp(base + d, 0, mx)); return wrap(h('span', { class: 'flb' }, lab), h('span', { class: 'row nw', style: 'gap:4px' }, !ro && btn('', () => go(-1), { c: 'sm ic', i: 'menos', t: 'Tirar 1 de ' + lab }), h('b', { class: 'fc' }, num(v) + (mx < Infinity ? '/' + num(mx) : '')), !ro && btn('', () => go(1), { c: 'sm ic', i: 'mais', t: 'Somar 1 em ' + lab })), mx < Infinity && (mx <= 12 ? h('span', { class: 'pips', style: '--c:' + M.rgba(x.color || '#6ea8fe', 1) }, ...Array.from({ length: mx }, (_, i) => h('i', { class: i < v ? 'on' : '' }))) : h('span', { class: 'pg', style: '--c:' + M.rgba(x.color || '#6ea8fe', 1) }, h('i', { style: 'width:' + E.clamp(100 * v / mx, 0, 100) + '%' })))) }
        case 'rolar': return wrap(btn(lab || 'Rolar', () => roll(lab, x.roll || '1d20'), { i: 'dado', c: 'fb' }), h('small', {}, x.roll || '1d20'));
        case 'tabela': {
          const rows = raw(x) || x.rows || [], cs = x.cols || [], save = (r: Solto) => set(x.id, r), up = (i: Solto, k: Solto, v: Solto) => save(rows.map((r: Solto, j: Solto) => j === i ? { ...r, [k]: v } : r));
          return h('div', { class: 'fd', style: 'grid-column:1/-1' }, lab && h('span', { class: 'flb' }, lab), h('div', { class: 'scroll' }, h('table', { class: 'tb' }, h('thead', {}, h('tr', {}, ...cs.map((q: Solto) => h('th', { class: q.type }, q.label)), !ro && h('th', {}))), h('tbody', {}, ...rows.map((r: Solto, i: Solto) => h('tr', {}, ...cs.map((q: Solto) => { const cid = id + '_' + i + '_' + q.id; return h('td', { class: q.type }, q.type === 'check' ? h('input', { id: cid, type: 'checkbox', 'aria-label': q.label, checked: !!r[q.id], disabled: ro, onchange: (e: Solto) => up(i, q.id, e.target.checked) }) : q.type === 'atributo' ? h('select', { id: cid, 'aria-label': q.label, disabled: ro, onchange: (e: Solto) => up(i, q.id, e.target.value) }, h('option', { value: '' }, '—'), ...w.camp.attrs.map((a: Solto) => h('option', { value: a.id, title: a.name, selected: r[q.id] === a.id }, a.name.slice(0, 3)))) : q.type === 'rolar' ? btn('', () => { const t = cs.find((z: Solto) => z.type === 'texto'); roll((t && r[t.id]) || lab, q.f || '1d20', SH.rowExtra(c, cs, r)) }, { c: 'sm ic', i: 'dado', t: 'Rolar ' + q.label + ': ' + q.f }) : h('input', { id: cid, type: q.type === 'num' ? 'number' : 'text', step: 'any', 'aria-label': q.label, value: r[q.id] ?? '', readOnly: ro, onchange: (e: Solto) => up(i, q.id, q.type === 'num' ? +e.target.value || 0 : e.target.value) })) }), !ro && h('td', { class: 'rm' }, btn('', () => save(rows.filter((_: Solto, j: Solto) => j !== i)), { c: 'sm ic', i: 'x', t: 'Tirar linha' }))))))), !ro && h('div', { style: 'margin-top:6px' }, btn('Linha', () => save([...rows, {}]), { c: 'sm', i: 'mais' })))
        }
      }
      return null
    };
    const l = (sec.fields || []).filter((x: Solto) => o.gm || !x.gm).map(one).filter(Boolean); return l.length ? h('div', { class: 'fg', style: '--n:' + cols }, ...l) : h('small', {}, 'Sem campos nesta seção.')
  };

  /* ---------- modelos prontos para começar ---------- */
  const id = () => E.rid().slice(0, 6), T = (label: Solto, o?: Solto) => ({ id: E.slug(label), type: 'texto', label, ...o }), sys = (kind: Solto, o?: Solto) => ({ id: id(), kind, title: '', tab: '', ...o }), cam = (title: Solto, cols: Solto, fields: Solto, o?: Solto) => ({ id: id(), kind: 'campos', title, cols, fields, tab: '', ...o });
  const skills = (names: Solto, fm: Solto) => ({ id: 'pericias', type: 'tabela', label: '', cols: [{ id: 'nome', label: 'Perícia', type: 'texto' }, { id: 'treino', label: 'Treinada', type: 'check' }, { id: 'bonus', label: 'Bônus', type: 'num' }, { id: 'teste', label: 'Rolar', type: 'rolar', f: fm }], rows: names.map((n: Solto) => ({ nome: n, bonus: 0 })) });
  SH.PRESETS = [
    ['D&D 5e', 'Atributos de D&D, salvaguardas, as 18 perícias, magias e história, com abas.', () => {
      const s = root.DND_SHEET(), have = camp().attrs, used = taken(), map: Solto = {}, attrs = [];
      for (const [i, n] of root.DND_ATTRS) { const a = have.find((z: Solto) => same(z.name, n)); if (a) { map[i] = a.id; continue } let id = i, k = 2; while (used.has(id)) id = i + k++; used.add(id); map[i] = id; attrs.push({ id, name: n, k: E.rid() }) }
      for (const q of s.sections) { if (q.kind === 'atributos') q.only = root.DND_ATTRS.map(([i]: Solto) => map[i]); for (const x of q.fields || []) for (const r of x.rows || []) if (r.atributo) r.atributo = map[r.atributo] }
      return { sections: s.sections, attrs }
    }],
    ['Cópia da ficha simples', 'Todas as partes de sempre, para mudar a ordem, os nomes ou tirar o que não usa.', () => SH.STD.map((k: Solto) => sys(k, k === 'atributos' ? { edit: true } : null))],
    ['Aventura com perícias', 'Identidade, pontos de mana, perícias que rolam e abas separadas para combate e história.', () => [sys('retrato'), sys('vida', { tab: 'Combate' }), sys('nums', { tab: 'Combate' }), cam('Recursos', 2, [{ id: 'mana', type: 'cont', label: 'Mana', def: 10, max: '10', color: '#8fd6ff' }, { id: 'inspiracao', type: 'check', label: 'Inspiração' }], { tab: 'Combate' }), sys('acoes', { tab: 'Combate' }), sys('efeitos', { tab: 'Combate' }), sys('vars', { tab: 'Combate' }), sys('atributos', { tab: 'Perícias', edit: true }), cam('Perícias', 1, [skills(['Acrobacia', 'Atletismo', 'Enganação', 'Furtividade', 'Intuição', 'Investigação', 'Percepção', 'Persuasão', 'Sobrevivência'], '1d20+bonus+treino*2')], { tab: 'Perícias' }), cam('Quem é', 2, [T('Raça'), T('Classe'), T('Origem'), T('Divindade'), T('Aparência', { type: 'area', w: 2 }), T('História', { type: 'area', w: 2 })], { tab: 'História' }), sys('vantagens', { tab: 'História' }), sys('bolsa', { tab: 'Bolsa' }), sys('notas', { tab: 'Bolsa' })]],
    ['Investigação e horror', 'Sanidade, pistas e perícias em porcentagem.', () => [sys('retrato'), sys('vida'), cam('Estado', 3, [{ id: 'sanidade', type: 'cont', label: 'Sanidade', def: 50, max: '99', color: '#b792e8' }, { id: 'sorte', type: 'num', label: 'Sorte', def: 50, roll: '1d100' }, { id: 'abalado', type: 'check', label: 'Abalado' }]), cam('Quem é', 2, [T('Profissão'), T('Idade', { type: 'num', def: 30 }), T('Medo', { w: 2 })]), cam('Perícias', 1, [{ id: 'pericias', type: 'tabela', label: '', cols: [{ id: 'nome', label: 'Perícia', type: 'texto' }, { id: 'chance', label: '%', type: 'num' }, { id: 'teste', label: 'Rolar', type: 'rolar', f: '1d100' }], rows: ['Biblioteca', 'Escutar', 'Furtividade', 'Medicina', 'Ocultismo', 'Psicologia'].map(n => ({ nome: n, chance: 25 })) }]), cam('Pistas', 1, [{ id: 'pistas', type: 'tabela', label: '', cols: [{ id: 'pista', label: 'O que descobri', type: 'texto' }, { id: 'onde', label: 'Onde', type: 'texto' }], rows: [] }]), sys('acoes'), sys('bolsa'), sys('notas')]],
    ['Narrativa leve', 'Poucos números: conceito, vínculos e condições.', () => [sys('retrato'), cam('Conceito', 1, [T('Quem sou'), T('O que me complica'), T('O que eu quero')]), cam('Condições', 3, ['Cansado', 'Ferido', 'Com medo', 'Com raiva', 'Inspirado', 'Perdido'].map(n => ({ id: E.slug(n), type: 'check', label: n }))), cam('Vínculos', 1, [{ id: 'vinculos', type: 'tabela', label: '', cols: [{ id: 'com', label: 'Com quem', type: 'texto' }, { id: 'forca', label: 'Força', type: 'num' }, { id: 'por', label: 'Por quê', type: 'texto' }], rows: [] }]), sys('vida'), sys('acoes'), sys('notas')]],
    ['Em branco', 'Comece do nada e monte campo por campo.', () => [cam('Nova seção', 2, [])]]];

  /* ---------- lista e editor de modelos ---------- */
  const camp = () => S.camp;
  SH.list = () => {
    const m = D.open({
      float: true, key: 'sheets', title: 'Modelos de ficha', w: 600, draft: null, body: () => [h('p', {}, 'Monte a ficha do seu sistema: escolha as seções, crie campos, contas, tabelas e botões de rolagem. Os números viram nomes nas fórmulas de ataques e efeitos.'),
      f('Ficha dos personagens de jogador', (() => { const s = h('select', { id: 'shdef', onchange: (e: Solto) => S.setCamp({ settings: { ...camp().settings, sheet: e.target.value } }) }, h('option', { value: '' }, 'Ficha simples'), ...camp().sheets.map((x: Solto) => h('option', { value: x.id, selected: camp().settings?.sheet === x.id }, x.name))); return s })(), 'Vale para todos, menos quem tiver outra ficha escolhida em “Geral”.'),
      h('div', {}, ...camp().sheets.map((x: Solto) => { const n = (x.sections || []).reduce((a: Solto, q: Solto) => a + (q.fields?.length || 0), 0), u = Object.values<Solto>(S.chars).filter(c => E.sheetOf(camp(), c)?.id === x.id).length; return h('button', { type: 'button', class: 'li', onclick: () => SH.edit(x) }, ic('ficha'), h('span', { class: 't' }, h('b', {}, x.name), h('small', {}, (x.sections || []).length + ' seções, ' + n + ' campos, ' + (u === 1 ? '1 personagem usa' : u + ' personagens usam'))), ic('editar')) })), !camp().sheets.length && h('p', { class: 'note' }, 'Nenhum modelo ainda. Hoje todos usam a ficha simples.')], foot: () => btn('Criar modelo', SH.create, { c: 'go', i: 'mais' })
    }); m.live = true; return m
  };
  SH.create = () => { const m = D.open({ title: 'Começar de onde?', w: 560, draft: null, body: () => h('div', {}, ...SH.PRESETS.map(([n, d, mk]: Solto) => h('button', { type: 'button', class: 'li', onclick: () => { m.close(); const r = mk(); SH.edit({ id: '', name: n === 'Em branco' || n[0] === 'C' ? 'Minha ficha' : n, fill: true, ...(Array.isArray(r) ? { sections: r } : r) }) } }, ic('ficha'), h('span', { class: 't' }, h('b', {}, n), h('small', {}, d))))) }); return m };
  const uniq = (want: Solto, used: Solto) => { let b = E.slug(want).slice(0, 22) || 'campo'; if (/^d\d/.test(b) || /^\d/.test(b)) b = 'c_' + b; let i = b, n = 2; while (used.has(i)) i = b + n++; return i };
  /* nomes que um campo não pode repetir: atributos, variáveis e valores do sistema */
  const taken = (d?: Solto) => new Set<Solto>(E.names({ ...camp(), attrs: d?.attrs || camp().attrs, sheets: [] }).map((q: Solto) => q[0]));
  const same = (a: Solto, b: Solto) => E.slug(a || '') === E.slug(b || '');
  /* conjuntos de atributos de sistemas conhecidos */
  const SETS = [['D&D e Tormenta20', [['for', 'Força'], ['des', 'Destreza'], ['con', 'Constituição'], ['int', 'Inteligência'], ['sab', 'Sabedoria'], ['car', 'Carisma']]],
  ['Chamado de Cthulhu', [['for', 'Força'], ['con', 'Constituição'], ['tam', 'Tamanho'], ['des', 'Destreza'], ['apa', 'Aparência'], ['int', 'Inteligência'], ['pod', 'Poder'], ['edu', 'Educação']]],
  ['Vampiro', [['for', 'Força'], ['des', 'Destreza'], ['vig', 'Vigor'], ['car', 'Carisma'], ['man', 'Manipulação'], ['aut', 'Autocontrole'], ['int', 'Inteligência'], ['rac', 'Raciocínio'], ['det', 'Determinação']]]];
  /* quantas ações, efeitos, itens e fichas usam um atributo nas contas */
  const TXT = new Set<Solto>(['name', 'desc', 'notes', 'id', 'icon', 'art', 'img', 'label', 'title', 'text', 'who', 'type', 'dt', 'to', 'when', 'scope', 'color', 'mode', 'shape', 'kind', 'cur', 'unit']);
  const usesOf = (k: Solto) => {
    const re = new RegExp('(^|[^\\w])' + k + '([^\\w]|$)'), hit: Solto = (v: Solto, key: Solto) => typeof v === 'string' ? !TXT.has(key) && re.test(v) : Array.isArray(v) ? v.some(x => hit(x, key)) : !!v && typeof v === 'object' && Object.keys(v).some(q => hit(v[q], q)), c = camp();
    return [...c.actions, ...c.effects, ...c.traits, ...c.items, ...c.kinds, ...c.vars, ...Object.values<Solto>(S.chars).flatMap((q: Solto) => [...(q.actions || []), ...(q.auras || []), ...(q.inv || []), ...(q.traits || []).filter((t: Solto) => !t.ref)])].filter(x => hit(x, '')).length
  };
  /* escolher o que aparece numa seção: caixa para marcar, nome e ordem */
  const pick = (q: Solto, list: Solto, rf: Solto, p: Solto = {}) => {
    const now = () => { const ids = list.map((a: Solto) => a.id); return (q.only || p.def || ids).filter((i: Solto) => ids.includes(i)) }, on = now(), by = (i: Solto) => list.find((a: Solto) => a.id === i), put = (l: Solto) => { q.only = l; rf() };
    return h('div', { class: 'pk' }, ...[...on.map(by), ...list.filter((a: Solto) => !on.includes(a.id))].map(a => {
      const i = on.indexOf(a.id), extra = p.name?.(a); return h('div', { class: 'rr' + (i < 0 ? ' off' : '') }, h('label', { class: 'ck' }, h('input', { type: 'checkbox', id: 'pk' + q.id + a.id, checked: i >= 0, 'aria-label': 'Mostrar ' + (a.name || 'atributo novo'), onchange: (e: Solto) => put(e.target.checked ? [...now(), a.id] : now().filter((z: Solto) => z !== a.id)) }), !extra && h('span', {}, a.name)), extra, p.end?.(a),
        h('span', { class: 'row nw', style: 'gap:4px;margin-left:auto' }, btn('', () => { const l = now(), j = l.indexOf(a.id); l.splice(j - 1, 0, l.splice(j, 1)[0]); put(l) }, { c: 'sm ic' + (i > 0 ? '' : ' gh'), i: 'subir', t: 'Subir ' + (a.name || 'atributo novo') }), p.del?.(a)))
    }))
  };
  const each = (d: Solto, fn: Solto) => { for (const q of d.sections) for (const x of q.fields || []) fn(x, q) };
  SH.edit = (x: Solto) => {
    const isNew = !x.id, old = new Set<Solto>(), x0 = E.clone(camp().attrs); each(x, (q: Solto) => !isNew && old.add(q.id)); const draftCamp = (d: Solto) => ({ ...camp(), attrs: d.attrs || camp().attrs, sheets: [...camp().sheets.filter((s: Solto) => s.id !== d.id), { ...d, id: d.id || 'novo' }] });
    const bad = (d: Solto) => { const c = draftCamp(d); let e = ''; each(d, (q: Solto) => { const t = (v: Solto, extra?: Solto) => { const r = E.formulaError(v, extra ? { ...c, vars: [...(c.vars || []), ...extra.map((z: Solto) => ({ id: z.id, name: z.label }))] } : c); if (r && !e) e = (q.label || 'Campo') + ': ' + r }; if (q.type === 'calc') t(q.f || '0'); if (q.type === 'cont' && q.max) t(q.max); if (q.roll && ['num', 'calc', 'rolar', 'cont'].includes(q.type)) t(q.roll); if (q.type === 'tabela') for (const z of q.cols || []) if (z.type === 'rolar') t(z.f || '1d20', q.cols) }); return e };
    const form = (o: Solto, k: Solto, d: Solto, ph: Solto, extra?: Solto) => { const i = inp(o, k, { ph, on: () => v() }), er = h('small', { class: 'err' }), v = () => { const c = draftCamp(d); const e = o[k] ? E.formulaError(o[k], extra ? { ...c, vars: [...(c.vars || []), ...extra.map((z: Solto) => ({ id: z.id, name: z.label }))] } : c) : ''; er.textContent = e; er.hidden = !e }; v(); return h('span', { style: 'display:grid;gap:2px' }, i, er) };
    const field = (q: Solto, l: Solto, i: Solto, d: Solto, rf: Solto) => {
      const used = () => { const s = taken(d); each(d, (z: Solto) => z !== q && s.add(z.id)); return s }; const li = inp(q, 'label', { t: 'Nome do campo', ph: 'Nome do campo', len: 60, on: () => { if (!old.has(q.id) && q.label.trim()) { q.id = uniq(q.label, used()); code.textContent = q.id } } }), code = h('code', {}, q.id);
      const P = ({
        texto: () => f('Começa com', inp(q, 'def')), area: () => null, titulo: () => f('Texto', area(q, 'text')), num: () => [f('Começa com', inp(q, 'def', { num: 1 })), f('Rolar ao clicar', form(q, 'roll', d, 'nada, ou 1d20+' + q.id))], calc: () => [f('Conta', form(q, 'f', d, 'piso((forca-10)/2)')), f('Rolar ao clicar', form(q, 'roll', d, 'nada, ou 1d20+' + q.id))], cont: () => [f('Começa com', inp(q, 'def', { num: 1 })), f('Máximo', form(q, 'max', d, 'sem limite, ou nivel*4')), f('Cor', D.F.col(q, 'color'))], check: () => null, lista: () => f('Opções, uma por linha', area(q, 'opts', { ph: 'Baixa\nMédia\nAlta' })), rolar: () => f('O que rola', form(q, 'roll', d, '1d20+for')),
        tabela: () => h('div', { class: 'col', style: 'grid-column:1/-1' }, h('small', {}, 'Colunas. Numa coluna de rolagem, use os nomes das colunas de número, marcação e atributo da mesma linha.'), ...(q.cols = q.cols || []).map((z: Solto, j: Solto) => h('div', { class: 'rr' }, inp(z, 'label', { t: 'Nome da coluna', ph: 'Coluna', on: () => { if (!z.keep) { const s = new Set<Solto>(q.cols.filter((y: Solto) => y !== z).map((y: Solto) => y.id)); z.id = uniq(z.label || 'coluna', s) } } }), sel(z, 'type', Object.entries<Solto>(CT), rf, { t: 'Tipo da coluna' }), z.type === 'rolar' ? form(z, 'f', d, '1d20+bonus', q.cols) : h('small', {}, z.id), D.F.delb(q.cols, j, rf))), h('div', {}, btn('Coluna', () => { const s = new Set<Solto>(q.cols.map((y: Solto) => y.id)); q.cols.push({ id: uniq('coluna', s), label: '', type: 'texto' }); rf() }, { c: 'sm', i: 'mais' })))
      } as Solto)[q.type]?.();
      return h('div', { class: 'st' }, h('div', { class: 'row nw' }, h('span', { style: 'flex:1.4' }, li), h('span', { style: 'flex:1' }, sel(q, 'type', Object.entries<Solto>(TYPES), rf, { t: 'Tipo do campo' })), i > 0 && btn('', () => { l.splice(i - 1, 0, l.splice(i, 1)[0]); rf() }, { c: 'sm ic', i: 'subir', t: 'Subir' }), D.F.delb(l, i, rf)), h('div', { class: 'gf' }, ...[P].flat().filter(Boolean)),
        h('div', { class: 'row' }, !['tabela', 'titulo'].includes(q.type) && h('span', { class: 'row nw' }, h('small', {}, 'Largura'), sel(q, 'w', [[1, '1 coluna'], [2, '2 colunas'], [3, '3 colunas'], [4, 'a linha toda']], null, { num: 1, t: 'Largura', req: 1 })), chk(q, 'gm', 'Só o mestre vê'), ['num', 'calc', 'cont', 'check'].includes(q.type) && h('small', {}, 'Nas fórmulas: ', code)))
    };
    /* atributos: valem para a campanha toda; cada seção escolhe quais mostra */
    const freeId = (d: Solto, a: Solto, want: Solto) => { const s = taken({ attrs: d.attrs.filter((z: Solto) => z !== a) }); each(d, (z: Solto) => s.add(z.id)); for (const i of E.sheetIndex(camp()).all.keys()) s.add(i); return uniq(want || 'atributo', s) };
    const attrSec = (q: Solto, d: Solto, rf: Solto) => {
      const swap = (a: Solto, b: Solto) => { for (const z of d.sections) if (z.only && z.kind === 'atributos') z.only = z.only.map((i: Solto) => i === a ? b : i) }, drop = (a: Solto) => { d.attrs = d.attrs.filter((z: Solto) => z !== a); for (const z of d.sections) if (z.only && z.kind === 'atributos') z.only = z.only.filter((i: Solto) => i !== a.id); rf() }, now = () => q.only || d.attrs.map((a: Solto) => a.id);
      const mk = (name: Solto, want: Solto, pre?: Solto) => { const a = { id: '', name, k: E.rid(), pre }; a.id = freeId(d, a, want || name); d.attrs.push(a); return a };
      return [pick(q, d.attrs, rf, {
        name: (a: Solto) => { const cd = h('code', { title: 'Nome para usar nas fórmulas' }, a.id), i = inp(a, 'name', { t: 'Nome do atributo', ph: 'Nome do atributo', len: 40, on: () => { if (a.k && !a.pre) { const n = freeId(d, a, a.name.trim()); swap(a.id, n); a.id = n; cd.textContent = n } } }); i.id = 'an' + q.id + (a.k || a.id); return h('span', { class: 'an' }, i, cd) },
        del: (a: Solto) => d.attrs.length > 1 && btn('', () => { if (a.k) return drop(a); const n = usesOf(a.id); D.ask('Apagar ' + a.name + ' da campanha?', (n ? (n === 1 ? '1 ataque, efeito ou item usa este atributo e vai' : n + ' ataques, efeitos ou itens usam este atributo e vão') + ' precisar de ajuste. ' : '') + 'Todas as fichas perdem este atributo quando você salvar o modelo. Para tirar só desta ficha, desmarque a caixa.', 'Apagar', () => drop(a)) }, { c: 'sm ic', i: 'x', t: 'Apagar ' + (a.name || 'atributo') + ' da campanha' })
      }),
      h('div', { class: 'row' }, btn('Criar atributo', () => { const l = now(), a = mk('', ''); q.only = [...l, a.id]; rf(); document.getElementById('an' + q.id + a.k)?.focus() }, { c: 'sm', i: 'mais' }), (() => { const t = { t: '' }, s = sel(t, 't', [['', 'Usar os atributos de…'], ...SETS.map((x, i) => [String(i), x[0]])], () => { if (!t.t) return; const l = (SETS[+t.t][1] as Solto).map(([i, n]: Solto) => (d.attrs.find((a: Solto) => same(a.name, n)) || mk(n, i, true)).id); q.only = l; const keep = new Set<Solto>(d.sections.flatMap((z: Solto) => z.kind === 'atributos' ? z.only || [] : [])); d.attrs = d.attrs.filter((a: Solto) => !a.pre || keep.has(a.id)); rf() }, { t: 'Usar os atributos de um sistema' }); s.style.width = 'auto'; return s })()),
      chk(q, 'edit', 'Preencher o valor na própria ficha'), h('small', {}, 'Mudar o nome vale para a campanha toda, e os ataques continuam funcionando. Desmarcar tira só desta ficha.')]
    };
    const what = (q: Solto, d: Solto, rf: Solto) => q.kind === 'atributos' ? attrSec(q, d, rf) : q.kind === 'vars' ? [camp().vars.length ? pick(q, camp().vars, rf) : h('small', {}, 'A campanha ainda não tem variáveis.'), h('div', {}, btn('Criar variável', () => D.variable(null, (v: Solto) => { if (q.only && v) q.only.push(v.id); rf() }), { c: 'sm', i: 'mais' })), h('small', {}, 'Cada uma só aparece em quem acumula essa variável.')] :
      q.kind === 'nums' ? [pick(q, SH.NUMS.map(([i, name]: Solto) => ({ id: i, name })), rf, { def: SH.NUMS.slice(0, 4).map((x: Solto) => x[0]), name: (a: Solto) => { const n = q.names || (q.names = {}), i = inp(n, a.id, { ph: a.name, t: 'Nome para ' + a.name, len: 20 }); i.id = 'nn' + q.id + a.id; return i } }), h('small', {}, 'Escreva outro nome se o seu sistema chama de outro jeito, como Defesa no lugar de CA.')] : null;
    const build = (d: Solto, rf: Solto) => [h('div', { class: 'g2' }, f('Nome do modelo', inp(d, 'name', { len: 50 })), h('div', { class: 'col', style: 'gap:0;align-content:end' }, chk(d, 'fill', 'O jogador preenche os campos'))),
    ...d.sections.map((q: Solto, i: Solto) => {
      const l = d.sections; q.fields = q.fields || []; return h('fieldset', {}, h('legend', {}, q.title || (q.kind === 'campos' ? 'Seção sem título' : SH.KINDS[q.kind])), h('div', { class: 'gf' }, f('Mostra', sel(q, 'kind', Object.entries<Solto>(SH.KINDS), () => { delete q.only; if (q.kind === 'atributos') q.edit = true; rf() })), q.kind !== 'retrato' && f('Título', inp(q, 'title', { len: 50, ph: q.kind === 'campos' ? '' : SH.KINDS[q.kind] })), f('Aba', inp(q, 'tab', { len: 24, ph: 'aparece em todas' })), q.kind === 'campos' && f('Colunas', sel(q, 'cols', [[1, '1'], [2, '2'], [3, '3'], [4, '4']], null, { num: 1, req: 1 }))),
        (w => w && h('div', { class: 'col' }, h('b', { class: 'flb' }, 'O que aparece'), ...w))(what(q, d, rf)),
        q.kind === 'campos' && h('div', { class: 'col' }, ...q.fields.map((x: Solto, j: Solto) => field(x, q.fields, j, d, rf)), h('div', { class: 'rr' }, (() => { const t = { t: '' }; const s = sel(t, 't', [['', 'Adicionar um campo'], ...Object.entries<Solto>(TYPES)], () => { if (!t.t) return; const s = taken(d); each(d, (z: Solto) => s.add(z.id)); q.fields.push({ id: uniq(t.t === 'cont' ? 'contador' : t.t === 'num' ? 'numero' : 'campo', s), type: t.t, label: '', w: 1, ...(t.t === 'cont' ? { def: 0, max: '10', color: '#6ea8fe' } : t.t === 'num' ? { def: 0 } : t.t === 'rolar' ? { roll: '1d20' } : t.t === 'tabela' ? { cols: [{ id: 'nome', label: 'Nome', type: 'texto' }, { id: 'bonus', label: 'Bônus', type: 'num' }, { id: 'teste', label: 'Rolar', type: 'rolar', f: '1d20+bonus' }], rows: [] } : {}) }); rf() }, { t: 'Adicionar um campo' }); s.style.flex = '0 1 250px'; s.style.fontWeight = '650'; return s })())),
        h('div', { class: 'row' }, i > 0 && btn('Subir seção', () => { l.splice(i - 1, 0, l.splice(i, 1)[0]); rf() }, { c: 'sm', i: 'subir' }), btn('Tirar seção', () => { l.splice(i, 1); rf() }, { c: 'sm', i: 'x' })))
    }),
    h('div', {}, btn('Adicionar seção', () => { d.sections.push({ id: id(), kind: 'campos', title: '', tab: '', cols: 2, fields: [] }); rf() }, { i: 'mais' }))];
    const view = (d: Solto) => { const c0 = Object.values<Solto>(S.chars).find(c => E.sheetOf(camp(), c)?.id === d.id) || S.chars[U.sel] || Object.values<Solto>(S.chars).find((c: Solto) => c.kind === 'pj') || E.newChar({ name: 'Exemplo' }), c = { ...c0, sheet: d.id || 'novo' }, w = { ...S.world(), camp: draftCamp(d), chars: { ...S.chars, [c.id]: c } }; return [h('p', { class: 'note' }, 'Prévia com ' + c.name + '. Aqui nada é gravado.'), h('div', { class: 'shv' }, U.sheetBody(c, { demo: true, world: w, model: { ...d, id: d.id || 'novo' } }))] };
    return D.open({
      float: true, key: 'sheet' + (x.id || ''), title: isNew ? 'Novo modelo de ficha' : 'Modelo: ' + x.name, w: 820, draft: E.clone({ ...x, attrs: [...camp().attrs, ...(x.attrs || []).filter((a: Solto) => !camp().attrs.some((z: Solto) => z.id === a.id))] }), tabs: [['Montar', build], ['Ver como fica', view]], check: (d: Solto) => !d.name.trim() ? 'Dê um nome ao modelo.' : !d.sections.length ? 'Adicione pelo menos uma seção.' : (() => { let n = ''; each(d, (q: Solto) => { if (!q.label?.trim() && !['tabela', 'titulo'].includes(q.type) && !n) n = 'Há um campo sem nome.' }); if (d.attrs.some((a: Solto) => !a.name.trim())) n = 'Há um atributo sem nome.'; return n || (bad(d) && 'Corrija a fórmula. ' + bad(d) + '.') })(),
      save: (d: Solto) => {
        d.name = d.name.trim();
        /* junta as mudanças de atributos com o que estiver na campanha agora */
        { const was = x0, cur = camp().attrs.filter((a: Solto) => d.attrs.some((z: Solto) => z.id === a.id) || !was.some((z: Solto) => z.id === a.id)).map((a: Solto) => { const n = d.attrs.find((z: Solto) => z.id === a.id), o = was.find((z: Solto) => z.id === a.id); return n && o && n.name !== o.name ? { ...a, name: n.name.trim() } : a }); for (const a of d.attrs) if (a.k && !cur.some((z: Solto) => z.id === a.id)) cur.push({ id: a.id, name: a.name.trim() }); if (JSON.stringify(cur) !== JSON.stringify(camp().attrs)) S.setCamp({ attrs: cur }); delete d.attrs }
        for (const q of d.sections) { if (q.names) for (const k in q.names) if (!String(q.names[k]).trim()) delete q.names[k]; if (q.names && !Object.keys(q.names).length) delete q.names } if (!d.id) d.id = 'f' + E.rid().slice(0, 6); each(d, (q: Solto) => { for (const z of q.cols || []) z.keep = true }); const l = camp().sheets.slice(), i = l.findIndex((q: Solto) => q.id === d.id); if (i >= 0) l[i] = d; else l.push(d); S.setCamp({ sheets: l }); if (isNew && !camp().settings?.sheet) setTimeout(() => D.ask('Usar “' + d.name + '” agora?', 'Ela passa a ser a ficha de todos os personagens de jogador. Vida, ações e o resto que já existe continua igual.', 'Usar para todos', () => S.setCamp({ settings: { ...camp().settings, sheet: d.id } }), 'Só guardar'), 50)
      },
      del: isNew ? null : () => { S.setCamp({ sheets: camp().sheets.filter((q: Solto) => q.id !== x.id), settings: { ...camp().settings, sheet: camp().settings?.sheet === x.id ? '' : camp().settings?.sheet || '' } }); for (const c of Object.values<Solto>(S.chars)) if ((c as Solto).sheet === x.id) S.patch('char', (c as Solto).id, { sheet: '' }) }
    })
  };
  /* opções para o campo “Modelo de ficha” na edição do personagem */
  SH.options = (c: Solto) => [['', 'padrão' + (c.kind === 'pj' && S.camp.settings?.sheet ? ' (' + (E.byId(S.camp.sheets, S.camp.settings.sheet)?.name || 'ficha simples') + ')' : ' (ficha simples)')], ['std', 'Ficha simples'], ...S.camp.sheets.map((s: Solto) => [s.id, s.name])];
}

/* Livros de regras: escritos aqui, montados com as regras da mesa ou em PDF. */
function vttLivros(root: Solto) {
  'use strict';
  const { S, E, M, U, D, h, ic, btn } = root, { f, inp, sel, chk, area, col } = D.F, B: Solto = root.B = {};
  const gm = () => U.gm && !U.view, safe = (u: Solto) => /^https:\/\//i.test(u) ? u : null;
  B.pages = (b: Solto) => Object.values<Solto>(S.pages).filter((p: Solto) => p.book === b.id).sort((x: Solto, y: Solto) => (x.ord || 0) - (y.ord || 0));
  const cover = B.cover = (b: Solto, cls?: Solto) => h('span', { class: 'fol ' + (cls || ''), style: '--p:' + M.rgba(b.color, 1) }, h('b', {}, b.name), h('img', { src: root.artUri(b.art || 'coruja', b.color), alt: '' }));

  /* ---------- texto com marcação leve, montado sem HTML ---------- */
  const inline: Solto = (t: Solto, o?: Solto) => {
    const out = [], re = /\*\*(.+?)\*\*|\*(.+?)\*|\[\[(.+?)\]\]|!\[([^\]]*)\]\(([^)\s]+)\)|\[([^\]]+)\]\((https:\/\/[^)\s]+)\)/g; let i = 0, m;
    while ((m = re.exec(t))) {
      if (m.index > i) out.push(t.slice(i, m.index)); i = re.lastIndex;
      if (m[1]) out.push(h('b', {}, ...inline(m[1], o))); else if (m[2]) out.push(h('i', {}, ...inline(m[2], o)));
      else if (m[3]) { const fm = m[3].trim(), er = E.formulaError(fm); out.push(er ? '[[' + fm + ']]' : h('button', { type: 'button', class: 'dr', title: 'Rolar ' + fm, onclick: () => B.roll(fm) }, ic('dado'), fm)) }
      else if (m[5]) { const u = /^(data:image\/|[\w-]{8,}$)/.test(m[5]) ? S.imgUrl(m[5]) : null; if (u && root.REDE && /^arq-/.test(m[5])) { const im = h('img', { alt: m[4] || '' }); root.REDE.img(m[5]).then((q: Solto) => { if (q) im.src = q; else im.alt = 'Figura indisponível' }); out.push(h('figure', {}, im, m[4] && h('figcaption', {}, m[4]))) } else if (u) out.push(h('figure', {}, h('img', { src: u, alt: m[4] || '', loading: 'lazy' }), m[4] && h('figcaption', {}, m[4]))) }
      else if (m[7] && safe(m[7])) out.push(h('a', { href: m[7], target: '_blank', rel: 'noopener noreferrer' }, m[6]))
    }
    if (i < t.length) out.push(t.slice(i)); return out
  };
  B.roll = (fm: Solto) => { const c = S.chars[U.sel] && U.can(S.chars[U.sel]) ? S.chars[U.sel] : null, r = E.freeRoll(S.world(), c, fm); if (r.err) return U.toast(r.err); U.playRoll(S.addLog({ k: 'roll', f: fm, total: r.total, dice: r.dice, as: c?.name || null, ...(U.privOf?.() || {}) })) };
  B.md = (text: Solto) => {
    const L = String(text || '').replace(/\r/g, '').split('\n'), out = []; let i = 0; const blank = (s: Solto) => !s.trim();
    while (i < L.length) {
      const s = L[i]; if (blank(s)) { i++; continue } let m;
      if ((m = /^(#{1,4})\s+(.*)$/.exec(s))) { out.push(h(m[1].length <= 2 ? 'h3' : 'h4', {}, ...inline(m[2]))); i++ }
      else if (/^\s*(---|\*\*\*)\s*$/.test(s)) { out.push(h('hr', {})); i++ }
      else if (/^\s*\|/.test(s)) { const rows = []; while (i < L.length && /^\s*\|/.test(L[i])) { const c = L[i].trim().replace(/^\||\|$/g, '').split('|').map(q => q.trim()); if (!c.every(q => /^:?-+:?$/.test(q))) rows.push(c); i++ } if (rows.length) out.push(h('div', { class: 'scroll' }, h('table', { class: 'tb' }, h('thead', {}, h('tr', {}, ...rows[0].map(q => h('th', {}, ...inline(q))))), h('tbody', {}, ...rows.slice(1).map(r => h('tr', {}, ...r.map(q => h('td', {}, ...inline(q))))))))) }
      else if (/^\s*>/.test(s)) { const q = []; while (i < L.length && /^\s*>/.test(L[i])) q.push(L[i++].replace(/^\s*>\s?/, '')); out.push(h('blockquote', {}, ...B.md(q.join('\n')))) }
      else if (/^\s*([-*•]|\d+[.)])\s+/.test(s)) { const num = /^\s*\d/.test(s), li = []; while (i < L.length && /^\s*([-*•]|\d+[.)])\s+/.test(L[i])) li.push(L[i++].replace(/^\s*([-*•]|\d+[.)])\s+/, '')); out.push(h(num ? 'ol' : 'ul', {}, ...li.map(q => h('li', {}, ...inline(q))))) }
      else { const q = []; while (i < L.length && !blank(L[i]) && !/^(#{1,4}\s|\s*[|>]|\s*([-*•]|\d+[.)])\s)/.test(L[i])) q.push(L[i++]); if (!q.length) q.push(L[i++]); out.push(h('p', {}, ...q.flatMap((z, k) => k ? [h('br', {}), ...inline(z)] : inline(z)))) }
    }
    return out
  };

  /* ---------- capítulos que se atualizam sozinhos com as regras da mesa ---------- */
  const modT = (c: Solto, m: Solto) => (E.statList(c).find((s: Solto) => s[0] === m.s)?.[1] || m.s) + ' ' + (m.op === '=' ? '= ' : m.v >= 0 || typeof m.v === 'string' ? '+' : '') + m.v + (m.op === '%' ? '%' : '') + (m.conds?.list?.length ? ' (só quando: ' + m.conds.list.map((q: Solto) => E.condText(c, q)).join(m.conds.mode === 'any' ? ' ou ' : ' e ') + ')' : '');
  const trigT = (c: Solto, t: Solto) => (+t.per > 1 ? 'A cada ' + t.per + ' ' + E.eventText(t.on) : (x => x[0].toUpperCase() + x.slice(1))(E.eventOne(t.on))) + ': ' + (t.blocks || []).map((b: Solto) => E.stepText(c, b)).join(', ') + (t.once ? ' (1 vez por ' + t.once + ')' : '');
  const FL: Solto = { stun: 'perde o turno', root: 'não sai do lugar', silence: 'não usa magia', taunt: 'só ataca quem aplicou', invisible: 'fica invisível para inimigos', undying: 'não cai abaixo de 1 de vida', semreac: 'inimigos não reagem a ele' };
  const item = (icon: Solto, color: Solto, name: Solto, lines: Solto) => h('div', { class: 'ru' }, h('span', { class: 'ri', style: color ? 'background:' + M.rgba(color, 1) + ';color:#0b1120' : '' }, ic(icon)), h('div', {}, h('h4', {}, name), ...lines.filter(Boolean).map((l: Solto) => h('p', {}, l))));
  B.AUTO = {
    vars: ['Variáveis', (c: Solto) => c.vars.map((v: Solto) => item('ciclo', v.color, v.name, [v.desc, (v.rules || []).map(E.ruleText).join('. ') + ((v.rules || []).length ? '.' : ''), (v.max !== '' && v.max != null ? 'Máximo ' + v.max + '. ' : '') + 'Volta ao início: ' + (E.resetOpts(c).find((o: Solto) => o[0] === (v.reset || 'combate'))?.[1] || 'nunca') + '.']))],
    effects: ['Efeitos', (c: Solto) => c.effects.map((e: Solto) => item(e.icon || 'veneno', e.color, e.name, [e.desc, (e.good ? 'Bom. ' : 'Ruim. ') + (e.rounds ? 'Dura ' + e.rounds + (e.rounds > 1 ? ' rodadas. ' : ' rodada. ') : '') + (e.stack ? 'Acumula até ' + (e.maxStacks || 5) + '.' : ''), [...(e.mods || []).map((m: Solto) => modT(c, m)), ...Object.keys(e.flags || {}).filter(k => e.flags[k]).map(k => FL[k])].join(', '), ...(e.triggers || []).map((t: Solto) => trigT(c, t)), e.end && 'Acaba ao passar num teste de ' + (E.byId(c.attrs, e.end.attr)?.name || '') + ' CD ' + e.end.dc + ' no fim do turno.']))],
    traits: ['Vantagens e desvantagens', (c: Solto) => c.traits.map((t: Solto) => item(t.good === false ? 'quebra' : 'estrela', t.good === false ? '#d8cdbd' : '#f2c65a', t.name, [t.good === false ? 'Desvantagem.' : 'Vantagem.', t.desc, !t.desc && [...(t.mods || []).map((m: Solto) => modT(c, m)), ...(t.triggers || []).map((q: Solto) => trigT(c, q))].join('. ')]))],
    actions: ['Habilidades', (c: Solto) => c.actions.map((a: Solto) => item(a.icon || 'espada', '', a.name, [a.desc, E.actionText(c, a) + '. ' + (a.steps || []).map((s: Solto) => E.stepText(c, s)).join(', ') + '.']))],
    items: ['Itens', (c: Solto) => c.items.map((i: Solto) => item(i.icon || 'mochila', '', i.name, [i.desc || (i.mods || []).map((m: Solto) => modT(c, m)).join(', '), 'Custa ' + i.price + ' ' + (E.byId(c.currencies, i.cur)?.name.toLowerCase() || '') + '.']))],
    kinds: ['Terrenos e blocos', (c: Solto) => c.kinds.filter((k: Solto) => !k.off).map((k: Solto) => item('bloco', k.color, k.tile ? 'Piso: ' + k.name : k.name, [[k.solid && 'impede a passagem', k.opaque && 'tapa a visão', k.slow && 'custa o dobro para andar', k.light && 'ilumina ' + k.light + ' casas'].filter(Boolean).join(', '), k.onEnter?.length && 'Quem entra: ' + k.onEnter.map((b: Solto) => E.stepText(c, b)).join(', '), k.onTurn?.length && 'Quem começa o turno em cima: ' + k.onTurn.map((b: Solto) => E.stepText(c, b)).join(', ')]))],
    rests: ['Descansos', (c: Solto) => E.restList(c).map((r: Solto) => item('cama', '', r.name, [r.desc, E.restText(c, r)[0].toUpperCase() + E.restText(c, r).slice(1) + '.', r.free ? 'Pode usar sem pedir ao mestre.' : '']))],
    base: ['Atributos, dados e distância', (c: Solto) => { const hp = E.pool(c, 'hit'), tp = E.pool(c, 'test'), m = E.metricDef({ camp: c, scenes: S.scenes }, c.scene); return [h('ul', {}, h('li', {}, h('b', {}, 'Atributos: '), c.attrs.map((a: Solto) => a.name).join(', ')), h('li', {}, h('b', {}, 'Ataque: '), hp.n + 'd' + hp.d + ' + bônus contra a CA'), h('li', {}, h('b', {}, 'Testes e iniciativa: '), tp.n + 'd' + tp.d + ' + atributo contra a dificuldade'), h('li', {}, h('b', {}, 'Tipos de dano: '), c.dtypes.map((a: Solto) => a.name).join(', ')), h('li', {}, h('b', {}, 'Moedas: '), c.currencies.map((a: Solto) => a.name).join(', ')), h('li', {}, h('b', {}, 'Distância: '), 'cada casa mede ' + String(c.cell).replace('.', ',') + ' ' + c.unit + ', contada como ' + m.name + '. ' + (m.desc || '')))] }]
  };

  /* ---------- leitor ---------- */
  B.open = (id: Solto, o: Solto = {}) => {
    const b = S.books[id]; if (!b) return U.toast('Este livro não existe mais.'); const st = o.st || { page: o.page || null, pg: +o.pg || 1, q: '', z: 1, only: !b.shared && !gm() ? (o.page || 'pdf') : null };
    const m = D.open({ float: true, key: 'book' + id, cls: 'bk', size: [880, 640], title: b.name, w: 880, draft: null, body: (_: Solto, rf: Solto) => reader(S.books[id], st, rf) }); m.book = id; if (o.page && o.page !== st.page || o.pg) { st.page = o.page || st.page; st.pg = +o.pg || st.pg } if (m.st && m.st !== st) { Object.assign(m.st, { page: o.page || m.st.page, pg: +o.pg || m.st.pg }); m.refresh() } else m.st = st; return m
  };
  const strip = (t: Solto) => E.slug(t).replace(/_/g, ' ');
  function reader(b: Solto, st: Solto, rf: Solto) {
    if (!b) return h('p', {}, 'Este livro foi apagado.'); const G = gm(); if (b.pdf) return pdfView(b, st, rf);
    const ps = B.pages(b).filter((p: Solto) => (G || !p.hide) && (!st.only || p.id === st.only)), q = st.q.trim() ? strip(st.q).trim() : '', txt = (p: Solto) => strip(p.name + ' ' + (p.text || '') + ' ' + (p.kind === 'auto' ? B.AUTO[p.auto]?.[1](S.camp).map((n: Solto) => n.textContent).join(' ') : ''));
    if (!ps.some((p: Solto) => p.id === st.page)) st.page = ps[0]?.id; const p = ps.find((x: Solto) => x.id === st.page), i = ps.indexOf(p), go = (k: Solto) => { st.page = k; st.top = true; rf() };
    const nav = h('nav', { class: 'bn', 'aria-label': 'Capítulos' }, !st.only && h('input', { type: 'search', id: 'bq' + b.id, placeholder: 'Procurar no livro', 'aria-label': 'Procurar no livro', value: st.q, oninput: (e: Solto) => { st.q = e.target.value; rf() } }), h('div', { class: 'bl' }, ...ps.filter((x: Solto) => !q || txt(x).includes(q)).map((x: Solto) => h('button', { type: 'button', 'aria-current': x === p ? 'page' : null, onclick: () => go(x.id) }, x.name, x.hide && ic('oculto'))), q && !ps.some((x: Solto) => txt(x).includes(q)) && h('small', {}, 'Nada encontrado.')),
      G && !S.readonly && h('div', { class: 'col', style: 'gap:5px' }, btn('Capítulo', () => B.pageEd(b, null, (k: Solto) => go(k)), { c: 'sm', i: 'mais' }), btn('Dados do livro', () => B.edit(b), { c: 'sm', i: 'editar' })));
    const main = h('article', { class: 'bt', id: 'bt' + b.id, tabIndex: 0 }, ...(p ? [h('h2', {}, p.name), G && h('div', { class: 'row bg' }, btn('Mostrar aos jogadores', () => B.show(b, { page: p.id }), { c: 'sm go', i: 'vigia' }), !S.readonly && btn('Editar', () => B.pageEd(b, p), { c: 'sm', i: 'editar' }), !S.readonly && i > 0 && btn('Subir', () => { const a = ps[i - 1]; S.patch('page', p.id, { ord: a.ord - (i > 1 ? (a.ord - ps[i - 2].ord) / 2 : 1) }) }, { c: 'sm', i: 'subir' }), !S.readonly && btn(p.hide ? 'Liberar capítulo' : 'Esconder capítulo', () => S.patch('page', p.id, { hide: !p.hide }), { c: 'sm', i: p.hide ? 'vigia' : 'oculto' })), ...B.md(p.text), ...(p.kind === 'auto' ? B.AUTO[p.auto]?.[1](S.camp) || [] : []), p.kind === 'auto' && !B.AUTO[p.auto]?.[1](S.camp).length && h('p', { class: 'note' }, 'Nada criado ainda nas regras da mesa.'),
    h('div', { class: 'row', style: 'margin-top:22px' }, i > 0 && btn(ps[i - 1].name, () => go(ps[i - 1].id), { i: 'esq' }), h('span', { class: 'sp' }), i < ps.length - 1 && btn(ps[i + 1].name, () => go(ps[i + 1].id), { i: 'dir' }))] : [h('p', { class: 'note' }, G ? 'Este livro ainda não tem capítulos. Crie o primeiro ao lado.' : 'O mestre ainda não escreveu nada aqui.')]));
    if (st.top) { st.top = false; setTimeout(() => { main.scrollTop = 0 }) } else { const old = document.getElementById('bt' + b.id), y = old?.scrollTop || 0; if (y) setTimeout(() => { main.scrollTop = y }) }
    return [nav, main]
  }

  /* ---------- PDF ---------- */
  const V = '6.2.108', CDN = 'https://cdn.jsdelivr.net/npm/pdfjs-dist@' + V + '/legacy/build/'; let lib: Solto = null; const docs = new Map<Solto, Solto>();
  const load = () => lib || (lib = (async () => { const [p] = await Promise.all([import(CDN + 'pdf.min.mjs'), import(CDN + 'pdf.worker.min.mjs')]); return p })().catch(e => { lib = null; throw e }));
  const pdf = (id: Solto) => { if (!docs.has(id)) docs.set(id, (async () => { const [p, data] = await Promise.all([load(), S.getFile(id)]); return p.getDocument({ data, isEvalSupported: false }).promise })().catch(e => { docs.delete(id); throw e })); return docs.get(id) };
  let seq = 0; function pdfView(b: Solto, st: Solto, rf: Solto) {
    const G = gm(), box = h('div', { class: 'pv', id: 'bt' + b.id, tabIndex: 0 }, h('p', { class: 'note' }, 'Abrindo o PDF')), my = ++seq, n = h('span', {}, '');
    const go = (k: Solto) => { st.pg = Math.max(1, Math.min(st.max || 9999, k || 1)); rf() };
    const bar = h('div', { class: 'pb row' }, btn('', () => go(st.pg - 1), { c: 'sm ic', i: 'esq', t: 'Página anterior' }), h('input', { type: 'number', id: 'pg' + b.id, min: 1, value: st.pg, 'aria-label': 'Página', onchange: (e: Solto) => go(+e.target.value) }), n, btn('', () => go(st.pg + 1), { c: 'sm ic', i: 'dir', t: 'Próxima página' }), btn('', () => { st.z = Math.max(.5, st.z / 1.25); rf() }, { c: 'sm ic', i: 'menos', t: 'Diminuir' }), btn('', () => { st.z = Math.min(4, st.z * 1.25); rf() }, { c: 'sm ic', i: 'mais', t: 'Aumentar' }), h('span', { class: 'sp' }), G && btn('Mostrar esta página', () => B.show(b, { pg: st.pg }), { c: 'sm go', i: 'vigia' }), G && !S.readonly && btn('', () => B.edit(b), { c: 'sm ic', i: 'editar', t: 'Dados do livro' }));
    setTimeout(async () => { try { const d = await pdf(b.pdf); if (my !== seq && !box.isConnected) return; st.max = d.numPages; st.pg = Math.min(st.pg, d.numPages); n.textContent = 'de ' + d.numPages; const pg = await d.getPage(st.pg); if (!box.isConnected) return; const w = Math.max(240, box.clientWidth - 24) * st.z, v0 = pg.getViewport({ scale: 1 }), k = w / v0.width, r = Math.min(2, devicePixelRatio || 1), v = pg.getViewport({ scale: k * r }), c = h('canvas', { 'aria-label': 'Página ' + st.pg + ' de ' + b.name, role: 'img' }); c.width = v.width; c.height = v.height; c.style.width = w + 'px'; await pg.render({ canvasContext: c.getContext('2d'), canvas: c, viewport: v }).promise; if (box.isConnected) box.replaceChildren(c) } catch (e) { if (box.isConnected) box.replaceChildren(h('p', { class: 'note' }, 'Não consegui abrir o PDF. Confira a conexão e tente de novo. Se só você não consegue, peça ao mestre para enviar as páginas como imagens num livro escrito.'), btn('Tentar de novo', rf)) } }, 0);
    return [h('div', { class: 'pw' }, bar, box)]
  }

  /* ---------- mostrar na tela de todos ---------- */
  B.show = (b: Solto, o: Solto) => { S.addLog({ k: 'book', book: b.id, x: b.name + (o.page ? ': ' + (S.pages[o.page]?.name || '') : ', página ' + o.pg), page: o.page || null, pg: o.pg || null }); U.toast(S.mode === 'db' ? 'Aberto na tela dos jogadores.' : 'Os jogadores veriam esta página agora.') };
  B.got = (e: Solto) => B.open(e.book, { page: e.page, pg: e.pg });

  /* ---------- criar e editar ---------- */
  const look = (d: Solto, rf: Solto) => [h('div', { class: 'g2' }, f('Nome', inp(d, 'name', { len: 80 })), f('Cor da capa', col(d, 'color'))), f('Descrição', inp(d, 'desc')), h('div', { class: 'icp' }, ...root.ART_LIST.map((n: Solto) => h('button', { type: 'button', class: 'a', title: root.ART_NAMES[n], 'aria-label': root.ART_NAMES[n], 'aria-pressed': String(d.art === n), onclick: () => { d.art = n; rf() } }, h('span', { class: 'disc', style: 'background:' + M.rgba(d.color, 1) }, h('img', { src: root.artUri(n, d.color), alt: '' })))))]; B.look = look;
  B.edit = (b: Solto) => D.open({ float: true, key: 'be' + b.id, title: 'Livro: ' + b.name, w: 560, draft: E.clone(b), check: (x: Solto) => x.name.trim() ? '' : 'Dê um nome ao livro.', save: (x: Solto) => S.patch('book', b.id, { name: x.name.trim(), desc: x.desc || '', color: x.color, art: x.art, shared: !!x.shared }), del: () => { for (const p of B.pages(b)) S.del('page', p.id); S.del('book', b.id); D.stack.filter((m: Solto) => m.key === 'book' + b.id).forEach((m: Solto) => m.close()) }, delText: 'Apagar livro', body: (x: Solto, rf: Solto) => [...look(x, rf), chk(x, 'shared', 'Os jogadores podem abrir quando quiserem')] });
  B.pageEd = (b: Solto, p: Solto, then: Solto) => {
    const last = B.pages(b).at(-1); const d = p ? E.clone(p) : { id: 'p' + E.rid(), book: b.id, name: '', kind: 'texto', auto: 'vars', text: '', ord: (last?.ord || 0) + 1, hide: false }; let ta: Solto = null;
    const put = (a: Solto, z = '') => { if (!ta) return; const s = ta.selectionStart, e = ta.selectionEnd, t = ta.value.slice(s, e); ta.setRangeText(a + t + z, s, e, 'end'); if (!t && z) ta.selectionStart = ta.selectionEnd = s + a.length; d.text = ta.value; ta.focus() };
    const write = (x: Solto, rf: Solto) => [h('div', { class: 'g2' }, f('Título', inp(x, 'name', { len: 90 })), f('Conteúdo', sel(x, 'kind', [['texto', 'eu escrevo'], ['auto', 'tirado das regras da mesa']], rf))), x.kind === 'auto' && f('Quais regras', sel(x, 'auto', Object.entries<Solto>(B.AUTO).map(([k, v]: Solto) => [k, v[0]]), () => { if (!x.name.trim()) { x.name = B.AUTO[x.auto][0]; rf() } }, { req: 1 }), 'Este capítulo se atualiza sozinho quando você muda as regras.'),
    h('div', { class: 'row', style: 'gap:5px' }, btn('Título', () => put('\n## '), { c: 'sm' }), btn('Negrito', () => put('**', '**'), { c: 'sm' }), btn('Itálico', () => put('*', '*'), { c: 'sm' }), btn('Lista', () => put('\n- '), { c: 'sm' }), btn('Tabela', () => put('\n| Coluna | Coluna |\n| valor | valor |\n'), { c: 'sm' }), btn('Destaque', () => put('\n> '), { c: 'sm' }), btn('Dado', () => put('[[1d20+', '5]]'), { c: 'sm', i: 'dado' }), S.canUpload && h('label', { class: 'b sm' }, ic('subir'), 'Imagem', h('input', { type: 'file', accept: 'image/*', style: 'display:none', onchange: async (e: Solto) => { const q = e.target.files[0]; if (!q) return; U.toast('Enviando imagem'); try { const id = await S.upload(q, 1400, true); put('\n![](' + id + ')\n') } catch (x) { U.toast((x as Solto)?.message || 'Não consegui enviar a imagem.') } } }))),
    f(x.kind === 'auto' ? 'Texto de abertura' : 'Texto', (() => { ta = h('textarea', { id: 'pt' + x.id, value: x.text || '', maxLength: 120000, style: 'min-height:' + (x.kind === 'auto' ? 120 : 320) + 'px', oninput: (e: Solto) => { x.text = e.target.value } }); return ta })()), chk(x, 'hide', 'Só o mestre vê este capítulo')];
    return D.open({ float: true, title: p ? 'Capítulo: ' + p.name : 'Novo capítulo', w: 760, draft: d, tabs: [['Escrever', write], ['Ver como fica', (x: Solto) => h('div', { class: 'bt' }, h('h2', {}, x.name || 'Sem título'), ...B.md(x.text), ...(x.kind === 'auto' ? B.AUTO[x.auto]?.[1](S.camp) || [] : []))]], check: (x: Solto) => x.name.trim() ? '' : 'Dê um título ao capítulo.', save: (x: Solto) => { S.put('page', { ...x, name: x.name.trim() }); then?.(x.id) }, del: p ? () => S.del('page', p.id) : null })
  };
  /* texto solto vira capítulos: cada linha começada por # abre um novo */
  B.split = (t: Solto) => { const L = String(t).replace(/\r/g, '').split('\n'), out = []; let cur = null; for (const l of L) { const m = /^#\s+(.+)$/.exec(l); if (m) { cur = { name: m[1].trim().slice(0, 90), text: '' }; out.push(cur) } else { if (!cur) { if (!l.trim()) continue; cur = { name: 'Início', text: '' }; out.push(cur) } cur.text += l + '\n' } } return out.map(c => ({ ...c, text: c.text.trim().slice(0, 120000) })) };
  B.create = () => {
    const d = { name: 'Livro de regras', desc: '', art: 'coruja', color: '#9ec6e8', shared: true, how: 'regras', file: null };
    D.open({
      float: true, key: 'newbook', title: 'Novo livro', w: 580, draft: d, saveText: 'Criar livro', check: (x: Solto) => !x.name.trim() ? 'Dê um nome ao livro.' : ['pdf', 'txt'].includes(x.how) && !B.file ? 'Escolha o arquivo.' : '', onclose: () => { B.file = null }, body: (x: Solto, rf: Solto) => [h('div', {}, ...[['regras', 'Montar com as regras desta mesa', 'Capítulos de variáveis, efeitos, vantagens, itens e descansos, sempre atualizados.'], ['vazio', 'Escrever do zero', 'Você cria cada capítulo.'], ['txt', 'Importar um texto', 'Arquivo .txt ou .md. Cada linha começada por # vira um capítulo.'], ['pdf', 'Usar um PDF que já tenho', 'Os jogadores leem aqui mesmo, e você pode mostrar uma página para todos.']].map(([k, t, s]) => h('label', { class: 'li' }, h('input', { type: 'radio', name: 'how', checked: x.how === k, onchange: () => { x.how = k; B.file = null; rf() } }), h('span', { class: 't' }, h('b', {}, t), h('small', {}, s))))),
      ['pdf', 'txt'].includes(x.how) && h('div', { class: 'row' }, h('label', { class: 'b sm' }, ic('subir'), 'Escolher arquivo', h('input', { type: 'file', accept: x.how === 'pdf' ? 'application/pdf,.pdf' : '.txt,.md,text/plain,text/markdown', style: 'display:none', onchange: (e: Solto) => { B.file = e.target.files[0] || null; if (B.file && x.name === 'Livro de regras') x.name = B.file.name.replace(/\.\w+$/, '').slice(0, 80); rf() } })), h('span', {}, B.file ? B.file.name : 'Nenhum arquivo escolhido')),
      ...look(x, rf), chk(x, 'shared', 'Os jogadores podem abrir quando quiserem')],
      save: (x: Solto) => {
        const file = B.file, id = 'l' + E.rid(), b: Solto = { id, name: x.name.trim(), desc: x.desc, art: x.art, color: x.color, shared: x.shared, t: Date.now() }, pg = (name: Solto, ord: Solto, o: Solto) => S.put('page', { id: 'p' + E.rid(), book: id, name, ord, kind: 'texto', text: '', hide: false, ...o });
        (async () => {
          try {
            if (x.how === 'pdf') { const p = U.toast('Enviando o PDF', 90000); try { b.pdf = await S.putFile(file, 'application/pdf') } finally { p.remove() } } const t = x.how === 'txt' ? await file.text() : ''; S.put('book', b);
            if (x.how === 'regras') { pg('Como se joga', 1, { text: 'Escreva aqui o resumo do seu sistema.\n\n## Dados\n\nTeste assim: [[1d20+5]]' }); Object.entries<Solto>(B.AUTO).sort((a, q) => ((q[0] === 'base') as Solto) - ((a[0] === 'base') as Solto)).forEach(([k, v]: Solto, i) => pg(v[0], i + 2, { kind: 'auto', auto: k })) }
            if (x.how === 'txt') B.split(t).forEach((c: Solto, i: Solto) => pg(c.name, i + 1, { text: c.text })); B.open(id)
          } catch (e) { U.toast((e as Solto)?.message || 'Não consegui criar o livro.', 5000) }
        })()
      }
    })
  };

  /* ---------- aba Livros ---------- */
  B.list = () => { const G = gm(), l = Object.values<Solto>(S.books).filter((b: Solto) => G || b.shared).sort((a: Solto, b: Solto) => (a.t || 0) - (b.t || 0)); return h('div', { class: 'sec' }, h('h3', {}, 'Livros de regras'), l.length ? h('div', { class: 'shelf' }, ...l.map((b: Solto) => h('button', { type: 'button', title: 'Abrir ' + b.name, onclick: () => B.open(b.id) }, cover(b), !b.shared && h('small', {}, 'só o mestre')))) : h('p', {}, G ? 'Escreva as regras da sua mesa, monte um livro com o que você já criou ou envie um PDF.' : 'O mestre ainda não liberou nenhum livro.'), G && !S.readonly && h('div', {}, btn('Criar livro', B.create, { c: 'go', i: 'mais' }))) };
  B.quick = () => { const l = Object.values<Solto>(S.books).filter((b: Solto) => b.shared || gm()); return l.length === 1 ? B.open((l[0] as Solto).id) : U.openTab('diario') };
}

/* Gerenciador de campanhas: um cartão por campanha. */
function vttCampanhas(root: Solto) {
  'use strict';
  const { S, E, G, M, U, D, B, h, ic, btn } = root, { f, inp, sel, chk } = D.F, L: Solto = root.L = {}, $ = (i: string): Solto => document.getElementById(i);
  const PAPER = ['#6ea8fe', '#f2c65a', '#9ec6e8', '#8fb7a4', '#f0a267', '#c9b3e3', '#cbd5e1'];
  const names = (l: Solto) => l.map((p: Solto) => String(p.presence?.n || 'alguém').slice(0, 18));
  L.blank = () => { const c = root.BASE_RULES(), t = Array.from({ length: 18 }, (_, y) => Array.from({ length: 26 }, (_, x) => x > 2 && x < 23 && y > 2 && y < 15 ? 'p' : ' ').join('')); c.scene = 'sala'; return { camp: c, chars: [], notes: [], books: [], pages: [], scenes: [{ id: 'sala', name: 'Primeira sala', w: 26, h: 18, ambient: .3, tiles: t, img: null, walls: G.autoWalls(t), blocks: [], lights: [{ id: 'l1', x: 12.5, y: 8.5, bright: 4, dim: 9, color: '#ffcf87', flick: true, on: true }], grid: true }] } };
  /* só o que é regra: serve de base para uma campanha nova no mesmo sistema */
  const rulesOf = (d: Solto) => { const b = L.blank(), c = { ...d.camp }; for (const k of ['scene', 'name', 'by', 'gms', 'combat', 'pastas']) delete c[k]; return { ...b, camp: { ...b.camp, ...c, scene: 'sala' }, chars: d.chars.filter((q: Solto) => q.tpl), books: d.books, pages: d.pages } };
  const paper = (v: Solto) => h('div', { class: 'sw' }, ...PAPER.map(p => h('button', { type: 'button', title: 'Cor', 'aria-label': 'Cor ' + p, 'aria-pressed': String(v.color === p), style: 'padding:3px', onclick: (e: Solto) => { v.color = p; v._rf() } }, h('i', { style: 'background:' + p + ';width:28px;height:28px' }))));
  const look = (x: Solto, rf: Solto) => { Object.defineProperty(x, '_rf', { value: rf, enumerable: false, configurable: true }); return [h('div', { class: 'g2' }, f('Nome da campanha', inp(x, 'name', { len: 60 })), f('Descrição', inp(x, 'desc', { len: 160, ph: 'Terças à noite, nível 5' }))), h('div', { class: 'icp' }, ...root.ART_LIST.map((n: Solto) => h('button', { type: 'button', class: 'a', title: root.ART_NAMES[n], 'aria-label': root.ART_NAMES[n], 'aria-pressed': String(x.art === n), onclick: () => { x.art = n; rf() } }, h('span', { class: 'disc', style: 'background:' + M.rgba(x.color, 1) }, h('img', { src: root.artUri(n, x.color), alt: '' }))))), paper(x)] };
  const seen = (x: Solto, rf: Solto) => [f('Quem vê esta campanha na lista', sel(x, 'vis', [['todos', 'todos na mesa'], ['lista', 'só quem eu marcar'], ['mestre', 'só os mestres, estou preparando']], rf, { req: 1 })), x.vis === 'lista' && h('div', { class: 'row' }, ...Object.values<Solto>(S.people).filter((p: Solto) => p.id !== S.me.id).map((p: Solto) => h('label', { class: 'ck' }, h('input', { type: 'checkbox', checked: (x.list || []).includes(p.id), onchange: (e: Solto) => { x.list = e.target.checked ? [...(x.list || []), p.id] : x.list.filter((q: Solto) => q !== p.id) } }), p.nick || 'Sem nome')), Object.values<Solto>(S.people).filter((p: Solto) => p.id !== S.me.id).length === 0 && h('small', {}, 'As pessoas aparecem aqui depois de abrir a mesa pela primeira vez.'))];

  /* ---------- criar ---------- */
  L.create = (from: Solto, src: Solto) => {
    const l = Object.values<Solto>(S.index).filter(m => S.visible(m) && S.masterOf(m)), d = { name: '', desc: '', art: 'coruja', color: PAPER[Object.keys(S.index).length % PAPER.length], vis: 'todos', list: [], how: from || (l.length ? 'vazia' : 'exemplo'), src: src || (l[0] as Solto)?.id || '' }; L.file = null; if (from === 'copia') { const m = S.index[src]; d.name = m.name + ' (cópia)'; d.art = m.art; d.color = m.color; d.desc = m.desc || '' }
    D.open({
      title: 'Nova campanha', w: 640, draft: d, saveText: 'Criar campanha', check: (x: Solto) => !x.name.trim() ? 'Dê um nome à campanha.' : x.how === 'arquivo' && !L.file ? 'Escolha o arquivo exportado.' : ['regras', 'copia'].includes(x.how) && !S.index[x.src] ? 'Escolha a campanha de origem.' : '',
      body: (x: Solto, rf: Solto) => [...look(x, rf), D.F.fs('Começar com', h('div', {}, ...[['exemplo', 'O exemplo pronto', 'Quatro heróis, uma mina escura, monstros, loja, livro e o Ciclo funcionando.'], ['vazia', 'Mesa vazia', 'Uma sala e as regras básicas.'], ...(l.length ? [['regras', 'As regras de outra campanha', 'Variáveis, efeitos, itens, fichas e livros, sem personagens nem cenas.'], ['copia', 'Uma cópia completa de outra', 'Tudo igual, para outro grupo jogar separado.']] : []), ['arquivo', 'Um arquivo exportado', 'O .json salvo pelo botão Exportar.']].map(([k, t, s]) => h('label', { class: 'li' }, h('input', { type: 'radio', name: 'como', checked: x.how === k, onchange: () => { x.how = k; rf() } }), h('span', { class: 't' }, h('b', {}, t), h('small', {}, s))))),
        ['regras', 'copia'].includes(x.how) && f('De qual campanha', sel(x, 'src', l.map((m: Solto) => [m.id, m.name]), null, { req: 1 })),
        x.how === 'arquivo' && h('div', { class: 'row' }, h('label', { class: 'b sm' }, ic('subir'), 'Escolher arquivo', h('input', { type: 'file', accept: '.json,application/json', style: 'display:none', onchange: async (e: Solto) => { const q = e.target.files[0]; if (!q) return; try { const j = JSON.parse(await q.text()); if (!j.mesa || !j.camp || !Array.isArray(j.chars) || !Array.isArray(j.scenes)) throw 0; L.file = j; if (!x.name.trim()) x.name = j.camp.name || ''; rf() } catch { U.toast('Este arquivo não é uma campanha exportada daqui.') } } })), h('span', {}, L.file ? 'Campanha “' + L.file.camp.name + '”' : 'Nenhum arquivo escolhido'))),
      S.mode === 'db' && D.F.fs('Quem vê', ...seen(x, rf).filter(Boolean))],
      save: (x: Solto) => { const file = L.file; busy('Montando a campanha'); (async () => { try { const data = x.how === 'exemplo' ? root.DEMO() : x.how === 'vazia' ? L.blank() : x.how === 'arquivo' ? file : x.how === 'copia' ? await S.fetch(x.src) : rulesOf(await S.fetch(x.src)); const id = await S.create({ name: x.name.trim(), desc: x.desc || '', art: x.art, color: x.color, vis: x.vis, list: x.list || [] }, data); L.enter(id) } catch (e) { busy(); U.toast((e as Solto)?.message || 'Não consegui criar a campanha.', 5000); L.draw() } })() }
    })
  };
  /* ---------- editar ---------- */
  L.edit = (m: Solto) => {
    const mine = S.masterOf(m), d = { ...E.clone(m), vis: m.vis || 'todos', list: m.list || [], gm: mine }; D.open({
      title: 'Campanha: ' + m.name, w: 620, draft: d, check: (x: Solto) => x.name.trim() ? '' : 'Dê um nome à campanha.',
      body: (x: Solto, rf: Solto) => [...look(x, rf), S.mode === 'db' && D.F.fs('Quem vê', ...seen(x, rf).filter(Boolean)), S.mode === 'db' && S.me.owner && m.by && m.by !== S.me.id && chk(x, 'gm', 'Também sou mestre desta campanha'), chk(x, 'arch', 'Guardar no baú (sai da lista principal)')],
      save: (x: Solto) => { S.editMeta(m.id, { name: x.name.trim(), desc: x.desc || '', art: x.art, color: x.color, vis: x.vis, list: x.list, arch: !!x.arch }); if (x.gm !== mine && m.by && m.by !== S.me.id) S.setGm(m.id, x.gm) },
      foot: (w: Solto) => [btn('Fazer uma cópia', () => { w.close(); L.create('copia', m.id) }, { i: 'copiar' })],
      del: () => { busy('Apagando a campanha'); S.drop(m.id).catch(() => U.toast('Não consegui apagar tudo. Tente de novo.')).finally(() => { busy(); L.draw() }) }, delText: 'Apagar campanha'
    })
  };

  /* ---------- a lista ---------- */
  const busy = L.busy = (t?: Solto) => { const a = $('app'); if (t) { a.dataset.loading = ''; $('load').querySelector('p').textContent = t; $('loadmsg').textContent = '' } else delete a.dataset.loading };
  const fol = (m: Solto) => {
    const here = S.inside(m.id), mine = S.masterOf(m), by = S.mode === 'local' ? '' : m.by ? S.people[m.by]?.nick : ''; return h('article', { class: 'cam' }, h('button', { type: 'button', class: 'cb', 'aria-label': 'Abrir ' + m.name, onclick: () => L.enter(m.id) }, B.cover(m)), h('p', {}, m.desc || ''),
      h('small', {}, [mine ? 'Você é mestre' : by ? 'Mestre: ' + by : '', here.length ? (here.length > 1 ? names(here).join(', ') + ' jogando agora' : names(here)[0] + ' está na mesa') : '', m.vis === 'mestre' ? 'em preparação' : ''].filter(Boolean).join('. ')),
      h('div', { class: 'row', style: 'justify-content:center;gap:5px' }, btn('Abrir', () => L.enter(m.id), { c: 'sm dk' }), (mine || S.me.owner) && !S.readonly && btn('', () => L.edit(m), { c: 'sm ic', i: 'editar', t: 'Editar ' + m.name })))
  };
  L.draw = () => {
    const el = $('lobby'); if (!el || S.cid) return; const l = Object.values<Solto>(S.index).filter(S.visible).sort((a: Solto, b: Solto) => (a.t || 0) - (b.t || 0)), on = l.filter((m: Solto) => !m.arch), arch = l.filter((m: Solto) => m.arch), can = !S.readonly;
    el.hidden = false; el.replaceChildren(...[h('header', {}, h('h1', {}, 'Campanhas'), h('span', { class: 'sp' }), S.me.nick && h('button', { type: 'button', class: 'b sm', title: 'Mudar meu nome', onclick: () => U.nick() }, S.me.nick), U.share(), S.mode === 'db' && root.REDE?.voltar?.()),
    S.status && h('p', { class: 'ls' }, S.status),
    on.length ? h('div', { class: 'line' }, ...on.map(fol), can && h('article', { class: 'cam' }, h('button', { type: 'button', class: 'cb', 'aria-label': 'Criar campanha', onclick: () => L.create() }, h('span', { class: 'fol new' }, ic('mais'), h('b', {}, 'Criar campanha'))), h('p', {}, 'Nova história, outro grupo ou outro sistema.'))) :
      h('div', { class: 'l0' }, h('img', { class: 'logo', src: root.logoUri(), alt: '' }), h('h2', {}, can ? 'Crie a primeira campanha' : 'Nada por aqui ainda'), h('p', {}, can ? 'Você pode ter várias ao mesmo tempo, cada uma com suas regras, fichas, cenas e jogadores.' : 'Quando o mestre criar uma campanha, ela aparece nesta lista.'), can && h('div', { class: 'row', style: 'justify-content:center' }, btn('Abrir com o exemplo', () => { busy('Montando a campanha'); S.create({ name: 'O ciclo de Pedra Preta', art: 'lobisomem', color: '#6ea8fe' }, root.DEMO()).then(L.enter).catch((e: Solto) => { busy(); U.toast(e?.message || 'Não consegui criar a campanha.') }) }, { c: 'dk' }), btn('Criar do meu jeito', () => L.create('vazia')))),
    arch.length > 0 && h('details', {}, h('summary', {}, 'No baú (' + arch.length + ')'), h('div', { class: 'line' }, ...arch.map(fol)))].filter(Boolean))
  };
  /* entrar e sair */
  L.enter = (id: Solto) => { if (!S.index[id]) return L.draw(); busy('Abrindo ' + S.index[id].name); $('lobby').hidden = true; hash('mesa-' + (id)); S.open(id) };
  L.leave = () => { U.shut(); S.close(); hash('campanhas'); busy(); L.draw(); document.title = 'ThifreVTT' };
  let own = ''; const hash = (v: Solto) => { own = '#' + v; try { if (location.hash !== own) location.hash = v } catch { } };
  const want = () => { const m = /^#mesa-([\w-]+)$/.exec(location.hash || ''); return m && S.index[m[1]] && S.visible(S.index[m[1]]) ? m[1] : null };
  addEventListener('hashchange', () => { if (location.hash === own || !S.idxReady) return; const id = want(); if (id && id !== S.cid) { if (S.cid) U.shut(); L.enter(id) } else if (!id && S.cid) L.leave() });
  /* primeira tela: a campanha do link, a que estava aberta antes, a única que existe ou a lista */
  L.route = (hot: Solto) => { const l = Object.values<Solto>(S.index).filter((m: Solto) => S.visible(m) && !m.arch), last = S.ls.get('mesa.ultima'), id = want() || (hot && S.index[hot] && hot) || (location.hash === '#campanhas' ? null : l.some((m: Solto) => m.id === last) && last) || (l.length === 1 && location.hash !== '#campanhas' ? (l[0] as Solto).id : null); if (id) L.enter(id); else { busy(); L.draw() } };
}

/* Dados 3D: sólidos de verdade girando num canvas por cima do mapa, sem biblioteca.
   O resultado já vem rolado: cada dado gira até parar com a face sorteada virada para quem olha. */
function vttDados(root: Solto) {
  'use strict';
  const D3: Solto = root.D3 = {}, $ = (i: string): Solto => document.getElementById(i), calm = matchMedia('(prefers-reduced-motion:reduce)');
  /* ligado ou desligado é escolha de cada pessoa, guardada só no navegador dela */
  D3.quer = () => !root.S.ls.get('mesa.dados')?.off; D3.muda = () => root.S.ls.set('mesa.dados', { off: D3.quer() });
  D3.on = () => !calm.matches && D3.quer() && !!$('dados');

  /* ---------- vetores e matrizes 3×3 (listas de linhas) ---------- */
  const dot = (a: Solto, b: Solto) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a: Solto, b: Solto) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], mul = (a: Solto, k: Solto) => a.map((x: Solto) => x * k), sub = (a: Solto, b: Solto) => a.map((x: Solto, i: Solto) => x - b[i]), unit = (a: Solto) => mul(a, 1 / (Math.hypot(...a) || 1));
  const ap = (m: Solto, v: Solto) => [dot(m[0], v), dot(m[1], v), dot(m[2], v)], mm = (a: Solto, b: Solto) => a.map((r: Solto) => [0, 1, 2].map(j => r[0] * b[0][j] + r[1] * b[1][j] + r[2] * b[2][j]));
  const rot = ([x, y, z]: Solto, a: Solto) => { const c = Math.cos(a), s = Math.sin(a), t = 1 - c; return [[t * x * x + c, t * x * y - s * z, t * x * z + s * y], [t * x * y + s * z, t * y * y + c, t * y * z - s * x], [t * x * z - s * y, t * y * z + s * x, t * z * z + c]] };

  /* ---------- sólidos ---------- */
  const P = (1 + Math.sqrt(5)) / 2, Q = 1 / P, pares = (l: Solto) => [...l, ...l.map((v: Solto) => mul(v, -1)).reverse()];
  const ICO = pares([[0, P, 1], [0, P, -1], [1, 0, P], [-1, 0, P], [P, 1, 0], [P, -1, 0]]), DOD = pares([[1, 1, 1], [1, 1, -1], [1, -1, 1], [-1, 1, 1], [0, Q, P], [0, Q, -P], [Q, P, 0], [Q, -P, 0], [P, 0, Q], [P, 0, -Q]]);
  const CUBO = [[1, 0, 0], [0, 1, 0], [0, 0, 1]], OITO = [[1, 1, 1], [1, 1, -1], [1, -1, 1], [-1, 1, 1]], TETRA = [[1, 1, 1], [1, -1, -1], [-1, 1, -1], [-1, -1, 1]];
  /* faces de um sólido regular: para cada direção, os cantos mais afastados nela, em volta do centro */
  const faces = (vs: Solto, ns: Solto) => { vs = vs.map(unit); return ns.map(unit).map((n: Solto) => { const mx = Math.max(...vs.map((v: Solto) => dot(v, n))), l = vs.filter((v: Solto) => dot(v, n) > mx - 1e-6); return face(l, n) }) };
  const face = (l: Solto, n: Solto) => {
    const c = mul(l.reduce((a: Solto, v: Solto) => a.map((x: Solto, i: Solto) => x + v[i]), [0, 0, 0]), 1 / l.length), e = unit(sub(l[0], c)), f = cross(n, e), ang = (v: Solto) => Math.atan2(dot(sub(v, c), f), dot(sub(v, c), e)); l = l.slice().sort((a: Solto, b: Solto) => ang(a) - ang(b));
    return { l, n, c, u: l.length === 4 ? unit(sub(mul([0, 1, 2].map(i => l[0][i] + l[1][i]), .5), c)) : e }
  };
  const d10 = () => {
    const h = 1, z = h * (1 - Math.cos(Math.PI / 5)) / (1 + Math.cos(Math.PI / 5)), v = (i: Solto) => [Math.cos(i * Math.PI / 5), Math.sin(i * Math.PI / 5), i % 2 ? -z : z], o = [];
    for (let i = 0; i < 10; i++) { const top = i % 2 ? 1 : -1, polo = [0, 0, h * top], l = [polo, v((i + 9) % 10), v(i), v((i + 1) % 10)]; let n = unit(cross(sub(l[1], l[0]), sub(l[2], l[0]))); if (dot(n, l[2]) < 0) n = mul(n, -1); const c = mul([0, 1, 2].map(k => l[0][k] + l[1][k] + l[2][k] + l[3][k]), .25); let u = sub(polo, c); u = unit(sub(u, mul(n, dot(u, n)))); o.push({ l, n, c, u }) } return o
  };
  const FORMA: Solto = {}; const forma = (k: Solto) => FORMA[k] || (FORMA[k] = k === 4 ? faces(TETRA, TETRA.map(v => mul(v, -1))) : k === 6 ? faces([1, -1].flatMap(x => [1, -1].flatMap(y => [1, -1].map(z => [x, y, z]))), pares(CUBO)) : k === 8 ? faces(pares(CUBO), pares(OITO)) : k === 10 ? d10() : k === 12 ? faces(DOD, ICO) : faces(ICO, DOD));
  /* tamanho do número e raio na tela, para os sólidos parecerem do mesmo jogo */
  const NUM: Solto = { 4: .62, 6: .82, 8: .56, 10: .5, 12: .5, 20: .36 }, TAM: Solto = { 4: 1.12, 6: 1.12, 8: 1.05, 10: 1.05, 12: 1, 20: 1.08 };
  D3.forma = forma;

  /* ---------- rolagem ---------- */
  let set: Solto = [], t0 = 0, dur = 1, fim = 0, raf = 0, sumT: Solto = 0;
  const cor = (c: Solto) => /^#[0-9a-f]{6}$/i.test(c || '') ? c : '#3b82f6', rgb = (h: Solto) => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
  const tom = (c: Solto, k: Solto) => 'rgb(' + c.map((x: Solto) => Math.round(Math.max(0, Math.min(255, k <= 1 ? x * k : x + (255 - x) * (k - 1))))).join() + ')';
  const rnd = (a: Solto, b: Solto) => a + Math.random() * (b - a);
  /* o que cada face mostra; a sorteada é a de índice i */
  const rotulos = (s: Solto, v: Solto) => { const k = s <= 4 ? 4 : s <= 6 ? 6 : s <= 8 ? 8 : s <= 10 ? 10 : s <= 12 ? 12 : 20; if (k === s) return { k, i: v - 1, r: forma(k).map((_: Solto, i: Solto) => String(i + 1)) }; const r = forma(k).map(() => String(1 + Math.floor(Math.random() * s))); r[0] = String(v); return { k, i: 0, r } };
  const parte = (q: Solto) => { if (q.s !== 100) return [{ ...q, ...rotulos(q.s, q.v) }]; const n = q.v % 100, r = [...Array(10).keys()]; return [{ ...q, k: 10, i: Math.floor(n / 10), r: r.map(i => i + "0") }, { ...q, k: 10, i: n % 10, r: r.map(String) }] };
  /* parte do mapa que está à vista: no celular, o painel aberto cobre o resto */
  const area = () => { const b = $('stage').getBoundingClientRect(), p = $('panel'), q = $('body').getBoundingClientRect(); let h = b.height; if (p.classList.contains('open') && matchMedia('(max-width:940px)').matches && q.height > 0) h = Math.min(h, q.top - b.top); return { w: b.width, h: Math.max(120, h), H: b.height } };
  /* l: [{v: valor, s: lados, k: conta na soma?}]. Resolve quando os dados param */
  D3.roll = (l: Solto, c: Solto, ms = 1100) => {
    clearTimeout(sumT); const A = area(), fora = l.map((q: Solto) => q.k === false); const ds = l.slice(0, 12).flatMap((q: Solto, i: Solto) => parte({ v: q.v, s: q.s }).map(d => ({ ...d, x: fora[i], m: q.v === q.s && q.s > 2, um: q.v === 1 && q.s === 20 }))), n = ds.length; if (!n) return Promise.resolve();
    let R = A.w < 560 ? 27 : 36; if (n > 8) R *= .86; const gap = R * 2.35, por = Math.max(1, Math.min(6, Math.floor((A.w - 20) / gap))), lin = Math.ceil(n / por), alto = (lin - 1) * gap, topo = Math.max(150 + R, Math.min(A.h * .5 - alto / 2, A.h - alto - R * 1.5)), lado = Math.random() < .5 ? -1 : 1, base = rgb(cor(c));
    set = ds.map((d: Solto, i: Solto) => {
      const j = Math.floor(i / por), nl = Math.min(por, n - j * por), f = forma(d.k)[d.i], x = A.w / 2 + ((i % por) - (nl - 1) / 2) * gap + rnd(-4, 4), y = Math.min(topo, A.H - R * 1.5) + j * gap + rnd(-4, 4);
      const F = mm(rot([1, 0, 0], rnd(.18, .3)), mm(rot([0, 1, 0], rnd(-.22, .22)), mm(rot([0, 0, 1], rnd(-.22, .22)), [cross(f.u, f.n), f.u, f.n])));
      return { ...d, F, base, R: R * TAM[d.k], x1: x, y1: y, x0: x - lado * rnd(.35, .6) * A.w, y0: y + rnd(.1, .35) * A.h, eixo: unit([rnd(-1, 1), rnd(-1, 1), rnd(-.4, .4)]), giro: rnd(9, 15), pulo: rnd(.7, 1.1) * Math.min(150, A.h * .35), at: n > 1 ? rnd(0, .12) : 0 }
    });
    t0 = performance.now(); dur = ms; fim = 0; kick();
    /* relógio à parte: numa aba escondida os quadros param, mas a fila de rolagens não pode travar */
    return new Promise<Solto>(r => setTimeout(r, ms))
  };
  D3.limpa = (ja: Solto) => { if (!set.length) return; if (ja) { set = []; fim = 0; kick(); return } if (!fim) fim = performance.now(); kick(); clearTimeout(sumT); sumT = setTimeout(() => { set = []; fim = 0; kick() }, 320) };
  const kick = () => { if (!raf) raf = requestAnimationFrame(quadro) };
  const LUZ = unit([-.45, .75, .9]);
  function dado(g: Solto, d: Solto, t: Solto) {
    const k = Math.min(1, Math.max(0, (t - d.at) / (1 - d.at))), e = 1 - (1 - k) ** 3, M = mm(rot(d.eixo, d.giro * (1 - e)), d.F), x = d.x0 + (d.x1 - d.x0) * e, y = d.y0 + (d.y1 - d.y0) * e, h = Math.abs(Math.cos(Math.PI * 2.5 * k)) * (1 - k) ** 1.4 * d.pulo, parou = k >= 1, R = d.R, Y = y - h;
    g.fillStyle = 'rgba(3,6,13,' + (.5 - .3 * Math.min(1, h / 120)) + ')'; g.beginPath(); g.ellipse(x + R * .12 + h * .15, y + R * .72, R * (.95 + h * .002), R * .42, 0, 0, 7); g.fill();
    const alfa = g.globalAlpha; if (parou && d.x) g.globalAlpha = alfa * .45;
    const fs = forma(d.k); fs.forEach((f: Solto, i: Solto) => {
      const n = ap(M, f.n); if (n[2] <= .02) return; const luz = Math.max(0, dot(n, LUZ)), ganhou = parou && i === d.i, b = ganhou && d.m ? [22, 163, 74] : ganhou && d.um ? [220, 38, 38] : d.base;
      g.beginPath(); f.l.forEach((v: Solto, j: Solto) => { const p = ap(M, v); j ? g.lineTo(x + p[0] * R, Y - p[1] * R) : g.moveTo(x + p[0] * R, Y - p[1] * R) }); g.closePath(); g.fillStyle = tom(b, .42 + .68 * luz); g.fill(); g.lineJoin = 'round'; g.lineWidth = 1.4; g.strokeStyle = tom(b, ganhou ? 1.65 : .3); g.stroke();
      const u = ap(M, f.u), r = ap(M, cross(f.u, f.n)), c = ap(M, f.c), z = NUM[d.k] * R / 100, s = d.r[i], lum = (b[0] * .3 + b[1] * .59 + b[2] * .11) * (.42 + .68 * luz);
      g.save(); g.transform(r[0] * z, -r[1] * z, -u[0] * z, u[1] * z, x + c[0] * R, Y - c[1] * R); g.font = '700 ' + (s.length > 2 ? 74 : s.length > 1 ? 90 : 104) + 'px "Space Grotesk",sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.globalAlpha *= parou && !ganhou ? .45 : .95; g.fillStyle = lum > 135 ? '#0b1120' : '#fff'; g.fillText(s, 0, 6);
      if ((s === '6' || s === '9') && d.k > 6) g.fillRect(-24, 50, 48, 9); g.restore()
    });
    g.globalAlpha = alfa
  }
  function quadro() {
    raf = 0; const cv = $('dados'); if (!cv) return; const b = $('stage').getBoundingClientRect(), q = Math.min(2, devicePixelRatio || 1), w = Math.round(b.width * q), h = Math.round(b.height * q); if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h }
    const g = cv.getContext('2d'), agora = performance.now(), t = (agora - t0) / dur; g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, w, h); if (!set.length) return; g.setTransform(q, 0, 0, q, 0, 0); g.globalAlpha = fim ? Math.max(0, 1 - (agora - fim) / 300) : 1;
    for (const d of set) dado(g, d, t); if (t < 1.05 || fim) kick()
  }
}

/* Efeitos visuais (VFX): painel da ferramenta, biblioteca com editor, comandos /fx e macros. */
function vttEfeitosTela(root: Solto) {
  'use strict';
  const { S, E, M, U, D, V, h, ic, btn } = root, { f, inp, sel, chk, col } = D.F, $ = (i: string): Solto => document.getElementById(i), gm = () => V.gm(), cl = E.clamp;
  const PADRAO = { i: 'explosao.fogo', s: '', d: 0, v: 1, n: 1, a: 0, ab: 360, o: 1, c: '', c2: '', l: 0 };
  const tipoDe = (e: Solto) => V.TIPOS[V.parteId(e.i)[0]], usosDe = (e: Solto) => tipoDe(e).usos, tamDe = (e: Solto) => e.s || tipoDe(e).s || 1;
  /* escolha atual, lembrada neste navegador */
  const guardado = S.ls.get('mesa.vfx'); const at = V.at = { e: { ...PADRAO, ...(V.parteId(guardado?.e?.i) ? guardado.e : {}) }, uso: guardado?.uso || 'ponto', olhe: false, min: matchMedia('(max-width:640px)').matches, uma: null, volta: null };
  const lembra = () => S.ls.set('mesa.vfx', { e: at.e, uso: at.uso });
  const acerta = () => { const u = usosDe(at.e); if (!u.includes(at.uso)) at.uso = u[0] }; acerta();
  V.escolhe = (e: Solto, uso: Solto) => { at.e = { ...PADRAO, ...e }; at.uso = uso || (usosDe(at.e).includes(at.uso) ? at.uso : usosDe(at.e)[0]); acerta(); ini = null; lembra(); U.onTool?.(); M.kick() };
  const nomeAt = (e: Solto) => V.PRONTOS.find((q: Solto) => q.e.i === e.i && Object.keys(q.e).every(k => q.e[k] === e[k]))?.n || V.nomeDe(e.i);

  /* ---------- mira no mapa ---------- */
  let ini: Solto = null; V.solta = () => { const t = !!ini || !!at.uma; ini = null; if (at.uma) { at.uma = null; const v = at.volta; at.volta = null; U.setTool(v || 'cursor') } M.kick(); return t };
  V.larga = () => { ini = null; at.uma = null };
  const pecaEm = (p: Solto) => M.pilha(p.x, p.y)[0] || null;
  const ponto = (p: Solto, q?: Solto) => q ? { tk: q.id } : { x: Math.round(p.x * 100) / 100, y: Math.round(p.y * 100) / 100 };
  const junta = (a: Solto, b: Solto) => ({ ...a, ...(b?.tk ? { tk2: b.tk } : b ? { x2: b.x, y2: b.y } : {}) });
  const atual = () => at.uma ? (at.uma as Solto).e : at.e, usoAt = () => at.uma ? (at.uma as Solto).uso : at.uso;
  const dispara = (p: Solto) => { const uma = at.uma, ok = V.toca({ ...atual(), ...p }, { olhe: at.olhe && !uma }); if (uma) V.solta(); return ok };
  M.vfx.solto = (d: Solto, p: Solto, e: Solto) => {
    if (!V.pode()) return; const u = usoAt(), q = pecaEm(p);
    if (u === 'traj') { if (ini) { const a = ini; ini = null; dispara(junta(a, ponto(p, q))) } else if (Math.hypot(p.x - d.x0, p.y - d.y0) > .6) { const a = { x: d.x0, y: d.y0 }; dispara(junta(ponto(a, pecaEm(a)), ponto(p, q))) } else ini = ponto(p, q) }
    else if (u === 'peca') { if (!q) return U.toast('Clique em cima de uma peça.'); dispara({ tk: q.id }) }
    else dispara(e.shiftKey ? { x: p.cx + .5, y: p.cy + .5 } : ponto(p)); M.kick()
  };
  M.vfx.mira = (g: Solto, arr: Solto) => {
    if (U.tool !== 'vfx') return; const p = M.cur(); if (!p) return; const px = 1 / M.cam.z, e = atual(), u = usoAt(), cor = e.c || '#8ab4ff', r = tamDe(e), a = ini ? (ini.tk ? M.at(ini.tk) : ini) : arr ? { x: arr.x0, y: arr.y0 } : null; g.save(); g.strokeStyle = cor; g.lineWidth = 2 * px; g.setLineDash([7 * px, 5 * px]);
    if (u === 'traj') { if (a) { g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(p.x, p.y); g.stroke(); g.setLineDash([]); g.beginPath(); g.arc(a.x, a.y, 6 * px, 0, 7); g.fillStyle = cor; g.fill() } g.setLineDash([]); g.beginPath(); g.arc(p.x, p.y, 9 * px, 0, 7); g.stroke() }
    else { const q = u === 'peca' && pecaEm(p), o = q ? M.at(q.id) : p; if (u === 'ponto' || q) { const ang = e.a * Math.PI / 180, ab = e.ab * Math.PI / 360; g.beginPath(); if (e.ab < 360) { g.moveTo(o.x, o.y); g.arc(o.x, o.y, r, ang - ab, ang + ab); g.closePath() } else g.arc(o.x, o.y, r + (q ? ((q.size || 1) - 1) / 2 : 0), 0, 7); g.stroke() } } g.restore()
  };

  /* ---------- painel da ferramenta ---------- */
  const USO: Solto = { ponto: ['No ponto', 'Clique no mapa. Com Shift, fica no centro da casa.'], traj: ['Trajeto', 'Clique na origem e depois no destino, ou arraste de um até o outro. Em cima de uma peça, a ponta acompanha ela.'], peca: ['Na peça', 'Clique numa peça: o efeito anda junto com ela.'] };
  const faixa = (o: Solto, k: Solto, n: Solto, min: Solto, max: Solto, step: Solto, txt: Solto, muda?: Solto) => { const v = () => o[k] === '' || o[k] == null ? (k === 's' ? tamDe(o) : min) : o[k], out = h('output', {}, txt(v())); return h('label', { class: 'f' }, h('span', {}, n + ': ', out), h('input', { type: 'range', id: 'vf-' + k, min, max, step, value: v(), oninput: (e: Solto) => { o[k] = +e.target.value; out.textContent = txt(o[k]); muda?.() } })) };
  const nv = (v: Solto) => String(Math.round(v * 100) / 100).replace('.', ','), pct = (v: Solto) => Math.round(v * 100) + '%';
  const ondeLig = (d: Solto) => d.e.tk ? (S.chars[d.e.tk]?.name || 'peça') : 'no mapa';
  const nomeLig = (d: Solto) => V.parteId(d.e.i) ? V.nomeDe(d.e.i) : 'Efeito';
  V.painel = () => {
    const e = at.e, ls = V.ligados().filter((d: Solto) => gm() || d.by === S.me.id), re = () => U.onTool?.();
    const cab = h('div', { class: 'row nw' }, h('h3', { style: 'flex:1;overflow-wrap:anywhere' }, at.min ? nomeAt(e) : 'Efeitos visuais'), btn('', () => { at.min = !at.min; re() }, { c: 'sm ic', i: at.min ? 'baixo' : 'cima', t: at.min ? 'Abrir as opções dos efeitos' : 'Recolher as opções dos efeitos' }));
    const usos = h('div', { class: 'seg vfu' }, ...usosDe(e).map((u: Solto) => h('button', { 'aria-pressed': String(at.uso === u), onclick: () => { at.uso = u; ini = null; lembra(); re(); M.kick() } }, USO[u][0])));
    if (at.uma) return [cab, h('p', {}, 'Clique no mapa para soltar: ' + nomeAt((at.uma as Solto).e) + '. Esc cancela.')]; if (at.min) return [cab, usos];
    const cv = h('canvas', { width: 404, height: 190, class: 'vfcv', role: 'img', 'aria-label': 'Prévia: ' + nomeAt(e) }); V.previa(cv, () => ({ e: at.e, traj: at.uso === 'traj' }));
    const meus = V.meus('vfxs');
    return [cab, cv, h('b', {}, nomeAt(e)), btn('Biblioteca e ajustes', () => V.biblioteca(), { c: 'sm go', i: 'vfx' }), usos, h('small', {}, USO[at.uso][1]),
      faixa(e, 's', 'Tamanho', .4, 12, .2, (v: Solto) => nv(v) + (v === 1 ? ' casa' : ' casas'), () => { lembra(); M.kick() }),
      h('label', { class: 'ck', title: 'O efeito continua até alguém desligar' }, h('input', { type: 'checkbox', id: 'vf-l', checked: !!e.l, onchange: (q: Solto) => { e.l = q.target.checked ? 1 : 0; lembra() } }), 'Fica ligado'),
      gm() && h('label', { class: 'ck' }, h('input', { type: 'checkbox', id: 'vf-olhe', checked: at.olhe, onchange: (q: Solto) => { at.olhe = q.target.checked } }), 'Levar a visão de todos até ele'),
      usosDe(e).includes('peca') && btn('Nas peças escolhidas', () => { const l = U.selec(); if (!l.length) return U.toast('Escolha antes uma ou mais peças no mapa.'); for (const i of l.slice(0, 20)) V.toca({ ...e, tk: i }) }, { c: 'sm' }),
      meus.length > 0 && h('div', { class: 'col' }, h('b', {}, 'Meus efeitos'), h('div', { class: 'sw' }, ...meus.slice(0, 12).map((q: Solto) => h('button', { onclick: () => V.escolhe(q.e, q.uso) }, q.n)))),
      ls.length > 0 && h('div', { class: 'col' }, h('b', {}, 'Ligados nesta cena'), ...ls.map((d: Solto) => h('div', { class: 'row nw' }, h('small', { style: 'flex:1;overflow-wrap:anywhere' }, nomeLig(d) + ', ' + ondeLig(d)), btn('', () => V.desliga([d]), { c: 'sm ic', i: 'x', t: 'Desligar ' + nomeLig(d) }))), ls.length > 1 && btn('Desligar todos', () => V.desliga(ls), { c: 'sm no' })),
      btn('Macros', () => V.macros(), { c: 'sm' })]
  };

  /* ---------- biblioteca e editor ---------- */
  const norm = (t: Solto) => E.plain(t).replace(/[^a-z0-9. ]+/g, ' ').replace(/\b(de|da|do|energia|ou)\b/g, ' ').replace(/\s+/g, ' ').trim();
  const FILT = { q: '', t: '', el: '' };
  V.biblioteca = () => {
    const o: Solto = { e: { ...at.e }, uso: at.uso, de: '', ate: '', cena: M.scene()?.id, x: 1, y: 1, x2: 4, y2: 1, olhe: at.olhe, sal: null };
    const lista = h('div', { class: 'vfg', id: 'vfg' }), lado = h('div', { class: 'col vfl' }), conta = h('small', {}); let vez = 0;
    const usa = (e: Solto) => { o.e = { ...PADRAO, ...e }; if (!usosDe(o.e).includes(o.uso)) o.uso = usosDe(o.e)[0] };
    const grade = () => {
      const q = norm(FILT.q), l = [...V.meus('vfxs').map((m: Solto) => ({ ...m, g: 'Meus', meu: m })), ...V.itens()].filter(it => { const p = V.parteId(it.e?.i); return p && (!FILT.t || (FILT.t === 'meus' ? it.meu : FILT.t === 'prontos' ? it.g === 'Prontos' : !it.meu && it.g !== 'Prontos' && p[0] === FILT.t)) && (!FILT.el || p[1] === FILT.el) && (!q || q.split(' ').every((w: Solto) => norm(it.n + ' ' + V.nomeDe(it.e.i)).includes(w))) });
      const minha = ++vez, fila: Solto = []; conta.textContent = l.length === 1 ? '1 efeito' : l.length + ' efeitos';
      lista.replaceChildren(...(l.length ? l.map(it => { const cv = h('canvas', { width: 132, height: 84, 'aria-hidden': 'true' }); fila.push([cv, it.e]); return h('button', { type: 'button', class: 'vfi', 'data-i': it.id, 'aria-pressed': String(o.id === it.id), onclick: (e: Solto) => { o.id = it.id; o.sal = it.meu || null; usa(it.e); if (it.uso && usosDe(o.e).includes(it.uso)) o.uso = it.uso; for (const b of lista.children) b.setAttribute?.('aria-pressed', String(b === e.currentTarget)); painel() } }, cv, h('span', {}, it.n)) }) : [h('p', {}, 'Nenhum efeito com esse filtro.')]));
      /* as figuras são desenhadas aos poucos, para a janela abrir na hora */
      const faz = () => { if (minha !== vez || !fila.length) return; const t = performance.now(); while (fila.length && performance.now() - t < 9) V.foto(...fila.shift()); setTimeout(faz, 16) }; faz()
    };
    const pecas = () => Object.values<Solto>(S.chars).filter((c: Solto) => c.scene === o.cena && !c.tpl && (gm() || M.sees(c.id))).map((c: Solto) => ['tk:' + c.id, c.name]);
    const onde = (k: Solto, n: Solto) => { const X = k === 'de' ? 'x' : 'x2', Y = k === 'de' ? 'y' : 'y2', s = S.scenes[o.cena]; return h('div', { class: 'rr' }, h('span', { style: 'min-width:58px' }, n), sel(o, k, [['', 'clicar no mapa'], ['xy', 'numa casa'], ...pecas()], painel, { t: n }), o[k] === 'xy' && inp(o, X, { num: 1, c: 'n', min: 1, max: s?.w, t: 'Coluna' }), o[k] === 'xy' && inp(o, Y, { num: 1, c: 'n', min: 1, max: s?.h, t: 'Linha' })) };
    const pt = (k: Solto) => o[k] === 'xy' ? (k === 'de' ? { x: o.x - .5, y: o.y - .5 } : { x: o.x2 - .5, y: o.y2 - .5 }) : o[k] ? { tk: o[k].slice(3) } : null;
    const painel = () => {
      const e = o.e, T = tipoDe(e), cv = h('canvas', { width: 640, height: 300, class: 'vfcv', role: 'img', 'aria-label': 'Prévia do efeito' }), pad = !e.c && !e.c2, C = V.TIPOS[V.parteId(e.i)[0]].golpe ? ['', '#eef3fb', '#8a93a6'] : V.ELEM[V.parteId(e.i)[1]].c; V.previa(cv, () => ({ e: o.e, traj: o.uso === 'traj' }));
      lado.replaceChildren(...[cv, h('h3', {}, (o.sal as Solto)?.n || nomeAt(e)), h('div', { class: 'seg' }, ...T.usos.map((u: Solto) => h('button', { type: 'button', 'aria-pressed': String(o.uso === u), onclick: () => { o.uso = u; painel() } }, USO[u][0]))),
        h('div', { class: 'rr' }, h('span', {}, 'Cores'), h('input', { type: 'color', 'aria-label': 'Cor principal', title: 'Cor principal', value: e.c || C[1], oninput: (q: Solto) => { e.c = q.target.value }, onchange: painel }), h('input', { type: 'color', 'aria-label': 'Segunda cor', title: 'Segunda cor', value: e.c2 || C[2], oninput: (q: Solto) => { e.c2 = q.target.value }, onchange: painel }), !pad && btn('Cores do elemento', () => { e.c = e.c2 = ''; painel() }, { c: 'sm' })),
        h('div', { class: 'vff' }, faixa(e, 'n', 'Intensidade', .2, 3, .1, pct), faixa(e, 's', 'Tamanho', .4, 12, .2, (v: Solto) => nv(v) + (v === 1 ? ' casa' : ' casas')), faixa(e, 'd', 'Duração', 0, 30, .5, (v: Solto) => v ? nv(v) + ' s' : 'natural'), faixa(e, 'v', 'Velocidade', .2, 4, .1, (v: Solto) => nv(v) + '×'), faixa(e, 'a', 'Direção', 0, 360, 5, (v: Solto) => v + '°'), T.soFim && faixa(e, 'ab', 'Abertura', 10, 360, 5, (v: Solto) => v >= 360 ? 'para todos os lados' : v + '°'), faixa(e, 'o', 'Opacidade', .1, 1, .05, pct)),
        chk(e, 'l', 'Fica ligado até alguém desligar'),
        h('fieldset', {}, h('legend', {}, 'Onde'), gm() && Object.keys(S.scenes).length > 1 && f('Cena', sel(o, 'cena', Object.values<Solto>(S.scenes).map((s: Solto) => [s.id, s.name]), () => { o.de = o.ate = ''; painel() })), onde('de', o.uso === 'traj' ? 'Origem' : 'Lugar'), o.uso === 'traj' && onde('ate', 'Destino'), gm() && chk(o, 'olhe', 'Levar a visão de todos até ele'))].flat().filter(Boolean))
    };
    const pronto = () => ({ ...o.e, l: o.e.l ? 1 : 0 });
    const executa = (m: Solto) => {
      const a = pt('de'), b = o.uso === 'traj' ? pt('ate') : null; if (!a || (o.uso === 'traj' && !b)) { if (o.cena !== M.scene()?.id) return U.toast('Para outra cena, escolha uma peça ou uma casa.'); V.escolhe(pronto(), o.uso); at.olhe = !!o.olhe; m.close(); U.setTool('vfx'); U.toast(o.uso === 'traj' ? 'Clique na origem e depois no destino.' : o.uso === 'peca' ? 'Clique numa peça.' : 'Clique no mapa.'); return }
      if (V.toca({ ...pronto(), ...junta(a, b) }, { cena: o.cena, olhe: o.olhe }) && o.cena !== M.scene()?.id) U.toast('Efeito tocado em ' + S.scenes[o.cena].name + '.')
    };
    const salva = () => { const d = { n: (o.sal as Solto)?.n || nomeAt(o.e), todos: (o.sal as Solto)?.todos ?? true, novo: !o.sal }; D.open({ title: 'Salvar efeito', w: 420, draft: d, check: (x: Solto) => x.n.trim() ? '' : 'Dê um nome.', body: () => [f('Nome', inp(d, 'n', { len: 50 })), gm() && chk(d, 'todos', 'Os jogadores também podem usar'), o.sal && chk(d, 'novo', 'Salvar como um efeito novo')], save: () => { const id = o.sal && !d.novo ? (o.sal as Solto).id : 'm' + E.rid(), q = { id, n: d.n.trim(), e: pronto(), uso: o.uso, ...(gm() ? { todos: !!d.todos } : {}), ...((o.sal as Solto)?.local && !d.novo ? { local: true } : {}) }; V.guarda('vfxs', q); o.sal = V.meus('vfxs').find((z: Solto) => z.id === id) || null; o.id = id; grade(); painel(); U.toast('Efeito salvo em Meus efeitos.') } }) };
    const corpo = h('div', { class: 'vfb' }, h('div', { class: 'col' }, h('div', { class: 'rr' }, h('input', { type: 'search', id: 'vfq', placeholder: 'Procurar efeito', 'aria-label': 'Procurar efeito', value: FILT.q, oninput: (e: Solto) => { FILT.q = e.target.value; grade() } }), sel(FILT, 't', [['', 'Todos os tipos'], ['meus', 'Meus efeitos'], ['prontos', 'Prontos'], ...Object.entries<Solto>(V.TIPOS).map(([k, t]: Solto) => [k, t.n])], grade, { t: 'Tipo' }), sel(FILT, 'el', [['', 'Todos os elementos'], ...Object.entries<Solto>(V.ELEM).map(([k, t]: Solto) => [k, t.n])], grade, { t: 'Elemento' })), conta, lista), lado);
    grade(); painel(); const m = D.open({ float: true, key: 'vfx', title: 'Biblioteca de efeitos', w: 940, draft: null, body: () => [corpo], foot: (m: Solto) => [btn('Salvar', salva, { i: 'estrela' }), btn('Virar macro', () => { const t = V.texto(pronto(), o.uso); V.macros({ n: (o.sal as Solto)?.n || nomeAt(o.e), txt: t }) }), btn('Apagar dos meus', () => { if (!o.sal) return U.toast('Escolha antes um efeito salvo por você.'); if (!gm() && !(o.sal as Solto).local) return U.toast('Este foi o mestre que salvou.'); const s: Solto = o.sal; D.ask('Apagar “' + s.n + '”?', 'Ações e macros que usam este efeito deixam de mostrá-lo.', 'Apagar', () => { V.tira('vfxs', s); o.sal = null; grade(); painel() }) }), h('span', { class: 'sp' }), btn('Executar', () => executa(m), { c: 'go', i: 'vfx' })].filter(Boolean) });
    return m
  };

  /* ---------- comandos ----------
     /fx <efeito> [em <peça | coluna,linha | escolhido | clique>] [de <origem>] [para <destino>] [tamanho=3 cor=#ff0000 ...] [ligado] */
  const OPC: Solto = { tamanho: 's', duracao: 'd', velocidade: 'v', intensidade: 'n', direcao: 'a', abertura: 'ab', opacidade: 'o', cor: 'c', cor2: 'c2' }, OPN = Object.fromEntries(Object.entries<Solto>(OPC).map(([a, b]) => [b, a]));
  /* escreve o comando de uma configuração, só com o que mudou */
  V.texto = (e: Solto, uso: Solto) => { const p = V.PRONTOS.find((q: Solto) => nomeAt(e) === q.n), b = { ...PADRAO, ...(p?.e || {}) }; let t = '/fx ' + (p ? p.n : V.nomeDe(e.i)).toLowerCase(); t += uso === 'traj' ? ' de escolhido para clique' : uso === 'peca' ? ' em escolhido' : ' em clique'; for (const k in OPN) if (e[k] !== '' && e[k] != null && e[k] !== b[k] && !(k === 's' && e.s === tipoDe(e).s)) t += ' ' + OPN[k] + '=' + e[k]; return t + (e.l && !b.l ? ' ligado' : '') };
  const acha = (w: Solto) => { const q = norm(w); if (!q) return null; const l = [...V.meus('vfxs'), ...V.itens()]; let r = l.find(i => norm(i.n) === q || i.id === q); if (!r) { const [t, e] = q.replace('.', ' ').split(' '); const T = Object.keys(V.TIPOS).find(k => k === t || norm(V.TIPOS[k].n).split(' ')[0] === t); if (T) { const el = q.replace('.', ' ').split(' ').slice(1).join(' '); const el2 = !el || norm(V.TIPOS[T].n) === q ? (V.TIPOS[T].golpe ? null : V.TIPOS[T].el || 'fogo') : Object.keys(V.TIPOS[T].golpe ? M.EFX : V.ELEM).find(k => k === el); if (el2) r = V.item(T + '.' + el2) } } return r };
  const lugar = (t: Solto) => {
    t = t.trim(); const q = norm(t); if (/^(clique|aqui)$/.test(q)) return { clique: 1 }; if (/^(escolhido|eu|mim)$/.test(q)) { const i = U.selec()[0] || U.barra?.()?.id; return i && S.chars[i]?.scene === M.scene()?.id ? { tk: i } : { err: 'Escolha antes uma peça no mapa.' } } const m = /^(\d+)\s*[,;x]\s*(\d+)$/.exec(t); if (m) return { x: +m[1] - .5, y: +m[2] - .5 };
    const l = M.onScene().filter((c: Solto) => gm() || M.sees(c.id)), c = l.find((c: Solto) => E.plain(c.name) === E.plain(t)) || l.find((c: Solto) => E.plain(c.name).startsWith(E.plain(t))); return c ? { tk: c.id } : { err: 'Não achei “' + t + '” nesta cena.' }
  };
  V.comando = (txt: Solto) => {
    const m = /^\/(?:fx|vfx|efeito)\b\s*(.*)$/i.exec(txt.trim()); if (!m) return false; if (!V.pode()) { U.toast('O mestre não liberou efeitos para os jogadores.'); return true }
    let r = m[1].trim(); if (!r || /^(lista|biblioteca)$/i.test(r)) { V.biblioteca(); return true } if (/^(parar|para|desligar)$/i.test(r)) { V.para(); return true } if (/^ajuda$/i.test(r)) { V.ajuda(); return true }
    const op: Solto = {}, ruim: Solto = []; r = r.replace(/(\S+?)=(\S+)/g, (_, k, v) => { const q = OPC[E.plain(k)]; if (!q) ruim.push(k); else if (q === 'c' || q === 'c2') { if (/^#[0-9a-f]{6}$/i.test(v)) op[q] = v; else ruim.push(k + ' (use #rrggbb)') } else { const n = parseFloat(v.replace(',', '.')); if (Number.isFinite(n)) op[q] = n; else ruim.push(k) } return ' ' }).replace(/\s(ligado|fixo)\b/gi, () => { op.l = 1; return ' ' }).replace(/\s+/g, ' ').trim();
    if (ruim.length) { U.toast('Não entendi: ' + ruim.join(', ') + '. Escreva /fx ajuda.'); return true }
    const w = r.split(' '); let it = null, n = w.length; for (; n > 0 && !it; n--)if (!/^(de|da|do|em|no|na|para|ate|até)$/i.test(w[n - 1])) it = acha(w.slice(0, n).join(' ')); if (!it) { U.toast('Não conheço esse efeito. Escreva /fx lista para ver todos.'); return true }
    const resto = w.slice(n + 1).join(' '), e = { ...it.e, ...op }; let a: Solto = null, b = null, q; if (q = /^(?:em|no|na)\s+(.+)$/i.exec(resto)) a = lugar(q[1]); else if (q = /^(?:de\s+(.+?)\s+)?(?:para|ate|até)\s+(.+)$/i.exec(resto)) { a = lugar(q[1] || 'escolhido'); b = lugar(q[2]) } else if (resto) { U.toast('Não entendi “' + resto + '”. Use em, ou de e para.'); return true }
    const err = a?.err || b?.err; if (err) { U.toast(err); return true } const us = V.TIPOS[V.parteId(e.i)[0]].usos; if (b && !us.includes('traj')) { a = b; b = null }
    if (!a) { const i = U.selec()[0]; a = us[0] === 'traj' ? { clique: 1 } : i ? { tk: i } : (() => { const p = M.middle(); return { x: p.x + .5, y: p.y + .5 } })() }
    if (!a.clique && !b && us[0] === 'traj' && us.length === 1) b = { clique: 1 };
    /* falta um ponto: a próxima batida no mapa completa o efeito */
    if (a.clique || b?.clique) { const v = U.tool === 'vfx' ? at.volta || 'vfx' : U.tool; U.setTool('vfx'); at.uma = ({ e: { ...PADRAO, ...e }, uso: b || us[0] === 'traj' ? 'traj' : 'ponto' } as Solto); at.volta = v; ini = a.clique ? null : a; U.onTool?.(); M.kick(); return true }
    V.toca({ ...e, ...junta(a, b) }); return true
  };
  V.ajuda = () => D.open({ title: 'Comandos de efeitos', w: 620, draft: null, body: () => [h('p', {}, 'Escreva na conversa, ou guarde numa macro:'), ...[['/fx explosão de fogo', 'na peça escolhida, ou no meio da tela'], ['/fx cura em Lia', 'em cima de uma peça'], ['/fx onda de terra em 8,5 tamanho=6', 'na coluna 8, linha 5'], ['/fx raio de eletricidade de Lia para Lobo 2', 'de uma peça até outra'], ['/fx sopro de dragão de escolhido para clique', 'sai da peça escolhida até onde você clicar'], ['/fx aura de luz em escolhido ligado', 'fica ligado e anda com a peça'], ['/fx parar', 'desliga os efeitos desta cena'], ['/fx lista', 'abre a biblioteca'], ['/espera 1,5', 'numa macro, espera antes da próxima linha']].map(([a, b]) => h('div', { class: 'li' }, h('div', { class: 't' }, h('b', {}, a), h('small', {}, b)))), h('small', {}, 'Opções: ' + Object.keys(OPC).join('=, ') + '=, ligado.')] });

  /* ---------- macros: linhas da conversa num botão ---------- */
  let tocando = false; V.macro = async (m: Solto) => { if (tocando) return U.toast('Espere a macro anterior terminar.'); tocando = true; const cid = S.cid; try { for (const l of String(m.txt || '').split('\n').map(x => x.trim()).filter(Boolean).slice(0, 40)) { if (S.cid !== cid) break; const q = /^\/espera\s+([\d.,]+)/i.exec(l); if (q) await new Promise<Solto>(r => setTimeout(r, cl(parseFloat(q[1].replace(',', '.')) || 0, 0, 10) * 1000)); else U.say(l) } } finally { tocando = false } };
  V.barraMacros = () => [...V.meus('macros').map((m: Solto) => h('button', { type: 'button', class: 'b sm', title: m.txt, onclick: () => V.macro(m) }, m.n)), !S.readonly && btn('Macros', () => V.macros(), { c: 'sm', i: 'mais', t: 'Criar e editar macros' })].filter(Boolean);
  const editaMacro = (m: Solto, feito: Solto) => {
    const d = { n: m?.n || '', txt: m?.txt || '', todos: !!m?.todos, fx: '' }, ta = h('textarea', { id: 'mactxt', rows: 6, maxLength: 3000, placeholder: '/fx bola de fogo de escolhido para clique\n/r 8d6', value: d.txt, oninput: (e: Solto) => { d.txt = e.target.value } });
    const g = [['Meus e prontos', [...V.meus('vfxs'), ...V.PRONTOS].map(q => [q.id, q.n])], ...Object.entries<Solto>(V.TIPOS).filter(([, t]: Solto) => !t.golpe).map(([k, t]: Solto) => [t.n, Object.keys(V.ELEM).map(e => [k + '.' + e, V.nomeDe(k + '.' + e)])])];
    D.open({
      title: m?.id ? 'Editar macro' : 'Nova macro', w: 560, draft: d, check: (x: Solto) => !x.n.trim() ? 'Dê um nome para a macro.' : !x.txt.trim() ? 'Escreva pelo menos uma linha.' : '', save: (x: Solto) => { V.guarda('macros', { id: m?.id || 'k' + E.rid(), n: x.n.trim(), txt: x.txt.trim(), ...(gm() ? { todos: !!x.todos } : {}), ...(m?.local ? { local: true } : {}) }); feito() },
      body: () => [f('Nome do botão', inp(d, 'n', { len: 30 })), f('O que ela faz, uma coisa por linha', ta, 'Cada linha é enviada na conversa: fala, rolagem com /r, efeito com /fx ou pausa com /espera.'), f('Pôr um efeito', sel(d, 'fx', [['', [['', 'Escolha um efeito']]], ...g], () => { const it = V.item(d.fx); if (!it) return; const u = it.uso || V.TIPOS[V.parteId(it.e.i)[0]].usos[0], ln = V.meus('vfxs').some((q: Solto) => q.id === it.id) ? '/fx ' + it.n + (u === 'traj' ? ' de escolhido para clique' : u === 'peca' ? ' em escolhido' : ' em clique') : V.texto({ ...PADRAO, ...it.e }, u); ta.value = d.txt = (d.txt.trim() ? d.txt.trim() + '\n' : '') + ln })), h('button', { type: 'button', class: 'lk', style: 'justify-self:start', onclick: V.ajuda }, 'Ver os comandos de efeitos'), gm() && chk(d, 'todos', 'Os jogadores também veem este botão')],
      del: m?.id ? () => { V.tira('macros', m); feito() } : null
    })
  };
  V.macros = (nova: Solto) => { const w = D.open({ float: true, key: 'macros', title: 'Macros', w: 460, live: true, draft: null, body: (_: Solto, rf: Solto) => { const l = V.meus('macros'); return [l.length ? h('div', {}, ...l.map((m: Solto) => h('div', { class: 'li' }, h('div', { class: 't' }, h('b', {}, m.n), h('small', {}, m.txt.split('\n')[0] + (gm() && m.todos ? ' (todos veem)' : ''))), btn('Usar', () => V.macro(m), { c: 'sm go' }), (gm() || m.local) && btn('', () => editaMacro(m, rf), { c: 'sm ic', i: 'editar', t: 'Editar ' + m.n })))) : h('p', {}, 'Uma macro junta falas, rolagens e efeitos num botão, que aparece em cima da conversa.'), btn('Criar macro', () => editaMacro(null, rf), { i: 'mais' })] } }); if (nova) editaMacro(nova, () => w.refresh()) };
}

/* Interface da mesa: topo, ferramentas, iniciativa, barra do personagem, mira, painel e diálogos. */
function vttInterface(root: Solto) {
  'use strict';
  const { S, E, G, M, U, V, D, B, L, SH, D3, h, ic, btn, disc } = root, $ = (i: string): Solto => document.getElementById(i);
  const { f, inp, sel, chk, ff } = D.F;
  const isGM = () => U.gm && !U.view, W = () => S.world();
  U.can = (c: Solto) => !!c && !S.readonly && (isGM() || (U.view ? U.view.ids.includes(c.id) : (c.controllers || []).includes(S.me.id)));
  U.tab = 'ficha'; U.toast = (t: Solto, ms = 2900) => { const p = h('p', {}, t); $('toasts').append(p); while ($('toasts').children.length > 3) $('toasts').firstChild.remove(); setTimeout(() => p.remove(), ms); return p };
  const wide = () => matchMedia('(min-width:941px)').matches;
  U.pushUndo = (u: Solto) => S.hist.antes(u.sid, u.p); U.desfaz = () => { if (!S.hist.desfaz()) U.toast('Nada para desfazer.') }; U.refaz = () => { if (!S.hist.refazer()) U.toast('Nada para refazer.') };

  /* ---------- quem vê: recados e rolagens privadas ---------- */
  /* "Para" na conversa vale para mensagens, dados do chat, rolagens da ficha, testes e favoritos. O mestre vê tudo */
  U.para = '';
  const pName = (id: Solto) => S.players[id]?.nick || S.people?.[id]?.nick || S.peers.find((p: Solto) => p.by === id)?.presence?.n || 'alguém';
  const paraOpts = () => { const ids = new Set<Solto>([...Object.keys(S.players), ...S.others().map((p: Solto) => p.by)]); return [['', 'Todos'], ['gm', isGM() ? 'Só eu (em segredo)' : 'Só o mestre'], ...[...ids].filter(id => id && id !== S.me.id && !/^mestre-/.test(id) && !(S.mode === 'db' && S.masterOf(S.camp, id))).map(id => ['p:' + id, 'Só para ' + String(pName(id)).slice(0, 24)])] };
  const privFrom = (v: Solto) => v === 'gm' ? { priv: true } : typeof v === 'string' && v.startsWith('p:') ? { to: [v.slice(2)] } : {};
  const privOf = () => { if (!paraOpts().some(o => o[0] === U.para)) U.para = ''; return privFrom(U.para) }; U.privOf = privOf;
  const pvTxt = (e: Solto) => e.to?.length ? ' → ' + e.to.map(pName).join(', ') + ' (privado)' : e.priv ? (/^mestre-/.test(e.by || '') || S.masterOf(S.camp, e.by) ? ' (em segredo)' : ' (só para o mestre)') : '';
  const fillPara = () => { const pq = $('chatpara'); if (!pq) return; const po = paraOpts(); if (!po.some(o => o[0] === U.para)) U.para = ''; const k = JSON.stringify(po); if (pq._k !== k) { pq._k = k; pq.replaceChildren(...po.map(o => h('option', { value: o[0] }, o[1]))) } pq.value = U.para };

  /* ---------- executar e animar ---------- */
  const played = new Set<Solto>(); let started = Date.now(), chainP = Promise.resolve(), waiting = 0, lock = false;
  const sleep = (ms: Solto) => new Promise<Solto>(r => setTimeout(r, ms));
  async function run(fn: Solto, o: Solto = {}) {
    if (S.readonly) return U.toast('Você está assistindo a esta mesa.'); if (lock && !o.force) return; lock = true; try {
      await S.lock(); const p = fn(W()); if (!p) return; if (p.err) { U.toast(p.err); return }
      for (const x of p.fx || []) if ((x.k === 'dmg' || x.k === 'heal') && !M.hold.has(x.t) && S.chars[x.t]) M.hold.set(x.t, S.chars[x.t].hp);
      const silent = o.move && !p.lines.length; const e = S.commit(p, { silent, k: o.k, priv: o.priv, to: o.to }); if (e) { played.add(e.id); play(e) } else M.hold.clear(); return p
    } finally { lock = false }
  }
  U.run = run; U.animFim = () => chainP; U.doMove = (id: Solto, path: Solto, free: Solto) => { const vai = () => run((w: Solto) => E.move(w, id, path, { free }), { move: true }); return root.REAGE ? root.REAGE.anda(id, path, vai) : vai() };
  function play(e: Solto) { waiting++; chainP = chainP.then(() => waiting > 4 || document.hidden ? release(e) : show(e)).catch(() => release(e)).finally(() => { waiting--; if (!waiting) { M.hold.clear(); $('dice').replaceChildren(); D3.limpa(); M.kick() } }) }
  const release = (e: Solto) => { for (const x of e.fx || []) M.hold.delete(x.t); M.kick() };
  const D20 = '<svg viewBox="0 0 66 72"><path d="M33 3L62 19V53L33 69 4 53V19Z" fill="#3b82f6" stroke="#0b1120" stroke-width="4" stroke-linejoin="round"/><path d="M33 17L51 47H15ZM33 3V17M62 19L51 47M4 19L15 47M33 69L15 47M33 69L51 47M4 19L33 17 62 19" fill="none" stroke="#dbeafe" stroke-width="2" stroke-linejoin="round" opacity=".5"/></svg>';
  const nameOf = (e: Solto, id: Solto) => { const c = S.chars[id]; if (c && !isGM() && !U.can(c) && !M.met.has(id) && !M.sees(id)) return 'Alguém'; return c?.name || e.nm?.[id] || '?' }, attrN = (a: Solto) => E.byId(S.camp.attrs, a)?.name || a, dtN = (d: Solto) => E.byId(S.camp.dtypes, d);
  /* cor dos dados 3D: a que cada pessoa escolheu para si na mesa */
  const corDe = (e: Solto) => S.players[e.by]?.color || S.people?.[e.by]?.color || (e.by === S.me.id ? S.me.color : null);
  const dados = (l: Solto) => (l || []).flatMap((q: Solto) => q.r.map((v: Solto, i: Solto) => ({ v, k: q.k[i], s: q.s })));
  async function show(e: Solto) {
    if (e.k === 'roll' && e.dice) return showRoll(e); const fx = e.fx || [], rolls = fx.filter((x: Solto) => x.k === 'roll').length, sp = rolls > 7 ? .3 : rolls > 4 ? .5 : rolls > 2 ? .75 : 1, box = $('dice'), d3 = D3.on() && sp >= .75, d3d = d3 && fx.filter((x: Solto) => (x.k === 'dmg' || x.k === 'heal') && x.dice?.length).length < 4;
    for (const x of fx) {
      const vis = !x.t || M.sees(x.t); if (!vis && x.t) { M.hold.delete(x.t); continue }
      if (x.k === 'go') { const st = E.byId(S.camp.dtypes, (fx.find((y: Solto) => y.k === 'dmg' && y.t === x.t) || {}).dt); const cor = M.corEfx(x.m, x.c, st?.color); await M.shot(x.s, x.t, cor, x.m, Math.max(.5, sp)); if (x.m !== 'nada' && fx.some((y: Solto) => y.k === 'dmg' && y.t === x.t)) M.burst(x.t, cor) }
      else if (x.k === 'cells') M.area(x.c, /^#[0-9a-f]{6}$/i.test(x.dt || '') ? x.dt : '#ffffff', x.an, x.sh);
      else if (x.k === 'roll') {
        const num = h('b', {}, '?'), d = h('span', { class: 'd20' }); d.innerHTML = D20; d.append(num); const st = h('strong', {}, x.test ? 'Teste de ' + attrN(x.test) : e.head?.title || 'Ataque'), p = h('small', {}, nameOf(e, x.t)), z = h('div', { class: d3 ? 'dz' : 'dz roll' }, !d3 && d, h('p', {}, st, p)); box.replaceChildren(z);
        const pn = x.r?.length || 1, pd = x.pd || 20; const t0 = performance.now(), dur = 560 * sp; if (d3) await D3.roll((x.r || [x.nat]).map((v: Solto) => ({ v, s: pd })), corDe(e), 1000 * sp); else while (performance.now() - t0 < dur) { let q = 0; for (let i = 0; i < pn; i++)q += 1 + Math.floor(Math.random() * pd); num.textContent = q; await sleep(55) }
        num.textContent = x.nat; const mod = x.total - x.nat; p.textContent = x.nat + (mod ? (mod > 0 ? ' + ' : ' − ') + Math.abs(mod) + ' = ' + x.total : '') + (x.vs != null ? (x.ca ? (isGM() || x.ok ? ' contra CA ' + x.vs : '') : ' contra CD ' + x.vs) : '') + ', ' + nameOf(e, x.t);
        if (x.r) z.append(h('span', { class: 'ds' }, ...x.r.slice(0, 14).map((q: Solto) => h('span', { class: 'dd' + (q === pd ? ' m' : '') }, q)))); z.className = 'dz ' + (x.ok === null ? '' : (x.ca ? x.ok : x.ok) ? 'ok' : 'bad'); st.textContent = x.ca ? (x.crit ? 'Crítico!' : x.ok ? 'Acertou!' : 'Errou') : x.ok === null ? 'Tirou ' + x.total : x.ok ? 'Passou no teste' : 'Falhou no teste'; if (x.ca && !x.ok) M.float(x.t, 'errou', '#d8cdbd'); if (x.crit) M.shake(); await sleep((x.ca ? 620 : 560) * sp)
      }
      else if (x.k === 'dmg' || x.k === 'heal') {
        const c = x.k === 'heal' ? '#8be0a4' : dtN(x.dt)?.color || '#ffffff'; if (x.dice?.length) { if (d3d) await D3.roll(dados(x.dice), corDe(e), 800 * sp); const all = x.dice.flatMap((q: Solto) => q.r.map((r: Solto, i: Solto) => [r, q.k[i], q.s])); box.replaceChildren(h('div', { class: 'dz ' + (x.k === 'heal' ? 'ok' : '') }, h('span', { class: 'ds' }, ...all.slice(0, 16).map((q: Solto) => h('span', { class: 'dd' + (q[1] ? '' : ' x') + (q[0] === q[2] ? ' m' : '') }, q[0]))), h('p', {}, h('strong', {}, (x.k === 'heal' ? '+' : '−') + x.a), h('small', {}, (x.f || '') + (x.k === 'dmg' && dtN(x.dt) ? ', ' + dtN(x.dt).name.toLowerCase() : ''))))); await sleep(260 * sp) }
        M.float(x.t, (x.k === 'heal' ? '+' : '−') + x.a, c, x.a >= 40); if (x.k === 'heal') M.sparkle(x.t, c); M.hold.delete(x.t); if (x.k === 'dmg' && x.a >= 30) M.shake(); M.kick(); await sleep(x.dice?.length ? 520 * sp : 120)
      }
      else if (x.k === 'eff') { const d = E.byId(S.camp.effects, x.e); if (d) M.float(x.t, d.name, d.color) }
      else if (x.k === 'var') { const v = E.byId(S.camp.vars, x.v); if (v && Math.abs(x.d) > 0) M.float(x.t, (x.d > 0 ? '+' : '−') + Math.abs(x.d) + ' ' + v.name, v.color) }
      else if (x.k === 'down') M.shake(); else if (x.k === 'fase' && D.faseMostra) { D.faseMostra(x); await sleep(700) }
    }
    await sleep(rolls ? 320 : 60)
  }
  /* mostra na tela uma rolagem feita na ficha ou num livro */
  let cardT: Solto = 0; U.rollCard = (lab: Solto, who: Solto, fm: Solto, r: Solto) => { const box = $('dice'), all = r.dice.flatMap((q: Solto) => q.r.map((v: Solto, i: Solto) => [v, q.k[i], q.s])); clearTimeout(cardT); box.replaceChildren(h('div', { class: 'dz' }, h('p', {}, h('strong', {}, lab + ': ' + r.total), h('small', {}, (who ? who + ', ' : '') + fm)), all.length > 0 && h('span', { class: 'ds' }, ...all.slice(0, 16).map((q: Solto) => h('span', { class: 'dd' + (q[1] ? '' : ' x') + (q[0] === q[2] ? ' m' : '') }, q[0]))))); cardT = setTimeout(() => { if (!waiting) box.replaceChildren() }, 2600) };
  /* rolagem livre (chat, ficha, livro, favoritos): os dados caem girando e param no resultado, para quem pode ver */
  U.playRoll = (e: Solto) => { if (!e) return; played.add(e.id); play(e) };
  const FACE = { 4: 'M33 5L63 61H3Z', 6: 'M9 9H57V57H9Z', 8: 'M33 2L64 33 33 64 2 33Z', 10: 'M33 2L63 27 33 64 3 27Z', 12: 'M33 2L64 25 52 62H14L2 25Z', 20: 'M33 2L62 18V50L33 66 4 50V18Z' };
  const dieSvg = (s: Solto) => '<svg viewBox="0 0 66 68"><path d="' + FACE[s <= 4 ? 4 : s <= 6 ? 6 : s <= 8 ? 8 : s <= 10 || s === 100 ? 10 : s <= 12 ? 12 : 20] + '" fill="#3b82f6" stroke="#0b1120" stroke-width="4" stroke-linejoin="round"/></svg>';
  async function showRoll(e: Solto) {
    const box = $('dice'), all = dados(e.dice), d3 = D3.on() && all.length > 0, few = d3 ? [] : all.slice(0, 6), st = h('strong', {}, '…');
    const z = h('div', { class: 'dz fr' }, !d3 && h('span', { class: 'dset' }, ...few.map((d: Solto, i: Solto) => { const b = h('b', {}, '?'), w = h('span', { class: 'die', style: '--i:' + i }); w.innerHTML = dieSvg(d.s); w.append(b); d.el = w; d.b = b; return w }), all.length > few.length && h('em', {}, '+' + (all.length - few.length))), h('p', {}, st, h('small', {}, [e.as || e.nick || '', e.lab || '', e.f].filter(Boolean).join(' · ') + pvTxt(e))));
    box.replaceChildren(z); if (d3) await D3.roll(all, corDe(e), 1200); const t0 = performance.now(), dur = d3 ? 0 : calm.matches ? 120 : 650; while (performance.now() - t0 < dur) { for (const d of few) d.b.textContent = 1 + Math.floor(Math.random() * d.s); await sleep(60) }
    for (const d of few) { d.b.textContent = d.v; d.el.classList.add('fim'); if (!d.k) d.el.classList.add('x'); if (d.v === d.s && d.s > 2) d.el.classList.add('m'); if (d.v === 1 && d.s === 20) d.el.classList.add('um') }
    if (d3 && all.length > 1) z.append(h('span', { class: 'ds' }, ...dies(e.dice, 16))); st.textContent = String(e.total); z.classList.add('fim'); await sleep(1500)
  }
  function newLogs() {
    for (const e of S.log) if (!played.has(e.id)) {
      played.add(e.id); if (!canSee(e)) continue; const fresh = e.t > started - 4000 && e.by !== S.me.id;
      if (fresh && e.k === 'roll' && e.dice?.length) play(e); if (fresh && e.k === 'chat' && (e.to?.includes(S.me.id) || (e.priv && isGM()))) U.toast('Recado de ' + (e.as || e.nick || 'alguém') + pvTxt(e) + ': ' + String(e.x || '').slice(0, 90), 5200);
      if (fresh && e.fx?.length) { for (const x of e.fx) if ((x.k === 'dmg' || x.k === 'heal') && !M.hold.has(x.t) && x.hp != null) M.hold.set(x.t, x.k === 'dmg' ? x.hp + x.a : x.hp - x.a); play(e) } if (e.k === 'book' && e.t > started - 4000 && e.by !== S.me.id && S.books[e.book]) B.got(e); if (e.t > started && e.by !== S.me.id && U.tab !== 'registro') U.unread = true
    }
  }

  /* ---------- topo ---------- */
  const viewOpts = () => [['', 'Vendo como mestre'], ...Object.values<Solto>(S.players).filter((p: Solto) => p.id !== S.me.id).map((p: Solto) => ['p:' + p.id, 'Como ' + (p.nick || 'jogador')]), ...Object.values<Solto>(S.chars).filter((c: Solto) => c.kind === 'pj' && !c.tpl).map((c: Solto) => ['c:' + c.id, 'Pelos olhos de ' + c.name])];
  /* convite: na versão independente é por código; dentro do Claude, o botão de compartilhar */
  U.share = () => S.mode === 'db' && (root.REDE ? root.REDE.button() : h('claude-share', {}));
  const viewSel = (o: Solto) => h('select', { ...o, 'aria-label': 'Ver a mesa como', title: 'Conferir o que cada jogador enxerga', onchange: (e: Solto) => setView(e.target.value) }, ...viewOpts().map(o => h('option', { value: o[0], selected: (U.viewKey || '') === o[0] }, o[1])));
  function setView(v: Solto) { U.viewKey = v; if (!v) U.view = null; else if (v[0] === 'c') U.view = { ids: [v.slice(2)] }; else U.view = { ids: Object.values<Solto>(S.chars).filter((c: Solto) => c.controllers?.includes(v.slice(2))).map((c: Solto) => c.id) }; U.aim = null; M.reset(); if (U.view) { U.tool = 'cursor'; U.fly = null; const c = S.chars[U.view.ids[0]]; if (c) U.sel = c.id; if (['mestre'].includes(U.tab)) U.tab = 'ficha' } M.touch(); M.fit(); all() }
  function top() {
    const s = M.scene(); $('top').replaceChildren(...[h('button', { class: 'nm', title: 'Trocar de campanha', 'aria-label': 'Campanha ' + (S.camp.name || '') + '. Trocar de campanha', onclick: () => L.leave() }, ic('campanha'), h('h1', {}, S.camp.name || 'Mesa')),
    isGM() ? h('select', { id: 'selcena', 'aria-label': 'Cena ativa', title: 'Trocar a cena de todos', onchange: (e: Solto) => U.goScene(e.target.value) }, ...Object.values<Solto>(S.scenes).map((x: Solto) => h('option', { value: x.id, selected: x.id === s?.id }, x.name))) : h('b', { class: 'hide' }, s?.name || ''),
    isGM() && btn('', () => D.scene(s), { c: 'ic sm hide', i: 'editar', t: 'Editar esta cena' }), h('span', { class: 'sp' }),
    U.gm && viewSel({ id: 'selver', class: U.viewKey ? '' : 'hide' }),
    (isGM() || barChar()) && !S.readonly && btn(h('span', { class: 'hm' }, 'Descanso'), () => isGM() ? restDlg() : askDlg(), { i: 'cama', t: 'Descanso' }),
    S.others().length > 0 && h('span', { id: 'who', title: 'Na mesa agora' }, ...S.others().slice(0, 6).map((p: Solto) => h('i', { title: String(p.presence?.n || 'Alguém').slice(0, 24), style: 'background:' + M.rgba(p.presence?.c, 1) }, String(p.presence?.n || '?').slice(0, 1).toUpperCase()))),
    relogioChip(), SOM.bloq && btn('Ativar som', somLibera, { c: 'dk', i: 'som', t: 'O navegador segurou o som da mesa. Clique para ouvir.' }), (isGM() || sons().length > 0) && btn('', sonsWin, { c: 'ic' + (isGM() ? ' hide' : ''), i: tocando().length ? 'nota' : 'som', t: 'Sons da mesa' }),
    Object.values<Solto>(S.books).some((b: Solto) => isGM() || b.shared) && btn('', B.quick, { c: 'ic', i: 'livro', t: 'Livro de regras' }), btn('', help, { c: 'ic hide', i: 'ajuda', t: 'Como jogar' }), U.share(), S.mode === 'db' && root.REDE?.voltar?.(true)].filter(Boolean));
    let st = $('stat'); if (S.status) { if (!st) { st = h('div', { id: 'stat' }); $('top').after(st) } st.replaceChildren(h('span', {}, S.status), h('button', { class: 'lk', onclick: () => { S.status = ''; top() } }, 'Ok')) } else st?.remove()
  }
  U.goScene = (id: Solto) => { if (!S.scenes[id]) return; S.setCamp({ scene: id }); U.aim = null; M.reset(); setTimeout(() => { M.fit(); all() }, 0) };

  /* abre a cena e leva os personagens dos jogadores para o meio dela */
  function bring(x: Solto) { if (S.camp.combat?.on) return U.toast('Encerre o combate antes de viajar.'); const t = S.camp.kinds, got = Object.values<Solto>(S.chars).filter((c: Solto) => c.scene === x.id && !c.tpl); for (const c of Object.values<Solto>(S.chars).filter((c: Solto) => c.kind === 'pj' && !c.tpl)) { const p = E.freeSpot(x, t, { ...(c as Solto), x: x.w >> 1, y: x.h >> 1 }, got); if (!p) continue; got.push({ ...(c as Solto), ...p }); S.patch('char', (c as Solto).id, { scene: x.id, x: p.x, y: p.y }) } U.goScene(x.id) }

  /* ---------- ferramentas ---------- */
  const TOOLS = [['cursor', 'cursor', 'Mover e selecionar (V)'], ['regua', 'regua', 'Medir distância (M)'], ['desenho', 'editar', 'Desenhar no mapa (D)'], ['vfx', 'vfx', 'Efeitos visuais (E)'], ['sinal', 'sinal', 'Chamar atenção no mapa (Alt + clique)']], GMT = [['parede', 'parede', 'Paredes, portas e janelas'], ['luz', 'luz', 'Luzes'], ['camada', 'camada', 'Camadas de imagem'], ['piso', 'piso', 'Piso, blocos e borracha'], ['grade', 'grade', 'Grade, movimento livre e forma de medir']];
  /* ferramentas que dividem um botão na barra: viram abas no painel, e o botão volta para a última usada */
  const JUNTAS: Solto = { parede: ['parede', 'porta'], piso: ['piso', 'bloco', 'borracha'] }, ultima: Solto = {};
  const abas = (l: Solto, on: Solto) => h('div', { class: 'seg abas' }, ...l.map(([k, n, fn]: Solto) => h('button', { id: 'aba-' + k, 'aria-pressed': String(k === on), onclick: fn }, n)));
  const podeDes = () => !S.readonly && (isGM() || S.camp?.settings?.playersDraw !== false); U.podeDes = podeDes;
  /* desfazer do desenho: só o que esta pessoa pôs ou apagou, nesta visita */
  U.desFoco = () => { if (U.desMin) { U.desMin = false; fly() } $('destxt')?.focus() };
  /* em tela estreita o painel cobre o mapa: recolhe sozinho assim que a pessoa começa a desenhar */
  U.desMin = false; U.desRisca = () => { if (!U.desMin && !wide()) { U.desMin = true; fly() } };
  const desVolta = () => U.desfaz();
  const desApagar = (t: Solto, x: Solto, l: Solto) => D.ask(t, x, 'Apagar', () => { const g = l(); if (!g.length) return; for (const d of g) S.del('draw', d.id) });
  const DESCOR = ['#ff5a45', '#ffc04d', '#5fd38a', '#6ea8fe', '#c79bff', '#ffffff', '#1b2436'];
  function desFly(s: Solto) {
    const o = U.opt.des, gm = isGM(), re = () => { fly(); M.kick() }, op = (l: Solto, k: Solto) => h('div', { class: 'sw' }, ...l.map(([v, n]: Solto) => h('button', { 'aria-pressed': String(o[k] === v), onclick: () => { o[k] = v; re() } }, n))), ap = o.k === 'apagar', cor = o.c || S.me.color, mine = () => M.trCena(s, true).filter((d: Solto) => d.by === S.me.id);
    const cab = h('div', { class: 'row nw' }, h('h3', { style: 'flex:1' }, U.desMin ? 'Desenho: ' + (({ livre: 'lápis', linha: 'linha', seta: 'seta', ret: 'retângulo', circ: 'círculo', texto: 'texto', apagar: 'borracha' } as Solto)[o.k] || '') : 'Desenho'), btn('', () => { U.desMin = !U.desMin; fly() }, { c: 'sm ic', i: U.desMin ? 'baixo' : 'cima', t: U.desMin ? 'Abrir as opções do desenho' : 'Recolher as opções do desenho' }));
    if (U.desMin) return [cab, h('div', { class: 'row' }, btn('Desfazer', desVolta, { c: 'sm', i: 'desfazer' }))];
    return [cab, op([['livre', 'Lápis'], ['linha', 'Linha'], ['seta', 'Seta'], ['ret', 'Retângulo'], ['circ', 'Círculo'], ['texto', 'Texto'], ['apagar', 'Borracha']], 'k'),
      o.k === 'texto' && h('input', { id: 'destxt', placeholder: 'Escreva e clique no mapa', 'aria-label': 'Texto para pôr no mapa', maxLength: 80, value: o.x, oninput: (e: Solto) => { o.x = e.target.value } }),
      !ap && h('div', { class: 'sw cores' }, ...DESCOR.map(c => h('button', { title: 'Cor', 'aria-label': 'Cor ' + c, 'aria-pressed': String(cor === c), onclick: () => { o.c = c; re() } }, h('i', { style: 'background:' + c }))), h('input', { type: 'color', id: 'descor', 'aria-label': 'Outra cor', title: 'Outra cor', value: /^#[0-9a-f]{6}$/i.test(cor) ? cor : '#6ea8fe', onchange: (e: Solto) => { o.c = e.target.value; re() } })),
      !ap && h('div', { class: 'seg' }, ...[[.05, 'Fino'], [.1, 'Médio'], [.24, 'Grosso']].map(([v, n]) => h('button', { 'aria-pressed': String(o.w === v), onclick: () => { o.w = v; re() } }, n))),
      (o.k === 'ret' || o.k === 'circ') && h('label', { class: 'ck' }, h('input', { type: 'checkbox', id: 'desf', checked: o.f, onchange: (e: Solto) => { o.f = e.target.checked } }), 'Preencher'),
      gm && !ap && h('label', { class: 'ck' }, h('input', { type: 'checkbox', id: 'desgm', checked: o.gm, onchange: (e: Solto) => { o.gm = e.target.checked } }), 'Só o mestre vê'),
      ap && h('p', {}, gm ? 'Clique ou arraste por cima do que quer apagar.' : 'Clique ou arraste por cima. Você só apaga o que desenhou.'), ['linha', 'seta', 'ret', 'circ'].includes(o.k) && h('small', {}, 'Com Shift, encaixa nas quinas da grade.'),
      h('div', { class: 'row' }, btn('Desfazer', desVolta, { c: 'sm', i: 'desfazer' }), btn('Apagar os meus', () => desApagar('Apagar os seus desenhos?', 'Some tudo o que você desenhou nesta cena.', mine), { c: 'sm' }), gm && btn('Apagar todos', () => desApagar('Apagar todos os desenhos?', 'Some o desenho de todo mundo nesta cena.', () => M.trCena(s, true)), { c: 'sm no' }))]
  }
  function tools() { const b: Solto = ([id, i, t]: Solto) => h('button', { title: t, 'aria-label': t, 'aria-pressed': String((JUNTAS[id] || [id]).includes(U.tool)), onclick: () => setTool((JUNTAS[id] || []).includes(U.tool) ? U.tool : ultima[id] || id) }, ic(i)); $('tools').replaceChildren(...TOOLS.filter(q => q[0] === 'desenho' ? podeDes() : q[0] !== 'vfx' || V.pode()).map(b), ...(isGM() && !S.readonly ? [h('hr', {}), ...GMT.map(b), h('hr', {}), h('button', { title: 'Desfazer (Ctrl+Z)', 'aria-label': 'Desfazer', onclick: () => U.desfaz() }, ic('desfazer')), h('button', { title: 'Refazer (Ctrl+Y)', 'aria-label': 'Refazer', style: 'transform:scaleX(-1)', onclick: () => U.refaz() }, ic('desfazer'))] : [])); fly() }
  function setTool(t: Solto) { V.larga(); U.tool = t; for (const k in JUNTAS) if (JUNTAS[k].includes(t)) ultima[k] = t; U.aim = null; M.reset(); tools(); bar(); M.kick() } U.onTool = () => fly(); U.setTool = setTool;
  /* controles da grade: usados na ferramenta e na aba Mestre */
  /* controles de transparência: "muda" recebe o campo e o valor novo */
  const transp = D.transp = (o: Solto, k: Solto, nome: Solto, muda: Solto) => { const v = Math.round((+o[k] || 0) * 100), out = h('output', {}, v + '%'); return h('label', { class: 'f' }, h('span', {}, nome + ': ', out), h('input', { type: 'range', id: 'tr' + k + (muda ? '' : 'e'), min: 0, max: 100, step: 5, value: v, oninput: (e: Solto) => { out.textContent = e.target.value + '%'; if (!muda) o[k] = e.target.value / 100 }, onchange: muda && ((e: Solto) => muda(k, e.target.value / 100)) })) };
  const transpCena = (s: Solto, k: Solto, nome: Solto) => transp(s, k, nome, (k: Solto, v: Solto) => S.patch('scene', s.id, { [k]: v }));
  const gridCtl = (s: Solto, k = '') => [h('label', { class: 'ck' }, h('input', { type: 'checkbox', id: 'gvis' + k, checked: s.grid !== false, onchange: (e: Solto) => S.patch('scene', s.id, { grid: e.target.checked }) }), 'Mostrar a grade'), h('label', { class: 'ck' }, h('input', { type: 'checkbox', id: 'gfre' + k, checked: !!s.free, onchange: (e: Solto) => { D.setFree(s.id, e.target.checked); U.toast(e.target.checked ? 'Movimento livre: as peças param em qualquer lugar.' : 'As peças voltaram a encaixar nas casas.') } }), 'Movimento livre'),
  f('Distância medida por', (() => { const e = h('select', { id: 'gmet' + k, onchange: (q: Solto) => S.patch('scene', s.id, { metric: q.target.value }) }, ...D.metricOpts().map((o: Solto) => h('option', { value: o[0], selected: (s.metric || '') === o[0] }, o[1]))); return e })()), btn('Criar ou editar formas', D.metrics, { c: 'sm', i: 'regua' })];
  /* grava as camadas da cena. Imagem que ainda está dentro da cena é guardada à parte logo depois */
  const camGrava = (s: Solto, l: Solto, undo = true) => {
    if (undo) U.pushUndo({ sid: s.id, p: { camadas: s.camadas || null, img: s.img || null } }); S.patch('scene', s.id, { camadas: l, img: null });
    for (const c of l) if (/^data:image\//.test(c.img || '')) S.imgSolta(c.img).then(async (v: Solto) => {/* espera a figura carregar antes de trocar, para ela não piscar */for (let i = 0; v !== c.img && i < 60 && !M.figura(v); i++)await new Promise<Solto>(q => setTimeout(q, 50)); const n = S.scenes[s.id]; if (v !== c.img && n?.camadas?.some((q: Solto) => q.img === c.img)) S.calado(() => camGrava(n, n.camadas.map((q: Solto) => q.img === c.img ? { ...q, img: v } : q), false)) })
  };
  U.camadaMuda = (id: Solto, b: Solto) => { const s = M.scene(); if (s) camGrava(s, M.camadas(s).map((q: Solto) => q.id === id ? { ...q, ...b } : q)) };
  const pisoFx = (l: Solto) => { const on = D.pisoLigado(), meu = S.camp.kinds.find((k: Solto) => k.own && k.tile === l); return [h('button', { class: 'lk', style: 'justify-self:start', onclick: () => D.meuPiso(null, (k: Solto) => { U.opt.tile = k.tile; fly() }) }, 'Criar um piso'), h('label', { class: 'ck', title: 'Vale para a campanha inteira' }, h('input', { type: 'checkbox', id: 'pisofx', checked: on, onchange: (e: Solto) => D.pisoLiga(e.target.checked) }), 'Pisos prontos têm efeito no jogo'), meu ? h('div', { class: 'col' }, h('small', {}, meu.name + ': ' + D.pisoTxt(l) + '.'), btn('Editar piso', () => D.meuPiso(meu), { c: 'sm', i: 'editar' })) : on && !'. '.includes(l) && h('div', { class: 'col' }, h('small', {}, M.TILES[l][0] + ': ' + D.pisoTxt(l) + '.'), btn('Mudar efeito', () => D.piso(l), { c: 'sm', i: 'editar' }))] };
  function fly() {
    const o = U.opt, s = M.scene();
    const abaPorta = (q: Solto) => { o.door = q; setTool('porta') }, topoP = () => abas([['parede', 'Parede', () => setTool('parede')], ['porta', 'Porta', () => abaPorta('porta')], ['janela', 'Janela', () => abaPorta('janela')]], U.tool === 'porta' ? o.door : 'parede'), topoC = () => abas([['piso', 'Piso', () => setTool('piso')], ['bloco', 'Blocos', () => setTool('bloco')], ['borracha', 'Borracha', () => setTool('borracha')]], U.tool);
    const pincel = (sala?: Solto) => h('div', { class: 'seg' }, ...[1, 2, 3, 5].map(n => h('button', { 'aria-pressed': String(!(sala && o.rect) && o.brush === n), 'aria-label': 'Pincel de ' + n, onclick: () => { o.brush = n; if (sala) o.rect = false; fly() } }, n)), sala && h('button', { 'aria-pressed': String(o.rect), onclick: () => { o.rect = true; fly() } }, 'Sala')); const sw = (l: Solto, k: Solto, v?: Solto) => h('div', { class: 'sw' }, ...l.map(([id, n, c]: Solto) => h('button', { 'aria-pressed': String(o[k] === id), onclick: () => { o[k] = id; fly() } }, c && h('i', { style: 'background:' + c }), n))); let x = null;
    if (U.tool === 'desenho' && s && podeDes()) x = desFly(s); else if (U.tool === 'vfx' && s && V.pode()) x = V.painel(); else if (isGM() && s) switch (U.tool) {
      case 'parede': x = [topoP(), h('p', {}, 'Clique ponto a ponto. Clique de novo no último ponto, ou aperte Esc, para terminar.'), btn('Gerar pela borda do piso', () => { const keep = (s.walls || []).filter((w: Solto) => w.t !== 'parede'); let l = G.autoWalls(s.tiles); for (const w of keep) if (w.x1 === w.x2 || w.y1 === w.y2) l = M.cut(l, [Math.min(w.x1, w.x2), Math.min(w.y1, w.y2), Math.max(w.x1, w.x2), Math.max(w.y1, w.y2)]); U.pushUndo({ sid: s.id, p: { walls: s.walls || [] } }); S.patch('scene', s.id, { walls: [...l, ...keep] }) }, { c: 'sm' })]; break;
      case 'porta': x = [topoP(), h('p', {}, 'Clique numa borda do quadriculado.' + (o.door === 'porta' ? ' No modo de mover, um clique abre a porta e o botão direito tranca.' : ' Dá para ver pela janela, mas não passar.'))]; break;
      case 'luz': {
        const l = (s.lights || []).find((q: Solto) => q.id === o.lightId); const L = l || o.light, set = (p: Solto) => { if (l) S.patch('scene', s.id, { lights: s.lights.map((q: Solto) => q.id === l.id ? { ...q, ...p } : q) }); else Object.assign(o.light, p); fly(); M.touch() }; const rg = (k: Solto, n: Solto, max: Solto) => h('label', { class: 'f' }, h('span', {}, n + ': ' + (L[k] || 0)), h('input', { type: 'range', id: 'lz' + k, min: 0, max, step: .5, value: L[k] || 0, onchange: (e: Solto) => set({ [k]: +e.target.value }) }));
        x = [h('h3', {}, l ? 'Luz escolhida' : 'Nova luz'), !l && h('p', {}, 'Clique no mapa para pôr. Arraste para mover.'), h('div', { class: 'sw' }, ...[['Tocha', 2, 6, '#ffb45e', 1], ['Lampião', 3, 8, '#ffd79a', 0], ['Fogueira', 4, 10, '#ff8f4a', 1], ['Lua', 1, 9, '#a9c8ff', 0], ['Magia', 2, 5, '#c79bff', 0]].map(p => h('button', { onclick: () => set({ bright: p[1], dim: p[2], color: p[3], flick: !!p[4] }) }, h('i', { style: 'background:' + p[3] }), p[0]))), rg('bright', 'Luz forte', 15), rg('dim', 'Luz fraca até', 25), h('div', { class: 'row' }, h('input', { type: 'color', id: 'lzcor', 'aria-label': 'Cor da luz', value: L.color, onchange: (e: Solto) => set({ color: e.target.value }) }), h('label', { class: 'ck' }, h('input', { type: 'checkbox', id: 'lzfl', checked: !!L.flick, onchange: (e: Solto) => set({ flick: e.target.checked }) }), 'Tremula')), l && h('div', { class: 'row' }, btn(l.on === false ? 'Acender' : 'Apagar luz', () => set({ on: l.on === false }), { c: 'sm' }), btn('Tirar', () => { S.patch('scene', s.id, { lights: s.lights.filter((q: Solto) => q !== l && q.id !== l.id) }); o.lightId = null; fly() }, { c: 'sm no' }), btn('Nova', () => { o.lightId = null; fly(); M.kick() }, { c: 'sm' }))]
      } break;
      case 'camada': { const l = M.camadas(s), tapa = l.some((c: Solto) => c.pos !== 'cima' && c.on !== false) && !(+s.pisoT > 0) && (s.tiles || []).some((q: Solto) => /[^.]/.test(q)); x = [h('h3', {}, 'Camadas'), D.camadas(l, (q: Solto) => camGrava(S.scenes[s.id] || s, q), { s, atual: () => M.camadas(S.scenes[s.id] || s), ajusta: (c: Solto) => D.ajusta(s, c, (p: Solto) => { const a = S.scenes[s.id]; if (!a) return; U.pushUndo({ sid: s.id, p: { w: a.w, h: a.h, tiles: a.tiles, walls: a.walls || [], blocks: a.blocks || [], lights: a.lights || [], camadas: a.camadas || null, img: a.img || null } }); S.patch('scene', s.id, p); D.cabe(s.id); setTimeout(M.fit, 60); U.toast('Sala ajustada: ' + p.w + ' × ' + p.h + ' casas.') }), sel: o.camada, escolhe: (id: Solto, ja: Solto) => { o.camada = id; if (ja) { fly(); M.kick() } } }), tapa && h('div', { class: 'col' }, h('small', {}, 'O piso pintado está cobrindo as imagens.'), btn('Deixar o piso transparente', () => S.patch('scene', s.id, { pisoT: 1 }), { c: 'sm' })), l.some((c: Solto) => +c.w > 0) && h('small', {}, 'Arraste a imagem no mapa para mover e o quadradinho do canto para mudar o tamanho. Com Shift, ela encaixa nas casas ou estica.')] } break;
      case 'piso': if (!M.pisos()[o.tile]) o.tile = 'p'; x = [topoC(), sw(Object.entries<Solto>(M.pisos()).filter(q => q[0] !== '.' || M.camadas(s).length).map(([k, t]: Solto) => [k, t[0], k === ' ' ? '#070b14' : t[1]]), 'tile'), ...pisoFx(o.tile), h('b', {}, 'Pincel'), pincel(true), M.camadas(s).length > 0 && transpCena(s, 'pisoT', 'Transparência do piso'), M.camadas(s).length > 0 && h('small', {}, 'Mostra as camadas de imagem. Com esta ferramenta aberta, só você ainda vê o piso de leve.')]; break;
      case 'bloco': x = [topoC(), sw(S.camp.kinds.filter((k: Solto) => !k.tile).map((k: Solto) => [k.id, k.name, M.rgba(k.color, 1)]), 'kind'), h('b', {}, 'Pincel'), pincel(), h('button', { class: 'lk', style: 'justify-self:start', onclick: () => D.list('kinds') }, 'Criar outros tipos'), transpCena(s, 'blocoT', 'Transparência dos blocos'), h('small', {}, 'Os blocos continuam funcionando mesmo invisíveis. Com esta ferramenta aberta, só você ainda os vê de leve.')]; break;
      case 'sinal': x = [h('h3', {}, 'Sinal'), h('p', {}, 'Clique no mapa para chamar a atenção de todos para um ponto. Com Shift, a visão de todos também vai até lá.'), btn('Olhem aqui', olhem, { c: 'sm', i: 'olho' }), h('small', {}, 'Leva a visão de todos para o que você está vendo agora.')]; break;
      case 'grade': x = [h('h3', {}, 'Grade e movimento'), ...gridCtl(s)]; break;
      case 'borracha': x = [topoC(), h('p', {}, 'Clique numa parede, porta, janela, luz ou bloco para apagar. O piso não se apaga: pinte outro por cima, ou Vazio.'), h('b', {}, 'Pincel'), pincel(), btn('Tirar todos os blocos', () => { U.pushUndo({ sid: s.id, p: { blocks: s.blocks || [] } }); S.patch('scene', s.id, { blocks: [] }) }, { c: 'sm' })]
    }
    const foco = $('fly').contains(document.activeElement) && (document.activeElement as Solto).id, rol = (fly as Solto).t === U.tool && $('fly').firstChild?.scrollTop || 0; (fly as Solto).t = U.tool; $('fly').replaceChildren(...(x ? [h('div', {}, ...x.filter(Boolean))] : [])); if (rol && x) $('fly').firstChild.scrollTop = rol; if (foco) document.getElementById(foco)?.focus({ preventScroll: true }); $('fly').style.top = (S.camp?.combat?.on || isGM()) ? '66px' : '8px'
  }
  /* olhem aqui: o mestre leva a visão de todos para o que ele está vendo */
  const olhem = () => { const s = M.scene(); if (!s) return; S.signal({ k: 'olhe', s: s.id, by: S.me.id, ...M.vista() }); U.toast('Todos agora veem o que você vê.') };
  function zoom() { $('zoom').replaceChildren(...[['mais', 'Aproximar', () => M.zoom(1.25)], ['menos', 'Afastar', () => M.zoom(.8)], ['centro', 'Enquadrar o mapa', () => M.fit()], ...(isGM() ? [['olho', 'Olhem aqui: leva a visão de todos para o que você vê agora', olhem]] : [])].map(([i, t, fn]) => h('button', { title: t, 'aria-label': t, onclick: fn }, ic(i)))) }

  /* ---------- iniciativa ---------- */
  function order() {
    const cb = S.camp.combat, s = M.scene(); let x = null;
    if (cb?.on) { const cur = S.chars[E.turnId(W())], mine = cur && U.can(cur); x = [h('b', {}, 'Rodada ' + cb.round), h('div', { class: 'q' }, ...cb.order.map((o: Solto, i: Solto) => { const c = S.chars[o.id]; if (!c || (!isGM() && (c.hidden || !M.sees(c.id)))) return null; return h('button', { class: i === cb.i ? 'on' : '', title: c.name + ', iniciativa ' + o.v, 'aria-label': c.name + (i === cb.i ? ', vez atual' : ''), onclick: () => { U.select(c.id); M.center(c.id) } }, disc(c)) }).filter(Boolean)), (isGM() || mine) && !S.readonly && btn('Passar a vez', () => run(E.nextTurn), { c: 'sm' }), isGM() && !S.readonly && h('button', { title: 'Quem está no combate', 'aria-label': 'Quem está no combate', style: 'padding:8px;font-size:15px', onclick: () => fightDlg() }, ic('elenco')), isGM() && !S.readonly && h('button', { title: 'Encerrar o combate', 'aria-label': 'Encerrar o combate', style: 'padding:8px;font-size:15px', onclick: () => D.ask('Encerrar o combate?', 'Efeitos com duração, invocações temporárias e variáveis de combate voltam ao começo.', 'Encerrar', () => run(E.endCombat)) }, ic('x'))] }
    else if (isGM() && s && !S.readonly) x = [btn('Iniciar combate', () => fightDlg(), { c: 'sm', i: 'espada' })];
    $('order').replaceChildren(...(x ? [h('div', {}, ...x.filter(Boolean))] : [])); const q = $('order').querySelector('.on'); if (q) q.parentElement.scrollLeft = q.offsetLeft - 80
  }

  /* escolher quem luta: serve para começar e para mudar a lista no meio do combate */
  function fightDlg() {
    const s = M.scene(), cb = S.camp.combat, on = !!cb?.on, sid = on ? cb.scene : s?.id, inn = new Set<Solto>(on ? cb.order.map((o: Solto) => o.id) : []), all = () => Object.values<Solto>(S.chars).filter((c: Solto) => c.scene === sid && !c.tpl).sort((a: Solto, b: Solto) => a.name.localeCompare(b.name)); if (!all().length) return U.toast('Não há personagens nesta cena.');
    const st = { ids: new Set<Solto>(on ? inn : all().filter(E.fights).map((c: Solto) => c.id)), v: {} }, tags = (c: Solto) => [c.hidden && 'escondido', c.down && 'caído', c.kind === 'objeto' && 'objeto', c.noTurn && c.kind !== 'objeto' && 'sem turno próprio'].filter(Boolean).join(', ');
    const m = D.open({
      float: true, key: 'fight', title: on ? 'Quem está no combate' : 'Quem entra no combate?', w: 560, draft: null, body: (_: Solto, rf: Solto) => [h('p', {}, on ? 'Marque quem deve entrar e desmarque quem sai. A vez atual não muda.' : 'Quem está escondido fica de fora até você marcar. Se entrar escondido, os jogadores não veem o nome dele na lista.'),
      ...S.camp.teams.map((t: Solto) => {
        const l = all().filter((c: Solto) => c.team === t.id); if (!l.length) return null; const full = l.every((c: Solto) => st.ids.has(c.id)); return h('div', {}, h('div', { class: 'row', style: 'border-bottom:2px solid var(--ink);padding-bottom:4px' }, h('i', { style: 'width:18px;height:18px;border-radius:50%;border:2px solid var(--ink);background:' + M.rgba(t.color, 1) }), h('b', { style: 'flex:1' }, t.name), h('button', { type: 'button', class: 'lk', onclick: () => { l.forEach((c: Solto) => full ? st.ids.delete(c.id) : st.ids.add(c.id)); rf() } }, full ? 'Tirar todos' : 'Marcar todos')),
          ...l.map((c: Solto) => h('div', { class: 'li' }, h('label', { class: 'ck', style: 'flex:1' }, h('input', { type: 'checkbox', id: 'fg' + c.id, checked: st.ids.has(c.id), onchange: (e: Solto) => { e.target.checked ? st.ids.add(c.id) : st.ids.delete(c.id); rf() } }), disc(c), h('span', { class: 't' }, h('b', {}, c.name), h('small', {}, tags(c) || (inn.has(c.id) ? 'iniciativa ' + cb.order.find((o: Solto) => o.id === c.id).v : '')))), c.hidden && st.ids.has(c.id) && btn('Revelar', () => { S.patch('char', c.id, { hidden: false }); rf() }, { c: 'sm', i: 'vigia' }), st.ids.has(c.id) && !inn.has(c.id) && h('input', { type: 'number', id: 'fv' + c.id, style: 'width:86px', placeholder: 'rolar', 'aria-label': 'Iniciativa de ' + c.name, title: 'Iniciativa. Vazio = rola o dado', value: (st.v as Solto)[c.id] ?? '', oninput: (e: Solto) => { (st.v as Solto)[c.id] = e.target.value } }))))
      }).filter(Boolean),
      h('small', {}, 'Deixe a iniciativa vazia para rolar, ou escreva o valor que saiu nos dados de verdade.')],
      foot: (m: Solto) => [h('span', { class: 'sp' }), btn('Cancelar', () => m.close()), btn(on ? 'Aplicar' : 'Começar com ' + st.ids.size, () => { const ids = [...st.ids].filter(i => S.chars[i]); if (!on && !ids.length) return U.toast('Marque pelo menos um personagem.'); m.close(); run(on ? (w: Solto) => E.changeCombat(w, ids.filter(i => !inn.has(i)), [...inn].filter(i => !st.ids.has(i)), st.v) : (w: Solto) => E.startCombat(w, sid, ids, st.v)) }, { c: 'go', i: on ? 'ok' : 'espada' })]
    }); return m
  }

  /* ---------- barra do personagem ---------- */
  const hpBar = (c: Solto) => { const mx = E.stat(W(), c, 'hpMax'); return h('div', { class: 'hp' }, h('i', { style: 'width:' + E.clamp(100 * c.hp / Math.max(1, mx), 0, 100) + '%' }), c.tmp > 0 && h('u', { style: 'width:' + E.clamp(100 * c.tmp / mx, 0, 98) + '%' }), h('span', {}, c.hp + ' / ' + mx + (c.tmp > 0 ? ' +' + c.tmp : ''))) };
  const varNext = (c: Solto, v: Solto) => { const r = (v.rules || []).filter((r: Solto) => +r.per > 1); let best = null; for (const q of r) { const k = (+c.prog?.[v.id + '.' + q.id] || 0) / q.per; if (k > 0 && (!best || k > best.k)) best = { k, q, n: Math.floor(+c.prog[v.id + '.' + q.id]) } } return best };
  const pips = (c: Solto, v: Solto) => { const w = W(), n = E.varVal(w, c, v.id), mx = E.varMax(w, c, v), nx = varNext(c, v); return h('span', { class: 'vv', style: '--c:' + M.rgba(v.color, 1), title: (v.desc || v.name) + (nx ? ' ' + nx.n + ' de ' + nx.q.per + ' ' + E.eventText(nx.q.on) : '') }, v.name, mx <= 12 && mx > 0 ? h('span', { class: 'pips' }, ...Array.from({ length: mx }, (_, i) => h('i', { class: i < n ? 'on' : '' }))) : h('b', {}, n + (mx < Infinity ? '/' + mx : '')), nx && h('span', { class: 'pg' }, h('i', { style: 'width:' + Math.min(100, nx.k * 100) + '%' }))) };
  function barChar() { const c = S.chars[U.sel]; if (c && U.can(c) && !c.tpl) return c; if (isGM()) return null; const mine = Object.values<Solto>(S.chars).filter((x: Solto) => U.can(x) && !x.tpl); return mine.find((x: Solto) => x.id === E.turnId(W())) || mine[0] || null }
  /* ---------- favoritos da barra: ações, testes e rolagens da ficha, com atalho de 1 a 9 ---------- */
  const favs = (c: Solto) => Array.isArray(c?.fav) ? c.fav.filter((k: Solto) => typeof k === 'string').slice(0, 12) : [];
  /* botão de uma ação na barra; n: número do atalho, quando é favorita */
  const acBtn = (w: Solto, c: Solto, a: Solto, n?: Solto) => { const kd = E.kindOf(S.camp, a), u = E.usable(w, c, a, { gm: isGM() }), costs = (a.cost?.vars || []).flatMap((v: Solto) => Array(Math.min(6, +v.n || 0)).fill(E.varDef(w, v.v)?.color || '#999')); return h('button', { class: 'ac' + (u.ok ? '' : ' off') + (n ? ' fv' : '') + (kd.id === 'tp_acao' ? '' : ' akc'), style: kd.id === 'tp_acao' ? null : '--ak:' + kd.cor, title: (n ? 'Atalho ' + n + '. ' : '') + a.name + '. ' + E.actionText(S.camp, a) + '. ' + (a.desc || '') + (u.ok ? '' : ' Agora não: ' + u.why.join('; ')), onclick: () => startAim(c, a) }, n && h('span', { class: 'fk' }, n), costs.length > 0 && h('span', { class: 'cs' }, ...costs.map((q: Solto) => h('i', { style: 'background:' + M.rgba(q, 1) }))), a.qty > 0 && h('span', { class: 'n' }, '×' + a.qty), ic(a.icon || 'espada'), h('span', {}, a.name), +c.cd?.[a.id] > 0 && h('em', {}, c.cd[a.id] + (c.cd[a.id] > 1 ? ' rodadas' : ' rodada'))) };
  /* o que ainda resta de cada tipo com limite: Ação sempre, os outros quando o personagem tem ação do tipo */
  const sobraTipos = (w: Solto, c: Solto, acts: Solto) => E.actKinds(S.camp).filter((k: Solto) => k.id === 'tp_acao' || acts.some((a: Solto) => E.kindOf(S.camp, a).id === k.id || (k.id === 'tp_reacao' && a.reage))).map((k: Solto) => { const m = E.kindMax(w, c, k), n = Math.max(0, m - E.kindUsed(c, k.id)); return m < Infinity && h('span', { class: 'vv' + (n ? '' : ' akz'), title: k.name + ': resta ' + n + ' de ' + m + ' neste turno' }, h('i', { class: 'akb', style: 'background:' + k.cor }), k.name + ' ' + n) });
  /* ações na ordem dos tipos, com o nome de cada grupo quando há mais de um */
  const porTipo = (w: Solto, c: Solto, l: Solto) => { const g = E.actKinds(S.camp).map((k: Solto) => [k, l.filter((a: Solto) => E.kindOf(S.camp, a).id === k.id)]).filter((q: Solto) => q[1].length); return g.flatMap(([k, q]: Solto) => [g.length > 1 && h('span', { class: 'akg', style: '--ak:' + k.cor }, k.name), ...q.map((a: Solto) => acBtn(w, c, a))]) };
  const quickTest = (c: Solto, a: Solto) => run((w: Solto) => E.sheetTest(w, c.id, a.id, { dc: null, bonus: 0, adv: 0 }), { ...privOf(), force: true });
  const favItem = (w: Solto, c: Solto, k: Solto, acts?: Solto) => { const [t, id] = k.split(':'); if (t === 'a') { const a = (acts || E.actionsOf(w, c)).find((x: Solto) => x.id === id); return a && { a } } if (t === 'at') { const a = E.byId(S.camp.attrs, id); if (!a) return null; const v = E.stat(w, c, 'attr:' + a.id); return { n: 'Teste de ' + a.name, sub: v > 0 ? '+' + v : String(v), go: () => quickTest(c, a) } } const q = SH.quickList(c, isGM()).find((x: Solto) => x.k === k); return q && { n: q.n, sub: q.f, go: () => SH.roll(c, q.n, q.f, q.ex?.()) } };
  const favBtn = (w: Solto, c: Solto, k: Solto, n: Solto, acts: Solto) => { const it = favItem(w, c, k, acts); if (!it) return null; if (it.a) return acBtn(w, c, it.a, n); return h('button', { class: 'ac fv', title: 'Atalho ' + n + '. ' + it.n + (it.sub ? ' (' + it.sub + ')' : ''), onclick: it.go }, h('span', { class: 'fk' }, n), ic('dado'), h('span', {}, it.n), it.sub && h('small', {}, it.sub)) };
  const useFav = (c: Solto, k: Solto) => { const it = favItem(W(), c, k); if (!it) return; if (it.a) startAim(c, it.a); else it.go() };
  function favDlg(c: Solto) {
    const st = { l: favs(c) }, w = W(), gm = isGM(); const grupos = [['Ações', E.actionsOf(w, c).map((a: Solto) => ['a:' + a.id, a.name, a.icon || 'espada'])], ['Testes de atributo', S.camp.attrs.map((a: Solto) => ['at:' + a.id, 'Teste de ' + a.name, 'dado'])], ['Rolagens da ficha', SH.quickList(c, gm).map((q: Solto) => [q.k, q.n + ' (' + q.f + ')', 'dado'])]];
    D.open({
      float: true, key: 'fav' + c.id, title: 'Favoritos de ' + c.name, w: 460, draft: null, body: (_: Solto, rf: Solto) => [h('p', {}, 'Marque o que aparece primeiro na barra de baixo. As 9 primeiras ganham atalho no teclado, de 1 a 9, na ordem em que você marcou.'),
      ...grupos.map(([t, l]) => l.length > 0 && fsx(t, h('div', {}, ...l.map(([k, n, i]: Solto) => { const at = st.l.indexOf(k); return h('label', { class: 'li' }, h('input', { type: 'checkbox', checked: at >= 0, onchange: (e: Solto) => { st.l = e.target.checked ? [...st.l.filter((q: Solto) => q !== k), k].slice(0, 12) : st.l.filter((q: Solto) => q !== k); rf() } }), ic(i), h('span', { class: 't' }, n), at >= 0 && h('b', { class: 'fk' }, at < 9 ? String(at + 1) : '★')) }))))],
      foot: (m: Solto) => [btn('Limpar', () => { st.l = []; m.refresh() }, { c: 'sm' }), h('span', { class: 'sp' }), btn('Cancelar', () => m.close()), btn('Salvar', () => { if (S.chars[c.id]) S.patch('char', c.id, { fav: st.l }); m.close(); bar() }, { c: 'go', i: 'ok' })]
    })
  }
  function bar() {
    const el = $('bar'); if (U.aim) { el.replaceChildren(aimBar()); pad(); return } const c = barChar(); if (!c || U.tool !== 'cursor' && !wide()) { el.replaceChildren(); pad(); return } const w = W(), cb = S.camp.combat, inC = cb?.on && cb.order.some((o: Solto) => o.id === c.id), acts = E.actionsOf(w, c), vs = S.camp.vars.filter((v: Solto) => E.hasVar(c, v, w));
    const y = el.querySelector('.acts')?.scrollLeft || 0; if (!acts.length && !vs.length && c.kind === 'objeto') { el.replaceChildren(); pad(); return }
    el.replaceChildren(h('div', { class: 'me' }, h('button', { class: 'id', style: 'background:' + M.rgba(M.teamColor(c), 1), title: 'Abrir a ficha em uma janela', onclick: () => { U.sel = c.id; M.kick(); openWin(c.id) } }, ic('janela'), disc(c), h('b', {}, c.name), h('small', { style: 'color:inherit;font-weight:600' }, 'CA ' + E.stat(w, c, 'ca') + (c.down ? ', caído' : '')), hpBar(c)),
      h('div', { class: 'rt' }, h('div', { class: 'vars' }, ...(inC ? sobraTipos(w, c, acts) : []), inC && h('span', { class: 'vv' }, 'Anda ' + (S.scenes[c.scene]?.free ? M.dist(Math.max(0, E.moveLeft(w, c))) : M.num(Math.max(0, E.moveLeft(w, c))) + ' casas')), !!+c.alt && !S.readonly && altCtl(c, 'vv'), ...vs.map((v: Solto) => pips(c, v)), !inC && !vs.length && h('span', { class: 'vv' }, 'Deslocamento ' + E.stat(w, c, 'move')), root.C?.botaoPend(c, w), c.pending?.length > 0 && btn('Escolher habilidade', () => choose(c), { c: 'sm go' }), U.para && h('button', { class: 'vv pvb', title: 'Suas rolagens e mensagens não vão para todos. Clique para voltar a mostrar para todos.', onclick: () => { U.para = ''; bar(); if (U.tab === 'registro') body() } }, ic('cadeado'), (paraOpts().find(o => o[0] === U.para) || [0, 'Privado'])[1]), !S.readonly && btn('', () => favDlg(c), { c: 'sm ic', i: 'estrela', t: 'Escolher os favoritos da barra (atalhos de 1 a 9)' })),
        h('div', { class: 'acts' }, ...favs(c).map((k: Solto, i: Solto) => favBtn(w, c, k, i + 1, acts)).filter(Boolean), ...porTipo(w, c, acts.filter((a: Solto) => !favs(c).includes('a:' + a.id))), !acts.length && !favs(c).length && h('span', { class: 'note' }, 'Sem ações. Abra a ficha para criar.')))));
    const q = el.querySelector('.acts'); if (q) q.scrollLeft = y; pad()
  }
  function pad() { const b = $('bar').firstChild?.offsetHeight || 0; U.pad = { t: $('order').firstChild ? 52 : 8, b: b ? b + 14 : 8 }; $('toasts').style.bottom = (b + 22) + 'px' }

  /* a roda do mouse anda para o lado na barra de ações e na ordem de iniciativa */
  const calm = matchMedia('(prefers-reduced-motion:reduce)');
  for (const [box, row] of [['bar', '.acts'], ['order', '.q']]) $(box).addEventListener('wheel', (e: Solto) => {
    const l = $(box).querySelector(row); if (!l || e.ctrlKey || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return; const mx = l.scrollWidth - l.clientWidth; if (mx < 2) return; e.preventDefault();
    const d = e.deltaY * (e.deltaMode === 1 ? 34 : e.deltaMode === 2 ? l.clientWidth : 1); if (Math.abs(d) < 40 || calm.matches) { l._to = null; l.scrollLeft += d; return }
    l._to = E.clamp((l._to ?? l.scrollLeft) + d, 0, mx); l.scrollTo({ left: l._to, behavior: 'smooth' }); clearTimeout(l._t); l._t = setTimeout(() => { l._to = null }, 260)
  }, { passive: false });

  /* ---------- mira ---------- */
  const ptMode = (g: Solto) => g.mode === 'area' || g.mode === 'point';
  function startAim(c: Solto, act: Solto) {
    const w = W(), u = E.usable(w, c, act, { gm: isGM() }); if (!u.ok) { U.toast(act.name + ': ' + u.why.join('; ') + '.'); return } const s = M.scene(); if (c.scene !== s.id) return U.toast(c.name + ' não está nesta cena.');
    const g = act.target, free = g.mode === 'point' && (act.steps || []).find((b: Solto) => b.type === 'blocks' && b.place === 'free'), pat = (act.steps || []).find((b: Solto) => b.type === 'blocks' && b.place !== 'free'), dt = (act.steps || []).find((b: Solto) => b.type === 'damage')?.dt;
    U.tool = 'cursor'; const A: Solto = U.aim = { actor: c.id, act, targets: [], cells: [], rot: 0, adv: 0, bonus: 0, dn: null, dd: null, point: null, pin: false, free, pat, valid: null, info: {}, color: dtN(dt)?.color || (act.steps || []).some((b: Solto) => b.type === 'heal') && '#8be0a4' || '#ffe28a', putColor: E.byId(S.camp.kinds, (free || pat)?.kind)?.color };
    if (g.mode === 'self' && !pat) return fire();
    if (['single', 'multi'].includes(g.mode)) {
      A.valid = ({} as Solto); for (const t of M.onScene()) if (M.sees(t.id) && (t.id !== c.id || g.who !== 'enemies')) { const r = E.canTarget(w, c, act, t); if (r && ['não é um alvo válido', 'não pode mirar em si', 'está caído'].includes(r)) continue; (A.valid as Solto)[t.id] = r; if (!r) info(A, t.id) }
      const ok = Object.keys((A.valid as Solto)).filter(k => !(A.valid as Solto)[k]); if (!ok.length) { U.aim = null; U.toast('Nenhum alvo ao alcance de ' + act.name + '.'); bar(); M.kick(); return }
    }
    else if (g.mode === 'around') { A.areaCells = E.areaOf(w, c, act); prev(A) }
    else if (g.mode === 'allies' || g.mode === 'enemies') { A.areaCells = null; A.targets = E.targetsOf(w, c, act, {}).filter((i: Solto) => M.sees(i)); A.valid = ({} as Solto); A.targets.forEach((i: Solto) => { (A.valid as Solto)[i] = ''; info(A, i) }) }
    else if (g.mode === 'self' && pat) { A.point = ({ x: c.x, y: c.y } as Solto); put(A) }
    if (!wide()) $('panel').classList.remove('open'); tools(); bar(); M.kick()
  }
  U.startAim = startAim;
  const info = (A: Solto, id: Solto) => { const w = W(), c = S.chars[A.actor], i = E.hitInfo(w, c, A.act, S.chars[id], { adv: A.adv, bonus: A.bonus, dn: A.dn, dd: A.dd }), m = A.act.hit?.mode; A.info[id] = m === 'ca' ? Math.round(i.p * 100) + '%' + (isGM() ? ' (CA ' + i.ca + ')' : '') : m === 'test' ? Math.round(i.p * 100) + '% de falhar' : 'alvo' };
  const prev = (A: Solto) => { const w = W(), c = S.chars[A.actor]; A.targets = E.targetsOf(w, c, A.act, { point: A.point, area: A.areaCells }).filter((i: Solto) => M.sees(i)); A.info = {}; A.targets.forEach((i: Solto) => info(A, i)) };
  const put = (A: Solto) => { if (A.pat && A.point) { const s = M.scene(); A.putCells = G.patCells(A.pat.pat || ['1'], A.rot, A.point).filter(([x, y]: Solto) => x >= 0 && y >= 0 && x < s.w && y < s.h && s.tiles[y]?.[x] !== ' ') } };
  /* blocos sempre caem em casas; o resto pode cair em qualquer ponto quando o movimento é livre */
  const ptAt = (A: Solto, p: Solto) => A.pat || A.free ? { x: p.cx, y: p.cy } : { x: p.ax, y: p.ay };
  function ptOk(A: Solto, p: Solto, quiet?: Solto) {
    const c = S.chars[A.actor], g = A.act.target, s = M.scene(); if (p.cx < 0 || p.cy < 0 || p.cx >= s.w || p.cy >= s.h) return false; if (g.mode === 'area' && (g.shape === 'cone' || g.shape === 'linha')) return p.cx !== c.x || p.cy !== c.y;
    const q = ptAt(A, p), b = { ...q, size: 1, scene: s.id }; if (!E.within(W(), c, b, E.rangeOf(W(), c, A.act))) { if (!quiet) U.toast('Fora de alcance.'); return false } if (g.los !== false && !G.sees(s, S.camp.kinds, c, b)) { if (!quiet) U.toast('Sem linha de visão até ali.'); return false } return true
  }
  /* altura do ponto mirado numa área: a escrita na barra; senão, a da peça que estiver ali */
  const altAt = (A: Solto, p: Solto) => A.alt ?? (+M.pilha(p.x, p.y)[0]?.alt || 0);
  const temAlt = () => M.onScene().some((c: Solto) => +c.alt && M.sees(c.id));
  const setPt = (A: Solto, p: Solto) => { A.point = ptAt(A, p); if (A.act.target.mode === 'area') { A.point.alt = altAt(A, p); A.areaCells = E.areaOf(W(), S.chars[A.actor], A.act, A.point); prev(A) } if (A.act.target.mode === 'point' && !A.pat && !A.free) A.putCells = [[A.point.x, A.point.y]]; put(A) };
  U.aimHover = (p: Solto) => { const A = U.aim; if (!A || A.pin || !ptMode(A.act.target) || A.free) return; const q = ptAt(A, p); if (A.point?.x === q.x && A.point?.y === q.y) return; if (ptOk(A, p, true)) setPt(A, p); else { A.areaCells = null; A.putCells = null; A.point = null; A.targets = [] } M.kick() };
  U.aimClick = (p: Solto, type: Solto) => {
    const A = U.aim, g = A.act.target; if (['single', 'multi'].includes(g.mode)) {
      const t = M.onScene().filter((c: Solto) => p.x >= c.x && p.y >= c.y && p.x < c.x + (c.size || 1) && p.y < c.y + (c.size || 1) && c.id in A.valid).sort((a: Solto, b: Solto) => (A.valid[a.id] ? 1 : 0) - (A.valid[b.id] ? 1 : 0))[0] || M.onScene().filter((c: Solto) => c.id in A.valid && !A.valid[c.id]).map((c: Solto) => [Math.hypot(G.center(c).x - p.x, G.center(c).y - p.y) - (c.size || 1) / 2, c]).filter((q: Solto) => q[0] < (type === 'touch' ? 1 : .4)).sort((a: Solto, b: Solto) => a[0] - b[0])[0]?.[1]; if (!t) return; if (A.valid[t.id]) { U.toast(t.name + ': ' + A.valid[t.id] + '.'); return }
      if (g.mode === 'single') { A.targets = [t.id]; return fire() } const i = A.targets.indexOf(t.id); if (i >= 0) A.targets.splice(i, 1); else A.targets.push(t.id); if (A.targets.length >= (+g.n || 1)) return fire(); bar(); M.kick(); return
    }
    if (!ptMode(g)) return; if (A.free) { const i = A.cells.findIndex((c: Solto) => c[0] === p.cx && c[1] === p.cy); if (i >= 0) A.cells.splice(i, 1); else { if (!ptOk(A, p)) return; if (A.cells.length >= (+A.free.n || 1)) return U.toast('Você já escolheu todas as casas.'); A.cells.push([p.cx, p.cy]) } A.point = A.cells[0] ? { x: A.cells[0][0], y: A.cells[0][1] } : null; bar(); M.kick(); return }
    if (!ptOk(A, p)) return; const pq = ptAt(A, p), same = A.pin && A.point && Math.hypot(A.point.x - pq.x, A.point.y - pq.y) < .6; setPt(A, p); if (type !== 'touch' && !A.pin || same) return fire(); A.pin = true; bar(); M.kick()
  };
  const altAim = (A: Solto) => h('label', { class: 'row nw', title: 'Altura do ponto mirado, em casas. Vazio: a altura da peça que estiver nele, ou o chão' }, 'Altura', h('input', { type: 'number', id: 'aimalt', value: A.alt ?? '', placeholder: 'auto', 'aria-label': 'Altura do ponto mirado, em casas', oninput: (e: Solto) => { A.alt = e.target.value === '' ? null : Math.round(+e.target.value || 0); if (A.point) { A.point = { ...A.point, alt: altAt(A, { x: A.point.x + .5, y: A.point.y + .5 }) }; prev(A) } M.kick() } }));
  U.cancelAim = () => { U.aim = null; bar(); M.kick() };
  function fire() {
    const A = U.aim; if (!A) return; if (ptMode(A.act.target) && !A.point) return U.toast('Escolha um lugar no mapa.'); if (['single', 'multi'].includes(A.act.target.mode) && !A.targets.length) return U.toast('Escolha um alvo.'); if (root.REAGE?.ocupado()) return U.toast('Espere a reação terminar.'); U.aim = null; bar(); M.kick();
    const faz = (x?: Solto) => run((w: Solto) => { const c = w.chars[A.actor]; if (!c) return null; const u = E.usable(w, c, A.act, { gm: isGM() }); if (!u.ok) return { err: A.act.name + ': ' + u.why.join('; ') + '.' }; return E.use(w, { actor: A.actor, act: A.act, targets: A.targets.filter((i: Solto) => w.chars[i]), point: A.point, cells: A.cells, rot: A.rot, adv: A.adv, bonus: A.bonus, dn: A.dn, dd: A.dd, item: A.act.item, ...x }) }); return root.REAGE ? root.REAGE.ataque(A, faz) : faz()
  }
  function aimBar() {
    const A = U.aim, g = A.act.target, n = A.targets.length, isPt = ptMode(g); const re = () => { for (const id in A.valid || {}) if (!A.valid[id]) info(A, id); if (A.areaCells) prev(A); bar(); M.kick() };
    const msg = g.mode === 'single' ? 'Clique no alvo.' : g.mode === 'multi' ? n + ' de ' + g.n + ' alvos escolhidos.' : A.free ? A.cells.length + ' de ' + (A.free.n || 1) + ' casas escolhidas.' : isPt ? (A.pin ? 'Confirme ou escolha outro lugar.' : 'Clique no lugar.') : n ? n + (n > 1 ? ' personagens atingidos.' : ' personagem atingido.') : 'Ninguém na área.';
    return h('div', { class: 'aimb' }, h('h3', {}, ic(A.act.icon), A.act.name), h('span', {}, msg), A.act.hit?.mode === 'ca' && h('span', { class: 'seg' }, ...[[-1, 'Desvantagem'], [0, 'Normal'], [1, 'Vantagem']].map(([v, t]) => h('button', { 'aria-pressed': String(A.adv === v), onclick: () => { A.adv = v; re() } }, t))), A.act.hit?.mode === 'ca' && (() => { const pl = E.hitPool(W(), S.chars[A.actor], A.act, {}, null), up = () => { for (const id in A.valid || {}) if (!A.valid[id]) info(A, id); if (A.areaCells) prev(A); M.kick() }, one = (k: Solto, v: Solto, t: Solto) => h('input', { type: 'number', id: 'aim' + k, min: 1, value: A[k] ?? v, 'aria-label': t, title: t, oninput: (e: Solto) => { A[k] = +e.target.value > 0 ? Math.floor(+e.target.value) : null; up() } }); return h('span', { class: 'row nw', title: 'Dados desta rolagem' }, 'Rola', one('dn', pl.n, 'Quantos dados'), 'd', one('dd', pl.d, 'Faces do dado')) })(), A.act.hit?.mode === 'ca' && h('label', { class: 'row nw' }, 'Bônus', h('input', { type: 'number', id: 'aimb', value: A.bonus, oninput: (e: Solto) => { A.bonus = +e.target.value || 0; for (const id in A.valid || {}) if (!A.valid[id]) info(A, id); M.kick() } })),
      g.mode === 'area' && temAlt() && altAim(A), A.pat && btn('Girar (R)', rotate, { c: 'sm', i: 'girar' }), h('span', { class: 'row' }, btn('Cancelar', U.cancelAim, { c: 'sm' }), g.mode !== 'single' && btn('Usar', fire, { c: 'sm go', i: 'ok' })))
  }
  const rotate = () => { const A = U.aim; if (!A?.pat) return; A.rot = (A.rot + 1) % 4; put(A); M.kick() };

  /* ---------- altura da peça ---------- */
  const subir = (c: Solto, to: Solto) => run((w: Solto) => E.climb(w, c.id, to, { gm: isGM() }), { move: true });
  const altTxt = (c: Solto) => +c.alt ? M.dist(+c.alt) : 'no chão';
  const altCtl = (c: Solto, cls = '') => h('span', { class: 'alt ' + cls, title: 'Altura da peça: voando, num telhado ou num buraco. Teclas Page Up e Page Down' }, btn('', () => subir(S.chars[c.id], (+S.chars[c.id].alt || 0) - 1), { c: 'sm ic', i: 'baixo', t: 'Descer uma casa' }), h('b', {}, altTxt(c)), btn('', () => subir(S.chars[c.id], (+S.chars[c.id].alt || 0) + 1), { c: 'sm ic', i: 'cima', t: 'Subir uma casa' }));

  /* ---------- seleção ---------- */
  /* peças escolhidas no mapa. U.sel é a principal (ficha e barra); U.multi, todas as marcadas à mão. Se U.sel muda por outro caminho, vale só ela */
  U.multi = new Set<Solto>(); U.selec = () => { const s = M.scene()?.id, ok = (i: Solto) => S.chars[i]?.scene === s && !S.chars[i].tpl, l = [...U.multi].filter(i => ok(i) && U.can(S.chars[i])); return l.includes(U.sel) ? l : U.sel && ok(U.sel) ? [U.sel] : [] };
  U.marca = (ids: Solto, modo: Solto) => { const a = new Set<Solto>(modo ? U.selec() : []); for (const i of ids) modo === 'troca' && a.has(i) ? a.delete(i) : a.add(i); U.multi = a; const l = [...a]; if (l.length) { if (!a.has(U.sel)) U.sel = l[l.length - 1] } else if (isGM()) U.sel = null; M.kick(); bar(); if (U.tab === 'ficha' || (wide() && U.tab === 'elenco')) body() };
  U.select = (id: Solto) => { U.sel = id; M.kick(); bar(); if (U.tab === 'ficha') body() };
  U.onSelect = (id: Solto) => { U.multi = new Set<Solto>(id ? [id] : []); if (id) { U.sel = id; M.kick(); bar(); if (U.tab === 'ficha' || (wide() && U.tab === 'elenco')) body() } else if (isGM()) { U.sel = null; M.kick(); bar(); if (U.tab === 'ficha') body() } };
  U.onOpen = (id: Solto) => { const c = S.chars[id]; if (c.shop?.open && !isGM()) return shopDlg(c); U.sel = id; bar(); openWin(id) };
  U.onMenu = (c: Solto) => { if (!U.selec().includes(c.id)) U.multi = new Set<Solto>([c.id]); U.sel = c.id; bar(); M.kick(); openWin(c.id) };
  const openTab = (t: Solto) => { U.tab = t; if (t === 'registro') U.unread = false; $('panel').classList.add('open'); tabs(); body() }; U.openTab = openTab;
  function tabs() { const l = [['ficha', 'ficha', 'Ficha'], ['registro', 'registro', 'Mesa'], ['elenco', 'elenco', 'Elenco'], ['diario', 'livro', 'Livros'], ...(isGM() ? [['mestre', 'mestre', 'Mestre']] : [])]; $('tabs').replaceChildren(...l.map(([id, i, n]) => h('button', { role: 'tab', 'aria-selected': String(U.tab === id && (wide() || $('panel').classList.contains('open'))), onclick: () => { if (!wide() && U.tab === id && $('panel').classList.contains('open')) { $('panel').classList.remove('open'); tabs(); return } openTab(id) } }, ic(i), n, id === 'registro' && U.unread && h('s', {})))) }
  let logPin = true;
  function body() { const el = $('body'); if (!wide() && !$('panel').classList.contains('open')) return; if (U.tab === 'registro') return logTab(el); const y = el.dataset.t === U.tab + (U.sel || '') ? el.scrollTop : 0, fo: Solto = document.activeElement?.id, fv = fo && el.contains(document.activeElement) ? (document.activeElement as Solto).value : null; el.dataset.t = U.tab + (U.sel || ''); el.replaceChildren(...[({ ficha: sheet, elenco: cast, diario: diary, mestre: gmTab } as Solto)[U.tab]()].flat(9).filter(Boolean)); el.scrollTop = y; if (fv != null) { const q = $(fo); if (q) { if ('value' in q && q.tagName !== 'BUTTON') q.value = fv; q.focus({ preventScroll: true }) } } }

  /* ---------- ficha ---------- */
  let amt = '10';
  function sheet(cw: Solto, o: Solto = {}) {
    const c = cw || S.chars[U.sel] || barChar(), wn = cw ? 'w' + cw.id : ''; if (!c) return h('div', { class: 'empty' }, h('h3', {}, isGM() ? 'Escolha uma peça' : 'Sem personagem ainda'), h('p', {}, isGM() ? 'Clique numa peça do mapa para ver a ficha dela, ou abra o Elenco.' : podeCriar() ? 'Crie o seu, ou espere o mestre dar o controle de um para você.' : 'O mestre precisa dar o controle de um personagem para você.'), isGM() ? btn('Abrir elenco', () => openTab('elenco')) : podeCriar() && btnCriar());
    const w = o.world || W(), gm = isGM(), own = U.can(c), full = gm || own, edit = gm || (own && S.camp.settings?.playersEdit), team = E.team(w, c), col = M.rgba(M.teamColor(c), 1);
    if (!full) return [h('div', { class: 'hd', style: 'background:' + col }, disc(c), h('h2', {}, c.name), h('p', {}, team?.name || '')), h('div', { class: 'sec' }, (c.effects || []).length > 0 && effs(c, false), c.shop?.open ? btn('Ver a loja', () => shopDlg(c), { c: 'go', i: 'loja' }) : h('p', {}, c.down ? 'Está caído.' : 'Você só vê o que está à vista.'), barChar() && btn('Entregar algo', () => giveDlg(barChar(), c), { i: 'mao' }))];
    const nm = (n: Solto, v: Solto, k: Solto) => { const why = E.modSum(w, c, k).why; return h('div', { title: why.length ? why.join('\n') : null }, h('b', {}, v), h('small', {}, n)) };
    const mexe = edit && !S.readonly && !o.demo;
    /* cada parte da ficha; um modelo escolhe quais aparecem, em que ordem e com que nome */
    const P: Solto = {
      conteudo: () => root.C?.secao(c, { w, gm, own, demo: o.demo, wn }), retrato: () => (cw || o.demo) && h('div', { class: 'row nw', style: 'gap:12px' }, h('span', { class: 'pt' }, disc(c)), h('div', {}, h('h2', { style: 'font-size:20px' }, c.name), h('p', {}, [team?.name, 'nível ' + E.nivel(w, c)].filter(Boolean).join(', ')))),
      vida: () => [hpBar(c), edit && !c.tpl && h('div', { class: 'row nw' }, h('input', { type: 'number', id: 'amt' + wn, min: 0, value: amt, 'aria-label': 'Quantidade de vida', oninput: (e: Solto) => { amt = e.target.value } }), btn('Dano', () => run((v: Solto) => E.adjust(v, c.id, -Math.abs(+amt || 0), false)), { c: 'sm no' }), btn('Curar', () => run((v: Solto) => E.adjust(v, c.id, Math.abs(+amt || 0), false)), { c: 'sm' }))],
      nums: (q: Solto) => { const sg = (v: Solto) => v > 0 ? '+' + v : v, md = (k: Solto) => (m => (m.flat >= 0 ? '+' : '') + m.flat + (m.pct ? ' ' + (m.pct > 0 ? '+' : '') + m.pct + '%' : ''))(E.modSum(w, c, k)), V: Solto = { init: () => sg(E.stat(w, c, 'init')), dmg: () => md('dmg'), atk: () => md('atk'), level: () => E.nivel(w, c) }, l = (q.only || SH.NUMS.slice(0, 4).map((x: Solto) => x[0])).map((k: Solto) => SH.NUMS.find((x: Solto) => x[0] === k)).filter(Boolean); return l.length > 0 && h('div', { class: 'nums', style: 'grid-template-columns:repeat(' + (l.length === 5 || l.length === 6 || l.length === 9 ? 3 : Math.min(4, l.length)) + ',1fr)' }, ...l.map(([k, n]: Solto) => nm(q.names?.[k] || n, (V[k] || (() => E.stat(w, c, k)))(), k))) },
      vars: (q: Solto) => (l => l.length > 0 && [...l.map((v: Solto) => {
        const n = E.varVal(w, c, v.id), mx = E.varMax(w, c, v), g = E.modSum(w, c, 'gain:' + v.id); return h('div', { class: 'vrow', style: '--c:' + M.rgba(v.color, 1) }, h('b', {}, v.name), h('span', { class: 'row nw', style: 'gap:3px' }, gm && btn('', () => varAdj(c, v, -1), { c: 'sm ic', i: 'menos', t: 'Tirar 1 de ' + v.name }), h('b', { class: 'n' }, n + (mx < Infinity ? '/' + mx : '')), gm && btn('', () => varAdj(c, v, 1), { c: 'sm ic', i: 'mais', t: 'Dar 1 de ' + v.name })),
          h('div', { class: 'bar' }, ...(v.rules || []).map((r: Solto) => { const p = +c.prog?.[v.id + '.' + r.id] || 0; return h('span', {}, E.ruleText(r) + (+r.per > 1 ? ' (' + Math.floor(p) + ' de ' + r.per + ')' : ''), +r.per > 1 && h('span', { class: 'pg', style: +r.gain < 0 ? '--c:var(--red)' : '' }, h('i', { style: 'width:' + Math.min(100, 100 * p / r.per) + '%' }))) }), g.pct !== 0 && h('span', { style: 'color:var(--okc);font-weight:650' }, 'Ganho ' + (g.pct > 0 ? '+' : '') + g.pct + '%: ' + g.why.join(', '))))
      })])((q.only ? q.only.map((i: Solto) => E.byId(S.camp.vars, i)).filter(Boolean) : S.camp.vars).filter((v: Solto) => E.hasVar(c, v, w))),
      efeitos: () => (c.effects || []).length ? effs(c, gm && !o.demo) : h('small', {}, 'Nenhum efeito agora.'),
      atributos: (q: Solto) => {
        const all = w.camp.attrs, l = q.only ? q.only.map((i: Solto) => E.byId(all, i)).filter(Boolean) : all, fill = q.edit && !S.readonly && (o.demo || gm || (own && md?.fill !== false)); if (!l.length) return h('small', {}, 'Nenhum atributo escolhido.');
        return h('div', { class: 'at' + (fill ? ' ed' : '') }, ...l.map((a: Solto) => { const v = E.stat(w, c, 'attr:' + a.id), b = h('button', { type: 'button', title: 'Rolar teste de ' + a.name, onclick: () => testDlg(c, a) }, h('b', {}, v > 0 ? '+' + v : v), a.name); return fill ? h('div', {}, b, h('input', { type: 'number', id: 'at' + c.id + wn + a.id, 'aria-label': 'Valor de ' + a.name, title: 'Valor de ' + a.name + ', sem contar efeitos e itens', value: c.attrs?.[a.id] ?? 0, onchange: (e: Solto) => { const n = S.chars[c.id]; if (n && !o.demo) S.patch('char', c.id, { attrs: { ...n.attrs, [a.id]: +e.target.value || 0 } }) } })) : b }))
      },
      acoes: () => h('div', {}, ...E.actionsOf(w, c).map((a: Solto) => { const u = E.usable(w, c, a, { gm }), minha = mexe && (c.actions || []).find((q: Solto) => q.id === a.id); const linha = h('button', { class: 'li', onclick: () => startAim(c, a), disabled: c.tpl }, ic(a.icon || 'espada'), h('span', { class: 't' }, h('b', {}, a.name + (a.qty > 0 ? ' ×' + a.qty : '')), h('small', {}, [E.actionText(S.camp, a), a.hit?.mode === 'ca' ? 'rola ' + E.hitText(S.camp, a.hit) + ' contra CA' : a.hit?.mode === 'test' ? 'alvo testa ' + attrN(a.hit.attr) + ' CD ' + a.hit.dc : '', (a.steps || []).map((s: Solto) => E.stepText(S.camp, s)).join(', ')].filter(Boolean).join('. ')), (a.conds?.list || []).length > 0 && h('small', {}, 'Só quando: ' + a.conds.list.map((q: Solto) => E.condText(S.camp, q)).join(a.conds.mode === 'any' ? ' ou ' : ' e ')), !u.ok && !c.tpl && h('small', { style: 'color:var(--red);font-weight:600' }, u.why.join('; ')))); return minha ? h('div', { class: 'lie' }, linha, btn('', () => editaAcao(c.id, minha), { c: 'sm ic', i: 'editar', t: 'Editar ' + a.name })) : linha })),
      vantagens: () => !(c.traits || []).length ? mexe && h('small', {}, 'Nenhuma ainda.') : h('div', {}, ...c.traits.map((t: Solto) => { const q = t.ref ? E.byId(S.camp.traits, t.ref) : t; return q && h('div', { class: 'li' }, ic(q.good === false ? 'quebra' : 'estrela'), h('span', { class: 't' }, h('b', {}, q.name), h('small', {}, q.desc)), mexe && btn('', () => editaVant(c.id, t), { c: 'sm ic', i: 'editar', t: 'Editar ' + q.name })) })),
      auras: () => (c.auras || []).length > 0 && [...c.auras.map((a: Solto, i: Solto) => h('div', { class: 'row' }, h('span', { style: 'flex:1' }, h('b', {}, a.name || 'Aura'), ' ', h('small', {}, 'até ' + a.r + ' casas: ' + (a.mods || []).map((m: Solto) => (E.statList(S.camp).find((s: Solto) => s[0] === m.s)?.[1] || '') + ' ' + (m.op === '=' ? '= ' : m.v >= 0 ? '+' : '') + m.v + (m.op === '%' ? '%' : '')).join(', '))), own && btn(a.on === false ? 'Ligar' : 'Desligar', () => S.patch('char', c.id, { auras: c.auras.map((q: Solto, j: Solto) => j === i ? { ...q, on: a.on === false } : q) }), { c: 'sm' })))],
      bolsa: () => [h('div', { class: 'row' }, ...S.camp.currencies.map((m: Solto) => h('span', { class: 'tag' }, ic('moeda'), (+c.coins?.[m.id] || 0) + ' ' + m.name.toLowerCase()))), h('div', {}, ...(c.inv || []).map((i: Solto) => h('div', { class: 'li' }, ic(i.icon || 'mochila'), h('span', { class: 't' }, h('b', {}, i.name + (i.qty > 1 ? ' ×' + i.qty : '')), h('small', {}, i.desc)), i.equip && own && btn(i.on ? 'Tirar' : 'Equipar', () => run((v: Solto) => E.equip(v, c.id, i.id, !i.on), { move: true }), { c: 'sm' + (i.on ? ' go' : '') }))), !(c.inv || []).length && h('small', {}, 'Sem itens.'))],
      notas: () => c.notes && (edit || o.demo) && h('p', { style: 'white-space:pre-wrap' }, c.notes)
    };
    const T: Solto = { vars: 'Variáveis', efeitos: 'Efeitos', atributos: 'Atributos', acoes: 'Ações', vantagens: 'Vantagens e desvantagens', auras: 'Auras', bolsa: 'Bolsa', notas: 'Anotações' }, X: Solto = { acoes: () => mexe && btn('', () => novaAcao(c), { c: 'sm ic', i: 'mais', t: 'Adicionar ação' }), vantagens: () => mexe && btn('', () => D.addTrait(c.traits || [], (n: Solto) => mudaLista(c.id, 'traits', (l: Solto) => [...l, n]), gm), { c: 'sm ic', i: 'mais', t: 'Adicionar vantagem ou desvantagem' }), efeitos: () => gm && btn('Aplicar', () => D.pickFrom('Aplicar efeito em ' + c.name, () => S.camp.effects, (e: Solto) => run((v: Solto) => { const tx = new E.Tx(v); E.giveEffect(tx, null, c.id, e.id, e.rounds, 1); const o = tx.done(); o.head = { actor: c.id, name: c.name, team: c.team, title: 'Efeito' }; return o })), { c: 'sm', i: 'mais' }), bolsa: () => !c.tpl && btn('Entregar', () => giveDlg(c), { c: 'sm', i: 'mao' }) };
    const part = (q: Solto) => { const n = q.kind === 'campos' ? SH.fields(c, q, { can: !S.readonly && !o.demo && (gm || (own && md.fill !== false)), gm, pre: 'fl' + c.id + wn + '_', demo: o.demo, world: o.world }) : P[q.kind]?.(q); if (!n) return null; const t = q.title || T[q.kind]; return h('div', { class: 'sec', inert: o.demo && q.kind !== 'campos' || null }, t && h('h3', {}, t, !o.demo && X[q.kind]?.()), n) };
    const md = o.model || E.sheetOf(S.camp, c), secs = md ? (md.sections.some((q: Solto) => q.kind === 'conteudo') ? md.sections : [{ kind: 'conteudo' }, ...md.sections]) : SH.STD.map((kind: Solto) => ({ kind })), tb = [...new Set<Solto>(secs.map((q: Solto) => (q.tab || '').trim()).filter(Boolean))], key = c.id + (md?.id || ''); if (tb.length && !tb.includes(U.shTab[key])) U.shTab[key] = tb[0];
    const cur = U.shTab[key], main = [...secs.filter((q: Solto) => !(q.tab || '').trim()).map(part), tb.length > 1 && h('div', { class: 'sub in', role: 'tablist' }, ...tb.map(t => h('button', { type: 'button', role: 'tab', 'aria-selected': String(t === cur), onclick: () => { U.shTab[key] = t; if (o.demo) return o.redraw?.(); body(); drawWins() } }, t))), ...secs.filter((q: Solto) => (q.tab || '').trim() === cur && cur).map(part)];
    if (o.demo) return main.filter(Boolean);
    return [!cw && h('div', { class: 'hd', style: 'background:' + col }, disc(c), h('h2', {}, c.name), h('p', {}, [team?.name, 'nível ' + E.nivel(w, c), c.tpl && 'modelo', c.hidden && 'escondido'].filter(Boolean).join(', '))),
    h('div', { class: 'sec' }, h('div', { class: 'row' }, !cw && btn('Abrir em janela', () => openWin(c.id), { c: 'sm', i: 'janela' }), !cw && edit && btn('Editar', () => openWin(c.id, 1), { c: 'sm', i: 'editar' }), own && btn(c.light?.on ? 'Apagar luz' : 'Acender luz', () => S.patch('char', c.id, { light: { ...c.light, on: !c.light?.on } }), { c: 'sm', i: 'luz' }), gm && !c.tpl && btn(c.hidden ? 'Mostrar' : 'Esconder', () => S.patch('char', c.id, { hidden: !c.hidden }), { c: 'sm', i: c.hidden ? 'vigia' : 'oculto' }), c.shop?.open && btn('Loja', () => shopDlg(c), { c: 'sm', i: 'loja' }), own && !c.tpl && !S.readonly && h('span', { class: 'row nw', style: 'gap:6px' }, 'Altura', altCtl(c)), gm && c.down && btn('Levantar', () => S.patch('char', c.id, { down: false, hp: Math.max(1, c.hp) }), { c: 'sm' })), D.faseLinha?.(c, mexe)),
    gm && !c.tpl && h('div', { class: 'sec' }, h('div', { class: 'g2' }, f('Time', (() => { const s = h('select', { id: 'sht' + wn, onchange: (e: Solto) => S.patch('char', c.id, { team: e.target.value }) }, ...S.camp.teams.map((t: Solto) => h('option', { value: t.id, selected: t.id === c.team }, t.name))); return s })()), f('Quem controla', (() => { const ps = Object.values<Solto>(S.players).filter((p: Solto) => p.id !== S.me.id || S.mode === 'local'), s = h('select', { id: 'shc' + wn, onchange: (e: Solto) => S.patch('char', c.id, { controllers: e.target.value ? [e.target.value] : [] }) }, h('option', { value: '' }, 'só o mestre'), ...ps.map((p: Solto) => h('option', { value: p.id, selected: c.controllers?.[0] === p.id }, (p.nick || 'Jogador') + (c.controllers?.length > 1 && c.controllers[0] === p.id ? ' e mais ' + (c.controllers.length - 1) : '')))); return s })()))),
    ...main]
  }
  U.shTab = {};
  /* corpo da ficha para a prévia do editor de modelos */
  U.sheetBody = (c: Solto, o: Solto) => { const box = h('div', {}), dr = () => box.replaceChildren(...sheet(c, { ...o, redraw: dr }).flat(9).filter(Boolean)); dr(); return box };
  const varAdj = (c: Solto, v: Solto, d: Solto) => run((w: Solto) => { const tx = new E.Tx(w); E.addVar(tx, c.id, v.id, d, 'mestre'); const o = tx.done(); o.head = { actor: c.id, name: c.name, team: c.team, title: 'Ajuste de ' + v.name }; return o });
  const effs = (c: Solto, gm: Solto) => h('div', { class: 'row' }, ...(c.effects || []).map((e: Solto) => { const d = E.effDef(W(), e); return h('span', { class: 'eff', style: '--c:' + M.rgba(d.color, 1), title: d.desc || '' }, h('i', {}), d.name + (e.stacks > 1 ? ' ×' + e.stacks : '') + (e.rounds ? ', ' + e.rounds + (e.rounds > 1 ? ' rodadas' : ' rodada') : ''), gm && h('button', { title: 'Remover ' + d.name, 'aria-label': 'Remover ' + d.name, onclick: () => S.patch('char', c.id, { effects: c.effects.filter((q: Solto) => q.id !== e.id) }) }, ic('x'))) }));

  /* ---------- fichas em janela solta ---------- */
  /* cada janela mostra a ficha e, para quem pode editar, as abas de edição, que salvam sozinhas */
  const wins = new Map<Solto, Solto>(); let wz = 1; U.wins = wins;
  const canEdit = (c: Solto) => !S.readonly && (isGM() || (U.can(c) && S.camp.settings?.playersEdit));
  function openWin(id: Solto, tab?: Solto) {
    const c = S.chars[id]; if (!c) return; if (!U.can(c) && !isGM()) return openTab('ficha'); let w = wins.get(id); if (w) { if (w.min) w.mini(); if (tab != null) w.go(tab); w.raise(); return w }
    const n = D.newWin(), geo = S.ls.get('mesa.jan.' + id) || {}, body = h('div', { class: 'wb' }), sub = h('div', { class: 'sub', role: 'tablist' }), face = h('span', { class: 'wf' }), ttl = h('h2', {}), bm = h('button', { type: 'button', onclick: () => w.mini() }), head = h('div', { class: 'mh' }, face, ttl, bm, h('button', { type: 'button', title: 'Fechar', 'aria-label': 'Fechar ficha', onclick: () => w.close() }, ic('x'))), grip = h('div', { class: 'grip', 'aria-hidden': 'true' });
    const el = h('section', { class: 'win', role: 'dialog', 'aria-label': 'Ficha', tabIndex: -1 }, head, sub, body, grip); const full = () => E.clone({ ...E.newChar({}), ...S.chars[id] }); const J = JSON.stringify;
    w = { id, n, el, tab: tab || 0, d: full(), t: 0, min: false }; w.b = E.clone(w.d);
    /* grava só o que mudou desde a última vez */
    w.commit = () => { clearTimeout(w.t); w.t = 0; if (!S.chars[id]) return; const p: Solto = {}; for (const k of new Set<Solto>([...Object.keys(w.d), ...Object.keys(w.b)])) if (J(w.d[k]) !== J(w.b[k])) { p[k] = w.d[k] === undefined ? null : E.clone(w.d[k]); w.b[k] = E.clone(w.d[k]) } if (p.name !== undefined && !String(p.name).trim()) delete p.name; if (Object.keys(p).length) D.saveChar(id, p) };
    /* traz o que mudou na mesa (dano, efeitos) sem apagar o que está sendo escrito aqui */
    w.pull = () => { const s = full(); let ch = false; for (const k of new Set<Solto>([...Object.keys(s), ...Object.keys(w.b)])) if (J(s[k]) !== J(w.b[k])) { if (J(w.d[k]) === J(w.b[k])) { w.d[k] = s[k]; ch = true } w.b[k] = E.clone(s[k]) } return ch };
    w.rf = () => { w.commit(); w.draw() };
    w.draw = () => {
      const c = S.chars[id]; if (!c) return w.close(); const ed = canEdit(c), T = [['Ficha'], ...(ed ? D.charTabs(isGM(), false) : [])]; if (w.tab >= T.length) w.tab = 0; const a: Solto = document.activeElement, in1 = el.contains(a), fo = in1 && a.id, ss = in1 && a.selectionStart, se = in1 && a.selectionEnd, fv = in1 && 'value' in a && w.tab === 0 ? a.value : null, y = body.scrollTop;
      w.top(); bm.title = w.min ? 'Mostrar a ficha' : 'Recolher a ficha'; bm.setAttribute('aria-label', bm.title); bm.replaceChildren(ic(w.min ? 'mais' : 'menos'));
      sub.hidden = T.length < 2; sub.replaceChildren(...T.map((t, i) => h('button', { type: 'button', role: 'tab', 'aria-selected': String(i === w.tab), onclick: () => w.go(i) }, t[0]))); D.ids(n * 1000);
      if (!w.tab) body.replaceChildren(...sheet(c).flat(9).filter(Boolean)); else { body.replaceChildren(...[T[w.tab][1](w.d, w.rf)].flat(9).filter(Boolean)); if (w.tab === 1 && (isGM() || (c.dono && c.dono === euJogo()))) body.append(btn('Apagar ficha', () => D.ask('Apagar “' + c.name + '”?', 'A ficha some para todos. Ctrl+Z traz de volta enquanto a mesa estiver aberta.', 'Apagar', () => { clearTimeout(w.t); wins.delete(id); el.remove(); if (U.sel === id) U.sel = null; S.del('char', id); bar(); body2() }), { c: 'no', i: 'lixo' })); w.b = ((b) => { for (const k in w.d) if (J(w.d[k]) !== J(b[k]) && !w.t) b[k] = E.clone(w.d[k]); return b })(w.b) }
      body.classList.toggle('ed', !!w.tab); body.scrollTop = y; if (fo) { const q = $(fo); if (q && el.contains(q)) { if (fv != null && q.tagName !== 'BUTTON') q.value = fv; D.refocus(el, fo, ss, se) } }
    };
    const sheet = (c: Solto) => root.U.sheet(c);
    w.top = () => { const c = S.chars[id]; head.style.background = M.rgba(M.teamColor(c), 1); face.replaceChildren(disc(c)); ttl.textContent = c.name };
    w.go = (i: Solto) => { w.commit(); w.pull(); w.tab = i; body.scrollTop = 0; w.draw() }; w.raise = () => { el.style.zIndex = ++wz };
    w.mini = () => { w.min = !w.min; el.classList.toggle('min', w.min); w.draw(); w.save() }; w.save = () => S.ls.set('mesa.jan.' + id, { x: el.offsetLeft, y: el.offsetTop, w: w.min ? geo.w : el.offsetWidth, h: w.min ? geo.h : el.offsetHeight });
    w.close = () => { w.commit(); wins.delete(id); el.remove() };
    /* campos digitados salvam depois de uma pausa; listas e marcações salvam na hora */
    body.addEventListener('input', () => { if (!w.tab) return; clearTimeout(w.t); w.t = setTimeout(w.commit, 500) }); body.addEventListener('change', () => { if (w.tab) w.commit() });
    el.addEventListener('pointerdown', w.raise); el.addEventListener('keydown', (e: Solto) => { if (e.key === 'Escape' && !D.stack.some((m: Solto) => m.el.contains(e.target))) { e.stopPropagation(); w.close(); $('cv').focus({ preventScroll: true }) } });
    const place = D.drag(el, head, { raise: w.raise, done: w.save }); grip.addEventListener('pointerdown', (e: Solto) => { e.preventDefault(); e.stopPropagation(); grip.setPointerCapture(e.pointerId); const x0 = e.clientX - el.offsetWidth, y0 = e.clientY - el.offsetHeight, mv = (q: Solto) => { geo.w = E.clamp(q.clientX - x0, 290, innerWidth); geo.h = E.clamp(q.clientY - y0, 200, innerHeight); el.style.width = geo.w + 'px'; el.style.height = geo.h + 'px' }, up = () => { grip.removeEventListener('pointermove', mv); grip.removeEventListener('pointerup', up); w.save() }; grip.addEventListener('pointermove', mv); grip.addEventListener('pointerup', up) });
    D.bordas(el, () => { geo.w = el.offsetWidth; geo.h = el.offsetHeight; w.save() }); wins.set(id, w); $('wins').append(el); const sm = D.small(), A = D.area(el), gw = sm ? A.w - 16 : Math.min(geo.w || 430, A.w - 16), gh = sm ? Math.round(A.h * .56) : Math.min(geo.h || Math.min(640, A.h - 90), A.h - 20); geo.w = gw; geo.h = gh; el.style.width = gw + 'px'; el.style.height = gh + 'px'; w.draw(); const k = wins.size - 1; place(geo.x ?? (sm ? 8 : Math.max(8, $('stage').getBoundingClientRect().right - gw - 14 - k * 30)), geo.y ?? (sm ? 56 : 62 + k * 30)); w.raise(); el.focus({ preventScroll: true }); return w
  }
  U.openWin = openWin; U.sheet = (c: Solto) => sheet(c);
  const body2 = () => body();
  const drawWins = () => { for (const w of [...wins.values()]) { if (!S.chars[w.id]) { w.close(); continue } const ch = w.pull(); w.top(); if (!w.min && (!w.tab || ch)) w.draw() } };

  /* ---------- registro e conversa ---------- */
  const dies = (l: Solto, m = 14) => (l || []).flatMap((q: Solto) => q.r.map((r: Solto, i: Solto) => [r, q.k[i], q.s])).slice(0, m).map((q: Solto) => h('span', { class: 'dd' + (q[1] ? '' : ' x') + (q[0] === q[2] ? ' m' : '') }, q[0]));
  const sg = (n: Solto) => n >= 0 ? ' + ' + n : ' − ' + Math.abs(n);
  /* os dados de uma rolagem de acerto ou teste: um dado só, ou todos eles */
  const rolled = (l: Solto) => l.r ? [h('small', {}, l.r.length + 'd' + l.pd + ' '), ...l.r.slice(0, 20).map((q: Solto) => h('span', { class: 'dd' + (q === l.pd ? ' m' : '') }, q))] : h('span', { class: 'dd m', title: l.pd ? 'd' + l.pd : null }, l.nat);
  /* personagem que o jogador não deve saber que está ali */
  const veil = (id: Solto) => { const c = S.chars[id]; return !isGM() && !!c && !U.can(c) && (c.hidden || (!M.met.has(id) && !M.sees(id))) };
  function line(e: Solto, l: Solto) {
    const n = h('b', {}, l.t ? nameOf(e, l.t) : ''), two = l.two ? ' (' + l.two.join(' e ') + ')' : ''; switch (l.k) {
      case 'hit': return h('li', {}, n, ': ', rolled(l), two + sg(l.b) + ' = ', h('b', {}, l.total), ' contra CA ' + l.ca + '. ', h('b', { style: 'color:var(' + (l.ok ? '--okc' : '--red') + ')' }, l.crit ? 'Crítico!' : l.ok ? 'Acerta.' : 'Erra.'));
      case 'test': return h('li', {}, n, ' testa ' + attrN(l.attr) + ': ', rolled(l), two + sg(l.b) + ' = ', h('b', {}, l.total), l.dc != null ? ' contra CD ' + l.dc + '. ' : '', l.ok != null && h('b', { style: 'color:var(' + (l.ok ? '--okc' : '--red') + ')' }, l.ok ? 'Passa.' : 'Falha.'));
      case 'dmg': return h('li', {}, n, ' sofre ', h('b', {}, l.a), ' de dano' + (dtN(l.dt) ? ' de ' + dtN(l.dt).name.toLowerCase() : '') + '. ', ...dies(l.dice), l.f && h('small', {}, ' ' + l.f + (l.crit ? ', crítico' : '') + (l.res != null ? ', recebe ' + l.res + '%' : '') + (l.abs ? ', ' + l.abs + ' na vida temporária' : '')));
      case 'heal': return h('li', {}, n, ' recupera ', h('b', {}, l.a), ' de vida. ', ...dies(l.dice), l.f && h('small', {}, ' ' + l.f));
      case 'eff': return h('li', {}, n, ' fica com ', h('b', {}, l.n + (l.s > 1 ? ' ×' + l.s : '')), l.r ? ' por ' + l.r + (l.r > 1 ? ' rodadas.' : ' rodada.') : '.');
      case 'var': { const v = E.byId(S.camp.vars, l.v); return h('li', { class: 's' }, n, ': ' + (v?.name || l.v) + ' ' + (l.d > 0 ? '+' : '−') + Math.abs(l.d) + ', agora ' + l.n + (l.why ? ' (' + l.why + ')' : '')) }
      case 'down': return h('li', {}, n, h('b', { style: 'color:var(--red)' }, ' cai.')); case 'up': return h('li', {}, n, ' se levanta.'); case 'trig': return h('li', { class: 's' }, n, ': ' + l.n);
      case 'init': if (veil(l.t)) return null; return l.fixed ? h('li', {}, n, ': iniciativa ', h('b', {}, l.total)) : h('li', {}, n, ': ', h('span', { class: 'dd m' }, l.nat), sg(l.b) + ' = ', h('b', {}, l.total)); case 'turn': return h('li', {}, veil(l.t) ? 'Vez de alguém que vocês não veem.' : ['Vez de ', n, '.']); case 'round': return h('li', {}, h('b', {}, 'Rodada ' + l.n));
      case 'text': return h('li', { class: 's' }, l.t ? n : null, l.t ? ' ' : null, l.x)
    }return null
  }
  /* entrada que só fala de gente escondida não aparece para o jogador */
  const canSee = (e: Solto) => isGM() || ((!e.priv || e.by === S.me.id) && (!e.to?.length || e.by === S.me.id || e.to.includes(S.me.id)) && !(e.lines?.length && e.lines.every((l: Solto) => l.k === 'init' && veil(l.t))));
  function entry(e: Solto) {
    const pv = e.priv || e.to?.length ? ' pv' : ''; if (e.k === 'chat') return h('div', { class: 'ch' + pv }, h('b', {}, (e.as || e.nick || 'Alguém') + pvTxt(e) + ': '), e.x);
    if (e.k === 'tempo') return h('div', { class: 'sy' }, ic('relogio'), e.x);
    if (e.k === 'roll') return h('div', { class: 'en' + pv }, h('header', { class: 'n' }, h('span', {}, (e.as || e.nick || 'Alguém') + (e.lab ? ': ' + e.lab : ' rola ' + e.f) + pvTxt(e))), h('ul', {}, h('li', {}, h('b', { style: 'font:700 22px/1.2 var(--titulo)' }, e.total), ' ', ...dies(e.dice, 24), e.lab && h('small', {}, ' ' + e.f))));
    if (e.k === 'book') return h('div', { class: 'en' }, h('header', { class: 'n' }, h('span', {}, (e.nick || 'O mestre') + ' mostrou o livro')), h('ul', {}, h('li', {}, btn(e.x, () => S.books[e.book] ? B.got(e) : U.toast('Este livro não existe mais.'), { c: 'sm', i: 'livro' }))));
    if (e.k === 'rest') return h('div', { class: 'en' }, h('header', { class: 'n' }, h('span', {}, (e.nick || 'Alguém') + ' pede ' + e.x)), isGM() && !e.undone && h('ul', {}, h('li', {}, btn('Permitir', () => { S.patchLog(e.id, { undone: true }); restDlg(e.kind) }, { c: 'sm go' }))));
    const ls = (e.lines || []).map((l: Solto) => line(e, l)).filter(Boolean), hd = e.head || {}; if (!hd.actor && ls.length <= 2 && e.lines?.every((l: Solto) => ['turn', 'round', 'text'].includes(l.k))) return h('div', { class: 'sy' }, e.lines.map((l: Solto) => l.k === 'turn' ? (veil(l.t) ? 'Vez de alguém que vocês não veem' : 'Vez de ' + nameOf(e, l.t)) : l.k === 'round' ? 'Rodada ' + l.n : l.x).join('. '));
    const col = E.byId(S.camp.teams, hd.team)?.color; return h('div', { class: 'en' + (e.undone ? ' un' : '') + pv }, h('header', { class: col ? '' : 'n', style: col ? 'background:' + M.rgba(col, 1) : '' }, h('span', {}, (hd.name ? hd.name + ': ' : '') + (hd.title || '') + pvTxt(e)), isGM() && e.undo && !e.undone && h('button', { title: 'Desfazer tudo que isto mudou', 'aria-label': 'Desfazer', onclick: () => D.ask('Desfazer “' + (hd.title || '') + '”?', 'Vida, efeitos, variáveis e mapa voltam a como estavam antes. Mudanças feitas depois nos mesmos campos também se perdem.', 'Desfazer', () => S.undo(e)) }, ic('desfazer'))), ls.length > 0 && h('ul', {}, ...ls))
  }
  U.draft = '';
  /* o que esta pessoa já mandou nesta campanha: seta para cima e para baixo trazem de volta. Fica só neste navegador */
  const ENV = { i: null, novo: '' }, envK = () => 'mesa.enviadas.' + S.cid, enviadas = () => S.ls.get(envK()) || [];
  const lembraEnv = (x: Solto) => { ENV.i = null; S.ls.set(envK(), [...enviadas().filter((q: Solto) => q !== x), x].slice(-50)) };
  const setaEnv = (e: Solto) => { if (!/^Arrow(Up|Down)$/.test(e.key) || e.shiftKey || e.ctrlKey || e.altKey || e.metaKey || e.isComposing) return; const l = enviadas(), c = e.target; if (ENV.i === null || ENV.i > l.length) ENV.i = l.length; const n = (ENV.i as Solto) + (e.key === 'ArrowUp' ? -1 : 1); e.preventDefault(); if (n < 0 || n > l.length) return; if (ENV.i === l.length) ENV.novo = c.value; ENV.i = n; c.value = U.draft = n === l.length ? ENV.novo : l[n]; c.setSelectionRange(c.value.length, c.value.length) };

  function logTab(el: Solto) {
    let log = $('log'); if (!log || el.dataset.t !== 'registro') {
      el.dataset.t = 'registro'; log = h('div', { id: 'log' }); log.addEventListener('scroll', () => { logPin = log.scrollHeight - log.scrollTop - log.clientHeight < 60 }); const as = h('select', { id: 'chatas', 'aria-label': 'Falar como', title: 'Falar como', style: 'width:auto;flex:1', onchange: (e: Solto) => { U.as = e.target.value } }), pv = h('select', { id: 'chatpara', 'aria-label': 'Para quem', title: 'Quem vê suas mensagens e rolagens. O mestre vê tudo.', style: 'width:auto;flex:1', onfocus: fillPara, onchange: (e: Solto) => { U.para = e.target.value; bar() } });
      const send = () => { const i = $('chatx'), x = i.value.trim(); if (!x) return; lembraEnv(x); say(x); i.value = ''; U.draft = '' };
      el.replaceChildren(log, h('div', { id: 'chat' }, h('div', { id: 'macs', class: 'row' }), h('div', { class: 'drow' }, ...[4, 6, 8, 10, 12, 20, 100].map(n => btn('d' + n, () => rollIt('1d' + n), { t: 'Rolar 1d' + n }))), h('div', { class: 'row nw' }, as, pv, (() => { const b = btn('3D', () => { D3.muda(); b.setAttribute('aria-pressed', String(D3.quer())); b.classList.toggle('go', D3.quer()); if (!D3.quer()) D3.limpa(true); U.toast(D3.quer() ? 'Dados 3D ligados.' : 'Dados 3D desligados, só para você.') }, { c: 'sm' + (D3.quer() ? ' go' : ''), t: 'Dados 3D na tela (vale só para você)' }); b.setAttribute('aria-pressed', String(D3.quer())); return b })()), h('form', { class: 'row nw', onsubmit: (e: Solto) => { e.preventDefault(); send() } }, h('input', { id: 'chatx', placeholder: 'Falar, /r 2d6+3 ou /fx', 'aria-label': 'Mensagem ou rolagem', value: U.draft, maxLength: 800, autocomplete: 'off', onkeydown: setaEnv, oninput: (e: Solto) => { U.draft = e.target.value; ENV.i = null } }), h('button', { class: 'b go' }, 'Enviar')))); log._ids = ''
    }
    const as = $('chatas'), opts = [['', S.me.nick || 'Eu'], ...Object.values<Solto>(S.chars).filter((c: Solto) => U.can(c) && !c.tpl).map((c: Solto) => [c.id, c.name])]; if (as.children.length !== opts.length) as.replaceChildren(...opts.map(o => h('option', { value: o[0], selected: U.as === o[0] }, o[1]))); fillPara(); const mb = $('macs'), mk = JSON.stringify(V.meus('macros')) + S.readonly; if (mb && mb._k !== mk) { mb._k = mk; mb.replaceChildren(...V.barraMacros()) }
    const l = S.log.filter(canSee).slice(-90); const key = l.map((e: Solto) => e.id + (e.undone ? 1 : 0)).join(); if (log._ids === key) return; log._ids = key; log.replaceChildren(...(l.length ? l.map(entry) : [h('p', { class: 'note' }, 'Tudo que rolar na mesa aparece aqui. Escreva /r 2d6+3 para rolar dados.')])); if (logPin) log.scrollTop = log.scrollHeight
  }
  const asName = () => S.chars[U.as]?.name || null;
  function rollIt(fm: Solto, priv?: Solto) { const r = E.freeRoll(W(), S.chars[U.as] || barChar() || null, fm); if (r.err) return U.toast('Fórmula: ' + r.err + '.'); logPin = true; U.playRoll(S.addLog({ k: 'roll', f: fm, total: r.total, dice: r.dice, as: asName(), ...(priv ? { priv: true } : privOf()) })) }
  U.barra = () => barChar(); U.say = (x: Solto) => say(x);
  function say(x: Solto, priv?: Solto) { if (V.comando(x) || root.TAB?.comando(x)) return; logPin = true; const g = /^\/gr\s*(.+)$/i.exec(x); if (g) return rollIt(g[1], true); const m = /^\/(r|rolar|d)\s*(.+)$/i.exec(x); if (m) return rollIt((m[1].toLowerCase() === 'd' ? '1d' : '') + m[2], priv); if (/^\/gm\s+/i.test(x)) { x = x.replace(/^\/gm\s+/i, ''); priv = true } S.addLog({ k: 'chat', x, as: asName(), ...(priv ? { priv: true } : privOf()) }) }

  /* ---------- pastas do elenco (só o mestre vê) ----------
     camp.pastas = [{id, name, pai}], char.pasta = id. Pasta que sumiu ou volta para si mesma conta como raiz */
  const pastas = () => S.camp?.pastas || [], pastaDe = (id: Solto) => E.byId(pastas(), id), paiDe = (p: Solto) => { const v = new Set<Solto>([p.id]); let q = pastaDe(p.pai); if (!q) return ''; for (let a = q; a; a = pastaDe(a.pai)) { if (v.has(a.id)) return ''; v.add(a.id) } return q.id };
  const filhas = (id: Solto) => pastas().filter((p: Solto) => paiDe(p) === id).sort((a: Solto, b: Solto) => a.name.localeCompare(b.name, 'pt', { numeric: true })), naPasta = (id: Solto, alvo: Solto) => { for (let a = pastaDe(alvo); a; a = pastaDe(paiDe(a)))if (a.id === id) return true; return false };
  D.pastaOpts = (fora: Solto) => { const o: Solto = [], anda = (id: Solto, pre: Solto) => { for (const p of filhas(id)) if (p.id !== fora) { o.push([p.id, pre + p.name]); anda(p.id, pre + p.name + ' / ') } }; anda('', ''); return o };
  const fechKey = () => 'mesa.pastas.' + S.cid, fechadas = () => new Set<Solto>(S.ls.get(fechKey()) || []);
  const pastaDlg = (p: Solto) => D.open({
    title: p ? 'Pasta: ' + p.name : 'Nova pasta', w: 440, draft: { name: p?.name || '', pai: p ? paiDe(p) : '' }, check: (v: Solto) => v.name.trim() ? '' : 'Dê um nome para a pasta.', saveText: p ? 'Salvar' : 'Criar pasta',
    save: (v: Solto) => { const n = { id: p?.id || 'd' + E.rid(), name: v.name.trim(), pai: v.pai || '' }; S.setCamp({ pastas: p ? pastas().map((q: Solto) => q.id === p.id ? n : q) : [...pastas(), n] }) },
    body: (v: Solto) => [D.F.f('Nome', D.inp(v, 'name', { len: 60 })), D.pastaOpts(p?.id).length > 0 && D.F.f('Dentro de', D.sel(v, 'pai', [['', 'nenhuma, fica na lista principal'], ...D.pastaOpts(p?.id)])), p && h('small', {}, 'Apagar a pasta não apaga os personagens: eles e as pastas de dentro sobem um nível.')],
    foot: (m: Solto) => p ? btn('Apagar pasta', () => { const pai = paiDe(p); for (const c of Object.values<Solto>(S.chars)) if ((c as Solto).pasta === p.id) S.patch('char', (c as Solto).id, { pasta: pai }); S.setCamp({ pastas: pastas().filter((q: Solto) => q.id !== p.id).map((q: Solto) => q.pai === p.id ? { ...q, pai } : q) }); m.close() }, { c: 'no', i: 'lixo' }) : []
  });
  /* arrastar no elenco: ficha ou pasta para dentro de outra; ficha solta no mapa vira peça ali */
  let leva: Solto = null; const pega = (k: Solto, id: Solto) => (e: Solto) => { leva = { k, id }; e.dataTransfer.effectAllowed = 'copyMove'; e.dataTransfer.setData('text/plain', k === 'char' ? S.chars[id]?.name || '' : pastaDe(id)?.name || '') };
  const soltaEm = (e: Solto) => e.target.closest?.('[data-pasta]')?.dataset.pasta || '', cabeEm = (a: Solto) => !!leva && (leva.k === 'char' ? (S.chars[leva.id]?.pasta || '') !== a : !naPasta(leva.id, a) && paiDe(pastaDe(leva.id) || {}) !== a);
  const semAlvo = () => document.querySelectorAll('#body .alvo').forEach(x => x.classList.remove('alvo'));
  const areaPastas = (...k: Solto[]) => h('div', {
    class: 'cst', ondragover: (e: Solto) => { if (!leva) return; semAlvo(); if (!cabeEm(soltaEm(e))) return; e.preventDefault(); e.dataTransfer.dropEffect = 'move'; (e.target.closest('[data-pasta]') || e.currentTarget).classList.add('alvo') }, ondragleave: (e: Solto) => { if (!e.currentTarget.contains(e.relatedTarget)) semAlvo() },
    ondrop: (e: Solto) => { const a = soltaEm(e), q: Solto = leva; semAlvo(); if (!cabeEm(a)) return; e.preventDefault(); leva = null; if (q.k === 'char') S.patch('char', q.id, { pasta: a }); else S.setCamp({ pastas: pastas().map((p: Solto) => p.id === q.id ? { ...p, pai: a } : p) }) }
  }, ...k);
  const noMapa = (e: Solto) => leva?.k === 'char' && isGM() && !S.readonly && $('stage').contains(e.target);
  addEventListener('dragend', () => { leva = null; semAlvo() }); addEventListener('dragover', e => { if (noMapa(e)) { e.preventDefault(); (e.dataTransfer as Solto).dropEffect = 'copy' } });
  addEventListener('drop', e => { if (!noMapa(e)) return; e.preventDefault(); const c = S.chars[leva.id], at = M.drop(null, e.clientX, e.clientY); leva = null; if (!c || !at || !M.scene()) return; c.tpl ? spawn(c, at) : c.scene === M.scene().id ? maisUma(c, at) : place(c, at) });
  /* quem está criando: o próprio jogador, ou aquele que o mestre está conferindo em "Ver a mesa como" */
  const euJogo = () => U.view ? /^c/.test(U.viewKey) ? null : U.viewKey.slice(2) : S.me.id;
  const podeCriar = () => !S.readonly && (isGM() || (!!S.camp?.settings?.playersCreate && !!euJogo()));
  const criaPers = (passo?: Solto) => {
    const gm = isGM(), eu = gm ? null : euJogo(), time = !gm && (Object.values<Solto>(S.chars).find((c: Solto) => c.kind === 'pj' && !c.tpl && E.byId(S.camp.teams, c.team)) as Solto)?.team || S.camp.teams[0]?.id;
    const novo = E.newChar({ team: time, scene: null, ...(gm ? passo === true ? { kind: 'pj' } : {} : { kind: 'pj', controllers: [eu], dono: eu }) }), op = { then: (c: Solto) => { if (U.view && !gm) U.view.ids.push(c.id); if (!c.tpl) place(c); U.select(c.id); openWin(c.id, canEdit(c) && passo !== true ? 1 : 0) } };
    root.CRIA && (passo === true || !gm && root.CRIA.ativo()) ? root.CRIA.abre(novo, { ...op, then: (c: Solto) => { passo = true; op.then(c) } }) : D.char(novo, op)
  };
  const btnCriar = () => btn(isGM() ? 'Criar personagem' : 'Criar meu personagem', () => criaPers(), { c: 'go', i: 'mais' });
  /* muda uma lista da ficha (ações, vantagens) direto na folha */
  const mudaLista = (id: Solto, k: Solto, fn: Solto) => { const n = S.chars[id]; if (n) D.saveChar(id, { [k]: fn((n[k] || []).slice()) }) };
  const poeAcao = (id: Solto, a: Solto) => mudaLista(id, 'actions', (l: Solto) => { const i = l.findIndex((q: Solto) => q.id === a.id); if (i < 0) l.push(a); else l[i] = a; return l }), chaveT = (t: Solto) => t.ref || t.id;
  const editaAcao = (id: Solto, a: Solto) => D.action(a, (n: Solto) => poeAcao(id, n), () => mudaLista(id, 'actions', (l: Solto) => l.filter((q: Solto) => q.id !== a.id)));
  const novaAcao = (c: Solto) => D.pickFrom('Nova ação de ' + c.name, () => S.camp.actions, (a: Solto) => poeAcao(c.id, { ...E.clone(a), id: 'a' + E.rid() }), ['Criar do zero', () => D.action(null, (n: Solto) => poeAcao(c.id, n))]);
  const editaVant = (id: Solto, t: Solto) => D.editTrait(t, (n: Solto) => mudaLista(id, 'traits', (l: Solto) => l.map((q: Solto) => chaveT(q) === chaveT(t) ? n : q)), () => mudaLista(id, 'traits', (l: Solto) => l.filter((q: Solto) => chaveT(q) !== chaveT(t))));

  /* ---------- elenco ---------- */
  let castQ = '';
  function cast() {
    const gm = isGM(), s = M.scene(), q = E.slug(castQ), all = Object.values<Solto>(S.chars).filter((c: Solto) => !(gm && c.scene && S.chars[c.copia]) && (gm || (!c.hidden && !c.tpl && (U.can(c) || (c.scene === s?.id && M.sees(c.id))))) && (!castQ || E.slug(c.name).includes(q))).sort((a: Solto, b: Solto) => a.name.localeCompare(b.name));
    const row = (c: Solto) => {
      const w = W(), on = c.scene === s?.id && !c.tpl, nc = gm ? Object.values<Solto>(S.chars).filter((q: Solto) => q.copia === c.id && q.scene === s?.id).length : 0; const el = h('div', { class: 'li', draggable: gm && !S.readonly ? 'true' : null, ondragstart: pega('char', c.id), style: U.sel === c.id ? 'background:var(--bg2)' : '' }, disc(c), h('button', { class: 't', style: 'text-align:left', onclick: () => { U.sel = c.id; if (on) M.center(c.id); bar(); openTab('ficha') } }, h('b', {}, c.name), h('small', {}, gm || U.can(c) ? c.hp + '/' + E.stat(w, c, 'hpMax') + ' de vida, CA ' + E.stat(w, c, 'ca') + (c.controllers?.length ? ', com ' + c.controllers.map((i: Solto) => S.players[i]?.nick || 'jogador').join(' e ') : '') + (nc ? ', mais ' + nc + ' nesta cena' : '') : E.team(w, c)?.name || '')),
        (gm || U.can(c)) && btn('', () => openWin(c.id), { c: 'sm ic', i: 'janela', t: 'Abrir a ficha de ' + c.name + ' em janela' }), gm && !S.readonly && (c.tpl ? btn('Pôr', () => spawn(c), { c: 'sm', t: 'Colocar uma cópia no mapa' }) : on ? [btn('', () => maisUma(c), { c: 'sm ic', i: 'mais', t: 'Pôr mais uma ' + c.name + ' nesta cena' }), btn('', () => S.patch('char', c.id, { scene: null }), { c: 'sm ic', i: 'menos', t: 'Tirar do mapa' })] : btn('Pôr', () => place(c), { c: 'sm', t: 'Colocar no mapa' })), !gm && podeCriar() && U.can(c) && !c.scene && btn('Pôr', () => place(c), { c: 'sm', t: 'Colocar no mapa' }), gm && !S.readonly && btn('', () => { const n = E.clone(c); n.id = 'c' + E.rid(); n.name = / \d+$/.test(c.name) ? c.name.replace(/\d+$/, (d: Solto) => +d + 1) : c.name + ' 2'; n.controllers = []; delete n.copia; delete n.dono; if (on) { const p = E.freeSpot(s, S.camp.kinds, { ...n, x: c.x + 1 }, M.onScene()); if (p) { n.x = p.x; n.y = p.y } } S.put('char', n) }, { c: 'sm ic', i: 'copiar', t: 'Criar outra personagem igual, com ficha própria' })); return el
    };
    const sec = (t: Solto, l: Solto, x?: Solto) => l.length > 0 && h('div', { class: 'sec' }, h('h3', {}, t, x), h('div', {}, ...l.map(row)));
    const fech = fechadas(), cs = (id: Solto) => all.filter((c: Solto) => c.pasta === id), conta = (id: Solto) => cs(id).length + filhas(id).reduce((n: Solto, p: Solto) => n + conta(p.id), 0);
    const ramo = (p: Solto) => {
      const n = conta(p.id); if (castQ && !n) return null; const ab = !!castQ || !fech.has(p.id), sub = filhas(p.id); return h('div', { class: 'pst', 'data-pasta': p.id }, h('div', { class: 'pth', draggable: S.readonly ? null : 'true', ondragstart: pega('pasta', p.id) }, h('button', { type: 'button', class: 'ptb', 'aria-expanded': String(ab), onclick: () => { const f = fechadas(); f.has(p.id) ? f.delete(p.id) : f.add(p.id); S.ls.set(fechKey(), [...f]); body() } }, ic('dir'), ic('pasta'), h('b', {}, p.name), h('small', {}, n)), !S.readonly && btn('', () => pastaDlg(p), { c: 'sm ic', i: 'editar', t: 'Editar a pasta ' + p.name })),
        ab && h('div', { class: 'pti' }, ...sub.map(ramo), ...cs(p.id).map(row), !n && !sub.length && h('small', {}, 'Vazia. Arraste personagens para cá.')))
    };
    const fora = gm ? all.filter((c: Solto) => !pastaDe(c.pasta)) : all, raiz = gm ? filhas('').map(ramo).filter(Boolean) : [];
    return [h('div', { class: 'sec' }, podeCriar() && h('div', { class: 'row' }, btnCriar(), gm && root.CRIA && btn('Passo a passo', () => criaPers(true), { i: 'ficha' }), gm && root.ENC && btn('Encontros', () => root.ENC.janela(), { i: 'caveira' }), gm && btn('Nova pasta', () => pastaDlg(null), { i: 'pasta' })), h('input', { type: 'search', id: 'castq', placeholder: 'Procurar', 'aria-label': 'Procurar personagem', value: castQ, oninput: (e: Solto) => { castQ = e.target.value; body() } })),
    areaPastas(raiz.length > 0 && h('div', { class: 'sec' }, h('div', {}, ...raiz)), ...S.camp.teams.map((t: Solto) => sec(t.name, fora.filter((c: Solto) => c.team === t.id && c.scene === s?.id && !c.tpl), h('i', { style: 'width:18px;height:18px;border-radius:50%;border:2px solid var(--ink);background:' + M.rgba(t.color, 1) }))), sec('Sem time', fora.filter((c: Solto) => !E.byId(S.camp.teams, c.team) && c.scene === s?.id && !c.tpl)), sec('Fora deste mapa', fora.filter((c: Solto) => c.scene !== s?.id && !c.tpl)), gm && sec('Modelos', fora.filter((c: Solto) => c.tpl)))]
  }
  /* mais uma peça da mesma personagem nesta cena: vida e efeitos próprios, sem linha nova no Elenco */
  function maisUma(c: Solto, at?: Solto) {
    const s = M.scene(), n = E.clone(c), base = (E.faseZera(n), n).name.replace(/ \d+$/, ''), k = Math.max(1, ...Object.values<Solto>(S.chars).filter((q: Solto) => !q.tpl && (q.id === c.id || q.copia === c.id)).map((q: Solto) => +(/ (\d+)$/.exec(q.name) || [0, 1])[1])) + 1;
    Object.assign(n, { id: 'c' + E.rid(), copia: c.id, name: base + ' ' + k, scene: s.id, effects: [], tmp: 0, down: false, turn: { acts: 0, moved: 0 }, pending: [], picked: [] }); const p = E.freeSpot(s, S.camp.kinds, { ...n, x: c.x + 1, ...at }, M.onScene()); if (!p) return U.toast('Não achei espaço livre perto dela.'); n.x = p.x; n.y = p.y; n.hp = E.stat({ ...W(), chars: { ...S.chars, [n.id]: n } }, n, 'hpMax'); S.put('char', n)
  }
  /* sem lugar escolhido: o meio da tela do mestre; o jogador entra ao lado de alguém do time */
  function place(c: Solto, at?: Solto) { const s = M.scene(), am = !isGM() && M.onScene().find((q: Solto) => q.id !== c.id && q.team === c.team && q.kind === 'pj' && !q.hidden), m = at || (am ? { x: Math.round(am.x) + 1, y: Math.round(am.y) } : M.middle()), p = E.freeSpot(s, S.camp.kinds, { ...c, x: E.clamp(m.x, 0, s.w - 1), y: E.clamp(m.y, 0, s.h - 1) }, M.onScene()) || m; S.patch('char', c.id, { scene: s.id, x: p.x, y: p.y }) }
  function spawn(t: Solto, at?: Solto) { const s = M.scene(), m = at || M.middle(), n = E.clone(t); n.id = 'c' + E.rid(); n.tpl = false; n.scene = s.id; const k = Object.values<Solto>(S.chars).filter((c: Solto) => !c.tpl && c.name.replace(/ \d+$/, '') === t.name).length; if (k) n.name = t.name + ' ' + (k + 1); const p = E.freeSpot(s, S.camp.kinds, { ...n, x: E.clamp(m.x, 0, s.w - 1), y: E.clamp(m.y, 0, s.h - 1) }, M.onScene()); if (!p) return U.toast('Não achei espaço livre no meio da tela.'); n.x = p.x; n.y = p.y; n.hp = E.stat({ ...W(), chars: { ...S.chars, [n.id]: n } }, n, 'hpMax'); S.put('char', n); U.select(n.id) }

  /* ---------- diário ---------- */
  function diary() {
    const gm = isGM(), l = Object.values<Solto>(S.notes).filter((n: Solto) => gm || n.shared || n.by === S.me.id || n.para?.includes(S.me.id)).sort((a: Solto, b: Solto) => (b.t || 0) - (a.t || 0)); const ed = (n: Solto) => D.open({ float: true, title: n ? 'Diário: ' + n.name : 'Nova página', w: 640, draft: n ? E.clone(n) : { id: 'n' + E.rid(), name: '', text: '', shared: !gm, by: S.me.id }, check: (x: Solto) => x.name.trim() ? '' : 'Dê um título.', save: (x: Solto) => S.put('note', { ...x, t: Date.now() }), del: n && (gm || n.by === S.me.id) ? () => S.del('note', n.id) : null, body: (x: Solto) => [f('Título', inp(x, 'name')), f('Texto', (() => { const a = D.F.area(x, 'text'); a.style.minHeight = '260px'; return a })()), root.MOSTRA?.campo(x), chk(x, 'shared', 'Todos na mesa podem ler')] });
    return [B.list(), h('div', { class: 'sec' }, h('h3', {}, 'Diário'), h('p', {}, 'Pistas, história e recados.'), !S.readonly && h('div', { class: 'row' }, btn('Escrever página', () => ed(null), { c: 'go', i: 'mais' }), gm && root.MOSTRA && btn('Mostrar imagem', () => root.MOSTRA.janela(), { i: 'olho' }))), ...l.map((n: Solto) => h('div', { class: 'sec' }, h('h3', {}, n.name, (gm || n.by === S.me.id) && btn('', () => ed(n), { c: 'sm ic', i: 'editar', t: 'Editar ' + n.name })), n.img && root.MOSTRA?.figura(n), n.text && h('p', { style: 'white-space:pre-wrap;overflow-wrap:anywhere' }, n.text), h('small', {}, n.shared ? 'Visível para todos' : n.para?.length ? 'Só para ' + n.para.map(pName).join(', ') : 'Só você vê' + (gm ? '' : ' e o mestre'))))]
  }

  /* ---------- mestre ---------- */
  function gmTab() {
    const s = M.scene(), go = (i: Solto, t: Solto, d: Solto, fn: Solto) => h('button', { class: 'li', onclick: fn }, ic(i), h('span', { class: 't' }, h('b', {}, t), h('small', {}, d)), ic('dir')), c = S.camp;
    return [h('div', { class: 'sec soc' }, D.F.f('Ver a mesa como', viewSel({}))), h('div', { class: 'sec' }, h('h3', {}, 'Regras'), h('div', {}, go('ciclo', 'Variáveis', c.vars.map((v: Solto) => v.name).join(', ') || 'Crie contadores como o Ciclo', () => D.list('vars')), go('veneno', 'Efeitos', c.effects.length + ' efeitos', () => D.list('effects')), go('estrela', 'Vantagens e desvantagens', c.traits.length + ' características', () => D.list('traits')), go('espada', 'Habilidades', c.actions.length + ' na biblioteca', () => D.list('actions')), go('bloco', 'Blocos', c.kinds.filter((k: Solto) => !k.tile).map((k: Solto) => k.name).join(', '), () => D.list('kinds')), go('pocao', 'Itens', c.items.length + ' itens', () => D.list('items')), go('ficha', 'Modelos de ficha', c.sheets.length ? c.sheets.map((q: Solto) => q.name).join(', ') : 'Monte a ficha do seu sistema', SH.list), go('ficha', 'Conteúdo do sistema', root.C.resumo(c), () => root.C.janela()), go('livro', 'Livro de regras', Object.values<Solto>(S.books).map((q: Solto) => q.name).join(', ') || 'Crie ou envie um PDF para os jogadores', () => Object.keys(S.books).length ? openTab('diario') : B.create()), root.TAB && go('dado', 'Tabelas aleatórias', root.TAB.resumo(c), () => root.TAB.janela()), go('raio', 'Tipos de ação', E.actKinds(c).map((k: Solto) => k.name).join(', '), D.actKinds), go('regua', 'Formas de medir', 'Padrão: ' + E.metricDef({ camp: c, scenes: {} }, null).name, D.metrics), go('dado', 'Regras da mesa', 'Dados de ataque, atributos, tipos de dano, moedas e turnos', D.settings))),
    h('div', { class: 'sec' }, h('h3', {}, 'Pessoas'), h('div', {}, root.ENC && go('caveira', 'Encontros prontos', root.ENC.resumo(c), () => root.ENC.janela()), root.CRIA && go('elenco', 'Criador de personagem', root.CRIA.resumo(c), () => root.CRIA.config()), go('escudo', 'Times', c.teams.map((t: Solto) => t.name).join(', '), D.teams), go('elenco', 'Jogadores', Object.keys(S.players).length + ' na mesa', players), go('cama', 'Tipos de descanso', E.restList(c).map((r: Solto) => r.name).join(', '), D.rests)), h('div', { class: 'col' }, ...[['playersCreate', 'Jogadores podem criar os próprios personagens'], ['playersEdit', 'Jogadores podem editar a própria ficha']].map(([k, n]) => h('label', { class: 'ck' }, h('input', { type: 'checkbox', id: 'pm' + k, checked: !!c.settings?.[k], onchange: (e: Solto) => S.setCamp({ settings: { ...S.camp.settings, [k]: e.target.checked } }) }), n)))),
    h('div', { class: 'sec' }, h('h3', {}, 'Cenas', btn('Criar cena', () => D.scene(null), { c: 'sm', i: 'mais' })), h('div', {}, ...Object.values<Solto>(S.scenes).map((x: Solto) => h('div', { class: 'li' }, ic('piso'), h('span', { class: 't' }, h('b', {}, x.name), h('small', {}, x.w + ' × ' + x.h + (x.id === s?.id ? ', aberta agora' : ''))), x.id !== s?.id && h('span', { class: 'row nw', style: 'gap:4px' }, btn('Abrir', () => U.goScene(x.id), { c: 'sm' }), btn('Ir com heróis', () => bring(x), { c: 'sm', t: 'Abrir a cena e levar os personagens dos jogadores' })), btn('', () => D.scene(x), { c: 'sm ic', i: 'editar', t: 'Editar ' + x.name }))))),
    s && h('div', { class: 'sec' }, h('h3', {}, 'Grade e movimento desta cena'), ...gridCtl(s, 'g')),
    s && h('div', { class: 'sec' }, h('h3', {}, 'Luz desta cena'), h('input', { type: 'range', id: 'amb', min: 0, max: 100, value: Math.round((s.ambient || 0) * 100), 'aria-label': 'Luz do ambiente', onchange: (e: Solto) => S.patch('scene', s.id, { ambient: e.target.value / 100, sky: false }) }), h('div', { class: 'row' }, ...[['Breu', 0], ['Noite', .15], ['Penumbra', .45], ['Dia', 1]].map(([n, v]) => btn(n, () => S.patch('scene', s.id, { ambient: v, sky: false }), { c: 'sm' }))), S.camp.clock?.on && h('label', { class: 'ck' }, h('input', { type: 'checkbox', id: 'ceu', checked: !!s.sky, onchange: (e: Solto) => { S.patch('scene', s.id, { sky: e.target.checked }); if (e.target.checked) ceuSegue() } }), 'Segue a hora do relógio')),
    h('div', { class: 'sec' }, h('h3', {}, 'Mesa'), h('div', {}, root.MOSTRA && go('olho', 'Mostrar imagem', 'Abre na tela dos jogadores e guarda no diário', () => root.MOSTRA.janela()), go('relogio', 'Relógio do mundo', S.camp.clock?.on ? fmtData(relDef()) : 'Desligado', relogioDlg), go('som', 'Sons', sons().length ? sons().length + (sons().length > 1 ? ' sons' : ' som') + (tocando().length ? ', tocando agora' : '') : 'Músicas, ambientes e efeitos', sonsWin), go('registro', 'Resumo da sessão', sessaoTxt(), resumoDlg))),
    h('div', { class: 'sec' }, h('h3', {}, 'Campanha'), h('div', {}, go('campanha', 'Trocar ou criar campanha', Object.keys(S.index).length + (Object.keys(S.index).length === 1 ? ' campanha' : ' campanhas'), () => L.leave())), h('div', { class: 'row' }, S.index[S.cid] && btn('Nome e capa', () => L.edit(S.index[S.cid]), { c: 'sm', i: 'editar' }), btn('Exportar', exportDlg, { c: 'sm', i: 'baixar' }), btn('Limpar conversa', () => D.ask('Limpar o registro?', 'Todas as mensagens e rolagens somem para todos.', 'Limpar', S.clearLog), { c: 'sm' })))]
  }
  async function exportDlg() {
    let t; U.toast('Preparando o arquivo'); try { t = JSON.stringify(await S.pack()) } catch { t = JSON.stringify(S.dump()) } const name = E.slug(S.camp.name) + '.json'; if (S.hasDownload()) return S.download(name, t).then(() => U.toast(S.missed ? 'Campanha exportada, mas ' + (S.missed > 1 ? S.missed + ' figuras ou PDFs não puderam' : '1 figura ou PDF não pôde') + ' ir junto.' : 'Campanha exportada.', S.missed ? 7000 : 2900)).catch(() => U.toast('O arquivo não foi salvo.'));
    D.open({ title: 'Exportar campanha', w: 560, draft: null, body: () => [h('p', {}, 'Copie o texto e guarde num arquivo terminado em .json. Depois é só criar uma campanha a partir dele.'), h('textarea', { readOnly: true, value: t, style: 'min-height:200px;font-size:13px' })], foot: () => btn('Copiar', () => navigator.clipboard?.writeText(t).then(() => U.toast('Copiado.'), () => U.toast('Selecione o texto e copie.')), { c: 'go' }) })
  }
  function players() {
    const m = D.open({
      float: true, key: 'players', title: 'Jogadores', w: 640, draft: null, body: (_: Solto, rf: Solto) => [S.mode === 'local' && h('p', { class: 'note' }, 'Esta cópia da mesa está só neste navegador. Para jogar com outras pessoas, use a mesa publicada e convide cada uma como Editor no botão de compartilhar.'),
      S.mode === 'db' && (root.REDE ? h('div', { class: 'row' }, h('span', { style: 'flex:1 1 220px' }, 'Quando a pessoa abrir esta campanha, ela aparece aqui.'), root.REDE.role === 'mestre' && btn('Convidar', root.REDE.invite, { c: 'sm go', i: 'elenco' })) : h('p', {}, 'Convide cada jogador como Editor no botão de compartilhar. Quando ele abrir esta campanha, aparece aqui.')), ...Object.values<Solto>(S.players).map((p: Solto) => h('div', { class: 'st' }, h('div', { class: 'row' }, h('i', { style: 'width:24px;height:24px;border-radius:50%;border:2px solid var(--ink);background:' + M.rgba(p.color, 1) }), h('b', { style: 'flex:1' }, (p.nick || 'Sem nome') + (p.id === S.me.id ? ' (você)' : '')), p.id !== S.me.id && p.id !== S.camp.by && h('label', { class: 'ck' }, h('input', { type: 'checkbox', checked: S.camp.gms?.includes(p.id), onchange: (e: Solto) => { S.setCamp({ gms: e.target.checked ? [...(S.camp.gms || []), p.id] : S.camp.gms.filter((q: Solto) => q !== p.id) }) } }), 'Também é mestre'), p.id !== S.me.id && btn('', () => { S.del('player', p.id); rf() }, { c: 'sm ic', i: 'x', t: 'Tirar da lista' })),
        h('div', { class: 'row' }, ...Object.values<Solto>(S.chars).filter((c: Solto) => !c.tpl && c.kind !== 'objeto').map((c: Solto) => h('label', { class: 'ck' }, h('input', { type: 'checkbox', checked: c.controllers?.includes(p.id), onchange: (e: Solto) => { const l = S.chars[c.id].controllers || []; S.patch('char', c.id, { controllers: e.target.checked ? [...l, p.id] : l.filter((q: Solto) => q !== p.id) }) } }), c.name)))))], foot: (m: Solto) => btn('Pronto', () => m.close(), { c: 'go' })
    }); m.live = true
  }

  /* ---------- diálogos de jogo ---------- */
  const restPick = (st: Solto, rf: Solto) => h('div', {}, ...E.restList(S.camp).map((r: Solto) => h('label', { class: 'li' }, h('input', { type: 'radio', name: 'rest', checked: st.kind === r.id, onchange: () => { st.kind = r.id; rf() } }), ic('cama'), h('span', { class: 't' }, h('b', {}, r.name), h('small', {}, (r.desc ? r.desc + '. ' : '') + E.restText(S.camp, r))))));
  function restDlg(kind?: Solto) {
    const first = E.restList(S.camp)[0]?.id, st = { kind: S.camp.rest[kind] ? kind : first, ids: new Set<Solto>(M.onScene().filter((c: Solto) => c.team === (S.chars[U.sel]?.team || 'herois') && c.kind !== 'objeto').map((c: Solto) => c.id)) }; if (!st.ids.size) M.onScene().filter((c: Solto) => c.kind === 'pj').forEach((c: Solto) => st.ids.add(c.id));
    const m = D.open({ float: true, key: 'restdlg', title: 'Descanso', w: 480, draft: null, body: (_: Solto, rf: Solto) => { if (!S.camp.rest[st.kind]) st.kind = E.restList(S.camp)[0]?.id; return [restPick(st, rf), h('button', { type: 'button', class: 'lk', style: 'justify-self:start', onclick: () => D.restEd(null, (k: Solto) => { st.kind = k; m.refresh() }) }, 'Criar outro tipo de descanso'), fsx('Quem descansa', h('div', { class: 'row' }, ...M.onScene().filter((c: Solto) => c.kind !== 'objeto').map((c: Solto) => h('label', { class: 'ck' }, h('input', { type: 'checkbox', checked: st.ids.has(c.id), onchange: (e: Solto) => { e.target.checked ? st.ids.add(c.id) : st.ids.delete(c.id) } }), c.name))))] }, foot: (m: Solto) => [h('span', { class: 'sp' }), btn('Descansar', () => { if (S.camp.combat?.on) return U.toast('Encerre o combate antes de descansar.'); if (!st.ids.size) return U.toast('Escolha quem descansa.'); m.close(); const k = st.kind; run((w: Solto) => E.rest(w, [...st.ids], k)).then(p => { if (p) restTempo(k) }) }, { c: 'go', i: 'cama' })] }); m.live = true
  }
  const fsx = D.F.fs;
  /* jogador: usa direto se a mesa ou o próprio descanso permitir, senão pede ao mestre */
  function askDlg() { const st = { kind: E.restList(S.camp)[0]?.id }, can = () => S.camp.settings?.playersRest || S.camp.rest[st.kind]?.free; D.open({ title: 'Descanso', w: 460, draft: null, body: (_: Solto, rf: Solto) => restPick(st, rf), foot: (m: Solto) => [h('span', { class: 'sp' }), btn(can() ? 'Descansar' : 'Pedir ao mestre', () => { m.close(); U.askRest(st.kind) }, { c: 'go', i: 'cama' })] }) }
  U.askRest = (kind: Solto) => { const mine = Object.values<Solto>(S.chars).filter((c: Solto) => U.can(c) && !c.tpl); if (S.camp.settings?.playersRest || S.camp.rest[kind]?.free) { if (S.camp.combat?.on) return U.toast('Não dá para descansar no meio do combate.'); return run((w: Solto) => E.rest(w, mine.map((c: Solto) => c.id), kind)).then(p => { if (p) restTempo(kind) }) } S.addLog({ k: 'rest', kind, x: (S.camp.rest[kind].name || 'descanso').toLowerCase() }); U.toast('Pedido enviado ao mestre.') };
  function choose(c: Solto) { const p = c.pending?.[0]; if (!p) return; const pick = new Set<Solto>(), tr = (c.traits || []).find((q: Solto) => q.id === p.trait) || E.byId(S.camp.traits, p.trait); D.open({ title: tr?.name || 'Escolha', w: 560, draft: null, body: (_: Solto, rf: Solto) => [h('p', {}, c.name + ' escolhe ' + (p.n > 1 ? p.n + ' habilidades' : 'uma habilidade') + ' para este combate.'), h('div', {}, ...p.options.map((i: Solto) => E.byId(S.camp.actions, i)).filter(Boolean).map((a: Solto) => h('button', { type: 'button', class: 'li', 'aria-pressed': String(pick.has(a.id)), style: pick.has(a.id) ? 'background:var(--azul);color:#fff' : '', onclick: () => { if (pick.has(a.id)) pick.delete(a.id); else { if (pick.size >= p.n) pick.delete([...pick][0]); pick.add(a.id) } rf() } }, ic(a.icon), h('span', { class: 't' }, h('b', {}, a.name), h('small', { style: pick.has(a.id) ? 'color:inherit' : '' }, E.actionText(S.camp, a) + ': ' + (a.steps || []).map((s: Solto) => E.stepText(S.camp, s)).join(', '))), pick.has(a.id) && ic('ok'))))], foot: (m: Solto) => [h('span', { class: 'sp' }), btn('Escolher', () => { if (!pick.size) return U.toast('Escolha uma opção.'); m.close(); run((w: Solto) => E.choose(w, c.id, p.trait, [...pick])) }, { c: 'go' })] }) }
  function testDlg(c: Solto, a: Solto) { const o = { dc: '', bonus: 0, adv: 0, pv: paraOpts().some(q => q[0] === U.para) ? U.para : '' }; D.open({ title: 'Teste de ' + a.name, w: 400, draft: null, body: () => [h('div', { class: 'g2' }, f('Dificuldade (CD)', inp(o, 'dc', { num: 1, blank: 1 }), 'vazio = só rolar'), f('Bônus extra', inp(o, 'bonus', { num: 1 }))), h('div', { class: 'g2' }, f('Rolagem', sel(o, 'adv', [[0, 'Normal'], [1, 'Com vantagem'], [-1, 'Com desvantagem']], null, { num: 1 })), f('Quem vê', sel(o, 'pv', paraOpts())))], foot: (m: Solto) => [h('span', { class: 'sp' }), btn('Rolar', () => { m.close(); const { pv, ...q } = o; run((w: Solto) => E.sheetTest(w, c.id, a.id, { ...q, dc: q.dc === '' ? null : +q.dc }), privFrom(pv)) }, { c: 'go', i: 'dado' })] }) }
  const buyers = () => Object.values<Solto>(S.chars).filter((c: Solto) => U.can(c) && !c.tpl && !c.down && c.kind !== 'objeto');
  function shopDlg(v: Solto) {
    const mine = () => buyers().filter((c: Solto) => c.id !== v.id && c.scene === S.chars[v.id]?.scene); let b: Solto = mine().find((c: Solto) => c.id === U.sel) || mine().find((c: Solto) => c.kind === 'pj') || mine()[0]; if (!b) return U.toast('Você precisa de um personagem nesta cena para comprar.');
    const m = D.open({
      float: true, key: 'shop' + v.id, title: 'Loja: ' + v.name, w: 760, draft: null, body: (_: Solto, rf: Solto) => {
        const s = S.chars[v.id]; b = S.chars[b?.id]; if (!s || !b) return h('p', {}, 'A loja fechou.'); const r = +S.camp.settings?.shopRange || 0, far = r && !isGM() && !E.within(W(), b, s, r); const sh = (i: Solto) => E.byId(S.camp.currencies, i.cur || S.camp.currencies[0].id)?.short || '';
        const buy = (it: Solto, sell?: Solto) => run((w: Solto) => E.trade(w, { buyer: b.id, seller: s.id, item: it.id, sell }), { force: true }).then(() => rf());
        return [h('div', { class: 'row' }, h('span', {}, 'Comprando com'), h('select', { id: 'shopb', style: 'width:auto', onchange: (e: Solto) => { b = S.chars[e.target.value]; rf() } }, ...mine().map((c: Solto) => h('option', { value: c.id, selected: c.id === b.id }, c.name))), ...S.camp.currencies.map((q: Solto) => h('span', { class: 'tag' }, ic('moeda'), (+b.coins?.[q.id] || 0) + ' ' + q.name.toLowerCase()))), far && h('p', { class: 'note' }, 'Chegue a ' + r + ' casas de ' + s.name + ' para comprar.'),
        h('div', { class: 'shop' }, h('div', {}, h('h3', {}, 'À venda'), ...(s.shop?.stock || []).map((i: Solto) => { const p = E.price(W(), b, i), can = (+b.coins?.[i.cur || S.camp.currencies[0].id] || 0) >= p; return h('div', { class: 'li' }, ic(i.icon || 'mochila'), h('span', { class: 't' }, h('b', {}, i.name), h('small', {}, [i.desc, i.qty === '' || i.qty == null ? '' : 'Restam ' + i.qty + '.'].filter(Boolean).join(' '))), btn(p + ' ' + sh(i), () => buy(i), { c: 'sm go', off: far || !can, t: 'Comprar ' + i.name })) }), !(s.shop?.stock || []).length && h('small', {}, 'Tudo vendido.')),
          h('div', {}, h('h3', {}, 'Vender'), ...(b.inv || []).map((i: Solto) => h('div', { class: 'li' }, ic(i.icon || 'mochila'), h('span', { class: 't' }, h('b', {}, i.name + (i.qty > 1 ? ' ×' + i.qty : ''))), btn('+' + Math.floor((+i.price || 0) * (+s.shop?.rate || 50) / 100) + ' ' + sh(i), () => buy(i, true), { c: 'sm', off: far || i.on, t: i.on ? 'Tire o item antes de vender' : 'Vender ' + i.name }))), !(b.inv || []).length && h('small', {}, 'A bolsa está vazia.')))]
      }
    }); m.live = true
  }
  function giveDlg(from: Solto, to?: Solto) {
    const others = Object.values<Solto>(S.chars).filter((c: Solto) => c.id !== from.id && !c.tpl && c.scene === from.scene && (isGM() || M.sees(c.id))); if (!others.length) return U.toast('Não há ninguém por perto.'); const o = { to: to?.id || (others[0] as Solto).id, what: from.inv?.[0] ? 'i:' + from.inv[0].id : 'c:' + S.camp.currencies[0].id, n: 1 };
    D.open({ title: 'Entregar', w: 440, draft: null, body: (_: Solto, rf: Solto) => [f('Para', sel(o, 'to', others.map((c: Solto) => [c.id, c.name]))), f('O quê', sel(o, 'what', [...S.camp.currencies.map((m: Solto) => ['c:' + m.id, m.name + ' (tem ' + (+from.coins?.[m.id] || 0) + ')']), ...(from.inv || []).map((i: Solto) => ['i:' + i.id, i.name + (i.qty > 1 ? ' ×' + i.qty : '')])])), f('Quantidade', inp(o, 'n', { num: 1, min: 1 }))], foot: (m: Solto) => [h('span', { class: 'sp' }), btn('Entregar', () => run((w: Solto) => E.give(w, { from: from.id, to: o.to, ...(o.what[0] === 'c' ? { cur: o.what.slice(2), amt: o.n } : { item: o.what.slice(2), qty: Math.max(1, Math.floor(+o.n || 1)) }) })).then(p => p && m.close()), { c: 'go' })] })
  }
  function help() { D.open({ title: 'Como jogar', w: 700, draft: null, body: () => [...[['Classes, raças e regras do seu sistema', 'Em Mestre, Conteúdo do sistema, o mestre cria classes, raças, talentos, magias e o que mais quiser, e diz o que cada um faz. Na ficha, Classes e conteúdos põe, sobe de nível, troca ou tira. O que a classe dá aparece sozinho na ficha e some se ela sair. Quando falta escolher algo, um botão azul avisa.'], ['Chefes com estágios', 'Ao editar a ficha, a aba Estágios cria as próximas formas: vida, imagem, tamanho, golpes e bônus de cada uma. A troca acontece sozinha quando a vida cai, ou pelo botão na ficha.'], ['Reações', 'Ao editar uma ação, escolha em Reação quando ela pode ser usada. Na hora certa, quem controla o personagem recebe um aviso para usar ou não. O limite por rodada e o tempo ficam em Regras da mesa.'], ['Encontros e tabelas', 'Em Mestre, Encontros prontos guarda grupos de inimigos para pôr no mapa de uma vez, e Tabelas aleatórias sorteia tesouros, nomes e o que você criar. Na conversa: /t tesouro, /t tesouro 3, ou /gt tesouro em segredo.'], ['Mostrar uma imagem', 'Em Livros ou em Mestre, Mostrar imagem abre uma figura na tela dos jogadores e a guarda no diário.'], ['Mexer no mapa', 'Arraste a peça para andar. Para mover o mapa, arraste com o botão direito ou o do meio, ou segure Espaço (no celular, arraste o vazio com o dedo). Use a roda do mouse, ou dois dedos, para aproximar. Alt + clique chama a atenção de todos para um ponto. Setas do teclado andam uma casa.'], ['Várias peças de uma vez', 'Arraste no vazio para cercar as peças, ou clique nelas segurando Shift ou Ctrl. Ctrl + A pega todas. Depois arraste uma e todas vão juntas.'], ['Pastas no Elenco', 'O mestre cria pastas no Elenco e arrasta personagens e outras pastas para dentro. Arrastar um personagem do Elenco para o mapa põe uma peça dele ali. No celular, escolha a pasta ao editar a ficha.'], ['Tamanho, giro e apagar', 'Com uma peça escolhida, a bolinha de cima gira (Shift gira livre) e, para o mestre, o quadradinho do canto muda o tamanho. Delete tira da cena a peça embaixo do mouse ou as escolhidas; a ficha continua no Elenco. Lá, o + põe mais uma peça da mesma personagem na cena. Ctrl + Z desfaz e Ctrl + Y refaz.'], ['Desenhar no mapa', 'O lápis, na barra da esquerda (tecla D), risca, faz linhas, setas, formas e textos que todos veem. Cada um apaga só o que desenhou, e o mestre apaga tudo. Ele também pode desenhar só para si.'], ['Efeitos visuais', 'A ferramenta de efeitos (tecla E) solta magias, explosões, raios, círculos e auras no mapa para todos verem. Escolha na biblioteca, ajuste cor, tamanho, duração e direção, e clique no mapa, em dois pontos ou numa peça. “Fica ligado” deixa o efeito até alguém desligar. Na conversa, /fx ajuda mostra os comandos, e o botão Macros junta efeitos, falas e rolagens num clique. Ao editar uma ação, o mesmo efeito pode sair no ataque.'], ['Camadas de imagem', 'Na ferramenta Camadas, o mestre põe várias imagens no mapa, uma sobre a outra, e pode esconder, mover, mudar o tamanho e a ordem. “Ajustar a sala a esta imagem” deixa o mapa na proporção dela. Uma camada pode ficar por cima das peças, como um telhado. Em Piso, Blocos ou ao editar a cena, ele escolhe a transparência do piso e dos blocos para as imagens aparecerem. Mesmo invisíveis, eles continuam funcionando.'], ['Pisos com efeito', 'Água, neve e areia custam o dobro para andar, e lava queima quem entra ou começa o turno nela. O mestre liga, desliga e muda isso na ferramenta Piso, onde também pode criar os próprios pisos. Quem está voando não é afetado.'], ['Altura', 'Na ficha, as setas ao lado de “Altura” fazem a peça voar, subir num telhado ou descer num buraco (teclas Page Up e Page Down). A diferença de altura conta no alcance, nas áreas, nas auras e na régua, e no combate subir gasta deslocamento. Com duas peças empilhadas, clique de novo para passar de uma para a outra.'], ['Dados 3D', 'Os dados rolam na tela com a sua cor, que você muda clicando no seu nome na lista de campanhas. O botão 3D, na conversa, desliga só para você.'], ['Conversa e segredos', 'Em “Para”, embaixo da conversa, escolha quem vê suas mensagens e rolagens: todos, só o mestre ou uma pessoa. Vale também para as rolagens da ficha e os testes. O mestre sempre vê tudo.'], ['Barra de favoritos', 'A estrela na barra de baixo escolhe ações, testes e rolagens da ficha que aparecem primeiro. As 9 primeiras rolam com as teclas de 1 a 9.'], ['Sons e relógio', 'O botão de som, no alto, mostra o que está tocando e o seu volume, que vale só para você. Se o navegador segurar o som, aparece o botão “Ativar som”. Quando o mestre liga o relógio do mundo, a hora e o clima aparecem no alto.'], ['Atacar', 'Escolha a peça, clique na ação na barra de baixo e depois no alvo. O dado rola contra a CA; se acertar, o dano rola e já sai da vida do alvo. Antes de clicar no alvo você pode trocar os dados da rolagem, por exemplo 5d4 no lugar de 1d20. Ações em área mostram quem será atingido antes de usar. R gira blocos, Esc cancela.'], ['Variáveis', 'Contadores como o Ciclo sobem e descem sozinhos. A barrinha ao lado mostra quanto falta para o próximo ponto. Ações podem gastar ou exigir uma quantidade.'], ['Livro de regras', 'O botão do livro, no alto, abre as regras da mesa numa janela. O mestre também pode abrir uma página na tela de todos.'], ['Ficha e loja', 'Dois cliques numa peça abrem a ficha dela numa janela que você arrasta pelo título e que não trava o mapa. Dois cliques em quem vende abrem a loja. Na ficha, “Entregar” passa itens e moedas para outro personagem.'], ['Fórmulas', '2d6+for, 4d6kh3, ciclo*5, max(1,nivel), alvo.vida. No chat, /r 2d6+3 rola, /gr 1d20 rola em segredo e /gm manda recado só para o mestre. As setas para cima e para baixo, no campo da conversa, trazem de volta o que você já mandou.']].map(([t, x]) => h('div', {}, h('h3', { style: 'margin-bottom:4px' }, t), h('p', {}, x))), U.gm && h('div', {}, h('h3', { style: 'margin-bottom:4px' }, 'Para o mestre'), h('p', {}, 'Clique no nome da campanha para trocar ou criar outra. Ao iniciar um combate você escolhe quem entra. Pinte o piso, gere as paredes pela borda e ponha luzes com as ferramentas da esquerda. Crie regras na aba Mestre. A ferramenta Grade liga o movimento livre e escolhe como a distância é contada. Em “Vendo como”, confira o que cada jogador enxerga. Cada ação no registro tem um botão para desfazer. O botão do olho, à direita do mapa, leva a visão de todos para o que você vê; Shift + Alt + clique leva todos até um ponto. Na aba Mestre, em Mesa, ficam o relógio do mundo, os sons e o resumo da sessão para o diário.'))], foot: (m: Solto) => [h('span', { class: 'sp' }), btn('Mudar meu nome', () => { m.close(); nick() }), btn('Entendi', () => m.close(), { c: 'go' })] }) }
  U.nick = () => nick();
  function nick(first?: Solto) { const o = { n: S.me.nick || '', c: S.me.color }; D.open({ title: first ? 'Bem-vindo à mesa' : 'Seu nome', w: 420, draft: o, body: (_: Solto, rf: Solto) => [f('Como quer ser chamado?', inp(o, 'n', { len: 24 })), U.conta && o.n.trim() !== U.conta && h('button', { type: 'button', class: 'b sm', style: 'justify-self:start', onclick: () => { o.n = U.conta; rf() } }, 'Usar o nome da conta: ' + U.conta), f('Sua cor no mapa', D.F.col(o, 'c'))].filter(Boolean), check: (x: Solto) => x.n.trim() ? '' : 'Escreva um nome.', saveText: first ? 'Entrar' : 'Salvar', save: () => { const n = o.n.trim(); S.setNick(n, o.c, !!U.conta && n === U.conta); all(); L.draw() } }) }

  /* ---------- sons da mesa ---------- */
  /* O mestre sobe os próprios arquivos. Música e ambiente tocam para todos, repetindo, no mesmo ponto da faixa;
     uma música nova troca a anterior e os ambientes tocam juntos. Efeitos tocam uma vez, por sinal.
     Cada pessoa escolhe o próprio volume, guardado só no navegador dela. */
  const SOM = { toca: new Map<Solto, Solto>(), urls: new Map<Solto, Solto>(), bloq: false, esp: false };
  const KIND = [['musica', 'Música', 'Músicas'], ['ambiente', 'Ambiente', 'Ambientes'], ['efeito', 'Efeito', 'Efeitos']];
  const sons = () => Array.isArray(S.camp?.sounds) ? S.camp.sounds : [], tocando = () => Array.isArray(S.camp?.playing) ? S.camp.playing : [];
  const somDef = (id: Solto) => sons().find((s: Solto) => s.id === id);
  const somCfg = () => ({ m: .8, e: .9, mudo: false, ...(S.ls.get('mesa.som') || {}) });
  const somVol = (d: Solto) => { const c = somCfg(); return c.mudo || !d ? 0 : E.clamp((d.vol ?? .8) * (d.kind === 'efeito' ? c.e : c.m), 0, 1) };
  const somUrl = (id: Solto) => { if (!SOM.urls.has(id)) SOM.urls.set(id, S.getFile(id).then((b: Solto) => URL.createObjectURL(new Blob([b]))).catch(() => { SOM.urls.delete(id); return null })); return SOM.urls.get(id) };
  /* passos de 40 ms em vez de quadros de animação: numa aba escondida o som ainda para */
  const fade = (a: Solto, to: Solto, ms: Solto, then?: Solto) => { clearInterval(a._f); a._f = 0; to = E.clamp(to, 0, 1); if (ms <= 0) { a.volume = to; then?.(); return } const fr = a.volume, t0 = Date.now(); a._f = setInterval(() => { const k = Math.min(1, (Date.now() - t0) / ms); a.volume = E.clamp(fr + (to - fr) * k, 0, 1); if (k >= 1) { clearInterval(a._f); a._f = 0; then?.() } }, 40) };
  const espera = () => { if (SOM.esp) return; SOM.esp = true; document.addEventListener('pointerdown', somLibera, { capture: true, once: true }) };
  const segurou = (x: Solto) => { if (x?.name === 'NotAllowedError') { SOM.bloq = true; espera(); if (S.camp) top() } };
  const liga = (a: Solto) => a.play().then(() => { a._ok = true; fade(a, somVol(somDef(a._id)), 900) }, segurou);
  const somLibera = () => { SOM.esp = false; if (!SOM.bloq) return; SOM.bloq = false; for (const a of SOM.toca.values()) if (a.src && !a._ok) liga(a); if (S.camp) top() };
  const somVolTodos = () => { for (const a of SOM.toca.values()) if (a._ok && !a._f) a.volume = somVol(somDef(a._id)) };
  function somSync() {
    if (!S.camp) return; const want = new Map<Solto, Solto>(tocando().filter((p: Solto) => somDef(p.id)).map((p: Solto) => [p.id + '@' + p.t0, p]));
    for (const [k, a] of SOM.toca) if (!want.has(k)) { SOM.toca.delete(k); fade(a, 0, a._ok ? 900 : 0, () => { a.pause(); a.removeAttribute('src'); a.load() }) }
    for (const [k, p] of want) {
      if (SOM.toca.has(k)) continue; const d = somDef((p as Solto).id), a: Solto = new Audio(); a._id = d.id; a.loop = true; a.volume = 0; a.preload = 'auto'; SOM.toca.set(k, a);
      somUrl(d.file).then((u: Solto) => { if (!u || SOM.toca.get(k) !== a) return; a.src = u; a.addEventListener('loadedmetadata', () => { const t = a.duration; if (Number.isFinite(t) && t > 0) try { a.currentTime = ((Date.now() - (p as Solto).t0) / 1000) % t } catch { } }, { once: true }); liga(a) })
    }
    somVolTodos()
  }
  const somEfeito = (id: Solto) => { const d = somDef(id); if (!d) return; const t0 = performance.now(); somUrl(d.file).then((u: Solto) => { if (!u || performance.now() - t0 > 6000) return; const a = new Audio(u); a.volume = somVol(d); a.play().catch(segurou) }) };
  const somFim = () => { for (const a of SOM.toca.values()) { clearInterval(a._f); a.pause() } SOM.toca.clear(); for (const p of SOM.urls.values()) p.then((u: Solto) => { if (u) URL.revokeObjectURL(u) }); SOM.urls.clear(); SOM.bloq = false };
  U.somTocar = (d: Solto) => { if (d.kind === 'efeito') { somEfeito(d.id); S.signal({ k: 'som', id: d.id }); return } const l = tocando().filter((p: Solto) => p.id !== d.id && (d.kind !== 'musica' || somDef(p.id)?.kind !== 'musica')); S.setCamp({ playing: [...l, { id: d.id, t0: Date.now() }].slice(-6) }) };
  U.somParar = (id: Solto) => S.setCamp({ playing: id ? tocando().filter((p: Solto) => p.id !== id) : [] });
  const durDe = (f: Solto) => new Promise<Solto>(r => { const u = URL.createObjectURL(f), a = new Audio(); let ok = false; const end = (v: Solto) => { if (ok) return; ok = true; URL.revokeObjectURL(u); r(v) }; a.preload = 'metadata'; a.onloadedmetadata = () => end(a.duration); a.onerror = () => end(NaN); setTimeout(() => end(NaN), 5000); a.src = u });
  async function somSobe(files: Solto) {
    let n = 0; for (const f of files) {
      if (!/^audio\//.test(f.type) && !/\.(mp3|ogg|oga|wav|m4a|aac|flac|webm|opus)$/i.test(f.name)) { U.toast(f.name + ' não é um arquivo de som.'); continue } if (f.size > 32 * 1048576) { U.toast(f.name + ' passa de 32 MB.'); continue }
      U.toast('Enviando ' + f.name); try { const t: Solto = await durDe(f), file = await S.putFile(f, f.type || 'audio/mpeg'); S.setCamp({ sounds: [...sons(), { id: 's' + E.rid().slice(0, 8), name: f.name.replace(/\.[^.]+$/, '').slice(0, 40) || 'Som', file, kind: t < 20 ? 'efeito' : 'musica', vol: .8, size: f.size }] }); n++ } catch (x) { U.toast(f.name + ': ' + ((x as Solto)?.message || 'não deu para enviar.')) }
    }
    if (n) U.toast(n > 1 ? n + ' sons prontos.' : 'Som pronto.')
  }
  function sonsWin() {
    const m = D.open({
      float: true, key: 'sons', title: 'Sons da mesa', w: 580, draft: null, body: (_: Solto, rf: Solto) => {
        const gm = isGM() && !S.readonly, cfg = somCfg(), on = new Set<Solto>(tocando().map((p: Solto) => p.id)), setCfg = (p: Solto) => { S.ls.set('mesa.som', { ...somCfg(), ...p }); somVolTodos() }, edit = (id: Solto, p: Solto) => S.setCamp({ sounds: sons().map((q: Solto) => q.id === id ? { ...q, ...p } : q) });
        const row = (d: Solto) => h('div', { class: 'li som' + (on.has(d.id) ? ' on' : '') }, gm ? btn('', () => on.has(d.id) ? U.somParar(d.id) : U.somTocar(d), { c: 'sm ic' + (on.has(d.id) ? ' go' : ''), i: on.has(d.id) ? 'parar' : 'play', t: (on.has(d.id) ? 'Parar ' : 'Tocar ') + d.name }) : ic(on.has(d.id) ? 'nota' : 'som'),
          gm ? h('input', { value: d.name, maxLength: 40, 'aria-label': 'Nome do som', onchange: (e: Solto) => edit(d.id, { name: e.target.value.trim().slice(0, 40) || d.name }) }) : h('span', { class: 't' }, d.name),
          gm && h('select', { 'aria-label': 'Tipo de ' + d.name, style: 'width:auto', onchange: (e: Solto) => edit(d.id, { kind: e.target.value }) }, ...KIND.map(([k, n]) => h('option', { value: k, selected: (d.kind || 'musica') === k }, n))),
          gm && h('input', { type: 'range', min: 0, max: 100, value: Math.round((d.vol ?? .8) * 100), 'aria-label': 'Volume de ' + d.name + ' para todos', title: 'Volume para todos', style: 'width:84px', onchange: (e: Solto) => edit(d.id, { vol: e.target.value / 100 }) }),
          gm && btn('', () => D.ask('Apagar ' + d.name + '?', 'O som sai da lista e para de tocar para todos.', 'Apagar', () => S.setCamp({ sounds: sons().filter((q: Solto) => q.id !== d.id), playing: tocando().filter((p: Solto) => p.id !== d.id) })), { c: 'sm ic', i: 'lixo', t: 'Apagar ' + d.name }));
        const pick = h('input', { type: 'file', id: 'somarq', accept: 'audio/*', multiple: true, hidden: true, onchange: (e: Solto) => { const l = [...e.target.files]; e.target.value = ''; somSobe(l) } }), now = tocando().map((p: Solto) => somDef(p.id)?.name).filter(Boolean);
        return [h('div', { class: 'sec' }, h('h3', {}, 'Tocando agora'), h('p', {}, now.length ? now.join(', ') : 'Nada.'), SOM.bloq && btn('Ativar som', somLibera, { c: 'go', i: 'som' })),
        gm && h('div', { class: 'sec' }, h('div', { class: 'row' }, pick, btn('Enviar sons', () => pick.click(), { c: 'go', i: 'subir' }), tocando().length > 0 && btn('Parar tudo', () => U.somParar(), { i: 'parar' })), h('small', {}, 'MP3, OGG, WAV ou M4A, até 32 MB cada. Uma música nova troca a anterior; ambientes tocam juntos; efeitos tocam uma vez. Sons maiores que 1,5 MB ficam só neste navegador e não vão para a sua conta do site.')),
        ...KIND.map(([k, , t]) => { const l = sons().filter((d: Solto) => (d.kind || 'musica') === k); return l.length > 0 && h('div', { class: 'sec' }, h('h3', {}, t), h('div', {}, ...l.map(row))) }),
        !sons().length && h('p', { class: 'note' }, gm ? 'Nenhum som ainda. Envie músicas, sons de ambiente (chuva, taverna, floresta) e efeitos (porta, trovão).' : 'O mestre ainda não pôs sons na mesa.'),
        h('div', { class: 'sec' }, h('h3', {}, 'Meu volume'), h('label', { class: 'ck' }, h('input', { type: 'checkbox', id: 'sommudo', checked: cfg.mudo, onchange: (e: Solto) => { setCfg({ mudo: e.target.checked }); rf() } }), 'Sem som nesta mesa'),
          h('div', { class: 'g2' }, f('Música e ambiente', h('input', { type: 'range', id: 'somm', min: 0, max: 100, value: Math.round(cfg.m * 100), oninput: (e: Solto) => setCfg({ m: e.target.value / 100 }) })), f('Efeitos', h('input', { type: 'range', id: 'some', min: 0, max: 100, value: Math.round(cfg.e * 100), oninput: (e: Solto) => setCfg({ e: e.target.value / 100 }) }))), h('small', {}, 'Vale só para você, neste navegador.'))]
      }
    }); m.live = true
  }

  /* ---------- relógio e calendário do mundo ---------- */
  /* m: minutos desde a meia-noite do primeiro dia. O mestre avança; descansos também passam o tempo */
  const MESES = 'Janeiro, Fevereiro, Março, Abril, Maio, Junho, Julho, Agosto, Setembro, Outubro, Novembro, Dezembro';
  const CLIMA: Solto = { limpo: ['Céu limpo', ''], nublado: ['Nublado', 'nublado'], chuva: ['Chuva', 'nuvem'], tempestade: ['Tempestade', 'raio'], neve: ['Neve', 'neve'], neblina: ['Neblina', 'neblina'] };
  const relDef = () => ({ on: false, m: 8 * 60, w: 'limpo', months: MESES, dpm: 30, y0: 1, aviso: true, ...(S.camp?.clock || {}) });
  const meses = (c: Solto) => { const l = String(c.months || '').split(',').map(q => q.trim()).filter(Boolean); return l.length ? l : ['Mês'] };
  const p2 = (n: Solto) => String(n).padStart(2, '0'), hhmm = (m: Solto) => { const d = ((Math.floor(m) % 1440) + 1440) % 1440; return p2(Math.floor(d / 60)) + ':' + p2(d % 60) };
  const dataDe = (c: Solto) => { const ms = meses(c), dpm = E.clamp(Math.round(+c.dpm || 30), 1, 400), d = Math.floor(Math.max(0, c.m) / 1440); return { dia: d % dpm + 1, mes: ms[Math.floor(d / dpm) % ms.length], ano: (Math.round(+c.y0) || 0) + Math.floor(d / (dpm * ms.length)) } };
  const fmtData = (c: Solto) => { const d = dataDe(c); return d.dia + ' de ' + d.mes + ', ano ' + d.ano + ', ' + hhmm(c.m) + (c.w && c.w !== 'limpo' && CLIMA[c.w] ? ', ' + CLIMA[c.w][0].toLowerCase() : '') };
  const diaDe = (c: Solto) => { const t = (((c.m % 1440) + 1440) % 1440) / 60; return t >= 6 && t < 18 };
  const fmtDur = (min: Solto) => { min = Math.round(min); const d = Math.floor(min / 1440), hr = Math.floor(min % 1440 / 60), mi = min % 60; return [d && d + (d > 1 ? ' dias' : ' dia'), hr && hr + (hr > 1 ? ' horas' : ' hora'), mi && mi + ' min'].filter(Boolean).join(' e ') || '0 min' };
  const luzDaHora = (c: Solto) => { const t = (((c.m % 1440) + 1440) % 1440) / 60, a = t < 5 || t >= 20 ? .12 : t < 7 ? .12 + (t - 5) / 2 * .88 : t < 18 ? 1 : 1 - (t - 18) / 2 * .88; return Math.round(a * (({ nublado: .8, chuva: .65, tempestade: .5, neve: .85, neblina: .7 } as Solto)[c.w] || 1) * 100) / 100 };
  /* as cenas marcadas para seguir o relógio ganham a luz da hora */
  const ceuSegue = () => { const c = S.camp?.clock; if (!c?.on || !isGM() || S.readonly) return; const v = luzDaHora(c); for (const s of Object.values<Solto>(S.scenes)) if ((s as Solto).sky && Math.abs(((s as Solto).ambient ?? 1) - v) > .005) S.calado(() => S.patch('scene', (s as Solto).id, { ambient: v })) };
  U.passar = (min: Solto, por: Solto) => { const c = relDef(); if (!c.on || !(min > 0)) return; const n = { ...c, m: Math.round(c.m + min) }; S.setCamp({ clock: n }); if (n.aviso !== false) S.addLog({ k: 'tempo', x: (por ? por + ': ' : '') + '+' + fmtDur(min) + '. Agora: ' + fmtData(n) + '.' }); ceuSegue() };
  const restTempo = (k: Solto) => { const r = S.camp.rest?.[k], hr = +(r?.hrs ?? (k === 'longo' ? 8 : k === 'curto' ? 1 : 0)) || 0; if (hr > 0 && S.camp.clock?.on) U.passar(hr * 60, r?.name || 'Descanso') };
  const relogioChip = () => { const c = S.camp.clock; if (!c?.on) return null; const t = fmtData(relDef()); return h('button', { class: 'clk', title: t + (isGM() ? '. Clique para mudar.' : ''), 'aria-label': 'Relógio do mundo: ' + t, onclick: () => isGM() ? relogioDlg() : U.toast(t) }, ic(diaDe(c) ? 'sol' : 'lua'), h('b', {}, hhmm(c.m)), c.w && c.w !== 'limpo' && CLIMA[c.w] && ic(CLIMA[c.w][1])) };
  function relogioDlg() {
    const st = { n: 1, u: 60 }; const m = D.open({
      float: true, key: 'relogio', title: 'Relógio do mundo', w: 500, draft: null, body: () => {
        const c = relDef(), set = (p: Solto) => { S.setCamp({ clock: { ...relDef(), ...p } }); ceuSegue() };
        if (!c.on) return [h('p', {}, 'Marque a hora e o dia na história. Todos veem no alto da tela, e as cenas podem escurecer sozinhas à noite.'), btn('Ligar relógio', () => set({ on: true }), { c: 'go', i: 'relogio' })];
        const d = dataDe(c);
        return [h('div', { class: 'relg' }, ic(diaDe(c) ? 'sol' : 'lua'), h('b', {}, hhmm(c.m)), h('span', {}, d.dia + ' de ' + d.mes + ', ano ' + d.ano + (c.w && c.w !== 'limpo' && CLIMA[c.w] ? ', ' + CLIMA[c.w][0].toLowerCase() : ''))),
        h('div', { class: 'row' }, ...[['+10 min', 10], ['+1 hora', 60], ['+8 horas', 480], ['+1 dia', 1440]].map(([n, v]) => btn(n, () => U.passar(v), { c: 'sm' })), btn('Próxima manhã', () => { const t = ((c.m % 1440) + 1440) % 1440; U.passar(t < 360 ? 360 - t : 1800 - t) }, { c: 'sm', i: 'sol' })),
        h('div', { class: 'row nw' }, h('input', { type: 'number', id: 'relq', min: 1, max: 9999, value: st.n, 'aria-label': 'Quanto tempo passa', style: 'width:90px', onchange: (e: Solto) => { st.n = Math.max(1, Math.round(+e.target.value || 1)) } }), h('select', { id: 'relu', 'aria-label': 'Unidade', style: 'width:auto', onchange: (e: Solto) => { st.u = +e.target.value } }, ...[[1, 'minutos'], [60, 'horas'], [1440, 'dias']].map(([v, n]) => h('option', { value: v, selected: st.u === v }, n))), btn('Avançar', () => U.passar(st.n * st.u), { c: 'sm go' })),
        fsx('Acertar', h('div', { class: 'g2' }, f('Dia, contando do começo', h('input', { type: 'number', id: 'reld', min: 1, value: Math.floor(c.m / 1440) + 1, onchange: (e: Solto) => { const dd = Math.max(1, Math.round(+e.target.value || 1)); set({ m: (dd - 1) * 1440 + ((c.m % 1440) + 1440) % 1440 }) } })), f('Hora', h('input', { type: 'time', id: 'relh', value: hhmm(c.m), onchange: (e: Solto) => { const [a, b] = String(e.target.value).split(':').map(Number); if (Number.isFinite(a)) set({ m: Math.floor(c.m / 1440) * 1440 + a * 60 + (b || 0) }) } })))),
        f('Clima', h('select', { id: 'relc', onchange: (e: Solto) => set({ w: e.target.value }) }, ...Object.entries<Solto>(CLIMA).map(([k, [n]]) => h('option', { value: k, selected: (c.w || 'limpo') === k }, n)))),
        fsx('Calendário', h('div', {}, f('Meses, separados por vírgula', h('input', { id: 'relm', value: c.months, maxLength: 600, onchange: (e: Solto) => set({ months: e.target.value }) })), h('div', { class: 'g2' }, f('Dias em cada mês', h('input', { type: 'number', id: 'reldm', min: 1, max: 400, value: c.dpm, onchange: (e: Solto) => set({ dpm: E.clamp(Math.round(+e.target.value || 30), 1, 400) }) })), f('Ano do começo', h('input', { type: 'number', id: 'rely', value: c.y0, onchange: (e: Solto) => set({ y0: Math.round(+e.target.value || 0) }) }))))),
        h('label', { class: 'ck' }, h('input', { type: 'checkbox', id: 'relav', checked: c.aviso !== false, onchange: (e: Solto) => set({ aviso: e.target.checked }) }), 'Avisar no registro quando o tempo passar'),
        h('small', {}, 'Para a cena escurecer à noite, marque “Segue a hora do relógio” em Luz desta cena, na aba Mestre. Descansos também passam o tempo: escolha as horas na edição de cada descanso.'),
        h('div', { class: 'row' }, btn('Desligar relógio', () => set({ on: false }), { c: 'sm' }))]
      }
    }); m.live = true
  }

  /* ---------- resumo da sessão ---------- */
  /* o navegador do mestre conta o que acontece desde o começo da sessão (guardado neste navegador)
     e escreve um resumo no diário. Sem nada novo por 12 horas, começa uma sessão nova */
  let ses: Solto = null, sesT: Solto = 0;
  const sesNovo = () => ({ t0: Date.now(), ids: [], st: {}, cl: S.camp?.clock?.on ? S.camp.clock.m : null, ult: 0 });
  const sesLer = () => { const key = 'mesa.sessao.' + S.cid; if (!ses || ses.key !== key) { const v = S.ls.get(key); ses = { ...(v && +v.t0 > 0 && !(+v.ult && Date.now() - v.ult > 432e5) ? v : sesNovo()), key }; ses.vistos = new Set<Solto>(ses.ids || []) } return ses };
  const sesGuarda = () => { clearTimeout(sesT); sesT = setTimeout(() => { if (ses) S.ls.set(ses.key, { t0: ses.t0, ids: ses.ids, st: ses.st, cl: ses.cl, ult: ses.ult }) }, 800) };
  const cnt = (st: Solto, k: Solto, n = 1) => { st[k] = (st[k] || 0) + n };
  function sessao() {
    if (!S.cid || !S.camp || !S.isGM()) return; const z = sesLer(); let mud = false; for (const e of S.log) {
      if (e.t < z.t0 || z.vistos.has(e.id)) continue; z.vistos.add(e.id); mud = true; z.ult = Math.max(z.ult || 0, e.t); const st = z.st, hd = e.head || {};
      if (e.k === 'chat') cnt(st, 'chat'); else if (e.k === 'roll') { cnt(st, 'rol'); if ((e.dice || []).some((q: Solto) => q.s === 20 && q.r.includes(20))) cnt(st, 'nat20') }
      if (hd.title === 'Combate iniciado') cnt(st, 'luta');
      for (const l of e.lines || []) {
        if (l.k === 'round') cnt(st, 'rodadas'); else if (l.k === 'hit') { cnt(st, 'ataques'); if (l.ok) cnt(st, 'acertos'); if (l.crit) cnt(st, 'crit'); if (l.nat === 1) cnt(st, 'nat1') }
        else if (l.k === 'dmg') { const a = +l.a || 0; cnt(st, 'dano', a); if (hd.actor && hd.name && hd.actor !== l.t) { st.por = st.por || {}; st.por[hd.name] = (st.por[hd.name] || 0) + a } if (a > (st.maior?.a || 0)) st.maior = { a, por: hd.actor ? hd.name || '' : '', em: e.nm?.[l.t] || '', como: hd.title || '' } }
        else if (l.k === 'heal') cnt(st, 'cura', +l.a || 0); else if (l.k === 'down') { cnt(st, 'caidos'); st.quem = st.quem || []; if (st.quem.length < 12) st.quem.push(e.nm?.[l.t] || '?') } else if (l.k === 'test') cnt(st, l.ok === false ? 'testesF' : l.ok ? 'testesOk' : 'testes')
      }
    }
    /* tempo do mundo: soma o que o relógio andou para a frente desde o começo da sessão */
    const rc = S.camp.clock; if (rc?.on && Number.isFinite(rc.m) && rc.m !== z.cl) { if (z.cl != null && rc.m > z.cl) cnt(z.st, 'tempo', rc.m - z.cl); z.cl = rc.m; mud = true }
    if (!mud) return; z.ids = [...z.vistos].slice(-600); sesGuarda()
  }
  const quandoTxt = (t: Solto) => { const d = new Date(t); return (new Date().toDateString() === d.toDateString() ? 'hoje' : d.toLocaleDateString('pt-BR')) + ' às ' + d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) };
  const sessaoTxt = () => S.cid ? 'Contando desde ' + quandoTxt(sesLer().t0) : '';
  const sesTexto = (z: Solto) => {
    const s = z.st, L = [], nn = (n: Solto, um: Solto, v: Solto) => n + ' ' + (n === 1 ? um : v);
    if (s.tempo > 0) L.push('No mundo, passaram ' + fmtDur(s.tempo) + '.' + (S.camp.clock?.on ? ' Agora: ' + fmtData(relDef()) + '.' : ''));
    if (s.luta) L.push(nn(s.luta, 'combate', 'combates') + (s.rodadas ? ', com ' + nn(s.rodadas, 'rodada', 'rodadas') : '') + '.');
    if (s.ataques) L.push(nn(s.ataques, 'ataque', 'ataques') + ': ' + nn(s.acertos || 0, 'acerto', 'acertos') + (s.crit ? ', ' + nn(s.crit, 'crítico', 'críticos') : '') + (s.nat1 ? ' e ' + nn(s.nat1, '1 natural', '1s naturais') : '') + '.');
    if (s.dano) L.push('Dano causado: ' + s.dano + '.' + (s.maior ? ' Maior golpe: ' + s.maior.a + (s.maior.por ? ', de ' + s.maior.por : '') + (s.maior.em ? ' em ' + s.maior.em : '') + (s.maior.como ? ' (' + s.maior.como + ')' : '') + '.' : ''));
    const por = Object.entries<Solto>(s.por || {}).sort((a, b) => (b[1] as Solto) - (a[1] as Solto)).slice(0, 5); if (por.length) L.push('Quem mais causou dano: ' + por.map(([n, v]) => n + ' (' + v + ')').join(', ') + '.');
    if (s.cura) L.push('Vida recuperada: ' + s.cura + '.');
    if (s.caidos) L.push(nn(s.caidos, 'personagem caiu', 'personagens caíram') + ': ' + (s.quem || []).join(', ') + '.');
    const tt = (s.testes || 0) + (s.testesOk || 0) + (s.testesF || 0); if (tt) L.push(nn(tt, 'teste', 'testes') + (s.testesOk || s.testesF ? ': ' + nn(s.testesOk || 0, 'passou', 'passaram') + ' e ' + nn(s.testesF || 0, 'falhou', 'falharam') : '') + '.');
    if (s.rol) L.push(nn(s.rol, 'rolagem livre', 'rolagens livres') + (s.nat20 ? ', com ' + nn(s.nat20, '20 natural', '20s naturais') : '') + '.');
    if (s.chat) L.push(nn(s.chat, 'mensagem', 'mensagens') + ' na conversa.');
    return L.length ? L.join('\n') : 'Nada foi rolado nesta sessão ainda.'
  };
  const sesZera = () => { const key = 'mesa.sessao.' + S.cid; ses = { ...sesNovo(), key }; ses.vistos = new Set<Solto>(S.log.map((e: Solto) => e.id)); ses.ids = ([...ses.vistos].slice(-600) as Solto); ses.ult = Date.now(); clearTimeout(sesT); S.ls.set(key, { t0: ses.t0, ids: ses.ids, st: {}, cl: ses.cl, ult: ses.ult }) };
  function resumoDlg() {
    sessao(); const z = sesLer(), o = { name: 'Sessão de ' + new Date(z.t0).toLocaleDateString('pt-BR'), text: sesTexto(z), shared: true };
    D.open({
      title: 'Resumo da sessão', w: 560, draft: null, body: () => [h('p', {}, 'Contei o que aconteceu na mesa desde ' + quandoTxt(z.t0) + '. Mude o texto à vontade antes de guardar.'), f('Título', inp(o, 'name', { len: 80 })), f('Texto', (() => { const a = D.F.area(o, 'text'); a.style.minHeight = '230px'; return a })()), chk(o, 'shared', 'Os jogadores também leem no diário')],
      foot: (m: Solto) => [btn('Recomeçar a contagem', () => D.ask('Recomeçar a contagem?', 'O que aconteceu até agora deixa de entrar no próximo resumo.', 'Recomeçar', () => { sesZera(); m.close(); U.toast('Contagem recomeçada.'); if (U.tab === 'mestre') body() }), { c: 'sm' }), h('span', { class: 'sp' }), btn('Cancelar', () => m.close()), btn('Guardar no diário', () => { S.put('note', { id: 'n' + E.rid(), name: String(o.name).trim().slice(0, 80) || 'Sessão', text: o.text, shared: !!o.shared, by: S.me.id, t: Date.now() }); sesZera(); m.close(); U.toast('Resumo guardado no diário.') }, { c: 'go', i: 'ok' })]
    })
  }

  /* jogador: guarda esta mesa na lista "Mesas em que você já entrou", com o nome da campanha e do mestre */
  const lembrar = () => { if (root.REDE?.role !== 'jogador' || !S.camp) return; const mp = S.peers.find((p: Solto) => /^mestre-/.test(String(p.by || ''))); root.REDE.lembrar({ camp: S.camp.name, mestre: mp?.presence?.n || '' }) };

  /* ---------- ciclo de vida ---------- */
  function all() { if (!S.ready || !S.camp) return; top(); zoom(); tools(); order(); bar(); tabs(); body(); M.kick() } U.all = all;
  let lastTurn: Solto = null, hot: Solto = {}, routed = false, pdes: Solto = null, pvfx: Solto = null;
  /* fecha tudo que pertence à campanha aberta */
  U.shut = () => { somFim(); ses = null; for (const w of [...wins.values()]) w.close(); for (const m of D.stack.slice()) m.close(); U.sel = null; U.aim = null; U.view = null; U.viewKey = ''; U.tool = 'cursor'; U.as = ''; U.unread = false; U.asked = null; U.shTab = {}; U.opt.lightId = null; U.opt.camada = null; S.hist.limpa(); U.multi = new Set<Solto>(); pdes = null; D3.limpa(true); lastTurn = null; $('body').replaceChildren(); delete $('body').dataset.t; $('dice').replaceChildren(); M.fresh() };
  function boot() {
    delete $('app').dataset.loading; $('lobby').hidden = true; U.gm = S.isGM(); started = Date.now(); S.log.forEach((e: Solto) => played.add(e.id)); document.title = S.camp.name || 'ThifreVTT'; zoom(); M.fresh();
    const same: Solto = hot.cid === S.cid ? hot : {}; hot = {}; if (same.sel) U.sel = same.sel; else if (U.gm) { const c: Solto = Object.values<Solto>(S.chars).find((c: Solto) => c.kind === 'pj' && c.scene === S.camp.scene); U.sel = c?.id || null } U.tab = same.tab || (U.gm ? U.tab : U.tab === 'mestre' ? 'ficha' : U.tab); if (same.draft) U.draft = same.draft; all(); somSync(); sessao(); lembrar();
    if (same.cam) M.setView(same.cam); else M.fit(); M.touch(); for (const q of same.wins || []) if (S.chars[q.id]) openWin(q.id, q.tab); if (same.book && S.books[same.book.id]) B.open(same.book.id, { st: same.book.st });
    if (S.mode === 'db' && !S.readonly) {
      const pd = S.players[S.me.id] || S.people[S.me.id], need = !pd?.nick && !S.me.nick, segue = S.nickConta() && (need || !!S.me.nick), cid = S.cid; if (pd?.nick) { S.me = { ...S.me, nick: pd.nick, color: pd.color || S.me.color }; S.pres({ n: pd.nick, c: S.me.color }); if (!S.players[S.me.id] || !S.people[S.me.id]) S.setNick(pd.nick, S.me.color) } else if (S.me.nick) S.setNick(S.me.nick, S.me.color);
      /* logado, o nome da conta vale até a pessoa escolher outro à mão; sem conta, a mesa pergunta o nome */
      if (segue) root.REDE.conta().then((n: Solto) => { if (S.cid !== cid) return; U.conta = n; if (n && (need ? !S.me.nick : S.nickConta() && S.me.nick !== n)) { S.setNick(n, S.me.color, true); all() } else if (need && !S.me.nick) nick(true) });
      if (U.gm) setTimeout(S.prune, 9000)
    }
  }
  S.on((k: Solto) => {
    if (k.has('status')) { $('loadmsg').textContent = S.ready ? '' : S.status; if (S.slow && !S.idxReady && !document.getElementById('golocal')) { const b = btn('Jogar só neste navegador', () => S.goLocal(), {}); b.id = 'golocal'; $('load').append(b) } }
    if (S.idxReady && !routed) { routed = true; L.route(hot.cid); if (!S.cid) return }
    if (k.has('gone')) { U.shut(); S.close(); L.busy(); U.toast('Esta campanha não existe mais.'); L.leave(); return }
    if (!S.cid) { if (k.has('index') || k.has('peers') || k.has('status') || k.has('player')) L.draw(); return }
    if (k.has('index') && S.index[S.cid] === undefined && S.mode === 'db' && S.ready) { U.shut(); S.close(); U.toast('Esta campanha foi apagada.'); L.leave(); return }
    if (!S.ready) return; if (k.has('ready')) { boot(); return } if (!S.camp) return;
    const gm = S.isGM(); if (gm !== U.gm) { U.gm = gm; all() }
    if (k.has('camp') || k.has('scene') || k.has('char') || k.has('player')) M.touch(); if (U.sel && !S.chars[U.sel]) U.sel = null; if (U.aim && (!S.chars[U.aim.actor] || S.chars[U.aim.actor].scene !== M.scene()?.id)) U.aim = null;
    if (k.has('draw')) { M.kick(); if (U.tool === 'vfx') fly() } if (k.has('char') || k.has('draw')) V.varre(); if (k.has('camp') && V.pode() !== pvfx) { pvfx = V.pode(); if (!pvfx && U.tool === 'vfx') U.tool = 'cursor'; tools() } if (k.has('camp') && podeDes() !== pdes) { pdes = podeDes(); if (!pdes && U.tool === 'desenho') U.tool = 'cursor'; tools() }
    if (k.has('log')) { newLogs(); sessao() } if (k.has('camp')) { somSync(); sessao() }
    if (k.has('book') || k.has('page') || k.has('camp')) for (const m of D.stack.slice()) if (m.book && S.books[m.book] && (!S.books[m.book].pdf || k.has('book'))) m.refresh();
    if (k.has('camp') || k.has('scene') || k.has('player') || k.has('peers') || k.has('status') || k.has('book')) top(); if (k.has('camp') || k.has('char') || k.has('scene')) order();
    if (k.has('camp') || k.has('char')) { const a = document.activeElement; if (!(U.aim && /^aim/.test(a?.id || ''))) bar() } if ((k.has('scene') || k.has('camp')) && ['grade', 'camada'].includes(U.tool) || k.has('camp') && U.tool === 'piso') fly(); if (k.has('camp') || k.has('char')) $('fly').style.top = (S.camp.combat?.on || isGM()) ? '66px' : '8px';
    if (U.tab === 'registro' ? (k.has('log') || k.has('char') || k.has('camp')) : !(k.size === 1 && (k.has('log') || k.has('peers') || k.has('status') || k.has('draw')))) body(); if (k.has('log')) tabs();
    if (k.has('camp') || k.has('char') || k.has('player') || k.has('scene')) { for (const t of D.stack.slice()) if (t.live) t.refresh(); drawWins() }
    if (k.has('camp')) {
      const id = E.turnId(W()); if (id !== lastTurn) { lastTurn = id; const c = S.chars[id]; if (c && U.can(c) && (!isGM() || c.kind !== 'pj' || S.mode === 'local' || !c.controllers?.length)) { U.sel = id; bar(); if (U.tab === 'ficha') body(); if (!isGM()) U.toast('Sua vez: ' + c.name) } }
      for (const c of Object.values<Solto>(S.chars)) if ((c as Solto).pending?.length && U.can(c) && !D.modal() && (!isGM() || !(c as Solto).controllers?.length) && U.asked !== (c as Solto).id + (S.camp.combat?.n || 0)) { U.asked = (c as Solto).id + (S.camp.combat?.n || 0); setTimeout(() => S.chars[(c as Solto).id]?.pending?.length && choose(S.chars[(c as Solto).id]), 900); break }
    }
  });
  /* sinais: ponto no mapa, "olhem aqui" do mestre e efeitos sonoros */
  const doMestre = (d: Solto) => typeof d.by === 'string' && (/^mestre-/.test(d.by) || S.masterOf(S.camp, d.by));
  S.onSignal = (m: Solto) => {
    const d = m.data || {}; if (d.k === 'som') { if (typeof d.id === 'string') somEfeito(d.id); return }
    if (d.k === 'reage' || d.k === 'reagiu') { root.REAGE?.sinal(d); return } if (d.k === 'mostra' || d.k === 'mostrafim') { if (doMestre(d)) root.MOSTRA?.sinal(d); return }
    if (d.k === 'vfx' || d.k === 'vfxfim') { V.sinal(d, doMestre(d)); return }
    const aqui = d.s === M.scene()?.id && Number.isFinite(d.x) && Number.isFinite(d.y);
    if (d.k === 'olhe') { if (aqui && doMestre(d)) { M.olhar(d); U.toast('O mestre quer que todos olhem aqui.') } return }
    if (aqui) { M.ping(d.x, d.y, /^#[0-9a-f]{6}$/i.test(d.c || '') ? d.c : '#8ab4ff'); if (d.olhe && doMestre(d)) M.olhar({ x: d.x, y: d.y }) }
  };
  /* digitando: aí Ctrl+Z, Ctrl+A e Delete são do próprio campo */
  const digita = () => { const a: Solto = document.activeElement; return !!a && (a.tagName === 'TEXTAREA' || a.tagName === 'INPUT' && !/^(checkbox|radio|range|color|button|file)$/.test(a.type)) };
  /* tira peças da cena; a ficha continua no Elenco. A cópia (char.copia = id da original) só existe na cena, então some de vez.
     Quem está no combate sai dele antes, para a vez passar certo */
  U.apaga = (ids: Solto) => { ids = ids.filter((i: Solto) => S.chars[i]); if (!ids.length) return; return S.junta(async () => { const cb = S.camp.combat, l = cb?.on ? ids.filter((i: Solto) => cb.order.some((o: Solto) => o.id === i)) : []; if (l.length) await run((w: Solto) => E.changeCombat(w, [], l), { force: true }); for (const i of ids) { U.multi.delete(i); if (U.sel === i) U.sel = null; if (S.chars[S.chars[i].copia]) S.del('char', i); else S.patch('char', i, { scene: null }) } M.kick(); bar(); if (U.tab === 'ficha') body() }) };
  addEventListener('keydown', e => {
    if (!S.cid || D.modal() || digita()) return; const ct = e.ctrlKey || e.metaKey, k = e.key.toLowerCase(), mapa = document.activeElement === $('cv') || document.activeElement === document.body;
    if (ct && !e.altKey && (k === 'z' || k === 'y')) { e.preventDefault(); if (M.arrasta()) return; k === 'y' || e.shiftKey ? U.refaz() : U.desfaz() }
    else if (ct && k === 'a' && mapa && U.tool === 'cursor' && !U.aim) { e.preventDefault(); U.marca(M.onScene().filter((c: Solto) => U.can(c) && M.sees(c.id)).map((c: Solto) => c.id)) }
    else if (e.key === 'Delete' && !ct && U.tool === 'cursor' && !U.aim && !M.arrasta() && !document.activeElement?.closest?.('#modals')) {/* a peça embaixo do mouse; sem nenhuma, as que foram escolhidas à mão */
      const s = U.selec(), h = M.sobre(), l = h ? (s.includes(h) ? s : [h]) : mapa && U.multi.has(U.sel) ? s : []; if (!l.length) return; e.preventDefault(); if (!isGM() || S.readonly) return U.toast('Só o mestre pode tirar peças da cena.'); U.apaga(l)
    }
  });
  addEventListener('keydown', e => {
    if (D.modal() || e.ctrlKey || e.metaKey || /INPUT|TEXTAREA|SELECT/.test((document.activeElement?.tagName as Solto))) return; const ar = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }[e.key];
    if (ar && U.sel && (document.activeElement === $('cv') || document.activeElement === document.body)) { e.preventDefault(); const l = U.selec(); if (l.length > 1) { const p = M.scene().free ? .5 : 1, q = M.limitaGrupo(l.map((i: Solto) => S.chars[i]), ar[0] * p, ar[1] * p); M.moveGrupo(l, ...q) } else M.step(U.sel, ...ar) } else if (/^Page(Up|Down)$/.test(e.key) && U.can(S.chars[U.sel]) && (document.activeElement === $('cv') || document.activeElement === document.body)) { e.preventDefault(); const c = S.chars[U.sel]; subir(c, (+c.alt || 0) + (e.key === 'PageUp' ? 1 : -1)) } else if (e.key === 'Escape') { if (U.aim) U.cancelAim(); else if (M.endChain()) { } else if (V.solta()) { } else if (U.tool !== 'cursor') setTool('cursor'); else if (U.selec().length > 1) U.onSelect(null) } else if (e.key === 'Enter' && U.aim && document.activeElement?.tagName !== 'BUTTON') fire(); else if (/^r$/i.test(e.key) && U.aim) rotate(); else if (/^v$/i.test(e.key)) setTool('cursor'); else if (/^m$/i.test(e.key)) setTool('regua'); else if (/^d$/i.test(e.key) && podeDes()) setTool('desenho'); else if (/^e$/i.test(e.key) && V.pode()) setTool('vfx'); else if (/^[1-9]$/.test(e.key) && !U.aim && !e.altKey) { const c = barChar(), k = c && favs(c)[+e.key - 1]; if (k) { e.preventDefault(); useFav(c, k) } }
  });
  let wasWide = wide(); addEventListener('resize', () => { if (wide() !== wasWide) { wasWide = wide(); tabs(); body() } pad() });
  /* o mapa é reaberto no mesmo ponto quando sai uma versão nova da página */
  window.claude?.hot?.snapshot?.(() => { for (const w of wins.values()) if (w.t) w.commit(); const bk = D.stack.find((m: Solto) => m.book); return { cid: S.cid || null, book: bk ? { id: bk.book, st: { ...bk.st, q: '' } } : null, sel: U.sel, tab: U.tab, draft: U.draft, cam: M.view(), wins: [...wins.values()].map(w => ({ id: w.id, tab: w.tab })) } });
  /* imagens soltas na mesa viram peças. O formato (com círculo ou imagem inteira) é o último escolhido no aviso que aparece */
  const FORMA = 'mesa.forma'; let dragDaqui = false;
  async function soltas(e: Solto) {
    const dt = e.dataTransfer, fl = [...dt.files || []].filter(f => /^image\//.test(f.type)); if (fl.length) return fl;
    const u = (dt.getData('text/uri-list') || '').split(/\r?\n/).find((q: Solto) => /^(https?:|data:image\/)/i.test(q)); if (!u) throw Error('Solte um arquivo de imagem.');
    let b; try { b = await (await fetch(u, { referrerPolicy: 'no-referrer', credentials: 'omit' })).blob() } catch { throw Error('Este site não deixa copiar a imagem. Salve no computador e arraste o arquivo.') }
    if (!/^image\//.test(b.type)) throw Error('Isso não é uma imagem. Salve a imagem no computador e arraste o arquivo.'); return [new File([b], 'Imagem', { type: b.type })]
  }
  async function criaSoltas(e: Solto, at: Solto) {
    const sid = M.scene()?.id, cid = S.cid, novos: Solto = []; let erro = '';
    try {
      const fl = await soltas(e); U.toast(fl.length > 1 ? 'Criando ' + fl.length + ' peças' : 'Criando a peça');
      for (const q of fl) try {
        const img = await S.upload(q, 360), s = S.scenes[sid]; if (S.cid !== cid || !s) return;
        const c = E.newChar({ name: q.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim().slice(0, 60) || 'Imagem', img, forma: S.ls.get(FORMA) === 'cheia' ? 'cheia' : '', team: S.camp.teams[0]?.id, scene: sid, x: E.clamp(at.x, 0, s.w - 1), y: E.clamp(at.y, 0, s.h - 1) });
        const p = E.freeSpot(s, S.camp.kinds, c, Object.values<Solto>(S.chars).filter((o: Solto) => o.scene === sid && !o.tpl)) || c; c.x = p.x; c.y = p.y; c.hp = c.hpMax;
        S.put('char', c); const hp = E.stat(S.world(), c, 'hpMax'); if (hp !== c.hp) S.patch('char', c.id, { hp }); novos.push(c.id)
      } catch (x) { erro = 'Não consegui abrir ' + q.name + '. Use PNG, JPG ou WebP.' }
    } catch (x) { erro = (x as Solto)?.message || 'Não consegui ler a imagem.' }
    if (erro) U.toast(erro, 5000); if (!novos.length) return; U.select(novos[novos.length - 1]);
    const t = U.toast('', 9000), pinta = () => { const ch = S.ls.get(FORMA) === 'cheia'; t.replaceChildren((novos.length > 1 ? novos.length + ' peças criadas' : 'Peça criada') + (ch ? ' com a imagem inteira. ' : ' com círculo. '), h('button', { type: 'button', class: 'lk', onclick: () => { const f = ch ? '' : 'cheia'; S.ls.set(FORMA, f); for (const id of novos) if (S.chars[id]) S.patch('char', id, { forma: f }); pinta() } }, ch ? 'Usar o círculo' : 'Usar a imagem inteira')) }; pinta()
  }
  function soltarImagens() {
    const st = $('stage'), tem = (e: Solto) => !dragDaqui && [...e.dataTransfer?.types || []].some(t => t === 'Files' || t === 'text/uri-list'), campo = (e: Solto) => !!e.target.closest?.('input,textarea'), fim = () => st.classList.remove('solta');
    addEventListener('dragstart', () => { dragDaqui = true }); addEventListener('pointerdown', () => { dragDaqui = false }, true); addEventListener('dragend', () => { dragDaqui = false });
    addEventListener('dragover', e => { if (!tem(e) || campo(e)) return fim(); e.preventDefault(); const ok = S.cid && isGM() && !S.readonly && st.contains(e.target); (e.dataTransfer as Solto).dropEffect = ok ? 'copy' : 'none'; st.classList.toggle('solta', !!ok) });
    addEventListener('dragleave', e => { if (!e.relatedTarget) fim() });
    /* fora do mapa também segura o arquivo: senão o navegador sai da mesa para abrir a imagem */
    addEventListener('drop', e => {
      fim(); if (!tem(e) || campo(e)) return; e.preventDefault(); if (!S.cid || !st.contains(e.target)) return; if (!isGM() || S.readonly) return U.toast('Só o mestre pode criar peças.'); if (!S.canUpload) return U.toast('Esta mesa não aceita imagens agora.');
      const at = M.drop(null, e.clientX, e.clientY); if (at && M.scene()) criaSoltas(e, at)
    })
  }
  const go = (d: Solto) => {
    hot = d || {}; soltarImagens(); $('loadart').src = root.logoUri(); M.init($('cv')); S.init();
    root.REDE?.conta?.().then((n: Solto) => { U.conta = n; if (!S.cid && S.nomeConta(n) && !$('lobby').hidden) L.draw() })
  }; U.boot = boot;
  if (window.claude?.hot?.ready) window.claude.hot.ready(go); else go(window.claude?.hot?.data);
}

/*
 * Ligação com o site: guarda as campanhas do mestre na coluna "thifreVTT" (jsonb) da tabela profiles, com as mesmas
 * funções das outras páginas, e dá o nome da conta, que vira o nome na mesa.
 * O import é feito aqui dentro para a mesa abrir mesmo quando o Supabase não carrega.
 */
async function vttConta() {
  const [G, Auth] = await Promise.all([import("../../global/scripts/global.js"), import("../../supabase/auth.js")]);
  const COLUNA = "thifreVTT";

  /** Id da conta cujos dados a mesa usa (a escolhida no painel de admin, se houver), ou null sem login. */
  async function usuario() {
    if (!(await Auth.isUserLoggedIn())) return null;
    return (await Auth.getSelectedUser())?.id ?? null;
  }

  /** Lê uma coluna da conta. Lança erro se não conseguir: assim a mesa não troca a cópia da conta pela daqui. */
  async function ler(coluna: string, id: string) {
    if ((await usuario()) !== id) throw new Error("A conta mudou durante a leitura.");
    let json: string | null | undefined;
    await G.loadFromSupabase(coluna, (texto) => { json = texto; });
    if (json === undefined) throw new Error("Não foi possível ler a conta do site.");
    return json ? JSON.parse(json) : null;
  }

  const nuvem: NuvemVTT = {
    usuario,
    carregar: (id) => ler(COLUNA, id),

    async salvar(id, dados) {
      // Se o admin trocou de usuário enquanto a mesa montava o pacote, não grava: os dados de uma conta não vão para a outra.
      if ((await usuario()) !== id) throw new Error("A conta mudou antes de gravar.");
      await G.saveToSupabase(COLUNA, () => JSON.stringify(dados));
    },

    /** Só contas de admin guardam imagens. Vale a conta que recebe os dados (a escolhida no painel de admin, se houver). */
    async guardaImagens() {
      const conta = await Auth.getSelectedUser();
      if (!conta) return false;
      return typeof conta.is_admin === "boolean" ? conta.is_admin : await Auth.isAdmin();
    },

    async nomeDaConta() {
      const id = await usuario();
      if (!id) return null;
      const nome = await ler("username", id).catch(() => null);
      return typeof nome === "string" && nome.trim() ? nome.trim() : null;
    },
  };

  window.vttNuvem = nuvem;
  window.vttNuvemPronta?.(nuvem);
}

/* Encaixa a mesa embaixo do banner principal, que o menu.js coloca no topo da página. */
function vttBanner() {
  /** Maior altura que o banner pode tirar da mesa. Sem o menu.css (ainda carregando, ou se falhar), o banner fica enorme. */
  const BANNER_MAX = 160;

  /** Maior canto que o botão de menu reserva pode ocupar (sem o menu.css, o ícone fica enorme). */
  const RESERVA_MAX = 120;

  /*
   * Mede o banner (o menu.js o insere depois) e passa a altura para o CSS da mesa em --topo.
   * Com o banner desligado em Configurações, o menu.js mostra no lugar só o botão de menu, fixo no canto
   * de cima à esquerda. Aí a mesa ganha a classe sem-banner e abre espaço para ele (--menu-esq e --menu-alto).
   */
  const raiz = document.documentElement;
  function medirBanner() {
    const banner = document.getElementById("barra-main");
    const altura = banner ? Math.min(banner.getBoundingClientRect().height, BANNER_MAX) : 0;
    raiz.style.setProperty("--topo", `${altura}px`);

    const caixa = document.getElementById("botao-menu-lateral-reserva")?.getBoundingClientRect();
    const reserva = !!caixa && caixa.width > 0 && caixa.height > 0;
    raiz.classList.toggle("sem-banner", reserva);
    if (reserva) {
      raiz.style.setProperty("--menu-esq", `${Math.min(caixa.right, RESERVA_MAX) + 6}px`);
      raiz.style.setProperty("--menu-alto", `${Math.min(caixa.bottom, RESERVA_MAX) + 4}px`);
    }
  }
  const tamanho = new ResizeObserver(medirBanner);

  function observarBanner() {
    const banner = document.getElementById("barra-main");
    if (!banner) return false;
    tamanho.observe(banner);
    const reserva = document.getElementById("botao-menu-lateral-reserva");
    if (reserva) tamanho.observe(reserva);
    return true;
  }

  if (!observarBanner()) {
    const espera = new MutationObserver(() => {
      if (observarBanner()) espera.disconnect();
    });
    espera.observe(document.body, { childList: true });
  }
}

/** Liga tudo, na ordem. Sem página (nos testes), entram só as partes de regras. */
function vttLiga() {
  const tela = !!window.document;
  if (tela) {
    vttBanner();
    vttConta().catch((erro) => console.warn("thifreVTT: sem ligação com a conta do site.", erro));
  }
  vttGeo(window);
  vttAreas(window.G);
  vttRegras(window);
  vttMotor(window);
  vttExemplo(window);
  if (tela) {
    vttArte(window);
    vttRede(window);
    vttEstado(window);
    vttMapa(window);
    vttEfeitos(window);
    vttEditores(window);
  }
  vttPacotes(window);
  if (tela) {
    vttEditor(window);
    vttFicha(window);
  }
  vttFases(window);
  vttReacoes(window);
  vttCriador(window);
  vttEncontros(window);
  vttTabelas(window);
  if (tela) {
    vttMostrar(window);
    vttFichas(window);
    vttLivros(window);
    vttCampanhas(window);
    vttDados(window);
    vttEfeitosTela(window);
    vttInterface(window);
  }
}

vttLiga();
