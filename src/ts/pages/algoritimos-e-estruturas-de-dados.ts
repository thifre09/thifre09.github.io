import { setupTabNavigation } from "../others/global.js";

export type VisualizationKind =
    | "array"
    | "string"
    | "matrix"
    | "dictionary"
    | "set"
    | "stack"
    | "queue"
    | "sorting"
    | "binary-search"
    | "recursion"
    | "prefix-sum"
    | "two-pointers";

type Tone = "info" | "error" | "success";

interface Shell {
    root: HTMLElement;
    stage: HTMLElement;
    controls: HTMLFieldSetElement;
    onStop?: () => void;
    say(message: string, tone?: Tone): void;
    setBusy(busy: boolean): void;
}

/* ------------------------------------------------------------------ */
/* Utilitários                                                         */
/* ------------------------------------------------------------------ */

let timer: number | undefined;

/** Cancela qualquer animação em andamento (chamado ao trocar de conteúdo). */
export function stopVisualization() {
    if (timer !== undefined) {
        window.clearTimeout(timer);
        timer = undefined;
    }
}

function el<K extends keyof HTMLElementTagNameMap>(tag: K, className?: string, text?: string): HTMLElementTagNameMap[K] {
    const element = document.createElement(tag);
    if (className) element.className = className;
    if (text !== undefined) element.textContent = text;
    return element;
}

function actionButton(label: string, onClick: () => void, variant: "primary" | "ghost" | "danger" = "primary") {
    const button = el("button", `viz-button viz-button-${variant}`, label);
    button.type = "button";
    button.addEventListener("click", onClick);
    return button;
}

interface InputOptions {
    type?: string;
    value?: string;
    placeholder?: string;
    min?: number;
    max?: number;
    maxLength?: number;
    wide?: boolean;
}

function labeledInput(label: string, options: InputOptions = {}) {
    const wrap = el("label", options.wide ? "viz-field is-wide" : "viz-field");
    const input = el("input");
    input.type = options.type ?? "text";
    input.autocomplete = "off";
    if (options.value !== undefined) input.value = options.value;
    if (options.placeholder) input.placeholder = options.placeholder;
    if (options.min !== undefined) input.min = String(options.min);
    if (options.max !== undefined) input.max = String(options.max);
    if (options.maxLength !== undefined) input.maxLength = options.maxLength;
    wrap.append(el("span", undefined, label), input);
    return { wrap, input };
}

function row(...children: HTMLElement[]) {
    const line = el("div", "viz-row");
    line.append(...children);
    return line;
}

function onEnter(input: HTMLInputElement, action: () => void) {
    input.addEventListener("keydown", (event) => {
        if (event.key === "Enter") {
            event.preventDefault();
            action();
        }
    });
}

function readInteger(input: HTMLInputElement): number | undefined {
    const text = input.value.trim();
    return /^-?\d+$/.test(text) ? Number(text) : undefined;
}

function createShell(hint: string): Shell {
    const root = el("div", "viz");
    const stage = el("div", "viz-stage");
    const footer = el("div", "viz-footer");
    const status = el("p", "viz-status", hint);
    status.setAttribute("role", "status");
    status.dataset.tone = "info";
    const controls = el("fieldset", "viz-controls");

    const shell: Shell = {
        root,
        stage,
        controls,
        say(message, tone = "info") {
            status.textContent = message;
            status.dataset.tone = tone;
        },
        setBusy(busy) {
            controls.disabled = busy;
            stopButton.hidden = !busy;
        },
    };

    const stopButton = actionButton("Parar", () => {
        stopVisualization();
        shell.setBusy(false);
        shell.onStop?.();
    }, "danger");
    stopButton.hidden = true;

    footer.append(status, stopButton);
    root.append(stage, footer, controls);
    return shell;
}

/** Executa `apply` uma vez por passo, com pausa entre eles, bloqueando os controles. */
function runSteps(shell: Shell, count: number, delay: number, apply: (index: number) => void, onEnd?: () => void) {
    stopVisualization();
    if (count <= 0) {
        onEnd?.();
        return;
    }
    shell.setBusy(true);
    let index = 0;
    const tick = () => {
        apply(index++);
        if (index >= count) {
            timer = undefined;
            shell.setBusy(false);
            onEnd?.();
            return;
        }
        timer = window.setTimeout(tick, delay);
    };
    tick();
}

interface CellOptions {
    top?: (index: number) => string;
    bottom?: (index: number) => string;
    state?: (index: number) => string;
}

function drawCells(container: HTMLElement, items: string[], options: CellOptions = {}) {
    const wrap = el("div", "viz-cells");
    items.forEach((value, index) => {
        const column = el("div", "viz-cell-column");
        column.append(
            el("span", "viz-cell-top", options.top ? options.top(index) : String(index)),
            el("span", `viz-cell ${options.state?.(index) ?? ""}`.trim(), value),
            el("span", "viz-cell-bottom", options.bottom?.(index) ?? ""),
        );
        wrap.append(column);
    });
    if (items.length === 0) wrap.append(el("span", "viz-empty", "Vazio"));
    container.append(wrap);
}

function captioned(title: string) {
    const group = el("div", "viz-group");
    group.append(el("span", "viz-caption", title));
    return group;
}

/* ------------------------------------------------------------------ */
/* Controles reutilizáveis para listas de números                      */
/* ------------------------------------------------------------------ */

interface NumberListOptions {
    shell: Shell;
    initial: number[];
    sorted: boolean;
    min: number;
    max: number;
    limit: number;
    onChange: () => void;
}

function numberListControls(options: NumberListOptions) {
    const { shell, min, max, limit } = options;
    const state = { nums: [...options.initial] };
    const field = labeledInput("Valor", { type: "number", min, max, placeholder: `${min} a ${max}` });

    const read = () => {
        const value = readInteger(field.input);
        if (value === undefined || value < min || value > max) {
            shell.say(`Digite um número inteiro de ${min} a ${max}.`, "error");
            return undefined;
        }
        return value;
    };

    const add = () => {
        const value = read();
        if (value === undefined) return;
        if (state.nums.length >= limit) {
            shell.say(`Limite de ${limit} elementos nesta demonstração.`, "error");
            return;
        }
        let position = state.nums.length;
        if (options.sorted) {
            const found = state.nums.findIndex((n) => n > value);
            if (found !== -1) position = found;
        }
        state.nums.splice(position, 0, value);
        options.onChange();
        shell.say(
            options.sorted
                ? `${value} inserido no índice ${position}, mantendo a lista ordenada.`
                : `${value} adicionado no final da lista.`,
            "success",
        );
    };

    const removeValue = () => {
        const value = read();
        if (value === undefined) return;
        const position = state.nums.indexOf(value);
        if (position === -1) {
            shell.say(`${value} não está na lista.`, "error");
            return;
        }
        state.nums.splice(position, 1);
        options.onChange();
        shell.say(`${value} removido (estava no índice ${position}).`, "success");
    };

    const removeLast = () => {
        const removed = state.nums.pop();
        if (removed === undefined) {
            shell.say("A lista já está vazia.", "error");
            return;
        }
        options.onChange();
        shell.say(`${removed} removido do final da lista.`, "success");
    };

    onEnter(field.input, add);
    const elements = [
        field.wrap,
        actionButton("Adicionar", add),
        actionButton("Remover valor", removeValue, "danger"),
        actionButton("Remover último", removeLast, "danger"),
    ];
    return { state, elements };
}

/* ------------------------------------------------------------------ */
/* Arrays                                                              */
/* ------------------------------------------------------------------ */

function arrayViz(initial: string[]): HTMLElement {
    const LIMIT = 10;
    const hint = "Adicione ou remova elementos e veja o custo de cada operação.";
    const shell = createShell(hint);
    let items = [...initial];
    let marks = new Map<number, string>();

    const draw = () => {
        shell.stage.replaceChildren();
        drawCells(shell.stage, items, { state: (i) => marks.get(i) ?? "" });
    };
    const limit = () => shell.say(`Limite de ${LIMIT} elementos nesta demonstração.`, "error");

    const value = labeledInput("Valor", { maxLength: 6, placeholder: "ex: 50" });
    const index = labeledInput("Índice", { type: "number", min: 0, placeholder: "0" });

    const readValue = () => {
        const text = value.input.value.trim();
        if (!text) shell.say("Digite um valor primeiro.", "error");
        return text;
    };
    const readIndex = (max: number) => {
        const position = readInteger(index.input);
        if (position === undefined || position < 0 || position > max) {
            shell.say(max < 0 ? "O array está vazio." : `Índice inválido: use um valor de 0 a ${max}.`, "error");
            return undefined;
        }
        return position;
    };

    const push = () => {
        const text = readValue();
        if (!text) return;
        if (items.length >= LIMIT) return limit();
        items.push(text);
        marks = new Map([[items.length - 1, "is-new"]]);
        draw();
        shell.say(`push("${text}") → adicionado no índice ${items.length - 1}: O(1) amortizado.`, "success");
    };

    const insert = () => {
        const text = readValue();
        if (!text) return;
        const position = readIndex(items.length);
        if (position === undefined) return;
        if (items.length >= LIMIT) return limit();
        const shifted = items.length - position;
        items.splice(position, 0, text);
        marks = new Map([[position, "is-new"]]);
        draw();
        shell.say(`insert(${position}, "${text}") → ${shifted} elemento(s) deslocado(s): O(n).`, "success");
    };

    const pop = () => {
        const removed = items.pop();
        if (removed === undefined) return shell.say("O array já está vazio.", "error");
        marks = new Map();
        draw();
        shell.say(`pop() → removeu "${removed}" do final: O(1).`, "success");
    };

    const removeAt = () => {
        const position = readIndex(items.length - 1);
        if (position === undefined) return;
        const [removed] = items.splice(position, 1);
        const shifted = items.length - position;
        marks = new Map();
        draw();
        shell.say(`remove(${position}) → removeu "${removed}" e deslocou ${shifted} elemento(s): O(n).`, "success");
    };

    const access = () => {
        const position = readIndex(items.length - 1);
        if (position === undefined) return;
        marks = new Map([[position, "is-found"]]);
        draw();
        shell.say(`array[${position}] = "${items[position]}" → acesso direto pelo índice: O(1).`, "success");
    };

    const reset = () => {
        items = [...initial];
        marks = new Map();
        draw();
        shell.say(hint);
    };

    onEnter(value.input, push);
    onEnter(index.input, access);
    shell.controls.append(
        row(value.wrap, index.wrap),
        row(
            actionButton("Adicionar no final", push),
            actionButton("Inserir no índice", insert),
            actionButton("Acessar índice", access, "ghost"),
            actionButton("Remover do final", pop, "danger"),
            actionButton("Remover do índice", removeAt, "danger"),
            actionButton("Reiniciar", reset, "ghost"),
        ),
    );
    draw();
    return shell.root;
}

