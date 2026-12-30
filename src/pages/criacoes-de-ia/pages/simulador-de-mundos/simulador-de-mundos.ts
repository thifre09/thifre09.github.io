/*
 * Simulador de Mundos (src/pages/simulador-de-mundos/simulador-de-mundos.html)
 * ========================================================
 *
 * Cria mundos com geografia, clima, plantas e animais. Os sistemas conversam entre si a cada passo de
 * tempo, então uma seca diminui a vegetação, os herbívoros passam fome ou migram, e os predadores sentem
 * isso depois. Nada é roteirizado: tudo sai das regras abaixo.
 *
 * Como o arquivo está organizado (cada parte é uma #region):
 *   1. Utilidades ......... números aleatórios com semente, ruído, fila de prioridade, base64.
 *   2. Dados .............. biomas, espécies, regras, condições iniciais e acontecimentos. Para criar algo
 *                           novo basta acrescentar um item nessas listas (veja "Como estender" abaixo).
 *   3. Mundo .............. o estado completo do mundo (World Engine) e o calendário.
 *   4. Terreno ............ geração do relevo, oceanos, lagos, rios e biomas (Terrain System).
 *   5. Ambiente ........... temperatura, chuva, umidade, neve, estações, fogo e água doce (Environment).
 *   6. Vida ............... espécies, indivíduos, populações agregadas e genes (Life System).
 *   6e. Evolução .......... partes do corpo, espécies novas, inteligência e fósseis (Evolution System).
 *   7. Simulação .......... o passo de tempo, a ordem dos sistemas, estatísticas e histórico.
 *   8. Edição ............. todos os comandos que o usuário pode dar (Editing System).
 *   9. Salvamento ......... formato versionado, JSON, validação e migração (Persistence System).
 *  10. Servidor ........... roda o motor num Web Worker e conversa com a tela por mensagens.
 *  11. Interface .......... mapa isométrico, painéis, ferramentas, gráficos e IndexedDB.
 *
 * Regras que mantêm o motor independente e reproduzível:
 *   - As partes 1 a 10 não tocam na tela (nada de document ou canvas). A interface só fala com o motor
 *     por mensagens, então o motor roda igual no Worker, na própria página ou no Node (nos testes).
 *   - Todo sorteio da simulação usa o gerador do mundo (m.rng), cujo estado é salvo. Nunca use
 *     Math.random() ou a hora do relógio dentro do motor.
 *   - Os comandos do usuário entram numa fila e são aplicados no começo de um passo. Eles ficam registrados
 *     em m.comandos com o número do passo: mesma semente + mesmos comandos nos mesmos passos = mesmo mundo.
 *   - Tudo que influencia o futuro mora dentro do objeto Mundo e é salvo. O que fica em m.t (Runtime)
 *     é recalculado do zero a cada passo, ou só serve para avisar a tela do que mudou.
 *
 * Unidades: 1 passo = 6 horas, 4 passos por dia, meses de 30 dias, ano de 360 dias. A temperatura está em
 * °C. A chuva anual é guardada de 0 a 1 (1 = 3000 mm). A vegetação vai de 0 a 1 (biomassa por tile).
 *
 * Como estender:
 *   - Bioma novo: acrescente no FIM de BIOMAS (os mundos salvos guardam o número do bioma) e ensine
 *     classificarBioma() quando ele aparece.
 *   - Espécie nova: acrescente em ESPECIES_PADRAO. Ela já aparece na criação de mundos e no editor.
 *   - Parte do corpo nova: acrescente em PARTES (região 6e), com os efeitos e quando ela costuma aparecer.
 *   - Regra nova: acrescente em Regras e REGRAS_PADRAO e use em algum sistema. Mundos antigos recebem o
 *     valor padrão ao abrir (veja normalizarRegras).
 *   - Acontecimento novo: acrescente em EVENTOS. Se ele mexe no clima, basta informar temp/chuva.
 *   - Mudou o formato salvo? Aumente VERSAO_FORMATO e escreva o passo de conversão em migrar().
 *
 * Testes: testes/simulador-de-mundos.test.mjs (rode "npm test"). Eles importam o JS compilado.
 */

// #region 1. Utilidades

export const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export function suave(a: number, b: number, v: number) {
    const t = clamp((v - a) / (b - a), 0, 1);
    return t * t * (3 - 2 * t);
}

/** Transforma um texto (como a semente digitada) num número de 32 bits. */
export function hashTexto(s: string): number {
    let h = 2166136261 >>> 0;
    for (let i = 0; i < s.length; i++) {
        h ^= s.charCodeAt(i);
        h = Math.imul(h, 16777619);
    }
    return h >>> 0;
}

/** Continua um hash com os bytes de um vetor. Usado nos testes e para conferir se dois mundos são iguais. */
export function hashBytes(h: number, b: Uint8Array): number {
    for (let i = 0; i < b.length; i++) {
        h ^= b[i];
        h = Math.imul(h, 16777619);
    }
    return h >>> 0;
}

/** Estado inicial do gerador a partir de um número (splitmix32). */
export function estadoAleatorio(semente: number): number[] {
    let s = semente >>> 0;
    const f = () => {
        s = (s + 0x9e3779b9) >>> 0;
        let z = s;
        z = Math.imul(z ^ (z >>> 16), 0x85ebca6b);
        z = Math.imul(z ^ (z >>> 13), 0xc2b2ae35);
        return (z ^ (z >>> 16)) >>> 0;
    };
    return [f(), f(), f(), f()];
}

/**
 * Gerador aleatório sfc32. O estado (4 números) fica dentro do mundo (m.rng) e é salvo junto com ele,
 * por isso a simulação continua igual depois de salvar e abrir de novo.
 */
export class Aleatorio {
    s: number[];
    constructor(estado: number[]) {
        this.s = estado;
    }
    proximo(): number {
        const s = this.s;
        let a = s[0] >>> 0, b = s[1] >>> 0, c = s[2] >>> 0, d = s[3] >>> 0;
        const t = (((a + b) >>> 0) + d) >>> 0;
        d = (d + 1) >>> 0;
        a = b ^ (b >>> 9);
        b = (c + (c << 3)) >>> 0;
        c = ((c << 21) | (c >>> 11)) >>> 0;
        c = (c + t) >>> 0;
        s[0] = a; s[1] = b; s[2] = c; s[3] = d;
        return t / 4294967296;
    }
    int(n: number) {
        return Math.floor(this.proximo() * n);
    }
    entre(a: number, b: number) {
        return a + (b - a) * this.proximo();
    }
    chance(p: number) {
        return this.proximo() < p;
    }
    normal() {
        const u = 1 - this.proximo(), v = this.proximo();
        return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
    }
    poisson(l: number) {
        if (l <= 0) return 0;
        if (l > 30) return Math.max(0, Math.round(l + Math.sqrt(l) * this.normal()));
        const L = Math.exp(-l);
        let k = 0, p = 1;
        do {
            k++;
            p *= this.proximo();
        } while (p > L);
        return k - 1;
    }
    /** Arredonda sorteando: 2,3 vira 2 em 70% das vezes e 3 em 30%. */
    arredondar(v: number) {
        const b = Math.floor(v);
        return b + (this.proximo() < v - b ? 1 : 0);
    }
}

function gradiente(h: number, x: number, y: number) {
    switch (h & 7) {
        case 0: return x + y;
        case 1: return -x + y;
        case 2: return x - y;
        case 3: return -x - y;
        case 4: return x;
        case 5: return -x;
        case 6: return y;
        default: return -y;
    }
}

/** Ruído simplex 2D com semente, mais as somas de oitavas usadas no relevo e no clima. */
export class Ruido {
    private p = new Uint8Array(512);
    constructor(semente: number) {
        const r = new Aleatorio(estadoAleatorio(semente));
        const q = new Uint8Array(256);
        for (let i = 0; i < 256; i++) q[i] = i;
        for (let i = 255; i > 0; i--) {
            const j = r.int(i + 1);
            const t = q[i]; q[i] = q[j]; q[j] = t;
        }
        for (let i = 0; i < 512; i++) this.p[i] = q[i & 255];
    }
    n2(x: number, y: number): number {
        const F2 = 0.3660254037844386, G2 = 0.21132486540518713;
        const s = (x + y) * F2;
        const i = Math.floor(x + s), j = Math.floor(y + s);
        const t = (i + j) * G2;
        const x0 = x - (i - t), y0 = y - (j - t);
        const i1 = x0 > y0 ? 1 : 0, j1 = 1 - i1;
        const x1 = x0 - i1 + G2, y1 = y0 - j1 + G2;
        const x2 = x0 - 1 + 2 * G2, y2 = y0 - 1 + 2 * G2;
        const ii = i & 255, jj = j & 255, p = this.p;
        let n = 0;
        let t0 = 0.5 - x0 * x0 - y0 * y0;
        if (t0 > 0) { t0 *= t0; n += t0 * t0 * gradiente(p[ii + p[jj]], x0, y0); }
        let t1 = 0.5 - x1 * x1 - y1 * y1;
        if (t1 > 0) { t1 *= t1; n += t1 * t1 * gradiente(p[ii + i1 + p[jj + j1]], x1, y1); }
        let t2 = 0.5 - x2 * x2 - y2 * y2;
        if (t2 > 0) { t2 *= t2; n += t2 * t2 * gradiente(p[ii + 1 + p[jj + 1]], x2, y2); }
        return 70 * n;
    }
    /** Soma de oitavas (fractal). Resultado perto de -1..1. */
    fbm(x: number, y: number, oitavas: number, persistencia = 0.5): number {
        let a = 1, f = 1, s = 0, n = 0;
        for (let o = 0; o < oitavas; o++) {
            s += a * this.n2(x * f, y * f);
            n += a;
            a *= persistencia;
            f *= 2;
        }
        return s / n;
    }
    /** Ruído de cristas, bom para cordilheiras. Resultado de 0 a 1. */
    cristas(x: number, y: number, oitavas: number): number {
        let a = 1, f = 1, s = 0, n = 0;
        for (let o = 0; o < oitavas; o++) {
            const v = 1 - Math.abs(this.n2(x * f, y * f));
            s += a * v * v;
            n += a;
            a *= 0.5;
            f *= 2;
        }
        return s / n;
    }
}

/** Fila de prioridade (menor chave primeiro). Usada para encher depressões e achar o caminho da água. */
class Heap {
    k: Float64Array;
    v: Int32Array;
    n = 0;
    constructor(cap: number) {
        this.k = new Float64Array(cap);
        this.v = new Int32Array(cap);
    }
    push(chave: number, valor: number) {
        if (this.n >= this.k.length) {
            const k = new Float64Array(this.k.length * 2), v = new Int32Array(this.k.length * 2);
            k.set(this.k); v.set(this.v);
            this.k = k; this.v = v;
        }
        let i = this.n++;
        const K = this.k, V = this.v;
        while (i > 0) {
            const p = (i - 1) >> 1;
            if (K[p] < chave || (K[p] === chave && V[p] < valor)) break;
            K[i] = K[p]; V[i] = V[p];
            i = p;
        }
        K[i] = chave; V[i] = valor;
    }
    pop(): number {
        const K = this.k, V = this.v;
        const topo = V[0];
        const n = --this.n;
        const ck = K[n], cv = V[n];
        let i = 0;
        for (; ;) {
            let f = 2 * i + 1;
            if (f >= n) break;
            if (f + 1 < n && (K[f + 1] < K[f] || (K[f + 1] === K[f] && V[f + 1] < V[f]))) f++;
            if (ck < K[f] || (ck === K[f] && cv < V[f])) break;
            K[i] = K[f]; V[i] = V[f];
            i = f;
        }
        K[i] = ck; V[i] = cv;
        return topo;
    }
}

export function bytesParaBase64(b: Uint8Array): string {
    let s = "";
    const C = 0x8000;
    for (let i = 0; i < b.length; i += C) {
        s += String.fromCharCode.apply(null, b.subarray(i, i + C) as unknown as number[]);
    }
    return btoa(s);
}

export function base64ParaBytes(t: string): Uint8Array {
    const s = atob(t);
    const b = new Uint8Array(s.length);
    for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i);
    return b;
}

// #endregion

// #region 2. Dados (biomas, espécies, regras, condições iniciais, acontecimentos)

export interface Bioma {
    id: string;
    nome: string;
    /** Cor com a vegetação cheia. */
    cor: number[];
    /** Cor do chão sem vegetação. */
    solo: number[];
    /** Vegetação máxima que o bioma sustenta (0 a 1). */
    K: number;
    /** Velocidade de crescimento das plantas por dia. */
    cresc: number;
    /** Quanto custa andar por ele (1 = normal). 99 = os animais não entram. */
    custo: number;
    agua?: "salgada" | "doce";
    /** Cor no mapa de biomas. */
    cv: number[];
}

/** Números dos biomas. Os mundos salvos guardam esses números: só acrescente biomas no fim da lista. */
export const B = {
    OCEANO: 0, LAGO: 1, RIO: 2, PRAIA: 3, DESERTO: 4, SAVANA: 5, TROPICAL: 6, CAMPO: 7,
    TEMPERADA: 8, TAIGA: 9, TUNDRA: 10, GELO: 11, MONTANHA: 12, PANTANO: 13,
} as const;

export const BIOMAS: Bioma[] = [
    { id: "oceano", nome: "Oceano", cor: [30, 82, 150], solo: [30, 82, 150], K: 0, cresc: 0, custo: 99, agua: "salgada", cv: [26, 72, 140] },
    { id: "lago", nome: "Lago", cor: [56, 124, 192], solo: [56, 124, 192], K: 0, cresc: 0, custo: 99, agua: "doce", cv: [70, 150, 215] },
    { id: "rio", nome: "Rio", cor: [66, 142, 214], solo: [176, 156, 118], K: 0, cresc: 0, custo: 3, agua: "doce", cv: [95, 175, 240] },
    { id: "praia", nome: "Praia", cor: [190, 192, 120], solo: [224, 208, 152], K: 0.12, cresc: 0.03, custo: 1.2, cv: [236, 222, 164] },
    { id: "deserto", nome: "Deserto", cor: [176, 168, 92], solo: [216, 186, 126], K: 0.1, cresc: 0.02, custo: 1.3, cv: [232, 196, 112] },
    { id: "savana", nome: "Savana", cor: [148, 158, 62], solo: [190, 160, 102], K: 0.45, cresc: 0.06, custo: 1, cv: [206, 186, 84] },
    { id: "floresta-tropical", nome: "Floresta tropical", cor: [26, 108, 42], solo: [118, 98, 60], K: 1, cresc: 0.09, custo: 1.6, cv: [22, 128, 58] },
    { id: "campo", nome: "Campo", cor: [104, 158, 62], solo: [160, 140, 92], K: 0.6, cresc: 0.08, custo: 1, cv: [138, 196, 84] },
    { id: "floresta-temperada", nome: "Floresta temperada", cor: [46, 118, 54], solo: [120, 104, 72], K: 0.9, cresc: 0.07, custo: 1.4, cv: [60, 156, 78] },
    { id: "taiga", nome: "Taiga", cor: [42, 94, 72], solo: [110, 102, 82], K: 0.7, cresc: 0.05, custo: 1.4, cv: [58, 116, 96] },
    { id: "tundra", nome: "Tundra", cor: [128, 148, 110], solo: [152, 146, 130], K: 0.25, cresc: 0.03, custo: 1.2, cv: [166, 176, 156] },
    { id: "gelo", nome: "Gelo", cor: [232, 238, 244], solo: [232, 238, 244], K: 0, cresc: 0, custo: 2, cv: [244, 248, 252] },
    { id: "montanha", nome: "Montanha", cor: [112, 122, 92], solo: [128, 120, 112], K: 0.15, cresc: 0.03, custo: 2.2, cv: [136, 124, 118] },
    { id: "pantano", nome: "Pântano", cor: [62, 112, 72], solo: [92, 92, 62], K: 0.85, cresc: 0.08, custo: 2, cv: [78, 126, 108] },
];

export type Dieta = "herbivoro" | "carnivoro" | "onivoro";
export type Modo = "individual" | "agregado";

export interface Especie {
    id: string;
    nome: string;
    plural: string;
    cor: string;
    dieta: Dieta;
    /** Ids das espécies que ela caça. */
    presas: string[];
    /** Peso em kg: decide quanto alimento uma presa rende e quão difícil é caçá-la. */
    massa: number;
    /** Tiles andados por passo. */
    vel: number;
    /** Distância (em tiles) em que enxerga comida, água, presas e predadores. */
    visao: number;
    /** Energia gasta por dia (a energia vai de 0 a 1). */
    metabolismo: number;
    /** Energia ganha por unidade de vegetação comida. */
    ganhoVeg: number;
    /** Dias de vida em média. */
    vidaMedia: number;
    /** Idade (dias) em que começa a se reproduzir. */
    maturidade: number;
    /** Dias entre uma ninhada e outra. */
    intervaloRepro: number;
    /** Filhotes por ninhada, em média. */
    ninhada: number;
    /** Temperatura em que vive melhor (°C). */
    tempIdeal: number;
    /** Quanto a temperatura pode fugir da ideal antes de fazer mal (°C). */
    tolerancia: number;
    /** Aumento da sede por dia (0 = não precisa beber). Plantas e presas também matam um pouco a sede. */
    sede: number;
    /** Máximo de indivíduos por tile antes da superlotação aumentar as mortes. */
    densidadeMax: number;
    /** Biomas onde se alimenta melhor. */
    habitat: number[];
    /** Descansa de dia em vez de à noite. */
    noturno: boolean;
    /** Como os novos membros são simulados: um por um, ou como população agregada. */
    modo: Modo;
    /** Multiplica a chance de uma caçada dar certo. */
    ataque: number;
    /** Divide a chance de ser caçado. */
    defesa: number;
    /** Inteligência. Com 100 ou mais (e mãos), a espécie começa a fundar povos. */
    cerebro: number;
    /** Partes do corpo (ids de PARTES). Os efeitos delas já estão nos números acima. */
    partes: string[];
    /** Id da espécie de onde veio ("" = não descende de nenhuma). */
    origem: string;
    /** Passo em que surgiu. */
    surgiu: number;
    /** Quantas espécies houve antes dela na linhagem (0 = original). */
    geracao: number;
    /** Começo do nome, que as espécies filhas herdam. */
    raiz: string;
    /** Passo em que fundou o primeiro povo (-1 = ainda não). */
    sapiente: number;
}

/** O que fica na árvore da vida de uma espécie extinta que já saiu do catálogo. */
export type Fossil = Pick<Especie, "id" | "nome" | "plural" | "cor" | "dieta" | "massa" | "cerebro" | "partes" | "origem" | "surgiu" | "geracao" | "sapiente"> & { extinta: number; pico: number };

type DadosEspecie = Omit<Especie, "ataque" | "defesa" | "origem" | "surgiu" | "geracao" | "sapiente">;

export const ESPECIES_PADRAO: Especie[] = ([
    {
        id: "coelho", nome: "Coelho", plural: "Coelhos", cor: "#e3c79c", dieta: "herbivoro", presas: [], massa: 2,
        vel: 1.1, visao: 4, metabolismo: 0.3, ganhoVeg: 6, vidaMedia: 900, maturidade: 100, intervaloRepro: 45,
        ninhada: 4, tempIdeal: 13, tolerancia: 13, sede: 0.25, densidadeMax: 0.5,
        habitat: [B.CAMPO, B.TUNDRA, B.DESERTO, B.PRAIA, B.SAVANA], noturno: false, modo: "agregado",
        cerebro: 9, partes: ["orelhas"], raiz: "coel",
    },
    {
        id: "cervo", nome: "Cervo", plural: "Cervos", cor: "#c27a3e", dieta: "herbivoro", presas: [], massa: 70,
        vel: 1.6, visao: 8, metabolismo: 0.1, ganhoVeg: 1, vidaMedia: 4000, maturidade: 480, intervaloRepro: 330,
        ninhada: 1.7, tempIdeal: 9, tolerancia: 14, sede: 0.15, densidadeMax: 0.05,
        habitat: [B.TEMPERADA, B.TAIGA, B.TROPICAL, B.PANTANO], noturno: false, modo: "individual",
        cerebro: 14, partes: ["chifres", "pernas"], raiz: "cerv",
    },
    {
        id: "bisao", nome: "Bisão", plural: "Bisões", cor: "#7a5236", dieta: "herbivoro", presas: [], massa: 600,
        vel: 1.3, visao: 7, metabolismo: 0.06, ganhoVeg: 0.6, vidaMedia: 5400, maturidade: 760, intervaloRepro: 400,
        ninhada: 1, tempIdeal: 10, tolerancia: 16, sede: 0.2, densidadeMax: 0.02,
        habitat: [B.CAMPO, B.SAVANA, B.TUNDRA], noturno: false, modo: "individual",
        cerebro: 12, partes: ["chifres", "pelo", "grupo"], raiz: "bis",
    },
    {
        id: "lobo", nome: "Lobo", plural: "Lobos", cor: "#9aa3b5", dieta: "carnivoro", presas: ["cervo", "coelho", "bisao"],
        massa: 40, vel: 2, visao: 10, metabolismo: 0.08, ganhoVeg: 0, vidaMedia: 3600, maturidade: 600,
        intervaloRepro: 360, ninhada: 3, tempIdeal: 6, tolerancia: 16, sede: 0.3, densidadeMax: 0.004,
        habitat: [B.TAIGA, B.TEMPERADA, B.TUNDRA, B.CAMPO], noturno: false, modo: "individual",
        cerebro: 28, partes: ["dentes", "mandibula", "grupo"], raiz: "lob",
    },
    {
        id: "raposa", nome: "Raposa", plural: "Raposas", cor: "#e8742f", dieta: "onivoro", presas: ["coelho"], massa: 6,
        vel: 1.6, visao: 7, metabolismo: 0.28, ganhoVeg: 1.6, vidaMedia: 1500, maturidade: 300, intervaloRepro: 360,
        ninhada: 4, tempIdeal: 12, tolerancia: 15, sede: 0.25, densidadeMax: 0.05,
        habitat: [B.TEMPERADA, B.CAMPO, B.TAIGA], noturno: true, modo: "agregado",
        cerebro: 24, partes: ["dentes", "noturno"], raiz: "rap",
    },
    {
        id: "primordio", nome: "Primórdio", plural: "Primórdios", cor: "#7dd3a8", dieta: "herbivoro", presas: [], massa: 0.4,
        vel: 0.7, visao: 2.5, metabolismo: 0.35, ganhoVeg: 10, vidaMedia: 500, maturidade: 60, intervaloRepro: 35,
        ninhada: 4, tempIdeal: 14, tolerancia: 16, sede: 0.2, densidadeMax: 0.7,
        habitat: [B.CAMPO, B.PANTANO, B.TEMPERADA, B.TROPICAL, B.SAVANA], noturno: false, modo: "agregado",
        cerebro: 4, partes: [], raiz: "prim",
    },
] as DadosEspecie[]).map((s) => ({ ...s, ataque: 1, defesa: 1, origem: "", surgiu: 0, geracao: 0, sapiente: -1 }));

/** Limites de cada número de uma espécie, usados pelo editor e para validar mundos importados. */
export const LIMITES_ESPECIE: Record<string, [number, number]> = {
    massa: [0.1, 5000], vel: [0.2, 5], visao: [1, 30], metabolismo: [0.01, 1], ganhoVeg: [0, 20],
    vidaMedia: [30, 20000], maturidade: [5, 5000], intervaloRepro: [5, 2000], ninhada: [0.2, 12],
    tempIdeal: [-30, 45], tolerancia: [2, 40], sede: [0, 2], densidadeMax: [0.001, 5], ataque: [0.2, 5],
    defesa: [0.2, 5], cerebro: [0, 150],
};

export interface Regras {
    /** °C somados ao mundo todo (mudança climática). */
    tempGlobal: number;
    /** Multiplicador da chuva no mundo todo. */
    chuvaGlobal: number;
    crescimentoPlantas: number;
    reproducao: number;
    mortalidade: number;
    /** Tamanho das mutações dos genes (0 = filhos iguais aos pais). */
    mutacao: number;
    migracao: number;
    eventosAleatorios: boolean;
    frequenciaEventos: number;
    incendios: boolean;
    doencas: boolean;
    /** Máximo de indivíduos simulados um por um, por espécie. O excesso vira população agregada. */
    limiteIndividuos: number;
    /** Multiplica a velocidade da história humana: crescimento das cidades e pesquisa. */
    ritmoHistoria: number;
    /** Multiplica a vontade dos povos de começar guerras. */
    agressividade: number;
    /** Multiplica a chance de revoluções, golpes e cidades que se separam. */
    revoltas: number;
    /** Velocidade da evolução: espécies novas, partes do corpo e inteligência (0 = as espécies não mudam). */
    evolucao: number;
    /** Quantas espécies vivas o mundo aguenta antes de parar de criar novas. */
    limiteEspecies: number;
}

export const REGRAS_PADRAO: Regras = {
    tempGlobal: 0, chuvaGlobal: 1, crescimentoPlantas: 1, reproducao: 1, mortalidade: 1, mutacao: 1,
    migracao: 1, eventosAleatorios: true, frequenciaEventos: 1, incendios: true, doencas: true, limiteIndividuos: 800,
    ritmoHistoria: 1, agressividade: 1, revoltas: 1, evolucao: 1, limiteEspecies: 24,
};

export const LIMITES_REGRAS: Record<string, [number, number]> = {
    tempGlobal: [-20, 20], chuvaGlobal: [0, 3], crescimentoPlantas: [0, 3], reproducao: [0, 3], mortalidade: [0, 3],
    mutacao: [0, 5], migracao: [0, 5], frequenciaEventos: [0, 5], limiteIndividuos: [0, 3000],
    ritmoHistoria: [0.25, 4], agressividade: [0, 3], revoltas: [0, 3], evolucao: [0, 10], limiteEspecies: [2, 60],
};

export type TipoInicio = "sem-vida" | "vegetacao" | "primordial" | "ecossistema" | "personalizado";

export const CONDICOES: Record<TipoInicio, { nome: string; descricao: string; vegetacao: boolean }> = {
    "sem-vida": { nome: "Mundo sem vida", descricao: "Só geografia e clima. Você planta e solta os organismos depois.", vegetacao: false },
    vegetacao: { nome: "Só vegetação", descricao: "Plantas espalhadas pelos biomas, sem animais.", vegetacao: true },
    primordial: { nome: "Vida primitiva", descricao: "Um só bicho simples. Todas as outras espécies evoluem a partir dele.", vegetacao: true },
    ecossistema: { nome: "Ecossistema", descricao: "Plantas, herbívoros e predadores. A diversidade escolhe quantas espécies.", vegetacao: true },
    personalizado: { nome: "Personalizado", descricao: "Você escolhe as espécies, a quantidade e como cada uma é simulada.", vegetacao: true },
};

/** Espécies de cada nível de diversidade da condição "Ecossistema" (quantidade para um mundo de 256x256). */
export const DIVERSIDADE: Record<string, { id: string; quantidade: number }[]> = {
    baixa: [{ id: "coelho", quantidade: 3000 }, { id: "raposa", quantidade: 120 }],
    media: [{ id: "coelho", quantidade: 3000 }, { id: "cervo", quantidade: 240 }, { id: "lobo", quantidade: 12 }],
    alta: [
        { id: "coelho", quantidade: 3000 }, { id: "cervo", quantidade: 240 }, { id: "bisao", quantidade: 60 },
        { id: "lobo", quantidade: 12 }, { id: "raposa", quantidade: 120 },
    ],
};

export interface TipoEvento {
    id: string;
    nome: string;
    descricao: string;
    raio: number;
    /** Duração em dias [mínimo, máximo]. 0 = acontece de uma vez. */
    duracao: [number, number];
    /** °C somados na área. */
    temp?: number;
    /** Multiplicador da chuva na área. */
    chuva?: number;
    precisaEspecie?: boolean;
}

export const EVENTOS: TipoEvento[] = [
    { id: "seca", nome: "Seca", descricao: "Quase não chove na região por meses.", raio: 45, duracao: [60, 150], temp: 2, chuva: 0.08 },
    { id: "calor", nome: "Onda de calor", descricao: "A temperatura sobe muito por alguns dias.", raio: 55, duracao: [8, 25], temp: 10, chuva: 0.6 },
    { id: "frio", nome: "Onda de frio", descricao: "A temperatura cai muito por alguns dias.", raio: 55, duracao: [8, 25], temp: -13 },
    { id: "chuva", nome: "Chuvas fortes", descricao: "Chove muito por alguns dias.", raio: 40, duracao: [5, 15], temp: -1, chuva: 4 },
    { id: "incendio", nome: "Incêndio", descricao: "Começa um fogo que se espalha pela vegetação seca.", raio: 3, duracao: [0, 0] },
    { id: "epidemia", nome: "Epidemia", descricao: "Uma doença contagiosa começa numa espécie.", raio: 20, duracao: [0, 0], precisaEspecie: true },
    { id: "meteoro", nome: "Meteoro", descricao: "Abre uma cratera, mata tudo por perto, começa incêndios e esfria o mundo por um tempo.", raio: 9, duracao: [0, 0] },
];

export const ESTADOS = ["vagando", "comendo", "bebendo", "fugindo", "caçando", "descansando", "procurando comida", "procurando água", "procurando parceiro"];
export const EST = { VAGANDO: 0, COMENDO: 1, BEBENDO: 2, FUGINDO: 3, CACANDO: 4, DESCANSANDO: 5, BUSCA_COMIDA: 6, BUSCA_AGUA: 7, BUSCA_PAR: 8 } as const;

export const CAUSAS = ["velhice", "fome", "sede", "frio", "calor", "predação", "doença", "fogo", "afogamento", "remoção", "meteoro", "superlotação", "caça humana"];
export const CAUSA = { VELHICE: 0, FOME: 1, SEDE: 2, FRIO: 3, CALOR: 4, PREDACAO: 5, DOENCA: 6, FOGO: 7, AFOGAMENTO: 8, REMOCAO: 9, METEORO: 10, LOTACAO: 11, CACA: 12 } as const;

// ----- Civilizações -----

export interface Tecnologia {
    id: string;
    nome: string;
    /** Índice em ERAS. */
    era: number;
    /** Pontos de pesquisa. Sai mais barato quando um povo vizinho ou parceiro de comércio já conhece. */
    custo: number;
    requer: string[];
    efeito: string;
}

export const ERAS = ["Idade da Pedra", "Idade do Bronze", "Idade do Ferro", "Era Clássica", "Era das Descobertas"];

/** Árvore de tecnologias. Para criar uma nova, acrescente aqui e use temTec() no sistema que ela muda. */
export const TECNOLOGIAS: Tecnologia[] = [
    { id: "coleta", nome: "Caça e coleta", era: 0, custo: 0, requer: [], efeito: "Vivem do que a natureza dá: plantas, frutos, caça e pesca." },
    { id: "agricultura", nome: "Agricultura", era: 0, custo: 120, requer: ["coleta"], efeito: "Fazendas: o campo vira plantação, que rende muito mais comida que a coleta. A colheita depende do clima." },
    { id: "pastoreio", nome: "Pastoreio", era: 0, custo: 120, requer: ["coleta"], efeito: "Rebanhos nos campos e savanas: mais comida da terra que não é plantação." },
    { id: "mineracao", nome: "Mineração", era: 0, custo: 180, requer: ["coleta"], efeito: "Minas nos morros e montanhas: pedra e, onde houver minério, metal." },
    { id: "ceramica", nome: "Cerâmica", era: 0, custo: 220, requer: ["agricultura"], efeito: "Potes para guardar comida: estraga menos. Permite celeiros." },
    { id: "roda", nome: "Roda", era: 1, custo: 500, requer: ["agricultura"], efeito: "Carroças: rotas de comércio mais longas e exércitos mais rápidos." },
    { id: "bronze", nome: "Bronze", era: 1, custo: 560, requer: ["mineracao"], efeito: "Ferramentas e armas de metal: soldados 40% mais fortes e um pouco mais de produção. Permite quartéis." },
    { id: "escrita", nome: "Escrita", era: 1, custo: 700, requer: ["ceramica"], efeito: "Registros e leis: pesquisa mais rápida, monarquias, impérios e bibliotecas." },
    { id: "navegacao", nome: "Navegação", era: 1, custo: 900, requer: ["roda"], efeito: "Barcos: portos, comércio pelo mar, exércitos e colonos atravessando a água." },
    { id: "moeda", nome: "Moeda", era: 2, custo: 1400, requer: ["escrita", "bronze"], efeito: "Dinheiro: o comércio rende mais. Permite mercados." },
    { id: "ferro", nome: "Ferro", era: 2, custo: 1600, requer: ["bronze"], efeito: "Armas e arados de ferro: soldados mais fortes e fazendas mais produtivas." },
    { id: "arquitetura", nome: "Arquitetura", era: 2, custo: 1700, requer: ["escrita", "mineracao"], efeito: "Muralhas, grandes templos e monumentos." },
    { id: "matematica", nome: "Matemática", era: 2, custo: 1800, requer: ["escrita"], efeito: "Pesquisa mais rápida e a base da engenharia." },
    { id: "filosofia", nome: "Filosofia", era: 3, custo: 2600, requer: ["escrita", "moeda"], efeito: "Novas ideias: repúblicas, pesquisa mais rápida e mais divisões religiosas." },
    { id: "medicina", nome: "Medicina", era: 3, custo: 3200, requer: ["filosofia"], efeito: "Menos mortes por doença e pestes mais fracas. Permite hospitais." },
    { id: "engenharia", nome: "Engenharia", era: 3, custo: 3600, requer: ["matematica", "arquitetura"], efeito: "Aquedutos (cidades maiores), irrigação e armas de cerco." },
    { id: "imprensa", nome: "Imprensa", era: 4, custo: 6000, requer: ["filosofia", "engenharia"], efeito: "Livros: pesquisa e cultura bem mais rápidas, e mais revoluções. Permite universidades." },
    { id: "polvora", nome: "Pólvora", era: 4, custo: 7000, requer: ["engenharia", "ferro"], efeito: "Armas de fogo: exércitos muito mais fortes e muralhas bem menos úteis." },
];

export interface TipoEdificio {
    id: string;
    nome: string;
    /** Tecnologia necessária (null = nenhuma). */
    requer: string | null;
    max: number;
    /** Custo do primeiro nível. Cada nível seguinte custa 60% a mais. */
    custo: { madeira: number; pedra: number; metal: number };
    /** População mínima para cada nível. */
    popMin: number;
    efeito: string;
}

export const EDIFICIOS: TipoEdificio[] = [
    { id: "casas", nome: "Casas", requer: null, max: 40, custo: { madeira: 25, pedra: 0, metal: 0 }, popMin: 0, efeito: "Cada nível dá moradia para mais 250 pessoas." },
    { id: "celeiro", nome: "Celeiro", requer: "ceramica", max: 3, custo: { madeira: 60, pedra: 20, metal: 0 }, popMin: 400, efeito: "Guarda mais comida, e ela estraga menos." },
    { id: "templo", nome: "Templo", requer: null, max: 3, custo: { madeira: 50, pedra: 40, metal: 0 }, popMin: 500, efeito: "Mais fé, felicidade e cultura. Do 2º nível em diante pede Arquitetura." },
    { id: "quartel", nome: "Quartel", requer: "bronze", max: 2, custo: { madeira: 60, pedra: 40, metal: 15 }, popMin: 800, efeito: "Guarnição maior e soldados 20% mais fortes por nível." },
    { id: "biblioteca", nome: "Biblioteca", requer: "escrita", max: 3, custo: { madeira: 60, pedra: 50, metal: 0 }, popMin: 800, efeito: "Mais sábios e pesquisa." },
    { id: "mercado", nome: "Mercado", requer: "moeda", max: 3, custo: { madeira: 60, pedra: 40, metal: 5 }, popMin: 900, efeito: "Mais comércio, lucro e bens para a população." },
    { id: "porto", nome: "Porto", requer: "navegacao", max: 2, custo: { madeira: 90, pedra: 30, metal: 5 }, popMin: 500, efeito: "Mais pesca e comércio pelo mar. Só em cidades na beira da água." },
    { id: "muralha", nome: "Muralha", requer: "arquitetura", max: 3, custo: { madeira: 20, pedra: 140, metal: 0 }, popMin: 800, efeito: "A cidade resiste muito mais aos cercos." },
    { id: "monumento", nome: "Monumento", requer: "arquitetura", max: 2, custo: { madeira: 40, pedra: 260, metal: 10 }, popMin: 2500, efeito: "Muita cultura: o território cresce e o povo ganha prestígio." },
    { id: "aqueduto", nome: "Aqueduto", requer: "engenharia", max: 2, custo: { madeira: 30, pedra: 220, metal: 10 }, popMin: 3000, efeito: "Cada nível dá 25% mais moradia e diminui as pestes." },
    { id: "hospital", nome: "Hospital", requer: "medicina", max: 2, custo: { madeira: 60, pedra: 80, metal: 10 }, popMin: 2000, efeito: "Menos mortes por doença." },
    { id: "universidade", nome: "Universidade", requer: "imprensa", max: 2, custo: { madeira: 80, pedra: 160, metal: 20 }, popMin: 4000, efeito: "Muito mais pesquisa e cultura." },
];

export type Governo = "tribo" | "chefia" | "monarquia" | "imperio" | "republica" | "teocracia";

export const GOVERNOS: Record<Governo, { nome: string; requer: string | null; descricao: string; imposto: number; pesquisa: number; estabilidade: number; guerra: number }> = {
    tribo: { nome: "Tribo", requer: null, descricao: "Os mais velhos decidem em conselho. Funciona bem com pouca gente.", imposto: 0.4, pesquisa: 0.9, estabilidade: 0.05, guerra: 0.9 },
    chefia: { nome: "Chefia", requer: null, descricao: "Um chefe forte manda em várias aldeias.", imposto: 0.7, pesquisa: 1, estabilidade: 0.03, guerra: 1.2 },
    monarquia: { nome: "Monarquia", requer: "escrita", descricao: "Um rei ou uma rainha governa, e o trono passa de pais para filhos.", imposto: 1, pesquisa: 1.05, estabilidade: 0.04, guerra: 1.1 },
    imperio: { nome: "Império", requer: "escrita", descricao: "Um imperador governa muitas cidades, inclusive de povos conquistados.", imposto: 1.3, pesquisa: 1, estabilidade: 0, guerra: 1.4 },
    republica: { nome: "República", requer: "filosofia", descricao: "Os cidadãos elegem quem governa por alguns anos.", imposto: 0.9, pesquisa: 1.25, estabilidade: 0.02, guerra: 0.7 },
    teocracia: { nome: "Teocracia", requer: null, descricao: "Os sacerdotes governam em nome da religião oficial.", imposto: 0.9, pesquisa: 0.85, estabilidade: 0.06, guerra: 1 },
};

export const PAPEIS: Record<string, string> = {
    lider: "Líder", general: "General", sacerdote: "Sacerdote", mercador: "Mercador", explorador: "Explorador",
    sabio: "Sábio", artista: "Artista", comum: "Habitante",
};

/** A que cada religião é dedicada. */
export const CULTOS: Record<string, string> = {
    natureza: "a natureza", sol: "o sol", mar: "o mar", ancestrais: "os ancestrais", guerra: "a guerra", colheita: "a colheita",
    lua: "a lua", ceu: "o céu",
};

// #endregion

// #region 3. Mundo (estado completo e calendário)

export const FORMATO = "simulador-de-mundos";
export const VERSAO_FORMATO = 3;
/** Lado de um chunk, em tiles. O ambiente e as populações agregadas são processados chunk por chunk. */
export const CHUNK = 32;
export const PASSOS_DIA = 4;
export const DIAS_MES = 30;
export const MESES_ANO = 12;
export const DIAS_ANO = DIAS_MES * MESES_ANO;
export const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
export const TAM_MIN = 64;
export const TAM_MAX = 512;

export interface ConfigMundo {
    nome: string;
    descricao: string;
    semente: string;
    largura: number;
    altura: number;
    /** Fração do mapa coberta por oceano. */
    agua: number;
    continentes: "um" | "varios" | "arquipelago";
    /** 0 a 1. */
    montanhas: number;
    /** Temperatura média do mundo (°C). */
    temperatura: number;
    /** 0 = mesma temperatura em todo lugar; 1 = polos gelados e equador quente. */
    variacaoClima: number;
    /** Multiplicador da chuva. */
    umidade: number;
    /** Quanto da vegetação máxima já começa plantada (0 a 1). */
    vegetacao: number;
    inicio: { tipo: TipoInicio; diversidade?: string; especies: { id: string; quantidade: number; modo: Modo }[] };
    /** Quantos povos começam no mundo (cada um é uma tribo de caçadores e coletores). */
    povos: number;
}

export function configPadrao(): ConfigMundo {
    return {
        nome: "Novo mundo", descricao: "", semente: "mundo", largura: 192, altura: 192, agua: 0.5, continentes: "um",
        montanhas: 0.5, temperatura: 14, variacaoClima: 0.8, umidade: 1, vegetacao: 0.7,
        inicio: { tipo: "ecossistema", diversidade: "media", especies: [] }, povos: 4,
    };
}

export interface Genes {
    /** Multiplica a velocidade. */
    vel: number;
    /** Multiplica o tamanho: guarda mais energia e aguenta mais frio, mas gasta mais. */
    tam: number;
    /** Multiplica a visão. */
    visao: number;
    /** Multiplica a fertilidade: mais filhotes, mas cada ninhada cansa mais. */
    fert: number;
    /** °C somados à temperatura ideal da espécie. */
    temp: number;
}

export interface Agente {
    id: number;
    /** Índice da espécie em m.especies. */
    e: number;
    x: number;
    y: number;
    /** Direção para onde anda (radianos). */
    dir: number;
    /** Idade em dias. */
    idade: number;
    energia: number;
    saude: number;
    sede: number;
    /** Dias de doença que faltam (0 = saudável). */
    doenca: number;
    /** Dias de imunidade que faltam depois de sarar. */
    imune: number;
    /** Dias até poder ter filhotes de novo. */
    cria: number;
    estado: number;
    /** Id do alvo (presa ou predador) ou -1. */
    alvo: number;
    /** Passos perseguindo a presa atual. */
    persegue: number;
    /** Passos até voltar a perseguir presas (depois de desistir de uma perseguição). */
    cansa: number;
    /** Carne guardada da última caça (em unidades de energia). Estraga aos poucos. */
    reserva: number;
    /** 0 = fêmea, 1 = macho. */
    sexo: number;
    geracao: number;
    filhos: number;
    /** Passo em que nasceu. */
    nasc: number;
    g: Genes;
    /** Última causa de dano, que vira a causa da morte. */
    causa: number;
}

/** População agregada de uma espécie dentro de um chunk: só a quantidade e as médias dos genes. */
export interface Pool {
    n: number;
    g: Genes;
    /** Fração doente (0 a 1). */
    inf: number;
}

export interface EventoAtivo {
    id: number;
    tipo: string;
    x: number;
    y: number;
    raio: number;
    /** Dia em que começou e dia em que acaba. */
    inicio: number;
    fim: number;
}

export interface Registro {
    /** Número de ordem (só cresce). */
    n: number;
    p: number;
    tipo: string;
    txt: string;
    x?: number;
    y?: number;
    /** Povo envolvido (para filtrar o histórico de uma civilização). */
    povo?: number;
}

export interface Amostra {
    p: number;
    /** População total por espécie (indivíduos + agregados). */
    pop: number[];
    /** Só os indivíduos. */
    ind: number[];
    nasc: number[];
    mort: number[];
    /** Médias da terra firme. */
    veg: number;
    temp: number;
    umid: number;
    chuva: number;
    fogo: number;
    /** Pessoas no mundo inteiro, nascimentos e mortes de pessoas (no dia ou no mês). */
    hum?: number;
    hnasc?: number;
    hmort?: number;
    /** População de cada povo vivo: [id, pessoas]. */
    povos?: [number, number][];
}

/** Valores de um povo, de 0 a 1. Decidem o que ele pesquisa, constrói, se faz guerra, se reza, se comercia. */
export interface Cultura {
    guerra: number;
    comercio: number;
    fe: number;
    saber: number;
    /** Apego às tradições: aguenta mais as crises, mas aceita mudanças mais devagar. */
    tradicao: number;
}

export interface Lingua {
    id: number;
    nome: string;
    /** Raiz usada no nome do povo e da língua. */
    raiz: string;
    cons: string[];
    vog: string[];
    /** Formas de sílaba (C = consoante, V = vogal). */
    padroes: string[];
    fimCidade: string[];
    fimPessoa: string[];
    /** Sufixos de nome: [povo (plural), adjetivo feminino, nome da língua]. */
    sufixo: [string, string, string];
    /** Língua de onde veio (-1 = nenhuma). */
    origem: number;
    criada: number;
    cor: number[];
    /** Passo em que deixou de ser falada (-1 = ainda falada). */
    extinta: number;
}

export interface Religiao {
    id: number;
    nome: string;
    culto: string;
    /** 0 a 1: quanto rejeita a guerra. */
    pacifismo: number;
    /** 0 a 1: quanto se espalha. */
    proselitismo: number;
    /** Povo onde nasceu. */
    fundador: number;
    profeta: string;
    criada: number;
    /** Religião de onde se separou (-1 = nenhuma). */
    origem: number;
    cor: number[];
    extinta: number;
}

export interface Povo {
    id: number;
    nome: string;
    /** Adjetivo no feminino (para "língua karuana", "cidade karuana"). */
    adj: string;
    cor: number[];
    lingua: number;
    /** Religião oficial (-1 = nenhuma). */
    religiao: number;
    cultura: Cultura;
    governo: Governo;
    tec: string[];
    pesquisa: number;
    pesquisando: string;
    tesouro: number;
    /** 0 a 1. Baixa demais por muito tempo leva a revoluções e cidades que se separam. */
    estabilidade: number;
    /** Cansaço da guerra, de 0 a 1. */
    cansaco: number;
    /** Id da pessoa que governa (-1 = ninguém). */
    lider: number;
    capital: number;
    /** Opinião sobre cada povo conhecido, de -100 a 100 (chave = id do outro povo). */
    relacoes: Record<string, number>;
    guerras: number[];
    aliados: number[];
    /** Até que passo não pode declarar guerra a cada povo (depois de um tratado de paz). */
    tregua: Record<string, number>;
    fundado: number;
    /** Passo em que deixou de existir (-1 = vivo). */
    caiu: number;
    causaQueda: string;
    /** Povo de onde se separou (-1 = nenhum). */
    origem: number;
    picoPop: number;
    picoCidades: number;
    /** Sobrenome da família que governa (monarquias e impérios). */
    dinastia: string;
    /** Passo da próxima eleição (repúblicas). */
    eleicao: number;
    /** Meses seguidos com estabilidade muito baixa. */
    crise: number;
    conquistas: number;
    derrotas: number;
    /** Crônica do povo: os acontecimentos mais importantes (os mais antigos saem quando passa de 60). */
    marcos: { p: number; tipo: string; txt: string }[];
    /** Id da espécie que fundou o povo ("" = humanos), o nome dela e quanto o corpo ajuda nas batalhas. */
    especie: string;
    especieNome: string;
    forca: number;
}

export interface Cidade {
    id: number;
    nome: string;
    povo: number;
    x: number;
    y: number;
    fundada: number;
    pop: number;
    comida: number;
    madeira: number;
    pedra: number;
    metal: number;
    bens: number;
    /** Nível de cada edifício. */
    edificios: Record<string, number>;
    /** Edifício em construção ("" = nenhum) e quanto já foi feito (0 a 1). */
    obra: string;
    progresso: number;
    felicidade: number;
    /** Fração doente (0 a 1) e dias de imunidade depois de uma peste. */
    doenca: number;
    imune: number;
    /** Fração de seguidores de cada religião (chave = id). O resto não segue nenhuma. */
    crencas: Record<string, number>;
    religiao: number;
    lingua: number;
    /** Pontos de cultura acumulados: aumentam o território. */
    cultura: number;
    /** Alcance do território, em tiles. */
    raio: number;
    /** Guarnição (faz parte da população). */
    soldados: number;
    /** Falta de comida recente (0 = nenhuma, 1 = nada para comer). */
    fome: number;
    /** Povo que fundou a cidade. */
    origem: number;
    /** 0 a 1. Cidades conquistadas começam pouco leais. */
    lealdade: number;
    /** Produção do último dia, trabalhadores por setor e preços locais (para a tela e o comércio). */
    prod: Record<string, number>;
    trab: Record<string, number>;
    precos: Record<string, number>;
    /** Id do exército que cerca a cidade (0 = nenhum). */
    cercada: number;
}

export interface Tracos {
    ambicao: number;
    coragem: number;
    bondade: number;
    fe: number;
    curiosidade: number;
    ganancia: number;
}

/** Quanto cada necessidade está satisfeita (0 = nada, 1 = totalmente). */
export interface Necessidades {
    seguranca: number;
    riqueza: number;
    prestigio: number;
    proposito: number;
}

export interface Pessoa {
    id: number;
    nome: string;
    familia: string;
    povo: number;
    cidade: number;
    /** Passo em que nasceu. */
    nasc: number;
    sexo: number;
    papel: string;
    tracos: Tracos;
    nec: Necessidades;
    /** Fama, de 0 em diante. */
    prestigio: number;
    vivo: boolean;
    morte: number;
    causa: string;
    feitos: { p: number; txt: string }[];
    doUsuario: boolean;
}

export interface Exercito {
    id: number;
    povo: number;
    x: number;
    y: number;
    soldados: number;
    moral: number;
    /** Cidade alvo e cidade de onde saiu. */
    alvo: number;
    origem: number;
    general: number;
    /** 0 = marchando, 1 = cercando, 2 = voltando. */
    estado: number;
    /** Passos parado sem conseguir avançar, ou dias de cerco. */
    dias: number;
}

export interface Rota {
    a: number;
    b: number;
    /** Mercadorias por dia que a rota aguenta. */
    volume: number;
    mar: boolean;
    /** Valor (em moedas) do que passou no mês corrente e no mês passado. */
    valor: number;
    mes: number;
}

export interface Contagem {
    nasc: number[];
    mort: number[];
    causas: number[][];
}

/** Informações recalculadas que não precisam ser salvas. */
export interface Runtime {
    /** Chunks cujo relevo ou bioma mudou (a tela redesenha). */
    sujoTerreno: Set<number>;
    /** A água doce mudou e a distância até ela precisa ser recalculada. */
    sujoAgua: boolean;
    /** Efeito dos acontecimentos em cada chunk, recalculado todo dia a partir de m.eventos. */
    evTemp: Float32Array;
    evChuva: Float32Array;
    /** Grade espacial dos agentes, refeita a cada passo. */
    GW: number;
    GH: number;
    gradeIni: Int32Array;
    gradeLista: Int32Array;
    /** Indivíduos por chunk e espécie ([e * nChunks + c]), refeito a cada passo. */
    indChunk: Int32Array;
    porId: Map<number, Agente>;
    /** Indivíduos vivos por espécie, contados a cada passo. */
    contInd: number[];
    /** Índices das presas e dos predadores de cada espécie. */
    presasIdx: number[][];
    predIdx: number[][];
    ruido?: Ruido;
    ruidoMin?: Ruido;
    /** Índices das civilizações, refeitos ao abrir o mundo. */
    povoPorId: Map<number, Povo>;
    cidPorId: Map<number, Cidade>;
    pesPorId: Map<number, Pessoa>;
    /** Tiles do território de cada cidade e quanto de cada chunk ela cobre (refeitos com o território). */
    tilesCid: Map<number, number[]>;
    chunksCid: Map<number, [number, number][]>;
    /** Tiles de fronteira entre cada par de povos ("a|b", com a < b). */
    fronteiras: Map<string, number>;
    /** O território ou o uso da terra mudou (a tela redesenha). */
    sujoTerr: boolean;
    /** Rotas de cada cidade (refeitas com as rotas). */
    rotasCid: Map<number, Rota[]>;
    /** As espécies mudaram: refazer presas, predadores e concorrentes. */
    sujoEsp: boolean;
    /** Concorrentes de cada espécie: [índice, semelhança]. */
    rivais: [number, number][][];
    /** prato[e * n + q]: quanto a espécie q come das mesmas plantas que a espécie e (0 a 1). */
    prato: Float32Array;
    /** Limite de indivíduos por espécie, menor quando há muitas espécies simuladas um por um. */
    limInd: number;
    /** Avisos para a tela: o catálogo de espécies mudou, ou os índices do histórico mudaram. */
    mudouCatalogo: boolean;
    refazHistorico: boolean;
}

export interface Mundo {
    formato: string;
    versao: number;
    id: string;
    nome: string;
    descricao: string;
    criado: number;
    modificado: number;
    config: ConfigMundo;
    W: number;
    H: number;
    CW: number;
    CH: number;
    passo: number;
    rng: number[];
    proximoId: number;
    nivelMar: number;
    elev: Float32Array;
    bioma: Uint8Array;
    /** Temperatura média anual "normal" do tile, sem estações nem mudanças (°C). */
    tempBase: Float32Array;
    /** Chuva anual normal (0 a 1). */
    chuvaBase: Float32Array;
    /** Clima dos últimos anos (média que anda). É ele que decide o bioma. */
    tempClima: Float32Array;
    chuvaClima: Float32Array;
    /** Somas do ano corrente. */
    tempAcum: Float32Array;
    chuvaAcum: Float32Array;
    /** Mudanças de clima que o usuário pintou numa região. */
    tempMod: Float32Array;
    chuvaMod: Float32Array;
    umid: Float32Array;
    veg: Float32Array;
    neve: Float32Array;
    /** Chuva dos últimos dias (média que anda), para o mapa de precipitação. */
    chuvaRec: Float32Array;
    /** Dias de fogo (0 = sem fogo). */
    fogo: Uint8Array;
    /** Dias que a marca de queimado ainda fica. */
    cinza: Uint8Array;
    /** 1 = rio ou lago sem água por causa da falta de chuva. */
    seco: Uint8Array;
    /** Vazão do rio (0 a 1). */
    fluxo: Float32Array;
    /** Distância (tiles) até a água doce mais próxima. 65535 = nenhuma. */
    distAgua: Uint16Array;
    vegChunk: Float32Array;
    tempChunk: Float32Array;
    aguaChunk: Float32Array;
    /** Chuva dos últimos ~30 dias comparada com a normal (1 = normal). */
    chuva30: Float32Array;
    terraChunk: Uint16Array;
    umidChunk: Float32Array;
    /** Bioma mais comum de cada chunk. */
    domChunk: Uint8Array;
    clima: { anomalia: number; inverno: number };
    eventos: EventoAtivo[];
    proximoEvento: number;
    incendio: { ativo: boolean; area: number; x: number; y: number; queimando: number };
    especies: Especie[];
    fosseis: Fossil[];
    agentes: Agente[];
    /** pools[e][c]: população agregada da espécie e no chunk c. */
    pools: (Pool | null)[][];
    regras: Regras;
    historico: Registro[];
    seq: number;
    diario: Amostra[];
    mensal: Amostra[];
    hoje: Contagem;
    mes: Contagem;
    total: Contagem;
    extintas: Record<string, number>;
    introduzidas: Record<string, number>;
    picos: number[];
    avisos: Record<string, number>;
    comandos: { p: number; c: Comando }[];
    erro: { sistema: string; msg: string; p: number } | null;
    /** Cidade dona de cada tile (0 = ninguém). */
    terr: Int32Array;
    /** Uso da terra de cada tile (veja USO). */
    uso: Uint8Array;
    povos: Povo[];
    cidades: Cidade[];
    pessoas: Pessoa[];
    exercitos: Exercito[];
    linguas: Lingua[];
    religioes: Religiao[];
    rotas: Rota[];
    /** Próximo id das coisas das civilizações (povos, cidades, pessoas, exércitos, línguas e religiões). */
    proximoCivil: number;
    /** Nascimentos e mortes de pessoas no dia e no mês: [nascimentos, mortes]. */
    humHoje: number[];
    humMes: number[];
    t: Runtime;
}

export const MAX_DIARIO = 720;
export const MAX_HISTORICO = 4000;
export const MAX_COMANDOS = 20000;

export function dataDe(passo: number) {
    const dia = Math.floor(passo / PASSOS_DIA);
    const diaAno = dia % DIAS_ANO;
    return {
        dia,
        ano: Math.floor(dia / DIAS_ANO) + 1,
        mes: Math.floor(diaAno / DIAS_MES),
        diaMes: (diaAno % DIAS_MES) + 1,
        diaAno,
        hora: (passo % PASSOS_DIA) * 6,
    };
}

export function textoData(passo: number, comHora = false) {
    const d = dataDe(passo);
    return `${d.diaMes} de ${MESES[d.mes]} do ano ${d.ano}` + (comHora ? `, ${String(d.hora).padStart(2, "0")}h` : "");
}

/** -1 no auge do inverno do norte, 1 no auge do verão do norte (meados de julho). */
export function sazonal(diaAno: number) {
    return Math.sin((2 * Math.PI * (diaAno - 105)) / DIAS_ANO);
}

/** Latitude de 1 (borda de cima, norte) a -1 (borda de baixo, sul). */
export function latitude(m: { H: number }, y: number) {
    return m.H > 1 ? 1 - (2 * y) / (m.H - 1) : 0;
}

export function estacao(diaAno: number, lat: number) {
    const s = sazonal(diaAno) * (lat < 0 ? -1 : 1);
    const subindo = Math.cos((2 * Math.PI * (diaAno - 105)) / DIAS_ANO) * (lat < 0 ? -1 : 1) > 0;
    if (Math.abs(lat) < 0.15) return "Estação tropical";
    if (s > 0.5) return "Verão";
    if (s < -0.5) return "Inverno";
    return subindo ? "Primavera" : "Outono";
}

export const ehAgua = (b: number) => b === B.OCEANO || b === B.LAGO || b === B.RIO;
/** Água que os animais não atravessam. */
export const bloqueia = (b: number) => b === B.OCEANO || b === B.LAGO;
export const ehTerra = (b: number) => !ehAgua(b);

export function chunkDe(m: Mundo, x: number, y: number) {
    return ((y / CHUNK) | 0) * m.CW + ((x / CHUNK) | 0);
}

export function normalizarConfig(c: Partial<ConfigMundo>): ConfigMundo {
    const p = configPadrao();
    const num = (v: unknown, a: number, b: number, d: number) => (typeof v === "number" && isFinite(v) ? clamp(v, a, b) : d);
    const inicio = c.inicio && CONDICOES[c.inicio.tipo] ? c.inicio : p.inicio;
    return {
        nome: String(c.nome ?? p.nome).slice(0, 80) || p.nome,
        descricao: String(c.descricao ?? "").slice(0, 500),
        semente: String(c.semente ?? p.semente).slice(0, 60) || "mundo",
        largura: Math.round(num(c.largura, TAM_MIN, TAM_MAX, p.largura)),
        altura: Math.round(num(c.altura, TAM_MIN, TAM_MAX, p.altura)),
        agua: num(c.agua, 0.1, 0.9, p.agua),
        continentes: c.continentes === "varios" || c.continentes === "arquipelago" ? c.continentes : "um",
        montanhas: num(c.montanhas, 0, 1, p.montanhas),
        temperatura: num(c.temperatura, -15, 35, p.temperatura),
        variacaoClima: num(c.variacaoClima, 0, 1, p.variacaoClima),
        umidade: num(c.umidade, 0.1, 2, p.umidade),
        vegetacao: num(c.vegetacao, 0, 1, p.vegetacao),
        inicio: {
            tipo: inicio.tipo,
            diversidade: inicio.diversidade,
            especies: (inicio.especies || [])
                .filter((s) => s && typeof s.id === "string")
                .map((s) => ({ id: s.id, quantidade: Math.round(num(s.quantidade, 0, 100000, 0)), modo: s.modo === "individual" ? "individual" : "agregado" })),
        },
        povos: Math.round(num(c.povos, 0, 16, 0)),
    };
}

function novoRuntime(m: { W: number; H: number; CW: number; CH: number }): Runtime {
    const GW = Math.ceil(m.W / 8), GH = Math.ceil(m.H / 8);
    return {
        sujoTerreno: new Set(), sujoAgua: false,
        evTemp: new Float32Array(m.CW * m.CH), evChuva: new Float32Array(m.CW * m.CH).fill(1),
        GW, GH, gradeIni: new Int32Array(GW * GH + 1), gradeLista: new Int32Array(0),
        indChunk: new Int32Array(0), porId: new Map(), contInd: [], presasIdx: [], predIdx: [],
        povoPorId: new Map(), cidPorId: new Map(), pesPorId: new Map(), tilesCid: new Map(), chunksCid: new Map(),
        fronteiras: new Map(), sujoTerr: true, rotasCid: new Map(),
        sujoEsp: true, rivais: [], prato: new Float32Array(0), limInd: 0, mudouCatalogo: false, refazHistorico: false,
    };
}

function contagemVazia(n: number): Contagem {
    return { nasc: new Array(n).fill(0), mort: new Array(n).fill(0), causas: Array.from({ length: n }, () => new Array(CAUSAS.length).fill(0)) };
}

function mundoVazio(cfg: ConfigMundo, id: string, agora: number): Mundo {
    const W = cfg.largura, H = cfg.altura, N = W * H;
    const CW = Math.ceil(W / CHUNK), CH = Math.ceil(H / CHUNK), NC = CW * CH;
    const especies = ESPECIES_PADRAO.map((e) => ({ ...e, presas: [...e.presas], habitat: [...e.habitat], partes: [...e.partes] }));
    const m: Mundo = {
        formato: FORMATO, versao: VERSAO_FORMATO, id, nome: cfg.nome, descricao: cfg.descricao, criado: agora, modificado: agora,
        config: cfg, W, H, CW, CH, passo: 0, rng: estadoAleatorio(hashTexto(cfg.semente) ^ 0x5eed), proximoId: 1, nivelMar: 0.5,
        elev: new Float32Array(N), bioma: new Uint8Array(N), tempBase: new Float32Array(N), chuvaBase: new Float32Array(N),
        tempClima: new Float32Array(N), chuvaClima: new Float32Array(N), tempAcum: new Float32Array(N), chuvaAcum: new Float32Array(N),
        tempMod: new Float32Array(N), chuvaMod: new Float32Array(N).fill(1), umid: new Float32Array(N), veg: new Float32Array(N),
        neve: new Float32Array(N), chuvaRec: new Float32Array(N), fogo: new Uint8Array(N), cinza: new Uint8Array(N),
        seco: new Uint8Array(N), fluxo: new Float32Array(N), distAgua: new Uint16Array(N).fill(65535),
        vegChunk: new Float32Array(NC), tempChunk: new Float32Array(NC), aguaChunk: new Float32Array(NC),
        chuva30: new Float32Array(NC).fill(1), terraChunk: new Uint16Array(NC),
        umidChunk: new Float32Array(NC), domChunk: new Uint8Array(NC),
        clima: { anomalia: 0, inverno: 0 }, eventos: [], proximoEvento: 1, incendio: { ativo: false, area: 0, x: 0, y: 0, queimando: 0 },
        especies, fosseis: [], agentes: [], pools: especies.map(() => new Array(NC).fill(null)), regras: { ...REGRAS_PADRAO },
        historico: [], seq: 0, diario: [], mensal: [], hoje: contagemVazia(especies.length), mes: contagemVazia(especies.length),
        total: contagemVazia(especies.length), extintas: {}, introduzidas: {}, picos: new Array(especies.length).fill(0),
        avisos: {}, comandos: [], erro: null, terr: new Int32Array(N), uso: new Uint8Array(N), povos: [], cidades: [], pessoas: [],
        exercitos: [], linguas: [], religioes: [], rotas: [], proximoCivil: 1, humHoje: [0, 0], humMes: [0, 0], t: null as unknown as Runtime,
    };
    m.t = novoRuntime(m);
    return m;
}

/**
 * Cria um mundo novo a partir da configuração. A mesma configuração (com a mesma semente) gera sempre o
 * mesmo mundo. Com soTerreno, para na geografia (usado na prévia da tela de criação).
 */
export function criarMundo(entrada: Partial<ConfigMundo>, id = "mundo", agora = 0, soTerreno = false): Mundo {
    const cfg = normalizarConfig(entrada);
    const m = mundoVazio(cfg, id, agora);
    const semente = hashTexto(cfg.semente);
    gerarRelevo(m, semente);
    gerarClima(m, semente);
    gerarAgua(m);
    recalcularAgua(m);
    for (let i = 0; i < m.W * m.H; i++) {
        m.tempClima[i] = m.tempBase[i];
        m.chuvaClima[i] = m.chuvaBase[i];
    }
    for (let i = 0; i < m.W * m.H; i++) if (!ehAgua(m.bioma[i])) m.bioma[i] = classificarTile(m, i);
    prepararRecursos(m, semente);
    if (soTerreno) return m;
    recalcularAgua(m);
    for (let c = 0; c < m.CW * m.CH; c++) agregarChunk(m, c);
    registrar(m, "mundo", `Mundo criado (semente "${cfg.semente}", ${m.W}x${m.H}).`);
    povoar(m);
    povoarCivil(m);
    return m;
}

// #endregion

// #region 4. Terreno (relevo, oceanos, lagos, rios e biomas)

/** Quantos °C o pico mais alto é mais frio que o nível do mar. */
const LAPSO = 30;

function gerarRelevo(m: Mundo, semente: number) {
    const { W, H, config: cfg, elev } = m;
    const r1 = new Ruido(semente ^ 0x1234567), r2 = new Ruido(semente ^ 0x7654321), r3 = new Ruido(semente ^ 0x0badf00d);
    const S = Math.max(W, H);
    const f = cfg.continentes === "um" ? 1.6 : cfg.continentes === "varios" ? 2.7 : 5;
    const ox = (semente % 997) * 0.731, oy = ((semente >>> 10) % 991) * 0.517;
    let min = Infinity, max = -Infinity;
    for (let y = 0; y < H; y++) {
        for (let x = 0; x < W; x++) {
            const u = x / S, v = y / S;
            const nx = ((x + 0.5) / W) * 2 - 1, ny = ((y + 0.5) / H) * 2 - 1;
            const d = Math.sqrt(nx * nx + ny * ny) / Math.SQRT2;
            const borda = Math.max(Math.abs(nx), Math.abs(ny));
            const wx = r3.fbm(u * 2 + 11, v * 2 + 3, 3) * 0.3, wy = r3.fbm(u * 2 + 31, v * 2 + 17, 3) * 0.3;
            let e = r1.fbm((u + wx) * f + ox, (v + wy) * f + oy, 6) * 0.5 + 0.5;
            if (cfg.continentes === "um") e = e * 0.6 + (1 - d * 1.3) * 0.55;
            else if (cfg.continentes === "varios") e = e * 0.95 + 0.08 - 0.4 * suave(0.72, 1, borda);
            else e = e + 0.04 - 0.35 * suave(0.7, 1, borda);
            const cr = r2.cristas(u * f * 2.2 + 5 + ox, v * f * 2.2 + 9 + oy, 5);
            e += cfg.montanhas * 0.45 * cr * cr * suave(0.42, 0.66, e);
            elev[y * W + x] = e;
            if (e < min) min = e;
            if (e > max) max = e;
        }
    }
    const faixa = max - min || 1;
    for (let i = 0; i < W * H; i++) elev[i] = (elev[i] - min) / faixa;
    const ordenado = Float32Array.from(elev).sort();
    m.nivelMar = ordenado[Math.min(W * H - 1, Math.floor(W * H * cfg.agua))];
    for (let i = 0; i < W * H; i++) m.bioma[i] = elev[i] < m.nivelMar ? B.OCEANO : B.CAMPO;
}

/** Altura acima do mar, de 0 (praia) a 1 (pico mais alto). */
export function alturaRel(m: Mundo, i: number) {
    return Math.max(0, (m.elev[i] - m.nivelMar) / (1 - m.nivelMar || 1));
}

/** Temperatura média anual só pela latitude, sem o relevo. */
export function tempLatitude(m: Mundo, y: number) {
    const L = Math.abs(latitude(m, y));
    return m.config.temperatura + m.config.variacaoClima * (14 - 32 * Math.pow(L, 1.3));
}

function tempNormal(m: Mundo, i: number) {
    return tempLatitude(m, (i / m.W) | 0) - alturaRel(m, i) * LAPSO;
}

function gerarClima(m: Mundo, semente: number) {
    const { W, H, elev, nivelMar, config: cfg } = m;
    const N = W * H;
    const transp = new Float32Array(N);
    for (let y = 0; y < H; y++) {
        const L = Math.abs(latitude(m, y));
        // Ventos: alísios sopram para oeste perto do equador, ventos de oeste nas latitudes médias.
        const dir = L < 0.33 ? -1 : L < 0.66 ? 1 : -1;
        let carga = 0.8, antes = nivelMar;
        for (let k = 0; k < W; k++) {
            const x = dir > 0 ? k : W - 1 - k, i = y * W + x;
            if (elev[i] < nivelMar) {
                carga = Math.min(1, carga + 0.08);
                transp[i] = carga * 0.6;
                antes = nivelMar;
                continue;
            }
            const sobe = Math.max(0, elev[i] - antes) / (1 - nivelMar || 1);
            const chove = carga * (0.028 + sobe * 4);
            transp[i] = chove;
            carga = Math.max(0, carga - chove * 0.85) + 0.004;
            antes = elev[i];
        }
    }
    const terra: number[] = [];
    for (let i = 0; i < N; i++) if (elev[i] >= nivelMar) terra.push(transp[i]);
    terra.sort((a, b) => a - b);
    const ref = terra.length ? terra[Math.floor(terra.length * 0.95)] || 1 : 1;
    for (let i = 0; i < N; i++) transp[i] = Math.min(1, transp[i] / ref);
    borrar(transp, W, H, 2);
    borrar(transp, W, H, 2);
    const r = new Ruido(semente ^ 0x51ed);
    const S = Math.max(W, H);
    for (let y = 0; y < H; y++) {
        const L = Math.abs(latitude(m, y));
        const faixa = lerp(0.55, clamp(0.5 + 0.38 * Math.cos(L * 3 * Math.PI) - 0.22 * L, 0, 1), cfg.variacaoClima);
        for (let x = 0; x < W; x++) {
            const i = y * W + x;
            const nz = r.fbm((x / S) * 4, (y / S) * 4, 3) * 0.12;
            m.chuvaBase[i] = clamp((0.55 * transp[i] + 0.45 * faixa + nz) * cfg.umidade, 0, 1);
            m.tempBase[i] = tempNormal(m, i);
        }
    }
}

function borrar(a: Float32Array, W: number, H: number, r: number) {
    const tmp = new Float32Array(a.length);
    for (let y = 0; y < H; y++) {
        let s = 0, n = 0;
        for (let x = -r; x < W + r; x++) {
            if (x + r < W) { s += a[y * W + x + r]; n++; }
            if (x - r - 1 >= 0) { s -= a[y * W + x - r - 1]; n--; }
            if (x >= 0 && x < W) tmp[y * W + x] = s / n;
        }
    }
    for (let x = 0; x < W; x++) {
        let s = 0, n = 0;
        for (let y = -r; y < H + r; y++) {
            if (y + r < H) { s += tmp[(y + r) * W + x]; n++; }
            if (y - r - 1 >= 0) { s -= tmp[(y - r - 1) * W + x]; n--; }
            if (y >= 0 && y < H) a[y * W + x] = s / n;
        }
    }
}

/**
 * Lagos e rios. Enche as depressões a partir do mar (priority-flood): o que ficou embaixo d'água e é fundo
 * vira lago. Cada tile sabe para onde a água desce, então somando a chuva de cima para baixo os tiles que
 * recebem muita água viram rio, sempre ligados até um lago ou o mar.
 */
function gerarAgua(m: Mundo) {
    const { W, H, elev, nivelMar } = m;
    const N = W * H;
    const cheio = Float32Array.from(elev);
    const visto = new Uint8Array(N);
    const desce = new Int32Array(N).fill(-1);
    const ordem = new Int32Array(N);
    let no = 0;
    const heap = new Heap(Math.max(1024, N >> 2));
    for (let i = 0; i < N; i++) {
        const x = i % W, y = (i / W) | 0;
        if (elev[i] < nivelMar || x === 0 || y === 0 || x === W - 1 || y === H - 1) {
            visto[i] = 1;
            heap.push(cheio[i], i);
        }
    }
    const viz = [-1, 1, -W, W];
    while (heap.n > 0) {
        const i = heap.pop();
        ordem[no++] = i;
        const x = i % W;
        for (let k = 0; k < 4; k++) {
            if ((k === 0 && x === 0) || (k === 1 && x === W - 1)) continue;
            const j = i + viz[k];
            if (j < 0 || j >= N || visto[j]) continue;
            visto[j] = 1;
            cheio[j] = Math.max(elev[j], cheio[i] + 1e-6);
            desce[j] = i;
            heap.push(cheio[j], j);
        }
    }
    // Lagos: só as depressões mais fundas (no máximo 3% da terra).
    const prof: number[] = [];
    let terra = 0;
    for (let i = 0; i < N; i++) {
        if (elev[i] < nivelMar) continue;
        terra++;
        const p = cheio[i] - elev[i];
        if (p > 0.003) prof.push(p);
    }
    prof.sort((a, b) => b - a);
    const limiteLago = Math.max(0.006, prof[Math.floor(terra * 0.03)] ?? 0);
    for (let i = 0; i < N; i++) {
        if (elev[i] >= nivelMar && cheio[i] - elev[i] >= limiteLago) {
            m.bioma[i] = B.LAGO;
            elev[i] = cheio[i];
        }
    }
    // Vazão: soma a chuva de cada tile e passa para o vizinho de baixo.
    const acc = new Float32Array(N);
    for (let k = N - 1; k >= 0; k--) {
        const i = ordem[k];
        if (elev[i] < nivelMar && m.bioma[i] === B.OCEANO) continue;
        acc[i] += m.chuvaBase[i] + 0.05;
        if (desce[i] >= 0) acc[desce[i]] += acc[i];
    }
    const vazoes: number[] = [];
    for (let i = 0; i < N; i++) if (m.bioma[i] !== B.OCEANO && m.bioma[i] !== B.LAGO) vazoes.push(acc[i]);
    vazoes.sort((a, b) => a - b);
    const limiteRio = Math.max(12, vazoes[Math.floor(vazoes.length * 0.978)] ?? Infinity);
    for (let i = 0; i < N; i++) {
        if (m.bioma[i] === B.OCEANO || m.bioma[i] === B.LAGO) continue;
        if (acc[i] >= limiteRio) {
            m.bioma[i] = B.RIO;
            m.fluxo[i] = clamp(0.25 + (0.75 * Math.log(acc[i] / limiteRio)) / Math.log(40), 0.25, 1);
        }
    }
    for (let i = 0; i < N; i++) if (m.bioma[i] === B.LAGO) m.fluxo[i] = 1;
}

/** Bioma pelo clima. temp em °C, chuva de 0 a 1, er = altura acima do mar (0 a 1). */
export function classificarBioma(temp: number, chuva: number, er: number, costa: boolean, pertoAgua: boolean): number {
    if (temp < -9) return B.GELO;
    if (er > 0.62) return temp < -3 ? B.GELO : B.MONTANHA;
    if (costa && er < 0.025 && temp > -2) return B.PRAIA;
    if (pertoAgua && chuva > 0.6 && er < 0.1 && temp > 4) return B.PANTANO;
    if (temp < -3) return B.TUNDRA;
    if (temp < 4) return chuva > 0.3 ? B.TAIGA : B.TUNDRA;
    if (temp < 19) return chuva < 0.17 ? B.DESERTO : chuva < 0.42 ? B.CAMPO : B.TEMPERADA;
    return chuva < 0.2 ? B.DESERTO : chuva < 0.48 ? B.SAVANA : B.TROPICAL;
}

function classificarTile(m: Mundo, i: number): number {
    const { W, H } = m;
    const x = i % W, y = (i / W) | 0;
    let costa = false;
    if (x > 0 && m.bioma[i - 1] === B.OCEANO) costa = true;
    else if (x < W - 1 && m.bioma[i + 1] === B.OCEANO) costa = true;
    else if (y > 0 && m.bioma[i - W] === B.OCEANO) costa = true;
    else if (y < H - 1 && m.bioma[i + W] === B.OCEANO) costa = true;
    const perto = m.distAgua[i] <= 2;
    const chuva = m.chuvaClima[i] + (perto ? 0.12 : 0);
    return classificarBioma(m.tempClima[i], chuva, alturaRel(m, i), costa, perto);
}

function prepararRecursos(m: Mundo, semente: number) {
    const { W, H } = m;
    const r = new Ruido(semente ^ 0xbeef);
    const comPlantas = CONDICOES[m.config.inicio.tipo].vegetacao;
    const S = Math.max(W, H);
    for (let i = 0; i < W * H; i++) {
        const b = m.bioma[i];
        m.umid[i] = ehAgua(b) ? 1 : clamp(m.chuvaBase[i] * 0.8 + 0.1, 0, 1);
        m.neve[i] = m.tempBase[i] < -4 && !ehAgua(b) ? 0.6 : 0;
        if (comPlantas && !ehAgua(b)) {
            const x = i % W, y = (i / W) | 0;
            m.veg[i] = BIOMAS[b].K * m.config.vegetacao * clamp(0.65 + 0.45 * r.fbm((x / S) * 9, (y / S) * 9, 3), 0, 1);
        }
    }
}

/** Distância até a água doce (busca em largura) e quanto de água cada chunk tem. */
export function recalcularAgua(m: Mundo) {
    const { W, H, bioma, seco } = m;
    const N = W * H;
    const d = m.distAgua;
    d.fill(65535);
    const fila = new Int32Array(N);
    let ini = 0, fim = 0;
    for (let i = 0; i < N; i++) {
        if ((bioma[i] === B.LAGO || bioma[i] === B.RIO) && !seco[i]) {
            d[i] = 0;
            fila[fim++] = i;
        }
    }
    while (ini < fim) {
        const i = fila[ini++];
        const x = i % W, nd = d[i] + 1;
        if (x > 0 && d[i - 1] > nd) { d[i - 1] = nd; fila[fim++] = i - 1; }
        if (x < W - 1 && d[i + 1] > nd) { d[i + 1] = nd; fila[fim++] = i + 1; }
        if (i >= W && d[i - W] > nd) { d[i - W] = nd; fila[fim++] = i - W; }
        if (i + W < N && d[i + W] > nd) { d[i + W] = nd; fila[fim++] = i + W; }
    }
    for (let c = 0; c < m.CW * m.CH; c++) {
        const x0 = (c % m.CW) * CHUNK, y0 = ((c / m.CW) | 0) * CHUNK;
        let terra = 0, perto = 0;
        for (let y = y0; y < Math.min(H, y0 + CHUNK); y++) {
            for (let x = x0; x < Math.min(W, x0 + CHUNK); x++) {
                const i = y * W + x;
                if (ehAgua(bioma[i])) continue;
                terra++;
                if (d[i] <= 3) perto++;
            }
        }
        m.terraChunk[c] = terra;
        m.aguaChunk[c] = terra ? Math.min(1, (perto / terra) * 4) : 0;
    }
    m.t.sujoAgua = false;
}

/** Recalcula as médias de um chunk (vegetação e temperatura) a partir dos tiles. */
function agregarChunk(m: Mundo, c: number) {
    const x0 = (c % m.CW) * CHUNK, y0 = ((c / m.CW) | 0) * CHUNK;
    let veg = 0, temp = 0, umid = 0, n = 0;
    const dia = dataDe(m.passo).diaAno;
    const hist = new Array(BIOMAS.length).fill(0);
    for (let y = y0; y < Math.min(m.H, y0 + CHUNK); y++) {
        for (let x = x0; x < Math.min(m.W, x0 + CHUNK); x++) {
            const i = y * m.W + x;
            if (ehAgua(m.bioma[i])) continue;
            veg += m.veg[i];
            temp += temperatura(m, i, dia);
            umid += m.umid[i];
            hist[m.bioma[i]]++;
            n++;
        }
    }
    m.vegChunk[c] = veg;
    m.tempChunk[c] = n ? temp / n : tempLatitude(m, Math.min(m.H - 1, y0 + CHUNK / 2));
    m.umidChunk[c] = n ? umid / n : 1;
    m.domChunk[c] = n ? hist.indexOf(Math.max(...hist)) : B.OCEANO;
}

// #endregion

// #region 5. Ambiente (temperatura, chuva, umidade, neve, plantas, fogo e água doce)

function ruidoTempo(m: Mundo) {
    return (m.t.ruido ??= new Ruido(hashTexto(m.config.semente) ^ 0x7e3a11));
}

/** Amplitude das estações numa linha do mapa (°C), já com o sinal do hemisfério. */
function estacaoLinha(m: Mundo, y: number, diaAno: number) {
    const lat = latitude(m, y);
    const amp = 1 + (2 + 14 * Math.abs(lat)) * m.config.variacaoClima;
    return amp * sazonal(diaAno) * (lat < 0 ? -1 : 1);
}

/** Temperatura de hoje num tile (°C). */
export function temperatura(m: Mundo, i: number, diaAno: number): number {
    const x = i % m.W, y = (i / m.W) | 0;
    return (
        m.tempBase[i] + m.tempMod[i] + m.regras.tempGlobal + m.clima.anomalia - m.clima.inverno +
        estacaoLinha(m, y, diaAno) + m.t.evTemp[chunkDe(m, x, y)]
    );
}

/** Quanto está chovendo hoje num chunk, comparado com o normal (o "tempo" que anda pelo mapa). */
function fatorTempo(m: Mundo, c: number, dia: number) {
    const cx = c % m.CW, cy = (c / m.CW) | 0;
    return Math.max(0, 1 + 1.7 * ruidoTempo(m).fbm(cx * 0.45 + dia * 0.09, cy * 0.45 + dia * 0.04, 2));
}

/** Chuva de hoje num tile, na escala da chuva anual (1 = um dia de chuva normal num lugar muito chuvoso). */
export function chuvaHoje(m: Mundo, i: number, dia: number) {
    const x = i % m.W, y = (i / m.W) | 0, c = chunkDe(m, x, y);
    const s = sazonal(dia % DIAS_ANO) * (latitude(m, y) < 0 ? -1 : 1);
    return m.chuvaBase[i] * m.chuvaMod[i] * m.regras.chuvaGlobal * fatorTempo(m, c, dia) * (1 + 0.3 * s) * m.t.evChuva[c];
}

/** Fator de crescimento das plantas pela temperatura. */
function plantaTemp(T: number) {
    if (T <= 0) return 0;
    if (T < 12) return T / 12;
    if (T < 30) return 1;
    return Math.max(0, 1 - (T - 30) / 12);
}

/**
 * Um dia de ambiente num chunk: chuva, neve, umidade do solo, crescimento das plantas, fogo, rios e as
 * somas que decidem o bioma no fim do ano. Cada chunk é atualizado uma vez por dia (um quarto dos chunks
 * em cada passo), o que divide o trabalho e não deixa a tela travar.
 */
function atualizarChunk(m: Mundo, c: number, rng: Aleatorio): number {
    const { W, H, regras } = m;
    const d = dataDe(m.passo);
    const dia = d.dia, diaAno = d.diaAno;
    const x0 = (c % m.CW) * CHUNK, y0 = ((c / m.CW) | 0) * CHUNK;
    const x1 = Math.min(W, x0 + CHUNK), y1 = Math.min(H, y0 + CHUNK);
    const tempo = fatorTempo(m, c, dia);
    const ev = m.t.evChuva[c];
    const off = regras.tempGlobal + m.clima.anomalia - m.clima.inverno + m.t.evTemp[c];
    const chuvaGeral = regras.chuvaGlobal * tempo * ev;
    m.chuva30[c] = m.chuva30[c] * 0.967 + 0.033 * chuvaGeral;
    const nivel30 = Math.min(1.5, m.chuva30[c]);
    // Estiagem: chuva do último mês bem abaixo do normal da região (sem contar a regra de chuva do mundo todo,
    // à qual os biomas se adaptam com os anos). 0 = mês normal; 1 = quase nada de chuva.
    const estiagem = clamp(1 - m.chuva30[c] / Math.max(0.05, regras.chuvaGlobal) / 0.6, 0, 1);
    let vegTot = 0, tempTot = 0, umidTot = 0, n = 0, queimando = 0;
    let candidato = -1, melhorFogo = 0;
    const hist = new Array(BIOMAS.length).fill(0);
    const cresc = regras.crescimentoPlantas;
    for (let y = y0; y < y1; y++) {
        const est = estacaoLinha(m, y, diaAno);
        const sChuva = 1 + 0.3 * sazonal(diaAno) * (latitude(m, y) < 0 ? -1 : 1);
        for (let x = x0; x < x1; x++) {
            const i = y * W + x;
            const b = m.bioma[i];
            const T = m.tempBase[i] + m.tempMod[i] + off + est;
            const R = m.chuvaBase[i] * m.chuvaMod[i] * chuvaGeral * sChuva;
            m.chuvaRec[i] = m.chuvaRec[i] * 0.85 + R * 0.15;
            m.tempAcum[i] += T;
            m.chuvaAcum[i] += R;
            if (m.cinza[i] > 0) m.cinza[i]--;
            if (b === B.RIO || b === B.LAGO) {
                const lago = b === B.LAGO;
                const nv = lago ? nivel30 : m.fluxo[i] * nivel30;
                const seca = lago ? nv < 0.2 : nv < 0.17;
                const cheia = lago ? nv > 0.35 : nv > 0.24;
                if (!m.seco[i] && seca) { m.seco[i] = 1; m.t.sujoAgua = true; }
                else if (m.seco[i] && cheia) { m.seco[i] = 0; m.t.sujoAgua = true; }
            }
            if (ehAgua(b)) {
                m.umid[i] = 1;
                m.veg[i] = 0;
                continue;
            }
            // Água no solo e neve
            let u = m.umid[i];
            if (T < 0) {
                m.neve[i] = Math.min(1, m.neve[i] + 0.075 * R);
            } else {
                u += 0.05 * R;
                if (m.neve[i] > 0) {
                    const derrete = Math.min(m.neve[i], 0.01 * T);
                    m.neve[i] -= derrete;
                    u += derrete * 0.8;
                }
            }
            u -= 0.0625 * clamp((T + 5) / 25, 0.05, 2) * u;
            const da = m.distAgua[i];
            if (da <= 2) u = Math.max(u, 0.5 - 0.1 * da);
            u = clamp(u, 0, 1);
            m.umid[i] = u;
            // Plantas
            const bi = BIOMAS[b];
            let v = m.veg[i];
            if (m.fogo[i] > 0) {
                v *= 0.45;
                m.fogo[i]++;
                if (m.fogo[i] > 4 || v < 0.03 || R > 1.4) {
                    m.fogo[i] = 0;
                    m.cinza[i] = 60;
                    m.incendio.queimando--;
                } else if (regras.incendios) {
                    espalharFogo(m, i, T, R, rng);
                }
            } else {
                const K = bi.K;
                if (K <= 0) {
                    v *= 0.9;
                } else {
                    const fT = plantaTemp(T), fW = suave(0.06, 0.4, u);
                    // Crescimento logístico mais a rebrota das raízes (o termo 0,05 K), que deixa a vegetação
                    // voltar depressa depois de comida, mas não onde ela nunca existiu.
                    if (v < K) v += bi.cresc * cresc * fT * fW * (v + (v > 0.005 ? 0.05 * K : 0)) * (1 - v / K);
                    else v -= (v - K) * 0.03;
                    if (v < 0.03 && fT * fW > 0) {
                        let viz = 0;
                        if (x > 0) viz += m.veg[i - 1];
                        if (x < W - 1) viz += m.veg[i + 1];
                        if (y > 0) viz += m.veg[i - W];
                        if (y < H - 1) viz += m.veg[i + W];
                        v += 0.005 * viz * fT * fW * cresc;
                    }
                    if (u < 0.05) v -= v * 0.02;
                    // Na estiagem, as plantas murcham onde o solo secou (perto de rios e lagos elas aguentam).
                    if (estiagem > 0 && u < 0.3) v -= v * 0.025 * estiagem * (1 - u / 0.3);
                    if (m.neve[i] > 0.5) v -= v * 0.004;
                }
                if (regras.incendios && v > 0.25 && u < 0.18 && T > 18) {
                    const f = v * (T - 18) * (0.18 - u);
                    if (f > melhorFogo) { melhorFogo = f; candidato = i; }
                }
            }
            v = clamp(v, 0, 1);
            // Fazendas, minas e bairros não deixam a mata voltar
            const us = m.uso[i];
            if (us) v = Math.min(v, us === 1 ? 0.35 : 0.06);
            m.veg[i] = v;
            vegTot += v;
            tempTot += T;
            umidTot += u;
            hist[b]++;
            if (m.fogo[i] > 0) queimando++;
            n++;
        }
    }
    m.vegChunk[c] = vegTot;
    m.tempChunk[c] = n ? tempTot / n : off + tempLatitude(m, Math.min(H - 1, y0 + CHUNK / 2));
    m.umidChunk[c] = n ? umidTot / n : 1;
    m.domChunk[c] = n ? hist.indexOf(Math.max(...hist)) : B.OCEANO;
    // Raio: a chance de um incêndio natural cresce com o calor, a secura e a vegetação.
    if (candidato >= 0 && rng.chance(Math.min(0.2, melhorFogo * 0.004 * regras.frequenciaEventos))) {
        acenderFogo(m, candidato);
    }
    return queimando;
}

function espalharFogo(m: Mundo, i: number, T: number, R: number, rng: Aleatorio) {
    const { W, H } = m;
    const x = i % W, y = (i / W) | 0;
    const viz = [x > 0 ? i - 1 : -1, x < W - 1 ? i + 1 : -1, y > 0 ? i - W : -1, y < H - 1 ? i + W : -1];
    for (const j of viz) {
        if (j < 0 || m.fogo[j] > 0 || m.cinza[j] > 0 || ehAgua(m.bioma[j])) continue;
        const p = 0.5 * m.veg[j] * Math.pow(1 - m.umid[j], 1.5) * (T > -5 ? 1 : 0.2) * (R > 0.6 ? 0.2 : 1);
        if (rng.chance(p)) acenderFogo(m, j);
    }
}

function acenderFogo(m: Mundo, i: number) {
    if (m.fogo[i] > 0 || ehAgua(m.bioma[i])) return;
    m.fogo[i] = 1;
    if (!m.incendio.ativo) {
        m.incendio.ativo = true;
        m.incendio.area = 0;
        m.incendio.x = i % m.W;
        m.incendio.y = (i / m.W) | 0;
        registrar(m, "desastre", "Um incêndio começou.", m.incendio.x, m.incendio.y);
    }
    m.incendio.area++;
    m.incendio.queimando++;
}

/** Fim do ano: o clima médio anda na direção do clima do ano e os biomas mudam se o clima mudou. */
function fimDoAno(m: Mundo) {
    const N = m.W * m.H;
    const mudancas = new Map<string, number>();
    for (let i = 0; i < N; i++) {
        const tAno = m.tempAcum[i] / DIAS_ANO, cAno = m.chuvaAcum[i] / DIAS_ANO;
        m.tempAcum[i] = 0;
        m.chuvaAcum[i] = 0;
        m.tempClima[i] = m.tempClima[i] * 0.6 + tAno * 0.4;
        m.chuvaClima[i] = m.chuvaClima[i] * 0.6 + cAno * 0.4;
        const b = m.bioma[i];
        if (ehAgua(b)) continue;
        const nb = classificarTile(m, i);
        if (nb !== b) {
            m.bioma[i] = nb;
            const k = b + ">" + nb;
            mudancas.set(k, (mudancas.get(k) ?? 0) + 1);
            m.t.sujoTerreno.add(chunkDe(m, i % m.W, (i / m.W) | 0));
        }
    }
    const lista = [...mudancas.entries()].sort((a, b) => b[1] - a[1]);
    const total = lista.reduce((s, e) => s + e[1], 0);
    if (total >= Math.max(30, N * 0.002)) {
        const [k, q] = lista[0];
        const [de, para] = k.split(">").map(Number);
        registrar(
            m, "bioma",
            `O clima mudou ${total} tiles de bioma. A maior mudança: ${q} tiles de ${BIOMAS[de].nome.toLowerCase()} viraram ${BIOMAS[para].nome.toLowerCase()}.`,
        );
    }
}

/** Efeito de cada acontecimento ativo em cada chunk (recalculado todo dia). */
function efeitosEventos(m: Mundo) {
    const NC = m.CW * m.CH;
    m.t.evTemp.fill(0);
    m.t.evChuva.fill(1);
    for (const ev of m.eventos) {
        const tipo = EVENTOS.find((t) => t.id === ev.tipo);
        if (!tipo || (tipo.temp === undefined && tipo.chuva === undefined)) continue;
        for (let c = 0; c < NC; c++) {
            const cx = (c % m.CW) * CHUNK + CHUNK / 2, cy = ((c / m.CW) | 0) * CHUNK + CHUNK / 2;
            const dd = Math.hypot(cx - ev.x, cy - ev.y);
            const w = 1 - suave(ev.raio * 0.6, ev.raio + CHUNK / 2, dd);
            if (w <= 0) continue;
            if (tipo.temp) m.t.evTemp[c] += tipo.temp * w;
            if (tipo.chuva !== undefined) m.t.evChuva[c] *= lerp(1, tipo.chuva, w);
        }
    }
}

function terraAleatoria(m: Mundo, rng: Aleatorio, tentativas = 40): number {
    for (let k = 0; k < tentativas; k++) {
        const i = rng.int(m.W * m.H);
        if (!ehAgua(m.bioma[i])) return i;
    }
    return -1;
}

/** Clima do dia e acontecimentos naturais. */
function climaDoDia(m: Mundo, rng: Aleatorio) {
    const d = dataDe(m.passo);
    m.clima.anomalia = m.clima.anomalia * 0.985 + 0.25 * rng.normal();
    m.clima.inverno *= 0.996;
    if (m.clima.inverno < 0.01) m.clima.inverno = 0;
    for (const ev of [...m.eventos]) {
        if (d.dia > ev.fim) {
            m.eventos = m.eventos.filter((e) => e !== ev);
            const tipo = EVENTOS.find((t) => t.id === ev.tipo);
            registrar(m, "clima", `Fim: ${(tipo?.nome ?? ev.tipo).toLowerCase()}.`, Math.round(ev.x), Math.round(ev.y));
        }
    }
    if (m.regras.eventosAleatorios && m.regras.frequenciaEventos > 0) {
        const f = m.regras.frequenciaEventos;
        const sorteia = (id: string, p: number, quando?: (s: number) => boolean) => {
            if (!rng.chance(p * f)) return;
            const i = terraAleatoria(m, rng);
            if (i < 0) return;
            const x = i % m.W, y = (i / m.W) | 0;
            const s = sazonal(d.diaAno) * (latitude(m, y) < 0 ? -1 : 1);
            if (quando && !quando(s)) return;
            if (m.eventos.some((e) => e.tipo === id && Math.hypot(e.x - x, e.y - y) < e.raio)) return;
            iniciarEvento(m, id, x, y, undefined, undefined, rng, false);
        };
        sorteia("seca", 0.0012, (s) => s > -0.3);
        sorteia("calor", 0.004, (s) => s > 0.4);
        sorteia("frio", 0.004, (s) => s < -0.4);
        sorteia("chuva", 0.004);
    }
    efeitosEventos(m);
}

/**
 * Começa um acontecimento. Usado pelos sorteios da natureza e pela ferramenta "Acontecimentos".
 * Devolve uma mensagem de erro quando não dá para começar.
 */
export function iniciarEvento(
    m: Mundo, tipoId: string, x: number, y: number, raio: number | undefined, espId: string | undefined,
    rng: Aleatorio, doUsuario: boolean,
): string | null {
    const tipo = EVENTOS.find((t) => t.id === tipoId);
    if (!tipo) return "Acontecimento desconhecido.";
    const r = clamp(raio ?? tipo.raio, 1, 200);
    x = clamp(Math.round(x), 0, m.W - 1);
    y = clamp(Math.round(y), 0, m.H - 1);
    const dia = dataDe(m.passo).dia;
    const quem = doUsuario ? " (provocado por você)" : "";
    if (tipo.id === "incendio") {
        let acesos = 0;
        porRaio(m, x, y, r, (i) => {
            if (!ehAgua(m.bioma[i]) && m.veg[i] > 0.05 && m.fogo[i] === 0) {
                acenderFogo(m, i);
                acesos++;
            }
        });
        if (!acesos) return "Não há vegetação para queimar aqui.";
        if (doUsuario) registrar(m, "intervencao", `Você começou um incêndio${quem}.`, x, y);
        return null;
    }
    if (tipo.id === "epidemia" && espId === "humanos") {
        let n = 0;
        for (const c of m.cidades) if (Math.hypot(c.x - x, c.y - y) <= r && iniciarPeste(m, c, doUsuario)) n++;
        return n ? null : "Não há cidades sem peste perto daqui.";
    }
    if (tipo.id === "epidemia") {
        const e = m.especies.findIndex((s) => s.id === espId);
        if (e < 0) return "Escolha a espécie que vai adoecer.";
        let doentes = 0;
        for (const a of m.agentes) {
            if (a.e === e && a.saude > 0 && Math.hypot(a.x - x, a.y - y) <= r && a.imune <= 0) {
                a.doenca = 20;
                doentes++;
            }
        }
        for (const c of chunksNoRaio(m, x, y, r)) {
            const p = m.pools[e][c];
            if (p && p.n >= 1) {
                p.inf = Math.max(p.inf, 0.05);
                doentes += p.n * 0.05;
            }
        }
        if (doentes < 1) return `Não há ${m.especies[e].plural.toLowerCase()} perto daqui.`;
        registrar(m, "doenca", `Uma epidemia começou entre ${m.especies[e].plural.toLowerCase()}${quem}.`, x, y);
        return null;
    }
    if (tipo.id === "meteoro") {
        meteoro(m, x, y, r);
        registrar(m, "desastre", `Um meteoro caiu${quem}. O mundo vai esfriar por um tempo.`, x, y);
        return null;
    }
    const dur = Math.round(rng.entre(tipo.duracao[0], tipo.duracao[1]));
    m.eventos.push({ id: m.proximoEvento++, tipo: tipo.id, x, y, raio: r, inicio: dia, fim: dia + dur });
    registrar(m, "clima", `Começo: ${tipo.nome.toLowerCase()}${quem}. Deve durar uns ${dur} dias.`, x, y);
    efeitosEventos(m);
    return null;
}

function meteoro(m: Mundo, x: number, y: number, r: number) {
    const mudou: number[] = [];
    porRaio(m, x, y, r * 2.2, (i, dd) => {
        const t = dd / r;
        if (t < 1) {
            m.elev[i] = Math.max(0, m.elev[i] - 0.14 * (1 - t * t));
            m.veg[i] = 0;
            m.fogo[i] = 0;
            m.cinza[i] = 120;
        } else if (t < 1.4) {
            m.elev[i] = Math.min(1, m.elev[i] + 0.03 * (1 - Math.abs(t - 1.2) / 0.2));
            m.veg[i] = 0;
            m.cinza[i] = 90;
        } else if (!ehAgua(m.bioma[i]) && m.veg[i] > 0.05) {
            acenderFogo(m, i);
        }
        mudou.push(i);
    });
    for (const i of mudou) {
        const abaixo = m.elev[i] < m.nivelMar;
        if (abaixo && !ehAgua(m.bioma[i])) {
            m.bioma[i] = B.LAGO;
            m.fluxo[i] = 1;
            m.elev[i] = m.nivelMar;
        }
        m.tempBase[i] = tempNormal(m, i);
    }
    for (const i of mudou) if (!ehAgua(m.bioma[i])) m.bioma[i] = classificarTile(m, i);
    for (const c of chunksNoRaio(m, x, y, r * 2.2)) m.t.sujoTerreno.add(c);
    matarNoRaio(m, x, y, r * 1.5, -1, CAUSA.METEORO);
    danoCidades(m, x, y, r * 1.5, 0.9, "Um meteoro");
    m.clima.inverno += 3;
    m.t.sujoAgua = true;
}

/** Chama f para cada tile dentro do raio (com a distância ao centro). */
export function porRaio(m: Mundo, x: number, y: number, r: number, f: (i: number, d: number) => void) {
    const x0 = Math.max(0, Math.floor(x - r)), x1 = Math.min(m.W - 1, Math.ceil(x + r));
    const y0 = Math.max(0, Math.floor(y - r)), y1 = Math.min(m.H - 1, Math.ceil(y + r));
    for (let yy = y0; yy <= y1; yy++) {
        for (let xx = x0; xx <= x1; xx++) {
            const d = Math.hypot(xx - x, yy - y);
            if (d <= r) f(yy * m.W + xx, d);
        }
    }
}

export function chunksNoRaio(m: Mundo, x: number, y: number, r: number): number[] {
    const out: number[] = [];
    const cx0 = Math.max(0, Math.floor((x - r) / CHUNK)), cx1 = Math.min(m.CW - 1, Math.floor((x + r) / CHUNK));
    const cy0 = Math.max(0, Math.floor((y - r) / CHUNK)), cy1 = Math.min(m.CH - 1, Math.floor((y + r) / CHUNK));
    for (let cy = cy0; cy <= cy1; cy++) for (let cx = cx0; cx <= cx1; cx++) out.push(cy * m.CW + cx);
    return out;
}

// #endregion

// #region 6. Vida (espécies, indivíduos, populações agregadas e genes)

export const GENES_BASE: Genes = { vel: 1, tam: 1, visao: 1, fert: 1, temp: 0 };
export const LIMITES_GENES: Record<keyof Genes, [number, number]> = {
    vel: [0.4, 2.5], tam: [0.4, 2.5], visao: [0.4, 2.5], fert: [0.3, 3], temp: [-25, 25],
};
const GENES_MULT = ["vel", "tam", "visao", "fert"] as const;

function limitarGenes(g: Genes): Genes {
    for (const k of Object.keys(LIMITES_GENES) as (keyof Genes)[]) {
        const v = g[k];
        g[k] = isFinite(v) ? clamp(v, LIMITES_GENES[k][0], LIMITES_GENES[k][1]) : GENES_BASE[k];
    }
    return g;
}

/** Genes de um filhote: média dos pais mais uma mutação pequena (Regras > Mutação). */
function genesFilho(rng: Aleatorio, a: Genes, b: Genes, mut: number): Genes {
    const g = { ...GENES_BASE };
    for (const k of GENES_MULT) g[k] = ((a[k] + b[k]) / 2) * (1 + rng.normal() * 0.05 * mut);
    g.temp = (a.temp + b.temp) / 2 + rng.normal() * 0.6 * mut;
    return limitarGenes(g);
}

/** Sorteia genes ao redor de uma média (ao tirar indivíduos de uma população agregada). */
function genesVariados(rng: Aleatorio, media: Genes, sd = 0.06): Genes {
    const g = { ...GENES_BASE };
    for (const k of GENES_MULT) g[k] = media[k] * (1 + rng.normal() * sd);
    g.temp = media.temp + rng.normal() * sd * 20;
    return limitarGenes(g);
}

/** De 0 a 1: quanto a temperatura faz bem. Bichos maiores aguentam melhor o frio e pior o calor. */
export function aptidaoTemp(esp: Especie, g: Genes, T: number): number {
    let d = T - (esp.tempIdeal + g.temp);
    if (d < 0) d = Math.min(0, d + (g.tam - 1) * 6);
    else d += Math.max(0, (g.tam - 1) * 3);
    return Math.exp(-(d * d) / (2 * esp.tolerancia * esp.tolerancia));
}

/** Energia que uma presa rende para um predador (0 a 1). */
function ganhoPresa(pred: Especie, massaPresa: number) {
    return Math.min(1, massaPresa / (pred.massa * 0.15));
}

/** Chance de uma caçada dar certo: presas grandes e rápidas são mais difíceis. */
function chanceCaca(pred: Especie, gp: Genes, presa: Especie, gq: Genes) {
    const massa = Math.pow(Math.min(1, (pred.massa * gp.tam * 2) / (presa.massa * gq.tam)), 0.7);
    const vel = clamp((pred.vel * gp.vel) / (presa.vel * gq.vel), 0.5, 1.5);
    const corpo = clamp(pred.ataque / presa.defesa, 0.35, 2.2) * (1 + 0.4 * (esperteza(pred) - esperteza(presa)));
    return Math.min(0.9, 0.5 * massa * vel * corpo);
}

const RESERVA = BIOMAS.map((b) => 0.15 * b.K);

/** Parte da vegetação que os animais não alcançam (raízes, sementes): 15% do máximo do bioma. */
export function reservaVeg(b: number) {
    return RESERVA[b];
}

/** O habitat da espécie rende mais comida; fora dele, bem menos. */
function habitatMult(esp: Especie, b: number) {
    return esp.habitat.includes(b) ? 1.2 : 0.8;
}

export function novoAgente(m: Mundo, e: number, x: number, y: number, g: Genes, idade: number, rng: Aleatorio): Agente {
    const esp = m.especies[e];
    const a: Agente = {
        id: m.proximoId++, e, x, y, dir: rng.entre(0, Math.PI * 2), idade, energia: 0.8, saude: 1, sede: 0.2, doenca: 0,
        imune: 0, cria: rng.entre(0, esp.intervaloRepro * 0.5), estado: EST.VAGANDO, alvo: -1, persegue: 0, cansa: 0, reserva: 0, sexo: rng.int(2), geracao: 0,
        filhos: 0, nasc: m.passo, g, causa: CAUSA.VELHICE,
    };
    m.agentes.push(a);
    m.t.porId.set(a.id, a);
    return a;
}

function contarMorte(m: Mundo, e: number, causa: number, n: number) {
    if (n <= 0) return;
    m.hoje.mort[e] += n;
    m.mes.mort[e] += n;
    m.total.mort[e] += n;
    m.mes.causas[e][causa] += n;
    m.total.causas[e][causa] += n;
}

function contarNascimento(m: Mundo, e: number, n: number) {
    if (n <= 0) return;
    m.hoje.nasc[e] += n;
    m.mes.nasc[e] += n;
    m.total.nasc[e] += n;
}

export function morrer(m: Mundo, a: Agente, causa: number) {
    if (a.saude <= -1) return;
    a.saude = -1;
    a.causa = causa;
    m.t.porId.delete(a.id);
    contarMorte(m, a.e, causa, 1);
}

/** Tira o agente da simulação sem contar como morte (quando ele vira parte de uma população agregada). */
function sumir(m: Mundo, a: Agente) {
    a.saude = -2;
    m.t.porId.delete(a.id);
}

export function poolDe(m: Mundo, e: number, c: number, criar = true): Pool | null {
    let p = m.pools[e][c];
    if (!p && criar) {
        p = { n: 0, g: { ...GENES_BASE }, inf: 0 };
        m.pools[e][c] = p;
    }
    return p;
}

/** Soma um grupo a uma população agregada, misturando as médias dos genes. */
function juntarNoPool(p: Pool, n: number, g: Genes, inf = 0) {
    const t = p.n + n;
    if (t <= 0) return;
    for (const k of Object.keys(GENES_BASE) as (keyof Genes)[]) p.g[k] = (p.g[k] * p.n + g[k] * n) / t;
    p.inf = (p.inf * p.n + inf * n) / t;
    p.n = t;
}

export function populacao(m: Mundo, e: number) {
    let n = 0;
    for (const a of m.agentes) if (a.e === e && a.saude > 0) n++;
    let pool = 0;
    for (const p of m.pools[e]) if (p) pool += p.n;
    return { ind: n, agr: pool, total: n + pool };
}

/** Monta a grade espacial (células de 8x8 tiles) e conta os indivíduos por chunk. */
function montarGrade(m: Mundo) {
    const t = m.t;
    const n = m.agentes.length;
    const NC = m.CW * m.CH, NE = m.especies.length;
    const cel = new Int32Array(n);
    t.gradeIni.fill(0);
    if (t.gradeLista.length < n) t.gradeLista = new Int32Array(Math.max(64, n * 2));
    if (t.indChunk.length !== NE * NC) t.indChunk = new Int32Array(NE * NC);
    else t.indChunk.fill(0);
    t.contInd = new Array(NE).fill(0);
    for (let k = 0; k < n; k++) {
        const a = m.agentes[k];
        const c = clamp(a.y >> 3, 0, t.GH - 1) * t.GW + clamp(a.x >> 3, 0, t.GW - 1);
        cel[k] = c;
        t.gradeIni[c + 1]++;
        if (a.saude > 0) {
            t.indChunk[a.e * NC + chunkDe(m, a.x | 0, a.y | 0)]++;
            t.contInd[a.e]++;
        }
    }
    for (let c = 0; c < t.GW * t.GH; c++) t.gradeIni[c + 1] += t.gradeIni[c];
    const pos = t.gradeIni.slice(0, t.GW * t.GH);
    for (let k = 0; k < n; k++) t.gradeLista[pos[cel[k]]++] = k;
    const umPorUm = m.especies.reduce((s, x, e) => s + (x.modo === "individual" && t.contInd[e] > 0 ? 1 : 0), 0);
    t.limInd = Math.floor(Math.min(m.regras.limiteIndividuos, (m.regras.limiteIndividuos * 3) / Math.max(1, umPorUm)));
    if (!t.sujoEsp && t.presasIdx.length === NE) return;
    t.sujoEsp = false;
    t.rivais = m.especies.map((s, e) => m.especies.map((q, k): [number, number] => [k, k === e ? 0 : semelhanca(s, q)]).filter(([, v]) => v > 0.05));
    t.prato = new Float32Array(NE * NE);
    for (let e = 0; e < NE; e++) for (let q = 0; q < NE; q++) {
        const s = m.especies[e], o = m.especies[q];
        t.prato[e * NE + q] = !s.geracao && !o.geracao ? 1 : 0.12 + 1.4 * semelhanca(s, o);
    }
    t.presasIdx = m.especies.map((s) => s.presas.map((id) => m.especies.findIndex((q) => q.id === id)).filter((q) => q >= 0));
    t.predIdx = m.especies.map((_, e) => m.especies.map((_, q) => q).filter((q) => t.presasIdx[q].includes(e)));
}

/** Chama f para cada agente vivo a até r tiles de (x, y). */
function vizinhos(m: Mundo, x: number, y: number, r: number, f: (a: Agente, d2: number) => void) {
    const t = m.t;
    const gx0 = clamp((x - r) >> 3, 0, t.GW - 1), gx1 = clamp((x + r) >> 3, 0, t.GW - 1);
    const gy0 = clamp((y - r) >> 3, 0, t.GH - 1), gy1 = clamp((y + r) >> 3, 0, t.GH - 1);
    const r2 = r * r;
    for (let gy = gy0; gy <= gy1; gy++) {
        for (let gx = gx0; gx <= gx1; gx++) {
            const c = gy * t.GW + gx;
            for (let k = t.gradeIni[c]; k < t.gradeIni[c + 1]; k++) {
                const a = m.agentes[t.gradeLista[k]];
                if (!a || a.saude <= 0) continue;
                const dx = a.x - x, dy = a.y - y, d2 = dx * dx + dy * dy;
                if (d2 <= r2) f(a, d2);
            }
        }
    }
}

/** Anda na direção a.dir, desviando de oceano e lago. */
function mover(m: Mundo, a: Agente, dist: number) {
    if (dist <= 0) return;
    const { W, H } = m;
    const b0 = m.bioma[(a.y | 0) * W + (a.x | 0)];
    const voa = m.especies[a.e].partes.includes("asas");
    dist /= Math.sqrt(voa || BIOMAS[b0].custo >= 99 ? 1 : BIOMAS[b0].custo);
    const desvios = [0, 0.7, -0.7, 1.5, -1.5, Math.PI];
    for (const dv of desvios) {
        const ang = a.dir + dv;
        let nx = a.x + Math.cos(ang) * dist, ny = a.y + Math.sin(ang) * dist;
        if (nx < 0 || nx >= W || ny < 0 || ny >= H) continue;
        nx = clamp(nx, 0, W - 0.001);
        ny = clamp(ny, 0, H - 0.001);
        if (!voa && bloqueia(m.bioma[(ny | 0) * W + (nx | 0)])) continue;
        a.x = nx;
        a.y = ny;
        a.dir = ang;
        return;
    }
    a.dir += Math.PI * 0.5;
}

function rumo(a: Agente, x: number, y: number) {
    a.dir = Math.atan2(y - a.y, x - a.x);
}

/** Há água parada (poças, orvalho) no chunk? Acontece quando o solo está bem úmido. */
function temPoca(m: Mundo, c: number) {
    return m.umidChunk[c] > 0.5;
}

/**
 * Chunk com a maior nota a até 2 chunks de distância (os mais longe valem um pouco menos). Usado para
 * procurar comida, água ou presas fora do alcance da visão.
 */
function melhorChunk(m: Mundo, c: number, nota: (v: number) => number): number {
    const cx = c % m.CW, cy = (c / m.CW) | 0;
    let melhor = c, mn = nota(c);
    for (let dy = -2; dy <= 2; dy++) {
        for (let dx = -2; dx <= 2; dx++) {
            const nx = cx + dx, ny = cy + dy;
            if ((!dx && !dy) || nx < 0 || ny < 0 || nx >= m.CW || ny >= m.CH) continue;
            const v = ny * m.CW + nx;
            if (!m.terraChunk[v]) continue;
            const n = nota(v) * Math.pow(0.85, Math.max(Math.abs(dx), Math.abs(dy)));
            if (n > mn) { mn = n; melhor = v; }
        }
    }
    return melhor;
}

function irParaChunk(m: Mundo, a: Agente, alvo: number, rng: Aleatorio) {
    const x = (alvo % m.CW) * CHUNK + CHUNK / 2, y = ((alvo / m.CW) | 0) * CHUNK + CHUNK / 2;
    rumo(a, x, y);
    a.dir += rng.normal() * 0.35;
}

/** Um passo (6 horas) de um indivíduo: gastar energia, sofrer, decidir e agir. */
function agir(m: Mundo, a: Agente, rng: Aleatorio, diaAno: number, fase: number) {
    const esp = m.especies[a.e], g = a.g, R = m.regras;
    const dt = 1 / PASSOS_DIA;
    const ti = (a.y | 0) * m.W + (a.x | 0);
    const c = chunkDe(m, a.x | 0, a.y | 0);
    const T = temperatura(m, ti, diaAno);
    const dorme = esp.noturno ? fase === 2 : fase === 0;
    // Gastos e sofrimentos
    let custo = esp.metabolismo * dt * (0.55 + 0.45 * g.vel * g.vel) * Math.pow(g.tam, 0.75) * (0.9 + 0.1 * g.visao);
    if (dorme) custo *= 0.6;
    a.energia -= custo;
    a.idade += dt;
    a.cria -= dt;
    if (a.imune > 0) a.imune -= dt;
    if (a.cansa > 0) a.cansa--;
    if (a.reserva > 0) a.reserva = a.reserva > 0.01 ? a.reserva * 0.99 : 0;
    const apt = aptidaoTemp(esp, g, T);
    if (apt < 0.45) {
        a.saude -= (0.45 - apt) * 0.05;
        a.energia -= (0.45 - apt) * 0.02;
        a.causa = T < esp.tempIdeal + g.temp ? CAUSA.FRIO : CAUSA.CALOR;
    }
    if (esp.sede > 0) a.sede += esp.sede * dt * (1 + Math.max(0, T - 25) / 15);
    if (a.doenca > 0) {
        a.saude -= 0.035;
        a.causa = CAUSA.DOENCA;
        a.doenca -= dt;
        if (a.doenca <= 0) { a.doenca = 0; a.imune = 120; }
        vizinhos(m, a.x, a.y, 1.5, (b) => {
            if (b !== a && b.e === a.e && b.doenca <= 0 && b.imune <= 0 && rng.chance(0.12)) b.doenca = 20;
        });
        const p = m.pools[a.e][c];
        if (p && p.n >= 1) p.inf = Math.min(1, p.inf + 0.002);
    } else if (a.imune <= 0 && R.doencas) {
        const p = m.pools[a.e][c];
        if (p && p.inf > 0 && rng.chance(p.inf * 0.02)) a.doenca = 20;
    }
    if (m.fogo[ti] > 0) {
        a.saude -= 0.5;
        a.causa = CAUSA.FOGO;
    }
    if (a.energia <= 0) {
        a.energia = 0;
        a.saude -= 0.08;
        a.causa = CAUSA.FOME;
    }
    if (a.sede >= 1) {
        a.sede = 1;
        a.saude -= 0.04;
        a.causa = CAUSA.SEDE;
    } else if (a.energia > 0.3 && apt >= 0.45 && a.doenca <= 0) {
        a.saude = Math.min(1, a.saude + 0.02);
    }
    // Envelhecimento (risco que cresce com a idade, curva de Weibull)
    const lam = esp.vidaMedia * 1.1;
    const risco = ((4 / lam) * Math.pow(a.idade / lam, 3) + 0.00005) * dt * R.mortalidade;
    if (rng.chance(risco)) a.causa = CAUSA.VELHICE, a.saude = 0;
    if (a.saude <= 0) {
        morrer(m, a, a.causa);
        return;
    }
    const vel = esp.vel * g.vel * (0.5 + 0.5 * a.saude);
    const visao = esp.visao * g.visao;
    // 1. Fugir de predadores (do que está perseguindo este animal, ou de qualquer um muito perto) e do fogo
    const preds = m.t.predIdx[a.e];
    if (preds.length) {
        let perto: Agente | null = null, menor = Infinity;
        const fuga = Math.min(visao, 3 + visao * 0.4);
        vizinhos(m, a.x, a.y, fuga, (b, d2) => {
            if (d2 < menor && preds.includes(b.e) && (d2 < 6 || (b.estado === EST.CACANDO && b.alvo === a.id))) { menor = d2; perto = b; }
        });
        if (perto) {
            const p = perto as Agente;
            rumo(a, 2 * a.x - p.x, 2 * a.y - p.y);
            a.dir += rng.normal() * 0.3;
            mover(m, a, vel * 1.1);
            a.estado = EST.FUGINDO;
            a.alvo = p.id;
            return;
        }
    }
    if (m.fogo[ti] > 0) {
        a.dir += Math.PI + rng.normal();
        mover(m, a, vel * 1.2);
        a.estado = EST.FUGINDO;
        a.alvo = -1;
        return;
    }
    if (a.estado !== EST.CACANDO) a.alvo = -1;
    // 2. Beber (as plantas também matam a sede: com comida aqui, comer vem primeiro)
    const comivelAqui = esp.dieta !== "carnivoro" && esp.ganhoVeg > 0 ? m.veg[ti] - reservaVeg(m.bioma[ti]) : 0;
    if (esp.sede > 0 && a.sede > 0.5 && !dorme && !(comivelAqui > 0.05 && a.energia < 0.9 && a.sede < 0.95)) {
        if (m.distAgua[ti] <= 1 || m.umid[ti] >= 0.55 || temPoca(m, c)) {
            a.sede = 0;
            a.estado = EST.BEBENDO;
            return;
        }
        a.estado = EST.BUSCA_AGUA;
        const d0 = m.distAgua[ti];
        if (d0 < 65535) {
            const x = a.x | 0, y = a.y | 0;
            let bx = x, by = y, bd = d0;
            const op = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]];
            for (const [dx, dy] of op) {
                const nx = x + dx, ny = y + dy;
                if (nx < 0 || ny < 0 || nx >= m.W || ny >= m.H) continue;
                const dd = m.distAgua[ny * m.W + nx];
                if (dd < bd) { bd = dd; bx = nx; by = ny; }
            }
            rumo(a, bx + 0.5, by + 0.5);
            mover(m, a, vel);
        } else {
            const alvo = melhorChunk(m, c, (v) => Math.max(m.aguaChunk[v], m.umidChunk[v]));
            if (alvo !== c) irParaChunk(m, a, alvo, rng);
            else a.dir += rng.normal() * 0.2;
            mover(m, a, vel);
        }
        return;
    }
    // 3. Comer
    const fome = esp.dieta === "herbivoro" ? a.energia < 0.8 || (a.sede > 0.5 && comivelAqui > 0.05 && a.energia < 0.9) : a.energia < 0.7;
    if (fome && a.reserva > 0.05) {
        const q = Math.min(a.reserva, 1 - a.energia);
        a.energia += q;
        a.reserva -= q;
        a.estado = EST.COMENDO;
        return;
    }
    if (fome && !dorme) {
        if (esp.dieta !== "herbivoro" && cacar(m, a, esp, vel, visao, c, rng)) return;
        if (esp.dieta !== "carnivoro" && esp.ganhoVeg > 0) {
            const v = m.veg[ti];
            const comivel = v - reservaVeg(m.bioma[ti]);
            if (comivel > 0.02) {
                const necessidade = esp.metabolismo / esp.ganhoVeg;
                const mordida = Math.min(comivel * 0.6, 3.5 * necessidade * dt * g.tam);
                m.veg[ti] = v - mordida;
                a.energia = Math.min(1, a.energia + mordida * esp.ganhoVeg * habitatMult(esp, m.bioma[ti]) / Math.pow(g.tam, 0.25));
                a.sede = Math.max(0, a.sede - mordida * 2.5);
                a.estado = EST.COMENDO;
                return;
            }
            let bx = a.x, by = a.y, bs = comivel;
            for (let k = 0; k < 8; k++) {
                const ang = rng.entre(0, Math.PI * 2), r = rng.entre(1, visao * 2);
                const nx = a.x + Math.cos(ang) * r, ny = a.y + Math.sin(ang) * r;
                if (nx < 0 || ny < 0 || nx >= m.W || ny >= m.H) continue;
                const j = (ny | 0) * m.W + (nx | 0);
                if (bloqueia(m.bioma[j])) continue;
                const s = (m.veg[j] - reservaVeg(m.bioma[j])) * habitatMult(esp, m.bioma[j]) ** 3 - r * 0.01;
                if (s > bs) { bs = s; bx = nx; by = ny; }
            }
            if (bs > 0.1 && (bx !== a.x || by !== a.y)) rumo(a, bx, by);
            else {
                const alvo = melhorChunk(m, c, (k) => (m.vegChunk[k] / Math.max(1, m.terraChunk[k])) * habitatMult(esp, m.domChunk[k]) ** 3);
                if (alvo !== c) irParaChunk(m, a, alvo, rng);
                else a.dir += rng.normal() * 0.6;
            }
            mover(m, a, vel);
            a.estado = EST.BUSCA_COMIDA;
            return;
        }
        const alvo = melhorChunk(m, c, (k) => presasNoChunk(m, a.e, k) / Math.max(1, m.terraChunk[k]));
        if (alvo !== c) irParaChunk(m, a, alvo, rng);
        else a.dir += rng.normal() * 0.4;
        mover(m, a, vel * 0.9);
        a.estado = EST.BUSCA_COMIDA;
        return;
    }
    // 4. Reproduzir (só se a vizinhança não está lotada: cada espécie tem um território)
    if (a.sexo === 0 && !dorme && a.idade >= esp.maturidade && a.cria <= 0 && a.energia > 0.55 && !lotado(m, a, esp, visao * 2)) {
        let par: Agente | null = null, menor = Infinity;
        vizinhos(m, a.x, a.y, visao * 2, (b, d2) => {
            if (b.e === a.e && b.sexo === 1 && b.idade >= esp.maturidade && d2 < menor) { menor = d2; par = b; }
        });
        const pool = m.pools[a.e][c];
        let gPai: Genes | null = null, geracao = a.geracao;
        if (par) {
            gPai = (par as Agente).g;
            geracao = Math.max(geracao, (par as Agente).geracao);
        } else if (pool && pool.n >= 2) {
            gPai = pool.g;
        }
        if (gPai) {
            nascer(m, a, gPai, geracao, c, rng);
            return;
        }
        a.estado = EST.BUSCA_PAR;
        let alvo: Agente | null = null;
        menor = Infinity;
        vizinhos(m, a.x, a.y, visao * 4, (b, d2) => {
            if (b.e === a.e && b.sexo === 1 && d2 < menor) { menor = d2; alvo = b; }
        });
        if (alvo) rumo(a, (alvo as Agente).x, (alvo as Agente).y);
        else a.dir += rng.normal() * 0.3;
        mover(m, a, vel * 0.8);
        return;
    }
    // 5. Dormir ou vagar
    if (dorme) {
        a.estado = EST.DESCANSANDO;
        return;
    }
    let perto: Agente | null = null, menor = Infinity;
    vizinhos(m, a.x, a.y, visao * 2, (b, d2) => {
        if (b !== a && b.e === a.e && d2 < menor) { menor = d2; perto = b; }
    });
    if (perto && menor > 25) rumo(a, (perto as Agente).x, (perto as Agente).y);
    a.dir += rng.normal() * 0.5;
    manterHabitat(m, a, esp, vel * 0.45, visao, rng);
    mover(m, a, vel * 0.45);
    a.estado = EST.VAGANDO;
}

function emHabitat(m: Mundo, esp: Especie, x: number, y: number) {
    if (x < 0 || y < 0 || x >= m.W || y >= m.H) return false;
    return esp.habitat.includes(m.bioma[(y | 0) * m.W + (x | 0)]);
}

/**
 * Quem passeia tende a ficar no próprio habitat: se o próximo passo sai dele, tenta outra direção; se já está
 * fora, procura o habitat por perto e vai para lá.
 */
function manterHabitat(m: Mundo, a: Agente, esp: Especie, passo: number, visao: number, rng: Aleatorio) {
    if (!esp.habitat.length) return;
    const aqui = emHabitat(m, esp, a.x, a.y);
    const r = aqui ? Math.max(1, passo * 2) : visao;
    if (aqui && emHabitat(m, esp, a.x + Math.cos(a.dir) * r, a.y + Math.sin(a.dir) * r)) return;
    for (let k = 0; k < 8; k++) {
        const ang = aqui ? a.dir + rng.normal() * 1.5 : rng.entre(0, Math.PI * 2);
        if (emHabitat(m, esp, a.x + Math.cos(ang) * r, a.y + Math.sin(ang) * r)) {
            a.dir = ang;
            return;
        }
    }
}

function nascer(m: Mundo, mae: Agente, gPai: Genes, geracao: number, c: number, rng: Aleatorio) {
    const esp = m.especies[mae.e], R = m.regras;
    const filhotes = rng.poisson(esp.ninhada * mae.g.fert * R.reproducao * clamp(mae.energia, 0.5, 1));
    mae.cria = esp.intervaloRepro / mae.g.fert;
    mae.energia -= 0.12 * Math.sqrt(Math.max(1, filhotes)) * Math.sqrt(mae.g.fert);
    if (filhotes <= 0) return;
    const pool = esp.modo === "agregado" ? poolDe(m, mae.e, c) : null;
    for (let k = 0; k < filhotes; k++) {
        const g = genesFilho(rng, mae.g, gPai, R.mutacao);
        if (esp.modo === "individual" && m.t.contInd[mae.e] < m.t.limInd) {
            const f = novoAgente(m, mae.e, clamp(mae.x + rng.entre(-0.5, 0.5), 0, m.W - 0.01), clamp(mae.y + rng.entre(-0.5, 0.5), 0, m.H - 0.01), g, 0, rng);
            f.energia = 0.6;
            f.geracao = geracao + 1;
            f.cria = esp.maturidade;
            m.t.contInd[mae.e]++;
        } else {
            juntarNoPool(pool ?? poolDe(m, mae.e, c)!, 1, g);
        }
    }
    mae.filhos += filhotes;
    contarNascimento(m, mae.e, filhotes);
}

/** Há mais indivíduos da espécie num raio r do que a densidade máxima dela permite? */
function lotado(m: Mundo, a: Agente, esp: Especie, r: number) {
    const limite = Math.max(4, esp.densidadeMax * Math.PI * r * r);
    let n = 0;
    vizinhos(m, a.x, a.y, r, (b) => { if (b.e === a.e || m.t.rivais[a.e].some(([q, s]) => q === b.e && s > 0.4)) n++; });
    return n > limite;
}

/**
 * O caçador come a presa até se saciar. Se sobra carne (presa grande), os da mesma espécie por perto que estão
 * com fome comem o resto, como uma alcateia dividindo a caça.
 */
function comerPresa(m: Mundo, a: Agente, esp: Especie, massaPresa: number, sede: number) {
    let resto = massaPresa / (esp.massa * 0.15);
    const come = (b: Agente) => {
        const q = Math.min(1 - b.energia, resto);
        b.energia += q;
        resto -= q;
        b.sede = Math.max(0, b.sede - sede);
    };
    come(a);
    if (resto >= 0.05) {
        vizinhos(m, a.x, a.y, esp.visao * a.g.visao, (b) => {
            if (resto >= 0.05 && b !== a && b.e === a.e && b.energia < 0.9) come(b);
        });
    }
    if (resto > 0) a.reserva = Math.min(5, a.reserva + resto);
}

/**
 * Tenta caçar. Compara as opções pelo que rendem (chance de sucesso x energia da presa, descontando a
 * distância): perseguir uma presa individual à vista ou procurar presas das populações agregadas do chunk.
 * Perseguição que não dá certo em 10 passos é abandonada, e o predador descansa da caçada um tempo.
 */
function cacar(m: Mundo, a: Agente, esp: Especie, vel: number, visao: number, c: number, rng: Aleatorio): boolean {
    const presas = m.t.presasIdx[a.e];
    if (!presas.length) return false;
    let alvo: Agente | null = null, valorAlvo = 0;
    if (a.cansa <= 0) {
        vizinhos(m, a.x, a.y, visao, (b, d2) => {
            if (!presas.includes(b.e)) return;
            const pe = m.especies[b.e];
            const ch = chanceCaca(esp, a.g, pe, b.g) * (b.saude < 0.5 ? 1.5 : 1);
            if (ch < 0.2) return;
            const v = (ch * ganhoPresa(esp, pe.massa * b.g.tam)) / (1 + Math.sqrt(d2) * 0.25);
            if (v > valorAlvo) { valorAlvo = v; alvo = b; }
        });
    }
    const terra = Math.max(1, m.terraChunk[c]);
    let poolQ = -1, valorPool = 0, encontro = 0;
    for (const q of presas) {
        const p = m.pools[q][c];
        if (!p || p.n < 1) continue;
        const enc = 1 - Math.exp(-2 * visao * (p.n / terra));
        const pe = m.especies[q];
        const v = enc * chanceCaca(esp, a.g, pe, p.g) * ganhoPresa(esp, pe.massa * p.g.tam);
        if (v > valorPool) { valorPool = v; poolQ = q; encontro = enc; }
    }
    if (poolQ >= 0 && valorPool >= valorAlvo) {
        a.persegue = 0;
        if (!rng.chance(encontro)) return false;
        a.estado = EST.CACANDO;
        a.alvo = -1;
        const p = m.pools[poolQ][c]!, pe = m.especies[poolQ];
        if (rng.chance(chanceCaca(esp, a.g, pe, p.g))) {
            p.n -= 1;
            contarMorte(m, poolQ, CAUSA.PREDACAO, 1);
            comerPresa(m, a, esp, pe.massa * p.g.tam, 0.15);
        }
        return true;
    }
    if (!alvo) return false;
    const p = alvo as Agente;
    a.persegue = a.alvo === p.id ? a.persegue + 1 : 0;
    if (a.persegue > 10) {
        a.persegue = 0;
        a.cansa = 8;
        a.alvo = -1;
        return false;
    }
    rumo(a, p.x, p.y);
    mover(m, a, Math.min(vel * 1.15, Math.hypot(p.x - a.x, p.y - a.y)));
    a.estado = EST.CACANDO;
    a.alvo = p.id;
    if (Math.hypot(p.x - a.x, p.y - a.y) < 1.2) {
        const pe = m.especies[p.e];
        if (rng.chance(chanceCaca(esp, a.g, pe, p.g) * (p.saude < 0.5 ? 1.5 : 1))) {
            morrer(m, p, CAUSA.PREDACAO);
            comerPresa(m, a, esp, pe.massa * p.g.tam, 0.25);
            a.persegue = 0;
            a.alvo = -1;
        }
    }
    return true;
}

function passoAgentes(m: Mundo, rng: Aleatorio) {
    const d = dataDe(m.passo);
    const fase = m.passo % PASSOS_DIA;
    const n = m.agentes.length;
    for (let k = 0; k < n; k++) {
        const a = m.agentes[k];
        if (a.saude <= 0) continue;
        agir(m, a, rng, d.diaAno, fase);
    }
    m.agentes = m.agentes.filter((a) => a.saude > 0);
}

/** Agentes vivos de uma espécie dentro de um chunk (usa a grade). */
function agentesNoChunk(m: Mundo, c: number, e: number): Agente[] {
    const out: Agente[] = [];
    const x0 = (c % m.CW) * CHUNK, y0 = ((c / m.CW) | 0) * CHUNK;
    vizinhos(m, x0 + CHUNK / 2, y0 + CHUNK / 2, CHUNK * 0.75, (a) => {
        if (a.e === e && a.x >= x0 && a.x < x0 + CHUNK && a.y >= y0 && a.y < y0 + CHUNK) out.push(a);
    });
    return out;
}

/**
 * Um dia das populações agregadas de um chunk. Elas comem a vegetação do chunk, caçam (outras populações e
 * também indivíduos), nascem, morrem pelas condições do lugar, ficam doentes, mudam os genes médios e
 * migram para chunks vizinhos melhores.
 */
function atualizarPools(m: Mundo, c: number, fogoNoChunk: number, rng: Aleatorio) {
    const NE = m.especies.length, NC = m.CW * m.CH, R = m.regras;
    const terra = m.terraChunk[c];
    if (!terra) {
        for (let e = 0; e < NE; e++) {
            const p = m.pools[e][c];
            if (p && p.n > 0) migrarPool(m, e, c, p, p.n, rng, false);
            m.pools[e][c] = null;
        }
        return;
    }
    const T = m.tempChunk[c];
    const V = m.vegChunk[c];
    const aguaC = Math.max(m.aguaChunk[c], suave(0.12, 0.45, m.umidChunk[c]));
    const aguaPlantas = clamp((V / terra) * 3, 0, 1);
    const dom = m.domChunk[c];
    const cy = ((c / m.CW) | 0) * CHUNK + CHUNK / 2;
    const lat = latitude(m, Math.min(m.H - 1, cy));
    const sz = sazonal(dataDe(m.passo).diaAno) * (lat < 0 ? -1 : 1);
    const temporada = Math.abs(lat) < 0.2 ? 1 : 1 + 0.7 * sz;
    const fracFogo = fogoNoChunk / terra;
    // Herbívoros comem juntos a vegetação do chunk (só o que passa da reserva das raízes).
    let demanda = 0;
    const dem = new Array(NE).fill(0);
    for (let e = 0; e < NE; e++) {
        const p = m.pools[e][c], esp = m.especies[e];
        if (!p || p.n <= 0 || esp.dieta === "carnivoro" || esp.ganhoVeg <= 0) continue;
        dem[e] = p.n * (esp.metabolismo / esp.ganhoVeg) * p.g.tam * (esp.dieta === "onivoro" ? 0.5 : 1);
        demanda += dem[e];
    }
    const saciPlanta = new Array<number>(NE).fill(1);
    const x0 = (c % m.CW) * CHUNK, y0 = ((c / m.CW) | 0) * CHUNK;
    const x1 = Math.min(m.W, x0 + CHUNK), y1 = Math.min(m.H, y0 + CHUNK);
    const hist = new Array(BIOMAS.length).fill(0);
    const comivelB = new Array(BIOMAS.length).fill(0);
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
        const i = y * m.W + x, b = m.bioma[i];
        hist[b]++;
        comivelB[b] += Math.max(0, m.veg[i] - reservaVeg(b));
    }
    /** Fração da terra do chunk que é habitat da espécie. */
    const fracHabitat = (esp: Especie) => esp.habitat.reduce((s, b) => s + hist[b], 0) / terra;
    if (demanda > 0) {
        // As populações pastam mais no próprio habitat: coelhos comem o campo, não a floresta dos cervos.
        const peso = new Array(BIOMAS.length).fill(0);
        let alcance = 0;
        for (let b = 0; b < BIOMAS.length; b++) {
            if (!comivelB[b]) continue;
            for (let e = 0; e < NE; e++) if (dem[e] > 0) peso[b] += (dem[e] / demanda) * (m.especies[e].habitat.includes(b) ? 1 : 0.1);
            alcance += peso[b] * comivelB[b];
        }
        // Raízes e sementes sustentam uns poucos mesmo na pior seca, e a vida recomeça a partir deles
        const restos = R.evolucao > 0 ? V * 0.02 : 0;
        const A = alcance * 0.4 + restos;
        // Quem é parecido disputa as mesmas plantas; tamanhos e modos de vida diferentes comem partes diferentes
        // (capim, folhas altas, raízes), então várias espécies cabem no mesmo lugar.
        let comido = 0;
        for (let e = 0; e < NE; e++) {
            if (dem[e] <= 0) continue;
            let disputa = dem[e];
            for (let q = 0; q < NE; q++) if (q !== e && dem[q] > 0) disputa += dem[q] * m.t.prato[e * NE + q];
            // Barriga grande aproveita também as plantas duras, que os pequenos deixam
            const s = m.especies[e], Ae = A * (s.geracao ? clamp(Math.pow(s.massa / 2, 0.25), 0.4, 2.5) : 1);
            saciPlanta[e] = Ae > 0 ? Ae / (Ae + disputa) : 0;
            comido += dem[e] * saciPlanta[e];
        }
        if (comido > A) for (let e = 0; e < NE; e++) saciPlanta[e] *= A / comido;
        comido = Math.min(comido, alcance * 0.4);
        if (alcance > 0 && comido > 0) {
            const f = peso.map((w) => Math.max(0, 1 - (comido * w) / alcance));
            for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
                const i = y * m.W + x, b = m.bioma[i];
                const piso = reservaVeg(b);
                if (m.veg[i] > piso) m.veg[i] = piso + (m.veg[i] - piso) * f[b];
            }
            m.vegChunk[c] = V - comido;
        }
    }
    for (let e = 0; e < NE; e++) {
        const p = m.pools[e][c];
        if (!p || p.n <= 0) {
            m.pools[e][c] = null;
            continue;
        }
        const esp = m.especies[e];
        const antes = p.n;
        const ind = m.t.indChunk[e * NC + c] || 0;
        // Alimento
        let saci = esp.dieta === "carnivoro" ? 0 : saciPlanta[e] * (0.7 + 0.5 * fracHabitat(esp));
        let pressaoPred = 0;
        if (esp.dieta !== "herbivoro") {
            const presas = m.t.presasIdx[e];
            // Holling tipo II com várias presas. O tempo de manuseio vem da fome: uma presa que alimenta por
            // dois dias ocupa o predador por um dia, então ele não mata mais do que o dobro do que precisa.
            const ataque = (esp.geracao ? 7 : 4) * esp.vel * p.g.visao;
            const manuseio = presas.map((q) => clamp(ganhoPresa(esp, m.especies[q].massa) / (2 * esp.metabolismo), 0.1, 10));
            let ocupado = 0;
            const dens: number[] = [];
            presas.forEach((q, k) => {
                const pq = m.pools[q][c];
                const d = ((pq ? pq.n : 0) + (m.t.indChunk[q * NC + c] || 0)) / terra;
                dens.push(d);
                ocupado += ataque * manuseio[k] * d;
            });
            let energia = 0;
            presas.forEach((q, k) => {
                if (dens[k] <= 0) return;
                const pe = m.especies[q];
                const pq = m.pools[q][c];
                const tentativas = (p.n * ataque * dens[k]) / (1 + ocupado);
                let sucesso = chanceCaca(esp, p.g, pe, pq ? pq.g : GENES_BASE);
                if (esp.geracao || pe.geracao) {
                    // As últimas presas da região se escondem bem, e quem já comeu plantas caça com menos vontade
                    sucesso *= dens[k] / (dens[k] + 0.08 * pe.densidadeMax);
                    if (esp.dieta === "onivoro") sucesso *= 1 - 0.7 * clamp(saciPlanta[e], 0, 1);
                }
                let mortos = tentativas * sucesso;
                const nPool = pq ? pq.n : 0;
                const indQ = m.t.indChunk[q * NC + c] || 0;
                const parteInd = indQ / (nPool + indQ);
                let mortosInd = rng.poisson(mortos * parteInd);
                if (mortosInd > 0) {
                    const vitimas = agentesNoChunk(m, c, q);
                    mortosInd = Math.min(mortosInd, vitimas.length);
                    for (let v = 0; v < mortosInd; v++) morrer(m, vitimas[v], CAUSA.PREDACAO);
                }
                let mortosPool = Math.min(mortos * (1 - parteInd), nPool * 0.5);
                if (pq && mortosPool > 0) {
                    pq.n -= mortosPool;
                    contarMorte(m, q, CAUSA.PREDACAO, mortosPool);
                } else mortosPool = 0;
                mortos = mortosPool + mortosInd;
                energia += mortos * ganhoPresa(esp, pe.massa);
            });
            const sCarne = Math.min(1, energia / Math.max(1e-9, p.n * esp.metabolismo));
            saci = esp.dieta === "carnivoro" ? sCarne : Math.min(1, saci * (esp.geracao ? 0.75 : 0.6) + sCarne);
        }
        for (const q of m.t.predIdx[e]) {
            const pp = m.pools[q][c];
            pressaoPred += ((pp ? pp.n : 0) + (m.t.indChunk[q * NC + c] || 0)) / terra;
        }
        saci = clamp(saci * (1 + 0.25 * esperteza(esp)), 0, 1);
        const apt = aptidaoTemp(esp, p.g, T);
        const w = esp.sede > 0 ? Math.max(aguaC, esp.dieta === "carnivoro" ? Math.min(0.9, saci) : aguaPlantas) : 1;
        void dom;
        let lot = (p.n + ind) / (terra * esp.densidadeMax);
        // Espécies parecidas disputam o mesmo lugar
        for (const [q, s] of m.t.rivais[e]) {
            const pq = m.pools[q][c];
            lot += (s * ((pq ? pq.n : 0) + (m.t.indChunk[q * NC + c] || 0))) / (terra * m.especies[q].densidadeMax);
        }
        // Nascimentos
        const porCabeca = (0.5 * 0.6 * esp.ninhada * p.g.fert * R.reproducao) / esp.intervaloRepro;
        let nasc = p.n * porCabeca * Math.pow(saci, 1.5) * apt * w * temporada * Math.max(0, 1 - lot * 0.5);
        if (p.n < 2) nasc *= p.n / 2;
        nasc = Math.max(0, nasc * (1 + 0.2 * rng.normal()));
        // Bichos grandes gastam menos por quilo e aguentam mais tempo com fome
        const folego = clamp(esp.metabolismo / 0.3, 0.2, 1.3);
        // Mortes por causa
        const causas: [number, number][] = [
            [CAUSA.VELHICE, (R.mortalidade / esp.vidaMedia) * (1 + 0.5 * (p.g.fert - 1))],
            [CAUSA.FOME, 0.05 * folego * (1 - saci) * (1 - saci)],
            [CAUSA.SEDE, 0.03 * Math.max(0, 0.7 - w) ** 2 / 0.49],
            [T < esp.tempIdeal + p.g.temp ? CAUSA.FRIO : CAUSA.CALOR, 0.05 * Math.max(0, 0.6 - apt) ** 2 / 0.36],
            [CAUSA.LOTACAO, 0.02 * folego * lot * lot],
            [CAUSA.DOENCA, p.inf * 0.06],
            [CAUSA.FOGO, fracFogo * 0.5],
        ];
        let mortTot = 0, maior: number = CAUSA.VELHICE, maiorN = 0;
        for (const [causa, taxa] of causas) {
            const mm = Math.min(p.n, p.n * taxa * (1 + 0.2 * rng.normal()));
            if (mm > 0) {
                contarMorte(m, e, causa, mm);
                mortTot += mm;
                if (mm > maiorN) { maiorN = mm; maior = causa; }
            }
        }
        p.n = Math.max(0, p.n + nasc - mortTot);
        contarNascimento(m, e, nasc);
        // Genes médios: seleção pelo ambiente mais um pouco de mutação.
        if (p.n > 0 && nasc > 0) {
            const f = Math.min(1, nasc / p.n);
            const ideal = esp.tempIdeal + p.g.temp;
            p.g.temp += clamp(((T - ideal) / esp.tolerancia) * 0.15 * f, -0.2, 0.2) * R.mutacao;
            p.g.tam += (-0.02 * (1 - saci) + 0.01 * (1 - apt) * (T < ideal ? 1 : -1) - (R.evolucao > 0 ? 0.04 * (p.g.tam - 1) : 0)) * f * R.mutacao;
            p.g.vel += (0.03 * Math.min(1, pressaoPred * 5) - 0.005 * (1 - saci)) * f * R.mutacao;
            for (const k of GENES_MULT) p.g[k] *= 1 + rng.normal() * 0.01 * R.mutacao * Math.sqrt(f);
            limitarGenes(p.g);
        }
        // Doença (modelo SIR simples dentro do chunk)
        if (p.inf > 0) {
            const contato = Math.min(2, p.n / (terra * esp.densidadeMax * 0.5));
            p.inf = clamp(p.inf + 0.25 * contato * p.inf * (1 - p.inf) - 0.08 * p.inf, 0, 1);
            if (p.inf < 0.002) p.inf = 0;
        } else if (R.doencas && p.n > 20 && lot > 0.8 && rng.chance(0.0004 * R.frequenciaEventos * (lot - 0.8))) {
            p.inf = 0.03;
            avisar(m, "doenca" + esp.id, 90, "doenca", `Uma doença apareceu entre ${esp.plural.toLowerCase()} numa região superlotada.`, c);
        }
        if (p.n < 0.5) {
            contarMorte(m, e, maior, p.n);
            m.pools[e][c] = null;
            continue;
        }
        // Migração: sai mais gente quando falta comida, água, conforto ou espaço.
        if (p.n >= 2 && R.migracao > 0) {
            const vontade = 0.03 * R.migracao * (1 + 3 * (1 - saci) + 2 * (1 - w) + 2 * Math.max(0, lot - 1) + 2 * (1 - apt));
            const saem = Math.min(p.n * 0.5, p.n * vontade);
            const foi = migrarPool(m, e, c, p, saem, rng, true);
            if (foi > 40 && foi > antes * 0.25) {
                const motivo = saci < 0.5 ? "falta de comida" : w < 0.5 ? "falta de água" : apt < 0.5 ? (T < esp.tempIdeal ? "frio" : "calor") : "superlotação";
                avisar(m, "mig" + esp.id, 60, "migracao", `${Math.round(foi)} ${esp.plural.toLowerCase()} deixaram uma região por ${motivo}.`, c);
            }
        }
    }
}

/** Manda parte de uma população para os chunks vizinhos, mais para os melhores. Devolve quantos foram. */
function migrarPool(m: Mundo, e: number, c: number, p: Pool, quantos: number, rng: Aleatorio, escolher: boolean): number {
    const esp = m.especies[e];
    const cx = c % m.CW, cy = (c / m.CW) | 0;
    const viz: number[] = [];
    // Quem voa passa por cima da água até a próxima terra (no máximo 5 regiões adiante)
    const alcance = esp.partes.includes("asas") ? 5 : 1;
    for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
        for (let k = 1; k <= alcance; k++) {
            const x = cx + dx * k, y = cy + dy * k;
            if (x < 0 || y < 0 || x >= m.CW || y >= m.CH) break;
            const v = y * m.CW + x;
            if (k === 1 || m.terraChunk[v]) viz.push(v);
            if (m.terraChunk[v]) break;
        }
    }
    const NC = m.CW * m.CH;
    const pesos = viz.map((v) => {
        const t = m.terraChunk[v];
        if (!t) return 0;
        const veg = m.vegChunk[v] / t;
        const agua = esp.sede > 0 ? Math.max(0.15, m.aguaChunk[v]) : 1;
        const q = m.pools[e][v];
        const lot = ((q ? q.n : 0) + (m.t.indChunk[e * NC + v] || 0)) / (t * esp.densidadeMax);
        const comida = esp.dieta === "carnivoro" ? presasNoChunk(m, e, v) / t + 0.01 : veg * (esp.habitat.includes(m.domChunk[v]) ? 1.2 : 0.85) + 0.02;
        return (escolher ? comida * agua * aptidaoTemp(esp, p.g, m.tempChunk[v]) : 1) * (t / (CHUNK * CHUNK)) / (1 + lot);
    });
    const soma = pesos.reduce((s, v) => s + v, 0);
    if (soma <= 0 || quantos <= 0) return 0;
    let foi = 0;
    viz.forEach((v, k) => {
        const n = (quantos * pesos[k]) / soma;
        if (n <= 0) return;
        juntarNoPool(poolDe(m, e, v)!, n, p.g, p.inf);
        foi += n;
    });
    p.n -= foi;
    return foi;
}

/** Comida que um predador acharia no chunk: cada presa conta pela energia que rende. */
function presasNoChunk(m: Mundo, e: number, c: number) {
    const NC = m.CW * m.CH, esp = m.especies[e];
    let n = 0;
    for (const q of m.t.presasIdx[e]) {
        const p = m.pools[q][c];
        n += ((p ? p.n : 0) + (m.t.indChunk[q * NC + c] || 0)) * ganhoPresa(esp, m.especies[q].massa);
    }
    return n;
}

/** Tira k indivíduos de uma população agregada e passa a simular cada um. Devolve quantos saíram. */
export function individualizar(m: Mundo, e: number, c: number, k: number, rng: Aleatorio): number {
    const p = m.pools[e][c];
    if (!p) return 0;
    const esp = m.especies[e];
    k = Math.min(Math.floor(p.n), Math.floor(k));
    const x0 = (c % m.CW) * CHUNK, y0 = ((c / m.CW) | 0) * CHUNK;
    let feitos = 0;
    for (let n = 0; n < k; n++) {
        let i = -1;
        for (let t = 0; t < 30; t++) {
            const x = x0 + rng.int(Math.min(CHUNK, m.W - x0)), y = y0 + rng.int(Math.min(CHUNK, m.H - y0));
            const j = y * m.W + x;
            if (!bloqueia(m.bioma[j])) { i = j; if (m.veg[j] > 0.1) break; }
        }
        if (i < 0) break;
        const a = novoAgente(m, e, (i % m.W) + rng.proximo(), ((i / m.W) | 0) + rng.proximo(), genesVariados(rng, p.g), rng.entre(esp.maturidade * 0.3, esp.vidaMedia * 0.5), rng);
        a.energia = 0.7;
        if (p.inf > 0 && rng.chance(p.inf)) a.doenca = 15;
        feitos++;
    }
    p.n -= feitos;
    if (p.n < 0.5) m.pools[e][c] = null;
    return feitos;
}

/** Junta indivíduos às populações agregadas dos chunks onde estão. Devolve quantos foram juntados. */
export function agregar(m: Mundo, lista: Agente[]): number {
    let n = 0;
    for (const a of lista) {
        if (a.saude <= 0) continue;
        const c = chunkDe(m, a.x | 0, a.y | 0);
        juntarNoPool(poolDe(m, a.e, c)!, 1, a.g, a.doenca > 0 ? 1 : 0);
        sumir(m, a);
        n++;
    }
    m.agentes = m.agentes.filter((a) => a.saude > 0);
    return n;
}

/** Mata organismos num círculo (espécie e, ou todas com -1). Devolve quantos morreram. */
export function matarNoRaio(m: Mundo, x: number, y: number, r: number, e: number, causa: number, fracao = 1): number {
    let mortos = 0;
    for (const a of m.agentes) {
        if (a.saude > 0 && (e < 0 || a.e === e) && Math.hypot(a.x - x, a.y - y) <= r) {
            if (causa === CAUSA.REMOCAO) sumir(m, a), contarMorte(m, a.e, CAUSA.REMOCAO, 1);
            else morrer(m, a, causa);
            mortos++;
        }
    }
    m.agentes = m.agentes.filter((a) => a.saude > 0);
    for (const c of chunksNoRaio(m, x, y, r)) {
        const t = m.terraChunk[c];
        if (!t) continue;
        let dentro = 0;
        const x0 = (c % m.CW) * CHUNK, y0 = ((c / m.CW) | 0) * CHUNK;
        porRaio(m, x, y, r, (i) => {
            const tx = i % m.W, ty = (i / m.W) | 0;
            if (tx >= x0 && tx < x0 + CHUNK && ty >= y0 && ty < y0 + CHUNK && !ehAgua(m.bioma[i])) dentro++;
        });
        const f = Math.min(1, (dentro / t) * fracao);
        for (let k = 0; k < m.especies.length; k++) {
            if (e >= 0 && k !== e) continue;
            const p = m.pools[k][c];
            if (!p || f <= 0) continue;
            const q = p.n * f;
            p.n -= q;
            contarMorte(m, k, causa, q);
            mortos += q;
            if (p.n < 0.5) m.pools[k][c] = null;
        }
    }
    return mortos;
}

/** Solta organismos perto de (x, y). Devolve quantos foram criados ou uma mensagem de erro. */
export function soltar(m: Mundo, e: number, x: number, y: number, raio: number, qtd: number, modo: Modo, rng: Aleatorio): number | string {
    const esp = m.especies[e];
    qtd = Math.max(0, Math.floor(qtd));
    if (!qtd) return "Escolha uma quantidade maior que zero.";
    if (modo === "agregado") {
        const cs = chunksNoRaio(m, x, y, raio).filter((c) => m.terraChunk[c] > 0);
        if (!cs.length) return "Não há terra firme aqui.";
        for (const c of cs) juntarNoPool(poolDe(m, e, c)!, qtd / cs.length, GENES_BASE);
        contarNascimento(m, e, 0);
        return qtd;
    }
    const livres = Math.max(0, m.regras.limiteIndividuos - populacao(m, e).ind);
    const n = Math.min(qtd, livres);
    if (!n) return `Já há ${m.regras.limiteIndividuos} ${esp.plural.toLowerCase()} simulados um por um (o limite das Regras). Solte como população agregada.`;
    let criados = 0;
    for (let k = 0; k < n; k++) {
        for (let t = 0; t < 30; t++) {
            const ang = rng.entre(0, Math.PI * 2), r = Math.sqrt(rng.proximo()) * raio;
            const nx = x + Math.cos(ang) * r, ny = y + Math.sin(ang) * r;
            if (nx < 0 || ny < 0 || nx >= m.W || ny >= m.H) continue;
            if (bloqueia(m.bioma[(ny | 0) * m.W + (nx | 0)])) continue;
            const a = novoAgente(m, e, nx, ny, genesVariados(rng, GENES_BASE, 0.05), rng.entre(esp.maturidade, esp.vidaMedia * 0.5), rng);
            a.energia = 0.8;
            criados++;
            break;
        }
    }
    return criados || "Não há terra firme aqui.";
}

/** Coloca as espécies da condição inicial escolhida. */
function povoar(m: Mundo) {
    const rng = new Aleatorio(m.rng);
    for (const item of m.config.inicio.especies) {
        const e = m.especies.findIndex((s) => s.id === item.id);
        if (e < 0 || item.quantidade <= 0) continue;
        const esp = m.especies[e];
        montarGrade(m);
        if (item.modo === "individual") {
            const limite = Math.min(item.quantidade, m.regras.limiteIndividuos);
            const grupo = Math.max(2, Math.min(8, Math.round(4 + Math.log10(esp.massa))));
            let criados = 0;
            for (let k = 0; k < limite * 40 && criados < limite; k++) {
                const i = rng.int(m.W * m.H);
                const b = m.bioma[i];
                if (ehAgua(b) || b === B.GELO) continue;
                const T = m.tempBase[i];
                const agua = esp.sede > 0 ? (m.distAgua[i] <= 12 || m.umid[i] > 0.45 ? 1 : 0.1) : 1;
                const ci = chunkDe(m, i % m.W, (i / m.W) | 0);
                const comida = esp.dieta === "carnivoro" ? clamp((presasNoChunk(m, e, ci) / Math.max(1, m.terraChunk[ci])) * 15, 0.02, 1) : clamp(m.veg[i] * 2, 0.05, 1);
                const bom = aptidaoTemp(esp, GENES_BASE, T) * comida * habitatMult(esp, b) ** 3 * agua * 0.6;
                if (!rng.chance(bom)) continue;
                // Um grupo (manada, alcateia) ao redor do lugar sorteado.
                const cx = i % m.W, cy = (i / m.W) | 0;
                for (let g = 0; g < grupo && criados < limite; g++) {
                    for (let t = 0; t < 20; t++) {
                        const nx = cx + rng.entre(-4, 4), ny = cy + rng.entre(-4, 4);
                        if (nx < 0 || ny < 0 || nx >= m.W || ny >= m.H || bloqueia(m.bioma[(ny | 0) * m.W + (nx | 0)])) continue;
                        const a = novoAgente(m, e, nx, ny, genesVariados(rng, GENES_BASE, 0.05), rng.entre(esp.maturidade * 0.4, esp.vidaMedia * 0.6), rng);
                        a.sexo = g % 2;
                        criados++;
                        break;
                    }
                }
            }
            if (item.quantidade > limite) juntarEspalhado(m, e, item.quantidade - limite);
        } else {
            juntarEspalhado(m, e, item.quantidade);
        }
        m.introduzidas[esp.id] = 0;
        registrar(m, "especie", `${esp.plural} introduzidos: ${item.quantidade} (${item.modo === "individual" ? "um por um" : "população agregada"}).`);
    }
}

/** Espalha uma população agregada pelos chunks, mais onde há comida e clima bom. */
function juntarEspalhado(m: Mundo, e: number, qtd: number) {
    const esp = m.especies[e];
    const NC = m.CW * m.CH;
    const pesos = new Float64Array(NC);
    let soma = 0;
    for (let c = 0; c < NC; c++) {
        const t = m.terraChunk[c];
        if (!t) continue;
        const comida = esp.dieta === "carnivoro" ? presasNoChunk(m, e, c) / t + 0.001 : m.vegChunk[c] / t + 0.02;
        pesos[c] = t * comida * aptidaoTemp(esp, GENES_BASE, m.tempChunk[c]) * (esp.habitat.includes(m.domChunk[c]) ? 1.3 : 1);
        soma += pesos[c];
    }
    if (soma <= 0) return;
    for (let c = 0; c < NC; c++) {
        const n = (qtd * pesos[c]) / soma;
        if (n >= 0.5) juntarNoPool(poolDe(m, e, c)!, n, GENES_BASE);
    }
}

// #endregion

// #region 6b. Civilizações: povos, cidades, território e economia

/** Uso da terra de cada tile. */
export const USO = { NATURAL: 0, FAZENDA: 1, CIDADE: 2, MINA: 3 } as const;
export const NOMES_USO = ["Natural", "Fazenda", "Cidade", "Mina"];
/** Quanto cada bioma rende como fazenda (antes do clima do dia). */
const FERT_BIOMA = [0, 0, 0, 0.3, 0.12, 0.75, 0.65, 1, 0.9, 0.45, 0.18, 0, 0.12, 0.5];
export const MAX_CIDADES = 300;
const MAX_PESSOAS_GUARDADAS = 500;
const MAX_FEITOS = 10;
const ANO_PASSOS = DIAS_ANO * PASSOS_DIA;
const BENS = ["comida", "madeira", "pedra", "metal", "bens"] as const;
type Bem = (typeof BENS)[number];

export const temTec = (p: Povo, id: string) => p.tec.includes(id);
export const povoDe = (m: Mundo, id: number) => m.t.povoPorId.get(id);
export const cidadeDe = (m: Mundo, id: number) => m.t.cidPorId.get(id);
export const pessoaDe = (m: Mundo, id: number) => m.t.pesPorId.get(id);
export const linguaDe = (m: Mundo, id: number) => m.linguas.find((l) => l.id === id);
export const religiaoDe = (m: Mundo, id: number) => m.religioes.find((r) => r.id === id);
export const povosVivos = (m: Mundo) => m.povos.filter((p) => p.caiu < 0);
export const cidadesDe = (m: Mundo, povo: number) => m.cidades.filter((c) => c.povo === povo);
export const emGuerra = (a: Povo, b: number) => a.guerras.includes(b);
export const idadeAnos = (m: Mundo, p: Pessoa) => Math.floor(((p.vivo ? m.passo : p.morte) - p.nasc) / ANO_PASSOS);

/** Moradia: 150 pessoas mais 250 por nível de casas; cada aqueduto dá 25% a mais. */
export function moradia(c: Cidade) {
    return (150 + 250 * (c.edificios.casas || 0)) * (1 + 0.25 * (c.edificios.aqueduto || 0));
}

/** Pessoas de um povo, somando as cidades e os exércitos em campanha. */
export function populacaoPovo(m: Mundo, id: number) {
    let n = 0;
    for (const c of m.cidades) if (c.povo === id) n += c.pop;
    for (const e of m.exercitos) if (e.povo === id) n += e.soldados;
    return n;
}

export function populacaoHumana(m: Mundo) {
    let n = 0;
    for (const c of m.cidades) n += c.pop;
    for (const e of m.exercitos) n += e.soldados;
    return n;
}

function corHsl(h: number, s: number, l: number): number[] {
    const k = (n: number) => (n + h / 30) % 12;
    const a = s * Math.min(l, 1 - l);
    const f = (n: number) => l - a * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1));
    return [Math.round(f(0) * 255), Math.round(f(8) * 255), Math.round(f(4) * 255)];
}

/** Cores bem separadas: cada nova anda o "ângulo de ouro" no círculo das cores. */
function novaCor(n: number, giro: number, s = 0.62, l = 0.56) {
    return corHsl((n * 137.508 + giro) % 360, s, l);
}

const TIPOS_MARCO = new Set(["civilizacao", "guerra", "diplomacia", "politica", "religiao", "tecnologia", "cultura"]);
const MAX_MARCOS = 60;

/** Registra no histórico do mundo e, se for importante, na crônica do povo (e do outro povo envolvido). */
export function registrarCivil(m: Mundo, tipo: string, txt: string, c?: { x: number; y: number } | null, povo?: number, outro?: number) {
    registrar(m, tipo, txt, c ? c.x : undefined, c ? c.y : undefined);
    if (povo === undefined) return;
    m.historico[m.historico.length - 1].povo = povo;
    if (!TIPOS_MARCO.has(tipo)) return;
    for (const id of outro !== undefined && outro !== povo ? [povo, outro] : [povo]) {
        const p = m.t.povoPorId.get(id);
        if (!p) continue;
        p.marcos.push({ p: m.passo, tipo, txt });
        if (p.marcos.length > MAX_MARCOS) p.marcos.splice(0, p.marcos.length - MAX_MARCOS);
    }
}

// ----- Línguas e nomes -----

const CONSOANTES = ["p", "t", "k", "m", "n", "s", "l", "r", "b", "d", "g", "v", "z", "h", "ch", "f", "j", "x", "lh", "nh", "th", "c"];
const VOGAIS = ["a", "e", "i", "o", "u", "a", "o", "ai", "ei", "ou", "ia", "y"];
const PADROES = ["CV", "CV", "CVC", "V", "CVV", "VC"];
const SUFIXOS: [string, string, string][] = [
    ["anos", "ana", "ano"], ["enses", "ense", "ense"], ["ios", "ia", "io"], ["itas", "ita", "ita"], ["eses", "esa", "ês"],
    ["inos", "ina", "ino"], ["acos", "aca", "aco"], ["ecos", "eca", "eco"], ["ulos", "ula", "ulo"],
];
const FINS_RELIGIAO = ["ismo", "ismo", "ianismo", "aria", "ita"];

function sortear<T>(rng: Aleatorio, l: readonly T[]): T {
    return l[rng.int(l.length)];
}

function escolherVarios<T>(rng: Aleatorio, l: readonly T[], n: number): T[] {
    const c = [...new Set(l)];
    const out: T[] = [];
    while (out.length < n && c.length) out.push(c.splice(rng.int(c.length), 1)[0]);
    return out;
}

function silaba(l: Lingua, rng: Aleatorio) {
    let s = "";
    for (const ch of sortear(rng, l.padroes)) s += ch === "C" ? sortear(rng, l.cons) : sortear(rng, l.vog);
    return s;
}

function limparPalavra(w: string) {
    return w
        .replace(/([aeiouy])([aeiouy])[aeiouy]+/g, "$1$2")
        .replace(/([^aeiouy])\1+/g, "$1")
        .replace(/(lh|nh|h|j)$/, "")
        .replace(/^(lh|nh)/, "l");
}

function palavra(l: Lingua, rng: Aleatorio, min: number, max: number) {
    for (let t = 0; t < 8; t++) {
        let w = "";
        const n = min + rng.int(max - min + 1);
        for (let k = 0; k < n; k++) w += silaba(l, rng);
        w = limparPalavra(w);
        if (w.length >= 2 && w.length <= 9) return w;
    }
    return "ka";
}

/** Palavras de verdade que os sorteios de sílabas não devem formar. */
const NOME_RUIM = /^(sad|naz|fasc|rac|sex|mach|canib|satan|terror|nud)|merda|puta|porra|bucet|caralh|cacet|foder|viad|bosta|cagad|estup/i;

export const maiuscula = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

function juntar(a: string, suf: string) {
    return /[aeiouy]$/.test(a) && /^[aeiouyê]/.test(suf) && a.length > 2 ? a.slice(0, -1) + suf : a + suf;
}

/** Cria uma língua nova, ou uma que nasce de outra (troca alguns sons, sílabas e sufixos). */
export function novaLingua(m: Mundo, rng: Aleatorio, base?: Lingua): Lingua {
    let cons: string[], vog: string[], padroes: string[], sufixo: [string, string, string];
    if (base) {
        cons = [...base.cons];
        vog = [...base.vog];
        padroes = [...base.padroes];
        sufixo = [base.sufixo[0], base.sufixo[1], base.sufixo[2]];
        const trocas = 1 + rng.int(3);
        for (let k = 0; k < trocas; k++) {
            const novo = sortear(rng, CONSOANTES);
            if (!cons.includes(novo)) cons[rng.int(cons.length)] = novo;
        }
        if (rng.chance(0.5)) {
            const v = sortear(rng, VOGAIS);
            if (!vog.includes(v)) vog[rng.int(vog.length)] = v;
        }
        if (rng.chance(0.4)) padroes[rng.int(padroes.length)] = sortear(rng, PADROES);
        if (rng.chance(0.5)) sufixo = sortear(rng, SUFIXOS);
    } else {
        cons = escolherVarios(rng, CONSOANTES, 6 + rng.int(5));
        vog = escolherVarios(rng, VOGAIS, 3 + rng.int(3));
        padroes = escolherVarios(rng, PADROES, 2 + rng.int(2));
        sufixo = sortear(rng, SUFIXOS);
    }
    const l: Lingua = {
        id: m.proximoCivil++, nome: "", raiz: "", cons, vog, padroes, fimCidade: [], fimPessoa: [], sufixo,
        origem: base ? base.id : -1, criada: m.passo, cor: novaCor(m.linguas.length, 200, 0.55, 0.6), extinta: -1,
    };
    l.raiz = palavra(l, rng, 1, 2);
    for (let t = 0; t < 6 && (l.raiz.length < 3 || NOME_RUIM.test(l.raiz) || m.linguas.some((o) => o.raiz === l.raiz)); t++) l.raiz = palavra(l, rng, 2, 2);
    const simples = l.cons.filter((c) => c.length === 1);
    for (let k = 0; k < 3; k++) {
        l.fimCidade.push(limparPalavra(silaba(l, rng)));
        l.fimPessoa.push(sortear(rng, l.vog) + (simples.length && rng.chance(0.5) ? sortear(rng, simples) : ""));
    }
    l.nome = maiuscula(juntar(l.raiz, sufixo[2]));
    m.linguas.push(l);
    return l;
}

function nomeCidade(m: Mundo, l: Lingua, rng: Aleatorio) {
    let n = "";
    for (let t = 0; t < 8; t++) {
        n = maiuscula(limparPalavra(palavra(l, rng, 1, 2) + sortear(rng, l.fimCidade)));
        if (n.length > 10) n = n.slice(0, 10);
        if (!NOME_RUIM.test(n) && !m.cidades.some((c) => c.nome === n)) break;
    }
    return n;
}

function nomePessoa(l: Lingua, rng: Aleatorio) {
    let n = "";
    for (let t = 0; t < 4 && (!n || NOME_RUIM.test(n)); t++) n = maiuscula(limparPalavra(palavra(l, rng, 1, 2) + sortear(rng, l.fimPessoa)));
    return n;
}

function culturaAleatoria(rng: Aleatorio, base?: Cultura): Cultura {
    const v = (k: keyof Cultura) => (base ? clamp(base[k] + rng.normal() * 0.12, 0.02, 0.98) : clamp(0.5 + rng.normal() * 0.22, 0.02, 0.98));
    return { guerra: v("guerra"), comercio: v("comercio"), fe: v("fe"), saber: v("saber"), tradicao: v("tradicao") };
}

/** 0 = culturas iguais, 1 = opostas em tudo. */
export function distanciaCultural(a: Cultura, b: Cultura) {
    return (Math.abs(a.guerra - b.guerra) + Math.abs(a.comercio - b.comercio) + Math.abs(a.fe - b.fe) + Math.abs(a.saber - b.saber) + Math.abs(a.tradicao - b.tradicao)) / 5;
}

// ----- Criação -----

export function novoPovo(
    m: Mundo, rng: Aleatorio,
    o: { lingua?: Lingua; cultura?: Cultura; origem?: Povo; religiao?: number; tec?: string[]; governo?: Governo; nome?: string; especie?: Especie } = {},
): Povo {
    const l = o.lingua ?? novaLingua(m, rng);
    const p: Povo = {
        id: m.proximoCivil++, nome: o.nome || maiuscula(juntar(l.raiz, l.sufixo[0])), adj: juntar(l.raiz, l.sufixo[1]),
        cor: novaCor(m.povos.length, hashTexto(m.config.semente) % 360), lingua: l.id, religiao: o.religiao ?? -1,
        cultura: o.cultura ?? culturaAleatoria(rng), governo: o.governo ?? "tribo", tec: o.tec ? [...o.tec] : ["coleta"],
        pesquisa: 0, pesquisando: "", tesouro: 20, estabilidade: 0.7, cansaco: 0, lider: -1, capital: -1, relacoes: {},
        guerras: [], aliados: [], tregua: {}, fundado: m.passo, caiu: -1, causaQueda: "", origem: o.origem ? o.origem.id : -1,
        picoPop: 0, picoCidades: 0, dinastia: "", eleicao: 0, crise: 0, conquistas: 0, derrotas: 0, marcos: [],
        especie: o.origem?.especie ?? "", especieNome: o.origem?.especieNome ?? "Humanos", forca: o.origem?.forca ?? 1,
    };
    const s = o.especie;
    if (s) {
        // O corpo e o modo de vida da espécie aparecem na cultura e na guerra
        p.especie = s.id;
        p.especieNome = s.plural;
        p.forca = clamp(Math.pow(s.massa / 60, 0.12) * Math.pow(s.ataque * s.defesa, 0.2), 0.7, 1.5);
        const c = p.cultura;
        c.guerra = clamp(c.guerra + (s.dieta === "carnivoro" ? 0.2 : s.dieta === "herbivoro" ? -0.15 : 0), 0.02, 0.98);
        c.comercio = clamp(c.comercio + (s.partes.includes("grupo") ? 0.12 : -0.05), 0.02, 0.98);
        c.saber = clamp(c.saber + (s.cerebro - CEREBRO_SAPIENTE) / 150, 0.02, 0.98);
    }
    m.povos.push(p);
    m.t.povoPorId.set(p.id, p);
    return p;
}

export function novaPessoa(m: Mundo, rng: Aleatorio, povo: Povo, cid: Cidade, papel: string, anos: number, familia?: string): Pessoa {
    const l = linguaDe(m, cid.lingua) ?? linguaDe(m, povo.lingua)!;
    const cul = povo.cultura;
    const meio = (v: number) => clamp(0.5 * rng.proximo() + 0.5 * v + rng.normal() * 0.08, 0, 1);
    const p: Pessoa = {
        id: m.proximoCivil++, nome: nomePessoa(l, rng), familia: familia ?? maiuscula(palavra(l, rng, 2, 2)), povo: povo.id, cidade: cid.id,
        nasc: m.passo - Math.round(anos * ANO_PASSOS), sexo: rng.int(2), papel,
        tracos: {
            ambicao: rng.proximo(), coragem: meio(cul.guerra), bondade: rng.proximo(), fe: meio(cul.fe), curiosidade: meio(cul.saber),
            ganancia: meio(cul.comercio),
        },
        nec: { seguranca: 0.6, riqueza: 0.5, prestigio: 0.3, proposito: 0.5 }, prestigio: papel === "lider" ? 3 : 0, vivo: true, morte: -1,
        causa: "", feitos: [], doUsuario: false,
    };
    m.pessoas.push(p);
    m.t.pesPorId.set(p.id, p);
    return p;
}

export function feito(m: Mundo, p: Pessoa, txt: string, fama = 1) {
    p.feitos.push({ p: m.passo, txt });
    if (p.feitos.length > MAX_FEITOS) p.feitos.splice(0, p.feitos.length - MAX_FEITOS);
    p.prestigio += fama;
    p.nec.proposito = Math.min(1, p.nec.proposito + 0.5);
    p.nec.prestigio = Math.min(1, p.nec.prestigio + 0.1 * fama);
}

export function fertBase(m: Mundo, i: number) {
    const b = m.bioma[i];
    let f = FERT_BIOMA[b] ?? 0;
    const d = m.distAgua[i];
    if (d <= 1) f = Math.max(f, b === B.DESERTO || b === B.TUNDRA ? 0.7 : f) * 1.3;
    else if (d <= 3) f *= 1.1;
    return Math.min(1.4, f);
}

export function minerioDe(m: Mundo, i: number) {
    const r = (m.t.ruidoMin ??= new Ruido((hashTexto(m.config.semente) ^ 0x51ab) >>> 0));
    const x = i % m.W, y = (i / m.W) | 0;
    const v = (r.fbm(x / 14, y / 14, 3) + 1) / 2;
    return clamp((v - 0.5) * 2.5, 0, 1) * (m.bioma[i] === B.MONTANHA ? 1.3 : 0.8);
}

/** Nota de um lugar para fundar uma cidade (zero ou menos = não serve). */
export function notaLocal(m: Mundo, i: number, ideal = 17) {
    const b = m.bioma[i];
    if (ehAgua(b) || b === B.GELO || b === B.MONTANHA) return -1;
    let s = fertBase(m, i) * 2 + m.veg[i] * 0.4;
    const d = m.distAgua[i];
    if (d <= 1) s += 1;
    else if (d <= 3) s += 0.5;
    const x = i % m.W, y = (i / m.W) | 0;
    let mar = false;
    porRaio(m, x, y, 2.5, (j) => {
        if (m.bioma[j] === B.OCEANO || m.bioma[j] === B.LAGO) mar = true;
    });
    if (mar) s += 0.5;
    const T = m.tempClima[i];
    s -= Math.max(0, Math.abs(T - ideal) - 9) * 0.08;
    return s;
}

/** Distância até a cidade mais perto (Infinity se não houver). */
export function distCidade(m: Mundo, x: number, y: number, ignorar = 0) {
    let d = Infinity;
    for (const c of m.cidades) if (c.id !== ignorar) d = Math.min(d, Math.hypot(c.x - x, c.y - y));
    return d;
}

/** A linha entre dois pontos passa só por terra (ou também pela água, com barcos)? */
export function caminhoLivre(m: Mundo, x0: number, y0: number, x1: number, y1: number, mar: boolean) {
    if (mar) return true;
    const n = Math.ceil(Math.hypot(x1 - x0, y1 - y0) * 1.5);
    for (let k = 1; k < n; k++) {
        const x = Math.round(x0 + ((x1 - x0) * k) / n), y = Math.round(y0 + ((y1 - y0) * k) / n);
        if (bloqueia(m.bioma[y * m.W + x])) return false;
    }
    return true;
}

export function fundarCidade(m: Mundo, rng: Aleatorio, povo: Povo, i: number, pop: number, origem?: Cidade): Cidade {
    const l = linguaDe(m, origem ? origem.lingua : povo.lingua) ?? linguaDe(m, povo.lingua)!;
    const rel = origem ? origem.religiao : povo.religiao;
    const c: Cidade = {
        id: m.proximoCivil++, nome: nomeCidade(m, l, rng), povo: povo.id, x: i % m.W, y: (i / m.W) | 0, fundada: m.passo, pop,
        comida: pop * 20, madeira: 20, pedra: 0, metal: 0, bens: pop * 0.2, edificios: { casas: Math.ceil(pop / 250) }, obra: "",
        progresso: 0, felicidade: 0.6, doenca: 0, imune: 0, crencas: rel >= 0 ? { [rel]: origem ? origem.crencas[rel] ?? 0.5 : 0.6 } : {},
        religiao: rel, lingua: l.id, cultura: 0, raio: 2, soldados: Math.round(pop * 0.03), fome: 0, origem: povo.id, lealdade: 1,
        prod: {}, trab: {}, precos: {}, cercada: 0,
    };
    m.cidades.push(c);
    m.t.cidPorId.set(c.id, c);
    if (povo.capital < 0 || !cidadeDe(m, povo.capital)) povo.capital = c.id;
    m.uso[i] = USO.CIDADE;
    m.t.sujoTerr = true;
    return c;
}

export function criarTribo(m: Mundo, rng: Aleatorio, i: number, nome?: string, pop?: number, especie?: Especie) {
    const p = novoPovo(m, rng, { nome, especie });
    const c = fundarCidade(m, rng, p, i, pop ?? 120 + rng.int(60));
    escolherLider(m, p, rng);
    registrarCivil(m, "civilizacao", `Os ${p.nome}${especie ? ` (${especie.plural.toLowerCase()})` : ""} vivem em ${c.nome}, uma aldeia de caçadores e coletores.`, c, p.id);
    return p;
}

/** Coloca as tribos do começo nos melhores lugares, longe umas das outras. */
export function povoarCivil(m: Mundo) {
    const n = m.config.povos;
    if (!n) return;
    const rng = new Aleatorio(m.rng);
    const esp = Math.max(14, Math.sqrt((m.W * m.H) / n) * 0.55);
    for (let k = 0; k < n; k++) {
        let melhor = -1, nota = 0;
        for (let t = 0; t < 700; t++) {
            const i = rng.int(m.W * m.H);
            const s = notaLocal(m, i);
            if (s <= nota) continue;
            if (distCidade(m, i % m.W, (i / m.W) | 0) < esp) continue;
            melhor = i;
            nota = s;
        }
        if (melhor < 0) break;
        criarTribo(m, rng, melhor);
    }
    recalcularTerritorio(m);
    for (const c of m.cidades) usoDaTerra(m, c);
    calcularRotas(m);
}

// ----- Território -----

export function raioCidade(c: Cidade) {
    return clamp(2.6 + Math.sqrt(c.pop) / 10 + Math.min(2, c.cultura / 8000), 2.6, 10);
}

/** Cada tile fica com a cidade que tem mais influência sobre ele (a dona atual leva uma pequena vantagem). */
export function recalcularTerritorio(m: Mundo) {
    const N = m.W * m.H;
    const melhor = new Float32Array(N);
    const novo = new Int32Array(N);
    for (const c of m.cidades) {
        c.raio = raioCidade(c);
        const rAgua = Math.min(c.raio, 3.5);
        porRaio(m, c.x, c.y, c.raio, (i, d) => {
            if (bloqueia(m.bioma[i]) && d > rAgua) return;
            const s = c.raio - d + (m.terr[i] === c.id ? 0.6 : 0) + 0.01;
            if (s > melhor[i]) {
                melhor[i] = s;
                novo[i] = c.id;
            }
        });
    }
    for (const c of m.cidades) novo[c.y * m.W + c.x] = c.id;
    for (let i = 0; i < N; i++) {
        if (novo[i] === m.terr[i]) continue;
        m.t.sujoTerr = true;
        if (!novo[i] || m.uso[i] === USO.CIDADE) m.uso[i] = USO.NATURAL;
        else if (m.uso[i] !== USO.NATURAL && cidadeDe(m, m.terr[i])?.povo !== cidadeDe(m, novo[i])?.povo) m.uso[i] = USO.NATURAL;
    }
    m.terr.set(novo);
    for (const c of m.cidades) m.uso[c.y * m.W + c.x] = USO.CIDADE;
    indexarTerritorio(m);
}

/** Refaz as listas de tiles e chunks de cada cidade e as fronteiras entre povos (a partir de m.terr). */
export function indexarTerritorio(m: Mundo) {
    const t = m.t, W = m.W, N = m.W * m.H;
    t.tilesCid = new Map();
    t.chunksCid = new Map();
    t.fronteiras = new Map();
    for (const c of m.cidades) t.tilesCid.set(c.id, []);
    const povoDoTile = (i: number) => {
        const id = m.terr[i];
        return id ? t.cidPorId.get(id)?.povo ?? 0 : 0;
    };
    for (let i = 0; i < N; i++) {
        const id = m.terr[i];
        if (!id) continue;
        const l = t.tilesCid.get(id);
        if (!l) {
            m.terr[i] = 0;
            continue;
        }
        l.push(i);
        const pa = povoDoTile(i);
        const x = i % W;
        for (const j of [x < W - 1 ? i + 1 : -1, i + W < N ? i + W : -1]) {
            if (j < 0 || !m.terr[j] || m.terr[j] === id) continue;
            const pb = povoDoTile(j);
            if (!pb || pb === pa) continue;
            const k = pa < pb ? `${pa}|${pb}` : `${pb}|${pa}`;
            t.fronteiras.set(k, (t.fronteiras.get(k) ?? 0) + 1);
        }
    }
    for (const c of m.cidades) {
        const cont = new Map<number, number>();
        for (const i of t.tilesCid.get(c.id)!) {
            const ch = chunkDe(m, i % W, (i / W) | 0);
            cont.set(ch, (cont.get(ch) ?? 0) + 1);
        }
        t.chunksCid.set(c.id, [...cont.entries()].sort((a, b) => a[0] - b[0]));
    }
    t.sujoTerr = true;
}

export function fronteira(m: Mundo, a: number, b: number) {
    return m.t.fronteiras.get(a < b ? `${a}|${b}` : `${b}|${a}`) ?? 0;
}

/**
 * Decide o uso da terra de uma cidade: o centro e os bairros viram cidade, os melhores campos viram fazendas
 * (com Agricultura) e os morros com minério viram minas (com Mineração). O que sobra continua natural.
 */
export function usoDaTerra(m: Mundo, c: Cidade) {
    const p = povoDe(m, c.povo);
    const tiles = m.t.tilesCid.get(c.id);
    if (!p || !tiles) return;
    const W = m.W;
    const dist = (i: number) => Math.hypot((i % W) - c.x, ((i / W) | 0) - c.y);
    const terra = tiles.filter((i) => !ehAgua(m.bioma[i]));
    const mudar = (i: number, u: number) => {
        if (m.uso[i] === u) return;
        if (u === USO.FAZENDA && m.veg[i] > 0.5) c.madeira += 15 * m.veg[i];
        m.uso[i] = u;
        m.t.sujoTerr = true;
    };
    const nUrb = Math.min(9, 1 + Math.floor(c.pop / 2500));
    const perto = [...terra].sort((a, b) => dist(a) - dist(b) || a - b);
    const urb = new Set(perto.slice(0, nUrb));
    urb.add(c.y * W + c.x);
    const minas = new Set<number>();
    if (temTec(p, "mineracao")) {
        const nMin = Math.min(6, 1 + Math.floor(c.pop / 1200));
        const nota = (i: number) => minerioDe(m, i) + (m.bioma[i] === B.MONTANHA ? 0.4 : 0);
        const cand = terra.filter((i) => !urb.has(i) && (m.bioma[i] === B.MONTANHA || minerioDe(m, i) > 0.15));
        cand.sort((a, b) => nota(b) - nota(a) || a - b);
        for (const i of cand.slice(0, nMin)) minas.add(i);
    }
    const faz = new Set<number>();
    if (temTec(p, "agricultura")) {
        // Uma fazenda para cada ~24 pessoas, nos campos mais férteis e mais perto
        const n = Math.ceil((c.pop * 1.2) / 24);
        const nota = (i: number) => fertBase(m, i) - dist(i) * 0.04;
        const cand = terra.filter((i) => !urb.has(i) && !minas.has(i) && fertBase(m, i) >= 0.25);
        cand.sort((a, b) => nota(b) - nota(a) || a - b);
        for (const i of cand.slice(0, n)) faz.add(i);
    }
    for (const i of terra) mudar(i, urb.has(i) ? USO.CIDADE : minas.has(i) ? USO.MINA : faz.has(i) ? USO.FAZENDA : USO.NATURAL);
    for (const i of tiles) if (ehAgua(m.bioma[i]) && m.uso[i]) mudar(i, USO.NATURAL);
}

// ----- Economia -----

export function custoEdificio(tipo: TipoEdificio, nivel: number) {
    const f = Math.pow(1.6, nivel);
    return { madeira: Math.round(tipo.custo.madeira * f), pedra: Math.round(tipo.custo.pedra * f), metal: Math.round(tipo.custo.metal * f) };
}

export const edificio = (id: string) => EDIFICIOS.find((e) => e.id === id);

/** Nível usado no custo: as casas ficam mais caras a cada 6 níveis, os outros a cada nível. */
export const nivelCusto = (c: Cidade, e: TipoEdificio) => (e.id === "casas" ? Math.floor((c.edificios.casas || 0) / 6) : c.edificios[e.id] || 0);

/** Pode construir mais um nível deste edifício? */
export function podeConstruir(m: Mundo, c: Cidade, p: Povo, e: TipoEdificio) {
    const nv = c.edificios[e.id] || 0;
    if (nv >= e.max) return false;
    if (e.requer && !temTec(p, e.requer)) return false;
    if (e.id === "templo" && nv >= 1 && !temTec(p, "arquitetura")) return false;
    if (e.id === "porto" && !ehCosteira(m, c)) return false;
    if (e.id === "casas") return true;
    return c.pop >= e.popMin * Math.pow(nv + 1, 1.3);
}

function escolherObra(m: Mundo, c: Cidade, p: Povo, rng: Aleatorio) {
    const mor = moradia(c);
    const casas = edificio("casas")!;
    if (c.pop > mor * 0.8 && podeConstruir(m, c, p, casas)) {
        c.obra = "casas";
        return;
    }
    const cul = p.cultura, guerra = p.guerras.length > 0;
    const nota: Record<string, number> = {
        celeiro: 1 + c.fome * 6, templo: 0.6 + cul.fe * 1.5, quartel: 0.4 + cul.guerra * 1.4 + (guerra ? 1.5 : 0),
        biblioteca: 0.5 + cul.saber * 1.6, mercado: 0.5 + cul.comercio * 1.5, porto: 0.6 + cul.comercio, muralha: 0.3 + cul.guerra + (guerra ? 2 : 0),
        monumento: 0.3 + cul.tradicao, aqueduto: c.pop > mor * 0.7 ? 2 : 0.3, hospital: 0.4 + c.doenca * 20, universidade: 0.6 + cul.saber,
    };
    let melhor = "", mv = 0;
    for (const e of EDIFICIOS) {
        if (e.id === "casas" || !podeConstruir(m, c, p, e)) continue;
        const v = ((nota[e.id] ?? 0.5) * (0.7 + 0.6 * rng.proximo())) / (1 + (c.edificios[e.id] || 0));
        if (v > mv) {
            mv = v;
            melhor = e.id;
        }
    }
    c.obra = melhor;
}

/** Um dia da obra: primeiro junta o material, depois leva de 20 a 20×(nível+1) dias para ficar pronta. */
function obraDia(m: Mundo, c: Cidade, p: Povo, rng: Aleatorio) {
    if (!c.obra) {
        if (rng.chance(0.1)) escolherObra(m, c, p, rng);
        return;
    }
    const e = edificio(c.obra);
    if (!e || !podeConstruir(m, c, p, e)) {
        c.obra = "";
        c.progresso = 0;
        return;
    }
    const nv = c.edificios[e.id] || 0;
    if (c.progresso === 0) {
        const k = custoEdificio(e, nivelCusto(c, e));
        if (c.madeira >= k.madeira && c.pedra >= k.pedra && c.metal >= k.metal) {
            c.madeira -= k.madeira;
            c.pedra -= k.pedra;
            c.metal -= k.metal;
            c.progresso = 0.001;
        }
        return;
    }
    c.progresso += e.id === "casas" ? 1 / 15 : 1 / (20 * (nv + 1));
    if (c.progresso < 1) return;
    c.edificios[e.id] = nv + 1;
    c.obra = "";
    c.progresso = 0;
    if (e.id === "casas" || e.id === "celeiro") return;
    const primeiro = nv === 0 && !m.cidades.some((o) => o !== c && o.povo === p.id && (o.edificios[e.id] || 0) > 0);
    if (primeiro || e.id === "monumento" || e.id === "universidade") {
        const nivel = nv ? `o ${nv + 1}º nível de ` : "";
        registrarCivil(m, "economia", `${c.nome} terminou ${nivel}${e.nome.toLowerCase()}${primeiro ? `, o primeiro dos ${p.nome}` : ""}.`, c, p.id);
    }
}

const TAXA_CACA = 0.0003;

/**
 * Caça no território de uma cidade. Quem coleta também caça (presas), e quem cuida de rebanhos mata os
 * predadores. Cada animal no território tem uma chance por dia de ser morto, que cresce com o número de
 * caçadores. Devolve a carne obtida.
 */
function cacaHumana(m: Mundo, c: Cidade, coletores: number, pastores: number, rng: Aleatorio) {
    const NE = m.especies.length;
    const q = new Array<number>(NE).fill(0), carne = new Array<number>(NE).fill(0);
    let algum = false;
    const minha = povoDe(m, c.povo)?.especie;
    for (let e = 0; e < NE; e++) {
        const esp = m.especies[e];
        if (esp.sapiente >= 0 || esp.id === minha) continue; // gente não é caça
        const pred = esp.dieta === "carnivoro";
        const vul = pred ? 0.35 : esp.massa < 5 ? 0.5 : esp.massa > 300 ? 0.7 : 1;
        const esforco = pred ? coletores * 0.3 + pastores : coletores;
        q[e] = 1 - Math.exp(-esforco * vul * TAXA_CACA);
        carne[e] = Math.min(200, esp.massa * (pred ? 0.15 : 0.4));
        if (q[e] > 0) algum = true;
    }
    if (!algum) return 0;
    // Quanto mais raro o animal na região, mais difícil achar um: os últimos costumam escapar.
    const achar = (n: number) => (n * n) / (n * n + 64);
    const NC = m.CW * m.CH;
    let total = 0;
    for (const [ch, k] of m.t.chunksCid.get(c.id) ?? []) {
        const frac = Math.min(1, k / Math.max(1, m.terraChunk[ch]));
        for (let e = 0; e < NE; e++) {
            const p = m.pools[e][ch];
            if (!p || !q[e]) continue;
            const mortos = p.n * frac * q[e] * achar(p.n);
            p.n -= mortos;
            total += mortos * carne[e];
            contarMorte(m, e, CAUSA.CACA, mortos);
            if (p.n < 0.5) m.pools[e][ch] = null;
        }
    }
    const W = m.W;
    vizinhos(m, c.x + 0.5, c.y + 0.5, c.raio + 0.5, (a) => {
        if (a.saude > 0 && m.terr[(a.y | 0) * W + (a.x | 0)] === c.id && rng.chance(q[a.e] * achar(m.t.indChunk[a.e * NC + chunkDe(m, a.x | 0, a.y | 0)] || 1))) {
            morrer(m, a, CAUSA.CACA);
            total += carne[a.e];
        }
    });
    return total;
}

const NAT: number[] = [], FLOR: number[] = [], PAST: number[] = [];

/**
 * Um dia de uma cidade. Metade das pessoas (menos os soldados) trabalha. Primeiro elas buscam comida nas
 * fontes que rendem mais (fazendas, pesca, rebanhos, coleta e caça, cada uma com um limite de gente), até
 * alimentar todos. O resto vai para madeira, pedra, metal, artesanato, estudo, religião e comércio, conforme a
 * cultura do povo e o que a cidade precisa. Depois vêm a comida (fome), nascimentos, mortes, pestes, soldados,
 * impostos, felicidade, cultura, pesquisa, obras e preços.
 */
function diaCidade(m: Mundo, c: Cidade, p: Povo, rng: Aleatorio, diaAno: number) {
    const W = m.W, ritmo = m.regras.ritmoHistoria;
    const tiles = m.t.tilesCid.get(c.id) ?? [];
    const T = temperatura(m, c.y * W + c.x, diaAno);
    const pt = plantaTemp(T);
    let fert = 0, nFaz = 0, nAgua = 0, vegNat = 0, pasto = 0, minerio = 0, nMina = 0, pedraSolo = 0;
    NAT.length = 0;
    FLOR.length = 0;
    PAST.length = 0;
    for (const i of tiles) {
        const b = m.bioma[i];
        if (ehAgua(b)) {
            if (!m.seco[i]) nAgua++;
            continue;
        }
        const u = m.uso[i];
        if (u === USO.FAZENDA) {
            fert += fertBase(m, i) * suave(0.03, 0.28, m.umid[i]);
            nFaz++;
        } else if (u === USO.MINA) {
            nMina++;
            minerio += minerioDe(m, i);
        } else if (u === USO.NATURAL) {
            const v = m.veg[i];
            // O que a terra dá não é só a vegetação de agora: raízes, frutos, ovos e bichos pequenos dependem do bioma
            const r = 0.5 * BIOMAS[b].K + 0.5 * v;
            vegNat += r;
            NAT.push(i);
            if (b === B.CAMPO || b === B.SAVANA || b === B.TUNDRA || b === B.PRAIA) {
                pasto += r;
                PAST.push(i);
            }
            if (v > 0.4 && BIOMAS[b].K >= 0.7) FLOR.push(i);
            if (b === B.MONTANHA) pedraSolo++;
        }
    }
    const nNat = NAT.length;
    const ed = c.edificios;
    const cerco = c.cercada ? 0.4 : 1;
    const trabalhadores = Math.max(0, c.pop - c.soldados) * 0.5;
    const g = (id: string, v: number) => (temTec(p, id) ? v : 1);
    // Comida: [setor, rendimento por trabalhador, máximo de trabalhadores]
    const opc: [string, number, number][] = [];
    const colheita = 0.35 + 0.65 * pt;
    if (nFaz) opc.push(["fazenda", 3.2 * (fert / nFaz) * colheita * g("ferro", 1.2) * g("engenharia", 1.15) * cerco, nFaz * 10]);
    if (nAgua) opc.push(["pesca", 2.4 * (1 + 0.4 * (ed.porto || 0)) * g("navegacao", 1.25) * cerco, Math.min(nAgua, 30) * 2]);
    if (PAST.length && temTec(p, "pastoreio")) opc.push(["pastoreio", 4 * (pasto / PAST.length) * (0.4 + 0.6 * pt) * cerco, PAST.length * 2]);
    if (nNat) opc.push(["coleta", 8 * (vegNat / nNat) * (0.5 + 0.5 * pt) * cerco, nNat * 2.5]);
    opc.sort((a, b) => b[1] - a[1]);
    const meta = c.pop * 1.05 + Math.max(0, c.pop * 25 - c.comida) * 0.05;
    const maxComida = trabalhadores * 0.88;
    const trab: Record<string, number> = {}, prod: Record<string, number> = {};
    let comida = 0, usados = 0;
    for (const [s, r, cap] of opc) {
        trab[s] = 0;
        prod[s] = 0;
        if (comida >= meta || usados >= maxComida || r <= 0.05) continue;
        const w = Math.max(0, Math.min(cap, maxComida - usados, Math.ceil((meta - comida) / r)));
        trab[s] = w;
        prod[s] = w * r;
        comida += w * r;
        usados += w;
    }
    // A coleta, os rebanhos e a caça gastam a natureza
    if (prod.coleta) {
        const tira = (prod.coleta / nNat) * 0.0004;
        for (const i of NAT) m.veg[i] = Math.max(0, m.veg[i] - tira);
    }
    if (prod.pastoreio) {
        const tira = (prod.pastoreio / PAST.length) * 0.0003;
        for (const i of PAST) m.veg[i] = Math.max(0, m.veg[i] - tira);
    }
    const carne = trab.coleta || trab.pastoreio ? cacaHumana(m, c, trab.coleta || 0, trab.pastoreio || 0, rng) : 0;
    prod.caca = carne;
    comida += carne;
    // Os outros setores
    const livres = Math.max(0, trabalhadores - usados);
    const obra = c.obra && c.progresso === 0 ? edificio(c.obra) : undefined;
    const custo = obra ? custoEdificio(obra, nivelCusto(c, obra)) : { madeira: 30, pedra: 20, metal: 5 };
    const falta = (k: "madeira" | "pedra" | "metal") => (obra ? custo[k] > c[k] : false);
    const sobra = (v: number, lim: number) => (v > lim ? 0.15 : 1);
    const cul = p.cultura;
    const rotas = m.t.rotasCid.get(c.id)?.length ?? 0;
    const pesos: Record<string, number> = {
        madeira: (FLOR.length ? 0.2 : 0.04) * (falta("madeira") ? 2.5 : 1) * sobra(c.madeira, 300 + c.pop * 0.2),
        pedra: (0.1 + (falta("pedra") ? 0.3 : 0)) * sobra(c.pedra, 300 + c.pop * 0.2),
        metal: nMina && minerio > 0 ? (0.08 + (falta("metal") ? 0.25 : 0) + (p.guerras.length ? 0.1 : 0)) * sobra(c.metal, 150 + c.pop * 0.05) : 0,
        bens: (0.25 + 0.15 * cul.comercio) * sobra(c.bens, c.pop * 2 + 50),
        saber: 0.03 + 0.12 * cul.saber + 0.03 * (ed.biblioteca || 0) + 0.05 * (ed.universidade || 0),
        fe: 0.03 + 0.1 * cul.fe + 0.03 * (ed.templo || 0),
        comercio: rotas ? 0.04 + 0.14 * cul.comercio + 0.04 * (ed.mercado || 0) : 0,
    };
    let soma = 0;
    for (const k in pesos) soma += pesos[k];
    for (const k in pesos) trab[k] = soma > 0 ? (livres * pesos[k]) / soma : 0;
    prod.madeira = trab.madeira * (FLOR.length ? 1.6 * clamp(FLOR.length / 6, 0.15, 1) : 0.3) * g("bronze", 1.15) * g("ferro", 1.15);
    prod.pedra = trab.pedra * (nMina ? 1.3 : pedraSolo ? 0.6 : 0.3) * g("ferro", 1.1);
    prod.metal = trab.metal * 0.4 * Math.min(1, (minerio / Math.max(1, nMina)) * 1.5) * g("bronze", 1.3);
    prod.bens = trab.bens * 1.1 * g("ceramica", 1.15) * g("roda", 1.1) * g("ferro", 1.1) * g("imprensa", 1.1) * (1 + 0.15 * (ed.mercado || 0));
    prod.saber = (trab.saber * 0.002 + c.pop * 0.00002) * (1 + 0.25 * (ed.biblioteca || 0) + 0.6 * (ed.universidade || 0));
    prod.fe = trab.fe * 0.01 * (1 + 0.3 * (ed.templo || 0));
    prod.comercio = trab.comercio;
    if (prod.madeira && FLOR.length) {
        const tira = (prod.madeira / FLOR.length) * 0.0025;
        for (const i of FLOR) m.veg[i] = Math.max(0, m.veg[i] - tira);
    }
    c.madeira += prod.madeira;
    c.pedra += prod.pedra;
    c.metal += prod.metal;
    c.bens += prod.bens - Math.min(c.bens, c.pop * 0.006);
    // O que sobra demais se perde (estraga, é roubado ou vendido por quase nada)
    const lim = 500 + c.pop;
    c.madeira = Math.min(c.madeira, lim);
    c.pedra = Math.min(c.pedra, lim);
    c.metal = Math.min(c.metal, lim * 0.5);
    c.bens = Math.min(c.bens, 100 + c.pop * 5);
    prod.comida = comida;
    // Comida e fome
    c.comida += comida;
    let mortes = 0;
    if (c.comida >= c.pop) {
        c.comida -= c.pop;
        c.fome *= 0.92;
    } else {
        const f = 1 - c.comida / Math.max(1, c.pop);
        c.comida = 0;
        c.fome = Math.min(1, c.fome * 0.92 + f * 0.12);
        mortes += c.pop * f * 0.003;
    }
    c.comida -= c.comida * (temTec(p, "ceramica") ? 0.003 : 0.006) * (1 - 0.25 * (ed.celeiro || 0));
    c.comida = Math.min(c.comida, c.pop * (40 + 70 * (ed.celeiro || 0)) + 50);
    // Nascimentos, mortes e pestes
    const mor = moradia(c);
    const nasc = c.pop * (0.06 / DIAS_ANO) * ritmo * (1 - c.fome) * (c.pop > mor ? 0.1 : 1) * (0.7 + 0.3 * c.felicidade);
    mortes += c.pop * (0.026 / DIAS_ANO) * ritmo * g("medicina", 0.85) * (1 - 0.05 * (ed.aqueduto || 0));
    if (c.doenca > 0) {
        const S = Math.max(0, 1 - c.doenca - c.imune);
        const beta = 0.13 * g("medicina", 0.7) * (1 - 0.12 * (ed.aqueduto || 0));
        const cura = 0.07 * c.doenca;
        const letal = 0.1 * g("medicina", 0.6) * (1 - 0.2 * (ed.hospital || 0));
        mortes += c.pop * cura * letal;
        c.doenca += beta * c.doenca * S - cura;
        c.imune = Math.min(1, c.imune + cura * (1 - letal));
        if (c.doenca < 0.0005) c.doenca = 0;
    }
    c.imune = Math.max(0, c.imune - 0.0004);
    c.pop = Math.max(0, c.pop + nasc - mortes);
    m.humHoje[0] += nasc;
    m.humHoje[1] += mortes;
    // Soldados e impostos
    const guerra = p.guerras.length > 0;
    const alvo = c.pop * (0.012 + 0.035 * cul.guerra + 0.012 * (ed.quartel || 0)) * (guerra ? 2.5 : 1);
    c.soldados = clamp(c.soldados + (alvo - c.soldados) * 0.02, 0, c.pop * 0.3);
    const gov = GOVERNOS[p.governo];
    p.tesouro += c.pop * 0.0012 * gov.imposto * g("moeda", 1.35) * (1 + 0.15 * (ed.mercado || 0)) * (0.6 + 0.4 * c.lealdade) - c.soldados * 0.0035;
    // Felicidade, cultura e pesquisa
    const alvoFel = clamp(
        0.45 + Math.min(0.2, (c.bens / Math.max(1, c.pop)) * 0.2) + 0.06 * (ed.templo || 0) + (p.religiao >= 0 && c.religiao === p.religiao ? 0.05 : 0) -
        c.fome * 0.6 - c.doenca * 1.5 - (guerra ? 0.08 : 0) - (c.pop > mor ? 0.1 : 0) + (c.lealdade - 0.5) * 0.2,
        0, 1,
    );
    c.felicidade += (alvoFel - c.felicidade) * 0.05;
    c.cultura += 0.02 * Math.sqrt(c.pop) + 0.5 * (ed.templo || 0) + 2 * (ed.monumento || 0) + 0.5 * (ed.biblioteca || 0) + 1.5 * (ed.universidade || 0) + prod.fe * 2;
    p.pesquisa += prod.saber * gov.pesquisa * g("escrita", 1.2) * g("matematica", 1.15) * g("filosofia", 1.15) * g("imprensa", 1.5) * ritmo;
    obraDia(m, c, p, rng);
    // Preços (quanto falta de cada coisa): o comércio leva do barato para o caro
    c.precos = {
        comida: clamp((c.pop * 30 + 10) / (c.comida + 10), 0.2, 5),
        madeira: clamp((custo.madeira * 1.5 + c.pop * 0.05 + 10) / (c.madeira + 10), 0.2, 5),
        pedra: clamp((custo.pedra * 1.5 + c.pop * 0.03 + 10) / (c.pedra + 10), 0.2, 5),
        metal: clamp((custo.metal * 1.5 + c.pop * 0.01 + 5) / (c.metal + 5), 0.2, 5),
        bens: clamp((c.pop * 0.6 + 10) / (c.bens + 10), 0.2, 5),
    };
    c.prod = prod;
    c.trab = trab;
}

/** O comércio de um dia: cada rota leva mercadorias da cidade onde estão baratas para onde estão caras. */
function comercioDia(m: Mundo) {
    for (const r of m.rotas) {
        const a = cidadeDe(m, r.a), b = cidadeDe(m, r.b);
        if (!a || !b || a.cercada || b.cercada) continue;
        const pa = povoDe(m, a.povo), pb = povoDe(m, b.povo);
        if (!pa || !pb || emGuerra(pa, pb.id)) continue;
        const vol = r.volume * (1 + ((a.prod.comercio || 0) + (b.prod.comercio || 0)) * 0.01);
        for (const k of BENS) {
            const xa = a.precos[k] ?? 1, xb = b.precos[k] ?? 1;
            const dif = (xa - xb) / (xa + xb);
            if (Math.abs(dif) < 0.08) continue;
            const de = dif > 0 ? b : a, para = dif > 0 ? a : b;
            const q = Math.min(vol * 0.5 * Math.abs(dif), de[k as Bem] * 0.05);
            if (q <= 0) continue;
            de[k as Bem] -= q;
            para[k as Bem] += q * (r.mar ? 0.95 : 0.9);
            const valor = (q * (xa + xb)) / 2;
            r.valor += valor;
            pa.tesouro += valor * 0.02 * (temTec(pa, "moeda") ? 1.5 : 1);
            if (pb !== pa) pb.tesouro += valor * 0.02 * (temTec(pb, "moeda") ? 1.5 : 1);
        }
    }
}

/** Refaz as rotas de comércio (uma vez por mês): até 4 por cidade, as mais curtas, sem ligar povos em guerra. */
export function ehCosteira(m: Mundo, c: { x: number; y: number }) {
    let mar = false;
    porRaio(m, c.x, c.y, 2.5, (j) => {
        if (m.bioma[j] === B.OCEANO || m.bioma[j] === B.LAGO) mar = true;
    });
    return mar;
}

export function calcularRotas(m: Mundo) {
    const costeira = new Set<number>();
    for (const c of m.cidades) if (ehCosteira(m, c)) costeira.add(c.id);
    const alcance = (p: Povo) => 10 + (temTec(p, "roda") ? 8 : 0) + (temTec(p, "moeda") ? 4 : 0);
    const cand: { a: Cidade; b: Cidade; d: number; mar: boolean }[] = [];
    const cs = m.cidades;
    for (let i = 0; i < cs.length; i++) {
        const a = cs[i], pa = povoDe(m, a.povo);
        if (!pa) continue;
        for (let j = i + 1; j < cs.length; j++) {
            const b = cs[j], pb = povoDe(m, b.povo);
            if (!pb || (pa !== pb && emGuerra(pa, pb.id))) continue;
            const d = Math.hypot(a.x - b.x, a.y - b.y);
            if (d <= Math.min(alcance(pa), alcance(pb)) && caminhoLivre(m, a.x, a.y, b.x, b.y, false)) cand.push({ a, b, d, mar: false });
            else if (d <= 45 && temTec(pa, "navegacao") && temTec(pb, "navegacao") && costeira.has(a.id) && costeira.has(b.id)) cand.push({ a, b, d, mar: true });
        }
    }
    cand.sort((x, y) => x.d - y.d || x.a.id - y.a.id || x.b.id - y.b.id);
    const n = new Map<number, number>();
    const antes = new Map(m.rotas.map((r) => [`${r.a}|${r.b}`, r.valor]));
    m.rotas = [];
    for (const k of cand) {
        if ((n.get(k.a.id) ?? 0) >= 4 || (n.get(k.b.id) ?? 0) >= 4) continue;
        n.set(k.a.id, (n.get(k.a.id) ?? 0) + 1);
        n.set(k.b.id, (n.get(k.b.id) ?? 0) + 1);
        const pa = povoDe(m, k.a.povo)!;
        const vol = Math.min(k.a.pop, k.b.pop) * 0.01 * (temTec(pa, "moeda") ? 1.5 : 1) * (temTec(pa, "roda") ? 1.2 : 1) + 2;
        m.rotas.push({ a: k.a.id, b: k.b.id, volume: vol, mar: k.mar, valor: 0, mes: antes.get(`${k.a.id}|${k.b.id}`) ?? 0 });
    }
    indexarRotas(m);
}

export function indexarRotas(m: Mundo) {
    const t = m.t;
    t.rotasCid = new Map();
    for (const r of m.rotas) {
        for (const id of [r.a, r.b]) {
            const l = t.rotasCid.get(id);
            if (l) l.push(r);
            else t.rotasCid.set(id, [r]);
        }
    }
}

// #endregion

// #region 6c. Civilizações: pesquisa, religião, língua, política, guerra e pessoas

export const tecnologia = (id: string) => TECNOLOGIAS.find((t) => t.id === id);

export function eraDe(p: Povo) {
    let e = 0;
    for (const id of p.tec) e = Math.max(e, tecnologia(id)?.era ?? 0);
    return e;
}

export function capitalDe(m: Mundo, p: Povo) {
    return cidadeDe(m, p.capital) ?? m.cidades.find((c) => c.povo === p.id);
}

export function tituloLider(p: Povo, x: Pessoa) {
    const f = x.sexo === 1;
    switch (p.governo) {
        case "tribo": return f ? "anciã" : "ancião";
        case "chefia": return f ? "chefe" : "chefe";
        case "monarquia": return f ? "rainha" : "rei";
        case "imperio": return f ? "imperatriz" : "imperador";
        case "republica": return f ? "cônsul" : "cônsul";
        case "teocracia": return f ? "suma sacerdotisa" : "sumo sacerdote";
    }
}

export const nomeCompleto = (x: Pessoa) => `${x.nome} ${x.familia}`;

/** Força de cada soldado, pelas tecnologias. */
export function forcaTec(p: Povo) {
    return (temTec(p, "bronze") ? 1.4 : 1) * (temTec(p, "ferro") ? 1.25 : 1) * (temTec(p, "polvora") ? 1.8 : 1) * (temTec(p, "engenharia") ? 1.1 : 1) * p.forca;
}

export function poderMilitar(m: Mundo, p: Povo) {
    let s = 0;
    for (const c of m.cidades) if (c.povo === p.id) s += c.soldados + c.pop * 0.01;
    for (const e of m.exercitos) if (e.povo === p.id) s += e.soldados;
    return s * forcaTec(p);
}

// ----- Pesquisa -----

/** Custo de uma tecnologia: 40% mais barata quando um povo conhecido já a domina (as ideias se espalham). */
export function custoTec(m: Mundo, p: Povo, t: Tecnologia) {
    for (const k of Object.keys(p.relacoes)) {
        const o = povoDe(m, Number(k));
        if (o && o.caiu < 0 && temTec(o, t.id)) return t.custo * 0.6;
    }
    return t.custo;
}

function escolherPesquisa(m: Mundo, p: Povo, rng: Aleatorio) {
    const disp = TECNOLOGIAS.filter((t) => !temTec(p, t.id) && t.requer.every((r) => temTec(p, r)));
    if (!disp.length) {
        p.pesquisando = "";
        return;
    }
    const cul = p.cultura;
    const costa = m.cidades.some((c) => c.povo === p.id && ehCosteira(m, c));
    const peso: Record<string, number> = {
        agricultura: 1.6, pastoreio: 1, mineracao: 0.8, ceramica: 1, roda: 0.8 + cul.comercio, bronze: 0.7 + cul.guerra, escrita: 0.8 + cul.saber,
        navegacao: costa ? 0.6 + cul.comercio : 0.15, moeda: 0.6 + cul.comercio, ferro: 0.6 + cul.guerra, arquitetura: 0.6 + cul.tradicao,
        matematica: 0.6 + cul.saber, filosofia: 0.5 + cul.saber, medicina: 0.6, engenharia: 0.7, imprensa: 0.6 + cul.saber, polvora: 0.5 + cul.guerra,
    };
    let melhor = disp[0], mv = -1;
    for (const t of disp) {
        const v = ((peso[t.id] ?? 1) * (0.6 + 0.8 * rng.proximo())) / Math.sqrt(t.custo + 50);
        if (v > mv) {
            mv = v;
            melhor = t;
        }
    }
    p.pesquisando = melhor.id;
}

export function aprender(m: Mundo, p: Povo, t: Tecnologia, como = "") {
    if (temTec(p, t.id)) return;
    const antes = eraDe(p);
    p.tec.push(t.id);
    if (p.pesquisando === t.id) p.pesquisando = "";
    const cap = capitalDe(m, p);
    registrarCivil(m, "tecnologia", `Os ${p.nome} descobriram: ${t.nome}${como}.`, cap, p.id);
    const era = eraDe(p);
    if (era > antes) registrarCivil(m, "tecnologia", `Os ${p.nome} entraram na ${ERAS[era]}.`, cap, p.id);
}

function pesquisaDia(m: Mundo, p: Povo, rng: Aleatorio) {
    if (!p.pesquisando || temTec(p, p.pesquisando)) escolherPesquisa(m, p, rng);
    const t = tecnologia(p.pesquisando);
    if (!t) return;
    const custo = custoTec(m, p, t);
    if (p.pesquisa >= custo) {
        p.pesquisa -= custo;
        aprender(m, p, t);
    }
}

// ----- Líderes e governo -----

export function escolherLider(m: Mundo, p: Povo, rng: Aleatorio): Pessoa | undefined {
    const cap = capitalDe(m, p);
    if (!cap) return undefined;
    const antigo = pessoaDe(m, p.lider);
    const cand = m.pessoas.filter((x) => x.vivo && x.povo === p.id && x.papel !== "lider" && idadeAnos(m, x) >= 18);
    const melhor = (f: (x: Pessoa) => number) => cand.reduce<Pessoa | undefined>((b, x) => (!b || f(x) > f(b) ? x : b), undefined);
    let novo: Pessoa | undefined;
    switch (p.governo) {
        case "monarquia":
        case "imperio":
            // Herdeiro da família que governa
            novo = novaPessoa(m, rng, p, cap, "lider", 18 + rng.int(22), p.dinastia || antigo?.familia);
            break;
        case "republica":
            novo = melhor((x) => x.prestigio + x.tracos.ambicao * 3);
            break;
        case "teocracia":
            novo = cand.filter((x) => x.papel === "sacerdote").sort((a, b) => b.prestigio - a.prestigio)[0];
            break;
        case "chefia":
            novo = melhor((x) => x.prestigio + x.tracos.coragem * 4 + (x.papel === "general" ? 3 : 0));
            break;
        default:
            novo = melhor((x) => x.prestigio + idadeAnos(m, x) * 0.05);
    }
    if (novo && novo.prestigio < 1 && p.governo !== "monarquia" && p.governo !== "imperio" && rng.chance(0.5)) novo = undefined;
    if (!novo) novo = novaPessoa(m, rng, p, cap, "lider", 25 + rng.int(25));
    novo.papel = "lider";
    novo.cidade = cap.id;
    p.lider = novo.id;
    if ((p.governo === "monarquia" || p.governo === "imperio") && !p.dinastia) p.dinastia = novo.familia;
    if (p.governo === "republica") p.eleicao = m.passo + 5 * ANO_PASSOS;
    feito(m, novo, `Passou a governar os ${p.nome} como ${tituloLider(p, novo)}.`, 2);
    return novo;
}

/** Escolhe quem governa depois de uma morte. Devolve o texto para o histórico. */
function sucessao(m: Mundo, povo: Povo, rng: Aleatorio) {
    povo.lider = -1;
    if (povo.caiu >= 0) return "";
    let txt = "";
    if ((povo.governo === "monarquia" || povo.governo === "imperio") && rng.chance(0.15 + 0.2 * (1 - povo.estabilidade))) {
        povo.estabilidade = Math.max(0, povo.estabilidade - 0.15);
        txt = " Houve uma disputa pelo trono.";
    }
    const novo = escolherLider(m, povo, rng);
    if (novo) txt += ` Agora governa ${tituloLider(povo, novo)} ${nomeCompleto(novo)}.`;
    return txt;
}

export function morrerPessoa(m: Mundo, x: Pessoa, causa: string, rng: Aleatorio) {
    if (!x.vivo) return;
    x.vivo = false;
    x.morte = m.passo;
    x.causa = causa;
    const p = povoDe(m, x.povo);
    if (!p) return;
    const lugar = cidadeDe(m, x.cidade) ?? capitalDe(m, p);
    if (p.lider === x.id) {
        const morreu = `Morreu ${tituloLider(p, x)} ${nomeCompleto(x)}, que governava os ${p.nome} (${causa}, aos ${idadeAnos(m, x)} anos).`;
        registrarCivil(m, "politica", morreu + sucessao(m, p, rng), lugar, p.id);
    } else if (x.prestigio >= 4) {
        registrarCivil(m, "pessoa", `Morreu ${nomeCompleto(x)}, ${PAPEIS[x.papel]?.toLowerCase() ?? "habitante"} dos ${p.nome} (${causa}, aos ${idadeAnos(m, x)} anos).`, lugar, p.id);
    }
}

export function mudarGoverno(m: Mundo, p: Povo, g: Governo, motivo: string) {
    if (p.governo === g) return;
    const antes = p.governo;
    p.governo = g;
    const lider = pessoaDe(m, p.lider);
    if ((g === "monarquia" || g === "imperio") && lider) p.dinastia = lider.familia;
    if (g === "republica") p.eleicao = m.passo + 5 * ANO_PASSOS;
    registrarCivil(m, "politica", `${motivo}: os ${p.nome} passaram de ${GOVERNOS[antes].nome.toLowerCase()} a ${GOVERNOS[g].nome.toLowerCase()}.`, capitalDe(m, p), p.id);
}

function reformar(m: Mundo, p: Povo, lider: Pessoa, rng: Aleatorio) {
    const n = cidadesDe(m, p.id).length;
    let novo: Governo | null = null;
    if (p.governo === "tribo" && (n >= 2 || populacaoPovo(m, p.id) > 700)) novo = "chefia";
    else if (p.governo === "chefia" && temTec(p, "escrita") && n >= 2) novo = "monarquia";
    else if (p.governo === "monarquia" && n >= 7) novo = "imperio";
    if ((p.governo === "monarquia" || p.governo === "chefia") && temTec(p, "filosofia") && p.cultura.comercio + p.cultura.saber > 1.15 && rng.chance(0.3)) novo = "republica";
    if (p.religiao >= 0 && p.cultura.fe > 0.85 && p.governo !== "teocracia" && rng.chance(0.08)) novo = "teocracia";
    if (!novo) return;
    mudarGoverno(m, p, novo, `${maiuscula(tituloLider(p, lider))} ${nomeCompleto(lider)} reformou o governo`);
    feito(m, lider, `Mudou o governo para ${GOVERNOS[novo].nome.toLowerCase()}.`, 2);
}

function golpe(m: Mundo, p: Povo, gen: Pessoa, rng: Aleatorio) {
    const antigo = pessoaDe(m, p.lider);
    if (antigo && antigo.vivo) {
        if (rng.chance(0.5)) {
            antigo.vivo = false;
            antigo.morte = m.passo;
            antigo.causa = "morto no golpe";
        } else {
            antigo.papel = "comum";
            feito(m, antigo, "Foi tirado do poder num golpe.", 0);
        }
    }
    gen.papel = "lider";
    p.lider = gen.id;
    const n = cidadesDe(m, p.id).length;
    const g: Governo = temTec(p, "escrita") ? (n >= 6 ? "imperio" : "monarquia") : "chefia";
    p.dinastia = gen.familia;
    p.estabilidade = 0.45;
    p.crise = 0;
    feito(m, gen, "Tomou o poder num golpe.", 4);
    registrarCivil(m, "politica", `Golpe! ${nomeCompleto(gen)}, general dos ${p.nome}, tomou o poder${antigo ? ` de ${nomeCompleto(antigo)}` : ""}.`, capitalDe(m, p), p.id);
    if (p.governo !== g) mudarGoverno(m, p, g, "Depois do golpe");
}

function revolucao(m: Mundo, p: Povo, rng: Aleatorio) {
    const cs = cidadesDe(m, p.id);
    if (cs.length >= 3 && rng.chance(0.45)) {
        guerraCivil(m, p, cs, rng);
        return;
    }
    let g: Governo = temTec(p, "escrita") ? "monarquia" : "chefia";
    if (temTec(p, "filosofia") && p.cultura.comercio + p.cultura.saber > 0.9) g = "republica";
    else if (p.religiao >= 0 && p.cultura.fe > 0.65) g = "teocracia";
    if (g === p.governo) g = p.governo === "chefia" ? "tribo" : p.governo === "republica" ? "monarquia" : "chefia";
    const antigo = pessoaDe(m, p.lider);
    if (antigo && antigo.vivo) {
        antigo.vivo = false;
        antigo.morte = m.passo;
        antigo.causa = "morto na revolução";
    }
    p.lider = -1;
    p.dinastia = "";
    registrarCivil(m, "politica", `Revolução entre os ${p.nome}: o povo derrubou o governo${antigo ? ` de ${nomeCompleto(antigo)}` : ""}.`, capitalDe(m, p), p.id);
    mudarGoverno(m, p, g, "Depois da revolução");
    p.estabilidade = 0.5;
    p.crise = 0;
    p.cultura.tradicao = clamp(p.cultura.tradicao - 0.1, 0, 1);
    const novo = escolherLider(m, p, rng);
    if (novo) feito(m, novo, "Liderou a revolução.", 4);
}

/** Algumas cidades formam um povo novo, com uma língua que nasce da antiga. */
export function separar(m: Mundo, p: Povo, cidades: Cidade[], rng: Aleatorio, motivo: string): Povo {
    const base = linguaDe(m, cidades[0].lingua) ?? linguaDe(m, p.lingua)!;
    const l = novaLingua(m, rng, base);
    const g: Governo = temTec(p, "escrita") ? "monarquia" : "chefia";
    const np = novoPovo(m, rng, {
        lingua: l, cultura: culturaAleatoria(rng, p.cultura), origem: p, religiao: cidades[0].religiao >= 0 ? cidades[0].religiao : p.religiao, tec: p.tec, governo: g,
    });
    let popSep = 0;
    for (const c of cidades) popSep += c.pop;
    const parte = clamp(popSep / Math.max(1, populacaoPovo(m, p.id)), 0, 1);
    np.tesouro = Math.max(0, p.tesouro * parte);
    p.tesouro -= np.tesouro;
    for (const c of cidades) {
        c.povo = np.id;
        c.origem = np.id;
        c.lealdade = 0.85;
        c.lingua = l.id;
        c.obra = "";
        c.progresso = 0;
    }
    np.capital = cidades.reduce((a, b) => (b.pop > a.pop ? b : a)).id;
    if (cidades.some((c) => c.id === p.capital)) p.capital = capitalDe(m, p)?.id ?? -1;
    for (const x of m.pessoas) if (x.vivo && x.povo === p.id && x.id !== p.lider && cidades.some((c) => c.id === x.cidade)) x.povo = np.id;
    escolherLider(m, np, rng);
    np.relacoes[p.id] = -50;
    p.relacoes[np.id] = -50;
    indexarTerritorio(m);
    registrarCivil(m, "civilizacao", `${listaNomes(cidades.map((c) => c.nome))} ${cidades.length > 1 ? "se separaram" : "se separou"} dos ${p.nome} e ${cidades.length > 1 ? "formaram" : "formou"} os ${np.nome} (${motivo}). A língua de lá agora é o ${l.nome}.`, cidades[0], np.id, p.id);
    return np;
}

function listaNomes(l: string[]) {
    if (l.length <= 1) return l[0] ?? "";
    if (l.length > 4) return `${l.slice(0, 3).join(", ")} e mais ${l.length - 3} cidades`;
    return `${l.slice(0, -1).join(", ")} e ${l[l.length - 1]}`;
}

function guerraCivil(m: Mundo, p: Povo, cs: Cidade[], rng: Aleatorio) {
    const cap = capitalDe(m, p) ?? cs[0];
    const longe = [...cs].filter((c) => c.id !== cap.id).sort((a, b) => Math.hypot(b.x - cap.x, b.y - cap.y) - Math.hypot(a.x - cap.x, a.y - cap.y) || a.id - b.id);
    const rebeldes = longe.slice(0, Math.max(1, Math.floor(cs.length * 0.4)));
    const np = separar(m, p, rebeldes, rng, "guerra civil");
    declararGuerra(m, np, p, "guerra civil", rng);
}

// ----- Religião -----

function normalizarCrencas(c: Cidade) {
    let s = 0;
    for (const k of Object.keys(c.crencas)) {
        if (c.crencas[k] < 0.002) delete c.crencas[k];
        else s += c.crencas[k];
    }
    if (s > 1) for (const k of Object.keys(c.crencas)) c.crencas[k] /= s;
    let melhor = -1, mv = 0.25;
    for (const k of Object.keys(c.crencas)) {
        if (c.crencas[k] > mv) {
            mv = c.crencas[k];
            melhor = Number(k);
        }
    }
    c.religiao = melhor;
}

function somarCrenca(c: Cidade, r: number, v: number) {
    c.crencas[r] = clamp((c.crencas[r] ?? 0) + v, 0, 1);
    // Quem se converte deixa a crença antiga
    if (v > 0) for (const k of Object.keys(c.crencas)) if (Number(k) !== r) c.crencas[k] = Math.max(0, c.crencas[k] - v * 0.5);
}

export function fundarReligiao(m: Mundo, p: Povo, c: Cidade, profeta: Pessoa | null, rng: Aleatorio, base?: Religiao): Religiao {
    const l = linguaDe(m, c.lingua) ?? linguaDe(m, p.lingua)!;
    const culto = base && rng.chance(0.6) ? base.culto : sortear(rng, Object.keys(CULTOS));
    let nome = "";
    for (let t = 0; t < 8 && (!nome || NOME_RUIM.test(nome) || m.religioes.some((r) => r.nome === nome)); t++) nome = maiuscula(juntar(palavra(l, rng, 1, 2), sortear(rng, FINS_RELIGIAO)));
    const r: Religiao = {
        id: m.proximoCivil++, nome, culto,
        pacifismo: base ? clamp(base.pacifismo + rng.normal() * 0.25, 0, 1) : rng.proximo(),
        proselitismo: base ? clamp(base.proselitismo + rng.normal() * 0.2, 0.05, 1) : rng.entre(0.2, 1),
        fundador: p.id, profeta: profeta ? nomeCompleto(profeta) : "", criada: m.passo, origem: base ? base.id : -1,
        cor: novaCor(m.religioes.length, 80, 0.6, 0.62), extinta: -1,
    };
    m.religioes.push(r);
    somarCrenca(c, r.id, base ? 0.3 : 0.4);
    if (!base) {
        p.religiao = r.id;
        for (const o of cidadesDe(m, p.id)) somarCrenca(o, r.id, 0.12);
    }
    for (const o of cidadesDe(m, p.id)) normalizarCrencas(o);
    if (profeta) {
        profeta.papel = "sacerdote";
        feito(m, profeta, base ? `Rompeu com o ${base.nome} e fundou o ${r.nome}.` : `Fundou o ${r.nome}, que cultua ${CULTOS[culto]}.`, 5);
    }
    const quem = profeta ? `, pregado por ${nomeCompleto(profeta)}` : "";
    registrarCivil(m, "religiao", base ? `Em ${c.nome}, um grupo rompeu com o ${base.nome} e criou o ${r.nome}${quem}.` : `Nasceu o ${r.nome} entre os ${p.nome}${quem}. Ele cultua ${CULTOS[culto]}.`, c, p.id);
    return r;
}

function religioesMes(m: Mundo, rng: Aleatorio) {
    for (const c of m.cidades) {
        const p = povoDe(m, c.povo);
        if (!p) continue;
        const fe = ((c.prod.fe || 0) / Math.max(1, c.pop)) * 100;
        if (p.religiao >= 0) somarCrenca(c, p.religiao, 0.008 + 0.01 * (c.edificios.templo || 0) + Math.min(0.03, fe * 0.01));
    }
    // As crenças viajam pelas rotas de comércio
    for (const r of m.rotas) {
        const a = cidadeDe(m, r.a), b = cidadeDe(m, r.b);
        if (!a || !b) continue;
        const ids = [...new Set([...Object.keys(a.crencas), ...Object.keys(b.crencas)].map(Number))].sort((x, y) => x - y);
        for (const id of ids) {
            const rel = religiaoDe(m, id);
            if (!rel) continue;
            const d = ((b.crencas[id] ?? 0) - (a.crencas[id] ?? 0)) * 0.03 * rel.proselitismo;
            if (d > 0) somarCrenca(a, id, d);
            else if (d < 0) somarCrenca(b, id, -d);
        }
    }
    for (const c of m.cidades) normalizarCrencas(c);
    // Religião oficial de cada povo
    for (const p of povosVivos(m)) {
        const cs = cidadesDe(m, p.id);
        let total = 0;
        const fiel: Record<string, number> = {};
        for (const c of cs) {
            total += c.pop;
            for (const k of Object.keys(c.crencas)) fiel[k] = (fiel[k] ?? 0) + c.crencas[k] * c.pop;
        }
        if (!total) continue;
        let melhor = -1, mv = 0;
        for (const k of Object.keys(fiel)) if (fiel[k] > mv) { mv = fiel[k]; melhor = Number(k); }
        const oficial = p.religiao >= 0 ? (fiel[p.religiao] ?? 0) / total : 0;
        if (melhor >= 0 && melhor !== p.religiao && mv / total > Math.max(0.35, oficial + 0.2) && rng.chance(0.15)) {
            const r = religiaoDe(m, melhor)!;
            p.religiao = melhor;
            registrarCivil(m, "religiao", `Os ${p.nome} adotaram o ${r.nome} como religião oficial.`, capitalDe(m, p), p.id);
        }
        // Uma religião própria pode nascer em quem ainda não tem nenhuma
        if (p.religiao < 0 && total > 250 && rng.chance(0.006 * (0.3 + p.cultura.fe))) {
            const c = capitalDe(m, p)!;
            const prof = m.pessoas.find((x) => x.vivo && x.povo === p.id && x.papel === "sacerdote") ?? novaPessoa(m, rng, p, c, "sacerdote", 25 + rng.int(20));
            fundarReligiao(m, p, c, prof, rng);
        }
    }
    for (const r of m.religioes) {
        if (r.extinta >= 0) continue;
        const viva = m.cidades.some((c) => (c.crencas[r.id] ?? 0) * c.pop >= 1) || m.povos.some((p) => p.caiu < 0 && p.religiao === r.id);
        if (!viva && m.passo - r.criada > ANO_PASSOS) {
            r.extinta = m.passo;
            registrarCivil(m, "religiao", `O ${r.nome} desapareceu: ninguém mais segue essa religião.`);
        }
    }
}

// ----- Língua e cultura -----

function linguasMes(m: Mundo, rng: Aleatorio) {
    for (const c of m.cidades) {
        const p = povoDe(m, c.povo);
        if (!p || c.lingua === p.lingua) continue;
        if (rng.chance(0.006 * (0.5 + c.lealdade) * (1.3 - p.cultura.tradicao * 0.6))) c.lingua = p.lingua;
    }
    // Cidades muito longe da capital acabam falando uma língua própria
    for (const p of povosVivos(m)) {
        const l = linguaDe(m, p.lingua);
        const cap = capitalDe(m, p);
        if (!l || !cap || m.passo - l.criada < 150 * ANO_PASSOS || !rng.chance(0.004)) continue;
        const longe = cidadesDe(m, p.id).filter((c) => c.lingua === p.lingua && Math.hypot(c.x - cap.x, c.y - cap.y) > 45);
        if (longe.length < 2) continue;
        const nova = novaLingua(m, rng, l);
        for (const c of longe) c.lingua = nova.id;
        registrarCivil(m, "cultura", `O ${l.nome} falado longe da capital dos ${p.nome} mudou tanto que virou outra língua: o ${nova.nome}.`, longe[0], p.id);
    }
    for (const l of m.linguas) {
        if (l.extinta >= 0) continue;
        if (!m.cidades.some((c) => c.lingua === l.id) && !m.povos.some((p) => p.caiu < 0 && p.lingua === l.id)) {
            l.extinta = m.passo;
            registrarCivil(m, "cultura", `Ninguém mais fala o ${l.nome}.`);
        }
    }
}

function culturaMes(m: Mundo, p: Povo, rng: Aleatorio) {
    const c = p.cultura;
    const rotas = m.rotas.filter((r) => cidadeDe(m, r.a)?.povo === p.id || cidadeDe(m, r.b)?.povo === p.id).length;
    const anda = (k: keyof Cultura, alvo: number) => (c[k] = clamp(c[k] + rng.normal() * 0.006 + alvo, 0.02, 0.98));
    anda("guerra", p.guerras.length ? 0.003 : -0.0008);
    anda("comercio", Math.min(0.003, rotas * 0.0004) - 0.0005);
    anda("fe", p.religiao >= 0 ? 0.0002 : -0.0004);
    anda("saber", (temTec(p, "escrita") ? 0.0005 : 0) + (temTec(p, "imprensa") ? 0.001 : 0) - 0.0004);
    anda("tradicao", (temTec(p, "imprensa") ? -0.001 : 0.0004));
}

// ----- Estabilidade e povos -----

function estabilidadeMes(m: Mundo, p: Povo, rng: Aleatorio) {
    const cs = cidadesDe(m, p.id);
    let pop = 0, fome = 0, leal = 0, fel = 0, fieis = 0;
    for (const c of cs) {
        pop += c.pop;
        fome += c.fome * c.pop;
        leal += c.lealdade * c.pop;
        fel += c.felicidade * c.pop;
        if (p.religiao >= 0) fieis += (c.crencas[p.religiao] ?? 0) * c.pop;
    }
    pop = Math.max(1, pop);
    const gov = GOVERNOS[p.governo];
    const lider = pessoaDe(m, p.lider);
    const limite = 3 + (temTec(p, "escrita") ? 3 : 0) + (temTec(p, "arquitetura") ? 2 : 0) + (p.governo === "imperio" ? 5 : p.governo === "monarquia" ? 2 : p.governo === "republica" ? 3 : 0);
    let s = 0.6 + gov.estabilidade;
    s -= 0.07 * p.guerras.length;
    s -= 0.35 * (fome / pop);
    s -= 0.25 * (1 - leal / pop);
    s -= 0.04 * Math.max(0, cs.length - limite);
    s += p.religiao >= 0 ? 0.12 * (fieis / pop) - 0.03 : 0;
    s += lider && lider.vivo ? (lider.tracos.bondade - 0.5) * 0.15 : -0.15;
    s -= p.tesouro < 0 ? 0.15 : 0;
    s -= p.cansaco * 0.2;
    s += (fel / pop - 0.5) * 0.3;
    s -= temTec(p, "imprensa") ? 0.04 : 0;
    p.estabilidade = clamp(p.estabilidade + (clamp(s, 0, 1) - p.estabilidade) * 0.15, 0, 1);
    p.cansaco = p.guerras.length ? Math.min(1, p.cansaco + 0.025) : Math.max(0, p.cansaco - 0.04);
    p.crise = p.estabilidade < 0.25 ? p.crise + 1 : 0;
    if (p.tesouro < 0) for (const c of cs) c.soldados *= 0.97;
    if (p.crise >= 4 && rng.chance(0.25 * m.regras.revoltas)) revolucao(m, p, rng);
}

export function queda(m: Mundo, p: Povo, causa: string) {
    if (p.caiu >= 0) return;
    p.caiu = m.passo;
    p.causaQueda = causa;
    for (const o of m.povos) {
        o.guerras = o.guerras.filter((g) => g !== p.id);
        o.aliados = o.aliados.filter((g) => g !== p.id);
    }
    p.guerras = [];
    p.aliados = [];
    m.exercitos = m.exercitos.filter((e) => e.povo !== p.id);
    for (const x of m.pessoas) {
        if (!x.vivo || x.povo !== p.id) continue;
        const c = cidadeDe(m, x.cidade);
        if (c) {
            x.povo = c.povo;
            if (x.papel === "lider") x.papel = "comum";
        } else {
            x.vivo = false;
            x.morte = m.passo;
            x.causa = "desapareceu com seu povo";
        }
    }
    p.lider = -1;
    const anos = Math.floor((m.passo - p.fundado) / ANO_PASSOS);
    registrarCivil(m, "civilizacao", `Os ${p.nome} deixaram de existir (${causa}), depois de ${anos} ${anos === 1 ? "ano" : "anos"}.`, null, p.id);
}

/** Tira uma cidade do mundo (abandonada, destruída ou engolida pela água). */
export function removerCidade(m: Mundo, c: Cidade, motivo: string, rng: Aleatorio) {
    const p = povoDe(m, c.povo);
    m.cidades = m.cidades.filter((o) => o !== c);
    m.t.cidPorId.delete(c.id);
    m.rotas = m.rotas.filter((r) => r.a !== c.id && r.b !== c.id);
    indexarRotas(m);
    for (const e of m.exercitos) {
        if (e.alvo === c.id && e.estado !== 2) e.estado = 2;
        if (e.origem === c.id) e.origem = -1;
    }
    registrarCivil(m, "cidade", `${c.nome} ${motivo}.`, c, c.povo);
    if (p) {
        const resto = cidadesDe(m, p.id);
        for (const x of m.pessoas) if (x.vivo && x.cidade === c.id) {
            if (resto.length) x.cidade = resto[0].id;
            else morrerPessoa(m, x, "a cidade acabou", rng);
        }
        if (p.capital === c.id) p.capital = resto.length ? resto.reduce((a, b) => (b.pop > a.pop ? b : a)).id : -1;
        if (!resto.length) queda(m, p, "a última cidade acabou");
    }
    recalcularTerritorio(m);
}

// ----- Cidades: lealdade, migração, colonização e pestes -----

/** Colonos saem de uma cidade e fundam outra num bom lugar por perto (atravessam a água com Navegação). */
export function colonizar(m: Mundo, p: Povo, origem: Cidade, rng: Aleatorio, explorador = false): Cidade | null {
    if (m.cidades.length >= MAX_CIDADES || origem.pop < 220) return null;
    const ideal = climaDoPovo(especieDoPovo(m, p));
    const mar = temTec(p, "navegacao");
    const alcance = 10 + (temTec(p, "roda") ? 6 : 0) + (explorador ? 8 : 0) + (mar ? 18 : 0);
    let melhor = -1, nota = 0.4;
    for (let t = 0; t < 120; t++) {
        const ang = rng.entre(0, Math.PI * 2), d = rng.entre(6, alcance);
        const x = Math.round(origem.x + Math.cos(ang) * d), y = Math.round(origem.y + Math.sin(ang) * d);
        if (x < 1 || y < 1 || x >= m.W - 1 || y >= m.H - 1) continue;
        const i = y * m.W + x;
        const dono = m.terr[i];
        if (dono && dono !== origem.id && cidadeDe(m, dono)?.povo !== p.id) continue;
        if (distCidade(m, x, y) < 6) continue;
        const s = notaLocal(m, i, ideal) - d * 0.02;
        if (s <= nota || !caminhoLivre(m, origem.x, origem.y, x, y, mar)) continue;
        melhor = i;
        nota = s;
    }
    if (melhor < 0) return null;
    const n = Math.min(origem.pop * 0.25, 60 + rng.int(60));
    origem.pop -= n;
    const c = fundarCidade(m, rng, p, melhor, n, origem);
    const levar = Math.min(origem.comida, n * 20);
    origem.comida -= levar;
    c.comida = levar;
    recalcularTerritorio(m);
    usoDaTerra(m, c);
    registrarCivil(m, "cidade", `Colonos de ${origem.nome} fundaram ${c.nome}.`, c, p.id);
    return c;
}

export function iniciarPeste(m: Mundo, c: Cidade, doUsuario = false) {
    if (c.doenca > 0) return false;
    c.doenca = 0.005;
    if (doUsuario) registrarCivil(m, "intervencao", `Você começou uma peste em ${c.nome}.`, c, c.povo);
    else avisarPeste(m, c, `Uma peste começou em ${c.nome}.`);
    return true;
}

/** No máximo um registro de peste por povo a cada 6 meses (uma onda passa por muitas cidades). */
function avisarPeste(m: Mundo, c: Cidade, txt: string) {
    const dia = dataDe(m.passo).dia, k = "peste" + c.povo;
    if (m.avisos[k] !== undefined && dia - m.avisos[k] < 180) return;
    m.avisos[k] = dia;
    registrarCivil(m, "doenca", txt, c, c.povo);
}

function cidadesMes(m: Mundo, rng: Aleatorio) {
    for (const c of [...m.cidades]) {
        const p = povoDe(m, c.povo);
        if (!p) continue;
        if (bloqueia(m.bioma[c.y * m.W + c.x])) {
            removerCidade(m, c, "foi engolida pelas águas", rng);
            continue;
        }
        if (c.pop < 10) {
            removerCidade(m, c, c.fome > 0.3 ? "foi abandonada por causa da fome" : "foi abandonada", rng);
            continue;
        }
        // Lealdade das cidades conquistadas
        c.lealdade = clamp(
            c.lealdade + 0.015 + (c.lingua === p.lingua ? 0.01 : 0) + (p.religiao >= 0 && c.religiao === p.religiao ? 0.01 : -0.005) - (c.fome > 0.2 ? 0.03 : 0),
            0, 1,
        );
        if (c.origem !== c.povo && c.lealdade > 0.95 && c.lingua === p.lingua) c.origem = c.povo;
        if (c.origem !== c.povo && c.lealdade < 0.3 && rng.chance(0.03 * m.regras.revoltas * (1 - p.estabilidade) * (1 - c.lealdade))) {
            revoltaCidade(m, c, p, rng);
            continue;
        }
        // Gente que sai: para outra cidade do mesmo povo, ou para fundar uma nova
        const apertada = c.pop > moradia(c) * 0.95 || c.fome > 0.15;
        if (c.pop > 300 && rng.chance((apertada ? 0.06 : 0.008) * (0.6 + p.cultura.comercio * 0.4 + 0.3))) colonizar(m, p, c, rng);
        if (c.fome > 0.25) {
            const destino = m.cidades.find((o) => o !== c && o.povo === p.id && o.fome < 0.05 && o.pop < moradia(o) * 0.9 && Math.hypot(o.x - c.x, o.y - c.y) < 25);
            if (destino) {
                const n = c.pop * 0.03;
                c.pop -= n;
                destino.pop += n;
            }
        }
        // Pestes começam nas cidades grandes
        if (m.regras.doencas && c.doenca === 0 && c.pop > 400 && c.imune < 0.3 && rng.chance(0.0012 * Math.pow(c.pop / 2000, 1.2) * (1 - 0.15 * (c.edificios.aqueduto || 0)))) iniciarPeste(m, c);
    }
    // ... e viajam pelas rotas de comércio
    if (m.regras.doencas) {
        for (const r of m.rotas) {
            const a = cidadeDe(m, r.a), b = cidadeDe(m, r.b);
            if (!a || !b) continue;
            if (a.doenca > 0.01 && b.doenca === 0 && b.imune < 0.4 && rng.chance(0.15)) {
                b.doenca = 0.004;
                avisarPeste(m, b, `A peste chegou a ${b.nome}, vinda de ${a.nome} pelas rotas de comércio.`);
            } else if (b.doenca > 0.01 && a.doenca === 0 && a.imune < 0.4 && rng.chance(0.15)) {
                a.doenca = 0.004;
                avisarPeste(m, a, `A peste chegou a ${a.nome}, vinda de ${b.nome} pelas rotas de comércio.`);
            }
        }
    }
}

function revoltaCidade(m: Mundo, c: Cidade, p: Povo, rng: Aleatorio) {
    const orig = povoDe(m, c.origem);
    if (orig && orig.caiu >= 0) {
        // Um povo que tinha caído volta a existir
        orig.caiu = -1;
        orig.causaQueda = "";
        orig.guerras = [];
        orig.aliados = [];
        orig.estabilidade = 0.6;
        orig.crise = 0;
        c.povo = orig.id;
        c.lealdade = 0.9;
        orig.capital = c.id;
        escolherLider(m, orig, rng);
        indexarTerritorio(m);
        registrarCivil(m, "civilizacao", `${c.nome} se revoltou contra os ${p.nome}, e os ${orig.nome} voltaram a existir.`, c, orig.id, p.id);
        declararGuerra(m, orig, p, "revolta", rng);
    } else if (orig && orig.caiu < 0) {
        c.povo = orig.id;
        c.lealdade = 0.9;
        indexarTerritorio(m);
        registrarCivil(m, "civilizacao", `${c.nome} se revoltou contra os ${p.nome} e voltou para os ${orig.nome}.`, c, orig.id, p.id);
    } else {
        separar(m, p, [c], rng, "revolta");
    }
    if (p.capital === c.id) p.capital = capitalDe(m, p)?.id ?? -1;
    if (!cidadesDe(m, p.id).length) queda(m, p, "a última cidade se revoltou");
}

// ----- Pessoas notáveis -----

function pessoasMes(m: Mundo, rng: Aleatorio) {
    for (const x of m.pessoas) {
        if (!x.vivo) continue;
        let p = povoDe(m, x.povo);
        let c = cidadeDe(m, x.cidade);
        if (c && p && c.povo !== p.id) {
            // A cidade mudou de dono: quem governa ou comanda foge; os outros passam a ser do novo povo
            const destino = p.caiu < 0 ? capitalDe(m, p) : undefined;
            if (destino && (x.papel === "lider" || x.papel === "general")) c = destino;
            else {
                if (x.papel === "lider") x.papel = "comum";
                x.povo = c.povo;
                p = povoDe(m, c.povo);
            }
            x.cidade = c.id;
        }
        if (!p || !c) {
            morrerPessoa(m, x, "perdeu-se", rng);
            continue;
        }
        const idade = idadeAnos(m, x);
        const pm = 0.0008 + Math.max(0, idade - 40) * 0.0009 + Math.max(0, idade - 65) * 0.004 + c.fome * 0.01 + c.doenca * 0.06;
        if (rng.chance(pm)) {
            morrerPessoa(m, x, c.doenca > 0.02 && rng.chance(0.5) ? "peste" : c.fome > 0.3 && rng.chance(0.5) ? "fome" : idade > 55 ? "velhice" : "doença", rng);
            continue;
        }
        x.nec.seguranca = clamp(1 - c.fome - c.doenca * 3 - (p.guerras.length ? 0.25 : 0) - (c.cercada ? 0.4 : 0), 0, 1);
        x.nec.riqueza = clamp(0.3 + (c.bens / Math.max(1, c.pop)) * 0.5 + (x.papel === "mercador" ? 0.2 : 0), 0, 1);
        x.nec.prestigio = clamp(x.prestigio / 12, 0, 1);
        x.nec.proposito = Math.max(0, x.nec.proposito - 0.04);
        agirPessoa(m, x, p, c, rng);
    }
    for (const p of povosVivos(m)) {
        const l = pessoaDe(m, p.lider);
        if (!l || !l.vivo) escolherLider(m, p, rng);
        else if (p.governo === "republica" && m.passo >= p.eleicao) eleicao(m, p, l, rng);
        novosNotaveis(m, p, rng);
    }
    // Guarda só os mortos importantes (e no máximo MAX_PESSOAS_GUARDADAS pessoas)
    m.pessoas = m.pessoas.filter((x) => x.vivo || x.doUsuario || x.prestigio >= 3);
    if (m.pessoas.length > MAX_PESSOAS_GUARDADAS) {
        const mortos = m.pessoas.filter((x) => !x.vivo).sort((a, b) => a.prestigio - b.prestigio || a.morte - b.morte);
        const tirar = new Set(mortos.slice(0, m.pessoas.length - MAX_PESSOAS_GUARDADAS));
        m.pessoas = m.pessoas.filter((x) => !tirar.has(x));
    }
    m.t.pesPorId = new Map(m.pessoas.map((x) => [x.id, x]));
}

function eleicao(m: Mundo, p: Povo, atual: Pessoa, rng: Aleatorio) {
    p.eleicao = m.passo + 5 * ANO_PASSOS;
    const cand = m.pessoas.filter((x) => x.vivo && x.povo === p.id && x.papel !== "lider" && idadeAnos(m, x) >= 25);
    const nota = (x: Pessoa) => x.prestigio + x.tracos.ambicao * 3 + rng.proximo() * 3;
    const rival = cand.reduce<Pessoa | undefined>((b, x) => (!b || nota(x) > nota(b) ? x : b), undefined);
    const fica = !rival || atual.prestigio + p.estabilidade * 4 + rng.proximo() * 3 > nota(rival);
    if (fica) {
        feito(m, atual, "Ganhou de novo as eleições.", 1);
        return;
    }
    atual.papel = "comum";
    rival!.papel = "lider";
    p.lider = rival!.id;
    feito(m, rival!, "Ganhou as eleições.", 2);
    registrarCivil(m, "politica", `Eleições entre os ${p.nome}: ${nomeCompleto(rival!)} venceu ${nomeCompleto(atual)}.`, capitalDe(m, p), p.id);
}

function novosNotaveis(m: Mundo, p: Povo, rng: Aleatorio) {
    const cs = cidadesDe(m, p.id);
    if (!cs.length) return;
    const nots = m.pessoas.filter((x) => x.vivo && x.povo === p.id && x.papel !== "lider" && x.papel !== "comum");
    const max = Math.min(8, 2 + Math.floor(cs.length / 2));
    if (nots.length >= max || !rng.chance(0.2)) return;
    const cul = p.cultura;
    const pesos: [string, number][] = [
        ["explorador", m.cidades.length < MAX_CIDADES ? 0.25 + cul.comercio * 0.2 : 0], ["general", 0.12 + cul.guerra * 0.4 + (p.guerras.length ? 1 : 0)],
        ["sacerdote", 0.1 + cul.fe * 0.5], ["sabio", 0.1 + cul.saber * 0.6], ["mercador", 0.1 + cul.comercio * 0.5], ["artista", 0.15],
    ];
    let soma = 0;
    for (const w of pesos) {
        if (nots.some((x) => x.papel === w[0])) w[1] *= 0.3;
        soma += w[1];
    }
    let r = rng.proximo() * soma, papel = "artista";
    for (const [k, w] of pesos) {
        r -= w;
        if (r <= 0) { papel = k; break; }
    }
    let alvo = rng.proximo() * cs.reduce((s, c) => s + c.pop, 0), cid = cs[0];
    for (const c of cs) {
        alvo -= c.pop;
        if (alvo <= 0) { cid = c; break; }
    }
    novaPessoa(m, rng, p, cid, papel, 18 + rng.int(18));
}

function agirPessoa(m: Mundo, x: Pessoa, p: Povo, c: Cidade, rng: Aleatorio) {
    const t = x.tracos;
    const vontade = (1 - x.nec.proposito) * 0.5 + (1 - x.nec.prestigio) * t.ambicao * 0.5;
    switch (x.papel) {
        case "explorador": {
            if (rng.chance(0.1 * vontade + 0.03 * t.curiosidade)) {
                const nova = colonizar(m, p, c, rng, true);
                if (nova) {
                    feito(m, x, `Liderou os colonos que fundaram ${nova.nome}.`, 3);
                    x.cidade = nova.id;
                }
            }
            break;
        }
        case "sabio": {
            const tec = tecnologia(p.pesquisando);
            if (!tec) break;
            let mes = 0;
            for (const o of m.cidades) if (o.povo === p.id) mes += (o.prod.saber || 0) * 30;
            p.pesquisa += mes * (0.2 + 0.6 * t.curiosidade) * m.regras.ritmoHistoria;
            if (rng.chance(0.006 * t.curiosidade)) {
                p.pesquisa += tec.custo * 0.1;
                feito(m, x, `Fez uma grande descoberta sobre ${tec.nome.toLowerCase()}.`, 2);
            }
            break;
        }
        case "mercador": {
            c.bens += 5 + 10 * t.ganancia;
            p.tesouro += 2 + 4 * t.ganancia;
            if (rng.chance(0.03 * vontade)) {
                const outros = Object.keys(p.relacoes).map((k) => povoDe(m, Number(k))).filter((o): o is Povo => !!o && o.caiu < 0 && !emGuerra(p, o.id) && (p.relacoes[o.id] ?? 0) > -30);
                if (outros.length) {
                    const o = sortear(rng, outros);
                    p.relacoes[o.id] = clamp((p.relacoes[o.id] ?? 0) + 8, -100, 100);
                    o.relacoes[p.id] = clamp((o.relacoes[p.id] ?? 0) + 8, -100, 100);
                    feito(m, x, `Fez bons negócios com os ${o.nome}.`, 2);
                }
            }
            break;
        }
        case "sacerdote": {
            if (c.religiao >= 0) somarCrenca(c, c.religiao, 0.015 * t.fe);
            if (p.religiao < 0 && rng.chance(0.05 * t.fe * (0.5 + p.cultura.fe))) fundarReligiao(m, p, c, x, rng);
            else if (p.religiao >= 0 && c.religiao === p.religiao && rng.chance(0.0015 * t.ambicao * (temTec(p, "filosofia") ? 2 : 1))) {
                const base = religiaoDe(m, p.religiao);
                const seguidores = m.cidades.filter((o) => o.religiao === p.religiao);
                const recente = m.religioes.some((r) => (r.origem === p.religiao || r.id === p.religiao) && m.passo - r.criada < 30 * ANO_PASSOS);
                if (base && !recente && seguidores.length >= 4 && seguidores.reduce((s, o) => s + o.pop, 0) > 3000) fundarReligiao(m, p, c, x, rng, base);
            }
            break;
        }
        case "artista": {
            c.cultura += 3 + 6 * rng.proximo();
            if (rng.chance(0.02 * (0.5 + vontade))) {
                feito(m, x, `Criou uma obra que ficou famosa em ${c.nome}.`, 2);
                c.cultura += 100;
                if (x.prestigio >= 10) registrarCivil(m, "cultura", `${nomeCompleto(x)} criou uma obra que ficou famosa entre os ${p.nome}.`, c, p.id);
            }
            break;
        }
        case "general": {
            if (!p.guerras.length && t.ambicao > 0.7 && p.estabilidade < 0.35 && rng.chance(0.03 * m.regras.revoltas)) golpe(m, p, x, rng);
            break;
        }
        case "lider": {
            if (rng.chance(0.02 * (0.3 + t.curiosidade))) reformar(m, p, x, rng);
            break;
        }
    }
}

// ----- Diplomacia -----

function rotasEntre(m: Mundo) {
    const n = new Map<string, number>();
    for (const r of m.rotas) {
        const a = cidadeDe(m, r.a)?.povo ?? 0, b = cidadeDe(m, r.b)?.povo ?? 0;
        if (!a || !b || a === b) continue;
        const k = a < b ? `${a}|${b}` : `${b}|${a}`;
        n.set(k, (n.get(k) ?? 0) + 1);
    }
    return n;
}

function alvoRelacao(m: Mundo, a: Povo, b: Povo, rotas: Map<string, number>) {
    let v = 10 - 40 * distanciaCultural(a.cultura, b.cultura);
    const ra = religiaoDe(m, a.religiao);
    if (a.religiao >= 0 && a.religiao === b.religiao) v += 20;
    else if (ra && b.religiao >= 0) v -= 25 * ((a.cultura.fe + b.cultura.fe) / 2) * (1 - ra.pacifismo * 0.5);
    v += 6 * Math.min(4, rotas.get(a.id < b.id ? `${a.id}|${b.id}` : `${b.id}|${a.id}`) ?? 0);
    v -= Math.min(30, fronteira(m, a.id, b.id) / 6);
    if (emGuerra(a, b.id)) v -= 60;
    if (a.aliados.includes(b.id)) v += 20;
    if (a.guerras.some((g) => b.guerras.includes(g))) v += 20;
    return v;
}

export function declararGuerra(m: Mundo, a: Povo, b: Povo, motivo: string, rng: Aleatorio) {
    if (a === b || emGuerra(a, b.id)) return;
    a.guerras.push(b.id);
    b.guerras.push(a.id);
    a.aliados = a.aliados.filter((x) => x !== b.id);
    b.aliados = b.aliados.filter((x) => x !== a.id);
    a.relacoes[b.id] = Math.min(a.relacoes[b.id] ?? 0, -60);
    b.relacoes[a.id] = Math.min(b.relacoes[a.id] ?? 0, -60);
    registrarCivil(m, "guerra", `Os ${a.nome} declararam guerra aos ${b.nome} (${motivo}).`, capitalDe(m, a), a.id, b.id);
    const lider = pessoaDe(m, a.lider);
    if (lider && lider.vivo) feito(m, lider, `Declarou guerra aos ${b.nome}.`, 1);
    for (const [lado, contra, chance] of [[b, a, 0.7], [a, b, 0.4]] as [Povo, Povo, number][]) {
        for (const id of [...lado.aliados]) {
            const al = povoDe(m, id);
            if (!al || al.caiu >= 0 || emGuerra(al, contra.id) || al.aliados.includes(contra.id) || !rng.chance(chance)) continue;
            al.guerras.push(contra.id);
            contra.guerras.push(al.id);
            al.relacoes[contra.id] = -60;
            contra.relacoes[al.id] = -60;
            registrarCivil(m, "guerra", `Os ${al.nome} entraram na guerra ao lado dos ${lado.nome}, contra os ${contra.nome}.`, capitalDe(m, al), al.id, contra.id);
        }
    }
}

export function fazerPaz(m: Mundo, a: Povo, b: Povo, motivo = "") {
    if (!emGuerra(a, b.id)) return;
    a.guerras = a.guerras.filter((x) => x !== b.id);
    b.guerras = b.guerras.filter((x) => x !== a.id);
    const fim = m.passo + 10 * ANO_PASSOS;
    a.tregua[b.id] = fim;
    b.tregua[a.id] = fim;
    a.relacoes[b.id] = clamp((a.relacoes[b.id] ?? 0) + 25, -100, 100);
    b.relacoes[a.id] = clamp((b.relacoes[a.id] ?? 0) + 25, -100, 100);
    for (const e of m.exercitos) {
        const alvo = cidadeDe(m, e.alvo);
        if (alvo && ((e.povo === a.id && alvo.povo === b.id) || (e.povo === b.id && alvo.povo === a.id))) e.estado = 2;
    }
    registrarCivil(m, "diplomacia", `Os ${a.nome} e os ${b.nome} fizeram as pazes${motivo}.`, capitalDe(m, a), a.id, b.id);
}

export function aliar(m: Mundo, a: Povo, b: Povo) {
    if (a === b || a.aliados.includes(b.id) || emGuerra(a, b.id)) return;
    a.aliados.push(b.id);
    b.aliados.push(a.id);
    registrarCivil(m, "diplomacia", `Os ${a.nome} e os ${b.nome} fizeram uma aliança.`, capitalDe(m, a), a.id, b.id);
}

export function romperAlianca(m: Mundo, a: Povo, b: Povo) {
    if (!a.aliados.includes(b.id)) return;
    a.aliados = a.aliados.filter((x) => x !== b.id);
    b.aliados = b.aliados.filter((x) => x !== a.id);
    registrarCivil(m, "diplomacia", `Acabou a aliança entre os ${a.nome} e os ${b.nome}.`, capitalDe(m, a), a.id, b.id);
}

function diplomaciaMes(m: Mundo, rng: Aleatorio) {
    const vivos = povosVivos(m);
    const rotas = rotasEntre(m);
    // Quem conhece quem: fronteira, rota de comércio ou cidades a menos de 40 tiles
    for (let i = 0; i < vivos.length; i++) {
        for (let j = i + 1; j < vivos.length; j++) {
            const a = vivos[i], b = vivos[j];
            if (a.relacoes[b.id] !== undefined) continue;
            const k = a.id < b.id ? `${a.id}|${b.id}` : `${b.id}|${a.id}`;
            let perto = fronteira(m, a.id, b.id) > 0 || (rotas.get(k) ?? 0) > 0;
            if (!perto) {
                const ca = cidadesDe(m, a.id), cb = cidadesDe(m, b.id);
                perto = ca.some((x) => cb.some((y) => Math.hypot(x.x - y.x, x.y - y.y) < 40));
            }
            if (!perto) continue;
            a.relacoes[b.id] = Math.round(alvoRelacao(m, a, b, rotas));
            b.relacoes[a.id] = Math.round(alvoRelacao(m, b, a, rotas));
            registrarCivil(m, "diplomacia", `Os ${a.nome} e os ${b.nome} se encontraram pela primeira vez.`, capitalDe(m, a), a.id, b.id);
        }
    }
    for (const a of vivos) {
        for (const k of Object.keys(a.relacoes)) {
            const b = povoDe(m, Number(k));
            if (!b || b.caiu >= 0) {
                delete a.relacoes[k];
                continue;
            }
            a.relacoes[k] = clamp(a.relacoes[k] + (alvoRelacao(m, a, b, rotas) - a.relacoes[k]) * 0.08 + rng.normal() * 2, -100, 100);
        }
    }
    // Guerras
    for (const a of vivos) {
        if (a.caiu >= 0 || a.guerras.length >= 2) continue;
        let b: Povo | undefined, pior = 5;
        for (const k of Object.keys(a.relacoes)) {
            const o = povoDe(m, Number(k));
            if (!o || o.caiu >= 0 || emGuerra(a, o.id) || a.aliados.includes(o.id) || (a.tregua[k] ?? 0) > m.passo) continue;
            if (a.relacoes[k] < pior) {
                pior = a.relacoes[k];
                b = o;
            }
        }
        if (!b) continue;
        const fa = poderMilitar(m, a);
        let fb = poderMilitar(m, b);
        for (const id of b.aliados) {
            const al = povoDe(m, id);
            if (al && al.caiu < 0) fb += poderMilitar(m, al) * 0.5;
        }
        const razao = fa / Math.max(1, fb);
        if (razao < 0.8) continue;
        const lider = pessoaDe(m, a.lider);
        const rel = religiaoDe(m, a.religiao);
        // Falta de terra: cidades com fome ou sem lugar para colonos
        const minhas = cidadesDe(m, a.id);
        const pressao = minhas.length ? minhas.filter((c) => c.fome > 0.1 || c.pop > moradia(c) * 0.95).length / minhas.length : 0;
        const chance = 0.012 * (1 + 2 * pressao) * m.regras.agressividade * GOVERNOS[a.governo].guerra * (0.3 + a.cultura.guerra) *
            (lider && lider.vivo ? 0.5 + lider.tracos.coragem * 0.5 + lider.tracos.ambicao * 0.5 : 0.7) * Math.min(2.5, razao) * ((15 - pior) / 40) *
            (1 - (rel ? rel.pacifismo * 0.7 : 0)) * (1 - a.cansaco) * (a.estabilidade < 0.3 ? 0.6 : 1);
        if (!rng.chance(chance)) continue;
        const motivo = pressao > 0.4 ? "falta de terras" : fronteira(m, a.id, b.id) > 20 ? "disputa de fronteira"
            : a.religiao >= 0 && b.religiao >= 0 && a.religiao !== b.religiao && a.cultura.fe > 0.6 ? "religião"
                : lider && lider.tracos.ganancia > 0.6 ? "riquezas" : "expansão";
        declararGuerra(m, a, b, motivo, rng);
    }
    // Paz
    for (const a of vivos) {
        for (const id of [...a.guerras]) {
            if (a.id > id) continue;
            const b = povoDe(m, id);
            if (!b || b.caiu >= 0) {
                a.guerras = a.guerras.filter((x) => x !== id);
                continue;
            }
            const marchas = m.exercitos.some((e) => e.povo === a.id || e.povo === b.id);
            if (rng.chance(0.03 + 0.3 * Math.max(a.cansaco, b.cansaco) + (marchas ? 0 : 0.05))) fazerPaz(m, a, b);
        }
    }
    // Alianças
    for (let i = 0; i < vivos.length; i++) {
        for (let j = i + 1; j < vivos.length; j++) {
            const a = vivos[i], b = vivos[j];
            const ra = a.relacoes[b.id], rb = b.relacoes[a.id];
            if (ra === undefined || rb === undefined) continue;
            if (a.aliados.includes(b.id)) {
                if (ra < 5 || rb < 5) romperAlianca(m, a, b);
            } else if (!emGuerra(a, b.id) && ra > 45 && rb > 45) {
                const inimigo = a.guerras.some((g) => b.guerras.includes(g));
                if (rng.chance(0.03 + (inimigo ? 0.1 : 0))) aliar(m, a, b);
            }
        }
    }
}

// ----- Guerra -----

function planejarGuerra(m: Mundo, p: Povo, rng: Aleatorio) {
    const minhas = cidadesDe(m, p.id);
    for (const ini of p.guerras) {
        if (m.exercitos.some((e) => e.povo === p.id && e.estado !== 2 && cidadeDe(m, e.alvo)?.povo === ini)) continue;
        const alvos = cidadesDe(m, ini);
        let melhor: [Cidade, Cidade] | null = null, bd = Infinity;
        for (const s of minhas) {
            if (s.soldados < 25 || s.cercada) continue;
            for (const t of alvos) {
                const d = Math.hypot(s.x - t.x, s.y - t.y);
                if (d > 60 || d >= bd) continue;
                if (!temTec(p, "navegacao") && !caminhoLivre(m, s.x, s.y, t.x, t.y, false)) continue;
                bd = d;
                melhor = [s, t];
            }
        }
        if (!melhor || !rng.chance(0.6)) continue;
        const [s, t] = melhor;
        const daGuarnicao = s.soldados * 0.7, recrutas = s.pop * 0.03 * p.cultura.guerra;
        const n = daGuarnicao + recrutas;
        s.soldados -= daGuarnicao;
        s.pop -= n;
        const ocupados = new Set(m.exercitos.map((e) => e.general));
        const gen = m.pessoas.find((x) => x.vivo && x.povo === p.id && x.papel === "general" && !ocupados.has(x.id));
        m.exercitos.push({ id: m.proximoCivil++, povo: p.id, x: s.x + 0.5, y: s.y + 0.5, soldados: n, moral: 1, alvo: t.id, origem: s.id, general: gen ? gen.id : -1, estado: 0, dias: 0 });
        const pd = povoDe(m, ini);
        avisar(m, `exercito${p.id}-${ini}`, 180, "guerra", `Um exército dos ${p.nome} (${Math.round(n)} soldados${gen ? `, com ${nomeCompleto(gen)}` : ""}) partiu de ${s.nome} contra ${t.nome}${pd ? `, dos ${pd.nome}` : ""}.`, chunkDe(m, s.x, s.y));
    }
}

function cidadeMaisPerto(m: Mundo, p: Povo, x: number, y: number) {
    let melhor: Cidade | undefined, bd = Infinity;
    for (const c of m.cidades) {
        if (c.povo !== p.id) continue;
        const d = Math.hypot(c.x - x, c.y - y);
        if (d < bd) { bd = d; melhor = c; }
    }
    return melhor;
}

/** Exércitos andam a cada passo (por terra; com Navegação, também pela água, mais devagar). */
function moverExercitos(m: Mundo) {
    for (const e of m.exercitos) {
        const p = povoDe(m, e.povo);
        if (!p || p.caiu >= 0) {
            e.soldados = 0;
            continue;
        }
        if (e.estado !== 2) {
            const t = cidadeDe(m, e.alvo);
            if (!t || !emGuerra(p, t.povo)) {
                e.estado = 2;
                if (t && t.cercada === e.id) t.cercada = 0;
            }
        }
        if (e.estado === 1) continue;
        let destino = e.estado === 2 ? cidadeDe(m, e.origem) : cidadeDe(m, e.alvo);
        if (e.estado === 2 && (!destino || destino.povo !== p.id)) destino = cidadeMaisPerto(m, p, e.x, e.y);
        if (!destino) {
            e.soldados = 0;
            continue;
        }
        const dx = destino.x + 0.5 - e.x, dy = destino.y + 0.5 - e.y, d = Math.hypot(dx, dy);
        if (d < 1.3) {
            if (e.estado === 2) {
                destino.pop += e.soldados;
                destino.soldados += e.soldados;
                e.soldados = 0;
            } else {
                e.estado = 1;
                e.dias = 0;
                destino.cercada = e.id;
            }
            continue;
        }
        const barco = temTec(p, "navegacao");
        const vel = Math.min(d, 0.5 * (temTec(p, "roda") ? 1.25 : 1));
        const ang = Math.atan2(dy, dx);
        let andou = false;
        for (const off of [0, 0.6, -0.6, 1.2, -1.2, 1.8, -1.8]) {
            const a = ang + off;
            let nx = e.x + Math.cos(a) * vel, ny = e.y + Math.sin(a) * vel;
            if (nx < 0 || ny < 0 || nx >= m.W || ny >= m.H) continue;
            if (bloqueia(m.bioma[(ny | 0) * m.W + (nx | 0)])) {
                if (!barco) continue;
                nx = e.x + Math.cos(a) * vel * 0.6;
                ny = e.y + Math.sin(a) * vel * 0.6;
            }
            e.x = nx;
            e.y = ny;
            andou = true;
            break;
        }
        if (!andou && ++e.dias > 240) e.estado = 2;
    }
    m.exercitos = m.exercitos.filter((e) => e.soldados >= 1);
}

function batalhasDia(m: Mundo, rng: Aleatorio) {
    const ex = m.exercitos;
    for (let i = 0; i < ex.length; i++) {
        for (let j = i + 1; j < ex.length; j++) {
            const a = ex[i], b = ex[j];
            if (a.soldados < 1 || b.soldados < 1 || Math.hypot(a.x - b.x, a.y - b.y) > 1.5) continue;
            const pa = povoDe(m, a.povo), pb = povoDe(m, b.povo);
            if (pa && pb && emGuerra(pa, pb.id)) combate(m, a, b, pa, pb, rng);
        }
    }
    for (const e of ex) {
        if (e.estado !== 1 || e.soldados < 1) continue;
        const t = cidadeDe(m, e.alvo);
        if (t) cerco(m, e, t, rng);
        else e.estado = 2;
    }
    for (const c of m.cidades) if (c.cercada && !ex.some((e) => e.id === c.cercada && e.estado === 1 && e.soldados >= 1)) c.cercada = 0;
    m.exercitos = ex.filter((e) => e.soldados >= 1);
}

function bonusGeneral(m: Mundo, e: Exercito) {
    const g = pessoaDe(m, e.general);
    return g && g.vivo ? 1.1 + 0.2 * g.tracos.coragem : 1;
}

function combate(m: Mundo, a: Exercito, b: Exercito, pa: Povo, pb: Povo, rng: Aleatorio) {
    const fa = a.soldados * forcaTec(pa) * a.moral * bonusGeneral(m, a);
    const fb = b.soldados * forcaTec(pb) * b.moral * bonusGeneral(m, b);
    const r = fa / Math.max(1, fb);
    const pA = a.soldados * 0.06 * Math.min(3, 1 / r), pB = b.soldados * 0.06 * Math.min(3, r);
    a.soldados -= pA;
    b.soldados -= pB;
    m.humHoje[1] += pA + pB;
    a.moral = clamp(a.moral + (r > 1 ? 0.01 : -0.03), 0, 1.2);
    b.moral = clamp(b.moral + (r < 1 ? 0.01 : -0.03), 0, 1.2);
    for (const [e, p, outro] of [[a, pa, pb], [b, pb, pa]] as [Exercito, Povo, Povo][]) {
        if (e.moral < 0.3 && e.estado !== 2) {
            e.estado = 2;
            const g = pessoaDe(m, e.general);
            if (g && g.vivo && rng.chance(0.1)) morrerPessoa(m, g, "batalha", rng);
            avisar(m, `batalha${p.id}-${outro.id}`, 60, "guerra", `Os ${outro.nome} venceram uma batalha contra os ${p.nome}.`, chunkDe(m, e.x | 0, e.y | 0));
        }
    }
}

function cerco(m: Mundo, e: Exercito, t: Cidade, rng: Aleatorio) {
    const pa = povoDe(m, e.povo), pd = povoDe(m, t.povo);
    if (!pa || !pd) return;
    t.cercada = e.id;
    const atq = e.soldados * forcaTec(pa) * e.moral * bonusGeneral(m, e);
    const mur = (t.edificios.muralha || 0) * (temTec(pa, "polvora") ? 0.2 : temTec(pa, "engenharia") ? 0.35 : 0.5);
    const def = (t.soldados + t.pop * 0.01) * forcaTec(pd) * (1 + mur) * (1 + 0.15 * (t.edificios.quartel || 0));
    const r = atq / Math.max(1, def);
    const perdaD = t.soldados * 0.04 * Math.min(3, r) + 0.2, perdaA = e.soldados * 0.04 * Math.min(3, 1 / r);
    const civis = t.pop * 0.0005;
    t.soldados = Math.max(0, t.soldados - perdaD);
    t.pop = Math.max(0, t.pop - perdaD - civis);
    e.soldados -= perdaA;
    m.humHoje[1] += perdaD + perdaA + civis;
    e.moral = clamp(e.moral + (r > 1 ? 0.004 : -0.012), 0, 1.2);
    e.dias++;
    const g = pessoaDe(m, e.general);
    if (g && g.vivo && rng.chance(0.002)) morrerPessoa(m, g, "batalha", rng);
    if (t.soldados < Math.max(2, e.soldados * 0.04)) conquistar(m, e, t, pa, pd, rng);
    else if (e.moral < 0.3 || e.soldados < 8 || e.dias > 240) {
        e.estado = 2;
        t.cercada = 0;
        registrarCivil(m, "guerra", `O cerco dos ${pa.nome} a ${t.nome} fracassou.`, t, pa.id, pd.id);
    }
}

function conquistar(m: Mundo, e: Exercito, t: Cidade, pa: Povo, pd: Povo, rng: Aleatorio) {
    const saque = t.bens * 0.5;
    t.bens -= saque;
    pa.tesouro += saque * 0.5;
    t.comida *= 0.5;
    t.povo = pa.id;
    t.lealdade = 0.25;
    t.cercada = 0;
    t.obra = "";
    t.progresso = 0;
    const fica = e.soldados * 0.6;
    t.soldados = fica;
    t.pop += fica;
    e.soldados -= fica;
    e.estado = 2;
    pa.conquistas++;
    pd.derrotas++;
    pd.relacoes[pa.id] = -100;
    pd.estabilidade = Math.max(0, pd.estabilidade - 0.08);
    if (pd.capital === t.id) {
        pd.capital = capitalDe(m, pd)?.id ?? -1;
        pd.estabilidade = Math.max(0, pd.estabilidade - 0.15);
    }
    for (const x of m.pessoas) {
        if (!x.vivo || x.cidade !== t.id || x.povo !== pd.id) continue;
        if ((x.papel === "lider" || x.papel === "general") && rng.chance(0.4)) morrerPessoa(m, x, `morto na queda de ${t.nome}`, rng);
    }
    const g = pessoaDe(m, e.general);
    if (g && g.vivo) feito(m, g, `Conquistou ${t.nome}.`, 3);
    indexarTerritorio(m);
    registrarCivil(m, "guerra", `Os ${pa.nome} conquistaram ${t.nome}, que era dos ${pd.nome}.`, t, pa.id, pd.id);
    if (!cidadesDe(m, pd.id).length) queda(m, pd, `conquistados pelos ${pa.nome}`);
}

/** Estragos de um desastre nas cidades perto de (x, y): mata uma parte das pessoas e derruba edifícios. */
export function danoCidades(m: Mundo, x: number, y: number, r: number, fracao: number, causa: string) {
    for (const c of m.cidades) {
        const d = Math.hypot(c.x - x, c.y - y);
        if (d > r + 1) continue;
        const f = fracao * (1 - suave(r * 0.5, r + 1, d));
        const mortos = c.pop * f;
        c.pop -= mortos;
        c.soldados = Math.min(c.soldados, c.pop * 0.3);
        m.humHoje[1] += mortos;
        for (const k of Object.keys(c.edificios)) c.edificios[k] = Math.floor((c.edificios[k] || 0) * (1 - f));
        if (mortos >= 1) registrarCivil(m, "desastre", `${causa} atingiu ${c.nome}: ${Math.round(mortos)} pessoas morreram.`, c, c.povo);
    }
}

// ----- Passo e mês -----

/** As civilizações num passo: exércitos andam; 1/4 das cidades vive o seu dia; no fim do dia, comércio, batalhas e pesquisa; no fim do mês, o resto. */
export function passoCivil(m: Mundo, rng: Aleatorio) {
    if (!m.cidades.length && !m.exercitos.length) return;
    const fase = m.passo % PASSOS_DIA;
    const d = dataDe(m.passo);
    if (m.exercitos.length) moverExercitos(m);
    const cs = m.cidades;
    for (let k = fase; k < cs.length; k += PASSOS_DIA) {
        const c = cs[k];
        const p = povoDe(m, c.povo);
        if (p) diaCidade(m, c, p, rng, d.diaAno);
    }
    if (fase !== PASSOS_DIA - 1) return;
    comercioDia(m);
    batalhasDia(m, rng);
    for (const p of m.povos) if (p.caiu < 0) pesquisaDia(m, p, rng);
    if (d.diaMes === DIAS_MES) mesCivil(m, rng);
}

function mesCivil(m: Mundo, rng: Aleatorio) {
    cidadesMes(m, rng);
    recalcularTerritorio(m);
    for (const c of m.cidades) usoDaTerra(m, c);
    calcularRotas(m);
    religioesMes(m, rng);
    linguasMes(m, rng);
    for (const p of povosVivos(m)) {
        estabilidadeMes(m, p, rng);
        if (p.caiu >= 0) continue;
        culturaMes(m, p, rng);
        planejarGuerra(m, p, rng);
        const pop = populacaoPovo(m, p.id), n = cidadesDe(m, p.id).length;
        if (pop > p.picoPop) p.picoPop = pop;
        if (n > p.picoCidades) p.picoCidades = n;
        if (!n && !m.exercitos.some((e) => e.povo === p.id)) queda(m, p, "não sobrou ninguém");
    }
    pessoasMes(m, rng);
    diplomaciaMes(m, rng);
}

/** Refaz os índices das civilizações depois de abrir um mundo salvo. */
export function indexarCivil(m: Mundo) {
    const t = m.t;
    t.povoPorId = new Map(m.povos.map((p) => [p.id, p]));
    t.cidPorId = new Map(m.cidades.map((c) => [c.id, c]));
    t.pesPorId = new Map(m.pessoas.map((x) => [x.id, x]));
    indexarTerritorio(m);
    indexarRotas(m);
}

// #endregion

// #region 6d. Civilizações: comandos do usuário, resumo para a tela e detalhes

type ComandoCivil = Extract<Comando, { t: "novo-povo" | "nova-cidade" | "abandonar-cidade" | "cidade" | "pessoa" | "editar-pessoa" | "diplomacia" | "povo" }>;

function cmdCivil(m: Mundo, c: ComandoCivil, rng: Aleatorio): Resultado {
    const ok = (msg?: string): Resultado => ({ ok: true, msg });
    const falha = (msg: string): Resultado => ({ ok: false, msg });
    const tile = (x: number, y: number) => clamp(Math.round(y), 0, m.H - 1) * m.W + clamp(Math.round(x), 0, m.W - 1);
    switch (c.t) {
        case "novo-povo": {
            const i = tile(c.x, c.y);
            if (notaLocal(m, i) < 0) return falha("Escolha um lugar em terra firme (nem água, nem gelo, nem montanha).");
            if (distCidade(m, i % m.W, (i / m.W) | 0) < 4) return falha("Já existe uma cidade muito perto daqui.");
            if (m.cidades.length >= MAX_CIDADES) return falha(`O mundo já tem o máximo de ${MAX_CIDADES} cidades.`);
            const nome = String(c.nome || "").trim().slice(0, 40);
            const p = criarTribo(m, rng, i, nome || undefined, num(c.pop, 20, 5000, 150));
            recalcularTerritorio(m);
            for (const cid of cidadesDe(m, p.id)) usoDaTerra(m, cid);
            calcularRotas(m);
            registrarCivil(m, "intervencao", `Você criou os ${p.nome}.`, capitalDe(m, p), p.id);
            return ok(`Os ${p.nome} começaram a viver aqui.`);
        }
        case "nova-cidade": {
            const p = povoDe(m, c.povo);
            if (!p || p.caiu >= 0) return falha("Escolha um povo que ainda existe.");
            const i = tile(c.x, c.y);
            if (notaLocal(m, i) < 0) return falha("Escolha um lugar em terra firme (nem água, nem gelo, nem montanha).");
            if (distCidade(m, i % m.W, (i / m.W) | 0) < 4) return falha("Já existe uma cidade muito perto daqui.");
            const dono = m.terr[i] ? cidadeDe(m, m.terr[i]) : undefined;
            if (dono && dono.povo !== p.id) return falha(`Essa terra é dos ${povoDe(m, dono.povo)?.nome ?? "outro povo"}.`);
            if (m.cidades.length >= MAX_CIDADES) return falha(`O mundo já tem o máximo de ${MAX_CIDADES} cidades.`);
            const cid = fundarCidade(m, rng, p, i, num(c.pop, 20, 20000, 100), capitalDe(m, p));
            recalcularTerritorio(m);
            usoDaTerra(m, cid);
            calcularRotas(m);
            registrarCivil(m, "intervencao", `Você fundou ${cid.nome}, uma cidade dos ${p.nome}.`, cid, p.id);
            return ok(`${cid.nome} foi fundada.`);
        }
        case "abandonar-cidade": {
            const cid = cidadeDe(m, c.id);
            if (!cid) return falha("Cidade não encontrada.");
            const p = povoDe(m, cid.povo);
            const destino = m.cidades.find((o) => o !== cid && o.povo === cid.povo);
            if (destino) destino.pop += cid.pop;
            else m.humHoje[1] += cid.pop;
            void p;
            removerCidade(m, cid, `foi abandonada por ordem sua${destino ? `; o povo foi para ${destino.nome}` : ""}`, rng);
            calcularRotas(m);
            return ok();
        }
        case "cidade": {
            const cid = cidadeDe(m, c.id);
            if (!cid) return falha("Cidade não encontrada.");
            const mud: string[] = [];
            if (c.pop !== undefined) {
                const n = num(c.pop, 0, 200000, cid.pop);
                if (n < cid.pop) m.humHoje[1] += cid.pop - n;
                else m.humHoje[0] += n - cid.pop;
                cid.pop = n;
                cid.soldados = Math.min(cid.soldados, n * 0.3);
                mud.push(`população para ${Math.round(n)}`);
            }
            for (const k of ["comida", "madeira", "pedra", "metal", "bens"] as const) {
                if (c[k] === undefined) continue;
                cid[k] = num(c[k], 0, 1e7, cid[k]);
                mud.push(`${k} para ${Math.round(cid[k])}`);
            }
            if (c.nome !== undefined) {
                const nome = String(c.nome).trim().slice(0, 30);
                if (!nome) return falha("O nome não pode ficar vazio.");
                mud.push(`nome para ${nome}`);
                cid.nome = nome;
            }
            if (c.povo !== undefined && c.povo !== cid.povo) {
                const novo = povoDe(m, c.povo), velho = povoDe(m, cid.povo);
                if (!novo || novo.caiu >= 0) return falha("Escolha um povo que ainda existe.");
                cid.povo = novo.id;
                cid.lealdade = 0.5;
                cid.obra = "";
                cid.progresso = 0;
                if (velho && velho.capital === cid.id) velho.capital = capitalDe(m, velho)?.id ?? -1;
                indexarTerritorio(m);
                calcularRotas(m);
                mud.push(`dono para os ${novo.nome}`);
                if (velho && !cidadesDe(m, velho.id).length) queda(m, velho, `perderam a última cidade para os ${novo.nome}`);
            }
            if (c.peste) {
                if (!iniciarPeste(m, cid, true)) return falha("Já há uma peste nessa cidade.");
                return ok();
            }
            if (c.curar) {
                cid.doenca = 0;
                cid.fome = 0;
                mud.push("acabou com a peste e a fome");
            }
            if (!mud.length) return falha("Nada para mudar.");
            registrarCivil(m, "intervencao", `Você mudou ${cid.nome}: ${mud.join(", ")}.`, cid, cid.povo);
            return ok();
        }
        case "pessoa": {
            const cid = cidadeDe(m, c.cidade);
            if (!cid) return falha("Cidade não encontrada.");
            const p = povoDe(m, cid.povo)!;
            if (!PAPEIS[c.papel] || c.papel === "lider") return falha("Papel desconhecido.");
            const x = novaPessoa(m, rng, p, cid, c.papel, 20 + rng.int(15));
            const nome = String(c.nome || "").trim().slice(0, 30);
            if (nome) {
                const partes = nome.split(/\s+/);
                x.nome = partes[0];
                if (partes.length > 1) x.familia = partes.slice(1).join(" ");
            }
            x.doUsuario = true;
            feito(m, x, `Chegou a ${cid.nome} pelas suas mãos.`, 0);
            registrarCivil(m, "intervencao", `Você criou ${nomeCompleto(x)}, ${PAPEIS[c.papel].toLowerCase()} em ${cid.nome}.`, cid, p.id);
            return ok(`${nomeCompleto(x)} agora vive em ${cid.nome}.`);
        }
        case "editar-pessoa": {
            const x = pessoaDe(m, c.id);
            if (!x || !x.vivo) return falha("Essa pessoa não está viva.");
            const p = povoDe(m, x.povo);
            if (c.morrer) {
                morrerPessoa(m, x, "pela sua mão", rng);
                registrarCivil(m, "intervencao", `Você tirou a vida de ${nomeCompleto(x)}.`, cidadeDe(m, x.cidade), x.povo);
                return ok();
            }
            if (c.papel !== undefined && c.papel !== x.papel) {
                if (!PAPEIS[c.papel]) return falha("Papel desconhecido.");
                if (c.papel === "lider" && p) {
                    const antigo = pessoaDe(m, p.lider);
                    if (antigo && antigo.vivo) antigo.papel = "comum";
                    p.lider = x.id;
                    feito(m, x, `Passou a governar os ${p.nome} por escolha sua.`, 2);
                    registrarCivil(m, "intervencao", `Você pôs ${nomeCompleto(x)} no governo dos ${p.nome}.`, cidadeDe(m, x.cidade), p.id);
                } else if (x.papel === "lider" && p) {
                    p.lider = -1;
                }
                x.papel = c.papel;
            }
            if (c.nome !== undefined) {
                const partes = String(c.nome).trim().slice(0, 40).split(/\s+/).filter(Boolean);
                if (partes.length) {
                    x.nome = partes[0];
                    if (partes.length > 1) x.familia = partes.slice(1).join(" ");
                }
            }
            if (c.tracos) for (const k of Object.keys(x.tracos) as (keyof Tracos)[]) if (c.tracos[k] !== undefined) x.tracos[k] = num(c.tracos[k], 0, 1, x.tracos[k]);
            x.doUsuario = true;
            if (p && p.lider === -1) escolherLider(m, p, rng);
            return ok();
        }
        case "diplomacia": {
            const a = povoDe(m, c.a), b = povoDe(m, c.b);
            if (!a || !b || a === b || a.caiu >= 0 || b.caiu >= 0) return falha("Escolha dois povos que ainda existem.");
            if (c.acao === "guerra") {
                if (emGuerra(a, b.id)) return falha("Eles já estão em guerra.");
                declararGuerra(m, a, b, "por vontade sua", rng);
            } else if (c.acao === "paz") {
                if (!emGuerra(a, b.id)) return falha("Eles não estão em guerra.");
                fazerPaz(m, a, b, " (por vontade sua)");
            } else if (c.acao === "alianca") {
                if (emGuerra(a, b.id)) return falha("Primeiro eles precisam fazer as pazes.");
                if (a.aliados.includes(b.id)) return falha("Eles já são aliados.");
                aliar(m, a, b);
                a.relacoes[b.id] = Math.max(a.relacoes[b.id] ?? 0, 50);
                b.relacoes[a.id] = Math.max(b.relacoes[a.id] ?? 0, 50);
            } else if (c.acao === "romper") {
                if (!a.aliados.includes(b.id)) return falha("Eles não são aliados.");
                romperAlianca(m, a, b);
            } else return falha("Ação desconhecida.");
            return ok();
        }
        case "povo": {
            const p = povoDe(m, c.id);
            if (!p || p.caiu >= 0) return falha("Esse povo não existe mais.");
            const mud: string[] = [];
            if (c.nome !== undefined) {
                const nome = String(c.nome).trim().slice(0, 40);
                if (!nome) return falha("O nome não pode ficar vazio.");
                mud.push(`nome de ${p.nome} para ${nome}`);
                p.nome = nome;
            }
            if (c.governo !== undefined && c.governo !== p.governo) {
                const g = GOVERNOS[c.governo];
                if (!g) return falha("Governo desconhecido.");
                if (g.requer && !temTec(p, g.requer)) return falha(`Esse governo precisa de ${tecnologia(g.requer)?.nome ?? g.requer}.`);
                mudarGoverno(m, p, c.governo, "Por vontade sua");
            }
            if (c.tec !== undefined) {
                const t = tecnologia(c.tec);
                if (!t) return falha("Tecnologia desconhecida.");
                if (temTec(p, t.id)) return falha("Eles já conhecem essa tecnologia.");
                const falta = t.requer.filter((r) => !temTec(p, r));
                if (falta.length) return falha(`Antes, eles precisam de: ${falta.map((r) => tecnologia(r)?.nome ?? r).join(", ")}.`);
                aprender(m, p, t, " (um presente seu)");
            }
            if (c.cultura) {
                for (const k of Object.keys(p.cultura) as (keyof Cultura)[]) if (c.cultura[k] !== undefined) p.cultura[k] = num(c.cultura[k], 0, 1, p.cultura[k]);
                mud.push("a cultura");
            }
            if (c.tesouro !== undefined) {
                p.tesouro = num(c.tesouro, -1e6, 1e8, p.tesouro);
                mud.push(`o tesouro para ${Math.round(p.tesouro)}`);
            }
            if (c.religiao !== undefined) {
                const r = religiaoDe(m, c.religiao);
                if (c.religiao >= 0 && (!r || r.extinta >= 0)) return falha("Religião desconhecida.");
                p.religiao = c.religiao;
                mud.push(r ? `a religião oficial para ${r.nome}` : "o povo para sem religião oficial");
            }
            if (mud.length) registrarCivil(m, "intervencao", `Você mudou ${mud.join(", ")} (${p.nome}).`, capitalDe(m, p), p.id);
            return ok();
        }
    }
}

// ----- Resumo para a tela -----

export interface ResumoPovo {
    id: number;
    nome: string;
    cor: number[];
    vivo: boolean;
    pop: number;
    cidades: number;
    governo: string;
    era: string;
    lider: string;
    religiao: string;
    lingua: string;
    guerras: number[];
    aliados: number[];
    fundado: number;
    caiu: number;
    causa: string;
    origem: number;
    tec: number;
    picoPop: number;
}

export interface ResumoCivil {
    povos: ResumoPovo[];
    /** [id, x, y, pessoas, povo, religião, língua, flags (1 = capital, 2 = cercada, 4 = peste forte, 8 = fome)] */
    cidades: number[][];
    nomes: Record<number, string>;
    /** [id, x, y, soldados, povo, estado] */
    exercitos: number[][];
    /** [x0, y0, x1, y1, mar] */
    rotas: number[][];
    religioes: { id: number; nome: string; cor: number[]; extinta: number; fundador: number; criada: number; origem: number; culto: string }[];
    linguas: { id: number; nome: string; cor: number[]; extinta: number; origem: number; criada: number }[];
    humanos: number;
}

export function resumoCivil(m: Mundo): ResumoCivil {
    const povos = m.povos.map((p): ResumoPovo => {
        const l = pessoaDe(m, p.lider);
        return {
            id: p.id, nome: p.nome, cor: p.cor, vivo: p.caiu < 0, pop: Math.round(populacaoPovo(m, p.id)), cidades: cidadesDe(m, p.id).length,
            governo: GOVERNOS[p.governo].nome, era: ERAS[eraDe(p)], lider: l && l.vivo ? `${maiuscula(tituloLider(p, l))} ${nomeCompleto(l)}` : "",
            religiao: religiaoDe(m, p.religiao)?.nome ?? "", lingua: linguaDe(m, p.lingua)?.nome ?? "", guerras: p.guerras, aliados: p.aliados,
            fundado: p.fundado, caiu: p.caiu, causa: p.causaQueda, origem: p.origem, tec: p.tec.length, picoPop: Math.round(p.picoPop),
        };
    });
    const nomes: Record<number, string> = {};
    const cidades = m.cidades.map((c) => {
        nomes[c.id] = c.nome;
        const p = povoDe(m, c.povo);
        const flags = (p && p.capital === c.id ? 1 : 0) | (c.cercada ? 2 : 0) | (c.doenca > 0.02 ? 4 : 0) | (c.fome > 0.15 ? 8 : 0);
        return [c.id, c.x, c.y, Math.round(c.pop), c.povo, c.religiao, c.lingua, flags];
    });
    return {
        povos, cidades, nomes,
        exercitos: m.exercitos.map((e) => [e.id, Math.round(e.x * 10) / 10, Math.round(e.y * 10) / 10, Math.round(e.soldados), e.povo, e.estado]),
        rotas: m.rotas.map((r) => {
            const a = cidadeDe(m, r.a), b = cidadeDe(m, r.b);
            return a && b ? [a.x, a.y, b.x, b.y, r.mar ? 1 : 0] : [];
        }).filter((r) => r.length),
        religioes: m.religioes.map((r) => ({ id: r.id, nome: r.nome, cor: r.cor, extinta: r.extinta, fundador: r.fundador, criada: r.criada, origem: r.origem, culto: CULTOS[r.culto] ?? r.culto })),
        linguas: m.linguas.map((l) => ({ id: l.id, nome: l.nome, cor: l.cor, extinta: l.extinta, origem: l.origem, criada: l.criada })),
        humanos: Math.round(populacaoHumana(m)),
    };
}

// ----- Detalhes (aba Detalhes) -----

const arred = (v: number) => Math.round(v);
const arred1 = (v: number) => Math.round(v * 10) / 10;

export function detalheCidade(m: Mundo, c: Cidade) {
    const p = povoDe(m, c.povo);
    const tiles = m.t.tilesCid.get(c.id) ?? [];
    const uso = [0, 0, 0, 0];
    let agua = 0;
    for (const i of tiles) {
        if (ehAgua(m.bioma[i])) agua++;
        else uso[m.uso[i]]++;
    }
    const crencas = Object.keys(c.crencas).map((k) => ({ id: Number(k), nome: religiaoDe(m, Number(k))?.nome ?? "?", frac: c.crencas[k] })).sort((a, b) => b.frac - a.frac);
    const obra = c.obra ? edificio(c.obra) : undefined;
    const pessoas = m.pessoas.filter((x) => x.vivo && x.cidade === c.id).map((x) => ({ id: x.id, nome: nomeCompleto(x), papel: x.papel === "lider" && p ? tituloLider(p, x) : PAPEIS[x.papel] ?? x.papel }));
    return {
        tipo: "cidade" as const, id: c.id, nome: c.nome, especie: p?.especieNome ?? "Humanos", x: c.x, y: c.y, povo: c.povo, povoNome: p?.nome ?? "?", capital: p?.capital === c.id,
        fundada: c.fundada, pop: arred(c.pop), moradia: arred(moradia(c)), soldados: arred(c.soldados), comida: arred(c.comida), madeira: arred(c.madeira),
        pedra: arred(c.pedra), metal: arred(c.metal), bens: arred(c.bens), fome: arred1(c.fome * 100), felicidade: arred(c.felicidade * 100),
        doenca: arred1(c.doenca * 100), imune: arred(c.imune * 100), lealdade: arred(c.lealdade * 100), cultura: arred(c.cultura), raio: arred1(c.raio),
        edificios: EDIFICIOS.filter((e) => (c.edificios[e.id] || 0) > 0).map((e) => ({ nome: e.nome, nivel: c.edificios[e.id], max: e.max })),
        obra: obra ? { nome: obra.nome, progresso: arred(c.progresso * 100), custo: custoEdificio(obra, nivelCusto(c, obra)) } : null,
        prod: Object.fromEntries(Object.entries(c.prod).map(([k, v]) => [k, arred1(v)])),
        trab: Object.fromEntries(Object.entries(c.trab).map(([k, v]) => [k, arred(v)])),
        precos: Object.fromEntries(Object.entries(c.precos).map(([k, v]) => [k, Math.round(v * 100) / 100])),
        crencas, religiao: religiaoDe(m, c.religiao)?.nome ?? "", lingua: linguaDe(m, c.lingua)?.nome ?? "",
        origem: c.origem !== c.povo ? povoDe(m, c.origem)?.nome ?? "" : "",
        uso: { fazendas: uso[USO.FAZENDA], minas: uso[USO.MINA], bairros: uso[USO.CIDADE], natural: uso[USO.NATURAL], agua },
        rotas: (m.t.rotasCid.get(c.id) ?? []).map((r) => {
            const o = cidadeDe(m, r.a === c.id ? r.b : r.a);
            return { cidade: o?.nome ?? "?", id: o?.id ?? 0, mar: r.mar, valor: arred(r.mes) };
        }),
        pessoas, cercada: !!c.cercada,
    };
}

export function detalhePovo(m: Mundo, p: Povo) {
    const t = tecnologia(p.pesquisando);
    const cs = cidadesDe(m, p.id);
    const l = pessoaDe(m, p.lider);
    return {
        tipo: "povo" as const, id: p.id, nome: p.nome, especie: p.especieNome, especieId: p.especie, adj: p.adj, cor: p.cor, vivo: p.caiu < 0, caiu: p.caiu, causa: p.causaQueda, fundado: p.fundado,
        origem: povoDe(m, p.origem)?.nome ?? "", governo: p.governo, governoNome: GOVERNOS[p.governo].nome, era: ERAS[eraDe(p)],
        lider: l && l.vivo ? { id: l.id, nome: nomeCompleto(l), titulo: tituloLider(p, l), idade: idadeAnos(m, l) } : null, dinastia: p.dinastia,
        pop: arred(populacaoPovo(m, p.id)), picoPop: arred(p.picoPop), cidades: cs.map((c) => ({ id: c.id, nome: c.nome, pop: arred(c.pop) })).sort((a, b) => b.pop - a.pop),
        capital: p.capital, tesouro: arred(p.tesouro), estabilidade: arred(p.estabilidade * 100), cansaco: arred(p.cansaco * 100),
        cultura: Object.fromEntries(Object.entries(p.cultura).map(([k, v]) => [k, Math.round(v * 100)])),
        tec: p.tec, pesquisando: t ? { id: t.id, nome: t.nome, progresso: Math.min(100, arred((p.pesquisa / custoTec(m, p, t)) * 100)) } : null,
        religiao: p.religiao, religiaoNome: religiaoDe(m, p.religiao)?.nome ?? "", lingua: linguaDe(m, p.lingua)?.nome ?? "",
        relacoes: Object.keys(p.relacoes).map((k) => {
            const o = povoDe(m, Number(k));
            return { id: Number(k), nome: o?.nome ?? "?", valor: arred(p.relacoes[k]), guerra: emGuerra(p, Number(k)), aliado: p.aliados.includes(Number(k)), tregua: (p.tregua[k] ?? 0) > m.passo };
        }).sort((a, b) => a.valor - b.valor),
        poder: arred(poderMilitar(m, p)), conquistas: p.conquistas, derrotas: p.derrotas,
        pessoas: m.pessoas.filter((x) => x.povo === p.id && (x.vivo || x.prestigio >= 3)).sort((a, b) => Number(b.vivo) - Number(a.vivo) || b.prestigio - a.prestigio).slice(0, 24)
            .map((x) => ({ id: x.id, nome: nomeCompleto(x), papel: x.papel === "lider" ? tituloLider(p, x) : PAPEIS[x.papel] ?? x.papel, vivo: x.vivo })),
        marcos: p.marcos,
        exercitos: m.exercitos.filter((e) => e.povo === p.id).map((e) => ({ id: e.id, soldados: arred(e.soldados), alvo: cidadeDe(m, e.alvo)?.nome ?? "" })),
    };
}

export function detalhePessoa(m: Mundo, x: Pessoa) {
    const p = povoDe(m, x.povo);
    const c = cidadeDe(m, x.cidade);
    return {
        tipo: "pessoa" as const, id: x.id, nome: x.nome, familia: x.familia, povo: x.povo, povoNome: p?.nome ?? "?", cidade: x.cidade, cidadeNome: c?.nome ?? "",
        papel: x.papel, papelNome: x.papel === "lider" && p ? tituloLider(p, x) : PAPEIS[x.papel] ?? x.papel, idade: idadeAnos(m, x), sexo: x.sexo, vivo: x.vivo,
        morte: x.morte, causa: x.causa, prestigio: arred1(x.prestigio),
        tracos: Object.fromEntries(Object.entries(x.tracos).map(([k, v]) => [k, Math.round(v * 100)])),
        nec: Object.fromEntries(Object.entries(x.nec).map(([k, v]) => [k, Math.round(v * 100)])),
        feitos: x.feitos, x: c?.x, y: c?.y, doUsuario: x.doUsuario,
    };
}

export function detalheExercito(m: Mundo, e: Exercito) {
    const p = povoDe(m, e.povo);
    const alvo = cidadeDe(m, e.alvo), origem = cidadeDe(m, e.origem), g = pessoaDe(m, e.general);
    return {
        tipo: "exercito" as const, id: e.id, povo: e.povo, povoNome: p?.nome ?? "?", soldados: arred(e.soldados), moral: arred(e.moral * 100),
        estado: ["Marchando", "Cercando a cidade", "Voltando para casa"][e.estado], alvo: alvo?.nome ?? "", origem: origem?.nome ?? "",
        general: g && g.vivo ? { id: g.id, nome: nomeCompleto(g) } : null, forca: arred1(p ? forcaTec(p) : 1), x: e.x, y: e.y, dias: e.dias,
    };
}

// #endregion

// #region 6e. Evolução (partes do corpo, espécies novas, inteligência e árvore da vida)

/*
 * Uma vez por mês, cada espécie viva pode mudar (Regras > Ritmo da evolução):
 *   - os genes que já se afastaram muito da média viram o novo normal da espécie (fixarGenes), então ela pode
 *     continuar mudando sem limite;
 *   - a inteligência sobe ou desce conforme o modo de vida (tendenciaCerebro);
 *   - a espécie inteira pode evoluir (evoluirEspecie), ou um grupo dela pode virar uma espécie nova (especiar).
 * Nos dois últimos casos são sorteadas algumas variantes, e ganha a que combina melhor com o lugar: clima,
 * comida, concorrentes e predadores. Quem fica inteligente e tem mãos funda tribos (despertar).
 */

type NumEsp = "massa" | "vel" | "visao" | "metabolismo" | "ganhoVeg" | "vidaMedia" | "maturidade" | "intervaloRepro" | "ninhada" | "tolerancia" | "sede" | "densidadeMax" | "ataque" | "defesa" | "cerebro";

/** Como é o lugar onde um grupo vive. Decide que mudanças ajudam. */
interface Lugar {
    /** Temperatura média do ano. */
    T: number;
    /** Fração da terra em cada bioma. */
    hist: number[];
    terra: number;
    veg: number;
    agua: number;
    /** Indivíduos por tile de cada espécie. */
    dens: number[];
    /** 0 a 1: quanto os predadores ameaçam. */
    perigo: number;
    /** Há bichos que dariam uma boa presa? */
    caca: boolean;
}

export interface Parte {
    id: string;
    nome: string;
    descricao: string;
    /** Completa o nome da espécie: "Coelho de garras". */
    epiteto: string;
    /** Multiplicadores aplicados quando a espécie ganha a parte (e desfeitos quando perde). */
    ef?: Partial<Record<NumEsp, number>>;
    /** °C somados à temperatura ideal. */
    temp?: number;
    /** Chance relativa de aparecer (0 = não pode). */
    peso: (e: Especie, l: Lugar) => number;
}

const umSe = (c: boolean, sim: number, nao = 0) => (c ? sim : nao);

/** Partes do corpo. Para criar uma nova, basta acrescentar aqui (e desenhá-la em desenharCriatura, se quiser). */
export const PARTES: Parte[] = [
    { id: "dentes", nome: "Dentes cortantes", descricao: "Passa a comer carne além de plantas.", epiteto: "de dentes afiados", peso: (e, l) => umSe(e.dieta === "herbivoro" && l.caca, l.perigo < 0.1 ? 3 : 1.2) },
    { id: "mandibula", nome: "Mandíbula forte", descricao: "Vira carnívoro e caça melhor.", epiteto: "caçador", ef: { ataque: 1.5, vel: 1.1 }, peso: (e, l) => umSe(e.dieta === "onivoro" && l.caca, 2) },
    { id: "moer", nome: "Dentes de moer", descricao: "Volta a comer plantas.", epiteto: "pastador", peso: (e, l) => umSe(e.dieta !== "herbivoro", l.caca ? 0.3 : 2) },
    { id: "bico", nome: "Bico", descricao: "Aproveita melhor as plantas.", epiteto: "bicudo", ef: { ganhoVeg: 1.25 }, peso: (e) => umSe(e.dieta !== "carnivoro", 0.7) },
    { id: "garras", nome: "Garras", descricao: "Caça melhor.", epiteto: "de garras", ef: { ataque: 1.25 }, peso: (e) => umSe(e.dieta !== "herbivoro", 1.4, 0.1) },
    { id: "veneno", nome: "Veneno", descricao: "Ajuda na caça e na defesa.", epiteto: "venenoso", ef: { ataque: 1.15, defesa: 1.2, metabolismo: 1.04 }, peso: (e, l) => umSe(e.massa < 20, 0.4 + l.perigo) },
    { id: "chifres", nome: "Chifres", descricao: "Defende-se dos predadores.", epiteto: "de chifres", ef: { defesa: 1.25, metabolismo: 1.02 }, peso: (e, l) => umSe(e.massa > 5, 0.3 + 1.5 * l.perigo) },
    { id: "espinhos", nome: "Espinhos", descricao: "Difícil de morder, um pouco mais lento.", epiteto: "de espinhos", ef: { defesa: 1.35, vel: 0.95, metabolismo: 1.04 }, peso: (e, l) => umSe(e.dieta !== "carnivoro", 0.05 + 1.6 * l.perigo, 0.05) },
    { id: "carapaca", nome: "Carapaça", descricao: "Muito resistente, mas lento.", epiteto: "de carapaça", ef: { defesa: 1.6, vel: 0.75, metabolismo: 1.03 }, peso: (e, l) => umSe(!e.partes.includes("asas"), 0.05 + 1.3 * l.perigo) },
    { id: "camuflagem", nome: "Camuflagem", descricao: "Os predadores o encontram menos.", epiteto: "malhado", ef: { defesa: 1.25 }, peso: (_, l) => 0.1 + l.perigo },
    { id: "pernas", nome: "Pernas longas", descricao: "Anda mais rápido e gasta um pouco mais.", epiteto: "de pernas longas", ef: { vel: 1.25, metabolismo: 1.04 }, peso: (e, l) => 0.5 + l.perigo * 0.5 + umSe(e.dieta === "carnivoro", 0.4) },
    { id: "asas", nome: "Asas", descricao: "Voa: é rápido e atravessa o mar e os lagos.", epiteto: "de asas", ef: { vel: 1.35, visao: 1.2, metabolismo: 1.12 }, peso: (e, l) => umSe(e.massa < 8 && !e.partes.includes("carapaca"), 0.5 + 0.4 * l.perigo) },
    { id: "pelo", nome: "Pelo grosso", descricao: "Aguenta melhor o frio.", epiteto: "peludo", ef: { tolerancia: 1.12 }, temp: -5, peso: (e, l) => clamp((e.tempIdeal - l.T) / 4, 0.05, 2.5) },
    { id: "orelhas", nome: "Orelhas grandes", descricao: "Aguenta melhor o calor e percebe mais coisas.", epiteto: "orelhudo", ef: { visao: 1.1 }, temp: 5, peso: (e, l) => clamp((l.T - e.tempIdeal) / 4, 0.05, 2.5) },
    { id: "corcova", nome: "Corcova", descricao: "Guarda água e quase não sente sede.", epiteto: "de corcova", ef: { sede: 0.35 }, peso: (e, l) => umSe(e.sede > 0.05, l.agua < 0.4 ? 1.6 : 0.1) },
    { id: "olhos", nome: "Olhos grandes", descricao: "Enxerga mais longe.", epiteto: "de olhos grandes", ef: { visao: 1.35 }, peso: () => 0.6 },
    { id: "noturno", nome: "Olhos noturnos", descricao: "Fica ativo à noite.", epiteto: "noturno", ef: { visao: 1.1 }, peso: (e) => umSe(!e.noturno, 0.35) },
    { id: "grupo", nome: "Vida em bando", descricao: "Caça e se defende junto. Ajuda a inteligência.", epiteto: "de bando", ef: { ataque: 1.15, defesa: 1.15 }, peso: (e, l) => 0.6 + 0.5 * l.perigo + umSe(e.dieta !== "herbivoro", 0.3) },
    { id: "maos", nome: "Mãos", descricao: "Segura coisas. Sem elas não há ferramentas nem cidades.", epiteto: "de mãos hábeis", ef: { ganhoVeg: 1.1, vel: 0.96 }, peso: (e) => umSe(e.massa > 0.4, 0.4 + clamp(e.cerebro / 35, 0, 2.5)) },
    { id: "encefalo", nome: "Cérebro grande", descricao: "Mais inteligência, mas gasta mais energia.", epiteto: "de cabeça grande", ef: { cerebro: 1.35, metabolismo: 1.06 }, peso: (e) => umSe(e.cerebro > 18, 0.5 + e.cerebro / 80) },
];

export const parte = (id: string) => PARTES.find((p) => p.id === id);
const MAX_PARTES = 8;
/** Inteligência a partir da qual uma espécie com mãos começa a fundar povos. */
export const CEREBRO_SAPIENTE = 100;

/** Nome da fase da inteligência, de 0 a 150. */
export function faseCerebro(e: Especie) {
    const c = e.cerebro;
    if (e.sapiente >= 0) return "inteligente";
    if (c >= CEREBRO_SAPIENTE) return e.partes.includes("maos") ? "prestes a despertar" : "muito esperto, mas sem mãos";
    return c >= 75 ? "quase consciente" : c >= 40 ? "usa ferramentas simples" : c >= 20 ? "animal esperto" : c >= 8 ? "animal" : "só instinto";
}

/** De 0 a 1: quanto a inteligência já ajuda a caçar, achar comida e escapar (só acima de 40). */
export const esperteza = (e: Especie) => clamp((e.cerebro - 40) / 60, 0, 1);

/** Muda o peso e tudo que acompanha o peso: bichos grandes vivem mais, têm menos filhotes e ocupam mais espaço. */
export function escalarMassa(e: Especie, k: number) {
    const antes = e.massa;
    e.massa = clamp(e.massa * k, LIMITES_ESPECIE.massa[0], LIMITES_ESPECIE.massa[1]);
    k = e.massa / antes;
    e.metabolismo *= Math.pow(k, -0.27);
    e.ganhoVeg *= Math.pow(k, -0.42);
    e.vidaMedia *= Math.pow(k, 0.3);
    e.maturidade *= Math.pow(k, 0.35);
    // Abaixo de 1,5 kg, encolher mais não traz mais filhotes nem mais espaço: senão todo bicho viraria inseto
    const kf = Math.max(1.5, e.massa) / Math.max(1.5, antes);
    e.intervaloRepro *= Math.pow(kf, 0.35);
    e.ninhada *= Math.pow(kf, -0.2);
    e.densidadeMax *= Math.pow(kf, -0.55);
    e.vel *= Math.pow(k, 0.06);
    e.visao *= Math.pow(k, 0.08);
}

function mudarDieta(e: Especie, d: Dieta) {
    const grau = { herbivoro: 0, onivoro: 1, carnivoro: 2 };
    const esc = [1, 0.4, 0.1];
    e.densidadeMax *= esc[grau[d]] / esc[grau[e.dieta]];
    e.ganhoVeg = d === "carnivoro" ? 0 : e.dieta === "carnivoro" ? 6 * Math.pow(e.massa / 2, -0.42) * 0.6 : e.ganhoVeg * (d === "onivoro" ? 0.6 : 1 / 0.6);
    e.dieta = d;
}

function efeitosParte(e: Especie, p: Parte, tirar: boolean) {
    for (const [k, v] of Object.entries(p.ef ?? {}) as [NumEsp, number][]) e[k] *= tirar ? 1 / v : v;
    e.tempIdeal += (tirar ? -1 : 1) * (p.temp ?? 0);
}

export function ganharParte(e: Especie, id: string) {
    const p = parte(id);
    if (!p || e.partes.includes(id)) return false;
    efeitosParte(e, p, false);
    if (id === "dentes" && e.dieta === "herbivoro") mudarDieta(e, "onivoro");
    else if (id === "mandibula" && e.dieta !== "carnivoro") mudarDieta(e, "carnivoro");
    else if (id === "moer") {
        const eraCarn = e.dieta === "carnivoro";
        for (const q of eraCarn ? ["mandibula"] : ["mandibula", "dentes"]) perderParte(e, q);
        if (e.dieta !== "herbivoro") mudarDieta(e, eraCarn ? "onivoro" : "herbivoro");
        return true; // é uma volta atrás, não ocupa lugar no corpo
    } else if (id === "noturno") e.noturno = true;
    e.partes.push(id);
    return true;
}

export function perderParte(e: Especie, id: string) {
    const p = parte(id);
    if (!p || !e.partes.includes(id)) return false;
    efeitosParte(e, p, true);
    if (id === "noturno") e.noturno = false;
    e.partes = e.partes.filter((q) => q !== id);
    return true;
}

/** De 0 a 0.6: quanto duas espécies disputam o mesmo espaço (mesma comida, mesmo tamanho, mesmos biomas). */
export function semelhanca(a: Especie, b: Especie): number {
    // As espécies do começo já vêm equilibradas entre si
    if (!a.geracao && !b.geracao) return 0;
    const dieta = a.dieta === b.dieta ? 1 : a.dieta === "onivoro" || b.dieta === "onivoro" ? 0.4 : 0;
    if (!dieta) return 0;
    const r = Math.log(a.massa / b.massa);
    let comum = 0;
    for (const h of a.habitat) if (b.habitat.includes(h)) comum++;
    const uniao = a.habitat.length + b.habitat.length - comum;
    return 0.6 * dieta * Math.exp(-(r * r) / 0.72) * (uniao ? comum / uniao : 1);
}

/** O predador consegue viver desta presa? Nem pequena demais, nem grande ou protegida demais. */
function serve(pred: Especie, presa: Especie) {
    const r = presa.massa / pred.massa;
    return r >= 0.01 && r <= (pred.partes.includes("grupo") ? 12 : 4) && chanceCaca(pred, GENES_BASE, presa, GENES_BASE) >= 0.12;
}

const existe = (m: Mundo, e: number) => m.agentes.some((a) => a.e === e && a.saude > 0) || m.pools[e].some((p) => p && p.n >= 0.5);

/** Refaz o que a espécie caça e quem caça a espécie, entre as que estão vivas. */
function ligarCadeia(m: Mundo, e: number, vivas: number[], refazerPredadores = true) {
    const esp = m.especies[e];
    esp.presas = [];
    for (const q of vivas) {
        const o = m.especies[q];
        if (q === e) continue;
        if (esp.dieta !== "herbivoro" && serve(esp, o)) esp.presas.push(o.id);
        if (!refazerPredadores || o.dieta === "herbivoro") continue;
        const tem = o.presas.includes(esp.id), pode = serve(o, esp);
        if (pode && !tem) o.presas.push(esp.id);
        else if (!pode && tem && esp.geracao > 0) o.presas = o.presas.filter((id) => id !== esp.id);
    }
    m.t.sujoEsp = true;
}

/** Contagem do mês: quantos de cada espécie há em cada chunk, e a soma dos genes. */
interface Censo { n: Float64Array; total: number[]; g: Genes[][] }

function censo(m: Mundo): Censo {
    const NC = m.CW * m.CH, NE = m.especies.length;
    const n = new Float64Array(NE * NC), total = new Array<number>(NE).fill(0);
    const g: Genes[][] = Array.from({ length: NE }, () => []);
    const soma = (e: number, c: number, q: number, x: Genes) => {
        n[e * NC + c] += q;
        total[e] += q;
        const s = (g[e][c] ??= { vel: 0, tam: 0, visao: 0, fert: 0, temp: 0 });
        for (const k of Object.keys(s) as (keyof Genes)[]) s[k] += x[k] * q;
    };
    for (let e = 0; e < NE; e++) for (let c = 0; c < NC; c++) {
        const p = m.pools[e][c];
        if (p && p.n > 0) soma(e, c, p.n, p.g);
    }
    for (const a of m.agentes) if (a.saude > 0) soma(a.e, chunkDe(m, a.x | 0, a.y | 0), 1, a.g);
    return { n, total, g };
}

function genesMedios(cen: Censo, e: number, chunks: number[], NC: number): Genes {
    const s = { vel: 0, tam: 0, visao: 0, fert: 0, temp: 0 };
    let n = 0;
    for (const c of chunks) {
        const g = cen.g[e][c];
        if (!g) continue;
        n += cen.n[e * NC + c];
        for (const k of Object.keys(s) as (keyof Genes)[]) s[k] += g[k];
    }
    if (n <= 0) return { ...GENES_BASE };
    for (const k of Object.keys(s) as (keyof Genes)[]) s[k] /= n;
    return s;
}

/** Os genes médios viram o corpo normal da espécie. */
function absorverGenes(e: Especie, g: Genes) {
    if (g.tam > 1) escalarMassa(e, g.tam); // ficar menor por fome é magreza passageira, não um corpo novo
    e.vel *= g.vel;
    e.visao *= g.visao;
    e.ninhada *= g.fert;
    e.tempIdeal += g.temp;
}

function descontarGenes(g: Genes, media: Genes) {
    for (const k of GENES_MULT) g[k] /= media[k];
    g.temp -= media.temp;
    limitarGenes(g);
}

function fixarGenes(m: Mundo, e: number, media: Genes) {
    absorverGenes(m.especies[e], media);
    m.especies[e] = normalizarEspecie(m.especies[e], m.especies, m.especies[e]);
    for (const p of m.pools[e]) if (p) descontarGenes(p.g, media);
    for (const a of m.agentes) if (a.e === e) descontarGenes(a.g, media);
    m.t.sujoEsp = true;
}

function lugarDe(m: Mundo, e: number, chunks: number[], cen: Censo, vivas: number[]): Lugar {
    const NC = m.CW * m.CH;
    const hist = new Array<number>(BIOMAS.length).fill(0);
    const dens = new Array<number>(m.especies.length).fill(0);
    let T = 0, terra = 0, veg = 0, agua = 0, nt = 0;
    for (const c of chunks) {
        const t = m.terraChunk[c];
        if (!t) continue;
        const x0 = (c % m.CW) * CHUNK, y0 = ((c / m.CW) | 0) * CHUNK;
        for (let y = y0 + 1; y < Math.min(m.H, y0 + CHUNK); y += 3) for (let x = x0 + 1; x < Math.min(m.W, x0 + CHUNK); x += 3) {
            const i = y * m.W + x;
            if (ehAgua(m.bioma[i])) continue;
            hist[m.bioma[i]]++;
            T += m.tempClima[i];
            nt++;
        }
        terra += t;
        veg += m.vegChunk[c];
        agua += Math.max(m.aguaChunk[c], suave(0.12, 0.45, m.umidChunk[c])) * t;
        for (const q of vivas) dens[q] += cen.n[q * NC + c];
    }
    terra = Math.max(1, terra);
    for (const q of vivas) dens[q] /= terra;
    for (let b = 0; b < hist.length; b++) hist[b] /= Math.max(1, nt);
    const esp = m.especies[e];
    let perigo = 0, caca = false;
    for (const q of vivas) {
        const o = m.especies[q];
        if (q === e) continue;
        if (o.presas.includes(esp.id)) perigo += dens[q] / o.densidadeMax;
        const r = o.massa / esp.massa;
        if (dens[q] > 0 && r > 0.03 && r < 4) caca = true;
    }
    return { T: nt ? T / nt : esp.tempIdeal, hist, terra, veg: veg / terra, agua: agua / terra, dens, perigo: clamp(perigo * 1.5, 0, 1), caca };
}

/** Nota de uma variante no lugar onde ela vai viver: clima, habitat, comida, concorrentes e predadores. */
function aptidaoNoLugar(m: Mundo, f: Especie, pai: number, l: Lugar, vivas: number[]) {
    const clima = Math.exp(-((l.T - f.tempIdeal) ** 2) / (2 * f.tolerancia * f.tolerancia));
    const hab = 0.4 + 0.6 * f.habitat.reduce((s, b) => s + l.hist[b], 0);
    let carne = 0, disputa = 0, perigo = 0;
    for (const q of vivas) {
        const o = m.especies[q], d = l.dens[q];
        if (d <= 0) continue;
        if (f.dieta !== "herbivoro" && q !== pai && serve(f, o)) carne += (d * ganhoPresa(f, o.massa) * chanceCaca(f, GENES_BASE, o, GENES_BASE) * 3) / o.vidaMedia;
        disputa += semelhanca({ ...f, geracao: 1 }, o) * Math.min(2, d / o.densidadeMax);
        if (o.dieta !== "herbivoro" && serve(o, f)) perigo += Math.min(1, d / o.densidadeMax) * chanceCaca(o, GENES_BASE, f, GENES_BASE);
    }
    carne = Math.min(1.2, carne / (0.5 * f.densidadeMax * f.metabolismo));
    const planta = Math.min(1, l.veg / 0.3);
    const comida = f.dieta === "herbivoro" ? planta : f.dieta === "carnivoro" ? 1.5 * carne : 0.75 * planta + 0.6 * carne;
    const sede = 1 - 0.5 * clamp(f.sede * 3, 0, 1) * (1 - Math.min(1, l.agua));
    return ((clima * hab * (0.05 + comida) * sede) / (1 + disputa)) * (1 - 0.6 * Math.min(1, perigo)) * (1 - 0.015 * f.partes.length);
}

function sortearPeso<T>(rng: Aleatorio, l: T[], peso: (x: T) => number): T | undefined {
    const ps = l.map((x) => Math.max(0, peso(x)));
    let r = rng.proximo() * ps.reduce((s, v) => s + v, 0);
    for (let k = 0; k < l.length; k++) if (ps[k] > 0 && (r -= ps[k]) <= 0) return l[k];
    return undefined;
}

interface Variante { esp: Especie; nova: string; perdeu: string; tam: number }

/** Uma versão um pouco diferente da espécie: outro tamanho, outro clima ideal, uma parte a mais ou a menos. */
function variante(m: Mundo, base: Especie, l: Lugar, forca: number, rng: Aleatorio): Variante {
    const f: Especie = { ...base, partes: [...base.partes], presas: [...base.presas], habitat: [...base.habitat] };
    const v = (s: number) => Math.exp(rng.normal() * s * forca);
    escalarMassa(f, clamp(1.12 * v(0.6), 0.35, 4));
    f.tempIdeal += (l.T - f.tempIdeal) * rng.entre(0.2, 0.9) * Math.min(1, forca);
    f.tolerancia *= v(0.08);
    f.vel *= v(0.1);
    f.visao *= v(0.1);
    const cria = v(0.12);
    f.ninhada *= cria;
    f.vidaMedia /= cria;
    f.cerebro *= v(0.15);
    let nova = "", perdeu = "";
    if (f.partes.length && rng.chance(f.partes.length >= MAX_PARTES ? 0.8 : 0.18)) {
        const solta = f.partes.filter((p) => p !== "dentes" && p !== "mandibula" && (p !== "maos" || f.cerebro < 40));
        if (solta.length) perderParte(f, (perdeu = solta[rng.int(solta.length)]));
    }
    if (f.partes.length < MAX_PARTES && rng.chance(0.85)) {
        const p = sortearPeso(rng, PARTES, (q) => (q.id === perdeu || f.partes.includes(q.id) ? 0 : q.peso(f, l)));
        if (p && ganharParte(f, p.id)) nova = p.id;
    }
    // Vive nos biomas mais comuns do lugar
    const hs = l.hist.map((h, b) => ({ h, b })).filter((x) => x.h > 0.12).sort((a, b) => b.h - a.h).slice(0, 3).map((x) => x.b);
    for (const b of base.habitat) if (hs.length < 4 && !hs.includes(b) && rng.chance(0.4)) hs.push(b);
    if (hs.length) f.habitat = hs;
    return { esp: normalizarEspecie(f, m.especies, base), nova, perdeu, tam: f.massa / base.massa };
}

function melhorVariante(m: Mundo, e: number, base: Especie, l: Lugar, vivas: number[], forca: number, quantas: number, rng: Aleatorio) {
    let melhor: Variante | null = null, nota = -1;
    for (let k = 0; k < quantas; k++) {
        const v = variante(m, base, l, forca, rng);
        const s = aptidaoNoLugar(m, v.esp, e, l, vivas) * Math.exp(rng.normal() * 0.25);
        if (s > nota) { nota = s; melhor = v; }
    }
    return melhor!;
}

/** Menor população que consegue virar uma espécie: poucos bichos grandes, muitos pequenos. */
const minimoGrupo = (e: Especie) => clamp(30 / Math.pow(e.massa, 0.4), 5, 30);

/**
 * Escolhe o grupo que vai se separar. Um grupo isolado (ilha, vale) sai inteiro; sem isolamento, sai parte dos
 * que vivem na região mais diferente do que a espécie gosta.
 */
function grupoQueSepara(m: Mundo, e: number, cen: Censo, rng: Aleatorio): { chunks: number[]; frac: number; isolado: boolean } | null {
    const NC = m.CW * m.CH, esp = m.especies[e], min = minimoGrupo(esp);
    const n = (c: number) => cen.n[e * NC + c];
    const viz = (c: number) => {
        const x = c % m.CW, v: number[] = [];
        if (x > 0) v.push(c - 1);
        if (x < m.CW - 1) v.push(c + 1);
        if (c >= m.CW) v.push(c - m.CW);
        if (c + m.CW < NC) v.push(c + m.CW);
        return v;
    };
    const visto = new Uint8Array(NC), ilhas: { cs: number[]; n: number }[] = [];
    for (let c = 0; c < NC; c++) {
        if (visto[c] || n(c) < 0.5) continue;
        const cs = [c];
        let soma = 0;
        visto[c] = 1;
        for (let k = 0; k < cs.length; k++) {
            soma += n(cs[k]);
            for (const v of viz(cs[k])) if (!visto[v] && n(v) >= 0.5) { visto[v] = 1; cs.push(v); }
        }
        ilhas.push({ cs, n: soma });
    }
    if (!ilhas.length) return null;
    ilhas.sort((a, b) => b.n - a.n);
    const isoladas = ilhas.slice(1).filter((i) => i.n >= min);
    if (isoladas.length) return { chunks: isoladas[rng.int(isoladas.length)].cs, frac: 1, isolado: true };
    const { cs, n: total } = ilhas[0];
    if (total < min * 2) return null;
    let semente = cs[0], nota = -1;
    for (const c of cs) {
        const s = Math.abs(m.tempChunk[c] - esp.tempIdeal) / esp.tolerancia + umSe(!esp.habitat.includes(m.domChunk[c]), 0.6) + rng.proximo();
        if (s > nota) { nota = s; semente = c; }
    }
    const regiao = [semente];
    let soma = n(semente);
    for (let k = 0; k < regiao.length && soma < total * 0.35; k++) {
        for (const v of viz(regiao[k])) if (cs.includes(v) && !regiao.includes(v) && soma < total * 0.35) { regiao.push(v); soma += n(v); }
    }
    const frac = Math.min(0.85, (total * 0.5) / soma);
    return soma * frac >= min ? { chunks: regiao, frac, isolado: false } : null;
}

const EPITETO_BIOMA: Record<number, string> = {
    [B.PRAIA]: "da praia", [B.DESERTO]: "do deserto", [B.SAVANA]: "da savana", [B.TROPICAL]: "da selva", [B.CAMPO]: "do campo", [B.TEMPERADA]: "do bosque",
    [B.TAIGA]: "da taiga", [B.TUNDRA]: "da tundra", [B.GELO]: "do gelo", [B.MONTANHA]: "da montanha", [B.PANTANO]: "do pântano",
};
const FINS_ESPECIE = ["uro", "ino", "ante", "odo", "elo", "ico", "ardo", "ondo", "eco", "ax", "uste", "ilo", "ergo", "umbo"];

/** A raiz do nome passa de mãe para filha e vai mudando, como as línguas. */
function raizFilha(raiz: string, rng: Aleatorio) {
    let r = raiz.toLowerCase().normalize("NFD").replace(/[^a-z]/g, "").slice(0, 5).replace(/[aeiou]+$/, "") || "bic";
    if (rng.chance(0.45)) {
        const c = sortear(rng, ["b", "d", "f", "g", "l", "m", "n", "r", "t", "v", "z", "br", "gr", "dr", "tr"]);
        const v = sortear(rng, ["a", "e", "i", "o", "u"]);
        const i = r.search(/[aeiou]/);
        if (rng.chance(0.5) && i >= 0) r = c + r.slice(i);
        else r = r.slice(0, Math.max(1, i)) + v + sortear(rng, ["l", "m", "n", "r", "rn", "lm", "z", "v", "rd", "g"]);
    }
    return r.slice(0, 6);
}

/** "de garras" não muda; "peludo" vira "peludos". */
function pluralEpiteto(t: string) {
    return /^(de|da|do) /.test(t) ? t : /r$/.test(t) ? t + "es" : t + "s";
}

function batizar(m: Mundo, pai: Especie, v: Variante, l: Lugar, rng: Aleatorio): { nome: string; plural: string; raiz: string } {
    const usado = (n: string) => m.especies.some((s) => s.nome.toLowerCase() === n.toLowerCase()) || m.fosseis.some((s) => s.nome.toLowerCase() === n.toLowerCase());
    const raiz = raizFilha(pai.raiz || pai.nome, rng);
    // Filhas diretas das espécies conhecidas ganham um nome descritivo: "Lobo de asas"
    if (!pai.geracao && pai.id !== "primordio" && pai.nome.length < 22) {
        const dom = l.hist.indexOf(Math.max(...l.hist));
        const ops = [v.nova ? parte(v.nova)!.epiteto : "", v.tam > 1.6 ? "gigante" : v.tam < 0.62 ? "pequeno" : "", EPITETO_BIOMA[dom] ?? ""];
        for (const o of ops) if (o && !usado(`${pai.nome} ${o}`)) return { nome: `${pai.nome} ${o}`, plural: `${pai.plural} ${pluralEpiteto(o)}`, raiz };
    }
    for (let k = 0; k < 60; k++) {
        const fim = v.esp.partes.includes("asas") && rng.chance(0.4) ? "óptero" : sortear(rng, FINS_ESPECIE);
        const nome = maiuscula((k > 20 ? raizFilha(raiz, rng) + sortear(rng, ["al", "or", "en", "im"]) : raiz) + fim);
        if (usado(nome) || NOME_RUIM.test(nome)) continue;
        return { nome, plural: nome + (/x$/.test(nome) ? "es" : "s"), raiz };
    }
    return { nome: `Criatura ${m.proximoId}`, plural: `Criaturas ${m.proximoId}`, raiz };
}

/** Cor da filha: a da mãe com o tom um pouco girado. */
function corFilha(cor: string, rng: Aleatorio) {
    const [r, g, b] = [1, 3, 5].map((k) => parseInt(cor.slice(k, k + 2), 16) / 255);
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
    const tom = d < 0.02 ? rng.proximo() * 360 : (mx === r ? ((g - b) / d + 6) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4) * 60;
    const c = corHsl((tom + rng.entre(25, 75) * (rng.chance(0.5) ? 1 : -1) + 360) % 360, rng.entre(0.45, 0.8), rng.entre(0.5, 0.72));
    return "#" + c.map((x) => clamp(x, 0, 255).toString(16).padStart(2, "0")).join("");
}

/** Põe uma espécie no catálogo e abre espaço para ela em todas as contagens. Devolve o índice. */
function acrescentarEspecie(m: Mundo, esp: Especie): number {
    m.especies.push(esp);
    m.pools.push(new Array(m.CW * m.CH).fill(null));
    for (const ct of [m.hoje, m.mes, m.total]) {
        ct.nasc.push(0);
        ct.mort.push(0);
        ct.causas.push(new Array(CAUSAS.length).fill(0));
    }
    m.picos.push(0);
    m.t.sujoEsp = true;
    m.t.mudouCatalogo = true;
    return m.especies.length - 1;
}

const centroChunk = (m: Mundo, c: number): [number, number] => [(c % m.CW) * CHUNK + CHUNK / 2, ((c / m.CW) | 0) * CHUNK + CHUNK / 2];
export const pesoTexto = (kg: number) => (kg >= 10 ? `${Math.round(kg)} kg` : kg >= 1 ? `${kg.toFixed(1).replace(".", ",")} kg` : `${Math.round(kg * 1000)} g`);
const NOME_DIETA: Record<Dieta, string> = { herbivoro: "herbívoro", onivoro: "onívoro", carnivoro: "carnívoro" };

/** Um grupo da espécie e vira uma espécie nova. Devolve o índice dela, ou -1 se não há um grupo que baste. */
export function especiar(m: Mundo, e: number, cen: Censo, vivas: number[], rng: Aleatorio): number {
    const grupo = grupoQueSepara(m, e, cen, rng);
    if (!grupo) return -1;
    const NC = m.CW * m.CH, pai = m.especies[e];
    const lugar = lugarDe(m, e, grupo.chunks, cen, vivas);
    const media = genesMedios(cen, e, grupo.chunks, NC);
    const base: Especie = { ...pai, partes: [...pai.partes], presas: [...pai.presas], habitat: [...pai.habitat] };
    absorverGenes(base, media);
    const v = melhorVariante(m, e, base, lugar, vivas, Math.min(1.5, 0.6 + 0.4 * m.regras.mutacao), 5, rng);
    const nomes = batizar(m, pai, v, lugar, rng);
    const f = v.esp;
    f.id = "evo-" + m.proximoId++;
    Object.assign(f, nomes, { cor: corFilha(pai.cor, rng), origem: pai.id, surgiu: m.passo, geracao: pai.geracao + 1, sapiente: -1 });
    // Espécies raras precisam ser simuladas uma por uma; as numerosas ficam mais leves como população agregada
    f.modo = f.densidadeMax * CHUNK * CHUNK < 25 ? "individual" : "agregado";
    const ne = acrescentarEspecie(m, f);
    let n = 0;
    for (const c of grupo.chunks) {
        const p = m.pools[e][c];
        if (!p || p.n <= 0) continue;
        const q = p.n * grupo.frac;
        const g = { ...p.g };
        descontarGenes(g, media);
        m.pools[ne][c] = { n: q, g, inf: p.inf };
        n += q;
        p.n -= q;
        if (p.n < 0.5) m.pools[e][c] = null;
    }
    const dentro = new Set(grupo.chunks);
    for (const a of m.agentes) {
        if (a.e !== e || a.saude <= 0) continue;
        const c = chunkDe(m, a.x | 0, a.y | 0);
        if (!dentro.has(c) || !rng.chance(grupo.frac)) continue;
        a.e = ne;
        descontarGenes(a.g, media);
        n++;
        if (f.modo === "agregado") {
            juntarNoPool(poolDe(m, ne, c)!, 1, a.g, a.doenca > 0 ? 1 : 0);
            sumir(m, a);
        }
    }
    m.agentes = m.agentes.filter((a) => a.saude > 0);
    if (f.modo === "individual") {
        let vagas = Math.floor(m.regras.limiteIndividuos / 2);
        for (const c of grupo.chunks) {
            const p = m.pools[ne][c];
            if (p) vagas -= individualizar(m, ne, c, Math.min(vagas, p.n), rng);
        }
    }
    m.picos[ne] = n;
    m.introduzidas[f.id] = m.passo;
    ligarCadeia(m, ne, [...vivas, ne]);
    const dom = lugar.hist.indexOf(Math.max(...lugar.hist));
    const motivo = grupo.isolado ? "que ficaram isolados" : `que se adaptaram a outra região (${BIOMAS[dom].nome.toLowerCase()})`;
    const [x, y] = centroChunk(m, grupo.chunks[0]);
    registrar(m, "evolucao", `Uma nova espécie surgiu: ${f.nome} (${NOME_DIETA[f.dieta]}, ${pesoTexto(f.massa)}). Descende de ${pai.plural.toLowerCase()} ${motivo}.${v.nova ? ` Novidade no corpo: ${parte(v.nova)!.nome.toLowerCase()}.` : ""}`, x, y);
    return ne;
}

/** A espécie inteira muda um pouco, se a mudança ajudar. Devolve se mudou. */
export function evoluirEspecie(m: Mundo, e: number, cen: Censo, vivas: number[], rng: Aleatorio): boolean {
    const NC = m.CW * m.CH, esp = m.especies[e];
    const chunks: number[] = [];
    for (let c = 0; c < NC; c++) if (cen.n[e * NC + c] >= 0.5) chunks.push(c);
    if (!chunks.length) return false;
    const lugar = lugarDe(m, e, chunks, cen, vivas);
    const v = melhorVariante(m, e, esp, lugar, vivas, 0.4, 4, rng);
    if (aptidaoNoLugar(m, v.esp, e, lugar, vivas) < aptidaoNoLugar(m, esp, e, lugar, vivas) * 0.95) return false;
    const dieta = esp.dieta;
    v.esp.modo = esp.modo;
    m.especies[e] = v.esp;
    m.t.mudouCatalogo = true;
    if (v.esp.dieta !== dieta) ligarCadeia(m, e, vivas);
    m.t.sujoEsp = true;
    const partes = [v.nova && v.nova !== "moer" ? `ganharam ${parte(v.nova)!.nome.toLowerCase()}` : "", v.perdeu ? `perderam ${parte(v.perdeu)!.nome.toLowerCase()}` : "", v.esp.dieta !== dieta ? `agora são ${NOME_DIETA[v.esp.dieta]}s` : ""].filter(Boolean);
    if (partes.length) registrar(m, "evolucao", `${esp.plural} evoluíram: ${partes.join(" e ")}.`, ...centroChunk(m, chunks[0]));
    return true;
}

/** Positivo = o modo de vida favorece cérebros maiores; negativo = o cérebro custa mais do que ajuda. */
export function tendenciaCerebro(e: Especie) {
    const tem = (p: string) => umSe(e.partes.includes(p), 1);
    return -0.55 + (e.dieta === "onivoro" ? 0.45 : e.dieta === "carnivoro" ? 0.3 : -0.2) + 0.45 * tem("grupo") + 0.6 * tem("maos") + 0.15 * tem("encefalo") + 0.1 * tem("olhos")
        - 0.4 * tem("carapaca") - 0.25 * tem("asas") - 0.15 * tem("espinhos") + umSe(e.cerebro > 40, 0.25) + (e.massa < 0.5 ? -0.4 : e.massa > 5 && e.massa < 400 ? 0.15 : 0);
}

/** Uma espécie inteligente funda uma tribo no melhor lugar perto de onde vive. */
export function despertar(m: Mundo, e: number, cen: Censo, rng: Aleatorio): Povo | null {
    const NC = m.CW * m.CH, esp = m.especies[e];
    if (m.cidades.length >= MAX_CIDADES) return null;
    const onde = Array.from({ length: NC }, (_, c) => c).filter((c) => cen.n[e * NC + c] >= 1).sort((a, b) => cen.n[e * NC + b] - cen.n[e * NC + a]).slice(0, 8);
    let melhor = -1, nota = 0;
    for (const c of onde) for (let k = 0; k < 40; k++) {
        const x = (c % m.CW) * CHUNK + rng.int(CHUNK), y = ((c / m.CW) | 0) * CHUNK + rng.int(CHUNK);
        if (x >= m.W || y >= m.H) continue;
        const i = y * m.W + x;
        if (m.terr[i]) continue;
        const s = notaLocal(m, i, climaDoPovo(esp));
        if (s > nota && distCidade(m, x, y) >= 6) { nota = s; melhor = i; }
    }
    if (melhor < 0) return null;
    // Parte dos que viviam soltos na região vai morar na aldeia
    const c = chunkDe(m, melhor % m.W, (melhor / m.W) | 0);
    let vieram = 0;
    const p = m.pools[e][c];
    if (p) {
        vieram = Math.min(120, p.n * 0.5);
        p.n -= vieram;
        if (p.n < 0.5) m.pools[e][c] = null;
    }
    for (const a of m.agentes) if (a.e === e && a.saude > 0 && vieram < 120 && chunkDe(m, a.x | 0, a.y | 0) === c && rng.chance(0.5)) { sumir(m, a); vieram++; }
    m.agentes = m.agentes.filter((a) => a.saude > 0);
    const primeira = esp.sapiente < 0;
    if (primeira) {
        esp.sapiente = m.passo;
        m.t.mudouCatalogo = true;
        registrar(m, "evolucao", `${esp.plural} ficaram inteligentes! Eles fazem ferramentas, falam e começaram a viver em aldeias.`, melhor % m.W, (melhor / m.W) | 0);
    }
    const povo = criarTribo(m, rng, melhor, undefined, Math.round(80 + vieram), esp);
    recalcularTerritorio(m);
    for (const cid of cidadesDe(m, povo.id)) usoDaTerra(m, cid);
    calcularRotas(m);
    return povo;
}

/** Temperatura em que uma espécie inteligente gosta de morar (17 °C para os humanos). */
export const climaDoPovo = (esp: Especie | undefined) => (esp ? clamp(esp.tempIdeal, 2, 30) : 17);
export const especieDoPovo = (m: Mundo, p: Povo) => (p.especie ? m.especies.find((s) => s.id === p.especie) : undefined);

function vivasDe(m: Mundo, cen: Censo) {
    return m.especies.map((_, e) => e).filter((e) => cen.total[e] >= 0.5);
}

/** Um mês de evolução. */
export function evolucaoMes(m: Mundo, rng: Aleatorio) {
    const R = m.regras;
    if (R.evolucao > 0) {
        let cen = censo(m), vivas = vivasDe(m, cen);
        const ritmo = R.evolucao / 12, NC = m.CW * m.CH;
        const todos = Array.from({ length: NC }, (_, c) => c);
        const janeiro = dataDe(m.passo).mes === 0;
        for (const e of vivas.slice()) {
            if (cen.total[e] < 3) {
                // Dois ou três perdidos no mapa não formam família: a linhagem acaba em poucos meses
                if (m.especies[e].geracao > 0 && rng.chance(0.25)) {
                    for (const a of m.agentes) if (a.e === e) morrer(m, a, CAUSA.VELHICE);
                    m.agentes = m.agentes.filter((a) => a.saude > 0);
                    m.pools[e].forEach((p, c) => {
                        if (p) contarMorte(m, e, CAUSA.VELHICE, p.n);
                        m.pools[e][c] = null;
                    });
                }
                continue;
            }
            const g = genesMedios(cen, e, todos, NC);
            if (GENES_MULT.some((k) => (k !== "tam" || g.tam > 1) && Math.abs(Math.log(g[k])) > 0.15) || Math.abs(g.temp) > 3) {
                fixarGenes(m, e, g);
                cen = censo(m);
            }
            const esp = m.especies[e];
            const t = tendenciaCerebro(esp) + rng.normal() * 0.8;
            esp.cerebro = clamp(esp.cerebro * Math.exp((t > 0 ? 0.07 : 0.03) * t * ritmo * Math.min(2, R.mutacao)), Math.min(3, esp.cerebro), 150);
            // Predador que ficou sem nenhuma presa conhecida aprende a caçar o que houver
            if (janeiro && esp.dieta !== "herbivoro" && !esp.presas.some((id) => vivas.some((q) => m.especies[q].id === id))) ligarCadeia(m, e, vivas, false);
            const mut = Math.min(2, R.mutacao) * ritmo;
            const lotacao = vivas.length / R.limiteEspecies;
            // Com poucas espécies há muitos lugares vazios na natureza, e a vida se divide mais depressa
            const chance = lotacao >= 1 ? 0 : 0.14 * mut * (1 - lotacao * lotacao) * (1 + 2.5 * Math.exp(-vivas.length / 4)) * umSe(esp.sapiente >= 0, 0.3, 1);
            const mudou = rng.chance(chance) ? especiar(m, e, cen, vivas, rng) >= 0 : rng.chance(0.15 * mut) && evoluirEspecie(m, e, cen, vivas, rng);
            if (mudou) {
                cen = censo(m);
                vivas = vivasDe(m, cen);
            }
            const s = m.especies[e];
            if (s.cerebro >= CEREBRO_SAPIENTE && s.partes.includes("maos") && cen.total[e] >= 8) {
                const vivos = povosVivos(m), povos = vivos.filter((p) => p.especie === s.id).length;
                // Num mundo já cheio de povos sobra pouco espaço para outro começar do zero
                const espaco = 1 / (1 + (vivos.length / 6) ** 2);
                if (rng.chance(espaco * (povos === 0 ? 0.35 : povos < 3 && cen.total[e] > 40 ? 0.02 : 0)) && despertar(m, e, cen, rng)) cen = censo(m);
            }
        }
    }
    limparCatalogo(m);
    if (m.t.sujoEsp) montarGrade(m);
}

const MAX_FOSSEIS = 1500;

/**
 * As espécies extintas saem do catálogo quando ele fica grande demais, senão cada conta do motor ficaria mais
 * lenta com o tempo. Elas continuam na árvore da vida como fósseis.
 */
export function limparCatalogo(m: Mundo) {
    const max = m.regras.limiteEspecies + 20;
    if (m.especies.length <= max) return;
    const fora = m.especies.map((s, e) => ({ s, e }))
        .filter(({ s, e }) => s.geracao > 0 && m.extintas[s.id] !== undefined && !existe(m, e) && !m.povos.some((p) => p.caiu < 0 && p.especie === s.id))
        .sort((a, b) => m.extintas[a.s.id] - m.extintas[b.s.id]).slice(0, m.especies.length - max + 10);
    if (!fora.length) return;
    for (const { s, e } of fora) {
        m.fosseis.push({
            id: s.id, nome: s.nome, plural: s.plural, cor: s.cor, dieta: s.dieta, massa: s.massa, cerebro: s.cerebro, partes: s.partes, origem: s.origem,
            surgiu: s.surgiu, geracao: s.geracao, sapiente: s.sapiente, extinta: m.extintas[s.id], pico: Math.round(m.picos[e]),
        });
        delete m.extintas[s.id];
        delete m.introduzidas[s.id];
    }
    if (m.fosseis.length > MAX_FOSSEIS) m.fosseis.splice(0, m.fosseis.length - MAX_FOSSEIS);
    const sai = new Set(fora.map((f) => f.e)), ids = new Set(fora.map((f) => f.s.id));
    const novo = new Map<number, number>();
    m.especies.forEach((_, e) => { if (!sai.has(e)) novo.set(e, novo.size); });
    const f = <T>(l: T[]) => l.filter((_, k) => !sai.has(k));
    m.especies = f(m.especies);
    for (const s of m.especies) s.presas = s.presas.filter((id) => !ids.has(id));
    m.pools = f(m.pools);
    m.picos = f(m.picos);
    for (const ct of [m.hoje, m.mes, m.total]) {
        ct.nasc = f(ct.nasc);
        ct.mort = f(ct.mort);
        ct.causas = f(ct.causas);
    }
    for (const a of [...m.diario, ...m.mensal]) {
        a.pop = f(a.pop);
        a.ind = f(a.ind);
        a.nasc = f(a.nasc);
        a.mort = f(a.mort);
    }
    for (const a of m.agentes) a.e = novo.get(a.e)!;
    m.t.sujoEsp = true;
    m.t.mudouCatalogo = true;
    m.t.refazHistorico = true;
}

/** Comandos do usuário: fazer uma espécie se dividir, mudar ou ficar inteligente agora. */
function cmdEvoluir(m: Mundo, e: number, modo: string, rng: Aleatorio): Resultado {
    const esp = m.especies[e], cen = censo(m), vivas = vivasDe(m, cen);
    if (cen.total[e] < 1) return { ok: false, msg: `Não há ${esp.plural.toLowerCase()} vivos na natureza.` };
    let msg = "";
    if (modo === "ramo") {
        const ne = especiar(m, e, cen, vivas, rng);
        if (ne < 0) return { ok: false, msg: `Há poucos ${esp.plural.toLowerCase()} para formar uma espécie nova.` };
        msg = `Surgiu uma nova espécie: ${m.especies[ne].nome}.`;
    } else if (modo === "mudar") {
        let mudou = false;
        for (let k = 0; k < 6 && !mudou; k++) mudou = evoluirEspecie(m, e, cen, vivas, rng);
        if (!mudou) return { ok: false, msg: `${esp.plural} já estão bem adaptados: nenhuma mudança ajudaria agora.` };
        msg = `${esp.plural} evoluíram.`;
    } else {
        esp.cerebro = Math.max(esp.cerebro, CEREBRO_SAPIENTE);
        ganharParte(esp, "maos");
        Object.assign(esp, normalizarEspecie(esp, m.especies, esp));
        m.t.sujoEsp = m.t.mudouCatalogo = true;
        const p = despertar(m, e, cen, rng);
        msg = p ? `${esp.plural} ficaram inteligentes e formaram os ${p.nome}.` : `${esp.plural} ficaram inteligentes, mas ainda não há um bom lugar livre para uma aldeia. Eles vão continuar tentando.`;
    }
    montarGrade(m);
    return { ok: true, msg };
}

// #endregion

// #region 7. Simulação (passo de tempo, ordem dos sistemas, estatísticas e histórico)

/** Erro dentro de um sistema. A simulação para e avisa qual sistema falhou, sem salvar por cima. */
export class ErroSistema extends Error {
    sistema: string;
    constructor(sistema: string, causa: unknown) {
        super(`${sistema}: ${causa instanceof Error ? causa.message : String(causa)}`);
        this.sistema = sistema;
    }
}

function sistema(nome: string, f: () => void) {
    try {
        f();
    } catch (e) {
        if (e instanceof ErroSistema) throw e;
        throw new ErroSistema(nome, e);
    }
}

export function registrar(m: Mundo, tipo: string, txt: string, x?: number, y?: number) {
    m.seq++;
    m.historico.push({ n: m.seq, p: m.passo, tipo, txt, x, y });
    if (m.historico.length > MAX_HISTORICO) m.historico.splice(0, m.historico.length - MAX_HISTORICO);
}

/** Registra no histórico, mas no máximo uma vez a cada `dias` dias para a mesma chave. */
function avisar(m: Mundo, chave: string, dias: number, tipo: string, txt: string, c?: number) {
    const dia = dataDe(m.passo).dia;
    if (m.avisos[chave] !== undefined && dia - m.avisos[chave] < dias) return;
    m.avisos[chave] = dia;
    if (c === undefined) registrar(m, tipo, txt);
    else registrar(m, tipo, txt, (c % m.CW) * CHUNK + CHUNK / 2, ((c / m.CW) | 0) * CHUNK + CHUNK / 2);
}

/**
 * Avança o mundo um passo (6 horas). A ordem é sempre a mesma:
 *   clima do dia (só no primeiro passo do dia) → grade dos indivíduos → ambiente e plantas de 1/4 dos chunks
 *   → populações agregadas desses chunks → indivíduos → água doce → estatísticas (no último passo do dia).
 * Cada sistema roda protegido: se um falhar, sai um ErroSistema com o nome dele.
 */
export function passo(m: Mundo): void {
    const rng = new Aleatorio(m.rng);
    const fase = m.passo % PASSOS_DIA;
    const NC = m.CW * m.CH;
    if (fase === 0) sistema("Clima", () => climaDoDia(m, rng));
    sistema("Grade dos indivíduos", () => montarGrade(m));
    const fogos = new Map<number, number>();
    sistema("Ambiente e plantas", () => {
        for (let c = fase; c < NC; c += PASSOS_DIA) fogos.set(c, atualizarChunk(m, c, rng));
    });
    sistema("Populações agregadas", () => {
        for (let c = fase; c < NC; c += PASSOS_DIA) atualizarPools(m, c, fogos.get(c) ?? 0, rng);
    });
    sistema("Indivíduos", () => passoAgentes(m, rng));
    sistema("Civilizações", () => passoCivil(m, rng));
    if (fase === PASSOS_DIA - 1) {
        if (m.t.sujoAgua) sistema("Água doce", () => recalcularAgua(m));
        sistema("Estatísticas", () => fimDoDia(m));
        if (dataDe(m.passo).diaMes === DIAS_MES) sistema("Evolução", () => evolucaoMes(m, rng));
    }
    m.passo++;
}

function mediasDaTerra(m: Mundo) {
    let terra = 0, veg = 0, temp = 0, umid = 0, chuva = 0;
    for (let c = 0; c < m.CW * m.CH; c++) {
        const t = m.terraChunk[c];
        if (!t) continue;
        terra += t;
        veg += m.vegChunk[c];
        temp += m.tempChunk[c] * t;
        umid += m.umidChunk[c] * t;
        chuva += m.chuva30[c] * t;
    }
    const d = terra || 1;
    return { veg: veg / d, temp: temp / d, umid: umid / d, chuva: chuva / d };
}

function fimDoDia(m: Mundo) {
    const NE = m.especies.length;
    const d = dataDe(m.passo);
    if (m.incendio.ativo && m.incendio.queimando <= 0) {
        m.incendio.ativo = false;
        m.incendio.queimando = 0;
        registrar(m, "desastre", `O incêndio apagou depois de queimar ${m.incendio.area} tiles.`, m.incendio.x, m.incendio.y);
    }
    const ind = new Array(NE).fill(0);
    for (const a of m.agentes) if (a.saude > 0) ind[a.e]++;
    const pop = ind.slice();
    for (let e = 0; e < NE; e++) for (const p of m.pools[e]) if (p) pop[e] += p.n;
    const med = mediasDaTerra(m);
    m.diario.push({
        p: m.passo, pop, ind, nasc: m.hoje.nasc.slice(), mort: m.hoje.mort.slice(),
        veg: med.veg, temp: med.temp, umid: med.umid, chuva: med.chuva, fogo: m.incendio.queimando,
        ...(m.povos.length ? {
            hum: Math.round(populacaoHumana(m)), hnasc: m.humHoje[0], hmort: m.humHoje[1],
            povos: m.povos.filter((p) => p.caiu < 0).map((p): [number, number] => [p.id, Math.round(populacaoPovo(m, p.id))]),
        } : {}),
    });
    m.humMes[0] += m.humHoje[0];
    m.humMes[1] += m.humHoje[1];
    m.humHoje[0] = 0;
    m.humHoje[1] = 0;
    if (m.diario.length > MAX_DIARIO) m.diario.splice(0, m.diario.length - MAX_DIARIO);
    m.hoje.nasc.fill(0);
    m.hoje.mort.fill(0);
    for (let e = 0; e < NE; e++) {
        const esp = m.especies[e];
        if (pop[e] > m.picos[e]) m.picos[e] = pop[e];
        if (pop[e] < 0.5 && m.picos[e] > 0 && m.extintas[esp.id] === undefined) {
            // Não sobrou nenhum solto na natureza, mas a espécie continua viva nas cidades
            if (esp.sapiente >= 0 && m.povos.some((p) => p.caiu < 0 && p.especie === esp.id)) continue;
            m.extintas[esp.id] = m.passo;
            const causas = m.mes.causas[e].map((v, k) => [v, k]).sort((a, b) => b[0] - a[0]);
            const principal = causas[0][0] > 0 ? ` A principal causa de morte no último mês foi ${CAUSAS[causas[0][1]]}.` : "";
            registrar(m, "extincao", `${esp.plural} foram extintos.${principal}`);
        }
    }
    if (d.diaAno % DIAS_MES === DIAS_MES - 1) fimDoMes(m);
    if (d.diaAno === DIAS_ANO - 1) fimDoAno(m);
    if (d.dia % 10 === 0) conferir(m);
}

function fimDoMes(m: Mundo) {
    const NE = m.especies.length;
    const dias = m.diario.slice(-DIAS_MES);
    const media = (f: (a: Amostra) => number) => dias.reduce((s, a) => s + f(a), 0) / (dias.length || 1);
    const ult = dias[dias.length - 1];
    const r1 = (v: number) => Math.round(v * 10) / 10; // as amostras ficam para sempre: menos casas, menos espaço
    const amostra: Amostra = {
        p: m.passo,
        pop: Array.from({ length: NE }, (_, e) => r1(media((a) => a.pop[e] ?? 0))),
        ind: Array.from({ length: NE }, (_, e) => r1(media((a) => a.ind[e] ?? 0))),
        nasc: m.mes.nasc.map(r1),
        mort: m.mes.mort.map(r1),
        veg: media((a) => a.veg), temp: media((a) => a.temp), umid: media((a) => a.umid), chuva: media((a) => a.chuva),
        fogo: ult ? ult.fogo : 0,
        ...(m.povos.length ? { hum: media((a) => a.hum ?? 0), hnasc: m.humMes[0], hmort: m.humMes[1], povos: ult?.povos ?? [] } : {}),
    };
    m.humMes[0] = 0;
    m.humMes[1] = 0;
    m.mensal.push(amostra);
    const antes = m.mensal[m.mensal.length - 4];
    if (antes) {
        for (let e = 0; e < NE; e++) {
            const esp = m.especies[e], agora = amostra.pop[e], era = antes.pop[e] ?? 0;
            if (era > 30 && agora < era * 0.4 && agora > 0.5) {
                avisar(m, "queda" + esp.id, 90, "populacao", `A população de ${esp.plural.toLowerCase()} caiu ${Math.round((1 - agora / era) * 100)}% em 3 meses (de ${fmt(era)} para ${fmt(agora)}).`);
            } else if (era > 5 && agora > 60 && agora > era * 2.5) {
                avisar(m, "explosao" + esp.id, 90, "populacao", `A população de ${esp.plural.toLowerCase()} explodiu em 3 meses (de ${fmt(era)} para ${fmt(agora)}).`);
            }
        }
    }
    m.mes = contagemVazia(NE);
}

export function fmt(n: number) {
    if (!isFinite(n)) return "-";
    const a = Math.abs(n);
    if (a >= 1e6) return (n / 1e6).toFixed(1).replace(".", ",") + " mi";
    if (a >= 10000) return Math.round(n / 1000) + " mil";
    if (a >= 10 || Math.abs(n - Math.round(n)) < 0.05) return String(Math.round(n));
    return n.toFixed(1).replace(".", ",");
}

/** Confere a consistência: valores inválidos param a simulação em vez de se espalharem pelo mundo. */
function conferir(m: Mundo) {
    for (let c = 0; c < m.CW * m.CH; c++) {
        if (!isFinite(m.vegChunk[c]) || !isFinite(m.tempChunk[c]) || !isFinite(m.umidChunk[c])) {
            throw new Error(`valores inválidos no chunk ${c} (vegetação, temperatura ou umidade)`);
        }
    }
    let ruins = 0;
    for (const a of m.agentes) {
        if (![a.x, a.y, a.energia, a.saude, a.sede, a.idade].every(isFinite) || a.x < 0 || a.y < 0 || a.x >= m.W || a.y >= m.H) {
            a.saude = -2;
            m.t.porId.delete(a.id);
            ruins++;
        }
    }
    if (ruins) {
        m.agentes = m.agentes.filter((a) => a.saude > 0);
        registrar(m, "erro", `${ruins} indivíduos com valores inválidos foram retirados.`);
    }
    for (const lista of m.pools) {
        for (let c = 0; c < lista.length; c++) {
            const p = lista[c];
            if (p && (!isFinite(p.n) || !isFinite(p.inf) || Object.values(p.g).some((v) => !isFinite(v)))) {
                lista[c] = null;
                registrar(m, "erro", "Uma população agregada com valores inválidos foi retirada.");
            }
        }
    }
}

// #endregion

// #region 8. Edição (comandos do usuário)

export type Comando =
    | { t: "terreno"; modo: "elevar" | "rebaixar" | "aplainar" | "agua" | "terra" | "rio"; x: number; y: number; raio: number; forca: number }
    | { t: "vegetacao"; modo: "plantar" | "remover"; x: number; y: number; raio: number; forca: number }
    | { t: "soltar"; esp: string; x: number; y: number; raio: number; qtd: number; modo: Modo }
    | { t: "remover"; x: number; y: number; raio: number; esp: string | null; vegetacao: boolean }
    | { t: "ambiente"; modo: "esquentar" | "esfriar" | "chover" | "secar" | "normalizar"; x: number; y: number; raio: number; forca: number }
    | { t: "regras"; regras: Partial<Regras> }
    | { t: "evento"; tipo: string; x: number; y: number; raio?: number; esp?: string }
    | { t: "pool"; esp: string; c: number; n: number }
    | { t: "individualizar"; esp: string; c: number; k: number }
    | { t: "agregar"; ids?: number[]; esp?: string; c?: number }
    | { t: "agente"; id: number; energia?: number; saude?: number; sede?: number; g?: Partial<Genes>; curar?: boolean }
    | { t: "remover-agente"; id: number }
    | { t: "especie"; esp: string; mudar: Partial<Especie> }
    | { t: "evoluir"; esp: string; modo: "ramo" | "mudar" | "despertar" }
    | { t: "nova-especie"; base: string; nome: string; cor: string }
    | { t: "renomear"; nome: string; descricao: string }
    | { t: "novo-povo"; x: number; y: number; nome?: string; pop?: number }
    | { t: "nova-cidade"; x: number; y: number; povo: number; pop?: number }
    | { t: "abandonar-cidade"; id: number }
    | {
        t: "cidade"; id: number; pop?: number; comida?: number; madeira?: number; pedra?: number; metal?: number; bens?: number; nome?: string;
        povo?: number; peste?: boolean; curar?: boolean;
    }
    | { t: "pessoa"; cidade: number; papel: string; nome?: string }
    | { t: "editar-pessoa"; id: number; papel?: string; nome?: string; tracos?: Partial<Tracos>; morrer?: boolean }
    | { t: "diplomacia"; a: number; b: number; acao: "guerra" | "paz" | "alianca" | "romper" }
    | { t: "povo"; id: number; nome?: string; governo?: Governo; tec?: string; cultura?: Partial<Cultura>; tesouro?: number; religiao?: number };

export interface Resultado {
    ok: boolean;
    msg?: string;
}

/**
 * Aplica um comando do usuário. Quem chama precisa fazer isso entre dois passos (o Servidor cuida disso).
 * Comandos que deram certo ficam em m.comandos com o número do passo, para a simulação ser reproduzível.
 */
export function aplicarComando(m: Mundo, c: Comando): Resultado {
    const rng = new Aleatorio(m.rng);
    let r: Resultado;
    try {
        if (!m.t.presasIdx.length) montarGrade(m);
        r = executar(m, c, rng);
    } catch (e) {
        return { ok: false, msg: "Não foi possível aplicar: " + (e instanceof Error ? e.message : String(e)) };
    }
    if (r.ok) {
        m.comandos.push({ p: m.passo, c });
        if (m.comandos.length > MAX_COMANDOS) m.comandos.splice(0, m.comandos.length - MAX_COMANDOS);
    }
    if (m.t.sujoAgua) recalcularAgua(m);
    return r;
}

function espIndice(m: Mundo, id: string | null | undefined) {
    return id ? m.especies.findIndex((s) => s.id === id) : -1;
}

function num(v: unknown, a: number, b: number, d: number) {
    return typeof v === "number" && isFinite(v) ? clamp(v, a, b) : d;
}

function executar(m: Mundo, c: Comando, rng: Aleatorio): Resultado {
    const ok = (msg?: string): Resultado => ({ ok: true, msg });
    const falha = (msg: string): Resultado => ({ ok: false, msg });
    switch (c.t) {
        case "terreno": return cmdTerreno(m, c);
        case "vegetacao": {
            const r = num(c.raio, 0.5, 80, 3), f = num(c.forca, 0, 1, 0.5);
            porRaio(m, c.x, c.y, r, (i, d) => {
                if (ehAgua(m.bioma[i])) return;
                const w = 1 - (d / (r + 0.5)) ** 2;
                if (c.modo === "plantar") m.veg[i] = Math.min(1, m.veg[i] + 0.35 * f * w);
                else m.veg[i] *= 1 - f * w;
            });
            for (const k of chunksNoRaio(m, c.x, c.y, r)) agregarChunk(m, k);
            avisar(m, "int-veg", 1, "intervencao", c.modo === "plantar" ? "Você plantou vegetação." : "Você removeu vegetação.", chunkDe(m, clamp(c.x | 0, 0, m.W - 1), clamp(c.y | 0, 0, m.H - 1)));
            return ok();
        }
        case "soltar": {
            const e = espIndice(m, c.esp);
            if (e < 0) return falha("Espécie desconhecida.");
            const esp = m.especies[e];
            const r = soltar(m, e, c.x, c.y, num(c.raio, 0, 80, 3), num(c.qtd, 0, 100000, 0), c.modo === "individual" ? "individual" : "agregado", rng);
            if (typeof r === "string") return falha(r);
            if (m.introduzidas[esp.id] === undefined) m.introduzidas[esp.id] = m.passo;
            if (m.extintas[esp.id] !== undefined) {
                delete m.extintas[esp.id];
                registrar(m, "especie", `${esp.plural} foram reintroduzidos.`, Math.round(c.x), Math.round(c.y));
            }
            registrar(m, "intervencao", `Você soltou ${r} ${(r === 1 ? esp.nome : esp.plural).toLowerCase()} (${c.modo === "individual" ? "um por um" : "população agregada"}).`, Math.round(c.x), Math.round(c.y));
            return ok(`${r} ${(r === 1 ? esp.nome : esp.plural).toLowerCase()} soltos.`);
        }
        case "remover": {
            const e = espIndice(m, c.esp);
            if (c.esp && e < 0) return falha("Espécie desconhecida.");
            const r = num(c.raio, 0.5, 80, 3);
            const mortos = matarNoRaio(m, c.x, c.y, r, e, CAUSA.REMOCAO);
            if (c.vegetacao) porRaio(m, c.x, c.y, r, (i) => (m.veg[i] = 0));
            if (c.vegetacao) for (const k of chunksNoRaio(m, c.x, c.y, r)) agregarChunk(m, k);
            if (mortos >= 0.5) avisar(m, "int-rem", 1, "intervencao", `Você removeu organismos (${fmt(Math.round(mortos))} no último uso).`, chunkDe(m, clamp(c.x | 0, 0, m.W - 1), clamp(c.y | 0, 0, m.H - 1)));
            return ok(mortos >= 0.5 ? `${fmt(Math.round(mortos))} removidos.` : c.vegetacao ? "Vegetação removida." : "Não havia organismos aqui.");
        }
        case "ambiente": {
            const r = num(c.raio, 0.5, 120, 10), f = num(c.forca, 0, 1, 0.5);
            porRaio(m, c.x, c.y, r, (i, d) => {
                const w = (1 - (d / (r + 0.5)) ** 2) * f;
                if (c.modo === "esquentar") m.tempMod[i] = clamp(m.tempMod[i] + 2 * w, -25, 25);
                else if (c.modo === "esfriar") m.tempMod[i] = clamp(m.tempMod[i] - 2 * w, -25, 25);
                else if (c.modo === "chover") m.chuvaMod[i] = clamp(m.chuvaMod[i] * (1 + 0.3 * w), 0, 4);
                else if (c.modo === "secar") m.chuvaMod[i] = clamp(m.chuvaMod[i] * (1 - 0.3 * w), 0, 4);
                else {
                    m.tempMod[i] *= 1 - w;
                    m.chuvaMod[i] = lerp(m.chuvaMod[i], 1, w);
                }
            });
            for (const k of chunksNoRaio(m, c.x, c.y, r)) agregarChunk(m, k);
            const txt = { esquentar: "esquentou", esfriar: "esfriou", chover: "aumentou a chuva de", secar: "diminuiu a chuva de", normalizar: "devolveu o clima normal a" }[c.modo];
            avisar(m, "int-amb" + c.modo, 1, "intervencao", `Você ${txt} uma região.`, chunkDe(m, clamp(c.x | 0, 0, m.W - 1), clamp(c.y | 0, 0, m.H - 1)));
            return ok();
        }
        case "regras": {
            const mudou: string[] = [];
            const novo = { ...m.regras };
            for (const [k, v] of Object.entries(c.regras ?? {})) {
                if (!(k in REGRAS_PADRAO)) continue;
                const chave = k as keyof Regras;
                if (typeof REGRAS_PADRAO[chave] === "boolean") {
                    if (typeof v === "boolean" && novo[chave] !== v) {
                        (novo as Record<string, unknown>)[k] = v;
                        mudou.push(`${NOMES_REGRAS[k] ?? k}: ${v ? "sim" : "não"}`);
                    }
                } else if (typeof v === "number" && isFinite(v)) {
                    const [a, b] = LIMITES_REGRAS[k];
                    const val = clamp(k === "limiteIndividuos" ? Math.round(v) : v, a, b);
                    if (novo[chave] !== val) {
                        (novo as Record<string, unknown>)[k] = val;
                        mudou.push(`${NOMES_REGRAS[k] ?? k}: ${k === "tempGlobal" ? (val > 0 ? "+" : "") + val.toFixed(1).replace(".", ",") + " °C" : String(val).replace(".", ",")}`);
                    }
                }
            }
            if (!mudou.length) return ok();
            m.regras = novo;
            registrar(m, "intervencao", `Regras alteradas. ${mudou.join("; ")}.`);
            return ok();
        }
        case "evento": {
            const erro = iniciarEvento(m, c.tipo, c.x, c.y, c.raio, c.esp, rng, true);
            return erro ? falha(erro) : ok();
        }
        case "pool": {
            const e = espIndice(m, c.esp);
            if (e < 0 || !(c.c >= 0 && c.c < m.CW * m.CH)) return falha("População não encontrada.");
            if (!m.terraChunk[c.c]) return falha("Essa região é só água.");
            const alvo = num(c.n, 0, 1e7, 0);
            const p = poolDe(m, e, c.c)!;
            if (alvo > p.n) juntarNoPool(p, alvo - p.n, p.n > 0 ? p.g : GENES_BASE);
            else {
                contarMorte(m, e, CAUSA.REMOCAO, p.n - alvo);
                p.n = alvo;
            }
            if (p.n < 0.5) m.pools[e][c.c] = null;
            if (alvo > 0) {
                const id = m.especies[e].id;
                if (m.introduzidas[id] === undefined) m.introduzidas[id] = m.passo;
                delete m.extintas[id];
            }
            avisar(m, "int-pool", 1, "intervencao", `Você mudou a população de ${m.especies[e].plural.toLowerCase()} de uma região para ${fmt(alvo)}.`, c.c);
            return ok();
        }
        case "individualizar": {
            const e = espIndice(m, c.esp);
            if (e < 0) return falha("Espécie desconhecida.");
            const livres = Math.max(0, m.regras.limiteIndividuos - populacao(m, e).ind);
            const k = Math.min(num(c.k, 0, 5000, 0), livres);
            if (k <= 0) return falha(`O limite de ${m.regras.limiteIndividuos} indivíduos dessa espécie já foi atingido (veja as Regras).`);
            const n = individualizar(m, e, c.c, k, rng);
            if (!n) return falha("Não há população agregada suficiente aqui.");
            return ok(`${n} ${(n === 1 ? m.especies[e].nome : m.especies[e].plural).toLowerCase()} passaram a ser simulados um por um.`);
        }
        case "agregar": {
            let lista: Agente[];
            if (c.ids) lista = c.ids.map((id) => m.t.porId.get(id)).filter((a): a is Agente => !!a);
            else {
                const e = espIndice(m, c.esp);
                lista = m.agentes.filter((a) => (e < 0 || a.e === e) && (c.c === undefined || chunkDe(m, a.x | 0, a.y | 0) === c.c));
            }
            const n = agregar(m, lista);
            return n ? ok(`${n} indivíduos viraram parte das populações agregadas.`) : falha("Nenhum indivíduo para juntar.");
        }
        case "agente": {
            const a = m.t.porId.get(c.id);
            if (!a || a.saude <= 0) return falha("Esse indivíduo não existe mais.");
            if (c.energia !== undefined) a.energia = num(c.energia, 0, 1, a.energia);
            if (c.saude !== undefined) a.saude = num(c.saude, 0.01, 1, a.saude);
            if (c.sede !== undefined) a.sede = num(c.sede, 0, 1, a.sede);
            if (c.curar) { a.doenca = 0; a.saude = 1; a.imune = 120; }
            if (c.g) {
                for (const k of Object.keys(GENES_BASE) as (keyof Genes)[]) {
                    const v = c.g[k];
                    if (typeof v === "number" && isFinite(v)) a.g[k] = v;
                }
                limitarGenes(a.g);
            }
            avisar(m, "int-ag" + a.id, 1, "intervencao", `Você alterou um ${m.especies[a.e].nome.toLowerCase()} (nº ${a.id}).`);
            return ok();
        }
        case "remover-agente": {
            const a = m.t.porId.get(c.id);
            if (!a || a.saude <= 0) return falha("Esse indivíduo não existe mais.");
            sumir(m, a);
            contarMorte(m, a.e, CAUSA.REMOCAO, 1);
            m.agentes = m.agentes.filter((b) => b.saude > 0);
            return ok();
        }
        case "especie": {
            const e = espIndice(m, c.esp);
            if (e < 0) return falha("Espécie desconhecida.");
            const esp = m.especies[e];
            const mudou: string[] = [];
            const { partes, ...numeros } = c.mudar;
            const novo = normalizarEspecie({ ...esp, partes: [...esp.partes], ...numeros, id: esp.id }, m.especies, esp);
            if (Array.isArray(partes)) {
                for (const p of esp.partes) if (!partes.includes(p)) perderParte(novo, p);
                for (const p of partes) ganharParte(novo, p);
                Object.assign(novo, normalizarEspecie(novo, m.especies, esp));
            }
            for (const k of Object.keys(novo) as (keyof Especie)[]) {
                const a = JSON.stringify(esp[k]), b = JSON.stringify(novo[k]);
                if (a !== b) mudou.push(NOMES_ESPECIE[k] ?? k);
            }
            if (!mudou.length) return ok();
            m.especies[e] = novo;
            m.t.sujoEsp = m.t.mudouCatalogo = true;
            montarGrade(m);
            registrar(m, "especie", `Você mudou ${novo.nome.toLowerCase()}: ${mudou.join(", ")}.`);
            return ok();
        }
        case "evoluir": {
            const e = espIndice(m, c.esp);
            return e < 0 ? falha("Espécie desconhecida.") : cmdEvoluir(m, e, c.modo, rng);
        }
        case "nova-especie": {
            const base = m.especies.find((s) => s.id === c.base);
            if (!base) return falha("Escolha uma espécie de base.");
            const nome = String(c.nome || "").trim().slice(0, 40);
            if (!nome) return falha("Dê um nome para a espécie.");
            let id = nome.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "especie";
            const raiz = id;
            for (let k = 2; m.especies.some((s) => s.id === id); k++) id = `${raiz}-${k}`;
            const nova = normalizarEspecie({ ...base, id, nome, plural: nome.endsWith("s") ? nome : nome + "s", cor: c.cor }, m.especies, base);
            Object.assign(nova, { origem: "", surgiu: m.passo, geracao: 0, raiz: nome.slice(0, 4), sapiente: -1 });
            acrescentarEspecie(m, nova);
            montarGrade(m);
            registrar(m, "especie", `Você criou a espécie ${nome} (a partir de ${base.nome.toLowerCase()}).`);
            return ok(`Espécie ${nome} criada. Use a ferramenta Organismos para soltá-la.`);
        }
        case "novo-povo":
        case "nova-cidade":
        case "abandonar-cidade":
        case "cidade":
        case "pessoa":
        case "editar-pessoa":
        case "diplomacia":
        case "povo":
            return cmdCivil(m, c, rng);
        case "renomear": {
            const nome = String(c.nome || "").trim().slice(0, 80);
            if (!nome) return falha("O nome não pode ficar vazio.");
            m.nome = nome;
            m.descricao = String(c.descricao || "").slice(0, 500);
            return ok();
        }
    }
    return falha("Comando desconhecido.");
}

export const NOMES_REGRAS: Record<string, string> = {
    tempGlobal: "Temperatura global", chuvaGlobal: "Chuva global", crescimentoPlantas: "Crescimento das plantas",
    reproducao: "Reprodução", mortalidade: "Mortalidade natural", mutacao: "Mutação", migracao: "Migração",
    eventosAleatorios: "Acontecimentos naturais", frequenciaEventos: "Frequência dos acontecimentos",
    incendios: "Incêndios", doencas: "Doenças", limiteIndividuos: "Limite de indivíduos por espécie",
    ritmoHistoria: "Ritmo da história", agressividade: "Agressividade dos povos", revoltas: "Revoltas",
    evolucao: "Ritmo da evolução", limiteEspecies: "Limite de espécies vivas",
};

export const NOMES_ESPECIE: Record<string, string> = {
    nome: "nome", plural: "plural", cor: "cor", dieta: "dieta", presas: "presas", massa: "peso", vel: "velocidade",
    visao: "visão", metabolismo: "metabolismo", ganhoVeg: "aproveitamento das plantas", vidaMedia: "vida média",
    maturidade: "maturidade", intervaloRepro: "intervalo entre ninhadas", ninhada: "filhotes por ninhada",
    tempIdeal: "temperatura ideal", tolerancia: "tolerância ao clima", sede: "sede", densidadeMax: "lotação máxima",
    habitat: "habitat", noturno: "hábito noturno", modo: "modo de simulação", ataque: "ataque", defesa: "defesa", cerebro: "inteligência", partes: "partes do corpo",
};

/** Corrige uma espécie vinda do editor ou de um arquivo: números dentro dos limites e listas válidas. */
export function normalizarEspecie(s: Partial<Especie>, todas: Especie[], base?: Especie): Especie {
    const ref = base ?? ESPECIES_PADRAO.find((e) => e.id === s.id) ?? ESPECIES_PADRAO[0];
    const out = { ...ref, ...s } as Especie;
    out.id = String(s.id ?? ref.id);
    out.nome = String(out.nome || ref.nome).slice(0, 40);
    out.plural = String(out.plural || out.nome + "s").slice(0, 40);
    out.cor = /^#[0-9a-f]{6}$/i.test(String(out.cor)) ? String(out.cor) : ref.cor;
    out.dieta = out.dieta === "carnivoro" || out.dieta === "onivoro" ? out.dieta : "herbivoro";
    for (const [k, [a, b]] of Object.entries(LIMITES_ESPECIE)) {
        (out as unknown as Record<string, number>)[k] = num((out as unknown as Record<string, unknown>)[k], a, b, (ref as unknown as Record<string, number>)[k]);
    }
    out.presas = out.dieta === "herbivoro" ? [] : (Array.isArray(out.presas) ? out.presas : []).filter((id) => typeof id === "string" && id !== out.id && todas.some((e) => e.id === id));
    out.habitat = (Array.isArray(out.habitat) ? out.habitat : []).filter((b) => Number.isInteger(b) && b >= 0 && b < BIOMAS.length && !ehAgua(b));
    out.partes = [...new Set((Array.isArray(out.partes) ? out.partes : []).filter((p) => PARTES.some((q) => q.id === p)))];
    out.origem = typeof out.origem === "string" ? out.origem : "";
    out.raiz = String(out.raiz || out.nome).slice(0, 8);
    out.surgiu = num(out.surgiu, 0, 1e12, 0);
    out.geracao = Math.floor(num(out.geracao, 0, 1e6, 0));
    out.sapiente = num(out.sapiente, -1, 1e12, -1);
    out.noturno = !!out.noturno;
    out.modo = out.modo === "individual" ? "individual" : "agregado";
    if (out.dieta !== "carnivoro" && out.ganhoVeg <= 0) out.ganhoVeg = 1;
    return out;
}

function cmdTerreno(m: Mundo, c: Extract<Comando, { t: "terreno" }>): Resultado {
    const r = num(c.raio, 0.5, 60, 3), f = num(c.forca, 0, 1, 0.5);
    const mudou: number[] = [];
    const antes = c.modo === "aplainar" ? Float32Array.from(m.elev) : null;
    porRaio(m, c.x, c.y, c.modo === "rio" ? Math.min(r, 1.5) : r, (i, d) => {
        const w = 1 - (d / (r + 0.5)) ** 2;
        const b = m.bioma[i];
        switch (c.modo) {
            case "elevar":
                m.elev[i] = Math.min(1, m.elev[i] + 0.03 * f * w);
                break;
            case "rebaixar":
                m.elev[i] = Math.max(0, m.elev[i] - 0.03 * f * w);
                break;
            case "aplainar": {
                const x = i % m.W, y = (i / m.W) | 0;
                let s = 0, n = 0;
                for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
                    const nx = x + dx, ny = y + dy;
                    if (nx < 0 || ny < 0 || nx >= m.W || ny >= m.H) continue;
                    s += antes![ny * m.W + nx];
                    n++;
                }
                m.elev[i] += (s / n - m.elev[i]) * f * w * 0.6;
                break;
            }
            case "agua":
                if (!ehAgua(b) || b === B.RIO) {
                    m.bioma[i] = B.LAGO;
                    m.fluxo[i] = 1;
                    m.seco[i] = 0;
                    m.veg[i] = 0;
                    m.elev[i] = Math.max(m.elev[i], m.nivelMar);
                }
                break;
            case "terra":
                if (ehAgua(b)) {
                    m.bioma[i] = B.CAMPO;
                    m.elev[i] = Math.max(m.elev[i], m.nivelMar + 0.004);
                    m.fluxo[i] = 0;
                    m.seco[i] = 0;
                }
                break;
            case "rio":
                if (!ehAgua(b)) {
                    m.bioma[i] = B.RIO;
                    m.fluxo[i] = 0.6;
                    m.seco[i] = 0;
                    m.veg[i] = 0;
                }
                break;
        }
        mudou.push(i);
    });
    if (!mudou.length) return { ok: false, msg: "Fora do mapa." };
    for (const i of mudou) {
        const b = m.bioma[i];
        if (c.modo === "elevar" || c.modo === "rebaixar" || c.modo === "aplainar") {
            if (!ehAgua(b) && m.elev[i] < m.nivelMar) {
                m.bioma[i] = vizinhoOceano(m, i) ? B.OCEANO : B.LAGO;
                m.fluxo[i] = 1;
                m.veg[i] = 0;
            } else if (ehAgua(b) && (b !== B.OCEANO || m.elev[i] >= m.nivelMar) && c.modo === "elevar") {
                m.bioma[i] = B.CAMPO;
                m.elev[i] = Math.max(m.elev[i], m.nivelMar + 0.002);
                m.fluxo[i] = 0;
                m.seco[i] = 0;
            }
        }
        m.tempBase[i] = tempNormal(m, i);
    }
    m.t.sujoAgua = true;
    recalcularAgua(m);
    for (const i of mudou) if (!ehAgua(m.bioma[i])) m.bioma[i] = classificarTile(m, i);
    const chunks = chunksNoRaio(m, c.x, c.y, r + 1);
    for (const k of chunks) {
        m.t.sujoTerreno.add(k);
        agregarChunk(m, k);
    }
    // Quem ficou dentro d'água vai para a terra mais próxima ou se afoga.
    for (const a of m.agentes) {
        if (a.saude <= 0 || !bloqueia(m.bioma[(a.y | 0) * m.W + (a.x | 0)])) continue;
        let salvo = false;
        for (let raio = 1; raio <= 4 && !salvo; raio++) {
            for (let k = 0; k < 12 && !salvo; k++) {
                const ang = (k / 12) * Math.PI * 2;
                const nx = a.x + Math.cos(ang) * raio, ny = a.y + Math.sin(ang) * raio;
                if (nx < 0 || ny < 0 || nx >= m.W || ny >= m.H) continue;
                if (!bloqueia(m.bioma[(ny | 0) * m.W + (nx | 0)])) { a.x = nx; a.y = ny; salvo = true; }
            }
        }
        if (!salvo) morrer(m, a, CAUSA.AFOGAMENTO);
    }
    m.agentes = m.agentes.filter((a) => a.saude > 0);
    const txt = { elevar: "elevou o terreno", rebaixar: "rebaixou o terreno", aplainar: "aplainou o terreno", agua: "criou um lago", terra: "criou terra firme", rio: "abriu um rio" }[c.modo];
    avisar(m, "int-ter" + c.modo, 1, "intervencao", `Você ${txt}.`, chunkDe(m, clamp(c.x | 0, 0, m.W - 1), clamp(c.y | 0, 0, m.H - 1)));
    return { ok: true };
}

function vizinhoOceano(m: Mundo, i: number) {
    const x = i % m.W;
    return (x > 0 && m.bioma[i - 1] === B.OCEANO) || (x < m.W - 1 && m.bioma[i + 1] === B.OCEANO) ||
        (i >= m.W && m.bioma[i - m.W] === B.OCEANO) || (i + m.W < m.W * m.H && m.bioma[i + m.W] === B.OCEANO);
}

// #endregion

// #region 9. Salvamento (formato versionado, JSON, validação e migração)

/** O mundo como é salvo: tudo menos o Runtime. */
export type EstadoSalvo = Omit<Mundo, "t">;

const CAMPOS_TILE: [keyof Mundo, string][] = [
    ["elev", "Float32Array"], ["bioma", "Uint8Array"], ["tempBase", "Float32Array"], ["chuvaBase", "Float32Array"],
    ["tempClima", "Float32Array"], ["chuvaClima", "Float32Array"], ["tempAcum", "Float32Array"], ["chuvaAcum", "Float32Array"],
    ["tempMod", "Float32Array"], ["chuvaMod", "Float32Array"], ["umid", "Float32Array"], ["veg", "Float32Array"],
    ["neve", "Float32Array"], ["chuvaRec", "Float32Array"], ["fogo", "Uint8Array"], ["cinza", "Uint8Array"],
    ["seco", "Uint8Array"], ["fluxo", "Float32Array"], ["distAgua", "Uint16Array"], ["terr", "Int32Array"], ["uso", "Uint8Array"],
];
const CAMPOS_CHUNK: [keyof Mundo, string][] = [
    ["vegChunk", "Float32Array"], ["tempChunk", "Float32Array"], ["aguaChunk", "Float32Array"], ["chuva30", "Float32Array"],
    ["terraChunk", "Uint16Array"], ["umidChunk", "Float32Array"], ["domChunk", "Uint8Array"],
];
const TIPOS: Record<string, { new(b: ArrayBuffer): ArrayBufferView; BYTES_PER_ELEMENT: number }> = {
    Float32Array, Uint8Array, Uint16Array, Int32Array,
};

export function serializar(m: Mundo): EstadoSalvo {
    const { t, ...resto } = m;
    void t;
    return resto;
}

export class ErroArquivo extends Error { }

/** Exporta em JSON. Os vetores grandes viram base64 para o arquivo não ficar enorme. */
export function paraJSON(e: EstadoSalvo): string {
    return JSON.stringify({ formato: FORMATO, versao: VERSAO_FORMATO, exportado: Date.now(), mundo: e }, (_k, v) => {
        if (ArrayBuffer.isView(v)) {
            const b = new Uint8Array(v.buffer, v.byteOffset, v.byteLength);
            return { $vetor: v.constructor.name, b64: bytesParaBase64(b) };
        }
        return v;
    });
}

/** Lê um JSON exportado. Confere o formato, converte versões antigas e valida tudo antes de aceitar. */
export function deJSON(txt: string, avisos: string[] = []): EstadoSalvo {
    let obj: { formato?: string; versao?: number; mundo?: unknown };
    try {
        obj = JSON.parse(txt, (_k, v) => {
            if (v && typeof v === "object" && typeof v.$vetor === "string" && typeof v.b64 === "string") {
                const T = TIPOS[v.$vetor];
                if (!T) throw new ErroArquivo(`Tipo de vetor desconhecido: ${v.$vetor}.`);
                const bytes = base64ParaBytes(v.b64);
                if (bytes.length % T.BYTES_PER_ELEMENT) throw new ErroArquivo("Um vetor do arquivo está cortado.");
                return new T(bytes.buffer as ArrayBuffer);
            }
            return v;
        });
    } catch (e) {
        if (e instanceof ErroArquivo) throw e;
        throw new ErroArquivo("O arquivo não é um JSON válido.");
    }
    if (!obj || obj.formato !== FORMATO) throw new ErroArquivo("Este arquivo não é um mundo do Simulador de Mundos.");
    if (typeof obj.versao !== "number" || obj.versao < 1) throw new ErroArquivo("O arquivo não diz a versão do formato.");
    if (obj.versao > VERSAO_FORMATO) throw new ErroArquivo(`Este mundo foi salvo por uma versão mais nova do simulador (formato ${obj.versao}).`);
    const migrado = migrar(obj as { versao: number; mundo: Record<string, unknown> });
    return validar(migrado.mundo, avisos);
}

/**
 * Converte arquivos de versões antigas para a atual, um passo por vez. Quando o formato mudar:
 * aumente VERSAO_FORMATO e acrescente aqui, por exemplo:
 *   if (obj.versao === 1) { obj.mundo.campoNovo = valorPadrao; obj.versao = 2; }
 */
export function migrar(obj: { versao: number; mundo: Record<string, unknown> }) {
    if (!obj.mundo || typeof obj.mundo !== "object") throw new ErroArquivo("O arquivo não tem os dados do mundo.");
    obj.mundo.versao = obj.versao;
    // Versão 1 → 2: chegaram as civilizações. O mundo antigo começa sem nenhum povo (validar() cria os campos).
    if (obj.versao === 1) obj.versao = 2;
    // Versão 2 → 3: chegou a evolução. normalizarEspecie() e validar() completam os campos que faltam.
    if (obj.versao === 2) obj.versao = 3;
    obj.mundo.versao = VERSAO_FORMATO;
    return obj;
}

/** Confere um estado salvo (do arquivo ou do navegador) e corrige o que dá para corrigir. */
export function validar(bruto: unknown, avisos: string[] = []): EstadoSalvo {
    const e = bruto as Record<string, unknown>;
    if (!e || typeof e !== "object") throw new ErroArquivo("Dados do mundo ausentes.");
    const W = e.W, H = e.H;
    if (!Number.isInteger(W) || !Number.isInteger(H) || (W as number) < 8 || (H as number) < 8 || (W as number) > 2048 || (H as number) > 2048) {
        throw new ErroArquivo("Tamanho do mundo inválido.");
    }
    const N = (W as number) * (H as number);
    const CW = Math.ceil((W as number) / CHUNK), CH = Math.ceil((H as number) / CHUNK), NC = CW * CH;
    e.CW = CW;
    e.CH = CH;
    // Mundos da versão 1 não tinham civilizações (os estados guardados no navegador também passam por aqui)
    if (e.terr === undefined && e.uso === undefined && e.povos === undefined) {
        e.terr = new Int32Array(N);
        e.uso = new Uint8Array(N);
    }
    for (const [k, tipo] of CAMPOS_TILE) {
        const v = e[k] as ArrayBufferView & { length: number };
        if (!v || v.constructor.name !== tipo || v.length !== N) throw new ErroArquivo(`O campo "${k}" está faltando ou tem tamanho errado.`);
    }
    for (const [k, tipo] of CAMPOS_CHUNK) {
        const v = e[k] as ArrayBufferView & { length: number };
        if (!v || v.constructor.name !== tipo || v.length !== NC) throw new ErroArquivo(`O campo "${k}" está faltando ou tem tamanho errado.`);
    }
    for (const k of ["elev", "veg", "umid", "tempBase"] as const) {
        const v = e[k] as Float32Array;
        for (let i = 0; i < N; i += 97) if (!isFinite(v[i])) throw new ErroArquivo(`O campo "${k}" tem valores inválidos.`);
    }
    const b = e.bioma as Uint8Array;
    for (let i = 0; i < N; i++) if (b[i] >= BIOMAS.length) throw new ErroArquivo("Há biomas desconhecidos no mapa.");
    if (!Number.isInteger(e.passo) || (e.passo as number) < 0) throw new ErroArquivo("A data do mundo é inválida.");
    if (!Array.isArray(e.rng) || e.rng.length !== 4 || !e.rng.every((v) => Number.isFinite(v))) throw new ErroArquivo("O estado do gerador aleatório é inválido.");
    if (!Array.isArray(e.especies) || !e.especies.length) throw new ErroArquivo("A lista de espécies está vazia.");
    const especies: Especie[] = [];
    for (const s of e.especies as Partial<Especie>[]) {
        if (!s || typeof s.id !== "string") throw new ErroArquivo("Há uma espécie sem identificação.");
        especies.push(s as Especie);
    }
    e.especies = especies.map((s) => normalizarEspecie(s, especies));
    e.fosseis = (Array.isArray(e.fosseis) ? (e.fosseis as Fossil[]) : []).filter((f) => f && typeof f.id === "string" && Number.isFinite(f.extinta)).slice(-MAX_FOSSEIS).map((f) => {
        const s = normalizarEspecie({ ...f, presas: [], habitat: [] } as Partial<Especie>, especies);
        return {
            id: s.id, nome: s.nome, plural: s.plural, cor: s.cor, dieta: s.dieta, massa: s.massa, cerebro: s.cerebro, partes: s.partes, origem: s.origem,
            surgiu: s.surgiu, geracao: s.geracao, sapiente: s.sapiente, extinta: f.extinta, pico: num(f.pico, 0, 1e12, 0),
        };
    });
    const NE = especies.length;
    if (!Array.isArray(e.pools) || e.pools.length !== NE) throw new ErroArquivo("As populações agregadas não batem com as espécies.");
    e.pools = (e.pools as unknown[]).map((lista) => {
        if (!Array.isArray(lista) || lista.length !== NC) throw new ErroArquivo("As populações agregadas têm tamanho errado.");
        return lista.map((p) => {
            if (!p) return null;
            const q = p as Pool;
            if (!isFinite(q.n) || q.n <= 0 || !q.g) return null; // grupos com menos de 0,5 ainda podem crescer com quem chega
            return { n: q.n, g: limitarGenes({ ...GENES_BASE, ...q.g }), inf: num(q.inf, 0, 1, 0) };
        });
    });
    const agentes: Agente[] = [];
    let ruins = 0;
    for (const a of (Array.isArray(e.agentes) ? e.agentes : []) as Agente[]) {
        const ok = a && Number.isInteger(a.id) && Number.isInteger(a.e) && a.e >= 0 && a.e < NE &&
            [a.x, a.y, a.idade, a.energia, a.saude].every(Number.isFinite) && a.x >= 0 && a.y >= 0 && a.x < (W as number) && a.y < (H as number) && a.saude > 0;
        if (!ok) { ruins++; continue; }
        a.g = limitarGenes({ ...GENES_BASE, ...(a.g || {}) });
        for (const k of ["persegue", "cansa", "reserva", "doenca", "imune", "cria", "sede", "geracao", "filhos", "estado", "causa", "dir", "nasc"] as const) {
            if (!Number.isFinite(a[k])) a[k] = 0;
        }
        if (!Number.isFinite(a.alvo)) a.alvo = -1;
        agentes.push(a);
    }
    if (ruins) avisos.push(`${ruins} indivíduos com dados inválidos foram ignorados.`);
    e.agentes = agentes;
    const r = { ...REGRAS_PADRAO } as Record<string, unknown>;
    for (const [k, v] of Object.entries((e.regras as object) || {})) {
        if (!(k in REGRAS_PADRAO)) continue;
        if (typeof REGRAS_PADRAO[k as keyof Regras] === "boolean") r[k] = !!v;
        else r[k] = num(v, LIMITES_REGRAS[k][0], LIMITES_REGRAS[k][1], REGRAS_PADRAO[k as keyof Regras] as number);
    }
    e.regras = r;
    const cont = (c: unknown): Contagem => {
        const v = (c || {}) as Partial<Contagem>;
        const arr = (a: unknown) => Array.from({ length: NE }, (_, k) => num((a as number[])?.[k], 0, 1e12, 0));
        return {
            nasc: arr(v.nasc), mort: arr(v.mort),
            causas: Array.from({ length: NE }, (_, k) => Array.from({ length: CAUSAS.length }, (_, j) => num(v.causas?.[k]?.[j], 0, 1e12, 0))),
        };
    };
    e.hoje = cont(e.hoje);
    e.mes = cont(e.mes);
    e.total = cont(e.total);
    e.picos = Array.from({ length: NE }, (_, k) => num((e.picos as number[])?.[k], 0, 1e12, 0));
    for (const k of ["historico", "diario", "mensal", "eventos", "comandos"]) if (!Array.isArray(e[k])) e[k] = [];
    for (const k of ["extintas", "introduzidas", "avisos"]) if (!e[k] || typeof e[k] !== "object") e[k] = {};
    if (!e.clima || typeof e.clima !== "object") e.clima = { anomalia: 0, inverno: 0 };
    if (!e.incendio || typeof e.incendio !== "object") e.incendio = { ativo: false, area: 0, x: 0, y: 0, queimando: 0 };
    e.config = normalizarConfig((e.config as Partial<ConfigMundo>) || {});
    e.nome = String(e.nome || (e.config as ConfigMundo).nome).slice(0, 80);
    e.descricao = String(e.descricao || "").slice(0, 500);
    e.id = String(e.id || "mundo");
    for (const k of ["criado", "modificado", "proximoId", "proximoEvento", "seq"]) e[k] = num(e[k], 0, 1e15, 0);
    e.proximoId = Math.max(e.proximoId as number, ...agentes.map((a) => a.id + 1), 1);
    if (!isFinite(e.nivelMar as number)) throw new ErroArquivo("O nível do mar é inválido.");
    validarCivil(e, W as number, H as number, avisos);
    e.formato = FORMATO;
    e.versao = VERSAO_FORMATO;
    e.erro = null;
    return e as unknown as EstadoSalvo;
}

/** Confere povos, cidades, pessoas, exércitos, línguas, religiões e rotas; descarta o que estiver quebrado. */
function validarCivil(e: Record<string, unknown>, W: number, H: number, avisos: string[]) {
    const lista = <T>(k: string) => (Array.isArray(e[k]) ? (e[k] as T[]) : []);
    const obj = (v: unknown) => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, number>) : {});
    const nums = (v: unknown, a: number, b: number) => (Array.isArray(v) ? v.filter((x) => Number.isInteger(x)).map((x) => clamp(x, a, b)) : []);
    const cor = (v: unknown) => (Array.isArray(v) && v.length === 3 && v.every((x) => Number.isFinite(x)) ? v.map((x) => clamp(Math.round(x), 0, 255)) : [160, 160, 160]);
    const texto = (v: unknown, d: string, max = 60) => (typeof v === "string" && v ? v.slice(0, max) : d);
    const ids = new Set<number>();
    const idOk = (v: unknown) => Number.isInteger(v) && (v as number) > 0 && !ids.has(v as number) && (ids.add(v as number), true);
    let ruins = 0;
    const linguas: Lingua[] = [];
    for (const l of lista<Lingua>("linguas")) {
        if (!l || !idOk(l.id) || !Array.isArray(l.cons) || !l.cons.length || !Array.isArray(l.vog) || !l.vog.length || !Array.isArray(l.padroes) || !l.padroes.length) { ruins++; continue; }
        const strs = (v: unknown, d: string[]) => (Array.isArray(v) && v.length && v.every((x) => typeof x === "string") ? (v as string[]) : d);
        linguas.push({
            id: l.id, nome: texto(l.nome, "Língua"), raiz: texto(l.raiz, "ka"), cons: strs(l.cons, ["k"]), vog: strs(l.vog, ["a"]), padroes: strs(l.padroes, ["CV"]),
            fimCidade: strs(l.fimCidade, ["ra"]), fimPessoa: strs(l.fimPessoa, ["a"]),
            sufixo: Array.isArray(l.sufixo) && l.sufixo.length === 3 ? [String(l.sufixo[0]), String(l.sufixo[1]), String(l.sufixo[2])] : ["anos", "ana", "ano"],
            origem: Number.isInteger(l.origem) ? l.origem : -1, criada: num(l.criada, 0, 1e12, 0), cor: cor(l.cor), extinta: Number.isFinite(l.extinta) ? l.extinta : -1,
        });
    }
    const religioes: Religiao[] = [];
    for (const r of lista<Religiao>("religioes")) {
        if (!r || !idOk(r.id)) { ruins++; continue; }
        religioes.push({
            id: r.id, nome: texto(r.nome, "Religião"), culto: CULTOS[r.culto] ? r.culto : "natureza", pacifismo: num(r.pacifismo, 0, 1, 0.5),
            proselitismo: num(r.proselitismo, 0, 1, 0.5), fundador: Number.isInteger(r.fundador) ? r.fundador : -1, profeta: texto(r.profeta, "", 80),
            criada: num(r.criada, 0, 1e12, 0), origem: Number.isInteger(r.origem) ? r.origem : -1, cor: cor(r.cor), extinta: Number.isFinite(r.extinta) ? r.extinta : -1,
        });
    }
    const lng = new Set(linguas.map((l) => l.id)), rel = new Set(religioes.map((r) => r.id));
    const povos: Povo[] = [];
    for (const p of lista<Povo>("povos")) {
        if (!p || !idOk(p.id) || !lng.has(p.lingua)) { ruins++; continue; }
        const c = obj(p.cultura);
        povos.push({
            id: p.id, nome: texto(p.nome, "Povo"), adj: texto(p.adj, "povo"), cor: cor(p.cor), lingua: p.lingua, religiao: rel.has(p.religiao) ? p.religiao : -1,
            cultura: { guerra: num(c.guerra, 0, 1, 0.5), comercio: num(c.comercio, 0, 1, 0.5), fe: num(c.fe, 0, 1, 0.5), saber: num(c.saber, 0, 1, 0.5), tradicao: num(c.tradicao, 0, 1, 0.5) },
            governo: GOVERNOS[p.governo] ? p.governo : "tribo", tec: Array.isArray(p.tec) ? [...new Set(p.tec.filter((t) => TECNOLOGIAS.some((x) => x.id === t)))] : ["coleta"],
            pesquisa: num(p.pesquisa, 0, 1e9, 0), pesquisando: TECNOLOGIAS.some((t) => t.id === p.pesquisando) ? p.pesquisando : "", tesouro: num(p.tesouro, -1e9, 1e12, 0),
            estabilidade: num(p.estabilidade, 0, 1, 0.6), cansaco: num(p.cansaco, 0, 1, 0), lider: Number.isInteger(p.lider) ? p.lider : -1,
            capital: Number.isInteger(p.capital) ? p.capital : -1, relacoes: obj(p.relacoes), guerras: nums(p.guerras, 0, 1e12), aliados: nums(p.aliados, 0, 1e12),
            tregua: obj(p.tregua), fundado: num(p.fundado, 0, 1e12, 0), caiu: Number.isFinite(p.caiu) ? p.caiu : -1, causaQueda: texto(p.causaQueda, "", 200),
            origem: Number.isInteger(p.origem) ? p.origem : -1, picoPop: num(p.picoPop, 0, 1e12, 0), picoCidades: num(p.picoCidades, 0, 1e6, 0), dinastia: texto(p.dinastia, ""),
            eleicao: num(p.eleicao, 0, 1e12, 0), crise: num(p.crise, 0, 1e6, 0), conquistas: num(p.conquistas, 0, 1e6, 0), derrotas: num(p.derrotas, 0, 1e6, 0),
            marcos: Array.isArray(p.marcos) ? p.marcos.filter((x) => x && Number.isFinite(x.p) && typeof x.txt === "string").slice(-60).map((x) => ({ p: x.p, tipo: String(x.tipo || ""), txt: x.txt.slice(0, 300) })) : [],
            especie: typeof p.especie === "string" ? p.especie : "", especieNome: texto(p.especieNome, "Humanos"), forca: num(p.forca, 0.5, 2, 1),
        });
    }
    if (!povos.some((p) => p.tec.includes("coleta"))) for (const p of povos) if (!p.tec.length) p.tec.push("coleta");
    const pv = new Set(povos.map((p) => p.id));
    const cidades: Cidade[] = [];
    for (const c of lista<Cidade>("cidades")) {
        const ok = c && idOk(c.id) && pv.has(c.povo) && Number.isInteger(c.x) && Number.isInteger(c.y) && c.x >= 0 && c.y >= 0 && c.x < W && c.y < H && Number.isFinite(c.pop) && c.pop >= 0;
        if (!ok) { ruins++; continue; }
        const ed: Record<string, number> = {};
        for (const [k, v] of Object.entries(obj(c.edificios))) {
            const t = EDIFICIOS.find((x) => x.id === k);
            if (t && Number.isFinite(v)) ed[k] = clamp(Math.floor(v), 0, t.max);
        }
        const crencas: Record<string, number> = {};
        for (const [k, v] of Object.entries(obj(c.crencas))) if (rel.has(Number(k)) && Number.isFinite(v)) crencas[k] = clamp(v, 0, 1);
        cidades.push({
            id: c.id, nome: texto(c.nome, "Cidade", 30), povo: c.povo, x: c.x, y: c.y, fundada: num(c.fundada, 0, 1e12, 0), pop: c.pop,
            comida: num(c.comida, 0, 1e9, 0), madeira: num(c.madeira, 0, 1e9, 0), pedra: num(c.pedra, 0, 1e9, 0), metal: num(c.metal, 0, 1e9, 0), bens: num(c.bens, 0, 1e9, 0),
            edificios: ed, obra: EDIFICIOS.some((x) => x.id === c.obra) ? c.obra : "", progresso: num(c.progresso, 0, 1, 0), felicidade: num(c.felicidade, 0, 1, 0.5),
            doenca: num(c.doenca, 0, 1, 0), imune: num(c.imune, 0, 1, 0), crencas, religiao: rel.has(c.religiao) ? c.religiao : -1, lingua: lng.has(c.lingua) ? c.lingua : povos.find((p) => p.id === c.povo)!.lingua,
            cultura: num(c.cultura, 0, 1e12, 0), raio: num(c.raio, 1, 12, 2), soldados: num(c.soldados, 0, 1e9, 0), fome: num(c.fome, 0, 1, 0),
            origem: pv.has(c.origem) ? c.origem : c.povo, lealdade: num(c.lealdade, 0, 1, 1), prod: obj(c.prod), trab: obj(c.trab), precos: obj(c.precos), cercada: 0,
        });
    }
    const cd = new Set(cidades.map((c) => c.id));
    const pessoas: Pessoa[] = [];
    for (const x of lista<Pessoa>("pessoas")) {
        if (!x || !idOk(x.id) || !pv.has(x.povo)) { ruins++; continue; }
        const t = obj(x.tracos), n = obj(x.nec);
        pessoas.push({
            id: x.id, nome: texto(x.nome, "Alguém", 30), familia: texto(x.familia, "", 30), povo: x.povo, cidade: Number.isInteger(x.cidade) ? x.cidade : -1,
            nasc: Number.isFinite(x.nasc) ? x.nasc : 0, sexo: x.sexo === 1 ? 1 : 0, papel: PAPEIS[x.papel] ? x.papel : "comum",
            tracos: { ambicao: num(t.ambicao, 0, 1, 0.5), coragem: num(t.coragem, 0, 1, 0.5), bondade: num(t.bondade, 0, 1, 0.5), fe: num(t.fe, 0, 1, 0.5), curiosidade: num(t.curiosidade, 0, 1, 0.5), ganancia: num(t.ganancia, 0, 1, 0.5) },
            nec: { seguranca: num(n.seguranca, 0, 1, 0.5), riqueza: num(n.riqueza, 0, 1, 0.5), prestigio: num(n.prestigio, 0, 1, 0.3), proposito: num(n.proposito, 0, 1, 0.5) },
            prestigio: num(x.prestigio, 0, 1e6, 0), vivo: x.vivo !== false, morte: Number.isFinite(x.morte) ? x.morte : -1, causa: texto(x.causa, "", 80),
            feitos: Array.isArray(x.feitos) ? x.feitos.filter((f) => f && typeof f.txt === "string" && Number.isFinite(f.p)).slice(-10).map((f) => ({ p: f.p, txt: f.txt.slice(0, 200) })) : [],
            doUsuario: !!x.doUsuario,
        });
    }
    const exercitos: Exercito[] = [];
    for (const x of lista<Exercito>("exercitos")) {
        const ok = x && idOk(x.id) && pv.has(x.povo) && [x.x, x.y, x.soldados].every(Number.isFinite) && x.x >= 0 && x.y >= 0 && x.x < W && x.y < H && x.soldados >= 1;
        if (!ok) { ruins++; continue; }
        exercitos.push({
            id: x.id, povo: x.povo, x: x.x, y: x.y, soldados: x.soldados, moral: num(x.moral, 0, 1.2, 1), alvo: Number.isInteger(x.alvo) ? x.alvo : -1,
            origem: Number.isInteger(x.origem) ? x.origem : -1, general: Number.isInteger(x.general) ? x.general : -1, estado: x.estado === 1 || x.estado === 2 ? x.estado : 0, dias: num(x.dias, 0, 1e6, 0),
        });
    }
    for (const c of cidades) {
        const e = exercitos.find((x) => x.estado === 1 && x.alvo === c.id);
        if (e) c.cercada = e.id;
    }
    const rotas: Rota[] = [];
    for (const r of lista<Rota>("rotas")) {
        if (!r || !cd.has(r.a) || !cd.has(r.b) || r.a === r.b) continue;
        rotas.push({ a: r.a, b: r.b, volume: num(r.volume, 0, 1e9, 2), mar: !!r.mar, valor: num(r.valor, 0, 1e12, 0), mes: num(r.mes, 0, 1e12, 0) });
    }
    if (ruins) avisos.push(`${ruins} itens das civilizações com dados inválidos foram ignorados.`);
    e.linguas = linguas;
    e.religioes = religioes;
    e.povos = povos;
    e.cidades = cidades;
    e.pessoas = pessoas;
    e.exercitos = exercitos;
    e.rotas = rotas;
    const uso = e.uso as Uint8Array, terr = e.terr as Int32Array;
    for (let i = 0; i < uso.length; i++) {
        if (uso[i] > 3) uso[i] = 0;
        if (terr[i] && !cd.has(terr[i])) {
            terr[i] = 0;
            uso[i] = 0;
        }
    }
    e.proximoCivil = Math.max(num(e.proximoCivil, 1, 1e12, 1), ...[...ids].map((i) => i + 1), 1);
    for (const k of ["humHoje", "humMes"]) {
        const v = e[k] as number[];
        e[k] = Array.isArray(v) && v.length === 2 && v.every(Number.isFinite) ? v : [0, 0];
    }
}

/** Transforma um estado salvo em mundo pronto para simular. */
export function desserializar(e: EstadoSalvo, avisos: string[] = []): Mundo {
    const v = validar(e, avisos);
    const m = v as Mundo;
    m.t = novoRuntime(m);
    for (const a of m.agentes) m.t.porId.set(a.id, a);
    efeitosEventos(m);
    montarGrade(m);
    indexarCivil(m);
    return m;
}

/** Hash de todo o estado salvo. Dois mundos com o mesmo hash são iguais (usado nos testes). */
export function hashMundo(m: Mundo | EstadoSalvo): number {
    let h = 2166136261 >>> 0;
    for (const [k] of [...CAMPOS_TILE, ...CAMPOS_CHUNK]) {
        const v = (m as unknown as Record<string, ArrayBufferView>)[k];
        h = hashBytes(h, new Uint8Array(v.buffer, v.byteOffset, v.byteLength));
    }
    const resto = JSON.stringify([
        m.passo, m.rng, m.agentes, m.pools, m.especies, m.fosseis, m.regras, m.clima, m.eventos, m.diario.slice(-5), m.povos, m.cidades, m.pessoas, m.exercitos,
        m.linguas, m.religioes, m.rotas, m.humHoje, m.proximoCivil,
    ]);
    return hashBytes(h, new TextEncoder().encode(resto));
}

// #endregion

// #region 10. Servidor (o motor rodando num Web Worker, conversando por mensagens)

/** Na velocidade 1x passa 1 dia por segundo. */
export const PASSOS_POR_SEG_1X = PASSOS_DIA;
export const VELOCIDADES = [1, 2, 5, 10, 50, 100];

export type Alvo = { tipo: "tile"; x: number; y: number } | { tipo: "agente" | "cidade" | "povo" | "pessoa" | "exercito"; id: number };

export type MsgMotor =
    | { t: "previa"; config: Partial<ConfigMundo>; pedido: number }
    | { t: "gerar"; config: Partial<ConfigMundo>; id: string; agora: number }
    | { t: "carregar"; estado: EstadoSalvo }
    | { t: "tocar"; vel: number }
    | { t: "pausar" }
    | { t: "passo" }
    | { t: "avancar"; dias: number }
    | { t: "cmd"; cmd: Comando; pedido?: number }
    | { t: "selecionar"; alvo: Alvo | null }
    | { t: "salvar"; pedido: number }
    | { t: "novo-id"; id: string; nome: string; criado: number }
    | { t: "continuar" }
    | { t: "fechar" };

type Envio = (msg: unknown, transferir?: Transferable[]) => void;

/**
 * Hospeda um mundo e o faz andar no tempo. A simulação usa passos fixos e não depende da taxa de quadros:
 * a velocidade pedida vira "passos por segundo", e o laço roda em fatias de no máximo 12 ms para o Worker
 * continuar respondendo. Se o computador não aguentar, a velocidade real (informada à tela) fica menor,
 * mas o resultado da simulação é exatamente o mesmo.
 */
export class Servidor {
    m: Mundo | null = null;
    rodando = false;
    vel = 1;
    alvoPasso: number | null = null;
    fila: { cmd: Comando; pedido?: number }[] = [];
    sel: Alvo | null = null;
    selAgente: Agente | null = null;
    divida = 0;
    ultimoT = 0;
    timer: ReturnType<typeof setTimeout> | 0 = 0;
    ultimoQuadro = 0;
    ultimoCampos = 0;
    ultimoResumo = 0;
    ultimoCivil = 0;
    enviadoSeq = 0;
    enviadoDia = -1;
    enviadoMes = 0;
    marcas: [number, number][] = [];
    enviar: Envio;

    constructor(enviar: Envio) {
        this.enviar = enviar;
    }

    receber(msg: MsgMotor) {
        try {
            this.tratar(msg);
        } catch (e) {
            this.enviar({ t: "falha", msg: e instanceof Error ? e.message : String(e), pedido: (msg as { pedido?: number }).pedido });
        }
    }

    private tratar(msg: MsgMotor) {
        const m = this.m;
        switch (msg.t) {
            case "previa": {
                const p = criarMundo(msg.config, "previa", 0, true);
                const cont = new Array(BIOMAS.length).fill(0);
                for (let i = 0; i < p.W * p.H; i++) cont[p.bioma[i]]++;
                this.enviar({ t: "previa", pedido: msg.pedido, W: p.W, H: p.H, nivelMar: p.nivelMar, elev: p.elev, bioma: p.bioma, veg: p.veg, cont }, [p.elev.buffer, p.bioma.buffer, p.veg.buffer]);
                return;
            }
            case "gerar":
                this.pausar();
                this.m = criarMundo(msg.config, msg.id, msg.agora);
                this.iniciar([]);
                return;
            case "carregar": {
                this.pausar();
                const avisos: string[] = [];
                this.m = desserializar(msg.estado, avisos);
                this.iniciar(avisos);
                return;
            }
            case "fechar":
                this.pausar();
                this.m = null;
                return;
        }
        if (!m) return;
        switch (msg.t) {
            case "tocar":
                if (m.erro) return this.quadro(true);
                this.vel = clamp(msg.vel, 1, 1000);
                this.alvoPasso = null;
                this.comecar();
                return;
            case "pausar":
                this.pausar();
                this.quadro(true);
                return;
            case "passo":
                this.pausar();
                if (m.erro) return this.quadro(true);
                this.aplicarFila();
                this.executar();
                this.quadro(true);
                return;
            case "avancar":
                if (m.erro) return this.quadro(true);
                this.alvoPasso = m.passo + Math.max(1, Math.round(msg.dias * PASSOS_DIA));
                this.comecar();
                return;
            case "cmd":
                this.fila.push({ cmd: msg.cmd, pedido: msg.pedido });
                if (!this.rodando) {
                    this.aplicarFila();
                    this.quadro(true);
                }
                return;
            case "selecionar":
                this.sel = msg.alvo;
                this.selAgente = msg.alvo && msg.alvo.tipo === "agente" ? m.t.porId.get(msg.alvo.id) ?? null : null;
                this.quadro(false);
                return;
            case "salvar":
                this.enviar({ t: "estado", pedido: msg.pedido, estado: serializar(m) });
                return;
            case "novo-id":
                m.id = msg.id;
                m.nome = msg.nome;
                m.criado = msg.criado;
                return;
            case "continuar":
                m.erro = null;
                registrar(m, "erro", "Você mandou a simulação continuar depois do erro.");
                this.quadro(true);
                return;
        }
    }

    private iniciar(avisos: string[]) {
        const m = this.m!;
        this.sel = null;
        this.selAgente = null;
        this.fila = [];
        this.enviadoSeq = m.seq;
        this.enviadoDia = m.diario.length ? m.diario[m.diario.length - 1].p : -1;
        this.enviadoMes = m.mensal.length;
        m.t.mudouCatalogo = m.t.refazHistorico = false;
        m.t.sujoTerreno.clear();
        m.t.sujoTerr = m.povos.length > 0;
        this.enviar({
            t: "mundo", id: m.id, nome: m.nome, descricao: m.descricao, criado: m.criado, config: m.config, W: m.W, H: m.H,
            CW: m.CW, CH: m.CH, nivelMar: m.nivelMar, elev: Float32Array.from(m.elev), bioma: Uint8Array.from(m.bioma),
            especies: m.especies, fosseis: m.fosseis, regras: m.regras, historico: m.historico, diario: m.diario, mensal: m.mensal, passo: m.passo,
            avisos, erro: m.erro,
        });
        this.quadro(true);
    }

    private comecar() {
        this.rodando = true;
        this.ultimoT = performance.now();
        this.divida = 0;
        this.agendar(0);
    }

    private pausar() {
        this.rodando = false;
        this.alvoPasso = null;
        if (this.timer) clearTimeout(this.timer);
        this.timer = 0;
    }

    private agendar(ms: number) {
        if (this.timer) return;
        this.timer = setTimeout(() => {
            this.timer = 0;
            this.laco();
        }, ms);
    }

    private laco() {
        const m = this.m;
        if (!m || !this.rodando) return;
        const t0 = performance.now();
        const rapido = this.alvoPasso !== null;
        const taxa = this.vel * PASSOS_POR_SEG_1X;
        if (!rapido) {
            this.divida += ((t0 - this.ultimoT) / 1000) * taxa;
            this.divida = Math.min(this.divida, taxa * 0.25 + 1);
        }
        this.ultimoT = t0;
        while ((rapido || this.divida >= 1) && performance.now() - t0 < 12) {
            this.aplicarFila();
            if (!this.executar()) break;
            if (!rapido) this.divida -= 1;
            if (rapido && m.passo >= this.alvoPasso!) {
                this.rodando = false;
                this.alvoPasso = null;
                break;
            }
        }
        const agora = performance.now();
        if (agora - this.ultimoQuadro > 40 || !this.rodando) this.quadro(!this.rodando);
        if (this.rodando) {
            const espera = rapido || this.divida >= 1 ? 0 : Math.max(1, ((1 - this.divida) / taxa) * 1000);
            this.agendar(espera);
        }
    }

    private aplicarFila() {
        const m = this.m!;
        while (this.fila.length) {
            const { cmd, pedido } = this.fila.shift()!;
            const r = aplicarComando(m, cmd);
            if (pedido !== undefined || !r.ok || r.msg) this.enviar({ t: "resposta", pedido, ok: r.ok, msg: r.msg });
            if (this.sel?.tipo === "agente" && !this.selAgente) this.selAgente = m.t.porId.get(this.sel.id) ?? null;
        }
    }

    /** Executa um passo. Devolve false se algum sistema falhou (a simulação pausa). */
    private executar(): boolean {
        const m = this.m!;
        try {
            passo(m);
            this.marcas.push([performance.now(), m.passo]);
            if (this.marcas.length > 600) this.marcas.splice(0, this.marcas.length - 600);
            return true;
        } catch (e) {
            const sis = e instanceof ErroSistema ? e.sistema : "Simulação";
            const msg = e instanceof Error ? e.message : String(e);
            this.pausar();
            m.erro = { sistema: sis, msg, p: m.passo };
            registrar(m, "erro", `Erro no sistema "${sis}": ${msg}. A simulação foi pausada.`);
            this.enviar({ t: "erro", sistema: sis, msg });
            return false;
        }
    }

    private velocidadeReal() {
        const agora = performance.now();
        const ms = this.marcas.filter((k) => agora - k[0] < 1500);
        if (ms.length < 2 || !this.rodando) return 0;
        const dt = (ms[ms.length - 1][0] - ms[0][0]) / 1000;
        return dt > 0.2 ? (ms[ms.length - 1][1] - ms[0][1]) / dt / PASSOS_POR_SEG_1X : 0;
    }

    /** Monta e envia o quadro: indivíduos, populações, campos do mapa (às vezes), seleção, novidades. */
    quadro(forcarCampos: boolean) {
        const m = this.m;
        if (!m) return;
        const agora = performance.now();
        this.ultimoQuadro = agora;
        const N = m.agentes.length, NC = m.CW * m.CH, NE = m.especies.length;
        const ag = new Float32Array(N * 7);
        for (let k = 0; k < N; k++) {
            const a = m.agentes[k], o = k * 7;
            ag[o] = a.id; ag[o + 1] = a.x; ag[o + 2] = a.y; ag[o + 3] = a.e; ag[o + 4] = a.estado;
            ag[o + 5] = (a.doenca > 0 ? 1 : 0) | (a.sexo === 0 ? 2 : 0); ag[o + 6] = a.dir;
        }
        const pools = new Float32Array(NE * NC);
        for (let e = 0; e < NE; e++) for (let c = 0; c < NC; c++) pools[e * NC + c] = m.pools[e][c]?.n ?? 0;
        const transf: Transferable[] = [ag.buffer, pools.buffer];
        const q: Record<string, unknown> = {
            t: "quadro", passo: m.passo, rodando: this.rodando, vel: this.vel, avancando: this.alvoPasso !== null,
            alvoPasso: this.alvoPasso, velReal: this.velocidadeReal(), erro: m.erro, ag, pools, eventos: m.eventos,
            incendio: m.incendio, clima: m.clima, regras: m.regras, nome: m.nome, descricao: m.descricao,
        };
        if (forcarCampos || agora - this.ultimoCampos > 160) {
            this.ultimoCampos = agora;
            q.campos = this.campos(transf);
        }
        if (m.t.sujoTerreno.size) {
            const elev = Float32Array.from(m.elev), bioma = Uint8Array.from(m.bioma);
            q.terreno = { chunks: [...m.t.sujoTerreno], elev, bioma };
            transf.push(elev.buffer, bioma.buffer);
            m.t.sujoTerreno.clear();
        }
        if (this.sel) q.insp = this.inspecionar();
        if (forcarCampos || m.t.mudouCatalogo || agora - this.ultimoResumo > 500) {
            // Os índices das espécies do quadro têm que bater com a lista da tela: se ela mudou, vai junto
            this.ultimoResumo = agora;
            if (m.t.refazHistorico) {
                q.fosseis = m.fosseis;
                q.refazer = true;
                this.enviadoDia = -1;
                this.enviadoMes = 0;
            }
            m.t.mudouCatalogo = m.t.refazHistorico = false;
            q.especies = m.especies;
            q.resumo = this.resumoEspecies();
        }
        if (m.povos.length && (forcarCampos || agora - this.ultimoCivil > 400)) {
            this.ultimoCivil = agora;
            q.civ = resumoCivil(m);
            if (m.t.sujoTerr) {
                const terr = Int32Array.from(m.terr), uso = Uint8Array.from(m.uso);
                q.terr = { terr, uso };
                transf.push(terr.buffer, uso.buffer);
                m.t.sujoTerr = false;
            }
        }
        if (m.seq > this.enviadoSeq) {
            q.registros = m.historico.filter((r) => r.n > this.enviadoSeq);
            this.enviadoSeq = m.seq;
        }
        const novos = m.diario.filter((a) => a.p > this.enviadoDia);
        if (novos.length) {
            q.diario = novos;
            this.enviadoDia = novos[novos.length - 1].p;
        }
        if (m.mensal.length > this.enviadoMes) {
            q.mensal = m.mensal.slice(this.enviadoMes);
            this.enviadoMes = m.mensal.length;
        }
        this.enviar(q, transf);
    }

    private campos(transf: Transferable[]) {
        const m = this.m!;
        const N = m.W * m.H;
        const veg = new Uint8Array(N), umid = new Uint8Array(N), temp = new Int8Array(N), chuva = new Uint8Array(N);
        const neve = new Uint8Array(N), est = new Uint8Array(N);
        const diaAno = dataDe(m.passo).diaAno;
        const off = m.regras.tempGlobal + m.clima.anomalia - m.clima.inverno;
        for (let y = 0; y < m.H; y++) {
            const sz = estacaoLinha(m, y, diaAno);
            const cy = ((y / CHUNK) | 0) * m.CW;
            for (let x = 0; x < m.W; x++) {
                const i = y * m.W + x;
                veg[i] = (m.veg[i] * 255) | 0;
                umid[i] = (m.umid[i] * 255) | 0;
                temp[i] = clamp(Math.round(m.tempBase[i] + m.tempMod[i] + off + sz + m.t.evTemp[cy + ((x / CHUNK) | 0)]), -127, 127);
                chuva[i] = Math.min(255, (m.chuvaRec[i] * 255) | 0);
                neve[i] = (m.neve[i] * 255) | 0;
                est[i] = (m.fogo[i] > 0 ? 1 : 0) | (m.seco[i] ? 4 : 0) | (m.cinza[i] > 0 ? 8 : 0) | (m.distAgua[i] <= 1 ? 16 : 0);
            }
        }
        transf.push(veg.buffer, umid.buffer, temp.buffer, chuva.buffer, neve.buffer, est.buffer);
        return { veg, umid, temp, chuva, neve, est };
    }

    private resumoEspecies() {
        const m = this.m!;
        return m.especies.map((esp, e) => {
            let ind = 0, agr = 0;
            const g = { vel: 0, tam: 0, visao: 0, fert: 0, temp: 0 };
            for (const a of m.agentes) {
                if (a.e !== e || a.saude <= 0) continue;
                ind++;
                for (const k of Object.keys(g) as (keyof Genes)[]) g[k] += a.g[k];
            }
            for (const p of m.pools[e]) {
                if (!p) continue;
                agr += p.n;
                for (const k of Object.keys(g) as (keyof Genes)[]) g[k] += p.g[k] * p.n;
            }
            const povos = m.povos.filter((p) => p.caiu < 0 && p.especie === esp.id);
            const tot = ind + agr;
            if (tot > 0) for (const k of Object.keys(g) as (keyof Genes)[]) g[k] /= tot;
            return {
                povos: povos.length, pessoas: Math.round(povos.reduce((s, p) => s + populacaoPovo(m, p.id), 0)),
                ind, agr, g: tot > 0 ? g : null, extinta: m.extintas[esp.id] ?? null, introduzida: m.introduzidas[esp.id] ?? null,
                pico: m.picos[e] ?? 0, mes: m.mes.causas[e], nascMes: m.mes.nasc[e], mortMes: m.mes.mort[e],
                total: { nasc: m.total.nasc[e], mort: m.total.mort[e], causas: m.total.causas[e] },
            };
        });
    }

    private inspecionar() {
        const m = this.m!, s = this.sel!;
        if (s.tipo === "agente") {
            const a = this.selAgente;
            if (!a) return { tipo: "agente", id: s.id, vivo: false };
            if (a.saude <= 0) return { tipo: "agente", id: a.id, vivo: false, causa: a.causa, sumiu: a.saude <= -2, e: a.e };
            return { tipo: "agente", vivo: true, ...a, g: { ...a.g } };
        }
        if (s.tipo !== "tile") {
            const sumiu = { tipo: s.tipo, id: s.id, sumiu: true };
            if (s.tipo === "cidade") {
                const c = cidadeDe(m, s.id);
                return c ? detalheCidade(m, c) : sumiu;
            }
            if (s.tipo === "povo") {
                const p = povoDe(m, s.id);
                return p ? detalhePovo(m, p) : sumiu;
            }
            if (s.tipo === "pessoa") {
                const x = pessoaDe(m, s.id);
                return x ? detalhePessoa(m, x) : sumiu;
            }
            const ex = m.exercitos.find((e) => e.id === s.id);
            return ex ? detalheExercito(m, ex) : sumiu;
        }
        const x = clamp(Math.floor(s.x), 0, m.W - 1), y = clamp(Math.floor(s.y), 0, m.H - 1);
        const i = y * m.W + x, c = chunkDe(m, x, y), NC = m.CW * m.CH;
        const d = dataDe(m.passo);
        const pops = m.especies.map((_, e) => {
            const p = m.pools[e][c];
            return { e, ind: m.t.indChunk[e * NC + c] || 0, agr: p ? p.n : 0, g: p ? { ...p.g } : null, inf: p ? p.inf : 0 };
        });
        const dona = m.terr[i] ? cidadeDe(m, m.terr[i]) : undefined;
        const evs = m.eventos.filter((ev) => Math.hypot(ev.x - x, ev.y - y) <= ev.raio).map((ev) => ({ ...ev, restam: ev.fim - d.dia }));
        return {
            tipo: "tile", x, y, i, c, bioma: m.bioma[i], alt: (m.elev[i] - m.nivelMar) * 6000, temp: temperatura(m, i, d.diaAno),
            tempMedia: m.tempClima[i], chuvaAnual: m.chuvaClima[i] * 3000, chuvaRec: m.chuvaRec[i] * 8.33, umid: m.umid[i],
            veg: m.veg[i], K: BIOMAS[m.bioma[i]].K, neve: m.neve[i], fogo: m.fogo[i] > 0, cinza: m.cinza[i] > 0, seco: !!m.seco[i],
            fluxo: m.fluxo[i], distAgua: m.distAgua[i], tempMod: m.tempMod[i], chuvaMod: m.chuvaMod[i], terra: m.terraChunk[c],
            vegChunk: m.terraChunk[c] ? m.vegChunk[c] / m.terraChunk[c] : 0, aguaChunk: m.aguaChunk[c], chuva30: m.chuva30[c],
            dono: dona ? { cidade: dona.id, nome: dona.nome, povo: dona.povo, povoNome: povoDe(m, dona.povo)?.nome ?? "?", uso: NOMES_USO[m.uso[i]] } : null,
            dom: m.domChunk[c], pops, eventos: evs, estacao: estacao(d.diaAno, latitude(m, y)),
        };
    }
}

function iniciarWorker() {
    const escopo = globalThis as unknown as {
        postMessage(m: unknown, t?: Transferable[]): void;
        onmessage: ((e: MessageEvent) => void) | null;
    };
    const srv = new Servidor((msg, tr) => escopo.postMessage(msg, tr ?? []));
    escopo.onmessage = (e) => srv.receber(e.data as MsgMotor);
    escopo.postMessage({ t: "pronto" });
}

// #endregion

// #region 11. Interface (tudo daqui para baixo só roda na página)

type Filho = Node | string | number | null | undefined | false;

/** Cria um elemento. Textos entram sempre como texto (nunca como HTML), então nomes importados não viram código. */
function h<K extends keyof HTMLElementTagNameMap>(tag: K, attrs?: Record<string, unknown> | null, ...filhos: Filho[]): HTMLElementTagNameMap[K] {
    const el = document.createElement(tag);
    if (attrs) {
        for (const [k, v] of Object.entries(attrs)) {
            if (v === undefined || v === null || v === false) continue;
            if (k === "class") el.className = String(v);
            else if (k === "text") el.textContent = String(v);
            else if (k === "style" && typeof v === "object") Object.assign(el.style, v);
            else if (k.startsWith("on") && typeof v === "function") el.addEventListener(k.slice(2), v as EventListener);
            else if (k === "dataset" && typeof v === "object") Object.assign(el.dataset, v);
            else if (v === true) el.setAttribute(k, "");
            else if (k in el && k !== "list" && k !== "form") (el as unknown as Record<string, unknown>)[k] = v;
            else el.setAttribute(k, String(v));
        }
    }
    for (const f of filhos) {
        if (f === null || f === undefined || f === false) continue;
        el.append(typeof f === "number" ? String(f) : f);
    }
    return el;
}

function $<T extends HTMLElement = HTMLElement>(sel: string, raiz: ParentNode = document): T {
    const el = raiz.querySelector(sel);
    if (!el) throw new Error("Elemento não encontrado: " + sel);
    return el as T;
}

const nf = (n: number, casas = 0) => n.toLocaleString("pt-BR", { minimumFractionDigits: casas, maximumFractionDigits: casas });
const pct = (n: number) => nf(n * 100) + "%";
const dataHora = (t: number) => new Date(t).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });
const corHex = (c: number[]) => "#" + c.map((v) => Math.round(clamp(v, 0, 255)).toString(16).padStart(2, "0")).join("");
function hexCor(s: string): number[] {
    const v = parseInt(s.slice(1), 16);
    return [(v >> 16) & 255, (v >> 8) & 255, v & 255];
}
function novoId() {
    const c = globalThis.crypto as Crypto | undefined;
    return c && "randomUUID" in c ? c.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
}
function idade(dias: number) {
    const anos = Math.floor(dias / DIAS_ANO), meses = Math.floor((dias % DIAS_ANO) / DIAS_MES);
    if (anos > 0) return `${anos} ${anos === 1 ? "ano" : "anos"}` + (meses ? ` e ${meses} ${meses === 1 ? "mês" : "meses"}` : "");
    if (meses > 0) return `${meses} ${meses === 1 ? "mês" : "meses"}`;
    return `${Math.floor(dias)} ${Math.floor(dias) === 1 ? "dia" : "dias"}`;
}

// ---------- Avisos rápidos e diálogos ----------

function avisoRapido(txt: string, tipo: "ok" | "erro" | "info" = "info", ms = 3500) {
    const caixa = document.getElementById("sm-toasts");
    if (!caixa) return;
    const el = h("div", { class: "sm-toast sm-toast-" + tipo, role: tipo === "erro" ? "alert" : "status", text: txt });
    caixa.append(el);
    setTimeout(() => el.classList.add("sm-saindo"), ms);
    setTimeout(() => el.remove(), ms + 400);
}

interface CampoDialogo {
    nome: string;
    rotulo: string;
    valor?: string;
    tipo?: "texto" | "area";
    max?: number;
}

/** Abre um diálogo. Devolve os valores dos campos, ou null se a pessoa cancelou. */
function dialogo(titulo: string, texto: string, campos: CampoDialogo[], ok = "Confirmar", perigo = false): Promise<Record<string, string> | null> {
    return new Promise((resolver) => {
        const dlg = $<HTMLDialogElement>("#sm-dialogo");
        dlg.replaceChildren();
        const form = h("form", { method: "dialog", class: "sm-dlg" });
        form.append(h("h2", { text: titulo }));
        if (texto) form.append(h("p", { class: "sm-dlg-texto", text: texto }));
        const inputs: Record<string, HTMLInputElement | HTMLTextAreaElement> = {};
        for (const c of campos) {
            const inp = c.tipo === "area"
                ? h("textarea", { name: c.nome, rows: 3, maxLength: c.max ?? 500 })
                : h("input", { name: c.nome, type: "text", maxLength: c.max ?? 80, autocomplete: "off" });
            inp.value = c.valor ?? "";
            inputs[c.nome] = inp;
            form.append(h("label", { class: "sm-campo" }, h("span", { text: c.rotulo }), inp));
        }
        const cancelar = h("button", { type: "button", class: "sm-btn", text: "Cancelar" });
        const confirmar = h("button", { type: "submit", class: "sm-btn " + (perigo ? "sm-perigo" : "sm-principal"), text: ok });
        form.append(h("div", { class: "sm-dlg-botoes" }, cancelar, confirmar));
        dlg.append(form);
        let feito = false;
        const fim = (v: Record<string, string> | null) => {
            if (feito) return;
            feito = true;
            dlg.close();
            resolver(v);
        };
        cancelar.onclick = () => fim(null);
        form.onsubmit = (e) => {
            e.preventDefault();
            const out: Record<string, string> = {};
            for (const [k, el] of Object.entries(inputs)) out[k] = el.value;
            fim(out);
        };
        dlg.oncancel = () => fim(null);
        dlg.onclose = () => fim(null);
        dlg.showModal();
        const primeiro = Object.values(inputs)[0];
        if (primeiro) {
            primeiro.focus();
            if (primeiro instanceof HTMLInputElement) primeiro.select();
        } else confirmar.focus();
    });
}

// ---------- Conversa com o motor ----------

type MsgTela = Record<string, unknown> & { t: string; pedido?: number };

/**
 * Liga a página ao motor. O motor roda num Web Worker (este mesmo arquivo, carregado de novo como Worker),
 * então a simulação pesada não trava a tela. Se o navegador não conseguir abrir o Worker, o motor roda na
 * própria página: fica mais lento nas velocidades altas, mas funciona igual.
 */
class Motor {
    private w: Worker | null = null;
    private srv: Servidor | null = null;
    private pronto = false;
    private antesDePronto: MsgMotor[] = [];
    private seq = 0;
    private pedidos = new Map<number, (m: MsgTela) => void>();
    noWorker = true;

    constructor(private ao: (m: MsgTela) => void) {
        try {
            this.w = new Worker(import.meta.url, { type: "module" });
            this.w.onmessage = (e) => this.receber(e.data as MsgTela);
            this.w.onerror = (e) => {
                e.preventDefault();
                if (!this.pronto) this.naPagina();
                else this.ao({ t: "falha", msg: "O motor parou de responder: " + (e.message || "erro desconhecido") });
            };
        } catch {
            this.naPagina();
        }
    }

    private naPagina() {
        if (this.srv) return;
        this.w?.terminate();
        this.w = null;
        this.noWorker = false;
        this.srv = new Servidor((msg) => setTimeout(() => this.receber(msg as MsgTela), 0));
        this.pronto = true;
        for (const m of this.antesDePronto) this.srv.receber(m);
        this.antesDePronto = [];
    }

    enviar(msg: MsgMotor) {
        if (this.srv) {
            const copia = structuredClone(msg);
            setTimeout(() => this.srv!.receber(copia), 0);
            return;
        }
        if (!this.pronto) this.antesDePronto.push(msg);
        this.w!.postMessage(msg);
    }

    /** Envia e espera a resposta com o mesmo número de pedido. */
    pedir(msg: MsgMotor): Promise<MsgTela> {
        const pedido = ++this.seq;
        (msg as { pedido?: number }).pedido = pedido;
        return new Promise((res) => {
            this.pedidos.set(pedido, res);
            this.enviar(msg);
        });
    }

    private receber(msg: MsgTela) {
        if (msg.t === "pronto") {
            this.pronto = true;
            this.antesDePronto = [];
            return;
        }
        if (msg.pedido !== undefined && this.pedidos.has(msg.pedido)) {
            const f = this.pedidos.get(msg.pedido)!;
            this.pedidos.delete(msg.pedido);
            f(msg);
            return;
        }
        this.ao(msg);
    }
}

// ---------- Banco de mundos no navegador (IndexedDB) ----------

interface MetaMundo {
    id: string;
    nome: string;
    descricao: string;
    criado: number;
    modificado: number;
    passo: number;
    W: number;
    H: number;
    semente: string;
    inicio: string;
    miniatura: string;
    populacao: number;
    especies: number;
    versao: number;
    /** Pessoas e povos vivos (não existe nos mundos guardados antes das civilizações). */
    humanos?: number;
    povos?: number;
}

const BD_NOME = "simulador-de-mundos";
let bdPromessa: Promise<IDBDatabase> | null = null;

function abrirBD(): Promise<IDBDatabase> {
    if (bdPromessa) return bdPromessa;
    bdPromessa = new Promise((res, rej) => {
        if (!("indexedDB" in globalThis)) return rej(new Error("Este navegador não tem IndexedDB."));
        const r = indexedDB.open(BD_NOME, 1);
        r.onupgradeneeded = () => {
            const db = r.result;
            if (!db.objectStoreNames.contains("mundos")) db.createObjectStore("mundos", { keyPath: "id" });
            if (!db.objectStoreNames.contains("estados")) db.createObjectStore("estados");
        };
        r.onsuccess = () => res(r.result);
        r.onerror = () => rej(r.error ?? new Error("Não foi possível abrir o banco do navegador."));
        r.onblocked = () => rej(new Error("Feche as outras abas do simulador e tente de novo."));
    });
    bdPromessa.catch(() => (bdPromessa = null));
    return bdPromessa;
}

function req<T>(r: IDBRequest<T>): Promise<T> {
    return new Promise((res, rej) => {
        r.onsuccess = () => res(r.result);
        r.onerror = () => rej(r.error);
    });
}

function fimTransacao(tx: IDBTransaction): Promise<void> {
    return new Promise((res, rej) => {
        tx.oncomplete = () => res();
        tx.onerror = () => rej(tx.error);
        tx.onabort = () => rej(tx.error ?? new Error("A gravação foi cancelada (o navegador pode estar sem espaço)."));
    });
}

async function bdListar(): Promise<MetaMundo[]> {
    const db = await abrirBD();
    const lista = await req(db.transaction("mundos").objectStore("mundos").getAll() as IDBRequest<MetaMundo[]>);
    return lista.sort((a, b) => b.modificado - a.modificado);
}

async function bdEstado(id: string): Promise<EstadoSalvo | undefined> {
    const db = await abrirBD();
    return req(db.transaction("estados").objectStore("estados").get(id) as IDBRequest<EstadoSalvo | undefined>);
}

async function bdGravar(meta: MetaMundo, estado: EstadoSalvo | null) {
    const db = await abrirBD();
    const tx = db.transaction(["mundos", "estados"], "readwrite");
    tx.objectStore("mundos").put(meta);
    if (estado) tx.objectStore("estados").put(estado, meta.id);
    await fimTransacao(tx);
}

async function bdExcluir(id: string) {
    const db = await abrirBD();
    const tx = db.transaction(["mundos", "estados"], "readwrite");
    tx.objectStore("mundos").delete(id);
    tx.objectStore("estados").delete(id);
    await fimTransacao(tx);
}

/** Monta os dados que aparecem no cartão do mundo a partir do estado salvo. */
function metaDe(e: EstadoSalvo, miniatura: string): MetaMundo {
    const ult = e.diario.length ? e.diario[e.diario.length - 1] : null;
    let pop = 0;
    if (ult) for (const v of ult.pop) pop += v;
    else {
        pop = e.agentes.length;
        for (const lista of e.pools) for (const p of lista) if (p) pop += p.n;
    }
    return {
        id: e.id, nome: e.nome, descricao: e.descricao, criado: e.criado, modificado: Date.now(), passo: e.passo, W: e.W, H: e.H,
        semente: e.config.semente, inicio: e.config.inicio.tipo, miniatura, populacao: Math.round(pop), especies: e.especies.length,
        versao: e.versao, humanos: Math.round((e.cidades ?? []).reduce((s, c) => s + c.pop, 0)), povos: (e.povos ?? []).filter((p) => p.caiu < 0).length,
    };
}

/** Miniatura vista de cima, feita direto do estado salvo (usada em mundos importados e duplicados). */
function miniaturaDeEstado(e: EstadoSalvo): string {
    const lado = 160, esc = Math.max(e.W, e.H) / lado;
    const w = Math.max(1, Math.round(e.W / esc)), hh = Math.max(1, Math.round(e.H / esc));
    const cv = h("canvas", { width: w, height: hh });
    const ctx = cv.getContext("2d");
    if (!ctx) return "";
    const img = ctx.createImageData(w, hh);
    for (let y = 0; y < hh; y++) for (let x = 0; x < w; x++) {
        const i = Math.min(e.H - 1, Math.floor(y * esc)) * e.W + Math.min(e.W - 1, Math.floor(x * esc));
        const b = BIOMAS[e.bioma[i]] ?? BIOMAS[0];
        const f = b.K > 0 ? clamp(e.veg[i] / b.K, 0, 1) : 1;
        const o = (y * w + x) * 4;
        for (let k = 0; k < 3; k++) img.data[o + k] = b.solo[k] + (b.cor[k] - b.solo[k]) * f;
        img.data[o + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
    return cv.toDataURL("image/png");
}

// ---------- Estado da página ----------

interface InfoMundo {
    id: string;
    nome: string;
    descricao: string;
    criado: number;
    config: ConfigMundo;
    W: number;
    H: number;
    CW: number;
    CH: number;
    nivelMar: number;
    elev: Float32Array;
    bioma: Uint8Array;
}

interface Campos {
    veg: Uint8Array;
    umid: Uint8Array;
    temp: Int8Array;
    chuva: Uint8Array;
    neve: Uint8Array;
    est: Uint8Array;
}

interface ResumoEsp {
    /** Povos fundados pela espécie e quantas pessoas eles têm. */
    povos: number;
    pessoas: number;
    ind: number;
    agr: number;
    g: Genes | null;
    extinta: number | null;
    introduzida: number | null;
    pico: number;
    mes: number[];
    nascMes: number;
    mortMes: number;
    total: { nasc: number; mort: number; causas: number[] };
}

const ui = {
    motor: null as unknown as Motor,
    tela: "lista" as "lista" | "novo" | "sim",
    mundo: null as InfoMundo | null,
    passo: 0,
    rodando: false,
    vel: 1,
    avancando: false,
    velReal: 0,
    erro: null as { sistema: string; msg: string; p: number } | null,
    ag: new Float32Array(0) as Float32Array<ArrayBufferLike>,
    agAnt: new Map<number, [number, number]>(),
    tQuadro: 0,
    dtQuadro: 40,
    pools: new Float32Array(0) as Float32Array<ArrayBufferLike>,
    campos: null as Campos | null,
    especies: [] as Especie[],
    fosseis: [] as Fossil[],
    resumo: [] as ResumoEsp[],
    historico: [] as Registro[],
    diario: [] as Amostra[],
    mensal: [] as Amostra[],
    eventos: [] as EventoAtivo[],
    incendio: { ativo: false, area: 0, x: 0, y: 0, queimando: 0 },
    clima: { anomalia: 0, inverno: 0 },
    regras: { ...REGRAS_PADRAO } as Regras,
    insp: null as Record<string, unknown> | null,
    civ: null as ResumoCivil | null,
    terr: null as Int32Array | null,
    uso: null as Uint8Array | null,
    sel: null as Alvo | null,
    seguir: false,
    // salvamento
    sujo: false,
    salvando: false,
    passoSalvo: -1,
    ultimoSalvo: 0,
    salvoNoBanco: false,
    bdOk: true,
};

const mundosComparacao = new Set<string>();

// ---------- Tela 1: lista de mundos ----------

function mostrarTela(t: "lista" | "novo" | "sim") {
    ui.tela = t;
    $("#sm-lista").hidden = t !== "lista";
    $("#sm-novo-tela").hidden = t !== "novo";
    $("#sm-sim").hidden = t !== "sim";
    document.body.classList.toggle("sm-em-sim", t === "sim");
    if (t === "sim") requestAnimationFrame(() => mapa.redimensionar());
}

async function abrirLista() {
    mostrarTela("lista");
    const grade = $("#sm-mundos");
    const aviso = $("#sm-aviso-bd");
    let lista: MetaMundo[] = [];
    try {
        lista = await bdListar();
        aviso.hidden = true;
        ui.bdOk = true;
    } catch (e) {
        ui.bdOk = false;
        aviso.hidden = false;
        aviso.textContent = "O navegador não deixou guardar mundos aqui (" + (e instanceof Error ? e.message : String(e)) +
            "). Você ainda pode criar mundos e usar Exportar JSON para guardar um arquivo.";
    }
    grade.replaceChildren();
    const ids = new Set(lista.map((m) => m.id));
    for (const id of mundosComparacao) if (!ids.has(id)) mundosComparacao.delete(id);
    atualizarSelecaoComparacao();
    if (!lista.length) {
        grade.append(h("div", { class: "sm-vazio" },
            h("p", { class: "sm-vazio-titulo", text: "Nenhum mundo ainda" }),
            h("p", { text: "Crie o primeiro: escolha o tamanho, a semente e como a vida começa." }),
            h("button", { class: "sm-btn sm-principal", text: "Criar um mundo", onclick: () => abrirNovo() })));
        return;
    }
    for (const m of lista) grade.append(cartaoMundo(m));
}

function cartaoMundo(m: MetaMundo) {
    const abrir = () => abrirMundo(m.id);
    const mini = m.miniatura
        ? h("img", { src: m.miniatura, alt: "", class: "sm-mini" })
        : h("div", { class: "sm-mini sm-mini-vazia", text: "sem imagem" });
    return h("article", { class: "sm-cartao" },
        h("button", { class: "sm-cartao-img", title: "Abrir", onclick: abrir }, mini),
        h("div", { class: "sm-cartao-info" },
            h("h3", { text: m.nome }),
            h("label", { class: "sm-check sm-cartao-selecao" },
                h("input", {
                    type: "checkbox",
                    checked: mundosComparacao.has(m.id),
                    "aria-label": `Selecionar ${m.nome} para comparar`,
                    onchange: (e: Event) => {
                        const caixa = e.currentTarget as HTMLInputElement;
                        if (caixa.checked && mundosComparacao.size >= 2) {
                            caixa.checked = false;
                            return avisoRapido("Compare dois mundos por vez.");
                        }
                        if (caixa.checked) mundosComparacao.add(m.id);
                        else mundosComparacao.delete(m.id);
                        atualizarSelecaoComparacao();
                    },
                }), "Comparar este mundo"),
            m.descricao ? h("p", { class: "sm-cartao-desc", text: m.descricao }) : null,
            h("dl", { class: "sm-dados" },
                h("dt", { text: "Data no mundo" }), h("dd", { text: textoData(m.passo) }),
                h("dt", { text: "Tamanho" }), h("dd", { text: `${m.W} x ${m.H}` }),
                h("dt", { text: "Animais" }), h("dd", { text: nf(m.populacao) }),
                m.humanos ? h("dt", { text: "Pessoas" }) : null, m.humanos ? h("dd", { text: `${nf(m.humanos)} em ${nf(m.povos ?? 0)} ${m.povos === 1 ? "povo" : "povos"}` }) : null,
                h("dt", { text: "Criado" }), h("dd", { text: dataHora(m.criado) }),
                h("dt", { text: "Modificado" }), h("dd", { text: dataHora(m.modificado) })),
            h("div", { class: "sm-cartao-acoes" },
                h("button", { class: "sm-btn sm-principal", text: "Abrir", onclick: abrir }),
                h("button", { class: "sm-btn", text: "Renomear", onclick: () => renomearDaLista(m) }),
                h("button", { class: "sm-btn", text: "Duplicar", onclick: () => duplicarDaLista(m) }),
                h("button", { class: "sm-btn", text: "Exportar", onclick: () => exportarDaLista(m) }),
                h("button", { class: "sm-btn sm-perigo", text: "Excluir", onclick: () => excluirDaLista(m) }))));
}

function atualizarSelecaoComparacao() {
    const barra = $<HTMLDivElement>("#sm-comparacao-controles");
    const botao = $<HTMLButtonElement>("#sm-comparar");
    const selecionados = mundosComparacao.size;
    barra.hidden = selecionados === 0;
    $("#sm-comparacao-selecao").textContent = selecionados === 2
        ? "Dois mundos selecionados."
        : `${selecionados} de 2 mundos selecionados.`;
    botao.disabled = selecionados !== 2;
}

async function compararMundos() {
    if (mundosComparacao.size !== 2) return;
    try {
        const ids = [...mundosComparacao];
        const estados = await Promise.all(ids.map((id) => bdEstado(id)));
        if (estados.some((e) => !e)) throw new Error("Um dos estados salvos não foi encontrado.");
        mostrarComparacao(estados as EstadoSalvo[]);
    } catch (e) {
        avisoRapido("Não foi possível comparar: " + (e instanceof Error ? e.message : String(e)), "erro");
    }
}

function mostrarComparacao(estados: EstadoSalvo[]) {
    const dlg = $("#sm-comparacao") as HTMLDialogElement;
    const [a, b] = estados;
    const populacao = (e: EstadoSalvo) => e.mensal.length
        ? e.mensal[e.mensal.length - 1].pop.reduce((s, n) => s + n, 0)
        : e.agentes.length + e.pools.reduce((s, ps) => s + ps.reduce((t, p) => t + (p?.n ?? 0), 0), 0);
    const tempMedia = (e: EstadoSalvo) => e.tempBase.reduce((s, n) => s + n, 0) / Math.max(1, e.tempBase.length);
    const chuvaMedia = (e: EstadoSalvo) => e.chuvaBase.reduce((s, n) => s + n, 0) / Math.max(1, e.chuvaBase.length);
    const inicio = (e: EstadoSalvo) => CONDICOES[e.config.inicio.tipo]?.nome ?? e.config.inicio.tipo;
    const fmtPop = (e: EstadoSalvo) => nf(Math.round(populacao(e)));
    const linhas: [string, string, string][] = [
        ["Data atual", textoData(a.passo), textoData(b.passo)],
        ["Tempo decorrido", idade(a.passo / PASSOS_DIA), idade(b.passo / PASSOS_DIA)],
        ["Tamanho", `${a.W} x ${a.H}`, `${b.W} x ${b.H}`],
        ["Semente", a.config.semente, b.config.semente],
        ["Condição inicial", inicio(a), inicio(b)],
        ["Água", pct(a.config.agua), pct(b.config.agua)],
        ["Montanhas", pct(a.config.montanhas), pct(b.config.montanhas)],
        ["Temperatura média inicial", `${nf(a.config.temperatura, 1)} °C`, `${nf(b.config.temperatura, 1)} °C`],
        ["Chuva configurada", `${nf(a.config.umidade * 100)}%`, `${nf(b.config.umidade * 100)}%`],
        ["População animal atual", fmtPop(a), fmtPop(b)],
        ["Pessoas", nf(Math.round((a.cidades ?? []).reduce((s, c) => s + c.pop, 0))), nf(Math.round((b.cidades ?? []).reduce((s, c) => s + c.pop, 0)))],
        ["Espécies catalogadas", nf(a.especies.length), nf(b.especies.length)],
        ["Temperatura real média", `${nf(tempMedia(a), 1)} °C`, `${nf(tempMedia(b), 1)} °C`],
        ["Precipitação média", `${nf(chuvaMedia(a) * 3000)} mm/ano`, `${nf(chuvaMedia(b) * 3000)} mm/ano`],
    ];
    const tabela = h("table", { class: "sm-comparacao-tabela" },
        h("thead", null, h("tr", null, h("th", { scope: "col", text: "Indicador" }),
            h("th", { scope: "col", text: a.nome }), h("th", { scope: "col", text: b.nome }))),
        h("tbody", null, ...linhas.map(([rotulo, va, vb]) => h("tr", null,
            h("th", { scope: "row", text: rotulo }), h("td", { text: va }), h("td", { text: vb })))));
    const cv = h("canvas", { class: "sm-comparacao-grafico", "aria-label": "Gráfico comparativo da população animal ao longo do tempo" });
    const fechar = h("button", { class: "sm-btn", type: "button", text: "Fechar", onclick: () => dlg.close() });
    dlg.replaceChildren(
        h("div", { class: "sm-comparacao-cabecalho" }, h("h2", { id: "sm-comparacao-titulo", text: "Comparação de mundos" }), fechar),
        h("p", { class: "sm-opcoes-dica", text: "A série usa o histórico mensal salvo em cada mundo; cada linha começa no primeiro mês registrado." }),
        tabela,
        h("h3", { text: "População animal ao longo do tempo" }),
        h("div", { class: "sm-comparacao-legenda" },
            h("span", null, h("span", { class: "sm-bolinha", style: { background: "#60a5fa" } }), a.nome),
            h("span", null, h("span", { class: "sm-bolinha", style: { background: "#f59e0b" } }), b.nome)),
        cv,
        h("div", { class: "sm-comparacao-rodape" }, h("span", { class: "sm-opcoes-dica", text: "Compare mundos duplicados e altere uma variável para observar seu efeito." }),
            h("button", { class: "sm-btn", type: "button", text: "Fechar", onclick: () => dlg.close() })));
    dlg.showModal();
    requestAnimationFrame(() => desenharComparacao(cv, a, b));
}

function desenharComparacao(cv: HTMLCanvasElement, a: EstadoSalvo, b: EstadoSalvo) {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = Math.max(280, cv.clientWidth), hh = Math.max(180, cv.clientHeight);
    cv.width = Math.round(w * dpr);
    cv.height = Math.round(hh * dpr);
    const ctx = cv.getContext("2d");
    if (!ctx) return;
    ctx.scale(dpr, dpr);
    const margens = { esq: 58, dir: 12, topo: 12, base: 28 };
    const pw = w - margens.esq - margens.dir, ph = hh - margens.topo - margens.base;
    const serie = (e: EstadoSalvo) => e.mensal.map((amostra) => ({ x: amostra.p / (PASSOS_DIA * DIAS_ANO), y: amostra.pop.reduce((s, n) => s + n, 0) }));
    const series = [serie(a), serie(b)];
    const maxX = Math.max(1, ...series.flatMap((s) => s.map((v) => v.x)));
    const maxY = Math.max(1, ...series.flatMap((s) => s.map((v) => v.y)));
    ctx.font = "11px Inter, system-ui, sans-serif";
    ctx.fillStyle = "#94a3c2";
    ctx.strokeStyle = "rgba(148,163,194,0.2)";
    ctx.textAlign = "right";
    ctx.textBaseline = "middle";
    for (let i = 0; i <= 4; i++) {
        const y = margens.topo + ph * i / 4;
        ctx.beginPath(); ctx.moveTo(margens.esq, y); ctx.lineTo(w - margens.dir, y); ctx.stroke();
        ctx.fillText(nf(maxY * (1 - i / 4)), margens.esq - 7, y);
    }
    for (let i = 0; i <= 4; i++) {
        const x = margens.esq + pw * i / 4;
        ctx.textAlign = "center";
        ctx.textBaseline = "top";
        ctx.fillText(`${nf(maxX * i / 4, 1)} a`, x, hh - margens.base + 6);
    }
    ["#60a5fa", "#f59e0b"].forEach((cor, indice) => {
        ctx.strokeStyle = cor;
        ctx.lineWidth = 2;
        ctx.beginPath();
        series[indice].forEach((p, i) => {
            const x = margens.esq + p.x / maxX * pw, y = margens.topo + ph - p.y / maxY * ph;
            if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        });
        ctx.stroke();
    });
    if (series.every((s) => s.length < 2)) {
        ctx.fillStyle = "#e6edf9";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText("O histórico precisa de pelo menos dois meses para desenhar as linhas.", w / 2, hh / 2);
    }
}

async function renomearDaLista(m: MetaMundo) {
    const r = await dialogo("Renomear mundo", "", [
        { nome: "nome", rotulo: "Nome", valor: m.nome, max: 80 },
        { nome: "descricao", rotulo: "Descrição (opcional)", valor: m.descricao, tipo: "area", max: 500 },
    ], "Salvar");
    if (!r) return;
    const nome = r.nome.trim();
    if (!nome) return avisoRapido("O nome não pode ficar vazio.", "erro");
    try {
        const e = await bdEstado(m.id);
        if (e) {
            e.nome = nome;
            e.descricao = r.descricao.trim();
        }
        await bdGravar({ ...m, nome, descricao: r.descricao.trim(), modificado: Date.now() }, e ?? null);
        avisoRapido("Mundo renomeado.", "ok");
    } catch (err) {
        avisoRapido("Não foi possível renomear: " + (err instanceof Error ? err.message : String(err)), "erro");
    }
    abrirLista();
}

async function duplicarDaLista(m: MetaMundo) {
    try {
        const e = await bdEstado(m.id);
        if (!e) return avisoRapido("Os dados desse mundo não foram encontrados.", "erro");
        const copia = { ...e, id: novoId(), nome: (e.nome + " (cópia)").slice(0, 80), criado: Date.now() };
        await bdGravar({ ...metaDe(copia, m.miniatura), criado: copia.criado }, copia);
        avisoRapido("Mundo duplicado.", "ok");
    } catch (err) {
        avisoRapido("Não foi possível duplicar: " + (err instanceof Error ? err.message : String(err)), "erro");
    }
    abrirLista();
}

function nomeArquivo(nome: string) {
    const base = nome.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-zA-Z0-9]+/g, "-").replace(/^-|-$/g, "").toLowerCase();
    return (base || "mundo") + ".mundo.json";
}

async function baixarJSON(e: EstadoSalvo) {
    const G = await import("../../../../global/scripts/global.js");
    G.saveToJson(nomeArquivo(e.nome), "application/json", () => paraJSON(e));
}

async function exportarDaLista(m: MetaMundo) {
    try {
        const e = await bdEstado(m.id);
        if (!e) return avisoRapido("Os dados desse mundo não foram encontrados.", "erro");
        await baixarJSON(e);
    } catch (err) {
        avisoRapido("Não foi possível exportar: " + (err instanceof Error ? err.message : String(err)), "erro");
    }
}

async function excluirDaLista(m: MetaMundo) {
    const r = await dialogo("Excluir mundo", `"${m.nome}" vai ser apagado deste navegador. Isso não pode ser desfeito (a menos que você tenha exportado um arquivo).`, [], "Excluir", true);
    if (!r) return;
    try {
        await bdExcluir(m.id);
        avisoRapido("Mundo excluído.", "ok");
    } catch (err) {
        avisoRapido("Não foi possível excluir: " + (err instanceof Error ? err.message : String(err)), "erro");
    }
    abrirLista();
}

async function importar() {
    const G = await import("../../../../global/scripts/global.js");
    G.loadFromJson(".json,application/json", async (txt) => {
        const avisos: string[] = [];
        let e: EstadoSalvo;
        try {
            e = deJSON(txt, avisos);
        } catch (err) {
            return avisoRapido(err instanceof ErroArquivo ? err.message : "Esse arquivo não é um mundo válido: " + (err instanceof Error ? err.message : String(err)), "erro", 6000);
        }
        try {
            const existentes = ui.bdOk ? await bdListar() : [];
            if (existentes.some((x) => x.id === e.id)) e.id = novoId();
            if (!ui.bdOk) {
                avisoRapido("Abrindo sem guardar (o navegador não deixou usar o banco).", "info");
                return abrirEstado(e, avisos);
            }
            await bdGravar(metaDe(e, miniaturaDeEstado(e)), e);
            avisoRapido(`"${e.nome}" foi importado.` + (avisos.length ? " " + avisos.join(" ") : ""), avisos.length ? "info" : "ok", avisos.length ? 8000 : 3500);
            abrirLista();
        } catch (err) {
            avisoRapido("Não foi possível guardar o mundo importado: " + (err instanceof Error ? err.message : String(err)), "erro");
        }
    });
}

// ---------- Tela 2: criar mundo ----------

let previaPedido = 0;
let previaTimer: ReturnType<typeof setTimeout> | 0 = 0;

function abrirNovo() {
    mostrarTela("novo");
    const f = $<HTMLFormElement>("#sm-form");
    f.reset();
    ($<HTMLInputElement>("[name=semente]", f)).value = sementeAleatoria();
    montarEspeciesPersonalizadas();
    atualizarFormulario();
    pedirPrevia();
}

function sementeAleatoria() {
    const a = ["rio", "pedra", "vento", "musgo", "areia", "cobre", "neblina", "trovao", "lua", "serra", "brasa", "orvalho"];
    const b = ["azul", "antigo", "selvagem", "calmo", "dourado", "fundo", "verde", "frio", "largo", "alto"];
    return a[Math.floor(Math.random() * a.length)] + "-" + b[Math.floor(Math.random() * b.length)] + "-" + Math.floor(Math.random() * 1000);
}

function montarEspeciesPersonalizadas() {
    const corpo = $("#sm-especies-custom");
    corpo.replaceChildren();
    const padrao = DIVERSIDADE.media.map((s) => s.id);
    for (const esp of ESPECIES_PADRAO) {
        const q = DIVERSIDADE.alta.find((s) => s.id === esp.id)?.quantidade ?? 100;
        corpo.append(h("tr", { dataset: { esp: esp.id } },
            h("td", null, h("label", { class: "sm-check" },
                h("input", { type: "checkbox", name: "esp-" + esp.id, checked: padrao.includes(esp.id) }),
                h("span", { class: "sm-bolinha", style: { background: esp.cor } }), h("span", { text: esp.nome }))),
            h("td", null, h("input", { type: "number", name: "qtd-" + esp.id, min: 0, max: 100000, step: 1, value: String(q), class: "sm-num" })),
            h("td", null, h("select", { name: "modo-" + esp.id },
                h("option", { value: "agregado", text: "População agregada", selected: esp.modo === "agregado" }),
                h("option", { value: "individual", text: "Um por um", selected: esp.modo === "individual" })))));
    }
}

function lerFormulario(): ConfigMundo {
    const f = $<HTMLFormElement>("#sm-form");
    const v = (n: string) => ($<HTMLInputElement>(`[name="${n}"]`, f)).value;
    const tam = v("tamanho");
    let W = 192, H = 192;
    if (tam === "custom") {
        W = Math.round(Number(v("largura")) || 192);
        H = Math.round(Number(v("altura")) || 192);
    } else W = H = Number(tam);
    const tipo = (f.querySelector("[name=inicio]:checked") as HTMLInputElement | null)?.value as TipoInicio ?? "ecossistema";
    const div = v("diversidade");
    const area = (clamp(W, TAM_MIN, TAM_MAX) * clamp(H, TAM_MIN, TAM_MAX)) / (256 * 256);
    let especies: ConfigMundo["inicio"]["especies"] = [];
    if (tipo === "ecossistema") {
        especies = (DIVERSIDADE[div] ?? DIVERSIDADE.media).map((s) => ({
            id: s.id, quantidade: Math.max(2, Math.round(s.quantidade * area)), modo: ESPECIES_PADRAO.find((e) => e.id === s.id)!.modo,
        }));
    } else if (tipo === "primordial") {
        especies = [{ id: "primordio", quantidade: Math.max(40, Math.round(6000 * area)), modo: "agregado" }];
    } else if (tipo === "personalizado") {
        for (const esp of ESPECIES_PADRAO) {
            const marcado = ($<HTMLInputElement>(`[name="esp-${esp.id}"]`, f)).checked;
            if (!marcado) continue;
            especies.push({ id: esp.id, quantidade: Math.max(0, Math.round(Number(v("qtd-" + esp.id)) || 0)), modo: v("modo-" + esp.id) === "individual" ? "individual" : "agregado" });
        }
    }
    return normalizarConfig({
        nome: v("nome").trim() || "Novo mundo", descricao: v("descricao").trim(), semente: v("semente").trim() || "mundo",
        largura: W, altura: H, agua: Number(v("agua")) / 100, continentes: v("continentes") as ConfigMundo["continentes"],
        montanhas: Number(v("montanhas")) / 100, temperatura: Number(v("temperatura")), variacaoClima: Number(v("variacao")) / 100,
        umidade: Number(v("umidade")) / 100, vegetacao: Number(v("vegetacao")) / 100,
        povos: tipo === "sem-vida" ? 0 : Number(v("povos")),
        inicio: { tipo, diversidade: tipo === "ecossistema" ? div : undefined, especies },
    });
}

function atualizarFormulario() {
    const f = $<HTMLFormElement>("#sm-form");
    const v = (n: string) => ($<HTMLInputElement>(`[name="${n}"]`, f)).value;
    $("#sm-tam-custom").hidden = v("tamanho") !== "custom";
    const tipo = (f.querySelector("[name=inicio]:checked") as HTMLInputElement | null)?.value ?? "ecossistema";
    $("#sm-div-linha").hidden = tipo !== "ecossistema";
    $("#sm-custom").hidden = tipo !== "personalizado";
    $("#sm-veg-linha").hidden = tipo === "sem-vida";
    const saida = (n: string, txt: string) => {
        const o = f.querySelector(`output[for="${n}"]`);
        if (o) o.textContent = txt;
    };
    saida("agua", v("agua") + "%");
    saida("montanhas", v("montanhas") + "%");
    saida("temperatura", v("temperatura") + " °C");
    saida("variacao", v("variacao") + "%");
    saida("umidade", v("umidade") + "%");
    saida("vegetacao", v("vegetacao") + "%");
    saida("povos", Number(v("povos")) === 0 ? "nenhum" : v("povos"));
    $("#sm-povos-linha").hidden = tipo === "sem-vida";
    if (tipo === "ecossistema") {
        const cfg = lerFormulario();
        $("#sm-div-info").textContent = "Começa com: " + cfg.inicio.especies.map((s) => `${nf(s.quantidade)} ${ESPECIES_PADRAO.find((e) => e.id === s.id)!.plural.toLowerCase()}`).join(", ") + ".";
    }
}

function pedirPrevia() {
    if (previaTimer) clearTimeout(previaTimer);
    previaTimer = setTimeout(async () => {
        previaTimer = 0;
        const cfg = lerFormulario();
        const meu = ++previaPedido;
        $("#sm-previa-status").textContent = "Gerando a prévia…";
        const r = await ui.motor.pedir({ t: "previa", config: cfg, pedido: 0 });
        if (meu !== previaPedido || ui.tela !== "novo") return;
        if (r.t === "falha") {
            $("#sm-previa-status").textContent = "Não foi possível gerar a prévia: " + String(r.msg);
            return;
        }
        desenharPrevia(r as unknown as { W: number; H: number; nivelMar: number; elev: Float32Array; bioma: Uint8Array; veg: Float32Array; cont: number[] });
    }, 250);
}

function desenharPrevia(p: { W: number; H: number; nivelMar: number; elev: Float32Array; bioma: Uint8Array; veg: Float32Array; cont: number[] }) {
    const cv = $<HTMLCanvasElement>("#sm-previa");
    cv.width = p.W;
    cv.height = p.H;
    const ctx = cv.getContext("2d")!;
    const img = ctx.createImageData(p.W, p.H);
    const cfg = lerFormulario();
    const semVida = cfg.inicio.tipo === "sem-vida";
    for (let y = 0; y < p.H; y++) for (let x = 0; x < p.W; x++) {
        const i = y * p.W + x, b = BIOMAS[p.bioma[i]];
        const f = semVida ? 0 : b.K > 0 ? clamp(p.veg[i] / b.K, 0, 1) : 1;
        const xl = x > 0 ? p.elev[i - 1] : p.elev[i], yl = y > 0 ? p.elev[i - p.W] : p.elev[i];
        const sombra = b.agua ? 1 : clamp(1 + ((xl - p.elev[i]) + (yl - p.elev[i])) * 14, 0.75, 1.25);
        let fundo = 1;
        if (p.bioma[i] === B.OCEANO) fundo = clamp(0.55 + (p.elev[i] / Math.max(0.01, p.nivelMar)) * 0.5, 0.5, 1.05);
        const o = i * 4;
        for (let k = 0; k < 3; k++) img.data[o + k] = clamp((b.solo[k] + (b.cor[k] - b.solo[k]) * f) * sombra * fundo, 0, 255);
        img.data[o + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
    const total = p.W * p.H;
    const terra = total - p.cont[B.OCEANO] - p.cont[B.LAGO];
    const lista = $("#sm-previa-biomas");
    lista.replaceChildren();
    const ordem = BIOMAS.map((b, k) => ({ b, k, n: p.cont[k] })).filter((x) => x.n > 0).sort((a, b) => b.n - a.n);
    for (const { b, n } of ordem) {
        lista.append(h("li", null, h("span", { class: "sm-bolinha", style: { background: corHex(b.cv) } }), h("span", { text: b.nome }), h("span", { class: "sm-valor", text: pct(n / total) })));
    }
    $("#sm-previa-status").textContent = `${p.W} x ${p.H} tiles · ${pct(terra / total)} de terra firme · ${nf(Math.ceil(p.W / CHUNK) * Math.ceil(p.H / CHUNK))} regiões de ${CHUNK}x${CHUNK}`;
}

async function criarDoFormulario() {
    const cfg = lerFormulario();
    if (cfg.inicio.tipo === "personalizado" && !cfg.inicio.especies.some((s) => s.quantidade > 0)) {
        const r = await dialogo("Nenhuma espécie escolhida", "O mundo vai começar sem animais. Você pode soltá-los depois com a ferramenta Organismos.", [], "Criar assim mesmo");
        if (!r) return;
    }
    mostrarTela("sim");
    carregando("Criando o mundo…");
    limparSim();
    ui.salvoNoBanco = false;
    ui.motor.enviar({ t: "gerar", config: cfg, id: novoId(), agora: Date.now() });
}

// ---------- Abrir um mundo ----------

async function abrirMundo(id: string) {
    let e: EstadoSalvo | undefined;
    try {
        e = await bdEstado(id);
    } catch (err) {
        return avisoRapido("Não foi possível ler o mundo: " + (err instanceof Error ? err.message : String(err)), "erro");
    }
    if (!e) return avisoRapido("Os dados desse mundo não foram encontrados.", "erro");
    ui.salvoNoBanco = true;
    abrirEstado(e, []);
}

function abrirEstado(e: EstadoSalvo, avisos: string[]) {
    mostrarTela("sim");
    limparSim();
    carregando("Abrindo o mundo…");
    ui.motor.enviar({ t: "carregar", estado: e });
    if (avisos.length) avisoRapido(avisos.join(" "), "info", 8000);
}

function carregando(txt: string | null) {
    const el = $("#sm-carregando");
    el.hidden = !txt;
    el.textContent = txt ?? "";
}

function limparSim() {
    ui.mundo = null;
    ui.campos = null;
    ui.ag = new Float32Array(0);
    ui.agAnt.clear();
    ui.pools = new Float32Array(0);
    ui.historico = [];
    ui.diario = [];
    ui.mensal = [];
    ui.insp = null;
    ui.especies = [];
    ui.resumo = [];
    ui.civ = null;
    ui.terr = null;
    ui.uso = null;
    ui.sel = null;
    ui.seguir = false;
    ui.erro = null;
    ui.sujo = false;
    ui.passoSalvo = -1;
    $("#sm-erro").hidden = true;
}

// ---------- Mapa isométrico ----------

type Camada = "natural" | "biomas" | "altitude" | "temperatura" | "chuva" | "umidade" | "vegetacao" | "recursos" | "populacao" | "politico" | "religioes" | "linguas";

const CAMADAS: { id: Camada; nome: string }[] = [
    { id: "natural", nome: "Natural" }, { id: "biomas", nome: "Biomas" }, { id: "altitude", nome: "Altitude" },
    { id: "temperatura", nome: "Temperatura" }, { id: "chuva", nome: "Chuva recente" }, { id: "umidade", nome: "Umidade do solo" },
    { id: "vegetacao", nome: "Vegetação" }, { id: "recursos", nome: "Recursos (comida e água)" }, { id: "populacao", nome: "População de animais" },
    { id: "politico", nome: "Político (povos)" }, { id: "religioes", nome: "Religiões" }, { id: "linguas", nome: "Idiomas" },
];

type Parada = [number, number[]];

const RAMPAS: Record<string, Parada[]> = {
    temperatura: [[-30, [40, 60, 200]], [-10, [90, 160, 240]], [0, [220, 235, 250]], [15, [250, 228, 120]], [30, [240, 110, 40]], [45, [160, 20, 30]]],
    chuva: [[0, [232, 220, 190]], [0.3, [150, 200, 220]], [1, [30, 90, 200]]],
    umidade: [[0, [196, 156, 96]], [0.45, [124, 180, 92]], [1, [40, 110, 200]]],
    vegetacao: [[0, [150, 120, 84]], [0.3, [186, 200, 92]], [1, [18, 104, 40]]],
    altitude: [[0, [72, 140, 74]], [0.3, [196, 184, 112]], [0.65, [140, 110, 92]], [1, [246, 246, 246]]],
    populacao: [[0, [40, 30, 60]], [0.35, [150, 40, 120]], [0.7, [250, 120, 40]], [1, [255, 236, 120]]],
};

function rampa(p: Parada[], v: number): number[] {
    if (v <= p[0][0]) return p[0][1];
    for (let k = 1; k < p.length; k++) {
        if (v <= p[k][0]) {
            const t = (v - p[k - 1][0]) / (p[k][0] - p[k - 1][0]);
            return [0, 1, 2].map((j) => lerp(p[k - 1][1][j], p[k][1][j], t));
        }
    }
    return p[p.length - 1][1];
}

const cssRampa = (p: Parada[]) => {
    const a = p[0][0], b = p[p.length - 1][0];
    return `linear-gradient(90deg, ${p.map(([v, c]) => `${corHex(c)} ${((v - a) / (b - a)) * 100}%`).join(", ")})`;
};

function pack(r: number, g: number, b: number) {
    return ((255 << 24) | (clamp(b, 0, 255) << 16) | (clamp(g, 0, 255) << 8) | clamp(r, 0, 255)) >>> 0;
}

function hashInt(a: number, b: number, c: number) {
    let x = Math.imul(a ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(b + 0x632be5ab, 0xc2b2ae35) ^ Math.imul(c + 0x27d4eb2f, 0x165667b1);
    x ^= x >>> 15;
    x = Math.imul(x, 0x2c1b3c6d);
    x ^= x >>> 12;
    return x >>> 0;
}

/**
 * Desenha o mundo em perspectiva isométrica. O relevo é desenhado uma vez num bitmap (cada tile é um
 * losango com altura e paredes laterais), guardando também qual tile ocupa cada pixel, para o clique saber
 * onde caiu. A câmera só move e amplia esse bitmap; os animais são desenhados por cima a cada quadro,
 * só os que estão na tela.
 */
class Mapa {
    cv!: HTMLCanvasElement;
    ctx!: CanvasRenderingContext2D;
    terr!: HTMLCanvasElement;
    tctx!: CanvasRenderingContext2D;
    img: ImageData | null = null;
    px = new Uint32Array(0);
    ids = new Int32Array(0);
    alt = new Float32Array(0);
    sombra = new Float32Array(0);
    textura = new Uint8Array(64 * 64);
    tw = 8;
    th = 4;
    hMax = 24;
    ox = 0;
    oy = 0;
    bw = 1;
    bh = 1;
    esc = 1;
    tx = 0;
    ty = 0;
    dpr = 1;
    camada: Camada = "natural";
    camadaEsp = -1;
    precisa = true;
    sujoRaster = true;
    mouse = { x: 0, y: 0, dentro: false };
    tileMouse = -1;
    densMax = 0;
    densChunk = new Float32Array(0);
    verNomes = true;
    verRotas = true;
    /** Para cada cidade: [povo, cor do povo, cor da camada atual (null = nada)]. Refeito a cada desenho do relevo. */
    donos = new Map<number, { povo: number; cor: number[]; cam: number[] | null }>();

    iniciar(cv: HTMLCanvasElement) {
        this.cv = cv;
        this.ctx = cv.getContext("2d")!;
        this.terr = document.createElement("canvas");
        this.tctx = this.terr.getContext("2d")!;
        for (let i = 0; i < this.textura.length; i++) {
            const r = hashInt(i, 7, 11) % 100;
            this.textura[i] = r < 22 ? 0 : r < 80 ? 1 : 2;
        }
        new ResizeObserver(() => this.redimensionar()).observe(cv.parentElement!);
    }

    redimensionar() {
        if (!this.cv || !this.cv.parentElement) return;
        const r = this.cv.parentElement.getBoundingClientRect();
        this.dpr = Math.min(2, window.devicePixelRatio || 1);
        const w = Math.max(1, Math.round(r.width * this.dpr)), hh = Math.max(1, Math.round(r.height * this.dpr));
        if (this.cv.width !== w || this.cv.height !== hh) {
            const cx = this.cv.width ? (this.cv.width / 2 - this.tx) / this.esc : 0;
            const cy = this.cv.height ? (this.cv.height / 2 - this.ty) / this.esc : 0;
            const tinha = this.cv.width > 1;
            this.cv.width = w;
            this.cv.height = hh;
            if (tinha && ui.mundo) {
                this.tx = w / 2 - cx * this.esc;
                this.ty = hh / 2 - cy * this.esc;
            }
        }
        this.precisa = true;
    }

    configurar(m: InfoMundo) {
        const soma = m.W + m.H;
        this.tw = soma <= 320 ? 16 : soma <= 640 ? 8 : 4;
        this.th = this.tw / 2;
        this.hMax = this.th * 6;
        this.ox = (m.H * this.tw) / 2;
        this.oy = this.hMax + 2;
        this.bw = (soma * this.tw) / 2;
        this.bh = (soma * this.th) / 2 + this.oy + this.th + 2;
        this.terr.width = this.bw;
        this.terr.height = this.bh;
        this.img = this.tctx.createImageData(this.bw, this.bh);
        this.px = new Uint32Array(this.img.data.buffer);
        this.ids = new Int32Array(this.bw * this.bh);
        this.alt = new Float32Array(m.W * m.H);
        this.sombra = new Float32Array(m.W * m.H);
        this.densChunk = new Float32Array(m.CW * m.CH);
        this.calcularRelevo(m);
        this.redimensionar();
        this.enquadrar();
    }

    calcularRelevo(m: InfoMundo) {
        const { W, H, elev, bioma, nivelMar } = m;
        for (let i = 0; i < W * H; i++) {
            const b = bioma[i];
            if (b === B.OCEANO || b === B.LAGO) this.alt[i] = 0;
            else {
                const rel = clamp((elev[i] - nivelMar) / Math.max(0.05, 1 - nivelMar), 0, 1);
                this.alt[i] = Math.round(Math.pow(rel, 1.25) * this.hMax) + 1;
            }
        }
        for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
            const i = y * W + x;
            const e = Math.max(elev[i], nivelMar);
            const ex = x > 0 ? Math.max(elev[i - 1], nivelMar) : e, ey = y > 0 ? Math.max(elev[i - W], nivelMar) : e;
            this.sombra[i] = clamp(1 + (ex - e + (ey - e)) * 22, 0.7, 1.3);
        }
        this.sujoRaster = true;
    }

    enquadrar() {
        if (!this.cv) return;
        const w = this.cv.width, hh = this.cv.height;
        this.esc = Math.min(w / this.bw, hh / this.bh) * 0.94;
        this.tx = (w - this.bw * this.esc) / 2;
        this.ty = (hh - this.bh * this.esc) / 2;
        this.precisa = true;
    }

    limitesZoom() {
        const fit = Math.min(this.cv.width / this.bw, this.cv.height / this.bh);
        return [Math.min(fit * 0.5, 0.5), (72 / this.tw) * this.dpr];
    }

    zoom(f: number, sx: number, sy: number) {
        const [a, b] = this.limitesZoom();
        const novo = clamp(this.esc * f, a, b);
        const k = novo / this.esc;
        this.tx = sx - (sx - this.tx) * k;
        this.ty = sy - (sy - this.ty) * k;
        this.esc = novo;
        this.precisa = true;
    }

    /** Centro de um ponto do mundo (coordenadas em tiles, com fração) no bitmap. */
    iso(x: number, y: number): [number, number] {
        const m = ui.mundo!;
        const i = clamp(y | 0, 0, m.H - 1) * m.W + clamp(x | 0, 0, m.W - 1);
        return [((x - y) * this.tw) / 2 + this.ox, ((x + y) * this.th) / 2 + this.oy - this.alt[i]];
    }

    centrarEm(x: number, y: number) {
        const [bx, by] = this.iso(x, y);
        this.tx = this.cv.width / 2 - bx * this.esc;
        this.ty = this.cv.height / 2 - by * this.esc;
        this.precisa = true;
    }

    /** Qual tile está sob o ponto da tela (em pixels do canvas)? -1 se nenhum. */
    tileEm(sx: number, sy: number) {
        const bx = Math.floor((sx - this.tx) / this.esc), by = Math.floor((sy - this.ty) / this.esc);
        if (bx < 0 || by < 0 || bx >= this.bw || by >= this.bh) return -1;
        return this.ids[by * this.bw + bx] - 1;
    }

    /** Cor de um tile na camada atual. */
    corTile(i: number): number[] {
        const m = ui.mundo!, c = ui.campos;
        const b = m.bioma[i], bi = BIOMAS[b] ?? BIOMAS[0];
        const agua = b === B.OCEANO || b === B.LAGO || (b === B.RIO && !(c && c.est[i] & 4));
        const vegV = c ? c.veg[i] / 255 : bi.K * 0.6;
        const sombra = this.sombra[i];
        const s = (cor: number[], k = 1) => [cor[0] * k, cor[1] * k, cor[2] * k];
        const corAgua = () => {
            if (b === B.OCEANO) {
                const d = clamp((m.nivelMar - m.elev[i]) / Math.max(0.05, m.nivelMar), 0, 1);
                return [lerp(70, 16, Math.sqrt(d)), lerp(146, 50, Math.sqrt(d)), lerp(200, 112, Math.sqrt(d))];
            }
            return b === B.LAGO ? [58, 128, 196] : [74, 146, 214];
        };
        switch (this.camada) {
            case "biomas":
                return s(bi.cv, agua ? 1 : 0.85 + 0.15 * sombra);
            case "altitude":
                if (b === B.OCEANO || b === B.LAGO) return corAgua();
                return s(rampa(RAMPAS.altitude, clamp((m.elev[i] - m.nivelMar) / Math.max(0.05, 1 - m.nivelMar), 0, 1)), sombra);
            case "temperatura":
                return s(rampa(RAMPAS.temperatura, c ? c.temp[i] : 10), agua ? 0.92 : 0.9 + 0.1 * sombra);
            case "chuva":
                return s(rampa(RAMPAS.chuva, c ? c.chuva[i] / 255 : 0.3), agua ? 0.9 : 1);
            case "umidade":
                if (agua) return corAgua();
                return s(rampa(RAMPAS.umidade, c ? c.umid[i] / 255 : 0.4), 0.9 + 0.1 * sombra);
            case "vegetacao":
                if (agua) return s(corAgua(), 0.7);
                return s(rampa(RAMPAS.vegetacao, vegV), 0.9 + 0.1 * sombra);
            case "recursos": {
                if (agua) return [60, 140, 230];
                const comida = clamp((vegV - reservaVeg(b)) / 0.6, 0, 1);
                const perto = c && c.est[i] & 16 ? 1 : 0;
                const cor = [lerp(52, 70, comida), lerp(50, 196, comida), lerp(56, 84, comida)];
                if (perto) cor[2] = Math.min(255, cor[2] + 90);
                return s(cor, 0.85 + 0.15 * sombra);
            }
            case "populacao": {
                const base = this.corNatural(i, agua, vegV, corAgua);
                if (agua) return s(base, 0.45);
                const cc = ((((i / m.W) | 0) / CHUNK) | 0) * m.CW + (((i % m.W) / CHUNK) | 0);
                const d = this.densChunk[cc];
                if (d <= 0 || this.densMax <= 0) return s(base, 0.4 * sombra);
                const v = clamp(Math.log1p(d * 400) / Math.log1p(this.densMax * 400), 0, 1);
                const q = rampa(RAMPAS.populacao, v);
                return [lerp(base[0] * 0.4, q[0], 0.85), lerp(base[1] * 0.4, q[1], 0.85), lerp(base[2] * 0.4, q[2], 0.85)];
            }
            case "politico":
            case "religioes":
            case "linguas": {
                const base = s(this.corNatural(i, agua, vegV, corAgua), agua ? 0.55 : 0.42 * sombra);
                const d = ui.terr && ui.terr[i] ? this.donos.get(ui.terr[i]) : undefined;
                if (!d) return base;
                const cam = d.cam ?? [120, 128, 145];
                const f = this.fronteira(i, d.povo) ? 1 : agua ? 0.3 : 0.62;
                const k = f === 1 ? 1.15 : 0.9 + 0.1 * sombra;
                return [lerp(base[0], cam[0], f) * k, lerp(base[1], cam[1], f) * k, lerp(base[2], cam[2], f) * k];
            }
            default:
                return this.pintarCivil(i, agua, s(this.corNatural(i, agua, vegV, corAgua), agua ? 1 : sombra));
        }
    }

    /** O tile fica na divisa da terra de um povo? */
    fronteira(i: number, povo: number) {
        const m = ui.mundo!, terr = ui.terr!, W = m.W, x = i % W;
        const outro = (j: number) => {
            const t = terr[j];
            return !t || this.donos.get(t)?.povo !== povo;
        };
        return (x > 0 && outro(i - 1)) || (x < W - 1 && outro(i + 1)) || (i >= W && outro(i - W)) || (i + W < W * m.H && outro(i + W));
    }

    /** No mapa natural: plantações, minas, ruas e uma linha colorida na divisa de cada povo. */
    pintarCivil(i: number, agua: boolean, cor: number[]): number[] {
        const terr = ui.terr, uso = ui.uso;
        if (!terr || !uso || !terr[i]) return cor;
        const mistura = (b: number[], f: number) => [lerp(cor[0], b[0], f), lerp(cor[1], b[1], f), lerp(cor[2], b[2], f)];
        const queima = ui.campos && ui.campos.est[i] & 1;
        if (!agua && !queima) {
            const x = i % ui.mundo!.W, y = (i / ui.mundo!.W) | 0;
            if (uso[i] === USO.FAZENDA) cor = mistura((x + y) % 2 ? [206, 178, 84] : [168, 164, 74], 0.62);
            else if (uso[i] === USO.CIDADE) cor = mistura([150, 138, 126], 0.8);
            else if (uso[i] === USO.MINA) cor = mistura([88, 78, 76], 0.75);
        }
        const d = this.donos.get(terr[i]);
        return d && this.fronteira(i, d.povo) ? mistura(d.cor, agua ? 0.3 : 0.6) : cor;
    }

    calcularDonos() {
        this.donos.clear();
        const civ = ui.civ;
        if (!civ) return;
        const corPovo = new Map(civ.povos.map((p) => [p.id, p.cor]));
        const corRel = new Map(civ.religioes.map((r) => [r.id, r.cor]));
        const corLin = new Map(civ.linguas.map((l) => [l.id, l.cor]));
        for (const c of civ.cidades) {
            const cor = corPovo.get(c[4]) ?? [160, 160, 160];
            const cam = this.camada === "religioes" ? corRel.get(c[5]) ?? null : this.camada === "linguas" ? corLin.get(c[6]) ?? null : cor;
            this.donos.set(c[0], { povo: c[4], cor, cam });
        }
    }

    corNatural(i: number, agua: boolean, vegV: number, corAgua: () => number[]): number[] {
        const m = ui.mundo!, c = ui.campos;
        const b = m.bioma[i], bi = BIOMAS[b] ?? BIOMAS[0];
        if (agua) return corAgua();
        const f = bi.K > 0 ? clamp(vegV / bi.K, 0, 1) : 0;
        let cor = [0, 1, 2].map((k) => bi.solo[k] + (bi.cor[k] - bi.solo[k]) * f);
        if (c) {
            const neve = c.neve[i] / 255;
            if (neve > 0.02) cor = cor.map((v, k) => lerp(v, [236, 242, 250][k], clamp(neve * 1.3, 0, 0.92)));
            if (c.est[i] & 8) cor = cor.map((v, k) => lerp(v, [62, 58, 56][k], 0.6));
            if (c.est[i] & 1) {
                const t = (hashInt(i, ui.passo, 3) % 60) / 60;
                cor = [255, 90 + t * 90, 30];
            }
        }
        return cor;
    }

    /** Recalcula as cores e redesenha o bitmap do relevo. */
    rasterizar() {
        const m = ui.mundo;
        if (!m || !this.img) return;
        if (this.camada === "populacao") this.calcularDensidade();
        this.calcularDonos();
        const { W, H } = m;
        const { tw, th, px, ids, alt, bw, bh, textura } = this;
        px.fill(0);
        ids.fill(0);
        const meio = th / 2, razao = tw / th;
        const varTop = new Uint32Array(3);
        for (let soma = 0; soma <= W + H - 2; soma++) {
            const x0 = Math.max(0, soma - H + 1), x1 = Math.min(W - 1, soma);
            for (let x = x0; x <= x1; x++) {
                const y = soma - x, i = y * W + x;
                const cor = this.corTile(i);
                varTop[0] = pack(cor[0] * 0.94, cor[1] * 0.94, cor[2] * 0.94);
                varTop[1] = pack(cor[0], cor[1], cor[2]);
                varTop[2] = pack(cor[0] * 1.05, cor[1] * 1.05, cor[2] * 1.05);
                const hh = alt[i];
                const cx = ((x - y) * tw) / 2 + this.ox;
                const cy = Math.round(((x + y + 1) * th) / 2 + this.oy - hh);
                const topo = cy - meio, id = i + 1;
                for (let r = 0; r < th; r++) {
                    const yy = topo + r;
                    if (yy < 0 || yy >= bh) continue;
                    const k = r < meio ? r : th - 1 - r;
                    const hw = (k + 1) * razao;
                    const base = yy * bw, tb = (yy & 63) * 64;
                    for (let xx = cx - hw; xx < cx + hw; xx++) {
                        px[base + xx] = varTop[textura[tb + (xx & 63)]];
                        ids[base + xx] = id;
                    }
                }
                // Paredes: só o que os tiles da frente não vão cobrir. Nas bordas da frente, uma base de terra.
                const hl = y + 1 < H ? hh - alt[i + W] : hh + th;
                const hr = x + 1 < W ? hh - alt[i + 1] : hh + th;
                if (hl > 0) {
                    const corL = pack(cor[0] * 0.74, cor[1] * 0.74, cor[2] * 0.74);
                    const terra = pack(92, 72, 52);
                    for (let dx = -tw / 2; dx < 0; dx++) {
                        const fundo = topo + th - Math.ceil(-dx / 2);
                        for (let k = 1; k <= hl; k++) {
                            const yy = fundo + k;
                            if (yy < 0 || yy >= bh) continue;
                            const o = yy * bw + cx + dx;
                            px[o] = k > hh ? terra : corL;
                            ids[o] = id;
                        }
                    }
                }
                if (hr > 0) {
                    const corR = pack(cor[0] * 0.58, cor[1] * 0.58, cor[2] * 0.58);
                    const terra = pack(70, 54, 40);
                    for (let dx = 0; dx < tw / 2; dx++) {
                        const fundo = topo + th - Math.ceil((dx + 1) / 2);
                        for (let k = 1; k <= hr; k++) {
                            const yy = fundo + k;
                            if (yy < 0 || yy >= bh) continue;
                            const o = yy * bw + cx + dx;
                            px[o] = k > hh ? terra : corR;
                            ids[o] = id;
                        }
                    }
                }
            }
        }
        this.tctx.putImageData(this.img, 0, 0);
        this.sujoRaster = false;
        this.precisa = true;
    }

    calcularDensidade() {
        const m = ui.mundo!;
        const NC = m.CW * m.CH, NE = ui.especies.length;
        this.densChunk.fill(0);
        for (let e = 0; e < NE; e++) {
            if (this.camadaEsp >= 0 && e !== this.camadaEsp) continue;
            for (let c = 0; c < NC; c++) this.densChunk[c] += ui.pools[e * NC + c] || 0;
        }
        const ag = ui.ag;
        for (let o = 0; o < ag.length; o += 7) {
            if (this.camadaEsp >= 0 && ag[o + 3] !== this.camadaEsp) continue;
            const x = ag[o + 1] | 0, y = ag[o + 2] | 0;
            this.densChunk[((y / CHUNK) | 0) * m.CW + ((x / CHUNK) | 0)] += 1;
        }
        this.densMax = 0;
        for (let c = 0; c < NC; c++) {
            const cx = c % m.CW, cy = (c / m.CW) | 0;
            const w = Math.min(CHUNK, m.W - cx * CHUNK) * Math.min(CHUNK, m.H - cy * CHUNK);
            this.densChunk[c] /= w;
            if (this.densChunk[c] > this.densMax) this.densMax = this.densChunk[c];
        }
    }

    /** Posições (no bitmap) dos indivíduos neste quadro, já interpoladas entre o quadro anterior e o atual. */
    posicoes(): Float32Array {
        const ag = ui.ag, n = ag.length / 7;
        const out = new Float32Array(n * 2);
        const t = ui.rodando ? clamp((performance.now() - ui.tQuadro) / Math.max(16, ui.dtQuadro), 0, 1) : 1;
        for (let k = 0; k < n; k++) {
            const o = k * 7;
            let x = ag[o + 1], y = ag[o + 2];
            const ant = ui.agAnt.get(ag[o]);
            if (ant && t < 1 && Math.abs(ant[0] - x) + Math.abs(ant[1] - y) < 4) {
                x = lerp(ant[0], x, t);
                y = lerp(ant[1], y, t);
            }
            const [bx, by] = this.iso(x, y);
            out[k * 2] = bx;
            out[k * 2 + 1] = by;
        }
        return out;
    }

    desenhar() {
        const m = ui.mundo, ctx = this.ctx;
        if (!m || !this.cv) return;
        if (this.sujoRaster) this.rasterizar();
        if (ui.seguir && ui.sel?.tipo === "agente") {
            const k = this.indiceAgente(ui.sel.id);
            if (k >= 0) {
                const p = this.posicoes();
                this.tx = this.cv.width / 2 - p[k * 2] * this.esc;
                this.ty = this.cv.height / 2 - p[k * 2 + 1] * this.esc;
            }
        }
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.clearRect(0, 0, this.cv.width, this.cv.height);
        ctx.setTransform(this.esc, 0, 0, this.esc, this.tx, this.ty);
        ctx.imageSmoothingEnabled = this.esc < 1;
        ctx.drawImage(this.terr, 0, 0);
        // Área visível no bitmap (para desenhar só o que aparece).
        const vx0 = -this.tx / this.esc - 8, vy0 = -this.ty / this.esc - 8;
        const vx1 = vx0 + this.cv.width / this.esc + 16, vy1 = vy0 + this.cv.height / this.esc + 16;
        const px1 = 1 / this.esc;
        this.desenharEventos(ctx, px1);
        this.desenharPools(ctx, px1, vx0, vy0, vx1, vy1);
        if (this.verRotas) this.desenharRotas(ctx, px1);
        this.desenharAgentes(ctx, px1, vx0, vy0, vx1, vy1);
        this.desenharCidades(ctx, px1, vx0, vy0, vx1, vy1);
        this.desenharExercitos(ctx, px1, vx0, vy0, vx1, vy1);
        this.desenharSelecao(ctx, px1);
        this.desenharPincel(ctx, px1);
        this.precisa = false;
    }

    desenharPools(ctx: CanvasRenderingContext2D, px1: number, vx0: number, vy0: number, vx1: number, vy1: number) {
        const m = ui.mundo!;
        const NC = m.CW * m.CH, NE = ui.especies.length;
        if (!ui.pools.length) return;
        const lado = Math.max(1.6 * px1 * this.dpr, this.tw * 0.16);
        ctx.globalAlpha = 0.8;
        for (let e = 0; e < NE; e++) {
            ctx.fillStyle = ui.especies[e]?.cor ?? "#fff";
            for (let c = 0; c < NC; c++) {
                const n = ui.pools[e * NC + c];
                if (!(n >= 0.5)) continue;
                const cx = (c % m.CW) * CHUNK, cy = ((c / m.CW) | 0) * CHUNK;
                const [qx, qy] = this.iso(cx + CHUNK / 2, cy + CHUNK / 2);
                const raio = CHUNK * this.tw;
                if (qx + raio < vx0 || qx - raio > vx1 || qy + raio < vy0 || qy - raio > vy1) continue;
                const pontos = Math.min(36, Math.ceil(Math.sqrt(n) * 1.3));
                for (let j = 0; j < pontos; j++) {
                    const hsh = hashInt(c, e, j);
                    const x = cx + (hsh % CHUNK) + ((hsh >>> 20) % 100) / 100, y = cy + ((hsh >>> 8) % CHUNK) + ((hsh >>> 24) % 100) / 100;
                    if (x >= m.W || y >= m.H) continue;
                    const b = m.bioma[(y | 0) * m.W + (x | 0)];
                    if (b === B.OCEANO || b === B.LAGO) continue;
                    const [bx, by] = this.iso(x, y);
                    ctx.fillRect(bx - lado / 2, by - lado / 2, lado, lado);
                }
            }
        }
        ctx.globalAlpha = 1;
    }

    indiceAgente(id: number) {
        const ag = ui.ag;
        for (let o = 0; o < ag.length; o += 7) if (ag[o] === id) return o / 7;
        return -1;
    }

    raioAgente(e: number, px1: number) {
        const esp = ui.especies[e];
        const f = esp ? clamp(0.75 + Math.log10(Math.max(0.5, esp.massa)) / 4, 0.7, 1.6) : 1;
        return Math.max(2.4 * px1 * this.dpr, this.tw * 0.2) * f;
    }

    desenharAgentes(ctx: CanvasRenderingContext2D, px1: number, vx0: number, vy0: number, vx1: number, vy1: number) {
        const ag = ui.ag, n = ag.length / 7;
        if (!n) return;
        const p = this.posicoes();
        const perto = this.esc * this.tw > 26 * this.dpr;
        ctx.lineWidth = Math.max(px1, this.tw * 0.05);
        for (let k = 0; k < n; k++) {
            const bx = p[k * 2], by = p[k * 2 + 1];
            if (bx < vx0 || bx > vx1 || by < vy0 || by > vy1) continue;
            const o = k * 7, e = ag[o + 3];
            const r = this.raioAgente(e, px1);
            ctx.fillStyle = ui.especies[e]?.cor ?? "#fff";
            ctx.strokeStyle = "rgba(8,12,24,0.9)";
            ctx.beginPath();
            ctx.arc(bx, by - r * 0.6, r, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
            if (ag[o + 5] & 1) {
                ctx.strokeStyle = "#c084fc";
                ctx.beginPath();
                ctx.arc(bx, by - r * 0.6, r * 1.45, 0, Math.PI * 2);
                ctx.stroke();
            }
            if (perto) {
                const d = ag[o + 6];
                const dx = Math.cos(d) - Math.sin(d), dy = (Math.cos(d) + Math.sin(d)) / 2;
                const len = Math.hypot(dx, dy) || 1;
                ctx.strokeStyle = "rgba(8,12,24,0.9)";
                ctx.beginPath();
                ctx.moveTo(bx, by - r * 0.6);
                ctx.lineTo(bx + (dx / len) * r * 1.6, by - r * 0.6 + (dy / len) * r * 1.6);
                ctx.stroke();
            }
        }
    }

    /** Tamanho (no bitmap) do desenho de uma cidade, conforme a população. */
    tamCidade(pop: number, px1: number) {
        return Math.max((3 + Math.log10(Math.max(10, pop)) * 1.3) * px1 * this.dpr, this.tw * (0.35 + Math.log10(Math.max(10, pop)) * 0.16));
    }

    desenharRotas(ctx: CanvasRenderingContext2D, px1: number) {
        if (!ui.civ) return;
        ctx.lineWidth = 1.2 * px1 * this.dpr;
        ctx.setLineDash([3 * px1 * this.dpr, 3 * px1 * this.dpr]);
        for (const mar of [0, 1]) {
            ctx.strokeStyle = mar ? "rgba(186,230,253,0.55)" : "rgba(253,230,138,0.6)";
            ctx.beginPath();
            for (const r of ui.civ.rotas) {
                if (r[4] !== mar) continue;
                const [ax, ay] = this.iso(r[0] + 0.5, r[1] + 0.5), [bx, by] = this.iso(r[2] + 0.5, r[3] + 0.5);
                ctx.moveTo(ax, ay);
                ctx.quadraticCurveTo((ax + bx) / 2, (ay + by) / 2 - Math.hypot(bx - ax, by - ay) * 0.12, bx, by);
            }
            ctx.stroke();
        }
        ctx.setLineDash([]);
    }

    /** Um bloquinho isométrico com telhado na cor do povo. */
    casa(ctx: CanvasRenderingContext2D, x: number, y: number, l: number, alt: number, cor: number[]) {
        const q = l / 2;
        ctx.fillStyle = "#e7dcc8";
        ctx.beginPath();
        ctx.moveTo(x - l, y - q); ctx.lineTo(x, y); ctx.lineTo(x, y - alt); ctx.lineTo(x - l, y - q - alt);
        ctx.fill();
        ctx.fillStyle = "#a99c88";
        ctx.beginPath();
        ctx.moveTo(x + l, y - q); ctx.lineTo(x, y); ctx.lineTo(x, y - alt); ctx.lineTo(x + l, y - q - alt);
        ctx.fill();
        ctx.fillStyle = corHex(cor);
        ctx.beginPath();
        ctx.moveTo(x, y - alt); ctx.lineTo(x + l, y - q - alt); ctx.lineTo(x, y - l - alt); ctx.lineTo(x - l, y - q - alt);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
    }

    desenharCidades(ctx: CanvasRenderingContext2D, px1: number, vx0: number, vy0: number, vx1: number, vy1: number) {
        const civ = ui.civ;
        if (!civ || !civ.cidades.length) return;
        const cores = new Map(civ.povos.map((p) => [p.id, p.cor]));
        const povoSel = ui.sel?.tipo === "povo" ? ui.sel.id : -1;
        const visiveis: { c: number[]; bx: number; by: number; t: number }[] = [];
        for (const c of civ.cidades) {
            const [bx, by] = this.iso(c[1] + 0.5, c[2] + 0.5);
            const t = this.tamCidade(c[3], px1);
            if (bx + t * 2 < vx0 || bx - t * 2 > vx1 || by + t * 2 < vy0 || by - t * 2 > vy1) continue;
            visiveis.push({ c, bx, by, t });
        }
        visiveis.sort((a, b) => a.by - b.by);
        for (const { c, bx, by, t } of visiveis) {
            const cor = cores.get(c[4]) ?? [160, 160, 160];
            const flags = c[7];
            ctx.lineWidth = 1 * px1 * this.dpr;
            ctx.strokeStyle = "rgba(8,12,24,0.9)";
            const n = c[3] < 300 ? 1 : c[3] < 1200 ? 3 : c[3] < 5000 ? 5 : 7;
            const l = n === 1 ? t * 0.7 : t * 0.52;
            const pos = [[0, 0], [-1.1, -0.35], [1.1, -0.35], [0, -0.9], [0, 0.55], [-1.6, 0.35], [1.6, 0.35]].slice(0, n).sort((a, b) => a[1] - b[1]);
            for (const [dx, dy] of pos) this.casa(ctx, bx + dx * l, by + l * 0.5 + dy * l, l * 0.72, l * (dx === 0 && dy === 0 && n > 1 ? 1.25 : 0.7), cor);
            const anel = (cr: string, r: number) => {
                ctx.strokeStyle = cr;
                ctx.lineWidth = 2 * px1 * this.dpr;
                ctx.beginPath();
                ctx.ellipse(bx, by, r, r * 0.6, 0, 0, Math.PI * 2);
                ctx.stroke();
            };
            if (flags & 2) anel("#ef4444", t * 1.5);
            if (flags & 4) anel("#c084fc", t * 1.75);
            if (flags & 8) anel("#f59e0b", t * 2);
            if (c[4] === povoSel) anel("#ffffff", t * 1.35);
        }
        if (!this.verNomes) return;
        // Os nomes são escritos em pixels da tela; as capitais e as cidades maiores têm preferência.
        const usados: number[][] = [];
        const d = this.dpr;
        ctx.save();
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.textAlign = "center";
        ctx.textBaseline = "top";
        ctx.lineJoin = "round";
        visiveis.sort((a, b) => (b.c[7] & 1) - (a.c[7] & 1) || b.c[3] - a.c[3]);
        const tilePx = this.tw * this.esc;
        for (const { c, bx, by, t } of visiveis) {
            const capital = c[7] & 1;
            if (!capital && tilePx < 5 * d && c[3] < 3000) continue;
            const txt = (capital ? "★ " : "") + (civ.nomes[c[0]] ?? "");
            ctx.font = `${capital ? 700 : 600} ${(capital ? 12 : 11) * d}px Inter, system-ui, sans-serif`;
            const w = ctx.measureText(txt).width, x = bx * this.esc + this.tx, y = (by + t * 0.75) * this.esc + this.ty + 2 * d;
            const cx = [x - w / 2 - 3 * d, y, x + w / 2 + 3 * d, y + 14 * d];
            if (usados.some((u) => cx[0] < u[2] && cx[2] > u[0] && cx[1] < u[3] && cx[3] > u[1])) continue;
            usados.push(cx);
            ctx.lineWidth = 3 * d;
            ctx.strokeStyle = "rgba(6,10,20,0.85)";
            ctx.strokeText(txt, x, y);
            ctx.fillStyle = "#f8fafc";
            ctx.fillText(txt, x, y);
        }
        ctx.restore();
    }

    desenharExercitos(ctx: CanvasRenderingContext2D, px1: number, vx0: number, vy0: number, vx1: number, vy1: number) {
        const civ = ui.civ;
        if (!civ || !civ.exercitos.length) return;
        const cores = new Map(civ.povos.map((p) => [p.id, p.cor]));
        const u = Math.max(px1 * this.dpr, this.tw / 22);
        for (const e of civ.exercitos) {
            const [bx, by] = this.iso(e[1], e[2]);
            if (bx < vx0 || bx > vx1 || by < vy0 || by - 16 * u > vy1) continue;
            ctx.lineWidth = 1.6 * u;
            ctx.strokeStyle = "#0b1222";
            ctx.beginPath();
            ctx.moveTo(bx, by);
            ctx.lineTo(bx, by - 15 * u);
            ctx.stroke();
            ctx.fillStyle = corHex(cores.get(e[4]) ?? [160, 160, 160]);
            ctx.beginPath();
            ctx.moveTo(bx, by - 15 * u);
            ctx.lineTo(bx + 11 * u, by - 11.5 * u);
            ctx.lineTo(bx, by - 8 * u);
            ctx.closePath();
            ctx.fill();
            ctx.lineWidth = u;
            ctx.strokeStyle = e[5] === 1 ? "#ef4444" : "#ffffff";
            ctx.stroke();
        }
    }

    /** Exército (bandeira) mais perto do ponto da tela, ou -1. */
    exercitoEm(sx: number, sy: number) {
        let melhor = -1, md = (13 * this.dpr) ** 2;
        const u = Math.max(this.dpr, (this.tw / 22) * this.esc);
        for (const e of ui.civ?.exercitos ?? []) {
            const [bx, by] = this.iso(e[1], e[2]);
            const d = (bx * this.esc + this.tx + 4 * u - sx) ** 2 + (by * this.esc + this.ty - 10 * u - sy) ** 2;
            if (d < md) { md = d; melhor = e[0]; }
        }
        return melhor;
    }

    /** Cidade cujo desenho está sob o ponto da tela, ou -1. */
    cidadeEm(sx: number, sy: number) {
        let melhor = -1, md = Infinity;
        for (const c of ui.civ?.cidades ?? []) {
            const [bx, by] = this.iso(c[1] + 0.5, c[2] + 0.5);
            const r = Math.max(9 * this.dpr, this.tamCidade(c[3], 1 / this.esc) * this.esc * 1.1);
            const d = (bx * this.esc + this.tx - sx) ** 2 + (by * this.esc + this.ty - r * 0.3 - sy) ** 2;
            if (d < r * r && d < md) { md = d; melhor = c[0]; }
        }
        return melhor;
    }

    desenharEventos(ctx: CanvasRenderingContext2D, px1: number) {
        const cores: Record<string, string> = { seca: "#f59e0b", calor: "#ef4444", frio: "#60a5fa", chuva: "#38bdf8", impacto: "#a3a3a3" };
        ctx.lineWidth = 2 * px1 * this.dpr;
        ctx.setLineDash([6 * px1 * this.dpr, 4 * px1 * this.dpr]);
        for (const ev of ui.eventos) {
            const [bx, by] = this.iso(ev.x + 0.5, ev.y + 0.5);
            ctx.strokeStyle = cores[ev.tipo] ?? "#e5e7eb";
            ctx.beginPath();
            ctx.ellipse(bx, by, (ev.raio * this.tw) / Math.SQRT2, (ev.raio * this.th) / Math.SQRT2, 0, 0, Math.PI * 2);
            ctx.stroke();
        }
        ctx.setLineDash([]);
    }

    desenharSelecao(ctx: CanvasRenderingContext2D, px1: number) {
        const s = ui.sel, m = ui.mundo!;
        if (!s) return;
        ctx.lineWidth = 2 * px1 * this.dpr;
        if (s.tipo === "tile") {
            const x = s.x, y = s.y;
            if (x < 0 || y < 0 || x >= m.W || y >= m.H) return;
            const [cx, cy] = this.iso(x + 0.5, y + 0.5);
            ctx.strokeStyle = "#ffffff";
            ctx.beginPath();
            ctx.moveTo(cx, cy - this.th / 2);
            ctx.lineTo(cx + this.tw / 2, cy);
            ctx.lineTo(cx, cy + this.th / 2);
            ctx.lineTo(cx - this.tw / 2, cy);
            ctx.closePath();
            ctx.stroke();
            ctx.strokeStyle = "rgba(96,165,250,0.6)";
            ctx.beginPath();
            const x0 = Math.floor(x / CHUNK) * CHUNK, y0 = Math.floor(y / CHUNK) * CHUNK;
            const x1 = Math.min(m.W, x0 + CHUNK), y1 = Math.min(m.H, y0 + CHUNK);
            const cantos = [[x0, y0], [x1, y0], [x1, y1], [x0, y1]].map(([a, b]) => [((a - b) * this.tw) / 2 + this.ox, ((a + b) * this.th) / 2 + this.oy]);
            ctx.moveTo(cantos[0][0], cantos[0][1]);
            for (const c of cantos.slice(1)) ctx.lineTo(c[0], c[1]);
            ctx.closePath();
            ctx.stroke();
        } else if (s.tipo === "cidade" || s.tipo === "pessoa" || s.tipo === "exercito") {
            const civ = ui.civ;
            if (!civ) return;
            const pulso = 1 + Math.sin(performance.now() / 200) * 0.08;
            let bx: number, by: number, r: number;
            if (s.tipo === "exercito") {
                const e = civ.exercitos.find((q) => q[0] === s.id);
                if (!e) return;
                [bx, by] = this.iso(e[1], e[2]);
                r = 12 * Math.max(px1 * this.dpr, this.tw / 22);
            } else {
                const cid = s.tipo === "cidade" ? s.id : ui.insp?.tipo === "pessoa" ? Number(ui.insp.cidade) : -1;
                const c = civ.cidades.find((q) => q[0] === cid);
                if (!c) return;
                [bx, by] = this.iso(c[1] + 0.5, c[2] + 0.5);
                r = this.tamCidade(c[3], px1) * 1.6;
            }
            ctx.strokeStyle = "#ffffff";
            ctx.beginPath();
            ctx.ellipse(bx, by, r * pulso, r * 0.62 * pulso, 0, 0, Math.PI * 2);
            ctx.stroke();
        } else if (s.tipo === "agente") {
            const k = this.indiceAgente(s.id);
            if (k < 0) return;
            const p = this.posicoes();
            const r = this.raioAgente(ui.ag[k * 7 + 3], px1);
            const pulso = 1.7 + Math.sin(performance.now() / 200) * 0.25;
            ctx.strokeStyle = "#ffffff";
            ctx.beginPath();
            ctx.arc(p[k * 2], p[k * 2 + 1] - r * 0.6, r * pulso, 0, Math.PI * 2);
            ctx.stroke();
        }
    }

    desenharPincel(ctx: CanvasRenderingContext2D, px1: number) {
        const m = ui.mundo!;
        const r = raioFerramenta();
        if (r <= 0 || !this.mouse.dentro || this.tileMouse < 0) return;
        const x = this.tileMouse % m.W, y = (this.tileMouse / m.W) | 0;
        const [cx, cy] = this.iso(x + 0.5, y + 0.5);
        ctx.lineWidth = 1.5 * px1 * this.dpr;
        ctx.strokeStyle = "rgba(255,255,255,0.9)";
        ctx.fillStyle = "rgba(96,165,250,0.12)";
        ctx.beginPath();
        ctx.ellipse(cx, cy, Math.max(this.tw / 2, (r * this.tw) / Math.SQRT2), Math.max(this.th / 2, (r * this.th) / Math.SQRT2), 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
    }

    /** Indivíduo mais perto do ponto da tela (até 12 px), ou -1. */
    agenteEm(sx: number, sy: number): number {
        const ag = ui.ag, n = ag.length / 7;
        if (!n) return -1;
        const p = this.posicoes();
        let melhor = -1, md = (12 * this.dpr) ** 2;
        const px1 = 1 / this.esc;
        for (let k = 0; k < n; k++) {
            const r = this.raioAgente(ag[k * 7 + 3], px1);
            const x = p[k * 2] * this.esc + this.tx, y = (p[k * 2 + 1] - r * 0.6) * this.esc + this.ty;
            const d = (x - sx) ** 2 + (y - sy) ** 2;
            if (d < md) { md = d; melhor = ag[k * 7]; }
        }
        return melhor;
    }

    legenda(): HTMLElement {
        const el = h("div", { class: "sm-legenda" });
        const barra = (p: Parada[], a: string, b: string, meio?: string) => {
            el.append(h("div", { class: "sm-legenda-barra", style: { background: cssRampa(p) } }));
            el.append(h("div", { class: "sm-legenda-rotulos" }, h("span", { text: a }), meio ? h("span", { text: meio }) : null, h("span", { text: b })));
        };
        switch (this.camada) {
            case "natural":
                el.append(h("p", { text: "Cores reais: quanto mais verde, mais vegetação. Branco é neve; laranja, fogo; cinza-escuro, cinzas." }));
                el.append(h("p", { class: "sm-legenda-pequena", text: "Bolinhas com contorno: animais simulados um por um. Pontinhos: populações agregadas." }));
                if (ui.civ) el.append(h("p", { class: "sm-legenda-pequena", text: "Casas: cidades (★ = capital). Bandeiras: exércitos. Amarelo xadrez: plantações. Linhas: comércio. Anéis nas cidades: vermelho, cerco; roxo, peste; laranja, fome." }));
                break;
            case "biomas": {
                const ul = h("ul", { class: "sm-legenda-lista" });
                const m = ui.mundo;
                const cont = new Array(BIOMAS.length).fill(0);
                if (m) for (let i = 0; i < m.W * m.H; i++) cont[m.bioma[i]]++;
                BIOMAS.forEach((b, k) => {
                    if (cont[k]) ul.append(h("li", null, h("span", { class: "sm-bolinha", style: { background: corHex(b.cv) } }), h("span", { text: b.nome })));
                });
                el.append(ul);
                break;
            }
            case "altitude": barra(RAMPAS.altitude, "nível do mar", "pico mais alto"); break;
            case "temperatura": barra(RAMPAS.temperatura, "-30 °C", "45 °C", "0 °C / 15 °C"); break;
            case "chuva": barra(RAMPAS.chuva, "seco", "chuva forte"); break;
            case "umidade": barra(RAMPAS.umidade, "solo seco", "encharcado"); break;
            case "vegetacao": barra(RAMPAS.vegetacao, "sem plantas", "vegetação cheia"); break;
            case "recursos":
                el.append(h("p", { text: "Verde: comida que os herbívoros alcançam. Tom azulado: água doce a até 1 tile. Escuro: nada para comer." }));
                break;
            case "populacao":
                barra(RAMPAS.populacao, "vazio", "mais denso");
                el.append(h("p", { class: "sm-legenda-pequena", text: "Por região de 32x32, em escala logarítmica, contando indivíduos e populações agregadas." }));
                break;
            case "politico":
            case "religioes":
            case "linguas": {
                const civ = ui.civ;
                const col = this.camada === "politico" ? 4 : this.camada === "religioes" ? 5 : 6;
                const soma = new Map<number, number>();
                for (const c of civ?.cidades ?? []) soma.set(c[col], (soma.get(c[col]) ?? 0) + c[3]);
                const itens: { id: number; nome: string; cor: number[] }[] = !civ ? [] : this.camada === "politico" ? civ.povos : this.camada === "religioes" ? civ.religioes : civ.linguas;
                const ul = h("ul", { class: "sm-legenda-lista sm-legenda-civ" });
                for (const [id, n] of [...soma].sort((a, b) => b[1] - a[1])) {
                    const it = itens.find((q) => q.id === id);
                    ul.append(h("li", null, h("span", { class: "sm-bolinha", style: { background: it ? corHex(it.cor) : "#788091" } }),
                        this.camada === "politico" && it ? h("button", { class: "sm-link", text: it.nome, onclick: () => selecionar({ tipo: "povo", id }) }) : h("span", { text: it?.nome ?? "Sem religião" }),
                        h("span", { class: "sm-valor", text: fmt(n) })));
                }
                if (!soma.size) el.append(h("p", { text: "Ainda não há povos neste mundo. Use a ferramenta Civilização (C)." }));
                el.append(ul);
                break;
            }
        }
        return el;
    }
}

const mapa = new Mapa();

// ---------- Tela 3: simulação ----------

type IdFerramenta = "selecionar" | "terreno" | "vegetacao" | "organismos" | "remover" | "ambiente" | "eventos" | "civilizacao";

const FERRAMENTAS: { id: IdFerramenta; nome: string; curto?: string; tecla: string; icone: string; dica: string }[] = [
    { id: "selecionar", nome: "Selecionar", tecla: "V", icone: "M5 3l14 7-6.2 1.8L11 18z", dica: "Clique num tile, animal, cidade ou exército para ver os dados. Arraste para mover a câmera." },
    { id: "terreno", nome: "Terreno", tecla: "T", icone: "M2 20l7-12 4 6 3-4 6 10z", dica: "Erga montanhas, abra vales, crie lagos, rios ou terra firme." },
    { id: "vegetacao", nome: "Vegetação", tecla: "P", icone: "M12 2c4 3 6 6 6 9a6 6 0 0 1-12 0c0-3 2-6 6-9zM11 15h2v7h-2z", dica: "Plante ou derrube a vegetação." },
    { id: "organismos", nome: "Criar organismos", curto: "Organismos", tecla: "O", icone: "M11 4h2v7h7v2h-7v7h-2v-7H4v-2h7z", dica: "Solte animais de uma espécie no mapa." },
    { id: "remover", nome: "Remover", tecla: "R", icone: "M7 7h10l-1 13H8zM9 3h6v2h4v2H5V5h4z", dica: "Remova animais (e, se quiser, a vegetação) de uma área." },
    { id: "ambiente", nome: "Ambiente", tecla: "A", icone: "M10 4a2 2 0 0 1 4 0v9.3a4 4 0 1 1-4 0z", dica: "Esquente, esfrie, molhe ou seque uma região para sempre (até você normalizar)." },
    { id: "eventos", nome: "Acontecimentos", curto: "Eventos", tecla: "E", icone: "M13 2L4 14h6l-1 8 9-12h-6z", dica: "Provoque secas, ondas de calor ou frio, chuvas, incêndios, epidemias e meteoros." },
    { id: "civilizacao", nome: "Civilização", curto: "Povos", tecla: "C", icone: "M3 21V9l5-4 5 4v3h8v9h-7v-5h-3v5zM15 14v2h2v-2zM6 10v2h2v-2z", dica: "Crie povos, cidades e habitantes, ou esvazie uma cidade." },
];

const opc = {
    ferramenta: "selecionar" as IdFerramenta,
    terreno: { modo: "elevar", raio: 4, forca: 0.5 },
    vegetacao: { modo: "plantar", raio: 4, forca: 0.6 },
    organismos: { esp: "coelho", qtd: 20, modo: "agregado" as Modo, raio: 3 },
    remover: { esp: "", raio: 3, vegetacao: false },
    ambiente: { modo: "esquentar", raio: 12, forca: 0.5 },
    eventos: { tipo: "seca", esp: "coelho" },
    civilizacao: { modo: "povo", nome: "", pop: 150, povo: -1, popCidade: 100, papel: "sabio", nomePessoa: "" },
};

function raioFerramenta(): number {
    switch (opc.ferramenta) {
        case "terreno": return opc.terreno.modo === "rio" ? 1 : opc.terreno.raio;
        case "vegetacao": return opc.vegetacao.raio;
        case "organismos": return opc.organismos.raio;
        case "remover": return opc.remover.raio;
        case "ambiente": return opc.ambiente.raio;
        case "eventos": return EVENTOS.find((e) => e.id === opc.eventos.tipo)?.raio ?? 0;
        default: return 0;
    }
}

function cmd(c: Comando) {
    if (!ui.mundo) return;
    ui.motor.enviar({ t: "cmd", cmd: c });
    ui.sujo = true;
}

function aoMotor(msg: MsgTela) {
    switch (msg.t) {
        case "mundo": receberMundo(msg); break;
        case "quadro": receberQuadro(msg); break;
        case "resposta":
            if (msg.msg) avisoRapido(String(msg.msg), msg.ok ? "ok" : "erro");
            break;
        case "erro":
            ui.erro = { sistema: String(msg.sistema), msg: String(msg.msg), p: ui.passo };
            mostrarErro();
            break;
        case "falha":
            avisoRapido(String(msg.msg), "erro", 7000);
            if (ui.tela === "sim" && !ui.mundo) {
                carregando(null);
                abrirLista();
            }
            break;
    }
}

function receberMundo(msg: MsgTela) {
    const m: InfoMundo = {
        id: String(msg.id), nome: String(msg.nome), descricao: String(msg.descricao ?? ""), criado: Number(msg.criado),
        config: msg.config as ConfigMundo, W: Number(msg.W), H: Number(msg.H), CW: Number(msg.CW), CH: Number(msg.CH),
        nivelMar: Number(msg.nivelMar), elev: msg.elev as Float32Array, bioma: msg.bioma as Uint8Array,
    };
    ui.mundo = m;
    ui.especies = msg.especies as Especie[];
    ui.fosseis = (msg.fosseis as Fossil[]) ?? [];
    ui.resumo = [];
    opEsp.chaveArvore = "";
    ui.regras = msg.regras as Regras;
    ui.historico = (msg.historico as Registro[]).slice();
    ui.diario = (msg.diario as Amostra[]).slice();
    ui.mensal = (msg.mensal as Amostra[]).slice();
    ui.passo = Number(msg.passo);
    ui.erro = (msg.erro as typeof ui.erro) ?? null;
    ui.rodando = false;
    ui.passoSalvo = ui.salvoNoBanco ? ui.passo : -1;
    ui.sujo = !ui.salvoNoBanco;
    if (!ui.especies.some((e) => e.id === opc.organismos.esp)) opc.organismos.esp = ui.especies[0]?.id ?? "";
    mapa.configurar(m);
    carregando(null);
    montarFerramentas();
    montarOpcoes();
    montarCamadas();
    painel.trocar(painel.aba);
    atualizarCabecalho();
    atualizarTempo();
    if (ui.erro) mostrarErro();
    const avisos = msg.avisos as string[] | undefined;
    if (avisos && avisos.length) avisoRapido(avisos.join(" "), "info", 8000);
    if (!ui.salvoNoBanco && ui.bdOk) salvar(false);
}

function receberQuadro(q: MsgTela) {
    const m = ui.mundo;
    if (!m) return;
    const agora = performance.now();
    const antigo = ui.ag;
    ui.agAnt.clear();
    for (let o = 0; o < antigo.length; o += 7) ui.agAnt.set(antigo[o], [antigo[o + 1], antigo[o + 2]]);
    ui.dtQuadro = clamp(agora - ui.tQuadro, 16, 250);
    ui.tQuadro = agora;
    ui.ag = q.ag as Float32Array;
    ui.pools = q.pools as Float32Array;
    const passoAntes = ui.passo;
    ui.passo = Number(q.passo);
    ui.rodando = !!q.rodando;
    ui.vel = Number(q.vel);
    ui.avancando = !!q.avancando;
    ui.velReal = Number(q.velReal);
    const tinhaErro = !!ui.erro;
    ui.erro = (q.erro as typeof ui.erro) ?? null;
    if (tinhaErro && !ui.erro) $("#sm-erro").hidden = true;
    if (!tinhaErro && ui.erro) mostrarErro();
    ui.eventos = q.eventos as EventoAtivo[];
    ui.incendio = q.incendio as typeof ui.incendio;
    ui.clima = q.clima as typeof ui.clima;
    const regrasMudaram = JSON.stringify(ui.regras) !== JSON.stringify(q.regras);
    ui.regras = q.regras as Regras;
    m.nome = String(q.nome);
    m.descricao = String(q.descricao ?? "");
    if (q.terr) {
        const t = q.terr as { terr: Int32Array; uso: Uint8Array };
        ui.terr = t.terr;
        ui.uso = t.uso;
        mapa.sujoRaster = true;
    }
    if (q.civ) receberCivil(q.civ as ResumoCivil);
    if (q.terreno) {
        const t = q.terreno as { elev: Float32Array; bioma: Uint8Array };
        m.elev = t.elev;
        m.bioma = t.bioma;
        mapa.calcularRelevo(m);
    }
    if (q.campos) {
        ui.campos = q.campos as Campos;
        mapa.sujoRaster = true;
    } else if (mapa.camada === "populacao" && ui.passo !== passoAntes) mapa.sujoRaster = true;
    if (q.especies || q.civ) ultimoTempo = ""; // as populações da barra de baixo mudaram
    if (q.especies) {
        const antes = ui.especies;
        ui.especies = q.especies as Especie[];
        ui.resumo = q.resumo as ResumoEsp[];
        if (q.fosseis) ui.fosseis = q.fosseis as Fossil[];
        if (q.refazer) {
            ui.diario = [];
            ui.mensal = [];
        }
        if (antes.length !== ui.especies.length || antes.some((s, e) => s.id !== ui.especies[e].id || s.nome !== ui.especies[e].nome)) catalogoMudou(antes);
    }
    let novosRegistros = false;
    if (q.registros) {
        ui.historico.push(...(q.registros as Registro[]));
        if (ui.historico.length > MAX_HISTORICO) ui.historico.splice(0, ui.historico.length - MAX_HISTORICO);
        novosRegistros = true;
    }
    if (q.diario) {
        ui.diario.push(...(q.diario as Amostra[]));
        if (ui.diario.length > MAX_DIARIO) ui.diario.splice(0, ui.diario.length - MAX_DIARIO);
    }
    if (q.mensal) ui.mensal.push(...(q.mensal as Amostra[]));
    ui.insp = (q.insp as Record<string, unknown>) ?? null;
    if (ui.passo !== ui.passoSalvo && ui.passoSalvo >= 0) ui.sujo = true;
    mapa.precisa = true;
    atualizarCabecalho();
    atualizarTempo();
    painel.vivo(novosRegistros, regrasMudaram);
}

/** Espécies surgiram ou saíram do catálogo: os índices escolhidos na tela passam a apontar para as mesmas espécies. */
function catalogoMudou(antes: Especie[]) {
    const novo = (e: number) => (e < 0 ? e : ui.especies.findIndex((s) => s.id === antes[e]?.id));
    mapa.camadaEsp = novo(mapa.camadaEsp);
    opGraf.espNasc = opGraf.espNasc < 0 ? opGraf.espNasc : Math.max(0, novo(opGraf.espNasc));
    const alvo = ui.especies.find((_, e) => estaViva(e)) ?? ui.especies[0];
    for (const o of [opc.organismos, opc.eventos]) if (o.esp !== "humanos" && !ui.especies.some((s) => s.id === o.esp)) o.esp = alvo?.id ?? "";
    if (opc.remover.esp && !ui.especies.some((s) => s.id === opc.remover.esp)) opc.remover.esp = "";
    const foco = document.activeElement;
    if (!(foco instanceof HTMLSelectElement || foco instanceof HTMLInputElement)) {
        montarOpcoes();
        if (mapa.camada === "populacao") atualizarLegenda();
    }
}

function mostrarErro() {
    const el = $("#sm-erro");
    if (!ui.erro) {
        el.hidden = true;
        return;
    }
    el.hidden = false;
    el.replaceChildren(
        h("p", null, h("strong", { text: `O sistema "${ui.erro.sistema}" falhou` }), `: ${ui.erro.msg}`),
        h("p", { text: "A simulação foi pausada e o salvamento automático foi desligado, para não gravar um mundo com problema por cima do último que deu certo." }),
        h("div", { class: "sm-erro-botoes" },
            h("button", { class: "sm-btn", text: "Continuar mesmo assim", onclick: () => ui.motor.enviar({ t: "continuar" }) }),
            h("button", { class: "sm-btn", text: "Salvar como novo mundo", onclick: () => salvar(true, true) }),
            ui.salvoNoBanco && ui.mundo ? h("button", { class: "sm-btn", text: "Voltar ao último salvo", onclick: () => abrirMundo(ui.mundo!.id) }) : null));
}

// ---------- Cabeçalho e salvamento ----------

let textoStatus = "";

function atualizarCabecalho() {
    const m = ui.mundo;
    if (!m) return;
    const nome = $("#sm-nome");
    if (nome.textContent !== m.nome) nome.textContent = m.nome;
    let st: string;
    if (ui.salvando) st = "Salvando…";
    else if (!ui.bdOk) st = "Não é possível salvar neste navegador (use Exportar)";
    else if (ui.erro && ui.sujo) st = "Salvamento automático pausado (erro)";
    else if (ui.sujo || ui.passo !== ui.passoSalvo) st = ui.ultimoSalvo ? "Alterações não salvas" : "Ainda não salvo";
    else st = "Salvo às " + new Date(ui.ultimoSalvo || Date.now()).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
    if (st !== textoStatus) {
        textoStatus = st;
        $("#sm-status").textContent = st;
    }
}

function miniaturaDoMapa(): string {
    const largura = 240, altura = Math.max(1, Math.round((largura * mapa.bh) / mapa.bw));
    const cv = h("canvas", { width: largura, height: altura });
    const ctx = cv.getContext("2d");
    if (!ctx) return "";
    ctx.fillStyle = "#0b1222";
    ctx.fillRect(0, 0, largura, altura);
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(mapa.terr, 0, 0, largura, altura);
    return cv.toDataURL("image/jpeg", 0.82);
}

async function salvar(manual: boolean, comoNovo = false): Promise<boolean> {
    const m = ui.mundo;
    if (!m || ui.salvando) return false;
    if (ui.erro && !manual) return false;
    if (!ui.bdOk) {
        if (manual) avisoRapido("O navegador não deixou guardar mundos. Use Exportar JSON para não perder este mundo.", "erro", 6000);
        return false;
    }
    if (comoNovo) {
        const r = await dialogo("Salvar como novo mundo", "Uma cópia do mundo como está agora vai ser guardada com outro nome. O mundo original fica como foi salvo da última vez.", [
            { nome: "nome", rotulo: "Nome do novo mundo", valor: (m.nome + " (cópia)").slice(0, 80), max: 80 },
        ], "Salvar cópia");
        if (!r) return false;
        const nome = r.nome.trim();
        if (!nome) {
            avisoRapido("O nome não pode ficar vazio.", "erro");
            return false;
        }
        const id = novoId(), criado = Date.now();
        ui.motor.enviar({ t: "novo-id", id, nome, criado });
        m.id = id;
        m.nome = nome;
        m.criado = criado;
        ui.salvoNoBanco = false;
    }
    ui.salvando = true;
    atualizarCabecalho();
    try {
        const r = await ui.motor.pedir({ t: "salvar", pedido: 0 });
        if (r.t !== "estado") throw new Error(String(r.msg ?? "o motor não devolveu o mundo"));
        const estado = r.estado as EstadoSalvo;
        estado.modificado = Date.now();
        const meta = metaDe(estado, miniaturaDoMapa());
        await bdGravar(meta, estado);
        ui.passoSalvo = estado.passo;
        ui.sujo = false;
        ui.ultimoSalvo = Date.now();
        ui.salvoNoBanco = true;
        if (manual) avisoRapido(comoNovo ? `"${m.nome}" foi salvo como um novo mundo.` : "Mundo salvo.", "ok");
        return true;
    } catch (e) {
        avisoRapido("Não foi possível salvar: " + (e instanceof Error ? e.message : String(e)), "erro", 7000);
        return false;
    } finally {
        ui.salvando = false;
        atualizarCabecalho();
        if (ui.erro) mostrarErro();
    }
}

async function exportarAberto() {
    if (!ui.mundo) return;
    const r = await ui.motor.pedir({ t: "salvar", pedido: 0 });
    if (r.t !== "estado") return avisoRapido("Não foi possível exportar: " + String(r.msg), "erro");
    try {
        await baixarJSON(r.estado as EstadoSalvo);
    } catch (e) {
        avisoRapido("Não foi possível exportar: " + (e instanceof Error ? e.message : String(e)), "erro");
    }
}

async function renomearAberto() {
    const m = ui.mundo;
    if (!m) return;
    const r = await dialogo("Renomear mundo", "", [
        { nome: "nome", rotulo: "Nome", valor: m.nome, max: 80 },
        { nome: "descricao", rotulo: "Descrição (opcional)", valor: m.descricao, tipo: "area", max: 500 },
    ], "Salvar");
    if (!r) return;
    if (!r.nome.trim()) return avisoRapido("O nome não pode ficar vazio.", "erro");
    cmd({ t: "renomear", nome: r.nome.trim(), descricao: r.descricao.trim() });
}

async function voltarParaLista() {
    if (ui.mundo && ui.bdOk && !ui.erro && (ui.sujo || ui.passo !== ui.passoSalvo)) {
        ui.motor.enviar({ t: "pausar" });
        const ok = await salvar(false);
        if (!ok) {
            const r = await dialogo("Sair sem salvar?", "Não foi possível salvar o mundo. Se sair agora, o que mudou desde o último salvamento se perde.", [], "Sair sem salvar", true);
            if (!r) return;
        }
    } else if (ui.mundo && ui.erro && ui.sujo) {
        const r = await dialogo("Sair sem salvar?", "A simulação teve um erro, então ela não foi salva automaticamente. Se sair agora, o que mudou desde o último salvamento se perde.", [], "Sair sem salvar", true);
        if (!r) return;
    }
    ui.motor.enviar({ t: "fechar" });
    limparSim();
    abrirLista();
}

// ---------- Barra de tempo ----------

function tocar(vel?: number) {
    if (!ui.mundo) return;
    if (ui.erro) return avisoRapido("A simulação está pausada por causa de um erro. Veja o aviso no mapa.", "erro");
    ui.motor.enviar({ t: "tocar", vel: vel ?? ui.vel });
}

function pausar() {
    ui.motor.enviar({ t: "pausar" });
}

function alternarPlay() {
    if (ui.rodando) pausar();
    else tocar();
}

function avancar(dias: number) {
    if (!ui.mundo || dias <= 0) return;
    if (ui.erro) return avisoRapido("A simulação está pausada por causa de um erro.", "erro");
    ui.motor.enviar({ t: "avancar", dias });
    ui.sujo = true;
}

async function avancarAte() {
    const d = dataDe(ui.passo);
    const r = await dialogo("Avançar até uma data", `Hoje é ${textoData(ui.passo)}. A simulação corre o mais rápido possível e para no começo do dia escolhido.`, [
        { nome: "dia", rotulo: "Dia (1 a 30)", valor: String(d.diaMes) },
        { nome: "mes", rotulo: "Mês (1 a 12)", valor: String(d.mes + 1) },
        { nome: "ano", rotulo: "Ano", valor: String(d.ano + 1) },
    ], "Avançar");
    if (!r) return;
    const dia = Math.round(Number(r.dia)), mes = Math.round(Number(r.mes)), ano = Math.round(Number(r.ano));
    if (!(dia >= 1 && dia <= DIAS_MES && mes >= 1 && mes <= MESES_ANO && ano >= 1)) return avisoRapido("Data inválida.", "erro");
    const alvo = (ano - 1) * DIAS_ANO + (mes - 1) * DIAS_MES + (dia - 1);
    const hoje = Math.floor(ui.passo / PASSOS_DIA);
    if (alvo <= hoje) return avisoRapido("Escolha uma data depois de hoje.", "erro");
    if (alvo - hoje > DIAS_ANO * 200) return avisoRapido("No máximo 200 anos de uma vez.", "erro");
    avancar(alvo - hoje - (ui.passo % PASSOS_DIA) / PASSOS_DIA);
}

let ultimoTempo = "";

function atualizarTempo() {
    const m = ui.mundo;
    if (!m) return;
    const d = dataDe(ui.passo);
    const chave = [ui.passo, ui.rodando, ui.vel, ui.avancando, Math.round(ui.velReal), ui.eventos.length].join("|");
    if (chave === ultimoTempo) return;
    ultimoTempo = chave;
    $("#sm-data").textContent = textoData(ui.passo, true);
    const meioY = Math.floor(m.H / 2);
    const lat = latitude(m, meioY * 0.5);
    $("#sm-estacao").textContent = `${estacao(d.diaAno, lat)} no norte · ${estacao(d.diaAno, -lat)} no sul · dia ${nf(d.dia + 1)}`;
    const play = $<HTMLButtonElement>("#sm-play");
    const parar = ui.rodando || ui.avancando;
    play.classList.toggle("sm-tocando", parar);
    play.setAttribute("aria-label", parar ? "Pausar (espaço)" : "Continuar (espaço)");
    play.title = parar ? "Pausar (espaço)" : "Continuar (espaço)";
    $("#sm-play-icone").setAttribute("d", parar ? "M6 5h4v14H6zM14 5h4v14h-4z" : "M7 4l13 8-13 8z");
    for (const b of document.querySelectorAll<HTMLButtonElement>("#sm-vels button")) {
        b.classList.toggle("sm-ativo", Number(b.dataset.vel) === ui.vel && !ui.avancando);
        b.setAttribute("aria-pressed", String(Number(b.dataset.vel) === ui.vel));
    }
    let real = "";
    if (ui.avancando) real = `Avançando${ui.velReal > 0 ? " a " + nf(ui.velReal) + "x" : "…"}`;
    else if (ui.rodando && ui.velReal > 0 && ui.velReal < ui.vel * 0.85) real = `Velocidade real: ${nf(ui.velReal)}x (o computador não aguentou ${ui.vel}x; o resultado é o mesmo, só mais lento)`;
    else if (!ui.rodando) real = "Pausado";
    $("#sm-velreal").textContent = real;
    const pops = $("#sm-pops");
    pops.replaceChildren();
    // Só as mais numerosas cabem na barra; a aba Espécies mostra todas
    const naBarra = ordemEsp().filter((e) => popEsp(e) >= 0.5);
    naBarra.slice(0, 8).forEach((e) => {
        const esp = ui.especies[e], n = popEsp(e);
        pops.append(h("span", { class: "sm-pop" + (n < 0.5 ? " sm-pop-zero" : ""), title: esp.plural },
            h("span", { class: "sm-bolinha", style: { background: esp.cor } }), h("span", { text: `${esp.plural} ${fmt(n)}` })));
    });
    if (naBarra.length > 8) pops.append(h("button", { type: "button", class: "sm-link", text: `mais ${naBarra.length - 8} espécies`, onclick: () => painel.trocar("especies") }));
    else if (!naBarra.length) pops.append(h("span", { class: "sm-pop sm-pop-zero", text: "Nenhum animal" }));
    if (ui.civ) pops.append(h("span", { class: "sm-pop" + (ui.civ.humanos < 1 ? " sm-pop-zero" : ""), title: "Pessoas" },
        h("span", { class: "sm-bolinha", style: { background: COR_PESSOAS } }), h("span", { text: `Pessoas ${fmt(ui.civ.humanos)}` })));
}

// ---------- Ferramentas ----------

function svg(d: string, classe = "") {
    const ns = "http://www.w3.org/2000/svg";
    const s = document.createElementNS(ns, "svg");
    s.setAttribute("viewBox", "0 0 24 24");
    s.setAttribute("aria-hidden", "true");
    if (classe) s.setAttribute("class", classe);
    const p = document.createElementNS(ns, "path");
    p.setAttribute("d", d);
    s.append(p);
    return s;
}

function montarFerramentas() {
    const nav = $("#sm-ferramentas");
    nav.replaceChildren();
    for (const f of FERRAMENTAS) {
        nav.append(h("button", {
            class: "sm-ferr" + (opc.ferramenta === f.id ? " sm-ativo" : ""), title: `${f.nome} (${f.tecla}): ${f.dica}`,
            "aria-label": f.nome, "aria-pressed": String(opc.ferramenta === f.id), dataset: { ferr: f.id },
            onclick: () => escolherFerramenta(f.id),
        }, svg(f.icone), h("span", { class: "sm-ferr-nome", text: f.curto ?? f.nome })));
    }
}

function escolherFerramenta(id: IdFerramenta) {
    opc.ferramenta = id;
    for (const b of document.querySelectorAll<HTMLButtonElement>("#sm-ferramentas button")) {
        const ativo = b.dataset.ferr === id;
        b.classList.toggle("sm-ativo", ativo);
        b.setAttribute("aria-pressed", String(ativo));
    }
    $("#sm-mapa").dataset.ferr = id;
    montarOpcoes();
    mapa.precisa = true;
}

/** Linha com um controle deslizante e o valor ao lado. */
function deslizante(rotulo: string, min: number, max: number, passo: number, valor: number, texto: (v: number) => string, mudou: (v: number) => void) {
    const saida = h("output", { text: texto(valor) });
    const inp = h("input", { type: "range", min, max, step: passo, value: String(valor), "aria-label": rotulo });
    inp.addEventListener("input", () => {
        const v = Number(inp.value);
        saida.textContent = texto(v);
        mudou(v);
        mapa.precisa = true;
    });
    return h("label", { class: "sm-desliza" }, h("span", { class: "sm-desliza-rotulo" }, h("span", { text: rotulo }), saida), inp);
}

function botoesModo(modos: [string, string][], atual: string, mudou: (m: string) => void) {
    const caixa = h("div", { class: "sm-modos", role: "group" });
    for (const [id, nome] of modos) {
        const b = h("button", { class: "sm-modo" + (id === atual ? " sm-ativo" : ""), text: nome, "aria-pressed": String(id === atual), type: "button" });
        b.onclick = () => {
            for (const x of caixa.children) {
                x.classList.remove("sm-ativo");
                x.setAttribute("aria-pressed", "false");
            }
            b.classList.add("sm-ativo");
            b.setAttribute("aria-pressed", "true");
            mudou(id);
            mapa.precisa = true;
        };
        caixa.append(b);
    }
    return caixa;
}

function selectEspecie(atual: string, comTodas: boolean, mudou: (id: string) => void, comPessoas = false) {
    const s = h("select", { "aria-label": "Espécie" });
    if (comTodas) s.append(h("option", { value: "", text: "Todas as espécies" }));
    for (const e of ordemEsp()) {
        const esp = ui.especies[e];
        s.append(h("option", { value: esp.id, text: esp.nome + (ui.resumo[e] && !estaViva(e) ? " (nenhum vivo)" : ""), selected: esp.id === atual }));
    }
    if (comPessoas) s.append(h("option", { value: "humanos", text: "Pessoas (cidades por perto)", selected: atual === "humanos" }));
    s.onchange = () => mudou(s.value);
    return s;
}

function montarOpcoes() {
    const caixa = $("#sm-opcoes");
    caixa.replaceChildren();
    const f = FERRAMENTAS.find((x) => x.id === opc.ferramenta)!;
    caixa.append(h("div", { class: "sm-opcoes-titulo" }, svg(f.icone), h("strong", { text: f.nome })));
    caixa.append(h("p", { class: "sm-opcoes-dica", text: f.dica }));
    const raio = (o: { raio: number }, max = 40) => deslizante("Raio", 1, max, 1, o.raio, (v) => `${v} ${v === 1 ? "tile" : "tiles"}`, (v) => (o.raio = v));
    const forca = (o: { forca: number }) => deslizante("Força", 0.1, 1, 0.05, o.forca, (v) => pct(v), (v) => (o.forca = v));
    switch (opc.ferramenta) {
        case "selecionar":
            caixa.append(h("p", { class: "sm-opcoes-dica", text: "Botão direito ou do meio também move a câmera, em qualquer ferramenta. A roda do mouse dá zoom." }));
            break;
        case "terreno":
            caixa.append(botoesModo([["elevar", "Elevar"], ["rebaixar", "Rebaixar"], ["aplainar", "Aplainar"], ["agua", "Lago"], ["rio", "Rio"], ["terra", "Terra firme"]], opc.terreno.modo, (m) => {
                opc.terreno.modo = m;
                montarOpcoes();
            }));
            if (opc.terreno.modo !== "rio") caixa.append(raio(opc.terreno, 30));
            if (["elevar", "rebaixar", "aplainar"].includes(opc.terreno.modo)) caixa.append(forca(opc.terreno));
            caixa.append(h("p", { class: "sm-opcoes-dica", text: "Clique e arraste para pintar. Mexer no relevo muda o clima local, os rios e os biomas ao longo dos anos." }));
            break;
        case "vegetacao":
            caixa.append(botoesModo([["plantar", "Plantar"], ["remover", "Derrubar"]], opc.vegetacao.modo, (m) => (opc.vegetacao.modo = m)));
            caixa.append(raio(opc.vegetacao), forca(opc.vegetacao));
            break;
        case "organismos": {
            const esp = ui.especies.find((e) => e.id === opc.organismos.esp);
            caixa.append(h("label", { class: "sm-campo" }, h("span", { text: "Espécie" }), selectEspecie(opc.organismos.esp, false, (id) => {
                opc.organismos.esp = id;
                const e = ui.especies.find((x) => x.id === id);
                if (e) opc.organismos.modo = e.modo;
                montarOpcoes();
            })));
            if (esp) caixa.append(h("p", { class: "sm-opcoes-dica", text: `${nomeDieta(esp.dieta)}, ${nf(esp.massa, esp.massa < 10 ? 1 : 0)} kg. Vive melhor em: ${esp.habitat.map((b) => BIOMAS[b].nome.toLowerCase()).join(", ") || "qualquer lugar"}.` }));
            const qtd = h("input", { type: "number", min: 1, max: 100000, step: 1, value: String(opc.organismos.qtd), class: "sm-num" });
            qtd.oninput = () => (opc.organismos.qtd = clamp(Math.round(Number(qtd.value) || 1), 1, 100000));
            caixa.append(h("label", { class: "sm-campo" }, h("span", { text: "Quantidade por clique" }), qtd));
            caixa.append(botoesModo([["agregado", "População agregada"], ["individual", "Um por um"]], opc.organismos.modo, (m) => (opc.organismos.modo = m as Modo)));
            caixa.append(raio(opc.organismos, 20));
            caixa.append(h("p", { class: "sm-opcoes-dica", text: "Um por um: cada animal tem posição, genes e decisões próprias (limite nas Regras). Agregada: a população é uma quantidade por região, boa para muitos animais." }));
            break;
        }
        case "remover":
            caixa.append(h("label", { class: "sm-campo" }, h("span", { text: "O que remover" }), selectEspecie(opc.remover.esp, true, (id) => (opc.remover.esp = id))));
            {
                const ck = h("input", { type: "checkbox", checked: opc.remover.vegetacao });
                ck.onchange = () => (opc.remover.vegetacao = ck.checked);
                caixa.append(h("label", { class: "sm-check" }, ck, h("span", { text: "Remover a vegetação também" })));
            }
            caixa.append(raio(opc.remover, 30));
            break;
        case "ambiente":
            caixa.append(botoesModo([["esquentar", "Esquentar"], ["esfriar", "Esfriar"], ["chover", "Mais chuva"], ["secar", "Menos chuva"], ["normalizar", "Normalizar"]], opc.ambiente.modo, (m) => (opc.ambiente.modo = m)));
            caixa.append(raio(opc.ambiente, 80), forca(opc.ambiente));
            caixa.append(h("p", { class: "sm-opcoes-dica", text: "Cada clique soma até 2 °C ou 30% de chuva no centro. A mudança é permanente: os biomas se adaptam ao novo clima ao longo dos anos." }));
            break;
        case "eventos": {
            const ev = EVENTOS.find((e) => e.id === opc.eventos.tipo)!;
            const s = h("select", { "aria-label": "Acontecimento" });
            for (const e of EVENTOS) s.append(h("option", { value: e.id, text: e.nome, selected: e.id === opc.eventos.tipo }));
            s.onchange = () => {
                opc.eventos.tipo = s.value;
                montarOpcoes();
                mapa.precisa = true;
            };
            caixa.append(h("label", { class: "sm-campo" }, h("span", { text: "Acontecimento" }), s));
            caixa.append(h("p", { class: "sm-opcoes-dica", text: ev.descricao + (ev.duracao[1] > 0 ? ` Dura de ${ev.duracao[0]} a ${ev.duracao[1]} dias.` : "") }));
            if (ev.precisaEspecie) caixa.append(h("label", { class: "sm-campo" }, h("span", { text: "Espécie atingida" }), selectEspecie(opc.eventos.esp, false, (id) => (opc.eventos.esp = id), !!ui.civ?.cidades.length)));
            caixa.append(h("p", { class: "sm-opcoes-dica", text: "Clique no mapa para começar o acontecimento ali." }));
            break;
        }
        case "civilizacao": opcoesCivil(caixa); break;
    }
}

function nomeDieta(d: Dieta) {
    return d === "carnivoro" ? "Carnívoro" : d === "onivoro" ? "Onívoro" : "Herbívoro";
}

function aplicarFerramenta(x: number, y: number, arrastando: boolean) {
    switch (opc.ferramenta) {
        case "terreno":
            cmd({ t: "terreno", modo: opc.terreno.modo as "elevar", x, y, raio: opc.terreno.raio, forca: opc.terreno.forca });
            break;
        case "vegetacao":
            cmd({ t: "vegetacao", modo: opc.vegetacao.modo as "plantar", x, y, raio: opc.vegetacao.raio, forca: opc.vegetacao.forca });
            break;
        case "organismos":
            if (arrastando) return;
            if (!opc.organismos.esp) return avisoRapido("Escolha uma espécie.", "erro");
            cmd({ t: "soltar", esp: opc.organismos.esp, x, y, raio: opc.organismos.raio, qtd: opc.organismos.qtd, modo: opc.organismos.modo });
            break;
        case "remover":
            cmd({ t: "remover", x, y, raio: opc.remover.raio, esp: opc.remover.esp || null, vegetacao: opc.remover.vegetacao });
            break;
        case "ambiente":
            cmd({ t: "ambiente", modo: opc.ambiente.modo as "esquentar", x, y, raio: opc.ambiente.raio, forca: opc.ambiente.forca });
            break;
        case "eventos":
            if (arrastando) return;
            cmd({ t: "evento", tipo: opc.eventos.tipo, x, y, esp: opc.eventos.esp });
            break;
        case "civilizacao":
            if (!arrastando) aplicarCivil(x, y);
            break;
    }
}

function selecionar(alvo: Alvo | null) {
    ui.sel = alvo;
    if (!alvo || alvo.tipo !== "agente") ui.seguir = false;
    ui.insp = null;
    ui.motor.enviar({ t: "selecionar", alvo });
    if (alvo) painel.trocar("info");
    else painel.atualizar(true);
    mapa.precisa = true;
}

// ---------- Mouse, toque e teclado no mapa ----------

function ligarMapa() {
    const cv = $<HTMLCanvasElement>("#sm-mapa");
    mapa.iniciar(cv);
    const ponteiros = new Map<number, { x: number; y: number }>();
    let arraste: { modo: "camera" | "pintar" | "clique"; x0: number; y0: number; tx: number; ty: number; ultimo: number; tile: number } | null = null;
    let pinca: { d: number; esc: number; cx: number; cy: number } | null = null;
    let espaco = false;
    const pos = (e: PointerEvent | WheelEvent) => {
        const r = cv.getBoundingClientRect();
        return [(e.clientX - r.left) * mapa.dpr, (e.clientY - r.top) * mapa.dpr];
    };
    const tileXY = (t: number): [number, number] => [t % ui.mundo!.W, Math.floor(t / ui.mundo!.W)];
    cv.addEventListener("contextmenu", (e) => e.preventDefault());
    cv.addEventListener("pointerdown", (e) => {
        if (!ui.mundo) return;
        cv.setPointerCapture(e.pointerId);
        const [x, y] = pos(e);
        ponteiros.set(e.pointerId, { x, y });
        if (ponteiros.size === 2) {
            const [a, b] = [...ponteiros.values()];
            pinca = { d: Math.hypot(a.x - b.x, a.y - b.y), esc: mapa.esc, cx: (a.x + b.x) / 2, cy: (a.y + b.y) / 2 };
            arraste = null;
            return;
        }
        const camera = e.button === 1 || e.button === 2 || espaco;
        const modo = camera ? "camera" : opc.ferramenta === "selecionar" ? "clique" : "pintar";
        arraste = { modo, x0: x, y0: y, tx: mapa.tx, ty: mapa.ty, ultimo: 0, tile: -1 };
        if (modo === "pintar") {
            const t = mapa.tileEm(x, y);
            if (t >= 0) {
                const [tx, ty] = tileXY(t);
                aplicarFerramenta(tx, ty, false);
                arraste.tile = t;
                arraste.ultimo = performance.now();
            }
        }
    });
    cv.addEventListener("pointermove", (e) => {
        if (!ui.mundo) return;
        const [x, y] = pos(e);
        mapa.mouse = { x, y, dentro: true };
        if (ponteiros.has(e.pointerId)) ponteiros.set(e.pointerId, { x, y });
        if (pinca && ponteiros.size === 2) {
            const [a, b] = [...ponteiros.values()];
            const d = Math.hypot(a.x - b.x, a.y - b.y);
            const cx = (a.x + b.x) / 2, cy = (a.y + b.y) / 2;
            mapa.zoom((pinca.esc * d) / Math.max(1, pinca.d) / mapa.esc, cx, cy);
            mapa.tx += cx - pinca.cx;
            mapa.ty += cy - pinca.cy;
            pinca.cx = cx;
            pinca.cy = cy;
            return;
        }
        const t = mapa.tileEm(x, y);
        if (t !== mapa.tileMouse) {
            mapa.tileMouse = t;
            mostrarDica();
            mapa.precisa = true;
        }
        if (!arraste) return;
        if (arraste.modo === "clique" && Math.hypot(x - arraste.x0, y - arraste.y0) > 6 * mapa.dpr) arraste.modo = "camera";
        if (arraste.modo === "camera") {
            mapa.tx = arraste.tx + (x - arraste.x0);
            mapa.ty = arraste.ty + (y - arraste.y0);
            if (ui.seguir) ui.seguir = false;
            mapa.precisa = true;
        } else if (arraste.modo === "pintar" && t >= 0) {
            const agora = performance.now();
            if (t !== arraste.tile || agora - arraste.ultimo > 160) {
                const [tx, ty] = tileXY(t);
                aplicarFerramenta(tx, ty, true);
                arraste.tile = t;
                arraste.ultimo = agora;
            }
        }
    });
    const soltar = (e: PointerEvent) => {
        ponteiros.delete(e.pointerId);
        if (ponteiros.size < 2) pinca = null;
        if (!arraste || !ui.mundo) {
            arraste = null;
            return;
        }
        if (arraste.modo === "clique" && e.type === "pointerup") {
            const [x, y] = pos(e);
            const ex = mapa.exercitoEm(x, y), cid = ex >= 0 ? -1 : mapa.cidadeEm(x, y);
            const id = mapa.agenteEm(x, y);
            if (ex >= 0) selecionar({ tipo: "exercito", id: ex });
            else if (cid >= 0) selecionar({ tipo: "cidade", id: cid });
            else if (id >= 0) selecionar({ tipo: "agente", id });
            else {
                const t = mapa.tileEm(x, y);
                if (t >= 0) {
                    const [tx, ty] = tileXY(t);
                    selecionar({ tipo: "tile", x: tx, y: ty });
                } else selecionar(null);
            }
        }
        arraste = null;
    };
    cv.addEventListener("pointerup", soltar);
    cv.addEventListener("pointercancel", soltar);
    cv.addEventListener("pointerleave", () => {
        mapa.mouse.dentro = false;
        mapa.tileMouse = -1;
        mostrarDica();
        mapa.precisa = true;
    });
    cv.addEventListener("wheel", (e) => {
        if (!ui.mundo) return;
        e.preventDefault();
        const [x, y] = pos(e);
        mapa.zoom(Math.exp(-e.deltaY * (e.deltaMode === 1 ? 0.05 : 0.0016)), x, y);
    }, { passive: false });
    document.addEventListener("keydown", (e) => {
        if (e.key === " " && ui.tela === "sim" && !digitando(e)) espaco = true;
        teclado(e);
    });
    document.addEventListener("keyup", (e) => {
        if (e.key === " ") espaco = false;
    });
    const quadro = () => {
        if (ui.tela === "sim" && ui.mundo && (mapa.precisa || mapa.sujoRaster || ui.rodando || ui.seguir || (ui.sel && ui.sel.tipo !== "tile" && ui.sel.tipo !== "povo"))) mapa.desenhar();
        requestAnimationFrame(quadro);
    };
    requestAnimationFrame(quadro);
}

function digitando(e: Event) {
    const t = e.target as HTMLElement | null;
    return !!t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.tagName === "SELECT" || t.isContentEditable);
}

function teclado(e: KeyboardEvent) {
    if (ui.tela !== "sim" || !ui.mundo) return;
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") {
        e.preventDefault();
        salvar(true);
        return;
    }
    if (digitando(e) || e.ctrlKey || e.metaKey || e.altKey || $<HTMLDialogElement>("#sm-dialogo").open) return;
    const k = e.key.toLowerCase();
    const f = FERRAMENTAS.find((x) => x.tecla.toLowerCase() === k);
    if (f) {
        escolherFerramenta(f.id);
        return;
    }
    if (k === " ") {
        e.preventDefault();
        alternarPlay();
    } else if (k === "." || k === ">") pausarEPasso();
    else if (/^[1-6]$/.test(k)) tocar(VELOCIDADES[Number(k) - 1]);
    else if (k === "+" || k === "=") mapa.zoom(1.25, mapa.cv.width / 2, mapa.cv.height / 2);
    else if (k === "-" || k === "_") mapa.zoom(0.8, mapa.cv.width / 2, mapa.cv.height / 2);
    else if (k === "f") mapa.enquadrar();
    else if (k === "escape") selecionar(null);
}

function pausarEPasso() {
    if (ui.erro) return avisoRapido("A simulação está pausada por causa de um erro.", "erro");
    ui.motor.enviar({ t: "passo" });
    ui.sujo = true;
}

function mostrarDica() {
    const el = $("#sm-dica");
    const m = ui.mundo, t = mapa.tileMouse;
    if (!m || t < 0) {
        el.hidden = true;
        return;
    }
    const x = t % m.W, y = Math.floor(t / m.W);
    const b = BIOMAS[m.bioma[t]];
    const partes = [`${b.nome} (${x}, ${y})`];
    const c = ui.campos;
    if (c) {
        partes.push(`${c.temp[t]} °C`);
        if (b.K > 0) partes.push(`vegetação ${pct(clamp(c.veg[t] / 255 / b.K, 0, 1))}`);
        if (c.est[t] & 1) partes.push("pegando fogo");
        if (c.est[t] & 4) partes.push("rio seco");
        if (c.neve[t] > 25) partes.push("neve");
    }
    const dono = ui.terr && ui.terr[t] ? ui.civ?.cidades.find((q) => q[0] === ui.terr![t]) : undefined;
    if (dono) partes.push(`${ui.uso && ui.uso[t] ? NOMES_USO[ui.uso[t]].toLowerCase() + " de" : "terra de"} ${ui.civ!.nomes[dono[0]]} (${nomePovo(dono[4])})`);
    const alt = (m.elev[t] - m.nivelMar) * 6000;
    partes.push(alt >= 0 ? `${nf(alt)} m` : `${nf(-alt)} m de profundidade`);
    el.hidden = false;
    el.textContent = partes.join(" · ");
}

function montarCamadas() {
    const s = $<HTMLSelectElement>("#sm-camada");
    if (!s.options.length) for (const c of CAMADAS) s.append(h("option", { value: c.id, text: c.nome }));
    s.value = mapa.camada;
    s.onchange = () => {
        mapa.camada = s.value as Camada;
        mapa.sujoRaster = true;
        atualizarLegenda();
    };
    atualizarLegenda();
}

function atualizarLegenda() {
    const caixa = $("#sm-legenda");
    caixa.replaceChildren();
    if (mapa.camada === "populacao") {
        const s = h("select", { "aria-label": "Espécie do mapa de população" });
        s.append(h("option", { value: "-1", text: "Todas as espécies" }));
        for (const e of ordemEsp()) if (estaViva(e) || e === mapa.camadaEsp) s.append(h("option", { value: String(e), text: ui.especies[e].nome, selected: e === mapa.camadaEsp }));
        s.onchange = () => {
            mapa.camadaEsp = Number(s.value);
            mapa.sujoRaster = true;
        };
        caixa.append(s);
    }
    caixa.append(mapa.legenda());
    if (!ui.civ?.povos.length) return;
    const chave = (txt: string, v: boolean, f: (v: boolean) => void) => {
        const ck = h("input", { type: "checkbox", checked: v });
        ck.onchange = () => {
            f(ck.checked);
            mapa.precisa = true;
        };
        return h("label", { class: "sm-check" }, ck, h("span", { text: txt }));
    };
    caixa.append(chave("Nomes das cidades", mapa.verNomes, (v) => (mapa.verNomes = v)), chave("Rotas de comércio", mapa.verRotas, (v) => (mapa.verRotas = v)));
}

// ---------- Civilizações na tela ----------

type TipoCivil = "cidade" | "povo" | "pessoa" | "exercito";
type DetCidade = ReturnType<typeof detalheCidade>;
type DetPovo = ReturnType<typeof detalhePovo>;
type DetPessoa = ReturnType<typeof detalhePessoa>;
type DetExercito = ReturnType<typeof detalheExercito>;

const COR_PESSOAS = "#f9a8d4";
const NOMES_CULTURA: Record<keyof Cultura, string> = { guerra: "Guerra", comercio: "Comércio", fe: "Fé", saber: "Saber", tradicao: "Tradição" };
const NOMES_TRACOS: Record<keyof Tracos, string> = { ambicao: "Ambição", coragem: "Coragem", bondade: "Bondade", fe: "Fé", curiosidade: "Curiosidade", ganancia: "Ganância" };
const NOMES_NEC: Record<keyof Necessidades, string> = { seguranca: "Segurança", riqueza: "Riqueza", prestigio: "Prestígio", proposito: "Propósito" };
const NOMES_BENS: Record<string, string> = {
    comida: "Comida", madeira: "Madeira", pedra: "Pedra", metal: "Metal", bens: "Bens", saber: "Estudo", fe: "Templos", comercio: "Comércio",
    fazenda: "Plantações", pesca: "Pesca", pastoreio: "Rebanhos", coleta: "Coleta e caça",
};

function receberCivil(civ: ResumoCivil) {
    const antes = ui.civ;
    ui.civ = civ;
    // A legenda e as opções mostram povos e cidades: refaz quando a lista muda (sem atrapalhar quem está usando).
    const chave = (c: ResumoCivil | null) => (c ? `${c.povos.map((p) => p.nome + p.vivo).join()}|${mapa.camada === "politico" ? c.cidades.length : ""}|${c.religioes.length}|${c.linguas.length}` : "");
    if (chave(antes) !== chave(civ)) {
        if (!focoDentro("#sm-legenda")) atualizarLegenda();
        if (opc.ferramenta === "civilizacao" && !focoDentro("#sm-opcoes")) montarOpcoes();
    }
    mapa.sujoRaster = mapa.sujoRaster || mapa.camada === "politico" || mapa.camada === "religioes" || mapa.camada === "linguas";
}

/** Troca os filhos de um elemento sem perder o foco do teclado (os dados ao vivo são redesenhados o tempo todo). */
function trocarFilhos(el: HTMLElement, filhos: Node[]) {
    const ativo = document.activeElement as HTMLElement | null;
    const k = ativo && el.contains(ativo) ? [...el.querySelectorAll("button")].indexOf(ativo as HTMLButtonElement) : -1;
    el.replaceChildren(...filhos);
    if (k >= 0) el.querySelectorAll("button")[k]?.focus({ preventScroll: true });
}

function resumoPovo(id: number) {
    return ui.civ?.povos.find((p) => p.id === id);
}

function nomePovo(id: number) {
    return resumoPovo(id)?.nome ?? "povo desconhecido";
}

function linkAlvo(tipo: TipoCivil, id: number, txt: string) {
    return h("button", { class: "sm-link", type: "button", text: txt, onclick: () => selecionar({ tipo, id }) });
}

function linkPovo(id: number) {
    const p = resumoPovo(id);
    return h("span", null, h("span", { class: "sm-bolinha", style: { background: p ? corHex(p.cor) : "#788091" } }), linkAlvo("povo", id, p?.nome ?? "?"));
}

function irParaCidade(id: number) {
    const c = ui.civ?.cidades.find((q) => q[0] === id);
    if (!c) return avisoRapido("Essa cidade não existe mais.", "erro");
    mapa.centrarEm(c[1], c[2]);
}

function listaPovos(povos: ResumoPovo[]) {
    const ul = h("ul", { class: "sm-lista-esp" });
    for (const p of [...povos].sort((a, b) => b.pop - a.pop)) {
        ul.append(h("li", null, h("span", { class: "sm-bolinha", style: { background: corHex(p.cor) } }), h("span", { class: "sm-lista-nome" }, linkAlvo("povo", p.id, p.nome)),
            h("span", { class: "sm-valor", text: fmt(p.pop) }),
            h("span", { class: "sm-lista-detalhe", text: `${p.governo} · ${p.era} · ${p.cidades} ${p.cidades === 1 ? "cidade" : "cidades"}${p.guerras.length ? " · em guerra" : ""}` })));
    }
    return ul;
}

// ----- Ferramenta Civilização -----

function opcoesCivil(caixa: HTMLElement) {
    const o = opc.civilizacao;
    const vivos = (ui.civ?.povos ?? []).filter((p) => p.vivo);
    caixa.append(botoesModo([["povo", "Novo povo"], ["cidade", "Nova cidade"], ["pessoa", "Habitante"], ["abandonar", "Esvaziar cidade"]], o.modo, (m) => {
        o.modo = m;
        montarOpcoes();
    }));
    const texto = (rotulo: string, valor: string, dica: string, f: (v: string) => void) => {
        const i = h("input", { type: "text", maxLength: 40, value: valor, placeholder: dica });
        i.oninput = () => f(i.value);
        return h("label", { class: "sm-campo" }, h("span", { text: rotulo }), i);
    };
    const numero = (rotulo: string, valor: number, a: number, b: number, f: (v: number) => void) => {
        const i = h("input", { type: "number", min: a, max: b, step: 10, value: String(valor), class: "sm-num" });
        i.oninput = () => f(clamp(Math.round(Number(i.value) || a), a, b));
        return h("label", { class: "sm-campo" }, h("span", { text: rotulo }), i);
    };
    if (o.modo === "povo") {
        caixa.append(texto("Nome (opcional)", o.nome, "sorteado se ficar vazio", (v) => (o.nome = v)), numero("Pessoas", o.pop, 20, 5000, (v) => (o.pop = v)),
            h("p", { class: "sm-opcoes-dica", text: "Clique em terra firme. O povo começa como uma tribo na Idade da Pedra, com língua e valores próprios. Perto de água doce e de terra boa é mais fácil crescer." }));
    } else if (o.modo === "cidade") {
        if (!vivos.length) return void caixa.append(h("p", { class: "sm-opcoes-dica sm-sempre", text: "Ainda não há povos. Crie um primeiro." }));
        if (!vivos.some((p) => p.id === o.povo)) o.povo = vivos[0].id;
        const s = h("select", { "aria-label": "Povo" }, ...vivos.map((p) => h("option", { value: String(p.id), text: p.nome, selected: p.id === o.povo })));
        s.onchange = () => (o.povo = Number(s.value));
        caixa.append(h("label", { class: "sm-campo" }, h("span", { text: "Povo" }), s), numero("Pessoas", o.popCidade, 20, 20000, (v) => (o.popCidade = v)),
            h("p", { class: "sm-opcoes-dica", text: "Clique em terra sem dono ou na terra do próprio povo, longe de outras cidades." }));
    } else if (o.modo === "pessoa") {
        const s = h("select", { "aria-label": "Papel" }, ...Object.entries(PAPEIS).filter(([k]) => k !== "lider").map(([k, v]) => h("option", { value: k, text: v, selected: k === o.papel })));
        s.onchange = () => (o.papel = s.value);
        caixa.append(texto("Nome (opcional)", o.nomePessoa, "sorteado se ficar vazio", (v) => (o.nomePessoa = v)), h("label", { class: "sm-campo" }, h("span", { text: "Papel" }), s),
            h("p", { class: "sm-opcoes-dica", text: "Clique numa cidade (ou na terra dela). A pessoa ganha personalidade própria, que você pode mudar depois." }));
    } else {
        caixa.append(h("p", { class: "sm-opcoes-dica sm-sempre", text: "Clique numa cidade para esvaziá-la. Os moradores vão para outra cidade do mesmo povo; se não houver outra, o povo acaba." }));
    }
}

/** Cidade a até 2 tiles do ponto, ou a dona da terra. */
function cidadeNoTile(x: number, y: number) {
    const m = ui.mundo!;
    let melhor = -1, md = 2.5;
    for (const c of ui.civ?.cidades ?? []) {
        const d = Math.hypot(c[1] - x, c[2] - y);
        if (d < md) { md = d; melhor = c[0]; }
    }
    return melhor >= 0 ? melhor : ui.terr && ui.terr[y * m.W + x] ? ui.terr[y * m.W + x] : -1;
}

async function aplicarCivil(x: number, y: number) {
    const o = opc.civilizacao;
    if (o.modo === "povo") {
        cmd({ t: "novo-povo", x, y, nome: o.nome.trim() || undefined, pop: o.pop });
        o.nome = "";
        return;
    }
    if (o.modo === "cidade") {
        if (o.povo < 0) return avisoRapido("Crie um povo primeiro.", "erro");
        return cmd({ t: "nova-cidade", x, y, povo: o.povo, pop: o.popCidade });
    }
    const id = cidadeNoTile(x, y);
    if (id < 0) return avisoRapido("Clique numa cidade ou na terra dela.", "erro");
    if (o.modo === "pessoa") {
        cmd({ t: "pessoa", cidade: id, papel: o.papel, nome: o.nomePessoa.trim() || undefined });
        o.nomePessoa = "";
    } else await esvaziarCidade(id);
}

async function esvaziarCidade(id: number) {
    const nome = ui.civ?.nomes[id] ?? "a cidade";
    const r = await dialogo(`Esvaziar ${nome}?`, "A cidade deixa de existir e os moradores vão para outra cidade do mesmo povo. Se for a única, o povo acaba.", [], "Esvaziar", true);
    if (r) cmd({ t: "abandonar-cidade", id });
}

// ----- Aba Detalhes: cidade, povo, pessoa e exército -----

function topoCivil(titulo: string, cor: number[] | null, sub: Filho[], ver?: () => void) {
    return h("div", { class: "sm-insp-topo" }, h("h2", null, cor ? h("span", { class: "sm-bolinha", style: { background: corHex(cor) } }) : null, titulo),
        h("p", { class: "sm-insp-sub" }, ...sub),
        h("div", { class: "sm-acoes-peq" }, ver ? h("button", { class: "sm-btn sm-peq", text: "Ver no mapa", onclick: ver }) : null,
            h("button", { class: "sm-btn sm-peq", text: "Limpar seleção", title: "Esc", onclick: () => selecionar(null) })));
}

function inspCivil(tipo: TipoCivil, id: number): Node[] {
    const d = ui.insp;
    if (!d || d.tipo !== tipo || Number(d.id) !== id) return [h("p", { class: "sm-vazio-peq", text: "Carregando…" })];
    if (d.sumiu) {
        $("#sm-insp-editor").replaceChildren();
        const txt = { cidade: "Esta cidade não existe mais. O histórico conta o que aconteceu com ela.", povo: "Este povo não existe.", pessoa: "Esta pessoa já morreu e saiu dos registros.", exercito: "Este exército não existe mais: voltou para casa, venceu ou foi derrotado. Veja o histórico." }[tipo];
        return [h("p", { text: txt }), h("button", { class: "sm-btn sm-peq", text: "Limpar seleção", onclick: () => selecionar(null) })];
    }
    if (tipo === "cidade") return inspCidade(d as unknown as DetCidade);
    if (tipo === "povo") return inspPovo(d as unknown as DetPovo);
    if (tipo === "pessoa") return inspPessoa(d as unknown as DetPessoa);
    return inspExercito(d as unknown as DetExercito);
}

const cent = (v: number) => v / 100;

function inspCidade(d: DetCidade): Node[] {
    const p = resumoPovo(d.povo);
    const out: Node[] = [topoCivil(d.nome, p?.cor ?? null, [d.capital ? "Capital dos " : "Cidade dos ", linkAlvo("povo", d.povo, d.povoNome), ` · fundada em ${textoData(d.fundada)}`, d.origem ? ` pelos ${d.origem}` : ""], () => mapa.centrarEm(d.x, d.y))];
    const alertas = [d.cercada ? "Está cercada por um exército inimigo." : "", d.doenca > 2 ? `Peste: ${nf(d.doenca, 1)}% da população doente.` : "", d.fome > 15 ? "Falta comida." : ""].filter(Boolean);
    if (alertas.length) out.push(h("p", { class: "sm-alerta", text: alertas.join(" ") }));
    const dl = h("dl", { class: "sm-dados" });
    dl.append(...linhaDado("Pessoas", `${nf(d.pop)} (${d.especie.toLowerCase()})`), ...linhaDado("Moradia para", nf(d.moradia)), ...linhaDado("Soldados na cidade", nf(d.soldados)),
        ...linhaDado("Felicidade", barra(cent(d.felicidade), "#facc15")), ...linhaDado("Lealdade ao povo", barra(cent(d.lealdade), "#60a5fa")),
        ...linhaDado("Religião", d.religiao || "nenhuma"), ...linhaDado("Idioma", d.lingua || "-"));
    out.push(secao("Situação", dl));
    const t = h("table", { class: "sm-tabela" }, h("thead", null, h("tr", null, ...["Recurso", "Estoque", "Produção/dia", "Preço"].map((x) => h("th", { text: x })))));
    const tb = h("tbody");
    const feito = d.prod as Record<string, number>;
    const prod: Record<string, number> = { ...feito, comida: ["fazenda", "pesca", "pastoreio", "coleta", "caca"].reduce((s, k) => s + (feito[k] ?? 0), 0) };
    const precos = d.precos as Record<string, number>;
    for (const k of ["comida", "madeira", "pedra", "metal", "bens"] as const) tb.append(h("tr", null, h("td", { text: NOMES_BENS[k] }), h("td", { text: nf(d[k]) }), h("td", { text: prod[k] === undefined ? "-" : nf(prod[k], 1) }), h("td", { text: precos[k] === undefined ? "-" : nf(precos[k], 2) })));
    t.append(tb);
    out.push(secao("Economia", h("div", { class: "sm-tabela-rolagem" }, t)));
    const trab = Object.entries(d.trab as Record<string, number>).filter(([, v]) => v >= 1).sort((a, b) => b[1] - a[1]);
    if (trab.length) {
        const dt = h("dl", { class: "sm-dados" });
        for (const [k, v] of trab) dt.append(...linhaDado(NOMES_BENS[k] ?? k, nf(v)));
        out.push(secao("Trabalho", dt));
    }
    const u = d.uso;
    out.push(secao("Território", h("p", { class: "sm-genes-linha", text: `${nf(u.fazendas)} tiles de plantação, ${nf(u.minas)} de minas, ${nf(u.bairros)} de ruas e casas, ${nf(u.natural)} de natureza e ${nf(u.agua)} de água.` })));
    const ed = h("ul", { class: "sm-fichas" }, ...d.edificios.map((e) => h("li", { title: EDIFICIOS.find((x) => x.nome === e.nome)?.efeito, text: e.max > 1 ? `${e.nome} ${e.nivel}` : e.nome })));
    out.push(secao("Edifícios", d.edificios.length ? ed : h("p", { class: "sm-vazio-peq", text: "Só cabanas simples." }),
        d.obra ? h("p", { class: "sm-genes-linha", text: `Construindo: ${d.obra.nome} (${d.obra.progresso}%).` }) : null));
    if (d.rotas.length) out.push(secao("Comércio", h("ul", { class: "sm-lista-eventos" }, ...d.rotas.map((r) => h("li", null, h("span", null, linkAlvo("cidade", r.id, r.cidade), r.mar ? " (por mar)" : " (por terra)"), h("span", { class: "sm-valor", text: `${nf(r.valor)} por mês` }))))));
    if (d.crencas.length) out.push(secao("Crenças", h("dl", { class: "sm-dados" }, ...d.crencas.filter((c) => c.frac > 0.005).flatMap((c) => linhaDado(c.nome, barra(c.frac, corDe(ui.civ?.religioes, c.id)))))));
    out.push(secao("Moradores conhecidos", listaPessoas(d.pessoas.map((x) => ({ ...x, vivo: true })))));
    return out;
}

function corDe(lista: { id: number; cor: number[] }[] | undefined, id: number) {
    const x = lista?.find((q) => q.id === id);
    return x ? corHex(x.cor) : "#788091";
}

function listaPessoas(ps: { id: number; nome: string; papel: string; vivo: boolean }[]) {
    if (!ps.length) return h("p", { class: "sm-vazio-peq", text: "Ninguém de destaque agora." });
    return h("ul", { class: "sm-lista-eventos" }, ...ps.map((x) => h("li", null, linkAlvo("pessoa", x.id, x.nome), h("span", { class: "sm-valor", text: maiuscula(x.papel) + (x.vivo ? "" : " †") }))));
}

function inspPovo(d: DetPovo): Node[] {
    const sub = d.vivo ? `${d.governoNome} · ${d.era} · desde ${textoData(d.fundado)}` : `Caiu em ${textoData(d.caiu)}: ${d.causa}`;
    const out: Node[] = [topoCivil(d.nome, d.cor, [`${d.especie} · `, sub, d.origem ? ` · separou-se dos ${d.origem}` : ""], d.vivo ? () => irParaCidade(d.capital) : undefined)];
    const cultura = h("dl", { class: "sm-dados" }, ...Object.entries(d.cultura).flatMap(([k, v]) => linhaDado(NOMES_CULTURA[k as keyof Cultura] ?? k, barra(cent(Number(v)), "#a78bfa"))));
    if (d.vivo) {
        const dl = h("dl", { class: "sm-dados" });
        dl.append(...linhaDado("Pessoas", `${nf(d.pop)} (máximo ${nf(d.picoPop)})`));
        dl.append(...linhaDado("Quem governa", d.lider ? h("span", null, `${d.lider.titulo} `, linkAlvo("pessoa", d.lider.id, d.lider.nome), `, ${d.lider.idade} anos`) : "ninguém"));
        if (d.dinastia) dl.append(...linhaDado("Dinastia", d.dinastia));
        dl.append(...linhaDado("Estabilidade", barra(cent(d.estabilidade), d.estabilidade < 35 ? "#f87171" : "#4ade80"), "Baixa por muito tempo leva a revoluções e cidades que se separam."),
            ...linhaDado("Cansaço da guerra", barra(cent(d.cansaco), "#fb923c")), ...linhaDado("Tesouro", `${nf(d.tesouro)} moedas`), ...linhaDado("Força militar", nf(d.poder)),
            ...linhaDado("Religião oficial", d.religiaoNome || "nenhuma"), ...linhaDado("Idioma", d.lingua || "-"), ...linhaDado("Cidades conquistadas / perdidas", `${nf(d.conquistas)} / ${nf(d.derrotas)}`));
        out.push(secao("Situação", dl));
        out.push(secao("Relações", d.relacoes.length ? h("div", { class: "sm-relacoes" }, ...d.relacoes.filter((r) => resumoPovo(r.id)?.vivo).map((r) => linhaRelacao(d.id, r))) : h("p", { class: "sm-vazio-peq", text: "Ainda não conhecem nenhum outro povo." })));
        if (d.exercitos.length) out.push(secao("Exércitos em campanha", h("ul", { class: "sm-lista-eventos" }, ...d.exercitos.map((e) => h("li", null, linkAlvo("exercito", e.id, `${nf(e.soldados)} soldados`), h("span", { class: "sm-valor", text: e.alvo ? `rumo a ${e.alvo}` : "" }))))));
        out.push(secao("Cidades", h("ul", { class: "sm-lista-eventos" }, ...d.cidades.map((c) => h("li", null, linkAlvo("cidade", c.id, (c.id === d.capital ? "★ " : "") + c.nome), h("span", { class: "sm-valor", text: nf(c.pop) }))))));
    }
    const tec = h("ul", { class: "sm-fichas" });
    for (const t of TECNOLOGIAS) {
        const tem = d.tec.includes(t.id), pode = d.vivo && !tem && t.requer.every((r) => d.tec.includes(r));
        const dica = `${ERAS[t.era]}. ${t.efeito}`;
        if (tem) tec.append(h("li", { class: "sm-tem", title: dica, text: t.nome }));
        else if (pode) tec.append(h("li", null, h("button", { type: "button", title: `${dica} Clique para ensinar.`, text: `+ ${t.nome}`, onclick: () => cmd({ t: "povo", id: d.id, tec: t.id }) })));
        else tec.append(h("li", { class: "sm-falta", title: `${dica} Precisa de: ${t.requer.map((r) => TECNOLOGIAS.find((x) => x.id === r)?.nome ?? r).join(", ")}.`, text: t.nome }));
    }
    out.push(secao(`Tecnologias (${d.tec.length} de ${TECNOLOGIAS.length})`, d.vivo && d.pesquisando ? h("p", { class: "sm-genes-linha", text: `Pesquisando ${d.pesquisando.nome}: ${d.pesquisando.progresso}%. As que têm + podem ser ensinadas por você com um clique.` }) : null, tec));
    out.push(secao("Cultura", cultura));
    out.push(secao("Pessoas de destaque", listaPessoas(d.pessoas)));
    out.push(secao("Crônica", d.marcos.length ? h("ol", { class: "sm-hist" }, ...[...d.marcos].reverse().map((k) => h("li", { class: "sm-hist-item sm-tipo-" + k.tipo }, h("div", { class: "sm-hist-cab" }, h("span", { class: "sm-hist-tipo", text: NOMES_TIPOS[k.tipo] ?? k.tipo }), h("time", { text: textoData(k.p) })), h("p", { text: k.txt })))) : h("p", { class: "sm-vazio-peq", text: "Nada marcante ainda." })));
    return out;
}

function linhaRelacao(eu: number, r: DetPovo["relacoes"][number]) {
    const estado = r.guerra ? "em guerra" : r.aliado ? "aliados" : r.tregua ? "trégua" : r.valor > 30 ? "amigos" : r.valor < -30 ? "rivais" : "neutros";
    const acao = (txt: string, a: "guerra" | "paz" | "alianca" | "romper") => h("button", { type: "button", class: "sm-btn sm-peq" + (a === "guerra" ? " sm-perigo" : ""), text: txt, onclick: () => cmd({ t: "diplomacia", a: eu, b: r.id, acao: a }) });
    return h("div", { class: "sm-pop-regiao" }, h("div", { class: "sm-pop-cab" }, linkPovo(r.id), h("span", { class: "sm-valor " + (r.valor >= 0 ? "sm-sobe" : "sm-desce"), text: `${estado} (${r.valor > 0 ? "+" : ""}${r.valor})` })),
        h("div", { class: "sm-acoes-peq" }, ...(r.guerra ? [acao("Fazer as pazes", "paz")] : [r.aliado ? acao("Romper aliança", "romper") : acao("Aliança", "alianca"), acao("Guerra", "guerra")])));
}

function inspPessoa(d: DetPessoa): Node[] {
    const p = resumoPovo(d.povo);
    if (!d.vivo) $("#sm-insp-editor").replaceChildren();
    const out: Node[] = [topoCivil(`${d.nome} ${d.familia}`.trim(), p?.cor ?? null, [`${d.papelNome} · `, linkAlvo("povo", d.povo, d.povoNome), d.vivo ? ` · ${d.idade} anos` : ` · morreu com ${d.idade} anos, em ${textoData(d.morte)}${d.causa ? ` (${d.causa})` : ""}`],
        d.x !== undefined && d.y !== undefined ? () => mapa.centrarEm(d.x!, d.y!) : undefined)];
    const dl = h("dl", { class: "sm-dados" });
    if (d.cidadeNome) dl.append(...linhaDado(d.vivo ? "Vive em" : "Viveu em", linkAlvo("cidade", d.cidade, d.cidadeNome)));
    dl.append(...linhaDado("Prestígio", nf(d.prestigio, 1)));
    out.push(secao("Vida", dl));
    out.push(secao("Personalidade", h("dl", { class: "sm-dados" }, ...Object.entries(d.tracos).flatMap(([k, v]) => linhaDado(NOMES_TRACOS[k as keyof Tracos] ?? k, barra(cent(Number(v)), "#a78bfa"))))));
    if (d.vivo) out.push(secao("Necessidades", h("dl", { class: "sm-dados" }, ...Object.entries(d.nec).flatMap(([k, v]) => linhaDado(NOMES_NEC[k as keyof Necessidades] ?? k, barra(cent(Number(v)), Number(v) < 30 ? "#f87171" : "#4ade80"))))));
    out.push(secao("O que fez", d.feitos.length ? h("ol", { class: "sm-hist" }, ...[...d.feitos].reverse().map((f) => h("li", { class: "sm-hist-item" }, h("div", { class: "sm-hist-cab" }, h("time", { text: textoData(f.p) })), h("p", { text: f.txt })))) : h("p", { class: "sm-vazio-peq", text: "Nada marcante ainda." })));
    return out;
}

function inspExercito(d: DetExercito): Node[] {
    const dl = h("dl", { class: "sm-dados" });
    dl.append(...linhaDado("Soldados", nf(d.soldados)), ...linhaDado("Moral", barra(cent(d.moral), "#facc15")), ...linhaDado("Fazendo agora", d.estado), ...linhaDado("Alvo", d.alvo || "-"),
        ...linhaDado("Saiu de", d.origem || "-"), ...linhaDado("General", d.general ? linkAlvo("pessoa", d.general.id, d.general.nome) : "nenhum"), ...linhaDado("Força das armas", `x${nf(d.forca, 1)}`), ...linhaDado("Em campanha há", `${nf(d.dias)} dias`));
    return [topoCivil(`Exército dos ${d.povoNome}`, resumoPovo(d.povo)?.cor ?? null, [linkAlvo("povo", d.povo, d.povoNome)], () => mapa.centrarEm(d.x, d.y)), secao("Campanha", dl)];
}

// ----- Editores (ficam embaixo dos dados ao vivo e não são refeitos enquanto você digita) -----

function montarEditorCivil(tipo: TipoCivil, id: number) {
    if (tipo === "exercito") return;
    const chave = `${tipo}${id}`;
    const tentar = () => {
        const d = ui.insp;
        if (!d || d.tipo !== tipo || Number(d.id) !== id) return false;
        if (d.sumiu || d.vivo === false) return true;
        const caixa = $("#sm-insp-editor");
        if (tipo === "cidade") editorCidade(caixa, d as unknown as DetCidade);
        else if (tipo === "povo") editorPovo(caixa, d as unknown as DetPovo);
        else editorPessoa(caixa, d as unknown as DetPessoa);
        return true;
    };
    if (tentar()) return;
    const t = setInterval(() => {
        if (painel.chaveInfo !== chave || tentar()) clearInterval(t);
    }, 100);
}

function campoEditor(rotulo: string, el: HTMLElement) {
    return h("label", { class: "sm-campo sm-campo-linha" }, h("span", { text: rotulo }), el);
}

/** Refaz os editores com os valores novos depois de um comando. */
function recarregarEditor() {
    setTimeout(() => {
        const s = ui.sel;
        if (s && s.tipo !== "tile" && s.tipo !== "agente") montarEditorCivil(s.tipo, s.id);
    }, 500);
}

function editorCidade(caixa: HTMLElement, d: DetCidade) {
    const nome = h("input", { type: "text", maxLength: 30, value: d.nome });
    const nums: Record<string, HTMLInputElement> = {};
    const form = h("form", { class: "sm-genes-form" }, campoEditor("Nome", nome));
    for (const [k, rot] of [["pop", "Pessoas"], ["comida", "Comida"], ["madeira", "Madeira"], ["pedra", "Pedra"], ["metal", "Metal"], ["bens", "Bens"]] as const) {
        nums[k] = h("input", { type: "number", min: 0, step: 1, value: String(d[k]), class: "sm-num" });
        form.append(campoEditor(rot, nums[k]));
    }
    const povo = h("select", null, ...(ui.civ?.povos ?? []).filter((p) => p.vivo).map((p) => h("option", { value: String(p.id), text: p.nome, selected: p.id === d.povo })));
    form.append(campoEditor("Dono", povo), h("button", { type: "submit", class: "sm-btn sm-peq sm-principal", text: "Aplicar mudanças" }));
    form.onsubmit = (e) => {
        e.preventDefault();
        // Só vai o que você mudou: o resto continua andando com a simulação.
        const mudar: Record<string, unknown> = {};
        if (nome.value.trim() !== d.nome) mudar.nome = nome.value;
        for (const [k, i] of Object.entries(nums)) if (i.value !== "" && Number(i.value) !== d[k as "pop"]) mudar[k] = Number(i.value);
        if (Number(povo.value) !== d.povo) mudar.povo = Number(povo.value);
        if (!Object.keys(mudar).length) return avisoRapido("Nada foi mudado.");
        cmd({ t: "cidade", id: d.id, ...mudar } as Comando);
        recarregarEditor();
    };
    caixa.replaceChildren(secao("Ações", h("div", { class: "sm-acoes-peq" },
        h("button", { type: "button", class: "sm-btn sm-peq", text: "Acabar com peste e fome", onclick: () => cmd({ t: "cidade", id: d.id, curar: true }) }),
        h("button", { type: "button", class: "sm-btn sm-peq sm-perigo", text: "Começar uma peste", onclick: () => cmd({ t: "cidade", id: d.id, peste: true }) }),
        h("button", { type: "button", class: "sm-btn sm-peq sm-perigo", text: "Esvaziar a cidade", onclick: () => esvaziarCidade(d.id) }))), secao("Mudar a cidade", form));
}

function editorPovo(caixa: HTMLElement, d: DetPovo) {
    const nome = h("input", { type: "text", maxLength: 40, value: d.nome });
    const gov = h("select", null, ...Object.entries(GOVERNOS).map(([k, g]) => h("option", { value: k, text: g.nome, title: g.descricao, selected: k === d.governo })));
    const rel = h("select", null, h("option", { value: "-1", text: "Nenhuma", selected: d.religiao < 0 }), ...(ui.civ?.religioes ?? []).filter((r) => r.extinta < 0).map((r) => h("option", { value: String(r.id), text: r.nome, selected: r.id === d.religiao })));
    const tes = h("input", { type: "number", step: 1, value: String(d.tesouro), class: "sm-num" });
    const form = h("form", { class: "sm-genes-form" }, campoEditor("Nome", nome), campoEditor("Governo", gov), campoEditor("Religião oficial", rel), campoEditor("Tesouro", tes));
    const cult: Partial<Cultura> = {};
    for (const k of Object.keys(NOMES_CULTURA) as (keyof Cultura)[]) form.append(deslizante(NOMES_CULTURA[k], 0, 1, 0.01, Number(d.cultura[k]) / 100, pct, (v) => (cult[k] = v)));
    form.append(h("button", { type: "submit", class: "sm-btn sm-peq sm-principal", text: "Aplicar mudanças" }));
    form.onsubmit = (e) => {
        e.preventDefault();
        const mudar: Record<string, unknown> = {};
        if (nome.value.trim() !== d.nome) mudar.nome = nome.value;
        if (gov.value !== d.governo) mudar.governo = gov.value;
        if (Number(rel.value) !== d.religiao) mudar.religiao = Number(rel.value);
        if (tes.value !== "" && Number(tes.value) !== d.tesouro) mudar.tesouro = Number(tes.value);
        if (Object.keys(cult).length) mudar.cultura = { ...cult };
        if (!Object.keys(mudar).length) return avisoRapido("Nada foi mudado.");
        cmd({ t: "povo", id: d.id, ...mudar } as Comando);
        recarregarEditor();
    };
    caixa.replaceChildren(secao("Mudar o povo", form));
}

function editorPessoa(caixa: HTMLElement, d: DetPessoa) {
    const nome = h("input", { type: "text", maxLength: 40, value: `${d.nome} ${d.familia}`.trim() });
    const papel = h("select", null, ...Object.entries(PAPEIS).map(([k, v]) => h("option", { value: k, text: k === "lider" ? "Governar o povo" : v, selected: k === d.papel })));
    const form = h("form", { class: "sm-genes-form" }, campoEditor("Nome", nome), campoEditor("Papel", papel));
    const tr: Partial<Tracos> = {};
    for (const k of Object.keys(NOMES_TRACOS) as (keyof Tracos)[]) form.append(deslizante(NOMES_TRACOS[k], 0, 1, 0.01, Number(d.tracos[k]) / 100, pct, (v) => (tr[k] = v)));
    form.append(h("button", { type: "submit", class: "sm-btn sm-peq sm-principal", text: "Aplicar mudanças" }));
    form.onsubmit = (e) => {
        e.preventDefault();
        const mudar: Record<string, unknown> = {};
        if (nome.value.trim() && nome.value.trim() !== `${d.nome} ${d.familia}`.trim()) mudar.nome = nome.value;
        if (papel.value !== d.papel) mudar.papel = papel.value;
        if (Object.keys(tr).length) mudar.tracos = { ...tr };
        if (!Object.keys(mudar).length) return avisoRapido("Nada foi mudado.");
        cmd({ t: "editar-pessoa", id: d.id, ...mudar } as Comando);
        avisoRapido("Mudança feita.", "ok");
        recarregarEditor();
    };
    caixa.replaceChildren(secao("Mudar a pessoa", form, h("div", { class: "sm-acoes-peq" }, h("button", { type: "button", class: "sm-btn sm-peq sm-perigo", text: "Tirar a vida", onclick: () => cmd({ t: "editar-pessoa", id: d.id, morrer: true }) }))));
}

// ----- Aba Povos -----

function renderPovos() {
    const el = $("#sm-aba-povos");
    const civ = ui.civ;
    if (!civ || !civ.povos.length) {
        trocarFilhos(el, [h("h2", { text: "Nenhum povo ainda" }), h("p", { class: "sm-genes-linha", text: "Crie um com a ferramenta Civilização e clique em terra firme. Ele começa como uma tribo e cresce sozinho: funda cidades, aprende, negocia e briga conforme a terra, o clima e os vizinhos." }),
        h("button", {
            class: "sm-btn sm-principal", text: "Criar um povo", onclick: () => {
                opc.civilizacao.modo = "povo";
                escolherFerramenta("civilizacao");
            }
        })]);
        return;
    }
    const vivos = civ.povos.filter((p) => p.vivo), mortos = civ.povos.filter((p) => !p.vivo).sort((a, b) => b.caiu - a.caiu);
    const out: Node[] = [h("p", { class: "sm-insp-sub", text: `${nf(civ.humanos)} pessoas, ${nf(vivos.length)} ${vivos.length === 1 ? "povo" : "povos"}, ${nf(civ.cidades.length)} cidades, ${nf(civ.rotas.length)} rotas de comércio.` })];
    out.push(secao("Povos", vivos.length ? listaPovos(vivos) : h("p", { class: "sm-vazio-peq", text: "Todos os povos caíram." })));
    const guerras: Node[] = [], aliancas: Node[] = [];
    for (const p of vivos) {
        for (const o of p.guerras) if (o > p.id) guerras.push(h("li", null, h("span", null, linkPovo(p.id), " contra ", linkPovo(o))));
        for (const o of p.aliados) if (o > p.id) aliancas.push(h("li", null, h("span", null, linkPovo(p.id), " e ", linkPovo(o))));
    }
    out.push(secao("Guerras", guerras.length ? h("ul", { class: "sm-lista-eventos" }, ...guerras) : h("p", { class: "sm-vazio-peq", text: "O mundo está em paz." })));
    if (aliancas.length) out.push(secao("Alianças", h("ul", { class: "sm-lista-eventos" }, ...aliancas)));
    const seguidores = (col: number, id: number) => civ.cidades.reduce((s, c) => s + (c[col] === id ? c[3] : 0), 0);
    const bloco = (titulo: string, lista: { id: number; nome: string; cor: number[]; extinta: number }[], col: number, det: (x: number) => string, camada: Camada) => {
        const vivas = lista.filter((x) => x.extinta < 0).map((x) => ({ x, n: seguidores(col, x.id) })).sort((a, b) => b.n - a.n);
        if (!lista.length) return;
        const ul = h("ul", { class: "sm-lista-esp" }, ...vivas.map(({ x, n }) => h("li", null, h("span", { class: "sm-bolinha", style: { background: corHex(x.cor) } }), h("span", { class: "sm-lista-nome", text: x.nome }), h("span", { class: "sm-valor", text: fmt(n) }), h("span", { class: "sm-lista-detalhe", text: det(x.id) }))));
        const acabaram = lista.length - vivas.length;
        out.push(secao(titulo, ul, acabaram ? h("p", { class: "sm-genes-linha", text: `Já desapareceram: ${lista.filter((x) => x.extinta >= 0).slice(-12).map((x) => x.nome).join(", ")}${acabaram > 12 ? ` e mais ${acabaram - 12}` : ""}.` }) : null,
            h("button", { class: "sm-link", text: "Ver no mapa", onclick: () => trocarCamada(camada) })));
    };
    bloco("Religiões (pessoas nas cidades onde é a maior)", civ.religioes, 5, (id) => {
        const r = civ.religioes.find((q) => q.id === id)!;
        const mae = civ.religioes.find((q) => q.id === r.origem);
        return `Dedicada ${("a " + r.culto).replace(/^a a /, "à ").replace(/^a o/, "ao")} · nasceu em ${textoData(r.criada)}${mae ? `, separada de ${mae.nome}` : ` entre os ${nomePovo(r.fundador)}`}`;
    }, "religioes");
    bloco("Idiomas", civ.linguas, 6, (id) => {
        const l = civ.linguas.find((q) => q.id === id)!;
        const mae = civ.linguas.find((q) => q.id === l.origem);
        return mae ? `Veio do idioma ${mae.nome}` : "Idioma original";
    }, "linguas");
    if (mortos.length) out.push(secao("Povos que caíram", h("ul", { class: "sm-lista-esp" }, ...mortos.slice(0, 40).map((p) => h("li", null, h("span", { class: "sm-bolinha", style: { background: corHex(p.cor) } }), h("span", { class: "sm-lista-nome" }, linkAlvo("povo", p.id, p.nome)),
        h("span", { class: "sm-valor", text: `máx. ${fmt(p.picoPop)}` }), h("span", { class: "sm-lista-detalhe", text: `${textoData(p.fundado)} a ${textoData(p.caiu)}: ${p.causa}` }))))));
    trocarFilhos(el, [...out, h("div", { class: "sm-acoes-peq" }, h("button", { class: "sm-btn sm-peq", text: "Mapa político", onclick: () => trocarCamada("politico") }),
        h("button", {
            class: "sm-btn sm-peq", text: "História dos povos", onclick: () => {
                opHist.tipo = "civ";
                painel.trocar("historico");
            }
        }))]);
}

function trocarCamada(c: Camada) {
    mapa.camada = c;
    $<HTMLSelectElement>("#sm-camada").value = c;
    mapa.sujoRaster = true;
    mapa.precisa = true;
    atualizarLegenda();
}

function graficoPovos(am: Amostra[]) {
    const pico = new Map<number, number>();
    for (const a of am) for (const [id, n] of a.povos ?? []) pico.set(id, Math.max(pico.get(id) ?? 0, n));
    const ids = [...pico].sort((a, b) => b[1] - a[1]).slice(0, 8).map(([id]) => id);
    const series: Serie[] = [{ nome: "Todas as pessoas", cor: "#f8fafc", v: am.map((a) => a.hum ?? 0) }];
    const valores = am.map((a) => new Map(a.povos ?? []));
    for (const id of ids) series.push({ nome: nomePovo(id), cor: corDe(ui.civ?.povos, id), v: valores.map((v) => v.get(id) ?? 0) });
    $("#sm-g-povos-leg").replaceChildren(...series.map((s) => h("span", null, h("span", { class: "sm-bolinha", style: { background: s.cor } }), s.nome)), pico.size > 8 ? h("span", { text: `(os 8 maiores de ${pico.size})` }) : "");
    desenharGrafico($<HTMLCanvasElement>("#sm-g-povos"), { xs: am.map((a) => a.p), log: opGraf.log, hover: -1, fmtY: (v) => fmt(v), series });
}

// ---------- Painel lateral ----------

type Aba = "info" | "graficos" | "historico" | "especies" | "povos" | "regras" | "ajuda";

const NOMES_TIPOS: Record<string, string> = {
    mundo: "Mundo", clima: "Clima", evolucao: "Evolução", desastre: "Desastre", doenca: "Doença", populacao: "População", especie: "Espécie",
    extincao: "Extinção", bioma: "Bioma", migracao: "Migração", intervencao: "Intervenção", erro: "Erro",
    civilizacao: "Civilização", cidade: "Cidade", guerra: "Guerra", diplomacia: "Diplomacia", politica: "Política",
    religiao: "Religião", cultura: "Cultura", tecnologia: "Tecnologia", economia: "Economia", pessoa: "Pessoa",
};

/** Tipos de acontecimento que contam a história dos povos. */
const TIPOS_CIVIS = new Set(["civilizacao", "cidade", "guerra", "diplomacia", "politica", "religiao", "cultura", "tecnologia", "economia", "pessoa"]);

const painel = {
    aba: "info" as Aba,
    ultimo: 0,
    ultimoGrafico: 0,
    chaveInfo: "",
    montadoGraficos: false,
    montadoHistorico: false,
    montadoEspecies: false,
    editando: null as string | null,
    /** Um botão do painel está sendo apertado: não troca o conteúdo, senão o clique se perde. */
    apertado: false,

    trocar(aba: Aba) {
        this.aba = aba;
        for (const b of document.querySelectorAll<HTMLButtonElement>(".sm-aba")) {
            const ativo = b.dataset.aba === aba;
            b.classList.toggle("sm-ativo", ativo);
            b.setAttribute("aria-selected", String(ativo));
        }
        for (const s of document.querySelectorAll<HTMLElement>(".sm-aba-conteudo")) s.hidden = s.id !== "sm-aba-" + aba;
        this.chaveInfo = "";
        this.montadoGraficos = false;
        this.montadoHistorico = false;
        this.montadoEspecies = false;
        this.atualizar(true);
    },

    /** Chamado a cada quadro do motor: atualiza o painel aberto sem atrapalhar quem está digitando. */
    vivo(novosRegistros: boolean, regrasMudaram: boolean) {
        const agora = performance.now();
        if (this.aba === "historico" && novosRegistros) renderHistorico();
        if (this.aba === "regras" && regrasMudaram && !focoDentro("#sm-aba-regras")) renderRegras();
        if (agora - this.ultimo < 300 || this.apertado) return;
        this.ultimo = agora;
        if (this.aba === "info") renderInfo();
        else if (this.aba === "graficos" && agora - this.ultimoGrafico > 700) {
            this.ultimoGrafico = agora;
            renderGraficos();
        } else if (this.aba === "povos") renderPovos();
        else if (this.aba === "especies" && !this.editando && !focoDentro("#sm-especies-lista") && agora - this.ultimoGrafico > 900) {
            this.ultimoGrafico = agora;
            renderEspecies();
        }
    },

    atualizar(forcar: boolean) {
        if (!ui.mundo) return;
        if (forcar) this.chaveInfo = "";
        switch (this.aba) {
            case "info": renderInfo(); break;
            case "graficos": renderGraficos(); break;
            case "historico": renderHistorico(); break;
            case "especies": renderEspecies(); break;
            case "povos": renderPovos(); break;
            case "regras": renderRegras(); break;
        }
    },
};

function focoDentro(sel: string) {
    const el = document.querySelector(sel);
    const a = document.activeElement;
    return !!el && !!a && el.contains(a) && (a.tagName === "INPUT" || a.tagName === "SELECT" || a.tagName === "TEXTAREA");
}

function linhaDado(rotulo: string, valor: Filho, dica?: string) {
    return [h("dt", { text: rotulo, title: dica }), h("dd", null, valor)];
}

function barra(v: number, cor: string) {
    return h("span", { class: "sm-barra-valor" }, h("span", { class: "sm-barra-cheia", style: { width: pct(clamp(v, 0, 1)), background: cor } }), h("span", { text: pct(clamp(v, 0, 1)) }));
}

function secao(titulo: string, ...filhos: Filho[]) {
    return h("section", { class: "sm-secao" }, h("h3", { text: titulo }), ...filhos);
}

// ----- Aba Inspecionar -----

function renderInfo() {
    const el = $("#sm-aba-info");
    const s = ui.sel;
    const chave = !s ? "mundo" : s.tipo === "tile" ? `t${s.x},${s.y}` : `${s.tipo[0] === "a" ? "a" : s.tipo}${s.id}`;
    if (chave !== painel.chaveInfo) {
        painel.chaveInfo = chave;
        el.replaceChildren(h("div", { id: "sm-insp-vivo" }), h("div", { id: "sm-insp-editor" }));
        if (s?.tipo === "agente") montarEditorAgente(s.id);
        else if (s && s.tipo !== "tile") montarEditorCivil(s.tipo, s.id);
    }
    const vivo = $("#sm-insp-vivo", el);
    trocarFilhos(vivo, !s ? resumoMundo() : s.tipo === "tile" ? inspTile() : s.tipo === "agente" ? inspAgente() : inspCivil(s.tipo, s.id));
}

function resumoMundo(): Node[] {
    const m = ui.mundo!;
    const d = dataDe(ui.passo);
    const out: Node[] = [];
    out.push(h("div", { class: "sm-insp-topo" }, h("h2", { text: m.nome }), m.descricao ? h("p", { class: "sm-insp-sub", text: m.descricao }) : null));
    out.push(h("p", { class: "sm-dica-uso", text: "Use a ferramenta Selecionar (V) e clique num tile, animal, cidade ou exército para ver os dados aqui." }));
    let total = 0;
    const lista = h("ul", { class: "sm-lista-esp" });
    let vivas = 0;
    ordemEsp().forEach((e) => {
        const r = ui.resumo[e], esp = ui.especies[e];
        if (!r || popEsp(e) < 0.5) return;
        const n = r.ind + r.agr;
        total += n;
        if (vivas++ >= 15) return;
        const situacao = `${nomeDieta(esp.dieta)}, ${pesoTexto(esp.massa)}${esp.sapiente >= 0 ? " · inteligente" : ""}`;
        lista.append(h("li", null, h("span", { class: "sm-bolinha", style: { background: esp.cor } }),
            h("span", { class: "sm-lista-nome", text: esp.plural }), h("span", { class: "sm-valor", text: fmt(n) }), h("span", { class: "sm-lista-detalhe", text: situacao })));
    });
    if (!vivas) lista.append(h("li", { class: "sm-vazio-peq", text: "Nenhum animal vivo." }));
    out.push(secao(`Animais (${fmt(total)}, ${nf(vivas)} ${vivas === 1 ? "espécie" : "espécies"})`, lista,
        h("button", { class: "sm-link", text: vivas > 15 ? `Ver todas as ${nf(vivas)} espécies e a árvore da vida` : "Ver a árvore da vida", onclick: () => painel.trocar("especies") })));
    if (ui.civ?.povos.length) out.push(secao(`Povos (${fmt(ui.civ.humanos)} pessoas)`, listaPovos(ui.civ.povos.filter((p) => p.vivo)),
        h("button", { class: "sm-btn sm-peq", text: "Ver tudo na aba Povos", onclick: () => painel.trocar("povos") })));
    const ult = ui.diario[ui.diario.length - 1];
    const dl = h("dl", { class: "sm-dados" });
    dl.append(...linhaDado("Data", textoData(ui.passo)));
    dl.append(...linhaDado("Ano do mundo", `${d.ano} (dia ${d.diaAno + 1} de ${DIAS_ANO})`));
    if (ult) {
        dl.append(...linhaDado("Vegetação média", pct(ult.veg), "Média da terra firme, de 0 a 100% da biomassa máxima de um tile."));
        dl.append(...linhaDado("Temperatura média", `${nf(ult.temp, 1)} °C`));
        dl.append(...linhaDado("Umidade média do solo", pct(ult.umid)));
    }
    if (Math.abs(ui.clima.anomalia) > 0.05) dl.append(...linhaDado("Anomalia do clima", `${ui.clima.anomalia > 0 ? "+" : ""}${nf(ui.clima.anomalia, 1)} °C`, "Variação natural do clima de ano para ano."));
    if (ui.clima.inverno > 0.05) dl.append(...linhaDado("Inverno de impacto", `-${nf(ui.clima.inverno, 1)} °C`, "Poeira de um meteoro esfriando o mundo."));
    if (ui.regras.tempGlobal) dl.append(...linhaDado("Mudança climática (regra)", `${ui.regras.tempGlobal > 0 ? "+" : ""}${nf(ui.regras.tempGlobal, 1)} °C`));
    out.push(secao("Ambiente", dl));
    const evs = h("ul", { class: "sm-lista-eventos" });
    for (const ev of ui.eventos) {
        const t = EVENTOS.find((x) => x.id === ev.tipo);
        evs.append(h("li", null, h("span", { text: `${t?.nome ?? (ev.tipo === "impacto" ? "Inverno de impacto" : ev.tipo)} · faltam ${nf(Math.max(0, ev.fim - Math.floor(ui.passo / PASSOS_DIA)))} dias` }),
            h("button", { class: "sm-link", text: "ver", onclick: () => mapa.centrarEm(ev.x, ev.y) })));
    }
    if (ui.incendio.ativo) evs.append(h("li", null, h("span", { text: `Incêndio queimando (${nf(ui.incendio.queimando)} tiles em chamas agora, ${nf(ui.incendio.area)} já queimados)` }),
        h("button", { class: "sm-link", text: "ver", onclick: () => mapa.centrarEm(ui.incendio.x, ui.incendio.y) })));
    out.push(secao("Acontecimentos em andamento", evs.children.length ? evs : h("p", { class: "sm-vazio-peq", text: "Nenhum agora." })));
    const sobre = h("dl", { class: "sm-dados" });
    sobre.append(...linhaDado("Semente", m.config.semente));
    sobre.append(...linhaDado("Tamanho", `${m.W} x ${m.H} tiles (${m.CW * m.CH} regiões)`));
    sobre.append(...linhaDado("Começou como", CONDICOES[m.config.inicio.tipo]?.nome ?? m.config.inicio.tipo));
    sobre.append(...linhaDado("Criado em", dataHora(m.criado)));
    sobre.append(...linhaDado("Motor", ui.motor.noWorker ? "Web Worker (a tela não trava)" : "na própria página (o Worker não abriu)"));
    out.push(secao("Sobre este mundo", sobre));
    return out;
}

function inspTile(): Node[] {
    const d = ui.insp as Record<string, unknown> | null;
    if (!d || d.tipo !== "tile") return [h("p", { class: "sm-vazio-peq", text: "Carregando…" })];
    const n = (k: string) => Number(d[k]);
    const b = BIOMAS[n("bioma")];
    const out: Node[] = [];
    out.push(h("div", { class: "sm-insp-topo" },
        h("h2", null, h("span", { class: "sm-bolinha", style: { background: corHex(b.cv) } }), `${b.nome} (${n("x")}, ${n("y")})`),
        h("p", { class: "sm-insp-sub", text: String(d.estacao) }),
        h("button", { class: "sm-link", text: "Limpar seleção (Esc)", onclick: () => selecionar(null) })));
    const dl = h("dl", { class: "sm-dados" });
    const alt = n("alt");
    dl.append(...linhaDado("Altitude", alt >= 0 ? `${nf(alt)} m` : `${nf(-alt)} m abaixo do mar`));
    dl.append(...linhaDado("Temperatura agora", `${nf(n("temp"), 1)} °C`));
    dl.append(...linhaDado("Média dos últimos anos", `${nf(n("tempMedia"), 1)} °C`));
    dl.append(...linhaDado("Chuva anual", `${nf(n("chuvaAnual"))} mm`));
    dl.append(...linhaDado("Chuva recente", `${nf(n("chuvaRec"), 1)} mm por dia`));
    if (!b.agua) {
        dl.append(...linhaDado("Umidade do solo", barra(n("umid"), "#60a5fa")));
        dl.append(...linhaDado("Vegetação", b.K > 0 ? barra(n("veg") / n("K"), "#4ade80") : "este bioma não tem plantas", "Comparada com o máximo que o bioma sustenta."));
        if (n("veg") > 0) dl.append(...linhaDado("Comida alcançável", nf(Math.max(0, n("veg") - reservaVeg(n("bioma"))), 2), "Vegetação acima da reserva das raízes (15% do máximo), que os animais não alcançam."));
    }
    if (n("neve") > 0.02) dl.append(...linhaDado("Neve", pct(n("neve"))));
    dl.append(...linhaDado("Água doce", n("distAgua") >= 65535 ? "nenhuma por perto" : n("distAgua") <= 1 ? "aqui ou do lado" : `a ${nf(n("distAgua"))} tiles`));
    const marcas = [d.fogo ? "pegando fogo" : "", d.cinza ? "cinzas de incêndio" : "", d.seco ? "rio seco" : ""].filter(Boolean);
    if (marcas.length) dl.append(...linhaDado("Situação", marcas.join(", ")));
    if (Math.abs(n("tempMod")) > 0.05 || Math.abs(n("chuvaMod") - 1) > 0.02) {
        dl.append(...linhaDado("Alterado por você", `${n("tempMod") > 0 ? "+" : ""}${nf(n("tempMod"), 1)} °C, chuva x${nf(n("chuvaMod"), 2)}`));
    }
    out.push(secao("Este tile", dl));
    const dono = d.dono as { cidade: number; nome: string; povo: number; povoNome: string; uso: string } | null;
    if (dono) {
        const dt = h("dl", { class: "sm-dados" });
        dt.append(...linhaDado("Povo", linkPovo(dono.povo)), ...linhaDado("Cidade", linkAlvo("cidade", dono.cidade, dono.nome)), ...linhaDado("Uso da terra", dono.uso));
        out.push(secao("Território", dt));
    }
    const rg = h("dl", { class: "sm-dados" });
    rg.append(...linhaDado("Região", `nº ${n("c")} (32x32 tiles, ${nf(n("terra"))} de terra)`));
    if (n("terra") > 0) {
        rg.append(...linhaDado("Bioma principal", BIOMAS[n("dom")].nome));
        rg.append(...linhaDado("Vegetação média", nf(n("vegChunk"), 2)));
        rg.append(...linhaDado("Água para beber", barra(n("aguaChunk"), "#60a5fa")));
        rg.append(...linhaDado("Chuva dos últimos 30 dias", `${pct(n("chuva30"))} do normal`));
    }
    out.push(secao("Região", rg));
    const pops = (d.pops as { e: number; ind: number; agr: number; g: Genes | null; inf: number }[]).filter((p) => p.ind > 0 || p.agr >= 0.05);
    const tabela = h("div", { class: "sm-pops-regiao" });
    for (const p of pops) {
        const esp = ui.especies[p.e];
        if (!esp) continue;
        const linha = h("div", { class: "sm-pop-regiao" },
            h("div", { class: "sm-pop-cab" }, h("span", { class: "sm-bolinha", style: { background: esp.cor } }), h("strong", { text: esp.plural }),
                h("span", { class: "sm-valor", text: `${fmt(p.ind)} um por um · ${fmt(p.agr)} agregados` })));
        if (p.g && p.agr >= 0.5) linha.append(h("p", { class: "sm-genes-linha", text: `Genes médios dos agregados: ${textoGenes(p.g)}${p.inf > 0.005 ? ` · ${pct(p.inf)} doentes` : ""}` }));
        const acoes = h("div", { class: "sm-acoes-peq" });
        acoes.append(h("button", { class: "sm-btn sm-peq", text: "Ajustar quantidade", onclick: () => ajustarPool(esp, n("c"), p.agr) }));
        if (p.agr >= 1 && esp.modo !== undefined) acoes.append(h("button", { class: "sm-btn sm-peq", text: "Simular 10 um por um", title: "Tira 10 da população agregada e passa a simular cada um", onclick: () => cmd({ t: "individualizar", esp: esp.id, c: n("c"), k: 10 }) }));
        if (p.ind > 0) acoes.append(h("button", { class: "sm-btn sm-peq", text: "Juntar os daqui", title: "Os simulados um por um desta região viram parte da população agregada", onclick: () => cmd({ t: "agregar", esp: esp.id, c: n("c") }) }));
        linha.append(acoes);
        tabela.append(linha);
    }
    const addPop = h("div", { class: "sm-acoes-peq" }, h("button", { class: "sm-btn sm-peq", text: "Pôr uma população aqui", onclick: () => ajustarPool(null, n("c"), 0) }));
    out.push(secao("Populações nesta região", pops.length ? tabela : h("p", { class: "sm-vazio-peq", text: "Nenhum animal nesta região." }), n("terra") > 0 ? addPop : null));
    const evs = d.eventos as (EventoAtivo & { restam: number })[];
    if (evs.length) {
        const ul = h("ul", { class: "sm-lista-eventos" });
        for (const ev of evs) ul.append(h("li", { text: `${EVENTOS.find((x) => x.id === ev.tipo)?.nome ?? (ev.tipo === "impacto" ? "Inverno de impacto" : ev.tipo)} · faltam ${nf(Math.max(0, ev.restam))} dias` }));
        out.push(secao("Acontecimentos aqui", ul));
    }
    return out;
}

function textoGenes(g: Genes) {
    const t = Math.round(g.temp * 10) / 10 || 0;
    return `velocidade x${nf(g.vel, 2)}, tamanho x${nf(g.tam, 2)}, visão x${nf(g.visao, 2)}, fertilidade x${nf(g.fert, 2)}, clima ideal ${t >= 0 ? "+" : ""}${nf(t, 1)} °C`;
}

async function ajustarPool(esp: Especie | null, c: number, atual: number) {
    let alvo = esp;
    if (!alvo) {
        const r = await dialogo("Pôr uma população aqui", `Espécies: ${ui.especies.map((e) => e.nome).join(", ")}.`, [
            { nome: "esp", rotulo: "Nome da espécie", valor: ui.especies[0]?.nome ?? "" },
            { nome: "n", rotulo: "Quantidade", valor: "50" },
        ], "Pôr");
        if (!r) return;
        alvo = ui.especies.find((e) => e.nome.toLowerCase() === r.esp.trim().toLowerCase() || e.id === r.esp.trim().toLowerCase()) ?? null;
        if (!alvo) return avisoRapido("Espécie não encontrada.", "erro");
        const q = Number(r.n.replace(",", "."));
        if (!(q >= 0)) return avisoRapido("Quantidade inválida.", "erro");
        cmd({ t: "pool", esp: alvo.id, c, n: q });
        return;
    }
    const r = await dialogo(`População de ${alvo.plural.toLowerCase()}`, "Quantidade da população agregada nesta região (os simulados um por um não mudam).", [
        { nome: "n", rotulo: "Quantidade", valor: String(Math.round(atual)) },
    ], "Aplicar");
    if (!r) return;
    const q = Number(r.n.replace(",", "."));
    if (!(q >= 0)) return avisoRapido("Quantidade inválida.", "erro");
    cmd({ t: "pool", esp: alvo.id, c, n: q });
}

function inspAgente(): Node[] {
    const d = ui.insp as Record<string, unknown> | null;
    const s = ui.sel as { tipo: "agente"; id: number };
    if (!d || d.tipo !== "agente" || Number(d.id) !== s.id) return [h("p", { class: "sm-vazio-peq", text: "Carregando…" })];
    if (!d.vivo) {
        const esp = d.e !== undefined ? ui.especies[Number(d.e)] : null;
        const txt = d.sumiu ? "Este indivíduo foi removido ou passou a fazer parte de uma população agregada." :
            d.causa !== undefined ? `Este ${esp ? esp.nome.toLowerCase() : "indivíduo"} morreu. Causa: ${CAUSAS[Number(d.causa)]}.` : "Este indivíduo não existe mais.";
        $("#sm-insp-editor").replaceChildren();
        return [h("div", { class: "sm-insp-topo" }, h("h2", { text: `Nº ${s.id}` })), h("p", { text: txt }),
        h("button", { class: "sm-btn", text: "Limpar seleção", onclick: () => selecionar(null) })];
    }
    const n = (k: string) => Number(d[k]);
    const esp = ui.especies[n("e")];
    const out: Node[] = [];
    out.push(h("div", { class: "sm-insp-topo" },
        h("h2", null, h("span", { class: "sm-bolinha", style: { background: esp.cor } }), `${esp.nome} nº ${n("id")}`),
        h("p", { class: "sm-insp-sub", text: `${n("sexo") === 0 ? "Fêmea" : "Macho"} · ${idade(n("idade"))} · geração ${nf(n("geracao"))}` }),
        h("button", { class: "sm-link", text: "Limpar seleção (Esc)", onclick: () => selecionar(null) })));
    const dl = h("dl", { class: "sm-dados" });
    dl.append(...linhaDado("Fazendo agora", ESTADOS[n("estado")] ?? "?"));
    dl.append(...linhaDado("Energia", barra(n("energia"), "#facc15"), "Cai com o tempo e sobe ao comer. Em zero, a saúde começa a cair."));
    dl.append(...linhaDado("Saúde", barra(n("saude"), "#4ade80")));
    if (esp.sede > 0) dl.append(...linhaDado("Sede", barra(n("sede"), "#60a5fa")));
    if (n("reserva") > 0.05) dl.append(...linhaDado("Carne guardada", nf(n("reserva"), 2), "Sobra da última caça, que estraga aos poucos."));
    if (n("doenca") > 0) dl.append(...linhaDado("Doença", `doente (mais ${nf(Math.ceil(n("doenca")))} dias)`));
    else if (n("imune") > 0) dl.append(...linhaDado("Imunidade", `${nf(Math.ceil(n("imune")))} dias`));
    dl.append(...linhaDado("Filhotes", nf(n("filhos"))));
    if (n("idade") >= esp.maturidade && n("sexo") === 0) dl.append(...linhaDado("Próxima ninhada", n("cria") > 0 ? `em ${nf(Math.ceil(n("cria")))} dias, no mínimo` : "pronta"));
    else if (n("idade") < esp.maturidade) dl.append(...linhaDado("Adulto em", `${nf(Math.ceil(esp.maturidade - n("idade")))} dias`));
    dl.append(...linhaDado("Posição", `${nf(n("x"), 1)}, ${nf(n("y"), 1)}`));
    out.push(secao("Estado", dl));
    out.push(secao("Genes", h("p", { class: "sm-genes-linha", text: textoGenes(d.g as Genes) })));
    return out;
}

function montarEditorAgente(id: number) {
    const caixa = $("#sm-insp-editor");
    caixa.replaceChildren();
    const acoes = h("div", { class: "sm-acoes-peq" },
        h("button", {
            class: "sm-btn sm-peq", text: ui.seguir ? "Parar de seguir" : "Seguir com a câmera", onclick: (e: Event) => {
                ui.seguir = !ui.seguir;
                (e.target as HTMLButtonElement).textContent = ui.seguir ? "Parar de seguir" : "Seguir com a câmera";
            }
        }),
        h("button", { class: "sm-btn sm-peq", text: "Curar", onclick: () => cmd({ t: "agente", id, curar: true }) }),
        h("button", { class: "sm-btn sm-peq", text: "Alimentar e dar água", onclick: () => cmd({ t: "agente", id, energia: 1, sede: 0 }) }),
        h("button", { class: "sm-btn sm-peq", text: "Juntar à população", title: "Deixa de ser simulado um por um e entra na população agregada da região", onclick: () => cmd({ t: "agregar", ids: [id] }) }),
        h("button", { class: "sm-btn sm-peq sm-perigo", text: "Remover", onclick: () => cmd({ t: "remover-agente", id }) }));
    const form = h("form", { class: "sm-genes-form" });
    const campos: Record<string, HTMLInputElement> = {};
    const nomes: Record<keyof Genes, string> = { vel: "Velocidade (x)", tam: "Tamanho (x)", visao: "Visão (x)", fert: "Fertilidade (x)", temp: "Clima ideal (°C a mais)" };
    for (const k of Object.keys(GENES_BASE) as (keyof Genes)[]) {
        const [a, b] = LIMITES_GENES[k];
        const inp = h("input", { type: "number", min: a, max: b, step: k === "temp" ? 0.5 : 0.05, class: "sm-num", name: k });
        campos[k] = inp;
        form.append(h("label", { class: "sm-campo sm-campo-linha" }, h("span", { text: nomes[k] }), inp));
    }
    const carregar = () => {
        const d = ui.insp as Record<string, unknown> | null;
        if (d && d.vivo && Number(d.id) === id) {
            const g = d.g as Genes;
            for (const k of Object.keys(campos) as (keyof Genes)[]) campos[k].value = String(Math.round(g[k] * 100) / 100);
            return true;
        }
        return false;
    };
    if (!carregar()) {
        const t = setInterval(() => {
            if (carregar() || painel.chaveInfo !== `a${id}`) clearInterval(t);
        }, 120);
    }
    form.append(h("button", { type: "submit", class: "sm-btn sm-peq sm-principal", text: "Aplicar genes" }));
    form.onsubmit = (e) => {
        e.preventDefault();
        const g: Partial<Genes> = {};
        for (const [k, inp] of Object.entries(campos)) {
            const v = Number(inp.value);
            if (Number.isFinite(v)) g[k as keyof Genes] = v;
        }
        cmd({ t: "agente", id, g });
        avisoRapido("Genes alterados. Os filhotes herdam a mistura dos genes dos pais.", "ok");
    };
    caixa.append(secao("Ações", acoes), secao("Mudar os genes", form));
}

// ----- Aba Gráficos -----

interface Serie {
    nome: string;
    cor: string;
    v: number[];
    eixo?: 0 | 1;
}

interface DadosGrafico {
    xs: number[];
    series: Serie[];
    log: boolean;
    fmtY: (v: number) => string;
    fmtY2?: (v: number) => string;
    hover: number;
}

const graficos = new WeakMap<HTMLCanvasElement, DadosGrafico>();
const opGraf = { periodo: "diario" as "diario" | "mensal", log: false, espNasc: 0, compA: -1, compB: -1 };

function rotuloPasso(p: number, curto = true) {
    const d = dataDe(Math.max(0, p - 1));
    return curto ? `${MESES[d.mes].slice(0, 3)}/${d.ano}` : `${d.diaMes} de ${MESES[d.mes]} do ano ${d.ano}`;
}

function desenharGrafico(cv: HTMLCanvasElement, g: DadosGrafico) {
    graficos.set(cv, g);
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = Math.max(10, Math.round(cv.clientWidth * dpr)), hh = Math.max(10, Math.round(cv.clientHeight * dpr));
    if (cv.width !== w || cv.height !== hh) {
        cv.width = w;
        cv.height = hh;
    }
    const ctx = cv.getContext("2d")!;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, w, hh);
    ctx.scale(dpr, dpr);
    const W = w / dpr, H = hh / dpr;
    const temDir = g.series.some((s) => s.eixo === 1);
    const ml = 46, mr = temDir ? 52 : 10, mt = 8, mb = 22;
    const pw = W - ml - mr, ph = H - mt - mb;
    ctx.font = "11px Inter, system-ui, sans-serif";
    ctx.fillStyle = "#94a3c2";
    if (g.xs.length < 2) {
        ctx.fillText("Ainda não há dados suficientes. Deixe o tempo passar.", ml, mt + ph / 2);
        return;
    }
    const tf = (v: number) => (g.log ? Math.log10(1 + Math.max(0, v)) : v);
    const faixa = (eixo: 0 | 1) => {
        let a = Infinity, b = -Infinity;
        for (const s of g.series) {
            if ((s.eixo ?? 0) !== eixo) continue;
            for (const v of s.v) {
                if (!Number.isFinite(v)) continue;
                const t = eixo === 0 ? tf(v) : v;
                if (t < a) a = t;
                if (t > b) b = t;
            }
        }
        if (!Number.isFinite(a)) return [0, 1];
        if (eixo === 0 && a > 0 && !g.log) a = 0;
        if (g.log && eixo === 0) a = 0;
        if (b - a < 1e-6) b = a + 1;
        const folga = (b - a) * 0.06;
        return [a - (a === 0 ? 0 : folga), b + folga];
    };
    const [a0, b0] = faixa(0), [a1, b1] = faixa(1);
    const X = (k: number) => ml + (k / (g.xs.length - 1)) * pw;
    const Y = (v: number, eixo: 0 | 1) => {
        const [a, b] = eixo === 0 ? [a0, b0] : [a1, b1];
        const t = eixo === 0 ? tf(v) : v;
        return mt + ph - ((t - a) / (b - a)) * ph;
    };
    ctx.strokeStyle = "rgba(148,163,194,0.16)";
    ctx.lineWidth = 1;
    ctx.textAlign = "right";
    ctx.textBaseline = "middle";
    for (let k = 0; k <= 4; k++) {
        const y = mt + (ph * k) / 4;
        ctx.beginPath();
        ctx.moveTo(ml, y);
        ctx.lineTo(ml + pw, y);
        ctx.stroke();
        const v0 = b0 - ((b0 - a0) * k) / 4;
        ctx.fillText(g.fmtY(g.log ? Math.pow(10, v0) - 1 : v0), ml - 5, y);
        if (temDir && g.fmtY2) {
            ctx.textAlign = "left";
            ctx.fillText(g.fmtY2(b1 - ((b1 - a1) * k) / 4), ml + pw + 5, y);
            ctx.textAlign = "right";
        }
    }
    ctx.textAlign = "center";
    ctx.textBaseline = "top";
    const nRot = Math.max(2, Math.min(6, Math.floor(pw / 80)));
    for (let k = 0; k < nRot; k++) {
        const idx = Math.round((k / (nRot - 1)) * (g.xs.length - 1));
        ctx.fillText(rotuloPasso(g.xs[idx]), clamp(X(idx), ml + 18, ml + pw - 18), mt + ph + 6);
    }
    for (const s of g.series) {
        ctx.strokeStyle = s.cor;
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        let comecou = false;
        s.v.forEach((v, k) => {
            if (!Number.isFinite(v)) return;
            const x = X(k), y = Y(v, s.eixo ?? 0);
            if (!comecou) {
                ctx.moveTo(x, y);
                comecou = true;
            } else ctx.lineTo(x, y);
        });
        ctx.stroke();
    }
    if (g.hover >= 0 && g.hover < g.xs.length) {
        const x = X(g.hover);
        ctx.strokeStyle = "rgba(230,237,249,0.5)";
        ctx.beginPath();
        ctx.moveTo(x, mt);
        ctx.lineTo(x, mt + ph);
        ctx.stroke();
        const linhas = [rotuloPasso(g.xs[g.hover], false), ...g.series.map((s) => `${s.nome}: ${(s.eixo === 1 && g.fmtY2 ? g.fmtY2 : g.fmtY)(s.v[g.hover] ?? 0)}`)];
        ctx.textAlign = "left";
        ctx.textBaseline = "top";
        const larg = Math.max(...linhas.map((l) => ctx.measureText(l).width)) + 16;
        const alt = linhas.length * 15 + 8;
        const bx = x + 10 + larg > W ? x - 10 - larg : x + 10;
        ctx.fillStyle = "rgba(10,15,28,0.94)";
        ctx.strokeStyle = "#2f3e60";
        ctx.fillRect(bx, mt, larg, alt);
        ctx.strokeRect(bx, mt, larg, alt);
        linhas.forEach((l, k) => {
            const s = g.series[k - 1];
            if (s) {
                ctx.fillStyle = s.cor;
                ctx.fillRect(bx + 6, mt + 7 + k * 15, 7, 7);
            }
            ctx.fillStyle = k === 0 ? "#94a3c2" : "#e6edf9";
            ctx.fillText(l, bx + (s ? 17 : 8), mt + 4 + k * 15);
        });
    }
}

function ligarHoverGrafico(cv: HTMLCanvasElement) {
    cv.addEventListener("pointermove", (e) => {
        const g = graficos.get(cv);
        if (!g || g.xs.length < 2) return;
        const r = cv.getBoundingClientRect();
        const temDir = g.series.some((s) => s.eixo === 1);
        const ml = 46, mr = temDir ? 52 : 10;
        const t = (e.clientX - r.left - ml) / Math.max(1, r.width - ml - mr);
        const k = Math.round(clamp(t, 0, 1) * (g.xs.length - 1));
        if (k !== g.hover) desenharGrafico(cv, { ...g, hover: k });
    });
    cv.addEventListener("pointerleave", () => {
        const g = graficos.get(cv);
        if (g) desenharGrafico(cv, { ...g, hover: -1 });
    });
}

function amostras(): Amostra[] {
    return opGraf.periodo === "diario" ? ui.diario : ui.mensal;
}

function renderGraficos() {
    const el = $("#sm-aba-graficos");
    const temCiv = !!ui.civ?.povos.length;
    if (!painel.montadoGraficos) {
        painel.montadoGraficos = true;
        const per = botoesModo([["diario", "Últimos 2 anos (por dia)"], ["mensal", "Toda a história (por mês)"]], opGraf.periodo, (p) => {
            opGraf.periodo = p as "diario" | "mensal";
            renderGraficos();
        });
        const log = h("input", { type: "checkbox", checked: opGraf.log });
        log.onchange = () => {
            opGraf.log = log.checked;
            renderGraficos();
        };
        const cvPop = h("canvas", { class: "sm-grafico", id: "sm-g-pop", "aria-label": "Gráfico das populações" });
        const cvAmb = h("canvas", { class: "sm-grafico", id: "sm-g-amb", "aria-label": "Gráfico do ambiente" });
        const cvNasc = h("canvas", { class: "sm-grafico", id: "sm-g-nasc", "aria-label": "Gráfico de nascimentos e mortes" });
        const cvPov = h("canvas", { class: "sm-grafico", id: "sm-g-povos", "aria-label": "Gráfico da população dos povos" });
        for (const cv of [cvPop, cvPov, cvAmb, cvNasc]) ligarHoverGrafico(cv);
        const selNasc = h("select", { id: "sm-g-nasc-esp", "aria-label": "Espécie" });
        selNasc.onchange = () => {
            opGraf.espNasc = Number(selNasc.value);
            renderGraficos();
        };
        el.replaceChildren(
            h("div", { class: "sm-graf-controles" }, per, h("label", { class: "sm-check" }, log, h("span", { text: "Escala logarítmica" }))),
            secao("Populações de animais", h("div", { id: "sm-g-pop-leg", class: "sm-graf-leg" }), cvPop),
            h("div", { id: "sm-g-povos-caixa" }, secao("Pessoas por povo", h("div", { id: "sm-g-povos-leg", class: "sm-graf-leg" }), cvPov)),
            secao("Ambiente (médias da terra firme)", h("div", { class: "sm-graf-leg" },
                h("span", null, h("span", { class: "sm-bolinha", style: { background: "#4ade80" } }), "Vegetação"),
                h("span", null, h("span", { class: "sm-bolinha", style: { background: "#60a5fa" } }), "Umidade do solo"),
                h("span", null, h("span", { class: "sm-bolinha", style: { background: "#f97316" } }), "Temperatura (eixo da direita)")), cvAmb),
            secao("Nascimentos e mortes", h("label", { class: "sm-campo sm-campo-linha" }, h("span", { text: "Espécie" }), selNasc), cvNasc),
            secao("Situação das espécies", h("div", { id: "sm-g-tabela", class: "sm-tabela-rolagem" })),
            secao("Comparar dois momentos", h("p", { class: "sm-opcoes-dica", text: "Escolha dois meses da história (as amostras mensais ficam guardadas para sempre)." }), h("div", { id: "sm-g-comp" })));
        montarComparacao();
    }
    const am = amostras();
    const xs = am.map((a) => a.p);
    const leg = $("#sm-g-pop-leg");
    // As dez espécies que mais apareceram no período
    const pico = ui.especies.map((_, e) => am.reduce((s, a) => Math.max(s, a.pop[e] ?? 0), 0));
    const comVida = pico.map((_, e) => e).filter((e) => pico[e] >= 0.5).sort((a, b) => pico[b] - pico[a]);
    const noGrafico = comVida.slice(0, 10);
    leg.replaceChildren(...noGrafico.map((e) => h("span", null, h("span", { class: "sm-bolinha", style: { background: ui.especies[e].cor } }), ui.especies[e].plural)), comVida.length > 10 ? h("span", { text: `(as 10 maiores de ${comVida.length})` }) : "");
    desenharGrafico($<HTMLCanvasElement>("#sm-g-pop"), {
        xs, log: opGraf.log, hover: -1, fmtY: (v) => fmt(v),
        series: noGrafico.map((e) => ({ nome: ui.especies[e].plural, cor: ui.especies[e].cor, v: am.map((a) => a.pop[e] ?? 0) })),
    });
    desenharGrafico($<HTMLCanvasElement>("#sm-g-amb"), {
        xs, log: false, hover: -1, fmtY: (v) => pct(v), fmtY2: (v) => `${nf(v, 1)} °C`,
        series: [
            { nome: "Vegetação", cor: "#4ade80", v: am.map((a) => a.veg) },
            { nome: "Umidade do solo", cor: "#60a5fa", v: am.map((a) => a.umid) },
            { nome: "Temperatura", cor: "#f97316", v: am.map((a) => a.temp), eixo: 1 },
        ],
    });
    $("#sm-g-povos-caixa").hidden = !temCiv;
    if (temCiv) graficoPovos(am);
    const sel = $<HTMLSelectElement>("#sm-g-nasc-esp");
    const chaveSel = ui.especies.map((s) => s.id + s.nome).join() + temCiv;
    if (sel.dataset.chave !== chaveSel && document.activeElement !== sel) {
        sel.dataset.chave = chaveSel;
        sel.replaceChildren(...ui.especies.map((esp, e) => h("option", { value: String(e), text: esp.nome })));
        if (temCiv) sel.append(h("option", { value: "-1", text: "Pessoas" }));
    }
    opGraf.espNasc = clamp(opGraf.espNasc, temCiv ? -1 : 0, Math.max(0, ui.especies.length - 1));
    sel.value = String(opGraf.espNasc);
    const e = opGraf.espNasc;
    desenharGrafico($<HTMLCanvasElement>("#sm-g-nasc"), {
        xs, log: opGraf.log, hover: -1, fmtY: (v) => fmt(v),
        series: [
            { nome: opGraf.periodo === "diario" ? "Nascimentos no dia" : "Nascimentos no mês", cor: "#4ade80", v: am.map((a) => (e < 0 ? a.hnasc : a.nasc[e]) ?? 0) },
            { nome: opGraf.periodo === "diario" ? "Mortes no dia" : "Mortes no mês", cor: "#f87171", v: am.map((a) => (e < 0 ? a.hmort : a.mort[e]) ?? 0) },
        ],
    });
    renderTabelaEspecies();
    if ($<HTMLSelectElement>("#sm-comp-a").options.length !== ui.mensal.length) montarComparacao();
}

function renderTabelaEspecies() {
    const caixa = $("#sm-g-tabela");
    const t = h("table", { class: "sm-tabela" });
    t.append(h("thead", null, h("tr", null, ...["Espécie", "Agora", "Pico", "Este mês", "Mortes por causa (total)", "Situação"].map((c) => h("th", { text: c })))));
    const tb = h("tbody");
    ordemEsp().forEach((e) => {
        const r = ui.resumo[e], esp = ui.especies[e];
        if (!r || (r.introduzida === null && r.pico < 0.5)) return;
        const n = r.ind + r.agr;
        const causas = r.total.causas.map((v, k) => [k, v] as [number, number]).filter(([, v]) => v >= 0.5).sort((a, b) => b[1] - a[1]).slice(0, 3);
        const situ = r.extinta !== null && n < 0.5 ? `Extinta em ${textoData(r.extinta)}` : esp.geracao > 0 ? `Surgiu em ${textoData(esp.surgiu)}` : r.introduzida ? `Introduzida em ${textoData(r.introduzida)}` : "Desde o começo";
        tb.append(h("tr", null,
            h("td", null, h("span", { class: "sm-bolinha", style: { background: esp.cor } }), esp.nome),
            h("td", { text: `${fmt(n)} (${fmt(r.ind)} um por um)` }),
            h("td", { text: fmt(r.pico) }),
            h("td", { text: `+${fmt(r.nascMes)} / -${fmt(r.mortMes)}` }),
            h("td", { text: causas.length ? causas.map(([k, v]) => `${CAUSAS[k]} ${fmt(v)}`).join(", ") : "nenhuma" }),
            h("td", { text: situ })));
    });
    t.append(tb);
    caixa.replaceChildren(t);
}

function montarComparacao() {
    const caixa = document.getElementById("sm-g-comp");
    if (!caixa) return;
    const opcoes = () => ui.mensal.map((a, k) => h("option", { value: String(k), text: rotuloPasso(a.p, false).replace(/^\d+ de /, "") }));
    const sa = h("select", { id: "sm-comp-a", "aria-label": "Primeiro momento" }, ...opcoes());
    const sb = h("select", { id: "sm-comp-b", "aria-label": "Segundo momento" }, ...opcoes());
    if (!ui.mensal.length) {
        caixa.replaceChildren(sa, sb, h("p", { class: "sm-vazio-peq", text: "O primeiro mês ainda não terminou." }));
        sa.hidden = sb.hidden = true;
        return;
    }
    const n = ui.mensal.length;
    if (opGraf.compA < 0 || opGraf.compA >= n) opGraf.compA = 0;
    if (opGraf.compB < 0 || opGraf.compB >= n) opGraf.compB = n - 1;
    sa.value = String(opGraf.compA);
    sb.value = String(opGraf.compB);
    const saida = h("div", { class: "sm-tabela-rolagem" });
    const desenhar = () => {
        opGraf.compA = Number(sa.value);
        opGraf.compB = Number(sb.value);
        const A = ui.mensal[opGraf.compA], Bm = ui.mensal[opGraf.compB];
        const t = h("table", { class: "sm-tabela" });
        t.append(h("thead", null, h("tr", null, h("th", { text: "" }), h("th", { text: rotuloPasso(A.p) }), h("th", { text: rotuloPasso(Bm.p) }), h("th", { text: "Mudança" }))));
        const tb = h("tbody");
        const linha = (nome: Filho, a: number, b: number, f: (v: number) => string, rel = true) => {
            const dif = b - a;
            const txt = rel ? (a > 0.5 ? `${dif >= 0 ? "+" : ""}${pct(dif / a)}` : b > 0.5 ? "surgiu" : "-") : `${dif >= 0 ? "+" : ""}${f(dif)}`;
            tb.append(h("tr", null, h("td", null, nome), h("td", { text: f(a) }), h("td", { text: f(b) }), h("td", { class: dif > 0 ? "sm-sobe" : dif < 0 ? "sm-desce" : "", text: txt })));
        };
        ui.especies.forEach((esp, e) => ((A.pop[e] ?? 0) >= 0.5 || (Bm.pop[e] ?? 0) >= 0.5) && linha(h("span", null, h("span", { class: "sm-bolinha", style: { background: esp.cor } }), esp.plural), A.pop[e] ?? 0, Bm.pop[e] ?? 0, fmt));
        if (A.hum || Bm.hum) {
            linha(h("strong", { text: "Pessoas" }), A.hum ?? 0, Bm.hum ?? 0, fmt);
            const pa = new Map(A.povos ?? []), pb = new Map(Bm.povos ?? []);
            for (const id of new Set([...pa.keys(), ...pb.keys()])) linha(linkPovo(id), pa.get(id) ?? 0, pb.get(id) ?? 0, fmt);
        }
        linha("Vegetação média", A.veg, Bm.veg, (v) => nf(v, 3), false);
        linha("Temperatura média", A.temp, Bm.temp, (v) => `${nf(v, 1)} °C`, false);
        linha("Umidade do solo", A.umid, Bm.umid, (v) => nf(v, 3), false);
        t.append(tb);
        saida.replaceChildren(t);
    };
    sa.onchange = desenhar;
    sb.onchange = desenhar;
    caixa.replaceChildren(h("div", { class: "sm-comp-sel" }, h("label", { class: "sm-campo" }, h("span", { text: "De" }), sa), h("label", { class: "sm-campo" }, h("span", { text: "Até" }), sb)), saida);
    desenhar();
}

// ----- Aba Histórico -----

const opHist = { tipo: "", busca: "", limite: 300 };

function renderHistorico() {
    const el = $("#sm-aba-historico");
    if (!painel.montadoHistorico) {
        painel.montadoHistorico = true;
        const tipo = h("select", { id: "sm-hist-tipo", "aria-label": "Tipo" }, h("option", { value: "", text: "Todos os tipos" }), h("option", { value: "civ", text: "História dos povos (tudo)", selected: opHist.tipo === "civ" }),
            ...Object.entries(NOMES_TIPOS).map(([k, v]) => h("option", { value: k, text: v, selected: k === opHist.tipo })));
        tipo.onchange = () => {
            opHist.tipo = tipo.value;
            opHist.limite = 300;
            renderHistorico();
        };
        const busca = h("input", { type: "search", placeholder: "Buscar no histórico", value: opHist.busca, "aria-label": "Buscar" });
        busca.oninput = () => {
            opHist.busca = busca.value;
            opHist.limite = 300;
            renderHistorico();
        };
        el.replaceChildren(h("div", { class: "sm-hist-controles" }, tipo, busca), h("ol", { id: "sm-hist-lista", class: "sm-hist" }), h("div", { id: "sm-hist-mais" }));
    }
    const termo = opHist.busca.trim().toLowerCase();
    const lista = ui.historico.filter((r) => (!opHist.tipo || (opHist.tipo === "civ" ? TIPOS_CIVIS.has(r.tipo) : r.tipo === opHist.tipo)) && (!termo || r.txt.toLowerCase().includes(termo)));
    const ol = $("#sm-hist-lista");
    ol.replaceChildren();
    const mostrar = lista.slice(-opHist.limite).reverse();
    for (const r of mostrar) {
        const li = h("li", { class: "sm-hist-item sm-tipo-" + r.tipo },
            h("div", { class: "sm-hist-cab" }, h("span", { class: "sm-hist-tipo", text: NOMES_TIPOS[r.tipo] ?? r.tipo }), h("time", { text: textoData(r.p) })),
            h("p", { text: r.txt }));
        if (r.x !== undefined && r.y !== undefined) {
            const x = r.x, y = r.y;
            li.append(h("button", {
                class: "sm-link", text: "ver no mapa", onclick: () => {
                    mapa.centrarEm(x, y);
                    selecionar({ tipo: "tile", x: clamp(Math.round(x), 0, ui.mundo!.W - 1), y: clamp(Math.round(y), 0, ui.mundo!.H - 1) });
                }
            }));
        }
        if (r.povo !== undefined && ui.civ?.povos.some((p) => p.id === r.povo)) li.append(" ", linkPovo(r.povo));
        ol.append(li);
    }
    if (!mostrar.length) ol.append(h("li", { class: "sm-vazio-peq", text: "Nada encontrado." }));
    const mais = $("#sm-hist-mais");
    mais.replaceChildren();
    if (lista.length > opHist.limite) mais.append(h("button", {
        class: "sm-btn", text: `Mostrar mais (${nf(lista.length - opHist.limite)} antigos)`, onclick: () => {
            opHist.limite += 500;
            renderHistorico();
        }
    }));
}

// ----- Desenho das criaturas -----

const desenhos = new Map<string, string>();

/** Desenha a criatura a partir do corpo dela: peso, dieta, inteligência e partes. Devolve um SVG em texto. */
function svgCriatura(e: Pick<Especie, "id" | "cor" | "dieta" | "massa" | "cerebro" | "partes">): string {
    const chave = `${e.id}|${e.cor}|${e.dieta}|${Math.round(Math.log(e.massa) * 4)}|${Math.round(e.cerebro / 10)}|${e.partes.join()}`;
    const pronto = desenhos.get(chave);
    if (pronto) return pronto;
    const tem = (p: string) => e.partes.includes(p);
    const n = hashTexto(e.id), f = (k: number) => ((n >>> (k * 5)) & 31) / 31;
    const cor = /^#[0-9a-f]{6}$/i.test(e.cor) ? e.cor : "#94a3c2";
    const tom = (v: number) => "#" + [1, 3, 5].map((k) => clamp(Math.round(parseInt(cor.slice(k, k + 2), 16) * v), 0, 255).toString(16).padStart(2, "0")).join("");
    const esc = tom(0.62), claro = tom(1.25), preto = "#0b1220";
    const g = clamp((Math.log10(e.massa) + 1) / 4.5, 0, 1); // 0 = bicho miúdo, 1 = gigante
    const rx = 19 + 9 * g + 3 * f(0), ry = 11 + 6 * g + 3 * f(1);
    const perna = tem("pernas") ? 24 : 12 + 5 * f(2);
    const chao = 84, cx = 45, cy = chao - perna - ry * 0.75;
    const rc = 8.5 + 3 * (1 - g) + clamp(e.cerebro / 100, 0, 1.5) * 4 + (tem("encefalo") ? 2 : 0);
    const hx = cx + rx + rc * 0.35, hy = cy - ry * (0.55 + 0.5 * f(3));
    const o: string[] = [];
    const linha = (d: string, c: string, w: number) => o.push(`<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`);
    const forma = (d: string, c: string) => o.push(`<path d="${d}" fill="${c}"/>`);
    const bola = (x: number, y: number, a: number, b: number, c: string) => o.push(`<ellipse cx="${x}" cy="${y}" rx="${a}" ry="${b}" fill="${c}"/>`);
    // Rabo, pernas de trás e asa de trás
    linha(`M${cx - rx + 3} ${cy}q-${10 + 6 * f(4)} -2 -${11 + 5 * f(5)} -${4 + 12 * f(1)}`, esc, 4 + 2 * g);
    const pe = (x: number, c: string) => {
        linha(`M${x} ${cy + ry * 0.5}L${x + 1} ${chao}`, c, 4.5 + 4 * g);
        if (tem("garras")) linha(`M${x} ${chao}l5 1M${x} ${chao}l3 3`, "#f1f5f9", 1.6);
    };
    pe(cx - rx * 0.4, esc);
    pe(cx + rx * 0.6, esc);
    if (tem("asas")) forma(`M${cx - 4} ${cy - ry * 0.5}q-6 -30 -28 -30q8 8 6 14q8 2 8 8q8 0 14 8z`, esc);
    if (tem("espinhos")) for (let k = -3; k <= 3; k++) {
        const x = cx + (k * rx) / 4, y = cy - ry * Math.sqrt(1 - (k / 4) ** 2);
        forma(`M${x - 3.5} ${y + 3}L${x - 2 + k} ${y - 9}L${x + 3.5} ${y + 3}z`, claro);
    }
    if (tem("corcova")) bola(cx - 3, cy - ry * 0.85, rx * 0.42, ry * 0.75, cor);
    bola(cx, cy, rx, ry, cor);
    bola(cx + 1, cy + ry * 0.42, rx * 0.72, ry * 0.45, claro);
    if (tem("camuflagem")) for (let k = 0; k < 5; k++) bola(cx - rx * 0.6 + k * rx * 0.3, cy - ry * 0.25 + (k % 2) * ry * 0.4, 3, 2.3, esc);
    if (tem("veneno")) for (let k = 0; k < 3; k++) linha(`M${cx - rx * 0.4 + k * rx * 0.4} ${cy - ry * 0.7}l-3 ${ry * 0.9}`, "#a3e635", 2.6);
    if (tem("pelo")) for (let k = 0; k < 8; k++) linha(`M${cx - rx * 0.8 + k * rx * 0.23} ${cy + ry * 0.45}l-1.5 7`, esc, 2);
    if (tem("carapaca")) {
        forma(`M${cx - rx - 2} ${cy + 2}A${rx + 2} ${ry + 6} 0 0 1 ${cx + rx + 2} ${cy + 2}z`, esc);
        linha(`M${cx - rx * 0.4} ${cy}l3 -${ry}M${cx + rx * 0.35} ${cy}l-3 -${ry}`, tom(0.42), 1.8);
    }
    pe(cx - rx * 0.65, tom(0.82));
    if (tem("maos")) linha(`M${cx + rx * 0.55} ${cy + 2}l11 7l6 -5M${cx + rx * 0.55 + 17} ${cy + 4}l5 -1M${cx + rx * 0.55 + 17} ${cy + 4}l3 -5M${cx + rx * 0.55 + 17} ${cy + 4}l4 3`, tom(0.82), 3);
    else pe(cx + rx * 0.38, tom(0.82));
    if (tem("asas")) forma(`M${cx + 6} ${cy - ry * 0.4}q-2 -30 -24 -36q5 9 2 15q7 3 6 10q6 3 8 12z`, claro);
    // Pescoço e cabeça
    linha(`M${cx + rx * 0.7} ${cy - ry * 0.2}L${hx} ${hy}`, cor, rc * 1.1);
    if (tem("orelhas")) {
        bola(hx - rc * 0.7, hy - rc * 1.1, rc * 0.38, rc * 0.95, cor);
        bola(hx - rc * 0.7, hy - rc * 1.05, rc * 0.2, rc * 0.65, "#f0a8a8");
    }
    if (tem("chifres")) linha(`M${hx - 1} ${hy - rc + 1}q-1 -9 -8 -12M${hx + 3} ${hy - rc + 1}q1 -9 7 -12`, "#f3e8c8", 3);
    bola(hx, hy, rc, rc * 0.92, cor);
    if (tem("bico")) forma(`M${hx + rc * 0.7} ${hy - 2.5}L${hx + rc + 9} ${hy + 2.5}L${hx + rc * 0.6} ${hy + 5.5}z`, "#f59e0b");
    else {
        bola(hx + rc * 0.75, hy + 2.5, rc * 0.5, rc * 0.4, tem("mandibula") ? tom(0.82) : claro);
        if (e.dieta !== "herbivoro") forma(`M${hx + rc * 0.6} ${hy + 4}l1.6 4.5l1.8 -4.5zM${hx + rc * 0.95} ${hy + 4}l1.5 ${tem("mandibula") ? 5.5 : 3.5}l1.6 -4.5z`, "#ffffff");
    }
    const ro = tem("olhos") ? 4.6 : 3;
    bola(hx + rc * 0.25, hy - 2.2, ro, ro, tem("noturno") ? "#fde047" : "#ffffff");
    bola(hx + rc * 0.25 + ro * 0.3, hy - 2.2, tem("noturno") ? ro * 0.25 : ro * 0.5, ro * (tem("noturno") ? 0.8 : 0.5), preto);
    if (e.cerebro >= CEREBRO_SAPIENTE && tem("maos")) linha(`M${cx + rx * 0.55 + 21} ${cy + 26}l9 -32`, "#d6b27a", 2.4); // um cajado: a primeira ferramenta
    const s = `<svg viewBox="-4 -8 112 98" aria-hidden="true" focusable="false">${o.join("")}</svg>`;
    if (desenhos.size > 600) desenhos.clear();
    desenhos.set(chave, s);
    return s;
}

function criatura(e: Parameters<typeof svgCriatura>[0], classe = "") {
    const el = h("span", { class: "sm-criatura " + classe });
    el.innerHTML = svgCriatura(e);
    return el;
}

// ----- Aba Espécies -----

const opEsp = { arvoreExtintas: false, chaveArvore: "", ordem: [] as string[] };
const popEsp = (e: number) => (ui.resumo[e] ? ui.resumo[e].ind + ui.resumo[e].agr : 0);
/** Está viva: solta na natureza ou morando em cidades. */
const estaViva = (e: number) => popEsp(e) >= 0.5 || (ui.resumo[e]?.pessoas ?? 0) > 0;
/** Índices das espécies, das mais numerosas para as menos. */
const ordemEsp = () => ui.especies.map((_, e) => e).sort((a, b) => popEsp(b) - popEsp(a));

/** Árvore da vida: quem descende de quem, com os galhos que acabaram. */
function renderArvore() {
    const caixa = document.getElementById("sm-arvore");
    if (!caixa) return;
    const chave = `${opEsp.arvoreExtintas}|${ui.fosseis.length}|` + ui.especies.map((s, e) => `${s.id}${estaViva(e) ? 1 : 0}${s.partes.length}${s.sapiente >= 0 ? "i" : ""}`).join();
    if (chave === opEsp.chaveArvore && caixa.childElementCount) return;
    opEsp.chaveArvore = chave;
    type No = { s: Pick<Especie, "id" | "nome" | "cor" | "dieta" | "massa" | "cerebro" | "partes" | "origem" | "surgiu" | "sapiente">; viva: boolean; fim: number | null; filhos: No[] };
    const nos = new Map<string, No>();
    for (const s of ui.fosseis) nos.set(s.id, { s, viva: false, fim: s.extinta, filhos: [] });
    ui.especies.forEach((s, e) => {
        if (estaViva(e) || ui.resumo[e]?.introduzida != null) nos.set(s.id, { s, viva: estaViva(e), fim: ui.resumo[e]?.extinta ?? null, filhos: [] });
    });
    const raizes: No[] = [];
    for (const n of nos.values()) (nos.get(n.s.origem)?.filhos ?? raizes).push(n);
    /** Tira os galhos sem nenhum descendente vivo. */
    const podar = (n: No): boolean => {
        n.filhos = n.filhos.filter(podar);
        return opEsp.arvoreExtintas || n.viva || n.filhos.length > 0;
    };
    const total = nos.size;
    const lista = raizes.filter(podar);
    let ficaram = 0;
    const ramo = (l: No[]): HTMLElement => h("ul", null, ...l.sort((a, b) => a.s.surgiu - b.s.surgiu).map((n) => {
        ficaram++;
        const datas = n.viva ? `desde o ano ${dataDe(n.s.surgiu).ano}` : `ano ${dataDe(n.s.surgiu).ano}${n.fim !== null ? ` a ${dataDe(n.fim).ano}` : ""}`;
        return h("li", { class: n.viva ? "" : "sm-morta" },
            h("div", { class: "sm-ramo", title: n.s.partes.map((p) => parte(p)?.nome).join(", ") }, criatura(n.s, "sm-criatura-p"), h("strong", { text: n.s.nome }), n.s.sapiente >= 0 ? h("span", { class: "sm-selo", text: "inteligente" }) : null,
                h("span", { class: "sm-lista-detalhe", text: `${nomeDieta(n.s.dieta).toLowerCase()}, ${pesoTexto(n.s.massa)} · ${datas}${n.viva ? "" : " †"}` })),
            n.filhos.length ? ramo(n.filhos) : null);
    }));
    const arv = lista.length ? ramo(lista) : h("p", { class: "sm-vazio-peq", text: "Ainda não há animais." });
    caixa.replaceChildren(h("div", { class: "sm-arvore" }, arv), ficaram < total ? h("p", { class: "sm-opcoes-dica", text: `${nf(total - ficaram)} espécies de galhos que acabaram estão escondidas.` }) : "");
}


function renderEspecies() {
    const el = $("#sm-aba-especies");
    if (!painel.montadoEspecies) {
        painel.montadoEspecies = true;
        painel.editando = null;
        const base = h("select", { "aria-label": "Espécie de base" }, ...ui.especies.map((e) => h("option", { value: e.id, text: e.nome })));
        const nome = h("input", { type: "text", maxLength: 40, placeholder: "Nome da nova espécie" });
        const cor = h("input", { type: "color", value: "#a78bfa", "aria-label": "Cor" });
        const form = h("form", { class: "sm-nova-esp" },
            h("label", { class: "sm-campo" }, h("span", { text: "Nome" }), nome),
            h("label", { class: "sm-campo" }, h("span", { text: "Copiar características de" }), base),
            h("label", { class: "sm-campo sm-campo-cor" }, h("span", { text: "Cor" }), cor),
            h("button", { type: "submit", class: "sm-btn sm-principal", text: "Criar espécie" }));
        form.onsubmit = (e) => {
            e.preventDefault();
            if (!nome.value.trim()) return avisoRapido("Dê um nome para a espécie.", "erro");
            cmd({ t: "nova-especie", base: base.value, nome: nome.value.trim(), cor: cor.value });
            nome.value = "";
            setTimeout(() => {
                painel.montadoEspecies = false;
                renderEspecies();
            }, 400);
        };
        const ext = h("input", { type: "checkbox", checked: opEsp.arvoreExtintas });
        ext.onchange = () => {
            opEsp.arvoreExtintas = ext.checked;
            renderArvore();
        };
        opEsp.chaveArvore = "";
        el.replaceChildren(h("p", { id: "sm-especies-resumo", class: "sm-insp-sub" }), h("div", { id: "sm-especies-lista" }),
            secao("Árvore da vida", h("label", { class: "sm-check" }, ext, h("span", { text: "Mostrar também os galhos que acabaram" })), h("div", { id: "sm-arvore" })), secao("Nova espécie", h("p", { class: "sm-opcoes-dica", text: "A nova espécie começa igual à de base. Depois use Editar para mudar o que quiser, e a ferramenta Criar organismos para soltá-la." }), form));
    }
    const lista = $("#sm-especies-lista");
    if (painel.editando) return;
    const ordem = ordemEsp();
    // A ordem só muda quando uma espécie surge ou some, para os cartões não trocarem de lugar debaixo do mouse
    const agora = ordem.filter(estaViva).map((e) => ui.especies[e].id);
    if (agora.length !== opEsp.ordem.length || agora.some((id) => !opEsp.ordem.includes(id))) opEsp.ordem = agora;
    const vivas = opEsp.ordem.map((id) => ui.especies.findIndex((s) => s.id === id));
    const extintas = ui.fosseis.length + ui.especies.filter((_, e) => ui.resumo[e] && !estaViva(e) && ui.resumo[e].extinta !== null).length;
    const espertas = vivas.filter((e) => ui.especies[e].sapiente >= 0).length;
    $("#sm-especies-resumo").textContent = `${nf(vivas.length)} ${vivas.length === 1 ? "espécie viva" : "espécies vivas"}, ${nf(extintas)} ${extintas === 1 ? "extinta" : "extintas"}${espertas ? `, ${nf(espertas)} ${espertas === 1 ? "inteligente" : "inteligentes"}` : ""}.${ui.regras.evolucao > 0 ? "" : " A evolução está desligada (aba Regras)."}`;
    // As que nunca foram soltas ou já sumiram aparecem no fim, para poder editar e soltar
    lista.replaceChildren(...[...vivas, ...ordem.filter((e) => !estaViva(e) && !ui.especies[e].geracao)].map((e) => cartaoEspecie(ui.especies[e], e)));
    renderArvore();
}

const nomeDaEspecie = (id: string) => (ui.especies.find((s) => s.id === id) ?? ui.fosseis.find((s) => s.id === id))?.nome ?? "uma espécie esquecida";

function cartaoEspecie(esp: Especie, e: number) {
    const r = ui.resumo[e];
    const n = r ? r.ind + r.agr : 0;
    const presas = esp.presas.map((id) => ui.especies.find((x) => x.id === id)?.nome.toLowerCase() ?? id);
    const card = h("article", { class: "sm-esp" },
        h("div", { class: "sm-esp-cab" }, criatura(esp),
            h("div", { class: "sm-esp-nome" }, h("h3", { text: esp.nome }), h("p", { class: "sm-insp-sub", text: `${nomeDieta(esp.dieta)} · ${pesoTexto(esp.massa)} · novos membros: ${esp.modo === "individual" ? "um por um" : "agregados"}` })),
            h("span", { class: "sm-valor sm-esp-n", text: fmt(n) })),
        esp.partes.length ? h("ul", { class: "sm-fichas" }, ...esp.partes.map((p) => h("li", { title: parte(p)?.descricao, text: parte(p)?.nome }))) : null,
        h("dl", { class: "sm-dados" },
            ...linhaDado("Inteligência", h("span", null, barra(Math.min(1, esp.cerebro / CEREBRO_SAPIENTE), esp.cerebro >= CEREBRO_SAPIENTE ? "#facc15" : "#60a5fa"), ` ${faseCerebro(esp)}`), "Com 100% e mãos, a espécie começa a fundar povos"),
            ...(r?.povos ? linhaDado("Povos", `${nf(r.povos)}, com ${fmt(r.pessoas)} pessoas`) : []),
            ...(esp.geracao ? linhaDado("Origem", `${nomeDaEspecie(esp.origem)}, ${textoData(esp.surgiu)}`) : []),
            ...linhaDado("Ataque e defesa", `x${nf(esp.ataque, 1)} e x${nf(esp.defesa, 1)}`),
            ...linhaDado("Agora", r ? `${fmt(r.ind)} um por um, ${fmt(r.agr)} agregados` : "-"),
            ...(esp.presas.length ? linhaDado("Caça", presas.join(", ")) : []),
            ...linhaDado("Habitat", esp.habitat.map((b) => BIOMAS[b].nome.toLowerCase()).join(", ") || "nenhum preferido"),
            ...linhaDado("Clima ideal", `${nf(esp.tempIdeal)} °C, tolera ±${nf(esp.tolerancia)} °C`),
            ...(r && r.g ? linhaDado("Genes médios", textoGenes(r.g)) : []),
            ...(r && r.extinta !== null && n < 0.5 ? linhaDado("Situação", `extinta em ${textoData(r.extinta)}`) : [])),
        h("div", { class: "sm-acoes-peq" },
            h("button", { class: "sm-btn sm-peq", text: "Editar", onclick: () => editarEspecie(esp, card) }),
            ...(n >= 1 ? [
                h("button", { class: "sm-btn sm-peq", text: "Evoluir", title: "A espécie inteira muda um pouco, na direção que ajuda onde ela vive", onclick: () => cmd({ t: "evoluir", esp: esp.id, modo: "mudar" }) }),
                h("button", { class: "sm-btn sm-peq", text: "Separar uma nova", title: "Um grupo dela vira uma espécie nova", onclick: () => cmd({ t: "evoluir", esp: esp.id, modo: "ramo" }) }),
                esp.sapiente < 0 ? h("button", { class: "sm-btn sm-peq", text: "Tornar inteligente", title: "Ganha mãos e inteligência, e tenta fundar uma aldeia", onclick: () => cmd({ t: "evoluir", esp: esp.id, modo: "despertar" }) }) : null,
            ] : []),
            h("button", {
                class: "sm-btn sm-peq", text: "Soltar no mapa", onclick: () => {
                    opc.organismos.esp = esp.id;
                    opc.organismos.modo = esp.modo;
                    escolherFerramenta("organismos");
                }
            }),
            r && r.ind > 0 ? h("button", { class: "sm-btn sm-peq", text: "Juntar todos os indivíduos", title: "Todos os simulados um por um viram parte das populações agregadas", onclick: () => cmd({ t: "agregar", esp: esp.id }) }) : null,
            h("button", {
                class: "sm-btn sm-peq", text: "Ver no mapa de população", onclick: () => {
                    mapa.camada = "populacao";
                    mapa.camadaEsp = e;
                    $<HTMLSelectElement>("#sm-camada").value = "populacao";
                    mapa.sujoRaster = true;
                    atualizarLegenda();
                }
            })));
    return card;
}

const DICAS_ESPECIE: Record<string, string> = {
    massa: "kg", vel: "tiles por passo", visao: "tiles", metabolismo: "energia por dia", ganhoVeg: "energia por unidade de planta",
    vidaMedia: "dias", maturidade: "dias", intervaloRepro: "dias", ninhada: "filhotes", tempIdeal: "°C", tolerancia: "°C",
    sede: "por dia (0 = não bebe)", densidadeMax: "por tile", ataque: "x", defesa: "x", cerebro: "100 = inteligente",
};

function editarEspecie(esp: Especie, card: HTMLElement) {
    painel.editando = esp.id;
    const form = h("form", { class: "sm-editor" });
    const campos: Record<string, HTMLInputElement | HTMLSelectElement> = {};
    const nome = h("input", { type: "text", value: esp.nome, maxLength: 40 });
    const plural = h("input", { type: "text", value: esp.plural, maxLength: 40 });
    const cor = h("input", { type: "color", value: esp.cor });
    const dieta = h("select", null, ...(["herbivoro", "onivoro", "carnivoro"] as Dieta[]).map((d) => h("option", { value: d, text: nomeDieta(d), selected: esp.dieta === d })));
    const modo = h("select", null, h("option", { value: "agregado", text: "População agregada", selected: esp.modo === "agregado" }), h("option", { value: "individual", text: "Um por um", selected: esp.modo === "individual" }));
    const noturno = h("input", { type: "checkbox", checked: esp.noturno });
    form.append(
        h("label", { class: "sm-campo" }, h("span", { text: "Nome" }), nome),
        h("label", { class: "sm-campo" }, h("span", { text: "Plural" }), plural),
        h("label", { class: "sm-campo sm-campo-cor" }, h("span", { text: "Cor" }), cor),
        h("label", { class: "sm-campo" }, h("span", { text: "Dieta" }), dieta),
        h("label", { class: "sm-campo" }, h("span", { text: "Novos membros" }), modo),
        h("label", { class: "sm-check" }, noturno, h("span", { text: "Descansa de dia (noturno)" })));
    const grade = h("div", { class: "sm-editor-grade" });
    for (const [k, [a, b]] of Object.entries(LIMITES_ESPECIE)) {
        const v = (esp as unknown as Record<string, number>)[k];
        const inp = h("input", { type: "number", min: a, max: b, step: "any", value: String(Number(v.toPrecision(3))), class: "sm-num" });
        campos[k] = inp;
        grade.append(h("label", { class: "sm-campo" }, h("span", { text: `${NOMES_ESPECIE[k] ?? k} (${DICAS_ESPECIE[k] ?? ""})` }), inp));
    }
    form.append(grade);
    const presas = h("fieldset", { class: "sm-checks" }, h("legend", { text: "Caça (para carnívoros e onívoros)" }));
    for (const [e, outra] of ui.especies.entries()) {
        if (outra.id === esp.id || (!estaViva(e) && !esp.presas.includes(outra.id) && outra.geracao > 0)) continue;
        presas.append(h("label", { class: "sm-check" }, h("input", { type: "checkbox", name: "presa", value: outra.id, checked: esp.presas.includes(outra.id) }), h("span", { text: outra.nome })));
    }
    const habitat = h("fieldset", { class: "sm-checks" }, h("legend", { text: "Habitat (onde come melhor e prefere ficar)" }));
    BIOMAS.forEach((bi, k) => {
        if (bi.agua) return;
        habitat.append(h("label", { class: "sm-check" }, h("input", { type: "checkbox", name: "habitat", value: String(k), checked: esp.habitat.includes(k) }), h("span", { text: bi.nome })));
    });
    const corpo = h("fieldset", { class: "sm-checks" }, h("legend", { text: "Partes do corpo (somam seus efeitos aos números acima)" }));
    for (const p of PARTES) if (p.id !== "moer") corpo.append(h("label", { class: "sm-check", title: p.descricao }, h("input", { type: "checkbox", value: p.id, checked: esp.partes.includes(p.id) }), h("span", { text: p.nome })));
    form.append(corpo, presas, habitat);
    const cancelar = h("button", { type: "button", class: "sm-btn", text: "Cancelar" });
    form.append(h("div", { class: "sm-dlg-botoes" }, cancelar, h("button", { type: "submit", class: "sm-btn sm-principal", text: "Salvar alterações" })));
    const fechar = () => {
        painel.editando = null;
        renderEspecies();
    };
    cancelar.onclick = fechar;
    form.onsubmit = (e) => {
        e.preventDefault();
        const mudar: Record<string, unknown> = {
            nome: nome.value.trim() || esp.nome, plural: plural.value.trim() || esp.plural, cor: cor.value, dieta: dieta.value, modo: modo.value, noturno: noturno.checked,
            partes: [...corpo.querySelectorAll<HTMLInputElement>("input:checked")].map((i) => i.value),
            presas: [...presas.querySelectorAll<HTMLInputElement>("input:checked")].map((i) => i.value),
            habitat: [...habitat.querySelectorAll<HTMLInputElement>("input:checked")].map((i) => Number(i.value)),
        };
        for (const [k, inp] of Object.entries(campos)) {
            const v = Number(inp.value);
            // Só o que foi mexido: o campo mostra o número arredondado
            if (Number.isFinite(v) && inp.value !== (inp as HTMLInputElement).defaultValue) mudar[k] = v;
        }
        cmd({ t: "especie", esp: esp.id, mudar: mudar as Partial<Especie> });
        avisoRapido(`${esp.nome}: alterações aplicadas.`, "ok");
        setTimeout(fechar, 300);
    };
    card.replaceChildren(h("h3", { text: `Editar ${esp.nome.toLowerCase()}` }), h("p", { class: "sm-opcoes-dica", text: "Os números fora dos limites são ajustados para o limite mais próximo. A mudança vale para todos os indivíduos e populações dessa espécie." }), form);
    nome.focus();
}

// ----- Aba Regras -----

const TEXTO_REGRAS: Record<string, string> = {
    tempGlobal: "Graus somados ao mundo inteiro (mudança climática). Os biomas se adaptam ao longo dos anos.",
    chuvaGlobal: "Multiplica a chuva em todo lugar.",
    crescimentoPlantas: "Multiplica a velocidade com que a vegetação cresce.",
    reproducao: "Multiplica o número de filhotes de todas as espécies.",
    mortalidade: "Multiplica as mortes por velhice.",
    mutacao: "Tamanho das mudanças nos genes de pais para filhos (0 = filhos iguais à média dos pais).",
    migracao: "Quanto as populações agregadas se espalham para as regiões vizinhas.",
    eventosAleatorios: "Secas, ondas de calor e frio, chuvas fortes e epidemias acontecendo sozinhos.",
    frequenciaEventos: "Multiplica a chance desses acontecimentos.",
    incendios: "Raios podem começar incêndios na vegetação seca.",
    doencas: "Doenças podem surgir e passar de um animal para outro.",
    limiteIndividuos: "Máximo de animais simulados um por um, por espécie. Os filhotes além disso entram na população agregada.",
    ritmoHistoria: "Velocidade com que os povos crescem, pesquisam e constroem. Em x4, um povo chega à pólvora em muito menos tempo.",
    agressividade: "Chance de um povo começar uma guerra (0 = ninguém ataca por conta própria).",
    revoltas: "Chance de revoluções, golpes e cidades que se separam (0 = nunca).",
    evolucao: "Velocidade com que as espécies mudam, se dividem e ficam (ou não) inteligentes. Em 0, as espécies ficam como estão.",
    limiteEspecies: "Quantas espécies vivas o mundo aguenta. Perto do limite, quase não surgem novas até que alguma se extinga. Muitas espécies deixam a simulação mais lenta.",
};

let regrasTimer: ReturnType<typeof setTimeout> | 0 = 0;
const regrasPendentes: Partial<Regras> = {};

function mudarRegra(k: keyof Regras, v: number | boolean) {
    (regrasPendentes as Record<string, unknown>)[k] = v;
    if (regrasTimer) clearTimeout(regrasTimer);
    regrasTimer = setTimeout(() => {
        regrasTimer = 0;
        cmd({ t: "regras", regras: { ...regrasPendentes } });
        for (const key of Object.keys(regrasPendentes)) delete (regrasPendentes as Record<string, unknown>)[key];
    }, 350);
}

function renderRegras() {
    const el = $("#sm-aba-regras");
    el.replaceChildren(h("p", { class: "sm-opcoes-dica", text: "As regras valem para o mundo inteiro e podem ser mudadas a qualquer momento. Cada mudança fica registrada no histórico." }));
    for (const k of Object.keys(REGRAS_PADRAO) as (keyof Regras)[]) {
        const v = ui.regras[k];
        if (typeof v === "boolean") {
            const ck = h("input", { type: "checkbox", checked: v });
            ck.onchange = () => mudarRegra(k, ck.checked);
            el.append(h("div", { class: "sm-regra" }, h("label", { class: "sm-check" }, ck, h("strong", { text: NOMES_REGRAS[k] })), h("p", { class: "sm-opcoes-dica", text: TEXTO_REGRAS[k] })));
        } else {
            const [a, b] = LIMITES_REGRAS[k];
            const passo = k === "limiteIndividuos" ? 10 : k === "limiteEspecies" ? 1 : k === "tempGlobal" ? 0.5 : 0.05;
            const texto = (x: number) => k === "tempGlobal" ? `${x > 0 ? "+" : ""}${nf(x, 1)} °C` : k === "limiteIndividuos" || k === "limiteEspecies" ? nf(x) : `x${nf(x, 2)}`;
            el.append(h("div", { class: "sm-regra" }, deslizante(NOMES_REGRAS[k], a, b, passo, v, texto, (x) => mudarRegra(k, x)), h("p", { class: "sm-opcoes-dica", text: TEXTO_REGRAS[k] })));
        }
    }
    el.append(h("button", { class: "sm-btn", text: "Voltar às regras padrão", onclick: () => cmd({ t: "regras", regras: { ...REGRAS_PADRAO } }) }));
}

// ---------- Início da página ----------

function ligarBotoes() {
    $("#sm-novo").onclick = () => abrirNovo();
    $("#sm-importar").onclick = () => importar();
    $("#sm-comparar").onclick = () => compararMundos();
    const form = $<HTMLFormElement>("#sm-form");
    const camposTerreno = ["semente", "tamanho", "largura", "altura", "agua", "continentes", "montanhas", "temperatura", "variacao", "umidade", "vegetacao", "inicio"];
    const pn = $(".sm-painel");
    pn.addEventListener("pointerdown", () => (painel.apertado = true));
    for (const ev of ["pointerup", "pointercancel"]) document.addEventListener(ev, () => setTimeout(() => (painel.apertado = false), 0));
    form.addEventListener("input", (e) => {
        atualizarFormulario();
        const nome = (e.target as HTMLInputElement).name;
        if (camposTerreno.includes(nome)) pedirPrevia();
    });
    form.addEventListener("change", (e) => {
        const nome = (e.target as HTMLInputElement).name;
        // Na vida primitiva os povos vêm da evolução; dá para pôr humanos mesmo assim
        if (nome === "inicio") $<HTMLInputElement>("[name=povos]", form).value = (e.target as HTMLInputElement).value === "primordial" ? "0" : "4";
        atualizarFormulario();
        if (camposTerreno.includes(nome)) pedirPrevia();
    });
    form.onsubmit = (e) => {
        e.preventDefault();
        criarDoFormulario();
    };
    $("#sm-sortear").onclick = () => {
        $<HTMLInputElement>("[name=semente]", form).value = sementeAleatoria();
        pedirPrevia();
    };
    $("#sm-cancelar-novo").onclick = () => abrirLista();
    $("#sm-voltar").onclick = () => voltarParaLista();
    $("#sm-salvar").onclick = () => salvar(true);
    $("#sm-nome").onclick = () => renomearAberto();
    const menu = $<HTMLDetailsElement>("#sm-menu");
    const acaoMenu = (sel: string, f: () => void) => {
        $(sel).onclick = () => {
            menu.open = false;
            f();
        };
    };
    acaoMenu("#sm-m-copia", () => salvar(true, true));
    acaoMenu("#sm-m-exportar", () => exportarAberto());
    acaoMenu("#sm-m-renomear", () => renomearAberto());
    acaoMenu("#sm-m-fechar", () => voltarParaLista());
    document.addEventListener("click", (e) => {
        if (menu.open && !menu.contains(e.target as Node)) menu.open = false;
    });
    $("#sm-play").onclick = () => (ui.rodando || ui.avancando ? pausar() : tocar());
    $("#sm-passo").onclick = () => pausarEPasso();
    const vels = $("#sm-vels");
    vels.replaceChildren(...VELOCIDADES.map((v, k) => h("button", { type: "button", class: "sm-vel", text: `${v}x`, title: `${v}x (tecla ${k + 1})`, dataset: { vel: String(v) }, onclick: () => tocar(v) })));
    for (const b of document.querySelectorAll<HTMLButtonElement>("[data-dias]")) b.onclick = () => avancar(Number(b.dataset.dias));
    $("#sm-ate").onclick = () => avancarAte();
    $("#sm-zoom-mais").onclick = () => mapa.zoom(1.3, mapa.cv.width / 2, mapa.cv.height / 2);
    $("#sm-zoom-menos").onclick = () => mapa.zoom(1 / 1.3, mapa.cv.width / 2, mapa.cv.height / 2);
    $("#sm-enquadrar").onclick = () => mapa.enquadrar();
    for (const b of document.querySelectorAll<HTMLButtonElement>(".sm-aba")) b.onclick = () => painel.trocar(b.dataset.aba as Aba);
}

function iniciarPagina() {
    ui.motor = new Motor(aoMotor);
    ligarBotoes();
    ligarMapa();
    abrirLista();
    setInterval(() => {
        if (ui.tela === "sim" && ui.mundo && ui.bdOk && !ui.erro && !ui.salvando && (ui.sujo || ui.passo !== ui.passoSalvo)) salvar(false);
        atualizarCabecalho();
    }, 60000);
    setInterval(() => atualizarCabecalho(), 5000);
    window.addEventListener("beforeunload", (e) => {
        if (ui.tela === "sim" && ui.mundo && (ui.sujo || ui.passo !== ui.passoSalvo)) {
            e.preventDefault();
            e.returnValue = "";
        }
    });
    document.addEventListener("visibilitychange", () => {
        if (document.hidden && ui.tela === "sim" && ui.mundo && ui.bdOk && !ui.erro && (ui.sujo || ui.passo !== ui.passoSalvo)) salvar(false);
    });
}

// #endregion

// O mesmo arquivo serve de Worker (motor) e de página (interface). No Node (testes), só exporta as funções.
{
    const escopo = globalThis as unknown as { WorkerGlobalScope?: new () => unknown; document?: Document };
    if (typeof escopo.WorkerGlobalScope === "function" && globalThis instanceof escopo.WorkerGlobalScope) iniciarWorker();
    else if (escopo.document && escopo.document.getElementById("sm-lista")) iniciarPagina();
}
