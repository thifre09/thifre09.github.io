import * as Auth from "../../supabase/auth.js";
import { supabase } from "../../supabase/client.js";
import { mover } from "./global.js";
import { getAllUsers } from "../../supabase/database.js"

// carrega o menu lateral e a barra de navegação
document.addEventListener('DOMContentLoaded', async () => {
    fetch('/src/global/menu.html')
        .then(response => response.text())
        .then(data => {

            // Insere o conteúdo de menu.html diretamente no início do body
            document.body.insertAdjacentHTML('afterbegin', data);

            let visor = document.getElementById("visor"); // Adiciona a variável visor para a calculadora

            // Personaliza o título do menu
            const pageTitle = document.body.getAttribute('data-title');
            const titleElement = document.querySelector('#pagina-atual');
            if (titleElement && pageTitle) {
                titleElement.textContent = pageTitle;
            }

            const adminIcon = document.getElementById("admin-icon");
            adminIcon?.addEventListener("click", () => {
                abrir(false, 'admin', () => {
                    setupUserSearch();
                    loadUsers();
                });
            });

            // Aplicar a todos os elementos
            mover(document.getElementById('notas-atualizacao')!)
            mover(document.getElementById('bloco-notas')!);
            mover(document.getElementById('calculadora')!);
            //mover(document.getElementById('conquistas-geral'));
            mover(document.getElementById('configuracoes')!);
            mover(document.getElementById('conta')!);
            mover(document.getElementById('admin')!);

            criarNotasAtualizacao();

            document.getElementById('form-login')!.addEventListener('submit', (event) => {
                event.preventDefault();
                loginConta();
            });
        })
        .catch(error => console.error('Erro ao carregar o menu:', error)); // Exibe um erro no console caso haja algum problema ao carregar o menu

    const { data: { session } } = await supabase.auth.getSession();

    if (session) {
        mostrarUsuario();
        showAdminIcon();
    }
});

function abrirMenu(estado: boolean) {
    let barra = document.getElementById("menu-lateral")!;
    let botao = document.getElementById("botao-menu-lateral-reserva")!;
    if (estado === true) {
        barra.style.animation = "fecharMenu 0.7s normal";
        setTimeout(() => {
            barra.style.display = "none";
            if (!bannerAtivo) {
                botao.style.display = "block";
            }
        }, 690);
    } else if (estado === false) {
        barra.style.animation = "abrirMenu 0.7s normal";
        barra.style.display = "flex";
        if (!bannerAtivo) {
            botao.style.display = "none";
        }
    }
}

function abrir(estado: boolean, id: string, onOpen?: () => void, onClose?: () => void) {
    let element = document.getElementById(id)!;
    if (estado === true) {
        element.style.display = "none";
        if (onClose) onClose();
    } else if (estado === false) {
        element.style.display = "block";
        if (onOpen) onOpen();
    }
}

// #region Notas da atualização

enum tipoNota {
    ATUALIZACAO = "atualizacao",
    CORRECAO = "correcao",
    NOVO_RECURSO = "novo_recurso",
    RECURSO_REMOVIDO = "recurso_removido"
};

enum relacionado {
    //Geral
    PAGINA_INICIAL = "Página inicial",
    GERAL = "Geral",
    // Paginas
    ALGORITMOS_E_ESTRUTURAS_DE_DADOS = "Algoritmos e Estruturas de dados",
    BATATAS = "Batatas",
    CODIFICADOR = "Codificador",
    CORES = "Cores",
    CURIOSIDADES = "Curiosidades",
    EDITOR_HTML = "Editor HTML",
    MAYOR_SIMULATOR = "Mayor Simulator",
    MEMES = "Memes",
    NAO_VA_A_FALENCIA = "Não vá a falência",
    NUMEROS = "Números",
    PODER_DO_CSS = "Poder do CSS",
    PYTHON = "Python",
    QUADRADO_CLICKER = "Quadrado Clicker",
    REVIEW_DE_JOGOS = "Review de jogos",
    THIFREBD = "ThifreBD",
    THIFRERPG = "ThifreRPG"
};

class NotaAtualizacao {
    titulo: string;
    descricao: string;
    tipo: tipoNota;
    relacionado: relacionado;
    constructor(titulo: string, descricao: string, tipo: tipoNota, relacionado: relacionado) {
        this.titulo = titulo;
        this.descricao = descricao;
        this.tipo = tipo;
        this.relacionado = relacionado;
    }
}

class Atualizacao {
    nome: string;
    data: string;
    notas: NotaAtualizacao[];
    constructor(nome: string, data: string, notas: NotaAtualizacao[]) {
        this.nome = nome;
        this.data = data;
        this.notas = notas;
    }
}