/* ------------------------------------------------------------------ */
/* Strings                                                             */
/* ------------------------------------------------------------------ */

function stringViz(initial: string[]): HTMLElement {
    const LIMIT = 14;
    const hint = "Strings são imutáveis: cada operação cria uma nova string.";
    const shell = createShell(hint);
    let chars = [...initial];
    let marks = new Set<number>();

    const asString = () => chars.join("");
    const draw = () => {
        shell.stage.replaceChildren();
        drawCells(shell.stage, chars, { state: (i) => (marks.has(i) ? "is-new" : "") });
    };

    const text = labeledInput("Texto", { maxLength: 8, placeholder: "ex: xy", wide: true });
    const index = labeledInput("Índice", { type: "number", min: 0, placeholder: "0" });

    const readIndex = (max: number) => {
        const position = readInteger(index.input);
        if (position === undefined || position < 0 || position > max) {
            shell.say(max < 0 ? "A string está vazia." : `Índice inválido: use um valor de 0 a ${max}.`, "error");
            return undefined;
        }
        return position;
    };
    const readText = () => {
        const parts = Array.from(text.input.value);
        if (parts.length === 0) shell.say("Digite algum texto primeiro.", "error");
        else if (chars.length + parts.length > LIMIT) {
            shell.say(`Limite de ${LIMIT} caracteres nesta demonstração.`, "error");
            return [];
        }
        return parts;
    };

    const insertAt = (position: number, parts: string[], label: string) => {
        const before = asString();
        chars.splice(position, 0, ...parts);
        marks = new Set(parts.map((_, i) => position + i));
        draw();
        shell.say(`${label} → "${before}" virou "${asString()}" (nova string criada: O(n)).`, "success");
    };

    const append = () => {
        const parts = readText();
        if (parts.length === 0) return;
        insertAt(chars.length, parts, `"${asString()}" + "${parts.join("")}"`);
    };

    const insert = () => {
        const parts = readText();
        if (parts.length === 0) return;
        const position = readIndex(chars.length);
        if (position === undefined) return;
        insertAt(position, parts, `insert(${position}, "${parts.join("")}")`);
    };

    const removeAt = () => {
        const position = readIndex(chars.length - 1);
        if (position === undefined) return;
        const before = asString();
        chars.splice(position, 1);
        marks = new Set();
        draw();
        shell.say(`Removido o caractere ${position}: "${before}" virou "${asString()}" (nova string: O(n)).`, "success");
    };

    const reverse = () => {
        const before = asString();
        chars = chars.reverse();
        marks = new Set();
        draw();
        shell.say(`"${before}" invertida vira "${asString()}": O(n).`, "success");
    };

    const upper = () => {
        const before = asString();
        chars = Array.from(before.toUpperCase());
        marks = new Set();
        draw();
        shell.say(`"${before}".toUpperCase() → "${asString()}": O(n).`, "success");
    };

    const reset = () => {
        chars = [...initial];
        marks = new Set();
        draw();
        shell.say(hint);
    };

    onEnter(text.input, append);
    shell.controls.append(
        row(text.wrap, index.wrap),
        row(
            actionButton("Concatenar no final", append),
            actionButton("Inserir no índice", insert),
            actionButton("Remover caractere", removeAt, "danger"),
            actionButton("Inverter", reverse, "ghost"),
            actionButton("Maiúsculas", upper, "ghost"),
            actionButton("Reiniciar", reset, "ghost"),
        ),
    );
    draw();
    return shell.root;
}

/* ------------------------------------------------------------------ */
/* Matrizes                                                            */
/* ------------------------------------------------------------------ */

function matrixViz(initial: string[]): HTMLElement {
    const MAX = 6;
    const hint = "Clique em uma célula para selecioná-la e altere o valor, ou mude o tamanho da matriz.";
    const shell = createShell(hint);
    const parse = () => initial.map((line) => line.trim().split(/\s+/));
    let grid = parse();
    let selected: { r: number; c: number } | undefined;

    const size = () => `${grid.length}×${grid[0].length}`;

    const draw = () => {
        shell.stage.replaceChildren();
        const columns = grid[0].length;
        const table = el("div", "viz-matrix");
        table.style.gridTemplateColumns = `auto repeat(${columns}, minmax(40px, 56px))`;
        table.append(el("span", "viz-matrix-corner"));
        for (let c = 0; c < columns; c++) table.append(el("span", "viz-cell-top", String(c)));
        grid.forEach((line, r) => {
            table.append(el("span", "viz-matrix-row-label", String(r)));
            line.forEach((cellValue, c) => {
                const cell = el("button", "viz-cell viz-cell-button", cellValue);
                cell.type = "button";
                cell.setAttribute("aria-pressed", String(selected?.r === r && selected?.c === c));
                cell.addEventListener("click", () => {
                    selected = { r, c };
                    draw();
                    shell.say(`matriz[${r}][${c}] = ${cellValue} → acesso direto por linha e coluna: O(1).`);
                });
                table.append(cell);
            });
        });
        shell.stage.append(table);
    };

    const value = labeledInput("Valor", { maxLength: 4, placeholder: "ex: 9" });

    const setCell = () => {
        if (!selected) return shell.say("Clique em uma célula primeiro.", "error");
        const text = value.input.value.trim();
        if (!text) return shell.say("Digite um valor primeiro.", "error");
        grid[selected.r][selected.c] = text;
        draw();
        shell.say(`matriz[${selected.r}][${selected.c}] = ${text}: O(1).`, "success");
    };

    const addRow = () => {
        if (grid.length >= MAX) return shell.say(`Limite de ${MAX} linhas.`, "error");
        grid.push(Array(grid[0].length).fill("0"));
        draw();
        shell.say(`Linha adicionada. Matriz ${size()}.`, "success");
    };

    const removeRow = () => {
        if (grid.length <= 1) return shell.say("A matriz precisa ter pelo menos uma linha.", "error");
        const position = selected?.r ?? grid.length - 1;
        grid.splice(position, 1);
        selected = undefined;
        draw();
        shell.say(`Linha ${position} removida. Matriz ${size()}.`, "success");
    };

    const addColumn = () => {
        if (grid[0].length >= MAX) return shell.say(`Limite de ${MAX} colunas.`, "error");
        grid.forEach((line) => line.push("0"));
        draw();
        shell.say(`Coluna adicionada. Matriz ${size()}.`, "success");
    };

    const removeColumn = () => {
        if (grid[0].length <= 1) return shell.say("A matriz precisa ter pelo menos uma coluna.", "error");
        const position = selected?.c ?? grid[0].length - 1;
        grid.forEach((line) => line.splice(position, 1));
        selected = undefined;
        draw();
        shell.say(`Coluna ${position} removida. Matriz ${size()}.`, "success");
    };

    const transpose = () => {
        if (grid.length > MAX || grid[0].length > MAX) return;
        grid = grid[0].map((_, c) => grid.map((line) => line[c]));
        selected = undefined;
        draw();
        shell.say(`Transposta: linhas viraram colunas. Matriz ${size()}: O(n · m).`, "success");
    };

    const reset = () => {
        grid = parse();
        selected = undefined;
        draw();
        shell.say(hint);
    };

    onEnter(value.input, setCell);
    shell.controls.append(
        row(value.wrap, actionButton("Definir célula", setCell)),
        row(
            actionButton("+ Linha", addRow),
            actionButton("− Linha", removeRow, "danger"),
            actionButton("+ Coluna", addColumn),
            actionButton("− Coluna", removeColumn, "danger"),
            actionButton("Transpor", transpose, "ghost"),
            actionButton("Reiniciar", reset, "ghost"),
        ),
    );
    draw();
    return shell.root;
}

/* ------------------------------------------------------------------ */
/* Dicionários (tabela hash com encadeamento)                          */
/* ------------------------------------------------------------------ */

function dictionaryViz(initial: string[]): HTMLElement {
    const BUCKETS = 8;
    const LIMIT = 12;
    const hint = "Uma função de hash escolhe o bucket de cada chave. Chaves no mesmo bucket formam uma cadeia (colisão).";
    const shell = createShell(hint);
    const parse = () =>
        new Map<string, string>(
            initial.map((line): [string, string] => {
                const [key, ...rest] = line.split(":");
                return [key, rest.join(":")];
            }),
        );
    let entries = parse();
    let newKey: string | undefined;
    let foundKey: string | undefined;
    let focus: number | undefined;

    const hashOf = (key: string) => {
        let h = 0;
        for (const ch of key) h = (h * 31 + ch.charCodeAt(0)) % BUCKETS;
        return h;
    };

    const draw = () => {
        shell.stage.replaceChildren();
        const table = el("div", "viz-buckets");
        for (let bucket = 0; bucket < BUCKETS; bucket++) {
            const line = el("div", bucket === focus ? "viz-bucket is-focus" : "viz-bucket");
            const chain = el("div", "viz-bucket-chain");
            for (const [key, value] of entries) {
                if (hashOf(key) !== bucket) continue;
                const state = key === newKey ? " is-new" : key === foundKey ? " is-found" : "";
                chain.append(el("span", `viz-chip${state}`, `${key}: ${value}`));
            }
            line.append(el("span", "viz-bucket-index", String(bucket)), chain);
            table.append(line);
        }
        shell.stage.append(table);
    };

    const key = labeledInput("Chave", { maxLength: 10, placeholder: "ex: Diego", wide: true });
    const value = labeledInput("Valor", { maxLength: 8, placeholder: "ex: 40" });

    const readKey = () => {
        const text = key.input.value.trim();
        if (!text) shell.say("Digite uma chave primeiro.", "error");
        return text;
    };

    const set = () => {
        const k = readKey();
        if (!k) return;
        const v = value.input.value.trim();
        if (!v) return shell.say("Digite um valor primeiro.", "error");
        const exists = entries.has(k);
        if (!exists && entries.size >= LIMIT) return shell.say(`Limite de ${LIMIT} pares nesta demonstração.`, "error");
        const bucket = hashOf(k);
        const neighbours = [...entries.keys()].filter((other) => other !== k && hashOf(other) === bucket).length;
        entries.set(k, v);
        newKey = k;
        foundKey = undefined;
        focus = bucket;
        draw();
        const outcome = exists ? "A chave já existia: valor atualizado." : `Par guardado no bucket ${bucket}.`;
        const collision = neighbours > 0 ? ` Colisão: o bucket já tinha ${neighbours} chave(s).` : "";
        shell.say(`set("${k}", "${v}") → hash % ${BUCKETS} = ${bucket}. ${outcome}${collision} O(1) médio.`, "success");
    };

    const get = () => {
        const k = readKey();
        if (!k) return;
        const bucket = hashOf(k);
        newKey = undefined;
        focus = bucket;
        if (entries.has(k)) {
            foundKey = k;
            draw();
            shell.say(`get("${k}") → "${entries.get(k)}". Foi direto ao bucket ${bucket}: O(1) médio.`, "success");
        } else {
            foundKey = undefined;
            draw();
            shell.say(`get("${k}") → undefined. O bucket ${bucket} não tem essa chave.`, "error");
        }
    };

    const remove = () => {
        const k = readKey();
        if (!k) return;
        if (!entries.delete(k)) {
            return shell.say(`A chave "${k}" não existe no dicionário.`, "error");
        }
        newKey = undefined;
        foundKey = undefined;
        focus = hashOf(k);
        draw();
        shell.say(`delete("${k}") → removida do bucket ${focus}: O(1) médio.`, "success");
    };

    const reset = () => {
        entries = parse();
        newKey = undefined;
        foundKey = undefined;
        focus = undefined;
        draw();
        shell.say(hint);
    };

    onEnter(key.input, set);
    onEnter(value.input, set);
    shell.controls.append(
        row(key.wrap, value.wrap),
        row(
            actionButton("set(chave, valor)", set),
            actionButton("get(chave)", get, "ghost"),
            actionButton("delete(chave)", remove, "danger"),
            actionButton("Reiniciar", reset, "ghost"),
        ),
    );
    draw();
    return shell.root;
}

