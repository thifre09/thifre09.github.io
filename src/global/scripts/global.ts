import * as Auth from "../../supabase/auth.js";
import { supabase } from "../../supabase/client.js";

export interface TabNavigationOptions<T extends string> {
    /** Nomes dos menus. Cada um precisa de um painel com id igual ao nome. */
    menus: readonly T[];
    /** Efeitos especiais executados ao entrar em um menu específico. */
    onEnter?: Partial<Record<T, () => void>>;
    /** Executada em toda troca de menu, depois do onEnter. */
    onChange?: (id: T, previous: T | undefined) => void;
    /** Id da barra de navegação que contém o indicador. */
    navBarId?: string;
    /** Prefixo do id dos botões (ex.: "button-header-" + "game"). */
    buttonPrefix?: string;
    /** Classe aplicada ao botão ativo. */
    activeClass?: string;
    /** Valor de display aplicado ao painel visível. */
    displayType?: string;
    /** Menu exibido inicialmente. Se omitido, não ativa nenhum. */
    initial?: T;
}

function getElement<E extends HTMLElement = HTMLElement>(id: string): E {
    const el = document.getElementById(id);
    if (!el) throw new Error(`Elemento com id "${id}" não encontrado.`);
    return el as E;
}

export function setupTabNavigation<T extends string>({
    menus,
    onEnter = {},
    onChange,
    navBarId = "nav-bar",
    buttonPrefix = "button-header-",
    activeClass = "nav-bar-ativo",
    displayType = "flex",
    initial,
}: TabNavigationOptions<T>) {
    const navBar = getElement(navBarId);

    const tabs = menus.map((name) => ({
        name,
        button: getElement(`${buttonPrefix}${name}`),
        panel: getElement(name),
    }));

    let current: T | undefined;

    function updateIndicator(activeButton: HTMLElement) {
        navBar.style.setProperty("--indicator-left", `${activeButton.offsetLeft}px`);
        navBar.style.setProperty("--indicator-width", `${activeButton.offsetWidth}px`);
    }

    function changeTo(id: T) {
        const previous = current;

        for (const tab of tabs) {
            const isActive = tab.name === id;
            tab.panel.style.display = isActive ? displayType : "none";
            tab.button.classList.toggle(activeClass, isActive);
            if (isActive) updateIndicator(tab.button);
        }
        current = id;

        onEnter[id]?.();
        onChange?.(id, previous);
    }

    for (const tab of tabs) {
        tab.button.addEventListener("click", () => changeTo(tab.name));
    }

    window.addEventListener("resize", () => {
        const active = tabs.find((t) => t.name === current);
        if (active) updateIndicator(active.button);
    });

    const resizeObserver = new ResizeObserver(() => {
        const active = tabs.find((t) => t.name === current);
        if (active) updateIndicator(active.button);
    });
    tabs.forEach((tab) => resizeObserver.observe(tab.button));

    if (initial) {
        const initialize = () => {
            changeTo(initial);
        };

        if (document.readyState === "loading") {
            document.addEventListener("DOMContentLoaded", initialize, { once: true });
        } else {
            initialize();
        }
    }

    return { changeTo };
}


export function mover(objeto: HTMLElement) {
    let shiftX: number, shiftY: number;
    let isDragging = false;
    let animationFrameId: number | null = null;

    const MOVE_THRESHOLD = 5;

    let targetX = 0;
    let targetY = 0;

    const style = getComputedStyle(objeto);
    const matrix = new DOMMatrix(style.transform);

    let translateX = matrix.m41;
    let translateY = matrix.m42;

    const updatePosition = () => {
        if (!isDragging) {
            animationFrameId = null;
            return;
        }

        objeto.style.transform =
            `translate(${targetX}px, ${targetY}px)`;

        animationFrameId = requestAnimationFrame(updatePosition);
    };

    objeto.addEventListener('mousedown', (e: MouseEvent) => {
        if (e.button !== 0) return;

        const rect = objeto.getBoundingClientRect();

        shiftX = e.clientX - rect.left;
        shiftY = e.clientY - rect.top;

        const startX = e.clientX;
        const startY = e.clientY;

        isDragging = false;

        const onMouseMove = (e: MouseEvent) => {
            if (!isDragging &&
                (Math.abs(e.clientX - startX) > MOVE_THRESHOLD ||
                    Math.abs(e.clientY - startY) > MOVE_THRESHOLD)) {

                isDragging = true;
                animationFrameId = requestAnimationFrame(updatePosition);
            }

            if (isDragging) {
                targetX = translateX + e.clientX - startX;
                targetY = translateY + e.clientY - startY;
            }
        };

        const onMouseUp = () => {
            document.removeEventListener('mousemove', onMouseMove);
            document.removeEventListener('mouseup', onMouseUp);

            isDragging = false;

            if (animationFrameId !== null) {
                cancelAnimationFrame(animationFrameId);
                animationFrameId = null;
            }

            translateX = targetX;
            translateY = targetY;
        };

        document.addEventListener('mousemove', onMouseMove);
        document.addEventListener('mouseup', onMouseUp);
    });
}

