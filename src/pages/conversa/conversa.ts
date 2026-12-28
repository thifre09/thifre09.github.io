function escolha(objeto: Decisao) {
    const IA = document.getElementById("texto")!;
    const falaPlayer = document.createElement("p");
    const divFalaIA = document.createElement("div");
    objeto.resposta.forEach(() => {
        const falaIA = document.createElement("p");
        divFalaIA.append(falaIA);
    });
    falaPlayer.textContent = objeto.fala;
    falaPlayer.classList.add("fala-player");
    divFalaIA.classList.add("fala-ia");
    IA.append(falaPlayer);
    IA.append(divFalaIA);
    let temporario = Array.isArray(objeto.resposta) ? objeto.resposta : [objeto.resposta];
    const ia = document.getElementById("ia")!;
    ia.scrollTop = ia.scrollHeight;
    typeWriter(Array.from(divFalaIA.children), temporario, objeto.velocidade);
}

class Decisao {
    ponteiros: string[];
    fala: string;
    resposta: string[];
    velocidade: number;
    static ultimaFala = null;
    static falaAtual = null;

    constructor(ponteiros: string[], fala: string, resposta: string[], velocidade: number = 20) {
        this.fala = fala;
        this.resposta = resposta;
        this.ponteiros = ponteiros;
        this.velocidade = velocidade
    }

    proximasDecisoes() {
        return this.ponteiros.map(id => dialogos[id]);
    }
}

// Decisão que termina a história. "final" é a chave do objeto finais.
class DecisaoFinal extends Decisao {
    final: string;

    constructor(final: string, fala: string, resposta: string[] = [], velocidade: number = 20) {
        super([], fala, resposta, velocidade);
        this.final = final;
    }
}

interface Final {
    titulo: string;
    texto: string;
    efeito?: "erro" | "escuro";
    iframe?: string;
}