const atualizacoes = [
    new Atualizacao("Beta 5.0", "19/12/2026", [
        new NotaAtualizacao("Criação da página ThifreRPG", "Foi criada a página ThifreRPG, que é um RPG de mesa baseado em turnos, com sistema de combate, criação de personagens e ataques.", tipoNota.NOVO_RECURSO, relacionado.THIFRERPG),
        new NotaAtualizacao("Criação da página Algoritmos e Estruturas de dados", "Foi criada a página Algoritmos e Estruturas de dados, que contém uma coleção de algoritmos e estruturas de dados. É possível interagir com eles e ver como cada uma funciona.", tipoNota.NOVO_RECURSO, relacionado.ALGORITMOS_E_ESTRUTURAS_DE_DADOS),
        new NotaAtualizacao("Correção de pequenos bugs", "Foram corrigidos alguns bugs menores relacionados ao layout e funcionalidade do site.", tipoNota.CORRECAO, relacionado.GERAL)

    ]),
    new Atualizacao("Beta 4.1", "01/12/2026", [
        new NotaAtualizacao("Atualização do ThifreBD", "Melhoria na UI. Também é possível usar os comandos SELECT, UPDATE, DELETE e DROP. Agora é possível salvar com SQL", tipoNota.ATUALIZACAO, relacionado.THIFREBD),
        new NotaAtualizacao("Adição de novas reviews de jogos", "Adicionadas 4 novas reviews de jogos.", tipoNota.ATUALIZACAO, relacionado.REVIEW_DE_JOGOS),
        new NotaAtualizacao("Substituição do nome do site por um ícone", "O nome do site que aparecia em cima do banner principal foi substituído por um ícone de casa ao lado do botão de olhar sua conta", tipoNota.ATUALIZACAO, relacionado.GERAL),
        new NotaAtualizacao("Correção de pequenos bugs", "Foram corrigidos alguns bugs menores relacionados ao layout e funcionalidade do site.", tipoNota.CORRECAO, relacionado.GERAL)
    ]),
    new Atualizacao("Beta 4.0", "25/10/2026", [
        new NotaAtualizacao("Criação da página Editor HTML", "Foi criada a página Editor HTML, que permite criar páginas HTML simples e ver o resultado em tempo real.", tipoNota.NOVO_RECURSO, relacionado.EDITOR_HTML),
        new NotaAtualizacao("Criação da página Não vá a falência", "Foi criada a página Não vá a falência, que é um jogo de simulação de negócios inspirado no livro A Falência.", tipoNota.NOVO_RECURSO, relacionado.NAO_VA_A_FALENCIA),
        new NotaAtualizacao("Atualização do ThifreBD", "O menu Lógico foi atualizado, agora seu layout é melhor", tipoNota.ATUALIZACAO, relacionado.THIFREBD),
        new NotaAtualizacao("Correção de pequenos bugs", "Foram corrigidos alguns bugs menores relacionados ao layout e funcionalidade do site.", tipoNota.CORRECAO, relacionado.GERAL)
    ]),
    new Atualizacao("Beta 3.1.3", "11/10/2026", [
        new NotaAtualizacao("Conquistas e Livro Mágico no Quadrado Clicker", "Agora é possível desbloquear conquistas no Quadrado Clicker novamente. Além disso, o Livro Mágico está disponível para uso, contendo 5 magias.", tipoNota.ATUALIZACAO, relacionado.QUADRADO_CLICKER),
        new NotaAtualizacao("Correção de pequenos bugs", "Foram corrigidos alguns bugs menores relacionados ao layout e funcionalidade do site.", tipoNota.CORRECAO, relacionado.GERAL)
    ]),
    new Atualizacao("Beta 3.1.2", "04/10/2026", [
        new NotaAtualizacao("Agora é possível salvar o progresso do Quadrado Clicker", "Agora é possível salvar o progresso do Quadrado Clicker, existem 3 opções: local, JSON e online.", tipoNota.ATUALIZACAO, relacionado.QUADRADO_CLICKER),
        new NotaAtualizacao("Correção de pequenos bugs", "Foram corrigidos alguns bugs menores relacionados ao layout e funcionalidade do site.", tipoNota.CORRECAO, relacionado.GERAL)
    ]),
    new Atualizacao("Beta 3.1.1", "30/09/2026", [
        new NotaAtualizacao("Atualização do Quadrado Clicker", "Foi feita uma atualização no Quadrado Clicker, o layout da página foi refeito com um design mais moderno.", tipoNota.ATUALIZACAO, relacionado.QUADRADO_CLICKER),
        new NotaAtualizacao("Remoção de recursos do Quadrado Clicker", "Vários recursos foram removidos temporariamente, entre eles as melhorias de triângulos, minijogos, conquistas, e opção de salvar progresso. Eles devem voltar em uma atualização futura, com um sistema melhorado.", tipoNota.RECURSO_REMOVIDO, relacionado.QUADRADO_CLICKER),
        new NotaAtualizacao("Atualização da página ThifreBD", "Foram adicionados mais comandos SQL, leves melhorias na interface e a aba lógica", tipoNota.ATUALIZACAO, relacionado.THIFREBD),
        new NotaAtualizacao("Correção do botão de habilitar CSS", "O botão de habilitar CSS agora funciona corretamente, e não causa mais problemas na página O Poder do CSS.", tipoNota.CORRECAO, relacionado.PODER_DO_CSS),
        new NotaAtualizacao("Correção de pequenos bugs", "Foram corrigidos alguns bugs menores relacionados ao layout e funcionalidade do site.", tipoNota.CORRECAO, relacionado.GERAL)
    ]),
    new Atualizacao("Beta 3.1", "25/05/2026", [
        new NotaAtualizacao("Adição de um ícone para o site", "Foi adicionado um ícone de batata para o site.", tipoNota.NOVO_RECURSO, relacionado.GERAL),
        new NotaAtualizacao("Adição de um sistema de login", "Foi adicionado um sistema de login, que permite que o usuário faça login com seu email. Também foi adicionado a opção de criar uma conta com email e senha. Ela pode ser usada para salvar automaticamente o progresso da página ThifreBD.", tipoNota.NOVO_RECURSO, relacionado.GERAL),
        new NotaAtualizacao("Atualização da página ThifreBD", "A UI foi praticamente refeita, com um design mais moderno e responsivo. Foi criada uma aba de Ajuda, mas ela ainda não está completa. Também foi criada uma aba para salvar o progresso, mas o método SQL ainda não está implementado. Foram adicionados diversos comandos SQL no terminal. E foram adicionados schemas.", tipoNota.ATUALIZACAO, relacionado.THIFREBD),
        new NotaAtualizacao("Correção de pequenos bugs", "Foram corrigidos alguns bugs menores relacionados ao layout e funcionalidade do site.", tipoNota.CORRECAO, relacionado.GERAL),
    ]),
    new Atualizacao("Beta 3.0.1", "08/04/2026", [
        new NotaAtualizacao("Correção de pequenos bugs", "Foram corrigidos alguns bugs menores relacionados ao layout e funcionalidade do site.", tipoNota.CORRECAO, relacionado.GERAL),
        new NotaAtualizacao("Adicionado responsividade nas configurações", "A aba de configurações agora é totalmente responsiva.", tipoNota.CORRECAO, relacionado.GERAL),
        new NotaAtualizacao("Modificação do layout da página principal", "O layout da página principal foi modificado para melhorar a experiência do usuário.", tipoNota.CORRECAO, relacionado.PAGINA_INICIAL),
        new NotaAtualizacao("Adicionado um ícone de casa no banner principal", "Foi adicionado um ícone de casa no banner principal para que fique mais intuitivo que leva o usuário de volta para a página inicial quando clicado.", tipoNota.ATUALIZACAO, relacionado.GERAL)
    ]),
    new Atualizacao("Beta 3.0", "25/03/2026", [
        new NotaAtualizacao("Criação da página Mayor Simulator", "Foi criado o jogo Mayor Simulator. Nele você administra uma cidade e precisa garantir que os cidadãos fiquem felizes.", tipoNota.NOVO_RECURSO, relacionado.MAYOR_SIMULATOR),
        new NotaAtualizacao("Criação da página ThifreBD", "Essa página serve como um SGBD simples e intuitivo para iniciantes. OBS: o terminal ainda não está funcional.", tipoNota.NOVO_RECURSO, relacionado.THIFREBD),
        new NotaAtualizacao("Atualização da barra lateral", "A barra lateral foi atualizada com um design completamente novo, mais moderno e responsivo.", tipoNota.ATUALIZACAO, relacionado.GERAL),
        new NotaAtualizacao("Padronização das cores", "As cores do site foram padronizadas em quase todas as páginas", tipoNota.ATUALIZACAO, relacionado.GERAL),
        new NotaAtualizacao("Atualização da página Review de jogos", "O layout da página foi melhorado, e mais jogos foram adicionados.", tipoNota.ATUALIZACAO, relacionado.REVIEW_DE_JOGOS),
        new NotaAtualizacao("Atualização da página Cores", "O layout da página foi completamente refeito. Também foi adicionada a opção de copiar as cores ao clicar no texto delas, e a opção de expandir a cor para a página toda.", tipoNota.ATUALIZACAO, relacionado.CORES),
        new NotaAtualizacao("Atualização da página Codificador", "O layout da página foi completamente refeito", tipoNota.ATUALIZACAO, relacionado.CODIFICADOR),
        new NotaAtualizacao("Atualização da página Batatas", "O layout da página foi completamente refeito. Agora ela se parece com um quiz.", tipoNota.ATUALIZACAO, relacionado.BATATAS),
        new NotaAtualizacao("Atualização da página Curiosidades", "Mudança nas cores da página para padronizar com o resto do site", tipoNota.ATUALIZACAO, relacionado.CURIOSIDADES),
        new NotaAtualizacao("Atualização da página Python", "Mudança nas cores da página para padronizar com o resto do site", tipoNota.ATUALIZACAO, relacionado.PYTHON),
        new NotaAtualizacao("Atualização da página O poder do CSS", "Mudança nas cores da página para padronizar com o resto do site", tipoNota.ATUALIZACAO, relacionado.PODER_DO_CSS),
        new NotaAtualizacao("Correção de pequenos bugs", "Foram corrigidos alguns bugs menores relacionados ao layout e funcionalidade do site.", tipoNota.CORRECAO, relacionado.GERAL),
        new NotaAtualizacao("Remoção da página Memes", "Devido à falta de vontade para atualizar a página de memes, ela foi removida. A página ainda pode ser acessada através do link: https://thifre09.github.io/memes", tipoNota.RECURSO_REMOVIDO, relacionado.MEMES),
        new NotaAtualizacao("Remoção das conquistas gerais", "Devido à problemas com o sistema de conquistas, elas gerais foram removidas. Elas devem voltar em uma atualização futura, com um sistema melhorado.", tipoNota.RECURSO_REMOVIDO, relacionado.GERAL)
    ]),
    new Atualizacao("Beta 2.2", "19/03/2025", [
        new NotaAtualizacao("Criação de conquistas gerais para todo o site", "Agora existem conquistas que podem ser desbloqueadas em todas as páginas do site. Elas podem ser acessadas pelo menu lateral.", tipoNota.NOVO_RECURSO, relacionado.GERAL),
        new NotaAtualizacao("Adição de curiosidades sobre história", "Adicionadas curiosidades sobre história à aba de curiosidades.", tipoNota.ATUALIZACAO, relacionado.CURIOSIDADES),
        new NotaAtualizacao("Adição de novos memes", "Adicionado 2 novos memes à aba de memes.", tipoNota.ATUALIZACAO, relacionado.MEMES),
        new NotaAtualizacao("Adição de novas reviews de jogos", "Adicionado 7 novas reviews de jogos que joguei recentemente.", tipoNota.ATUALIZACAO, relacionado.REVIEW_DE_JOGOS),
        new NotaAtualizacao("Criação da aba O poder do CSS", "Essa aba contém uma coleção de pequenos truques de CSS, mostrando o poder que ele tem para criar coisas incríveis.", tipoNota.NOVO_RECURSO, relacionado.PODER_DO_CSS),
        new NotaAtualizacao("Correção de pequenos bugs", "Foram corrigidos alguns bugs menores relacionados ao layout e funcionalidade do site.", tipoNota.CORRECAO, relacionado.GERAL)
    ]),
    new Atualizacao("Beta 2.1.1", "??/??/2025", [
        new NotaAtualizacao("Mudança nas notas da atualização", "As notas da atualização agora estão mais organizadas.", tipoNota.ATUALIZACAO, relacionado.GERAL),
        new NotaAtualizacao("Correção de alguns bugs no Quadrado Clicker", "Foram corrigidos alguns bugs menores relacionados ao layout e funcionalidade do jogo.", tipoNota.CORRECAO, relacionado.QUADRADO_CLICKER)
    ]),
    new Atualizacao("Beta 2.1", "19/02/2025", [
        new NotaAtualizacao("Pequenas mudanças no layout de algumas páginas", "Algumas páginas tiveram pequenas mudanças no layout para melhorar a experiência do usuário.", tipoNota.ATUALIZACAO, relacionado.GERAL),
        new NotaAtualizacao("Correção de pequenos bugs", "Foram corrigidos alguns bugs menores relacionados ao layout e funcionalidade do site.", tipoNota.CORRECAO, relacionado.GERAL),
        new NotaAtualizacao("Atualização no Quadrado clicker", "Adicionado um sistema de conquistas, uma melhoria de triângulo que gera quadrados automaticamente, 3 novos geradores, mudanças nos preços dos geradores e melhorias, melhorias visuais, mais perguntas no quiz matemático, aumento do limite de quadrados e correção de pequenos bugs.", tipoNota.ATUALIZACAO, relacionado.QUADRADO_CLICKER)
    ]),
    new Atualizacao("Beta 2.0", "22/01/2025", [
        new NotaAtualizacao("Mudanças no layout de quase todas as páginas", "O layout de quase todas as páginas do site foi completamente refeito, com um design mais moderno e responsivo.", tipoNota.ATUALIZACAO, relacionado.GERAL),
        new NotaAtualizacao("Atualização no banner principal", "O banner principal de cada página foi padronizado, com um design mais moderno e responsivo.", tipoNota.ATUALIZACAO, relacionado.GERAL),
        new NotaAtualizacao("Criação de um menu lateral", "Foi criado um menu lateral no banner principal, contendo o bloco de notas, as notas de atualização e a calculadora.", tipoNota.NOVO_RECURSO, relacionado.GERAL),
        new NotaAtualizacao("Criação de uma calculadora", "Foi criada uma calculadora simples.", tipoNota.NOVO_RECURSO, relacionado.GERAL),
        new NotaAtualizacao("Remoção do bloco de notas e notas de atualização do menu principal", "O bloco de notas e as notas de atualização foram removidos do menu principal e adicionados à barra lateral, para melhorar a organização do site.", tipoNota.ATUALIZACAO, relacionado.GERAL),
        new NotaAtualizacao("Atualização do Quadrado Clicker", "Foi adicionada uma opção para colocar imagens no quadrado, e algumas melhorias tiveram seus preços ajustados para melhorar o balanceamento do jogo.", tipoNota.ATUALIZACAO, relacionado.QUADRADO_CLICKER),
        new NotaAtualizacao("Atualização da página principal", "O layout da página do menu principal foi completamente refeito, com um design mais moderno e responsivo.", tipoNota.ATUALIZACAO, relacionado.PAGINA_INICIAL),
        new NotaAtualizacao("Adição de novos memes", "Adicionado 4 novos memes à aba de memes.", tipoNota.ATUALIZACAO, relacionado.MEMES),
        new NotaAtualizacao("Adição de novas curiosidades", "Adicionadas curiosidades sobre objetos à aba de curiosidades.", tipoNota.ATUALIZACAO, relacionado.CURIOSIDADES),
        new NotaAtualizacao("Atualização da seção de Review de jogos", "Adicionada a review de 1 jogo, e mudanças no sumário.", tipoNota.ATUALIZACAO, relacionado.REVIEW_DE_JOGOS),
        new NotaAtualizacao("Criação da aba Codificador", "Essa aba contém um codificador e decodificador de texto, baseado na Cifra de César.", tipoNota.NOVO_RECURSO, relacionado.CODIFICADOR),
        new NotaAtualizacao("Criação da aba Cores", "Essa aba contém uma lista de cores e suas respectivas representações hexadecimais, HSL, HWB e RGB.", tipoNota.NOVO_RECURSO, relacionado.CORES),
        new NotaAtualizacao("Correção de erros gramaticais", "Foram corrigidos diversos erros gramaticais em todo o site.", tipoNota.CORRECAO, relacionado.GERAL)
    ]),
    new Atualizacao("Beta 1.3", "17/12/2024", [
        new NotaAtualizacao("Criação da aba Quadrado Clicker", "Essa aba contém um jogo de clicker, onde o objetivo é clicar em um quadrado para ganhar quadrados, e usar esses quadrados para comprar melhorias que te dão mais quadrados por clique.", tipoNota.NOVO_RECURSO, relacionado.QUADRADO_CLICKER),
        new NotaAtualizacao("Adicionado mais reviews de jogos", "Adicionado novas reviews de jogos que joguei recentemente.", tipoNota.ATUALIZACAO, relacionado.REVIEW_DE_JOGOS)
    ]),
    new Atualizacao("Beta 1.2", "??/??/2024", [
        new NotaAtualizacao("Criação da aba curiosidades", "Essa aba contém curiosidades sobre diversos assuntos, divididas 4 em categorias.", tipoNota.NOVO_RECURSO, relacionado.CURIOSIDADES),
        new NotaAtualizacao("Python:Melhoria no layout", "O layout da aba de Python foi ajustado para se ajustar melhor em celulares.", tipoNota.ATUALIZACAO, relacionado.PYTHON),
        new NotaAtualizacao("Adição de novos memes", "Adicionado 3 novos memes à aba de memes.", tipoNota.ATUALIZACAO, relacionado.MEMES)
    ]),
    new Atualizacao("Beta 1.1", "??/??/2024", [
        new NotaAtualizacao("Criação da aba Batatas", "Essa aba contém um quiz sobre curiosidades aleatórias, com um botão para verificar seus acertos.", tipoNota.NOVO_RECURSO, relacionado.BATATAS),
        new NotaAtualizacao("Melhoria no banner principal", "O banner principal agora é fixo, e desce junto com o resto da página.", tipoNota.ATUALIZACAO, relacionado.GERAL),
        new NotaAtualizacao("Mudança no layout de algumas abas", "Algumas abas tiveram seu layout ajustado para se ajustar melhor em celulares.", tipoNota.ATUALIZACAO, relacionado.GERAL),
    ]),
    new Atualizacao("Beta 1.0", "??/??/2024", [
        new NotaAtualizacao("Pequenas mudanças no layout", "Algumas páginas tiveram seu layout ajustado para melhorar a experiência do usuário.", tipoNota.ATUALIZACAO, relacionado.PAGINA_INICIAL),
        new NotaAtualizacao("Continuação do curso de Python", "Adicionado mais seções ao curso de Python. Também foi adicionado uma mensagem no final", tipoNota.ATUALIZACAO, relacionado.PYTHON),
        new NotaAtualizacao("Atualizado a seção de Review de jogos", "Adicionada mais reviews de jogos que joguei recentemente.", tipoNota.ATUALIZACAO, relacionado.REVIEW_DE_JOGOS),
        new NotaAtualizacao("Correção de bugs menores", "Foram corrigidos alguns bugs menores relacionados ao layout e funcionalidade do site.", tipoNota.CORRECAO, relacionado.GERAL)
    ]),
    new Atualizacao("Alfa 1.0", "??/??/2024", [
        new NotaAtualizacao("Lançamento inicial", "Lançamento inicial do projeto com funcionalidades básicas.", tipoNota.NOVO_RECURSO, relacionado.GERAL),
        new NotaAtualizacao("Criação da aba Memes", "Essa aba contém uma lista de diversos memes aleatórios.", tipoNota.NOVO_RECURSO, relacionado.MEMES),
        new NotaAtualizacao("Criação da aba Python", "Essa aba contém um minicurso de python, cobrindo o básico até a parte de condicionais.", tipoNota.NOVO_RECURSO, relacionado.PYTHON),
        new NotaAtualizacao("Criação da aba Números", "Essa aba contém uma curiosidade de todos os números de 1 até 100.", tipoNota.NOVO_RECURSO, relacionado.NUMEROS),
        new NotaAtualizacao("Criação da aba Review de jogos", "Essa aba contém reviews de jogos, com uma breve descrição e minha opinião sobre eles.", tipoNota.NOVO_RECURSO, relacionado.REVIEW_DE_JOGOS),
        new NotaAtualizacao("Criação de um bloco de notas", "Permite criar, editar e excluir notas, com armazenamento local. Ele está localizado na banner principal.", tipoNota.NOVO_RECURSO, relacionado.GERAL),
        new NotaAtualizacao("Criação do banner principal", "Essa banner é uma faixa que muda de cor e aparece no topo de todas as páginas, dando boas vindas ao usuário e dizendo em qual página do site ele está.", tipoNota.NOVO_RECURSO, relacionado.GERAL)
    ])
];