export interface SaveOption {
    /** Executada ao confirmar com a ação "salvar". */
    save: () => void | Promise<void>;
    /** Executada ao confirmar com a ação "carregar". */
    load: () => void | Promise<void>;
    /** Se true, exige usuário logado para salvar/carregar nesta opção. */
    requiresLogin?: boolean;
}

export interface SaveLoadUIOptions<T extends string> {
    /** Uma entrada por opção; a chave é o id do elemento da opção no HTML. */
    options: Record<T, SaveOption>;
    /** Ação selecionada inicialmente. Se omitida, nenhuma vem marcada. */
    defaultAction?: "save" | "load";
    /** Opção selecionada inicialmente (id do elemento). Se omitida, nenhuma vem marcada. */
    defaultOption?: NoInfer<T>;
    /** Usada nas opções com `requiresLogin`. */
    isUserLoggedIn?: () => any;
    saveActionId?: string;
    loadActionId?: string;
    /** Id do botão de confirmar. Se omitido, chame `confirm()` manualmente. */
    confirmButtonId?: string;
    autoSaveCheckboxId?: string;
    notificationId?: string;
    /** Tempo (ms) que a notificação fica visível. */
    notificationDuration?: number;
    saveMessage?: string;
    chosenActionClass?: string;
    chosenOptionClass?: string;
}

export function setupSaveLoadUI<T extends string>({
    options,
    defaultAction = "save",
    defaultOption,
    isUserLoggedIn = () => false,
    saveActionId = "save-action",
    loadActionId = "load-action",
    confirmButtonId = "confirm-save-load",
    autoSaveCheckboxId = "auto-save",
    notificationId = "save-notification",
    notificationDuration = 3000,
    saveMessage = "Dados salvos com sucesso!",
    chosenActionClass = "acao-escolhida",
    chosenOptionClass = "opcao-escolhida",
}: SaveLoadUIOptions<T>) {
    type Action = "save" | "load";

    const optionNames = Object.keys(options) as T[];
    const actionButtons: Record<Action, HTMLElement> = {
        save: getElement(saveActionId),
        load: getElement(loadActionId),
    };
    const optionButtons = optionNames.map((name) => ({ name, el: getElement(name) }));

    let selectedAction: Action | undefined;
    let selectedOption: T | undefined;
    let notificationTimeout: number | undefined;

    /** Indica se o checkbox de auto save está marcado. */
    function isAutoSaveEnabled(): boolean {
        return getElement<HTMLInputElement>(autoSaveCheckboxId).checked;
    }

    /** Marca visualmente a ação (salvar/carregar) selecionada. */
    function selectAction(action: Action) {
        selectedAction = action;
        document.querySelector(`.${chosenActionClass}`)?.classList.remove(chosenActionClass);
        actionButtons[action].classList.add(chosenActionClass);
    }

    /** Marca visualmente a opção (local/json/sql/online) selecionada. */
    function selectOption(name: T) {
        selectedOption = name;
        document.querySelector(`.${chosenOptionClass}`)?.classList.remove(chosenOptionClass);
        optionButtons.find((o) => o.name === name)!.el.classList.add(chosenOptionClass);
    }

    /** Mostra a notificação por alguns segundos. */
    function showNotification(message: string) {
        const notification = getElement<HTMLDivElement>(notificationId);
        notification.querySelector("p")!.innerText = message;
        notification.style.display = "block";
        clearTimeout(notificationTimeout);
        notificationTimeout = window.setTimeout(() => {
            notification.style.display = "none";
        }, notificationDuration);
    }

    /** Executa a ação escolhida (salvar/carregar) com a opção escolhida. */
    async function confirm() {
        if (!selectedAction || !selectedOption) {
            alert("Por favor, selecione uma ação e uma opção.");
            return;
        }

        const option = options[selectedOption];
        if (option.requiresLogin && !isUserLoggedIn()) {
            const verb = selectedAction === "save" ? "salvar" : "carregar";
            alert(`Você precisa estar logado para ${verb} online.`);
            return;
        }

        if (selectedAction === "save") {
            await option.save();
            showNotification(saveMessage);
        } else {
            await option.load();
        }
    }

    actionButtons.save.addEventListener("click", () => selectAction("save"));
    actionButtons.load.addEventListener("click", () => selectAction("load"));
    for (const { name, el } of optionButtons) {
        el.addEventListener("click", () => selectOption(name));
    }
    if (confirmButtonId) {
        getElement(confirmButtonId).addEventListener("click", confirm);
    }

    if (defaultAction) selectAction(defaultAction);
    if (defaultOption) selectOption(defaultOption);

    return { isAutoSaveEnabled, selectAction, selectOption, confirm, showNotification };
}