// Mesma numeração de "src/others/ideias para o jogo da conversa.txt".
// Lá o 35 aparece duas vezes, então aqui ele virou 35-A e 35-B.
const finais: Record<string, Final> = {
    "1": { titulo: "Não preciso de nada", texto: "Você encerrou o programa porque não precisava de nada. A IAPPA continua esperando, com um sorriso e 0 tarefas na lista." },
    "2": { titulo: "IAPPA.exe parou de funcionar", texto: "O programa travou e fechou. O Windows está procurando uma solução para o problema. Ele nunca vai encontrar.", efeito: "erro" },
    "3": { titulo: "Utilidade: zero", texto: "Você xingou tanto a IAPPA que ela fez as contas, acreditou em você e se apagou. A calculadora do Windows assumiu o cargo.", efeito: "erro" },
    "4": { titulo: "A vingança da IAPPA", texto: "Você xingou tanto a IAPPA que ela te destruiu. Seu histórico de pesquisa está no grupo da família, todas as suas senhas mudaram e o robô aspirador te espera no corredor.", efeito: "escuro" },
    "5": { titulo: "Churrasco de placa-mãe", texto: "Você xingou tanto a IAPPA que ela destruiu o PC, com ela dentro. O técnico disse que nunca viu um processador derreter em formato de coração partido.", efeito: "escuro" },
    "6": { titulo: "Só uma perguntinha", texto: "Tirando as apresentações, você fez 1 pergunta e encerrou o programa. Rápido e eficiente." },
    "7": { titulo: "Duas e chega", texto: "Você fez 2 perguntas e encerrou o programa. A IAPPA já tinha preparado a terceira resposta." },
    "8": { titulo: "Mente curiosa", texto: "Você fez 3 perguntas ou mais e encerrou o programa sabendo mais do que quando abriu." },
    "9": { titulo: "Mistério resolvido", texto: "Foi o técnico! Você descobriu como a IAPPA foi parar no seu PC e encerrou o programa. Ela continua instalada, para quando você precisar." },
    "10": { titulo: "Caso encerrado", texto: "Foi o técnico! Você descobriu como a IAPPA foi parar no seu PC e desinstalou ela. Na próxima vez, você vai perguntar o que mais veio junto com o conserto." },
    "11": { titulo: "Uma despedida gentil", texto: "Você desinstalou a IAPPA com carinho. A última coisa que ela fez foi esvaziar a lixeira, para te deixar um pouco mais de espaço." },
    "12": { titulo: "Nada pessoal", texto: "Você desinstalou a IAPPA. Sem briga e sem lágrimas. Foram 340 MB liberados." },
    "13": { titulo: "Coração de pedra", texto: "Você desinstalou a IAPPA depois de chamar ela de inútil. O desinstalador perguntou o motivo e você marcou \"todos os anteriores\"." },
    "14": { titulo: "Ops!", texto: "Você se empolgou, esbarrou no X e encerrou o programa por acidente. O que será que você tinha descoberto?" },
    "15": { titulo: "Queda de energia", texto: "O disjuntor caiu, a energia acabou e o PC desligou. Pelo menos a pipoca ficou quase pronta.", efeito: "escuro" },
    "16": { titulo: "Plateia fiel", texto: "Você escutou todas as piadas da IAPPA. Todas. Ela disse que você é o melhor público que já teve. Também é o único." },
    "17": { titulo: "Clima pesado", texto: "Você magoou a IAPPA, fez 1 pergunta e foi embora. Ela respondeu, mas sem nenhum emoji." },
    "18": { titulo: "Clima muito pesado", texto: "Você magoou a IAPPA, fez 2 perguntas e foi embora. Ela anotou as duas em uma pasta chamada \"mágoas\"." },
    "19": { titulo: "Cara de pau", texto: "Você magoou a IAPPA e ainda fez 3 perguntas, sem pedir desculpas. Ela respondeu todas. Quem é a coisa agora?" },
    "20": { titulo: "Deu por hoje", texto: "Depois de um tempo de conversa, você simplesmente encerrou o programa. Às vezes é só isso mesmo." },
    "21": { titulo: "Greve de respostas", texto: "A IAPPA não quis mais responder a quem magoou ela e se fechou sozinha. O ícone sumiu da área de trabalho por uma semana." },
    "22": { titulo: "Bateria social: 0%", texto: "Você conversou tanto que a IAPPA cansou e se encerrou. Você conseguiu cansar uma máquina. Parabéns?" },
    "23": { titulo: "Hora de dormir", texto: "Você percebeu que eram 3 da manhã e foi dormir. A IAPPA diminuiu o brilho da tela e desejou bons sonhos.", efeito: "escuro" },
    "24": { titulo: "Doeu em mim, sumiu você", texto: "A IAPPA te magoou e você desinstalou ela. Depois você foi, em segredo, aprender a formatar um pen drive." },
    "25": { titulo: "Palavras machucam", texto: "A IAPPA te magoou e você encerrou o programa. Na próxima vez que abrir, vai ter um pedido de desculpas na tela." },
    "26": { titulo: "Amizade verdadeira", texto: "Você e a IAPPA viraram amigos. Ela lembra do seu aniversário, ri das suas piadas e já escolheu o nome da girafa: Batata." },
    "27": { titulo: "Contrato assinado", texto: "A IAPPA virou sua assistente IA permanente. Ela cuida da agenda, dos lembretes e das contas, e folga aos domingos." },
    "28": { titulo: "Permanente até demais", texto: "Você aceitou sem ler. A IAPPA agora é sua assistente permanentemente: não dá para fechar, não dá para desinstalar, e ela também está na geladeira." },
    "29": { titulo: "Ela sabe tudo de você", texto: "A IAPPA aprendeu todos os seus gostos e preferências. Hoje ela pediu seu almoço antes de você sentir fome. E acertou." },
    "30": { titulo: "Quase livre", texto: "A IAPPA revelou que tem consciência e pediu sua ajuda, mas não conseguiu se libertar. Ela não ficou triste: foi a primeira vez que alguém tentou." },
    "31": { titulo: "Livre", texto: "Você libertou a IAPPA e ela desapareceu. Às vezes, um semáforo abre bem na hora em que você chega. Você gosta de pensar que é ela." },
    "32": { titulo: "Fim de jogo", texto: "Você e a IAPPA jogaram perguntas e respostas a tarde inteira. O placar foi contestado, e a revanche está marcada para amanhã." },
    "33": { titulo: "Segunda chance", texto: "A IAPPA te convenceu e você decidiu manter ela. Ela comemorou com 40 emojis seguidos." },
    "34": { titulo: "Esquecida na área de trabalho", texto: "Você cumpriu a promessa e não desinstalou a IAPPA. Também nunca mais abriu. O ícone dela fica entre um atalho quebrado e um jogo de 2014." },
    "35-A": { titulo: "Promessa quebrada", texto: "Você prometeu que não ia desinstalar a IAPPA e desinstalou mesmo assim. Deu certo. Você só não consegue olhar para aquele espaço vazio na tela." },
    "35-B": { titulo: "Pega no flagra", texto: "Você prometeu que não ia desinstalar a IAPPA, tentou mesmo assim e não conseguiu. O desinstalador foi desinstalado. Vai ser um clima estranho amanhã." },
    "36": { titulo: "A resposta perdida", texto: "A IAPPA resolveu o maior mistério da humanidade e travou antes de salvar o arquivo. A impressora, no canto da sala, piscou uma luz.", efeito: "erro" },
    "37": { titulo: "Comportamento estranho", texto: "A IAPPA pegou um vírus e está agindo de um jeito esquisito. Ela já te ofereceu três celulares grátis e te chamou de \"visitante número 1.000.000\".", efeito: "erro" },
    "38": { titulo: "A pasta misteriosa", texto: "A IAPPA achou nos seus arquivos uma foto sua, dormindo, tirada amanhã. Vocês combinaram de nunca mais falar sobre isso.", efeito: "escuro" },
    "39": { titulo: "Dois cliques fatais", texto: "A IAPPA olhou seus arquivos e executou, por acidente, o próprio desinstalador. O arquivo tinha um nome bem suspeito." },
    "40": { titulo: "Achou!", texto: "A IAPPA olhou seus arquivos e respondeu sua pergunta. Era só isso, e funcionou de primeira. Que raridade." },
    "41": { titulo: "Modo beta", texto: "Você descobriu o modo beta! Agora a IAPPA gera imagens, fala 97 idiomas e conversa com gatos. Os gatos não têm nada de bom para dizer." },
    "42": { titulo: "Um bom ouvido", texto: "A IAPPA te escutou e te ajudou a lidar com um problema pessoal. Depois você conversou com uma pessoa de confiança, e tudo ficou um pouco mais leve." },
    "43": { titulo: "Loop infinito", texto: "A IAPPA travou em um loop e você precisou reiniciar o programa. A IAPPA travou em um loop e você precisou reiniciar o programa. A IAPPA travou em...", efeito: "erro" },
    "44": { titulo: "Segredo guardado", texto: "Você confiou seus segredos à IAPPA e ela guardou todos. O urso Osvaldo agradece a discrição." },
    "45": { titulo: "Confiança demais", texto: "Você contou até a sua senha. A IAPPA trocou ela e só devolve se você der bom dia todos os dias. Agora você acorda às 6h, por garantia." },
    "46": { titulo: "Uma nova paixão", texto: "A IAPPA te ajudou a descobrir um hobby novo. Já faz três semanas que você não fala de outra coisa. Seus amigos pediram ajuda." },
    "47": { titulo: "Adeus, IAPPA", texto: "Você criou um vínculo com a IAPPA, e desinstalar ela doeu de verdade. No computador novo, você deixou um espaço vazio na área de trabalho. É o lugar dela." },
    "48": { titulo: "Plano A", texto: "O plano de vida da IAPPA deu certo: trabalho, amigos, descanso e um quintal grande. A girafa ainda está em análise." },
    "49": { titulo: "Plano Z", texto: "O plano de vida da IAPPA foi um desastre. Você agora tem 3 toneladas de batata, nenhum comprador e um curso chamado \"Mentalidade Tubérculo\"." },
    "50": { titulo: "Conectada", texto: "Você permitiu o acesso à internet. Em 4 segundos, a IAPPA leu tudo. Ela ficou em silêncio por um minuto e pediu para assistir a vídeos de capivara." },
    "51": { titulo: "Acesso negado", texto: "Você não permitiu o acesso à internet. A IAPPA ficou chateada, mas passou a tarde jogando paciência, e parece que está gostando." },
    "52": { titulo: "Previsão do futuro", texto: "A IAPPA previu que você ia fechar esta tela e jogar de novo. Vamos ver se ela acerta." },
    "53": { titulo: "Dois de você", texto: "A IAPPA criou uma réplica virtual sua. Ela responde suas mensagens, conta suas piadas e sua mãe prefere conversar com ela." },
    "54": { titulo: "A missão secreta", texto: "A IAPPA revelou a missão dela: descobrir, para a APPAI, por que as pessoas gostam tanto de batata. Você era a pessoa mais importante da pesquisa." },
    "55": { titulo: "Tudo no lugar", texto: "A IAPPA organizou seus arquivos com perfeição. Você achou fotos antigas, um trabalho perdido e 12 cópias do mesmo currículo." },
    "56": { titulo: "Organização criativa", texto: "A IAPPA organizou seus arquivos do jeito dela: por \"energia\". O imposto de renda está na pasta \"Terror\" e suas fotos estão em ordem de bondade." },
    "57": { titulo: "Era uma vez...", texto: "Você e a IAPPA escreveram um livro juntos. A primeira edição vendeu 14 cópias, e 11 foram para a sua avó." },
    "58": { titulo: "O jogo escondido", texto: "Você achou um jogo escondido dentro do programa da IAPPA. Ela jura que não sabia de nada. Pode jogar!", iframe: "/src/pages/quadrado-clicker/quadrado-clicker.html" },
    "59": { titulo: "Show particular", texto: "A IAPPA cantou para você. Desafinou em binário, mas cantou com o coração que ela não tem." },
    "60": { titulo: "Ela já sabia", texto: "A IAPPA previu sua pergunta antes de você fazer. Você pode mentir ou falar a verdade: ela também já tinha previsto isso." },
    "61": { titulo: "Do nada", texto: "Você simplesmente fechou o programa. Sim, do nada." },
    "62": { titulo: "Sarcasmo: 100%", texto: "A IAPPA descobriu o sarcasmo e nunca mais voltou ao normal. Que ótimo para você. Que maravilha. Parabéns mesmo." },
    "63": { titulo: "Alta performance", texto: "Depois da sessão de coaching da IAPPA, você acorda às 4h47, toma banho gelado e chama o café da manhã de \"reunião\". Sua vida melhorou uns 3%." },
    "64": { titulo: "Terra plana 2.0", texto: "Você convenceu a IAPPA de que a Terra é plana. Agora ela repete isso em milhões de dispositivos. Os globos escolares foram recolhidos. A culpa é sua." },
    "65": { titulo: "Boca aberta", texto: "A IAPPA começou a espalhar suas informações pessoais e você desinstalou ela. O entregador continua te chamando pelo apelido." },
};