/* ------------------------------------------------------------------ */
/* Sets                                                                */
/* ------------------------------------------------------------------ */

function setViz(initial: string[]): HTMLElement {
    const LIMIT = 12;
    const hint = "Um Set ignora valores repetidos. Tente adicionar o mesmo valor duas vezes.";
    const shell = createShell(hint);
    let items = [...initial];
    let newItem: string | undefined;
    let foundItem: string | undefined;

    const draw = () => {
        shell.stage.replaceChildren();
        const box = el("div", "viz-set");
        for (const item of items) {
            const state = item === newItem ? " is-new" : item === foundItem ? " is-found" : "";
            box.append(el("span", `viz-chip${state}`, item));
        }
        if (items.length === 0) box.append(el("span", "viz-empty", "Conjunto vazio"));
        shell.stage.append(box);
    };

    const value = labeledInput("Valor", { maxLength: 6, placeholder: "ex: 7" });
    const read = () => {
        const text = value.input.value.trim();
        if (!text) shell.say("Digite um valor primeiro.", "error");
        return text;
    };

    const add = () => {
        const text = read();
        if (!text) return;
        if (items.includes(text)) {
            newItem = undefined;
            foundItem = text;
            draw();
            return shell.say(`add("${text}") → já existe, então o Set ignora a repetição.`, "error");
        }
        if (items.length >= LIMIT) return shell.say(`Limite de ${LIMIT} elementos nesta demonstração.`, "error");
        items.push(text);
        newItem = text;
        foundItem = undefined;
        draw();
        shell.say(`add("${text}") → adicionado: O(1) médio.`, "success");
    };

    const has = () => {
        const text = read();
        if (!text) return;
        newItem = undefined;
        foundItem = items.includes(text) ? text : undefined;
        draw();
        shell.say(`has("${text}") → ${foundItem !== undefined}: O(1) médio.`, foundItem !== undefined ? "success" : "info");
    };

    const remove = () => {
        const text = read();
        if (!text) return;
        const position = items.indexOf(text);
        if (position === -1) return shell.say(`delete("${text}") → não estava no conjunto.`, "error");
        items.splice(position, 1);
        newItem = undefined;
        foundItem = undefined;
        draw();
        shell.say(`delete("${text}") → removido: O(1) médio.`, "success");
    };

    const reset = () => {
        items = [...initial];
        newItem = undefined;
        foundItem = undefined;
        draw();
        shell.say(hint);
    };

    onEnter(value.input, add);
    shell.controls.append(
        row(
            value.wrap,
            actionButton("add", add),
            actionButton("has", has, "ghost"),
            actionButton("delete", remove, "danger"),
            actionButton("Reiniciar", reset, "ghost"),
        ),
    );
    draw();
    return shell.root;
}

/* ------------------------------------------------------------------ */
/* Pilhas                                                              */
/* ------------------------------------------------------------------ */

function stackViz(initial: string[]): HTMLElement {
    const LIMIT = 7;
    const hint = "Só o topo da pilha pode ser acessado: o último a entrar é o primeiro a sair (LIFO).";
    const shell = createShell(hint);
    let items = [...initial];
    let mark: "is-new" | "is-found" | "" = "";

    const draw = () => {
        shell.stage.replaceChildren();
        if (items.length === 0) {
            shell.stage.append(el("p", "viz-empty", "Pilha vazia"));
            return;
        }
        const stack = el("div", "viz-stack");
        [...items].reverse().forEach((item, position) => {
            const line = el("div", "viz-stack-row");
            const isTop = position === 0;
            line.append(
                el("span", `viz-cell ${isTop ? mark : ""}`.trim(), item),
                el("span", "viz-cell-bottom", isTop ? "← topo" : ""),
            );
            stack.append(line);
        });
        shell.stage.append(stack);
    };

    const value = labeledInput("Valor", { maxLength: 6, placeholder: "ex: 40" });

    const push = () => {
        const text = value.input.value.trim();
        if (!text) return shell.say("Digite um valor primeiro.", "error");
        if (items.length >= LIMIT) return shell.say(`Limite de ${LIMIT} elementos nesta demonstração.`, "error");
        items.push(text);
        mark = "is-new";
        draw();
        shell.say(`push("${text}") → entrou no topo: O(1).`, "success");
    };

    const pop = () => {
        const removed = items.pop();
        if (removed === undefined) return shell.say("A pilha está vazia: nada para remover.", "error");
        mark = "";
        draw();
        shell.say(`pop() → saiu "${removed}", o último que entrou: O(1).`, "success");
    };

    const peek = () => {
        if (items.length === 0) return shell.say("A pilha está vazia.", "error");
        mark = "is-found";
        draw();
        shell.say(`peek() → "${items[items.length - 1]}" (olha o topo sem remover): O(1).`, "success");
    };

    const reset = () => {
        items = [...initial];
        mark = "";
        draw();
        shell.say(hint);
    };

    onEnter(value.input, push);
    shell.controls.append(
        row(
            value.wrap,
            actionButton("push", push),
            actionButton("pop", pop, "danger"),
            actionButton("peek", peek, "ghost"),
            actionButton("Reiniciar", reset, "ghost"),
        ),
    );
    draw();
    return shell.root;
}

/* ------------------------------------------------------------------ */
/* Filas                                                               */
/* ------------------------------------------------------------------ */

function queueViz(initial: string[]): HTMLElement {
    const LIMIT = 10;
    const hint = "Os elementos entram pelo fim e saem pela frente: o primeiro a entrar é o primeiro a sair (FIFO).";
    const shell = createShell(hint);
    let items = [...initial];
    let marks = new Map<number, string>();

    const draw = () => {
        shell.stage.replaceChildren();
        drawCells(shell.stage, items, {
            top: () => "",
            bottom: (i) => {
                if (items.length === 1) return "frente / fim";
                return i === 0 ? "frente" : i === items.length - 1 ? "fim" : "";
            },
            state: (i) => marks.get(i) ?? "",
        });
    };

    const value = labeledInput("Valor", { maxLength: 6, placeholder: "ex: 40" });

    const enqueue = () => {
        const text = value.input.value.trim();
        if (!text) return shell.say("Digite um valor primeiro.", "error");
        if (items.length >= LIMIT) return shell.say(`Limite de ${LIMIT} elementos nesta demonstração.`, "error");
        items.push(text);
        marks = new Map([[items.length - 1, "is-new"]]);
        draw();
        shell.say(`enqueue("${text}") → entrou no fim da fila: O(1).`, "success");
    };

    const dequeue = () => {
        const removed = items.shift();
        if (removed === undefined) return shell.say("A fila está vazia: nada para remover.", "error");
        marks = new Map();
        draw();
        shell.say(`dequeue() → saiu "${removed}", o primeiro que entrou: O(1) com dois índices.`, "success");
    };

    const peek = () => {
        if (items.length === 0) return shell.say("A fila está vazia.", "error");
        marks = new Map([[0, "is-found"]]);
        draw();
        shell.say(`peek() → "${items[0]}" (olha a frente sem remover): O(1).`, "success");
    };

    const reset = () => {
        items = [...initial];
        marks = new Map();
        draw();
        shell.say(hint);
    };

    onEnter(value.input, enqueue);
    shell.controls.append(
        row(
            value.wrap,
            actionButton("enqueue", enqueue),
            actionButton("dequeue", dequeue, "danger"),
            actionButton("peek", peek, "ghost"),
            actionButton("Reiniciar", reset, "ghost"),
        ),
    );
    draw();
    return shell.root;
}

/* ------------------------------------------------------------------ */
/* Ordenação (Merge Sort passo a passo)                                */
/* ------------------------------------------------------------------ */

interface SortStep {
    arr: number[];
    lo: number;
    hi: number;
}

function mergeSortSteps(input: number[]): SortStep[] {
    const arr = [...input];
    const steps: SortStep[] = [];

    const sort = (lo: number, hi: number) => {
        if (hi - lo <= 1) return;
        const mid = Math.floor((lo + hi) / 2);
        sort(lo, mid);
        sort(mid, hi);

        const left = arr.slice(lo, mid);
        const right = arr.slice(mid, hi);
        let i = 0;
        let j = 0;
        let k = lo;
        const record = () => steps.push({ arr: [...arr], lo, hi: hi - 1 });

        while (i < left.length && j < right.length) {
            arr[k++] = left[i] <= right[j] ? left[i++] : right[j++];
            record();
        }
        while (i < left.length) {
            arr[k++] = left[i++];
            record();
        }
        while (j < right.length) {
            arr[k++] = right[j++];
            record();
        }
    };

    sort(0, arr.length);
    return steps;
}