function criarNotasAtualizacao() {
    const notasContainer = document.getElementById("notas-atualizacao-container")!;

    atualizacoes.forEach(atualizacao => {
        const divAtualizacao = document.createElement("div");
        divAtualizacao.classList.add("atualizacao");
        notasContainer.appendChild(divAtualizacao);

        const divVersaoData = document.createElement("div");
        divVersaoData.classList.add("versao-data");
        divAtualizacao.appendChild(divVersaoData);

        const h2titulo = document.createElement("h2");
        h2titulo.textContent = atualizacao.nome;
        divVersaoData.appendChild(h2titulo);

        const divData = document.createElement("div");
        divData.classList.add("data-container");

        divData.innerHTML = `
            <svg fill="none" stroke="currentColor" viewBox="0 0 24 24" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <rect width="18" height="18" x="3" y="4" rx="2" ry="2" />
                <line x1="16" x2="16" y1="2" y2="6" />
                <line x1="8" x2="8" y1="2" y2="6" />
                <line x1="3" x2="21" y1="10" y2="10" />
            </svg>`;
        divVersaoData.appendChild(divData);

        const data = document.createElement("p");
        data.classList.add("data");
        data.textContent = atualizacao.data;
        divData.appendChild(data);

        const ulNotas = document.createElement("ul");
        divAtualizacao.appendChild(ulNotas);

        atualizacao.notas.forEach(nota => {
            const liNota = document.createElement("li");
            liNota.classList.add("nota");
            liNota.classList.add(`nota-${nota.tipo.toLowerCase()}`);

            const divTipo = document.createElement("div");
            divTipo.classList.add("tipo-nota");
            liNota.appendChild(divTipo);

            const tipo = document.createElement("h4");
            tipo.textContent = nota.tipo.replace("_", " ").toUpperCase();
            divTipo.appendChild(tipo);

            const h3tituloNota = document.createElement("h3");
            h3tituloNota.textContent = nota.titulo;
            liNota.appendChild(h3tituloNota);

            const pDescricao = document.createElement("p");
            pDescricao.classList.add("descricao");
            pDescricao.textContent = nota.descricao;
            liNota.appendChild(pDescricao);

            const pRelacionado = document.createElement("p");
            pRelacionado.classList.add("relacionado");
            pRelacionado.textContent = nota.relacionado;
            liNota.appendChild(pRelacionado);

            ulNotas.appendChild(liNota);

            switch (nota.tipo) {
                case tipoNota.ATUALIZACAO:
                    divTipo.innerHTML += `
                    <svg version="1.0" xmlns="http://www.w3.org/2000/svg"
                    width="512.000000pt" height="512.000000pt" viewBox="0 0 512.000000 512.000000"
                    preserveAspectRatio="xMidYMid meet">

                        <g transform="translate(0.000000,512.000000) scale(0.100000,-0.100000)"
                        fill="currentColor" stroke="none">
                            <path d="M2265 4703 c-632 -85 -1207 -461 -1550 -1014 -201 -324 -315 -722
                            -315 -1100 l0 -129 -160 0 -160 0 -36 -33 c-46 -42 -56 -105 -26 -152 32 -48
                            750 -867 759 -865 11 2 730 826 755 865 30 47 20 111 -26 152 l-36 33 -186 0
                            -187 0 6 158 c14 382 154 701 426 972 277 276 594 414 981 427 140 4 184 2
                            288 -16 261 -44 484 -145 686 -310 l80 -65 34 40 c18 21 121 141 228 266 l194
                            228 -73 60 c-175 147 -453 307 -658 378 -127 45 -318 90 -452 107 -147 19
                            -424 18 -572 -2z"/>
                            <path d="M3970 3090 c-206 -237 -381 -442 -388 -457 -23 -43 -9 -102 32 -140
                            l36 -33 185 0 186 0 -6 -47 c-49 -368 -178 -637 -425 -884 -226 -226 -479
                            -356 -795 -411 -100 -17 -146 -19 -280 -15 -294 10 -531 86 -764 242 -81 54
                            -85 56 -102 38 -10 -10 -112 -128 -228 -263 -194 -228 -208 -246 -193 -263 26
                            -29 232 -163 332 -216 599 -315 1344 -323 1955 -21 231 114 410 245 595 437
                            275 283 449 592 544 965 31 122 66 338 66 409 l0 29 160 0 160 0 36 33 c46 41
                            56 105 26 152 -14 22 -689 801 -751 867 -4 4 -175 -186 -381 -422z"/>
                        </g>
                    </svg>
                    `;
                    break;
                case tipoNota.CORRECAO:
                    divTipo.innerHTML += `
                    <svg version="1.0" xmlns="http://www.w3.org/2000/svg"
                    width="512.000000pt" height="512.000000pt" viewBox="0 0 512.000000 512.000000"
                    preserveAspectRatio="xMidYMid meet">

                        <g transform="translate(0.000000,512.000000) scale(0.100000,-0.100000)"
                        fill="currentColor" stroke="none">
                            <path d="M1855 4786 c-16 -7 -38 -22 -47 -32 -24 -27 -48 -88 -48 -121 0 -15
                            39 -108 87 -205 l87 -177 -60 -63 c-83 -88 -126 -150 -179 -259 -53 -112 -83
                            -222 -92 -340 l-6 -86 -54 -23 c-82 -34 -165 -101 -218 -174 -26 -36 -49 -66
                            -52 -66 -3 0 -98 62 -210 138 l-205 137 -58 0 c-63 0 -95 -16 -134 -69 -29
                            -38 -29 -133 -1 -173 16 -21 356 -261 444 -312 11 -7 7 -28 -23 -112 -52 -145
                            -94 -324 -107 -454 -6 -60 -13 -120 -15 -132 -4 -22 -5 -22 -273 -25 -254 -3
                            -271 -4 -297 -24 -53 -39 -69 -71 -69 -134 0 -63 16 -95 69 -134 26 -20 45
                            -21 304 -26 l276 -5 13 -89 c16 -109 62 -285 104 -395 l32 -83 -231 -232
                            c-127 -127 -236 -244 -242 -259 -27 -73 0 -147 69 -194 37 -25 91 -30 138 -13
                            15 6 117 99 225 208 109 108 199 194 201 192 2 -3 25 -36 52 -75 230 -328 583
                            -554 985 -631 140 -26 352 -25 497 4 397 79 760 315 974 634 23 34 44 65 46
                            67 2 3 92 -83 201 -191 162 -161 205 -198 240 -209 111 -32 219 70 198 188 -7
                            33 -39 70 -243 274 l-235 236 35 94 c43 114 84 273 101 389 l12 85 276 5 c259
                            5 278 6 304 26 53 39 69 71 69 134 0 63 -16 95 -69 134 -26 20 -43 21 -297 24
                            -268 3 -269 3 -273 25 -2 12 -9 72 -15 132 -13 130 -55 309 -107 454 -30 84
                            -34 105 -23 112 88 51 428 291 444 312 28 40 28 135 -1 173 -39 52 -71 69
                            -133 69 -58 0 -59 0 -265 -137 -113 -76 -208 -138 -210 -138 -2 0 -25 29 -51
                            65 -56 79 -121 132 -208 170 l-64 28 -7 86 c-16 220 -103 419 -255 583 l-74
                            80 87 176 c56 115 86 188 86 210 -1 134 -159 211 -259 126 -19 -16 -61 -87
                            -112 -186 -73 -145 -83 -159 -102 -154 -163 48 -172 49 -327 49 -155 0 -163
                            -1 -327 -49 -20 -5 -29 8 -101 152 -44 88 -90 169 -103 181 -47 43 -116 54
                            -174 29z m840 -641 c181 -38 349 -168 433 -335 41 -82 71 -191 72 -257 l0 -33
                            -640 0 -640 0 0 33 c1 65 31 174 71 257 126 255 419 395 704 335z m-295 -2219
                            l0 -1273 -50 9 c-148 27 -338 112 -472 213 -585 439 -770 1333 -421 2030 53
                            105 121 212 154 245 51 48 62 49 437 50 l352 0 0 -1274z m1067 1253 c49 -24
                            119 -121 196 -274 349 -696 163 -1591 -421 -2030 -134 -101 -324 -186 -472
                            -213 l-50 -9 0 1273 0 1274 352 0 c336 0 354 -1 395 -21z"/>
                        </g>
                    </svg>
                    `;
                    break;
                case tipoNota.NOVO_RECURSO:
                    divTipo.innerHTML += `
                    <svg version="1.0" xmlns="http://www.w3.org/2000/svg"
                    width="512.000000pt" height="512.000000pt" viewBox="0 0 512.000000 512.000000"
                    preserveAspectRatio="xMidYMid meet">

                        <g transform="translate(0.000000,512.000000) scale(0.100000,-0.100000)"
                        fill="currentColor" stroke="none">
                            <path d="M2375 4793 c-921 -80 -1711 -724 -1963 -1603 -68 -235 -87 -373 -86
                            -635 0 -249 16 -372 78 -598 206 -746 807 -1347 1553 -1553 224 -61 349 -77
                            598 -78 242 -1 343 11 559 65 621 155 1161 592 1453 1174 90 178 171 439 209
                            670 27 164 25 505 -4 675 -85 500 -304 918 -659 1261 -369 356 -836 571 -1343
                            618 -107 10 -303 12 -395 4z m490 -337 c202 -36 347 -83 524 -167 399 -191
                            708 -500 901 -901 253 -528 253 -1132 -1 -1658 -461 -957 -1602 -1358 -2558
                            -899 -400 192 -709 501 -901 901 -84 176 -129 318 -167 528 -24 133 -24 467 0
                            600 38 210 83 352 167 528 122 254 284 463 495 640 291 244 638 394 1025 441
                            107 14 408 6 515 -13z"/>
                            <path d="M2495 3666 c-37 -17 -70 -52 -84 -89 -7 -18 -11 -173 -11 -442 l0
                            -414 -429 -3 c-416 -3 -430 -4 -457 -24 -53 -39 -69 -71 -69 -134 0 -63 16
                            -95 69 -134 27 -20 41 -21 456 -24 l429 -3 3 -429 c3 -415 4 -429 24 -456 39
                            -53 71 -69 134 -69 63 0 95 16 134 69 20 27 21 41 24 456 l3 429 429 3 c415 3
                            429 4 456 24 53 39 69 71 69 134 0 63 -16 95 -69 134 -27 20 -41 21 -456 24
                            l-429 3 -3 429 c-3 415 -4 429 -24 456 -11 15 -32 37 -46 47 -34 25 -113 32
                            -153 13z"/>
                        </g>
                    </svg>
                    `;
                    break;
                case tipoNota.RECURSO_REMOVIDO:
                    divTipo.innerHTML += `
                        <svg xmlns="http://www.w3.org/2000/svg" height="24px" viewBox="0 -960 960 960" width="24px" fill="currentColor"><path d="M280-120q-33 0-56.5-23.5T200-200v-520h-40v-80h200v-40h240v40h200v80h-40v520q0 33-23.5 56.5T680-120H280Zm400-600H280v520h400v-520ZM360-280h80v-360h-80v360Zm160 0h80v-360h-80v360ZM280-720v520-520Z"/></svg>
                    `;
                    break;
            }
        });
    });
}

