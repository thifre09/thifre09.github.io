import * as Auth from "../../supabase/auth.js";
import { supabase } from "../../supabase/client.js";
function getElement(id) {
    const el = document.getElementById(id);
    if (!el)
        throw new Error(`Elemento com id "${id}" não encontrado.`);
    return el;
}
export function setupTabNavigation({ menus, onEnter = {}, onChange, navBarId = "nav-bar", buttonPrefix = "button-header-", activeClass = "nav-bar-ativo", displayType = "flex", initial, }) {
    const navBar = getElement(navBarId);
    const tabs = menus.map((name) => ({
        name,
        button: getElement(`${buttonPrefix}${name}`),
        panel: getElement(name),
    }));
    let current;
    function updateIndicator(activeButton) {
        navBar.style.setProperty("--indicator-left", `${activeButton.offsetLeft}px`);
        navBar.style.setProperty("--indicator-width", `${activeButton.offsetWidth}px`);
    }
    function changeTo(id) {
        const previous = current;
        for (const tab of tabs) {
            const isActive = tab.name === id;
            tab.panel.style.display = isActive ? displayType : "none";
            tab.button.classList.toggle(activeClass, isActive);
            if (isActive)
                updateIndicator(tab.button);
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
        if (active)
            updateIndicator(active.button);
    });
    const resizeObserver = new ResizeObserver(() => {
        const active = tabs.find((t) => t.name === current);
        if (active)
            updateIndicator(active.button);
    });
    tabs.forEach((tab) => resizeObserver.observe(tab.button));
    if (initial) {
        const initialize = () => {
            changeTo(initial);
        };
        if (document.readyState === "loading") {
            document.addEventListener("DOMContentLoaded", initialize, { once: true });
        }
        else {
            initialize();
        }
    }
    return { changeTo };
}
export function mover(objeto) {
    let shiftX, shiftY;
    let isDragging = false;
    let animationFrameId = null;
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
    objeto.addEventListener('mousedown', (e) => {
        if (e.button !== 0)
            return;
        const rect = objeto.getBoundingClientRect();
        shiftX = e.clientX - rect.left;
        shiftY = e.clientY - rect.top;
        const startX = e.clientX;
        const startY = e.clientY;
        isDragging = false;
        const onMouseMove = (e) => {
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
export function setupSaveLoadUI({ options, defaultAction = "save", defaultOption, isUserLoggedIn = () => false, saveActionId = "save-action", loadActionId = "load-action", confirmButtonId = "confirm-save-load", autoSaveCheckboxId = "auto-save", notificationId = "save-notification", notificationDuration = 3000, saveMessage = "Dados salvos com sucesso!", chosenActionClass = "acao-escolhida", chosenOptionClass = "opcao-escolhida", }) {
    const optionNames = Object.keys(options);
    const actionButtons = {
        save: getElement(saveActionId),
        load: getElement(loadActionId),
    };
    const optionButtons = optionNames.map((name) => ({ name, el: getElement(name) }));
    let selectedAction;
    let selectedOption;
    let notificationTimeout;
    /** Indica se o checkbox de auto save está marcado. */
    function isAutoSaveEnabled() {
        return getElement(autoSaveCheckboxId).checked;
    }
    /** Marca visualmente a ação (salvar/carregar) selecionada. */
    function selectAction(action) {
        selectedAction = action;
        document.querySelector(`.${chosenActionClass}`)?.classList.remove(chosenActionClass);
        actionButtons[action].classList.add(chosenActionClass);
    }
    /** Marca visualmente a opção (local/json/sql/online) selecionada. */
    function selectOption(name) {
        selectedOption = name;
        document.querySelector(`.${chosenOptionClass}`)?.classList.remove(chosenOptionClass);
        optionButtons.find((o) => o.name === name).el.classList.add(chosenOptionClass);
    }
    /** Mostra a notificação por alguns segundos. */
    function showNotification(message) {
        const notification = getElement(notificationId);
        notification.querySelector("p").innerText = message;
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
        }
        else {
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
    if (defaultAction)
        selectAction(defaultAction);
    if (defaultOption)
        selectOption(defaultOption);
    return { isAutoSaveEnabled, selectAction, selectOption, confirm, showNotification };
}
export function downloadFile(filename, content, type) {
    const blob = new Blob([content], { type });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
}
/** Salva o estado atual no armazenamento local do navegador. */
export function saveToLocalStorage(id, jsonFunction) {
    localStorage.setItem(id, jsonFunction());
}
/** Carrega o estado salvo no armazenamento local do navegador. */
export function loadFromLocalStorage(id, loadCallback) {
    const json = localStorage.getItem(id);
    if (json) {
        loadCallback(json);
    }
}
/** Exporta o banco atual como arquivo JSON. */
export function saveToJson(downloadName, type, jsonFunction) {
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
export function loadFromJson(inputAccept, loadCallback) {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = inputAccept;
    input.onchange = (e) => {
        const file = e.target.files?.[0];
        if (!file)
            return;
        const reader = new FileReader();
        reader.onload = (e) => {
            const json = e.target.result;
            loadCallback(json);
        };
        reader.readAsText(file);
    };
    input.click();
}
/** Salva o estado atual no Supabase quando o usuário está autenticado. */
export async function saveToSupabase(columnName, jsonFunction) {
    if (!(await Auth.isUserLoggedIn()))
        return;
    const user = await Auth.getSelectedUser();
    if (!user)
        return;
    const { error } = await supabase.from("profiles")
        .update({
            [columnName]: JSON.parse(jsonFunction())
        }).eq("id", user.id);
    console.log(error);
}
/** Carrega do Supabase o banco salvo pelo usuário autenticado. */
export async function loadFromSupabase(columnName, loadCallback) {
    if (!(await Auth.isUserLoggedIn()))
        return;
    const user = await Auth.getSelectedUser();
    if (!user)
        return;
    const { data, error } = await supabase.from("profiles")
        .select(columnName).eq("id", user.id);
    if (error)
        return;
    const json = JSON.stringify(data[0][columnName]);
    loadCallback(json);
}
export async function setupLoadUser(supabaseColumnName, localStorageKey, transformFromJson) {
    window.addEventListener("selectedUserChanged", async () => {
        if (await Auth.isUserLoggedIn()) {
            await loadFromSupabase(supabaseColumnName, transformFromJson);
        }
        else {
            loadFromLocalStorage(localStorageKey, transformFromJson);
        }
    });
    window.addEventListener("DOMContentLoaded", async () => {
        if (await Auth.isUserLoggedIn()) {
            await loadFromSupabase(supabaseColumnName, transformFromJson);
        }
        else {
            loadFromLocalStorage(localStorageKey, transformFromJson);
        }
    });
}
