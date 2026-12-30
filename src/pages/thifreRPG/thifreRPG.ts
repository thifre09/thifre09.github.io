import * as G from "../../global/scripts/global.js";
import * as Auth from "../../supabase/auth.js";
import { supabase } from "../../supabase/client.js"

G.setupTabNavigation({
    menus: ["regras", "personagem", "save"],
    initial: "regras"
});

type RuleNode = {
    title: string;
    children?: Record<string, RuleNode>;
};

const rules: Record<string, RuleNode> = {
    // "demonstracao-framework": {
    //     title: "Demonstração do framework"
    // },
    "introducao": {
        title: "Introdução"
    },

    "classes": {
        title: "Classes",
        children: {
            "artifice": {
                title: "Artífice"
            },
            "barbaro": {
                title: "Bárbaro",
            },
            "bardo": {
                title: "Bardo",
            },
            "bruxo": {
                title: "Bruxo",
            },
            "clerigo": {
                title: "Clérigo",
            },
            "druida": {
                title: "Druida",
            },
            "feiticeiro": {
                title: "Feiticeiro",
            },
            "guerreiro": {
                title: "Guerreiro",
            },
            "ladino": {
                title: "Ladino",
            },
            "mago": {
                title: "Mago",
            },
            "monge": {
                title: "Monge",
            },
            "paladino": {
                title: "Paladino",
            },

        }
    },

    "termos": {
        title: "Termos",
        children: {
            "espaco-de-magia": {
                title: "Espaço de magia"
            },
            "ponto-de-criacao": {
                title: "Ponto de criação"
            }
        }
    },

    "ataques": {
        title: "Ataques",
        children: {
            "ataques-dano-cura": {
                title: "Dano/Cura"
            },
            "ataques-ca": {
                title: "CA"
            },
            "ataques-alcance": {
                title: "Alcance"
            },
            "ataques-area": {
                title: "Área"
            },
            "ataques-numero-de-alvos": {
                title: "Número de alvos"
            },
            "ataques-efeito": {
                title: "Efeito"
            },
            "ataques-efeito-customizado": {
                title: "Efeito customizado"
            },
            "ataques-exemplos": {
                title: "Exemplos"
            }
        }
    },

    "combinacao-de-efeitos": {
        title: "Combinação de efeitos"
    },
    "debuffs": {
        title: "Debuffs"
    },
    "buffs": {
        title: "Buffs"
    }
};

const rulesPage = document.getElementById("regras")!;
const navigation = rulesPage.querySelector<HTMLElement>("#rules-navigation")!;
const content = rulesPage.querySelector("#rules-content")!;
const rulesMain = rulesPage.querySelector<HTMLElement>("#rules-main")!;
const search = rulesPage.querySelector("#rules-search") as HTMLInputElement;
const currentLocation = document.getElementById("current-location")!
const parentsLocation = document.getElementById("parents-location")!

function findRule(ruleId: string, ruleMap: Record<string, RuleNode>): RuleNode | undefined {
    for (const [id, rule] of Object.entries(ruleMap)) {
        if (id === ruleId) return rule;

        if (rule.children) {
            const child = findRule(ruleId, rule.children);
            if (child) return child;
        }
    }
}

function showRule(ruleId: string, button: HTMLButtonElement): void {
    const rule = findRule(ruleId, rules);
    if (!rule || !content.querySelector(`#${CSS.escape(ruleId)}`)) return;

    for (const child of navigation.querySelectorAll("button")) {
        child.classList.remove("ativo");
    }
    button.classList.add("ativo");

    for (const child of content.children) {
        const element = child as HTMLElement;
        element.style.display = element.id === ruleId ? "block" : "none";
    }
    currentLocation.textContent = rule.title;
    parentsLocation.textContent = "Compêndio";
    rulesMain.scrollTop = 0;
}

function renderRules(rulesToRender: Record<string, RuleNode>, parent: HTMLElement, level = 0): void {
    for (const [ruleId, rule] of Object.entries(rulesToRender)) {
        const item = document.createElement("div");
        item.className = "rules-navigation-item";
        item.dataset.level = String(level);

        const button = document.createElement("button");
        button.id = `rule-button-${ruleId}`;
        button.textContent = rule.title;
        button.dataset.target = ruleId;

        if (rule.children && Object.keys(rule.children).length > 0) {
            button.innerHTML += `
            <svg viewBox="0 0 24 24" height="24px" width="24px" fill="currentcolor">
                <path d="M12.6,12L8,7.4L9.4,6l6,6l-6,6L8,16.6L12.6,12Z"/>
            </svg>
            `;
            button.setAttribute("aria-expanded", "false");
            button.addEventListener("click", () => {
                const isExpanded = button.getAttribute("aria-expanded") === "true";
                button.setAttribute("aria-expanded", String(!isExpanded));
                item.classList.toggle("expanded", !isExpanded);
                showRule(ruleId, button);
            });
        } else {
            button.addEventListener("click", () => {
                showRule(ruleId, button);
            });
        }

        item.appendChild(button);
        parent.appendChild(item);

        if (rule.children && Object.keys(rule.children).length > 0) {
            const children = document.createElement("div");
            children.className = "rules-navigation-children";
            renderRules(rule.children, children, level + 1);
            item.appendChild(children);
        }
    }
}

renderRules(rules, navigation);
const initialRule = navigation.querySelector<HTMLButtonElement>("[data-target='demonstracao-framework']");
if (initialRule) showRule("demonstracao-framework", initialRule);