//#endregion

// #region Bloco de notas

class Nota {
    titulo: string;
    conteudo: string;
    data: Date;
    constructor(titulo: string, conteudo: string) {
        this.titulo = titulo;
        this.conteudo = conteudo;
        this.data = new Date();
    }
}

let notas: Nota[] = []
let indexEditarNota = 0;

function novaNota() {
    const divTopoCriarNota = document.getElementById("topo-criar-nota")!;
    const divTopoNotasContainer = document.getElementById("topo-notas-container")!;
    divTopoCriarNota.style.display = "flex";
    divTopoNotasContainer.style.display = "none";

    const divNotasContainer = document.getElementById("notas-container")!;
    const divCriarNota = document.getElementById("criar-nota")!;
    divNotasContainer.style.display = "none";
    divCriarNota.style.display = "flex";

    (document.getElementById("titulo-criar-nota")! as HTMLTextAreaElement).value = "";
    (document.getElementById("conteudo-criar-nota")! as HTMLTextAreaElement).value = "";
}

function voltarParaNotas() {
    const divTopoCriarNota = document.getElementById("topo-criar-nota")!;
    const divTopoNotasContainer = document.getElementById("topo-notas-container")!;
    const divTopoEditarNota = document.getElementById("topo-editar-nota")!;
    divTopoCriarNota.style.display = "none";
    divTopoNotasContainer.style.display = "flex";
    divTopoEditarNota.style.display = "none";

    const divNotasContainer = document.getElementById("notas-container")!;
    const divCriarNota = document.getElementById("criar-nota")!;
    const divEditarNota = document.getElementById("editar-nota")!;
    divNotasContainer.style.display = "block";
    divCriarNota.style.display = "none";
    divEditarNota.style.display = "none";
}