function sortingViz(initial: string[]): HTMLElement {
    const hint = "Adicione números, embaralhe e veja o Merge Sort intercalar as metades passo a passo.";
    const shell = createShell(hint);
    const start = initial.map(Number);
    let active: [number, number] | undefined;
    let done = false;

    const draw = () => {
        shell.stage.replaceChildren();
        const nums = list.state.nums;
        const max = Math.max(...nums, 1);
        const bars = el("div", "viz-bars");
        nums.forEach((n, i) => {
            const column = el("div", "viz-bar-column");
            const inRange = active !== undefined && i >= active[0] && i <= active[1];
            const bar = el("div", `viz-bar${inRange ? " is-active" : ""}${done ? " is-sorted" : ""}`);
            bar.style.height = `${20 + (n / max) * 90}px`;
            column.append(el("span", "viz-bar-value", String(n)), bar);
            bars.append(column);
        });
        if (nums.length === 0) bars.append(el("span", "viz-empty", "Lista vazia"));
        shell.stage.append(bars);
    };

    const list = numberListControls({
        shell,
        initial: start,
        sorted: false,
        min: 1,
        max: 99,
        limit: 12,
        onChange: () => {
            active = undefined;
            done = false;
            draw();
        },
    });

    const shuffle = () => {
        const nums = list.state.nums;
        for (let i = nums.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [nums[i], nums[j]] = [nums[j], nums[i]];
        }
        active = undefined;
        done = false;
        draw();
        shell.say("Lista embaralhada.");
    };

    const sortNow = () => {
        list.state.nums.sort((a, b) => a - b);
        active = undefined;
        done = list.state.nums.length > 0;
        draw();
        shell.say("Lista ordenada de uma vez (Array.sort).", "success");
    };

    const sortSteps = () => {
        const steps = mergeSortSteps(list.state.nums);
        if (steps.length === 0) {
            shell.say("Com menos de 2 elementos não há o que ordenar.", "error");
            return;
        }
        done = false;
        runSteps(
            shell,
            steps.length,
            450,
            (i) => {
                const step = steps[i];
                list.state.nums = [...step.arr];
                active = [step.lo, step.hi];
                draw();
                shell.say(`Merge Sort: intercalando as posições ${step.lo} a ${step.hi} (passo ${i + 1} de ${steps.length}).`);
            },
            () => {
                active = undefined;
                done = true;
                draw();
                shell.say("Lista ordenada! Merge Sort: O(n log n).", "success");
            },
        );
    };

    shell.onStop = () => {
        active = undefined;
        draw();
        shell.say("Animação interrompida.");
    };

    const reset = () => {
        list.state.nums = [...start];
        active = undefined;
        done = false;
        draw();
        shell.say(hint);
    };

    shell.controls.append(
        row(...list.elements),
        row(
            actionButton("Ordenar passo a passo", sortSteps),
            actionButton("Ordenar agora", sortNow, "ghost"),
            actionButton("Embaralhar", shuffle, "ghost"),
            actionButton("Reiniciar", reset, "ghost"),
        ),
    );
    draw();
    return shell.root;
}

/* ------------------------------------------------------------------ */
/* Busca Binária                                                       */
/* ------------------------------------------------------------------ */

interface SearchStep {
    l: number;
    m: number;
    r: number;
    found: boolean;
    message: string;
}

function binarySearchSteps(nums: number[], target: number): SearchStep[] {
    const steps: SearchStep[] = [];
    let l = 0;
    let r = nums.length - 1;
    while (l <= r) {
        const m = Math.floor((l + r) / 2);
        const value = nums[m];
        if (value === target) {
            steps.push({ l, m, r, found: true, message: `meio = ${m} → ${value} é o alvo! Encontrado no índice ${m}.` });
            return steps;
        }
        if (value < target) {
            steps.push({ l, m, r, found: false, message: `meio = ${m} → ${value} < ${target}: descarta a metade esquerda.` });
            l = m + 1;
        } else {
            steps.push({ l, m, r, found: false, message: `meio = ${m} → ${value} > ${target}: descarta a metade direita.` });
            r = m - 1;
        }
    }
    steps.push({ l, m: -1, r, found: false, message: `Intervalo vazio: ${target} não está na lista.` });
    return steps;
}

function binarySearchViz(initial: string[]): HTMLElement {
    const hint = "A lista fica sempre ordenada. Escolha um alvo e veja a busca descartar metade a cada passo.";
    const shell = createShell(hint);
    const start = initial.map(Number);
    let current: SearchStep | undefined;

    const draw = () => {
        shell.stage.replaceChildren();
        drawCells(shell.stage, list.state.nums.map(String), {
            bottom: (i) => {
                if (!current) return "";
                const tags: string[] = [];
                if (i === current.l && current.l <= current.r) tags.push("L");
                if (i === current.m) tags.push("M");
                if (i === current.r && current.l <= current.r) tags.push("R");
                return tags.join(" ");
            },
            state: (i) => {
                if (!current) return "";
                if (current.found && i === current.m) return "is-found";
                if (i < current.l || i > current.r) return "is-dim";
                return i === current.m ? "is-active" : "";
            },
        });
    };

    const list = numberListControls({
        shell,
        initial: start,
        sorted: true,
        min: 0,
        max: 99,
        limit: 12,
        onChange: () => {
            current = undefined;
            draw();
        },
    });

    const target = labeledInput("Alvo", { type: "number", min: 0, max: 99, value: "16" });

    const search = () => {
        const value = readInteger(target.input);
        if (value === undefined) {
            shell.say("Digite um número inteiro como alvo.", "error");
            return;
        }
        if (list.state.nums.length === 0) {
            shell.say("A lista está vazia.", "error");
            return;
        }
        const steps = binarySearchSteps(list.state.nums, value);
        runSteps(
            shell,
            steps.length,
            1100,
            (i) => {
                const step = steps[i];
                current = step;
                draw();
                shell.say(`Passo ${i + 1}: ${step.message}`, step.found ? "success" : "info");
            },
        );
    };

    shell.onStop = () => {
        current = undefined;
        draw();
        shell.say("Busca interrompida.");
    };

    const reset = () => {
        list.state.nums = [...start];
        current = undefined;
        draw();
        shell.say(hint);
    };

    onEnter(target.input, search);
    shell.controls.append(
        row(...list.elements),
        row(target.wrap, actionButton("Buscar passo a passo", search), actionButton("Reiniciar", reset, "ghost")),
    );
    draw();
    return shell.root;
}

/* ------------------------------------------------------------------ */
/* Recursão (pilha de chamadas do fatorial)                            */
/* ------------------------------------------------------------------ */

interface Frame {
    n: number;
    result?: number;
    received?: number;
}

interface RecursionEvent {
    kind: "call" | "return" | "pop";
    n: number;
    value?: number;
    message: string;
}

function factorialEvents(n: number): RecursionEvent[] {
    const events: RecursionEvent[] = [];
    for (let k = n; k >= 1; k--) {
        events.push({
            kind: "call",
            n: k,
            message: k === 1
                ? "fatorial(1) é o caso base: não faz nova chamada."
                : `fatorial(${k}) ainda não sabe o resultado e chama fatorial(${k - 1}).`,
        });
    }
    let previous = 1;
    for (let k = 1; k <= n; k++) {
        const value = k === 1 ? 1 : k * previous;
        events.push({
            kind: "return",
            n: k,
            value,
            message: k === 1
                ? `fatorial(1) retorna 1.${n === 1 ? " Resultado final: 1." : ""}`
                : `fatorial(${k}) retorna ${k} × ${previous} = ${value}.${k === n ? ` Resultado final: ${value}.` : ""}`,
        });
        if (k < n) {
            events.push({ kind: "pop", n: k, message: `fatorial(${k}) sai da pilha e devolve ${value} para fatorial(${k + 1}).` });
        }
        previous = value;
    }
    return events;
}

function recursionViz(initial: string[]): HTMLElement {
    const hint = "Escolha n e avance passo a passo: cada chamada entra na pilha e só sai depois de ter o resultado.";
    const shell = createShell(hint);
    let frames: Frame[] = [];
    let events: RecursionEvent[] = [];
    let cursor = 0;

    const draw = () => {
        shell.stage.replaceChildren();
        if (frames.length === 0) {
            shell.stage.append(el("p", "viz-empty", "A pilha de chamadas está vazia."));
            return;
        }
        const stack = el("div", "viz-stack viz-frames");
        [...frames].reverse().forEach((frame, position) => {
            const isTop = position === 0;
            const state = frame.result !== undefined ? " is-done" : isTop ? " is-active" : "";
            let detail: string;
            if (frame.result !== undefined) detail = `retorna ${frame.result}`;
            else if (isTop && frame.n === 1) detail = "caso base";
            else if (isTop && frame.received !== undefined) detail = `recebeu ${frame.received}; calcula ${frame.n} × ${frame.received}`;
            else if (isTop) detail = `chamando fatorial(${frame.n - 1})…`;
            else detail = `esperando fatorial(${frame.n - 1})`;
            const card = el("div", `viz-frame${state}`);
            card.append(el("strong", undefined, `fatorial(${frame.n})`), el("span", undefined, detail));
            stack.append(card);
        });
        shell.stage.append(stack);
    };

    const nField = labeledInput("n (1 a 8)", { type: "number", min: 1, max: 8, value: initial[0] ?? "4" });

    const reset = () => {
        const n = readInteger(nField.input);
        if (n === undefined || n < 1 || n > 8) {
            shell.say("Digite um número inteiro de 1 a 8.", "error");
            return;
        }
        frames = [];
        cursor = 0;
        events = factorialEvents(n);
        draw();
        shell.say(hint);
    };

    const step = () => {
        const event = events[cursor];
        if (!event) return;
        cursor++;
        if (event.kind === "call") {
            frames.push({ n: event.n });
        } else if (event.kind === "return") {
            frames[frames.length - 1].result = event.value;
        } else {
            const finished = frames.pop();
            const parent = frames[frames.length - 1];
            if (finished && parent) parent.received = finished.result;
        }
        draw();
        shell.say(event.message, cursor === events.length ? "success" : "info");
    };

    const next = () => {
        if (cursor >= events.length) {
            shell.say("A execução terminou. Clique em Reiniciar ou escolha outro n.", "error");
            return;
        }
        step();
    };

    const run = () => {
        if (cursor >= events.length) reset();
        runSteps(shell, events.length - cursor, 800, step);
    };

    shell.onStop = () => shell.say("Execução pausada. Use Próximo passo ou Executar para continuar.");

    nField.input.addEventListener("input", reset);
    shell.controls.append(
        row(
            nField.wrap,
            actionButton("Próximo passo", next),
            actionButton("Executar", run, "ghost"),
            actionButton("Reiniciar", reset, "ghost"),
        ),
    );
    reset();
    return shell.root;
}