function filterRules(parent: HTMLElement, query: string): boolean {
    let hasMatch = false;

    for (const item of parent.children) {
        const element = item as HTMLElement;
        const button = element.querySelector<HTMLElement>(":scope > button");
        const children = element.querySelector<HTMLElement>(":scope > .rules-navigation-children");
        const ownMatch = button?.textContent?.toLocaleLowerCase().includes(query) ?? false;
        const childMatch = children ? filterRules(children, query) : false;
        const matches = !query || ownMatch || childMatch;

        element.hidden = !matches;
        if (childMatch && query) {
            element.classList.add("expanded");
            button?.setAttribute("aria-expanded", "true");
        }
        hasMatch ||= matches;
    }

    return hasMatch;
}

search.addEventListener("input", () => {
    filterRules(navigation, search.value.trim().toLocaleLowerCase());
});

const clickElements = document.querySelectorAll<HTMLElement>("[click]");
clickElements.forEach((element) => {
    element.addEventListener("click", (event) => {
        event.preventDefault();
        const targetId = element.getAttribute("click");
        if (!targetId) return;
        const targetButton = document.getElementById(`rule-button-${targetId}`) as HTMLButtonElement | null;
        if (!targetButton) return;

        for (let item = targetButton.parentElement?.closest(".rules-navigation-children")?.parentElement; item; item = item.parentElement?.closest(".rules-navigation-children")?.parentElement) {
            item.classList.add("expanded");
            item.querySelector(":scope > button")?.setAttribute("aria-expanded", "true");
        }
        showRule(targetId, targetButton);
    });
});

type Character = {
    id: string;
    name: string;
    className: string;
    specialization: string;
    level: number;
    attackIds: string[];
};

type AttackOption = {
    label: string;
    cost: number | null;
    master?: boolean;
};

type Attack = {
    id: string;
    name: string;
    description: string;
    damage: string;
    damageDice: number;
    damageBonus: number;
    damageModifier: string;
    healing: boolean;
    armor: string;
    armorDice: number;
    armorBonus: number;
    armorModifier: string;
    range: string;
    area: string;
    targets: string;
    effect: string;
    duration: number;
    customEffect: string;
    customCost: number;
    masterCosts: Partial<Record<AttackField, number>>;
    totalCost: number;
};

type BuilderData = { characters: Character[]; attacks: Attack[] };
type AttackField = "damage" | "armor" | "range" | "area" | "targets" | "effect";

const characterPage = document.getElementById("personagem")!;
const classOptions = Object.values(rules.classes.children ?? {}).map(({ title }) => title);
/** Especializações de cada classe, lidas da página da classe no compêndio. */
const specializationOptions = new Map(Object.entries(rules.classes.children ?? {}).map(([id, { title }]) => [
    title,
    Array.from(document.querySelectorAll(`#${id} [data-especializacao]`)).map((heading) => heading.textContent?.trim() ?? "")
]));
const pointBudgets = new Map<number, number>();

document.querySelectorAll<HTMLElement>("#ataques tbody tr").forEach((row) => {
    const cells = row.querySelectorAll("td");
    const level = Number(cells[0]?.textContent?.trim());
    const points = Number(cells[1]?.textContent?.trim());
    if (Number.isInteger(level) && Number.isFinite(points)) pointBudgets.set(level, points);
});

function pointsForLevel(level: number): number {
    return pointBudgets.get(level) ?? 0;
}

const builderData: BuilderData = { characters: [], attacks: [] };
const characterForm = characterPage.querySelector<HTMLFormElement>("#character-form")!;
const attackForm = characterPage.querySelector<HTMLFormElement>("#attack-form")!;
const characterList = characterPage.querySelector<HTMLElement>("#character-list")!;
const attachedAttackList = characterPage.querySelector<HTMLElement>("#character-attacks")!;
const characterLibrary = characterPage.querySelector<HTMLElement>("#character-library")!;
const attackLibrary = characterPage.querySelector<HTMLElement>("#attack-library")!;
const characterClassSelect = characterForm.elements.namedItem("className") as HTMLSelectElement;
const specializationSelect = characterForm.elements.namedItem("specialization") as HTMLSelectElement;
const attackOptions = new Map<string, AttackOption[]>();
let currentCharacterId: string | undefined;
let editingAttackId: string | undefined;
let calculatedAttackCost = 0;

const classPlaceholder = document.createElement("option");
classPlaceholder.value = "";
classPlaceholder.textContent = "Selecione uma classe...";
characterClassSelect.appendChild(classPlaceholder);
for (const className of classOptions) {
    const option = document.createElement("option");
    option.value = className;
    option.textContent = className;
    characterClassSelect.appendChild(option);
}

function fillSpecializations(selected = ""): void {
    const names = specializationOptions.get(characterClassSelect.value) ?? [];
    specializationSelect.replaceChildren(
        new Option(characterClassSelect.value ? "Escolher depois" : "Selecione uma classe primeiro...", ""),
        ...names.map((name) => new Option(name, name))
    );
    specializationSelect.value = names.includes(selected) ? selected : "";
    specializationSelect.disabled = names.length === 0;
}

/** Troca a linha "+1 | +2m" da tabela de alcance pelas distâncias que ela representa (16m, 18m...). */
function expandRangeStep(options: AttackOption[]): AttackOption[] {
    const stepIndex = options.findIndex(({ label }) => /^\+\d+m$/.test(label));
    const step = options[stepIndex];
    const previous = options[stepIndex - 1];
    if (!step?.cost || previous?.cost == null) return options;
    const meters = parseFloat(step.label);
    const costLimit = options[stepIndex + 1]?.cost ?? previous.cost + 1;
    const expanded: AttackOption[] = [];
    for (let cost = previous.cost + step.cost, range = parseFloat(previous.label) + meters; cost < costLimit; cost += step.cost, range += meters) {
        expanded.push({ label: `${range}m`, cost });
    }
    return [...options.slice(0, stepIndex), ...expanded, ...options.slice(stepIndex + 1)];
}