export function downloadFile(filename: string, content: string, type: string) {
    const blob = new Blob([content], { type });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
}

/** Salva o estado atual no armazenamento local do navegador. */
export function saveToLocalStorage(id: string, jsonFunction: () => string) {
    localStorage.setItem(id, jsonFunction());
}

/** Carrega o estado salvo no armazenamento local do navegador. */
export function loadFromLocalStorage(id: string, loadCallback: (json: string | null) => void) {
    const json = localStorage.getItem(id);

    if (json) {
        loadCallback(json);
    }
}

/** Exporta o banco atual como arquivo JSON. */
export function saveToJson(downloadName: string, type: string, jsonFunction: () => string) {
    const json = jsonFunction();
    const blob = new Blob([json], { type: type });

    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = downloadName;
    a.click();

    URL.revokeObjectURL(url);
}

/** Importa um banco a partir de um arquivo JSON escolhido pelo usuário. */
export function loadFromJson(inputAccept: string, loadCallback: (json: string) => void) {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = inputAccept;
    input.onchange = (e) => {
        const file = (e.target as HTMLInputElement).files?.[0];
        if (!file) return;

        const reader = new FileReader();
        reader.onload = (e) => {
            const json = (e.target as FileReader).result as string;
            loadCallback(json);
        };
        reader.readAsText(file);
    };
    input.click();
}

/** Salva o estado atual no Supabase quando o usuário está autenticado. */
export async function saveToSupabase(columnName: string, jsonFunction: () => string) {
    if (!(await Auth.isUserLoggedIn())) return;
    const user = await Auth.getSelectedUser();
    if (!user) return;

    const { error } = await supabase.from("profiles")
        .update({
            [columnName]: JSON.parse(jsonFunction())
        }).eq("id", user.id)
    console.log(error);
}

/** Carrega do Supabase o banco salvo pelo usuário autenticado. */
export async function loadFromSupabase(columnName: string, loadCallback: (json: string | null) => void) {
    if (!(await Auth.isUserLoggedIn())) return;
    const user = await Auth.getSelectedUser();
    if (!user) return;

    const { data, error } = await supabase.from("profiles")
        .select(columnName).eq("id", user.id)
    if (error) return;
    const json = JSON.stringify(data[0][columnName]);

    loadCallback(json);
}

export async function setupLoadUser(supabaseColumnName: string, localStorageKey: string, transformFromJson: (json: string | null) => void) {
    window.addEventListener("selectedUserChanged", async () => {
        if (await Auth.isUserLoggedIn()) {
            await loadFromSupabase(supabaseColumnName, transformFromJson);
        } else {
            loadFromLocalStorage(localStorageKey, transformFromJson);
        }
    });

    window.addEventListener("DOMContentLoaded", async () => {
        if (await Auth.isUserLoggedIn()) {
            await loadFromSupabase(supabaseColumnName, transformFromJson);
        } else {
            loadFromLocalStorage(localStorageKey, transformFromJson);
        }
    });
}