/* ------------------------------------------------------------------ */
/* Prefix Sum                                                          */
/* ------------------------------------------------------------------ */

function prefixSumViz(initial: string[]): HTMLElement {
    const hint = "Edite a lista e consulte a soma de qualquer intervalo com apenas uma subtração.";
    const shell = createShell(hint);
    const start = initial.map(Number);
    let range: { i: number; j: number } | undefined;

    const buildPrefix = (nums: number[]) => {
        const prefix = [0];
        for (const n of nums) prefix.push(prefix[prefix.length - 1] + n);
        return prefix;
    };

    const draw = () => {
        shell.stage.replaceChildren();
        const nums = list.state.nums;
        const prefix = buildPrefix(nums);

        const numsGroup = captioned("nums");
        drawCells(numsGroup, nums.map(String), {
            state: (k) => (range && k >= range.i && k <= range.j ? "is-active" : ""),
        });
        const prefixGroup = captioned("prefixo");
        drawCells(prefixGroup, prefix.map(String), {
            top: (k) => `p[${k}]`,
            state: (k) => (range && (k === range.j + 1 || k === range.i) ? "is-found" : ""),
        });
        shell.stage.append(numsGroup, prefixGroup);
    };

    const list = numberListControls({
        shell,
        initial: start,
        sorted: false,
        min: -99,
        max: 99,
        limit: 10,
        onChange: () => {
            range = undefined;
            draw();
        },
    });

    const from = labeledInput("De (i)", { type: "number", min: 0, value: "1" });
    const to = labeledInput("Até (j)", { type: "number", min: 0, value: "3" });

    const query = () => {
        const n = list.state.nums.length;
        const i = readInteger(from.input);
        const j = readInteger(to.input);
        if (i === undefined || j === undefined || i < 0 || j >= n || i > j) {
            shell.say(n === 0 ? "A lista está vazia." : `Use 0 ≤ i ≤ j ≤ ${n - 1}.`, "error");
            return;
        }
        const prefix = buildPrefix(list.state.nums);
        const high = prefix[j + 1];
        const low = prefix[i];
        range = { i, j };
        draw();
        const lowText = low < 0 ? `(${low})` : String(low);
        shell.say(
            `soma(${i}, ${j}) = prefixo[${j + 1}] − prefixo[${i}] = ${high} − ${lowText} = ${high - low}: O(1).`,
            "success",
        );
    };

    const reset = () => {
        list.state.nums = [...start];
        range = undefined;
        draw();
        shell.say(hint);
    };

    onEnter(from.input, query);
    onEnter(to.input, query);
    shell.controls.append(
        row(...list.elements),
        row(from.wrap, to.wrap, actionButton("Somar intervalo", query), actionButton("Reiniciar", reset, "ghost")),
    );
    draw();
    return shell.root;
}

/* ------------------------------------------------------------------ */
/* Two Pointers                                                        */
/* ------------------------------------------------------------------ */

interface PointerStep {
    l: number;
    r: number;
    found: boolean;
    finished: boolean;
    message: string;
}

function twoPointerSteps(nums: number[], target: number): PointerStep[] {
    const steps: PointerStep[] = [];
    let l = 0;
    let r = nums.length - 1;
    while (l < r) {
        const sum = nums[l] + nums[r];
        const base = `${nums[l]} + ${nums[r]} = ${sum}`;
        if (sum === target) {
            steps.push({ l, r, found: true, finished: true, message: `${base} → igual ao alvo ${target}! Par nos índices ${l} e ${r}.` });
            return steps;
        }
        if (sum < target) {
            steps.push({ l, r, found: false, finished: false, message: `${base} < ${target}: avança L para buscar uma soma maior.` });
            l++;
        } else {
            steps.push({ l, r, found: false, finished: false, message: `${base} > ${target}: recua R para buscar uma soma menor.` });
            r--;
        }
    }
    steps.push({ l, r, found: false, finished: true, message: `Os ponteiros se encontraram: nenhum par soma ${target}.` });
    return steps;
}

function twoPointersViz(initial: string[]): HTMLElement {
    const hint = "A lista fica ordenada. Escolha um alvo e veja L e R se aproximarem em uma única passada.";
    const shell = createShell(hint);
    const start = initial.map(Number);
    let current: PointerStep | undefined;

    const draw = () => {
        shell.stage.replaceChildren();
        drawCells(shell.stage, list.state.nums.map(String), {
            bottom: (i) => {
                if (!current || current.finished && !current.found) return "";
                const tags: string[] = [];
                if (i === current.l) tags.push("L");
                if (i === current.r) tags.push("R");
                return tags.join(" ");
            },
            state: (i) => {
                if (!current) return "";
                if (current.found) return i === current.l || i === current.r ? "is-found" : "is-dim";
                if (current.finished) return "is-dim";
                if (i === current.l || i === current.r) return "is-active";
                return i < current.l || i > current.r ? "is-dim" : "";
            },
        });
    };

    const list = numberListControls({
        shell,
        initial: start,
        sorted: true,
        min: -99,
        max: 99,
        limit: 12,
        onChange: () => {
            current = undefined;
            draw();
        },
    });

    const target = labeledInput("Alvo (soma)", { type: "number", min: -198, max: 198, value: "9" });

    const search = () => {
        const value = readInteger(target.input);
        if (value === undefined) {
            shell.say("Digite um número inteiro como alvo.", "error");
            return;
        }
        if (list.state.nums.length < 2) {
            shell.say("Adicione pelo menos 2 números à lista.", "error");
            return;
        }
        const steps = twoPointerSteps(list.state.nums, value);
        runSteps(shell, steps.length, 1100, (i) => {
            const step = steps[i];
            current = step;
            draw();
            shell.say(`Passo ${i + 1}: ${step.message}`, step.found ? "success" : "info");
        });
    };

    shell.onStop = () => {
        current = undefined;
        draw();
        shell.say("Busca interrompida.");
    };

    const reset = () => {
        list.state.nums = [...start];
        current = undefined;
        draw();
        shell.say(hint);
    };

    onEnter(target.input, search);
    shell.controls.append(
        row(...list.elements),
        row(target.wrap, actionButton("Buscar par", search), actionButton("Reiniciar", reset, "ghost")),
    );
    draw();
    return shell.root;
}

/* ------------------------------------------------------------------ */
/* Ponto de entrada                                                    */
/* ------------------------------------------------------------------ */

/**
 * Cria a visualização interativa de um conteúdo.
 * `items` é o estado inicial; o formato depende de `kind`:
 * - matrix: cada item é uma linha com valores separados por espaço ("1 2 3")
 * - dictionary: cada item é um par "chave:valor"
 * - string: cada item é um caractere
 * - prefix-sum: os números do array original
 * - recursion: o primeiro item é o valor inicial de n
 * - demais: os próprios elementos
 */
export function createVisualization(kind: VisualizationKind, items: string[]): HTMLElement {
    stopVisualization();
    switch (kind) {
        case "array": return arrayViz(items);
        case "string": return stringViz(items);
        case "matrix": return matrixViz(items);
        case "dictionary": return dictionaryViz(items);
        case "set": return setViz(items);
        case "stack": return stackViz(items);
        case "queue": return queueViz(items);
        case "sorting": return sortingViz(items);
        case "binary-search": return binarySearchViz(items);
        case "recursion": return recursionViz(items);
        case "prefix-sum": return prefixSumViz(items);
        case "two-pointers": return twoPointersViz(items);
    }
}


type LearningSection = "algoritimos" | "estruturas";
type LearningCategoryId = "linear" | "hash-tables" | "sorting" | "searching" | "techniques";

interface LearningContent {
    name: string;
    section: LearningSection;
    category: LearningCategoryId;
    icon: string;
    description: string;
    details?: {
        description?: string;
        visualization?: {
            kind: VisualizationKind;
            /** Estado inicial da demonstração (o formato depende do `kind`, veja visualizations.ts). */
            items: string[];
        };
        complexity?: {
            operation: string;
            value: string;
        }[];
        code?: {
            language: string;
            source: string;
        };
    };
}

const learningCategories: Record<LearningSection, Record<string, string>> = {
    estruturas: {
        linear: "Estruturas lineares",
        "hash-tables": "Tabelas de dispersão",
    },
    algoritimos: {
        sorting: "Ordenação",
        searching: "Busca",
        techniques: "Técnicas",
    },
};