for (const select of attackForm.querySelectorAll<HTMLSelectElement>("select[data-table]")) {
    let options: AttackOption[] = Array.from(document.querySelectorAll<HTMLElement>(`#${select.dataset.table} tbody tr`)).map((row) => {
        const cells = row.querySelectorAll("td");
        const costText = cells[0]?.textContent?.trim() ?? "0";
        return {
            label: cells[1]?.textContent?.trim() ?? "",
            cost: /^\+?\d+$/.test(costText) ? Number(costText) : null
        };
    }).filter(({ label }) => label.length > 0);
    if (select.name === "range") options = expandRangeStep(options);
    options.push({ label: "Custo do mestre", cost: null, master: true });
    attackOptions.set(select.name, options);
    const placeholder = document.createElement("option");
    placeholder.value = "";
    placeholder.textContent = "Nenhum";
    placeholder.selected = true;
    select.appendChild(placeholder);
    options.forEach((entry, index) => {
        const option = document.createElement("option");
        option.value = entry.master ? "master" : String(index);
        option.textContent = entry.label;
        select.appendChild(option);
    });
}

for (const select of attackForm.querySelectorAll<HTMLSelectElement>("select.builder-modifier")) {
    const placeholder = document.createElement("option");
    placeholder.value = "";
    placeholder.textContent = "Nenhum";
    select.appendChild(placeholder);
    for (const attribute of ["FOR", "DES", "CON", "INT", "SAB", "CAR"]) {
        const option = document.createElement("option");
        option.value = attribute;
        option.textContent = `+${attribute}`;
        select.appendChild(option);
    }
}

function selectedAttackOption(field: AttackField): AttackOption {
    const select = attackForm.elements.namedItem(field) as HTMLSelectElement;
    if (!select.value) return { label: "", cost: null };
    if (select.value === "master") return { label: "Custo do mestre", cost: null, master: true };
    const index = Number(select.value);
    return attackOptions.get(field)?.[index] ?? { label: "", cost: null };
}

function diceCount(fieldName: "damageDice" | "armorDice", minimum = 1, maximum = 99): number {
    const input = attackForm.elements.namedItem(fieldName) as HTMLInputElement;
    const count = Math.min(maximum, Math.max(minimum, Math.floor(Number(input.value) || 0)));
    input.value = String(count);
    return count;
}

function isDiceOption(option: AttackOption): boolean {
    return /^1d\d+$/i.test(option.label);
}

function optionCost(option: AttackOption, count: number, masterPrice = 0): number | null {
    if (!option.label) return null;
    if (option.cost === null) return Math.max(0, masterPrice);
    if (!isDiceOption(option)) return option.cost;
    return option.cost * count + Math.floor(count / 2);
}

function selectedMasterCost(field: AttackField): number {
    const input = attackForm.querySelector<HTMLInputElement>(`[data-master-cost="${field}"]`)!;
    return Math.max(0, Number(input.value) || 0);
}

function modifierCost(field: "damage" | "armor"): number {
    const modifier = (attackForm.elements.namedItem(`${field}Modifier`) as HTMLSelectElement).value;
    if (!modifier) return 0;
    return attackOptions.get(field)?.find((option) => option.label.includes("Bônus de algum atributo"))?.cost ?? 0;
}

function formatDiceOption(option: string, count: number): string {
    const sides = option.match(/^1d(\d+)$/i)?.[1];
    return sides ? `${count}d${sides}` : option;
}

function formatAttackDamage(attack: Attack): string {
    const base = attack.damage ? formatAttackAttribute(attack, "damage", formatDiceOption(attack.damage, attack.damageDice)) : "";
    const bonus = attack.damage && attack.damageBonus > 0 ? `+${attack.damageBonus}` : "";
    const modifier = attack.damageModifier ? `+${attack.damageModifier}` : "";
    return [base, bonus, modifier].filter(Boolean).join(" ") || "Nenhum";
}

function formatAttackArmor(attack: Attack): string {
    const base = attack.armor ? formatAttackAttribute(attack, "armor", formatDiceOption(attack.armor, attack.armorDice)) : "";
    const bonus = attack.armor && attack.armorBonus > 0 ? `+${attack.armorBonus}` : "";
    const modifier = attack.armorModifier ? `+${attack.armorModifier}` : "";
    return [base, bonus, modifier].filter(Boolean).join(" ") || "Nenhum";
}

function formatAttackAttribute(attack: Attack, field: AttackField, displayValue: string): string {
    const label = attack[field];
    if (!label) return "Nenhum";
    const option = attackOptions.get(field)?.find((entry) => entry.label === label);
    if (!option || option.cost !== null) return displayValue;
    const cost = attack.masterCosts[field] ?? (field === "effect" ? attack.customCost : 0);
    return `${displayValue} (${cost} pts${field === "effect" ? " por rodada" : ""})`;
}

function optionIndex(field: AttackField, label: string): string {
    if (label === "Custo do mestre") return "master";
    const index = attackOptions.get(field)?.findIndex((option) => option.label === label) ?? -1;
    return index < 0 ? "" : String(index);
}

function attackCost(attack: Attack): number {
    return Number.isFinite(attack.totalCost) ? attack.totalCost : 0;
}

function hasAttackOverBudget(character: Pick<Character, "attackIds">, budget: number): boolean {
    return character.attackIds.some((id) => {
        const attack = builderData.attacks.find((entry) => entry.id === id);
        return attack !== undefined && attackCost(attack) > budget;
    });
}

function setMessage(elementId: string, message: string): void {
    const element = characterPage.querySelector<HTMLElement>(`#${elementId}`)!;
    element.textContent = message;
    element.hidden = message.length === 0;
}