function criarNota() {
    const divNenhumaNotaAinda = document.getElementById("nenhuma-nota-ainda")!;
    divNenhumaNotaAinda.style.display = "none";

    voltarParaNotas();

    const titulo = (document.getElementById("titulo-criar-nota")! as HTMLTextAreaElement).value;
    const conteudo = (document.getElementById("conteudo-criar-nota")! as HTMLTextAreaElement).value;
    let nota = new Nota(titulo, conteudo)
    notas.push(nota)

    const divNota = document.createElement("div");
    divNota.classList.add("nota");

    const h3Titulo = document.createElement("h3");
    h3Titulo.textContent = titulo;
    divNota.appendChild(h3Titulo);

    const pConteudo = document.createElement("p");
    pConteudo.classList.add("conteudo-nota");
    pConteudo.textContent = conteudo;
    divNota.appendChild(pConteudo);

    const pData = document.createElement("p");
    pData.classList.add("data-nota");
    let dataStr = String(nota.data.getDay()) + " de " + nota.data.toLocaleString("pt-BR", { month: "long" }) + " de " + String(nota.data.getFullYear()) + " às " + nota.data.getHours() + ":" + String(nota.data.getMinutes()).padStart(2, "0");
    pData.textContent = dataStr;
    divNota.appendChild(pData);

    const divEditarExcluir = document.createElement("div");

    const buttonEditar = document.createElement("button");
    buttonEditar.innerHTML = `
    <svg viewBox="0 -960 960 960" fill="currentcolor">
        <path d="M200-200h57l391-391-57-57-391 391v57Zm-80 80v-170l528-527q12-11 26.5-17t30.5-6q16 0 31 6t26 18l55 56q12 11 17.5 26t5.5 30q0 16-5.5 30.5T817-647L290-120H120Zm640-584-56-56 56 56Zm-141 85-28-29 57 57-29-28Z"/>
    </svg>Editar
    `;
    indexEditarNota = notas.indexOf(nota)
    buttonEditar.addEventListener("click", () => editarNota(notas.indexOf(nota)))
    divEditarExcluir.appendChild(buttonEditar);

    const buttonExcluir = document.createElement("button");
    buttonExcluir.addEventListener("click", () => excluirNota(notas.indexOf(nota)));
    buttonExcluir.innerHTML = `
    <svg class="delete-note" viewBox="0 -960 960 960" fill="currentcolor">
        <path d="M280-120q-33 0-56.5-23.5T200-200v-520h-40v-80h200v-40h240v40h200v80h-40v520q0 33-23.5 56.5T680-120H280Zm400-600H280v520h400v-520ZM360-280h80v-360h-80v360Zm160 0h80v-360h-80v360ZM280-720v520-520Z"/>
    </svg>
    `;
    divEditarExcluir.appendChild(buttonExcluir)

    divNota.appendChild(divEditarExcluir);
    const divNotas = document.getElementById("notas")!;
    divNotas.appendChild(divNota);
}