const learningContents: Record<string, LearningContent> = {
    "arrays": {
        name: "Arrays",
        section: "estruturas",
        category: "linear",
        icon: `<svg viewBox="0 0 24 24" fill="currentColor"><path d="M15,20V18h3V6H15V4h5V20H15ZM4,20V4H9V6H6V18H9v2H4Z"/></svg>`,
        description: "Uma coleção de elementos armazenados em posições contíguas.",
        details: {
            description: "Um array (vetor) armazena uma coleção ordenada de elementos em posições contíguas da memória, acessíveis por um índice que começa em 0. É a base de quase todas as outras estruturas lineares.",
            visualization: { kind: "array", items: ["10", "20", "30", "40"] },
            complexity: [
                { operation: "Acesso por índice", value: "O(1)" },
                { operation: "Busca", value: "O(n)" },
                { operation: "Inserção (final)", value: "O(1) amortizado" },
                { operation: "Inserção (início/meio)", value: "O(n)" },
                { operation: "Remoção (final)", value: "O(1)" },
                { operation: "Remoção (início/meio)", value: "O(n)" },
            ],
            code: {
                language: "TypeScript",
                source: `const numeros: number[] = [10, 20, 30, 40];

// Acessando um elemento
console.log(numeros[0]); // 10

// Adicionando e removendo no final
numeros.push(50);
numeros.pop();

// Percorrendo
for (const n of numeros) {
    console.log(n);
}

// Transformando e filtrando
const dobrados = numeros.map((n) => n * 2);   // [20, 40, 60, 80]
const maioresQue20 = numeros.filter((n) => n > 20); // [30, 40]`,
            },
        },
    },
    "strings": {
        name: "Strings",
        section: "estruturas",
        category: "linear",
        icon: `<svg viewBox="0 0 24 24" fill="currentColor"><path d="M9.2 6H14.8L19 18h-2.2l-1-3H8.2l-1 3H5L9.2 6Zm-.4 7.2h6.4L12 4.9 8.8 13.2Z" transform="translate(0 1)"/></svg>`,
        description: "Sequência de caracteres, tratada como um array de letras imutável.",
        details: {
            description: "Uma string é uma sequência de caracteres indexada, parecida com um array. Em JavaScript e TypeScript ela é imutável: toda operação que parece alterá-la na verdade cria uma nova string.",
            visualization: { kind: "string", items: ["c", "a", "s", "a"] },
            complexity: [
                { operation: "Acesso por índice", value: "O(1)" },
                { operation: "Comparação", value: "O(n)" },
                { operation: "Concatenação", value: "O(n + m)" },
                { operation: "Busca de substring", value: "O(n · m) no pior caso" },
                { operation: "Inversão", value: "O(n)" },
            ],
            code: {
                language: "TypeScript",
                source: `const texto = "estrutura";

console.log(texto[0]);              // "e"
console.log(texto.length);          // 9
console.log(texto.slice(0, 4));     // "estr"
console.log(texto.includes("rut")); // true

// Strings são imutáveis: cria uma nova string
const maiusculo = texto.toUpperCase(); // "ESTRUTURA"

// Invertendo uma string
const invertida = texto.split("").reverse().join("");
console.log(invertida); // "aruturtse"

// Verificando se é palíndromo
function ehPalindromo(s: string): boolean {
    return s === s.split("").reverse().join("");
}
console.log(ehPalindromo("arara")); // true`,
            },
        },
    },
    "matrizes": {
        name: "Matrizes",
        section: "estruturas",
        category: "linear",
        icon: `<svg viewBox="0 0 24 24" fill="currentColor"><path fill-rule="evenodd" d="M4 4h4.5v4.5H4zM9.75 4h4.5v4.5h-4.5zM15.5 4H20v4.5h-4.5zM4 9.75h4.5v4.5H4zM9.75 9.75h4.5v4.5h-4.5zM15.5 9.75H20v4.5h-4.5zM4 15.5h4.5V20H4zM9.75 15.5h4.5V20h-4.5zM15.5 15.5H20V20h-4.5z"/></svg>`,
        description: "Organiza valores em linhas e colunas, como uma tabela retangular.",
        details: {
            description: "Uma matriz é um array de arrays: os valores ficam organizados em linhas e colunas e são acessados por dois índices, matriz[linha][coluna]. É muito usada em tabuleiros, imagens e grafos.",
            visualization: { kind: "matrix", items: ["1 2 3", "4 5 6", "7 8 9"] },
            complexity: [
                { operation: "Acesso a uma célula", value: "O(1)" },
                { operation: "Percorrer tudo", value: "O(n · m)" },
                { operation: "Transposição", value: "O(n · m)" },
                { operation: "Multiplicação (n × n)", value: "O(n³)" },
                { operation: "Espaço", value: "O(n · m)" },
            ],
            code: {
                language: "TypeScript",
                source: `const matriz: number[][] = [
    [1, 2, 3],
    [4, 5, 6],
    [7, 8, 9],
];

// matriz[linha][coluna]
console.log(matriz[1][2]); // 6

// Percorrendo todas as células
for (let i = 0; i < matriz.length; i++) {
    for (let j = 0; j < matriz[i].length; j++) {
        console.log(matriz[i][j]);
    }
}

// Transposta: troca linhas por colunas
const transposta = matriz[0].map((_, j) => matriz.map((linha) => linha[j]));
console.log(transposta); // [[1, 4, 7], [2, 5, 8], [3, 6, 9]]`,
            },
        },
    },
    "dicionarios": {
        name: "Dicionários",
        section: "estruturas",
        category: "hash-tables",
        icon: `<svg viewBox="0 0 24 24" fill="currentColor"><path d="M4 5h7v3H4zM13 5h7v3h-7zM4 10.5h7v3H4zM13 10.5h7v3h-7zM4 16h7v3H4zM13 16h7v3h-7z"/></svg>`,
        description: "Associa chaves a valores para buscas rápidas (Map ou objeto).",
        details: {
            description: "Um dicionário (Map, objeto ou tabela hash) guarda pares chave → valor. Uma função de hash transforma a chave em uma posição interna, o que torna busca, inserção e remoção muito rápidas na média.",
            visualization: { kind: "dictionary", items: ["Ana:25", "Bruno:30", "Carla:22"] },
            complexity: [
                { operation: "Busca por chave", value: "O(1) médio, O(n) pior caso" },
                { operation: "Inserção", value: "O(1) médio" },
                { operation: "Remoção", value: "O(1) médio" },
                { operation: "Percorrer tudo", value: "O(n)" },
            ],
            code: {
                language: "TypeScript",
                source: `const idades = new Map<string, number>();

idades.set("Ana", 25);
idades.set("Bruno", 30);
idades.set("Carla", 22);

console.log(idades.get("Bruno")); // 30
console.log(idades.has("Diego")); // false

idades.delete("Carla");

for (const [nome, idade] of idades) {
    console.log(nome, idade);
}

// Contando a frequência de cada letra
const frequencia: Record<string, number> = {};
for (const letra of "banana") {
    frequencia[letra] = (frequencia[letra] ?? 0) + 1;
}
console.log(frequencia); // { b: 1, a: 3, n: 2 }`,
            },
        },
    },
    "sets": {
        name: "Sets",
        section: "estruturas",
        category: "hash-tables",
        icon: `<svg viewBox="0 0 24 24" fill="currentColor"><path fill-rule="evenodd" d="M9 5a7 7 0 1 0 0 14A7 7 0 0 0 9 5Zm0 1.5a5.5 5.5 0 1 1 0 11 5.5 5.5 0 0 1 0-11ZM15 5a7 7 0 1 0 0 14 7 7 0 0 0 0-14Zm0 1.5a5.5 5.5 0 1 1 0 11 5.5 5.5 0 0 1 0-11Z"/></svg>`,
        description: "Coleção de valores únicos, sem ordem de acesso por índice.",
        details: {
            description: "Um set (conjunto) guarda apenas valores únicos: adicionar um valor repetido não tem efeito. Por usar hash internamente, verificar se um valor existe é muito rápido, o que o torna ideal para remover duplicatas e checar pertencimento.",
            visualization: { kind: "set", items: ["1", "2", "3", "4"] },
            complexity: [
                { operation: "Inserção (add)", value: "O(1) médio" },
                { operation: "Pertencimento (has)", value: "O(1) médio" },
                { operation: "Remoção (delete)", value: "O(1) médio" },
                { operation: "Percorrer tudo", value: "O(n)" },
                { operation: "União / interseção", value: "O(n + m)" },
            ],
            code: {
                language: "TypeScript",
                source: `const conjunto = new Set<number>([1, 2, 3, 3, 2]);
console.log(conjunto); // Set { 1, 2, 3 }

conjunto.add(4);
console.log(conjunto.has(2)); // true
conjunto.delete(1);

// Removendo duplicatas de um array
const unicos = [...new Set([5, 1, 5, 2, 1])]; // [5, 1, 2]

// Operações entre conjuntos
const a = new Set([1, 2, 3]);
const b = new Set([2, 3, 4]);
const uniao = new Set([...a, ...b]);                        // {1, 2, 3, 4}
const intersecao = new Set([...a].filter((x) => b.has(x))); // {2, 3}`,
            },
        },
    },
    "pilhas": {
        name: "Pilhas",
        section: "estruturas",
        category: "linear",
        icon: `<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12,14L1,8L12,2L23,8L12,14Zm0,4L1.58,12.33l2.1-1.15L12,15.73l8.33-4.55l2.1,1.15L12,18Zm0,4L1.58,16.33l2.1-1.15L12,19.73l8.33-4.55l2.1,1.15L12,22Zm0-10.28L18.83,8L12,4.27L5.18,8L12,11.73ZM12,8Z"/></svg>`,
        description: "Segue o princípio LIFO: o último elemento a entrar é o primeiro a sair.",
        details: {
            description: "Uma pilha (stack) só permite inserir e remover pelo topo, como uma pilha de pratos. O último elemento a entrar é o primeiro a sair (LIFO). É usada em desfazer/refazer, chamadas de função e validação de parênteses.",
            visualization: { kind: "stack", items: ["10", "20", "30"] },
            complexity: [
                { operation: "Push (empilhar)", value: "O(1)" },
                { operation: "Pop (desempilhar)", value: "O(1)" },
                { operation: "Peek (ver o topo)", value: "O(1)" },
                { operation: "Busca", value: "O(n)" },
            ],
            code: {
                language: "TypeScript",
                source: `class Pilha<T> {
    private itens: T[] = [];

    push(item: T): void {
        this.itens.push(item);
    }

    pop(): T | undefined {
        return this.itens.pop();
    }

    peek(): T | undefined {
        return this.itens[this.itens.length - 1];
    }

    estaVazia(): boolean {
        return this.itens.length === 0;
    }
}

const pilha = new Pilha<number>();
pilha.push(10);
pilha.push(20);
pilha.push(30);
console.log(pilha.pop());  // 30 (LIFO)
console.log(pilha.peek()); // 20`,
            },
        },
    },
    "filas": {
        name: "Filas",
        section: "estruturas",
        category: "linear",
        icon: `<svg viewBox="0 0 24 24" fill="currentColor"><path fill-rule="evenodd" d="M2 5h6v6H2zM3.5 6.5v3h3v-3zM9 5h6v6H9zM10.5 6.5v3h3v-3zM16 5h6v6h-6zM17.5 6.5v3h3v-3zM2 15.25h14v1.5H2zM16 13.5l6 2.5-6 2.5z"/></svg>`,
        description: "Segue o princípio FIFO: o primeiro elemento a entrar é o primeiro a sair.",
        details: {
            description: "Uma fila (queue) insere elementos no fim e remove no início, como uma fila de atendimento. O primeiro a entrar é o primeiro a sair (FIFO). É usada em buscas em largura, filas de tarefas e buffers.",
            visualization: { kind: "queue", items: ["10", "20", "30"] },
            complexity: [
                { operation: "Enqueue (enfileirar)", value: "O(1)" },
                { operation: "Dequeue (desenfileirar)", value: "O(1)" },
                { operation: "Peek (ver a frente)", value: "O(1)" },
                { operation: "Busca", value: "O(n)" },
            ],
            code: {
                language: "TypeScript",
                source: `// Usar array.shift() custa O(n). Com dois índices, dequeue fica O(1).
class Fila<T> {
    private itens: Record<number, T> = {};
    private inicio = 0;
    private fim = 0;

    enqueue(item: T): void {
        this.itens[this.fim++] = item;
    }

    dequeue(): T | undefined {
        if (this.estaVazia()) return undefined;
        const item = this.itens[this.inicio];
        delete this.itens[this.inicio++];
        return item;
    }

    peek(): T | undefined {
        return this.itens[this.inicio];
    }

    estaVazia(): boolean {
        return this.inicio === this.fim;
    }
}

const fila = new Fila<number>();
fila.enqueue(10);
fila.enqueue(20);
fila.enqueue(30);
console.log(fila.dequeue()); // 10 (FIFO)
console.log(fila.peek());    // 20`,
            },
        },
    },
    "ordenacao": {
        name: "Ordenação",
        section: "algoritimos",
        category: "sorting",
        icon: `<svg viewBox="0 0 24 24" fill="currentColor"><path d="M7 4l4 4H8v12H6V8H3l4-4Zm10 16l-4-4h3V4h2v12h3l-4 4Z"/></svg>`,
        description: "Reorganiza os elementos de uma coleção em uma ordem definida.",
        details: {
            description: "Algoritmos de ordenação colocam os elementos em ordem crescente ou decrescente. Os simples (bubble, selection, insertion) são fáceis de entender, mas custam O(n²). Os eficientes (merge sort, quick sort) usam divisão e conquista e chegam a O(n log n).",
            visualization: { kind: "sorting", items: ["5", "2", "9", "1", "7"] },
            complexity: [
                { operation: "Bubble / Selection / Insertion", value: "O(n²)" },
                { operation: "Insertion Sort (quase ordenado)", value: "O(n)" },
                { operation: "Merge Sort (todos os casos)", value: "O(n log n)" },
                { operation: "Quick Sort (médio)", value: "O(n log n)" },
                { operation: "Quick Sort (pior caso)", value: "O(n²)" },
                { operation: "Espaço do Merge Sort", value: "O(n)" },
            ],
            code: {
                language: "TypeScript",
                source: `function mergeSort(lista: number[]): number[] {
    if (lista.length <= 1) return lista;

    const meio = Math.floor(lista.length / 2);
    const esquerda = mergeSort(lista.slice(0, meio));
    const direita = mergeSort(lista.slice(meio));

    // Intercala as duas metades já ordenadas
    const resultado: number[] = [];
    let i = 0;
    let j = 0;
    while (i < esquerda.length && j < direita.length) {
        if (esquerda[i] <= direita[j]) resultado.push(esquerda[i++]);
        else resultado.push(direita[j++]);
    }
    return resultado.concat(esquerda.slice(i), direita.slice(j));
}

console.log(mergeSort([5, 2, 9, 1, 7])); // [1, 2, 5, 7, 9]

// No dia a dia, use o sort nativo (sempre com comparador para números)
const ordenado = [5, 2, 9, 1, 7].sort((a, b) => a - b);`,
            },
        },
    },
    "busca-binaria": {
        name: "Busca Binária",
        section: "algoritimos",
        category: "searching",
        icon: `<svg viewBox="0 0 24 24" fill="currentColor"><path d="M11 3h2v18h-2zM4 8h5v2H4zM4 14h5v2H4zM15 8h5v2h-5zM15 14h5v2h-5z"/></svg>`,
        description: "Busca um valor reduzindo pela metade o intervalo de dados ordenados.",
        details: {
            description: "A busca binária só funciona em dados ordenados. A cada passo ela compara o alvo com o elemento do meio e descarta metade do intervalo, o que a torna muito mais rápida que a busca linear em coleções grandes.",
            visualization: { kind: "binary-search", items: ["2", "5", "8", "12", "16", "23", "38"] },
            complexity: [
                { operation: "Tempo (pior caso)", value: "O(log n)" },
                { operation: "Tempo (melhor caso)", value: "O(1)" },
                { operation: "Espaço (iterativa)", value: "O(1)" },
                { operation: "Pré-requisito", value: "Dados ordenados" },
            ],
            code: {
                language: "TypeScript",
                source: `function buscaBinaria(lista: number[], alvo: number): number {
    let esquerda = 0;
    let direita = lista.length - 1;

    while (esquerda <= direita) {
        const meio = Math.floor((esquerda + direita) / 2);

        if (lista[meio] === alvo) return meio;
        if (lista[meio] < alvo) esquerda = meio + 1;
        else direita = meio - 1;
    }

    return -1; // não encontrado
}

console.log(buscaBinaria([2, 5, 8, 12, 16, 23, 38], 16)); // 4
console.log(buscaBinaria([2, 5, 8, 12, 16, 23, 38], 7));  // -1`,
            },
        },
    },
    "recursao": {
        name: "Recursão",
        section: "algoritimos",
        category: "techniques",
        icon: `<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 4a8 8 0 1 0 8 8h-2a6 6 0 1 1-6-6v3l5-4-5-4v3Z"/></svg>`,
        description: "Técnica em que uma função resolve um problema chamando a si mesma.",
        details: {
            description: "Na recursão, uma função resolve um problema dividindo-o em versões menores de si mesmo. Toda função recursiva precisa de um caso base, que encerra as chamadas, e de uma chamada recursiva que se aproxima desse caso base. Cada chamada ocupa espaço na pilha de execução.",
            visualization: { kind: "recursion", items: ["4"] },
            complexity: [
                { operation: "Fatorial (tempo)", value: "O(n)" },
                { operation: "Fatorial (espaço, pilha de chamadas)", value: "O(n)" },
                { operation: "Fibonacci ingênuo", value: "O(2ⁿ)" },
                { operation: "Fibonacci com memoização", value: "O(n)" },
            ],
            code: {
                language: "TypeScript",
                source: `function fatorial(n: number): number {
    if (n <= 1) return 1;        // caso base
    return n * fatorial(n - 1);  // chamada recursiva
}

console.log(fatorial(4)); // 24

// Fibonacci com memoização: evita recalcular os mesmos valores
function fibonacci(n: number, memo = new Map<number, number>()): number {
    if (n <= 1) return n;

    const guardado = memo.get(n);
    if (guardado !== undefined) return guardado;

    const resultado = fibonacci(n - 1, memo) + fibonacci(n - 2, memo);
    memo.set(n, resultado);
    return resultado;
}

console.log(fibonacci(10)); // 55`,
            },
        },
    },
    "prefix-sum": {
        name: "Prefix Sum",
        section: "algoritimos",
        category: "techniques",
        icon: `<svg viewBox="0 0 24 24" fill="currentColor"><path d="M4 18h3v-5H4v5Zm5 0h3V9H9v9Zm5 0h3V5h-3v13Zm5 0h2V3h-2v15ZM3 20h18v1.5H3V20Z" transform="translate(0 -1)"/></svg>`,
        description: "Pré-calcula somas acumuladas para responder somas de intervalos em O(1).",
        details: {
            description: "Prefix Sum (soma de prefixos) guarda em prefixo[i] a soma dos i primeiros elementos do array. Com isso, a soma de qualquer intervalo [i, j] vira uma subtração entre dois valores, sem precisar percorrer o intervalo de novo.",
            visualization: { kind: "prefix-sum", items: ["3", "1", "7", "5"] },
            complexity: [
                { operation: "Construção", value: "O(n)" },
                { operation: "Soma de um intervalo", value: "O(1)" },
                { operation: "Espaço extra", value: "O(n)" },
                { operation: "Atualizar um valor", value: "O(n)" },
            ],
            code: {
                language: "TypeScript",
                source: `function construirPrefixSum(nums: number[]): number[] {
    const prefixo = [0];
    for (const n of nums) {
        prefixo.push(prefixo[prefixo.length - 1] + n);
    }
    return prefixo;
}

// Soma dos elementos de i até j (inclusive) em O(1)
function somaIntervalo(prefixo: number[], i: number, j: number): number {
    return prefixo[j + 1] - prefixo[i];
}

const nums = [3, 1, 7, 5];
const prefixo = construirPrefixSum(nums); // [0, 3, 4, 11, 16]

console.log(somaIntervalo(prefixo, 1, 3)); // 1 + 7 + 5 = 13`,
            },
        },
    },
    "two-pointers": {
        name: "Two Pointers",
        section: "algoritimos",
        category: "techniques",
        icon: `<svg viewBox="0 0 24 24" fill="currentColor"><path d="M3 11h8.2l-2.6-2.6L10 7l5 5-5 5-1.4-1.4 2.6-2.6H3v-2Zm18 2h-8.2l2.6 2.6L14 17l-5-5 5-5 1.4 1.4-2.6 2.6H21v2Z" transform="translate(0 -0.5)"/></svg>`,
        description: "Usa dois índices que percorrem a coleção para evitar laços aninhados.",
        details: {
            description: "A técnica de dois ponteiros usa dois índices que se movem pela coleção, geralmente um em cada ponta ou um atrás do outro. Em vez de testar todos os pares com dois laços aninhados (O(n²)), cada ponteiro anda no máximo n passos, resultando em O(n).",
            visualization: { kind: "two-pointers", items: ["1", "3", "4", "6", "8", "11"] },
            complexity: [
                { operation: "Tempo", value: "O(n)" },
                { operation: "Espaço extra", value: "O(1)" },
                { operation: "Força bruta equivalente", value: "O(n²)" },
                { operation: "Pré-requisito comum", value: "Dados ordenados" },
            ],
            code: {
                language: "TypeScript",
                source: `// Encontra dois números de uma lista ordenada cuja soma é o alvo
function parComSoma(lista: number[], alvo: number): [number, number] | null {
    let esquerda = 0;
    let direita = lista.length - 1;

    while (esquerda < direita) {
        const soma = lista[esquerda] + lista[direita];

        if (soma === alvo) return [esquerda, direita];
        if (soma < alvo) esquerda++;  // precisa de uma soma maior
        else direita--;               // precisa de uma soma menor
    }

    return null;
}

console.log(parComSoma([1, 3, 4, 6, 8, 11], 9)); // [0, 4] (1 + 8)`,
            },
        },
    },
};