function saveBuilderData(): void {
    if (!isAutoSaveEnabled()) return;
    G.saveToLocalStorage("thifreRPG", transformToJson);
    void G.saveToSupabase("thifreRPG", transformToJson);
}

function makeButton(text: string, className: string, label: string, action: () => void): HTMLButtonElement {
    const button = document.createElement("button");
    button.type = "button";
    button.className = className;
    button.textContent = text;
    button.setAttribute("aria-label", label);
    button.addEventListener("click", action);
    return button;
}

function renderCharacterList(): void {
    characterList.replaceChildren();
    if (builderData.characters.length === 0) {
        const empty = document.createElement("p");
        empty.className = "builder-empty-state";
        empty.textContent = "Seus personagens aparecerão aqui.";
        characterList.appendChild(empty);
        return;
    }
    builderData.characters.forEach((character) => {
        const row = document.createElement("article");
        row.className = "builder-character-row";
        row.classList.toggle("is-selected", character.id === currentCharacterId);
        const select = makeButton("", "builder-character-select", `Editar ${character.name}`, () => selectCharacter(character));
        const name = document.createElement("strong");
        name.textContent = character.name;
        const details = document.createElement("span");
        const budget = pointsForLevel(character.level);
        const specialization = character.specialization ? ` (${character.specialization})` : "";
        details.textContent = `${character.className}${specialization} · Nível ${character.level} · ${budget} pontos por ataque`;
        select.append(name, details);
        const remove = makeButton("Excluir", "builder-icon-button builder-delete-character", `Excluir ${character.name}`, () => {
            builderData.characters = builderData.characters.filter((entry) => entry.id !== character.id);
            if (currentCharacterId === character.id) startNewCharacter();
            saveBuilderData();
            renderAll();
        });
        row.append(select, remove);
        characterList.appendChild(row);
    });
}

function renderAttachedAttacks(): void {
    attachedAttackList.replaceChildren();
    const character = builderData.characters.find((entry) => entry.id === currentCharacterId);
    if (!character) {
        const empty = document.createElement("p");
        empty.className = "builder-empty-state";
        empty.textContent = "Salve um personagem para adicionar ataques.";
        attachedAttackList.appendChild(empty);
        return;
    }
    const attacks = builderData.attacks.filter((attack) => character.attackIds.includes(attack.id));
    if (attacks.length === 0) {
        const empty = document.createElement("p");
        empty.className = "builder-empty-state";
        empty.textContent = "Nenhum ataque adicionado à ficha.";
        attachedAttackList.appendChild(empty);
        return;
    }
    attacks.forEach((attack) => {
        const row = document.createElement("article");
        row.className = "builder-attached-attack";
        const copy = document.createElement("div");
        const name = document.createElement("strong");
        name.textContent = attack.name;
        const detail = document.createElement("span");
        const damage = formatAttackDamage(attack) || "Nenhum";
        const armor = formatAttackArmor(attack) || "Nenhum";
        const damageLabel = attack.healing ? `Cura: ${damage} (uma vez por descanso)` : `Dano: ${damage}`;
        detail.textContent = `${damageLabel} · CA ${armor} · Alcance ${attack.range || "Nenhum"}`;
        copy.append(name, detail);
        const remove = makeButton("Remover", "builder-icon-button builder-remove-attack", `Remover ${attack.name} da ficha`, () => {
            character.attackIds = character.attackIds.filter((id) => id !== attack.id);
            saveBuilderData();
            renderAll();
        });
        row.append(copy, remove);
        attachedAttackList.appendChild(row);
    });
}

function renderCharacterLibrary(): void {
    characterLibrary.replaceChildren();
    const query = (characterPage.querySelector<HTMLInputElement>("#character-library-search")!.value).trim().toLocaleLowerCase();
    const character = builderData.characters.find((entry) => entry.id === currentCharacterId);
    const matches = builderData.attacks.filter((attack) => `${attack.name} ${attack.description}`.toLocaleLowerCase().includes(query));
    if (matches.length === 0) {
        const empty = document.createElement("p");
        empty.className = "builder-empty-state";
        empty.textContent = builderData.attacks.length ? "Nenhum ataque corresponde à busca." : "A biblioteca ainda está vazia.";
        characterLibrary.appendChild(empty);
        return;
    }
    matches.forEach((attack) => {
        const row = document.createElement("article");
        row.className = "builder-library-item";
        const copy = document.createElement("div");
        const name = document.createElement("strong");
        name.textContent = attack.name;
        const description = document.createElement("p");
        description.textContent = attack.description;
        const cost = document.createElement("span");
        cost.className = "builder-cost-tag";
        cost.textContent = `Custo: ${attackCost(attack)}`;
        copy.append(name, description);
        const add = makeButton("Adicionar", "builder-outline-button builder-add-attack", `Adicionar ${attack.name} ao personagem`, () => {
            const selected = builderData.characters.find((entry) => entry.id === currentCharacterId);
            if (!selected || selected.attackIds.includes(attack.id)) return;
            const budget = pointsForLevel(selected.level);
            if (attackCost(attack) > budget) {
                setMessage("character-form-message", `Esse ataque ultrapassa o limite de ${budget} pontos por ataque deste personagem.`);
                return;
            }
            selected.attackIds.push(attack.id);
            setMessage("character-form-message", "");
            saveBuilderData();
            renderAll();
        });
        const isAdded = Boolean(character?.attackIds.includes(attack.id));
        const budget = character ? pointsForLevel(character.level) : 0;
        add.disabled = !character || isAdded || attackCost(attack) > budget;
        if (isAdded) add.textContent = "Adicionado";
        row.append(copy, cost, add);
        characterLibrary.appendChild(row);
    });
}