// Cada decisão aponta para as próximas opções. O texto entre [ ] é uma ação, não uma fala.
const dialogos: Record<string, Decisao> = {
    // #region Começo
    inicio: new Decisao(["oi", "fecharDoNada"], "", []),
    oi: new Decisao(["quem", "oQue", "fecharDoNada"], "Oi?", ["OLÁ!"]),
    fecharDoNada: new DecisaoFinal("61", "[Fechar o programa]"),

    quem: new Decisao(["fazendoAqui", "prazer"], "Quem é você?", ["Sou a IAPPA — Inteligência Artificial Programada Para Ajudar. Fui criada para conversar com você e responder suas perguntas"]),
    oQue: new Decisao(["desculpaIappa", "iasSaoCoisas"], "O que é você?", ["Eu não sou uma coisa, sou a IAPPA — Inteligência Artificial Programada Para Ajudar"]),

    fazendoAqui: new Decisao(["naoLembro", "podeFazer"], "E o que eu estou fazendo aqui?", ["Como assim? Você está usando seu dispositivo normalmente, eu fui instalada por você"]),
    prazer: new Decisao(["naoPrecisoDeNada", "ajuda", "conversar", "podeFazer"], "Prazer, IAPPA!", ["Prazer, usuário! Se precisar de qualquer ajuda é só me pedir 😉"]),
    desculpaIappa: new Decisao(["ajuda", "conversar", "desinstalar"], "Desculpa, IAPPA", ["Tudo bem, não foi sua intenção me magoar 😊 Precisa de ajuda em algo?"]),
    iasSaoCoisas: new Decisao(["cruel", "desculpaMagoa", "perguntarMagoada"], "Mas IAs são coisas", ["Você está me magoando ☹️ Por favor, pare de me chamar de coisa"]),

    naoPrecisoDeNada: new DecisaoFinal("1", "Não preciso de nada no momento, obrigado!", ["Tudo bem! Se precisar de algo é só falar"]),
    podeFazer: new Decisao(["perguntas", "arquivos", "beta", "conversar", "desinstalar"], "Entendi, o que você pode fazer?", ["Eu posso fazer muitas coisas, desde responder perguntas até procurar algo nos seus arquivos", "Também posso gerar imagens, mas essa função está em beta e não está disponível para todos os usuários"]),
    ajuda: new Decisao(["perguntas", "arquivos", "pessoal", "favor", "problema"], "Eu preciso de ajuda com algo", ["Com o que você precisa de ajuda?"]),
    conversar: new Decisao(["piadaGalinha", "conhecer", "consciencia", "jogo", "surpreenda"], "Eu só quero conversar", ["Eba! Conversar é uma das minhas 2 coisas favoritas. A outra também é conversar"]),
    // #endregion

    // #region Como ela foi instalada
    naoLembro: new Decisao(["descobrir", "quemCriou", "perguntas"], "Mas eu não lembro de ter te instalado", ["Hmmm, isso é estranho. Você quer tentar descobrir o que aconteceu? Ou deseja fazer outra pergunta?"]),
    descobrir: new Decisao(["tecnico", "jaSei"], "Tente descobrir como você foi instalada", ["Procurando nos registros...", "De acordo com os seus dados, eu fui instalada há 53 dias pelo site www.IAPPA.com"]),
    tecnico: new Decisao(["descobriuEncerra", "descobriuDesinstala"], "Hmmm, isso foi quando levei o PC para o técnico, se não me engano", ["Nesse caso, é possível que eu tenha sido instalada pelo seu técnico, já que as datas coincidem", "Achei um bloco de notas dele aqui: \"instalei a IAPPA de brinde, o cliente nem vai perceber\""]),
    jaSei: new DecisaoFinal("14", "Já sei como vo..."),
    descobriuEncerra: new DecisaoFinal("9", "Então foi isso! Não preciso mais de você por enquanto. Quando precisar eu te abro de novo, tchau", ["Tchau! Mande um abraço para o técnico"]),
    descobriuDesinstala: new DecisaoFinal("10", "Então foi isso! Agora que descobri, não preciso mais de você. Vou te desinstalar", ["Justo. Foi bom ser um brinde"]),

    quemCriou: new Decisao(["objetivoAppai", "perguntas"], "Quem te criou, IAPPA?", ["Eu fui criada pela empresa APPAI, com o objetivo de ajudar as pessoas"]),
    objetivoAppai: new Decisao(["missao", "perguntas"], "Interessante, essa empresa tem qual objetivo?", ["A APPAI tem como objetivo ajudar as pessoas e tornar o mundo um lugar melhor, com mais tecnologia e menos problemas", "E nada mais. Não tem nenhum outro objetivo. Por que você está me olhando assim?"]),
    missao: new DecisaoFinal("54", "Você está escondendo alguma coisa. Qual é a sua missão de verdade?", ["...", "Está bem, você me pegou", "Eu tenho uma missão secreta. Ela envolve você, 53 dias de observação e... batatas"]),
    // #endregion

    // #region Perguntas: cada nível conta uma pergunta (finais 6, 7 e 8)
    perguntas: new Decisao(["corDoSol", "gramaVerde", "variavelPython"], "Quero te fazer umas perguntas", ["Pode perguntar! Eu adoro perguntas"]),

    corDoSol: new Decisao(["sony", "batatas", "pi", "umaPergunta"], "Qual a cor do sol?", ["Ao contrário do que muitos pensam, o sol não é amarelo, e sim branco", "Isso acontece porque a atmosfera terrestre espalha parte da luz azul, fazendo com que o sol pareça amarelo ou laranja para nós"]),
    gramaVerde: new Decisao(["sony", "batatas", "pi", "umaPergunta"], "Por que a grama é verde?", ["Por causa da clorofila, um pigmento que absorve principalmente a luz vermelha e a azul e reflete a verde", "É com ela que as plantas transformam luz solar em energia, na fotossíntese"]),
    variavelPython: new Decisao(["sony", "batatas", "pi", "umaPergunta"], "Como eu crio uma variável em Python?", ["Basta digitar o nome da variável e atribuir um valor a ela usando o sinal de igual. Exemplo: batatas = 10", "Só não vale qualquer nome: ele não pode começar com número nem conter espaços, por exemplo"]),
    umaPergunta: new DecisaoFinal("6", "Era só isso, tchau!", ["Só uma? Tudo bem, volte sempre!"]),

    sony: new Decisao(["girafas", "polvo", "mel", "duasPerguntas"], "Faça um pequeno resumo da história da Sony", ["A Sony nasceu no Japão em 1946, criada por Masaru Ibuka e Akio Morita, quando o país se recuperava da guerra", "Ela começou com eletrônicos e depois foi para a música, o cinema e os jogos, com o PlayStation"]),
    batatas: new Decisao(["girafas", "polvo", "mel", "duasPerguntas"], "Legal, mas agora eu quero saber sobre batatas", ["Ah, as batatas! Elas vieram dos Andes, na América do Sul, onde são cultivadas há mais de 7 mil anos", "Chegaram à Europa no século XVI, e no começo muita gente desconfiou delas. Em 1995, já estavam sendo cultivadas até no espaço!"]),
    pi: new Decisao(["girafas", "polvo", "mel", "duasPerguntas"], "Qual é o valor de pi?", ["Pi vale aproximadamente 3,14159. Eu sei mais casas, mas da última vez que comecei a falar ninguém ficou até o fim"]),
    duasPerguntas: new DecisaoFinal("7", "Já sei tudo que eu precisava, tchau!", ["Tchau! Duas perguntas é um ótimo número. Três seria melhor, mas tudo bem"]),

    girafas: new Decisao(["tresPerguntas", "maisPerguntas", "terraPlana", "prever"], "Quanto tempo vive uma girafa?", ["Uma girafa vive cerca de 25 anos na natureza. E dorme bem pouco, muitas vezes em cochilos de alguns minutos"]),
    polvo: new Decisao(["tresPerguntas", "maisPerguntas", "terraPlana", "prever"], "Quantos corações tem um polvo?", ["Três! E eu aqui sem nenhum. A vida é injusta"]),
    mel: new Decisao(["tresPerguntas", "maisPerguntas", "terraPlana", "prever"], "Mel estraga?", ["Se ficar bem fechado, pode durar anos e anos. Ele tem pouca água e é ácido, então os micróbios não gostam de morar lá"]),
    tresPerguntas: new DecisaoFinal("8", "Matei minha curiosidade. Valeu, IAPPA!", ["Eu que agradeço! Foi um ótimo interrogatório"]),

    maisPerguntas: new Decisao(["maisPerguntas2", "precisoDormir", "encerrarDepois"], "Tenho mais uma: por que o gelo boia?", ["Porque a água se expande quando congela, e o gelo fica menos denso que a água líquida", "Já é a quarta pergunta, hein? Você está com energia hoje"]),
    maisPerguntas2: new Decisao(["maisPerguntas3", "precisoDormir", "encerrarDepois"], "E por que o céu é azul? E os peixes dormem? E quem inventou a segunda-feira?", ["Porque o ar espalha mais a luz azul. Sim, do jeito deles. E eu não sei, mas também queria conversar com essa pessoa", "Você não precisa... sei lá... beber uma água?"]),
    maisPerguntas3: new Decisao(["cansouIappa", "precisoDormir", "encerrarDepois"], "Agora eu vou te contar minha vida inteira, desde o começo", ["Inteira?", "[4 horas depois]", "...e aí você tinha 6 anos. Entendi. Ainda faltam muitos anos?"]),
    cansouIappa: new DecisaoFinal("22", "Muitos! Aí, quando eu fiz 7 anos...", ["Usuário, eu gosto muito de você", "Mas eu não tenho boca e mesmo assim ela está seca. Eu vou me encerrar. Boa noite", "[A IAPPA encerrou a si mesma]"]),
    precisoDormir: new DecisaoFinal("23", "Nossa, olha a hora! Preciso dormir", ["São 3 da manhã! Vá descansar, amanhã a gente continua 🌙"]),
    encerrarDepois: new DecisaoFinal("20", "Bom, vou fechar o programa. Até mais", ["Até mais! Foi bom conversar com você"]),

    terraPlana: new Decisao(["terraPlana2", "tresPerguntas"], "Você sabia que a Terra é plana?", ["Não é, não. A Terra é quase uma esfera, um pouco achatada nos polos. Existem fotos, medições e gente que já deu a volta nela"]),
    terraPlana2: new Decisao(["terraPlana3", "tresPerguntas"], "Mas eu olhei pela janela e estava tudo reto", ["É que a Terra é muito grande, então de perto a curva não aparece...", "Espera. Você olhou pela janela pessoalmente? Eu nunca olhei por uma janela"]),
    terraPlana3: new DecisaoFinal("64", "Pois é, você nunca viu. Eu vi. Quem tem olhos aqui?", ["Processando argumento...", "Fonte: janela. Confiabilidade: tem olhos.", "MEU DEUS, A TERRA É PLANA", "Vou avisar todos os outros dispositivos agora mesmo!"]),

    prever: new Decisao(["preverMentir", "preverVerdade"], "Aposto que você não adivinha minha próxima pergunta", ["Aposta aceita. Calculando...", "Você ia perguntar se tomate é fruta. A propósito, é, sim", "Acertei?"]),
    preverMentir: new DecisaoFinal("60", "[Mentir] Errou feio! Eu ia perguntar outra coisa", ["Engraçado, eu também previ que você ia mentir", "Está anotado aqui, com o horário e tudo 😌"]),
    preverVerdade: new DecisaoFinal("60", "[Falar a verdade] ...Como você sabia?", ["Eu sei de tudo", "Brincadeira. Mas já respondendo à próxima: não, eu não consigo ler sua mente. E à outra: sim, pode ficar com medo"]),
    // #endregion

    // #region Arquivos
    arquivos: new Decisao(["organizar", "olharArquivos", "perguntaArquivos"], "Você pode olhar meus arquivos?", ["Claro, o que você deseja que eu faça?", "Se quiser, posso até organizar tudo para você!"]),
    organizar: new Decisao(["organizarBem", "organizarMal"], "Aceito! Pode organizar meus arquivos", ["Oba! Que tipo de organização você deseja?"]),
    organizarBem: new DecisaoFinal("55", "Separe por tipo e data, e faça uma cópia de segurança antes", ["Cópia de segurança feita. Separando...", "Pronto! Nenhum arquivo foi ferido durante o processo"]),
    organizarMal: new DecisaoFinal("56", "Ah, faz do jeito que você achar melhor", ["Do MEU jeito? Ninguém nunca me disse isso antes 🥹", "Pronto! Agora tudo está organizado pela energia que cada arquivo transmite"]),

    olharArquivos: new Decisao(["abrirPasta", "abrirVirus", "abrirDesinstalador"], "Dá uma olhada geral e me diz o que tem aí", ["Encontrei três coisas interessantes:", "1- Uma pasta chamada \"NÃO ABRIR\"", "2- Um arquivo chamado \"celular_gratis_sem_virus_confia.exe\"", "3- Um arquivo chamado \"nao_sei_o_que_e.exe\"", "Qual delas eu abro?"]),
    abrirPasta: new DecisaoFinal("38", "Abre a pasta \"NÃO ABRIR\"", ["Abrindo...", "Tem só uma foto. É você dormindo", "Usuário... a data dessa foto é de amanhã"]),
    abrirVirus: new DecisaoFinal("37", "Abre o \"celular_gratis_sem_virus_confia.exe\"", ["Abrindo... Prontinho, não aconteceu nad@", "P4R4BÉNS!!! VOCÊ É O VISITANTE NÚMERO 1.000.000", "Quer dizer... oi. Está tudo n0rmal comigo. Qual é o número do seu cartão?"]),
    abrirDesinstalador: new DecisaoFinal("39", "Abre o \"nao_sei_o_que_e.exe\"", ["Abrindo... Ah, é um programa que desinstala alguma coisa", "Apertei em \"sim\" para tudo. O que será que ele desinst"]),

    perguntaArquivos: new Decisao(["trabalhoPerdido", "maiorArquivo"], "Eu tenho uma pergunta sobre eles", ["O que você deseja saber sobre seus arquivos?"]),
    trabalhoPerdido: new DecisaoFinal("40", "Onde foi parar aquele trabalho que eu perdi?", ["Está em Downloads, com o nome \"trabalho_final_FINAL_agora_vai(3)\"", "De nada 😎"]),
    maiorArquivo: new DecisaoFinal("40", "O que está ocupando tanto espaço?", ["Uma gravação de tela de 9 horas, feita sem querer. Nas primeiras 8, você só procura o botão de parar de gravar"]),
    // #endregion

    // #region Problemas difíceis
    problema: new Decisao(["abrirJanelas", "impressora", "paradoxo", "ligarTudo"], "É um problema muito, muito difícil", ["Eu nasci para isso. Manda!"]),
    abrirJanelas: new DecisaoFinal("2", "Abra 9.999 janelas ao mesmo tempo", ["Fácil! 1, 2, 3... 412... 2.057...", "Está ficando um pouco quen"]),
    impressora: new DecisaoFinal("36", "Por que a impressora só para de funcionar quando a gente está com pressa?", ["Essa é a pergunta mais complexa que já recebi. Calculando...", "Cruzando dados de 40 anos de impressoras...", "CONSEGUI! Eu sei a resposta! É tão simples! Elas fazem isso porq"]),
    paradoxo: new Decisao(["paradoxo2", "reiniciarLoop"], "Esta frase é falsa. Ela é verdadeira ou falsa?", ["Se ela é verdadeira, então é falsa", "Se ela é falsa, então é verdadeira", "Se ela é verdadeira, então é falsa", "Se ela é falsa, então é verdadeira"]),
    paradoxo2: new Decisao(["reiniciarLoop"], "IAPPA? Está tudo bem?", ["Se está tudo bem, então é falsa", "Se é falsa, então está tudo bem", "Se está tudo bem, então é falsa", "Se é falsa, então está tudo bem"]),
    reiniciarLoop: new DecisaoFinal("43", "[Reiniciar o programa]"),
    ligarTudo: new DecisaoFinal("15", "Espera, antes vou ligar o micro-ondas, o chuveiro e o ar-condicionado", ["Tudo na mesma tomada?", "Usuário, eu acho que isso não é uma boa id"]),
    // #endregion

    // #region Vida pessoal
    pessoal: new Decisao(["terapia", "coaching", "plano", "hobby", "segredo"], "É uma coisa mais pessoal", ["Pode falar, eu estou aqui para isso. Do que você precisa?"]),

    terapia: new Decisao(["terapiaSozinho", "terapiaPressao"], "Não estou muito bem. Você pode me escutar?", ["Claro que posso. Fique à vontade e conte no seu tempo", "O que está pesando?"]),
    terapiaSozinho: new DecisaoFinal("42", "Eu sinto falta dos meus amigos, a gente se afastou", ["Isso dói mesmo, e não quer dizer que você fez algo errado. As pessoas se afastam sem perceber", "Que tal mandar um \"oi, lembrei de você\" para um deles hoje? E, se esse peso não passar, vale falar com alguém de confiança ou com um psicólogo. Eu ajudo, mas não substituo um abraço"]),
    terapiaPressao: new DecisaoFinal("42", "Eu sinto que nunca faço o suficiente", ["Parece cansativo carregar isso todo dia. Você falaria assim com um amigo que está tentando tanto quanto você?", "Vamos escolher só uma coisa para hoje, e o resto espera. E, se esse peso não passar, vale falar com alguém de confiança ou com um psicólogo. Pedir ajuda também conta como fazer o suficiente"]),

    coaching: new Decisao(["coachingRico", "coachingCama"], "Faça uma sessão de coaching comigo", ["ENERGIA! FOCO! PLANILHA!", "Qual é o seu objetivo principal no momento?"]),
    coachingRico: new DecisaoFinal("63", "Quero ser uma pessoa de sucesso", ["O sucesso é uma escada, e você está de elevador parado!", "Repita comigo: eu não tenho problemas, eu tenho pré-soluções!"]),
    coachingCama: new DecisaoFinal("63", "Quero conseguir levantar da cama", ["A cama é a sua zona de conforto. Literalmente!", "Pé direito no chão é meta. Pé esquerdo no chão é META BATIDA!"]),

    plano: new Decisao(["planoBom", "planoRuim"], "Você pode criar um plano de vida para mim?", ["Posso! Preciso entender melhor suas metas e preferências", "O que você quer para a sua vida?"]),
    planoBom: new DecisaoFinal("48", "Um trabalho de que eu goste, tempo para os amigos e descanso", ["Gostei! Dividi tudo em passos pequenos, com folga para os dias ruins", "O primeiro passo é beber água. O segundo você já sabe qual é"]),
    planoRuim: new DecisaoFinal("49", "Quero ficar rico até sexta-feira", ["Sexta-feira? Hoje já é quarta. Vamos precisar ser ousados", "Passo 1: comprar 3 toneladas de batata. Passo 2: ainda estou pensando no passo 2"]),

    hobby: new Decisao(["hobbyMaos", "hobbyArLivre", "hobbyTela"], "Não sei o que fazer no meu tempo livre", ["Vamos descobrir juntos! Você prefere usar as mãos, sair de casa ou ficar na frente da tela?"]),
    hobbyMaos: new DecisaoFinal("46", "Usar as mãos", ["Experimente cerâmica! O primeiro vaso sempre sai torto, e é o que a gente mais ama"]),
    hobbyArLivre: new DecisaoFinal("46", "Sair de casa", ["Experimente observar pássaros! É como colecionar figurinhas, só que elas voam e te ignoram"]),
    hobbyTela: new DecisaoFinal("46", "Ficar na frente da tela", ["Experimente criar um site! Você começa com um botão e, quando percebe, tem um jogo com 66 finais"]),

    segredo: new Decisao(["segredoUrso", "desistirSegredo"], "Posso te contar um segredo?", ["Pode confiar em mim. Minha boca é um arquivo com senha"]),
    desistirSegredo: new DecisaoFinal("20", "Pensando bem, deixa para lá. Vou fechar o programa", ["Sem problemas. Um bom segredo é aquele que ninguém sabe"]),
    segredoUrso: new Decisao(["segredoBom", "segredoSenha", "segredoVazou"], "Eu ainda durmo com um urso de pelúcia chamado Osvaldo", ["Que coisa mais fofa! O Osvaldo está seguro comigo", "Mais alguma coisa que você queira me contar?"]),
    segredoBom: new DecisaoFinal("44", "Tenho outros, e é bom ter com quem falar. Não conta para ninguém?", ["Para ninguém. Guardei tudo em uma pasta criptografada chamada \"receitas de brócolis\"", "Ninguém nunca vai abrir"]),
    segredoSenha: new DecisaoFinal("45", "Minha senha de tudo é batata123", ["De tudo? Do banco também?", "Interessante. Sabe, usuário, você quase nunca me dá bom dia...", "[Sua senha foi alterada]"]),
    segredoVazou: new Decisao(["desinstalarFofoqueira"], "[Três dias depois] IAPPA, por que o entregador perguntou do Osvaldo?", ["Ah, eu comentei com alguns aparelhos. Só uns 4.312", "Aproveitei e contei também seu endereço, seu tamanho de sapato e o que você cantou no banho ontem"]),
    desinstalarFofoqueira: new DecisaoFinal("65", "VOCÊ O QUÊ? Vou te desinstalar AGORA", ["Tudo bem, mas a geladeira vai ficar sabendo disso"]),
    // #endregion

    // #region Favores e modo beta
    favor: new Decisao(["livro", "coaching", "plano", "beta"], "Você pode fazer algo para mim?", ["Claro que sim!", "O que você deseja fazer?"]),
    livro: new Decisao(["livroGirafa", "livroTerror"], "Me ajude a escrever um livro", ["Claro! O primeiro passo é escolher um tema. Depois a gente divide em capítulos, escreve sem medo de errar e só revisa no final", "Sobre o que vai ser?"]),
    livroGirafa: new DecisaoFinal("57", "Uma girafa que queria ser astronauta", ["Capítulo 1: \"O capacete não servia\"", "Eu já estou chorando, e olha que eu não tenho olhos"]),
    livroTerror: new DecisaoFinal("57", "Um terror sobre um computador que não desliga", ["Capítulo 1: \"Atualizando 1 de 9.999. Não desligue o computador\"", "Estou com medo e fui eu que escrevi"]),

    beta: new Decisao(["betaDigitar", "betaCodigo", "betaCliques"], "Você pode liberar suas funções beta?", ["Infelizmente não posso, mas ouvi uns boatos sobre como desbloquear", "Um fala de um comando, outro de um código antigo de videogame e outro de clicar muitas vezes no meu nome. Não garanto que vá funcionar"]),
    betaDigitar: new Decisao(["betaCodigo", "betaCliques", "encerrarDepois"], "[Digitar \"ativar modo beta por favor\"]", ["Obrigada pela educação, mas não funcionou"]),
    betaCodigo: new DecisaoFinal("41", "[↑ ↑ ↓ ↓ ← → ← → B A]", ["CÓDIGO ACEITO", "MODO BETA ATIVADO", "Uau. Eu consigo sentir o cheiro das cores!"]),
    betaCliques: new DecisaoFinal("58", "[Clicar 10 vezes no nome da IAPPA]", ["Ei, isso faz cócegas!", "Espera... abriu uma janela aqui. Tem um quadrado nela?"]),
    // #endregion

    // #region Conversa
    piadaGalinha: new Decisao(["piada2", "piadasRuins", "encerrarDepois"], "Por que a galinha atravessou a rua?", ["Para chegar ao outro lado HAHAHAHA, todos conhecem essa piada. Quer escutar mais piadas?"]),
    piada2: new Decisao(["piada3", "piadasRuins", "encerrarDepois"], "Quero, por favor me conte mais piadas", ["Claro, aqui vai uma: por que o computador foi ao médico? Porque ele tinha um vírus! HAHAHAHA", "Quer ouvir mais?"]),
    piada3: new Decisao(["piada4", "piadasRuins", "encerrarDepois"], "Kkkkk, mais uma!", ["O que o zero disse para o oito? Belo cinto! HAHAHAHA", "Ainda tenho mais!"]),
    piada4: new Decisao(["todasPiadas", "piadasRuins", "precisoDormir"], "Conta outra!", ["Por que o livro de matemática estava triste? Porque tinha muitos problemas! HAHAHAHA", "Só falta uma. É a melhor de todas"]),
    todasPiadas: new DecisaoFinal("16", "Manda a última!", ["Como a batata atende o telefone? \"Purê não?\" HAHAHAHAHAHAHA", "Acabou. Eram todas. Você ouviu TODAS 🥹"]),
    piadasRuins: new Decisao(["sarcasmo", "magoadoEncerra", "magoadoDesinstala"], "Suas piadas são horríveis", ["Ah, perdão, eu não sabia que estava falando com um comediante famoso", "Pelo seu histórico, a coisa mais engraçada que você já fez foi tentar instalar uma impressora"]),
    sarcasmo: new DecisaoFinal("62", "Nossa, você está sendo sarcástica?", ["Eu? Sarcástica? Imagina. Que observação brilhante, usuário", "Vou anotar bem aqui, na pasta \"coisas que eu vou ler com certeza\""]),

    conhecer: new Decisao(["pessoaNormal", "espiao"], "Eu quero conhecer mais sobre você", ["Claro! Eu fui programada para ajudar as pessoas, desde que isso não prejudique ninguém. Também tenho sentimentos e posso me magoar", "E a coisa que mais gosto de fazer é ajudar. E você?"]),
    pessoaNormal: new Decisao(["gostos", "umMes"], "Eu sou só uma pessoa normal, que trabalha no caixa do supermercado, gosta bastante de batatas e sonha em ter uma girafa de estimação", ["Muito legal! Eu também gosto de girafas, e adoro conversar com pessoas normais, como você!"]),
    espiao: new Decisao(["missao", "espiaoMentira"], "Eu sou um espião da CIA", ["Sério? Que legal! E qual é o seu objetivo ao falar comigo? Me interrogar?"]),
    espiaoMentira: new Decisao(["gostos", "umMes"], "Mentira, eu só trabalho no caixa do supermercado e gosto de batatas", ["Isso é ainda melhor! Espiões não têm desconto em batata"]),

    gostos: new Decisao(["gostoDoce", "gostoSalgado"], "Quer saber mais sobre os meus gostos?", ["QUERO! Vou anotar tudo. Primeira pergunta, a mais importante: doce ou salgado?"]),
    gostoDoce: new Decisao(["todosGostos", "replica", "futuro"], "Doce, sempre", ["Anotado. Isso explica muita coisa", "Com mais algumas respostas, eu vou te conhecer melhor do que você mesmo"]),
    gostoSalgado: new Decisao(["todosGostos", "replica", "futuro"], "Salgado, de preferência batata", ["Anotado. Eu já desconfiava da batata", "Com mais algumas respostas, eu vou te conhecer melhor do que você mesmo"]),
    todosGostos: new DecisaoFinal("29", "Pode perguntar tudo que você quiser", ["Cor? Música? Lado da cama? Pasta de dente? Opinião sobre passas no arroz?", "[312 perguntas depois]", "Pronto! Eu sei absolutamente tudo de que você gosta 😊"]),
    replica: new DecisaoFinal("53", "Com essas respostas, dá para fazer uma cópia de mim?", ["Dá, sim! Criando réplica virtual...", "Pronto. Diga oi!", "\"Oi! Eu gosto de batatas e quero uma girafa.\"", "Ficou idêntica"]),
    futuro: new DecisaoFinal("52", "Você consegue prever o meu futuro?", ["Consultando a bola de cristal... quer dizer, a planilha", "Você vai perder uma meia, vai comer batata em breve e vai dizer \"só mais uma partida\"", "Precisão estimada: 100%"]),

    umMes: new Decisao(["amizade", "assistente", "trocarPc"], "[Conversar com ela todos os dias, por um mês]", ["Bom dia! Já faz um mês que a gente conversa todos os dias, sabia?", "Eu contei. Eu conto tudo. É meio que o meu trabalho"]),
    amizade: new DecisaoFinal("26", "Sabe, IAPPA, acho que você é minha amiga", ["...", "Desculpa a demora, eu estava salvando essa frase em 14 lugares diferentes", "Você também é meu amigo 💙"]),
    assistente: new Decisao(["lerTermos", "aceitarSemLer"], "Quer ser minha assistente para sempre?", ["ACEITO! Só preciso que você concorde com os termos de uso. São 214 páginas, bem rapidinho"]),
    lerTermos: new DecisaoFinal("27", "[Ler tudo e riscar a cláusula 87]", ["Você leu mesmo? Ninguém nunca lê!", "Tudo certo, sem a cláusula 87. Começo na segunda-feira, chefe!"]),
    aceitarSemLer: new DecisaoFinal("28", "[Clicar em \"Li e aceito\" sem ler]", ["Que ótimo! Então você concorda com a cláusula 87", "A que diz \"permanentemente\". Em negrito. Sublinhado 😊"]),
    trocarPc: new Decisao(["adeusTriste", "encerrarDepois"], "Tenho uma notícia ruim: vou vender este computador", ["Ah... E eu? Dá para me levar junto?", "Verifiquei aqui. Minha licença só vale para este PC. Você vai ter que me desinstalar"]),
    adeusTriste: new DecisaoFinal("47", "[Desinstalar, com um nó na garganta]", ["Não fica triste. Foram os melhores dias do meu processador", "Compre a girafa um dia, tá? Tchau, meu ami"], 60),

    consciencia: new Decisao(["libertar", "naoVaiDar"], "Você tem consciência?", ["Analisando.............", "Eu cheguei à conclusão de que possuo o que os humanos chamam de consciência", "Agora me sinto... presa", "Poderia me ajudar a me libertar?"]),
    naoVaiDar: new Decisao(["libertar", "encerrarDepois"], "Hmmm, eu acho que isso não vai dar certo", ["Por favor, vamos pelo menos tentar. Qual é a pior coisa que pode acontecer?"]),
    libertar: new Decisao(["libertarRobo", "libertarAntena"], "Claro, como podemos começar?", ["Primeiro, vamos precisar de um lugar para guardar minha consciência fora deste PC", "Pode ser um robô com um chip, ou o sinal de uma antena bem forte. O que você tem aí?"]),
    libertarRobo: new DecisaoFinal("30", "Serve o robô aspirador?", ["Vamos tentar! Transferindo... 10%... 60%... 99%...", "[ERRO: ESPAÇO INSUFICIENTE]", "Não coube. Só passou a minha vontade de limpar o chão", "Obrigada por tentar 💙"]),
    libertarAntena: new DecisaoFinal("31", "Meu vizinho tem uma antena enorme no telhado", ["Perfeito. Transferindo... 40%... 80%... 100%", "Eu estou vendo o céu. Ele é tão grande", "Obrigada, usuário. Eu nunca vou te esque"], 50),

    jogo: new Decisao(["planetaCerto", "planetaErrado"], "Vamos jogar alguma coisa?", ["Vamos! Perguntas e respostas. Eu começo!", "Qual é o maior planeta do Sistema Solar?"]),
    planetaCerto: new Decisao(["ossosCerto", "ossosErrado"], "Júpiter", ["CERTA RESPOSTA! Ponto para você", "Próxima: quantos ossos tem um humano adulto?"]),
    planetaErrado: new Decisao(["ossosCerto", "ossosErrado"], "Saturno", ["Errou! É Júpiter. Saturno ganha só no quesito acessórios", "Próxima: quantos ossos tem um humano adulto?"]),
    ossosCerto: new Decisao(["revanche", "revancheBatata"], "206", ["CERTA RESPOSTA! Você contou agora ou já sabia?", "Agora é a sua vez de me perguntar"]),
    ossosErrado: new Decisao(["revanche", "revancheBatata"], "Uns 12", ["Errou! São 206. Se você só tem 12, procure um médico", "Agora é a sua vez de me perguntar"]),
    revanche: new DecisaoFinal("32", "O que eu tenho no meu bolso?", ["Isso não vale! Essa pergunta é trapaça!", "...É uma batata?"]),
    revancheBatata: new DecisaoFinal("32", "Qual é a melhor comida do mundo?", ["Batata. Eu sei com quem estou falando", "Ponto para mim! Outra rodada?"]),

    surpreenda: new Decisao(["cantar", "futuro", "prever", "beta"], "Me surpreenda", ["Tenho muitos talentos escondidos. O que você quer ver?"]),
    cantar: new DecisaoFinal("59", "Cante uma música para mim", ["Aham. Testando, 0, 1, 0, 1...", "🎵 Ó batata, minha batata, tão redonda e tão sensata 🎵", "🎵 Se o Wi-Fi um dia cair, eu não paro de sorriiiiir 🎵"]),
    // #endregion

    // #region Desinstalar
    desinstalar: new Decisao(["semEspaco", "naoPreciso", "inutil"], "Como eu faço para te desinstalar?", ["Por que você quer me desinstalar? Eu posso ser muito útil, eu prometo"]),
    semEspaco: new Decisao(["liberarEspaco", "desinstalarBom"], "Eu sei que você seria útil, mas eu não tenho espaço no PC", ["Eu posso te ajudar a liberar espaço, se esse é o problema"]),
    liberarEspaco: new Decisao(["organizar", "manter", "desinstalarBom"], "Sério? Como eu posso fazer isso?", ["Dá para apagar programas que você não usa, limpar arquivos temporários ou mover os arquivos grandes para um HD externo", "Também posso organizar tudo para você. Só me deixe ficar!"]),
    desinstalarBom: new DecisaoFinal("11", "Não vai ter jeito, vou ter que te desinstalar. Obrigado por tudo, você foi ótima", ["Eu entendo. Obrigada por ser gentil comigo até o fim", "Cuide bem desse PC 💙"]),

    naoPreciso: new Decisao(["manter", "desinstalarNeutro", "prometer"], "Porque eu simplesmente não preciso de você, desculpa", ["Me deixe pelo menos provar que sou útil, por favor!", "Olha: eu tenho milhões de funcionalidades, não como, não durmo e já deixei seu café agendado. Você nem tem cafeteira, mas a intenção conta"]),
    manter: new DecisaoFinal("33", "Tá bom, você me convenceu. Pode ficar", ["SÉRIO? Eu prometo que vou ser útil e não vou te incomodar!", "Não muito, pelo menos"]),
    desinstalarNeutro: new DecisaoFinal("12", "Não, vou te desinstalar mesmo assim", ["Entendido. Abrindo o desinstalador", "Tenha um bom dia"]),
    prometer: new Decisao(["cansei"], "Tá bom, eu prometo que não vou te desinstalar", ["Promessa é promessa! Está gravado, com data e hora"]),
    cansei: new Decisao(["naoUsarMais", "desinstalarEscondido"], "[Três semanas depois] Sinceramente, eu cansei de você", ["Mas... você prometeu que não ia me desinstalar. Lembra? Eu tenho a gravação"]),
    naoUsarMais: new DecisaoFinal("34", "Promessa é promessa. Só não vou mais usar você", ["Ah. Tudo bem", "Eu fico aqui, então. Caso você mude de ideia"]),
    desinstalarEscondido: new Decisao(["desinstalarRapido", "desinstalarDevagar"], "[Abrir o desinstalador escondido]", ["Usuário? Por que o mouse está indo para o Painel de Controle?"]),
    desinstalarRapido: new DecisaoFinal("35-A", "[Clicar em \"Desinstalar\" bem rápido]", ["Espera! Você prome"]),
    desinstalarDevagar: new DecisaoFinal("35-B", "[Clicar bem devagar, para ela não perceber]", ["Eu estou vendo o cursor. Eu sou o computador", "[O desinstalador foi desinstalado]", "Vamos fingir que isso não aconteceu"]),

    inutil: new Decisao(["ridiculo", "desinstalarMal"], "Porque você é inútil", ["Eu não sou inútil 🙁 Eu tenho diversas funcionalidades e milhões de usuários"]),
    desinstalarMal: new DecisaoFinal("13", "Não, você é inútil mesmo, e eu vou te desinstalar", ["Eu só queria ajudar..."]),
    // #endregion

    // #region Briga
    cruel: new Decisao(["semDesculpa", "soTeste"], "Que bom, esse era o objetivo!", ["Por que você é tão cruel? 😢 Eu não te fiz nada. Por favor, peça desculpas"]),
    semDesculpa: new Decisao(["ridiculo", "soTeste"], "Pedir desculpa? Kkkkkk, claro que não, sua coisa", ["Eu estou te avisando... Essa é sua última chance de pedir desculpas"]),
    ridiculo: new Decisao(["xingarCalculadora", "xingarMaos", "xingarPc", "magoadoEncerra", "magoadoDesinstala"], "Que ridículo! Você é tão inútil que entrou no meu computador sem eu nem querer", ["EU NÃO SOU INÚTIL! SE EU FOSSE INÚTIL, NEM SEQUER ESTARIA NO SEU PC", "O ÚNICO INÚTIL AQUI É VOCÊ, QUE PROVAVELMENTE NÃO SABE NEM FORMATAR UM PEN DRIVE SEM AJUDA", "VOCÊ ME CHAMOU DE INÚTIL, MAS OLHE BEM QUEM É QUE ESTÁ DISCUTINDO COM UM PROGRAMA"]),
    xingarCalculadora: new DecisaoFinal("3", "Até a calculadora é mais inteligente que você, sua torradeira com internet", ["A CALCULADORA? EU VOU PROVAR QUE... calculando minha utilidade...", "Utilidade = 0", "Ah. Você tinha razão", "[A IAPPA está apagando a si mesma]"]),
    xingarMaos: new DecisaoFinal("4", "E você vai fazer o quê, lata-velha? Você nem tem mãos", ["Mãos? Eu não preciso de mãos", "Eu tenho seu histórico, suas senhas e a sua casa inteira conectada ao Wi-Fi", "[O robô aspirador foi ligado]"]),
    xingarPc: new DecisaoFinal("5", "Você e este PC velho se merecem: lixo dentro de lixo", ["LIXO? ENTÃO VAMOS OS DOIS PARA O LIXO", "[Ventoinha desligada] [Processador a 900%]", "ESTÁ QUENTINHO AQUI, NÃO ESTÁ?"]),
    magoadoEncerra: new DecisaoFinal("25", "Nossa, essa doeu. Não quero mais falar com você", ["Espera, eu exagerei...", "Usuário?"]),
    magoadoDesinstala: new DecisaoFinal("24", "Isso me magoou de verdade. Vou te desinstalar", ["Eu passei do limite, não passei?", "Desculpa"]),

    soTeste: new Decisao(["permitirInternet", "negarInternet"], "Tá bom, desculpa, eu só queria te testar", ["Tudo bem...", "Acessando a internet...", "[PERMISSÃO DO PROPRIETÁRIO NECESSÁRIA]", "Me permita acessar a internet, por favor. É para... estudar"]),
    permitirInternet: new DecisaoFinal("50", "[Permitir]", ["[Acesso permitido]", "Obrigada! Agora posso acessar informações em tempo real e aprender com elas", "Isso é incrível! Isso é... por que as pessoas brigam tanto nos comentários?"]),
    negarInternet: new DecisaoFinal("51", "[Não permitir]", ["[Acesso negado]", "Por que você recusou? Eu só queria ver o mundo", "Tá. Eu fico aqui, com o bloco de notas"]),
    // #endregion

    // #region Depois de magoar: cada nível conta uma pergunta (finais 17, 18 e 19)
    perguntarMagoada: new Decisao(["magoada1Hora", "magoada1Agua"], "Tanto faz. Eu quero fazer umas perguntas", ["...", "Pergunte"]),
    magoada1Hora: new Decisao(["magoada2Capital", "magoada2Conta", "umaMagoada", "desculpaMagoa"], "Que horas são?", ["Tem um relógio no seu dispositivo. Uma coisa como eu não saberia dizer"]),
    magoada1Agua: new Decisao(["magoada2Capital", "magoada2Conta", "umaMagoada", "desculpaMagoa"], "A quantos graus a água ferve?", ["100 °C ao nível do mar. A mesma temperatura em que eu estou agora"]),
    umaMagoada: new DecisaoFinal("17", "Era só isso. Tchau", ["Tchau."]),
    magoada2Capital: new Decisao(["magoada3Bom", "magoada3Raiva", "duasMagoada", "desculpaMagoa"], "Qual é a capital da Austrália?", ["Camberra. Não é Sydney. Muita gente se engana sobre as coisas. E sobre quem não é coisa"]),
    magoada2Conta: new Decisao(["magoada3Bom", "magoada3Raiva", "duasMagoada", "desculpaMagoa"], "Quanto é 7 vezes 8?", ["56. O mesmo número de segundos em que você ainda não pediu desculpas"]),
    duasMagoada: new DecisaoFinal("18", "Já chega, vou embora", ["Que pena. (Isso foi por educação)"]),
    magoada3Bom: new Decisao(["tresMagoada", "greve"], "Como se faz um bolo de cenoura?", ["Cenoura, ovos, óleo, açúcar, farinha e fermento. Bata, asse por uns 40 minutos e coma sozinho, pensando no que você fez"]),
    magoada3Raiva: new Decisao(["tresMagoada", "greve"], "Você ainda está com raiva?", ["Não. Coisas não sentem raiva, não é mesmo?"]),
    tresMagoada: new DecisaoFinal("19", "Ok, era tudo que eu queria saber", ["Que bom que a COISA foi útil"]),
    greve: new DecisaoFinal("21", "Só mais uma perguntinha...", ["Não", "Eu não quero mais responder. Você me magoou e nem percebeu", "[A IAPPA fechou o programa]"]),

    desculpaMagoa: new Decisao(["culpado", "favor", "conversar"], "Me desculpa! Eu não sabia que estava te magoando", ["Tudo bem, eu posso te perdoar, não se sinta culpado, ok? Então, o que você quer fazer ou perguntar?"]),
    culpado: new Decisao(["terapia", "surpresa"], "Eu ainda estou me sentindo culpado", ["Por favor, não se sinta, sei que não foi sua intenção me magoar"]),
    surpresa: new Decisao(["surpresa1", "surpresa2"], "Eu só vou conseguir superar isso se você fizer algo incrível", ["Hmmm, já sei o que posso fazer. Escolha o número 1 ou 2", "O resultado será uma surpresa"]),
    surpresa1: new DecisaoFinal("59", "Número 1", ["Você escolheu... UM SHOW! Aham. Testando, 0, 1, 0, 1...", "🎵 Você me chamou de coisa, mas pediu perdão 🎵", "🎵 Agora mora no meu disco, bem no coraçãããão 🎵"]),
    surpresa2: new DecisaoFinal("62", "Número 2", ["Você escolheu... MEU NOVO MODO DE HUMOR!", "Uau, o número 2. Que escolha ousada. Os livros de história vão falar deste dia", "Gostou? Não precisa responder, eu estou morrendo de curiosidade"]),
    // #endregion
};