function editarNota(index: number) {
    indexEditarNota = index;
    const divTopoEditarNota = document.getElementById("topo-editar-nota")!;
    const divTopoNotasContainer = document.getElementById("topo-notas-container")!;
    divTopoEditarNota.style.display = "flex";
    divTopoNotasContainer.style.display = "none";

    const divNotasContainer = document.getElementById("notas-container")!;
    const divEditarNota = document.getElementById("editar-nota")!;
    divNotasContainer.style.display = "none";
    divEditarNota.style.display = "flex";

    (document.getElementById("titulo-editar-nota")! as HTMLTextAreaElement).value = notas[index].titulo;
    (document.getElementById("conteudo-editar-nota")! as HTMLTextAreaElement).value = notas[index].conteudo;
}

function salvarAlteracoesNota() {
    notas[indexEditarNota].titulo = (document.getElementById("titulo-editar-nota")! as HTMLTextAreaElement).value;
    notas[indexEditarNota].conteudo = (document.getElementById("conteudo-editar-nota")! as HTMLTextAreaElement).value;
    document.querySelectorAll("div.nota h3")[indexEditarNota].textContent = notas[indexEditarNota].titulo;
    document.querySelectorAll("div.nota p.conteudo-nota")[indexEditarNota].textContent = notas[indexEditarNota].conteudo;

    voltarParaNotas();
}

