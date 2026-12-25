import * as G from "../others/global.js";
import * as Auth from "../supabase/auth.js";

/*
 * Liga a mesa (src/html/thifreVTT.html) ao resto do site:
 * - guarda as campanhas do mestre na coluna "thifreVTT" (jsonb) da tabela profiles, com as mesmas funções das outras páginas;
 * - dá o nome da conta, que vira o nome na mesa;
 * - encaixa a mesa embaixo do banner principal, que o menu.js coloca no topo da página.
 * A mesa é um script comum e chega antes deste módulo: ela espera por window.vttNuvem.
 */

const COLUNA = "thifreVTT";

interface NuvemVTT {
    usuario(): Promise<string | null>;
    carregar(id: string): Promise<unknown>;
    salvar(id: string, dados: unknown): Promise<void>;
    nomeDaConta(): Promise<string | null>;
    guardaImagens(): Promise<boolean>;
}

declare global {
    interface Window {
        vttNuvem?: NuvemVTT;
        vttNuvemPronta?: (nuvem: NuvemVTT) => void;
    }
}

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