function renderAttackDetails(attack: Attack): HTMLElement {
    const details = document.createElement("details");
    details.className = "builder-attack-card";
    const summary = document.createElement("summary");
    const name = document.createElement("strong");
    name.textContent = attack.name;
    const cost = document.createElement("span");
    cost.textContent = `Custo: ${attackCost(attack)}`;
    summary.append(name, cost);
    const content = document.createElement("div");
    content.className = "builder-attack-details";
    const description = document.createElement("p");
    description.textContent = attack.description;
    const stats = document.createElement("p");
    stats.textContent = [
        `${attack.healing ? "Cura" : "Dano"}: ${formatAttackDamage(attack) || "Nenhum"}${attack.healing ? " (uma vez por descanso)" : ""}`,
        `CA: ${formatAttackArmor(attack) || "Nenhum"}`,
        `Alcance: ${formatAttackAttribute(attack, "range", attack.range)}`,
        `Área: ${formatAttackAttribute(attack, "area", attack.area)}`,
        `Alvos: ${formatAttackAttribute(attack, "targets", attack.targets)}`,
        attack.effect && attack.effect.toLocaleLowerCase() !== "nenhum" ? `Efeito: ${formatAttackAttribute(attack, "effect", attack.effect)} (${attack.duration} rodada${attack.duration === 1 ? "" : "s"})` : "Efeito: Nenhum",
        attack.customEffect
    ].filter(Boolean).join(" · ");
    const actions = document.createElement("div");
    actions.className = "builder-card-actions";
    const edit = makeButton("Editar", "builder-outline-button", `Editar ${attack.name}`, () => startAttackEdit(attack));
    const remove = makeButton("Excluir", "builder-danger-button", `Excluir ${attack.name}`, () => {
        builderData.attacks = builderData.attacks.filter((entry) => entry.id !== attack.id);
        builderData.characters.forEach((character) => {
            character.attackIds = character.attackIds.filter((id) => id !== attack.id);
        });
        if (editingAttackId === attack.id) startNewAttack();
        saveBuilderData();
        renderAll();
    });
    actions.append(edit, remove);
    content.append(description, stats, actions);
    details.append(summary, content);
    return details;
}

function renderAttackLibrary(): void {
    attackLibrary.replaceChildren();
    const query = characterPage.querySelector<HTMLInputElement>("#attack-library-search")!.value.trim().toLocaleLowerCase();
    const matches = builderData.attacks.filter((attack) => `${attack.name} ${attack.description}`.toLocaleLowerCase().includes(query));
    if (matches.length === 0) {
        const empty = document.createElement("p");
        empty.className = "builder-empty-state";
        empty.textContent = builderData.attacks.length ? "Nenhum ataque corresponde à busca." : "Crie um ataque para iniciar sua biblioteca.";
        attackLibrary.appendChild(empty);
        return;
    }
    matches.forEach((attack) => attackLibrary.appendChild(renderAttackDetails(attack)));
}

function updateCharacterBudget(): void {
    const levelField = characterForm.elements.namedItem("level") as HTMLInputElement;
    const level = Math.min(20, Math.max(1, Number(levelField.value) || 1));
    const budget = pointsForLevel(level);
    const character = builderData.characters.find((entry) => entry.id === currentCharacterId);
    const hasOverBudgetAttack = character ? hasAttackOverBudget(character, budget) : false;
    characterPage.querySelector("#character-budget-values")!.textContent = `${budget} pontos`;
    characterPage.querySelector("#character-budget-message")!.textContent = hasOverBudgetAttack
        ? `Um ou mais ataques ultrapassam o limite de ${budget} pontos por ataque.`
        : `Cada ataque pode custar até ${budget} pontos.`;
    characterPage.querySelector("#character-budget-message")!.classList.toggle("is-over-budget", hasOverBudgetAttack);
    characterPage.querySelector("#specialization-note")!.textContent = level < 4
        ? "As habilidades da especialização começam no nível 4."
        : "";
    characterPage.querySelector("#character-editor-title")!.textContent = character ? "Editar Personagem" : "Novo Personagem";
    characterPage.querySelector("#save-character-button")!.textContent = character ? "Salvar alterações" : "Salvar personagem";
}

function renderAll(): void {
    renderCharacterList();
    renderAttachedAttacks();
    renderCharacterLibrary();
    renderAttackLibrary();
    updateCharacterBudget();
}

function selectCharacter(character: Character): void {
    currentCharacterId = character.id;
    (characterForm.elements.namedItem("name") as HTMLInputElement).value = character.name;
    characterClassSelect.value = character.className;
    fillSpecializations(character.specialization);
    (characterForm.elements.namedItem("level") as HTMLInputElement).value = String(character.level);
    setMessage("character-form-message", "");
    renderAll();
}

function startNewCharacter(): void {
    currentCharacterId = undefined;
    characterForm.reset();
    characterClassSelect.value = "";
    fillSpecializations();
    setMessage("character-form-message", "");
    renderAll();
}

function showBuilderTab(tab: "characters" | "attacks"): void {
    const charactersTab = characterPage.querySelector<HTMLButtonElement>("#builder-tab-characters")!;
    const attacksTab = characterPage.querySelector<HTMLButtonElement>("#builder-tab-attacks")!;
    const charactersPanel = characterPage.querySelector<HTMLElement>("#builder-panel-characters")!;
    const attacksPanel = characterPage.querySelector<HTMLElement>("#builder-panel-attacks")!;
    const showCharacters = tab === "characters";
    charactersTab.classList.toggle("is-active", showCharacters);
    charactersTab.setAttribute("aria-selected", String(showCharacters));
    attacksTab.classList.toggle("is-active", !showCharacters);
    attacksTab.setAttribute("aria-selected", String(!showCharacters));
    charactersPanel.hidden = !showCharacters;
    attacksPanel.hidden = showCharacters;
}

