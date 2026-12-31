import * as G from "../../../../global/scripts/global.js";
import * as Auth from "../../../../supabase/auth.js";

/*
 * Liga o Super Chess (src/pages/super-chess/super-chess.html) ao Supabase, com as mesmas funções das outras páginas:
 * - guarda os decks, as partidas anteriores e as preferências na coluna "super_chess" (jsonb) da tabela profiles;
 * - dá o nome da conta, que vira o nome no online.
 * O jogo é um script comum e chega antes deste módulo: ele espera por window.superChessNuvem.
 */

const COLUNA = "super_chess";

interface NuvemSuperChess {
    usuario(): Promise<string | null>;
    carregar(id: string): Promise<unknown>;
    salvar(id: string, dados: unknown): Promise<void>;
    nomeDaConta(): Promise<string | null>;
}

declare global {
    interface Window {
        superChessNuvem?: NuvemSuperChess;
        superChessNuvemPronta?: (nuvem: NuvemSuperChess) => void;
    }
}

/** Id da conta cujos dados o jogo usa (a escolhida no painel de admin, se houver), ou null sem login. */
async function usuario() {
    if (!(await Auth.isUserLoggedIn())) return null;
    return (await Auth.getSelectedUser())?.id ?? null;
}

/** Lê uma coluna da conta. Lança erro se não conseguir: assim o jogo não troca a cópia da conta pela daqui. */
async function ler(coluna: string, id: string) {
    if ((await usuario()) !== id) throw new Error("A conta mudou durante a leitura.");
    let json: string | null | undefined;
    await G.loadFromSupabase(coluna, (texto) => { json = texto; });
    if (json === undefined) throw new Error("Não foi possível ler a conta do site.");
    return json ? JSON.parse(json) : null;
}

const nuvem: NuvemSuperChess = {
    usuario,
    carregar: (id) => ler(COLUNA, id),

    async salvar(id, dados) {
        // Se o admin trocou de usuário enquanto o jogo montava o pacote, não grava: os dados de uma conta não vão para a outra.
        if ((await usuario()) !== id) throw new Error("A conta mudou antes de gravar.");
        await G.saveToSupabase(COLUNA, () => JSON.stringify(dados));
    },

    async nomeDaConta() {
        const id = await usuario();
        if (!id) return null;
        const nome = await ler("username", id).catch(() => null);
        return typeof nome === "string" && nome.trim() ? nome.trim() : null;
    },
};

window.superChessNuvem = nuvem;
window.superChessNuvemPronta?.(nuvem);
