// @ts-ignore
import dagre from "https://cdn.jsdelivr.net/npm/@dagrejs/dagre/+esm";
import * as Auth from "../../supabase/auth.js";
import { supabase } from "../../supabase/client.js"
import * as G from "../../global/scripts/global.js";

G.setupTabNavigation({
    menus: ["dashboard", "terminal", "logical", "save", "help"],
    initial: "dashboard",
    onEnter: {
        logical: () => {
            refreshLogical();
        }
    }
});

// #region Others
let timeout: number;

/**
 * Verifica se um nome segue o padrão permitido para identificadores SQL.
 * @param name - Nome a ser validado.
 * @returns `true` quando o nome é válido.
 */
function isValidSQLName(name: string): boolean {
    if (name.length === 0) return false;
    if (keyWords.includes(name.toLowerCase())) return false;
    return /^[a-zA-Z_][a-zA-Z0-9_]*$/.test(name);
}

/**
 * Exibe uma notificação temporária no painel de mensagens.
 * @param html - Conteúdo HTML da notificação.
 */
function openNotifications(html: string) {
    clearTimeout(timeout);
    const notificacoes = document.getElementById("notificacoes")!;
    notificacoes.style.display = "flex";
    notificacoes.innerHTML = html;

    timeout = window.setTimeout(() => {
        notificacoes.style.display = "none";
    }, 3000);
}

/**
 * Abre ou fecha um menu central e oculta o contêiner quando todos estiverem fechados.
 * @param estado - `false` para abrir e `true` para fechar.
 * @param id - Id do painel que deve ser manipulado.
 */
function abrirFechar(estado: boolean, id: string) {
    const elemento = document.getElementById(id)!;
    if (estado === false) {
        document.getElementById("menus-centrais")!.style.display = "flex";
        elemento.style.display = "flex";
    } else if (estado === true) {
        elemento.style.display = "none";
        const menusCentrais = document.getElementById("menus-centrais")!;
        const allHidden = Array.from(menusCentrais.children).every((child) => {
            const menu = child as HTMLElement;
            if (menu.id === "notificacoes") return true;
            return menu.style.display === "none";
        });
        if (allHidden) {
            menusCentrais.style.display = "none";
        }
    }
}

/**
 * Cria ou seleciona a database de exemplo com tabelas e registros pré-carregados.
 */
async function createExempleDatabase() {
    const response = await fetch("/src/jsons/exemple_database.json");
    const json = await response.text();
    console.log(json);

    if (json == null) {
        console.error("Erro ao carregar o arquivo de exemplo.");
        return;
    }

    try {
        const data = JSON.parse(json);

        for (const [name, db] of Object.entries(data)) {
            const d = DB.Database.fromJSON(db);
            if (!d) return;
            databases[name] = d
        }

        refreshUI();
        showNotification("Dados carregados com sucesso!");
    }
    catch (err) {
        console.error("Erro ao carregar databases:", err);
    }
}

/**
 * Verifica se dois tipos de dados pertencem à mesma classe.
 * @param type1 - Primeiro tipo a comparar.
 * @param type2 - Segundo tipo a comparar.
 * @returns `true` quando os tipos têm o mesmo construtor.
 */
function compareTypes(type1: DataTypes.DataType, type2: DataTypes.DataType): boolean {
    return type1.constructor === type2.constructor;
}

/**
 * Verifica se um valor está definido e não é nulo.
 * @param value - Valor a verificar.
 * @returns `true` quando o valor pode ser usado.
 */
function valueExists(value: any) {
    return value !== null && value !== undefined;
}

function comparableValue(column: DB.Column, value: any): any {
    if (value === null || value === undefined) return null;
    if (compareTypes(column.type, types.DATE)) return SQLDate.toString(column.type.parse(value) as SQLDate);
    if (compareTypes(column.type, types.TIME)) return SQLTime.toString(column.type.parse(value) as SQLTime);
    return value;
}

// #endregion

// #region Custom dropdowns

/**
 * Alterna a abertura de um dropdown customizado.
 * @param dropdownButton - Botão que controla o dropdown.
 */
function openCustomDropdown(dropdownButton: HTMLElement) {
    const dropdown = dropdownButton.parentElement! as HTMLElement;
    if (dropdown.querySelector("ul")!.children.length === 0) return;

    document.querySelectorAll(".custom-dropdown.custom-dropdown-open").forEach((openDropdown) => {
        if (openDropdown !== dropdown) {
            openDropdown.classList.remove("custom-dropdown-open");
        }
    });

    dropdown.classList.toggle("custom-dropdown-open");
}

/**
 * Seleciona uma opção de dropdown e atualiza o estado associado.
 * @param option - Opção clicada.
 */
function choseOption(option: HTMLElement) {
    const dropdown = option.closest(".custom-dropdown")! as HTMLElement;
    const trigger = dropdown.querySelector(".custom-dropdown-trigger") as HTMLElement | null;

    if (trigger) {
        trigger.textContent = option.textContent;
    }

    dropdown.classList.remove("custom-dropdown-open");
    dropdown.querySelector(".custom-dropdown-option-selected")?.classList.remove("custom-dropdown-option-selected");
    option.classList.add("custom-dropdown-option-selected");

    onDropdownChange(dropdown);
}

/**
 * Fecha todos os dropdowns customizados quando o clique ocorre fora deles.
 * @param event - Evento de clique da página.
 */
function closeAllCustomDropdowns(event: Event) {
    const target = event.target as HTMLElement;
    if (target.closest(".custom-dropdown")) return;

    document.querySelectorAll(".custom-dropdown.custom-dropdown-open").forEach((dropdown) => {
        dropdown.classList.remove("custom-dropdown-open");
    });
}

/**
 * Reconecta os handlers das opções de todos os dropdowns customizados.
 */
function updateCustomDropdowns() {
    document.querySelectorAll(".custom-dropdown").forEach((dropdown) => {
        dropdown.querySelectorAll(".custom-dropdown-option").forEach((option) => {
            (option as HTMLElement).onclick = () => choseOption(option as HTMLElement);
        });
    });
}

/**
 * Aplica os efeitos colaterais de uma mudança em um dropdown customizado.
 * @param dropdown - Dropdown alterado.
 */
function onDropdownChange(dropdown: HTMLElement) {
    if (dropdown.querySelector('input[name="column-type"]')) {
        const container = dropdown.closest("div")!.parentElement!;
        updateCharacteristics(container);
        updateDefaultInput(container);
        updateTypeInput(container);
    }

    if (dropdown.querySelector('input[name="reference-schema"]')) {
        const container = dropdown.closest("div")!.parentElement!;
        updateForeignKeyReferenceTableOptions(container);
    }

    if (dropdown.querySelector('input[name="reference-table"]')) {
        const container = dropdown.closest("div")!.parentElement!;
        updateForeignKeyReferenceColumnOptions(container);
    }

    if (dropdown.querySelector('input[name="database-dropdown"]')) {
        const selectedOption = dropdown.querySelector(".custom-dropdown-option-selected") as HTMLElement | null;
        if (selectedOption) {
            currentDatabase = selectedOption.textContent || "";
            currentTable = null;
            refreshUI();
        }
    }
}

updateCustomDropdowns();

// #endregion

// #region namespaces, classes and variables

namespace DB {
    export abstract class TreeItem {
        name: string;

        /**
         * Cria um item da árvore com o nome informado.
         * @param name - Nome exibido na árvore.
         */
        constructor(name: string) {
            this.name = name;
        }

        abstract get children(): TreeItem[];

        abstract buildTree(): HTMLElement;

        /** Executa a ação associada ao clique no item. */
        clickBehavior(): void { }
    }

    export abstract class Node extends TreeItem {
        parent: Node | null
        onConfig: (() => void) | null;

        /**
         * Cria um nó vinculado ao seu nó pai.
         * @param name - Nome exibido na árvore.
         * @param parent - Nó pai ou `null` quando não houver.
         * @param onConfig - Ação executada ao abrir a configuração do nó.
         */
        constructor(name: string, parent: Node | null, onConfig: (() => void) | null = null) {
            super(name);
            this.onConfig = onConfig;
            this.parent = parent;
        }

        /** Constrói o elemento HTML que representa o nó e seus descendentes. */
        buildTree(): HTMLElement {
            if (this.children.length === 0) {
                const summary = document.createElement("summary");
                const summaryDiv = document.createElement("div");
                const p = document.createElement("p");
                p.innerHTML = `${this.icon}${this.name}`;
                summaryDiv.appendChild(p);

                if (this.onConfig !== null) {
                    const svgDiv = document.createElement("div");
                    svgDiv.innerHTML = `
                    <svg viewBox="0 -960 960 960" fill="currentColor">
                        <path
                            d="m370-80-16-128q-13-5-24.5-12T307-235l-119 50L78-375l103-78q-1-7-1-13.5v-27q0-6.5 1-13.5L78-585l110-190 119 50q11-8 23-15t24-12l16-128h220l16 128q13 5 24.5 12t22.5 15l119-50 110 190-103 78q1 7 1 13.5v27q0 6.5-2 13.5l103 78-110 190-118-50q-11 8-23 15t-24 12L590-80H370Zm70-80h79l14-106q31-8 57.5-23.5T639-327l99 41 39-68-86-65q5-14 7-29.5t2-31.5q0-16-2-31.5t-7-29.5l86-65-39-68-99 42q-22-23-48.5-38.5T533-694l-13-106h-79l-14 106q-31 8-57.5 23.5T321-633l-99-41-39 68 86 64q-5 15-7 30t-2 32q0 16 2 31t7 30l-86 65 39 68 99-42q22 23 48.5 38.5T427-266l13 106Zm42-180q58 0 99-41t41-99q0-58-41-99t-99-41q-59 0-99.5 41T342-480q0 58 40.5 99t99.5 41Zm-2-140Z" />
                    </svg>
                    `;
                    svgDiv.onclick = () => {
                        this.onConfig?.();
                    }
                    summaryDiv.appendChild(svgDiv);
                }

                summary.appendChild(summaryDiv);
                return summary;
            }
            const details = document.createElement("details");
            const summary = document.createElement("summary");

            const arrow = document.createElement("span");
            arrow.innerHTML = `
            <svg viewBox="0 -960 960 960" fill="currentColor">
                <path d="M504-480 320-664l56-56 240 240-240 240-56-56 184-184Z"/>
            </svg>
            `;
            summary.appendChild(arrow);

            const summaryDiv = document.createElement("div");
            const p = document.createElement("p");
            p.innerHTML = `${this.icon}${this.name}`;
            summaryDiv.appendChild(p);

            if (this.onConfig !== null) {
                const svgDiv = document.createElement("div");
                svgDiv.innerHTML = `
                <svg viewBox="0 -960 960 960" fill="currentColor">
                    <path
                        d="m370-80-16-128q-13-5-24.5-12T307-235l-119 50L78-375l103-78q-1-7-1-13.5v-27q0-6.5 1-13.5L78-585l110-190 119 50q11-8 23-15t24-12l16-128h220l16 128q13 5 24.5 12t22.5 15l119-50 110 190-103 78q1 7 1 13.5v27q0 6.5-2 13.5l103 78-110 190-118-50q-11 8-23 15t-24 12L590-80H370Zm70-80h79l14-106q31-8 57.5-23.5T639-327l99 41 39-68-86-65q5-14 7-29.5t2-31.5q0-16-2-31.5t-7-29.5l86-65-39-68-99 42q-22-23-48.5-38.5T533-694l-13-106h-79l-14 106q-31 8-57.5 23.5T321-633l-99-41-39 68 86 64q-5 15-7 30t-2 32q0 16 2 31t7 30l-86 65 39 68 99-42q22 23 48.5 38.5T427-266l13 106Zm42-180q58 0 99-41t41-99q0-58-41-99t-99-41q-59 0-99.5 41T342-480q0 58 40.5 99t99.5 41Zm-2-140Z" />
                </svg>
                `;
                svgDiv.onclick = () => {
                    this.onConfig?.();
                }
                summaryDiv.appendChild(svgDiv);
            }

            summary.appendChild(summaryDiv);

            details.appendChild(summary);
            for (let ch of this.children) {
                details.appendChild(ch.buildTree())
            }
            details.onclick = (event) => {
                event.stopPropagation();
                setTimeout(() => this.clickBehavior(), 0);
            };

            return details;
        }

        /** Recalcula recursivamente os vínculos de parentesco dos descendentes. */
        rebuildParent() {
            for (let ch of this.children) {
                if (ch instanceof Node) {
                    ch.parent = this;
                    ch.rebuildParent();
                }
            }
        }

        get children(): TreeItem[] {
            return []
        }

        get icon(): string {
            return "";
        }
    }

    export class NodeGroup extends TreeItem {
        c: DB.Node[];
        onPlus: () => void;

        constructor(name: string, children: DB.Node[], onPlus: () => void = () => { }) {
            super(name);
            this.c = children;
            this.onPlus = onPlus;
        }

        get children(): TreeItem[] {
            return this.c;
        }

        /** Constrói o elemento HTML que representa o grupo de nós. */
        buildTree(): HTMLElement {
            if (this.children.length === 0) {
                const summary = document.createElement("summary");
                const summaryDiv = document.createElement("div");

                const p = document.createElement("p");
                p.classList.add("node-group-summary");
                p.innerHTML = `
                <svg viewBox="0 -960 960 960">
                    <path d="M160-160q-33 0-56.5-23.5T80-240v-480q0-33 23.5-56.5T160-800h240l80 80h320q33 0 56.5 23.5T880-640v400q0 33-23.5 56.5T800-160H160Zm0-80h640v-400H447l-80-80H160v480Zm0 0v-480 480Z"/>
                </svg>
                <svg viewBox="0 -960 960 960">
                    <path d="M160-160q-33 0-56.5-23.5T80-240v-480q0-33 23.5-56.5T160-800h240l80 80h320q33 0 56.5 23.5T880-640H447l-80-80H160v480l96-320h684L837-217q-8 26-29.5 41.5T760-160H160Zm84-80h516l72-240H316l-72 240Zm0 0 72-240-72 240Zm-84-400v-80 80Z"/>
                </svg>
                `;
                p.appendChild(document.createTextNode(this.name));
                summaryDiv.appendChild(p);

                const plusIcon = document.createElementNS("http://www.w3.org/2000/svg", "svg");
                plusIcon.setAttribute("viewBox", "0 -960 960 960");
                plusIcon.setAttribute("aria-hidden", "true");

                const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
                path.setAttribute("d", "M440-280h80v-160h160v-80H520v-160h-80v160H280v80h160v160ZM200-120q-33 0-56.5-23.5T120-200v-560q0-33 23.5-56.5T200-840h560q33 0 56.5 23.5T840-760v560q0 33-23.5 56.5T760-120H200Zm0-80h560v-560H200v560Zm0-560v560-560Z");
                plusIcon.appendChild(path);

                plusIcon.onclick = () => {
                    this.onPlus();
                }
                summaryDiv.appendChild(plusIcon);
                summary.appendChild(summaryDiv);
                return summary;
            }
            const details = document.createElement("details");
            const summary = document.createElement("summary");

            const arrow = document.createElement("span");
            arrow.innerHTML = `
            <svg viewBox="0 -960 960 960" fill="currentColor">
                <path d="M504-480 320-664l56-56 240 240-240 240-56-56 184-184Z"/>
            </svg>
            `;
            summary.appendChild(arrow);

            const summaryDiv = document.createElement("div");
            const p = document.createElement("p");
            p.classList.add("node-group-summary");
            p.innerHTML = `
            <svg viewBox="0 -960 960 960">
                <path d="M160-160q-33 0-56.5-23.5T80-240v-480q0-33 23.5-56.5T160-800h240l80 80h320q33 0 56.5 23.5T880-640v400q0 33-23.5 56.5T800-160H160Zm0-80h640v-400H447l-80-80H160v480Zm0 0v-480 480Z"/>
            </svg>
            <svg viewBox="0 -960 960 960">
                <path d="M160-160q-33 0-56.5-23.5T80-240v-480q0-33 23.5-56.5T160-800h240l80 80h320q33 0 56.5 23.5T880-640H447l-80-80H160v480l96-320h684L837-217q-8 26-29.5 41.5T760-160H160Zm84-80h516l72-240H316l-72 240Zm0 0 72-240-72 240Zm-84-400v-80 80Z"/>
            </svg>
            `;
            p.appendChild(document.createTextNode(this.name));
            summaryDiv.appendChild(p);

            const plusIcon = document.createElementNS("http://www.w3.org/2000/svg", "svg");
            plusIcon.setAttribute("viewBox", "0 -960 960 960");
            plusIcon.setAttribute("fill", "currentColor");

            const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
            path.setAttribute("d", "M440-280h80v-160h160v-80H520v-160h-80v160H280v80h160v160ZM200-120q-33 0-56.5-23.5T120-200v-560q0-33 23.5-56.5T200-840h560q33 0 56.5 23.5T840-760v560q0 33-23.5 56.5T760-120H200Zm0-80h560v-560H200v560Zm0-560v560-560Z");
            plusIcon.appendChild(path);

            plusIcon.onclick = () => {
                this.onPlus();
                details.open = !details.open;
            }
            summaryDiv.appendChild(plusIcon);

            summary.appendChild(summaryDiv);

            details.appendChild(summary);
            for (let ch of this.children) {
                details.appendChild(ch.buildTree())
            }
            details.onclick = (event) => {
                event.stopPropagation();
                setTimeout(() => this.clickBehavior(), 0);
            };

            return details;
        }
    }

    /**
     * Representa uma database em memória com tabelas e relacionamentos.
     */
    export class Database extends Node {
        schemas: Record<string, Schema>;

        /**
         * Mapa de chaves estrangeiras para cada tabela.
         * 
         * Exemplo de estrutura:
         * 
         * {
         * 
         *      public.usuario.id: [
         *          {
         *              schema: "public",
         *              table: "pedido",
         *              column: "usuario_id"
         *          },
         *          {
         *              schema: "public",
         *              table: "comentario",
         *              column: "usuario_id"
         *          }
         *      ]
         * 
         * }
         */
        foreignKeyMap: Record<string, TReference[]> = {};

        /**
         * Cria uma database vazia com o nome informado.
         * @param name - Nome da database.
         */
        constructor(name: string) {
            super(name, null, () => {
                this.clickBehavior();
                changeConfigurarDatabaseMenu();
                abrirFechar(false, "configurar-database");
            });
            databaseGroup.c.push(this);
            this.schemas = {};
            currentSchema = null;
            currentTable = null;
        }

        /**
         * Cria uma chave única para identificar uma referência de chave estrangeira.
         * 
         * @param reference - Referência de chave estrangeira.
         * @returns A chave única.
         */
        createKey(reference: TReference): string {
            return `${reference.schema}.${reference.table}.${reference.column}`;
        }

        /**
         * Adiciona uma referência de chave estrangeira ao mapa.
         * 
         * @param referencingColumn - Coluna que referencia outra coluna.
         * @param referencedColumn - Coluna referenciada (propriedade "reference" de uma DB.Column).
         */
        addForeignKeyReference(referencingColumn: TReference, referencedColumn: TReference) {
            const key = this.createKey(referencedColumn);
            if (!this.foreignKeyMap[key]) {
                this.foreignKeyMap[key] = [];
            }
            this.foreignKeyMap[key].push(referencingColumn);
        }

        /**
         * Remove uma entrada do mapa de chaves estrangeiras.
         * 
         * Usado para remover referências quando uma tabela ou coluna é excluída.
         * @param reference - Referência que deve ser removida do mapa.
         */
        removeForeignKeyEntry(reference: TReference) {
            delete this.foreignKeyMap[
                this.createKey(reference)
            ];
        }

        /**
         * Remove uma referência de chave estrangeira de uma coluna.
         *
         * @param originalColumn - Coluna que contém a chave estrangeira.
         * @param referencedColumn - Coluna referenciada.
         */
        removeForeignKeyReferenceInColumn(columnToBeDeleted: TReference, referencedColumn: TReference) {
            const key = this.createKey(referencedColumn);

            const references = this.foreignKeyMap[key];

            if (!references) return;

            this.foreignKeyMap[key] = references.filter(ref =>
                !(
                    ref.schema === columnToBeDeleted.schema &&
                    ref.table === columnToBeDeleted.table &&
                    ref.column === columnToBeDeleted.column
                )
            );

            if (this.foreignKeyMap[key].length === 0) {
                delete this.foreignKeyMap[key];
            }
        }

        /**
         * Retorna as referências para um esquema em outros esquemas.
         * 
         * @param schemaName - Nome do esquema.
         * @returns Lista de referências para o esquema em outros esquemas.
         */
        getReferencesToSchemaInOtherSchemas(schemaName: string): TReference[] {
            const prefix = `${schemaName}.`;

            const references: TReference[] = [];

            for (const key in this.foreignKeyMap) {
                if (!key.startsWith(prefix))
                    continue;

                references.push(
                    ...this.foreignKeyMap[key].filter(
                        ref => ref.schema !== schemaName
                    )
                );
            }

            return references;
        }

        /**
         * Retorna as referências para uma tabela em outros esquemas.
         *
         * @param schemaName - Nome do esquema.
         * @param tableName - Nome da tabela.
         * @returns Lista de referências para a tabela em outros esquemas.
         */
        getReferencesToTable(schemaName: string, tableName: string): TReference[] {
            const prefix = `${schemaName}.${tableName}.`;

            const references: TReference[] = [];

            for (const key in this.foreignKeyMap) {
                if (!key.startsWith(prefix))
                    continue;

                references.push(...this.foreignKeyMap[key]);
            }

            return references;
        }

        /**
         * Retorna as referências para uma coluna.
         *
         * @param reference - Referência de chave estrangeira.
         * @returns Lista de referências para a coluna.
         */
        getReferencesToColumn(reference: TReference): TReference[] {
            return this.foreignKeyMap[this.createKey(reference)] ?? [];
        }

        /** Reconstrói o mapa de chaves estrangeiras a partir das tabelas e colunas existentes. */
        recreateForeignKeyMap() {
            this.foreignKeyMap = {};
            for (const schema of Object.values(this.schemas)) {
                for (const table of Object.values(schema.tables)) {
                    for (const column of Object.values(table.columns)) {
                        if (column.isForeignKey && column.reference) {
                            this.addForeignKeyReference(
                                {
                                    schema: schema.name,
                                    table: table.name,
                                    column: column.name
                                },
                                column.reference!
                            );
                        }
                    }
                }
            }
        }

        /** Seleciona esta database e atualiza a interface. */
        clickBehavior(): void {
            currentDatabase = this.name;
            currentSchema = null;
            currentTable = null;
            refreshUI();
        }



        /**
         * Reconstrói uma database a partir de um objeto JSON.
         * @param json - Dados serializados da database.
         * @returns Database reconstruída ou `null` quando os dados são inválidos.
         */
        static fromJSON(json: any): Database | null {
            if (!json.name || !json.schemas) {
                return null;
            }
            const db = new Database(json.name);
            for (const [name, schemaObj] of Object.entries(json.schemas)) {
                db.schemas[name] = Schema.fromJSON(schemaObj, db);
            }
            if (json.foreignKeyMap) {
                db.foreignKeyMap = json.foreignKeyMap;
            } else {
                db.recreateForeignKeyMap();
            }

            return db;
        }

        static toSQL(database: Database): string {
            let sql = `CREATE DATABASE ${database.name};\n\n`;
            let referencingColumnsInDatabase: Column[] = [];
            for (const schema of Object.values(database.schemas)) {
                const { sql: schemaSQL, referencingColumns } = Schema.toSQL(schema);
                sql += schemaSQL;
                if (referencingColumns.length > 0) {
                    referencingColumnsInDatabase.push(...referencingColumns);
                }
            }
            if (referencingColumnsInDatabase.length > 0) {
                for (const column of referencingColumnsInDatabase) {
                    sql += `ALTER TABLE ${column.parent!.parent!.name}.${column.parent!.name} ALTER COLUMN ${column.name} SET FOREIGN KEY REFERENCES ${column.reference?.schema}.${column.reference?.table}(${column.reference?.column});\n`;
                }
            }
            return sql;
        }

        get children(): DB.NodeGroup[] {
            return [
                new NodeGroup("Schemas", Object.values(this.schemas), () => {
                    this.clickBehavior();
                    abrirFechar(false, "criacao-schema");
                })
            ];
        }

        get icon(): string {
            return `
            <svg viewBox="0 -960 960 960" fill="var(--blue5)">
                <path d="M480-120q-151 0-255.5-46.5T120-280v-400q0-66 105.5-113T480-840q149 0 254.5 47T840-680v400q0 67-104.5 113.5T480-120Zm0-479q89 0 179-25.5T760-679q-11-29-100.5-55T480-760q-91 0-178.5 25.5T200-679q14 30 101.5 55T480-599Zm0 199q42 0 81-4t74.5-11.5q35.5-7.5 67-18.5t57.5-25v-120q-26 14-57.5 25t-67 18.5Q600-528 561-524t-81 4q-42 0-82-4t-75.5-11.5Q287-543 256-554t-56-25v120q25 14 56 25t66.5 18.5Q358-408 398-404t82 4Zm0 200q46 0 93.5-7t87.5-18.5q40-11.5 67-26t32-29.5v-98q-26 14-57.5 25t-67 18.5Q600-328 561-324t-81 4q-42 0-82-4t-75.5-11.5Q287-343 256-354t-56-25v99q5 15 31.5 29t66.5 25.5q40 11.5 88 18.5t94 7Z"/>
            </svg>
            `;
        }
    }

    /**
     * Representa um esquema em memória com tabelas.
     */
    export class Schema extends Node {
        tables: Record<string, Table>;

        /**
         * Cria um esquema vazio com o nome informado.
         * @param name - Nome do esquema.
         * @param parent - Nome do parente do esquema.
         */
        constructor(name: string, parent: Node) {
            super(name, parent, () => {
                this.clickBehavior();
                changeConfigurarSchemaMenu();
                abrirFechar(false, "configurar-schema");
            });
            this.tables = {};
        }

        get children(): DB.NodeGroup[] {
            return [
                new NodeGroup("Tabelas", Object.values(this.tables), () => {
                    this.clickBehavior();
                    abrirFechar(false, "criacao-tabela");
                })
            ];
        }

        get icon(): string {
            return `
            <svg viewBox="0 -960 960 960">
                <path d="M160-40v-240h100v-80H160v-240h100v-80H160v-240h280v240H340v80h100v80h120v-80h280v240H560v-80H440v80H340v80h100v240H160Zm80-80h120v-80H240v80Zm0-320h120v-80H240v80Zm400 0h120v-80H640v80ZM240-760h120v-80H240v80Zm60-40Zm0 320Zm400 0ZM300-160Z"/>
            </svg>
            `;
        }

        /** Seleciona este schema e atualiza a interface. */
        clickBehavior(): void {
            currentDatabase = this.parent!.name;
            currentSchema = this.name;
            currentTable = null;
            refreshUI();
        }

        /**
         * Reconstrói um schema e suas tabelas a partir de JSON.
         * @param json - Dados serializados do schema.
         * @param parent - Nó pai do schema.
         * @returns Schema reconstruído.
         */
        static fromJSON(json: any, parent: Node): Schema {
            const schema = new Schema(json.name, parent);
            for (const [name, tableObj] of Object.entries(json.tables)) {
                schema.tables[name] = Table.fromJSON(tableObj, schema);
            }
            return schema;
        }

        static toSQL(schema: Schema): { sql: string, referencingColumns: Column[] } {
            let sql = `CREATE SCHEMA ${schema.name};\n\n`;
            let referencingColumns: Column[] = [];
            for (const table of Object.values(schema.tables)) {
                const { sql: tableSQL, referencingColumns: tableReferencingColumns } = Table.toSQL(table);
                sql += tableSQL;
                if (tableReferencingColumns.length > 0) {
                    referencingColumns.push(...tableReferencingColumns);
                }
            }
            return { sql, referencingColumns };
        }
    }

    /**
     * Representa uma tabela em memória com colunas, linhas e índices.
     */
    export class Table extends Node {
        columns: Record<string, Column>;
        rows: Row[];
        indexes: Record<string, Map<any, number[]>>;

        /**
         * Cria uma tabela vazia com o nome informado.
         * @param name - Nome da tabela.
         * @param parent - Nome do parente da tabela.
         */
        constructor(name: string, parent: Node) {
            super(name, parent, () => {
                this.clickBehavior();
                changeConfigurarTabelaMenu();
                abrirFechar(false, "configurar-tabela");
            });
            this.columns = {};
            this.rows = [];
            this.indexes = {};
        }

        /**
         * Restaura os valores de auto incremento caso a inserção falhe.
        */
        revertAutoIncrementValues(valuesBeforeIncrement: { column: string, value: number }[]) {
            for (const { column, value } of [...valuesBeforeIncrement].reverse()) {
                const col = this.columns[column];
                if (col.isAutoIncrement) {
                    col.incrementCounter = value;
                }
            }
        }

        /** Recria os índices de todas as colunas usando as linhas atuais. */
        remakeIndexes() {
            this.indexes = {};

            for (const columnName in this.columns) {
                this.indexes[columnName] = new Map();
            }

            for (let rowIndex = 0; rowIndex < this.rows.length; rowIndex++) {
                const row = this.rows[rowIndex];

                for (const columnName in this.columns) {
                    const value = row.values[columnName];
                    const indexMap = this.indexes[columnName];

                    if (!indexMap.has(value)) {
                        indexMap.set(value, []);
                    }

                    indexMap.get(value)!.push(rowIndex);
                }
            }
        }

        /**
         * Recria o índice de uma coluna específica.
         * @param columnName - Nome da coluna indexada.
         */
        remakeColumnIndex(columnName: string) {
            const indexMap = new Map<any, number[]>();

            for (let rowIndex = 0; rowIndex < this.rows.length; rowIndex++) {
                const value = this.rows[rowIndex].values[columnName];

                if (!indexMap.has(value)) {
                    indexMap.set(value, []);
                }

                indexMap.get(value)!.push(rowIndex);
            }

            this.indexes[columnName] = indexMap;
        }

        /** Seleciona esta tabela e atualiza a interface. */
        clickBehavior(): void {
            currentDatabase = this.parent!.parent!.name;
            currentSchema = this.parent!.name;
            currentTable = this.name;
            refreshUI();
        }

        /** Verifica a restrição de não nulo em uma ou mais colunas. */
        verifyNotNullConstraint(columns: string[]): boolean {
            for (const column of columns) {
                for (const row of this.rows) {
                    if (row.values[column] === null || row.values[column] === undefined) {
                        return false;
                    }
                }
            }
            return true;
        }

        verifyUniqueConstraint(columns: string[]): boolean {
            for (const column of columns) {
                const values = new Set();
                for (const row of this.rows) {
                    const value = comparableValue(this.columns[column], row.values[column]);
                    if (value === null) continue;

                    if (values.has(value)) {
                        return false;
                    }

                    values.add(value);
                }
            }
            return true;
        }

        hasValue(columnName: string, value: any, ignoreIndex: number = -1): boolean {
            const column = this.columns[columnName];
            const key = comparableValue(column, value);
            return key !== null && this.rows.some((row, i) =>
                i !== ignoreIndex && comparableValue(column, row.values[columnName]) === key);
        }

        /**
         * Reconstrói uma tabela, suas colunas, linhas e índices a partir de JSON.
         * @param obj - Dados serializados da tabela.
         * @param parent - Nó pai da tabela.
         * @returns Tabela reconstruída.
         */
        static fromJSON(obj: any, parent: Node): Table {
            const table = new Table(obj.name, parent);

            table.columns = {};

            for (const [name, columnObj] of Object.entries(obj.columns)) {
                table.columns[name] = Column.fromJSON(columnObj, table);
            }

            table.rows = obj.rows.map((row: any) => Row.fromJSON(row, table));

            table.indexes = {};

            for (const [column, index] of Object.entries(obj.indexes)) {
                table.indexes[column] = new Map(index as any);
            }

            return table;
        }

        static toSQL(table: Table): { sql: string, referencingColumns: Column[] } {
            let sql = `CREATE TABLE ${table.parent!.name}.${table.name} (\n`;
            let referencingColumns: Column[] = [];
            for (const [name, column] of Object.entries(table.columns)) {
                const { sql: columnSQL, referencingColumn } = Column.toSQL(column);
                sql += `  ${columnSQL},\n`;
                if (referencingColumn !== null) {
                    referencingColumns.push(referencingColumn);
                }
            }
            sql = sql.slice(0, -2) + "\n);\n\n";
            for (const row of table.rows) {
                sql += Row.toSQL(row);
            }
            sql += sql.includes("INSERT") ? "\n" : "";
            return { sql, referencingColumns };
        }

        get children(): DB.NodeGroup[] {
            return [
                new NodeGroup("Colunas", Object.values(this.columns), () => {
                    this.clickBehavior();
                    abrirFechar(false, "adicionar-colunas");
                }),
                new NodeGroup("Linhas", Object.values(this.rows), () => {
                    this.clickBehavior();
                    changeInsertRowMenu();
                    abrirFechar(false, "inserir-linha");
                })
            ]
        }

        get icon(): string {
            return `
            <svg viewBox="0 -960 960 960" fill="var(--green5)">
                <path
                    d="M200-120q-33 0-56.5-23.5T120-200v-560q0-33 23.5-56.5T200-840h560q33 0 56.5 23.5T840-760v560q0 33-23.5 56.5T760-120H200Zm240-240H200v160h240v-160Zm80 0v160h240v-160H520Zm-80-80v-160H200v160h240Zm80 0h240v-160H520v160ZM200-680h560v-80H200v80Z" />
            </svg>
            `;
        }
    }

    /**
     * Descreve uma coluna e suas restrições na estrutura da tabela.
     */
    export class Column extends Node {
        type: DataTypes.DataType;
        isPrimaryKey: boolean;
        isForeignKey: boolean;
        isNotNull: boolean;
        isUnique: boolean;
        isAutoIncrement: boolean;
        hasDefault: boolean;
        isCurrentTimestamp: boolean;
        reference?: TReference;
        defaultValue: any;
        incrementCounter: number = 1;

        /**
         * Cria uma coluna com metadados e restrições.
         * @param name - Nome da coluna.
         * @param parent - Nome do parente da coluna.
         * @param type - Tipo lógico da coluna.
         * @param isPrimaryKey - Indica chave primária.
         * @param isForeignKey - Indica chave estrangeira.
         * @param isNotNull - Indica restrição NOT NULL.
         * @param isUnique - Indica restrição UNIQUE.
         * @param isAutoIncrement - Indica incremento automático.
         * @param hasDefault - Indica valor padrão.
         * @param isCurrentTimestamp - Indica timestamp automático.
         * @param reference - Referência usada por FOREIGN KEY.
         */
        constructor(name: string, parent: Node, type: DataTypes.DataType, isPrimaryKey: boolean = false, isForeignKey: boolean = false,
            isNotNull: boolean = false, isUnique: boolean = false, isAutoIncrement: boolean = false, hasDefault: boolean = false,
            isCurrentTimestamp: boolean = false, reference?: TReference, defaultValue?: any) {
            super(name, parent, () => {
                changeEditColumnsMenu(this);
                abrirFechar(false, "alterar-colunas");

            });
            this.type = type;
            this.isPrimaryKey = isPrimaryKey;
            this.isForeignKey = isForeignKey;
            this.isNotNull = isNotNull;
            this.isUnique = isUnique;
            this.isAutoIncrement = isAutoIncrement;
            this.hasDefault = hasDefault;
            this.isCurrentTimestamp = isCurrentTimestamp;
            this.reference = reference;
            this.defaultValue = defaultValue;
        }

        /**
         * Retorna o próximo valor da sequência de auto incremento.
         * @returns Próximo número da coluna.
         */
        increment(): number {
            if (!this.isAutoIncrement) {
                throw new Error("Column is not auto increment");
            }
            return this.incrementCounter++;
        }

        /**
         * Cria uma cópia da coluna.
         * @returns Cópia da coluna.
         */
        clone(): Column {
            const copy = new Column(this.name, (this.parent as Node), this.type, this.isPrimaryKey, this.isForeignKey, this.isNotNull,
                this.isUnique, this.isAutoIncrement, this.hasDefault, this.isCurrentTimestamp,
                this.reference ? { ...this.reference } : undefined
            );
            copy.incrementCounter = this.incrementCounter;
            copy.defaultValue = this.defaultValue;
            return copy;
        }

        /**
         * Reconstrói uma coluna a partir de sua representação JSON.
         * @param obj - Dados serializados da coluna.
         * @param parent - Tabela que contém a coluna.
         * @returns Coluna reconstruída.
         */
        static fromJSON(obj: any, parent: Node): Column {
            let type
            if (obj.type.name === "ENUM") {
                type = types.ENUM(obj.type.allowedValues);
            } else if (obj.type.name === "VARCHAR") {
                type = types.VARCHAR(obj.type.maxLength);
            } else {
                type = DataTypes.createDataTypeFromString(obj.type.name);
            }

            const column = new Column(
                obj.name,
                parent,
                type,
                obj.isPrimaryKey,
                obj.isForeignKey,
                obj.isNotNull,
                obj.isUnique,
                obj.isAutoIncrement,
                obj.hasDefault,
                obj.isCurrentTimestamp,
                obj.reference
            );

            column.incrementCounter = obj.incrementCounter;
            column.defaultValue = obj.defaultValue;

            return column;
        }

        static toSQL(column: Column): { sql: string, referencingColumn: Column | null } {
            let sql = `${column.name} ${column.type.name}${compareTypes(column.type, types.VARCHAR(0)) ? `(${(column.type as DataTypes.VarcharType).getMaxLength()})` : ""}${compareTypes(column.type, types.ENUM([])) ? `(${(column.type as DataTypes.EnumType).getAllowedValues().map(v => `"${v}"`).join(", ")})` : ""}`;
            sql += column.isPrimaryKey ? " PRIMARY KEY" : "";
            sql += column.isNotNull ? " NOT NULL" : "";
            sql += column.isUnique ? " UNIQUE" : "";
            sql += column.isAutoIncrement ? " AUTO_INCREMENT" : "";
            sql += column.hasDefault ? ` DEFAULT ${column.defaultValue}` : "";
            sql += column.isCurrentTimestamp ? " CURRENT_TIMESTAMP" : "";
            let referencingColumn: Column | null = null;
            if (column.isForeignKey && column.reference) {
                referencingColumn = column;
            }
            return { sql, referencingColumn };
        }

        get icon(): string {
            if (this.isPrimaryKey) {
                return `
                <svg viewBox="0 -960 960 960" fill="var(--yellow6)">
                    <path d="M223.5-423.5Q200-447 200-480t23.5-56.5Q247-560 280-560t56.5 23.5Q360-513 360-480t-23.5 56.5Q313-400 280-400t-56.5-23.5ZM280-240q-100 0-170-70T40-480q0-100 70-170t170-70q67 0 121.5 33t86.5 87h352l120 120-180 180-80-60-80 60-85-60h-47q-32 54-86.5 87T280-240Zm0-80q56 0 98.5-34t56.5-86h125l58 41 82-61 71 55 75-75-40-40H435q-14-52-56.5-86T280-640q-66 0-113 47t-47 113q0 66 47 113t113 47Z"/>
                </svg>
                `;
            } else if (this.isForeignKey) {
                return `
                <svg viewBox="0 -960 960 960" fill="var(--gray5)">
                    <path d="M318-120q-82 0-140-58t-58-140q0-40 15-76t43-64l134-133 56 56-134 134q-17 17-25.5 38.5T200-318q0 49 34.5 83.5T318-200q23 0 45-8.5t39-25.5l133-134 57 57-134 133q-28 28-64 43t-76 15Zm79-220-57-57 223-223 57 57-223 223Zm251-28-56-57 134-133q17-17 25-38t8-44q0-50-34-85t-84-35q-23 0-44.5 8.5T558-726L425-592l-57-56 134-134q28-28 64-43t76-15q82 0 139.5 58T839-641q0 39-14.5 75T782-502L648-368Z"/>
                </svg>
                `;
            }
            switch (this.type.name) {
                case "TEXT":
                    return `
                    <svg viewBox="0 -960 960 960" fill="var(--${this.type.color})">
                        <path d="M280-160v-520H80v-120h520v120H400v520H280Zm360 0v-320H520v-120h360v120H760v320H640Z"/>
                    </svg>
                    `;
                case "INTEGER":
                    return `
                    <svg viewBox="0 -960 960 960" fill="var(--${this.type.color})">
                        <path d="m240-160 40-160H120l20-80h160l40-160H180l20-80h160l40-160h80l-40 160h160l40-160h80l-40 160h160l-20 80H660l-40 160h160l-20 80H600l-40 160h-80l40-160H360l-40 160h-80Zm140-240h160l40-160H420l-40 160Z"/>
                    </svg>
                    `;
                case "FLOAT":
                    return `
                    <svg viewBox="0 -960 960 960" fill="var(--${this.type.color})">
                        <path d="m720-80-56-56 63-64H480v-80h247l-63-64 56-56 160 160L720-80ZM80-440v-120h120v120H80Zm201-41q-41-41-41-99v-160q0-58 41-99t99-41q58 0 99 41t41 99v160q0 58-41 99t-99 41q-58 0-99-41Zm360 0q-41-41-41-99v-160q0-58 41-99t99-41q58 0 99 41t41 99v160q0 58-41 99t-99 41q-58 0-99-41Zm-218.5-56.5Q440-555 440-580v-160q0-25-17.5-42.5T380-800q-25 0-42.5 17.5T320-740v160q0 25 17.5 42.5T380-520q25 0 42.5-17.5Zm360 0Q800-555 800-580v-160q0-25-17.5-42.5T740-800q-25 0-42.5 17.5T680-740v160q0 25 17.5 42.5T740-520q25 0 42.5-17.5Z"/>
                    </svg>
                    `;
                case "BOOLEAN":
                    return `
                    <svg viewBox="0 -960 960 960" fill="var(--${this.type.color})">
                        <path d="M280-240q-100 0-170-70T40-480q0-100 70-170t170-70h400q100 0 170 70t70 170q0 100-70 170t-170 70H280Zm0-80h400q66 0 113-47t47-113q0-66-47-113t-113-47H280q-66 0-113 47t-47 113q0 66 47 113t113 47Zm85-75q35-35 35-85t-35-85q-35-35-85-35t-85 35q-35 35-35 85t35 85q35 35 85 35t85-35Zm115-85Z"/>
                    </svg>
                    `;
                case "DATE":
                    return `
                    <svg viewBox="0 -960 960 960" fill="var(--${this.type.color})">
                        <path d="M200-80q-33 0-56.5-23.5T120-160v-560q0-33 23.5-56.5T200-800h40v-80h80v80h320v-80h80v80h40q33 0 56.5 23.5T840-720v560q0 33-23.5 56.5T760-80H200Zm0-80h560v-400H200v400Zm0-480h560v-80H200v80Zm0 0v-80 80Z"/>
                    </svg>
                    `;
                case "TIME":
                    return `
                    <svg viewBox="0 -960 960 960" fill="var(--${this.type.color})">
                        <path d="m612-292 56-56-148-148v-184h-80v216l172 172ZM480-80q-83 0-156-31.5T197-197q-54-54-85.5-127T80-480q0-83 31.5-156T197-763q54-54 127-85.5T480-880q83 0 156 31.5T763-763q54 54 85.5 127T880-480q0 83-31.5 156T763-197q-54 54-127 85.5T480-80Zm0-400Zm0 320q133 0 226.5-93.5T800-480q0-133-93.5-226.5T480-800q-133 0-226.5 93.5T160-480q0 133 93.5 226.5T480-160Z"/>
                    </svg>
                    `;
                case "ENUM":
                    return `
                    <svg viewBox="0 -960 960 960" fill="var(--${this.type.color})">
                        <path d="M348.5-291.5Q360-303 360-320t-11.5-28.5Q337-360 320-360t-28.5 11.5Q280-337 280-320t11.5 28.5Q303-280 320-280t28.5-11.5Zm0-160Q360-463 360-480t-11.5-28.5Q337-520 320-520t-28.5 11.5Q280-497 280-480t11.5 28.5Q303-440 320-440t28.5-11.5Zm0-160Q360-623 360-640t-11.5-28.5Q337-680 320-680t-28.5 11.5Q280-657 280-640t11.5 28.5Q303-600 320-600t28.5-11.5ZM440-280h240v-80H440v80Zm0-160h240v-80H440v80Zm0-160h240v-80H440v80ZM200-120q-33 0-56.5-23.5T120-200v-560q0-33 23.5-56.5T200-840h560q33 0 56.5 23.5T840-760v560q0 33-23.5 56.5T760-120H200Zm0-80h560v-560H200v560Zm0-560v560-560Z"/>
                    </svg>
                    `;
                case "VARCHAR":
                    return `
                    <svg viewBox="0 -960 960 960" fill="var(--${this.type.color})">
                        <path d="M120-120v-120h200q-84-45-132-125t-48-175q0-142 99-241t241-99q142 0 241 99t99 241q0 95-48 175T640-240h200v120H520v-204q78-14 129-75t51-141q0-92-64-156t-156-64q-92 0-156 64t-64 156q0 80 51 141t129 75v204H120Z"/>
                    </svg>
                    `;
            }
        }
    }

    export class Row extends Node {
        static counter = 1;
        values: Record<string, any>;

        /**
         * Cria uma linha com os valores informados.
         * @param parent - Tabela que contém a linha.
         * @param values - Valores indexados pelo nome da coluna.
         */
        constructor(parent: Node, values: Record<string, any>) {
            super(`Linha ${Row.counter}`, parent);
            this.values = values;
            Row.counter++;
        }

        /**
         * Reconstrói uma linha e converte seus valores pelos tipos das colunas.
         * @param obj - Dados serializados da linha.
         * @param parent - Tabela que contém a linha.
         * @returns Linha reconstruída.
         */
        static fromJSON(obj: any, parent: Node): Row {
            let v: Record<string, any> = {};
            for (const [columnName, value] of Object.entries(obj.values)) {
                const column = (parent as Table).columns[columnName];
                if (column) {
                    v[columnName] = column.type.parse(value);
                }
            }
            const row = new Row(parent, v);
            row.name = obj.name;
            return row;
        }

        static toSQL(row: Row): string {
            const table = row.parent as Table;
            const columns = Object.keys(row.values);
            const values = Object.values(row.values).map((value, index) => {
                let parsedValue = table.columns[columns[index]].type.parse(value);
                if (compareTypes(table.columns[columns[index]].type, types.DATE)) {
                    parsedValue = SQLDate.toString(parsedValue);
                }
                if (compareTypes(table.columns[columns[index]].type, types.TIME)) {
                    parsedValue = SQLTime.toString(parsedValue);
                    console.log("TIME", parsedValue);
                }
                if (compareTypes(table.columns[columns[index]].type, types.ENUM([]))
                    || compareTypes(table.columns[columns[index]].type, types.VARCHAR(0))
                    || compareTypes(table.columns[columns[index]].type, types.TEXT)
                    || compareTypes(table.columns[columns[index]].type, types.DATE)
                    || compareTypes(table.columns[columns[index]].type, types.TIME)) {
                    if (!valueExists(parsedValue)) {
                        parsedValue = "NULL";
                    } else {
                        parsedValue = `"${parsedValue}"`;
                    }
                }
                return parsedValue;
            });
            return `INSERT INTO ${table.parent!.name}.${table.name} (${columns.join(", ")}) VALUES (${values.join(", ")});\n`;
        }

        get icon(): string {
            return `
            <svg viewBox="0 -960 960 960" fill="var(--yellow5)">
                <path
                    d="M760-200v-120H200v120h560Zm0-200v-160H200v160h560Zm0-240v-120H200v120h560ZM200-120q-33 0-56.5-23.5T120-200v-560q0-33 23.5-56.5T200-840h560q33 0 56.5 23.5T840-760v560q0 33-23.5 56.5T760-120H200Z" />
            </svg>
            `;
        }
    }

    export namespace Where {
        /** Resultado de uma expressão. `null` também representa o "UNKNOWN" do SQL. */
        export type Value = number | string | boolean | null;

        /** Linha avaliada: uma entrada por tabela, ou `null` no lado vazio de um JOIN externo. */
        export interface Context {
            rows: (Row | null)[];
            /** Linhas do grupo, usadas pelas funções de agregação. */
            group?: Context[];
        }

        export interface Expr {
            /** Forma padronizada da expressão, usada para reconhecer expressões iguais. */
            key: string;
            /** Usa alguma coluna que não está coberta por `Scope.cover`. */
            loose: boolean;
            /** Contém uma função de agregação. */
            aggregate: boolean;
            run: (context: Context) => Value;
            /** Preenchido quando o resultado vem diretamente de uma coluna. */
            column?: Column;
        }

        export interface Source {
            /** Nomes que podem qualificar as colunas, como em `u.id`. */
            names: string[];
            table: Table;
        }

        /** Define o que uma expressão pode acessar. */
        export interface Scope {
            sources: Source[];
            /** Apelidos do SELECT, usados quando não há coluna com o mesmo nome. */
            aliases?: { name: string, expr: Expr }[];
            /** Expressões do GROUP BY (ou do SELECT DISTINCT). */
            cover?: Set<string>;
            /** Indica se funções de agregação são permitidas. */
            aggregates?: boolean;
            /** Trata agregações fora de `cover` como não cobertas. */
            strictAggregates?: boolean;
        }

        export interface Token {
            type: "number" | "string" | "quotedName" | "name" | "symbol" | "end";
            text: string;
            position: number;
        }

        interface FunctionDef {
            min: number;
            max: number;
            /** Se falso, qualquer argumento NULL faz a função retornar NULL. */
            acceptsNull?: boolean;
            run: (args: Value[]) => Value;
        }

        const RESERVED = ["AND", "OR", "NOT", "BETWEEN", "IN", "IS", "NULL", "LIKE", "TRUE", "FALSE", "AS", "DISTINCT"];
        const AGGREGATES = ["COUNT", "SUM", "AVG", "MIN", "MAX"];

        function toNumber(value: Value): number {
            if (typeof value !== "number") {
                throw new Error(`Esperado um número, mas foi recebido "${value}"`);
            }
            return value;
        }

        function toBool(value: Value): boolean | null {
            if (value !== null && typeof value !== "boolean") {
                throw new Error(`Esperada uma condição, mas foi recebido "${value}"`);
            }
            return value;
        }

        /** Funções disponíveis. Para criar uma nova, basta adicionar uma entrada. */
        export const functions: Record<string, FunctionDef> = {
            UPPER: { min: 1, max: 1, run: ([s]) => String(s).toUpperCase() },
            LOWER: { min: 1, max: 1, run: ([s]) => String(s).toLowerCase() },
            LENGTH: { min: 1, max: 1, run: ([s]) => String(s).length },
            TRIM: { min: 1, max: 1, run: ([s]) => String(s).trim() },
            CONCAT: { min: 1, max: Infinity, run: args => args.join("") },
            REPLACE: { min: 3, max: 3, run: ([s, from, to]) => String(s).split(String(from)).join(String(to)) },
            SUBSTRING: {
                min: 2, max: 3,
                run: ([s, start, length]) => {
                    const text = String(s);
                    const position = toNumber(start);
                    if (position === 0) return "";
                    const begin = position > 0 ? position - 1 : Math.max(text.length + position, 0);
                    const size = length === undefined ? text.length : Math.max(toNumber(length), 0);
                    return text.substring(begin, begin + size);
                }
            },
            ABS: { min: 1, max: 1, run: ([n]) => Math.abs(toNumber(n)) },
            CEIL: { min: 1, max: 1, run: ([n]) => Math.ceil(toNumber(n)) },
            FLOOR: { min: 1, max: 1, run: ([n]) => Math.floor(toNumber(n)) },
            ROUND: {
                min: 1, max: 2,
                run: ([n, places = 0]) => {
                    const number = toNumber(n);
                    const factor = Math.pow(10, toNumber(places));
                    return Math.sign(number) * Math.round(Math.abs(number) * factor) / factor;
                }
            },
            SQRT: {
                min: 1, max: 1,
                run: ([n]) => toNumber(n) < 0 ? null : Math.sqrt(toNumber(n))
            },
            POWER: { min: 2, max: 2, run: ([a, b]) => Math.pow(toNumber(a), toNumber(b)) },
            MOD: {
                min: 2, max: 2,
                run: ([a, b]) => toNumber(b) === 0 ? null : toNumber(a) % toNumber(b)
            },
            COALESCE: {
                min: 1, max: Infinity, acceptsNull: true,
                run: args => {
                    for (const arg of args) {
                        if (arg !== null) return arg;
                    }
                    return null;
                }
            }
        };

        /** Divide o texto em tokens. */
        export function tokenize(text: string): Token[] {
            const source = text.replace(/\s+$/, "");
            const pattern = /\s*(?:(\d+(?:\.\d+)?)|('(?:[^']|'')*'|"(?:[^"]|"")*")|(`[^`]*`)|([A-Za-z_À-ÿ][\wÀ-ÿ]*)|(<=|>=|<>|!=|[=<>+\-*\/%(),.]))/y;
            const kinds: Token["type"][] = ["number", "string", "quotedName", "name", "symbol"];
            const tokens: Token[] = [];

            while (pattern.lastIndex < source.length) {
                const start = pattern.lastIndex;
                const match = pattern.exec(source);
                if (!match) {
                    throw new Error(`Caractere ou texto inválido a partir de: ${source.slice(start).trim()}`);
                }
                for (let i = 0; i < kinds.length; i++) {
                    const found = match[i + 1];
                    if (found !== undefined) {
                        tokens.push({ type: kinds[i], text: found, position: pattern.lastIndex - found.length + 1 });
                        break;
                    }
                }
            }

            tokens.push({ type: "end", text: "fim da condição", position: source.length + 1 });
            return tokens;
        }

        /** Converte um valor de uma coluna para uma forma comparável. */
        function normalize(column: Column, raw: any): Value {
            if (raw === null || raw === undefined) return null;
            const parsed: any = column.type.parse(raw);
            if (parsed === null || parsed === undefined) return null;
            if (compareTypes(column.type, types.DATE)) return SQLDate.toString(parsed);
            if (compareTypes(column.type, types.TIME)) return SQLTime.toString(parsed);
            return parsed;
        }

        /** Compara duas expressões: negativo, zero, positivo ou `null` (desconhecido). */
        function compare(left: Expr, right: Expr, context: Context): number | null {
            let a = left.run(context);
            let b = right.run(context);
            if (a === null || b === null) return null;

            // Padroniza textos comparados com colunas de data ou hora
            const adapt = (value: Value, self: Expr, other: Expr): Value => {
                const column = other.column;
                const isTemporal = column !== undefined
                    && (compareTypes(column.type, types.DATE) || compareTypes(column.type, types.TIME));
                return !self.column && isTemporal && typeof value === "string"
                    ? normalize(column!, value)
                    : value;
            };
            a = adapt(a, left, right)!;
            b = adapt(b, right, left)!;

            if (typeof a !== typeof b) {
                throw new Error(`Não é possível comparar "${a}" com "${b}": tipos diferentes`);
            }
            return a < b ? -1 : a > b ? 1 : 0;
        }

        // Lógica de três valores do SQL
        function and(a: boolean | null, b: boolean | null): boolean | null {
            if (a === false || b === false) return false;
            return a === null || b === null ? null : true;
        }

        function or(a: boolean | null, b: boolean | null): boolean | null {
            if (a === true || b === true) return true;
            return a === null || b === null ? null : false;
        }

        function not(a: boolean | null): boolean | null {
            return a === null ? null : !a;
        }

        /** `%` aceita vários caracteres, `_` aceita um, e `\` torna o próximo literal. */
        function likeToRegex(pattern: string): RegExp {
            const escape = (c: string) => c.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
            let source = "";
            for (let i = 0; i < pattern.length; i++) {
                const c = pattern[i];
                if (c === "\\" && i + 1 < pattern.length) source += escape(pattern[++i]);
                else if (c === "%") source += "[\\s\\S]*";
                else if (c === "_") source += "[\\s\\S]";
                else source += escape(c);
            }
            return new RegExp(`^${source}$`, "i");
        }

        function has(object: object, name: string): boolean {
            return Object.prototype.hasOwnProperty.call(object, name);
        }

        /** Cria um nó da expressão a partir dos nós que ele utiliza. */
        function node(scope: Scope, key: string, children: Expr[], run: Expr["run"]): Expr {
            const covered = scope.cover !== undefined && scope.cover.has(key);
            return {
                key,
                run,
                aggregate: children.some(child => child.aggregate),
                loose: !covered && children.some(child => child.loose)
            };
        }

        /** Cria a expressão que lê uma coluna de uma das tabelas do escopo. */
        export function columnExpr(scope: Scope, source: number, name: string): Expr {
            const column = scope.sources[source].table.columns[name];
            const key = `c${source}.${JSON.stringify(name)}`;
            return {
                key,
                column,
                aggregate: false,
                loose: !(scope.cover !== undefined && scope.cover.has(key)),
                run: context => {
                    const row = context.rows[source];
                    return row ? normalize(column, row.values[name]) : null;
                }
            };
        }

        /** Calcula uma função de agregação. Valores NULL são ignorados. */
        function summarize(name: string, values: Value[]): Value {
            if (name === "COUNT") return values.length;
            if (values.length === 0) return null;
            if (name === "SUM" || name === "AVG") {
                const sum = values.reduce<number>((total, value) => total + toNumber(value), 0);
                return name === "SUM" ? sum : sum / values.length;
            }
            return values.reduce((best, value) =>
                (name === "MIN" ? value! < best! : value! > best!) ? value : best
            );
        }

        /**
         * Parser descendente recursivo. Da menor para a maior precedência:
         * OR, AND, NOT, comparações, + -, * / %, sinal, valores e parênteses.
         */
        class Parser {
            private index = 0;
            private insideAggregate = false;

            constructor(private tokens: Token[], private scope: Scope) { }

            parse(): Expr {
                const expr = this.parseOr();
                if (this.peek().type !== "end") this.fail("Operador esperado");
                return expr;
            }

            private peek(): Token {
                return this.tokens[this.index];
            }

            private next(): Token {
                const token = this.peek();
                if (token.type !== "end") this.index++;
                return token;
            }

            /** Consome o token atual se ele for um dos símbolos ou palavras informados. */
            private accept(...options: string[]): string | null {
                const token = this.peek();
                if (token.type !== "symbol" && token.type !== "name") return null;
                const text = token.text.toUpperCase();
                if (options.indexOf(text) === -1) return null;
                this.index++;
                return text;
            }

            private expect(option: string): void {
                if (!this.accept(option)) this.fail(`"${option}" esperado`);
            }

            private fail(message: string): never {
                const token = this.peek();
                throw new Error(`${message} na posição ${token.position} (encontrado: ${token.text})`);
            }

            private node(key: string, children: Expr[], run: Expr["run"]): Expr {
                return node(this.scope, key, children, run);
            }

            private literal(value: Value): Expr {
                return this.node(`v:${JSON.stringify(value)}`, [], () => value);
            }

            private parseOr(): Expr {
                let left = this.parseAnd();
                while (this.accept("OR")) {
                    const a = left, b = this.parseAnd();
                    left = this.node(`(${a.key} OR ${b.key})`, [a, b],
                        ctx => or(toBool(a.run(ctx)), toBool(b.run(ctx))));
                }
                return left;
            }

            private parseAnd(): Expr {
                let left = this.parseNot();
                while (this.accept("AND")) {
                    const a = left, b = this.parseNot();
                    left = this.node(`(${a.key} AND ${b.key})`, [a, b],
                        ctx => and(toBool(a.run(ctx)), toBool(b.run(ctx))));
                }
                return left;
            }

            private parseNot(): Expr {
                if (this.accept("NOT")) {
                    const inner = this.parseNot();
                    return this.node(`NOT(${inner.key})`, [inner], ctx => not(toBool(inner.run(ctx))));
                }
                return this.parsePredicate();
            }

            private parsePredicate(): Expr {
                const left = this.parseAdditive();

                let op = this.accept("=", "!=", "<>", "<", "<=", ">", ">=");
                if (op) {
                    if (op === "<>") op = "!=";
                    const right = this.parseAdditive();
                    return this.node(`(${left.key} ${op} ${right.key})`, [left, right], ctx => {
                        const result = compare(left, right, ctx);
                        if (result === null) return null;
                        switch (op) {
                            case "=": return result === 0;
                            case "<": return result < 0;
                            case "<=": return result <= 0;
                            case ">": return result > 0;
                            case ">=": return result >= 0;
                            default: return result !== 0;
                        }
                    });
                }

                if (this.accept("IS")) {
                    const negated = this.accept("NOT") !== null;
                    this.expect("NULL");
                    return this.node(`IS(${negated},${left.key})`, [left],
                        ctx => (left.run(ctx) === null) !== negated);
                }

                const negated = this.accept("NOT") !== null;
                let kind: string;
                let operands: Expr[];
                let test: (ctx: Context) => boolean | null;

                if (this.accept("BETWEEN")) {
                    // parseAdditive não consome o AND que separa os limites
                    const min = this.parseAdditive();
                    this.expect("AND");
                    const max = this.parseAdditive();
                    kind = "BETWEEN";
                    operands = [min, max];
                    test = ctx => {
                        const low = compare(left, min, ctx);
                        const high = compare(left, max, ctx);
                        return and(
                            low === null ? null : low >= 0,
                            high === null ? null : high <= 0
                        );
                    };
                } else if (this.accept("IN")) {
                    this.expect("(");
                    const items = this.parseList();
                    kind = "IN";
                    operands = items;
                    test = ctx => items.reduce<boolean | null>((found, item) => {
                        const result = compare(left, item, ctx);
                        return or(found, result === null ? null : result === 0);
                    }, false);
                } else if (this.accept("LIKE")) {
                    const pattern = this.parseAdditive();
                    kind = "LIKE";
                    operands = [pattern];
                    test = ctx => {
                        const value = left.run(ctx);
                        const like = pattern.run(ctx);
                        if (value === null || like === null) return null;
                        return likeToRegex(String(like)).test(String(value));
                    };
                } else {
                    if (negated) this.fail("BETWEEN, IN ou LIKE esperado");
                    return left;
                }

                const all = [left, ...operands];
                return this.node(`${kind}(${negated},${all.map(e => e.key).join(",")})`, all,
                    negated ? ctx => not(test(ctx)) : test);
            }

            /** Lê uma lista separada por vírgulas até o ")". */
            private parseList(): Expr[] {
                const items = [this.parseOr()];
                while (this.accept(",")) items.push(this.parseOr());
                this.expect(")");
                return items;
            }

            private parseAdditive(): Expr {
                let left = this.parseMultiplicative();
                let op: string | null;
                while ((op = this.accept("+", "-"))) {
                    left = this.arithmetic(op, left, this.parseMultiplicative());
                }
                return left;
            }

            private parseMultiplicative(): Expr {
                let left = this.parseUnary();
                let op: string | null;
                while ((op = this.accept("*", "/", "%"))) {
                    left = this.arithmetic(op, left, this.parseUnary());
                }
                return left;
            }

            private arithmetic(op: string, left: Expr, right: Expr): Expr {
                return this.node(`(${left.key} ${op} ${right.key})`, [left, right], ctx => {
                    const a = left.run(ctx);
                    const b = right.run(ctx);
                    if (a === null || b === null) return null;
                    const x = toNumber(a), y = toNumber(b);
                    switch (op) {
                        case "+": return x + y;
                        case "-": return x - y;
                        case "*": return x * y;
                        case "/": return y === 0 ? null : x / y;
                        default: return y === 0 ? null : x % y;
                    }
                });
            }

            private parseUnary(): Expr {
                const sign = this.accept("-", "+");
                if (!sign) return this.parsePrimary();
                const inner = this.parseUnary();
                return this.node(`${sign}(${inner.key})`, [inner], ctx => {
                    const value = inner.run(ctx);
                    if (value === null) return null;
                    return sign === "-" ? -toNumber(value) : toNumber(value);
                });
            }

            private parsePrimary(): Expr {
                if (this.accept("(")) {
                    const inner = this.parseOr();
                    this.expect(")");
                    return inner;
                }
                if (this.accept("NULL")) return this.literal(null);
                if (this.accept("TRUE")) return this.literal(true);
                if (this.accept("FALSE")) return this.literal(false);

                const token = this.peek();

                if (token.type === "number") {
                    this.next();
                    return this.literal(Number(token.text));
                }

                if (token.type === "string") {
                    this.next();
                    const quote = token.text[0];
                    return this.literal(token.text.slice(1, -1).split(quote + quote).join(quote));
                }

                if (token.type === "name" && RESERVED.indexOf(token.text.toUpperCase()) === -1) {
                    this.next();
                    if (this.accept("(")) return this.parseCall(token.text);
                    return this.parseColumn(token.text);
                }

                if (token.type === "quotedName") {
                    this.next();
                    return this.parseColumn(token.text.slice(1, -1));
                }

                return this.fail("Valor ou coluna esperado");
            }

            private parseCall(name: string): Expr {
                const key = name.toUpperCase();
                if (AGGREGATES.indexOf(key) !== -1) return this.parseAggregate(key);
                if (!has(functions, key)) {
                    throw new Error(`A função "${name}" não existe`);
                }
                const fn = functions[key];
                const args = this.accept(")") ? [] : this.parseList();
                if (args.length < fn.min || args.length > fn.max) {
                    throw new Error(`Quantidade inválida de argumentos para ${key}`);
                }
                return this.node(`${key}(${args.map(a => a.key).join(",")})`, args, ctx => {
                    const values = args.map(arg => arg.run(ctx));
                    if (!fn.acceptsNull && values.indexOf(null) !== -1) return null;
                    return fn.run(values);
                });
            }

            private parseAggregate(name: string): Expr {
                if (!this.scope.aggregates) {
                    throw new Error(`${name} não pode ser usado aqui (para filtrar grupos, use HAVING)`);
                }
                if (this.insideAggregate) {
                    throw new Error("Funções de agregação não podem ser aninhadas");
                }

                const distinct = this.accept("DISTINCT") !== null;
                let argument: Expr | null = null;

                if (name === "COUNT" && !distinct && this.accept("*")) {
                    this.expect(")");
                } else {
                    this.insideAggregate = true;
                    argument = this.parseOr();
                    this.insideAggregate = false;
                    this.expect(")");
                }

                const key = `${name}(${distinct},${argument ? argument.key : "*"})`;
                const covered = this.scope.cover !== undefined && this.scope.cover.has(key);

                return {
                    key,
                    aggregate: true,
                    loose: this.scope.strictAggregates === true && !covered,
                    column: argument && (name === "MIN" || name === "MAX") ? argument.column : undefined,
                    run: context => {
                        const group = context.group;
                        if (!group) throw new Error(`${name} exige um grupo de linhas`);
                        if (!argument) return group.length;
                        let values = group.map(item => argument!.run(item)).filter(v => v !== null);
                        if (distinct) values = Array.from(new Set(values));
                        return summarize(name, values);
                    }
                };
            }

            /** Resolve `coluna`, `tabela.coluna`, `schema.tabela.coluna` ou um apelido. */
            private parseColumn(first: string): Expr {
                const parts = [first];
                while (this.accept(".")) {
                    const token = this.next();
                    if (token.type !== "name" && token.type !== "quotedName") {
                        this.fail("Nome de coluna esperado");
                    }
                    parts.push(token.type === "name" ? token.text : token.text.slice(1, -1));
                }

                const name = parts.pop()!;
                const qualifier = parts.join(".");
                const full = qualifier ? `${qualifier}.${name}` : name;
                const matches: number[] = [];

                this.scope.sources.forEach((source, index) => {
                    if (qualifier && source.names.indexOf(qualifier) === -1) return;
                    if (has(source.table.columns, name)) matches.push(index);
                });

                if (matches.length > 1) {
                    throw new Error(`A coluna "${full}" é ambígua: informe a tabela ou o apelido`);
                }
                if (matches.length === 1) return columnExpr(this.scope, matches[0], name);

                const alias = qualifier ? undefined : (this.scope.aliases ?? []).filter(a => a.name === name)[0];
                if (alias) {
                    const covered = this.scope.cover !== undefined && this.scope.cover.has(alias.expr.key);
                    return { ...alias.expr, loose: covered ? false : alias.expr.loose };
                }
                throw new Error(`A coluna "${full}" não existe`);
            }
        }

        /** Interpreta os tokens de uma expressão dentro de um escopo. */
        export function parse(tokens: Token[], scope: Scope): Expr {
            const last = tokens[tokens.length - 1];
            const end: Token = {
                type: "end",
                text: "fim da expressão",
                position: last ? last.position + last.text.length : 1
            };
            const withEnd = last && last.type === "end" ? tokens : [...tokens, end];
            return new Parser(withEnd, scope).parse();
        }

        /**
         * Interpreta uma expressão uma única vez e retorna uma função que a calcula por linha.
         * @throws Error quando a expressão é inválida.
         */
        export function compile(table: Table, text: string): (row: Row) => Value {
            const expr = parse(tokenize(text), { sources: [{ names: [table.name], table }] });
            return row => expr.run({ rows: [row] });
        }

        /** Verifica se a linha satisfaz uma condição compilada. */
        export function isTrue(value: Value): boolean {
            return toBool(value) === true;
        }

        /**
         * Retorna os índices das linhas da tabela que satisfazem a condição.
         * @param table - Tabela consultada.
         * @param condition - Texto da condição, sem a palavra WHERE.
         * @throws Error quando a condição é inválida.
         */
        export function filter(table: Table, condition: string): number[] {
            const evaluate = compile(table, condition);
            const indexes: number[] = [];
            table.rows.forEach((row, index) => {
                if (isTrue(evaluate(row))) indexes.push(index);
            });
            return indexes;
        }
    }

    export namespace Select {
        export interface Result {
            columns: string[];
            rows: Where.Value[][];
        }

        type Token = Where.Token;
        type Expr = Where.Expr;
        type Context = Where.Context;
        type FindTable = (name: string) => Table;
        type Clauses = Record<string, Token[]>;

        interface Join {
            type: "INNER" | "LEFT" | "RIGHT" | "FULL" | "CROSS";
            condition: Token[] | null;
        }

        interface Item {
            tokens: Token[];
            alias: string | null;
            /** Preenchido para as colunas geradas por `*`. */
            star?: { source: number, column: string };
        }

        interface Order {
            tokens: Token[];
            direction: number;
            nullsFirst: boolean;
        }

        /** Cláusulas aceitas, na ordem em que devem aparecer. */
        const CLAUSES = ["SELECT", "FROM", "WHERE", "GROUP", "HAVING", "ORDER", "LIMIT", "OFFSET"];
        /** Palavras que iniciam um JOIN. */
        const JOIN_STARTS = ["JOIN", "INNER", "LEFT", "RIGHT", "FULL", "CROSS"];
        /** Palavras que não podem ser apelidos de tabela. */
        const JOIN_WORDS = JOIN_STARTS.concat("OUTER", "ON", "AS");
        /** Depois destas palavras, o próximo nome faz parte da expressão, e não é um apelido. */
        const OPERATOR_WORDS = ["AND", "OR", "NOT", "BETWEEN", "IN", "IS", "LIKE", "AS", "DISTINCT"];

        function word(token: Token | undefined): string {
            return token && token.type === "name" ? token.text.toUpperCase() : "";
        }

        function isName(token: Token | undefined): boolean {
            return token !== undefined && (token.type === "name" || token.type === "quotedName");
        }

        /** Retorna o nome ou texto de um token, sem aspas ou crases. */
        function unquote(token: Token): string {
            if (token.type === "name" || token.type === "number") return token.text;
            const quote = token.text[0];
            return token.text.slice(1, -1).split(quote + quote).join(quote);
        }

        /** Retorna o texto original coberto pelos tokens, preservando espaços e aspas. */
        function sourceOf(command: string, tokens: Token[]): string {
            const first = tokens[0];
            const last = tokens[tokens.length - 1];
            return command.slice(first.position - 1, last.position - 1 + last.text.length);
        }

        /** Divide os tokens nos pontos indicados que estão fora de parênteses. */
        function splitAt(tokens: Token[], isSeparator: (token: Token) => boolean): Token[][] {
            const parts: Token[][] = [[]];
            let depth = 0;
            for (const token of tokens) {
                if (token.text === "(") depth++;
                if (token.text === ")") depth--;
                if (depth === 0 && isSeparator(token)) parts.push([]);
                else parts[parts.length - 1].push(token);
            }
            return parts;
        }

        /** Divide uma lista nas vírgulas. */
        function splitList(tokens: Token[]): Token[][] {
            const items = splitAt(tokens, token => token.text === ",");
            if (items.some(item => item.length === 0)) {
                throw new Error("Item vazio na lista: verifique as vírgulas");
            }
            return items;
        }

        /** Separa um SELECT em cláusulas. */
        function splitClauses(tokens: Token[]): Clauses {
            const clauses: Clauses = {};
            let current: Token[] = [];
            let order = -1;
            let depth = 0;

            for (const token of tokens) {
                if (token.text === "(") depth++;
                if (token.text === ")") depth--;

                const keyword = word(token);
                const index = CLAUSES.indexOf(keyword);
                if (depth === 0 && index !== -1) {
                    if (index <= order) throw new Error(`Cláusula ${keyword} repetida ou fora de ordem`);
                    order = index;
                    current = clauses[keyword] = [];
                    continue;
                }

                if (order === -1) throw new Error("O comando deve começar com SELECT");
                current.push(token);
            }

            for (const name in clauses) {
                if (clauses[name].length === 0) throw new Error(`A cláusula ${name} está vazia`);
            }
            if (!clauses["SELECT"]) throw new Error("O comando deve começar com SELECT");
            if (!clauses["FROM"]) throw new Error("A cláusula FROM é obrigatória");
            return clauses;
        }

        /** Retorna os itens que vêm depois de BY em GROUP BY e ORDER BY. */
        function afterBy(tokens: Token[], clause: string): Token[][] {
            if (word(tokens[0]) !== "BY" || tokens.length < 2) {
                throw new Error(`Use ${clause} BY seguido de uma coluna ou expressão`);
            }
            return splitList(tokens.slice(1));
        }

        /** Lê a cláusula FROM, com as tabelas, os apelidos e os JOINs. */
        function parseFrom(tokens: Token[], findTable: FindTable): { sources: Where.Source[], joins: Join[] } {
            const sources: Where.Source[] = [];
            const joins: Join[] = [];
            let i = 0;

            const plain = (t: Token) => t.type === "quotedName" ? t.text.slice(1, -1) : t.text;

            const readSource = () => {
                if (!isName(tokens[i])) throw new Error("Nome de tabela esperado no FROM ou JOIN");
                let name = plain(tokens[i++]);
                let names = [name];
                if (tokens[i]?.text === ".") {
                    i++;
                    if (!isName(tokens[i])) throw new Error("Nome de tabela esperado depois do ponto");
                    const tableName = plain(tokens[i++]);
                    name = `${name}.${tableName}`;
                    names = [tableName, name];
                }

                const table = findTable(name);
                const hasAs = word(tokens[i]) === "AS";
                if (hasAs) i++;

                // Com apelido, as colunas passam a ser qualificadas apenas por ele
                if (isName(tokens[i]) && JOIN_WORDS.indexOf(word(tokens[i])) === -1) {
                    names = [plain(tokens[i++])];
                } else if (hasAs) {
                    throw new Error("Apelido esperado depois de AS");
                }

                if (sources.some(source => source.names.some(n => names.indexOf(n) !== -1))) {
                    throw new Error(`Nome de tabela repetido: "${names[0]}". Use um apelido diferente`);
                }
                sources.push({ names, table });
            };

            readSource();

            while (i < tokens.length) {
                let type: Join["type"] = "INNER";

                if (tokens[i].text === ",") {
                    i++;
                    type = "CROSS";
                } else {
                    const first = word(tokens[i]);
                    if (first === "LEFT" || first === "RIGHT" || first === "FULL") {
                        type = first;
                        i++;
                        if (word(tokens[i]) === "OUTER") i++;
                    } else if (first === "INNER" || first === "CROSS") {
                        type = first;
                        i++;
                    }
                    if (word(tokens[i]) !== "JOIN") {
                        throw new Error(`JOIN esperado, mas foi encontrado "${tokens[i]?.text ?? "fim do FROM"}"`);
                    }
                    i++;
                }

                readSource();

                if (type === "CROSS") {
                    joins.push({ type, condition: null });
                    continue;
                }

                if (word(tokens[i]) !== "ON") throw new Error("ON esperado depois da tabela do JOIN");
                i++;

                // A condição vai até o próximo JOIN ou vírgula fora de parênteses
                const condition: Token[] = [];
                let depth = 0;
                for (; i < tokens.length; i++) {
                    const token = tokens[i];
                    if (depth === 0 && (JOIN_STARTS.indexOf(word(token)) !== -1 || token.text === ",")) break;
                    if (token.text === "(") depth++;
                    if (token.text === ")") depth--;
                    condition.push(token);
                }
                if (condition.length === 0) throw new Error("Condição vazia no ON");
                joins.push({ type, condition });
            }

            return { sources, joins };
        }

        /** Combina as linhas das tabelas conforme os JOINs. */
        function joinRows(sources: Where.Source[], joins: Join[]): Context[] {
            // As condições são interpretadas antes, para que erros apareçam mesmo com tabelas vazias.
            // Cada ON só enxerga as tabelas citadas até aquele ponto.
            const conditions = joins.map((join, index) => join.condition
                ? Where.parse(join.condition, { sources: sources.slice(0, index + 2) })
                : null);

            let result: Context[] = sources[0].table.rows.map(row => ({ rows: [row] }));

            joins.forEach((join, index) => {
                const condition = conditions[index];
                const rightRows = sources[index + 1].table.rows;
                const matched = new Set<Row>();
                const combined: Context[] = [];

                for (const left of result) {
                    let found = false;
                    for (const row of rightRows) {
                        const context: Context = { rows: [...left.rows, row] };
                        if (condition && !Where.isTrue(condition.run(context))) continue;
                        combined.push(context);
                        matched.add(row);
                        found = true;
                    }
                    if (!found && (join.type === "LEFT" || join.type === "FULL")) {
                        combined.push({ rows: [...left.rows, null] });
                    }
                }

                if (join.type === "RIGHT" || join.type === "FULL") {
                    const empty = sources.slice(0, index + 1).map(() => null);
                    for (const row of rightRows) {
                        if (!matched.has(row)) combined.push({ rows: [...empty, row] });
                    }
                }

                result = combined;
            });

            return result;
        }

        /** Lê a lista do SELECT, expandindo `*` e separando os apelidos. */
        function parseItems(tokens: Token[], sources: Where.Source[]): Item[] {
            const items: Item[] = [];

            for (let item of splitList(tokens)) {
                const last = item[item.length - 1];

                // `*` ou `tabela.*`
                if (last.text === "*" && (item.length === 1 || item[item.length - 2].text === ".")) {
                    const qualifier = item.slice(0, -2).map(t => t.type === "quotedName" ? t.text.slice(1, -1) : t.text).join("");
                    const selected = sources
                        .map((source, index) => ({ source, index }))
                        .filter(s => !qualifier || s.source.names.indexOf(qualifier) !== -1);
                    if (selected.length === 0) throw new Error(`Tabela "${qualifier}" não está no FROM`);

                    for (const { source, index } of selected) {
                        for (const column in source.table.columns) {
                            // Prefixa o nome quando ele existe em mais de uma tabela selecionada
                            const repeated = selected.filter(s =>
                                Object.prototype.hasOwnProperty.call(s.source.table.columns, column)).length > 1;
                            items.push({
                                tokens: [],
                                alias: repeated ? `${source.names[0]}.${column}` : column,
                                star: { source: index, column }
                            });
                        }
                    }
                    continue;
                }

                let alias: string | null = null;
                const previous = item[item.length - 2];
                const canBeAlias = isName(last) || last.type === "string";

                if (word(previous) === "AS") {
                    if (!canBeAlias) throw new Error(`Apelido inválido: ${last.text}`);
                    alias = unquote(last);
                    item = item.slice(0, -2);
                    if (item.length === 0) throw new Error("Expressão esperada antes de AS");
                } else if (previous && canBeAlias
                    && OPERATOR_WORDS.concat("NULL", "TRUE", "FALSE").indexOf(word(last)) === -1
                    && OPERATOR_WORDS.indexOf(word(previous)) === -1
                    && (previous.type !== "symbol" || previous.text === ")")) {
                    // Apelido sem AS, como em `SELECT nome n`
                    alias = unquote(last);
                    item = item.slice(0, -1);
                }

                items.push({ tokens: item, alias });
            }

            return items;
        }

        /** Lê os itens do ORDER BY. NULL vem primeiro em ASC e por último em DESC, salvo indicação. */
        function parseOrders(tokens: Token[]): Order[] {
            return afterBy(tokens, "ORDER").map(item => {
                let nulls = "";
                if (word(item[item.length - 2]) === "NULLS") {
                    nulls = word(item[item.length - 1]);
                    if (nulls !== "FIRST" && nulls !== "LAST") throw new Error("Use NULLS FIRST ou NULLS LAST");
                    item = item.slice(0, -2);
                }
                const last = word(item[item.length - 1]);
                const direction = last === "DESC" ? -1 : 1;
                if (last === "ASC" || last === "DESC") item = item.slice(0, -1);
                if (item.length === 0) throw new Error("Coluna esperada no ORDER BY");
                return { tokens: item, direction, nullsFirst: nulls ? nulls === "FIRST" : direction === 1 };
            });
        }

        /** Converte a posição usada em `ORDER BY 2` no índice da coluna, ou -1 se não for posição. */
        function position(tokens: Token[], count: number): number {
            if (tokens.length !== 1 || tokens[0].type !== "number") return -1;
            const value = Number(tokens[0].text);
            if (!Number.isInteger(value) || value < 1 || value > count) {
                throw new Error(`Posição de coluna inválida: ${tokens[0].text}`);
            }
            return value - 1;
        }

        /** Lê um número inteiro não negativo de LIMIT ou OFFSET. */
        function parseCount(tokens: Token[] | undefined, name: string, fallback: number): number {
            if (!tokens) return fallback;
            if (tokens.length !== 1 || !/^\d+$/.test(tokens[0].text)) {
                throw new Error(`${name} deve ser um número inteiro não negativo`);
            }
            return Number(tokens[0].text);
        }

        /** Ordena pelos valores em `keys` e aplica OFFSET e LIMIT. */
        function sortAndSlice(results: { values: Where.Value[], keys: Where.Value[] }[],
            orders: Order[], clauses: Clauses): Where.Value[][] {
            const limit = parseCount(clauses["LIMIT"], "LIMIT", Infinity);
            const offset = parseCount(clauses["OFFSET"], "OFFSET", 0);

            results.sort((x, y) => {
                for (let i = 0; i < orders.length; i++) {
                    const a = x.keys[i], b = y.keys[i];
                    if (a === b) continue;
                    if (a === null) return orders[i].nullsFirst ? -1 : 1;
                    if (b === null) return orders[i].nullsFirst ? 1 : -1;
                    return (a < b ? -1 : 1) * orders[i].direction;
                }
                return 0;
            });

            return results.slice(offset, offset + limit).map(r => r.values);
        }

        /** Remove linhas repetidas. */
        function unique(rows: Where.Value[][]): Where.Value[][] {
            const seen = new Map<string, Where.Value[]>();
            for (const row of rows) seen.set(JSON.stringify(row), row);
            return Array.from(seen.values());
        }

        /** Executa um único SELECT, já separado em cláusulas. */
        function runSelect(command: string, clauses: Clauses, findTable: FindTable): Result {
            const { sources, joins } = parseFrom(clauses["FROM"], findTable);

            let selection = clauses["SELECT"];
            const distinct = word(selection[0]) === "DISTINCT";
            if (distinct) selection = selection.slice(1);
            if (selection.length === 0) throw new Error("Informe ao menos uma coluna");
            const items = parseItems(selection, sources);

            const parseItem = (item: Item, scope: Where.Scope): Expr => item.star
                ? Where.columnExpr(scope, item.star.source, item.star.column)
                : Where.parse(item.tokens, scope);

            const hasColumn = (name: string) =>
                sources.some(s => Object.prototype.hasOwnProperty.call(s.table.columns, name));

            // GROUP BY aceita expressões, apelidos do SELECT e posições
            const groups: Expr[] = !clauses["GROUP"] ? [] : afterBy(clauses["GROUP"], "GROUP").map(tokens => {
                let index = position(tokens, items.length);
                if (index === -1 && tokens.length === 1 && isName(tokens[0]) && !hasColumn(unquote(tokens[0]))) {
                    index = items.map(item => item.alias).indexOf(unquote(tokens[0]));
                }
                return index === -1
                    ? Where.parse(tokens, { sources })
                    : parseItem(items[index], { sources });
            });
            const cover = new Set(groups.map(group => group.key));

            const scope: Where.Scope = { sources, cover, aggregates: true };
            const outputs = items.map(item => parseItem(item, scope));
            const columns = items.map((item, i) => {
                if (item.alias !== null) return item.alias;
                // Uma referência simples como `u.nome` recebe o nome `nome`
                const last = item.tokens[item.tokens.length - 1];
                return outputs[i].column && isName(last) ? unquote(last) : sourceOf(command, item.tokens);
            });

            const aliases: { name: string, expr: Expr }[] = [];
            items.forEach((item, i) => {
                if (item.alias !== null) aliases.push({ name: item.alias, expr: outputs[i] });
            });
            const withAliases: Where.Scope = { ...scope, aliases };

            const having = clauses["HAVING"] ? Where.parse(clauses["HAVING"], withAliases) : null;

            const orders = clauses["ORDER"] ? parseOrders(clauses["ORDER"]) : [];
            const sorters = orders.map(order => {
                // Posição ou nome de uma coluna do resultado
                let output = position(order.tokens, outputs.length);
                if (output === -1 && order.tokens.length === 1 && isName(order.tokens[0])) {
                    output = columns.indexOf(unquote(order.tokens[0]));
                }
                if (output !== -1) return { output, expr: outputs[output] };

                const expr = Where.parse(order.tokens, withAliases);
                if (distinct) {
                    const check = Where.parse(order.tokens, {
                        sources, aliases, aggregates: true, strictAggregates: true,
                        cover: new Set(outputs.map(o => o.key))
                    });
                    if (check.loose) {
                        throw new Error("Com DISTINCT, o ORDER BY só pode usar colunas selecionadas");
                    }
                }
                return { output, expr };
            });

            const used = [...outputs, ...sorters.map(s => s.expr), ...(having ? [having] : [])];
            const grouped = groups.length > 0 || having !== null || used.some(expr => expr.aggregate);
            if (grouped && used.some(expr => expr.loose)) {
                throw new Error("Em consultas agrupadas, cada coluna deve estar no GROUP BY ou em uma função de agregação");
            }

            const condition = clauses["WHERE"] ? Where.parse(clauses["WHERE"], { sources }) : null;

            // Ordem de execução: FROM/JOIN, WHERE, GROUP BY, HAVING, SELECT, DISTINCT, ORDER BY, OFFSET e LIMIT
            let contexts = joinRows(sources, joins);
            if (condition) contexts = contexts.filter(c => Where.isTrue(condition.run(c)));

            if (grouped) {
                const buckets = new Map<string, Context[]>();
                // Sem GROUP BY existe sempre um grupo, mesmo sem nenhuma linha
                if (groups.length === 0) buckets.set("[]", []);
                for (const context of contexts) {
                    const key = JSON.stringify(groups.map(group => group.run(context)));
                    if (!buckets.has(key)) buckets.set(key, []);
                    buckets.get(key)!.push(context);
                }
                contexts = Array.from(buckets.values()).map(group => ({
                    rows: group.length > 0 ? group[0].rows : sources.map(() => null),
                    group
                }));
                if (having) contexts = contexts.filter(c => Where.isTrue(having.run(c)));
            }

            const seen = new Set<string>();
            const results: { values: Where.Value[], keys: Where.Value[] }[] = [];

            for (const context of contexts) {
                const values = outputs.map(expr => expr.run(context));
                if (distinct) {
                    const key = JSON.stringify(values);
                    if (seen.has(key)) continue;
                    seen.add(key);
                }
                const keys = sorters.map(s => s.output === -1 ? s.expr.run(context) : values[s.output]);
                results.push({ values, keys });
            }

            return { columns, rows: sortAndSlice(results, orders, clauses) };
        }

        /** Junta os resultados de um UNION e aplica o ORDER BY, LIMIT e OFFSET finais. */
        function runUnion(command: string, parts: Token[][], findTable: FindTable): Result {
            const all: boolean[] = [];
            const queries = parts.map((part, i) => {
                if (i > 0) {
                    all.push(word(part[0]) === "ALL");
                    if (all[i - 1]) part = part.slice(1);
                }
                return splitClauses(part);
            });

            const final = queries[queries.length - 1];
            if (queries.slice(0, -1).some(q => q["ORDER"] || q["LIMIT"] || q["OFFSET"])) {
                throw new Error("Em um UNION, ORDER BY, LIMIT e OFFSET só podem aparecer no final");
            }

            const results = queries.map(clauses => {
                const query: Clauses = { ...clauses };
                delete query["ORDER"];
                delete query["LIMIT"];
                delete query["OFFSET"];
                return runSelect(command, query, findTable);
            });

            const columns = results[0].columns;
            if (results.some(r => r.columns.length !== columns.length)) {
                throw new Error("Todos os SELECTs do UNION devem ter a mesma quantidade de colunas");
            }

            let rows = results[0].rows;
            for (let i = 1; i < results.length; i++) {
                rows = rows.concat(results[i].rows);
                if (!all[i - 1]) rows = unique(rows);
            }

            columns.forEach((name, i) => {
                const kinds = new Set(rows.map(r => r[i]).filter(v => v !== null).map(v => typeof v));
                if (kinds.size > 1) throw new Error(`UNION mistura tipos diferentes na coluna "${name}"`);
            });

            const orders = final["ORDER"] ? parseOrders(final["ORDER"]) : [];
            const indexes = orders.map(order => {
                let index = position(order.tokens, columns.length);
                if (index === -1 && order.tokens.length === 1) index = columns.indexOf(unquote(order.tokens[0]));
                if (index === -1) {
                    throw new Error("Em um UNION, o ORDER BY aceita apenas o nome ou a posição de uma coluna");
                }
                return index;
            });

            const keyed = rows.map(values => ({ values, keys: indexes.map(i => values[i]) }));
            return { columns, rows: sortAndSlice(keyed, orders, final) };
        }

        /**
         * Executa um comando SELECT.
         * @param command - Comando completo, sem o ponto e vírgula.
         * @param findTable - Localiza a tabela pelo nome; deve lançar erro se ela não existir.
         * @throws Error quando o comando é inválido.
         */
        export function run(command: string, findTable: FindTable): Result {
            const tokens = Where.tokenize(command).filter(token => token.type !== "end");
            const parts = splitAt(tokens, token => word(token) === "UNION");
            return parts.length === 1
                ? runSelect(command, splitClauses(tokens), findTable)
                : runUnion(command, parts, findTable);
        }

        /** Formata o resultado como uma tabela HTML. */
        export function format(result: Result): string[] {
            // Impede que textos do banco sejam interpretados como HTML
            const escape = (text: string) => text
                .replace(/&/g, "&amp;")
                .replace(/</g, "&lt;")
                .replace(/>/g, "&gt;")
                .replace(/"/g, "&quot;");

            const cell = (value: Where.Value) => {
                if (value === null) return `<td class="sql-null">NULL</td>`;
                const type = typeof value === "number" ? ` class="sql-number"` : "";
                return `<td${type}>${escape(String(value))}</td>`;
            };

            const head = result.columns.map((name, index) => `<th>${escape(name)}</th>`).join("");
            const body = result.rows.length > 0
                ? result.rows.map(row => `<tr>${row.map(cell).join("")}</tr>`).join("")
                : `<tr><td class="sql-empty" colspan="${result.columns.length}">Nenhuma linha encontrada</td></tr>`;

            return [
                `<div class="sql-result"><table><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table></div>`
            ];
        }
    }
}

/**
 * Guarda o histórico e o estado de uma sessão do terminal SQL.
 */
class TerminalSession {
    static sessionCount = 1;
    static historyIndex = 0;
    name: string;
    history: ITerminalEntry[];
    active: boolean;

    /**
     * Cria uma nova sessão de terminal.
     * @param name - Nome visível da sessão.
     */
    constructor(name: string) {
        this.name = name;
        this.history = [];
        this.active = true;
        TerminalSession.sessionCount++;
    }

    /**
     * Registra um comando e sua saída no histórico da sessão.
     * @param command - Comando executado.
     * @param output - Linhas produzidas pelo comando.
     * @param type - Categoria visual da saída.
     */
    createEntry(command: string, output: string[], type: "success" | "error" | "info") {
        this.history.push({ database: currentDatabase, command: command, output, type, timestamp: new Date() });
        this.updateTerminalUI();
    }

    /** Atualiza o histórico renderizado do terminal. */
    updateTerminalUI() {
        const terminalHistoryDiv = document.getElementById("terminal-history")!;
        terminalHistoryDiv.innerHTML = "";
        this.history.forEach(entry => {
            const entryElement = document.createElement("div");
            entryElement.classList.add("terminal-entry");
            entryElement.innerHTML = `
                <div class="terminal-command terminal-content-green"></div>
                <div class="command-output">
                    ${entry.output.map(line => `<p class="terminal-content-${entry.type === "success" ? "blue" : entry.type === "error" ? "red" : "gray"}">${line}</p>`).join('')}
                </div>
                <p class="command-timestamp terminal-content-gray">${entry.timestamp.toLocaleTimeString()}</p>
            `;
            terminalHistoryDiv.appendChild(entryElement);
            entryElement.querySelector(".terminal-command")!.textContent = `$ ${entry.command}`;
        });
        terminalHistoryDiv.scrollTop = terminalHistoryDiv.scrollHeight;
    }
}

/**
 * Centraliza as operações de criação, edição e remoção das estruturas do banco.
 */
class SGBDFunctions {
    /**
     * Registra uma database e a torna a selecionada.
     * @param database - Database a ser criada.
     */
    static createDatabase(database: DB.Database) {
        databases[database.name] = database;
        currentDatabase = database.name;
        currentSchema = null;
        currentTable = null;
        refreshUI();

        if (!isAutoSaveEnabled()) return;
        G.saveToLocalStorage("thifreBD", transformToJson);
        G.saveToSupabase("thifreBD_databases", transformToJson);
    }

    /**
     * Registra um schema na database atual.
     * @param schema - Schema a ser criado.
     */
    static createSchema(schema: DB.Schema) {
        databases[currentDatabase!]!.schemas[schema.name] = schema;
        currentSchema = schema.name;
        currentTable = null;
        refreshUI();
        if (!isAutoSaveEnabled()) return;
        G.saveToLocalStorage("thifreBD", transformToJson);
        G.saveToSupabase("thifreBD_databases", transformToJson);
    }

    /**
     * Adiciona uma tabela à database atual.
     * @param table - Tabela a ser criada.
     * @param schema - Nome do schema onde a tabela será criada.
     */
    static createTable(table: DB.Table, schema?: string) {
        const db = getCurrentDatabase()!;
        for (const columnName in table.columns) {
            table.indexes[columnName] = new Map();

            if (!table.columns[columnName].reference) continue;

            db.addForeignKeyReference({ schema: currentSchema!, table: table.name, column: columnName }, table.columns[columnName].reference!);
        }
        db.schemas[schema || currentSchema!].tables[table.name] = table;
        currentSchema = schema || currentSchema!;
        currentTable = table.name;
        refreshUI();
        if (!isAutoSaveEnabled()) return;
        G.saveToLocalStorage("thifreBD", transformToJson);;
        G.saveToSupabase("thifreBD_databases", transformToJson);
    }

    /**
     * Adiciona uma coluna a uma tabela existente.
     * @param tableName - Nome da tabela alvo.
     * @param column - Coluna a ser adicionada.
     */
    static addColumn(tableName: string, column: DB.Column, schema?: string) {
        let table: DB.Table;
        if (schema !== undefined) {
            table = getTable(tableName, schema)!
        } else {
            table = getTable(tableName)!

        }

        table.columns[column.name] = column;
        table.indexes[column.name] = new Map();

        const columnName = column.name;
        if (column.isAutoIncrement) {
            table.rows.forEach((row) => {
                row.values[columnName] = column.increment();
            });

            table.indexes[columnName] = new Map();
            table.rows.forEach((row, index) => {
                const value = row.values[columnName];
                table.indexes[columnName].set(value, [index]);
            });
        } else if (column.hasDefault) {
            table.rows.forEach((row) => {
                row.values[columnName] = column.defaultValue;
            });

            table.indexes[columnName] = new Map();
            table.rows.forEach((row, index) => {
                const value = row.values[columnName];
                table.indexes[columnName].set(value, (table.indexes[columnName].get(value) || []).concat(index));
            });
        } else if (column.isCurrentTimestamp) {
            table.rows.forEach((row) => {
                if (compareTypes(column.type, types.DATE))
                    row.values[columnName] = SQLDate.now();
                else if (compareTypes(column.type, types.TIME))
                    row.values[columnName] = SQLTime.now();
            });

            table.indexes[columnName] = new Map();
            table.rows.forEach((row, index) => {
                const value = row.values[columnName];
                table.indexes[columnName].set(value, (table.indexes[columnName].get(value) || []).concat(index));
            });
        } else {
            table.rows.forEach((row) => {
                row.values[columnName] = null;
            });

            table.indexes[columnName] = new Map();
            table.rows.forEach((row, index) => {
                const value = row.values[columnName];
                table.indexes[columnName].set(value, (table.indexes[columnName].get(value) || []).concat(index));
            });
        }

        if (column.reference) {
            getCurrentDatabase()!.addForeignKeyReference({ schema: currentSchema!, table: tableName, column: column.name }, column.reference);
        }

        refreshUI();
        if (!isAutoSaveEnabled()) return;
        G.saveToLocalStorage("thifreBD", transformToJson);;
        G.saveToSupabase("thifreBD_databases", transformToJson);
    }

    /**
     * Insere uma lista de linhas e atualiza os índices da tabela.
     * @param tableName - Nome da tabela alvo.
     * @param row - Dados da nova linha.
     * @param schemaName - Nome do schema onde a tabela está localizada (opcional).
     */
    static insertRows(tableName: string, rows: DB.Row[], schemaName?: string) {
        for (const row of rows) {
            let table;
            if (schemaName !== undefined) {
                table = getTable(tableName, schemaName)!;
            } else {
                table = getTable(tableName)!;
            }

            const rowIndex = table.rows.length;
            table.rows.push(row);

            for (const col in table.indexes) {
                const value = row.values[col];
                if (!table.indexes[col].has(value)) {
                    table.indexes[col].set(value, []);
                }
                table.indexes[col].get(value)!.push(rowIndex);
            }
        }
        refreshUI();
        if (!isAutoSaveEnabled()) return;
        G.saveToLocalStorage("thifreBD", transformToJson);;
        G.saveToSupabase("thifreBD_databases", transformToJson);
    }

    /**
     * Substitui uma linha existente e reconstrói os índices afetados.
     * @param tableName - Nome da tabela alvo.
     * @param oldRowIndex - Índice da linha antiga.
     * @param newRow - Novo conteúdo da linha.
     */
    static editRow(tableName: string, oldRowIndex: number, newRow: DB.Row, schemaName?: string) {
        let table;
        if (schemaName !== undefined) {
            table = getTable(tableName, schemaName)!;
        } else {
            table = getTable(tableName)!;
        }
        const oldRow = table.rows[oldRowIndex];

        for (const col in table.indexes) {
            const oldValue = oldRow.values[col];
            const indexMap = table.indexes[col];

            if (indexMap.has(oldValue)) {
                const arr = indexMap.get(oldValue)!;

                const pos = arr.indexOf(oldRowIndex);
                if (pos !== -1) arr.splice(pos, 1);

                if (arr.length === 0) {
                    indexMap.delete(oldValue);
                }
            }
        }

        table.rows[oldRowIndex] = newRow;

        for (const col in table.indexes) {
            const newValue = newRow.values[col];
            const indexMap = table.indexes[col];

            if (!indexMap.has(newValue)) {
                indexMap.set(newValue, []);
            }

            indexMap.get(newValue)!.push(oldRowIndex);
        }

        refreshUI();
        if (!isAutoSaveEnabled()) return;
        G.saveToLocalStorage("thifreBD", transformToJson);;
        G.saveToSupabase("thifreBD_databases", transformToJson);
    }

    static editRows(tableName: string, rowIndexes: number[], newRows: DB.Row[], schemaName?: string) {
        let table;
        if (schemaName !== undefined) {
            table = getTable(tableName, schemaName)!;
        } else {
            table = getTable(tableName)!;
        }
        for (let i = 0; i < rowIndexes.length; i++) {
            table.rows[rowIndexes[i]] = newRows[i];
        }
        table.remakeIndexes();
        refreshUI();
        if (!isAutoSaveEnabled()) return;
        G.saveToLocalStorage("thifreBD", transformToJson);;
        G.saveToSupabase("thifreBD_databases", transformToJson);
    }

    /**
     * Remove uma database do armazenamento em memória.
     * @param databaseName - Nome da database.
     */
    static dropDatabase(databaseName: string) {
        delete databases[databaseName];
        if (currentDatabase === databaseName) {
            currentDatabase = null;
            currentSchema = null;
            currentTable = null;
        }
        refreshUI();
        if (!isAutoSaveEnabled()) return;
        G.saveToLocalStorage("thifreBD", transformToJson);;
        G.saveToSupabase("thifreBD_databases", transformToJson);
    }

    /**
     * Remove um schema da database atual.
     * @param schemaName - Nome do schema a remover.
     */
    static dropSchema(schemaName: string) {
        const db = getCurrentDatabase()!;

        const schema = db.schemas[schemaName];

        for (const table of Object.values(schema.tables)) {
            for (const column of Object.values(table.columns)) {
                if (column.isForeignKey && column.reference) {
                    const columnToBeDeleted: TReference = {
                        schema: schemaName,
                        table: table.name,
                        column: column.name
                    };

                    db.removeForeignKeyReferenceInColumn(columnToBeDeleted, column.reference);
                }
            }
        }

        delete db.schemas[schemaName];

        if (currentSchema === schemaName) {
            currentSchema = null;
            currentTable = null;
        }

        refreshUI();

        if (!isAutoSaveEnabled()) return;

        G.saveToLocalStorage("thifreBD", transformToJson);;
        G.saveToSupabase("thifreBD_databases", transformToJson);
    }

    /**
     * Remove uma tabela e desfaz as chaves estrangeiras de saída.
     * @param tableName - Nome da tabela.
     */
    static dropTable(tableName: string, schemaName?: string) {
        const db = getCurrentDatabase()!;

        for (const columnName in getTable(tableName, schemaName)!.columns) {
            const column = getTable(tableName, schemaName)!.columns[columnName];
            if (column.isForeignKey && column.reference) {
                const columnToBeDeleted: TReference = {
                    schema: column.parent!.parent!.name,
                    table: column.parent!.name,
                    column: column.name
                };
                const reference = column.reference;
                db.removeForeignKeyReferenceInColumn(columnToBeDeleted, reference);
            }
        }

        if (schemaName !== undefined) {
            delete db.schemas[schemaName].tables[tableName];
        } else {
            delete db.schemas[currentSchema!].tables[tableName];
        }

        if (currentTable === tableName) {
            currentTable = null;
        }

        refreshUI();
        if (!isAutoSaveEnabled()) return;
        G.saveToLocalStorage("thifreBD", transformToJson);;
        G.saveToSupabase("thifreBD_databases", transformToJson);
    }

    /**
     * Remove uma coluna e limpa seus índices e dados.
     * @param tableName - Nome da tabela.
     * @param columnName - Nome da coluna.
     */
    static deleteColumn(tableName: string, columnName: string, schemaName?: string) {
        let table;
        if (schemaName !== undefined) {
            table = getTable(tableName, schemaName)!;
        } else {
            table = getTable(tableName)!;
        }

        table.indexes[columnName]?.clear();
        delete table.indexes[columnName];

        for (const row of table.rows) {
            delete row.values[columnName];
        }

        if (table.columns[columnName].isForeignKey) {
            const columnToBeDeleted: TReference = {
                schema: table.columns[columnName].parent!.parent!.name,
                table: table.columns[columnName].parent!.name,
                column: table.columns[columnName].name
            };
            const reference = table.columns[columnName].reference!;
            getCurrentDatabase()!.removeForeignKeyReferenceInColumn(columnToBeDeleted, reference);
        }

        delete table.columns[columnName];

        refreshUI();
        if (!isAutoSaveEnabled()) return;
        G.saveToLocalStorage("thifreBD", transformToJson);
        G.saveToSupabase("thifreBD_databases", transformToJson);
    }

    /**
     * Remove uma linha da tabela e atualiza os índices.
     * @param tableName Nome da tabela.
     * @param rowIndex Índice da linha a ser removida.
     * @param schemaName Nome do esquema (opcional).
     */
    static deleteRow(tableName: string, rowIndex: number, schemaName?: string) {
        let table;
        if (schemaName !== undefined) {
            table = getTable(tableName, schemaName)!;
        } else {
            table = getTable(tableName)!;
        }
        const row = table.rows[rowIndex];

        for (const col in table.indexes) {
            const value = row.values[col];
            const indexMap = table.indexes[col];

            if (!indexMap.has(value)) continue;

            const arr = indexMap.get(value)!;

            const pos = arr.indexOf(rowIndex);
            if (pos !== -1) arr.splice(pos, 1);

            if (arr.length === 0) {
                indexMap.delete(value);
            }
        }

        table.rows.splice(rowIndex, 1);

        for (const col in table.indexes) {
            const indexMap = table.indexes[col];

            for (const [value, arr] of indexMap.entries()) {
                for (let i = 0; i < arr.length; i++) {
                    if (arr[i] > rowIndex) {
                        arr[i]--;
                    }
                }
            }
        }
    }

    static deleteRows(tableName: string, rowIndexes: number[], schemaName?: string) {
        function deleteR(tableName: string, rowIndex: number, schemaName?: string) {
            let table;
            if (schemaName !== undefined) {
                table = getTable(tableName, schemaName)!;
            } else {
                table = getTable(tableName)!;
            }
            const row = table.rows[rowIndex];

            for (const col in table.indexes) {
                const value = row.values[col];
                const indexMap = table.indexes[col];

                if (!indexMap.has(value)) continue;

                const arr = indexMap.get(value)!;

                const pos = arr.indexOf(rowIndex);
                if (pos !== -1) arr.splice(pos, 1);

                if (arr.length === 0) {
                    indexMap.delete(value);
                }
            }

            table.rows.splice(rowIndex, 1);

            for (const col in table.indexes) {
                const indexMap = table.indexes[col];

                for (const [value, arr] of indexMap.entries()) {
                    for (let i = 0; i < arr.length; i++) {
                        if (arr[i] > rowIndex) {
                            arr[i]--;
                        }
                    }
                }
            }
        }

        for (let i = rowIndexes.length - 1; i >= 0; i--) {
            deleteR(tableName, rowIndexes[i], schemaName);
        }

        refreshUI();
        if (!isAutoSaveEnabled()) return;
        G.saveToLocalStorage("thifreBD", transformToJson);;
        G.saveToSupabase("thifreBD_databases", transformToJson);
    }

    /**
     * Renomeia uma database existente.
     * @param oldName - Nome atual da database.
     * @param newName - Novo nome da database.
     */
    static renameDatabase(oldName: string, newName: string) {
        const db = databases[oldName];
        if (!db) return;
        delete databases[oldName];
        db.name = newName;
        databases[newName] = db;
        currentDatabase = newName;

        refreshUI();
        if (!isAutoSaveEnabled()) return;
        G.saveToLocalStorage("thifreBD", transformToJson);;
        G.saveToSupabase("thifreBD_databases", transformToJson);
    }

    /**
     * Renomeia um schema da database atual.
     * @param oldName - Nome atual do schema.
     * @param newName - Novo nome do schema.
     */
    static renameSchema(oldName: string, newName: string) {
        const db = getCurrentDatabase()!;
        const s = db.schemas[oldName];
        if (!s) return;
        delete db.schemas[oldName];
        s.name = newName;
        db.schemas[newName] = s;
        currentSchema = newName;
        db.recreateForeignKeyMap();

        refreshUI();
        if (!isAutoSaveEnabled()) return;
        G.saveToLocalStorage("thifreBD", transformToJson);;
        G.saveToSupabase("thifreBD_databases", transformToJson);
    }

    /**
     * Renomeia uma tabela do schema selecionado.
     * @param oldName - Nome atual da tabela.
     * @param newName - Novo nome da tabela.
     * @param schemaName - Schema da tabela, quando diferente do selecionado.
     */
    static renameTable(oldName: string, newName: string, schemaName?: string) {
        const db = getCurrentDatabase()!;
        let schema: DB.Schema;
        let t: DB.Table;

        if (schemaName !== undefined) {
            schema = getCurrentDatabase()!.schemas[schemaName];
            t = getTable(oldName, schemaName)!;
        } else {
            schema = getCurrentSchema()!
            t = getTable(oldName)!;
        }
        const currentSchemaName = schema.name;

        for (const column of Object.values(t.columns)) {
            if (column.isForeignKey && column.reference?.table === oldName &&
                column.reference.schema === currentSchemaName) {
                column.reference.table = newName;
            }
        }

        for (const column of Object.values(t.columns)) {
            const oldReference: TReference = {
                schema: currentSchemaName,
                table: oldName,
                column: column.name
            };

            const references = db.getReferencesToColumn(oldReference);

            if (references.length === 0) continue;

            const newReference: TReference = {
                schema: currentSchemaName,
                table: newName,
                column: column.name
            };

            for (const reference of references) {
                db.removeForeignKeyReferenceInColumn(reference, oldReference);
                db.addForeignKeyReference(reference, newReference);
            }
        }

        delete schema.tables[oldName];
        t.name = newName;
        schema.tables[newName] = t;
        currentTable = newName;

        refreshUI();
        if (!isAutoSaveEnabled()) return;
        G.saveToLocalStorage("thifreBD", transformToJson);;
        G.saveToSupabase("thifreBD_databases", transformToJson);
    }

    static alterColumn(tableName: string, oldColumnName: string, newColumn: DB.Column, schemaName?: string) {
        /**
         * Converte um valor de célula para o tipo de coluna informado.
         * Usado ao alterar o tipo de uma coluna existente para adaptar os valores já presentes.
         * @param value - Valor atual da célula.
         * @param newType - Tipo de coluna destino.
         * @returns Valor convertido apropriado para `newType` ou o valor original quando não aplicável.
         */
        function convertRowValue(value: any, newType: DataTypes.DataType): any {
            if (!valueExists(value))
                return value;

            return newType.parse(value);
        }

        /** Serializa uma coluna ignorando o vínculo com sua tabela pai. */
        function transformColumnToJson(column: DB.Column): string {
            return JSON.stringify(column, (key, value) => {
                if (key === "parent") return undefined;

                return value;
            });
        }
        let table: DB.Table;
        if (schemaName !== undefined) {
            table = getTable(tableName, schemaName)!;
        } else {
            table = getTable(tableName)!;
        }
        const oldColumn = table.columns[oldColumnName];

        if (transformColumnToJson(oldColumn) === transformColumnToJson(newColumn)) return;

        newColumn.incrementCounter = oldColumn.incrementCounter;

        if (!oldColumn.isAutoIncrement && newColumn.isAutoIncrement) {
            newColumn.incrementCounter = table.rows.reduce((max, row) => {
                const value = Number(row.values[oldColumnName]);
                return Number.isFinite(value) ? Math.max(max, value) : max;
            }, 0) + 1;
        }

        if (oldColumnName !== newColumn.name) {

            for (const row of table.rows) {
                row.values[newColumn.name] = row.values[oldColumnName];
                delete row.values[oldColumnName];
            }

            table.indexes[newColumn.name] = table.indexes[oldColumnName];

            delete table.indexes[oldColumnName];
            delete table.columns[oldColumnName];
        }

        table.columns[newColumn.name] = newColumn;

        if (oldColumn.type !== newColumn.type) {
            for (const row of table.rows) {
                row.values[newColumn.name] = convertRowValue(row.values[newColumn.name], newColumn.type);
            }
        }

        if (oldColumn.type !== newColumn.type || oldColumnName !== newColumn.name) {
            table.remakeColumnIndex(newColumn.name);
        }

        refreshUI();
        if (!isAutoSaveEnabled()) return;
        G.saveToLocalStorage("thifreBD", transformToJson);;
        G.saveToSupabase("thifreBD_databases", transformToJson);
    }
}

class SQLTime {
    hours: number;
    minutes: number;
    seconds: number;

    /**
     * Cria um horário SQL.
     * @param hours - Horas do horário.
     * @param minutes - Minutos do horário.
     * @param seconds - Segundos do horário.
     */
    constructor(hours: number, minutes: number = 0, seconds: number = 0) {
        this.hours = hours;
        this.minutes = minutes;
        this.seconds = seconds;
    }

    /** Converte uma string no formato `HH:MM:SS` em horário SQL. */
    static fromString(value: string): SQLTime | null {

        const match = value.match(/^(\d{2}):(\d{2}):(\d{2})$/);

        if (!match)
            return null;

        const [, h, m, s] = match.map(Number);

        if (
            h < 0 || h > 23 ||
            m < 0 || m > 59 ||
            s < 0 || s > 59
        )
            return null;

        return new SQLTime(h, m, s);

    }

    /** Converte segundos desde meia-noite em horário SQL. */
    static fromNumber(value: number): SQLTime | null {
        if (!Number.isFinite(value))
            return null;

        value = Math.floor(value);

        if (value < 0 || value >= 24 * 60 * 60)
            return null;

        const hours = Math.floor(value / 3600);
        value %= 3600;

        const minutes = Math.floor(value / 60);
        const seconds = value % 60;

        return new SQLTime(hours, minutes, seconds);
    }

    /** Retorna o horário local atual. */
    static now(): SQLTime {
        const now = new Date();
        return new SQLTime(now.getHours(), now.getMinutes(), now.getSeconds());
    }

    /** Formata um horário SQL como `HH:MM:SS`. */
    static toString(time: SQLTime): string {
        if (!time) return "null";
        return [
            time.hours.toString().padStart(2, "0"),
            time.minutes.toString().padStart(2, "0"),
            time.seconds.toString().padStart(2, "0")
        ].join(":");
    }
}

class SQLDate {
    year: number;
    month: number;
    day: number;

    /**
     * Cria uma data SQL.
     * @param year - Ano da data.
     * @param month - Mês da data.
     * @param day - Dia da data.
     */
    constructor(year: number, month: number = 1, day: number = 1) {
        this.year = year;
        this.month = month;
        this.day = day;
    }

    /** Converte uma string no formato `AAAA-MM-DD` em data SQL. */
    static fromString(value: string): SQLDate | null {
        const match = value.match(/^(\d{4})-(\d{2})-(\d{2})$/);

        if (!match) return null;

        const [, y, m, d] = match.map(Number);

        if (y < 0 || m < 1 || m > 12) return null;

        const date = new Date(y, m - 1, d);

        if (date.getFullYear() !== y || date.getMonth() !== m - 1 || date.getDate() !== d) return null;

        return new SQLDate(y, m, d);
    }

    /** Converte um objeto `Date` em data SQL. */
    static fromDate(value: Date): SQLDate | null {
        let y = value.getFullYear();
        let m = value.getMonth() + 1;
        let d = value.getDate();

        return new SQLDate(y, m, d);
    }

    /** Retorna a data local atual. */
    static now(): SQLDate {
        const now = new Date();
        return new SQLDate(now.getFullYear(), now.getMonth() + 1, now.getDate());
    }

    /** Formata uma data SQL como `AAAA-MM-DD`. */
    static toString(date: SQLDate): string {
        if (!date) return "null";
        return [
            date.year.toString().padStart(4, "0"),
            date.month.toString().padStart(2, "0"),
            date.day.toString().padStart(2, "0")
        ].join("-");
    }
}

namespace DataTypes {
    export type TDataTypeAsString = "TEXT" | "INTEGER" | "FLOAT" | "BOOLEAN" | "DATE" | "TIME" | "ENUM" | "VARCHAR";
    export abstract class DataType {
        abstract readonly name: TDataTypeAsString;
        abstract readonly color: string;
        abstract validate(value: any): boolean;
        abstract parse(value: any): any | null;
    }

    /**
     * Cria uma instância de tipo de dados a partir do nome SQL.
     * @param type - Nome do tipo SQL.
     * @param enumValues - Valores permitidos para ENUM.
     * @param varcharLength - Tamanho máximo de VARCHAR.
     * @returns Instância correspondente ao tipo informado.
     */
    export function createDataTypeFromString(type: TDataTypeAsString, enumValues: string[] = [], varcharLength: number = 255): DataType {
        switch (type) {
            case "TEXT":
                return types.TEXT;
            case "INTEGER":
                return types.INTEGER;
            case "FLOAT":
                return types.FLOAT;
            case "BOOLEAN":
                return types.BOOLEAN;
            case "DATE":
                return types.DATE;
            case "TIME":
                return types.TIME;
            case "ENUM":
                return types.ENUM(enumValues);
            case "VARCHAR":
                return new VarcharType(varcharLength);
        }
    }

    export class TextType extends DataType {
        readonly name = "TEXT";
        readonly color = "green5";

        /** Verifica se o valor é texto. */
        validate(value: any): boolean {
            return typeof value === "string";
        }

        /** Converte um valor para texto. */
        parse(value: any): string | null {
            if (!valueExists(value)) {
                return null;
            }
            return String(value);
        }
    }

    export class IntegerType extends DataType {
        readonly name = "INTEGER";
        readonly color = "blue3";

        /** Verifica se o valor é um número inteiro. */
        validate(value: any): boolean {
            return typeof value === "number" && Number.isInteger(value);
        }

        /** Converte um valor para inteiro ou retorna `null` se inválido. */
        parse(value: any): number | null {
            const parsed = parseInt(value);
            return isNaN(parsed) ? null : parsed;
        }
    }

    export class FloatType extends DataType {
        readonly name = "FLOAT";
        readonly color = "cyan6";

        /** Verifica se o valor é um número finito. */
        validate(value: any): boolean {
            return typeof value === "number" && Number.isFinite(value);
        }

        /** Converte um valor para número de ponto flutuante. */
        parse(value: any): number | null {
            const parsed = parseFloat(value);
            return isNaN(parsed) ? null : parsed;
        }
    }

    export class BooleanType extends DataType {
        readonly name = "BOOLEAN";
        readonly color = "purple5";

        /** Verifica se o valor representa um booleano. */
        validate(value: any): boolean {
            value = typeof value === "string" ? value.trim().toLowerCase() : value;
            return value === true ||
                value === false ||
                value === "true" ||
                value === "false";
        }

        /** Converte um valor para booleano ou retorna `null` se inválido. */
        parse(value: any): boolean | null {
            value = typeof value === "string" ? value.trim() : value;
            if (value === true || (typeof value === "string" && value.toLowerCase() === "true"))
                return true;

            if (value === false || (typeof value === "string" && value.toLowerCase() === "false"))
                return false;

            return null;
        }
    }

    export class DateType extends DataType {
        readonly name = "DATE";
        readonly color = "orange5";

        /** Verifica se o valor representa uma data SQL válida. */
        validate(value: any): boolean {
            return value instanceof SQLDate || (typeof value === "string" && SQLDate.fromString(value) !== null);
        }

        /** Converte um valor para uma data SQL. */
        parse(value: any): SQLDate | null {
            if (value && typeof value === "object" && typeof value.year === "number" &&
                typeof value.month === "number" && typeof value.day === "number") {
                return new SQLDate(value.year, value.month, value.day);
            }

            if (typeof value !== "string")
                return null;

            return SQLDate.fromString(value);
        }
    }

    export class TimeType extends DataType {
        readonly name = "TIME";
        readonly color = "yellow4";

        /** Verifica se o valor representa um horário SQL válido. */
        validate(value: any): boolean {
            return value instanceof SQLTime || (typeof value === "string" && SQLTime.fromString(value) !== null)
                || (typeof value === "number" && SQLTime.fromNumber(value) !== null);
        }

        /** Converte um valor para um horário SQL. */
        parse(value: any): SQLTime | null {

            if (value && typeof value === "object" && typeof value.hours === "number" &&
                typeof value.minutes === "number" && typeof value.seconds === "number") {
                return new SQLTime(value.hours, value.minutes, value.seconds);
            }

            if (typeof value === "string")
                return SQLTime.fromString(value);
            else if (typeof value === "number")
                return SQLTime.fromNumber(value);

            return null;

        }

    }

    export class EnumType extends DataType {
        readonly name = "ENUM";
        readonly color = "pink5";
        private allowedValues: string[];

        /**
         * Cria um tipo ENUM com os valores permitidos.
         * @param allowedValues - Valores aceitos pelo enum.
         */
        constructor(allowedValues: string[]) {
            super();
            this.allowedValues = allowedValues;
        }

        /** Verifica se o valor pertence aos valores permitidos. */
        validate(value: any): boolean {
            return typeof value === "string" && this.allowedValues.includes(value);
        }

        /** Converte um valor para texto do enum. */
        parse(value: any): string | null {
            if (!valueExists(value)) {
                return null
            }
            return String(value);
        }

        /** Retorna os valores permitidos pelo enum. */
        getAllowedValues(): string[] {
            return this.allowedValues;
        }

        /** Atualiza os valores permitidos pelo enum. */
        setAllowedValues(newValues: string[]): void {
            this.allowedValues = newValues;
        }
    }

    export class VarcharType extends DataType {
        readonly name = "VARCHAR";
        readonly color = "green2";
        private maxLength: number;

        /**
         * Cria um tipo VARCHAR com limite de tamanho.
         * @param maxLength - Número máximo de caracteres.
         */
        constructor(maxLength: number) {
            super();
            this.maxLength = maxLength;
        }

        /** Verifica se o texto respeita o limite de tamanho. */
        validate(value: any): boolean {
            return typeof value === "string" && value.length <= this.maxLength;
        }

        /** Converte um valor para texto. */
        parse(value: any): string | null {
            if (!valueExists(value)) {
                return null;
            }
            return String(value);
        }

        /** Retorna o tamanho máximo configurado. */
        getMaxLength(): number {
            return this.maxLength;
        }

        /** Atualiza o tamanho máximo permitido. */
        setMaxLength(newLength: number): void {
            this.maxLength = newLength;
        }

    }

}

/**
 * Representa uma entrada registrada no histórico do terminal.
 */
interface ITerminalEntry {
    database: string | null;
    command: string;
    output: string[];
    type: "success" | "error" | "info";
    timestamp: Date;
}

interface IColumnInputs {
    columnName: string;
    columnType: DataTypes.DataType;
    isPrimaryKey: boolean;
    isForeignKey: boolean;
    isNotNull: boolean;
    isUnique: boolean;
    hasDefault: boolean;
    isAutoIncrement: boolean;
    isCurrentTimestamp: boolean;
    defaultValue: string;
    defaultBooleanValue: boolean;
    typeValues: string;
    referenceSchema: string;
    referenceTable: string;
    referenceColumn: string;
}

type TReference = { schema: string; table: string; column: string; };

let databases: Record<string, DB.Database> = {};
const databaseGroup = new DB.NodeGroup("Databases", [], () => { abrirFechar(false, "criacao-database"); });

const types = {
    INTEGER: new DataTypes.IntegerType(),
    FLOAT: new DataTypes.FloatType(),
    TEXT: new DataTypes.TextType(),
    BOOLEAN: new DataTypes.BooleanType(),
    DATE: new DataTypes.DateType(),
    TIME: new DataTypes.TimeType(),

    ENUM(values: string[]) {
        return new DataTypes.EnumType(values);
    },

    VARCHAR(length: number) {
        return new DataTypes.VarcharType(length);
    },
};

/**
 * Palavras reservadas SQL.
 */
const keyWords = [
    "primary", "key", "foreign", "not", "null", "unique", "default", "auto_increment", "where", "select",
    "from", "insert", "into", "values", "update", "set", "delete", "create", "table", "database", "use",
    "drop", "alter", "add", "column", "enum", "references", "on", "and", "or", "in", "is", "integer",
    "float", "text", "date", "time", "boolean", "varchar"
];

let currentDatabase: string | null = null;
let currentSchema: string | null = null;
let currentTable: string | null = null;
let terminalSessions: TerminalSession[] = [];
let currentTerminalSession: number = 0;

/** Retorna a database atualmente selecionada. */
function getCurrentDatabase(): DB.Database | null {
    return currentDatabase ? databases[currentDatabase] : null;
}

/** Retorna o schema atualmente selecionado. */
function getCurrentSchema(): DB.Schema | null {
    return currentDatabase && currentSchema ? getCurrentDatabase()!.schemas[currentSchema!] : null;
}

/** Retorna a tabela atualmente selecionada. */
function getCurrentTable(): DB.Table | null {
    return currentDatabase && currentSchema && currentTable ? getCurrentSchema()!.tables[currentTable] : null;
}

/**
 * Busca uma tabela pelo nome no schema selecionado ou informado.
 * @param tableName - Nome da tabela.
 * @param schemaName - Schema onde a busca será feita.
 * @returns Tabela encontrada ou `null`.
 */
function getTable(tableName: string, schemaName?: string): DB.Table | null {
    return currentDatabase && (schemaName || currentSchema) ? getCurrentDatabase()!.schemas[schemaName || currentSchema!].tables[tableName] || null : null;
}

//#endregion

// #region Interface functions

/** Cria uma database a partir dos dados preenchidos na interface. */
function createDatabaseInterface() {
    const databaseNameInput = document.getElementById("nome-database-input") as HTMLInputElement;
    const databaseName = databaseNameInput.value.trim();

    if (databaseName === "") {
        openNotifications("<p style='color: var(--red5)'>O nome da database não pode ser vazio.</p>");
        return;
    } else if (!isValidSQLName(databaseName)) {
        openNotifications("<p style='color: var(--red5)'>O nome da database não segue o padrão permitido.</p>");
        return;
    } else if (databases[databaseName]) {
        openNotifications("<p style='color: var(--red5)'>Já existe uma database com esse nome.</p>");
        return;
    }

    SGBDFunctions.createDatabase(new DB.Database(databaseName));
    databaseNameInput.value = "";
    openNotifications(`<p style='color: var(--green4)'>Database "${databaseName}" criada com sucesso!</p>`);
}

/** Cria um schema a partir dos dados preenchidos na interface. */
function createSchemaInterface() {
    const schemaNameInput = document.getElementById("nome-schema-input") as HTMLInputElement;
    const schemaName = schemaNameInput.value.trim();

    if (schemaName === "") {
        openNotifications("<p style='color: var(--red5)'>O nome da schema não pode ser vazio.</p>");
        return;
    } else if (currentDatabase === null) {
        openNotifications("<p style='color: var(--red5)'>Nenhuma database selecionada.</p>");
        return;
    } else if (!isValidSQLName(schemaName)) {
        openNotifications("<p style='color: var(--red5)'>O nome da schema não segue o padrão permitido.</p>");
        return;
    } else if (getCurrentDatabase()!.schemas[schemaName]) {
        openNotifications("<p style='color: var(--red5)'>Já existe um schema com esse nome.</p>");
        return;
    }

    SGBDFunctions.createSchema(new DB.Schema(schemaName, getCurrentDatabase()!));
    schemaNameInput.value = "";
    openNotifications(`<p style='color: var(--green4)'>Schema "${schemaName}" criada com sucesso!</p>`);
}

/** Cria uma tabela com as colunas preenchidas na interface. */
function createTableInterface() {
    const tableNameInput = document.getElementById("nome-tabela-input") as HTMLInputElement;
    const tableName = tableNameInput.value.trim();

    if (tableName === "") {
        openNotifications("<p style='color: var(--red5)'>O nome da tabela não pode ser vazio.</p>");
        return;
    }
    else if (!isValidSQLName(tableName)) {
        openNotifications("<p style='color: var(--red5)'>O nome da tabela não segue o padrão permitido.</p>");
        return;
    } else if (currentDatabase === null) {
        openNotifications("<p style='color: var(--red5)'>Nenhuma database selecionada.</p>");
        return;
    } else if (currentSchema === null) {
        openNotifications("<p style='color: var(--red5)'>Nenhuma schema selecionada.</p>");
        return;
    } else if (getTable(tableName)) {
        openNotifications("<p style='color: var(--red5)'>Já existe uma tabela com esse nome.</p>");
        return;
    }

    const table = new DB.Table(tableName, getCurrentSchema()!);
    const columnsUl = document.querySelector("#criacao-tabela ul")!;
    const parsedColumns = parseColumnsFromInputs(columnsUl.children, table.columns);
    if (parsedColumns === null) return;

    for (const column of parsedColumns) {
        table.columns[column.name] = column;
    }

    SGBDFunctions.createTable(table);
    columnsUl.innerHTML = "";
    createColumnCreationDiv(columnsUl as HTMLElement);
    tableNameInput.value = "";
    openNotifications(`<p style='color: var(--green5)'>Tabela "${tableName}" criada com sucesso!</p>`);
}

/** Adiciona à tabela selecionada as colunas preenchidas na interface. */
function addColumnsInterface() {
    if (currentDatabase === null) {
        openNotifications("<p style='color: var(--red5)'>Nenhuma database selecionada.</p>");
        return;
    } else if (currentTable === null) {
        openNotifications("<p style='color: var(--red5)'>Nenhuma tabela selecionada.</p>");
        return;
    }
    const columnsUl = document.querySelector("#adicionar-colunas ul#criacao-colunas-edit")!;
    const table = getTable(currentTable!)!;

    const columnsToAdd = parseColumnsFromInputs(columnsUl.children, table.columns);
    if (columnsToAdd === null) return;

    for (const column of columnsToAdd) {
        if (column.isNotNull && !column.hasDefault && !column.isAutoIncrement
            && !column.isCurrentTimestamp && table.rows.length >= 1) {
            openNotifications(`<p style='color: var(--red5)'>Não é possível adicionar a coluna "${column.name}" com NOT NULL sem valor padrão.</p>`);
            return;
        }

        if (column.isUnique && column.hasDefault) {
            if (table.rows.length > 1) {
                openNotifications(`<p style='color: var(--red5)'>Não é possível adicionar a coluna "${column.name}" com UNIQUE e valor padrão, pois já existem múltiplas linhas na tabela.</p>`);
                return;
            } else {
                const defaultValue = column.type.parse(column.defaultValue);
                if (table.indexes[column.name]?.has(defaultValue)) {
                    openNotifications(`<p style='color: var(--red5)'>Não é possível adicionar a coluna "${column.name}" com UNIQUE e valor padrão, pois o valor padrão já existe na tabela.</p>`);
                    return;
                }
            }
        }
    }

    for (const column of columnsToAdd) {
        SGBDFunctions.addColumn(table.name, column);
    }

    columnsUl.innerHTML = "";
    createColumnCreationDiv(columnsUl as HTMLElement);
    openNotifications(`<p style='color: var(--green5)'>Colunas adicionadas com sucesso!</p>`);
}

/** Insere na tabela selecionada uma linha preenchida na interface. */
function insertRowInterface() {
    if (currentDatabase === null) {
        openNotifications("<p style='color: var(--red5)'>Nenhuma database selecionada.</p>");
        return;
    } else if (currentSchema === null) {
        openNotifications("<p style='color: var(--red5)'>Nenhuma schema selecionada.</p>");
        return;
    } else if (currentTable === null) {
        openNotifications("<p style='color: var(--red5)'>Nenhuma tabela selecionada.</p>");
        return;
    } else if (Object.keys(getTable(currentTable!)!.columns).length === 0) {
        openNotifications("<p style='color: var(--red5)'>Não há colunas nessa tabela</p>");
        return;
    }
    let valuesBeforeIncrement: { column: string, value: number }[] = [];
    const table = getTable(currentTable!)!;
    const rowUl = document.querySelector("#inserir-linha ul#colunas-inserir-linha")!;
    const row: DB.Row = new DB.Row(getCurrentTable()!, {});
    for (const columnElement of rowUl.children) {
        const columnName = columnElement.querySelector("h3")!.textContent!;
        const column = table.columns[columnName];

        if (column.isAutoIncrement) {
            let valueBeforeIncrement = table.columns[columnName].increment();
            valuesBeforeIncrement.push({ column: columnName, value: valueBeforeIncrement });
            row.values[columnName] = valueBeforeIncrement;
            continue;
        }
        if (column.isCurrentTimestamp) {
            if (compareTypes(column.type, types.DATE)) {
                row.values[columnName] = SQLDate.now();
            } else if (compareTypes(column.type, types.TIME)) {
                row.values[columnName] = SQLTime.now();
            }
            continue;
        }

        let rawValue: string;
        if (compareTypes(column.type, types.BOOLEAN) || compareTypes(column.type, types.ENUM([]))) {
            rawValue = columnElement.querySelector(".custom-dropdown button")!.textContent!;
        } else {
            rawValue = (columnElement.querySelector("input") as HTMLInputElement).value.trim();
        }

        let value = null;

        if (rawValue === "") {
            if (column.hasDefault) {
                value = column.type.parse(column.defaultValue);
                if (column.isUnique && table.hasValue(columnName, value)) {
                    openNotifications(`<p style='color: var(--red5)'>O valor padrão já existe para a coluna "${columnName}".</p>`);
                    table.revertAutoIncrementValues(valuesBeforeIncrement);
                    return;
                }
                if (column.isForeignKey && value !== null) {
                    const referencedTable = getTable(column.reference!.table, column.reference!.schema)!;
                    if (!referencedTable.hasValue(column.reference!.column, value)) {
                        openNotifications(`<p style='color: var(--red5)'>O valor padrão da coluna "${columnName}" não existe em "${column.reference!.table}.${column.reference!.column}".</p>`);
                        table.revertAutoIncrementValues(valuesBeforeIncrement);
                        return;
                    }
                }
                row.values[columnName] = value;
                continue;
            }

            if (column.isNotNull) {
                openNotifications(`<p style='color: var(--red5)'>A coluna "${columnName}" não pode ser nula.</p>`);
                table.revertAutoIncrementValues(valuesBeforeIncrement);
                return;
            }
            row.values[columnName] = null;
            continue;
        }

        value = column.type.parse(rawValue);
        if (value === null) {
            openNotifications(`<p style='color: var(--red5)'>Valor inválido para a coluna "${columnName}".</p>`);
            table.revertAutoIncrementValues(valuesBeforeIncrement);
            return;
        }
        if (table.columns[columnName].isUnique && table.hasValue(columnName, value)) {
            let displayValue = value;
            if (compareTypes(column.type, types.DATE)) {
                displayValue = SQLDate.toString(value);
            } else if (compareTypes(column.type, types.TIME)) {
                displayValue = SQLTime.toString(value);
            }
            openNotifications(`<p style='color: var(--red5)'>O valor "${displayValue}" já existe para a coluna "${columnName}".</p>`);
            table.revertAutoIncrementValues(valuesBeforeIncrement);
            return;
        }

        if (!column.type.validate(value)) {
            openNotifications(`<p style='color: var(--red5)'>Valor inválido para a coluna "${columnName}".</p>`);
            table.revertAutoIncrementValues(valuesBeforeIncrement);
            return;
        }

        if (column.isForeignKey) {
            const referencedTable = getTable(column.reference!.table, column.reference!.schema)!;
            if (!referencedTable.hasValue(column.reference!.column, value)) {
                openNotifications(`<p style='color: var(--red5)'>O valor "${rawValue}" não existe em "${column.reference!.table}.${column.reference!.column}".</p>`);
                table.revertAutoIncrementValues(valuesBeforeIncrement);
                return;
            }
        }

        row.values[columnName] = value;
    }
    SGBDFunctions.insertRows(currentTable!, [row], currentSchema!);
    changeInsertRowMenu();
    openNotifications(`<p style='color: var(--green5)'>Linha inserida com sucesso!</p>`);
}

/**
 * Atualiza uma linha existente a partir do formulário de edição.
 * @param rowIndex - Índice da linha que será alterada.
 */
function editRowInterface(rowIndex: number) {
    if (Object.keys(getTable(currentTable!)!.columns).length === 0) {
        openNotifications("<p style='color: var(--red5)'>Não há colunas nessa tabela</p>");
        return;
    }

    const table = getTable(currentTable!)!;
    const rowUl = document.querySelector("#editar-linha ul#colunas-editar-linha")!;
    const row: DB.Row = new DB.Row(getCurrentTable()!, {});
    for (const columnElement of rowUl.children) {
        const columnName = columnElement.querySelector("h3")!.textContent!;
        const column = table.columns[columnName];

        if (column.isAutoIncrement) {
            row.values[columnName] = table.rows[rowIndex].values[columnName];;
            continue;
        }
        if (column.isCurrentTimestamp) {
            if (compareTypes(column.type, types.DATE)) {
                row.values[columnName] = SQLDate.now();
            } else if (compareTypes(column.type, types.TIME)) {
                row.values[columnName] = SQLTime.now();
            }
            continue;
        }

        let rawValue: string;
        if (compareTypes(column.type, types.BOOLEAN) || compareTypes(column.type, types.ENUM([]))) {
            rawValue = columnElement.querySelector(".custom-dropdown button")!.textContent!;
        } else {
            rawValue = (columnElement.querySelector("input") as HTMLInputElement).value.trim();
        }

        if (rawValue === "") {
            if (column.isNotNull) {
                openNotifications(`<p style='color: var(--red5)'>A coluna "${columnName}" não pode ser nula.</p>`);
                return;
            }
            const defaultValue = column.hasDefault ? column.type.parse(column.defaultValue) : null;
            if (defaultValue !== null) {
                if (column.isUnique && table.hasValue(columnName, defaultValue, rowIndex)) {
                    openNotifications(`<p style='color: var(--red5)'>O valor padrão já existe para a coluna "${columnName}".</p>`);
                    return;
                }
                if (column.isForeignKey) {
                    const referencedTable = getTable(column.reference!.table, column.reference!.schema)!;
                    if (!referencedTable.hasValue(column.reference!.column, defaultValue)) {
                        openNotifications(`<p style='color: var(--red5)'>O valor padrão da coluna "${columnName}" não existe em "${column.reference!.table}.${column.reference!.column}".</p>`);
                        return;
                    }
                }
            }
            row.values[columnName] = defaultValue;
            continue;
        }

        const value = column.type.parse(rawValue);
        if (value === null) {
            openNotifications(`<p style='color: var(--red5)'>Valor inválido para a coluna "${columnName}".</p>`);
            return;
        }

        if (column.isUnique && table.hasValue(columnName, value, rowIndex)) {
            openNotifications(`<p style='color: var(--red5)'>O valor "${rawValue}" já existe para a coluna "${columnName}".</p>`);
            return;
        }

        if (!column.type.validate(value)) {
            openNotifications(`<p style='color: var(--red5)'>Valor inválido para a coluna "${columnName}".</p>`);
            return;
        }

        if (column.isForeignKey) {
            const referencedTable = getTable(column.reference!.table, column.reference!.schema)!;
            if (!referencedTable.hasValue(column.reference!.column, value)) {
                openNotifications(`<p style='color: var(--red5)'>O valor "${rawValue}" não existe em "${column.reference!.table}.${column.reference!.column}".</p>`);
                return;
            }
        }

        row.values[columnName] = value;
    }

    // Impede alterar um valor usado por uma chave estrangeira
    const oldRow = table.rows[rowIndex];
    for (const columnName in row.values) {
        const column = table.columns[columnName];
        const oldValue = oldRow.values[columnName];
        if (comparableValue(column, oldValue) === comparableValue(column, row.values[columnName])) continue;

        const references = getCurrentDatabase()!.getReferencesToColumn({ schema: currentSchema!, table: currentTable!, column: columnName });
        const used = references.find(r => getTable(r.table, r.schema)!.hasValue(r.column, oldValue));
        if (used) {
            openNotifications(`<p style='color: var(--red5)'>Não é possível alterar "${columnName}": o valor é referenciado em "${used.table}.${used.column}".</p>`);
            return;
        }
    }
    row.name = oldRow.name;

    SGBDFunctions.editRow(currentTable!, rowIndex, row);
    changeEditRowMenu(rowIndex);
    openNotifications(`<p style='color: var(--green5)'>Linha editada com sucesso!</p>`);
}

/** Renomeia a database selecionada usando o campo da interface. */
function renameDatabaseInterface() {
    if (currentDatabase === null) {
        openNotifications("<p style='color: var(--red5)'>Nenhuma database selecionada.</p>");
        return;
    } else if (currentTable !== null) {
        openNotifications("<p style='color: var(--red5)'>Feche a tabela selecionada para renomear a database.</p>");
        return;
    }
    const databaseNameInput = document.getElementById("renomear-database-input") as HTMLInputElement;
    const newName = databaseNameInput.value.trim();
    if (newName === "") {
        openNotifications("<p style='color: var(--red5)'>O nome da database não pode ser vazio.</p>");
    } else if (databases[newName]) {
        openNotifications("<p style='color: var(--red5)'>Já existe uma database com esse nome.</p>");
    } else if (!isValidSQLName(newName)) {
        openNotifications("<p style='color: var(--red5)'>O nome da database não segue o padrão permitido.</p>");
    } else {
        SGBDFunctions.renameDatabase(currentDatabase!, newName);
        openNotifications("<p style='color: var(--green5)'>Database renomeada com sucesso!</p>");
    }
}

/** Renomeia o schema selecionado usando o campo da interface. */
function renameSchemaInterface() {
    if (currentDatabase === null) {
        openNotifications("<p style='color: var(--red5)'>Nenhuma database selecionada.</p>");
        return;
    } else if (currentSchema === null) {
        openNotifications("<p style='color: var(--red5)'>Nenhuma schema selecionada.</p>");
        return;
    }
    const schemaNameInput = document.getElementById("renomear-schema-input") as HTMLInputElement;
    const newName = schemaNameInput.value.trim().toLowerCase();
    if (newName === "") {
        openNotifications("<p style='color: var(--red5)'>O nome do schema não pode ser vazio.</p>");
    } else if (getCurrentDatabase()!.schemas[newName]) {
        openNotifications("<p style='color: var(--red5)'>Já existe um schema com esse nome.</p>");
    } else if (!isValidSQLName(newName)) {
        openNotifications("<p style='color: var(--red5)'>O nome do schema não segue o padrão permitido.</p>");
    } else {
        SGBDFunctions.renameSchema(currentSchema!, newName);
        openNotifications("<p style='color: var(--green5)'>Schema renomeado com sucesso!</p>");
    }

    refreshUI();
}

/** Renomeia a tabela selecionada usando o campo da interface. */
function renameTableInterface() {
    if (currentDatabase === null) {
        openNotifications("<p style='color: var(--red5)'>Nenhuma database selecionada.</p>");
        return;
    } else if (currentTable === null) {
        openNotifications("<p style='color: var(--red5)'>Nenhuma tabela selecionada.</p>");
        return;
    }
    const tableNameInput = document.getElementById("renomear-tabela-input") as HTMLInputElement;
    const newName = tableNameInput.value.trim().toLowerCase();
    if (newName === "") {
        openNotifications("<p style='color: var(--red5)'>O nome da tabela não pode ser vazio.</p>");
    } else if (getCurrentSchema()!.tables[newName]) {
        openNotifications("<p style='color: var(--red5)'>Já existe uma tabela com esse nome.</p>");
    } else if (!isValidSQLName(newName)) {
        openNotifications("<p style='color: var(--red5)'>O nome da tabela não segue o padrão permitido.</p>");
    } else {
        SGBDFunctions.renameTable(currentTable!, newName);
        openNotifications("<p style='color: var(--green5)'>Tabela renomeada com sucesso!</p>");
    }

    refreshUI();
}

/** Valida e aplica as alterações preenchidas para as colunas da tabela. */
function alterColumnsInterface() {
    const table = getCurrentTable()!;
    const columnsUl = document.getElementById("lista-colunas-existentes")!;
    let columnsToAlter = parseColumnsFromInputs(columnsUl.children, {});
    if (columnsToAlter === null) return;

    for (let i = 0; i < columnsToAlter.length; i++) {
        const newColumn = columnsToAlter[i];
        const columnDiv = columnsUl.children[i];
        const oldColumnName = columnDiv.getAttribute("column-name")!;

        if (oldColumnName !== newColumn.name && table.columns[newColumn.name]) {
            openNotifications("<p style='color: var(--red5)'>Já existe uma coluna com o nome " + newColumn.name + ".</p>");
            return;
        } else if (!isValidSQLName(newColumn.name)) {
            openNotifications("<p style='color: var(--red5)'>O nome da coluna " + newColumn.name + " não segue o padrão permitido.</p>");
            return;
        }

        if (newColumn.isNotNull) {
            if (!table.verifyNotNullConstraint([oldColumnName])) {
                openNotifications("<p style='color: var(--red5)'>Existem valores nulos na coluna " + oldColumnName + ".</p>");
                return;
            }
        }

        if (newColumn.isUnique) {
            if (!table.verifyUniqueConstraint([oldColumnName])) {
                openNotifications("<p style='color: var(--red5)'>Existem valores duplicados na coluna " + oldColumnName + ".</p>");
                return;
            }
        }

        if (!newColumn.isUnique && table.columns[oldColumnName].isUnique) {
            // Se a nova coluna não for única, mas a coluna original era única, precisamos verificar se há referências a ela.
            const references = getCurrentDatabase()!.getReferencesToColumn({ schema: currentSchema!, table: table.name, column: oldColumnName });
            if (references.length > 0) {
                openNotifications("<p style='color: var(--red5)'>Não é possível remover a restrição UNIQUE da coluna " + oldColumnName + " porque existem referências a ela: " + references.map((r) => r.column).join(", ") + "</p>");
                return;
            }
        }

        if (compareTypes(newColumn.type, types.VARCHAR(0))) {
            for (const row of table.rows) {
                const value = row.values[oldColumnName];
                if (!newColumn.type.validate(newColumn.type.parse(value))) {
                    openNotifications("<p style='color: var(--red5)'>Existem valores inválidos na coluna \"" + oldColumnName + "\". Tamanho máximo de caracteres: " + (newColumn.type as DataTypes.VarcharType).getMaxLength() + "</p>");
                    return;
                }
            }
        }

        if (!compareTypes(newColumn.type, table.columns[oldColumnName].type)) {
            for (const row of table.rows) {
                const value = row.values[oldColumnName];
                const valid = newColumn.type.validate(newColumn.type.parse(value));
                const parsedValue = newColumn.type.parse(value);
                if (!valid || parsedValue === null) {
                    openNotifications("<p style='color: var(--red5)'>Existem valores inválidos na coluna \"" + oldColumnName + "\".</p>");
                    return;
                }
            }
        }
    }

    for (let i = 0; i < columnsToAlter.length; i++) {
        const columnDiv = columnsUl.children[i];
        const newColumn = columnsToAlter[i];
        SGBDFunctions.alterColumn(currentTable!, columnDiv.getAttribute("column-name")!, newColumn);
    }
    openNotifications("<p style='color: var(--green5)'>Colunas alteradas com sucesso!</p>");
}

// Other interface 

/** Recria a árvore lateral e restaura os nós que estavam expandidos. */
function changeLeftSide() {
    /** Retorna o texto exibido no resumo de um nó da árvore. */
    function getDetailsLabel(details: HTMLDetailsElement): string {
        const summary = details.querySelector("summary");
        const label = summary?.querySelector("div > p")?.textContent?.trim();
        return label || "";
    }

    /** Monta o caminho hierárquico usado para identificar um nó. */
    function buildPath(parentPath: string, details: HTMLDetailsElement): string {
        const label = getDetailsLabel(details);
        return parentPath ? `${parentPath}/${label}` : label;
    }

    /** Salva os caminhos dos nós atualmente expandidos. */
    function saveExpanded(root: HTMLElement, parentPath: string, opened: Set<string>) {
        for (const child of Array.from(root.children)) {
            if (child.tagName !== "DETAILS") continue;

            const details = child as HTMLDetailsElement;
            const childPath = buildPath(parentPath, details);

            if (details.open) {
                opened.add(childPath);
            }

            saveExpanded(details, childPath, opened);
        }
    }

    /** Reabre os nós cujos caminhos foram salvos anteriormente. */
    function restoreExpanded(root: HTMLElement, parentPath: string, opened: Set<string>) {
        for (const child of Array.from(root.children)) {
            if (child.tagName !== "DETAILS") continue;

            const details = child as HTMLDetailsElement;
            const childPath = buildPath(parentPath, details);

            if (opened.has(childPath)) {
                details.open = true;
            }

            restoreExpanded(details, childPath, opened);
        }
    }

    databaseGroup.c = Object.values(databases);

    const leftSide = document.getElementById("esquerda")!;
    const previousTree = leftSide.querySelector("div#tree") as HTMLElement | null;
    const opened = new Set<string>();
    if (previousTree) {
        saveExpanded(previousTree, "", opened);
    }

    leftSide.innerHTML = "";
    const div = document.createElement("div");
    div.id = "tree";
    div.appendChild(databaseGroup.buildTree());
    leftSide.appendChild(div);

    restoreExpanded(div, "", opened);
}

/** Re-renderiza a tabela e as ações da tabela selecionada. */
function changeTabelaSelecionadaTabela() {
    if (currentDatabase === null) {
        document.getElementById("nenhuma-tabela-selecionada")!.style.display = "flex";
        document.getElementById("tabela-selecionada-tabela")!.style.display = "none";
        return;
    } else if (currentTable === null) {
        document.getElementById("nenhuma-tabela-selecionada")!.style.display = "flex";
        document.getElementById("tabela-selecionada-tabela")!.style.display = "none";
        return;
    }
    document.getElementById("nenhuma-tabela-selecionada")!.style.display = "none";
    const selectedTable = document.getElementById("tabela-selecionada-tabela")!;
    selectedTable.style.display = "flex";

    const table = getTable(currentTable!)!;

    let divLinha = document.createElement("div");
    divLinha.classList.add("linha-tabela");
    if (Object.keys(table.columns).length === 0) {
        divLinha.innerHTML = "<p style='color: var(--gray4)'>Nenhuma coluna</p>";
    }
    Object.values(table.columns).forEach((column) => {
        const divColuna = document.createElement("div");
        divColuna.innerHTML = `
            <p>${column.name}</p>
            <p>${column.type.name.toUpperCase()}${column.isPrimaryKey ? " • PK" : ""}${column.isForeignKey ? " • FK → " + column.reference?.table + ", " + column.reference?.column : ""}${column.isNotNull ? " • NOT NULL" : ""}${column.isUnique ? " • UNIQUE" : ""}${column.isAutoIncrement ? " • AUTO INCREMENT" : ""}${column.isCurrentTimestamp ? " • CURRENT_TIMESTAMP" : ""}</p>
        `;

        divColuna.onclick = function () {
            showHideTabelaSelecionadaLinhaColuna(true);
            changeTabelaSelecionadaLinhaColuna("column", undefined, column.name);
        }

        divLinha.appendChild(divColuna);
    });
    const headerActions = document.createElement("div");
    headerActions.innerHTML = `
    <p>Ações</p>
    <p>
        <button id="open-window-button">
            <svg viewBox="0 0 24 24" height="24px" width="24px" fill="currentcolor">
                <path d="M5,21q-0.83,0-1.41-0.59T3,19V5Q3,4.17 3.59,3.59T5,3h7V5H5V19H19V12h2v7q0,0.82-0.59,1.41T19,21H5Zm4.7-5.3L8.3,14.3L17.6,5H14V3h7v7H19V6.4L9.7,15.7Z"/>
            </svg>
        </button>
    </p>
    `;
    divLinha.appendChild(headerActions);

    document.getElementById("tabela-selecionada-tabela")!.innerHTML = "";
    document.getElementById("tabela-selecionada-tabela")!.appendChild(divLinha);

    document.getElementById("open-window-button")!.onclick = function () {
        const dashboard = document.getElementById("dashboard")!;
        const tabela = document.createElement("div");
        tabela.classList.add("tabela-selecionada-tabela", "window");

        const titleBar = document.createElement("caption");
        titleBar.classList.add("window-title-bar");

        const tableName = document.createElement("h3");
        tableName.textContent = table.name;

        const closeButton = document.createElement("button");
        closeButton.classList.add("close-window-button");
        closeButton.type = "button";
        closeButton.innerHTML = `
        <svg viewBox="0 0 24 24" height="24px" width="24px" fill="currentcolor">
            <path d="M6.4,19L5,17.6L10.6,12L5,6.4L6.4,5L12,10.6L17.6,5L19,6.4L13.4,12L19,17.6L17.6,19L12,13.4L6.4,19Z"/>
        </svg>`;
        closeButton.setAttribute("aria-label", "Fechar tabela");
        closeButton.addEventListener("mousedown", (event) => event.stopPropagation());
        closeButton.onclick = () => tabela.remove();

        titleBar.appendChild(tableName);
        titleBar.appendChild(closeButton);
        tabela.appendChild(titleBar);

        const header = document.createElement("div");
        header.classList.add("linha-tabela");

        for (const column of Object.values(table.columns)) {
            const headerColumn = document.createElement("div");

            const name = document.createElement("p");
            name.textContent = column.name;

            const details = document.createElement("p");
            details.textContent = `${column.type.name.toUpperCase()}${column.isPrimaryKey ? " • PK" : ""}${column.isForeignKey ? " • FK → " + column.reference?.table + ", " + column.reference?.column : ""}${column.isNotNull ? " • NOT NULL" : ""}${column.isUnique ? " • UNIQUE" : ""}${column.isAutoIncrement ? " • AUTO INCREMENT" : ""}${column.isCurrentTimestamp ? " • CURRENT_TIMESTAMP" : ""}`;

            headerColumn.appendChild(name);
            headerColumn.appendChild(details);
            header.appendChild(headerColumn);
        }

        tabela.appendChild(header);

        for (const row of table.rows) {
            const rowElement = document.createElement("div");
            rowElement.classList.add("linha-tabela");

            for (const column of Object.values(table.columns)) {
                const cell = document.createElement("div");
                let displayValue: any = row.values[column.name];

                if (compareTypes(column.type, types.DATE) && valueExists(displayValue)) {
                    displayValue = SQLDate.toString(displayValue);
                } else if (compareTypes(column.type, types.TIME) && valueExists(displayValue)) {
                    displayValue = SQLTime.toString(displayValue);
                }

                const value = document.createElement("p");
                value.textContent = displayValue == null ? "null" : String(displayValue);
                cell.appendChild(value);
                rowElement.appendChild(cell);
            }

            tabela.appendChild(rowElement);
        }

        dashboard.appendChild(tabela);
        G.mover(tabela);
    }

    table.rows.forEach((row, index) => {
        const divLinha = document.createElement("div");
        divLinha.classList.add("linha-tabela");
        Object.values(table.columns).forEach((column) => {
            const divCelula = document.createElement("div");
            let value: any = row.values[column.name];
            let displayValue: string = value;
            if (compareTypes(column.type, types.DATE) && valueExists(value)) {
                displayValue = SQLDate.toString(value);
            } else if (compareTypes(column.type, types.TIME) && valueExists(value)) {
                displayValue = SQLTime.toString(value);
            }

            divCelula.innerHTML = `<p>${displayValue}</p>`;
            divLinha.appendChild(divCelula);
        });
        const rowActions = document.createElement("div");
        rowActions.innerHTML = `
            <button onclick="thifrebd.abrirFechar(false, 'editar-linha'); thifrebd.changeEditRowMenu(${index})">
                <svg viewBox="0 -960 960 960" fill="currentcolor">
                    <path d="M200-200h57l391-391-57-57-391 391v57Zm-80 80v-170l528-527q12-11 26.5-17t30.5-6q16 0 31 6t26 18l55 56q12 11 17.5 26t5.5 30q0 16-5.5 30.5T817-647L290-120H120Zm640-584-56-56 56 56Zm-141 85-28-29 57 57-29-28Z"/>
                </svg>
            </button>
            <button onclick="thifrebd.abrirFechar(false, 'confirmar-deletar'); thifrebd.changeConfirmDeleteMenu('row', ${index}, undefined)">
                <svg viewBox="0 -960 960 960" fill="currentcolor">
                    <path d="M280-120q-33 0-56.5-23.5T200-200v-520h-40v-80h200v-40h240v40h200v80h-40v520q0 33-23.5 56.5T680-120H280Zm400-600H280v520h400v-520ZM360-280h80v-360h-80v360Zm160 0h80v-360h-80v360ZM280-720v520-520Z"/>
                </svg>
            </button>
        `;

        divLinha.onclick = function () {
            showHideTabelaSelecionadaLinhaColuna(true);
            changeTabelaSelecionadaLinhaColuna("row", index, undefined);
        }
        divLinha.appendChild(rowActions);

        document.getElementById("tabela-selecionada-tabela")!.appendChild(divLinha);
    });
}

/**
 * Converte os blocos de criação de colunas em instâncias de `Column`.
 * @param columns - Conjunto de blocos da interface.
 * @param existingColumns - Colunas já existentes para validação de nomes duplicados.
 * @returns Lista de colunas válidas ou `null` quando houver erro.
 */
function parseColumnsFromInputs(columns: HTMLCollection, existingColumns: Record<string, DB.Column>): DB.Column[] | null {
    const parsedColumns: DB.Column[] = [];
    const knownColumns = new Set(Object.keys(existingColumns));

    for (const columnDiv of columns) {
        const columnInputs = readColumnInputs(columnDiv as HTMLElement);
        const column = buildColumnFromInputs(columnInputs, knownColumns);
        if (column === null) return null;

        knownColumns.add(columnInputs.columnName);
        parsedColumns.push(column);
    }

    return parsedColumns;
}

/**
 * Lê os valores do formulário de coluna sem aplicar validações.
 * @param columnDiv - Bloco de formulário da coluna.
 * @returns Dados brutos da coluna.
 */
function readColumnInputs(columnDiv: HTMLElement): IColumnInputs {
    const columnNameInput = columnDiv.querySelector("input[type='text']") as HTMLInputElement;
    const columnTypeElement = columnDiv.querySelector(".custom-dropdown-trigger") as HTMLElement;
    const isPrimaryKey = columnDiv.querySelector(".primary-key") as HTMLInputElement;
    const isForeignKey = columnDiv.querySelector(".foreign-key") as HTMLInputElement;
    const isNotNull = columnDiv.querySelector(".not-null") as HTMLInputElement;
    const isUnique = columnDiv.querySelector(".unique") as HTMLInputElement;
    const hasDefault = columnDiv.querySelector(".default") as HTMLInputElement;
    const isAutoIncrement = columnDiv.querySelector(".auto-increment") as HTMLInputElement;
    const isCurrentTimestamp = columnDiv.querySelector(".auto-date") as HTMLInputElement;
    const defaultValueInput = columnDiv.querySelector(".default-input-text input") as HTMLInputElement | null;
    const defaultBooleanButton = columnDiv.querySelector(".default-input-text .custom-dropdown-trigger") as HTMLElement | null;
    const typeValuesInput = columnDiv.querySelector(".type-values input") as HTMLInputElement | null;
    const referenceSchemaElement = columnDiv.querySelector(".referencia .custom-dropdown:nth-child(2) .custom-dropdown-trigger") as HTMLElement | null;
    const referenceTableElement = columnDiv.querySelector(".referencia .custom-dropdown:nth-child(3) .custom-dropdown-trigger") as HTMLElement | null;
    const referenceColumnElement = columnDiv.querySelector(".referencia .custom-dropdown:nth-child(4) .custom-dropdown-trigger") as HTMLElement | null;

    return {
        columnName: columnNameInput.value.trim().toLowerCase(),
        columnType: DataTypes.createDataTypeFromString((columnTypeElement.textContent!.toUpperCase() as DataTypes.TDataTypeAsString)),
        isPrimaryKey: isPrimaryKey.checked,
        isForeignKey: isForeignKey.checked,
        isNotNull: isNotNull.checked,
        isUnique: isUnique.checked,
        hasDefault: hasDefault.checked,
        isAutoIncrement: isAutoIncrement.checked,
        isCurrentTimestamp: isCurrentTimestamp.checked,
        defaultValue: defaultValueInput?.value ?? "",
        defaultBooleanValue: defaultBooleanButton?.textContent.toLowerCase().trim() === "true",
        typeValues: typeValuesInput ? typeValuesInput.value.trim() : "",
        referenceSchema: referenceSchemaElement?.textContent ?? "",
        referenceTable: referenceTableElement?.textContent ?? "",
        referenceColumn: referenceColumnElement?.textContent ?? ""
    };
}

/**
 * Valida os dados de uma coluna e converte o resultado em `Column`.
 * @param columnInputs - Dados brutos lidos do formulário.
 * @param knownColumns - Nomes já utilizados no conjunto atual.
 * @returns Instância válida de `Column` ou `null` quando houver erro.
 */
function buildColumnFromInputs(columnInputs: IColumnInputs, knownColumns: Set<string>): DB.Column | null {
    if (columnInputs.columnName === "") {
        openNotifications("<p style='color: var(--red5)'>O nome da coluna não pode ser vazio.</p>");
        return null;
    } else if (knownColumns.has(columnInputs.columnName)) {
        openNotifications("<p style='color: var(--red5)'>Já existe uma coluna com esse nome.</p>");
        return null;
    } else if (!isValidSQLName(columnInputs.columnName)) {
        openNotifications("<p style='color: var(--red5)'>O nome da coluna não segue o padrão permitido.</p>");
        return null;
    }

    const column = new DB.Column(columnInputs.columnName, getCurrentTable()!, columnInputs.columnType,
        columnInputs.isPrimaryKey, columnInputs.isForeignKey, columnInputs.isNotNull,
        columnInputs.isUnique, columnInputs.isAutoIncrement, columnInputs.hasDefault,
        columnInputs.isCurrentTimestamp);

    if (compareTypes(column.type, types.ENUM([]))) {
        (column.type as DataTypes.EnumType).setAllowedValues(columnInputs.typeValues.split(",").map((value) => value.trim()));
    }

    if (compareTypes(column.type, types.VARCHAR(0))) {
        const varcharLength = parseInt(columnInputs.typeValues);
        if (isNaN(varcharLength) || varcharLength <= 0) {
            openNotifications("<p style='color: var(--red5)'>O tamanho do VARCHAR deve ser um número positivo.</p>");
            return null;
        }
        (column.type as DataTypes.VarcharType).setMaxLength(varcharLength);
    }

    if (column.isForeignKey) {
        if (columnInputs.referenceSchema === "Selecione um schema" || columnInputs.referenceTable === "Selecione uma tabela"
            || columnInputs.referenceColumn === "Selecione uma coluna") {
            openNotifications("<p style='color: var(--red5)'>Selecione o schema, a tabela e a coluna de referência para a chave estrangeira.</p>");
            return null;
        }

        if (getCurrentDatabase()!.schemas[columnInputs.referenceSchema].tables[columnInputs.referenceTable].columns[columnInputs.referenceColumn].type !== column.type) {
            openNotifications("<p style='color: var(--red5)'>O tipo da coluna de referência não corresponde ao tipo da coluna.</p>");
            return null;
        }

        column.reference = {
            schema: columnInputs.referenceSchema,
            table: columnInputs.referenceTable,
            column: columnInputs.referenceColumn
        };
    }

    if (columnInputs.hasDefault) {
        if (columnInputs.defaultValue.trim() === "" && !compareTypes(columnInputs.columnType, types.BOOLEAN)) {
            openNotifications("<p style='color: var(--red5)'>O valor padrão não pode ser vazio.</p>");
            return null;
        }

        column.defaultValue = columnInputs.columnType.parse(columnInputs.defaultValue);
        if (valueExists(columnInputs.defaultBooleanValue) && compareTypes(columnInputs.columnType, types.BOOLEAN)) {
            column.defaultValue = columnInputs.defaultBooleanValue;
        }

        if (!column.type.validate(column.defaultValue)) {
            openNotifications("<p style='color: var(--red5)'>O valor padrão não é válido para o tipo da coluna.</p>");
            return null;
        }
    }

    return column;
}

/**
 * Mostra ou oculta o painel de detalhe de linha ou coluna.
 * @param shouldShow - Define se o painel deve aparecer.
 */
function showHideTabelaSelecionadaLinhaColuna(shouldShow: boolean) {
    const tabelaSelecionadaLinhaColuna = document.getElementById("tabela-selecionada-linha-coluna")!;
    tabelaSelecionadaLinhaColuna.style.display = shouldShow ? "flex" : "none";
}

/**
 * Atualiza o painel de detalhes para uma linha ou coluna específica.
 * @param type - Tipo do detalhe a exibir.
 * @param rowIndex - Índice da linha, quando aplicável.
 * @param columnName - Nome da coluna, quando aplicável.
 */
function changeTabelaSelecionadaLinhaColuna(type: "row" | "column", rowIndex?: number, columnName?: string) {
    function createDisplayValue(value: any, columnType: DataTypes.DataType): string {
        let displayValue: string;
        if (compareTypes(columnType, types.DATE) && valueExists(value)) {
            displayValue = SQLDate.toString(value);
        } else if (compareTypes(columnType, types.TIME) && valueExists(value)) {
            displayValue = SQLTime.toString(value);
        } else {
            displayValue = String(value);
        }
        if (displayValue === "") displayValue = "null";
        return displayValue;
    }
    const tabelaSelecionadaLinhaColuna = document.getElementById("tabela-selecionada-linha-coluna")!;
    const header = tabelaSelecionadaLinhaColuna.querySelector("#tabela-selecionada-linha-coluna-header h3")!;
    header.textContent = type === "row" ? "Linha" : "Coluna";

    const lineColumnsNumber = tabelaSelecionadaLinhaColuna.querySelector("h4")!;
    lineColumnsNumber.textContent = type === "row" ? `${Object.keys(getTable(currentTable!)!.columns).length} colunas` : `${Object.keys(getTable(currentTable!)!.rows).length} linhas`;

    const ul = tabelaSelecionadaLinhaColuna.querySelector("ul")!;
    ul.innerHTML = "";
    if (type === "row") {
        for (const columnName in getTable(currentTable!)!.columns) {
            const div = document.createElement("div");
            const value = getTable(currentTable!)!.rows[rowIndex!].values[columnName];
            const columnType = getTable(currentTable!)!.columns[columnName].type;
            const displayValue = createDisplayValue(value, columnType);
            div.innerHTML = `
                <h5>${columnName} (${columnType.name})</h5>
                <p>${displayValue}</p>
            `;
            ul.appendChild(div);
        }
    } else {
        for (let i = 0; i < getTable(currentTable!)!.rows.length; i++) {
            const div = document.createElement("div");
            const value = getTable(currentTable!)!.rows[i].values[columnName!];
            const columnType = getTable(currentTable!)!.columns[columnName!].type;
            const displayValue = createDisplayValue(value, columnType);
            div.innerHTML = `
                <h5>Linha ${i + 1}</h5>
                <p>${displayValue}</p>
            `;
            ul.appendChild(div);
        }
    }
}

/**
 * Sincroniza todos os painéis e listas com o estado atual do banco.
 */
function refreshUI() {
    changeTabelaSelecionadaTabela();
    showHideTabelaSelecionadaLinhaColuna(false);
    changeLeftSide();
    refreshLogical();
}

// central menus

/**
 * Cria um bloco de formulário para configuração de uma coluna.
 * @param parent - Elemento pai que receberá o bloco.
 */
function createColumnCreationDiv(parent: HTMLElement) {
    const mainDiv = document.createElement("div");
    mainDiv.className = "outlined"

    // Input de nome da coluna
    const columnNameInput = document.createElement("input");
    columnNameInput.className = "menu-central-input";
    columnNameInput.type = "text";
    columnNameInput.placeholder = "Nome da coluna";
    mainDiv.appendChild(columnNameInput);

    // Dropdown customizado
    const customDropdown = document.createElement("div");
    customDropdown.className = "custom-dropdown";

    const dropdownButton = document.createElement("button");
    dropdownButton.className = "custom-dropdown-trigger";
    dropdownButton.textContent = "Text";
    dropdownButton.onclick = function () { openCustomDropdown(dropdownButton); };

    const dropdownMenu = document.createElement("ul");
    dropdownMenu.className = "custom-dropdown-menu";

    const options = ["Text", "Integer", "Float", "Boolean", "Date", "Time", "Enum", "Varchar"];
    options.forEach((option, index) => {
        const li = document.createElement("li");
        li.className = "custom-dropdown-option";
        if (index === 0) li.classList.add("custom-dropdown-option-selected");
        li.textContent = option;
        dropdownMenu.appendChild(li);
    });

    const hiddenInput = document.createElement("input");
    hiddenInput.type = "hidden";
    hiddenInput.name = "column-type";
    hiddenInput.value = "text";

    customDropdown.appendChild(dropdownButton);
    customDropdown.appendChild(dropdownMenu);
    customDropdown.appendChild(hiddenInput);
    mainDiv.appendChild(customDropdown);

    // Characteristics
    const characteristics = document.createElement("div");
    characteristics.className = "flex-wrap-div";

    const characteristicsList = [
        { className: "primary-key", name: "primary-key", label: "Primary key" },
        { className: "foreign-key", name: "foreign-key", label: "Foreign key" },
        { className: "not-null", name: "not-null", label: "Not null" },
        { className: "unique", name: "unique", label: "Unique" },
        { className: "default", name: "default", label: "Default" },
        { className: "auto-increment", name: "auto-increment", label: "Auto increment", hidden: true },
        { className: "auto-date", name: "auto-date", label: "Current timestamp", hidden: true },
        { className: "auto-time", name: "auto-time", label: "Current timestamp", hidden: true }
    ];

    characteristicsList.forEach((char) => {
        const label = document.createElement("label");
        label.classList.add("checkbox-div");
        if (char.hidden) label.style.display = "none";
        const checkbox = document.createElement("input");
        checkbox.type = "checkbox";
        checkbox.classList.add(char.className);
        checkbox.name = char.name;
        checkbox.onclick = function () { updateCharacteristics(mainDiv); };
        if (char.name === "default") {
            checkbox.onclick = function () { updateCharacteristics(mainDiv); updateDefaultInput(mainDiv); }
        }

        label.appendChild(checkbox);
        label.appendChild(document.createTextNode(char.label));
        characteristics.appendChild(label);
    });

    // Delete column button
    const deleteDiv = document.createElement("div");
    deleteDiv.className = "last-item-flex-wrap-div trash-icon";
    deleteDiv.innerHTML = `
    <svg viewBox="0 -960 960 960" fill="currentcolor">
        <path d="M280-120q-33 0-56.5-23.5T200-200v-520h-40v-80h200v-40h240v40h200v80h-40v520q0 33-23.5 56.5T680-120H280Zm400-600H280v520h400v-520ZM360-280h80v-360h-80v360Zm160 0h80v-360h-80v360ZM280-720v520-520Z"/>
    </svg>
    `;
    deleteDiv.onclick = function () { deleteColumnCreationDiv(deleteDiv); };
    characteristics.appendChild(deleteDiv);

    mainDiv.appendChild(characteristics);

    // Referência (FK)
    const referenciaDiv = document.createElement("div");
    referenciaDiv.classList.add("referencia", "post-characteristics");
    referenciaDiv.style.display = "none";

    const referenciaP = document.createElement("p");
    referenciaP.textContent = "Referência";
    referenciaDiv.appendChild(referenciaP);

    // Schema de referência

    const refSchemaCustomDropdown = document.createElement("div");
    refSchemaCustomDropdown.className = "custom-dropdown";

    const refSchemaButton = document.createElement("button");
    refSchemaButton.className = "custom-dropdown-trigger";
    refSchemaButton.textContent = "Selecione um schema";
    refSchemaButton.onclick = function () { openCustomDropdown(refSchemaButton); };

    const refSchemaMenu = document.createElement("ul");
    refSchemaMenu.className = "custom-dropdown-menu";

    const refSchemaHiddenInput = document.createElement("input");
    refSchemaHiddenInput.type = "hidden";
    refSchemaHiddenInput.name = "reference-schema";
    refSchemaHiddenInput.value = "text";

    refSchemaCustomDropdown.appendChild(refSchemaButton);
    refSchemaCustomDropdown.appendChild(refSchemaMenu);
    refSchemaCustomDropdown.appendChild(refSchemaHiddenInput);
    referenciaDiv.appendChild(refSchemaCustomDropdown);

    // Tabela de referência

    const refTableCustomDropdown = document.createElement("div");
    refTableCustomDropdown.className = "custom-dropdown";

    const refTableButton = document.createElement("button");
    refTableButton.className = "custom-dropdown-trigger";
    refTableButton.textContent = "Selecione uma tabela";
    refTableButton.onclick = function () { openCustomDropdown(refTableButton); };

    const refTableMenu = document.createElement("ul");
    refTableMenu.className = "custom-dropdown-menu";

    const refTableHiddenInput = document.createElement("input");
    refTableHiddenInput.type = "hidden";
    refTableHiddenInput.name = "reference-table";
    refTableHiddenInput.value = "text";

    refTableCustomDropdown.appendChild(refTableButton);
    refTableCustomDropdown.appendChild(refTableMenu);
    refTableCustomDropdown.appendChild(refTableHiddenInput);
    referenciaDiv.appendChild(refTableCustomDropdown);

    // Coluna de referência

    const refColumnCustomDropdown = document.createElement("div");
    refColumnCustomDropdown.className = "custom-dropdown";

    const refColumnButton = document.createElement("button");
    refColumnButton.className = "custom-dropdown-trigger";
    refColumnButton.textContent = "Selecione uma coluna";
    refColumnButton.onclick = function () { openCustomDropdown(refColumnButton); };

    const refColumnMenu = document.createElement("ul");
    refColumnMenu.className = "custom-dropdown-menu";

    const refColumnHiddenInput = document.createElement("input");
    refColumnHiddenInput.type = "hidden";
    refColumnHiddenInput.value = "text";

    refColumnCustomDropdown.appendChild(refColumnButton);
    refColumnCustomDropdown.appendChild(refColumnMenu);
    refColumnCustomDropdown.appendChild(refColumnHiddenInput);
    referenciaDiv.appendChild(refColumnCustomDropdown);

    mainDiv.appendChild(referenciaDiv);

    // Default input
    const defaultDiv = document.createElement("div");
    defaultDiv.classList.add("default-input-text", "post-characteristics");
    defaultDiv.style.display = "none";

    const defaultP = document.createElement("p");
    defaultP.textContent = "Default";
    defaultDiv.appendChild(defaultP);

    const defaultInput = document.createElement("input");
    defaultInput.type = "text";
    defaultInput.placeholder = "Valor padrão";
    defaultInput.classList.add("menu-central-input");
    defaultDiv.appendChild(defaultInput);

    mainDiv.appendChild(defaultDiv);

    // Type input
    const typeDiv = document.createElement("div");
    typeDiv.classList.add("type-values", "post-characteristics");
    typeDiv.style.display = "none";

    const typeP = document.createElement("p");
    typeP.textContent = "Valores do enum (separados por vírgula)";
    typeDiv.appendChild(typeP);

    const typeInput = document.createElement("input");
    typeInput.type = "text";
    typeInput.placeholder = "Valores separados por vírgula";
    typeInput.classList.add("menu-central-input");
    typeDiv.appendChild(typeInput);

    mainDiv.appendChild(typeDiv);

    parent.appendChild(mainDiv);
    updateCustomDropdowns();
}

/**
 * Remove um bloco de criação de coluna da interface.
 * @param button - Botão de remoção do bloco.
 */
function deleteColumnCreationDiv(button: HTMLElement) {
    const div = button.parentElement!.parentElement!;
    div.remove();
}

/** Cria um bloco visual para montar uma condição de busca. */
function createWhereConditionDiv() {
    const whereConditionsContainer = document.getElementById("where-conditions")!;
    const mainDiv = document.createElement("div");
    mainDiv.className = "outlined";
    whereConditionsContainer.appendChild(mainDiv);

    const topDiv = document.createElement("div");
    topDiv.className = "menu-central-justify-between";
    mainDiv.appendChild(topDiv);

    const columnsDropdown = document.createElement("div");
    columnsDropdown.className = "custom-dropdown";
    topDiv.appendChild(columnsDropdown);
    const columnsDropdownButton = document.createElement("button");
    columnsDropdownButton.className = "custom-dropdown-trigger";
    columnsDropdownButton.textContent = "Text";
    columnsDropdownButton.onclick = function () { openCustomDropdown(columnsDropdownButton); };
    columnsDropdown.appendChild(columnsDropdownButton);
    const columnsDropdownMenu = document.createElement("ul");
    columnsDropdownMenu.className = "custom-dropdown-menu";
    //adicionar as colunas
    columnsDropdown.appendChild(columnsDropdownMenu);

    const columnsHiddenInput = document.createElement("input");
    columnsHiddenInput.type = "hidden";
    columnsHiddenInput.name = "column";
    columnsDropdown.appendChild(columnsHiddenInput);

    const operatorDropdown = document.createElement("div");
    operatorDropdown.className = "custom-dropdown";
    topDiv.appendChild(operatorDropdown);
    const operatorDropdownButton = document.createElement("button");
    operatorDropdownButton.className = "custom-dropdown-trigger";
    operatorDropdownButton.textContent = "=";
    operatorDropdownButton.onclick = function () { openCustomDropdown(operatorDropdownButton); };
    operatorDropdown.appendChild(operatorDropdownButton);
    const operatorDropdownMenu = document.createElement("ul");
    operatorDropdownMenu.className = "custom-dropdown-menu";
    const options = ["=", "!=", ">", "<", ">=", "<="];
    options.forEach((option, index) => {
        const li = document.createElement("li");
        li.className = "custom-dropdown-option";
        if (index === 0) li.classList.add("custom-dropdown-option-selected");
        li.textContent = option;
        operatorDropdownMenu.appendChild(li);
    });
    operatorDropdown.appendChild(operatorDropdownMenu);
    const operatorHiddenInput = document.createElement("input");
    operatorHiddenInput.type = "hidden";
    operatorHiddenInput.name = "operator";
    operatorDropdown.appendChild(operatorHiddenInput);

    const bottomDiv = document.createElement("div");
    bottomDiv.className = "menu-central-justify-between";
    mainDiv.appendChild(bottomDiv);

    const valueInput = document.createElement("input");
    valueInput.type = "text";
    valueInput.placeholder = "Valor da condição";
    valueInput.className = "menu-central-input";
    bottomDiv.appendChild(valueInput);

    const deleteDiv = document.createElement("div");
    deleteDiv.className = "flex-wrap-div";
    deleteDiv.innerHTML = `
    <svg viewBox="0 -960 960 960" fill="currentcolor">
        <path d="M280-120q-33 0-56.5-23.5T200-200v-520h-40v-80h200v-40h240v40h200v80h-40v520q0 33-23.5 56.5T680-120H280Zm400-600H280v520h400v-520ZM360-280h80v-360h-80v360Zm160 0h80v-360h-80v360ZM280-720v520-520Z"/>
    </svg>
    `;
    deleteDiv.onclick = function () { mainDiv.remove(); };
    bottomDiv.appendChild(deleteDiv);

    updateCustomDropdowns();
}

/** Preenche o menu de configuração da database selecionada. */
function changeConfigurarDatabaseMenu() {
    const menu = document.getElementById("configurar-database")!;
    if (currentDatabase === null) {
        menu.querySelector("input")!.value = "";
        return;
    }
    menu.querySelector("input")!.value = currentDatabase;
}

/** Preenche o menu de configuração do schema selecionado. */
function changeConfigurarSchemaMenu() {
    const menu = document.getElementById("configurar-schema")!;
    if (currentDatabase === null || currentSchema === null) {
        menu.querySelector("input")!.value = "";
        return;
    }
    menu.querySelector("input")!.value = currentSchema;
}

/**
 * Atualiza o campo do menu de configuração de tabela.
 */
function changeConfigurarTabelaMenu() {
    const menu = document.getElementById("configurar-tabela")!;
    if (currentDatabase === null || currentSchema === null || currentTable === null) {
        menu.querySelector("input")!.value = "";
        return;
    }

    menu.querySelector("input")!.value = currentTable;
}

/** Recria o menu de edição das colunas da tabela atual. */
function changeEditColumnsMenu(column?: DB.Column) {
    if (currentDatabase === null) return;
    const menu = document.getElementById("lista-colunas-existentes")!;
    menu.innerHTML = "";
    if (currentTable === null) {
        menu.innerHTML = "<p>Crie uma tabela para mostrar as colunas existentes</p>";
        return;
    } else if (Object.keys(getTable(currentTable!)!.columns).length === 0) {
        menu.innerHTML = "<p>Não há colunas nessa tabela</p>";
        return;
    }

    function createColumnDiv(column: DB.Column) {
        const mainDiv = document.createElement("div");
        mainDiv.className = "outlined"
        mainDiv.setAttribute("column-name", column.name);

        // Input de nome da coluna
        const columnNameInput = document.createElement("input");
        columnNameInput.className = "menu-central-input";
        columnNameInput.type = "text";
        columnNameInput.placeholder = "Nome da coluna";
        columnNameInput.value = column.name;
        mainDiv.appendChild(columnNameInput);

        // Dropdown customizado
        const customDropdown = document.createElement("div");
        customDropdown.className = "custom-dropdown";

        const dropdownButton = document.createElement("button");
        dropdownButton.className = "custom-dropdown-trigger";
        dropdownButton.textContent = column.type.name;
        dropdownButton.onclick = function () { openCustomDropdown(dropdownButton); };

        const dropdownMenu = document.createElement("ul");
        dropdownMenu.className = "custom-dropdown-menu";
        const allowedConversions: Record<DataTypes.TDataTypeAsString, string[]> = {
            "TEXT": ["Text", "Integer", "Float", "Boolean", "Date", "Time", "Varchar"],
            "INTEGER": ["Text", "Integer", "Float", "Boolean", "Date", "Time", "Varchar"],
            "FLOAT": ["Text", "Integer", "Float", "Boolean", "Date", "Time", "Varchar"],
            "BOOLEAN": ["Text", "Integer", "Float", "Boolean", "Varchar"],
            "DATE": ["Text", "Date", "Varchar"],
            "TIME": ["Text", "Integer", "Float", "Time", "Varchar"],
            "ENUM": ["text", "Enum", "Varchar"],
            "VARCHAR": ["Text", "Integer", "Float", "Boolean", "Date", "Time", "Varchar"]
        };

        let options = allowedConversions[column.type.name];
        options.forEach((option) => {
            const li = document.createElement("li");
            li.className = "custom-dropdown-option";
            if (option.toLowerCase() === column.type.name.toLowerCase()) li.classList.add("custom-dropdown-option-selected");
            li.textContent = option;
            dropdownMenu.appendChild(li);
        });

        const hiddenInput = document.createElement("input");
        hiddenInput.type = "hidden";
        hiddenInput.name = "column-type";
        hiddenInput.value = "text";

        customDropdown.appendChild(dropdownButton);
        customDropdown.appendChild(dropdownMenu);
        customDropdown.appendChild(hiddenInput);
        mainDiv.appendChild(customDropdown);

        // Characteristics
        const characteristics = document.createElement("div");
        characteristics.className = "flex-wrap-div";

        const characteristicsList = [
            { className: "primary-key", name: "primary-key", label: "Primary key" },
            { className: "foreign-key", name: "foreign-key", label: "Foreign key" },
            { className: "not-null", name: "not-null", label: "Not null" },
            { className: "unique", name: "unique", label: "Unique" },
            { className: "default", name: "default", label: "Default" },
            { className: "auto-increment", name: "auto-increment", label: "Auto increment", hidden: true },
            { className: "auto-date", name: "auto-date", label: "Current timestamp", hidden: true },
            { className: "auto-time", name: "auto-time", label: "Current timestamp", hidden: true }
        ];

        characteristicsList.forEach((char) => {
            const label = document.createElement("label");
            label.classList.add("checkbox-div");
            if (char.hidden) label.style.display = "none";
            const checkbox = document.createElement("input");
            checkbox.type = "checkbox";
            checkbox.classList.add(char.className);
            checkbox.name = char.name;
            checkbox.onclick = function () { updateCharacteristics(mainDiv); };
            if (char.name === "default") {
                checkbox.onclick = function () { updateCharacteristics(mainDiv); updateDefaultInput(mainDiv); }
            }

            checkbox.checked =
                (char.className === "primary-key" && column.isPrimaryKey) ||
                (char.className === "foreign-key" && column.isForeignKey) ||
                (char.className === "not-null" && column.isNotNull) ||
                (char.className === "unique" && column.isUnique) ||
                (char.className === "default" && column.hasDefault) ||
                (char.className === "auto-increment" && column.isAutoIncrement) ||
                ((char.className === "auto-date" || char.className === "auto-time") && column.isCurrentTimestamp);

            label.appendChild(checkbox);
            label.appendChild(document.createTextNode(char.label));
            characteristics.appendChild(label);
        });

        // Delete column button
        const deleteDiv = document.createElement("div");
        deleteDiv.className = "last-item-flex-wrap-div trash-icon";
        deleteDiv.innerHTML = `
        <svg viewBox="0 -960 960 960"fill="currentcolor">
            <path d="M280-120q-33 0-56.5-23.5T200-200v-520h-40v-80h200v-40h240v40h200v80h-40v520q0 33-23.5 56.5T680-120H280Zm400-600H280v520h400v-520ZM360-280h80v-360h-80v360Zm160 0h80v-360h-80v360ZM280-720v520-520Z"/>
        </svg>
        `;
        deleteDiv.onclick = function () {
            abrirFechar(false, 'confirmar-deletar');
            changeConfirmDeleteMenu('column', undefined, column.name);
        };
        characteristics.appendChild(deleteDiv);

        mainDiv.appendChild(characteristics);

        // Referência (FK)
        const referenciaDiv = document.createElement("div");
        referenciaDiv.classList.add("referencia", "post-characteristics");
        referenciaDiv.style.display = "none";

        const referenciaP = document.createElement("p");
        referenciaP.textContent = "Referência";
        referenciaDiv.appendChild(referenciaP);

        // Schema de referência

        const refSchemaCustomDropdown = document.createElement("div");
        refSchemaCustomDropdown.className = "custom-dropdown";

        const refSchemaButton = document.createElement("button");
        refSchemaButton.className = "custom-dropdown-trigger";
        refSchemaButton.textContent = "Selecione um schema";
        refSchemaButton.onclick = function () { openCustomDropdown(refSchemaButton); };

        const refSchemaMenu = document.createElement("ul");
        refSchemaMenu.className = "custom-dropdown-menu";

        const refSchemaHiddenInput = document.createElement("input");
        refSchemaHiddenInput.type = "hidden";
        refSchemaHiddenInput.name = "reference-schema";
        refSchemaHiddenInput.value = "text";

        refSchemaCustomDropdown.appendChild(refSchemaButton);
        refSchemaCustomDropdown.appendChild(refSchemaMenu);
        refSchemaCustomDropdown.appendChild(refSchemaHiddenInput);
        referenciaDiv.appendChild(refSchemaCustomDropdown);

        // Tabela de referência

        const refTableCustomDropdown = document.createElement("div");
        refTableCustomDropdown.className = "custom-dropdown";

        const refTableButton = document.createElement("button");
        refTableButton.className = "custom-dropdown-trigger";
        refTableButton.textContent = "Selecione uma tabela";
        refTableButton.onclick = function () { openCustomDropdown(refTableButton); };

        const refTableMenu = document.createElement("ul");
        refTableMenu.className = "custom-dropdown-menu";

        const refTableHiddenInput = document.createElement("input");
        refTableHiddenInput.type = "hidden";
        refTableHiddenInput.name = "reference-table";
        refTableHiddenInput.value = "text";

        refTableCustomDropdown.appendChild(refTableButton);
        refTableCustomDropdown.appendChild(refTableMenu);
        refTableCustomDropdown.appendChild(refTableHiddenInput);
        referenciaDiv.appendChild(refTableCustomDropdown);

        // Coluna de referência

        const refColumnCustomDropdown = document.createElement("div");
        refColumnCustomDropdown.className = "custom-dropdown";

        const refColumnButton = document.createElement("button");
        refColumnButton.className = "custom-dropdown-trigger";
        refColumnButton.textContent = "Selecione uma coluna";
        refColumnButton.onclick = function () { openCustomDropdown(refColumnButton); };

        const refColumnMenu = document.createElement("ul");
        refColumnMenu.className = "custom-dropdown-menu";

        const refColumnHiddenInput = document.createElement("input");
        refColumnHiddenInput.type = "hidden";
        refColumnHiddenInput.value = "text";

        refColumnCustomDropdown.appendChild(refColumnButton);
        refColumnCustomDropdown.appendChild(refColumnMenu);
        refColumnCustomDropdown.appendChild(refColumnHiddenInput);
        referenciaDiv.appendChild(refColumnCustomDropdown);

        mainDiv.appendChild(referenciaDiv);

        // Default input
        const defaultDiv = document.createElement("div");
        defaultDiv.classList.add("default-input-text", "post-characteristics");
        defaultDiv.style.display = "none";

        const defaultP = document.createElement("p");
        defaultP.textContent = "Default";
        defaultDiv.appendChild(defaultP);

        mainDiv.appendChild(defaultDiv);

        updateDefaultInput(mainDiv, column.defaultValue);


        // Type values input
        const typeDiv = document.createElement("div");
        typeDiv.classList.add("type-values", "post-characteristics");
        typeDiv.style.display = "none";

        const typeP = document.createElement("p");
        typeP.textContent = "Valores do enum (separados por vírgula)";
        typeDiv.appendChild(typeP);

        const typeInput = document.createElement("input");
        typeInput.type = "text";
        typeInput.placeholder = "Valores separados por vírgula";
        typeInput.classList.add("menu-central-input");
        typeInput.value = compareTypes(column.type, types.ENUM([])) ? (column.type as DataTypes.EnumType).getAllowedValues().join(", ")
            : compareTypes(column.type, types.VARCHAR(0)) ? (column.type as DataTypes.VarcharType).getMaxLength().toString() : "";
        typeDiv.appendChild(typeInput);

        mainDiv.appendChild(typeDiv);

        menu.appendChild(mainDiv);
        updateCharacteristics(mainDiv);
        updateCustomDropdowns();
        updateTypeInput(mainDiv);
    }

    if (column) {
        createColumnDiv(column);
    } else {
        Object.values(getTable(currentTable!)!.columns).forEach((column) => { createColumnDiv(column); });
    }

    const criacaoColunasEdit = document.getElementById("criacao-colunas-edit")!;
    criacaoColunasEdit.innerHTML = "";
    createColumnCreationDiv(criacaoColunasEdit);

    updateCustomDropdowns();
}

/** Recria o menu de inserção de linha da tabela atual. */
function changeInsertRowMenu() {
    if (currentDatabase === null) return;
    const menuUl = document.querySelector("#colunas-inserir-linha")!;
    menuUl.innerHTML = "";
    if (currentTable === null) {
        menuUl.innerHTML = "<p>Crie uma tabela para mostrar as colunas existentes</p>";
        return;
    } else if (Object.keys(getTable(currentTable!)!.columns).length === 0) {
        menuUl.innerHTML = "<p>Não há colunas nessa tabela</p>";
        return;
    }

    Object.values(getTable(currentTable!)!.columns).forEach((column) => {
        const div = document.createElement("div");
        menuUl.appendChild(div);

        const h3 = document.createElement("h3");
        h3.textContent = column.name;
        div.appendChild(h3);

        const p = document.createElement("p");
        p.textContent = `(${column.type.name.toUpperCase()}${column.isPrimaryKey ? " • PK" : ""}${column.isForeignKey ? " • FK" : ""}${column.isNotNull ? " • NOT NULL" : ""}${column.isUnique ? " • UNIQUE" : ""}${column.isAutoIncrement ? " • AUTO_INCREMENT" : ""}${column.isCurrentTimestamp ? " • CURRENT_TIMESTAMP" : ""})`;
        div.appendChild(p);

        if (column.isAutoIncrement) {
            const p = document.createElement("p");
            p.textContent = "Valor gerado automaticamente";
            div.appendChild(p);
        } else if (compareTypes(column.type, types.INTEGER) || compareTypes(column.type, types.FLOAT)) {
            const input = document.createElement("input");
            input.classList.add("menu-central-input");
            input.type = "number";
            input.step = "any";
            div.appendChild(input);
        } else if (compareTypes(column.type, types.BOOLEAN)) {
            const dropdown = document.createElement("div");
            dropdown.className = "custom-dropdown";
            const dropdownValue = column.hasDefault ? column.defaultValue : false;
            dropdown.innerHTML = `
            <button class="custom-dropdown-trigger" onclick="openCustomDropdown(this)">
                ${dropdownValue}
            </button>
            <ul class="custom-dropdown-menu">
                <li class="custom-dropdown-option custom-dropdown-option-selected">false</li>
                <li class="custom-dropdown-option">true</li>
            </ul>
            <input type="hidden" value="text">
            `;
            div.appendChild(dropdown);
            updateCustomDropdowns();
        } else if (compareTypes(column.type, types.DATE)) {
            if (column.isCurrentTimestamp) {
                const p = document.createElement("p");
                p.textContent = "Valor gerado automaticamente";
                div.appendChild(p);
            } else {
                const input = document.createElement("input");
                input.type = "date";
                input.classList.add("menu-central-input");
                div.appendChild(input);
            }
        } else if (compareTypes(column.type, types.TIME)) {
            if (column.isCurrentTimestamp) {
                const p = document.createElement("p");
                p.textContent = "Valor gerado automaticamente";
                div.appendChild(p);
            } else {
                const input = document.createElement("input");
                input.classList.add("menu-central-input");
                input.type = "time";
                input.step = "1";
                div.appendChild(input);
            }
        } else if (compareTypes(column.type, types.ENUM([]))) {
            const dropdown = document.createElement("div");
            dropdown.className = "custom-dropdown";

            const button = document.createElement("button");
            button.className = "custom-dropdown-trigger";
            button.textContent = compareTypes(column.type, types.ENUM([])) ? (column.type as DataTypes.EnumType).getAllowedValues()[0] : "Selecione um valor";
            button.onclick = function () { openCustomDropdown(button); };
            dropdown.appendChild(button);

            const menu = document.createElement("ul");
            menu.className = "custom-dropdown-menu";
            (column.type as DataTypes.EnumType).getAllowedValues()!.forEach((value, index) => {
                const li = document.createElement("li");
                li.className = "custom-dropdown-option";
                if (index === 0) li.classList.add("custom-dropdown-option-selected");
                li.textContent = value;
                menu.appendChild(li);
            });
            dropdown.appendChild(menu);

            const hiddenInput = document.createElement("input");
            hiddenInput.type = "hidden";
            hiddenInput.name = "enum-value";
            hiddenInput.value = (column.type as DataTypes.EnumType).getAllowedValues()[0];
            dropdown.appendChild(hiddenInput);

            div.appendChild(dropdown);
            updateCustomDropdowns();
        } else if (compareTypes(column.type, types.VARCHAR(0))) {
            const input = document.createElement("input");
            input.classList.add("menu-central-input");
            input.type = "text";
            input.maxLength = (column.type as DataTypes.VarcharType).getMaxLength();
            div.appendChild(input);
        } else {
            const input = document.createElement("input");
            input.classList.add("menu-central-input");
            input.type = "text";
            div.appendChild(input);
        }
    });
}

/**
 * Recria o menu de edição para uma linha específica.
 * @param rowIndex - Índice da linha que será editada.
 */
function changeEditRowMenu(rowIndex: number) {
    if (currentDatabase === null) return;
    const menuUl = document.getElementById("colunas-editar-linha")!;
    menuUl.innerHTML = "";
    if (Object.keys(getTable(currentTable!)!.columns).length === 0) {
        menuUl.innerHTML = "<p>Não há colunas nessa tabela</p>";
        return;
    }

    const editButton = menuUl.parentElement!.querySelector("button#editar-linha-button")! as HTMLButtonElement;
    editButton.onclick = function () { editRowInterface(rowIndex); };

    Object.values(getTable(currentTable!)!.columns).forEach((column) => {
        const div = document.createElement("div");
        menuUl.appendChild(div);

        const h3 = document.createElement("h3");
        h3.textContent = column.name;
        div.appendChild(h3);

        const p = document.createElement("p");
        p.textContent = `(${column.type.name.toUpperCase()}${column.isPrimaryKey ? " • PK" : ""}${column.isForeignKey ? " • FK" : ""}${column.isNotNull ? " • NOT NULL" : ""}${column.isUnique ? " • UNIQUE" : ""}${column.isAutoIncrement ? " • AUTO_INCREMENT" : ""}${column.isCurrentTimestamp ? " • CURRENT_TIMESTAMP" : ""})`;
        div.appendChild(p);

        if (column.isAutoIncrement) {
            const p = document.createElement("p");
            p.textContent = "Valor gerado automaticamente";
            div.appendChild(p);
        } else if (compareTypes(column.type, types.INTEGER) || compareTypes(column.type, types.FLOAT)) {
            const input = document.createElement("input");
            input.classList.add("menu-central-input");
            input.type = "number";
            input.step = "any";
            input.value = getTable(currentTable!)!.rows[rowIndex].values[column.name];
            div.appendChild(input);
        } else if (compareTypes(column.type, types.BOOLEAN)) {
            const dropdown = document.createElement("div");
            dropdown.className = "custom-dropdown";
            dropdown.innerHTML = `
            <button class="custom-dropdown-trigger" onclick="openCustomDropdown(this)">
                ${getTable(currentTable!)!.rows[rowIndex].values[column.name] ? "frue" : "false"}
            </button>
            <ul class="custom-dropdown-menu">
                <li class="custom-dropdown-option ${getTable(currentTable!)!.rows[rowIndex].values[column.name] ? '' : 'custom-dropdown-option-selected'}">false</li>
                <li class="custom-dropdown-option ${getTable(currentTable!)!.rows[rowIndex].values[column.name] ? 'custom-dropdown-option-selected' : ''}">true</li>
            </ul>
            <input type="hidden" value="text">
            `;
            div.appendChild(dropdown);
            updateCustomDropdowns();
        } else if (compareTypes(column.type, types.DATE)) {
            if (column.isCurrentTimestamp) {
                const p = document.createElement("p");
                p.textContent = "Valor gerado automaticamente";
                div.appendChild(p);
            } else {
                const input = document.createElement("input");
                input.classList.add("menu-central-input");
                input.type = "date";
                const value = getTable(currentTable!)!.rows[rowIndex].values[column.name];
                input.value = SQLDate.toString(value);
                div.appendChild(input);
            }

        } else if (compareTypes(column.type, types.TIME)) {
            if (column.isCurrentTimestamp) {
                const p = document.createElement("p");
                p.textContent = "Valor gerado automaticamente";
                div.appendChild(p);
            } else {
                const input = document.createElement("input");
                input.classList.add("menu-central-input");
                input.type = "time";
                input.step = "1";
                const value = getTable(currentTable!)!.rows[rowIndex].values[column.name];
                input.value = SQLTime.toString(value);
                div.appendChild(input);
            }
        } else if (compareTypes(column.type, types.ENUM([]))) {
            const dropdown = document.createElement("div");
            dropdown.className = "custom-dropdown";

            const currentValue = getTable(currentTable!)!.rows[rowIndex].values[column.name];
            const enumValues = (column.type as DataTypes.EnumType).getAllowedValues() ?? [];
            const selectedValue = enumValues.includes(currentValue) ? currentValue : (enumValues[0] ?? "");

            const button = document.createElement("button");
            button.className = "custom-dropdown-trigger";
            button.textContent = selectedValue || "Selecione um valor";
            button.onclick = function () { openCustomDropdown(button); };
            dropdown.appendChild(button);

            const menu = document.createElement("ul");
            menu.className = "custom-dropdown-menu";
            enumValues.forEach((value) => {
                const li = document.createElement("li");
                li.className = "custom-dropdown-option";
                if (value === selectedValue) {
                    li.classList.add("custom-dropdown-option-selected");
                }
                li.textContent = value;
                menu.appendChild(li);
            });
            dropdown.appendChild(menu);

            const hiddenInput = document.createElement("input");
            hiddenInput.type = "hidden";
            hiddenInput.name = "enum-value";
            hiddenInput.value = selectedValue;
            dropdown.appendChild(hiddenInput);

            div.appendChild(dropdown);
            updateCustomDropdowns();
        } else {
            const input = document.createElement("input");
            input.classList.add("menu-central-input");
            const value = getTable(currentTable!)!.rows[rowIndex].values[column.name];
            input.value = value;
            div.appendChild(input);
        }
    });
}

/** Atualiza o menu de busca conforme a tabela selecionada. */
function changeSearchMenu() {
    const searchColumnsDiv = document.getElementById("colunas-pesquisa")!;
    searchColumnsDiv.innerHTML = "";
    const currentTableObj = getTable(currentTable!)!;
    if (currentDatabase === null) {
        searchColumnsDiv.innerHTML = "<p>Selecione uma tabela para mostrar as colunas existentes</p>";
        return;
    } else if (currentTable === null) {
        searchColumnsDiv.innerHTML = "<p>Selecione uma tabela para mostrar as colunas existentes</p>";
        return;
    } else if (Object.keys(currentTableObj.columns).length === 0) {
        searchColumnsDiv.innerHTML = "<p>Não há colunas nessa tabela</p>";
        return;
    }

    const label = document.createElement("label");
    label.classList.add("checkbox-div");
    label.innerHTML += `
    <input type="checkbox" name="search-column" value="todas-as-colunas" checked>
    Todas as colunas (*)
    `;
    searchColumnsDiv.appendChild(label);
    Object.values(getTable(currentTable!)!.columns).forEach((column) => {
        const label = document.createElement("label");
        label.classList.add("checkbox-div");
        label.innerHTML += `
        <input type="checkbox" name="search-column" value="${column.name}">
        ${column.name} (${column.type.name.toUpperCase()})
        `;
        searchColumnsDiv.appendChild(label);
    });
}

/**
 * Configura a confirmação de exclusão para o item escolhido.
 * @param type - Tipo de item que será excluído.
 * @param rowIndex - Índice da linha, quando aplicável.
 * @param columnName - Nome da coluna, quando aplicável.
 */
function changeConfirmDeleteMenu(type: "database" | "schema" | "table" | "column" | "row", rowIndex?: number, columnName?: string) {
    const menuUl = document.getElementById("confirmar-deletar-lista")!;
    menuUl.innerHTML = "";

    if (currentDatabase === null) {
        menuUl.innerHTML = "<p>Nenhuma database selecionada.</p>";
        return;
    } else if (currentSchema === null && (type === "schema" || type === "table" || type === "column" || type === "row")) {
        menuUl.innerHTML = "<p>Nenhum schema selecionado.</p>";
        return;
    } else if (currentTable === null && (type === "table" || type === "column" || type === "row")) {
        menuUl.innerHTML = "<p>Nenhuma tabela selecionada.</p>";
        return;
    }

    if (type === "database" || type === "schema" || type === "table" || type === "column" || type === "row") {
        menuUl.innerHTML += `
        <div class="outlined">
            <h4 class="text2">Database</h4>
            <div>
                <p class="text3">${currentDatabase}</p>
                <p class="text3">Schemas: ${Object.keys(getCurrentDatabase()!.schemas).length}</p>
            </div>
        </div>
        `;
    }

    if (type === "schema" || type === "table" || type === "column" || type === "row") {
        menuUl.innerHTML += `
        <div class="outlined">
            <h4 class="text2">Schema</h4>
            <div>
                <p class="text3">${currentSchema}</p>
                <p class="text3">Tabelas: ${Object.keys(getCurrentSchema()!.tables).length}</p>
            </div>
        </div>
        `;
    }

    if (type === "table" || type === "column" || type === "row") {
        menuUl.innerHTML += `
        <div class="outlined">
            <h4 class="text2">Tabela</h4>
            <div>
                <p class="text3">${currentTable}</p>
                <p class="text3">Colunas: ${Object.keys(getTable(currentTable!)!.columns).length}</p>
            </div>
        </div>
        `;
    }

    if (type === "column") {
        if (!columnName) return;
        menuUl.innerHTML += `
        <div class="outlined">
            <h4 class="text2">Coluna</h4>
            <div>
                <p class="text3">${getTable(currentTable!)!.columns[columnName].name}</p>
                <p class="text3">${getTable(currentTable!)!.columns[columnName].type.name.toLocaleUpperCase()}</p>
            </div>
        </div>
        `;
    }

    if (type === "row") {
        const row = getTable(currentTable!)!.rows[rowIndex!];

        const formattedEntries = Object.entries(row.values).map(([key, value]) => {
            const column = getTable(currentTable!)!.columns[key];
            let displayValue: any = value;

            if (column) {
                if (compareTypes(column.type, types.DATE)) {
                    displayValue = SQLDate.toString(value);
                } else if (compareTypes(column.type, types.TIME)) {
                    displayValue = SQLTime.toString(value);
                }
            }

            return `<p class="text3">${key}: ${displayValue}</p>`;
        }).join("");

        menuUl.innerHTML += `
        <div class="outlined">
            <h4 class="text2">Linha</h4>
            <div>
                ${formattedEntries}
            </div>
        </div>
        `;
    }

    const deleteButton = document.getElementById("confirmar-deletar-button") as HTMLButtonElement;
    deleteButton.onclick = () => {
        if (type === "database") {
            SGBDFunctions.dropDatabase(currentDatabase!);
            openNotifications("<p style='color: var(--green5)'>Database deletada com sucesso!</p>");
        } else if (type === "schema") {
            const references = getCurrentDatabase()!.getReferencesToSchemaInOtherSchemas(currentSchema!);
            if (references.length > 0) {
                openNotifications("<p style='color: var(--red5)'>Não é possível deletar o schema, pois existem referências a ele em outros schemas: " + references.map((r) => r.schema).join(", ") + ".</p>");
                return;
            }
            SGBDFunctions.dropSchema(currentSchema!);
            openNotifications("<p style='color: var(--green5)'>Schema deletado com sucesso!</p>");
        } else if (type === "table") {
            const references = getCurrentDatabase()!.getReferencesToTable(currentSchema!, currentTable!);
            if (references.length > 0) {
                openNotifications("<p style='color: var(--red5)'>Não é possível deletar a tabela, pois existem referências a ela nas tabelas: " + references.map((r) => r.table).join(", ") + ".</p>");
                return;
            }
            SGBDFunctions.dropTable(currentTable!);
            openNotifications("<p style='color: var(--green5)'>Tabela deletada com sucesso!</p>");
        } else if (type === "column") {
            const references = getCurrentDatabase()!.getReferencesToColumn({ schema: currentSchema!, table: currentTable!, column: columnName! });
            if (references.length > 0) {
                openNotifications("<p style='color: var(--red5)'>Não é possível deletar a coluna, pois existem referências a ela nas colunas: " + references.map((r) => r.column).join(", ") + ".</p>");
                return;
            }
            SGBDFunctions.deleteColumn(currentTable!, columnName!);
            openNotifications("<p style='color: var(--green5)'>Coluna deletada com sucesso!</p>");
        } else if (type === "row") {
            for (const column of Object.values(getTable(currentTable!)!.columns)) {
                if (column.isPrimaryKey || column.isUnique) {
                    const references = getCurrentDatabase()!.getReferencesToColumn({ schema: currentSchema!, table: currentTable!, column: column.name });
                    if (references.length === 0) continue;
                    for (const reference of references) {
                        const refTable = getCurrentDatabase()!.schemas[reference.schema].tables[reference.table];
                        const refColumn = refTable.columns[reference.column];
                        const refRows = refTable.rows.filter((row) => row.values[refColumn.name] === getTable(currentTable!)!.rows[rowIndex!].values[column.name]);
                        if (refRows.length > 0) {
                            openNotifications("<p style='color: var(--red5)'>Não é possível deletar a linha, pois existem referências a ela na tabela " + reference.table + " na coluna " + reference.column + ".</p>");
                            return;
                        }
                    }
                }
            }
            SGBDFunctions.deleteRows(currentTable!, [rowIndex!]);
            openNotifications("<p style='color: var(--green5)'>Linha deletada com sucesso!</p>");
        }
        document.getElementById("menus-centrais")!.style.display = "none";
        document.querySelectorAll("#menus-centrais > div").forEach((m) => {
            const menu = m as HTMLElement;
            menu.style.display = "none";
        });
    };
}

/**
 * Atualiza a exibição e as restrições dos campos de características da coluna.
 * @param parentDiv - Container do bloco de criação/edição da coluna.
 */
function updateCharacteristics(parentDiv: Element) {
    const pkInput = parentDiv.querySelector("input.primary-key") as HTMLInputElement;
    const fkInput = parentDiv.querySelector("input.foreign-key") as HTMLInputElement;
    const notNullInput = parentDiv.querySelector("input.not-null") as HTMLInputElement;
    const uniqueInput = parentDiv.querySelector("input.unique") as HTMLInputElement;
    const defaultInput = parentDiv.querySelector("input.default") as HTMLInputElement;
    const autoIncInput = parentDiv.querySelector("input.auto-increment") as HTMLInputElement;
    const currentTimestampInput = parentDiv.querySelector("input.auto-date") as HTMLInputElement;

    const typeDropdown = parentDiv.querySelector(".custom-dropdown button") as HTMLElement;

    const autoIncLabel = autoIncInput.parentElement as HTMLElement;
    const currentTimestampLabel = currentTimestampInput.parentElement as HTMLElement;

    const state = {
        pk: pkInput.checked,
        fk: fkInput.checked,
        notNull: notNullInput.checked,
        unique: uniqueInput.checked,
        default: defaultInput.checked,
        autoIncrement: autoIncInput.checked,
        currentTimestamp: currentTimestampInput.checked,
        type: typeDropdown.textContent!.toUpperCase() as DataTypes.TDataTypeAsString
    };

    if (state.type !== "DATE" && state.type !== "TIME") {
        state.currentTimestamp = false;
    }

    if (state.type !== "INTEGER") {
        state.autoIncrement = false;
    }

    const forcedTrue = {
        notNull: state.pk || state.autoIncrement || state.currentTimestamp,
        unique: state.autoIncrement || state.pk,
    };

    const forcedFalse = {
        fk: state.autoIncrement || state.currentTimestamp || state.currentTimestamp,
        default: state.autoIncrement || state.currentTimestamp || state.currentTimestamp,
        autoIncrement: state.fk || state.default || state.type !== "INTEGER",
        currentTimestamp: state.fk || state.default || state.type !== "DATE" && state.type !== "TIME",
    }

    const hidden = {
        autoIncrement: state.type !== "INTEGER",
        currentTimestamp: state.type !== "DATE" && state.type !== "TIME",
    };

    const disabled = {
        notNull: state.pk || state.autoIncrement || state.currentTimestamp,
        unique: state.autoIncrement || state.pk,
        autoIncrement: state.fk || state.default || state.type !== "INTEGER",
        currentTimestamp: state.fk || state.default || state.type !== "DATE" && state.type !== "TIME",
        default: state.autoIncrement || state.currentTimestamp || state.currentTimestamp,
        fk: state.autoIncrement || state.currentTimestamp || state.currentTimestamp
    };

    // NOT NULL
    notNullInput.checked = state.notNull || forcedTrue.notNull;
    notNullInput.disabled = disabled.notNull;

    // UNIQUE
    uniqueInput.checked = state.unique || forcedTrue.unique;
    uniqueInput.disabled = disabled.unique;

    // AUTO INCREMENT
    autoIncLabel.style.display = hidden.autoIncrement ? "none" : "flex";
    autoIncInput.checked = state.autoIncrement && !forcedFalse.autoIncrement;
    autoIncInput.disabled = disabled.autoIncrement;

    // AUTO DATE
    currentTimestampLabel.style.display = hidden.currentTimestamp ? "none" : "flex";
    currentTimestampInput.checked = state.currentTimestamp && !forcedFalse.currentTimestamp;
    currentTimestampInput.disabled = disabled.currentTimestamp;

    // DEFAULT
    defaultInput.disabled = disabled.default;
    defaultInput.checked = state.default && !forcedFalse.default;
    const defaultDiv = parentDiv.querySelector("div.default-input-text") as HTMLElement;
    defaultDiv.style.display = state.default ? "block" : "none";

    // FK
    fkInput.disabled = disabled.fk;
    fkInput.checked = state.fk && !forcedFalse.fk;

    // REFERÊNCIA (FK)
    const referenciaDiv = parentDiv.querySelector("div.referencia") as HTMLElement;
    referenciaDiv.style.display = fkInput.checked ? "block" : "none";
    updateForeignKeyReferenceSchemaOptions(parentDiv);
    updateForeignKeyReferenceTableOptions(parentDiv);
    updateForeignKeyReferenceColumnOptions(parentDiv);

    // TYPE
    const typeDiv = parentDiv.querySelector("div.type-values") as HTMLElement;
    typeDiv.style.display = state.type === "ENUM" || state.type === "VARCHAR" ? "block" : "none";
}

/**
 * Troca o tipo do campo de valor padrão conforme o tipo da coluna.
 * @param parentDiv - Container do bloco de criação/edição da coluna.
 */
function updateDefaultInput(parentDiv: Element, initialValue?: any) {
    const type = (parentDiv.querySelector(".custom-dropdown button") as HTMLElement).textContent!.toLowerCase();
    if (type == "boolean") {
        const defaultDiv = parentDiv.querySelector("div.default-input-text") as HTMLElement;
        const isTrue = valueExists(initialValue) && String(initialValue).toLowerCase() === "true";
        defaultDiv.innerHTML = `
        <p>Default</p>
        <div class="custom-dropdown">
            <button class="custom-dropdown-trigger" onclick="openCustomDropdown(this)">
                ${isTrue ? "true" : "false"}
            </button>
            <ul class="custom-dropdown-menu">
                <li class="custom-dropdown-option ${isTrue ? "" : "custom-dropdown-option-selected"}">false</li>
                <li class="custom-dropdown-option ${isTrue ? "custom-dropdown-option-selected" : ""}">true</li>
            </ul>
            <input type="hidden" value="text">
        </div>
        `;
        updateCustomDropdowns();
        return;
    }

    const defaultDiv = parentDiv.querySelector("div.default-input-text") as HTMLElement;
    if (type === "integer") {
        defaultDiv.innerHTML = `
        <p>Default</p>
        <input class="menu-central-input" type="number" placeholder="Valor padrão">
        `;
    } else if (type === "date") {
        defaultDiv.innerHTML = `
        <p>Default</p>
        <input class="menu-central-input" type="date" placeholder="Valor padrão">
        `;
    } else if (type === "time") {
        defaultDiv.innerHTML = `
        <p>Default</p>
        <input class="menu-central-input" type="time" placeholder="Valor padrão">
        `;
    } else {
        defaultDiv.innerHTML = `
        <p>Default</p>
        <input class="menu-central-input" type="text" placeholder="Valor padrão">
        `;
    }

    const input = defaultDiv.querySelector("input") as HTMLInputElement | null;
    if (input && valueExists(initialValue)) {
        input.value = String(initialValue);
    }

    if (type === "date" && valueExists(initialValue)) {
        const input = defaultDiv.querySelector("input") as HTMLInputElement;
        input.value = SQLDate.toString(initialValue);
    }

    if (type === "time" && valueExists(initialValue)) {
        const input = defaultDiv.querySelector("input") as HTMLInputElement;
        input.value = SQLTime.toString(initialValue);
    }
}

/** Atualiza o campo específico para ENUM ou VARCHAR. */
function updateTypeInput(parentDiv: Element) {
    const type = (parentDiv.querySelector(".custom-dropdown button") as HTMLElement).textContent!.toLowerCase();
    const typeDiv = parentDiv.querySelector("div.type-values") as HTMLElement;
    if (type === "enum") {
        typeDiv.querySelector("p")!.textContent = "Valores do enum (separados por vírgula)";
        typeDiv.querySelector("input")!.placeholder = "Valores separados por vírgula";
    } else if (type === "varchar") {
        typeDiv.querySelector("p")!.textContent = "Tamanho máximo do varchar";
        typeDiv.querySelector("input")!.placeholder = "Tamanho máximo";
        typeDiv.querySelector("input")!.type = "number";
    }
}

/**
 * Atualiza os schemas disponíveis para referência de chave estrangeira.
 * @param parentDiv - Container do bloco de criação/edição da coluna.
 */
function updateForeignKeyReferenceSchemaOptions(parentDiv: Element) {
    const database = getCurrentDatabase()!;

    const availableTables = Object.keys(database.schemas);

    const tableSelect = parentDiv.querySelector(".referencia .custom-dropdown-menu") as HTMLElement;
    tableSelect.innerHTML = "";
    availableTables.forEach((tableName, i) => {
        tableSelect.innerHTML += `
            <li class="custom-dropdown-option ${i === 0 ? "custom-dropdown-option-selected" : ""}">${tableName}</li>
        `;
    });

    const refButton = parentDiv.querySelector(".referencia .custom-dropdown-trigger") as HTMLElement;
    if (availableTables.length === 0) {
        refButton.textContent = "Selecione uma tabela";
    } else {
        refButton.textContent = availableTables[0];
    }
    updateCustomDropdowns();
}

/**
 * Atualiza as tabelas disponíveis para referência de chave estrangeira.
 * @param parentDiv - Container do bloco de criação/edição da coluna.
 */
function updateForeignKeyReferenceTableOptions(parentDiv: Element) {
    const database = getCurrentDatabase()!;
    const tableSelect = parentDiv.querySelector(".referencia :nth-child(3) .custom-dropdown-menu") as HTMLElement;
    const refSchemaButton = parentDiv.querySelector(".referencia :nth-child(2) .custom-dropdown-trigger") as HTMLElement;
    const refButton = parentDiv.querySelector(".referencia :nth-child(3) .custom-dropdown-trigger") as HTMLElement;

    tableSelect.innerHTML = "";

    const referencedSchema = database.schemas[refSchemaButton.textContent!];
    if (!referencedSchema) {
        refButton.textContent = "Selecione um schema";
        updateCustomDropdowns();
        return;
    }

    let i = 0;
    for (let tableName in referencedSchema.tables) {
        tableSelect.innerHTML += `
            <li class="custom-dropdown-option ${i === 0 ? "custom-dropdown-option-selected" : ""}">${tableName}</li>
        `;
        i++;
    }

    if (Object.keys(referencedSchema.tables).length === 0) {
        refButton.textContent = "Selecione uma tabela";
    } else {
        refButton.textContent = Object.keys(referencedSchema.tables)[0];
    }
    updateCustomDropdowns();
}

/**
 * Atualiza as colunas disponíveis na tabela de referência selecionada.
 * @param parentDiv - Container do bloco de criação/edição da coluna.
 */
function updateForeignKeyReferenceColumnOptions(parentDiv: Element) {
    const columnSelect = parentDiv.querySelector(".referencia :nth-child(4) .custom-dropdown-menu") as HTMLElement;
    const refSchemaButton = parentDiv.querySelector(".referencia :nth-child(2) .custom-dropdown-trigger") as HTMLElement;
    const refTableButton = parentDiv.querySelector(".referencia :nth-child(3) .custom-dropdown-trigger") as HTMLElement;
    const refButton = parentDiv.querySelector(".referencia :nth-child(4) .custom-dropdown-trigger") as HTMLElement;

    columnSelect.innerHTML = "";

    const schema = getCurrentDatabase()!.schemas[refSchemaButton.textContent!];
    if (!schema) {
        refButton.textContent = "Selecione uma coluna";
        updateCustomDropdowns();
        return;
    }

    const referencedTable = schema.tables[refTableButton.textContent!];
    if (!referencedTable) {
        refButton.textContent = "Selecione uma coluna";
        updateCustomDropdowns();
        return;
    }

    let i = 0;
    let firstValidColumn: string | null = null;
    for (let columnName in referencedTable.columns) {
        if (referencedTable.columns[columnName].isPrimaryKey || referencedTable.columns[columnName].isUnique) {
            columnSelect.innerHTML += `
                <li class="custom-dropdown-option ${i === 0 ? "custom-dropdown-option-selected" : ""}"></li>
            `;
            columnSelect.querySelector(`.custom-dropdown-option:last-child`)!.textContent = columnName;
            if (firstValidColumn === null) {
                firstValidColumn = columnName;
            }
        }
        i++;
    }

    if (Object.keys(referencedTable.columns).length === 0 || !firstValidColumn) {
        refButton.textContent = "Selecione uma coluna";
    } else {
        refButton.textContent = referencedTable.columns[firstValidColumn].name;
    }

    updateCustomDropdowns();
}

//#endregion

// #region Terminal

/** Retorna a sessão de terminal atualmente ativa. */
function getCurrentTerminalSession(): TerminalSession {
    return terminalSessions[currentTerminalSession];
}

const commandTextarea = document.querySelector("#terminal-input-field") as HTMLTextAreaElement;

/** Executa o comando SQL informado no terminal atual. */
function executeCommand() {
    const command = commandTextarea.value.trim();
    SQL.execute(command);
}

/** Cria uma sessão de terminal e a seleciona. */
function createTerminalSession() {
    const terminalSession = new TerminalSession(`Terminal ${TerminalSession.sessionCount}`);
    terminalSessions.push(terminalSession);
}

// #endregion

// #region SQL namespace

/**
 * Processa comandos SQL digitados no terminal.
 */
namespace SQL {
    /**
     * Executa o comando SQL completo após tokenização.
     * @param fullCommand - Texto original digitado.
     */
    export function execute(fullCommand: string) {
        const commands: string[] = [];

        let current = "";
        let quote: string | null = null;

        for (let i = 0; i < fullCommand.length; i++) {

            const char = fullCommand[i];

            if (quote !== null) {

                current += char;

                // Trata aspas escapadas: 'João''s'
                if (char === quote) {

                    if (fullCommand[i + 1] === quote) {
                        current += fullCommand[i + 1];
                        i++;
                    } else {
                        quote = null;
                    }
                }

                continue;
            }

            if (char === "'" || char === '"') {
                quote = char;
                current += char;
                continue;
            }

            if (char === ";") {
                if (current.trim()) {
                    commands.push(current.trim());
                }

                current = "";
                continue;
            }

            current += char;
        }

        if (current.trim()) {
            commands.push(current.trim());
        }

        for (const commandText of commands) {
            const tokens = tokenizeSQL(commandText);

            if (tokens.length === 0) continue;
            const command = tokens[0]?.toLowerCase();

            switch (command) {
                case "alter":
                    new SQLAlter(commandText, tokens).execute()
                    break;

                case "create":
                    new SQLCreate(commandText, tokens).execute();
                    break;

                case "delete":
                    new SQLDelete(commandText, tokens).execute();
                    break;

                case "drop":
                    new SQLDrop(commandText, tokens).execute();
                    break;

                case "insert":
                    new SQLInsert(commandText, tokens).execute();
                    break;

                case "select":
                    new SQLSelect(commandText, tokens).execute();
                    break;

                case "update":
                    new SQLUpdate(commandText, tokens).execute();
                    break;

                case "use":
                    new SystemCommands(commandText, tokens).execute();
                    break;

                default:
                    getCurrentTerminalSession().createEntry(commandText, ["Comando não reconhecido"], "error");
            }
        }
    }

    export abstract class SQLCommand {
        fullCommand: string;
        tokens: string[];

        constructor(fullCommand: string, tokens: string[]) {
            this.fullCommand = fullCommand;
            this.tokens = tokens;
        }

        abstract execute(): void;
    }

    export class SQLAlter extends SQLCommand {

        constructor(fullCommand: string, tokens: string[]) {
            super(fullCommand, tokens);
        }

        execute(): void {
            if (this.tokens.length < 6) {
                getCurrentTerminalSession().createEntry(this.fullCommand, ["Comando ALTER incorreto", "Sintaxe incorreta"], "error");
                return;
            }
            const target = this.tokens[1]?.toLowerCase();

            switch (target) {
                case "database":
                    this.database();
                    break;

                case "schema":
                    this.schema();
                    break;

                case "table":
                    this.table();
                    break;

                default:
                    getCurrentTerminalSession().createEntry(this.fullCommand, ["Comando ALTER incorreto"], "error");
            }
        }

        database(): void {
            if (this.tokens.length < 6 || this.tokens.length > 6) {
                getCurrentTerminalSession().createEntry(this.fullCommand, ["Comando ALTER DATABASE incorreto", "Sintaxe incorreta"], "error");
                return;
            }
            if (this.tokens[3]?.toLowerCase() !== "rename" || this.tokens[4]?.toLowerCase() !== "to") {
                getCurrentTerminalSession().createEntry(this.fullCommand, ["Comando ALTER DATABASE incorreto", "Sintaxe incorreta"], "error");
                return;
            }
            if (!isValidSQLName(this.tokens[5])) {
                getCurrentTerminalSession().createEntry(this.fullCommand, ["Nome da database inválido"], "error");
                return;
            }
            if (databases[this.tokens[5]]) {
                getCurrentTerminalSession().createEntry(this.fullCommand, [`Já existe uma database com o nome "${this.tokens[5]}"`], "error");
                return;
            }
            if (databases[this.tokens[2]] === undefined) {
                getCurrentTerminalSession().createEntry(this.fullCommand, [`Database "${this.tokens[2]}" não existe`], "error");
                return;
            }

            SGBDFunctions.renameDatabase(this.tokens[2], this.tokens[5]);
            getCurrentTerminalSession().createEntry(this.fullCommand, [`Database "${this.tokens[2]}" renomeada para "${this.tokens[5]}" com sucesso!`], "success");
        }

        schema(): void {
            if (currentDatabase === null) {
                getCurrentTerminalSession().createEntry(this.fullCommand, ["Nenhuma database selecionada"], "error");
                return;
            }
            if (this.tokens.length < 6 || this.tokens.length > 6) {
                getCurrentTerminalSession().createEntry(this.fullCommand, ["Comando ALTER SCHEMA incorreto", "Sintaxe incorreta"], "error");
                return;
            }
            if (this.tokens[3]?.toLowerCase() !== "rename" || this.tokens[4]?.toLowerCase() !== "to") {
                getCurrentTerminalSession().createEntry(this.fullCommand, ["Comando ALTER SCHEMA incorreto", "Sintaxe incorreta"], "error");
                return;
            }
            if (!isValidSQLName(this.tokens[5])) {
                getCurrentTerminalSession().createEntry(this.fullCommand, ["Nome do schema inválido"], "error");
                return;
            }
            if (getCurrentDatabase()?.schemas[this.tokens[5]]) {
                getCurrentTerminalSession().createEntry(this.fullCommand, [`Já existe um schema com o nome "${this.tokens[5]}"`], "error");
                return;
            }
            if (getCurrentDatabase()?.schemas[this.tokens[2]] === undefined) {
                getCurrentTerminalSession().createEntry(this.fullCommand, [`Schema "${this.tokens[2]}" não existe`], "error");
                return;
            }

            SGBDFunctions.renameSchema(this.tokens[2], this.tokens[5]);
            getCurrentTerminalSession().createEntry(this.fullCommand, [`Schema "${this.tokens[2]}" renomeado para "${this.tokens[5]}" com sucesso!`], "success");
        }

        table(): void {
            const name = this.tokens[2];
            const { schemaName, tableName, error } = verifySchemaTableName(name);
            if (error) {
                getCurrentTerminalSession().createEntry(this.fullCommand, [error], "error");
                return
            }
            if (!schemaName || !tableName) return;

            const action = this.tokens[3]?.toLowerCase();
            switch (action) {
                case "rename":
                    this.rename();
                    break;
                case "set":
                    this.setSchema();
                    break;
                case "add":
                    this.addColumn();
                    break;
                case "drop":
                    this.dropColumn();
                    break;
                case "alter":
                    this.alterColumn();
                    break;
                default:
                    getCurrentTerminalSession().createEntry(this.fullCommand, ["Comando ALTER TABLE incorreto", "Ação não reconhecida"], "error");
            }
        }

        rename(): void {
            const word5 = this.tokens[4]?.toLowerCase();
            const name = this.tokens[2];
            const { schemaName, tableName, error } = verifySchemaTableName(name);
            if (error) {
                getCurrentTerminalSession().createEntry(this.fullCommand, [error], "error");
                return;
            }
            if (!schemaName || !tableName) return;

            if (word5 === "to") {
                if (this.tokens.length !== 6) {
                    getCurrentTerminalSession().createEntry(this.fullCommand, ["Comando ALTER TABLE incorreto", "Sintaxe incorreta"], "error");
                    return;
                }
                const newName = this.tokens[5];
                if (!isValidSQLName(newName)) {
                    getCurrentTerminalSession().createEntry(this.fullCommand, ["Nome da tabela inválido"], "error");
                    return;
                }
                if (getTable(newName, schemaName)) {
                    getCurrentTerminalSession().createEntry(this.fullCommand, [`Já existe uma tabela com o nome "${newName}" nesse schema`], "error");
                    return;
                }

                SGBDFunctions.renameTable(tableName, newName, schemaName);
                getCurrentTerminalSession().createEntry(this.fullCommand, [`Tabela "${tableName}" renomeado para "${newName}" com sucesso!`], "success");
            }
            else if (word5 === "column") {
                if (this.tokens.length !== 8) {
                    getCurrentTerminalSession().createEntry(this.fullCommand, ["Comando ALTER TABLE incorreto", "Sintaxe incorreta"], "error");
                    return;
                }

                const columnName = this.tokens[5];
                if (getTable(tableName, schemaName)!.columns[columnName] === undefined) {
                    getCurrentTerminalSession().createEntry(this.fullCommand, [`Coluna "${columnName}" não existe na tabela "${this.tokens[2]}"`], "error");
                    return;
                }
                if (this.tokens[6]?.toLowerCase() !== "to") {
                    getCurrentTerminalSession().createEntry(this.fullCommand, ["Comando ALTER TABLE incorreto", "Sintaxe incorreta"], "error");
                    return;
                }
                const newName = this.tokens[7];
                if (!isValidSQLName(newName)) {
                    getCurrentTerminalSession().createEntry(this.fullCommand, ["Nome da coluna inválido"], "error");
                    return;
                }
                if (getTable(tableName, schemaName)!.columns[newName] !== undefined) {
                    getCurrentTerminalSession().createEntry(this.fullCommand, [`Já existe uma coluna com o nome "${newName}" na tabela "${this.tokens[2]}"`], "error");
                    return;
                }
                const newColumn: DB.Column = getTable(tableName, schemaName)!.columns[columnName].clone();
                newColumn.name = newName;
                SGBDFunctions.alterColumn(tableName, columnName, newColumn, schemaName);
                getCurrentTerminalSession().createEntry(this.fullCommand, [`Coluna "${columnName}" renomeado para "${newName}" com sucesso!`], "success");
            }
            else {
                getCurrentTerminalSession().createEntry(this.fullCommand, ["Comando ALTER TABLE incorreto", "Sintaxe incorreta"], "error");
            }
        }

        setSchema(): void {
            const name = this.tokens[2];
            const { schemaName, tableName, error } = verifySchemaTableName(name);
            if (error) {
                getCurrentTerminalSession().createEntry(this.fullCommand, [error], "error");
                return;
            }
            if (!schemaName || !tableName) return;
            const word5 = this.tokens[4]?.toLowerCase();
            if (word5 !== "schema") {
                getCurrentTerminalSession().createEntry(this.fullCommand, ["Comando ALTER TABLE incorreto", "SET deve ser seguido de SCHEMA"], "error");
                return;
            }

            if (this.tokens.length !== 6) {
                getCurrentTerminalSession().createEntry(this.fullCommand, ["Comando ALTER TABLE incorreto", "Sintaxe incorreta"], "error");
                return;
            }

            const newSchemaName = this.tokens[5];
            if (!getCurrentDatabase()!.schemas[newSchemaName]) {
                getCurrentTerminalSession().createEntry(this.fullCommand, [`Schema "${newSchemaName}" não existe`], "error");
                return;
            }
            if (getCurrentDatabase()!.schemas[newSchemaName].tables[tableName]) {
                getCurrentTerminalSession().createEntry(this.fullCommand, [`Já existe uma tabela com o nome "${tableName}" no schema "${newSchemaName}"`], "error");
                return;
            }
            const table = getTable(tableName, schemaName)!;
            table.parent = getCurrentDatabase()!.schemas[newSchemaName];
            SGBDFunctions.dropTable(tableName, schemaName);
            SGBDFunctions.createTable(table, newSchemaName);
            getCurrentTerminalSession().createEntry(this.fullCommand, [`Tabela "${tableName}" movida para o schema "${newSchemaName}" com sucesso!`], "success");
            refreshUI();
        }

        addColumn(): void {
            const name = this.tokens[2];
            const { schemaName, tableName, error } = verifySchemaTableName(name);
            if (error) {
                getCurrentTerminalSession().createEntry(this.fullCommand, [error], "error");
                return;
            }
            if (!schemaName || !tableName) return;
            const word5 = this.tokens[4]?.toLowerCase();
            if (word5 !== "column") {
                getCurrentTerminalSession().createEntry(this.fullCommand, ["Comando ALTER TABLE incorreto", "ADD deve ser seguido de COLUMN"], "error");
                return;
            }

            if (this.tokens.length < 7) {
                getCurrentTerminalSession().createEntry(this.fullCommand, ["Comando ALTER TABLE incorreto", "Sintaxe incorreta"], "error");
                return;
            }

            const result = parseColumn(this.tokens.slice(5), getCurrentDatabase()!.schemas[schemaName].tables[tableName]);
            const column = result.column;
            if (result.error) {
                getCurrentTerminalSession().createEntry(this.fullCommand, ["Comando ALTER TABLE ADD COLUMN incorreto", result.error], "error");
                return;
            }
            if (!column) return;

            if (getTable(tableName, schemaName)!.columns[column.name]) {
                getCurrentTerminalSession().createEntry(this.fullCommand, [`Já existe uma coluna com o nome "${column.name}" na tabela "${tableName}"`], "error");
                return;
            }

            if (column.isNotNull && !column.hasDefault && !column.isAutoIncrement
                && !column.isCurrentTimestamp && getTable(tableName, schemaName)!.rows.length >= 1) {
                getCurrentTerminalSession().createEntry(this.fullCommand, [`Não é possível adicionar a coluna "${column.name}" com NOT NULL sem valor padrão`], "error");
                return;
            }

            if (column.isUnique && column.hasDefault) {
                if (getTable(tableName, schemaName)!.rows.length > 1) {
                    getCurrentTerminalSession().createEntry(this.fullCommand, [`Não é possível adicionar a coluna "${column.name}" com UNIQUE e valor padrão, pois já existem múltiplas linhas na tabela.`], "error");
                    return;
                } else {
                    const defaultValue = column.type.parse(column.defaultValue);
                    if (getTable(tableName, schemaName)!.indexes[column.name]?.has(defaultValue)) {
                        getCurrentTerminalSession().createEntry(this.fullCommand, [`Não é possível adicionar a coluna "${column.name}" com UNIQUE e valor padrão, pois o valor padrão já existe na tabela.`], "error");
                        return;
                    }
                }
            }

            SGBDFunctions.addColumn(tableName, column, schemaName);
            getCurrentTerminalSession().createEntry(this.fullCommand, [`Coluna "${column.name}" adicionada com sucesso`], "success");
        }

        dropColumn(): void {
            const name = this.tokens[2];
            const { schemaName, tableName, error } = verifySchemaTableName(name);
            if (error) {
                getCurrentTerminalSession().createEntry(this.fullCommand, [error], "error");
                return;
            }
            if (!schemaName || !tableName) return;
            const word5 = this.tokens[4]?.toLowerCase();
            if (word5 !== "column") {
                getCurrentTerminalSession().createEntry(this.fullCommand, ["Comando ALTER TABLE incorreto", "DROP deve ser seguido de COLUMN"], "error");
                return;
            }

            if (this.tokens.length !== 6) {
                getCurrentTerminalSession().createEntry(this.fullCommand, ["Comando ALTER TABLE incorreto", "Sintaxe incorreta"], "error");
                return;
            }

            const columnName = this.tokens[5];
            if (!getTable(tableName, schemaName)!.columns[columnName]) {
                getCurrentTerminalSession().createEntry(this.fullCommand, [`Coluna "${columnName}" não existe na tabela "${tableName}"`], "error");
                return;
            }

            const references = getCurrentDatabase()!.getReferencesToColumn({ schema: schemaName, table: tableName, column: columnName! });
            if (references.length > 0) {
                getCurrentTerminalSession().createEntry(this.fullCommand, [`Não é possível deletar a coluna "${columnName}" da tabela "${tableName}", pois existem referências a ela nas colunas: ${references.map((r) => r.column).join(", ")}`], "error");
                return;
            }

            SGBDFunctions.deleteColumn(tableName, columnName, schemaName);
            getCurrentTerminalSession().createEntry(this.fullCommand, [`Coluna "${columnName}" removida com sucesso`], "success");
        }

        alterColumn(): void {
            const name = this.tokens[2];
            const { schemaName, tableName, error } = verifySchemaTableName(name);
            if (error) {
                getCurrentTerminalSession().createEntry(this.fullCommand, [error], "error");
                return;
            }
            if (!schemaName || !tableName) return;
            const word5 = this.tokens[4]?.toLowerCase();
            if (word5 !== "column") {
                getCurrentTerminalSession().createEntry(this.fullCommand, ["Comando ALTER TABLE incorreto", "ALTER deve ser seguido de COLUMN"], "error");
                return;
            }

            if (this.tokens.length < 6) {
                getCurrentTerminalSession().createEntry(this.fullCommand, ["Comando ALTER TABLE incorreto", "Sintaxe incorreta"], "error");
                return;
            }

            const columnName = this.tokens[5];
            const table = getTable(tableName, schemaName)!;
            if (!table.columns[columnName]) {
                getCurrentTerminalSession().createEntry(this.fullCommand, [`Coluna "${columnName}" não existe na tabela "${tableName}"`], "error");
                return;
            }

            const word7 = this.tokens[6]?.toLowerCase();
            const column = table.columns[columnName];
            const newColumn = column.clone();

            if (this.tokens.length < 8) {
                getCurrentTerminalSession().createEntry(this.fullCommand, ["Comando ALTER TABLE incorreto", "Sintaxe incorreta"], "error");
                return;
            }

            if (word7 === "type") {
                const rawColumnType = this.tokens[7].toLowerCase();
                let columnType: DataTypes.DataType;
                if (rawColumnType === "int") {
                    columnType = types.INTEGER;
                } else {
                    columnType = DataTypes.createDataTypeFromString(rawColumnType.toUpperCase() as DataTypes.TDataTypeAsString);
                }
                if (!valueExists(columnType)) {
                    getCurrentTerminalSession().createEntry(this.fullCommand, ["Comando ALTER TABLE incorreto", `Tipo de coluna inválido: "${this.tokens[7]}"`], "error");
                    return;
                }

                newColumn.type = columnType;

                if (compareTypes(columnType, types.ENUM([]))) {
                    const enumStartIndex = this.tokens.findIndex(token => token === "(");
                    if (enumStartIndex === -1) {
                        getCurrentTerminalSession().createEntry(this.fullCommand, ["Comando ALTER TABLE incorreto", "ENUM inválido: falta parêntese de abertura"], "error");
                        return;
                    }

                    const enumEndIndex = this.tokens.findIndex(token => token === ")");
                    if (enumEndIndex === -1) {
                        getCurrentTerminalSession().createEntry(this.fullCommand, ["Comando ALTER TABLE incorreto", "ENUM inválido: falta parêntese de fechamento"], "error");
                        return;
                    }
                    if (enumEndIndex !== this.tokens.length - 1) {
                        getCurrentTerminalSession().createEntry(this.fullCommand, ["Comando ALTER TABLE incorreto", "Sintaxe incorreta após a definição do ENUM"], "error");
                        return;
                    }

                    const enumValues = this.tokens.slice(enumStartIndex + 1, enumEndIndex);
                    if (enumValues.length === 0) {
                        getCurrentTerminalSession().createEntry(this.fullCommand, ["Comando ALTER TABLE incorreto", "ENUM deve possuir pelo menos um valor"], "error");
                        return;
                    }

                    for (let i = 0; i < enumValues.length; i++) {
                        const token = enumValues[i];
                        if (i % 2 === 0) {
                            if (token === ",") {
                                getCurrentTerminalSession().createEntry(this.fullCommand, ["Comando ALTER TABLE incorreto", "Valor ENUM inválido"], "error");
                                return;
                            }
                            if (!token.startsWith('"') || !token.endsWith('"')) {
                                getCurrentTerminalSession().createEntry(this.fullCommand, ["Comando ALTER TABLE incorreto", "Valores ENUM devem estar entre aspas"], "error");
                                return;
                            }
                        } else {
                            if (token !== ",") {
                                getCurrentTerminalSession().createEntry(this.fullCommand, ["Comando ALTER TABLE incorreto", "Valores ENUM devem ser separados por vírgula"], "error");
                                return;
                            }
                        }
                    }
                    (newColumn.type as DataTypes.EnumType).setAllowedValues(
                        enumValues.filter(token => token !== ",").map(token => {
                            if (token.startsWith('"') && token.endsWith('"')) {
                                return token.slice(1, -1);
                            }
                            return token;
                        })
                    );
                } else if (compareTypes(columnType, types.VARCHAR(0))) {
                    const varcharStartIndex = this.tokens.findIndex(token => token === "(");
                    if (varcharStartIndex === -1) {
                        getCurrentTerminalSession().createEntry(this.fullCommand, ["Comando ALTER TABLE incorreto", "VARCHAR inválido: falta parêntese de abertura"], "error");
                        return;
                    }

                    const varcharEndIndex = this.tokens.findIndex(token => token === ")");
                    if (varcharEndIndex === -1) {
                        getCurrentTerminalSession().createEntry(this.fullCommand, ["Comando ALTER TABLE incorreto", "VARCHAR inválido: falta parêntese de fechamento"], "error");
                        return;
                    }
                    if (varcharEndIndex !== this.tokens.length - 1) {
                        getCurrentTerminalSession().createEntry(this.fullCommand, ["Comando ALTER TABLE incorreto", "Sintaxe incorreta após a definição do VARCHAR"], "error");
                        return;
                    }

                    const varcharValues = this.tokens.slice(varcharStartIndex + 1, varcharEndIndex);
                    if (varcharValues.length === 0) {
                        getCurrentTerminalSession().createEntry(this.fullCommand, ["Comando ALTER TABLE incorreto", "VARCHAR inválido: falta valor máximo"], "error");
                        return;
                    }

                    if (varcharValues.length !== 1) {
                        getCurrentTerminalSession().createEntry(this.fullCommand, ["Comando ALTER TABLE incorreto", "VARCHAR deve possuir apenas um valor máximo"], "error");
                        return;
                    }
                    const varcharValue = varcharValues[0];
                    if (!/^\d+$/.test(varcharValue)) {
                        getCurrentTerminalSession().createEntry(this.fullCommand, ["Comando ALTER TABLE incorreto", "Valor máximo de VARCHAR deve ser um número"], "error");
                        return;
                    }
                    const varcharMaxLength = parseInt(varcharValue);
                    if (isNaN(varcharMaxLength) || varcharMaxLength <= 0) {
                        getCurrentTerminalSession().createEntry(this.fullCommand, ["Comando ALTER TABLE incorreto", "Valor máximo de VARCHAR inválido"], "error");
                        return;
                    }
                    newColumn.type = types.VARCHAR(varcharMaxLength);
                }

                if (this.tokens.length > 8 && !compareTypes(columnType, types.ENUM([])) && !compareTypes(columnType, types.VARCHAR(0))) {
                    getCurrentTerminalSession().createEntry(this.fullCommand, ["Comando ALTER TABLE incorreto", "Sintaxe incorreta"], "error");
                    return;
                } else if (this.tokens.length > 11 && compareTypes(columnType, types.VARCHAR(0))) {
                    getCurrentTerminalSession().createEntry(this.fullCommand, ["Comando ALTER TABLE incorreto", "Sintaxe incorreta"], "error");
                    return;
                }

                for (let row of getTable(tableName, schemaName)!.rows) {
                    const v = row.values[columnName];
                    if (!columnType.validate(v) && valueExists(v)) {
                        getCurrentTerminalSession().createEntry(this.fullCommand, [`Não é possível alterar o tipo da coluna "${columnName}" para "${columnType.name}" porque existem valores incompatíveis na tabela`], "error");
                        return;
                    }
                }

                SGBDFunctions.alterColumn(tableName, columnName, newColumn, schemaName);
                getCurrentTerminalSession().createEntry(this.fullCommand, [`Coluna "${columnName}" alterada com sucesso`], "success");

            } else if (word7 === "set") {
                let words = this.tokens.slice(7);
                if (words.length < 1) {
                    getCurrentTerminalSession().createEntry(this.fullCommand, ["Comando ALTER TABLE incorreto", "Sintaxe incorreta"], "error");
                    return;
                }
                const optionsError = validateColumnOptionTokens(words, true);
                if (optionsError) {
                    getCurrentTerminalSession().createEntry(this.fullCommand, ["Comando ALTER TABLE incorreto", optionsError], "error");
                    return;
                }
                const primaryValidation = validateCompoundKeyword("primary", "key", "PRIMARY KEY", words.map(t => t.toLowerCase()));
                if (typeof primaryValidation === "string") {
                    getCurrentTerminalSession().createEntry(this.fullCommand, ["Comando ALTER TABLE incorreto", primaryValidation], "error");
                    return;
                }
                if (primaryValidation === 1) {
                    newColumn.isPrimaryKey = true;
                }

                const foreignValidation = validateCompoundKeyword("foreign", "key", "FOREIGN KEY", words.map(t => t.toLowerCase()));
                if (typeof foreignValidation === "string") {
                    getCurrentTerminalSession().createEntry(this.fullCommand, ["Comando ALTER TABLE incorreto", foreignValidation], "error");
                    return;
                }
                if (foreignValidation === 1) {
                    newColumn.isForeignKey = true;
                    const referencesCount = words.filter(token => token.toLowerCase() === "references").length;
                    if (referencesCount > 1) {
                        getCurrentTerminalSession().createEntry(this.fullCommand, ["Comando ALTER TABLE incorreto", "Apenas um REFERENCES é permitido"], "error");
                        return;
                    }
                    const referencesIndex = words.findIndex(token => token.toLowerCase() === "references");
                    if (referencesIndex <= 0 || words[referencesIndex - 1].toLowerCase() !== "key") {
                        getCurrentTerminalSession().createEntry(this.fullCommand, ["Comando ALTER TABLE incorreto", "FOREIGN KEY deve ser seguido de REFERENCES"], "error");
                        return;
                    }
                    if (referencesIndex + 4 >= words.length || words[referencesIndex + 2] !== "(" ||
                        words[referencesIndex + 4] !== ")") {
                        getCurrentTerminalSession().createEntry(this.fullCommand, ["Comando ALTER TABLE incorreto", "REFERENCES inválido"], "error");
                        return;
                    }

                    const name = words[referencesIndex + 1];
                    const { schemaName, tableName, error } = verifySchemaTableName(name);
                    if (error) {
                        getCurrentTerminalSession().createEntry(this.fullCommand, [error], "error");
                        return;
                    }
                    if (!schemaName || !tableName) return;
                    const refTable = getCurrentDatabase()!.schemas[schemaName].tables[tableName];

                    if (refTable === null) {
                        getCurrentTerminalSession().createEntry(this.fullCommand, ["Comando ALTER TABLE incorreto", `Tabela de referência "${tableName}" não existe no schema "${schemaName}"`], "error");
                        return;
                    }
                    const refColumn = refTable.columns[words[referencesIndex + 3]];
                    if (refColumn === undefined) {
                        getCurrentTerminalSession().createEntry(this.fullCommand, ["Comando ALTER TABLE incorreto", `Coluna de referência "${words[referencesIndex + 3]}" não existe na tabela "${words[referencesIndex + 1]}"`], "error");
                        return;
                    }
                    if (!compareTypes(refColumn.type, column.type)) {
                        getCurrentTerminalSession().createEntry(this.fullCommand, ["Comando ALTER TABLE incorreto", `Tipo da coluna de referência "${words[referencesIndex + 3]}" na tabela "${words[referencesIndex + 1]}" não corresponde ao tipo da coluna atual`], "error");
                        return;
                    }
                    if (!refColumn.isUnique && !refColumn.isPrimaryKey) {
                        getCurrentTerminalSession().createEntry(this.fullCommand, ["Comando ALTER TABLE incorreto", `Coluna de referência "${words[referencesIndex + 3]}" na tabela "${words[referencesIndex + 1]}" não é PRIMARY KEY ou UNIQUE`], "error");
                        return;
                    }

                    newColumn.reference = {
                        schema: schemaName,
                        table: tableName,
                        column: refColumn.name
                    };
                }

                const notNullValidation = validateCompoundKeyword("not", "null", "NOT NULL", words.map(t => t.toLowerCase()));
                if (typeof notNullValidation === "string") {
                    getCurrentTerminalSession().createEntry(this.fullCommand, ["Comando ALTER TABLE incorreto", notNullValidation], "error");
                    return;
                }
                if (notNullValidation === 1) {
                    newColumn.isNotNull = true;
                }

                const uniqueValidation = validateSingleKeyword("unique", "UNIQUE", words.map(t => t.toLowerCase()));
                if (typeof uniqueValidation === "string") {
                    getCurrentTerminalSession().createEntry(this.fullCommand, ["Comando ALTER TABLE incorreto", uniqueValidation], "error");
                    return;
                }
                if (uniqueValidation === 1) {
                    newColumn.isUnique = true;
                }

                const autoIncrementValidation = validateSingleKeyword("auto_increment", "AUTO_INCREMENT", words.map(t => t.toLowerCase()));
                if (typeof autoIncrementValidation === "string") {
                    getCurrentTerminalSession().createEntry(this.fullCommand, ["Comando ALTER TABLE incorreto", autoIncrementValidation], "error");
                    return;
                }
                if (autoIncrementValidation === 1) {
                    newColumn.isAutoIncrement = true;
                }

                const defaultValidation = validateSingleKeyword("default", "DEFAULT", words.map(t => t.toLowerCase()));
                if (typeof defaultValidation === "string") {
                    getCurrentTerminalSession().createEntry(this.fullCommand, ["Comando ALTER TABLE incorreto", defaultValidation], "error");
                    return;
                }
                if (defaultValidation === 1) {
                    newColumn.hasDefault = true;
                    const defaultIndex = words.findIndex(token => token.toLowerCase() === "default");
                    if (defaultIndex === -1 || defaultIndex === words.length - 1) {
                        getCurrentTerminalSession().createEntry(this.fullCommand, ["Comando ALTER TABLE incorreto", "DEFAULT deve ser seguido de um valor"], "error");
                        return;
                    }
                    const defaultValue = words[defaultIndex + 1];

                    if (compareTypes(column.type, types.TEXT) || compareTypes(column.type, types.DATE) || compareTypes(column.type, types.TIME)) {
                        if (!(defaultValue.startsWith("'") && defaultValue.endsWith("'") || defaultValue.startsWith('"') && defaultValue.endsWith('"'))) {
                            getCurrentTerminalSession().createEntry(this.fullCommand, ["Comando ALTER TABLE incorreto", "Tipo deve começar e acabar com \" ou \'"], "error");
                            return;
                        }
                    }
                    const parsedDefaultValue = newColumn.type.parse(defaultValue);
                    if (!valueExists(parsedDefaultValue) || !newColumn.type.validate(parsedDefaultValue)) {
                        getCurrentTerminalSession().createEntry(this.fullCommand, ["Comando ALTER TABLE incorreto", `Valor DEFAULT inválido para ${column.type.name}`], "error");
                        return;
                    }

                    newColumn.defaultValue = parsedDefaultValue;
                }

                const currentTimestampValidation = validateSingleKeyword("current_timestamp", "CURRENT_TIMESTAMP", words.map(t => t.toLowerCase()));
                if (typeof currentTimestampValidation === "string") {
                    getCurrentTerminalSession().createEntry(this.fullCommand, ["Comando ALTER TABLE incorreto", currentTimestampValidation], "error");
                    return;
                }
                if (currentTimestampValidation === 1) {
                    newColumn.isCurrentTimestamp = true;
                    newColumn.isNotNull = true;
                }

                const hasReferences = words.some(token => token.toLowerCase() === "references");

                if (hasReferences && !newColumn.isForeignKey) {
                    getCurrentTerminalSession().createEntry(this.fullCommand, ["Comando ALTER TABLE incorreto", "REFERENCES só pode ser usado com FOREIGN KEY"], "error");
                    return;
                }

                // Verificação da integridade com outras características da coluna

                if (newColumn.isPrimaryKey) {
                    newColumn.isNotNull = true;
                    newColumn.isUnique = true;
                }

                if (newColumn.isAutoIncrement) {
                    if (!compareTypes(newColumn.type, types.INTEGER)) {
                        getCurrentTerminalSession().createEntry(this.fullCommand, ["Comando ALTER TABLE incorreto", "AUTO_INCREMENT só pode ser usado em colunas INTEGER"], "error");
                        return;
                    }

                    if (newColumn.isForeignKey) {
                        getCurrentTerminalSession().createEntry(this.fullCommand, ["Comando ALTER TABLE incorreto", "AUTO_INCREMENT não pode ser usado com FOREIGN KEY"], "error");
                        return;
                    }

                    if (newColumn.hasDefault) {
                        getCurrentTerminalSession().createEntry(this.fullCommand, ["Comando ALTER TABLE incorreto", "AUTO_INCREMENT não pode ser usado com DEFAULT"], "error");
                        return;
                    }

                    if (newColumn.isCurrentTimestamp) {
                        getCurrentTerminalSession().createEntry(this.fullCommand, ["Comando ALTER TABLE incorreto", "AUTO_INCREMENT não pode ser usado com CURRENT_TIMESTAMP"], "error");
                        return;
                    }

                    newColumn.isNotNull = true;
                }

                if (newColumn.isCurrentTimestamp) {
                    if (!compareTypes(newColumn.type, types.DATE) && !compareTypes(newColumn.type, types.TIME)) {
                        getCurrentTerminalSession().createEntry(this.fullCommand, ["Comando ALTER TABLE incorreto", "CURRENT_TIMESTAMP só pode ser usado em colunas DATE ou TIME"], "error");
                        return;
                    }

                    if (newColumn.isForeignKey) {
                        getCurrentTerminalSession().createEntry(this.fullCommand, ["Comando ALTER TABLE incorreto", "CURRENT_TIMESTAMP não pode ser usado com FOREIGN KEY"], "error");
                        return;
                    }

                    if (newColumn.hasDefault) {
                        getCurrentTerminalSession().createEntry(this.fullCommand, ["Comando ALTER TABLE incorreto", "CURRENT_TIMESTAMP não pode ser usado com DEFAULT"], "error");
                        return;
                    }
                }

                if (newColumn.isForeignKey) {
                    if (newColumn.isAutoIncrement) {
                        getCurrentTerminalSession().createEntry(this.fullCommand, ["Comando ALTER TABLE incorreto", "FOREIGN KEY não pode ser usado com AUTO_INCREMENT"], "error");
                        return;
                    }

                    if (newColumn.isCurrentTimestamp) {
                        getCurrentTerminalSession().createEntry(this.fullCommand, ["Comando ALTER TABLE incorreto", "FOREIGN KEY não pode ser usado com CURRENT_TIMESTAMP"], "error");
                        return;
                    }
                }

                if (newColumn.isNotNull) {
                    if (!table.verifyNotNullConstraint([newColumn.name])) {
                        openNotifications("<p style='color: var(--red5)'>Existem valores nulos nessa coluna.</p>");
                        return;
                    }
                }

                if (newColumn.isUnique) {
                    if (!table.verifyUniqueConstraint([newColumn.name])) {
                        openNotifications("<p style='color: var(--red5)'>Existem valores duplicados nessa coluna.</p>");
                        return;
                    }
                }

                SGBDFunctions.alterColumn(tableName, columnName, newColumn, schemaName);
                getCurrentTerminalSession().createEntry(this.fullCommand, [`Coluna "${columnName}" alterada com sucesso`], "success");

            } else if (word7 === "drop") {
                let words = this.tokens.slice(7).map(token => token.toLowerCase());
                if (words.length < 1) {
                    getCurrentTerminalSession().createEntry(this.fullCommand, ["Comando ALTER TABLE incorreto", "Sintaxe incorreta"], "error");
                    return;
                }
                const optionsError = validateColumnOptionTokens(words, false);
                if (optionsError) {
                    getCurrentTerminalSession().createEntry(this.fullCommand, ["Comando ALTER TABLE incorreto", optionsError], "error");
                    return;
                }

                const primaryValidation = validateCompoundKeyword("primary", "key", "PRIMARY KEY", words);
                if (typeof primaryValidation === "string") {
                    getCurrentTerminalSession().createEntry(this.fullCommand, ["Comando ALTER TABLE incorreto", primaryValidation], "error");
                    return;
                }
                if (primaryValidation === 1) {
                    if (!column.isPrimaryKey) {
                        getCurrentTerminalSession().createEntry(this.fullCommand, ["Comando ALTER TABLE incorreto", `A coluna "${column.name}" não possui PRIMARY KEY`], "error");
                        return;
                    }
                    newColumn.isPrimaryKey = false;
                }

                const foreignValidation = validateCompoundKeyword("foreign", "key", "FOREIGN KEY", words);
                if (typeof foreignValidation === "string") {
                    getCurrentTerminalSession().createEntry(this.fullCommand, ["Comando ALTER TABLE incorreto", foreignValidation], "error");
                    return;
                }
                if (foreignValidation === 1) {
                    if (!column.isForeignKey) {
                        getCurrentTerminalSession().createEntry(this.fullCommand, ["Comando ALTER TABLE incorreto", `A coluna "${column.name}" não possui FOREIGN KEY`], "error");
                        return;
                    }
                    newColumn.isForeignKey = false;
                    newColumn.reference = undefined;
                }

                const notNullValidation = validateCompoundKeyword("not", "null", "NOT NULL", words);
                if (typeof notNullValidation === "string") {
                    getCurrentTerminalSession().createEntry(this.fullCommand, ["Comando ALTER TABLE incorreto", notNullValidation], "error");
                    return;
                }
                if (notNullValidation === 1) {
                    if (!column.isNotNull) {
                        getCurrentTerminalSession().createEntry(this.fullCommand, ["Comando ALTER TABLE incorreto", `A coluna "${column.name}" não é NOT NULL`], "error");
                        return;
                    }
                    newColumn.isNotNull = false;
                }

                const uniqueValidation = validateSingleKeyword("unique", "UNIQUE", words);
                if (typeof uniqueValidation === "string") {
                    getCurrentTerminalSession().createEntry(this.fullCommand, ["Comando ALTER TABLE incorreto", uniqueValidation], "error");
                    return;
                }
                if (uniqueValidation === 1) {
                    if (!column.isUnique) {
                        getCurrentTerminalSession().createEntry(this.fullCommand, ["Comando ALTER TABLE incorreto", `A coluna "${column.name}" não é UNIQUE`], "error");
                        return;
                    }
                    const references = getCurrentDatabase()!.getReferencesToColumn({ schema: schemaName, table: tableName, column: columnName });
                    if (references.length > 0) {
                        getCurrentTerminalSession().createEntry(this.fullCommand, ["Comando ALTER TABLE incorreto", `Não é possível definir UNIQUE na coluna "${columnName}" porque existem referências a ela nas colunas: ${references.map((r) => r.column).join(", ")}`], "error");
                        return;
                    }
                    newColumn.isUnique = false;
                }

                const autoIncrementValidation = validateSingleKeyword("auto_increment", "AUTO_INCREMENT", words);
                if (typeof autoIncrementValidation === "string") {
                    getCurrentTerminalSession().createEntry(this.fullCommand, ["Comando ALTER TABLE incorreto", autoIncrementValidation], "error");
                    return;
                }
                if (autoIncrementValidation === 1) {
                    if (!column.isAutoIncrement) {
                        getCurrentTerminalSession().createEntry(this.fullCommand, ["Comando ALTER TABLE incorreto", `A coluna "${column.name}" não é AUTO_INCREMENT`], "error");
                        return;
                    }
                    newColumn.isAutoIncrement = false;
                }

                const defaultValidation = validateSingleKeyword("default", "DEFAULT", words);
                if (typeof defaultValidation === "string") {
                    getCurrentTerminalSession().createEntry(this.fullCommand, ["Comando ALTER TABLE incorreto", defaultValidation], "error");
                    return;
                }
                if (defaultValidation === 1) {
                    if (!column.hasDefault) {
                        getCurrentTerminalSession().createEntry(this.fullCommand, ["Comando ALTER TABLE incorreto", `A coluna "${column.name}" não possui DEFAULT`], "error");
                        return;
                    }
                    newColumn.hasDefault = false;
                    newColumn.defaultValue = undefined;
                }

                const currentTimestampValidation = validateSingleKeyword("current_timestamp", "CURRENT_TIMESTAMP", words);
                if (typeof currentTimestampValidation === "string") {
                    getCurrentTerminalSession().createEntry(this.fullCommand, ["Comando ALTER TABLE incorreto", currentTimestampValidation], "error");
                    return;
                }
                if (currentTimestampValidation === 1) {
                    if (!column.isCurrentTimestamp) {
                        getCurrentTerminalSession().createEntry(this.fullCommand, ["Comando ALTER TABLE incorreto", `A coluna "${column.name}" não é CURRENT_TIMESTAMP`], "error");
                        return;
                    }
                    newColumn.isCurrentTimestamp = false;
                }

                if (notNullValidation === 1) {
                    if (newColumn.isPrimaryKey) {
                        getCurrentTerminalSession().createEntry(this.fullCommand, ["Comando ALTER TABLE incorreto", `Não é possível remover NOT NULL de uma coluna PRIMARY KEY`], "error");
                        return;
                    } else if (newColumn.isAutoIncrement) {
                        getCurrentTerminalSession().createEntry(this.fullCommand, ["Comando ALTER TABLE incorreto", `Não é possível remover NOT NULL de uma coluna AUTO_INCREMENT`], "error");
                        return;
                    } else if (newColumn.isCurrentTimestamp) {
                        getCurrentTerminalSession().createEntry(this.fullCommand, ["Comando ALTER TABLE incorreto", `Não é possível remover NOT NULL de uma coluna CURRENT_TIMESTAMP`], "error");
                        return;
                    }
                }

                if (uniqueValidation === 1) {
                    if (newColumn.isPrimaryKey) {
                        getCurrentTerminalSession().createEntry(this.fullCommand, ["Comando ALTER TABLE incorreto", `Não é possível remover UNIQUE de uma coluna PRIMARY KEY`], "error");
                        return;
                    } else if (newColumn.isAutoIncrement) {
                        getCurrentTerminalSession().createEntry(this.fullCommand, ["Comando ALTER TABLE incorreto", `Não é possível remover UNIQUE de uma coluna AUTO_INCREMENT`], "error");
                        return;
                    }
                }

                SGBDFunctions.alterColumn(tableName, columnName, newColumn, schemaName);
                getCurrentTerminalSession().createEntry(this.fullCommand, [`Coluna "${columnName}" alterada com sucesso`], "success");

            } else {
                getCurrentTerminalSession().createEntry(this.fullCommand, ["Comando ALTER TABLE incorreto", "Ação não reconhecida"], "error");
            }
        }
    }

    /**
     * Implementa o comando SQL CREATE.
     */
    export class SQLCreate extends SQLCommand {

        constructor(fullCommand: string, tokens: string[]) {
            super(fullCommand, tokens);
        }
        /**
         * Direciona o comando CREATE para database ou table.
         */
        execute(): void {
            const target = this.tokens[1]?.toLowerCase();

            switch (target) {
                case "database":
                    this.database();
                    break;

                case "schema":
                    this.schema();
                    break;

                case "table":
                    this.table();
                    break;

                default:
                    getCurrentTerminalSession().createEntry(this.fullCommand, ["Comando CREATE incorreto"], "error");
            }
        }

        /**
         * Executa CREATE DATABASE.
         */
        database(): void {
            if (this.tokens.length < 3) {
                getCurrentTerminalSession().createEntry(this.fullCommand, ["Comando CREATE DATABASE incorreto", "Nome da database é obrigatório"], "error");
                return;
            }
            if (this.tokens.length > 3) {
                getCurrentTerminalSession().createEntry(this.fullCommand, ["Comando CREATE DATABASE incorreto", "Nome da database deve ser uma única palavra"], "error");
                return;
            }
            if (databases[this.tokens[2]]) {
                getCurrentTerminalSession().createEntry(this.fullCommand, [`Já existe uma database com o nome "${this.tokens[2]}"`], "error");
                return;
            }
            if (!isValidSQLName(this.tokens[2])) {
                getCurrentTerminalSession().createEntry(this.fullCommand, ["Nome da database inválido"], "error");
                return;
            }

            const databaseName = this.tokens[2];
            SGBDFunctions.createDatabase(new DB.Database(databaseName));
            getCurrentTerminalSession().createEntry(this.fullCommand, [`Database "${databaseName}" criada com sucesso!`], "success");
        }

        /**
         * Executa CREATE SCHEMA.
         */
        schema(): void {
            if (currentDatabase === null) {
                getCurrentTerminalSession().createEntry(this.fullCommand, ["Nenhuma database selecionada"], "error");
                return;
            }
            if (this.tokens.length < 3) {
                getCurrentTerminalSession().createEntry(this.fullCommand, ["Comando CREATE SCHEMA incorreto", "Nome do SCHEMA é obrigatório"], "error");
                return;
            }
            if (this.tokens.length > 3) {
                getCurrentTerminalSession().createEntry(this.fullCommand, ["Comando CREATE SCHEMA incorreto", "Nome do SCHEMA deve ser uma única palavra"], "error");
                return;
            }
            if (databases[currentDatabase!].schemas[this.tokens[2]]) {
                getCurrentTerminalSession().createEntry(this.fullCommand, [`Já existe um schema com o nome "${this.tokens[2]}"`], "error");
                return;
            }
            if (!isValidSQLName(this.tokens[2])) {
                getCurrentTerminalSession().createEntry(this.fullCommand, ["Nome do SCHEMA inválido"], "error");
                return;
            }

            const schemaName = this.tokens[2];
            SGBDFunctions.createSchema(new DB.Schema(schemaName, getCurrentDatabase()!));
            getCurrentTerminalSession().createEntry(this.fullCommand, [`Schema "${schemaName}" criado com sucesso!`], "success");
        }

        /**
         * Executa CREATE TABLE.
         */
        table(): void {
            if (this.tokens.length < 3) {
                getCurrentTerminalSession().createEntry(this.fullCommand, ["Comando CREATE TABLE incorreto", "O nome da tabela é obrigatório"], "error");
                return;
            }
            const name = this.tokens[2];
            const { schemaName, tableName, error } = verifySchemaTableName(name, false);
            if (error) {
                getCurrentTerminalSession().createEntry(this.fullCommand, [error], "error");
                return;
            }
            if (!schemaName || !tableName) return;
            if (currentDatabase == null) {
                getCurrentTerminalSession().createEntry(this.fullCommand, ["Nenhuma database selecionada"], "error");
                return;
            }
            if (!isValidSQLName(tableName)) {
                getCurrentTerminalSession().createEntry(this.fullCommand, ["Nome da tabela inválido"], "error");
                return;
            }
            if (this.tokens[3] !== "(" || this.tokens[this.tokens.length - 1] !== ")") {
                getCurrentTerminalSession().createEntry(this.fullCommand, ["Comando CREATE TABLE incorreto", "Sintaxe inválida para a definição da tabela"], "error");
                return;
            }
            if (keyWords.includes(tableName.toLowerCase())) {
                getCurrentTerminalSession().createEntry(this.fullCommand, ["Nome da tabela é uma palavra-chave reservada"], "error");
                return;
            }
            if (getCurrentDatabase()!.schemas[schemaName].tables[tableName]) {
                getCurrentTerminalSession().createEntry(this.fullCommand, [`Já existe uma tabela com o nome "${tableName}" no schema "${schemaName}"`], "error");
                return;
            }

            let table = new DB.Table(tableName, getCurrentDatabase()!.schemas[schemaName]);
            const columnDefs = splitColumnDefinitions(this.tokens.slice(4, -1));

            for (const columnDef of columnDefs) {
                const { column, error } = parseColumn(columnDef, table);
                if (error) {
                    getCurrentTerminalSession().createEntry(this.fullCommand, ["Comando CREATE TABLE incorreto", error], "error");
                    return;
                }
                table.columns[column!.name] = column!;
            }

            SGBDFunctions.createTable(table, schemaName);
            getCurrentTerminalSession().createEntry(this.fullCommand, [`Tabela "${tableName}" criada com sucesso!`], "success");
        }
    }

    export class SQLDelete extends SQLCommand {

        constructor(fullCommand: string, tokens: string[]) {
            super(fullCommand, tokens);
        }

        execute(): void {
            if (this.tokens[1]?.toLowerCase() !== "from") {
                getCurrentTerminalSession().createEntry(this.fullCommand, ["Comando DELETE incorreto", "DELETE deve ser seguido por FROM"], "error");
                return;
            }
            if (this.tokens.length < 3) {
                getCurrentTerminalSession().createEntry(this.fullCommand, ["Comando DELETE incorreto", "Nome da tabela é obrigatório"], "error");
                return;
            }

            const name = this.tokens[2];

            const { schemaName, tableName, error } = verifySchemaTableName(name, false);
            if (error) {
                getCurrentTerminalSession().createEntry(this.fullCommand, [error], "error");
                return;
            }
            if (!schemaName || !tableName) return;

            if (this.tokens.length === 3) {
                const table = getCurrentDatabase()!.schemas[schemaName].tables[tableName];
                if (!table) {
                    getCurrentTerminalSession().createEntry(this.fullCommand, [`Tabela "${tableName}" não existe no schema "${schemaName}"`], "error");
                    return;
                }
                table.rows = [];
                table.indexes = {};
                refreshUI();
                getCurrentTerminalSession().createEntry(this.fullCommand, [`Todas as linhas da tabela "${tableName}" foram deletadas com sucesso!`], "success");
                return;
            }

            if (this.tokens.length > 3 && this.tokens[3]?.toLowerCase() !== "where") {
                getCurrentTerminalSession().createEntry(this.fullCommand, ["Comando DELETE incorreto", "Nome da tabela deve ser seguido por WHERE"], "error");
                return;
            }

            const whereCondition = this.tokens.length > 4 ? this.fullCommand.split(" ").slice(4).join(" ") : null;

            if (!whereCondition) {
                getCurrentTerminalSession().createEntry(this.fullCommand, ["Comando DELETE incorreto", "Condição WHERE vazia"], "error");
                return;
            }

            const table = getCurrentDatabase()!.schemas[schemaName].tables[tableName];
            if (!table) {
                getCurrentTerminalSession().createEntry(this.fullCommand, [`Tabela "${tableName}" não existe no schema "${schemaName}"`], "error");
                return;
            }
            let rows = [];
            try {
                rows = DB.Where.filter(table, whereCondition);
            } catch (e) {
                getCurrentTerminalSession().createEntry(this.fullCommand, ["Erro ao avaliar a condição WHERE", e instanceof Error ? e.message : String(e)], "error");
                return;
            }
            if (rows.length === 0) {
                getCurrentTerminalSession().createEntry(this.fullCommand, ["Nenhuma linha encontrada para deletar"], "info");
                return;
            }

            for (const column of Object.values(table.columns)) {
                if (column.isPrimaryKey || column.isForeignKey) {
                    const references = getCurrentDatabase()!.getReferencesToColumn({ schema: schemaName, table: tableName, column: column.name });
                    if (references.length > 0) {
                        getCurrentTerminalSession().createEntry(this.fullCommand, [`Não é possível deletar linhas da tabela "${tableName}" porque a coluna "${column.name}" é referenciada em outras tabelas: ${references.map((r) => `${r.schema}.${r.table}.${r.column}`).join(", ")}`], "error");
                        return;
                    }
                }
            }

            SGBDFunctions.deleteRows(tableName, rows, schemaName);
            getCurrentTerminalSession().createEntry(this.fullCommand, [`${rows.length} linha(s) deletada(s) com sucesso!`], "success");
        }
    }

    export class SQLDrop extends SQLCommand {

        constructor(fullCommand: string, tokens: string[]) {
            super(fullCommand, tokens);
        }

        execute(): void {
            const target = this.tokens[1]?.toLowerCase();

            switch (target) {
                case "database":
                    this.database();
                    break;

                case "schema":
                    this.schema();
                    break;

                case "table":
                    this.table();
                    break;

                default:
                    getCurrentTerminalSession().createEntry(this.fullCommand, ["Comando DROP incorreto"], "error");
            }
        }

        database(): void {
            if (this.tokens.length < 3) {
                getCurrentTerminalSession().createEntry(this.fullCommand, ["Comando DROP DATABASE incorreto", "Nome da database é obrigatório"], "error");
                return;
            }
            if (this.tokens.length > 3) {
                getCurrentTerminalSession().createEntry(this.fullCommand, ["Comando DROP DATABASE incorreto", "Nome da database deve ser uma única palavra"], "error");
                return;
            }

            const databaseName = this.tokens[2];

            if (!databases[databaseName]) {
                getCurrentTerminalSession().createEntry(this.fullCommand, [`Database "${databaseName}" não existe`], "error");
                return;
            }

            SGBDFunctions.dropDatabase(databaseName);
            getCurrentTerminalSession().createEntry(this.fullCommand, [`Database "${databaseName}" deletada com sucesso!`], "success");
        }

        schema(): void {
            if (currentDatabase === null) {
                getCurrentTerminalSession().createEntry(this.fullCommand, ["Nenhuma database selecionada"], "error");
                return;
            }
            if (this.tokens.length < 3) {
                getCurrentTerminalSession().createEntry(this.fullCommand, ["Comando DROP SCHEMA incorreto", "Nome do SCHEMA é obrigatório"], "error");
                return;
            }
            if (this.tokens.length > 3) {
                getCurrentTerminalSession().createEntry(this.fullCommand, ["Comando DROP SCHEMA incorreto", "Nome do SCHEMA deve ser uma única palavra"], "error");
                return;
            }

            const schemaName = this.tokens[2];

            if (!getCurrentDatabase()!.schemas[schemaName]) {
                getCurrentTerminalSession().createEntry(this.fullCommand, [`Schema "${schemaName}" não existe`], "error");
                return;
            }

            const references = getCurrentDatabase()!.getReferencesToSchemaInOtherSchemas(schemaName);
            if (references.length > 0) {
                const tables = [...new Set(references.map(ref => `${ref.schema}.${ref.table}`))].join(", ");
                getCurrentTerminalSession().createEntry(this.fullCommand, [`Não é possível deletar o schema "${schemaName}" porque ele é referenciado em outras tabelas: ${tables}`], "error");
                return;
            }

            SGBDFunctions.dropSchema(schemaName);
            getCurrentTerminalSession().createEntry(this.fullCommand, [`Schema "${schemaName}" deletado com sucesso!`], "success");
        }

        table(): void {
            if (currentDatabase == null) {
                getCurrentTerminalSession().createEntry(this.fullCommand, ["Nenhuma database selecionada"], "error");
                return;
            }
            if (this.tokens.length < 3) {
                getCurrentTerminalSession().createEntry(this.fullCommand, ["Comando CREATE TABLE incorreto", "O nome da tabela é obrigatório"], "error");
                return;
            }
            const name = this.tokens[2];
            const { schemaName, tableName, error } = verifySchemaTableName(name, false);
            if (error) {
                getCurrentTerminalSession().createEntry(this.fullCommand, [error], "error");
                return;
            }
            if (!schemaName || !tableName) return;
            if (!isValidSQLName(tableName)) {
                getCurrentTerminalSession().createEntry(this.fullCommand, ["Nome da tabela inválido"], "error");
                return;
            }

            if (!getCurrentDatabase()!.schemas[schemaName].tables[tableName]) {
                getCurrentTerminalSession().createEntry(this.fullCommand, [`Tabela "${tableName}" não existe no schema "${schemaName}"`], "error");
                return;
            }

            const references = getCurrentDatabase()!.getReferencesToTable(schemaName, tableName);
            if (references.length > 0) {
                const tables = [...new Set(references.map(ref => `${ref.schema}.${ref.table}`))].join(", ");
                getCurrentTerminalSession().createEntry(this.fullCommand, [`Não é possível deletar a tabela "${tableName}" porque ela é referenciada em outras tabelas: ${tables}`], "error");
                return;
            }

            SGBDFunctions.dropTable(tableName, schemaName);
            getCurrentTerminalSession().createEntry(this.fullCommand, [`Tabela "${tableName}" deletada com sucesso!`], "success");
        }
    }

    export class SQLInsert extends SQLCommand {

        constructor(fullCommand: string, tokens: string[]) {
            super(fullCommand, tokens);
        }

        execute(): void {
            const t = this.tokens;
            if (t.length < 7 || t[1]?.toLowerCase() !== "into") {
                getCurrentTerminalSession().createEntry(this.fullCommand, ["Comando INSERT incorreto", "Sintaxe inválida"], "error");
                return;
            }
            const name = this.tokens[2];
            const { schemaName, tableName, error } = verifySchemaTableName(name);
            if (error) {
                getCurrentTerminalSession().createEntry(this.fullCommand, [error], "error");
                return;
            }
            if (!schemaName || !tableName) return;
            const table = getCurrentDatabase()!.schemas[schemaName].tables[tableName];

            let columnsToBeInserted: string[] = [];
            if (t[3] === "(") {
                const endValuesIndex = t.findIndex(token => token === ")");
                if (endValuesIndex === -1) {
                    getCurrentTerminalSession().createEntry(this.fullCommand, ["Comando INSERT incorreto", "Sintaxe inválida: falta parêntese de fechamento para lista de colunas"], "error");
                    return;
                }

                const columnValues = t.slice(4, endValuesIndex);
                if (columnValues.length === 0) {
                    getCurrentTerminalSession().createEntry(this.fullCommand, ["Comando INSERT incorreto", "Valores inválidos: nenhum valor fornecido"], "error");
                    return;
                }

                for (let i = 0; i < columnValues.length; i++) {
                    const token = columnValues[i];
                    if (i % 2 === 0 && token === ",") {
                        getCurrentTerminalSession().createEntry(this.fullCommand, ["Comando INSERT incorreto", "Valor inválido"], "error");
                        return;
                    } else if (i % 2 === 1 && token !== ",") {
                        getCurrentTerminalSession().createEntry(this.fullCommand, ["Comando INSERT incorreto", "Valores devem ser separados por vírgula"], "error");
                        return;
                    }
                }

                columnsToBeInserted = columnValues.filter(token => token !== ",");
                if (columnsToBeInserted.length === 0) {
                    getCurrentTerminalSession().createEntry(this.fullCommand, ["Comando INSERT incorreto", "Nenhuma coluna fornecida para inserção"], "error");
                    return;
                }
                if (columnsToBeInserted.some(columnName => !table.columns[columnName])) {
                    getCurrentTerminalSession().createEntry(this.fullCommand, ["Comando INSERT incorreto", "Coluna(s) inválida(s)"], "error");
                    return;
                }
                if (columnsToBeInserted.length !== new Set(columnsToBeInserted).size) {
                    getCurrentTerminalSession().createEntry(this.fullCommand, ["Comando INSERT incorreto", "Coluna(s) duplicada(s)"], "error");
                    return;
                }
                if (t[endValuesIndex + 1]?.toLowerCase() !== "values") {
                    getCurrentTerminalSession().createEntry(this.fullCommand, ["Comando INSERT incorreto", "Sintaxe inválida: valores devem ser especificados após a lista de colunas"], "error");
                    return;
                }

                this.getRowValuesAndInsert(endValuesIndex + 2, schemaName, tableName, columnsToBeInserted);
                return;
            }

            for (const column in table.columns) {
                columnsToBeInserted.push(column);
            }

            if (columnsToBeInserted.length === 0) {
                getCurrentTerminalSession().createEntry(this.fullCommand, ["Comando INSERT incorreto", "Nenhuma coluna fornecida para inserção"], "error");
                return;
            }

            if (t[3]?.toLowerCase() !== "values") {
                getCurrentTerminalSession().createEntry(this.fullCommand, ["Comando INSERT incorreto", "Sintaxe inválida: valores devem ser especificados após a lista de colunas"], "error");
                return;
            }

            this.getRowValuesAndInsert(4, schemaName, tableName, columnsToBeInserted);
        }

        getRowValuesAndInsert(startIndex: number, schemaName: string, tableName: string, columnsToBeInserted: string[]) {
            const t = this.tokens;
            const table = getCurrentDatabase()!.schemas[schemaName].tables[tableName]!;
            let depth = 0;
            let columnIndex = 0;
            const rowsToBeInserted: DB.Row[] = [];
            let row: DB.Row | null = null;
            let value = "";
            for (let i = startIndex; i < t.length; i++) {
                const token = t[i];

                if (token === "(") {
                    depth++;
                    if (depth === 1) {
                        row = new DB.Row(getTable(tableName, schemaName)!, {});
                        columnIndex = 0;
                        value = "";
                    }
                    continue;
                }

                if (token === ")") {
                    if (depth !== 1) {
                        getCurrentTerminalSession().createEntry(this.fullCommand, ["Comando INSERT incorreto", "Sintaxe inválida"], "error");
                        return;
                    }
                    row!.values[columnsToBeInserted[columnIndex]] = value;
                    depth--;

                    if (columnIndex + 1 !== columnsToBeInserted.length) {
                        getCurrentTerminalSession().createEntry(this.fullCommand, ["Comando INSERT incorreto", "Quantidade de valores diferente da quantidade de colunas"], "error");
                        return;
                    }
                    rowsToBeInserted.push(row!);
                    row = null;
                    columnIndex = 0;
                    value = "";
                    if (depth === 0 && i + 1 < t.length && t[i + 1] !== ",") {
                        getCurrentTerminalSession().createEntry(this.fullCommand, ["Comando INSERT incorreto", "Sintaxe inválida: valores devem ser separados por vírgula"], "error");
                        return;
                    }
                    continue;
                }

                if (token === "," && depth === 1) {
                    row!.values[columnsToBeInserted[columnIndex]] = value;
                    value = "";
                    columnIndex++;
                    if (columnIndex >= columnsToBeInserted.length) {
                        getCurrentTerminalSession().createEntry(this.fullCommand, ["Comando INSERT incorreto", "Valores em excesso"], "error");
                        return;
                    }
                    continue;
                }

                if (token === "," && depth === 0) {
                    continue;
                }
                if (depth === 0) {
                    getCurrentTerminalSession().createEntry(this.fullCommand, ["Comando INSERT incorreto", "Sintaxe inválida após os valores"], "error");
                    return;
                }
                value += token;
            }

            if (depth !== 0) {
                getCurrentTerminalSession().createEntry(this.fullCommand, ["Comando INSERT incorreto", "Sintaxe inválida: parênteses desbalanceados"], "error");
                return;
            }
            if (row !== null) {
                getCurrentTerminalSession().createEntry(this.fullCommand, ["Comando INSERT incorreto", "Sintaxe inválida"], "error");
                return;
            }
            if (rowsToBeInserted.length === 0) {
                getCurrentTerminalSession().createEntry(this.fullCommand, ["Comando INSERT incorreto", "Nenhuma linha fornecida"], "error");
                return;
            }

            const validatedRows = this.validateRowsTypes(rowsToBeInserted, table);
            if (typeof validatedRows === "string") {
                getCurrentTerminalSession().createEntry(this.fullCommand, ["Comando INSERT incorreto", validatedRows], "error");
                return;
            }

            let valuesBeforeIncrement: { column: string, value: number }[] = [];
            for (let i = 0; i < validatedRows.length; i++) {
                for (const columnName in table.columns) {
                    let col = table.columns[columnName]
                    if (!columnsToBeInserted.includes(columnName)) {
                        if (col.isCurrentTimestamp) {
                            if (compareTypes(col.type, types.DATE))
                                validatedRows[i].values[columnName] = SQLDate.now();
                            if (compareTypes(col.type, types.TIME))
                                validatedRows[i].values[columnName] = SQLTime.now();
                            continue;
                        }
                        if (col.isNotNull) {
                            if (col.defaultValue !== undefined) {
                                validatedRows[i].values[columnName] = col.defaultValue;
                                continue;
                            } else if (col.isAutoIncrement) {
                                valuesBeforeIncrement.push({ column: columnName, value: col.incrementCounter });
                                validatedRows[i].values[columnName] = col.increment();
                                continue;
                            } else {
                                getCurrentTerminalSession().createEntry(this.fullCommand, ["Comando INSERT incorreto", `Coluna "${columnName}" é NOT NULL e não foi fornecido valor ou valor padrão`], "error");
                                table.revertAutoIncrementValues(valuesBeforeIncrement);
                                return;
                            }
                        }
                        if (col.isAutoIncrement) {
                            valuesBeforeIncrement.push({ column: columnName, value: col.incrementCounter });
                            validatedRows[i].values[columnName] = col.increment();
                            continue;
                        }
                        if (col.defaultValue !== undefined) {
                            validatedRows[i].values[columnName] = col.defaultValue;
                            continue;
                        }

                        validatedRows[i].values[columnName] = null;
                    } else {
                        if (col.isNotNull) {
                            if (validatedRows[i].values[columnName] === null || validatedRows[i].values[columnName] === undefined) {
                                getCurrentTerminalSession().createEntry(this.fullCommand, ["Comando INSERT incorreto", `Coluna "${columnName}" é NOT NULL e foi fornecido valor nulo`], "error");
                                table.revertAutoIncrementValues(valuesBeforeIncrement);
                                return;
                            }

                            if (col.isAutoIncrement) {
                                if (!(col.incrementCounter > validatedRows[i].values[columnName])) {
                                    col.incrementCounter = validatedRows[i].values[columnName] + 1;
                                }
                            }
                        }
                    }
                }
            }
            for (const columnName in table.columns) {
                if (table.columns[columnName].isUnique) {
                    const column = table.columns[columnName];
                    const existingValues = new Set(table.rows.map(r => comparableValue(column, r.values[columnName])));
                    const insertedValues = new Set();
                    for (const row of validatedRows) {
                        const value = comparableValue(column, row.values[columnName]);

                        if (value === null) continue;
                        if (existingValues.has(value)) {
                            getCurrentTerminalSession().createEntry(this.fullCommand, ["Comando INSERT incorreto", `Coluna "${columnName}" é UNIQUE e o valor fornecido já existe`], "error");
                            table.revertAutoIncrementValues(valuesBeforeIncrement);
                            return;
                        }

                        if (insertedValues.has(value)) {
                            getCurrentTerminalSession().createEntry(this.fullCommand, ["Comando INSERT incorreto", `Coluna "${columnName}" é UNIQUE e o valor fornecido se repete em outra linha a ser inserida`], "error");
                            table.revertAutoIncrementValues(valuesBeforeIncrement);
                            return;
                        }

                        insertedValues.add(value);
                    }
                }

                if (table.columns[columnName].isForeignKey) {
                    const referencedTable = getTable(table.columns[columnName].reference!.table, table.columns[columnName].reference!.schema)!;
                    const referencedColumn = table.columns[columnName].reference!.column;
                    if (!referencedTable) {
                        getCurrentTerminalSession().createEntry(this.fullCommand, ["Comando INSERT incorreto", `Coluna "${columnName}" é FOREIGN KEY e a tabela referenciada "${table.columns[columnName].reference!.table}" não existe`], "error");
                        table.revertAutoIncrementValues(valuesBeforeIncrement);
                        return;
                    }
                    if (!referencedTable.columns[referencedColumn]) {
                        getCurrentTerminalSession().createEntry(this.fullCommand, ["Comando INSERT incorreto", `Coluna "${columnName}" é FOREIGN KEY e a coluna referenciada "${table.columns[columnName].reference!.column}" não existe na tabela "${table.columns[columnName].reference!.table}"`], "error");
                        table.revertAutoIncrementValues(valuesBeforeIncrement);
                        return;
                    }

                    for (const row of validatedRows) {
                        const value = comparableValue(table.columns[columnName], row.values[columnName]);
                        if (value === null) continue;
                        const target = referencedTable.columns[referencedColumn];
                        const exists = referencedTable.rows.some(ro => comparableValue(target, ro.values[referencedColumn]) === value);
                        if (!exists) {
                            getCurrentTerminalSession().createEntry(this.fullCommand, ["Comando INSERT incorreto", `Coluna "${columnName}" é FOREIGN KEY e o valor fornecido não existe na tabela referenciada`], "error");
                            table.revertAutoIncrementValues(valuesBeforeIncrement);
                            return;
                        }
                    }
                }
            }

            SGBDFunctions.insertRows(tableName, validatedRows, schemaName);
            getCurrentTerminalSession().createEntry(this.fullCommand, [`${validatedRows.length} linha(s) inserida(s) na tabela "${tableName}"`], "success");
        }

        validateRowsTypes(rows: DB.Row[], table: DB.Table): DB.Row[] | string {
            const newRows: DB.Row[] = [];
            for (const row of rows) {
                const newRow: DB.Row = new DB.Row(table, {})
                for (const columnName in row.values) {
                    if (typeof row.values[columnName] === "string" && row.values[columnName].toUpperCase() === "NULL") {
                        newRow.values[columnName] = null;
                        continue;
                    }
                    const colType = table.columns[columnName].type;
                    let value = row.values[columnName];
                    if (compareTypes(colType, types.TEXT) || compareTypes(colType, types.DATE)
                        || compareTypes(colType, types.TIME) || compareTypes(colType, types.VARCHAR(0))
                        || compareTypes(colType, types.ENUM([]))) {
                        if (!(value.startsWith("'") && value.endsWith("'") || value.startsWith('"') && value.endsWith('"'))) {
                            return "Tipo deve começar e acabar com \" ou \'"
                        }
                        value = (value as string).slice(1, value.length - 1);
                    }

                    const parsed = colType.parse(value);
                    if (!valueExists(parsed)) {
                        return `Valor inválido para a coluna "${columnName}"`
                    }

                    if (!table.columns[columnName].type.validate(parsed)) {
                        return `Valor inválido para a coluna "${columnName}"`
                    }
                    newRow.values[columnName] = parsed;
                }
                newRows.push(newRow);
            }

            return newRows;
        }
    }

    export class SQLSelect extends SQLCommand {

        constructor(fullCommand: string, tokens: string[]) {
            super(fullCommand, tokens);
        }

        execute() {
            try {
                const result = DB.Select.run(this.fullCommand, name => {
                    const { schemaName, tableName, error } = verifySchemaTableName(name);
                    if (error) throw new Error(error);
                    return getCurrentDatabase()!.schemas[schemaName!].tables[tableName!];
                });
                getCurrentTerminalSession().createEntry(
                    this.fullCommand,
                    [...DB.Select.format(result), `${result.rows.length} linha(s) retornada(s)`],
                    "success"
                );
            } catch (e) {
                getCurrentTerminalSession().createEntry(this.fullCommand, ["Erro no comando SELECT", e instanceof Error ? e.message : String(e)], "error");
            }
        }
    }

    export class SQLUpdate extends SQLCommand {

        constructor(fullCommand: string, tokens: string[]) {
            super(fullCommand, tokens);
        }

        execute() {
            try {
                const count = this.update();
                const message = count === 0
                    ? "Nenhuma linha encontrada para atualizar"
                    : `${count} linha(s) atualizada(s) com sucesso!`;
                getCurrentTerminalSession().createEntry(this.fullCommand, [message], count === 0 ? "info" : "success");
            } catch (e) {
                getCurrentTerminalSession().createEntry(this.fullCommand, ["Comando UPDATE incorreto", e instanceof Error ? e.message : String(e)], "error");
            }
        }

        /**
         * Interpreta, valida e aplica o UPDATE. Nada é alterado se alguma validação falhar.
         * @returns Quantidade de linhas atualizadas.
         */
        private update(): number {
            const tokens = DB.Where.tokenize(this.fullCommand).filter(token => token.type !== "end");
            const is = (index: number, word: string) =>
                tokens[index]?.type === "name" && tokens[index].text.toUpperCase() === word;

            // UPDATE [schema.]tabela SET ...
            const qualified = tokens[2]?.text === ".";
            const setIndex = qualified ? 4 : 2;
            if (!tokens[1] || !is(setIndex, "SET")) {
                throw new Error("Use UPDATE tabela SET coluna = valor [WHERE condição]");
            }

            const name = qualified ? `${tokens[1].text}.${tokens[3].text}` : tokens[1].text;
            const { schemaName, tableName, error } = verifySchemaTableName(name);
            if (error) throw new Error(error);
            const table = getTable(tableName!, schemaName!)!;
            const scope: DB.Where.Scope = {
                sources: [{ names: [tableName!, `${schemaName}.${tableName}`], table }]
            };

            // Separa as atribuições pelas vírgulas e encontra o WHERE, ignorando parênteses
            const assignmentTokens: DB.Where.Token[][] = [[]];
            let whereTokens: DB.Where.Token[] | null = null;
            let depth = 0;
            for (let i = setIndex + 1; i < tokens.length; i++) {
                if (tokens[i].text === "(") depth++;
                if (tokens[i].text === ")") depth--;
                if (depth === 0 && is(i, "WHERE")) {
                    whereTokens = tokens.slice(i + 1);
                    break;
                }
                if (depth === 0 && tokens[i].text === ",") assignmentTokens.push([]);
                else assignmentTokens[assignmentTokens.length - 1].push(tokens[i]);
            }
            if (whereTokens && whereTokens.length === 0) throw new Error("Condição WHERE vazia");

            // Interpreta cada "coluna = expressão"
            const assignments: { column: DB.Column, columnName: string, expression: DB.Where.Expr | null }[] = [];
            for (const [target, equals, ...value] of assignmentTokens) {
                if (!target || equals?.text !== "=" || value.length === 0) {
                    throw new Error("Cada atribuição deve ter o formato coluna = valor");
                }
                const columnName = target.type === "quotedName" ? target.text.slice(1, -1) : target.text;
                if (!Object.prototype.hasOwnProperty.call(table.columns, columnName)) {
                    throw new Error(`A coluna "${columnName}" não existe na tabela "${tableName}"`);
                }
                if (assignments.some(a => a.columnName === columnName)) {
                    throw new Error(`A coluna "${columnName}" foi atribuída mais de uma vez`);
                }
                const isDefault = value.length === 1 && value[0].text.toUpperCase() === "DEFAULT";
                assignments.push({
                    column: table.columns[columnName],
                    columnName,
                    expression: isDefault ? null : DB.Where.parse(value, scope)
                });
            }

            const condition = whereTokens ? DB.Where.parse(whereTokens, scope) : null;

            // Calcula as novas linhas a partir dos valores antigos
            const rowIndexes: number[] = [];
            const newRows: DB.Row[] = [];
            table.rows.forEach((row, index) => {
                const context = { rows: [row] };
                if (condition && !DB.Where.isTrue(condition.run(context))) return;

                const values = { ...row.values };
                for (const { column, columnName, expression } of assignments) {
                    const value = expression
                        ? this.convertValue(column, columnName, expression.run(context))
                        : column.defaultValue ?? null;
                    if (value === null && (column.isNotNull || column.isPrimaryKey)) {
                        throw new Error(`Coluna "${columnName}" é NOT NULL e não aceita valor nulo`);
                    }
                    values[columnName] = value;
                }

                const newRow = new DB.Row(table, values);
                newRow.name = row.name;
                rowIndexes.push(index);
                newRows.push(newRow);
            });

            if (rowIndexes.length === 0) return 0;

            // Estado da tabela caso a atualização seja aplicada
            const finalRows = table.rows.slice();
            rowIndexes.forEach((rowIndex, i) => finalRows[rowIndex] = newRows[i]);

            for (const { column, columnName } of assignments) {
                this.verifyUnique(column, columnName, finalRows);
                this.verifyForeignKey(column, columnName, newRows, table, finalRows);
                this.verifyReferences(columnName, schemaName!, tableName!, table, finalRows);
            }

            for (const { column, columnName } of assignments) {
                if (!column.isAutoIncrement) continue;
                for (const row of newRows) {
                    column.incrementCounter = Math.max(column.incrementCounter, row.values[columnName] + 1);
                }
            }

            SGBDFunctions.editRows(tableName!, rowIndexes, newRows, schemaName!);
            return rowIndexes.length;
        }

        /** Confere se o valor é compatível com o tipo da coluna e o converte. */
        private convertValue(column: DB.Column, columnName: string, value: DB.Where.Value): any {
            if (value === null) return null;

            const type = column.type.name as string;
            const expected = type === "INTEGER" || type === "FLOAT" ? "number"
                : type === "BOOLEAN" ? "boolean"
                    : "string";
            const invalid = new Error(`Valor inválido para a coluna "${columnName}": ${value}`);

            if (typeof value !== expected) throw invalid;
            if (type === "INTEGER" && !Number.isInteger(value)) throw invalid;

            const parsed: any = column.type.parse(value as any);
            if (!valueExists(parsed) || !column.type.validate(parsed)) throw invalid;
            return parsed;
        }

        /** Retorna uma forma comparável do valor, pois datas e horas podem ser objetos. */
        private comparable(column: DB.Column, value: any): any {
            if (value === null || value === undefined) return null;
            if (compareTypes(column.type, types.DATE)) return SQLDate.toString(column.type.parse(value) as any);
            if (compareTypes(column.type, types.TIME)) return SQLTime.toString(column.type.parse(value) as any);
            return value;
        }

        /** Impede valores repetidos em colunas UNIQUE ou PRIMARY KEY. */
        private verifyUnique(column: DB.Column, columnName: string, finalRows: DB.Row[]) {
            if (!column.isUnique && !column.isPrimaryKey) return;
            const seen = new Set<any>();
            for (const row of finalRows) {
                const value = this.comparable(column, row.values[columnName]);
                if (value === null) continue;
                if (seen.has(value)) {
                    throw new Error(`Coluna "${columnName}" é UNIQUE e o valor "${value}" ficaria repetido`);
                }
                seen.add(value);
            }
        }

        /** Exige que os novos valores de uma FOREIGN KEY existam na tabela referenciada. */
        private verifyForeignKey(column: DB.Column, columnName: string, newRows: DB.Row[],
            table: DB.Table, finalRows: DB.Row[]) {
            if (!column.isForeignKey || !column.reference) return;

            const reference = column.reference;
            const referencedTable = getTable(reference.table, reference.schema);
            const referencedColumn = referencedTable?.columns[reference.column];
            if (!referencedTable || !referencedColumn) {
                throw new Error(`A referência da coluna "${columnName}" não existe`);
            }

            const rows = referencedTable === table ? finalRows : referencedTable.rows;
            const existing = new Set(rows.map(r => this.comparable(referencedColumn, r.values[reference.column])));
            for (const row of newRows) {
                const value = this.comparable(column, row.values[columnName]);
                if (value !== null && !existing.has(value)) {
                    throw new Error(`Coluna "${columnName}" é FOREIGN KEY e o valor "${value}" não existe na tabela referenciada`);
                }
            }
        }

        /** Impede alterar um valor que ainda é usado por uma chave estrangeira. */
        private verifyReferences(columnName: string, schemaName: string, tableName: string,
            table: DB.Table, finalRows: DB.Row[]) {
            const references = getCurrentDatabase()!.getReferencesToColumn({
                schema: schemaName, table: tableName, column: columnName
            });
            if (references.length === 0) return;

            const column = table.columns[columnName];
            const remaining = new Set(finalRows.map(r => this.comparable(column, r.values[columnName])));
            const removed = new Set(table.rows
                .map(r => this.comparable(column, r.values[columnName]))
                .filter(value => value !== null && !remaining.has(value)));
            if (removed.size === 0) return;

            for (const reference of references) {
                const referencing = getTable(reference.table, reference.schema);
                if (!referencing) continue;
                const rows = referencing === table ? finalRows : referencing.rows;
                const referencingColumn = referencing.columns[reference.column];
                if (rows.some(r => removed.has(this.comparable(referencingColumn, r.values[reference.column])))) {
                    throw new Error(`Não é possível alterar "${columnName}": o valor é referenciado em ${reference.schema}.${reference.table}.${reference.column}`);
                }
            }
        }
    }

    /**
     * Agrupa comandos de sistema como USE.
     */
    export class SystemCommands extends SQLCommand {

        /**
         * Cria um executor para comandos de sistema tokenizados.
         * @param fullCommand - Texto original do comando.
         * @param tokens - Tokens gerados a partir do comando.
         */
        constructor(fullCommand: string, tokens: string[]) {
            super(fullCommand, tokens);
        }

        execute() {
            if (this.tokens[0]?.toLowerCase() === "use") {
                this.use();
            }
        }

        /**
         * Executa o comando USE para trocar a database ativa.
         */
        use() {
            const type = this.tokens[1]?.toLowerCase();
            const target = this.tokens[2];

            if (type !== "database" && type !== "schema") {
                getCurrentTerminalSession().createEntry(this.fullCommand, ["Comando USE incorreto", "Tipo de objeto inválido. Use 'DATABASE' ou 'SCHEMA'."], "error");
                return;
            }

            if (!target) {
                getCurrentTerminalSession().createEntry(this.fullCommand, ["Comando USE incorreto", "Nome é obrigatório"], "error");
                return;
            }

            if (type === "schema") {
                if (this.tokens.length > 3) {
                    getCurrentTerminalSession().createEntry(this.fullCommand, ["Comando USE incorreto", "Nome do SCHEMA deve ser uma única palavra"], "error");
                    return;
                }
                if (!valueExists(getCurrentDatabase()?.schemas[target])) {
                    getCurrentTerminalSession().createEntry(this.fullCommand, [`SCHEMA "${target}" não existe`], "error");
                    return;
                }
                currentSchema = target;
                currentTable = null;
                refreshUI();
                getCurrentTerminalSession().createEntry(this.fullCommand, [`Schema "${target}" selecionado`], "success");
                return;
            }

            if (this.tokens.length > 3) {
                getCurrentTerminalSession().createEntry(this.fullCommand, ["Comando USE incorreto", "Nome da DATABASE deve ser uma única palavra"], "error");
                return;
            }
            if (!databases[target]) {
                getCurrentTerminalSession().createEntry(this.fullCommand, [`Database "${target}" não existe`], "error");
                return;
            }
            currentDatabase = target;
            currentSchema = null;
            currentTable = null;
            refreshUI();
            getCurrentTerminalSession().createEntry(this.fullCommand, [`Database "${target}" selecionada`], "success");

        }
    }

    /**
     * Resolve e valida um nome de tabela com ou sem schema explícito.
     * @param name - Nome no formato `tabela` ou `schema.tabela`.
     * @param shouldVerifyTable - Indica se a existência da tabela deve ser validada.
     * @returns Nomes resolvidos e uma mensagem de erro, quando houver.
     */
    export function verifySchemaTableName(name: string, shouldVerifyTable: boolean = true): { schemaName: string | null, tableName: string | null, error: string | null } {
        let schemaName: string;
        let tableName: string;
        if (currentDatabase == null) {
            return { schemaName: null, tableName: null, error: "Nenhuma database selecionada" };
        }
        if (name.includes(".")) {
            if (name.split(".").length !== 2) {
                return { schemaName: null, tableName: null, error: "Nome de tabela inválido. Use o formato SCHEMA.TABELA" };
            }

            schemaName = name.split(".")[0];
            tableName = name.split(".")[1];

            if (!getCurrentDatabase()!.schemas[schemaName]) {
                return { schemaName: null, tableName: null, error: `Schema "${schemaName}" não existe na database "${currentDatabase}"` };
            }
        } else {
            if (currentSchema === null) {
                return { schemaName: null, tableName: null, error: "Nenhum schema selecionado" };
            }
            schemaName = currentSchema!;
            tableName = name;
        }
        if (shouldVerifyTable && !getCurrentDatabase()!.schemas[schemaName].tables[tableName]) {
            return { schemaName: null, tableName: null, error: `Tabela "${tableName}" não existe no schema "${schemaName}"` };
        }
        return { schemaName: schemaName, tableName: tableName, error: null };
    }

    /**
     * Analisa uma definição de coluna do SQL e cria a instância correspondente.
     * @param columnDef - Tokens que compõem a definição da coluna.
     * @returns Coluna parseada ou mensagem de erro.
     */
    export function parseColumn(columnDef: string[], table: DB.Table): { column: DB.Column | null, error: string | null } {
        if (columnDef.length < 2) {
            return { column: null, error: "Definição de coluna inválida" };
        }
        if (!isValidSQLName(columnDef[0])) {
            return { column: null, error: `Nome de coluna inválido: "${columnDef[0]}"` };
        }
        if (keyWords.includes(columnDef[0].toLowerCase())) {
            return { column: null, error: `Nome de coluna não pode ser uma palavra-chave reservada: "${columnDef[0]}"` };
        }

        const columnName = columnDef[0];
        const rawColumnType = columnDef[1].toLowerCase();
        let columnType: DataTypes.DataType;
        if (rawColumnType === "int") {
            columnType = types.INTEGER;
        } else {
            columnType = DataTypes.createDataTypeFromString(rawColumnType.toUpperCase() as DataTypes.TDataTypeAsString);
        }
        if (!valueExists(columnType)) {
            return { column: null, error: `Tipo de coluna inválido: "${columnDef[1]}"` };
        }

        const column = new DB.Column(columnName, table, columnType);

        if (compareTypes(columnType, types.ENUM([]))) {
            const enumStartIndex = columnDef.findIndex(token => token === "(");
            if (enumStartIndex === -1) {
                return { column: null, error: "ENUM inválido: falta parêntese de abertura" };
            }

            const enumEndIndex = columnDef.findIndex(token => token === ")");
            if (enumEndIndex === -1) {
                return { column: null, error: "ENUM inválido: falta parêntese de fechamento" };
            }

            const enumValues = columnDef.slice(enumStartIndex + 1, enumEndIndex);
            if (enumValues.length === 0) {
                return { column: null, error: "ENUM deve possuir pelo menos um valor" };
            }

            for (let i = 0; i < enumValues.length; i++) {
                const token = enumValues[i];
                if (i % 2 === 0) {
                    if (token === ",") {
                        return { column: null, error: "Valor ENUM inválido" };
                    }
                    if (!token.startsWith('"') || !token.endsWith('"')) {
                        return { column: null, error: "Valores ENUM devem estar entre aspas" };
                    }
                } else {
                    if (token !== ",") {
                        return { column: null, error: "Valores ENUM devem ser separados por vírgula" };
                    }
                }
            }
            (column.type as DataTypes.EnumType).setAllowedValues(
                enumValues.filter(token => token !== ",").map(token => {
                    if (token.startsWith('"') && token.endsWith('"')) {
                        return token.slice(1, -1);
                    }
                    return token;
                })
            );
        }

        if (compareTypes(columnType, types.VARCHAR(0))) {
            const varcharStartIndex = columnDef.findIndex(token => token === "(");
            if (varcharStartIndex === -1) {
                return { column: null, error: "VARCHAR inválido: falta parêntese de abertura" };
            }

            const varcharEndIndex = columnDef.findIndex(token => token === ")");
            if (varcharEndIndex === -1) {
                return { column: null, error: "VARCHAR inválido: falta parêntese de fechamento" };
            }

            const varcharValues = columnDef.slice(varcharStartIndex + 1, varcharEndIndex);
            if (varcharValues.length === 0) {
                return { column: null, error: "VARCHAR deve possuir um valor máximo" };
            }

            if (varcharValues.length !== 1) {
                return { column: null, error: "VARCHAR deve possuir apenas um valor máximo" };
            }
            const varcharValue = varcharValues[0];
            if (!/^\d+$/.test(varcharValue)) {
                return { column: null, error: "Valor máximo de VARCHAR deve ser um número" };
            }
            const varcharMaxLength = parseInt(varcharValue);
            if (isNaN(varcharMaxLength) || varcharMaxLength <= 0) {
                return { column: null, error: "Valor máximo de VARCHAR inválido" };
            }
            (column.type as DataTypes.VarcharType).setMaxLength(varcharMaxLength);
        }

        const optionsStart = compareTypes(columnType, types.ENUM([])) || compareTypes(columnType, types.VARCHAR(0))
            ? columnDef.findIndex(token => token === ")") + 1 : 2;
        const optionsError = validateColumnOptionTokens(columnDef.slice(optionsStart), true);
        if (optionsError) {
            return { column: null, error: optionsError };
        }

        const primaryValidation = validateCompoundKeyword("primary", "key", "PRIMARY KEY", columnDef);
        if (typeof primaryValidation === "string") {
            return { column: null, error: primaryValidation };
        }
        column.isPrimaryKey = primaryValidation === 1;

        const foreignValidation = validateCompoundKeyword("foreign", "key", "FOREIGN KEY", columnDef);
        if (typeof foreignValidation === "string") {
            return { column: null, error: foreignValidation };
        }
        column.isForeignKey = foreignValidation === 1;

        const notNullValidation = validateCompoundKeyword("not", "null", "NOT NULL", columnDef);
        if (typeof notNullValidation === "string") {
            return { column: null, error: notNullValidation };
        }
        column.isNotNull = notNullValidation === 1;

        const uniqueValidation = validateSingleKeyword("unique", "UNIQUE", columnDef);
        if (typeof uniqueValidation === "string") {
            return { column: null, error: uniqueValidation };
        }
        column.isUnique = uniqueValidation === 1;

        const autoIncrementValidation = validateSingleKeyword("auto_increment", "AUTO_INCREMENT", columnDef);
        if (typeof autoIncrementValidation === "string") {
            return { column: null, error: autoIncrementValidation };
        }
        column.isAutoIncrement = autoIncrementValidation === 1;

        const defaultValidation = validateSingleKeyword("default", "DEFAULT", columnDef);
        if (typeof defaultValidation === "string") {
            return { column: null, error: defaultValidation };
        }
        column.hasDefault = defaultValidation === 1;

        const currentTimestampValidation = validateSingleKeyword("current_timestamp", "CURRENT_TIMESTAMP", columnDef);
        if (typeof currentTimestampValidation === "string") {
            return { column: null, error: currentTimestampValidation };
        }
        column.isCurrentTimestamp = currentTimestampValidation === 1;

        if (column.hasDefault) {
            const defaultIndex = columnDef.findIndex(token => token.toLowerCase() === "default");
            if (defaultIndex === -1 || defaultIndex === columnDef.length - 1) {
                return { column: null, error: "DEFAULT deve ser seguido de um valor" };
            }
            const defaultValue = columnDef[defaultIndex + 1];

            if (compareTypes(columnType, types.TEXT) || compareTypes(columnType, types.DATE) || compareTypes(columnType, types.TIME)) {
                if (!(defaultValue.startsWith("'") && defaultValue.endsWith("'") || defaultValue.startsWith('"') && defaultValue.endsWith('"'))) {
                    return { column: null, error: "Tipo deve começar e acabar com \" ou \'" }
                }
            }
            const parsedDefaultValue = columnType.parse(defaultValue);
            if (!valueExists(parsedDefaultValue) || columnType.validate(parsedDefaultValue) === false) {
                return { column: null, error: `Valor DEFAULT inválido para ${columnType.name}` }
            }

            column.defaultValue = parsedDefaultValue;
        }

        const hasReferences = columnDef.some(token => token.toLowerCase() === "references");

        if (hasReferences && !column.isForeignKey) {
            return { column: null, error: "REFERENCES só pode ser usado com FOREIGN KEY" };
        }

        if (column.isForeignKey) {
            const referencesCount = columnDef.filter(token => token.toLowerCase() === "references").length;
            if (referencesCount > 1) {
                return { column: null, error: "Apenas um REFERENCES é permitido" };
            }
            const referencesIndex = columnDef.findIndex(token => token.toLowerCase() === "references");
            if (referencesIndex <= 0 || columnDef[referencesIndex - 1].toLowerCase() !== "key") {
                return { column: null, error: "FOREIGN KEY deve ser seguido de REFERENCES" };
            }
            if (referencesIndex + 4 >= columnDef.length || columnDef[referencesIndex + 2] !== "(" ||
                columnDef[referencesIndex + 4] !== ")") {
                return { column: null, error: "REFERENCES inválido" };
            }

            const name = columnDef[referencesIndex + 1];
            const { schemaName, tableName, error } = verifySchemaTableName(name);
            if (error) {
                return { column: null, error: error };
            }
            if (!schemaName || !tableName) return { column: null, error: "Algo deu terrivelmente errado" };
            const refTable = getCurrentDatabase()!.schemas[schemaName].tables[tableName];

            if (refTable === null) {
                return { column: null, error: `Tabela de referência "${tableName}" não existe no schema "${schemaName}"` };
            }
            const refColumn = refTable.columns[columnDef[referencesIndex + 3]];
            if (refColumn === undefined) {
                return { column: null, error: `Coluna de referência "${columnDef[referencesIndex + 3]}" não existe na tabela "${columnDef[referencesIndex + 1]}"` };
            }
            if (!compareTypes(refColumn.type, columnType)) {
                return { column: null, error: `Tipo da coluna de referência "${columnDef[referencesIndex + 3]}" na tabela "${columnDef[referencesIndex + 1]}" não corresponde ao tipo da coluna atual` };
            }
            if (!refColumn.isUnique && !refColumn.isPrimaryKey) {
                return { column: null, error: `Coluna de referência "${columnDef[referencesIndex + 3]}" na tabela "${columnDef[referencesIndex + 1]}" não é UNIQUE` };
            }

            column.reference = {
                schema: schemaName,
                table: tableName,
                column: refColumn.name
            };
        }

        // Verificação da integridade com outras características da coluna

        if (column.isPrimaryKey) {
            column.isNotNull = true;
            column.isUnique = true;
        }

        if (column.isAutoIncrement) {
            if (!compareTypes(columnType, types.INTEGER)) {
                return { column: null, error: "AUTO_INCREMENT só pode ser usado em colunas INTEGER" };
            }

            if (column.isForeignKey) {
                return { column: null, error: "AUTO_INCREMENT não pode ser usado com FOREIGN KEY" };
            }

            if (column.hasDefault) {
                return { column: null, error: "AUTO_INCREMENT não pode ser usado com DEFAULT" };
            }

            if (column.isCurrentTimestamp) {
                return { column: null, error: "AUTO_INCREMENT não pode ser usado com CURRENT_TIMESTAMP" };
            }

            column.isNotNull = true;
            column.isUnique = true;
        }

        if (column.isCurrentTimestamp) {
            column.isNotNull = true;
            if (!compareTypes(columnType, types.DATE) && !compareTypes(columnType, types.TIME)) {
                return { column: null, error: "CURRENT_TIMESTAMP só pode ser usado em colunas DATE ou TIME" };
            }

            if (column.isForeignKey) {
                return { column: null, error: "CURRENT_TIMESTAMP não pode ser usado com FOREIGN KEY" };
            }

            if (column.hasDefault) {
                return { column: null, error: "CURRENT_TIMESTAMP não pode ser usado com DEFAULT" };
            }
        }

        if (column.isForeignKey) {
            if (column.isAutoIncrement) {
                return { column: null, error: "FOREIGN KEY não pode ser usado com AUTO_INCREMENT" };
            }

            if (column.isCurrentTimestamp) {
                return { column: null, error: "FOREIGN KEY não pode ser usado com CURRENT_TIMESTAMP" };
            }
        }

        if (column.isUnique && column.hasDefault) {
            if (table.rows.length > 1) {
                return { column: null, error: `Não é possível adicionar a coluna "${column.name}" com UNIQUE e valor padrão, pois já existem múltiplas linhas na tabela.` };
            } else {
                const defaultValue = column.type.parse(column.defaultValue);
                if (table.indexes[column.name]?.has(defaultValue)) {
                    return { column: null, error: `Não é possível adicionar a coluna "${column.name}" com UNIQUE e valor padrão, pois o valor padrão já existe na tabela.` };
                }
            }
        }

        return { column: column, error: null };
    }

    /**
     * Valida palavras-chave compostas, como PRIMARY KEY ou NOT NULL.
     */
    export function validateCompoundKeyword(first: string, second: string, name: string, words: string[]): number | string {
        const firstCount = countTokenSequence(words, first);
        const compoundCount = countTokenSequence(words, first, second);
        if (firstCount !== compoundCount) {
            return `${name}: ${first.toUpperCase()} deve ser seguido de ${second.toUpperCase()}`;
        }
        if (compoundCount > 1) {
            return `${name}: definido mais de uma vez`;
        }
        return compoundCount;
    }

    /**
     * Valida palavras-chave simples, como UNIQUE ou DEFAULT.
     */
    export function validateSingleKeyword(keyword: string, name: string, words: string[]): number | string {
        const count = countTokenSequence(words, keyword);
        if (count > 1) {
            return `${name} definido mais de uma vez`;
        }
        return count;
    }

    /**
     * Valida opções de coluna.
     */
    export function validateColumnOptionTokens(words: string[], isSet: boolean): string | null {
        const seen = new Set<string>();
        let index = 0;

        const markSeen = (option: string): string | null => {
            if (seen.has(option)) return `${option} definido mais de uma vez`;
            seen.add(option);
            return null;
        };

        while (index < words.length) {
            const original = words[index];
            const token = original.toLowerCase();

            // Opções compostas: PRIMARY KEY, FOREIGN KEY, NOT NULL
            if (token === "primary" || token === "foreign" || token === "not") {
                const expectedSecond = token === "not" ? "null" : "key";
                const second = words[index + 1]?.toLowerCase();

                if (second !== expectedSecond) {
                    return `${token.toUpperCase()} deve ser seguido de ${expectedSecond.toUpperCase()}`;
                }

                const optionName = `${token.toUpperCase()} ${expectedSecond.toUpperCase()}`;
                const duplicated = markSeen(optionName);
                if (duplicated) return duplicated;

                index += 2;

                // FOREIGN KEY REFERENCES tabela ( coluna )
                if (token === "foreign" && isSet) {
                    const refIndex = index;
                    const hasValidReferences =
                        words[refIndex]?.toLowerCase() === "references" &&
                        words[refIndex + 1] !== undefined &&
                        words[refIndex + 2] === "(" &&
                        words[refIndex + 3] !== undefined &&
                        words[refIndex + 4] === ")";

                    if (!hasValidReferences) {
                        return "FOREIGN KEY deve ser seguido de REFERENCES tabela ( coluna )";
                    }

                    index += 5;
                }

                continue;
            }

            // Opções simples
            if (token === "unique" || token === "auto_increment" || token === "current_timestamp") {
                const duplicated = markSeen(token.toUpperCase());
                if (duplicated) return duplicated;

                index++;
                continue;
            }

            // DEFAULT [valor]
            if (token === "default") {
                const duplicated = markSeen("DEFAULT");
                if (duplicated) return duplicated;

                index++;

                if (isSet) {
                    if (index >= words.length) return "DEFAULT deve ser seguido de um valor";
                    index++; // pula o valor, que pode coincidir com uma palavra-chave
                }

                continue;
            }

            return `Opção inválida: "${original}"`;
        }

        return null;
    }

    /**
     * Conta quantas vezes uma sequência de tokens aparece.
     * @param tokens - Lista de tokens de entrada.
     * @param sequence - Sequência a ser procurada.
     * @returns Número de ocorrências encontradas.
     */
    export function countTokenSequence(tokens: string[], ...sequence: string[]): number {
        const lowerTokens = tokens.map(token => token.toLowerCase());
        const lowerSequence = sequence.map(token => token.toLowerCase());
        let count = 0;
        for (let i = 0; i <= lowerTokens.length - lowerSequence.length; i++) {
            let matches = true;
            for (let j = 0; j < lowerSequence.length; j++) {
                if (lowerTokens[i + j] !== lowerSequence[j]) {
                    matches = false;
                    break;
                }
            }
            if (matches) {
                count++;
            }
        }
        return count;
    }

    /**
     * Divide a lista de tokens em definições de colunas separadas por vírgula.
     * @param tokens - Tokens da cláusula de colunas.
     * @returns Lista de definições de coluna.
     */
    export function splitColumnDefinitions(tokens: string[]): string[][] {
        const columns: string[][] = [];
        let current: string[] = [];
        let depth = 0;

        for (const token of tokens) {
            if (token === "(") {
                depth++;
            }
            if (token === ")") {
                depth--;
            }
            if (token === "," && depth === 0) {
                columns.push(current);
                current = [];
                continue;
            }
            current.push(token);
        }

        if (current.length > 0 || tokens[tokens.length - 1] === ",") {
            columns.push(current);
        }

        return columns;
    }

    /**
 * Tokeniza uma string SQL em palavras e símbolos relevantes.
 * @param sql - Texto SQL original.
 * @returns Lista de tokens resultantes.
 */
    export function tokenizeSQL(sql: string): string[] {

        const tokens: string[] = [];

        let current = "";
        let quote: string | null = null;

        for (let i = 0; i < sql.length; i++) {

            const char = sql[i];

            if (quote !== null) {

                current += char;

                if (char === quote) {

                    if (sql[i + 1] === quote) {
                        current += sql[i + 1];
                        i++;
                    } else {
                        quote = null;
                    }
                }

                continue;
            }

            if (char === "'" || char === '"') {

                if (current) {
                    tokens.push(current);
                    current = "";
                }

                quote = char;
                current += char;

                continue;
            }

            if (/\s/.test(char)) {

                if (current) {
                    tokens.push(current);
                    current = "";
                }

                continue;
            }

            if ("(),;".includes(char)) {

                if (current) {
                    tokens.push(current);
                    current = "";
                }

                tokens.push(char);

                continue;
            }

            current += char;
        }

        if (current) {
            tokens.push(current);
        }

        return tokens;
    }
}

// #endregion

// #region Logical

const logical = document.getElementById("logical")!;
const camera = document.getElementById("camera")!;
let connectionsSvg = document.getElementById("logical-connections")! as unknown as SVGSVGElement;

let draggingCamera = false;
let cameraX = 0;
let cameraY = 0;
let zoom = 1;
let lastMouseX = 0;
let lastMouseY = 0;

let draggingTable: HTMLElement | null = null
let moved = false;

let tablesLogical: Record<string, {
    table: DB.Table,
    element: HTMLElement,
    columns: Record<string, {
        column: DB.Column,
        element: HTMLElement
        row: number
    }>
}> = {};

const logicalConnections: {
    from: {
        table: string;
        column: string;
    };
    to: {
        table: string;
        column: string;
    };
    path: SVGPathElement;
    fromSide: "left" | "right";
    toSide: "left" | "right";
}[] = [];

/** Atualiza o diagrama lógico da database selecionada. */
function refreshLogical() {
    camera.innerHTML = "";
    tablesLogical = {};
    connectionsSvg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    connectionsSvg.id = "logical-connections";
    camera.appendChild(connectionsSvg);
    logicalConnections.length = 0;
    drawTables(new Map());
    createSVGPaths();

    requestAnimationFrame(() => {
        const posicoes = calculateTablesPositions();
        const tabelas = [...posicoes.entries()];

        if (tabelas.length === 0) {
            drawConnectionLines();
            return;
        }

        const largura = Math.max(...tabelas.map(([nome, p]) => p.x + tablesLogical[nome].element.offsetWidth)
        );

        const altura = Math.max(...tabelas.map(([nome, p]) => p.y + tablesLogical[nome].element.offsetHeight));

        const deslocamentoX = (camera.clientWidth - largura) / 2;
        const deslocamentoY = (camera.clientHeight - altura) / 2;

        for (const [nome, posicao] of tabelas) {
            const tabela = tablesLogical[nome];

            if (!tabela) continue;

            const x = posicao.x + deslocamentoX;
            const y = posicao.y + deslocamentoY;

            tabela.element.dataset.x = String(x);
            tabela.element.dataset.y = String(y);
            tabela.element.style.transform = `translate(${x}px, ${y}px)`;
        }

        drawConnectionLines();
    });
}

/** Calcula as posições das tabelas no diagrama lógico. */
function calculateTablesPositions(): Map<string, { x: number; y: number }> {
    const graph = new dagre.graphlib.Graph();

    graph.setDefaultEdgeLabel(() => ({}));

    graph.setGraph({
        rankdir: "LR",
        nodesep: 40,
        ranksep: 60,
        marginx: 100,
        marginy: 0
    });

    for (const [nome, dados] of Object.entries(tablesLogical)) {
        graph.setNode(nome, {
            width: dados.element.offsetWidth,
            height: dados.element.offsetHeight
        });
    }

    for (const conexao of logicalConnections) {
        if (graph.hasNode(conexao.from.table) && graph.hasNode(conexao.to.table)) {
            graph.setEdge(conexao.from.table, conexao.to.table);
        }
    }

    dagre.layout(graph);

    const posicoes = new Map<string, { x: number; y: number }>();

    for (const nome of graph.nodes()) {
        const no = graph.node(nome);

        posicoes.set(nome, {
            x: no.x - no.width / 2,
            y: no.y - no.height / 2
        });
    }

    return posicoes;
}

/** Desenha as tabelas nas posições calculadas do diagrama. */
function drawTables(posicoes: Map<string, { x: number; y: number }>) {
    for (const schema of Object.values(getCurrentDatabase()?.schemas ?? {})) {
        for (const table of Object.values(schema.tables)) {
            const divTabelaLogical = document.createElement("div");
            divTabelaLogical.classList.add("tabela-logical");
            const posicao = posicoes.get(table.name) ?? { x: 0, y: 0 };

            divTabelaLogical.dataset.x = posicao.x + "";
            divTabelaLogical.dataset.y = posicao.y + "";
            divTabelaLogical.addEventListener("pointerdown", (event) => {
                moved = false;
                event.stopPropagation();
                draggingTable = divTabelaLogical;
                lastMouseX = event.clientX;
                lastMouseY = event.clientY;
            });
            divTabelaLogical.style.transform = `translate(${posicao.x}px, ${posicao.y}px)`;
            camera.appendChild(divTabelaLogical);

            const details = document.createElement("details");
            details.open = true;
            details.addEventListener("toggle", () => {
                requestAnimationFrame(drawConnectionLines);
            });
            divTabelaLogical.appendChild(details);

            const summary = document.createElement("summary");
            summary.innerHTML = `
            <div>
                <svg viewBox="0 -960 960 960" fill="currentColor">
                    <path d="M504-480 320-664l56-56 240 240-240 240-56-56 184-184Z"/>
                </svg>
                <p>${schema.name}.${table.name}</p>
            </div>
            `;
            summary.addEventListener("click", (event) => {
                if (moved) {
                    event.preventDefault();
                    event.stopPropagation();
                }
            });
            details.appendChild(summary);

            const configDiv = document.createElement("div");
            summary.appendChild(configDiv);

            const configSVG = document.createElementNS("http://www.w3.org/2000/svg", "svg");
            configSVG.setAttribute("viewBox", "0 -960 960 960");
            configSVG.setAttribute("fill", "currentColor");
            configSVG.addEventListener("click", (event) => {
                event.stopPropagation();
                table.onConfig?.();
            });
            configDiv.appendChild(configSVG);

            const configPath = document.createElementNS("http://www.w3.org/2000/svg", "path");
            configPath.setAttribute("d", "m370-80-16-128q-13-5-24.5-12T307-235l-119 50L78-375l103-78q-1-7-1-13.5v-27q0-6.5 1-13.5L78-585l110-190 119 50q11-8 23-15t24-12l16-128h220l16 128q13 5 24.5 12t22.5 15l119-50 110 190-103 78q1 7 1 13.5v27q0 6.5-2 13.5l103 78-110 190-118-50q-11 8-23 15t-24 12L590-80H370Zm70-80h79l14-106q31-8 57.5-23.5T639-327l99 41 39-68-86-65q5-14 7-29.5t2-31.5q0-16-2-31.5t-7-29.5l86-65-39-68-99 42q-22-23-48.5-38.5T533-694l-13-106h-79l-14 106q-31 8-57.5 23.5T321-633l-99-41-39 68 86 64q-5 15-7 30t-2 32q0 16 2 31t7 30l-86 65 39 68 99-42q22 23 48.5 38.5T427-266l13 106Zm42-180q58 0 99-41t41-99q0-58-41-99t-99-41q-59 0-99.5 41T342-480q0 58 40.5 99t99.5 41Zm-2-140Z");
            configSVG.appendChild(configPath);

            const divColumns = document.createElement("div");
            details.appendChild(divColumns);

            const divHeader = document.createElement("div");
            divHeader.innerHTML = `
            <p>Coluna</p>
            <p>Tipo</p>
            <p>PK</p>
            <p>FK</p>
            <p>NN</p>
            <p>UQ</p>
            `;
            divColumns.appendChild(divHeader);

            tablesLogical[table.name] = {
                table: table,
                element: divTabelaLogical,
                columns: {}
            };

            let r = 1;

            for (let c of Object.values(table.columns)) {
                const divColumn = document.createElement("div");
                divColumn.innerHTML = `
                <p>${c.icon}${c.name}</p>
                <p style="color: var(--${c.type.color});">${c.type.name}</p>
                `;
                if (c.isPrimaryKey) {
                    divColumn.innerHTML += `
                    <p>
                        <svg style="--bg: var(--green9); --c: var(--green4);" viewBox="0 -960 960 960" fill="currentColor">
                            <path d="M382-240 154-468l57-57 171 171 367-367 57 57-424 424Z" />
                        </svg>
                    </p>
                    `;
                } else {
                    divColumn.innerHTML += `
                    <p>
                        <svg style="--bg: var(--red9); --c: var(--red4);" viewBox="0 -960 960 960" fill="currentcolor">
                            <path d="m256-200-56-56 224-224-224-224 56-56 224 224 224-224 56 56-224 224 224 224-56 56-224-224-224 224Z"/>
                        </svg>
                    </p>
                    `;
                }

                if (c.isForeignKey) {
                    divColumn.innerHTML += `
                    <p>
                        <svg style="--bg: var(--green9); --c: var(--green4);" viewBox="0 -960 960 960" fill="currentColor">
                            <path d="M382-240 154-468l57-57 171 171 367-367 57 57-424 424Z" />
                        </svg>
                    </p>
                    `;
                } else {
                    divColumn.innerHTML += `
                    <p>
                        <svg style="--bg: var(--red9); --c: var(--red4);" viewBox="0 -960 960 960" fill="currentcolor">
                            <path d="m256-200-56-56 224-224-224-224 56-56 224 224 224-224 56 56-224 224 224 224-56 56-224-224-224 224Z"/>
                        </svg>
                    </p>
                    `;
                }

                if (c.isNotNull) {
                    divColumn.innerHTML += `
                    <p>
                        <svg style="--bg: var(--green9); --c: var(--green4);" viewBox="0 -960 960 960" fill="currentColor">
                            <path d="M382-240 154-468l57-57 171 171 367-367 57 57-424 424Z" />
                        </svg>
                    </p>
                    `;
                } else {
                    divColumn.innerHTML += `
                    <p>
                        <svg style="--bg: var(--red9); --c: var(--red4);" viewBox="0 -960 960 960" fill="currentcolor">
                            <path d="m256-200-56-56 224-224-224-224 56-56 224 224 224-224 56 56-224 224 224 224-56 56-224-224-224 224Z"/>
                        </svg>
                    </p>
                    `;
                }

                if (c.isUnique) {
                    divColumn.innerHTML += `
                    <p>
                        <svg style="--bg: var(--green9); --c: var(--green4);" viewBox="0 -960 960 960" fill="currentColor">
                            <path d="M382-240 154-468l57-57 171 171 367-367 57 57-424 424Z" />
                        </svg>
                    </p>
                    `;
                } else {
                    divColumn.innerHTML += `
                    <p>
                        <svg style="--bg: var(--red9); --c: var(--red4);" viewBox="0 -960 960 960" fill="currentcolor">
                            <path d="m256-200-56-56 224-224-224-224 56-56 224 224 224-224 56 56-224 224 224 224-56 56-224-224-224 224Z"/>
                        </svg>
                    </p>
                    `;
                }

                divColumns.appendChild(divColumn);

                tablesLogical[table.name].columns[c.name] = {
                    column: c,
                    element: divColumn,
                    row: r
                };

                r++;
            }
        }
    }
}

/** Cria os caminhos SVG usados pelas conexões do diagrama. */
function createSVGPaths() {
    const defs = document.createElementNS("http://www.w3.org/2000/svg", "defs");
    const marker = document.createElementNS("http://www.w3.org/2000/svg", "marker");

    marker.setAttribute("id", "arrow");
    marker.setAttribute("viewBox", "0 0 10 10");
    marker.setAttribute("refX", "10");
    marker.setAttribute("refY", "5");
    marker.setAttribute("markerWidth", "8");
    marker.setAttribute("markerHeight", "8");
    marker.setAttribute("orient", "auto");

    const arrow = document.createElementNS("http://www.w3.org/2000/svg", "path");
    arrow.setAttribute("d", "M 0 0 L 10 5 L 0 10 Z");
    arrow.setAttribute("fill", "var(--blue6)");

    marker.appendChild(arrow);
    defs.appendChild(marker);
    connectionsSvg.appendChild(defs);

    for (const schema of Object.values(getCurrentDatabase()?.schemas ?? {})) {
        for (const table of Object.values(schema.tables)) {
            for (const column of Object.values(table.columns)) {
                if (!column.reference) continue;

                const path = document.createElementNS("http://www.w3.org/2000/svg", "path");

                path.setAttribute("fill", "none");
                path.setAttribute("stroke", "var(--blue6)");
                path.setAttribute("stroke-width", "2");
                path.setAttribute("stroke-linecap", "round");
                path.setAttribute("marker-end", "url(#arrow)");

                connectionsSvg.appendChild(path);

                logicalConnections.push({
                    from: {
                        table: table.name,
                        column: column.name
                    },
                    to: {
                        table: column.reference.table,
                        column: column.reference.column
                    },
                    path: path,
                    fromSide: "right",
                    toSide: "left",
                });
            }
        }
    }
}

/** Desenha as linhas que conectam tabelas relacionadas. */
function drawConnectionLines() {

    for (const connection of logicalConnections) {
        const fromTable = tablesLogical[connection.from.table];
        const toTable = tablesLogical[connection.to.table];

        if (!fromTable || !toTable) continue;

        const fromColumn = fromTable.columns[connection.from.column];
        const toColumn = toTable.columns[connection.to.column];

        if (!fromColumn || !toColumn) continue;

        const fromWidth = fromTable.element.offsetWidth;
        const toWidth = toTable.element.offsetWidth;

        const fromDetails = fromTable.element.querySelector("details")!;
        const toDetails = toTable.element.querySelector("details")!;

        const headerHeight = (fromTable.element.querySelector("details > div > div") as HTMLElement).offsetHeight;
        const rowHeight = fromColumn.element.offsetHeight;

        const fromX = Number(fromTable.element.dataset.x);
        const fromY = Number(fromTable.element.dataset.y);

        const toX = Number(toTable.element.dataset.x);
        const toY = Number(toTable.element.dataset.y);

        let y1: number;
        let y2: number;

        if (fromDetails.open) {
            y1 = fromY + headerHeight + fromColumn.row * rowHeight + rowHeight / 2;
        } else {
            const summary = fromTable.element.querySelector("summary") as HTMLElement;
            y1 = fromY + summary.offsetHeight / 2;
        }

        if (toDetails.open) {
            y2 = toY + headerHeight + toColumn.row * rowHeight + rowHeight / 2;
        } else {
            const summary = toTable.element.querySelector("summary") as HTMLElement;
            y2 = toY + summary.offsetHeight / 2;
        }

        const candidates = [
            {
                fromSide: "right",
                toSide: "left",
                x1: fromX + fromWidth,
                x2: toX,
            },
            {
                fromSide: "right",
                toSide: "right",
                x1: fromX + fromWidth,
                x2: toX + toWidth,
            },
            {
                fromSide: "left",
                toSide: "left",
                x1: fromX,
                x2: toX,
            },
            {
                fromSide: "left",
                toSide: "right",
                x1: fromX,
                x2: toX + toWidth,
            }
        ];

        let best = candidates[0];
        let bestCost = Infinity;

        for (const c of candidates) {
            const dx = c.x2 - c.x1;
            const dy = y2 - y1;

            let cost = dx * dx + dy * dy * 2;

            if (c.fromSide !== connection.fromSide) cost += 200;
            if (c.toSide !== connection.toSide) cost += 200;
            if (c.fromSide === "right" && c.x2 < c.x1) cost += 200;
            if (c.fromSide === "left" && c.x2 > c.x1) cost += 200;

            if (cost < bestCost) {
                best = c;
                bestCost = cost;
            }
        }

        const x1 = best.x1;
        const x2 = best.x2;
        const fromSide = best.fromSide;
        const toSide = best.toSide;

        const offset = Math.min(150, Math.max(50, Math.abs(x2 - x1) * 0.35));

        const c1x = fromSide === "right" ? x1 + offset : x1 - offset;
        const c2x = toSide === "right" ? x2 + offset : x2 - offset;

        connection.path.setAttribute(
            "d",
            `M ${x1} ${y1}
            C ${c1x} ${y1},
            ${c2x} ${y2},
            ${x2} ${y2}`
        );
    }
}

document.addEventListener("pointermove", (event) => {
    if (!draggingTable) return;

    moved = true;

    let x = Number(draggingTable.dataset.x);
    let y = Number(draggingTable.dataset.y);

    x += (event.clientX - lastMouseX) / zoom;
    y += (event.clientY - lastMouseY) / zoom;

    draggingTable.dataset.x = String(x);
    draggingTable.dataset.y = String(y);

    lastMouseX = event.clientX;
    lastMouseY = event.clientY;

    draggingTable.style.transform = `translate(${x}px, ${y}px)`;
    drawConnectionLines();
});

/** Aplica a transformação atual da câmera ao diagrama lógico. */
function renderCamera() {
    camera.style.transformOrigin = "0 0";
    camera.style.transform = `matrix(${zoom}, 0, 0, ${zoom}, ${cameraX}, ${cameraY})`;
    drawConnectionLines();
}

/** Aplica um novo zoom mantendo parado o ponto indicado do diagrama. */
function setZoomAt(newZoom: number, mouseX: number, mouseY: number) {
    const worldX = (mouseX - cameraX) / zoom;
    const worldY = (mouseY - cameraY) / zoom;
    zoom = Math.max(0.2, Math.min(newZoom, 5));
    zoom = Math.round(zoom * 1000) / 1000;
    cameraX = mouseX - worldX * zoom;
    cameraY = mouseY - worldY * zoom;
    renderCamera();
}

/** Dedos no diagrama, usados no zoom com dois dedos. */
const touches = new Map<number, { x: number, y: number }>();

// Na fase de captura, porque as tabelas interrompem a propagação do evento
logical.addEventListener("pointerdown", (event) => {
    if (event.pointerType !== "touch") return;

    touches.set(event.pointerId, { x: event.clientX, y: event.clientY });

    if (touches.size > 1) {
        event.stopPropagation();
        draggingCamera = false;
        draggingTable = null;
        moved = true;
    }
}, true);

document.addEventListener("pointermove", (event) => {
    if (touches.size !== 2 || !touches.has(event.pointerId)) return;

    const [a, b] = [...touches.values()];
    const oldDistance = Math.hypot(a.x - b.x, a.y - b.y);
    const oldCenter = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };

    const touch = touches.get(event.pointerId)!;
    touch.x = event.clientX;
    touch.y = event.clientY;

    const distance = Math.hypot(a.x - b.x, a.y - b.y);
    const center = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
    const rect = logical.getBoundingClientRect();

    cameraX += center.x - oldCenter.x;
    cameraY += center.y - oldCenter.y;
    setZoomAt(zoom * distance / Math.max(oldDistance, 1), center.x - rect.left, center.y - rect.top);
});

logical.addEventListener("pointerdown", (event) => {
    if ((event.target as HTMLElement).closest(".tabela-logical")) {
        return;
    }

    draggingCamera = true;
    lastMouseX = event.clientX;
    lastMouseY = event.clientY;
});

logical.addEventListener("wheel", (event) => {
    event.preventDefault();
    const rect = logical.getBoundingClientRect();
    const mouseX = event.clientX - rect.left;
    const mouseY = event.clientY - rect.top;
    const factor = event.deltaY < 0 ? 1.1 : 1 / 1.1;
    setZoomAt(zoom * factor, mouseX, mouseY);
});

document.addEventListener("pointermove", (event) => {
    if (!draggingCamera) return;
    const dx = event.clientX - lastMouseX;
    const dy = event.clientY - lastMouseY;
    cameraX += dx;
    cameraY += dy;
    lastMouseX = event.clientX;
    lastMouseY = event.clientY;
    renderCamera();
});

const stopLogicalDragging = (event: PointerEvent) => {
    touches.delete(event.pointerId);
    draggingCamera = false;
    draggingTable = null;
};

document.addEventListener("pointerup", stopLogicalDragging);
document.addEventListener("pointercancel", stopLogicalDragging);

// #endregion

// #region Save

const { isAutoSaveEnabled, showNotification } =
    G.setupSaveLoadUI({
        defaultOption: "salvar-local",
        isUserLoggedIn: () => Auth.isUserLoggedIn(),
        options: {
            "salvar-local": {
                save: () => G.saveToLocalStorage("thifreBD", transformToJson),
                load: () => G.loadFromLocalStorage("thifreBD", transformFromJson)
            },
            "salvar-json": {
                save: () => G.saveToJson("thifreBD", "application/json", transformToJson),
                load: () => G.loadFromJson("thifreBD.json", transformFromJson)
            },
            "salvar-sql": { save: saveToSql, load: loadFromSql },
            "salvar-online": {
                save: () => G.saveToSupabase("thifreBD_databases", transformToJson),
                load: () => G.loadFromSupabase("thifreBD_databases", transformFromJson),
                requiresLogin: true
            },
        },
    });

/** Serializa o estado atual do banco para JSON. */
function transformToJson() {
    return JSON.stringify(databases, (key, value) => {
        if (key === "parent") return undefined;

        if (value instanceof Map) {
            return [...value.entries()];
        }

        return value;
    });
}

/** Restaura o estado do banco a partir de uma string JSON. */
function transformFromJson(json: string | null) {
    if (json == null) {
        databases = {};
        refreshUI();
        return;
    }

    try {
        const data = JSON.parse(json);

        databases = {};

        if (data === null) {
            refreshUI();
            return;
        }

        for (const [name, db] of Object.entries(data)) {
            const d = DB.Database.fromJSON(db);
            if (!d) return;
            databases[name] = d
        }

        refreshUI();
        showNotification("Dados carregados com sucesso!");
    }
    catch (err) {
        console.error("Erro ao carregar databases:", err);
        databases = {};
    }
}

/** Exporta o banco atual como comandos SQL. */
function saveToSql() {
    let sql = "";
    for (const [name, db] of Object.entries(databases)) {
        sql += DB.Database.toSQL(db) + "\n\n";
    }
    G.downloadFile("database.sql", sql.trim(), "application/sql");
}

/** Importa e executa comandos SQL de um arquivo selecionado. */
function loadFromSql() {

}

// #endregion

// #region Help

/** Cria os controles de navegação do conteúdo de ajuda. */
function createHelpButtons() {
    const helpButtons = document.querySelectorAll("#help-left > div");
    helpButtons.forEach((button, index) => {
        button.addEventListener("click", () => showHelp(index));
    });
}

/** Exibe a seção de ajuda correspondente ao índice informado. */
function showHelp(index: number) {
    const helpRight = document.getElementById("help-right")!;
    const helpButtons = document.querySelectorAll("#help-left > div");
    const helpLeft = document.getElementById("help-left")!;
    for (let i = 0; i < helpButtons.length; i++) {
        const child = helpRight.children[i] as HTMLElement;
        child.style.display = (i === index) ? "block" : "none";
    }
    helpLeft.querySelector(".help-active")?.classList.remove("help-active");
    helpButtons[index].classList.add("help-active");
}

showHelp(0);

// #endregion

// #region Events

document.getElementById("configurar-database-baixar")!.addEventListener("click", () => {
    let sql = DB.Database.toSQL(getCurrentDatabase()!).trim();
    G.downloadFile(`database-${getCurrentDatabase()?.name}.sql`, sql, "application/sql");
});

document.getElementById("configurar-schema-baixar")!.addEventListener("click", () => {
    let { sql: schemaSQL, referencingColumns: schemaReferencingColumns } = DB.Schema.toSQL(getCurrentSchema()!);
    if (schemaReferencingColumns.length > 0) {
        for (let column of schemaReferencingColumns) {
            schemaSQL += `ALTER TABLE ${column.parent!.parent!.name}.${column.parent!.name} ALTER COLUMN ${column.name} SET FOREIGN KEY REFERENCES ${column.reference?.schema}.${column.reference?.table}(${column.reference?.column});\n`;
        }
    }
    G.downloadFile(`schema-${getCurrentSchema()?.name}.sql`, schemaSQL, "application/sql");
});

document.getElementById("configurar-tabela-baixar")!.addEventListener("click", () => {
    let { sql: tableSQL, referencingColumns: tableReferencingColumns } = DB.Table.toSQL(getCurrentTable()!);
    if (tableReferencingColumns.length > 0) {
        for (let column of tableReferencingColumns) {
            tableSQL += `ALTER TABLE ${column.parent!.parent!.name}.${column.parent!.name} ALTER COLUMN ${column.name} SET FOREIGN KEY REFERENCES ${column.reference?.schema}.${column.reference?.table}(${column.reference?.column});\n`;
        }
    }
    G.downloadFile(`table-${getCurrentTable()?.name}.sql`, tableSQL, "application/sql");
});

createTerminalSession();

commandTextarea.addEventListener("input", () => {
    commandTextarea.style.height = "auto";
    commandTextarea.style.height = commandTextarea.scrollHeight + "px";
});

commandTextarea.addEventListener("keydown", (event) => {
    if (event.key === "Enter" && !event.shiftKey) {
        event.preventDefault(); // impede quebra de linha
        executeCommand();
        commandTextarea.value = "";
        commandTextarea.style.height = "auto";
        commandTextarea.style.height = commandTextarea.scrollHeight + "px";
    }

    if (event.key === "ArrowUp") {
        const session = getCurrentTerminalSession();
        if (session.history.length === 0) return;
        if (TerminalSession.historyIndex === session.history.length) return;
        event.preventDefault();
        TerminalSession.historyIndex++;
        commandTextarea.value = session.history[session.history.length - TerminalSession.historyIndex].command;
        commandTextarea.style.height = "auto";
        commandTextarea.style.height = commandTextarea.scrollHeight + "px";
    } else if (event.key === "ArrowDown") {
        const session = getCurrentTerminalSession();
        if (session.history.length === 0) return;
        if (TerminalSession.historyIndex === 0) return;
        if (TerminalSession.historyIndex === 1) {
            commandTextarea.value = "";
            TerminalSession.historyIndex = 0;
            commandTextarea.style.height = "auto";
            commandTextarea.style.height = commandTextarea.scrollHeight + "px";
            event.preventDefault();
            return;
        }
        TerminalSession.historyIndex--;
        commandTextarea.value = session.history[session.history.length - TerminalSession.historyIndex].command;
        commandTextarea.style.height = "auto";
        commandTextarea.style.height = commandTextarea.scrollHeight + "px";
        event.preventDefault();
    } else {
        TerminalSession.historyIndex = 0;
    }
});

document.addEventListener("click", closeAllCustomDropdowns);

document.getElementById("menus-centrais")!.addEventListener("click", (event) => {
    if (event.target !== event.currentTarget) return;

    document.querySelectorAll("#menus-centrais > div").forEach((m) => {
        const menu = m as HTMLElement;
        menu.style.display = "none";
    });
    document.getElementById("menus-centrais")!.style.display = "none";
});

G.setupLoadUser("thifreBD_databases", "thifreBD", transformFromJson);

window.addEventListener("selectedUserChanged", async () => {
    await G.loadFromSupabase("thifreBD_databases", transformFromJson);
});

createColumnCreationDiv(document.querySelector("#criacao-tabela ul")!);
createColumnCreationDiv(document.getElementById("criacao-colunas-edit")!);

createHelpButtons();

const esquerda = document.getElementById("esquerda")!;
const dashboardPanels = document.getElementById("dashboard")!;
const separador = document.querySelector<HTMLElement>("#dashboard > .separador-vertical")!;

/** Em telas pequenas os painéis ficam empilhados e o divisor muda a altura. */
const paineisEmpilhados = () => getComputedStyle(dashboardPanels).flexDirection === "column";

let redimensionando = false;

separador.addEventListener("pointerdown", (event) => {
    event.preventDefault();
    redimensionando = true;
    separador.setPointerCapture(event.pointerId);
    document.body.style.cursor = paineisEmpilhados() ? "row-resize" : "col-resize";
    document.body.style.userSelect = "none";
});

const finalizarRedimensionamento = () => {
    redimensionando = false;
    document.body.style.cursor = "";
    document.body.style.userSelect = "";
};

document.addEventListener("pointerup", finalizarRedimensionamento);
document.addEventListener("pointercancel", finalizarRedimensionamento);

document.addEventListener("pointermove", (e) => {
    if (!redimensionando) return;

    if (paineisEmpilhados()) {
        const rect = dashboardPanels.getBoundingClientRect();
        const novaAltura = Math.max(60, Math.min(e.clientY - rect.top, rect.height - 100));
        esquerda.style.setProperty("--altura-painel", `${novaAltura}px`);
        return;
    }

    const novaLargura = e.clientX;

    if (novaLargura >= 75 && novaLargura <= 600) {
        esquerda.style.width = `${novaLargura}px`;
    }
});

changeLeftSide();

/** Executa a rotina de teste manual da página. */
function teste() {
    console.log(databases)
}

function deleteAll() {
    if (!confirm("Tem certeza que deseja deletar todos os bancos de dados?")) return;
    databases = {};
    refreshUI();
}

//@ts-ignore
window.thifrebd = {
    showHideTabelaSelecionadaLinhaColuna,
    createExempleDatabase,
    abrirFechar,
    createDatabaseInterface,
    renameDatabaseInterface,
    changeConfirmDeleteMenu,
    createSchemaInterface,
    renameSchemaInterface,
    createColumnCreationDiv,
    createTableInterface,
    renameTableInterface,
    changeEditColumnsMenu,
    alterColumnsInterface,
    addColumnsInterface,
    insertRowInterface,
    createWhereConditionDiv,
    changeEditRowMenu,
    DB,
    DataTypes,
    teste,
    deleteAll,
    SQL,
}

// #endregion

// To Do
// -Aba de ajuda
// -Pesquisar(Dashboard)
// -Icone de ajuda na hora de escolher o nome de um atributo ou tabela (tooltip)
// -Aprimorar o warning de erro de nome, mostrando onde esta o erro, e colorir de vermelho o input com o erro