function updateAttackCost(): void {
    const fields: AttackField[] = ["damage", "armor", "range", "area", "targets", "effect"];
    const selected = Object.fromEntries(fields.map((field) => [field, selectedAttackOption(field)])) as Record<AttackField, AttackOption>;
    const damageDice = diceCount("damageDice");
    const damageBonusInput = attackForm.elements.namedItem("damageBonus") as HTMLInputElement;
    const damageBonus = Math.max(0, Math.min(999, Math.floor(Number(damageBonusInput.value) || 0)));
    damageBonusInput.value = String(damageBonus);
    const armorDice = diceCount("armorDice");
    const armorBonusInput = attackForm.elements.namedItem("armorBonus") as HTMLInputElement;
    const armorBonus = Math.max(0, Math.min(999, Math.floor(Number(armorBonusInput.value) || 0)));
    armorBonusInput.value = String(armorBonus);
    const damageDiceInput = attackForm.elements.namedItem("damageDice") as HTMLInputElement;
    const armorDiceInput = attackForm.elements.namedItem("armorDice") as HTMLInputElement;
    const effect = selected.effect;
    const healing = (attackForm.elements.namedItem("healing") as HTMLInputElement).checked;
    const customEffect = attackForm.elements.namedItem("customEffect") as HTMLTextAreaElement;
    const customEffectLabel = attackForm.querySelector<HTMLElement>(".builder-custom-effect")!;
    const hasEffect = Boolean(effect.label && effect.label.toLocaleLowerCase() !== "nenhum");
    const needsCustomDescription = hasEffect && effect.cost === null;
    customEffectLabel.hidden = !needsCustomDescription;
    customEffect.required = needsCustomDescription;
    fields.forEach((field) => {
        const masterCostInput = attackForm.querySelector<HTMLInputElement>(`[data-master-cost="${field}"]`)!;
        const needsMasterCost = Boolean(selected[field].label && selected[field].cost === null);
        masterCostInput.hidden = !needsMasterCost;
        masterCostInput.required = needsMasterCost;
    });
    damageDiceInput.hidden = !isDiceOption(selected.damage);
    damageBonusInput.hidden = !selected.damage.label;
    armorDiceInput.hidden = !isDiceOption(selected.armor);
    armorBonusInput.hidden = !selected.armor.label;
    attackForm.querySelectorAll<HTMLElement>("[data-dice-label]").forEach((label) => {
        const fieldName = label.dataset.diceLabel as "damageDice" | "damageBonus" | "armorDice" | "armorBonus";
        label.hidden = (attackForm.elements.namedItem(fieldName) as HTMLInputElement).hidden;
    });
    attackForm.querySelector<HTMLElement>(".builder-healing-note")!.hidden = !healing;

    const durationField = attackForm.elements.namedItem("duration") as HTMLInputElement;
    const durationLabel = attackForm.querySelector<HTMLElement>(".builder-duration-field")!;
    durationLabel.hidden = !hasEffect;
    durationField.required = hasEffect;
    const durationLimit = /^(Invulnerável|Imortalidade)$/i.test(effect.label) ? 1 : 999;
    durationField.max = String(durationLimit);
    if (Number(durationField.value) > durationLimit) durationField.value = String(durationLimit);
    const duration = Math.max(1, Number(durationField.value) || 1);
    const damageModifier = (attackForm.elements.namedItem("damageModifier") as HTMLSelectElement).value;
    const armorModifier = (attackForm.elements.namedItem("armorModifier") as HTMLSelectElement).value;
    const damageBaseCost = optionCost(selected.damage, damageDice, selectedMasterCost("damage"));
    const armorBaseCost = optionCost(selected.armor, armorDice, selectedMasterCost("armor"));
    const costs: Record<AttackField, number | null> = {
        damage: !selected.damage.label && !damageModifier ? null : ((damageBaseCost ?? 0) + (selected.damage.label ? damageBonus * 2 : 0) + modifierCost("damage")) * (healing ? 2 : 1),
        armor: !selected.armor.label && !armorModifier ? null : (armorBaseCost ?? 0) + (selected.armor.label ? armorBonus * 2 : 0) + modifierCost("armor"),
        range: optionCost(selected.range, 1, selectedMasterCost("range")),
        area: optionCost(selected.area, 1, selectedMasterCost("area")),
        targets: optionCost(selected.targets, 1, selectedMasterCost("targets")),
        effect: !hasEffect ? null : (optionCost(effect, 1, selectedMasterCost("effect")) ?? 0) * duration
    };
    for (const field of fields) {
        const output = attackForm.querySelector<HTMLElement>(`[data-cost-output="${field}"]`)!;
        const cost = costs[field];
        const hasModifier = field === "damage" ? Boolean(damageModifier) : field === "armor" ? Boolean(armorModifier) : false;
        output.textContent = !selected[field].label && !hasModifier ? "Custo: —" : cost === null ? "Custo: a combinar" : `Custo: ${cost} pts`;
    }
    calculatedAttackCost = Object.values(costs).reduce<number>((total, cost) => total + (cost ?? 0), 0);
    characterPage.querySelector("#attack-total-cost")!.textContent = String(calculatedAttackCost);
}

function startNewAttack(): void {
    editingAttackId = undefined;
    attackForm.reset();
    attackForm.querySelectorAll<HTMLSelectElement>("select[data-table]").forEach((select) => { select.value = ""; });
    characterPage.querySelector("#attack-editor-title")!.textContent = "Novo Ataque";
    characterPage.querySelector("#save-attack-button")!.textContent = "Salvar ataque na biblioteca";
    setMessage("attack-form-message", "");
    updateAttackCost();
}