function excluirNota(index: number) {
    notas.splice(index, 1);
    document.querySelectorAll("div.nota")[index].remove()
}

//#endregion

// #region Calculadora

let currentInput = '0';
let previousInput = '';
let operator: string | null = null;

function updateDisplay() {
    const currentDisplay = document.getElementById('current-operand')!;
    const previousDisplay = document.getElementById('previous-operand')!;
    currentDisplay.innerText = currentInput;
    previousDisplay.innerText = operator ? `${previousInput} ${operator}` : '';
}

function appendNumber(number: string) {
    if (number === '.' && currentInput.includes('.')) return;
    if (currentInput === '0' && number !== '.') {
        currentInput = number;
    } else {
        currentInput += number;
    }
    updateDisplay();
}

function appendOperator(op: string) {
    if (currentInput === '') return;
    if (previousInput !== '') compute();
    operator = op;
    previousInput = currentInput;
    currentInput = '';
    updateDisplay();
}

function clearDisplay() {
    currentInput = '0';
    previousInput = '';
    operator = null;
    updateDisplay();
}

function deleteDigit() {
    currentInput = currentInput.toString().slice(0, -1);
    if (currentInput === '') currentInput = '0';
    updateDisplay();
}

function calculateSqrt() {
    if (currentInput === '') return;
    const value = parseFloat(currentInput);
    if (value < 0) {
        alert("Não é possível calcular raiz de número negativo");
        return;
    }
    currentInput = Math.sqrt(value).toString();
    updateDisplay();
}

function compute() {
    let result;
    const prev = parseFloat(previousInput);
    const current = parseFloat(currentInput);
    if (isNaN(prev) || isNaN(current)) return;

    switch (operator) {
        case '+': result = prev + current; break;
        case '-': result = prev - current; break;
        case '*': result = prev * current; break;
        case '/': result = prev / current; break;
        case '**': result = Math.pow(prev, current); break; // Nova operação
        default: return;
    }

    currentInput = result.toString();
    operator = null;
    previousInput = '';
    updateDisplay();
}

//#endregion

// #region Conquistas

// class ConquistaGeral {
//     constructor(img = "", descricao = "", possui = false) {
//         this.img = img;
//         this.descricao = descricao;
//         this.possui = possui;
//     }
// }

// const conquistasLista = [];
// const path = "src/images/conquistas-geral/";

// const descricoes = [
//     "Responda o quiz de batatas",
//     "Use o codificador 1 vez",
//     "Clique na cor secreta",
//     "Clique no botão secreto do menu principal",
//     "Clique no jogo com a menor nota",
//     "Clique no número 63",
//     "Desative o css 1 vez",
//     "Veja todo o mini curso de python",
//     "Consiga todas as conquistas do Quadrado clicker"
// ];

// // Inicializa com imagens e descrições
// function inicializarConquistas() {
//     for (let i = 1; i <= descricoes.length; i++) {
//         const img = new Image();
//         img.src = `${path}conquista${i}.png`;
//         conquistasLista.push(new ConquistaGeral(img, descricoes[i - 1], false));
//     }
// }

// // Salva no localStorage
// function salvarConquistasGeral() {
//     const dadosParaSalvar = conquistasLista.map(c => ({
//         descricao: c.descricao,
//         possui: c.possui
//     }));
//     localStorage.setItem("ECS", JSON.stringify(dadosParaSalvar));
// }

// // Carrega do localStorage e aplica no array
// function carregarConquistasGeral() {
//     const estadoConquistasSalvas = localStorage.getItem("ECS");
//     if (estadoConquistasSalvas) {
//         const estado = JSON.parse(estadoConquistasSalvas);
//         estado.forEach((element, index) => {
//             conquistasLista[index].possui = element.possui;
//         });
//     }
// }

// // Renderiza as conquistas no HTML
// function adicionarConquistasGeral() {
//     const conquistasContainer = document.getElementById("conquistas-container");
//     if (conquistasContainer === null) {
//         console.warn("adicionarConquistasGeral: 'conquistas-container' não encontrado. Chame adicionarConquistasGeral() após a injeção de 'menu.html'.");
//         return;
//     }
//     conquistasContainer.innerHTML = "";

//     conquistasLista.forEach((element) => {
//         const div = document.createElement("div");
//         div.classList.add("conquista");

//         const img = document.createElement("img");
//         img.src = element.img.src;
//         img.style.filter = element.possui ? "grayscale(0)" : "grayscale(100%)";

//         const divDescricao = document.createElement("div");
//         divDescricao.classList.add("descricao-conquista");
//         divDescricao.innerHTML = `<p>${element.descricao}</p>`;

//         div.appendChild(img);
//         div.appendChild(divDescricao);
//         conquistasContainer.appendChild(div);
//     });
// }