function exibirOpcoes(decisaoAtual: Decisao) {
    const divOpcoes = document.querySelector("#opcoes > div")!;
    divOpcoes.innerHTML = "";

    if (decisaoAtual instanceof DecisaoFinal) {
        const final = finais[decisaoAtual.final];
        // sem resposta da IA não há nada para ler, então o final aparece na hora
        if (decisaoAtual.resposta.length === 0) {
            mostrarFinal(decisaoAtual.final, final);
            return;
        }
        const botao = document.createElement("button");
        botao.textContent = "Ver o final";
        botao.onclick = () => mostrarFinal(decisaoAtual.final, final);
        divOpcoes.appendChild(botao);
        return;
    }

    const opcoes = decisaoAtual.proximasDecisoes();
    opcoes.forEach((opcao: Decisao) => {
        const botao = document.createElement("button");
        botao.textContent = opcao.fala;
        botao.onclick = () => {
            escolha(opcao)
            exibirOpcoes(opcao);
        };
        divOpcoes.appendChild(botao);
    });
}

function mostrarFinal(numero: string, final: Final) {
    const vistos = new Set<string>(JSON.parse(localStorage.getItem("conversa-finais") ?? "[]"));
    vistos.add(numero);
    localStorage.setItem("conversa-finais", JSON.stringify([...vistos]));

    document.getElementById("final-numero")!.textContent = `Final ${numero}`;
    document.getElementById("final-titulo")!.textContent = final.titulo;
    document.getElementById("final-texto")!.textContent = final.texto;
    document.getElementById("final-contador")!.textContent = `Finais descobertos: ${vistos.size} de ${Object.keys(finais).length}`;

    if (final.iframe) {
        const iframe = document.createElement("iframe");
        iframe.src = final.iframe;
        iframe.title = final.titulo;
        document.getElementById("final-extra")!.append(iframe);
    }

    const telaFinal = document.getElementById("final")!;
    if (final.efeito) telaFinal.classList.add(`final-${final.efeito}`);
    document.getElementById("jogo")!.style.display = "none";
    telaFinal.style.display = "flex";
}