function startAttackEdit(attack: Attack): void {
    showBuilderTab("attacks");
    editingAttackId = attack.id;
    (attackForm.elements.namedItem("name") as HTMLInputElement).value = attack.name;
    (attackForm.elements.namedItem("description") as HTMLTextAreaElement).value = attack.description;
    (attackForm.elements.namedItem("damage") as HTMLSelectElement).value = optionIndex("damage", attack.damage);
    (attackForm.elements.namedItem("damageDice") as HTMLInputElement).value = String(attack.damageDice);
    (attackForm.elements.namedItem("damageBonus") as HTMLInputElement).value = String(attack.damageBonus);
    (attackForm.elements.namedItem("damageModifier") as HTMLSelectElement).value = attack.damageModifier;
    (attackForm.elements.namedItem("armor") as HTMLSelectElement).value = optionIndex("armor", attack.armor);
    (attackForm.elements.namedItem("armorDice") as HTMLInputElement).value = String(attack.armorDice);
    (attackForm.elements.namedItem("armorBonus") as HTMLInputElement).value = String(attack.armorBonus);
    (attackForm.elements.namedItem("armorModifier") as HTMLSelectElement).value = attack.armorModifier;
    (attackForm.elements.namedItem("range") as HTMLSelectElement).value = optionIndex("range", attack.range);
    (attackForm.elements.namedItem("area") as HTMLSelectElement).value = optionIndex("area", attack.area);
    (attackForm.elements.namedItem("targets") as HTMLSelectElement).value = optionIndex("targets", attack.targets);
    (attackForm.elements.namedItem("effect") as HTMLSelectElement).value = optionIndex("effect", attack.effect);
    (attackForm.elements.namedItem("healing") as HTMLInputElement).checked = attack.healing;
    (attackForm.elements.namedItem("duration") as HTMLInputElement).value = String(attack.duration);
    (attackForm.elements.namedItem("customEffect") as HTMLTextAreaElement).value = attack.customEffect;
    for (const field of ["damage", "armor", "range", "area", "targets", "effect"] as AttackField[]) {
        const costInput = attackForm.querySelector<HTMLInputElement>(`[data-master-cost="${field}"]`)!;
        costInput.value = String(attack.masterCosts[field] ?? (field === "effect" ? attack.customCost : 0));
    }
    characterPage.querySelector("#attack-editor-title")!.textContent = "Editar Ataque";
    characterPage.querySelector("#save-attack-button")!.textContent = "Salvar alterações";
    setMessage("attack-form-message", "");
    updateAttackCost();
    attackForm.scrollIntoView({ behavior: "smooth", block: "start" });
}

characterPage.querySelector("#builder-tab-characters")!.addEventListener("click", () => showBuilderTab("characters"));
characterPage.querySelector("#builder-tab-attacks")!.addEventListener("click", () => showBuilderTab("attacks"));
characterPage.querySelector("#new-character-button")!.addEventListener("click", startNewCharacter);
characterPage.querySelector("#create-attack-from-character")!.addEventListener("click", () => {
    showBuilderTab("attacks");
    startNewAttack();
    (attackForm.elements.namedItem("name") as HTMLInputElement).focus();
});
characterPage.querySelectorAll<HTMLButtonElement>("[data-new-attack]").forEach((button) => {
    button.addEventListener("click", () => {
        showBuilderTab("attacks");
        startNewAttack();
        (attackForm.elements.namedItem("name") as HTMLInputElement).focus();
    });
});
characterPage.querySelector<HTMLInputElement>("#character-library-search")!.addEventListener("input", renderCharacterLibrary);
characterPage.querySelector<HTMLInputElement>("#attack-library-search")!.addEventListener("input", renderAttackLibrary);

characterForm.addEventListener("input", (event) => {
    if ((event.target as HTMLElement).getAttribute("name") === "level") updateCharacterBudget();
});
characterClassSelect.addEventListener("change", () => fillSpecializations());
characterForm.addEventListener("submit", (event) => {
    event.preventDefault();
    const formData = new FormData(characterForm);
    const level = Number(formData.get("level"));
    const name = String(formData.get("name")).trim();
    const className = String(formData.get("className"));
    const specialization = String(formData.get("specialization") ?? "");
    const existing = builderData.characters.find((character) => character.id === currentCharacterId);
    const attackIds = existing?.attackIds ?? [];
    const budget = pointsForLevel(level);
    if (hasAttackOverBudget({ attackIds }, budget)) {
        setMessage("character-form-message", `Um ou mais ataques excedem o limite de ${budget} pontos por ataque para o nível ${level}. Reduza o custo desses ataques ou aumente o nível.`);
        return;
    }
    if (existing) {
        existing.name = name;
        existing.className = className;
        existing.specialization = specialization;
        existing.level = level;
    } else {
        const character: Character = { id: crypto.randomUUID(), name, className, specialization, level, attackIds: [] };
        builderData.characters.push(character);
        currentCharacterId = character.id;
    }
    setMessage("character-form-message", "");
    saveBuilderData();
    renderAll();
});