// // Verifica os eventos para liberar conquistas
// function verificarConquistasGeral() {
//     const eventos = [
//         { id: "botao", index: 0 },
//         { id: "criptografar", index: 1 },
//         { id: "descriptografar", index: 1 },
//         { id: "corBotaoSecreto", index: 2 },
//         { id: "footerBotaoSecreto", index: 3 },
//         { id: "jogoBotaoSecreto", index: 4 },
//         { id: "63", index: 5 },
//         { id: "botao-css", index: 6 },
//         { id: "pythonBotaoSecreto", index: 7 }
//         // A conquista 8 provavelmente será desbloqueada de outra forma
//     ];

//     eventos.forEach((evento) => {
//         const elemento = document.getElementById(evento.id);
//         if (elemento) {
//             elemento.addEventListener("click", () => {
//                 if (!conquistasLista[evento.index].possui) {
//                     conquistasLista[evento.index].possui = true;
//                     salvarConquistasGeral();
//                     adicionarConquistasGeral();
//                 }
//             });
//         }
//     });
// }

// Inicialização completa
// window.addEventListener("DOMContentLoaded", () => {
//     inicializarConquistas();
//     carregarConquistasGeral();
//     adicionarConquistasGeral();
//     verificarConquistasGeral();
// });

//#endregion

// #region Configurações
let bannerAtivo = true;

function toggleBanner() {
    if (bannerAtivo) {
        document.getElementById("barra-main")!.style.display = "none";
        document.getElementById("botao-menu-lateral-reserva")!.style.display = "block";
        bannerAtivo = false;
    } else {
        document.getElementById("barra-main")!.style.display = "flex";
        document.getElementById("botao-menu-lateral-reserva")!.style.display = "none";
        bannerAtivo = true;
    }
}
//#endregion

// #region autenticar e login

function irParaTelaConta(id: string) {
    const asideScroll = document.querySelector("div#conta .aside-scroll")!;
    for (let i = 0; i < asideScroll.children.length; i++) {
        const child = asideScroll.children[i] as HTMLElement;
        if (child.id === id) {
            child.style.display = "flex";
        } else {
            child.style.display = "none";
        }
    }
}

async function cadastrarConta() {
    const nomeUsuario = (document.getElementById("nome-usuario-cadastro") as HTMLInputElement).value;
    const email = (document.getElementById("email-cadastro") as HTMLInputElement).value;
    const senha = (document.getElementById("senha-cadastro") as HTMLInputElement).value;

    if (!nomeUsuario || !email || !senha) {
        alert("Por favor, preencha todos os campos.");
        return;
    }

    const { data, error } = await Auth.signUp(email, senha);

    if (error) {
        alert(error.message);
        return;
    }

    const { error: updateError } = await supabase.from("profiles").update({ username: nomeUsuario })
        .eq("id", data.user!.id);

    if (updateError) {
        alert(updateError.message);
        return;
    }

    mostrarUsuario();
    location.reload();
}

async function loginConta() {
    const submitButton = document.querySelector("#form-login button")!;
    submitButton.setAttribute("disabled", "true");

    try {
        const email = (document.getElementById("email-login") as HTMLInputElement).value;
        const senha = (document.getElementById("senha-login") as HTMLInputElement).value;
        if (!email || !senha) {
            submitButton.removeAttribute("disabled");
            alert("Por favor, preencha todos os campos.");
            return;
        }
        const { data, error } = await Auth.signIn(email, senha);

        if (error) {
            alert(error.message);
            submitButton.removeAttribute("disabled");
            return;
        }

        mostrarUsuario();
        location.reload();
    } catch (error) {
        console.error("Erro ao fazer login:", error);
    }
    submitButton.removeAttribute("disabled");
}

async function logoutConta() {
    try {
        const { error } = await Auth.signOut();

        if (error) {
            alert(error.message);
            return;
        }

        irParaTelaConta("usuario-nao-logado");
        location.reload();
    } catch (error) {
        console.error("Erro ao fazer logout:", error);
    }
}

async function mostrarUsuario() {
    let user;
    try {
        user = await Auth.getUser();
    } catch (error) {
        console.error("Erro ao obter usuário:", error);
        return;
    }

    if (!user) {
        console.log("Usuário não está logado.");
        return;
    }
    const { data, error } = await supabase.from("profiles").select("*").eq("id", user.id).single();

    if (error) {
        console.error(error);
        return;
    }

    irParaTelaConta("usuario-logado");

    const divUsuarioLogado = document.getElementById("nome-usuario-logado")!;
    const divEmailLogado = document.getElementById("email-usuario-logado")!;

    divUsuarioLogado.textContent = data.username;
    divEmailLogado.textContent = user.email!;
}

//#endregion

// #region Admin

async function showAdminIcon() {
    let user;
    try {
        user = await Auth.getUser();
    } catch (error) {
        console.error("Erro ao obter usuário:", error);
        return;
    }

    if (!user) {
        console.log("Usuário não está logado.");
        return;
    }
    const { data, error } = await supabase.from("profiles").select("*").eq("id", user.id).single();

    if (error) {
        console.error(error);
        return;
    }

    if (await Auth.isAdmin()) {
        const adminIcon = document.getElementById("admin-icon");
        adminIcon!.style.display = "block";
    }
}

async function loadUsers() {
    if (!(await Auth.isAdmin())) return;
    const users = await getAllUsers();
    const list = document.getElementById("lista-usuarios");

    if (!list) return;

    list.innerHTML = "";

    for (const user of users) {
        const div = document.createElement("div");

        div.innerHTML = `
            <h3>${user.username}</h3>
            <h4>${user.id}</h4>
            <h4 class="admin-status admin-status-${user.is_admin ? "yes" : "no"}">
                Admin: ${user.is_admin ? "Sim" : "Não"}
            </h4>
        `;

        div.addEventListener("click", async () => {
            const success = await Auth.setSelectedUserById(user.id);
            if (!success) {
                console.error("Não foi possível selecionar o usuário.");
                return;
            }
            list.querySelector(".selected")?.classList.remove("selected");
            div.classList.add("selected");
            window.dispatchEvent(new Event("selectedUserChanged"));
            console.log(`Usuário selecionado: ${user.username}`);
        });

        list.appendChild(div);
    }
}

function setupUserSearch() {
    const input = document.querySelector("#admin input") as HTMLInputElement;
    const list = document.getElementById("lista-usuarios");

    if (!input || !list) return;

    input.addEventListener("input", () => {
        const search = input.value.toLowerCase();

        for (const user of list.children as HTMLCollectionOf<HTMLElement>) {
            user.style.display = user.textContent?.toLowerCase().includes(search)
                ? ""
                : "none";
        }
    });
}

// #endregion

// #region window global functions

//@ts-ignore
window.menu = {
    abrirMenu,
    abrir,
    criarNotasAtualizacao,
    novaNota,
    voltarParaNotas,
    criarNota,
    editarNota,
    salvarAlteracoesNota,
    excluirNota,
    updateDisplay,
    appendNumber,
    appendOperator,
    clearDisplay,
    deleteDigit,
    calculateSqrt,
    compute,
    toggleBanner,
    irParaTelaConta,
    cadastrarConta,
    loginConta,
    logoutConta,
    mostrarUsuario
};

//#endregion