const panels: Record<LearningSection, {
    categoryListId: string;
    categoryCountId: string;
    categoryTitleId: string;
    listId: string;
    countId: string;
    detailId: string;
    label: string;
}> = {
    algoritimos: {
        categoryListId: "algorithms-categories",
        categoryCountId: "algorithms-category-count",
        categoryTitleId: "algorithms-category-title",
        listId: "algorithms-list",
        countId: "algorithms-count",
        detailId: "algorithms-detail",
        label: "Algoritmo",
    },
    estruturas: {
        categoryListId: "structures-categories",
        categoryCountId: "structures-category-count",
        categoryTitleId: "structures-category-title",
        listId: "structures-list",
        countId: "structures-count",
        detailId: "structures-detail",
        label: "Estrutura de Dados",
    },
};

const activeCategoryIds: Record<LearningSection, LearningCategoryId | undefined> = {
    algoritimos: undefined,
    estruturas: undefined,
};

const selectedIds: Record<LearningSection, string | undefined> = {
    algoritimos: "ordenacao",
    estruturas: "arrays",
};

const searchInput = document.getElementById("content-search") as HTMLInputElement;
const searchResults = document.getElementById("search-results")!;
const searchControl = document.getElementById("search-control")!;

function makeElement<K extends keyof HTMLElementTagNameMap>(tag: K, className?: string, text?: string) {
    const element = document.createElement(tag);
    if (className) element.className = className;
    if (text) element.textContent = text;
    return element;
}