attackForm.addEventListener("input", updateAttackCost);
attackForm.addEventListener("change", updateAttackCost);
attackForm.addEventListener("submit", (event) => {
    event.preventDefault();
    updateAttackCost();
    const formData = new FormData(attackForm);
    const previousAttack = builderData.attacks.find((attack) => attack.id === editingAttackId);
    const masterCosts: Partial<Record<AttackField, number>> = {};
    for (const field of ["damage", "armor", "range", "area", "targets", "effect"] as AttackField[]) {
        if (selectedAttackOption(field).label && selectedAttackOption(field).cost === null) {
            masterCosts[field] = selectedMasterCost(field);
        }
    }
    const nextAttack: Attack = {
        id: editingAttackId ?? crypto.randomUUID(),
        name: String(formData.get("name")).trim(),
        description: String(formData.get("description")).trim(),
        damage: selectedAttackOption("damage").label,
        damageDice: diceCount("damageDice"),
        damageBonus: selectedAttackOption("damage").label ? Math.max(0, Math.min(999, Math.floor(Number(formData.get("damageBonus")) || 0))) : 0,
        damageModifier: String(formData.get("damageModifier") ?? ""),
        healing: formData.has("healing"),
        armor: selectedAttackOption("armor").label,
        armorDice: diceCount("armorDice"),
        armorBonus: selectedAttackOption("armor").label ? Math.max(0, Math.min(999, Math.floor(Number(formData.get("armorBonus")) || 0))) : 0,
        armorModifier: String(formData.get("armorModifier") ?? ""),
        range: selectedAttackOption("range").label,
        area: selectedAttackOption("area").label,
        targets: selectedAttackOption("targets").label,
        effect: selectedAttackOption("effect").label,
        duration: Math.max(1, Number(formData.get("duration")) || 1),
        customEffect: String(formData.get("customEffect") ?? "").trim(),
        customCost: masterCosts.effect ?? 0,
        masterCosts,
        totalCost: calculatedAttackCost
    };
    const overBudget = previousAttack && builderData.characters.some((character) =>
        character.attackIds.includes(previousAttack.id) && attackCost(nextAttack) > pointsForLevel(character.level)
    );
    if (overBudget) {
        setMessage("attack-form-message", "Este ataque ultrapassaria o limite por ataque de um personagem que já o utiliza. Reduza o custo ou aumente o nível desses personagens.");
        return;
    }
    if (previousAttack) {
        Object.assign(previousAttack, nextAttack);
    } else {
        builderData.attacks.push(nextAttack);
    }
    saveBuilderData();
    startNewAttack();
    renderAll();
});

fillSpecializations();
renderAll();
updateAttackCost();

// #region Save

const { isAutoSaveEnabled, showNotification } =
    G.setupSaveLoadUI({
        defaultOption: "salvar-local",
        isUserLoggedIn: () => Auth.isUserLoggedIn(),
        options: {
            "salvar-local": {
                save: () => G.saveToLocalStorage("thifreRPG", transformToJson),
                load: () => G.loadFromLocalStorage("thifreRPG", transformFromJson)
            },
            "salvar-json": {
                save: () => G.saveToJson("thifreRPG.json", "application/json", transformToJson),
                load: () => G.loadFromJson("thifreRPG.json", transformFromJson)
            },
            "salvar-online": {
                save: () => G.saveToSupabase("thifreRPG", transformToJson),
                load: () => G.loadFromSupabase("thifreRPG", transformFromJson),
                requiresLogin: true
            },
        },
    });

/** Serializa o estado atual do banco para JSON. */
function transformToJson(): string {
    return JSON.stringify(builderData)
}

/** Restaura o estado do banco diretamente em builderData. */
function transformFromJson(json: string | null): void {
    try {
        if (!json || json.trim() === "null") {
            builderData.characters = [];
            builderData.attacks = [];
            startNewAttack();
            renderAll();
            return;
        }
        const parsed = JSON.parse(json) as { characters?: Partial<Character>[]; attacks?: (Partial<Attack> & { damageExtraDice?: number })[] };
        const characters = Array.isArray(parsed.characters) ? parsed.characters : [];
        const attacks = Array.isArray(parsed.attacks) ? parsed.attacks : [];

        const nextCharacters = characters.map((character) => ({
            id: character.id ?? crypto.randomUUID(),
            name: character.name ?? "",
            className: character.className ?? "",
            specialization: character.specialization ?? "",
            level: Number(character.level) || 1,
            attackIds: Array.isArray(character.attackIds) ? character.attackIds.filter((id): id is string => typeof id === "string") : []
        }));
        const nextAttacks = attacks.map((attack) => ({
            id: attack.id ?? crypto.randomUUID(),
            name: attack.name ?? "",
            description: attack.description ?? "",
            damage: attack.damage ?? "",
            damageDice: Math.min(99, Math.max(1, Number(attack.damageDice) || 1) + Math.max(0, Number(attack.damageExtraDice) || 0)),
            damageBonus: Math.max(0, Number(attack.damageBonus) || 0),
            damageModifier: attack.damageModifier ?? "",
            healing: Boolean(attack.healing),
            armor: attack.armor ?? "",
            armorDice: Math.max(1, Number(attack.armorDice) || 1),
            armorBonus: Math.max(0, Number(attack.armorBonus) || 0),
            armorModifier: attack.armorModifier ?? "",
            range: attack.range ?? "",
            area: attack.area ?? "",
            targets: attack.targets ?? "",
            effect: attack.effect ?? "",
            duration: Number(attack.duration) || 1,
            customEffect: attack.customEffect ?? "",
            customCost: Number(attack.customCost) || 0,
            masterCosts: attack.masterCosts ?? { effect: Number(attack.customCost) || 0 },
            totalCost: Number(attack.totalCost) || 0
        }));
        builderData.characters = nextCharacters;
        builderData.attacks = nextAttacks;
        currentCharacterId = undefined;
        editingAttackId = undefined;
        characterForm.reset();
        characterClassSelect.value = "";
        fillSpecializations();
        startNewAttack();
        renderAll();
    } catch {
        return;
    }
}

G.setupLoadUser("thifreRPG", "thifreRPG", transformFromJson);

// #endregion