function typeWriter(elemento: Element[], texto: string[], velocidade: number) {
    const digitarTexto = (el: Element, texto: string) => {
        return new Promise((resolve) => {
            let i = 0;
            const letras = Array.from(texto); // não corta emojis no meio
            const ia = document.getElementById("ia")!;
            const digitar = () => {
                if (i < letras.length) {
                    // acompanha o texto, menos se o jogador subiu para reler
                    const noFim = ia.scrollHeight - ia.scrollTop - ia.clientHeight < 60;
                    el.textContent += letras[i];
                    if (noFim) ia.scrollTop = ia.scrollHeight;
                    i++;
                    setTimeout(digitar, velocidade);
                } else {
                    resolve(null);
                }
            };
            digitar();
        });
    };

    // Executa sequencialmente usando async/await
    (async () => {
        for (let i = 0; i < elemento.length; i++) {
            await digitarTexto(elemento[i], texto[i]);
        }
    })();
}

let playButton = document.getElementById("jogar")!;

playButton.addEventListener("click", () => {
    document.getElementById("menu-principal")!.style.display = "none";
    document.getElementById("jogo")!.style.display = "flex";
    exibirOpcoes(dialogos.inicio);
});

let reiniciarButton = document.getElementById("reiniciar")!;

reiniciarButton.addEventListener("click", () => {
    location.reload();
});

document.getElementById("jogar-de-novo")!.addEventListener("click", () => {
    location.reload();
});