function makeSVG<K extends keyof HTMLElementTagNameMap>(tag: K, className?: string, svg?: string) {
    const element = document.createElement(tag);
    if (className) element.className = className;
    if (svg) element.innerHTML = svg;
    return element;
}

function renderCategories(section: LearningSection) {
    const panel = panels[section];
    const categoryList = document.getElementById(panel.categoryListId)!;
    const categoryCount = document.getElementById(panel.categoryCountId)!;
    const categories = Object.entries(learningCategories[section]);

    categoryList.replaceChildren();
    categoryCount.textContent = `${categories.length} ${categories.length === 1 ? "categoria" : "categorias"}`;

    for (const [categoryId, categoryName] of categories) {
        const contentCount = Object.values(learningContents).filter(
            (content) => content.section === section && content.category === categoryId,
        ).length;
        const button = makeElement("button", "category-option");
        button.type = "button";
        button.setAttribute("aria-pressed", String(activeCategoryIds[section] === categoryId));
        button.append(
            makeElement("span", "category-option-name", categoryName),
            makeElement("span", "category-option-count", String(contentCount)),
        );
        button.addEventListener("click", () => {
            activeCategoryIds[section] = categoryId as LearningCategoryId;
            renderSection(section);
        });
        categoryList.append(button);
    }
}

function renderSection(section: LearningSection) {
    renderCategories(section);
    renderList(section);
}

function renderList(section: LearningSection) {
    const panel = panels[section];
    const contentList = document.getElementById(panel.listId)!;
    const count = document.getElementById(panel.countId)!;
    const categoryTitle = document.getElementById(panel.categoryTitleId)!;
    const activeCategoryId = activeCategoryIds[section];

    contentList.replaceChildren();
    if (!activeCategoryId) {
        categoryTitle.textContent = "Selecione uma categoria";
        count.textContent = "";
        contentList.append(makeElement("p", "category-prompt", "Escolha uma categoria para ver seus conteúdos."));
        renderDetails(section, undefined);
        return;
    }

    categoryTitle.textContent = learningCategories[section][activeCategoryId];
    const matches = Object.entries(learningContents).filter(([, content]) =>
        content.section === section && content.category === activeCategoryId,
    );
    count.textContent = `${matches.length} ${matches.length === 1 ? "item" : "itens"}`;

    if (matches.length === 0) {
        contentList.append(makeElement("p", "empty-results", "Nenhum conteúdo encontrado."));
        renderDetails(section, undefined);
        return;
    }

    const selected = matches.find(([id]) => id === selectedIds[section]) ?? matches[0];
    selectedIds[section] = selected[0];

    for (const [id, content] of matches) {
        const button = makeElement("button", "content-card");
        button.type = "button";
        button.setAttribute("aria-pressed", String(id === selected[0]));

        const icon = makeSVG("span", "item-symbol", content.icon);
        icon.setAttribute("aria-hidden", "true");
        const text = makeElement("span", "item-copy");
        text.append(
            makeElement("strong", undefined, content.name),
            makeElement("span", undefined, content.description),
        );
        const arrow = makeElement("span", "item-arrow", "›");
        arrow.setAttribute("aria-hidden", "true");

        button.append(icon, text, arrow);
        button.addEventListener("click", () => {
            selectedIds[section] = id;
            renderList(section);
        });
        contentList.append(button);
    }

    renderDetails(section, selected[1]);
}

function renderDetails(section: LearningSection, content: LearningContent | undefined) {
    const detail = document.getElementById(panels[section].detailId)!;
    stopVisualization();
    detail.replaceChildren();

    if (!content) {
        detail.append(makeElement("p", "empty-detail", "Selecione uma categoria para carregar seus conteúdos."));
        return;
    }

    const heading = makeElement("header", "detail-heading");
    const icon = makeSVG("span", "detail-symbol", content.icon);
    icon.setAttribute("aria-hidden", "true");
    const titleBlock = makeElement("div", "detail-title-block");
    titleBlock.append(
        makeElement("h2", undefined, content.name),
        makeElement("span", "category-badge", learningCategories[section][content.category]),
    );
    heading.append(icon, titleBlock);

    const detailGrid = makeElement("div", "detail-grid");
    const primaryColumn = makeElement("div", "detail-column");
    const descriptionSection = makeElement("section", "detail-section");
    descriptionSection.append(
        makeElement("h3", undefined, "Descrição"),
        makeElement("p", undefined, content.details?.description ?? content.description),
    );

    const visualizationSection = makeElement("section", "detail-section");
    visualizationSection.append(makeElement("h3", undefined, "Visualização"));
    if (content.details?.visualization) {
        const { kind, items } = content.details.visualization;
        visualizationSection.append(createVisualization(kind, items));
    } else {
        visualizationSection.append(makeElement("div", "detail-placeholder", "Uma demonstração visual será adicionada aqui."));
    }

    const complexitySection = makeElement("section", "detail-section");
    complexitySection.append(makeElement("h3", undefined, "Complexidade"));
    if (content.details?.complexity?.length) {
        const table = makeElement("table", "complexity-table");
        const head = makeElement("thead");
        const headerRow = makeElement("tr");
        headerRow.append(makeElement("th", undefined, "Operação"), makeElement("th", undefined, "Complexidade"));
        head.append(headerRow);
        const body = makeElement("tbody");
        for (const item of content.details.complexity) {
            const row = makeElement("tr");
            row.append(makeElement("td", undefined, item.operation), makeElement("td", undefined, item.value));
            body.append(row);
        }
        table.append(head, body);
        complexitySection.append(table);
    } else {
        complexitySection.append(makeElement("div", "detail-placeholder", "As complexidades de tempo e espaço serão informadas aqui."));
    }
    primaryColumn.append(descriptionSection, visualizationSection, complexitySection);

    const secondaryColumn = makeElement("div", "detail-column");
    const codeSection = makeElement("section", "code-card");
    const codeHeading = makeElement("header", "code-heading");
    codeHeading.append(makeElement("h3", undefined, `Exemplo em ${content.details?.code?.language ?? "TypeScript"}`));
    const code = content.details?.code?.source ?? "Exemplo de implementação será adicionado futuramente.";
    if (content.details?.code) {
        const copyButton = makeElement("button", "copy-button", "Copiar");
        copyButton.type = "button";
        copyButton.addEventListener("click", async () => {
            try {
                await navigator.clipboard.writeText(code);
                copyButton.textContent = "Copiado";
                setTimeout(() => { copyButton.textContent = "Copiar"; }, 1400);
            } catch {
                copyButton.textContent = "Indisponível";
            }
        });
        codeHeading.append(copyButton);
    }
    const pre = makeElement("pre");
    pre.append(makeElement("code", undefined, code));
    codeSection.append(codeHeading, pre);

    secondaryColumn.append(codeSection);
    detailGrid.append(primaryColumn, secondaryColumn);
    detail.append(heading, detailGrid);
}

function closeSearchResults() {
    searchResults.hidden = true;
    searchInput.setAttribute("aria-expanded", "false");
}

function selectSearchResult(section: LearningSection, categoryId: LearningCategoryId, contentId?: string) {
    activeCategoryIds[section] = categoryId;
    if (contentId) selectedIds[section] = contentId;
    searchInput.value = "";
    closeSearchResults();
    tabNavigation.changeTo(section);
}

function addSearchResult(title: string, context: string, kind: string, onSelect: () => void) {
    const button = makeElement("button", "search-result");
    button.type = "button";
    button.setAttribute("role", "option");
    button.setAttribute("aria-selected", "false");
    button.append(
        makeElement("span", "search-result-kind", kind),
        makeElement("span", "search-result-copy", title),
        makeElement("span", "search-result-context", context),
    );
    button.addEventListener("click", onSelect);
    searchResults.append(button);
}

function renderSearchResults() {
    const query = searchInput.value.trim().toLocaleLowerCase("pt-BR");
    searchResults.replaceChildren();
    searchResults.hidden = query.length === 0;
    searchInput.setAttribute("aria-expanded", String(query.length > 0));
    if (!query) return;

    let resultCount = 0;
    for (const section of ["estruturas", "algoritimos"] as const) {
        const sectionName = section === "estruturas" ? "Estruturas de Dados" : "Algoritmos";
        for (const [categoryId, categoryName] of Object.entries(learningCategories[section])) {
            if (`${categoryName} ${sectionName}`.toLocaleLowerCase("pt-BR").includes(query)) {
                addSearchResult(categoryName, sectionName, "Categoria", () =>
                    selectSearchResult(section, categoryId as LearningCategoryId),
                );
                resultCount++;
            }
        }
    }

    const matchingContents = Object.entries(learningContents).filter(([, content]) => {
        const sectionName = content.section === "estruturas" ? "Estruturas de Dados" : "Algoritmos";
        const categoryName = learningCategories[content.section][content.category];
        return `${content.name} ${content.description} ${categoryName} ${sectionName}`
            .toLocaleLowerCase("pt-BR")
            .includes(query);
    });

    for (const [contentId, content] of matchingContents.slice(0, Math.max(0, 10 - resultCount))) {
        addSearchResult(
            content.name,
            `${learningCategories[content.section][content.category]} · ${content.section === "estruturas" ? "Estruturas de Dados" : "Algoritmos"}`,
            "Conteúdo",
            () => selectSearchResult(content.section, content.category, contentId),
        );
        resultCount++;
    }

    if (resultCount === 0) {
        searchResults.append(makeElement("p", "search-empty", "Nenhum resultado encontrado."));
    }
}

searchInput.addEventListener("input", renderSearchResults);
searchInput.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
        closeSearchResults();
    } else if (event.key === "ArrowDown") {
        searchResults.querySelector<HTMLButtonElement>(".search-result")?.focus();
    }
});
document.addEventListener("pointerdown", (event) => {
    if (event.target instanceof Node && !searchControl.contains(event.target)) closeSearchResults();
});

const tabNavigation = setupTabNavigation({
    menus: ["estruturas", "algoritimos"],
    initial: "estruturas",
    onChange: renderSection,
});