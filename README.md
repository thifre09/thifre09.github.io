# Meu site incrível

Site pessoal e laboratório de projetos do Thifre. O projeto reúne páginas interativas, jogos, ferramentas para desenvolvimento web, conteúdos educativos e experiências feitas com HTML, CSS, JavaScript e TypeScript.

Acesse a versão publicada em [thifre09.github.io](https://thifre09.github.io/).

## URLs curtas

No GitHub Pages, os atalhos são definidos explicitamente em [404.html](404.html); eles não são criados automaticamente para cada pasta. Por exemplo, use `/batatas`, `/ThifreBD` ou `/thifreVTT`. Os nomes dos atalhos não diferenciam maiúsculas de minúsculas.

Essas URLs redirecionam para o arquivo HTML original, então a barra de endereço passa a exibir o caminho completo. Parâmetros e fragmentos da URL são mantidos no redirecionamento, inclusive o código de convite `?sala=` do ThifreVTT. Os atalhos funcionam no site publicado; o Vite e o Live Server não os reconhecem localmente por padrão.

## Conteúdo

A página inicial funciona como um menu para as principais experiências do site:

- **Batatas**: quiz de curiosidades aleatórias.
- **Codificador**: codificador e decodificador baseado na Cifra de César.
- **Cores**: consulta de cores com representações HEX, HSL, HWB e RGB.
- **Criações de IA**: hub para projetos experimentais, incluindo Algoritmos e Estruturas de Dados, Simulador de Mundos, Super Chess e ThifreVTT.
- **Curiosidades**: coleção de curiosidades sobre assuntos variados.
- **Editor HTML**: criação de páginas HTML simples com visualização em tempo real.
- **Mayor Simulator**: jogo de administração de uma cidade.
- **Não vá à falência**: jogo de simulação de negócios inspirado no livro *A Falência*.
- **Números**: experiências e ferramentas relacionadas a números.
- **O poder do CSS**: demonstrações e experimentos com CSS.
- **Python**: conteúdo introdutório sobre a linguagem Python.
- **Quadrado Clicker**: jogo incremental baseado em cliques e melhorias.
- **Review de jogos**: opiniões e avaliações de jogos.
- **ThifreBD**: interface experimental para criação e manipulação de bancos de dados.
- **ThifreRPG**: sistema de criação de personagens e regras de RPG.
- **ThifreVTT**: mesa virtual de RPG com mapa, fichas, dados e combate.

O menu lateral também oferece recursos compartilhados, como bloco de notas, calculadora, notas de atualização, configurações e autenticação.

## Tecnologias

- HTML5 e CSS3
- JavaScript e TypeScript
- [Vite](https://vite.dev/)
- [Chart.js](https://www.chartjs.org/)
- [dagre](https://github.com/dagrejs/dagre)
- [Monaco Editor](https://microsoft.github.io/monaco-editor/)
- [Supabase](https://supabase.com/), usado em recursos de autenticação e persistência

## Como executar localmente

### Pré-requisitos

- Node.js
- npm

### Instalação

```bash
npm install
```

### Servidor de desenvolvimento

```bash
npm run dev
```

Depois, abra o endereço exibido pelo Vite, normalmente `http://localhost:5173`.

## Scripts disponíveis

| Comando | Descrição |
| --- | --- |
| `npm run dev` | Inicia o servidor de desenvolvimento do Vite. |
| `npm run build` | Atualiza o manifesto de sequências de imagens e verifica os tipos TypeScript. |
| `npm run watch` | Executa o TypeScript em modo de observação. |
| `npm test` | Executa os testes automatizados. |

## Estrutura do projeto

```text
.
├── 404.html                # Redireciona URLs curtas no GitHub Pages
├── index.html              # Página inicial
├── src/
│   ├── global/             # Menu, estilos e scripts compartilhados
│   │   └── scripts/        # Scripts globais em JavaScript e TypeScript
│   ├── images/             # Imagens e recursos visuais
│   ├── jsons/              # Dados, schemas e exemplos
│   ├── others/             # Ferramentas, materiais de apoio e áudio
│   ├── pages/              # Cada página com HTML, CSS e seus scripts
│   └── supabase/           # Módulos de autenticação, cliente e banco
├── testes/                 # Testes automatizados
├── package.json
└── tsconfig.json
```

## Desenvolvimento

Cada página fica em sua própria pasta dentro de `src/pages/`, com HTML, CSS e scripts juntos. As páginas compartilham o menu e os estilos globais. Ao criar uma nova página, siga essa estrutura e adicione o link correspondente ao menu principal quando necessário.

Para animar o fundo de um link no menu principal, crie uma pasta com o mesmo `id` do link em `src/images/links/` e coloque nela imagens com números no final do nome, como `quadro1.jpg`, `quadro2.png`. O manifesto é gerado automaticamente ao iniciar `npm run dev`, `npm run watch` ou `npm run build`.

O TypeScript de cada página fica na pasta dela, e o JavaScript gerado é salvo ao lado do `.ts`. Os scripts globais ficam em `src/global/scripts/`, e os módulos do Supabase em `src/supabase/`. Execute `npm run watch` durante o desenvolvimento para compilar as alterações; antes de publicar, execute:

```bash
npm run build
```

## Licença e créditos

Este repositório é um projeto pessoal. Consulte [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) para informações sobre componentes e recursos de terceiros utilizados no projeto.

## Como contribuir

Você não não contribui :)