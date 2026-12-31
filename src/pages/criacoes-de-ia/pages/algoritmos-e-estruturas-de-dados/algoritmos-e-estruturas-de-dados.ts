import { setupTabNavigation } from "../../../../global/scripts/global.js";

/*
 * Estruturas de Dados e Algoritmos: todo o código TypeScript da página em um único arquivo.
 *
 *   1. Exemplos de código    (codeExamples: TypeScript, Python, C++ e C# de cada conteúdo)
 *   2. Visualizações         (demonstrações interativas de cada conteúdo)
 *   3. Página                (conteúdos, categorias, busca e renderização)
 */

/* ================================================================== */
/* 1. EXEMPLOS DE CÓDIGO                                               */
/* ================================================================== */

type CodeLanguage = "typescript" | "python" | "cpp" | "csharp";

/** Nome exibido de cada linguagem, na ordem em que as abas aparecem. */
const codeLanguages: Record<CodeLanguage, string> = {
    typescript: "TypeScript",
    python: "Python",
    cpp: "C++",
    csharp: "C#",
};

/** Exemplos de código por conteúdo (a chave é o id do conteúdo). */
const codeExamples: Record<string, Partial<Record<CodeLanguage, string>>> = {
    "arrays": {
        typescript: `const numeros: number[] = [10, 20, 30, 40];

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
        python: `numeros = [10, 20, 30, 40]

# Acessando um elemento
print(numeros[0])  # 10

# Adicionando e removendo no final
numeros.append(50)
numeros.pop()

# Percorrendo
for n in numeros:
    print(n)

# Transformando e filtrando
dobrados = [n * 2 for n in numeros]              # [20, 40, 60, 80]
maiores_que_20 = [n for n in numeros if n > 20]  # [30, 40]`,
        cpp: `#include <algorithm>
#include <iostream>
#include <iterator>
#include <vector>
using namespace std;

int main() {
    vector<int> numeros = {10, 20, 30, 40};

    // Acessando um elemento
    cout << numeros[0] << endl; // 10

    // Adicionando e removendo no final
    numeros.push_back(50);
    numeros.pop_back();

    // Percorrendo
    for (int n : numeros) {
        cout << n << endl;
    }

    // Transformando e filtrando
    vector<int> dobrados;
    for (int n : numeros) dobrados.push_back(n * 2); // {20, 40, 60, 80}

    vector<int> maioresQue20;
    copy_if(numeros.begin(), numeros.end(), back_inserter(maioresQue20),
            [](int n) { return n > 20; });           // {30, 40}
}`,
        csharp: `using System;
using System.Collections.Generic;
using System.Linq;

var numeros = new List<int> { 10, 20, 30, 40 };

// Acessando um elemento
Console.WriteLine(numeros[0]); // 10

// Adicionando e removendo no final
numeros.Add(50);
numeros.RemoveAt(numeros.Count - 1);

// Percorrendo
foreach (var n in numeros)
{
    Console.WriteLine(n);
}

// Transformando e filtrando
var dobrados = numeros.Select(n => n * 2).ToList();     // [20, 40, 60, 80]
var maioresQue20 = numeros.Where(n => n > 20).ToList(); // [30, 40]`,
    },
    "strings": {
        typescript: `const texto = "estrutura";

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
        python: `texto = "estrutura"

print(texto[0])        # "e"
print(len(texto))      # 9
print(texto[0:4])      # "estr"
print("rut" in texto)  # True

# Strings são imutáveis: cria uma nova string
maiusculo = texto.upper()  # "ESTRUTURA"

# Invertendo uma string
invertida = texto[::-1]
print(invertida)  # "aruturtse"


# Verificando se é palíndromo
def eh_palindromo(s):
    return s == s[::-1]


print(eh_palindromo("arara"))  # True`,
        cpp: `#include <algorithm>
#include <cctype>
#include <iostream>
#include <string>
using namespace std;

bool ehPalindromo(const string& s) {
    return s == string(s.rbegin(), s.rend());
}

int main() {
    string texto = "estrutura";

    cout << texto[0] << endl;                            // e
    cout << texto.size() << endl;                        // 9
    cout << texto.substr(0, 4) << endl;                  // estr
    cout << (texto.find("rut") != string::npos) << endl; // 1 (true)

    // Em C++ a string é mutável: transform altera o próprio objeto
    string maiusculo = texto;
    transform(maiusculo.begin(), maiusculo.end(), maiusculo.begin(), ::toupper); // "ESTRUTURA"

    // Invertendo uma string
    string invertida(texto.rbegin(), texto.rend());
    cout << invertida << endl;                           // aruturtse

    cout << ehPalindromo("arara") << endl;               // 1 (true)
}`,
        csharp: `using System;
using System.Linq;

var texto = "estrutura";

Console.WriteLine(texto[0]);              // e
Console.WriteLine(texto.Length);          // 9
Console.WriteLine(texto.Substring(0, 4)); // estr
Console.WriteLine(texto.Contains("rut")); // True

// Strings são imutáveis: cria uma nova string
var maiusculo = texto.ToUpper(); // "ESTRUTURA"

// Invertendo uma string
var invertida = new string(texto.Reverse().ToArray());
Console.WriteLine(invertida);    // aruturtse

// Verificando se é palíndromo
bool EhPalindromo(string s) => s == new string(s.Reverse().ToArray());

Console.WriteLine(EhPalindromo("arara")); // True`,
    },
    "matrizes": {
        typescript: `const matriz: number[][] = [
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
        python: `matriz = [
    [1, 2, 3],
    [4, 5, 6],
    [7, 8, 9],
]

# matriz[linha][coluna]
print(matriz[1][2])  # 6

# Percorrendo todas as células
for i in range(len(matriz)):
    for j in range(len(matriz[i])):
        print(matriz[i][j])

# Transposta: troca linhas por colunas
transposta = [list(coluna) for coluna in zip(*matriz)]
print(transposta)  # [[1, 4, 7], [2, 5, 8], [3, 6, 9]]`,
        cpp: `#include <iostream>
#include <vector>
using namespace std;

int main() {
    vector<vector<int>> matriz = {
        {1, 2, 3},
        {4, 5, 6},
        {7, 8, 9},
    };

    // matriz[linha][coluna]
    cout << matriz[1][2] << endl; // 6

    // Percorrendo todas as células
    for (size_t i = 0; i < matriz.size(); i++) {
        for (size_t j = 0; j < matriz[i].size(); j++) {
            cout << matriz[i][j] << endl;
        }
    }

    // Transposta: troca linhas por colunas
    vector<vector<int>> transposta(matriz[0].size(), vector<int>(matriz.size()));
    for (size_t i = 0; i < matriz.size(); i++) {
        for (size_t j = 0; j < matriz[i].size(); j++) {
            transposta[j][i] = matriz[i][j];
        }
    }
    // {{1, 4, 7}, {2, 5, 8}, {3, 6, 9}}
}`,
        csharp: `using System;

int[,] matriz =
{
    { 1, 2, 3 },
    { 4, 5, 6 },
    { 7, 8, 9 },
};

// matriz[linha, coluna]
Console.WriteLine(matriz[1, 2]); // 6

// Percorrendo todas as células
for (int i = 0; i < matriz.GetLength(0); i++)
{
    for (int j = 0; j < matriz.GetLength(1); j++)
    {
        Console.WriteLine(matriz[i, j]);
    }
}

// Transposta: troca linhas por colunas
var transposta = new int[matriz.GetLength(1), matriz.GetLength(0)];
for (int i = 0; i < matriz.GetLength(0); i++)
{
    for (int j = 0; j < matriz.GetLength(1); j++)
    {
        transposta[j, i] = matriz[i, j];
    }
}
// { {1, 4, 7}, {2, 5, 8}, {3, 6, 9} }`,
    },
    "dicionarios": {
        typescript: `const idades = new Map<string, number>();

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
        python: `idades = {}

idades["Ana"] = 25
idades["Bruno"] = 30
idades["Carla"] = 22

print(idades.get("Bruno"))  # 30
print("Diego" in idades)    # False

del idades["Carla"]

for nome, idade in idades.items():
    print(nome, idade)

# Contando a frequência de cada letra
frequencia = {}
for letra in "banana":
    frequencia[letra] = frequencia.get(letra, 0) + 1
print(frequencia)  # {'b': 1, 'a': 3, 'n': 2}`,
        cpp: `#include <iostream>
#include <string>
#include <unordered_map>
using namespace std;

int main() {
    unordered_map<string, int> idades;

    idades["Ana"] = 25;
    idades["Bruno"] = 30;
    idades["Carla"] = 22;

    cout << idades.at("Bruno") << endl;          // 30
    cout << (idades.count("Diego") > 0) << endl; // 0 (false)

    idades.erase("Carla");

    for (const auto& [nome, idade] : idades) {   // C++17
        cout << nome << " " << idade << endl;
    }

    // Contando a frequência de cada letra
    unordered_map<char, int> frequencia;
    for (char letra : string("banana")) {
        frequencia[letra]++;
    }
    // b: 1, a: 3, n: 2 (a ordem de iteração não é garantida)
}`,
        csharp: `using System;
using System.Collections.Generic;

var idades = new Dictionary<string, int>();

idades["Ana"] = 25;
idades["Bruno"] = 30;
idades["Carla"] = 22;

Console.WriteLine(idades["Bruno"]);             // 30
Console.WriteLine(idades.ContainsKey("Diego")); // False

idades.Remove("Carla");

foreach (var (nome, idade) in idades)
{
    Console.WriteLine($"{nome} {idade}");
}

// Contando a frequência de cada letra
var frequencia = new Dictionary<char, int>();
foreach (var letra in "banana")
{
    frequencia[letra] = frequencia.GetValueOrDefault(letra) + 1;
}
// b: 1, a: 3, n: 2`,
    },
    "sets": {
        typescript: `const conjunto = new Set<number>([1, 2, 3, 3, 2]);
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
        python: `conjunto = {1, 2, 3, 3, 2}
print(conjunto)  # {1, 2, 3}

conjunto.add(4)
print(2 in conjunto)  # True
conjunto.discard(1)

# Removendo duplicatas de uma lista (mantendo a ordem)
unicos = list(dict.fromkeys([5, 1, 5, 2, 1]))  # [5, 1, 2]

# Operações entre conjuntos
a = {1, 2, 3}
b = {2, 3, 4}
uniao = a | b       # {1, 2, 3, 4}
intersecao = a & b  # {2, 3}`,
        cpp: `#include <algorithm>
#include <iostream>
#include <iterator>
#include <set>
#include <unordered_set>
using namespace std;

int main() {
    unordered_set<int> conjunto = {1, 2, 3, 3, 2};
    cout << conjunto.size() << endl; // 3

    conjunto.insert(4);
    cout << (conjunto.count(2) > 0) << endl; // 1 (true)
    conjunto.erase(1);

    // Operações entre conjuntos (set mantém os elementos ordenados)
    set<int> a = {1, 2, 3};
    set<int> b = {2, 3, 4};

    set<int> uniao;
    set_union(a.begin(), a.end(), b.begin(), b.end(),
              inserter(uniao, uniao.begin()));           // {1, 2, 3, 4}

    set<int> intersecao;
    set_intersection(a.begin(), a.end(), b.begin(), b.end(),
                     inserter(intersecao, intersecao.begin())); // {2, 3}
}`,
        csharp: `using System;
using System.Collections.Generic;
using System.Linq;

var conjunto = new HashSet<int> { 1, 2, 3, 3, 2 };
Console.WriteLine(conjunto.Count); // 3

conjunto.Add(4);
Console.WriteLine(conjunto.Contains(2)); // True
conjunto.Remove(1);

// Removendo duplicatas de uma lista
var unicos = new[] { 5, 1, 5, 2, 1 }.Distinct().ToList(); // [5, 1, 2]

// Operações entre conjuntos
var a = new HashSet<int> { 1, 2, 3 };
var b = new HashSet<int> { 2, 3, 4 };

var uniao = new HashSet<int>(a);
uniao.UnionWith(b);          // {1, 2, 3, 4}

var intersecao = new HashSet<int>(a);
intersecao.IntersectWith(b); // {2, 3}`,
    },
    "pilhas": {
        typescript: `class Pilha<T> {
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
        python: `class Pilha:
    def __init__(self):
        self._itens = []

    def push(self, item):
        self._itens.append(item)

    def pop(self):
        return self._itens.pop() if self._itens else None

    def peek(self):
        return self._itens[-1] if self._itens else None

    def esta_vazia(self):
        return len(self._itens) == 0


pilha = Pilha()
pilha.push(10)
pilha.push(20)
pilha.push(30)
print(pilha.pop())   # 30 (LIFO)
print(pilha.peek())  # 20`,
        cpp: `#include <iostream>
#include <optional>
#include <vector>
using namespace std;

template <typename T>
class Pilha {
    vector<T> itens;

public:
    void push(const T& item) { itens.push_back(item); }

    optional<T> pop() {
        if (itens.empty()) return nullopt;
        T topo = itens.back();
        itens.pop_back();
        return topo;
    }

    optional<T> peek() const {
        if (itens.empty()) return nullopt;
        return itens.back();
    }

    bool estaVazia() const { return itens.empty(); }
};

int main() {
    Pilha<int> pilha;
    pilha.push(10);
    pilha.push(20);
    pilha.push(30);
    cout << *pilha.pop() << endl;  // 30 (LIFO)
    cout << *pilha.peek() << endl; // 20
}
// Na prática, use std::stack<T> da biblioteca padrão.`,
        csharp: `using System;
using System.Collections.Generic;

var pilha = new Pilha<int>();
pilha.Push(10);
pilha.Push(20);
pilha.Push(30);
Console.WriteLine(pilha.Pop());  // 30 (LIFO)
Console.WriteLine(pilha.Peek()); // 20

// Na prática, use Stack<T> da biblioteca padrão.
class Pilha<T>
{
    private readonly List<T> _itens = new();

    public void Push(T item) => _itens.Add(item);

    public T? Pop()
    {
        if (_itens.Count == 0) return default;
        var topo = _itens[^1];
        _itens.RemoveAt(_itens.Count - 1);
        return topo;
    }

    public T? Peek() => _itens.Count == 0 ? default : _itens[^1];

    public bool EstaVazia() => _itens.Count == 0;
}`,
    },
    "filas": {
        typescript: `// Usar array.shift() custa O(n). Com dois índices, dequeue fica O(1).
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
        python: `from collections import deque


class Fila:
    def __init__(self):
        self._itens = deque()

    def enqueue(self, item):
        self._itens.append(item)

    def dequeue(self):
        # deque.popleft() é O(1); list.pop(0) seria O(n)
        return self._itens.popleft() if self._itens else None

    def peek(self):
        return self._itens[0] if self._itens else None

    def esta_vazia(self):
        return len(self._itens) == 0


fila = Fila()
fila.enqueue(10)
fila.enqueue(20)
fila.enqueue(30)
print(fila.dequeue())  # 10 (FIFO)
print(fila.peek())     # 20`,
        cpp: `#include <deque>
#include <iostream>
#include <optional>
using namespace std;

template <typename T>
class Fila {
    deque<T> itens; // push_back e pop_front são O(1)

public:
    void enqueue(const T& item) { itens.push_back(item); }

    optional<T> dequeue() {
        if (itens.empty()) return nullopt;
        T frente = itens.front();
        itens.pop_front();
        return frente;
    }

    optional<T> peek() const {
        if (itens.empty()) return nullopt;
        return itens.front();
    }

    bool estaVazia() const { return itens.empty(); }
};

int main() {
    Fila<int> fila;
    fila.enqueue(10);
    fila.enqueue(20);
    fila.enqueue(30);
    cout << *fila.dequeue() << endl; // 10 (FIFO)
    cout << *fila.peek() << endl;    // 20
}
// Na prática, use std::queue<T> da biblioteca padrão.`,
        csharp: `using System;
using System.Collections.Generic;

var fila = new Fila<int>();
fila.Enqueue(10);
fila.Enqueue(20);
fila.Enqueue(30);
Console.WriteLine(fila.Dequeue()); // 10 (FIFO)
Console.WriteLine(fila.Peek());    // 20

// Na prática, use Queue<T> da biblioteca padrão.
class Fila<T>
{
    // LinkedList: adicionar no fim e remover do início são O(1)
    private readonly LinkedList<T> _itens = new();

    public void Enqueue(T item) => _itens.AddLast(item);

    public T? Dequeue()
    {
        if (_itens.Count == 0) return default;
        var frente = _itens.First!.Value;
        _itens.RemoveFirst();
        return frente;
    }

    public T? Peek() => _itens.Count == 0 ? default : _itens.First!.Value;

    public bool EstaVazia() => _itens.Count == 0;
}`,
    },
    "ordenacao": {
        typescript: `function mergeSort(lista: number[]): number[] {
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
        python: `def merge_sort(lista):
    if len(lista) <= 1:
        return lista

    meio = len(lista) // 2
    esquerda = merge_sort(lista[:meio])
    direita = merge_sort(lista[meio:])

    # Intercala as duas metades já ordenadas
    resultado = []
    i = j = 0
    while i < len(esquerda) and j < len(direita):
        if esquerda[i] <= direita[j]:
            resultado.append(esquerda[i])
            i += 1
        else:
            resultado.append(direita[j])
            j += 1
    return resultado + esquerda[i:] + direita[j:]


print(merge_sort([5, 2, 9, 1, 7]))  # [1, 2, 5, 7, 9]

# No dia a dia, use o sorted nativo
ordenado = sorted([5, 2, 9, 1, 7])`,
        cpp: `#include <algorithm>
#include <iostream>
#include <vector>
using namespace std;

vector<int> mergeSort(const vector<int>& lista) {
    if (lista.size() <= 1) return lista;

    size_t meio = lista.size() / 2;
    vector<int> esquerda = mergeSort(vector<int>(lista.begin(), lista.begin() + meio));
    vector<int> direita = mergeSort(vector<int>(lista.begin() + meio, lista.end()));

    // Intercala as duas metades já ordenadas
    vector<int> resultado;
    size_t i = 0, j = 0;
    while (i < esquerda.size() && j < direita.size()) {
        if (esquerda[i] <= direita[j]) resultado.push_back(esquerda[i++]);
        else resultado.push_back(direita[j++]);
    }
    resultado.insert(resultado.end(), esquerda.begin() + i, esquerda.end());
    resultado.insert(resultado.end(), direita.begin() + j, direita.end());
    return resultado;
}

int main() {
    vector<int> ordenado = mergeSort({5, 2, 9, 1, 7}); // {1, 2, 5, 7, 9}
    for (int n : ordenado) cout << n << " ";
    cout << endl;

    // No dia a dia, use o sort da biblioteca padrão
    vector<int> v = {5, 2, 9, 1, 7};
    sort(v.begin(), v.end());
}`,
        csharp: `using System;
using System.Collections.Generic;
using System.Linq;

var ordenado = MergeSort(new List<int> { 5, 2, 9, 1, 7 });
Console.WriteLine(string.Join(", ", ordenado)); // 1, 2, 5, 7, 9

// No dia a dia, use o Sort nativo
var lista = new List<int> { 5, 2, 9, 1, 7 };
lista.Sort();

static List<int> MergeSort(List<int> lista)
{
    if (lista.Count <= 1) return lista;

    int meio = lista.Count / 2;
    var esquerda = MergeSort(lista.GetRange(0, meio));
    var direita = MergeSort(lista.GetRange(meio, lista.Count - meio));

    // Intercala as duas metades já ordenadas
    var resultado = new List<int>();
    int i = 0, j = 0;
    while (i < esquerda.Count && j < direita.Count)
    {
        if (esquerda[i] <= direita[j]) resultado.Add(esquerda[i++]);
        else resultado.Add(direita[j++]);
    }
    resultado.AddRange(esquerda.Skip(i));
    resultado.AddRange(direita.Skip(j));
    return resultado;
}`,
    },
    "busca-binaria": {
        typescript: `function buscaBinaria(lista: number[], alvo: number): number {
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
        python: `def busca_binaria(lista, alvo):
    esquerda, direita = 0, len(lista) - 1

    while esquerda <= direita:
        meio = (esquerda + direita) // 2

        if lista[meio] == alvo:
            return meio
        if lista[meio] < alvo:
            esquerda = meio + 1
        else:
            direita = meio - 1

    return -1  # não encontrado


print(busca_binaria([2, 5, 8, 12, 16, 23, 38], 16))  # 4
print(busca_binaria([2, 5, 8, 12, 16, 23, 38], 7))   # -1`,
        cpp: `#include <iostream>
#include <vector>
using namespace std;

int buscaBinaria(const vector<int>& lista, int alvo) {
    int esquerda = 0;
    int direita = static_cast<int>(lista.size()) - 1;

    while (esquerda <= direita) {
        int meio = esquerda + (direita - esquerda) / 2; // evita overflow

        if (lista[meio] == alvo) return meio;
        if (lista[meio] < alvo) esquerda = meio + 1;
        else direita = meio - 1;
    }

    return -1; // não encontrado
}

int main() {
    vector<int> lista = {2, 5, 8, 12, 16, 23, 38};
    cout << buscaBinaria(lista, 16) << endl; // 4
    cout << buscaBinaria(lista, 7) << endl;  // -1
}`,
        csharp: `using System;

int[] lista = { 2, 5, 8, 12, 16, 23, 38 };
Console.WriteLine(BuscaBinaria(lista, 16)); // 4
Console.WriteLine(BuscaBinaria(lista, 7));  // -1

// A biblioteca padrão também oferece Array.BinarySearch(lista, 16)

static int BuscaBinaria(int[] lista, int alvo)
{
    int esquerda = 0;
    int direita = lista.Length - 1;

    while (esquerda <= direita)
    {
        int meio = esquerda + (direita - esquerda) / 2;

        if (lista[meio] == alvo) return meio;
        if (lista[meio] < alvo) esquerda = meio + 1;
        else direita = meio - 1;
    }

    return -1; // não encontrado
}`,
    },
    "recursao": {
        typescript: `function fatorial(n: number): number {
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
        python: `def fatorial(n):
    if n <= 1:
        return 1                # caso base
    return n * fatorial(n - 1)  # chamada recursiva


print(fatorial(4))  # 24


# Fibonacci com memoização: evita recalcular os mesmos valores
def fibonacci(n, memo=None):
    if memo is None:
        memo = {}
    if n <= 1:
        return n
    if n in memo:
        return memo[n]
    memo[n] = fibonacci(n - 1, memo) + fibonacci(n - 2, memo)
    return memo[n]


print(fibonacci(10))  # 55`,
        cpp: `#include <iostream>
#include <unordered_map>
using namespace std;

long long fatorial(int n) {
    if (n <= 1) return 1;       // caso base
    return n * fatorial(n - 1); // chamada recursiva
}

// Fibonacci com memoização: evita recalcular os mesmos valores
long long fibonacci(int n, unordered_map<int, long long>& memo) {
    if (n <= 1) return n;

    auto guardado = memo.find(n);
    if (guardado != memo.end()) return guardado->second;

    long long resultado = fibonacci(n - 1, memo) + fibonacci(n - 2, memo);
    memo[n] = resultado;
    return resultado;
}

int main() {
    cout << fatorial(4) << endl; // 24

    unordered_map<int, long long> memo;
    cout << fibonacci(10, memo) << endl; // 55
}`,
        csharp: `using System;
using System.Collections.Generic;

Console.WriteLine(Fatorial(4));   // 24
Console.WriteLine(Fibonacci(10)); // 55

static long Fatorial(int n)
{
    if (n <= 1) return 1;       // caso base
    return n * Fatorial(n - 1); // chamada recursiva
}

// Fibonacci com memoização: evita recalcular os mesmos valores
static long Fibonacci(int n, Dictionary<int, long>? memo = null)
{
    memo ??= new Dictionary<int, long>();
    if (n <= 1) return n;
    if (memo.TryGetValue(n, out var guardado)) return guardado;

    var resultado = Fibonacci(n - 1, memo) + Fibonacci(n - 2, memo);
    memo[n] = resultado;
    return resultado;
}`,
    },
    "prefix-sum": {
        typescript: `function construirPrefixSum(nums: number[]): number[] {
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
        python: `def construir_prefix_sum(nums):
    prefixo = [0]
    for n in nums:
        prefixo.append(prefixo[-1] + n)
    return prefixo


# Soma dos elementos de i até j (inclusive) em O(1)
def soma_intervalo(prefixo, i, j):
    return prefixo[j + 1] - prefixo[i]


nums = [3, 1, 7, 5]
prefixo = construir_prefix_sum(nums)  # [0, 3, 4, 11, 16]

print(soma_intervalo(prefixo, 1, 3))  # 1 + 7 + 5 = 13`,
        cpp: `#include <iostream>
#include <vector>
using namespace std;

vector<int> construirPrefixSum(const vector<int>& nums) {
    vector<int> prefixo = {0};
    for (int n : nums) {
        prefixo.push_back(prefixo.back() + n);
    }
    return prefixo;
}

// Soma dos elementos de i até j (inclusive) em O(1)
int somaIntervalo(const vector<int>& prefixo, int i, int j) {
    return prefixo[j + 1] - prefixo[i];
}

int main() {
    vector<int> nums = {3, 1, 7, 5};
    vector<int> prefixo = construirPrefixSum(nums); // {0, 3, 4, 11, 16}

    cout << somaIntervalo(prefixo, 1, 3) << endl; // 1 + 7 + 5 = 13
}`,
        csharp: `using System;
using System.Collections.Generic;

var nums = new List<int> { 3, 1, 7, 5 };
var prefixo = ConstruirPrefixSum(nums); // [0, 3, 4, 11, 16]

Console.WriteLine(SomaIntervalo(prefixo, 1, 3)); // 1 + 7 + 5 = 13

static List<int> ConstruirPrefixSum(List<int> nums)
{
    var prefixo = new List<int> { 0 };
    foreach (var n in nums)
    {
        prefixo.Add(prefixo[^1] + n);
    }
    return prefixo;
}

// Soma dos elementos de i até j (inclusive) em O(1)
static int SomaIntervalo(List<int> prefixo, int i, int j) => prefixo[j + 1] - prefixo[i];`,
    },
    "two-pointers": {
        typescript: `// Encontra dois números de uma lista ordenada cuja soma é o alvo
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
        python: `# Encontra dois números de uma lista ordenada cuja soma é o alvo
def par_com_soma(lista, alvo):
    esquerda, direita = 0, len(lista) - 1

    while esquerda < direita:
        soma = lista[esquerda] + lista[direita]

        if soma == alvo:
            return (esquerda, direita)
        if soma < alvo:
            esquerda += 1  # precisa de uma soma maior
        else:
            direita -= 1   # precisa de uma soma menor

    return None


print(par_com_soma([1, 3, 4, 6, 8, 11], 9))  # (0, 4) -> 1 + 8`,
        cpp: `#include <iostream>
#include <optional>
#include <utility>
#include <vector>
using namespace std;

// Encontra dois números de uma lista ordenada cuja soma é o alvo
optional<pair<int, int>> parComSoma(const vector<int>& lista, int alvo) {
    int esquerda = 0;
    int direita = static_cast<int>(lista.size()) - 1;

    while (esquerda < direita) {
        int soma = lista[esquerda] + lista[direita];

        if (soma == alvo) return make_pair(esquerda, direita);
        if (soma < alvo) esquerda++; // precisa de uma soma maior
        else direita--;              // precisa de uma soma menor
    }

    return nullopt;
}

int main() {
    auto par = parComSoma({1, 3, 4, 6, 8, 11}, 9);
    if (par) cout << par->first << ", " << par->second << endl; // 0, 4 (1 + 8)
}`,
        csharp: `using System;

var par = ParComSoma(new[] { 1, 3, 4, 6, 8, 11 }, 9);
Console.WriteLine(par); // (0, 4) -> 1 + 8

// Encontra dois números de uma lista ordenada cuja soma é o alvo
static (int, int)? ParComSoma(int[] lista, int alvo)
{
    int esquerda = 0;
    int direita = lista.Length - 1;

    while (esquerda < direita)
    {
        int soma = lista[esquerda] + lista[direita];

        if (soma == alvo) return (esquerda, direita);
        if (soma < alvo) esquerda++; // precisa de uma soma maior
        else direita--;              // precisa de uma soma menor
    }

    return null;
}`,
    },
    "deques": {
        typescript: `class Deque<T> {
    private itens: Record<number, T> = {};
    private inicio = 0;
    private fim = 0; // próxima posição livre no fim

    pushFront(item: T): void {
        this.itens[--this.inicio] = item;
    }

    pushBack(item: T): void {
        this.itens[this.fim++] = item;
    }

    popFront(): T | undefined {
        if (this.estaVazio()) return undefined;
        const item = this.itens[this.inicio];
        delete this.itens[this.inicio++];
        return item;
    }

    popBack(): T | undefined {
        if (this.estaVazio()) return undefined;
        const item = this.itens[--this.fim];
        delete this.itens[this.fim];
        return item;
    }

    peekFront(): T | undefined {
        return this.estaVazio() ? undefined : this.itens[this.inicio];
    }

    peekBack(): T | undefined {
        return this.estaVazio() ? undefined : this.itens[this.fim - 1];
    }

    estaVazio(): boolean {
        return this.inicio === this.fim;
    }
}

const deque = new Deque<number>();
deque.pushBack(20);
deque.pushBack(30);
deque.pushFront(10);
console.log(deque.popFront());   // 10
console.log(deque.popBack());    // 30
console.log(deque.peekFront());  // 20`,
        python: `from collections import deque

d = deque()
d.append(20)      # push_back
d.append(30)
d.appendleft(10)  # push_front

print(d)            # deque([10, 20, 30])
print(d.popleft())  # 10 (pop_front)
print(d.pop())      # 30 (pop_back)
print(d[0])         # 20 (peek_front)

# Com maxlen, o deque descarta o elemento mais antigo sozinho
ultimos = deque(maxlen=3)
for n in range(5):
    ultimos.append(n)
print(list(ultimos))  # [2, 3, 4]`,
        cpp: `#include <deque>
#include <iostream>
using namespace std;

int main() {
    deque<int> d;
    d.push_back(20);
    d.push_back(30);
    d.push_front(10);

    cout << d.front() << endl; // 10
    d.pop_front();
    cout << d.back() << endl;  // 30
    d.pop_back();
    cout << d[0] << endl;      // 20 (acesso por índice em O(1))
    cout << d.size() << endl;  // 1
}`,
        csharp: `using System;
using System.Collections.Generic;

// O .NET não tem um Deque pronto: LinkedList<T> funciona nas duas pontas em O(1)
var deque = new LinkedList<int>();
deque.AddLast(20);  // push_back
deque.AddLast(30);
deque.AddFirst(10); // push_front

Console.WriteLine(deque.First!.Value); // 10
deque.RemoveFirst();                   // pop_front
Console.WriteLine(deque.Last!.Value);  // 30
deque.RemoveLast();                    // pop_back
Console.WriteLine(deque.First!.Value); // 20
Console.WriteLine(deque.Count);        // 1`,
    },
    "priority-queue": {
        typescript: `interface Item<T> {
    valor: T;
    prioridade: number; // menor número = mais urgente
}

// Versão simples: mantém a lista ordenada ao inserir.
// Com um heap binário (veja Heap), enqueue e dequeue ficam O(log n).
class FilaDePrioridade<T> {
    private itens: Item<T>[] = [];

    enqueue(valor: T, prioridade: number): void {
        let posicao = this.itens.findIndex((item) => item.prioridade > prioridade);
        if (posicao === -1) posicao = this.itens.length;
        this.itens.splice(posicao, 0, { valor, prioridade });
    }

    dequeue(): T | undefined {
        return this.itens.shift()?.valor;
    }

    peek(): T | undefined {
        return this.itens[0]?.valor;
    }
}

const fila = new FilaDePrioridade<string>();
fila.enqueue("relatório", 3);
fila.enqueue("urgente", 1);
fila.enqueue("e-mail", 2);
console.log(fila.dequeue()); // "urgente"
console.log(fila.dequeue()); // "e-mail"`,
        python: `import heapq

fila = []
heapq.heappush(fila, (3, "relatório"))  # (prioridade, valor)
heapq.heappush(fila, (1, "urgente"))
heapq.heappush(fila, (2, "e-mail"))

print(fila[0])              # (1, 'urgente')  (peek)
print(heapq.heappop(fila))  # (1, 'urgente')
print(heapq.heappop(fila))  # (2, 'e-mail')`,
        cpp: `#include <functional>
#include <iostream>
#include <queue>
#include <string>
#include <utility>
#include <vector>
using namespace std;

int main() {
    using Tarefa = pair<int, string>; // (prioridade, valor)

    // priority_queue é um max-heap; greater<> faz o menor número sair primeiro
    priority_queue<Tarefa, vector<Tarefa>, greater<Tarefa>> fila;
    fila.push({3, "relatório"});
    fila.push({1, "urgente"});
    fila.push({2, "e-mail"});

    cout << fila.top().second << endl; // urgente (peek)
    fila.pop();
    cout << fila.top().second << endl; // e-mail
}`,
        csharp: `using System;
using System.Collections.Generic;

// PriorityQueue<TElement, TPriority> (.NET 6+) é um min-heap
var fila = new PriorityQueue<string, int>();
fila.Enqueue("relatório", 3);
fila.Enqueue("urgente", 1);
fila.Enqueue("e-mail", 2);

Console.WriteLine(fila.Peek());    // urgente
Console.WriteLine(fila.Dequeue()); // urgente
Console.WriteLine(fila.Dequeue()); // e-mail`,
    },
    "heap": {
        typescript: `class MinHeap {
    private dados: number[] = [];

    peek(): number | undefined {
        return this.dados[0];
    }

    insert(valor: number): void {
        this.dados.push(valor);
        let i = this.dados.length - 1;
        // Sobe enquanto for menor que o pai
        while (i > 0) {
            const pai = Math.floor((i - 1) / 2);
            if (this.dados[pai] <= this.dados[i]) break;
            [this.dados[pai], this.dados[i]] = [this.dados[i], this.dados[pai]];
            i = pai;
        }
    }

    extractMin(): number | undefined {
        if (this.dados.length === 0) return undefined;
        const minimo = this.dados[0];
        const ultimo = this.dados.pop()!;
        if (this.dados.length > 0) {
            this.dados[0] = ultimo;
            this.descer(0);
        }
        return minimo;
    }

    // Desce enquanto for maior que algum filho
    private descer(i: number): void {
        const n = this.dados.length;
        while (true) {
            const esquerda = 2 * i + 1;
            const direita = 2 * i + 2;
            let menor = i;
            if (esquerda < n && this.dados[esquerda] < this.dados[menor]) menor = esquerda;
            if (direita < n && this.dados[direita] < this.dados[menor]) menor = direita;
            if (menor === i) return;
            [this.dados[menor], this.dados[i]] = [this.dados[i], this.dados[menor]];
            i = menor;
        }
    }
}

const heap = new MinHeap();
[5, 3, 8, 1, 9].forEach((n) => heap.insert(n));
console.log(heap.peek());       // 1
console.log(heap.extractMin()); // 1
console.log(heap.extractMin()); // 3`,
        python: `class MinHeap:
    def __init__(self):
        self.dados = []

    def peek(self):
        return self.dados[0] if self.dados else None

    def insert(self, valor):
        self.dados.append(valor)
        i = len(self.dados) - 1
        # Sobe enquanto for menor que o pai
        while i > 0:
            pai = (i - 1) // 2
            if self.dados[pai] <= self.dados[i]:
                break
            self.dados[pai], self.dados[i] = self.dados[i], self.dados[pai]
            i = pai

    def extract_min(self):
        if not self.dados:
            return None
        minimo = self.dados[0]
        ultimo = self.dados.pop()
        if self.dados:
            self.dados[0] = ultimo
            self._descer(0)
        return minimo

    # Desce enquanto for maior que algum filho
    def _descer(self, i):
        n = len(self.dados)
        while True:
            esquerda, direita = 2 * i + 1, 2 * i + 2
            menor = i
            if esquerda < n and self.dados[esquerda] < self.dados[menor]:
                menor = esquerda
            if direita < n and self.dados[direita] < self.dados[menor]:
                menor = direita
            if menor == i:
                return
            self.dados[menor], self.dados[i] = self.dados[i], self.dados[menor]
            i = menor


heap = MinHeap()
for n in [5, 3, 8, 1, 9]:
    heap.insert(n)
print(heap.peek())         # 1
print(heap.extract_min())  # 1
print(heap.extract_min())  # 3`,
        cpp: `#include <iostream>
#include <optional>
#include <utility>
#include <vector>
using namespace std;

class MinHeap {
    vector<int> dados;

    // Desce enquanto for maior que algum filho
    void descer(size_t i) {
        size_t n = dados.size();
        while (true) {
            size_t esquerda = 2 * i + 1;
            size_t direita = 2 * i + 2;
            size_t menor = i;
            if (esquerda < n && dados[esquerda] < dados[menor]) menor = esquerda;
            if (direita < n && dados[direita] < dados[menor]) menor = direita;
            if (menor == i) return;
            swap(dados[menor], dados[i]);
            i = menor;
        }
    }

public:
    optional<int> peek() const {
        if (dados.empty()) return nullopt;
        return dados[0];
    }

    void insert(int valor) {
        dados.push_back(valor);
        size_t i = dados.size() - 1;
        // Sobe enquanto for menor que o pai
        while (i > 0) {
            size_t pai = (i - 1) / 2;
            if (dados[pai] <= dados[i]) break;
            swap(dados[pai], dados[i]);
            i = pai;
        }
    }

    optional<int> extractMin() {
        if (dados.empty()) return nullopt;
        int minimo = dados[0];
        int ultimo = dados.back();
        dados.pop_back();
        if (!dados.empty()) {
            dados[0] = ultimo;
            descer(0);
        }
        return minimo;
    }
};

int main() {
    MinHeap heap;
    for (int n : {5, 3, 8, 1, 9}) heap.insert(n);
    cout << *heap.peek() << endl;       // 1
    cout << *heap.extractMin() << endl; // 1
    cout << *heap.extractMin() << endl; // 3
}`,
        csharp: `using System;
using System.Collections.Generic;

var heap = new MinHeap();
foreach (var n in new[] { 5, 3, 8, 1, 9 }) heap.Insert(n);
Console.WriteLine(heap.Peek());       // 1
Console.WriteLine(heap.ExtractMin()); // 1
Console.WriteLine(heap.ExtractMin()); // 3

class MinHeap
{
    private readonly List<int> _dados = new();

    public int? Peek() => _dados.Count == 0 ? null : _dados[0];

    public void Insert(int valor)
    {
        _dados.Add(valor);
        int i = _dados.Count - 1;
        // Sobe enquanto for menor que o pai
        while (i > 0)
        {
            int pai = (i - 1) / 2;
            if (_dados[pai] <= _dados[i]) break;
            (_dados[pai], _dados[i]) = (_dados[i], _dados[pai]);
            i = pai;
        }
    }

    public int? ExtractMin()
    {
        if (_dados.Count == 0) return null;
        int minimo = _dados[0];
        int ultimo = _dados[^1];
        _dados.RemoveAt(_dados.Count - 1);
        if (_dados.Count > 0)
        {
            _dados[0] = ultimo;
            Descer(0);
        }
        return minimo;
    }

    // Desce enquanto for maior que algum filho
    private void Descer(int i)
    {
        int n = _dados.Count;
        while (true)
        {
            int esquerda = 2 * i + 1;
            int direita = 2 * i + 2;
            int menor = i;
            if (esquerda < n && _dados[esquerda] < _dados[menor]) menor = esquerda;
            if (direita < n && _dados[direita] < _dados[menor]) menor = direita;
            if (menor == i) return;
            (_dados[menor], _dados[i]) = (_dados[i], _dados[menor]);
            i = menor;
        }
    }
}`,
    },
    "linked-list": {
        typescript: `class No<T> {
    constructor(public valor: T, public proximo: No<T> | null = null) {}
}

class ListaEncadeada<T> {
    private cabeca: No<T> | null = null;

    // O(1): só troca a cabeça
    inserirNoInicio(valor: T): void {
        this.cabeca = new No(valor, this.cabeca);
    }

    // O(n): precisa percorrer até o último nó
    inserirNoFim(valor: T): void {
        const novo = new No(valor);
        if (!this.cabeca) {
            this.cabeca = novo;
            return;
        }
        let atual = this.cabeca;
        while (atual.proximo) atual = atual.proximo;
        atual.proximo = novo;
    }

    // O(n): procura o nó e religa o anterior ao próximo
    remover(valor: T): boolean {
        if (!this.cabeca) return false;
        if (this.cabeca.valor === valor) {
            this.cabeca = this.cabeca.proximo;
            return true;
        }
        let atual = this.cabeca;
        while (atual.proximo && atual.proximo.valor !== valor) atual = atual.proximo;
        if (!atual.proximo) return false;
        atual.proximo = atual.proximo.proximo;
        return true;
    }

    buscar(valor: T): boolean {
        for (let atual = this.cabeca; atual; atual = atual.proximo) {
            if (atual.valor === valor) return true;
        }
        return false;
    }

    paraArray(): T[] {
        const itens: T[] = [];
        for (let atual = this.cabeca; atual; atual = atual.proximo) itens.push(atual.valor);
        return itens;
    }
}

const lista = new ListaEncadeada<number>();
lista.inserirNoInicio(20);
lista.inserirNoInicio(10);
lista.inserirNoFim(30);
console.log(lista.paraArray()); // [10, 20, 30]
lista.remover(20);
console.log(lista.paraArray()); // [10, 30]
console.log(lista.buscar(30));  // true`,
        python: `class No:
    def __init__(self, valor, proximo=None):
        self.valor = valor
        self.proximo = proximo


class ListaEncadeada:
    def __init__(self):
        self.cabeca = None

    # O(1): só troca a cabeça
    def inserir_no_inicio(self, valor):
        self.cabeca = No(valor, self.cabeca)

    # O(n): precisa percorrer até o último nó
    def inserir_no_fim(self, valor):
        novo = No(valor)
        if self.cabeca is None:
            self.cabeca = novo
            return
        atual = self.cabeca
        while atual.proximo:
            atual = atual.proximo
        atual.proximo = novo

    # O(n): procura o nó e religa o anterior ao próximo
    def remover(self, valor):
        if self.cabeca is None:
            return False
        if self.cabeca.valor == valor:
            self.cabeca = self.cabeca.proximo
            return True
        atual = self.cabeca
        while atual.proximo and atual.proximo.valor != valor:
            atual = atual.proximo
        if atual.proximo is None:
            return False
        atual.proximo = atual.proximo.proximo
        return True

    def buscar(self, valor):
        atual = self.cabeca
        while atual:
            if atual.valor == valor:
                return True
            atual = atual.proximo
        return False

    def para_lista(self):
        itens, atual = [], self.cabeca
        while atual:
            itens.append(atual.valor)
            atual = atual.proximo
        return itens


lista = ListaEncadeada()
lista.inserir_no_inicio(20)
lista.inserir_no_inicio(10)
lista.inserir_no_fim(30)
print(lista.para_lista())  # [10, 20, 30]
lista.remover(20)
print(lista.para_lista())  # [10, 30]
print(lista.buscar(30))    # True`,
        cpp: `#include <iostream>
#include <vector>
using namespace std;

struct No {
    int valor;
    No* proximo;
    No(int v, No* p = nullptr) : valor(v), proximo(p) {}
};

class ListaEncadeada {
    No* cabeca = nullptr;

public:
    ListaEncadeada() = default;
    ListaEncadeada(const ListaEncadeada&) = delete;            // evita cópia rasa
    ListaEncadeada& operator=(const ListaEncadeada&) = delete;

    ~ListaEncadeada() {
        while (cabeca) {
            No* proximo = cabeca->proximo;
            delete cabeca;
            cabeca = proximo;
        }
    }

    // O(1): só troca a cabeça
    void inserirNoInicio(int valor) { cabeca = new No(valor, cabeca); }

    // O(n): precisa percorrer até o último nó
    void inserirNoFim(int valor) {
        No* novo = new No(valor);
        if (!cabeca) {
            cabeca = novo;
            return;
        }
        No* atual = cabeca;
        while (atual->proximo) atual = atual->proximo;
        atual->proximo = novo;
    }

    // O(n): procura o nó e religa o anterior ao próximo
    bool remover(int valor) {
        if (!cabeca) return false;
        if (cabeca->valor == valor) {
            No* removido = cabeca;
            cabeca = cabeca->proximo;
            delete removido;
            return true;
        }
        No* atual = cabeca;
        while (atual->proximo && atual->proximo->valor != valor) atual = atual->proximo;
        if (!atual->proximo) return false;
        No* removido = atual->proximo;
        atual->proximo = removido->proximo;
        delete removido;
        return true;
    }

    bool buscar(int valor) const {
        for (No* atual = cabeca; atual; atual = atual->proximo) {
            if (atual->valor == valor) return true;
        }
        return false;
    }

    vector<int> paraVector() const {
        vector<int> itens;
        for (No* atual = cabeca; atual; atual = atual->proximo) itens.push_back(atual->valor);
        return itens;
    }
};

int main() {
    ListaEncadeada lista;
    lista.inserirNoInicio(20);
    lista.inserirNoInicio(10);
    lista.inserirNoFim(30);
    for (int n : lista.paraVector()) cout << n << " "; // 10 20 30
    cout << endl;
    lista.remover(20);
    cout << lista.buscar(30) << endl; // 1 (true)
}
// Na prática, use std::list<T> (lista duplamente encadeada).`,
        csharp: `using System;
using System.Collections.Generic;

var lista = new ListaEncadeada<int>();
lista.InserirNoInicio(20);
lista.InserirNoInicio(10);
lista.InserirNoFim(30);
Console.WriteLine(string.Join(", ", lista.ParaLista())); // 10, 20, 30
lista.Remover(20);
Console.WriteLine(string.Join(", ", lista.ParaLista())); // 10, 30
Console.WriteLine(lista.Buscar(30));                     // True

class No<T>
{
    public T Valor;
    public No<T>? Proximo;

    public No(T valor, No<T>? proximo = null)
    {
        Valor = valor;
        Proximo = proximo;
    }
}

class ListaEncadeada<T>
{
    private No<T>? _cabeca;

    // O(1): só troca a cabeça
    public void InserirNoInicio(T valor) => _cabeca = new No<T>(valor, _cabeca);

    // O(n): precisa percorrer até o último nó
    public void InserirNoFim(T valor)
    {
        var novo = new No<T>(valor);
        if (_cabeca == null)
        {
            _cabeca = novo;
            return;
        }
        var atual = _cabeca;
        while (atual.Proximo != null) atual = atual.Proximo;
        atual.Proximo = novo;
    }

    // O(n): procura o nó e religa o anterior ao próximo
    public bool Remover(T valor)
    {
        var comparador = EqualityComparer<T>.Default;
        if (_cabeca == null) return false;
        if (comparador.Equals(_cabeca.Valor, valor))
        {
            _cabeca = _cabeca.Proximo;
            return true;
        }
        var atual = _cabeca;
        while (atual.Proximo != null && !comparador.Equals(atual.Proximo.Valor, valor)) atual = atual.Proximo;
        if (atual.Proximo == null) return false;
        atual.Proximo = atual.Proximo.Proximo;
        return true;
    }

    public bool Buscar(T valor)
    {
        var comparador = EqualityComparer<T>.Default;
        for (var atual = _cabeca; atual != null; atual = atual.Proximo)
        {
            if (comparador.Equals(atual.Valor, valor)) return true;
        }
        return false;
    }

    public List<T> ParaLista()
    {
        var itens = new List<T>();
        for (var atual = _cabeca; atual != null; atual = atual.Proximo) itens.Add(atual.Valor);
        return itens;
    }
}`,
    },
    "graphs": {
        typescript: `class Grafo {
    private adjacencia = new Map<string, string[]>();

    adicionarVertice(v: string): void {
        if (!this.adjacencia.has(v)) this.adjacencia.set(v, []);
    }

    // Grafo não direcionado: a aresta vale nos dois sentidos
    adicionarAresta(a: string, b: string): void {
        this.adicionarVertice(a);
        this.adicionarVertice(b);
        this.adjacencia.get(a)!.push(b);
        this.adjacencia.get(b)!.push(a);
    }

    vizinhos(v: string): string[] {
        return this.adjacencia.get(v) ?? [];
    }

    temAresta(a: string, b: string): boolean {
        return this.vizinhos(a).includes(b);
    }
}

const grafo = new Grafo();
grafo.adicionarAresta("A", "B");
grafo.adicionarAresta("A", "C");
grafo.adicionarAresta("B", "D");

console.log(grafo.vizinhos("A"));       // ["B", "C"]
console.log(grafo.temAresta("B", "D")); // true
console.log(grafo.temAresta("C", "D")); // false`,
        python: `class Grafo:
    def __init__(self):
        self.adjacencia = {}

    def adicionar_vertice(self, v):
        self.adjacencia.setdefault(v, [])

    # Grafo não direcionado: a aresta vale nos dois sentidos
    def adicionar_aresta(self, a, b):
        self.adicionar_vertice(a)
        self.adicionar_vertice(b)
        self.adjacencia[a].append(b)
        self.adjacencia[b].append(a)

    def vizinhos(self, v):
        return self.adjacencia.get(v, [])

    def tem_aresta(self, a, b):
        return b in self.vizinhos(a)


grafo = Grafo()
grafo.adicionar_aresta("A", "B")
grafo.adicionar_aresta("A", "C")
grafo.adicionar_aresta("B", "D")

print(grafo.vizinhos("A"))         # ['B', 'C']
print(grafo.tem_aresta("B", "D"))  # True
print(grafo.tem_aresta("C", "D"))  # False`,
        cpp: `#include <algorithm>
#include <iostream>
#include <string>
#include <unordered_map>
#include <vector>
using namespace std;

class Grafo {
    unordered_map<string, vector<string>> adjacencia;

public:
    void adicionarVertice(const string& v) { adjacencia[v]; }

    // Grafo não direcionado: a aresta vale nos dois sentidos
    void adicionarAresta(const string& a, const string& b) {
        adjacencia[a].push_back(b);
        adjacencia[b].push_back(a);
    }

    const vector<string>& vizinhos(const string& v) { return adjacencia[v]; }

    bool temAresta(const string& a, const string& b) {
        const auto& lista = adjacencia[a];
        return find(lista.begin(), lista.end(), b) != lista.end();
    }
};

int main() {
    Grafo grafo;
    grafo.adicionarAresta("A", "B");
    grafo.adicionarAresta("A", "C");
    grafo.adicionarAresta("B", "D");

    for (const auto& v : grafo.vizinhos("A")) cout << v << " "; // B C
    cout << endl;
    cout << grafo.temAresta("B", "D") << endl; // 1 (true)
    cout << grafo.temAresta("C", "D") << endl; // 0 (false)
}`,
        csharp: `using System;
using System.Collections.Generic;

var grafo = new Grafo();
grafo.AdicionarAresta("A", "B");
grafo.AdicionarAresta("A", "C");
grafo.AdicionarAresta("B", "D");

Console.WriteLine(string.Join(", ", grafo.Vizinhos("A"))); // B, C
Console.WriteLine(grafo.TemAresta("B", "D"));              // True
Console.WriteLine(grafo.TemAresta("C", "D"));              // False

class Grafo
{
    private readonly Dictionary<string, List<string>> _adjacencia = new();

    public void AdicionarVertice(string v)
    {
        if (!_adjacencia.ContainsKey(v)) _adjacencia[v] = new List<string>();
    }

    // Grafo não direcionado: a aresta vale nos dois sentidos
    public void AdicionarAresta(string a, string b)
    {
        AdicionarVertice(a);
        AdicionarVertice(b);
        _adjacencia[a].Add(b);
        _adjacencia[b].Add(a);
    }

    public List<string> Vizinhos(string v) =>
        _adjacencia.TryGetValue(v, out var lista) ? lista : new List<string>();

    public bool TemAresta(string a, string b) => Vizinhos(a).Contains(b);
}`,
    },
    "bfs": {
        typescript: `type Grafo = Map<string, string[]>;

function bfs(grafo: Grafo, inicio: string): string[] {
    const visitados = new Set<string>([inicio]);
    const fila: string[] = [inicio];
    const ordem: string[] = [];

    for (let i = 0; i < fila.length; i++) { // fila[i] é a frente da fila
        const atual = fila[i];
        ordem.push(atual);

        for (const vizinho of grafo.get(atual) ?? []) {
            if (!visitados.has(vizinho)) {
                visitados.add(vizinho); // marca ao enfileirar
                fila.push(vizinho);
            }
        }
    }
    return ordem;
}

const grafo: Grafo = new Map([
    ["A", ["B", "C"]],
    ["B", ["A", "D"]],
    ["C", ["A", "D"]],
    ["D", ["B", "C", "E"]],
    ["E", ["D"]],
]);

console.log(bfs(grafo, "A")); // ["A", "B", "C", "D", "E"]`,
        python: `from collections import deque


def bfs(grafo, inicio):
    visitados = {inicio}
    fila = deque([inicio])
    ordem = []

    while fila:
        atual = fila.popleft()
        ordem.append(atual)

        for vizinho in grafo[atual]:
            if vizinho not in visitados:
                visitados.add(vizinho)  # marca ao enfileirar
                fila.append(vizinho)
    return ordem


grafo = {
    "A": ["B", "C"],
    "B": ["A", "D"],
    "C": ["A", "D"],
    "D": ["B", "C", "E"],
    "E": ["D"],
}

print(bfs(grafo, "A"))  # ['A', 'B', 'C', 'D', 'E']`,
        cpp: `#include <iostream>
#include <queue>
#include <string>
#include <unordered_map>
#include <unordered_set>
#include <vector>
using namespace std;

using Grafo = unordered_map<string, vector<string>>;

vector<string> bfs(const Grafo& grafo, const string& inicio) {
    unordered_set<string> visitados = {inicio};
    queue<string> fila;
    fila.push(inicio);
    vector<string> ordem;

    while (!fila.empty()) {
        string atual = fila.front();
        fila.pop();
        ordem.push_back(atual);

        for (const string& vizinho : grafo.at(atual)) {
            if (!visitados.count(vizinho)) {
                visitados.insert(vizinho); // marca ao enfileirar
                fila.push(vizinho);
            }
        }
    }
    return ordem;
}

int main() {
    Grafo grafo = {
        {"A", {"B", "C"}},
        {"B", {"A", "D"}},
        {"C", {"A", "D"}},
        {"D", {"B", "C", "E"}},
        {"E", {"D"}},
    };

    for (const string& v : bfs(grafo, "A")) cout << v << " "; // A B C D E
    cout << endl;
}`,
        csharp: `using System;
using System.Collections.Generic;

var grafo = new Dictionary<string, List<string>>
{
    ["A"] = new() { "B", "C" },
    ["B"] = new() { "A", "D" },
    ["C"] = new() { "A", "D" },
    ["D"] = new() { "B", "C", "E" },
    ["E"] = new() { "D" },
};

Console.WriteLine(string.Join(" ", Bfs(grafo, "A"))); // A B C D E

static List<string> Bfs(Dictionary<string, List<string>> grafo, string inicio)
{
    var visitados = new HashSet<string> { inicio };
    var fila = new Queue<string>();
    fila.Enqueue(inicio);
    var ordem = new List<string>();

    while (fila.Count > 0)
    {
        var atual = fila.Dequeue();
        ordem.Add(atual);

        foreach (var vizinho in grafo[atual])
        {
            if (visitados.Add(vizinho)) // Add devolve false se já existia
            {
                fila.Enqueue(vizinho);  // marca ao enfileirar
            }
        }
    }
    return ordem;
}`,
    },
    "dfs": {
        typescript: `type Grafo = Map<string, string[]>;

function dfs(grafo: Grafo, atual: string, visitados = new Set<string>(), ordem: string[] = []): string[] {
    visitados.add(atual);
    ordem.push(atual);

    for (const vizinho of grafo.get(atual) ?? []) {
        if (!visitados.has(vizinho)) {
            dfs(grafo, vizinho, visitados, ordem); // mergulha antes de olhar o próximo vizinho
        }
    }
    return ordem;
}

const grafo: Grafo = new Map([
    ["A", ["B", "C"]],
    ["B", ["A", "D"]],
    ["C", ["A", "D"]],
    ["D", ["B", "C", "E"]],
    ["E", ["D"]],
]);

console.log(dfs(grafo, "A")); // ["A", "B", "D", "C", "E"]`,
        python: `def dfs(grafo, atual, visitados=None, ordem=None):
    if visitados is None:
        visitados, ordem = set(), []
    visitados.add(atual)
    ordem.append(atual)

    for vizinho in grafo[atual]:
        if vizinho not in visitados:
            dfs(grafo, vizinho, visitados, ordem)  # mergulha antes de olhar o próximo vizinho
    return ordem


grafo = {
    "A": ["B", "C"],
    "B": ["A", "D"],
    "C": ["A", "D"],
    "D": ["B", "C", "E"],
    "E": ["D"],
}

print(dfs(grafo, "A"))  # ['A', 'B', 'D', 'C', 'E']`,
        cpp: `#include <iostream>
#include <string>
#include <unordered_map>
#include <unordered_set>
#include <vector>
using namespace std;

using Grafo = unordered_map<string, vector<string>>;

void dfs(const Grafo& grafo, const string& atual, unordered_set<string>& visitados, vector<string>& ordem) {
    visitados.insert(atual);
    ordem.push_back(atual);

    for (const string& vizinho : grafo.at(atual)) {
        if (!visitados.count(vizinho)) {
            dfs(grafo, vizinho, visitados, ordem); // mergulha antes de olhar o próximo vizinho
        }
    }
}

int main() {
    Grafo grafo = {
        {"A", {"B", "C"}},
        {"B", {"A", "D"}},
        {"C", {"A", "D"}},
        {"D", {"B", "C", "E"}},
        {"E", {"D"}},
    };

    unordered_set<string> visitados;
    vector<string> ordem;
    dfs(grafo, "A", visitados, ordem);

    for (const string& v : ordem) cout << v << " "; // A B D C E
    cout << endl;
}`,
        csharp: `using System;
using System.Collections.Generic;

var grafo = new Dictionary<string, List<string>>
{
    ["A"] = new() { "B", "C" },
    ["B"] = new() { "A", "D" },
    ["C"] = new() { "A", "D" },
    ["D"] = new() { "B", "C", "E" },
    ["E"] = new() { "D" },
};

var ordem = new List<string>();
Dfs(grafo, "A", new HashSet<string>(), ordem);
Console.WriteLine(string.Join(" ", ordem)); // A B D C E

static void Dfs(Dictionary<string, List<string>> grafo, string atual, HashSet<string> visitados, List<string> ordem)
{
    visitados.Add(atual);
    ordem.Add(atual);

    foreach (var vizinho in grafo[atual])
    {
        if (!visitados.Contains(vizinho))
        {
            Dfs(grafo, vizinho, visitados, ordem); // mergulha antes de olhar o próximo vizinho
        }
    }
}`,
    },
    "greedy": {
        typescript: `function trocoGuloso(moedas: number[], valor: number): number[] {
    const ordenadas = [...moedas].sort((a, b) => b - a); // maiores primeiro
    const usadas: number[] = [];

    for (const moeda of ordenadas) {
        while (valor >= moeda) { // pega a maior moeda que ainda cabe
            usadas.push(moeda);
            valor -= moeda;
        }
    }
    return valor === 0 ? usadas : []; // [] se não conseguiu fechar o valor
}

console.log(trocoGuloso([25, 10, 5, 1], 41)); // [25, 10, 5, 1]  (ótimo)
console.log(trocoGuloso([4, 3, 1], 6));       // [4, 1, 1]  (3 moedas, mas 3 + 3 usa só 2)`,
        python: `def troco_guloso(moedas, valor):
    usadas = []
    for moeda in sorted(moedas, reverse=True):  # maiores primeiro
        while valor >= moeda:                   # pega a maior moeda que ainda cabe
            usadas.append(moeda)
            valor -= moeda
    return usadas if valor == 0 else []         # [] se não conseguiu fechar o valor


print(troco_guloso([25, 10, 5, 1], 41))  # [25, 10, 5, 1]  (ótimo)
print(troco_guloso([4, 3, 1], 6))        # [4, 1, 1]  (3 moedas, mas 3 + 3 usa só 2)`,
        cpp: `#include <algorithm>
#include <functional>
#include <iostream>
#include <vector>
using namespace std;

vector<int> trocoGuloso(vector<int> moedas, int valor) {
    sort(moedas.begin(), moedas.end(), greater<int>()); // maiores primeiro
    vector<int> usadas;

    for (int moeda : moedas) {
        while (valor >= moeda) { // pega a maior moeda que ainda cabe
            usadas.push_back(moeda);
            valor -= moeda;
        }
    }
    if (valor != 0) usadas.clear(); // vazio se não conseguiu fechar o valor
    return usadas;
}

int main() {
    for (int m : trocoGuloso({25, 10, 5, 1}, 41)) cout << m << " "; // 25 10 5 1  (ótimo)
    cout << endl;
    for (int m : trocoGuloso({4, 3, 1}, 6)) cout << m << " ";       // 4 1 1  (3 moedas, mas 3 + 3 usa só 2)
    cout << endl;
}`,
        csharp: `using System;
using System.Collections.Generic;
using System.Linq;

Console.WriteLine(string.Join(" ", TrocoGuloso(new[] { 25, 10, 5, 1 }, 41))); // 25 10 5 1  (ótimo)
Console.WriteLine(string.Join(" ", TrocoGuloso(new[] { 4, 3, 1 }, 6)));       // 4 1 1  (3 moedas, mas 3 + 3 usa só 2)

static List<int> TrocoGuloso(int[] moedas, int valor)
{
    var usadas = new List<int>();

    foreach (var moeda in moedas.OrderByDescending(m => m)) // maiores primeiro
    {
        while (valor >= moeda) // pega a maior moeda que ainda cabe
        {
            usadas.Add(moeda);
            valor -= moeda;
        }
    }
    return valor == 0 ? usadas : new List<int>(); // vazio se não conseguiu fechar o valor
}`,
    },
    "backtracking": {
        typescript: `function resolverNRainhas(n: number): number[] | null {
    const colunas: number[] = []; // colunas[linha] = coluna da rainha daquela linha

    const seguro = (linha: number, coluna: number): boolean => {
        for (let r = 0; r < linha; r++) {
            const c = colunas[r];
            if (c === coluna || Math.abs(c - coluna) === linha - r) return false;
        }
        return true;
    };

    const resolver = (linha: number): boolean => {
        if (linha === n) return true; // todas as rainhas posicionadas

        for (let coluna = 0; coluna < n; coluna++) {
            if (seguro(linha, coluna)) {
                colunas.push(coluna);                 // escolhe
                if (resolver(linha + 1)) return true; // explora
                colunas.pop();                        // desfaz (backtrack)
            }
        }
        return false;
    };

    return resolver(0) ? colunas : null;
}

console.log(resolverNRainhas(4)); // [1, 3, 0, 2]
console.log(resolverNRainhas(3)); // null (não existe solução)`,
        python: `def resolver_n_rainhas(n):
    colunas = []  # colunas[linha] = coluna da rainha daquela linha

    def seguro(linha, coluna):
        for r, c in enumerate(colunas):
            if c == coluna or abs(c - coluna) == linha - r:
                return False
        return True

    def resolver(linha):
        if linha == n:
            return True  # todas as rainhas posicionadas
        for coluna in range(n):
            if seguro(linha, coluna):
                colunas.append(coluna)    # escolhe
                if resolver(linha + 1):   # explora
                    return True
                colunas.pop()             # desfaz (backtrack)
        return False

    return colunas if resolver(0) else None


print(resolver_n_rainhas(4))  # [1, 3, 0, 2]
print(resolver_n_rainhas(3))  # None (não existe solução)`,
        cpp: `#include <cstdlib>
#include <iostream>
#include <vector>
using namespace std;

bool seguro(const vector<int>& colunas, int linha, int coluna) {
    for (int r = 0; r < linha; r++) {
        int c = colunas[r];
        if (c == coluna || abs(c - coluna) == linha - r) return false;
    }
    return true;
}

bool resolver(int n, int linha, vector<int>& colunas) {
    if (linha == n) return true; // todas as rainhas posicionadas

    for (int coluna = 0; coluna < n; coluna++) {
        if (seguro(colunas, linha, coluna)) {
            colunas.push_back(coluna);                  // escolhe
            if (resolver(n, linha + 1, colunas)) return true; // explora
            colunas.pop_back();                         // desfaz (backtrack)
        }
    }
    return false;
}

int main() {
    vector<int> colunas;
    if (resolver(4, 0, colunas)) {
        for (int c : colunas) cout << c << " "; // 1 3 0 2
        cout << endl;
    }

    vector<int> tres;
    cout << resolver(3, 0, tres) << endl; // 0 (não existe solução)
}`,
        csharp: `using System;
using System.Collections.Generic;

var colunas = new List<int>();
if (Resolver(4, 0, colunas))
{
    Console.WriteLine(string.Join(" ", colunas)); // 1 3 0 2
}

Console.WriteLine(Resolver(3, 0, new List<int>())); // False (não existe solução)

static bool Seguro(List<int> colunas, int linha, int coluna)
{
    for (int r = 0; r < linha; r++)
    {
        int c = colunas[r];
        if (c == coluna || Math.Abs(c - coluna) == linha - r) return false;
    }
    return true;
}

static bool Resolver(int n, int linha, List<int> colunas)
{
    if (linha == n) return true; // todas as rainhas posicionadas

    for (int coluna = 0; coluna < n; coluna++)
    {
        if (Seguro(colunas, linha, coluna))
        {
            colunas.Add(coluna);                              // escolhe
            if (Resolver(n, linha + 1, colunas)) return true; // explora
            colunas.RemoveAt(colunas.Count - 1);              // desfaz (backtrack)
        }
    }
    return false;
}`,
    },
    "sliding-window": {
        typescript: `// Maior soma de k elementos consecutivos
function maiorSomaJanela(nums: number[], k: number): number {
    if (k <= 0 || k > nums.length) return 0;

    let soma = 0;
    for (let i = 0; i < k; i++) soma += nums[i]; // primeira janela

    let melhor = soma;
    for (let i = k; i < nums.length; i++) {
        soma += nums[i] - nums[i - k]; // entra um, sai outro
        melhor = Math.max(melhor, soma);
    }
    return melhor;
}

console.log(maiorSomaJanela([2, 1, 5, 1, 3, 2], 3)); // 9  (5 + 1 + 3)`,
        python: `# Maior soma de k elementos consecutivos
def maior_soma_janela(nums, k):
    if k <= 0 or k > len(nums):
        return 0

    soma = sum(nums[:k])  # primeira janela
    melhor = soma
    for i in range(k, len(nums)):
        soma += nums[i] - nums[i - k]  # entra um, sai outro
        melhor = max(melhor, soma)
    return melhor


print(maior_soma_janela([2, 1, 5, 1, 3, 2], 3))  # 9  (5 + 1 + 3)`,
        cpp: `#include <algorithm>
#include <iostream>
#include <numeric>
#include <vector>
using namespace std;

// Maior soma de k elementos consecutivos
int maiorSomaJanela(const vector<int>& nums, int k) {
    int n = static_cast<int>(nums.size());
    if (k <= 0 || k > n) return 0;

    int soma = accumulate(nums.begin(), nums.begin() + k, 0); // primeira janela
    int melhor = soma;
    for (int i = k; i < n; i++) {
        soma += nums[i] - nums[i - k]; // entra um, sai outro
        melhor = max(melhor, soma);
    }
    return melhor;
}

int main() {
    cout << maiorSomaJanela({2, 1, 5, 1, 3, 2}, 3) << endl; // 9  (5 + 1 + 3)
}`,
        csharp: `using System;
using System.Linq;

Console.WriteLine(MaiorSomaJanela(new[] { 2, 1, 5, 1, 3, 2 }, 3)); // 9  (5 + 1 + 3)

// Maior soma de k elementos consecutivos
static int MaiorSomaJanela(int[] nums, int k)
{
    if (k <= 0 || k > nums.Length) return 0;

    int soma = nums.Take(k).Sum(); // primeira janela
    int melhor = soma;
    for (int i = k; i < nums.Length; i++)
    {
        soma += nums[i] - nums[i - k]; // entra um, sai outro
        melhor = Math.Max(melhor, soma);
    }
    return melhor;
}`,
    },
    "dynamic-programming": {
        typescript: `// Menor quantidade de moedas para formar o valor (-1 se for impossível)
function minMoedas(moedas: number[], valor: number): number {
    const dp: number[] = new Array<number>(valor + 1).fill(Infinity);
    dp[0] = 0; // zero moedas formam o valor 0

    for (let v = 1; v <= valor; v++) {
        for (const moeda of moedas) {
            if (moeda <= v) {
                dp[v] = Math.min(dp[v], dp[v - moeda] + 1);
            }
        }
    }
    return dp[valor] === Infinity ? -1 : dp[valor];
}

console.log(minMoedas([1, 3, 4], 6)); // 2  (3 + 3)
console.log(minMoedas([2], 3));       // -1`,
        python: `# Menor quantidade de moedas para formar o valor (-1 se for impossível)
def min_moedas(moedas, valor):
    INF = float("inf")
    dp = [INF] * (valor + 1)
    dp[0] = 0  # zero moedas formam o valor 0

    for v in range(1, valor + 1):
        for moeda in moedas:
            if moeda <= v:
                dp[v] = min(dp[v], dp[v - moeda] + 1)

    return -1 if dp[valor] == INF else dp[valor]


print(min_moedas([1, 3, 4], 6))  # 2  (3 + 3)
print(min_moedas([2], 3))        # -1`,
        cpp: `#include <algorithm>
#include <iostream>
#include <vector>
using namespace std;

// Menor quantidade de moedas para formar o valor (-1 se for impossível)
int minMoedas(const vector<int>& moedas, int valor) {
    const int INF = 1e9;
    vector<int> dp(valor + 1, INF);
    dp[0] = 0; // zero moedas formam o valor 0

    for (int v = 1; v <= valor; v++) {
        for (int moeda : moedas) {
            if (moeda <= v) {
                dp[v] = min(dp[v], dp[v - moeda] + 1);
            }
        }
    }
    return dp[valor] == INF ? -1 : dp[valor];
}

int main() {
    cout << minMoedas({1, 3, 4}, 6) << endl; // 2  (3 + 3)
    cout << minMoedas({2}, 3) << endl;       // -1
}`,
        csharp: `using System;

Console.WriteLine(MinMoedas(new[] { 1, 3, 4 }, 6)); // 2  (3 + 3)
Console.WriteLine(MinMoedas(new[] { 2 }, 3));       // -1

// Menor quantidade de moedas para formar o valor (-1 se for impossível)
static int MinMoedas(int[] moedas, int valor)
{
    const int Inf = int.MaxValue / 2;
    var dp = new int[valor + 1];
    Array.Fill(dp, Inf);
    dp[0] = 0; // zero moedas formam o valor 0

    for (int v = 1; v <= valor; v++)
    {
        foreach (var moeda in moedas)
        {
            if (moeda <= v)
            {
                dp[v] = Math.Min(dp[v], dp[v - moeda] + 1);
            }
        }
    }
    return dp[valor] == Inf ? -1 : dp[valor];
}`,
    },
    "dsu": {
        typescript: `class DSU {
    private pai: number[];
    private tamanho: number[];

    constructor(n: number) {
        this.pai = Array.from({ length: n }, (_, i) => i); // cada elemento é a própria raiz
        this.tamanho = new Array<number>(n).fill(1);
    }

    // Raiz do conjunto, com compressão de caminho
    find(x: number): number {
        if (this.pai[x] !== x) this.pai[x] = this.find(this.pai[x]);
        return this.pai[x];
    }

    // Une os conjuntos de a e b (a menor árvore vai para baixo da maior)
    union(a: number, b: number): boolean {
        let raizA = this.find(a);
        let raizB = this.find(b);
        if (raizA === raizB) return false; // já estavam juntos

        if (this.tamanho[raizA] < this.tamanho[raizB]) [raizA, raizB] = [raizB, raizA];
        this.pai[raizB] = raizA;
        this.tamanho[raizA] += this.tamanho[raizB];
        return true;
    }

    conectados(a: number, b: number): boolean {
        return this.find(a) === this.find(b);
    }
}

const dsu = new DSU(6);
dsu.union(0, 1);
dsu.union(1, 2);
dsu.union(3, 4);
console.log(dsu.conectados(0, 2)); // true
console.log(dsu.conectados(0, 3)); // false
dsu.union(2, 3);
console.log(dsu.conectados(0, 4)); // true`,
        python: `class DSU:
    def __init__(self, n):
        self.pai = list(range(n))  # cada elemento é a própria raiz
        self.tamanho = [1] * n

    # Raiz do conjunto, com compressão de caminho
    def find(self, x):
        if self.pai[x] != x:
            self.pai[x] = self.find(self.pai[x])
        return self.pai[x]

    # Une os conjuntos de a e b (a menor árvore vai para baixo da maior)
    def union(self, a, b):
        raiz_a, raiz_b = self.find(a), self.find(b)
        if raiz_a == raiz_b:
            return False  # já estavam juntos

        if self.tamanho[raiz_a] < self.tamanho[raiz_b]:
            raiz_a, raiz_b = raiz_b, raiz_a
        self.pai[raiz_b] = raiz_a
        self.tamanho[raiz_a] += self.tamanho[raiz_b]
        return True

    def conectados(self, a, b):
        return self.find(a) == self.find(b)


dsu = DSU(6)
dsu.union(0, 1)
dsu.union(1, 2)
dsu.union(3, 4)
print(dsu.conectados(0, 2))  # True
print(dsu.conectados(0, 3))  # False
dsu.union(2, 3)
print(dsu.conectados(0, 4))  # True`,
        cpp: `#include <iostream>
#include <numeric>
#include <utility>
#include <vector>
using namespace std;

class DSU {
    vector<int> pai, tamanho;

public:
    explicit DSU(int n) : pai(n), tamanho(n, 1) {
        iota(pai.begin(), pai.end(), 0); // cada elemento é a própria raiz
    }

    // Raiz do conjunto, com compressão de caminho
    int find(int x) {
        if (pai[x] != x) pai[x] = find(pai[x]);
        return pai[x];
    }

    // Une os conjuntos de a e b (a menor árvore vai para baixo da maior)
    // ("union" é palavra reservada em C++, por isso o nome unite)
    bool unite(int a, int b) {
        int raizA = find(a), raizB = find(b);
        if (raizA == raizB) return false; // já estavam juntos

        if (tamanho[raizA] < tamanho[raizB]) swap(raizA, raizB);
        pai[raizB] = raizA;
        tamanho[raizA] += tamanho[raizB];
        return true;
    }

    bool conectados(int a, int b) { return find(a) == find(b); }
};

int main() {
    DSU dsu(6);
    dsu.unite(0, 1);
    dsu.unite(1, 2);
    dsu.unite(3, 4);
    cout << dsu.conectados(0, 2) << endl; // 1 (true)
    cout << dsu.conectados(0, 3) << endl; // 0 (false)
    dsu.unite(2, 3);
    cout << dsu.conectados(0, 4) << endl; // 1 (true)
}`,
        csharp: `using System;

var dsu = new DSU(6);
dsu.Union(0, 1);
dsu.Union(1, 2);
dsu.Union(3, 4);
Console.WriteLine(dsu.Conectados(0, 2)); // True
Console.WriteLine(dsu.Conectados(0, 3)); // False
dsu.Union(2, 3);
Console.WriteLine(dsu.Conectados(0, 4)); // True

class DSU
{
    private readonly int[] _pai;
    private readonly int[] _tamanho;

    public DSU(int n)
    {
        _pai = new int[n];
        _tamanho = new int[n];
        for (int i = 0; i < n; i++)
        {
            _pai[i] = i; // cada elemento é a própria raiz
            _tamanho[i] = 1;
        }
    }

    // Raiz do conjunto, com compressão de caminho
    public int Find(int x)
    {
        if (_pai[x] != x) _pai[x] = Find(_pai[x]);
        return _pai[x];
    }

    // Une os conjuntos de a e b (a menor árvore vai para baixo da maior)
    public bool Union(int a, int b)
    {
        int raizA = Find(a), raizB = Find(b);
        if (raizA == raizB) return false; // já estavam juntos

        if (_tamanho[raizA] < _tamanho[raizB]) (raizA, raizB) = (raizB, raizA);
        _pai[raizB] = raizA;
        _tamanho[raizA] += _tamanho[raizB];
        return true;
    }

    public bool Conectados(int a, int b) => Find(a) == Find(b);
}`,
    },
    "segment-tree": {
        typescript: `class SegmentTree {
    private arvore: number[];
    private n: number;

    constructor(dados: number[]) {
        this.n = dados.length;
        this.arvore = new Array<number>(4 * this.n).fill(0);
        this.construir(dados, 1, 0, this.n - 1);
    }

    private construir(dados: number[], no: number, ini: number, fim: number): void {
        if (ini === fim) {
            this.arvore[no] = dados[ini];
            return;
        }
        const meio = Math.floor((ini + fim) / 2);
        this.construir(dados, 2 * no, ini, meio);
        this.construir(dados, 2 * no + 1, meio + 1, fim);
        this.arvore[no] = this.arvore[2 * no] + this.arvore[2 * no + 1];
    }

    // Soma do intervalo [l, r]: O(log n)
    consultar(l: number, r: number, no = 1, ini = 0, fim = this.n - 1): number {
        if (r < ini || fim < l) return 0;                  // fora da consulta
        if (l <= ini && fim <= r) return this.arvore[no];  // totalmente dentro
        const meio = Math.floor((ini + fim) / 2);
        return this.consultar(l, r, 2 * no, ini, meio) + this.consultar(l, r, 2 * no + 1, meio + 1, fim);
    }

    // Troca dados[i] por valor: O(log n)
    atualizar(i: number, valor: number, no = 1, ini = 0, fim = this.n - 1): void {
        if (ini === fim) {
            this.arvore[no] = valor;
            return;
        }
        const meio = Math.floor((ini + fim) / 2);
        if (i <= meio) this.atualizar(i, valor, 2 * no, ini, meio);
        else this.atualizar(i, valor, 2 * no + 1, meio + 1, fim);
        this.arvore[no] = this.arvore[2 * no] + this.arvore[2 * no + 1];
    }
}

const st = new SegmentTree([2, 1, 5, 3, 4, 2]);
console.log(st.consultar(1, 4)); // 13  (1 + 5 + 3 + 4)
st.atualizar(2, 10);
console.log(st.consultar(1, 4)); // 18`,
        python: `class SegmentTree:
    def __init__(self, dados):
        self.n = len(dados)
        self.arvore = [0] * (4 * self.n)
        self._construir(dados, 1, 0, self.n - 1)

    def _construir(self, dados, no, ini, fim):
        if ini == fim:
            self.arvore[no] = dados[ini]
            return
        meio = (ini + fim) // 2
        self._construir(dados, 2 * no, ini, meio)
        self._construir(dados, 2 * no + 1, meio + 1, fim)
        self.arvore[no] = self.arvore[2 * no] + self.arvore[2 * no + 1]

    # Soma do intervalo [l, r]: O(log n)
    def consultar(self, l, r, no=1, ini=0, fim=None):
        if fim is None:
            fim = self.n - 1
        if r < ini or fim < l:
            return 0                # fora da consulta
        if l <= ini and fim <= r:
            return self.arvore[no]  # totalmente dentro
        meio = (ini + fim) // 2
        return (self.consultar(l, r, 2 * no, ini, meio)
                + self.consultar(l, r, 2 * no + 1, meio + 1, fim))

    # Troca dados[i] por valor: O(log n)
    def atualizar(self, i, valor, no=1, ini=0, fim=None):
        if fim is None:
            fim = self.n - 1
        if ini == fim:
            self.arvore[no] = valor
            return
        meio = (ini + fim) // 2
        if i <= meio:
            self.atualizar(i, valor, 2 * no, ini, meio)
        else:
            self.atualizar(i, valor, 2 * no + 1, meio + 1, fim)
        self.arvore[no] = self.arvore[2 * no] + self.arvore[2 * no + 1]


st = SegmentTree([2, 1, 5, 3, 4, 2])
print(st.consultar(1, 4))  # 13  (1 + 5 + 3 + 4)
st.atualizar(2, 10)
print(st.consultar(1, 4))  # 18`,
        cpp: `#include <iostream>
#include <vector>
using namespace std;

class SegmentTree {
    int n;
    vector<int> arvore;

    void construir(const vector<int>& dados, int no, int ini, int fim) {
        if (ini == fim) {
            arvore[no] = dados[ini];
            return;
        }
        int meio = (ini + fim) / 2;
        construir(dados, 2 * no, ini, meio);
        construir(dados, 2 * no + 1, meio + 1, fim);
        arvore[no] = arvore[2 * no] + arvore[2 * no + 1];
    }

    int consultar(int l, int r, int no, int ini, int fim) const {
        if (r < ini || fim < l) return 0;            // fora da consulta
        if (l <= ini && fim <= r) return arvore[no]; // totalmente dentro
        int meio = (ini + fim) / 2;
        return consultar(l, r, 2 * no, ini, meio) + consultar(l, r, 2 * no + 1, meio + 1, fim);
    }

    void atualizar(int i, int valor, int no, int ini, int fim) {
        if (ini == fim) {
            arvore[no] = valor;
            return;
        }
        int meio = (ini + fim) / 2;
        if (i <= meio) atualizar(i, valor, 2 * no, ini, meio);
        else atualizar(i, valor, 2 * no + 1, meio + 1, fim);
        arvore[no] = arvore[2 * no] + arvore[2 * no + 1];
    }

public:
    explicit SegmentTree(const vector<int>& dados)
        : n(static_cast<int>(dados.size())), arvore(4 * dados.size(), 0) {
        construir(dados, 1, 0, n - 1);
    }

    // Soma do intervalo [l, r]: O(log n)
    int consultar(int l, int r) const { return consultar(l, r, 1, 0, n - 1); }

    // Troca dados[i] por valor: O(log n)
    void atualizar(int i, int valor) { atualizar(i, valor, 1, 0, n - 1); }
};

int main() {
    SegmentTree st({2, 1, 5, 3, 4, 2});
    cout << st.consultar(1, 4) << endl; // 13  (1 + 5 + 3 + 4)
    st.atualizar(2, 10);
    cout << st.consultar(1, 4) << endl; // 18
}`,
        csharp: `using System;

var st = new SegmentTree(new[] { 2, 1, 5, 3, 4, 2 });
Console.WriteLine(st.Consultar(1, 4)); // 13  (1 + 5 + 3 + 4)
st.Atualizar(2, 10);
Console.WriteLine(st.Consultar(1, 4)); // 18

class SegmentTree
{
    private readonly int _n;
    private readonly int[] _arvore;

    public SegmentTree(int[] dados)
    {
        _n = dados.Length;
        _arvore = new int[4 * _n];
        Construir(dados, 1, 0, _n - 1);
    }

    private void Construir(int[] dados, int no, int ini, int fim)
    {
        if (ini == fim)
        {
            _arvore[no] = dados[ini];
            return;
        }
        int meio = (ini + fim) / 2;
        Construir(dados, 2 * no, ini, meio);
        Construir(dados, 2 * no + 1, meio + 1, fim);
        _arvore[no] = _arvore[2 * no] + _arvore[2 * no + 1];
    }

    // Soma do intervalo [l, r]: O(log n)
    public int Consultar(int l, int r) => Consultar(l, r, 1, 0, _n - 1);

    private int Consultar(int l, int r, int no, int ini, int fim)
    {
        if (r < ini || fim < l) return 0;            // fora da consulta
        if (l <= ini && fim <= r) return _arvore[no]; // totalmente dentro
        int meio = (ini + fim) / 2;
        return Consultar(l, r, 2 * no, ini, meio) + Consultar(l, r, 2 * no + 1, meio + 1, fim);
    }

    // Troca dados[i] por valor: O(log n)
    public void Atualizar(int i, int valor) => Atualizar(i, valor, 1, 0, _n - 1);

    private void Atualizar(int i, int valor, int no, int ini, int fim)
    {
        if (ini == fim)
        {
            _arvore[no] = valor;
            return;
        }
        int meio = (ini + fim) / 2;
        if (i <= meio) Atualizar(i, valor, 2 * no, ini, meio);
        else Atualizar(i, valor, 2 * no + 1, meio + 1, fim);
        _arvore[no] = _arvore[2 * no] + _arvore[2 * no + 1];
    }
}`,
    },
    "fenwick-tree": {
        typescript: `class Fenwick {
    private arvore: number[];

    constructor(private n: number) {
        this.arvore = new Array<number>(n + 1).fill(0); // índices de 1 a n
    }

    // Soma v na posição i (1-indexada): O(log n)
    atualizar(i: number, v: number): void {
        for (; i <= this.n; i += i & -i) this.arvore[i] += v;
    }

    // Soma dos elementos de 1 até i: O(log n)
    prefixo(i: number): number {
        let soma = 0;
        for (; i > 0; i -= i & -i) soma += this.arvore[i];
        return soma;
    }

    // Soma do intervalo [l, r]
    intervalo(l: number, r: number): number {
        return this.prefixo(r) - this.prefixo(l - 1);
    }
}

const dados = [3, 2, 5, 1, 4, 6];
const bit = new Fenwick(dados.length);
dados.forEach((valor, i) => bit.atualizar(i + 1, valor));

console.log(bit.prefixo(4));      // 11  (3 + 2 + 5 + 1)
console.log(bit.intervalo(2, 5)); // 12  (2 + 5 + 1 + 4)
bit.atualizar(3, 10);             // soma 10 na posição 3
console.log(bit.intervalo(2, 5)); // 22`,
        python: `class Fenwick:
    def __init__(self, n):
        self.n = n
        self.arvore = [0] * (n + 1)  # índices de 1 a n

    # Soma v na posição i (1-indexada): O(log n)
    def atualizar(self, i, v):
        while i <= self.n:
            self.arvore[i] += v
            i += i & -i

    # Soma dos elementos de 1 até i: O(log n)
    def prefixo(self, i):
        soma = 0
        while i > 0:
            soma += self.arvore[i]
            i -= i & -i
        return soma

    # Soma do intervalo [l, r]
    def intervalo(self, l, r):
        return self.prefixo(r) - self.prefixo(l - 1)


dados = [3, 2, 5, 1, 4, 6]
bit = Fenwick(len(dados))
for i, valor in enumerate(dados):
    bit.atualizar(i + 1, valor)

print(bit.prefixo(4))       # 11  (3 + 2 + 5 + 1)
print(bit.intervalo(2, 5))  # 12  (2 + 5 + 1 + 4)
bit.atualizar(3, 10)        # soma 10 na posição 3
print(bit.intervalo(2, 5))  # 22`,
        cpp: `#include <iostream>
#include <vector>
using namespace std;

class Fenwick {
    int n;
    vector<int> arvore;

public:
    explicit Fenwick(int n) : n(n), arvore(n + 1, 0) {} // índices de 1 a n

    // Soma v na posição i (1-indexada): O(log n)
    void atualizar(int i, int v) {
        for (; i <= n; i += i & -i) arvore[i] += v;
    }

    // Soma dos elementos de 1 até i: O(log n)
    int prefixo(int i) const {
        int soma = 0;
        for (; i > 0; i -= i & -i) soma += arvore[i];
        return soma;
    }

    // Soma do intervalo [l, r]
    int intervalo(int l, int r) const { return prefixo(r) - prefixo(l - 1); }
};

int main() {
    vector<int> dados = {3, 2, 5, 1, 4, 6};
    Fenwick bit(static_cast<int>(dados.size()));
    for (size_t i = 0; i < dados.size(); i++) bit.atualizar(static_cast<int>(i) + 1, dados[i]);

    cout << bit.prefixo(4) << endl;      // 11  (3 + 2 + 5 + 1)
    cout << bit.intervalo(2, 5) << endl; // 12  (2 + 5 + 1 + 4)
    bit.atualizar(3, 10);                // soma 10 na posição 3
    cout << bit.intervalo(2, 5) << endl; // 22
}`,
        csharp: `using System;

var dados = new[] { 3, 2, 5, 1, 4, 6 };
var bit = new Fenwick(dados.Length);
for (int i = 0; i < dados.Length; i++) bit.Atualizar(i + 1, dados[i]);

Console.WriteLine(bit.Prefixo(4));      // 11  (3 + 2 + 5 + 1)
Console.WriteLine(bit.Intervalo(2, 5)); // 12  (2 + 5 + 1 + 4)
bit.Atualizar(3, 10);                   // soma 10 na posição 3
Console.WriteLine(bit.Intervalo(2, 5)); // 22

class Fenwick
{
    private readonly int _n;
    private readonly int[] _arvore;

    public Fenwick(int n)
    {
        _n = n;
        _arvore = new int[n + 1]; // índices de 1 a n
    }

    // Soma v na posição i (1-indexada): O(log n)
    public void Atualizar(int i, int v)
    {
        for (; i <= _n; i += i & -i) _arvore[i] += v;
    }

    // Soma dos elementos de 1 até i: O(log n)
    public int Prefixo(int i)
    {
        int soma = 0;
        for (; i > 0; i -= i & -i) soma += _arvore[i];
        return soma;
    }

    // Soma do intervalo [l, r]
    public int Intervalo(int l, int r) => Prefixo(r) - Prefixo(l - 1);
}`,
    },
    "sparse-table": {
        typescript: `class SparseTable {
    private tabela: number[][];
    private log: number[];

    constructor(dados: number[]) {
        const n = dados.length;
        this.log = new Array<number>(n + 1).fill(0);
        for (let i = 2; i <= n; i++) this.log[i] = this.log[Math.floor(i / 2)] + 1;

        this.tabela = [dados.slice()]; // nível 0: blocos de tamanho 1
        for (let k = 1; (1 << k) <= n; k++) {
            const anterior = this.tabela[k - 1];
            const nivel: number[] = [];
            for (let i = 0; i + (1 << k) <= n; i++) {
                nivel.push(Math.min(anterior[i], anterior[i + (1 << (k - 1))]));
            }
            this.tabela.push(nivel);
        }
    }

    // Menor valor em [l, r] em O(1): dois blocos que se sobrepõem
    minimo(l: number, r: number): number {
        const k = this.log[r - l + 1];
        return Math.min(this.tabela[k][l], this.tabela[k][r - (1 << k) + 1]);
    }
}

const tabela = new SparseTable([5, 2, 4, 7, 1, 3, 6, 2]);
console.log(tabela.minimo(0, 3)); // 2
console.log(tabela.minimo(2, 6)); // 1
console.log(tabela.minimo(5, 7)); // 2`,
        python: `class SparseTable:
    def __init__(self, dados):
        n = len(dados)
        self.log = [0] * (n + 1)
        for i in range(2, n + 1):
            self.log[i] = self.log[i // 2] + 1

        self.tabela = [list(dados)]  # nível 0: blocos de tamanho 1
        k = 1
        while (1 << k) <= n:
            anterior = self.tabela[k - 1]
            nivel = [min(anterior[i], anterior[i + (1 << (k - 1))])
                     for i in range(n - (1 << k) + 1)]
            self.tabela.append(nivel)
            k += 1

    # Menor valor em [l, r] em O(1): dois blocos que se sobrepõem
    def minimo(self, l, r):
        k = self.log[r - l + 1]
        return min(self.tabela[k][l], self.tabela[k][r - (1 << k) + 1])


tabela = SparseTable([5, 2, 4, 7, 1, 3, 6, 2])
print(tabela.minimo(0, 3))  # 2
print(tabela.minimo(2, 6))  # 1
print(tabela.minimo(5, 7))  # 2`,
        cpp: `#include <algorithm>
#include <iostream>
#include <vector>
using namespace std;

class SparseTable {
    vector<vector<int>> tabela;
    vector<int> lg;

public:
    explicit SparseTable(const vector<int>& dados) {
        int n = static_cast<int>(dados.size());
        lg.assign(n + 1, 0);
        for (int i = 2; i <= n; i++) lg[i] = lg[i / 2] + 1;

        tabela.push_back(dados); // nível 0: blocos de tamanho 1
        for (int k = 1; (1 << k) <= n; k++) {
            vector<int> nivel;
            for (int i = 0; i + (1 << k) <= n; i++) {
                nivel.push_back(min(tabela[k - 1][i], tabela[k - 1][i + (1 << (k - 1))]));
            }
            tabela.push_back(nivel);
        }
    }

    // Menor valor em [l, r] em O(1): dois blocos que se sobrepõem
    int minimo(int l, int r) const {
        int k = lg[r - l + 1];
        return min(tabela[k][l], tabela[k][r - (1 << k) + 1]);
    }
};

int main() {
    SparseTable tabela({5, 2, 4, 7, 1, 3, 6, 2});
    cout << tabela.minimo(0, 3) << endl; // 2
    cout << tabela.minimo(2, 6) << endl; // 1
    cout << tabela.minimo(5, 7) << endl; // 2
}`,
        csharp: `using System;
using System.Collections.Generic;

var tabela = new SparseTable(new[] { 5, 2, 4, 7, 1, 3, 6, 2 });
Console.WriteLine(tabela.Minimo(0, 3)); // 2
Console.WriteLine(tabela.Minimo(2, 6)); // 1
Console.WriteLine(tabela.Minimo(5, 7)); // 2

class SparseTable
{
    private readonly List<int[]> _tabela = new();
    private readonly int[] _log;

    public SparseTable(int[] dados)
    {
        int n = dados.Length;
        _log = new int[n + 1];
        for (int i = 2; i <= n; i++) _log[i] = _log[i / 2] + 1;

        _tabela.Add((int[])dados.Clone()); // nível 0: blocos de tamanho 1
        for (int k = 1; (1 << k) <= n; k++)
        {
            var anterior = _tabela[k - 1];
            var nivel = new int[n - (1 << k) + 1];
            for (int i = 0; i < nivel.Length; i++)
            {
                nivel[i] = Math.Min(anterior[i], anterior[i + (1 << (k - 1))]);
            }
            _tabela.Add(nivel);
        }
    }

    // Menor valor em [l, r] em O(1): dois blocos que se sobrepõem
    public int Minimo(int l, int r)
    {
        int k = _log[r - l + 1];
        return Math.Min(_tabela[k][l], _tabela[k][r - (1 << k) + 1]);
    }
}`,
    },
    "dijkstra": {
        typescript: `type Grafo = Map<string, [string, number][]>; // vizinho e peso

function dijkstra(grafo: Grafo, origem: string): Map<string, number> {
    const dist = new Map<string, number>();
    for (const v of grafo.keys()) dist.set(v, Infinity);
    dist.set(origem, 0);

    const pendentes = new Set(grafo.keys());
    while (pendentes.size > 0) {
        // Escolhe o pendente com a menor distância (com um heap isso custa O(log V))
        let atual = "";
        let melhor = Infinity;
        for (const v of pendentes) {
            if (dist.get(v)! <= melhor) {
                melhor = dist.get(v)!;
                atual = v;
            }
        }
        if (melhor === Infinity) break; // o resto é inalcançável
        pendentes.delete(atual);

        for (const [vizinho, peso] of grafo.get(atual)!) {
            if (melhor + peso < dist.get(vizinho)!) {
                dist.set(vizinho, melhor + peso); // relaxamento
            }
        }
    }
    return dist;
}

const grafo: Grafo = new Map();
const ligar = (a: string, b: string, peso: number) => {
    if (!grafo.has(a)) grafo.set(a, []);
    if (!grafo.has(b)) grafo.set(b, []);
    grafo.get(a)!.push([b, peso]);
    grafo.get(b)!.push([a, peso]);
};
ligar("A", "B", 7); ligar("A", "C", 9); ligar("A", "F", 14);
ligar("B", "C", 10); ligar("B", "D", 15); ligar("C", "D", 11);
ligar("C", "F", 2); ligar("D", "E", 6); ligar("E", "F", 9);

const dist = dijkstra(grafo, "A");
console.log("ABCDEF".split("").map((v) => \`\${v}=\${dist.get(v)}\`).join(" ")); // A=0 B=7 C=9 D=20 E=20 F=11`,
        python: `import heapq


def dijkstra(grafo, origem):
    dist = {v: float("inf") for v in grafo}
    dist[origem] = 0
    fila = [(0, origem)]  # (distância, vértice)

    while fila:
        d, atual = heapq.heappop(fila)
        if d > dist[atual]:
            continue  # entrada antiga: já achamos um caminho melhor

        for vizinho, peso in grafo[atual]:
            if d + peso < dist[vizinho]:
                dist[vizinho] = d + peso  # relaxamento
                heapq.heappush(fila, (dist[vizinho], vizinho))
    return dist


grafo = {v: [] for v in "ABCDEF"}


def ligar(a, b, peso):
    grafo[a].append((b, peso))
    grafo[b].append((a, peso))


ligar("A", "B", 7); ligar("A", "C", 9); ligar("A", "F", 14)
ligar("B", "C", 10); ligar("B", "D", 15); ligar("C", "D", 11)
ligar("C", "F", 2); ligar("D", "E", 6); ligar("E", "F", 9)

dist = dijkstra(grafo, "A")
print(" ".join(f"{v}={dist[v]}" for v in "ABCDEF"))  # A=0 B=7 C=9 D=20 E=20 F=11`,
        cpp: `#include <functional>
#include <iostream>
#include <limits>
#include <queue>
#include <string>
#include <unordered_map>
#include <utility>
#include <vector>
using namespace std;

using Grafo = unordered_map<string, vector<pair<string, int>>>; // vizinho e peso

unordered_map<string, int> dijkstra(const Grafo& grafo, const string& origem) {
    const int INF = numeric_limits<int>::max();
    unordered_map<string, int> dist;
    for (const auto& par : grafo) dist[par.first] = INF;
    dist[origem] = 0;

    using Par = pair<int, string>; // (distância, vértice)
    priority_queue<Par, vector<Par>, greater<Par>> fila;
    fila.push({0, origem});

    while (!fila.empty()) {
        auto [d, atual] = fila.top();
        fila.pop();
        if (d > dist[atual]) continue; // entrada antiga: já achamos um caminho melhor

        for (const auto& [vizinho, peso] : grafo.at(atual)) {
            if (d + peso < dist[vizinho]) {
                dist[vizinho] = d + peso; // relaxamento
                fila.push({dist[vizinho], vizinho});
            }
        }
    }
    return dist;
}

int main() {
    Grafo grafo;
    auto ligar = [&](const string& a, const string& b, int peso) {
        grafo[a].push_back({b, peso});
        grafo[b].push_back({a, peso});
    };
    ligar("A", "B", 7); ligar("A", "C", 9); ligar("A", "F", 14);
    ligar("B", "C", 10); ligar("B", "D", 15); ligar("C", "D", 11);
    ligar("C", "F", 2); ligar("D", "E", 6); ligar("E", "F", 9);

    auto dist = dijkstra(grafo, "A");
    for (char v : string("ABCDEF")) cout << v << "=" << dist[string(1, v)] << " ";
    cout << endl; // A=0 B=7 C=9 D=20 E=20 F=11
}`,
        csharp: `using System;
using System.Collections.Generic;
using System.Linq;

var grafo = new Dictionary<string, List<(string Vizinho, int Peso)>>();
void Ligar(string a, string b, int peso)
{
    if (!grafo.ContainsKey(a)) grafo[a] = new();
    if (!grafo.ContainsKey(b)) grafo[b] = new();
    grafo[a].Add((b, peso));
    grafo[b].Add((a, peso));
}
Ligar("A", "B", 7); Ligar("A", "C", 9); Ligar("A", "F", 14);
Ligar("B", "C", 10); Ligar("B", "D", 15); Ligar("C", "D", 11);
Ligar("C", "F", 2); Ligar("D", "E", 6); Ligar("E", "F", 9);

var dist = Dijkstra(grafo, "A");
Console.WriteLine(string.Join(" ", "ABCDEF".Select(v => $"{v}={dist[v.ToString()]}"))); // A=0 B=7 C=9 D=20 E=20 F=11

static Dictionary<string, int> Dijkstra(Dictionary<string, List<(string Vizinho, int Peso)>> grafo, string origem)
{
    var dist = grafo.Keys.ToDictionary(v => v, _ => int.MaxValue);
    dist[origem] = 0;

    var fila = new PriorityQueue<string, int>();
    fila.Enqueue(origem, 0);

    while (fila.TryDequeue(out var atual, out var d))
    {
        if (d > dist[atual]) continue; // entrada antiga: já achamos um caminho melhor

        foreach (var (vizinho, peso) in grafo[atual])
        {
            if (d + peso < dist[vizinho])
            {
                dist[vizinho] = d + peso; // relaxamento
                fila.Enqueue(vizinho, dist[vizinho]);
            }
        }
    }
    return dist;
}`,
    },
    "kruskal": {
        typescript: `type Aresta = [string, string, number]; // [a, b, peso]

function kruskal(vertices: string[], arestas: Aresta[]): Aresta[] {
    const pai = new Map<string, string>(vertices.map((v): [string, string] => [v, v]));
    const raiz = (x: string): string => {
        if (pai.get(x) !== x) pai.set(x, raiz(pai.get(x)!)); // compressão de caminho
        return pai.get(x)!;
    };

    const arvore: Aresta[] = [];
    for (const [a, b, peso] of [...arestas].sort((x, y) => x[2] - y[2])) { // menores primeiro
        const raizA = raiz(a);
        const raizB = raiz(b);
        if (raizA !== raizB) { // não forma ciclo
            pai.set(raizA, raizB);
            arvore.push([a, b, peso]);
        }
    }
    return arvore;
}

const arestas: Aresta[] = [
    ["A", "B", 7], ["A", "C", 9], ["A", "F", 14], ["B", "C", 10], ["B", "D", 15],
    ["C", "D", 11], ["C", "F", 2], ["D", "E", 6], ["E", "F", 9],
];
const arvore = kruskal(["A", "B", "C", "D", "E", "F"], arestas);
console.log(arvore.map(([a, b]) => a + b).join(" "));      // CF DE AB AC EF
console.log(arvore.reduce((soma, [, , peso]) => soma + peso, 0)); // 33`,
        python: `def kruskal(vertices, arestas):
    pai = {v: v for v in vertices}

    def raiz(x):
        if pai[x] != x:
            pai[x] = raiz(pai[x])  # compressão de caminho
        return pai[x]

    arvore = []
    for a, b, peso in sorted(arestas, key=lambda e: e[2]):  # menores primeiro
        raiz_a, raiz_b = raiz(a), raiz(b)
        if raiz_a != raiz_b:  # não forma ciclo
            pai[raiz_a] = raiz_b
            arvore.append((a, b, peso))
    return arvore


arestas = [
    ("A", "B", 7), ("A", "C", 9), ("A", "F", 14), ("B", "C", 10), ("B", "D", 15),
    ("C", "D", 11), ("C", "F", 2), ("D", "E", 6), ("E", "F", 9),
]
arvore = kruskal("ABCDEF", arestas)
print(" ".join(a + b for a, b, _ in arvore))  # CF DE AB AC EF
print(sum(peso for _, _, peso in arvore))     # 33`,
        cpp: `#include <algorithm>
#include <iostream>
#include <numeric>
#include <tuple>
#include <vector>
using namespace std;

struct Aresta {
    int a, b, peso;
};

int raiz(vector<int>& pai, int x) {
    if (pai[x] != x) pai[x] = raiz(pai, pai[x]); // compressão de caminho
    return pai[x];
}

vector<Aresta> kruskal(int n, vector<Aresta> arestas) {
    vector<int> pai(n);
    iota(pai.begin(), pai.end(), 0);

    // menores primeiro (stable_sort mantém a ordem original nos empates)
    stable_sort(arestas.begin(), arestas.end(),
                [](const Aresta& x, const Aresta& y) { return x.peso < y.peso; });

    vector<Aresta> arvore;
    for (const Aresta& e : arestas) {
        int raizA = raiz(pai, e.a), raizB = raiz(pai, e.b);
        if (raizA != raizB) { // não forma ciclo
            pai[raizA] = raizB;
            arvore.push_back(e);
        }
    }
    return arvore;
}

int main() {
    // vértices A..F = 0..5
    vector<Aresta> arestas = {
        {0, 1, 7}, {0, 2, 9}, {0, 5, 14}, {1, 2, 10}, {1, 3, 15},
        {2, 3, 11}, {2, 5, 2}, {3, 4, 6}, {4, 5, 9},
    };
    vector<Aresta> arvore = kruskal(6, arestas);

    int total = 0;
    for (const Aresta& e : arvore) {
        cout << char('A' + e.a) << char('A' + e.b) << " "; // CF DE AB AC EF
        total += e.peso;
    }
    cout << endl << total << endl; // 33
}`,
        csharp: `using System;
using System.Linq;

// vértices A..F = 0..5
var arestas = new (int A, int B, int Peso)[]
{
    (0, 1, 7), (0, 2, 9), (0, 5, 14), (1, 2, 10), (1, 3, 15),
    (2, 3, 11), (2, 5, 2), (3, 4, 6), (4, 5, 9),
};
var arvore = Kruskal(6, arestas);

Console.WriteLine(string.Join(" ", arvore.Select(e => $"{(char)('A' + e.A)}{(char)('A' + e.B)}"))); // CF DE AB AC EF
Console.WriteLine(arvore.Sum(e => e.Peso)); // 33

static (int A, int B, int Peso)[] Kruskal(int n, (int A, int B, int Peso)[] arestas)
{
    var pai = Enumerable.Range(0, n).ToArray();

    int Raiz(int x)
    {
        if (pai[x] != x) pai[x] = Raiz(pai[x]); // compressão de caminho
        return pai[x];
    }

    var arvore = new System.Collections.Generic.List<(int A, int B, int Peso)>();
    foreach (var e in arestas.OrderBy(e => e.Peso)) // menores primeiro (OrderBy é estável)
    {
        int raizA = Raiz(e.A), raizB = Raiz(e.B);
        if (raizA != raizB) // não forma ciclo
        {
            pai[raizA] = raizB;
            arvore.Add(e);
        }
    }
    return arvore.ToArray();
}`,
    },
    "prim": {
        typescript: `type Grafo = Map<string, [string, number][]>; // vizinho e peso
type Aresta = [string, string, number];

// Versão simples O(V · E); com uma fila de prioridade (heap) cai para O(E log V)
function prim(grafo: Grafo, inicio: string): Aresta[] {
    const naArvore = new Set<string>([inicio]);
    const arvore: Aresta[] = [];

    while (naArvore.size < grafo.size) {
        let melhor: Aresta | null = null;
        for (const a of naArvore) {
            for (const [b, peso] of grafo.get(a)!) {
                if (!naArvore.has(b) && (melhor === null || peso < melhor[2])) melhor = [a, b, peso];
            }
        }
        if (melhor === null) break; // grafo desconexo
        naArvore.add(melhor[1]);
        arvore.push(melhor);
    }
    return arvore;
}

const grafo: Grafo = new Map();
const ligar = (a: string, b: string, peso: number) => {
    if (!grafo.has(a)) grafo.set(a, []);
    if (!grafo.has(b)) grafo.set(b, []);
    grafo.get(a)!.push([b, peso]);
    grafo.get(b)!.push([a, peso]);
};
ligar("A", "B", 7); ligar("A", "C", 9); ligar("A", "F", 14);
ligar("B", "C", 10); ligar("B", "D", 15); ligar("C", "D", 11);
ligar("C", "F", 2); ligar("D", "E", 6); ligar("E", "F", 9);

const arvore = prim(grafo, "A");
console.log(arvore.map(([a, b]) => a + b).join(" "));      // AB AC CF FE ED
console.log(arvore.reduce((soma, [, , peso]) => soma + peso, 0)); // 33`,
        python: `import heapq


def prim(grafo, inicio):
    na_arvore = {inicio}
    arvore = []
    fila = [(peso, inicio, b) for b, peso in grafo[inicio]]  # arestas candidatas
    heapq.heapify(fila)

    while fila and len(na_arvore) < len(grafo):
        peso, a, b = heapq.heappop(fila)
        if b in na_arvore:
            continue  # essa aresta já não leva a um vértice novo
        na_arvore.add(b)
        arvore.append((a, b, peso))
        for c, p in grafo[b]:
            if c not in na_arvore:
                heapq.heappush(fila, (p, b, c))
    return arvore


grafo = {v: [] for v in "ABCDEF"}


def ligar(a, b, peso):
    grafo[a].append((b, peso))
    grafo[b].append((a, peso))


ligar("A", "B", 7); ligar("A", "C", 9); ligar("A", "F", 14)
ligar("B", "C", 10); ligar("B", "D", 15); ligar("C", "D", 11)
ligar("C", "F", 2); ligar("D", "E", 6); ligar("E", "F", 9)

arvore = prim(grafo, "A")
print(" ".join(a + b for a, b, _ in arvore))  # AB AC CF FE ED
print(sum(peso for _, _, peso in arvore))     # 33`,
        cpp: `#include <functional>
#include <iostream>
#include <queue>
#include <string>
#include <tuple>
#include <unordered_map>
#include <unordered_set>
#include <utility>
#include <vector>
using namespace std;

using Grafo = unordered_map<string, vector<pair<string, int>>>; // vizinho e peso
using Aresta = tuple<int, string, string>;                       // (peso, a, b)

vector<Aresta> prim(const Grafo& grafo, const string& inicio) {
    unordered_set<string> naArvore = {inicio};
    vector<Aresta> arvore;
    priority_queue<Aresta, vector<Aresta>, greater<Aresta>> fila; // arestas candidatas
    for (const auto& [b, peso] : grafo.at(inicio)) fila.push({peso, inicio, b});

    while (!fila.empty() && naArvore.size() < grafo.size()) {
        auto [peso, a, b] = fila.top();
        fila.pop();
        if (naArvore.count(b)) continue; // essa aresta já não leva a um vértice novo
        naArvore.insert(b);
        arvore.push_back({peso, a, b});
        for (const auto& [c, p] : grafo.at(b)) {
            if (!naArvore.count(c)) fila.push({p, b, c});
        }
    }
    return arvore;
}

int main() {
    Grafo grafo;
    auto ligar = [&](const string& a, const string& b, int peso) {
        grafo[a].push_back({b, peso});
        grafo[b].push_back({a, peso});
    };
    ligar("A", "B", 7); ligar("A", "C", 9); ligar("A", "F", 14);
    ligar("B", "C", 10); ligar("B", "D", 15); ligar("C", "D", 11);
    ligar("C", "F", 2); ligar("D", "E", 6); ligar("E", "F", 9);

    int total = 0;
    for (const auto& [peso, a, b] : prim(grafo, "A")) {
        cout << a << b << " "; // AB AC CF FE ED
        total += peso;
    }
    cout << endl << total << endl; // 33
}`,
        csharp: `using System;
using System.Collections.Generic;
using System.Linq;

var grafo = new Dictionary<string, List<(string Vizinho, int Peso)>>();
void Ligar(string a, string b, int peso)
{
    if (!grafo.ContainsKey(a)) grafo[a] = new();
    if (!grafo.ContainsKey(b)) grafo[b] = new();
    grafo[a].Add((b, peso));
    grafo[b].Add((a, peso));
}
Ligar("A", "B", 7); Ligar("A", "C", 9); Ligar("A", "F", 14);
Ligar("B", "C", 10); Ligar("B", "D", 15); Ligar("C", "D", 11);
Ligar("C", "F", 2); Ligar("D", "E", 6); Ligar("E", "F", 9);

var arvore = Prim(grafo, "A");
Console.WriteLine(string.Join(" ", arvore.Select(e => e.A + e.B))); // AB AC CF FE ED
Console.WriteLine(arvore.Sum(e => e.Peso));                        // 33

static List<(string A, string B, int Peso)> Prim(Dictionary<string, List<(string Vizinho, int Peso)>> grafo, string inicio)
{
    var naArvore = new HashSet<string> { inicio };
    var arvore = new List<(string A, string B, int Peso)>();
    var fila = new PriorityQueue<(string A, string B, int Peso), int>(); // arestas candidatas
    foreach (var (b, peso) in grafo[inicio]) fila.Enqueue((inicio, b, peso), peso);

    while (fila.Count > 0 && naArvore.Count < grafo.Count)
    {
        var (a, bAtual, pesoAtual) = fila.Dequeue();
        if (naArvore.Contains(bAtual)) continue; // essa aresta já não leva a um vértice novo
        naArvore.Add(bAtual);
        arvore.Add((a, bAtual, pesoAtual));
        foreach (var (c, p) in grafo[bAtual])
        {
            if (!naArvore.Contains(c)) fila.Enqueue((bAtual, c, p), p);
        }
    }
    return arvore;
}`,
    },
    "topological-sort": {
        typescript: `function ordenacaoTopologica(grafo: Map<string, string[]>): string[] | null {
    const grauEntrada = new Map<string, number>();
    for (const v of grafo.keys()) grauEntrada.set(v, 0);
    for (const destinos of grafo.values()) {
        for (const d of destinos) grauEntrada.set(d, grauEntrada.get(d)! + 1);
    }

    // Começa pelos vértices que não dependem de ninguém
    const fila = [...grauEntrada].filter(([, grau]) => grau === 0).map(([v]) => v);
    const ordem: string[] = [];

    for (let i = 0; i < fila.length; i++) {
        const atual = fila[i];
        ordem.push(atual);
        for (const destino of grafo.get(atual)!) {
            grauEntrada.set(destino, grauEntrada.get(destino)! - 1);
            if (grauEntrada.get(destino) === 0) fila.push(destino);
        }
    }
    return ordem.length === grafo.size ? ordem : null; // null = existe ciclo
}

const dag = new Map([
    ["A", ["B", "C"]], ["B", ["D"]], ["C", ["D"]],
    ["D", ["E"]], ["E", []], ["F", ["C"]],
]);
console.log(ordenacaoTopologica(dag)); // ["A", "F", "B", "C", "D", "E"]

const comCiclo = new Map([["A", ["B"]], ["B", ["C"]], ["C", ["A"]]]);
console.log(ordenacaoTopologica(comCiclo)); // null`,
        python: `from collections import deque


def ordenacao_topologica(grafo):
    grau_entrada = {v: 0 for v in grafo}
    for destinos in grafo.values():
        for d in destinos:
            grau_entrada[d] += 1

    # Começa pelos vértices que não dependem de ninguém
    fila = deque(v for v, grau in grau_entrada.items() if grau == 0)
    ordem = []

    while fila:
        atual = fila.popleft()
        ordem.append(atual)
        for destino in grafo[atual]:
            grau_entrada[destino] -= 1
            if grau_entrada[destino] == 0:
                fila.append(destino)
    return ordem if len(ordem) == len(grafo) else None  # None = existe ciclo


dag = {"A": ["B", "C"], "B": ["D"], "C": ["D"], "D": ["E"], "E": [], "F": ["C"]}
print(ordenacao_topologica(dag))  # ['A', 'F', 'B', 'C', 'D', 'E']

com_ciclo = {"A": ["B"], "B": ["C"], "C": ["A"]}
print(ordenacao_topologica(com_ciclo))  # None`,
        cpp: `#include <iostream>
#include <map>
#include <optional>
#include <queue>
#include <string>
#include <vector>
using namespace std;

using Grafo = map<string, vector<string>>;

optional<vector<string>> ordenacaoTopologica(const Grafo& grafo) {
    map<string, int> grauEntrada;
    for (const auto& [v, _] : grafo) grauEntrada[v] = 0;
    for (const auto& [v, destinos] : grafo) {
        for (const string& d : destinos) grauEntrada[d]++;
    }

    // Começa pelos vértices que não dependem de ninguém
    queue<string> fila;
    for (const auto& [v, grau] : grauEntrada) {
        if (grau == 0) fila.push(v);
    }
    vector<string> ordem;

    while (!fila.empty()) {
        string atual = fila.front();
        fila.pop();
        ordem.push_back(atual);
        for (const string& destino : grafo.at(atual)) {
            if (--grauEntrada[destino] == 0) fila.push(destino);
        }
    }
    if (ordem.size() != grafo.size()) return nullopt; // existe ciclo
    return ordem;
}

int main() {
    Grafo dag = {
        {"A", {"B", "C"}}, {"B", {"D"}}, {"C", {"D"}},
        {"D", {"E"}}, {"E", {}}, {"F", {"C"}},
    };
    auto ordem = ordenacaoTopologica(dag); // guarda o optional antes de percorrer
    for (const string& v : *ordem) cout << v << " "; // A F B C D E
    cout << endl;

    Grafo comCiclo = {{"A", {"B"}}, {"B", {"C"}}, {"C", {"A"}}};
    cout << ordenacaoTopologica(comCiclo).has_value() << endl; // 0 (existe ciclo)
}`,
        csharp: `using System;
using System.Collections.Generic;
using System.Linq;

var dag = new Dictionary<string, List<string>>
{
    ["A"] = new() { "B", "C" }, ["B"] = new() { "D" }, ["C"] = new() { "D" },
    ["D"] = new() { "E" }, ["E"] = new(), ["F"] = new() { "C" },
};
Console.WriteLine(string.Join(" ", OrdenacaoTopologica(dag)!)); // A F B C D E

var comCiclo = new Dictionary<string, List<string>>
{
    ["A"] = new() { "B" }, ["B"] = new() { "C" }, ["C"] = new() { "A" },
};
Console.WriteLine(OrdenacaoTopologica(comCiclo) == null); // True (existe ciclo)

static List<string>? OrdenacaoTopologica(Dictionary<string, List<string>> grafo)
{
    var grauEntrada = grafo.Keys.ToDictionary(v => v, _ => 0);
    foreach (var destinos in grafo.Values)
    {
        foreach (var d in destinos) grauEntrada[d]++;
    }

    // Começa pelos vértices que não dependem de ninguém
    var fila = new Queue<string>(grauEntrada.Where(p => p.Value == 0).Select(p => p.Key));
    var ordem = new List<string>();

    while (fila.Count > 0)
    {
        var atual = fila.Dequeue();
        ordem.Add(atual);
        foreach (var destino in grafo[atual])
        {
            if (--grauEntrada[destino] == 0) fila.Enqueue(destino);
        }
    }
    return ordem.Count == grafo.Count ? ordem : null; // null = existe ciclo
}`,
    },
    "bitmask-dp": {
        typescript: `// Menor custo para atribuir cada trabalhador a uma tarefa diferente
function menorCustoAtribuicao(custo: number[][]): number {
    const n = custo.length;
    const dp: number[] = new Array<number>(1 << n).fill(Infinity);
    dp[0] = 0; // nenhuma tarefa atribuída

    for (let mascara = 1; mascara < (1 << n); mascara++) {
        const trabalhador = contarBits(mascara) - 1; // quem recebe a última tarefa da máscara
        for (let tarefa = 0; tarefa < n; tarefa++) {
            if (mascara & (1 << tarefa)) { // a tarefa está na máscara?
                const anterior = mascara ^ (1 << tarefa); // desliga o bit dela
                dp[mascara] = Math.min(dp[mascara], dp[anterior] + custo[trabalhador][tarefa]);
            }
        }
    }
    return dp[(1 << n) - 1]; // todas as tarefas atribuídas
}

function contarBits(x: number): number {
    let total = 0;
    for (; x > 0; x >>= 1) total += x & 1;
    return total;
}

const custo = [
    [9, 2, 7],
    [6, 4, 3],
    [5, 8, 1],
];
console.log(menorCustoAtribuicao(custo)); // 9  (2 + 6 + 1)`,
        python: `# Menor custo para atribuir cada trabalhador a uma tarefa diferente
def menor_custo_atribuicao(custo):
    n = len(custo)
    dp = [float("inf")] * (1 << n)
    dp[0] = 0  # nenhuma tarefa atribuída

    for mascara in range(1, 1 << n):
        trabalhador = bin(mascara).count("1") - 1  # quem recebe a última tarefa da máscara
        for tarefa in range(n):
            if mascara & (1 << tarefa):             # a tarefa está na máscara?
                anterior = mascara ^ (1 << tarefa)  # desliga o bit dela
                dp[mascara] = min(dp[mascara], dp[anterior] + custo[trabalhador][tarefa])
    return dp[(1 << n) - 1]  # todas as tarefas atribuídas


custo = [
    [9, 2, 7],
    [6, 4, 3],
    [5, 8, 1],
]
print(menor_custo_atribuicao(custo))  # 9  (2 + 6 + 1)`,
        cpp: `#include <algorithm>
#include <bitset>
#include <iostream>
#include <vector>
using namespace std;

// Menor custo para atribuir cada trabalhador a uma tarefa diferente
int menorCustoAtribuicao(const vector<vector<int>>& custo) {
    int n = static_cast<int>(custo.size());
    const int INF = 1e9;
    vector<int> dp(1 << n, INF);
    dp[0] = 0; // nenhuma tarefa atribuída

    for (int mascara = 1; mascara < (1 << n); mascara++) {
        int trabalhador = static_cast<int>(bitset<16>(mascara).count()) - 1; // quem recebe a última tarefa
        for (int tarefa = 0; tarefa < n; tarefa++) {
            if (mascara & (1 << tarefa)) {            // a tarefa está na máscara?
                int anterior = mascara ^ (1 << tarefa); // desliga o bit dela
                dp[mascara] = min(dp[mascara], dp[anterior] + custo[trabalhador][tarefa]);
            }
        }
    }
    return dp[(1 << n) - 1]; // todas as tarefas atribuídas
}

int main() {
    vector<vector<int>> custo = {
        {9, 2, 7},
        {6, 4, 3},
        {5, 8, 1},
    };
    cout << menorCustoAtribuicao(custo) << endl; // 9  (2 + 6 + 1)
}`,
        csharp: `using System;
using System.Numerics;

int[][] custo =
{
    new[] { 9, 2, 7 },
    new[] { 6, 4, 3 },
    new[] { 5, 8, 1 },
};
Console.WriteLine(MenorCustoAtribuicao(custo)); // 9  (2 + 6 + 1)

// Menor custo para atribuir cada trabalhador a uma tarefa diferente
static int MenorCustoAtribuicao(int[][] custo)
{
    int n = custo.Length;
    const int Inf = int.MaxValue / 2;
    var dp = new int[1 << n];
    Array.Fill(dp, Inf);
    dp[0] = 0; // nenhuma tarefa atribuída

    for (int mascara = 1; mascara < (1 << n); mascara++)
    {
        int trabalhador = BitOperations.PopCount((uint)mascara) - 1; // quem recebe a última tarefa
        for (int tarefa = 0; tarefa < n; tarefa++)
        {
            if ((mascara & (1 << tarefa)) != 0)       // a tarefa está na máscara?
            {
                int anterior = mascara ^ (1 << tarefa); // desliga o bit dela
                dp[mascara] = Math.Min(dp[mascara], dp[anterior] + custo[trabalhador][tarefa]);
            }
        }
    }
    return dp[(1 << n) - 1]; // todas as tarefas atribuídas
}`,
    },
    "kmp": {
        typescript: `// lps[i] = tamanho da maior borda (prefixo que também é sufixo) de padrao[0..i]
function construirLps(padrao: string): number[] {
    const lps = new Array<number>(padrao.length).fill(0);
    let j = 0;
    for (let i = 1; i < padrao.length; i++) {
        while (j > 0 && padrao[i] !== padrao[j]) j = lps[j - 1];
        if (padrao[i] === padrao[j]) j++;
        lps[i] = j;
    }
    return lps;
}

// Posições onde o padrão aparece no texto: O(n + m)
function kmp(texto: string, padrao: string): number[] {
    const lps = construirLps(padrao);
    const posicoes: number[] = [];
    let j = 0; // quantos caracteres do padrão já casaram

    for (let i = 0; i < texto.length; i++) {
        while (j > 0 && texto[i] !== padrao[j]) j = lps[j - 1]; // reaproveita o que já casou
        if (texto[i] === padrao[j]) j++;
        if (j === padrao.length) {
            posicoes.push(i - j + 1);
            j = lps[j - 1]; // permite ocorrências que se sobrepõem
        }
    }
    return posicoes;
}

console.log(construirLps("aabaa"));     // [0, 1, 0, 1, 2]
console.log(kmp("aabaabaaa", "aabaa")); // [0, 3]`,
        python: `# lps[i] = tamanho da maior borda (prefixo que também é sufixo) de padrao[0..i]
def construir_lps(padrao):
    lps = [0] * len(padrao)
    j = 0
    for i in range(1, len(padrao)):
        while j > 0 and padrao[i] != padrao[j]:
            j = lps[j - 1]
        if padrao[i] == padrao[j]:
            j += 1
        lps[i] = j
    return lps


# Posições onde o padrão aparece no texto: O(n + m)
def kmp(texto, padrao):
    lps = construir_lps(padrao)
    posicoes = []
    j = 0  # quantos caracteres do padrão já casaram

    for i, c in enumerate(texto):
        while j > 0 and c != padrao[j]:
            j = lps[j - 1]  # reaproveita o que já casou
        if c == padrao[j]:
            j += 1
        if j == len(padrao):
            posicoes.append(i - j + 1)
            j = lps[j - 1]  # permite ocorrências que se sobrepõem
    return posicoes


print(construir_lps("aabaa"))      # [0, 1, 0, 1, 2]
print(kmp("aabaabaaa", "aabaa"))  # [0, 3]`,
        cpp: `#include <iostream>
#include <string>
#include <vector>
using namespace std;

// lps[i] = tamanho da maior borda (prefixo que também é sufixo) de padrao[0..i]
vector<int> construirLps(const string& padrao) {
    vector<int> lps(padrao.size(), 0);
    int j = 0;
    for (size_t i = 1; i < padrao.size(); i++) {
        while (j > 0 && padrao[i] != padrao[j]) j = lps[j - 1];
        if (padrao[i] == padrao[j]) j++;
        lps[i] = j;
    }
    return lps;
}

// Posições onde o padrão aparece no texto: O(n + m)
vector<int> kmp(const string& texto, const string& padrao) {
    vector<int> lps = construirLps(padrao);
    vector<int> posicoes;
    int j = 0; // quantos caracteres do padrão já casaram

    for (size_t i = 0; i < texto.size(); i++) {
        while (j > 0 && texto[i] != padrao[j]) j = lps[j - 1]; // reaproveita o que já casou
        if (texto[i] == padrao[j]) j++;
        if (j == static_cast<int>(padrao.size())) {
            posicoes.push_back(static_cast<int>(i) - j + 1);
            j = lps[j - 1]; // permite ocorrências que se sobrepõem
        }
    }
    return posicoes;
}

int main() {
    for (int v : construirLps("aabaa")) cout << v << " "; // 0 1 0 1 2
    cout << endl;
    for (int p : kmp("aabaabaaa", "aabaa")) cout << p << " "; // 0 3
    cout << endl;
}`,
        csharp: `using System;
using System.Collections.Generic;

Console.WriteLine(string.Join(", ", ConstruirLps("aabaa")));      // 0, 1, 0, 1, 2
Console.WriteLine(string.Join(", ", Kmp("aabaabaaa", "aabaa"))); // 0, 3

// lps[i] = tamanho da maior borda (prefixo que também é sufixo) de padrao[0..i]
static int[] ConstruirLps(string padrao)
{
    var lps = new int[padrao.Length];
    int j = 0;
    for (int i = 1; i < padrao.Length; i++)
    {
        while (j > 0 && padrao[i] != padrao[j]) j = lps[j - 1];
        if (padrao[i] == padrao[j]) j++;
        lps[i] = j;
    }
    return lps;
}

// Posições onde o padrão aparece no texto: O(n + m)
static List<int> Kmp(string texto, string padrao)
{
    var lps = ConstruirLps(padrao);
    var posicoes = new List<int>();
    int j = 0; // quantos caracteres do padrão já casaram

    for (int i = 0; i < texto.Length; i++)
    {
        while (j > 0 && texto[i] != padrao[j]) j = lps[j - 1]; // reaproveita o que já casou
        if (texto[i] == padrao[j]) j++;
        if (j == padrao.Length)
        {
            posicoes.Add(i - j + 1);
            j = lps[j - 1]; // permite ocorrências que se sobrepõem
        }
    }
    return posicoes;
}`,
    },
};

/* ================================================================== */
/* 2. VISUALIZAÇÕES INTERATIVAS                                        */
/* ================================================================== */

type VisualizationKind =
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
    | "two-pointers"
    | "deque"
    | "priority-queue"
    | "heap"
    | "linked-list"
    | "graph"
    | "bfs"
    | "dfs"
    | "greedy"
    | "backtracking"
    | "sliding-window"
    | "dynamic-programming"
    | "dsu"
    | "segment-tree"
    | "fenwick"
    | "sparse-table"
    | "dijkstra"
    | "kruskal"
    | "prim"
    | "topological-sort"
    | "bitmask-dp"
    | "kmp";

type Tone = "info" | "error" | "success";

interface Shell {
    root: HTMLElement;
    stage: HTMLElement;
    controls: HTMLFieldSetElement;
    busy: boolean;
    onStop?: () => void;
    say(message: string, tone?: Tone): void;
    setBusy(busy: boolean): void;
}

/* ------------------------------------------------------------------ */
/* Utilitários                                                         */
/* ------------------------------------------------------------------ */

let timer: number | undefined;

/** Cancela qualquer animação em andamento (chamado ao trocar de conteúdo). */
function stopVisualization() {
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
        busy: false,
        say(message, tone = "info") {
            status.textContent = message;
            status.dataset.tone = tone;
        },
        setBusy(busy) {
            shell.busy = busy;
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
    /** Células menores, para linhas com muitos itens. */
    compact?: boolean;
    /** Mantém tudo em uma linha (com rolagem), para alinhar duas linhas entre si. */
    nowrap?: boolean;
}

function drawCells(container: HTMLElement, items: string[], options: CellOptions = {}) {
    const wrap = el("div", `viz-cells${options.compact ? " is-compact" : ""}${options.nowrap ? " is-nowrap" : ""}`);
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
    label?: string;
    onChange: () => void;
}

function numberListControls(options: NumberListOptions) {
    const { shell, min, max, limit } = options;
    const state = { nums: [...options.initial] };
    const field = labeledInput(options.label ?? "Valor", { type: "number", min, max, placeholder: `${min} a ${max}` });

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
/* Utilitários extras (SVG, seleção, grafos)                           */
/* ------------------------------------------------------------------ */

const SVG_NS = "http://www.w3.org/2000/svg";

function svgEl<K extends keyof SVGElementTagNameMap>(
    tag: K,
    attributes: Record<string, string | number> = {},
    text?: string,
): SVGElementTagNameMap[K] {
    const node = document.createElementNS(SVG_NS, tag);
    for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, String(value));
    if (text !== undefined) node.textContent = text;
    return node;
}

function labeledSelect(label: string, wide = false) {
    const wrap = el("label", wide ? "viz-field is-wide" : "viz-field");
    const select = el("select");
    wrap.append(el("span", undefined, label), select);
    const setOptions = (options: string[]) => {
        const previous = select.value;
        select.replaceChildren(
            ...options.map((option) => {
                const element = el("option", undefined, option);
                element.value = option;
                return element;
            }),
        );
        if (options.includes(previous)) select.value = previous;
    };
    return { wrap, select, setOptions };
}

interface GraphData {
    vertices: string[];
    edges: [string, string][];
}

/** Itens com "-" são arestas ("A-B"); os demais são vértices. */
function parseGraph(items: string[]): GraphData {
    const vertices: string[] = [];
    const edges: [string, string][] = [];
    for (const item of items) {
        if (item.includes("-")) {
            const [a, b] = item.split("-");
            edges.push([a, b]);
        } else {
            vertices.push(item);
        }
    }
    return { vertices, edges };
}

const sameEdge = (edge: [string, string], a: string, b: string) =>
    (edge[0] === a && edge[1] === b) || (edge[0] === b && edge[1] === a);

const hasEdge = (graph: GraphData, a: string, b: string) => graph.edges.some((edge) => sameEdge(edge, a, b));

/** Vizinhos em ordem alfabética, para a travessia ser previsível. */
function neighborsOf(graph: GraphData, vertex: string): string[] {
    const result: string[] = [];
    for (const [a, b] of graph.edges) {
        if (a === vertex) result.push(b);
        else if (b === vertex) result.push(a);
    }
    return result.sort();
}

interface GraphDrawOptions {
    vertexState?: (vertex: string) => string;
    edgeState?: (a: string, b: string) => string;
    /** Texto no meio da aresta (por exemplo, o peso). */
    edgeLabel?: (a: string, b: string) => string;
    /** Texto pequeno abaixo do vértice (por exemplo, a distância). */
    vertexNote?: (vertex: string) => string;
    /** Desenha setas de a para b. */
    directed?: boolean;
}

function drawGraph(container: HTMLElement, graph: GraphData, options: GraphDrawOptions = {}) {
    if (graph.vertices.length === 0) {
        container.append(el("p", "viz-empty", "Grafo vazio"));
        return;
    }
    const svg = svgEl("svg", { viewBox: "0 0 320 230", class: "viz-graph", role: "img", "aria-label": "Desenho do grafo" });
    if (options.directed) {
        const defs = svgEl("defs");
        const marker = svgEl("marker", {
            id: "viz-arrow-head", viewBox: "0 0 10 10", refX: 9, refY: 5, markerWidth: 7, markerHeight: 7, orient: "auto",
        });
        marker.append(svgEl("path", { d: "M0 0L10 5L0 10z", class: "viz-arrow-head" }));
        defs.append(marker);
        svg.append(defs);
    }
    const position = new Map<string, { x: number; y: number }>();
    graph.vertices.forEach((vertex, index) => {
        const angle = -Math.PI / 2 + (2 * Math.PI * index) / graph.vertices.length;
        position.set(vertex, { x: 160 + 95 * Math.cos(angle), y: 115 + 80 * Math.sin(angle) });
    });
    for (const [a, b] of graph.edges) {
        const from = position.get(a);
        const to = position.get(b);
        if (!from || !to) continue;
        const dx = to.x - from.x;
        const dy = to.y - from.y;
        const length = Math.hypot(dx, dy) || 1;
        const end = options.directed ? { x: to.x - (dx / length) * 20, y: to.y - (dy / length) * 20 } : to;
        const attributes: Record<string, string | number> = {
            x1: from.x, y1: from.y, x2: end.x, y2: end.y,
            class: `viz-edge ${options.edgeState?.(a, b) ?? ""}`.trim(),
        };
        if (options.directed) attributes["marker-end"] = "url(#viz-arrow-head)";
        svg.append(svgEl("line", attributes));
    }
    if (options.edgeLabel) {
        for (const [a, b] of graph.edges) {
            const from = position.get(a);
            const to = position.get(b);
            const label = options.edgeLabel(a, b);
            if (!from || !to || !label) continue;
            svg.append(svgEl("text", {
                x: (from.x + to.x) / 2, y: (from.y + to.y) / 2,
                class: "viz-edge-label", "text-anchor": "middle", "dominant-baseline": "central",
            }, label));
        }
    }
    for (const vertex of graph.vertices) {
        const point = position.get(vertex)!;
        const group = svgEl("g", { class: `viz-vertex ${options.vertexState?.(vertex) ?? ""}`.trim() });
        group.append(
            svgEl("circle", { cx: point.x, cy: point.y, r: 17 }),
            svgEl("text", { x: point.x, y: point.y, "text-anchor": "middle", "dominant-baseline": "central" }, vertex),
        );
        svg.append(group);
        const note = options.vertexNote?.(vertex);
        if (note) svg.append(svgEl("text", { x: point.x, y: point.y + 31, class: "viz-vertex-note", "text-anchor": "middle" }, note));
    }
    container.append(svg);
}

/* ------------------------------------------------------------------ */
/* Deques                                                              */
/* ------------------------------------------------------------------ */

function dequeViz(initial: string[]): HTMLElement {
    const LIMIT = 10;
    const hint = "Insira e remova pelas duas pontas: um deque é pilha e fila ao mesmo tempo.";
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
    const readValue = () => {
        const text = value.input.value.trim();
        if (!text) shell.say("Digite um valor primeiro.", "error");
        return text;
    };
    const full = () => shell.say(`Limite de ${LIMIT} elementos nesta demonstração.`, "error");

    const pushFront = () => {
        const text = readValue();
        if (!text) return;
        if (items.length >= LIMIT) return full();
        items.unshift(text);
        marks = new Map([[0, "is-new"]]);
        draw();
        shell.say(`pushFront("${text}") → entrou na frente: O(1).`, "success");
    };

    const pushBack = () => {
        const text = readValue();
        if (!text) return;
        if (items.length >= LIMIT) return full();
        items.push(text);
        marks = new Map([[items.length - 1, "is-new"]]);
        draw();
        shell.say(`pushBack("${text}") → entrou no fim: O(1).`, "success");
    };

    const popFront = () => {
        const removed = items.shift();
        if (removed === undefined) return shell.say("O deque está vazio.", "error");
        marks = new Map();
        draw();
        shell.say(`popFront() → saiu "${removed}" pela frente: O(1).`, "success");
    };

    const popBack = () => {
        const removed = items.pop();
        if (removed === undefined) return shell.say("O deque está vazio.", "error");
        marks = new Map();
        draw();
        shell.say(`popBack() → saiu "${removed}" pelo fim: O(1).`, "success");
    };

    const reset = () => {
        items = [...initial];
        marks = new Map();
        draw();
        shell.say(hint);
    };

    onEnter(value.input, pushBack);
    shell.controls.append(
        row(value.wrap),
        row(
            actionButton("pushFront", pushFront),
            actionButton("pushBack", pushBack),
            actionButton("popFront", popFront, "danger"),
            actionButton("popBack", popBack, "danger"),
            actionButton("Reiniciar", reset, "ghost"),
        ),
    );
    draw();
    return shell.root;
}

/* ------------------------------------------------------------------ */
/* Priority Queue                                                      */
/* ------------------------------------------------------------------ */

interface PriorityEntry {
    value: string;
    priority: number;
}

function insertByPriority(queue: PriorityEntry[], entry: PriorityEntry): number {
    let position = queue.findIndex((other) => other.priority > entry.priority);
    if (position === -1) position = queue.length;
    queue.splice(position, 0, entry);
    return position;
}

function priorityQueueViz(initial: string[]): HTMLElement {
    const LIMIT = 8;
    const hint = "Sai sempre o mais urgente (menor número). Em empate, sai quem chegou primeiro.";
    const shell = createShell(hint);

    const parse = () => {
        const queue: PriorityEntry[] = [];
        for (const line of initial) {
            const [value, priority] = line.split(":");
            insertByPriority(queue, { value, priority: Number(priority) });
        }
        return queue;
    };
    let queue = parse();
    let marks = new Map<number, string>();

    const draw = () => {
        shell.stage.replaceChildren();
        drawCells(shell.stage, queue.map((entry) => entry.value), {
            top: (i) => `prioridade ${queue[i].priority}`,
            bottom: (i) => (i === 0 ? "próximo a sair" : ""),
            state: (i) => marks.get(i) ?? "",
        });
    };

    const value = labeledInput("Valor", { maxLength: 8, placeholder: "ex: backup", wide: true });
    const priority = labeledInput("Prioridade (1 a 9)", { type: "number", min: 1, max: 9, value: "2" });

    const enqueue = () => {
        const text = value.input.value.trim();
        const level = readInteger(priority.input);
        if (!text) return shell.say("Digite um valor primeiro.", "error");
        if (level === undefined || level < 1 || level > 9) return shell.say("A prioridade deve ser um inteiro de 1 a 9.", "error");
        if (queue.length >= LIMIT) return shell.say(`Limite de ${LIMIT} elementos nesta demonstração.`, "error");
        const position = insertByPriority(queue, { value: text, priority: level });
        marks = new Map([[position, "is-new"]]);
        draw();
        shell.say(`enqueue("${text}", ${level}) → ficou na posição ${position} da ordem de saída: O(log n) com heap.`, "success");
    };

    const dequeue = () => {
        const removed = queue.shift();
        if (!removed) return shell.say("A fila está vazia.", "error");
        marks = new Map();
        draw();
        shell.say(`dequeue() → saiu "${removed.value}" (prioridade ${removed.priority}), o mais urgente: O(log n).`, "success");
    };

    const peek = () => {
        if (queue.length === 0) return shell.say("A fila está vazia.", "error");
        marks = new Map([[0, "is-found"]]);
        draw();
        shell.say(`peek() → "${queue[0].value}" (prioridade ${queue[0].priority}) sem remover: O(1).`, "success");
    };

    const reset = () => {
        queue = parse();
        marks = new Map();
        draw();
        shell.say(hint);
    };

    onEnter(value.input, enqueue);
    shell.controls.append(
        row(value.wrap, priority.wrap),
        row(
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
/* Heap                                                                */
/* ------------------------------------------------------------------ */

interface HeapStep {
    arr: number[];
    marks: number[];
    message: string;
}

type HeapBetter = (a: number, b: number) => boolean;

function heapInsertSteps(arr: number[], value: number, better: HeapBetter): HeapStep[] {
    const a = [...arr, value];
    let i = a.length - 1;
    const steps: HeapStep[] = [{ arr: [...a], marks: [i], message: `Insere ${value} no final do array (índice ${i}).` }];
    while (i > 0) {
        const parent = Math.floor((i - 1) / 2);
        if (!better(a[i], a[parent])) {
            steps.push({ arr: [...a], marks: [i, parent], message: `${a[i]} não ganha do pai (${a[parent]}): a propriedade do heap está respeitada.` });
            return steps;
        }
        [a[i], a[parent]] = [a[parent], a[i]];
        steps.push({ arr: [...a], marks: [parent, i], message: `${a[parent]} ganha do pai (${a[i]}): os dois trocam de lugar (sobe).` });
        i = parent;
    }
    if (steps.length > 1) steps.push({ arr: [...a], marks: [0], message: `${value} chegou à raiz.` });
    return steps;
}

function heapExtractSteps(arr: number[], better: HeapBetter): { steps: HeapStep[]; root: number } {
    const a = [...arr];
    const root = a[0];
    const steps: HeapStep[] = [{ arr: [...a], marks: [0], message: `A raiz (${root}) é o elemento que sai.` }];
    const last = a.pop()!;
    if (a.length === 0) {
        steps.push({ arr: [], marks: [], message: "O heap ficou vazio." });
        return { steps, root };
    }
    a[0] = last;
    steps.push({ arr: [...a], marks: [0], message: `O último elemento (${last}) ocupa a raiz.` });
    let i = 0;
    while (true) {
        const left = 2 * i + 1;
        const right = 2 * i + 2;
        let best = i;
        if (left < a.length && better(a[left], a[best])) best = left;
        if (right < a.length && better(a[right], a[best])) best = right;
        if (best === i) {
            steps.push({ arr: [...a], marks: [i], message: `${a[i]} já respeita a propriedade do heap: para.` });
            return { steps, root };
        }
        [a[i], a[best]] = [a[best], a[i]];
        steps.push({ arr: [...a], marks: [i, best], message: `${a[best]} perde para o filho ${a[i]}: os dois trocam de lugar (desce).` });
        i = best;
    }
}

function heapViz(initial: string[]): HTMLElement {
    const LIMIT = 15;
    const hint = "Insira e extraia a raiz e veja os elementos subirem e descerem até o heap se reequilibrar.";
    const shell = createShell(hint);
    let mode: "min" | "max" = "min";
    const better: HeapBetter = (a, b) => (mode === "min" ? a < b : a > b);

    const build = (values: number[]) => {
        let result: number[] = [];
        for (const value of values) {
            const steps = heapInsertSteps(result, value, better);
            result = steps[steps.length - 1].arr;
        }
        return result;
    };

    const start = initial.map(Number);
    let heap = build(start);
    let marks: number[] = [];

    const draw = () => {
        shell.stage.replaceChildren();
        if (heap.length === 0) {
            shell.stage.append(el("p", "viz-empty", "Heap vazio"));
            return;
        }
        const svg = svgEl("svg", { viewBox: "0 0 320 190", class: "viz-graph", role: "img", "aria-label": "Árvore do heap" });
        const point = (i: number) => {
            const level = Math.floor(Math.log2(i + 1));
            const slot = i - (2 ** level - 1);
            return { x: ((slot + 0.5) * 320) / 2 ** level, y: 26 + level * 46 };
        };
        heap.forEach((_, i) => {
            if (i === 0) return;
            const parent = point(Math.floor((i - 1) / 2));
            const child = point(i);
            svg.append(svgEl("line", { x1: parent.x, y1: parent.y, x2: child.x, y2: child.y, class: "viz-edge" }));
        });
        heap.forEach((value, i) => {
            const p = point(i);
            const group = svgEl("g", { class: `viz-vertex ${marks.includes(i) ? "is-active" : ""}`.trim() });
            group.append(
                svgEl("circle", { cx: p.x, cy: p.y, r: 16 }),
                svgEl("text", { x: p.x, y: p.y, "text-anchor": "middle", "dominant-baseline": "central" }, String(value)),
            );
            svg.append(group);
        });
        shell.stage.append(svg);
        const group = captioned("array");
        drawCells(group, heap.map(String), { state: (i) => (marks.includes(i) ? "is-active" : "") });
        shell.stage.append(group);
    };

    const value = labeledInput("Valor", { type: "number", min: 1, max: 99, placeholder: "1 a 99" });
    const modeSelect = labeledSelect("Tipo", true);
    modeSelect.setOptions(["Min-heap", "Max-heap"]);

    const play = (steps: HeapStep[], finalMessage: string) => {
        runSteps(
            shell,
            steps.length,
            700,
            (i) => {
                heap = [...steps[i].arr];
                marks = steps[i].marks;
                draw();
                shell.say(steps[i].message);
            },
            () => {
                marks = [];
                draw();
                shell.say(finalMessage, "success");
            },
        );
    };

    const insert = () => {
        const number = readInteger(value.input);
        if (number === undefined || number < 1 || number > 99) return shell.say("Digite um número inteiro de 1 a 99.", "error");
        if (heap.length >= LIMIT) return shell.say(`Limite de ${LIMIT} elementos nesta demonstração.`, "error");
        play(heapInsertSteps(heap, number, better), `${number} inserido. No pior caso ele sobe até a raiz: O(log n).`);
    };

    const extract = () => {
        if (heap.length === 0) return shell.say("O heap está vazio.", "error");
        const { steps, root } = heapExtractSteps(heap, better);
        play(steps, `Raiz ${root} extraída (${mode === "min" ? "o menor" : "o maior"} valor). O último elemento desceu até seu lugar: O(log n).`);
    };

    modeSelect.select.addEventListener("change", () => {
        mode = modeSelect.select.value === "Max-heap" ? "max" : "min";
        heap = build(heap);
        marks = [];
        draw();
        shell.say(`Heap reorganizado como ${mode === "min" ? "min-heap (menor na raiz)" : "max-heap (maior na raiz)"}.`);
    });

    shell.onStop = () => {
        marks = [];
        draw();
        shell.say("Animação interrompida.");
    };

    const reset = () => {
        heap = build(start);
        marks = [];
        draw();
        shell.say(hint);
    };

    onEnter(value.input, insert);
    shell.controls.append(
        row(value.wrap, modeSelect.wrap),
        row(actionButton("Inserir", insert), actionButton("Extrair raiz", extract, "danger"), actionButton("Reiniciar", reset, "ghost")),
    );
    draw();
    return shell.root;
}

/* ------------------------------------------------------------------ */
/* Listas encadeadas                                                   */
/* ------------------------------------------------------------------ */

function linkedListViz(initial: string[]): HTMLElement {
    const LIMIT = 8;
    const hint = "Cada nó guarda um valor e aponta para o próximo. Só se chega a um nó percorrendo desde a cabeça.";
    const shell = createShell(hint);
    let items = [...initial];
    let marks = new Map<number, string>();

    const draw = () => {
        shell.stage.replaceChildren();
        const wrap = el("div", "viz-list");
        wrap.append(el("span", "viz-list-head", "cabeça →"));
        items.forEach((item, i) => {
            const column = el("div", "viz-lcolumn");
            const node = el("div", `viz-lnode ${marks.get(i) ?? ""}`.trim());
            node.append(el("span", "viz-lnode-value", item), el("span", "viz-lnode-ptr", "•"));
            column.append(el("span", "viz-cell-top", String(i)), node);
            wrap.append(column, el("span", "viz-arrow", "→"));
        });
        wrap.append(el("span", "viz-null", "null"));
        shell.stage.append(wrap);
    };

    const value = labeledInput("Valor", { maxLength: 6, placeholder: "ex: 40" });
    const index = labeledInput("Índice", { type: "number", min: 0, placeholder: "0" });

    const readValue = () => {
        const text = value.input.value.trim();
        if (!text) shell.say("Digite um valor primeiro.", "error");
        return text;
    };
    const readIndex = (max: number) => {
        const position = readInteger(index.input);
        if (position === undefined || position < 0 || position > max) {
            shell.say(max < 0 ? "A lista está vazia." : `Índice inválido: use um valor de 0 a ${max}.`, "error");
            return undefined;
        }
        return position;
    };
    const full = () => shell.say(`Limite de ${LIMIT} nós nesta demonstração.`, "error");

    const insertAt = (position: number, text: string, name: string, cost: string) => {
        items.splice(position, 0, text);
        marks = new Map([[position, "is-new"]]);
        draw();
        shell.say(`${name} → ${cost}`, "success");
    };

    const insertHead = () => {
        const text = readValue();
        if (!text) return;
        if (items.length >= LIMIT) return full();
        insertAt(0, text, `inserirNoInicio("${text}")`, "só a cabeça muda: O(1).");
    };

    const insertTail = () => {
        const text = readValue();
        if (!text) return;
        if (items.length >= LIMIT) return full();
        const visited = items.length;
        insertAt(
            items.length,
            text,
            `inserirNoFim("${text}")`,
            visited === 0 ? "lista vazia: o nó vira a cabeça: O(1)." : `percorreu ${visited} nó(s) até o último: O(n).`,
        );
    };

    const insertIndex = () => {
        const text = readValue();
        if (!text) return;
        const position = readIndex(items.length);
        if (position === undefined) return;
        if (items.length >= LIMIT) return full();
        insertAt(
            position,
            text,
            `inserirEm(${position}, "${text}")`,
            position === 0 ? "só a cabeça muda: O(1)." : `percorreu ${position} nó(s) e religou os ponteiros: O(n).`,
        );
    };

    const removeHead = () => {
        const removed = items.shift();
        if (removed === undefined) return shell.say("A lista está vazia.", "error");
        marks = new Map();
        draw();
        shell.say(`removerDoInicio() → saiu "${removed}"; a cabeça passa a ser o próximo nó: O(1).`, "success");
    };

    const removeTail = () => {
        if (items.length === 0) return shell.say("A lista está vazia.", "error");
        const visited = Math.max(items.length - 1, 0);
        const removed = items.pop();
        marks = new Map();
        draw();
        shell.say(`removerDoFim() → saiu "${removed}" depois de percorrer ${visited} nó(s) até o penúltimo: O(n).`, "success");
    };

    const removeIndex = () => {
        const position = readIndex(items.length - 1);
        if (position === undefined) return;
        const [removed] = items.splice(position, 1);
        marks = new Map();
        draw();
        shell.say(
            `removerEm(${position}) → saiu "${removed}". ${position === 0 ? "Só a cabeça muda: O(1)." : `Percorreu ${position} nó(s) para religar o anterior: O(n).`}`,
            "success",
        );
    };

    const search = () => {
        const target = readValue();
        if (!target) return;
        if (items.length === 0) return shell.say("A lista está vazia.", "error");
        const found = items.indexOf(target);
        const visits = found === -1 ? items.length : found + 1;
        const total = found === -1 ? visits + 1 : visits;
        runSteps(
            shell,
            total,
            800,
            (step) => {
                if (step < visits) {
                    const hit = items[step] === target;
                    marks = new Map([[step, hit ? "is-found" : "is-active"]]);
                    draw();
                    shell.say(
                        hit
                            ? `Nó ${step}: "${items[step]}" é o valor buscado! Encontrado após ${step + 1} comparação(ões): O(n).`
                            : `Nó ${step}: "${items[step]}" ≠ "${target}". Segue o ponteiro para o próximo nó.`,
                        hit ? "success" : "info",
                    );
                } else {
                    marks = new Map();
                    draw();
                    shell.say(`Chegou em null: "${target}" não está na lista (${items.length} comparações): O(n).`, "error");
                }
            },
        );
    };

    shell.onStop = () => {
        marks = new Map();
        draw();
        shell.say("Busca interrompida.");
    };

    const reset = () => {
        items = [...initial];
        marks = new Map();
        draw();
        shell.say(hint);
    };

    onEnter(value.input, insertTail);
    shell.controls.append(
        row(value.wrap, index.wrap),
        row(
            actionButton("Inserir no início", insertHead),
            actionButton("Inserir no fim", insertTail),
            actionButton("Inserir no índice", insertIndex),
            actionButton("Buscar valor", search, "ghost"),
        ),
        row(
            actionButton("Remover do início", removeHead, "danger"),
            actionButton("Remover do fim", removeTail, "danger"),
            actionButton("Remover do índice", removeIndex, "danger"),
            actionButton("Reiniciar", reset, "ghost"),
        ),
    );
    draw();
    return shell.root;
}

/* ------------------------------------------------------------------ */
/* Grafos                                                              */
/* ------------------------------------------------------------------ */

function graphViz(initial: string[]): HTMLElement {
    const MAX = 8;
    const hint = "Adicione vértices e arestas e veja a lista de adjacência mudar.";
    const shell = createShell(hint);
    let graph = parseGraph(initial);
    let newEdge: [string, string] | undefined;

    const from = labeledSelect("De");
    const to = labeledSelect("Para");
    const refresh = () => {
        from.setOptions(graph.vertices);
        to.setOptions(graph.vertices);
    };

    const draw = () => {
        shell.stage.replaceChildren();
        drawGraph(shell.stage, graph, {
            edgeState: (a, b) => (newEdge && sameEdge(newEdge, a, b) ? "is-new" : ""),
        });
        const list = el("div", "viz-adjacency");
        for (const vertex of graph.vertices) {
            list.append(el("div", undefined, `${vertex}: ${neighborsOf(graph, vertex).join(", ") || "—"}`));
        }
        shell.stage.append(list);
    };

    const addVertex = () => {
        if (graph.vertices.length >= MAX) return shell.say(`Limite de ${MAX} vértices nesta demonstração.`, "error");
        const label = "ABCDEFGH".split("").find((letter) => !graph.vertices.includes(letter));
        if (!label) return;
        graph.vertices.push(label);
        newEdge = undefined;
        refresh();
        draw();
        shell.say(`Vértice ${label} adicionado: O(1).`, "success");
    };

    const removeVertex = () => {
        const vertex = from.select.value;
        if (!vertex) return shell.say("Não há vértices para remover.", "error");
        const before = graph.edges.length;
        graph.vertices = graph.vertices.filter((v) => v !== vertex);
        graph.edges = graph.edges.filter(([a, b]) => a !== vertex && b !== vertex);
        newEdge = undefined;
        refresh();
        draw();
        shell.say(`Vértice ${vertex} removido junto com ${before - graph.edges.length} aresta(s): O(V + E).`, "success");
    };

    const addEdge = () => {
        const a = from.select.value;
        const b = to.select.value;
        if (!a || !b) return shell.say("Crie pelo menos dois vértices.", "error");
        if (a === b) return shell.say("Escolha dois vértices diferentes.", "error");
        if (hasEdge(graph, a, b)) return shell.say(`A aresta ${a}–${b} já existe.`, "error");
        graph.edges.push([a, b]);
        newEdge = [a, b];
        draw();
        shell.say(`Aresta ${a}–${b} adicionada: O(1) na lista de adjacência.`, "success");
    };

    const removeEdge = () => {
        const a = from.select.value;
        const b = to.select.value;
        if (!hasEdge(graph, a, b)) return shell.say(`Não existe a aresta ${a}–${b}.`, "error");
        graph.edges = graph.edges.filter((edge) => !sameEdge(edge, a, b));
        newEdge = undefined;
        draw();
        shell.say(`Aresta ${a}–${b} removida: O(grau) para achar nas listas.`, "success");
    };

    const reset = () => {
        graph = parseGraph(initial);
        newEdge = undefined;
        refresh();
        draw();
        shell.say(hint);
    };

    refresh();
    to.select.selectedIndex = Math.min(1, graph.vertices.length - 1);
    shell.controls.append(
        row(from.wrap, to.wrap, actionButton("Adicionar aresta", addEdge), actionButton("Remover aresta", removeEdge, "danger")),
        row(
            actionButton("+ Vértice", addVertex),
            actionButton("− Vértice (o de “De”)", removeVertex, "danger"),
            actionButton("Reiniciar", reset, "ghost"),
        ),
    );
    draw();
    return shell.root;
}

/* ------------------------------------------------------------------ */
/* BFS e DFS                                                           */
/* ------------------------------------------------------------------ */

interface TraversalStep {
    current?: string;
    container: string[];
    done: string[];
    message: string;
}

function bfsSteps(graph: GraphData, start: string): TraversalStep[] {
    const steps: TraversalStep[] = [];
    const discovered = new Set([start]);
    const queue = [start];
    const done: string[] = [];
    steps.push({ container: [...queue], done: [], message: `Começa em ${start}: ele entra na fila.` });
    while (queue.length > 0) {
        const current = queue.shift()!;
        done.push(current);
        const added: string[] = [];
        for (const neighbor of neighborsOf(graph, current)) {
            if (!discovered.has(neighbor)) {
                discovered.add(neighbor);
                queue.push(neighbor);
                added.push(neighbor);
            }
        }
        steps.push({
            current,
            container: [...queue],
            done: [...done],
            message: `${current} sai da fila e é visitado; ${added.length ? `enfileira ${added.join(", ")}` : "não há vizinhos novos"}.`,
        });
    }
    steps.push({ container: [], done: [...done], message: `Fim: ordem de visita ${done.join(" → ")}.` });
    return steps;
}

function dfsSteps(graph: GraphData, start: string): TraversalStep[] {
    const steps: TraversalStep[] = [];
    const visited = new Set<string>();
    const path: string[] = [];
    const order: string[] = [];

    const visit = (vertex: string) => {
        visited.add(vertex);
        path.push(vertex);
        order.push(vertex);
        steps.push({
            current: vertex,
            container: [...path],
            done: [...order],
            message: `Visita ${vertex} e empilha a chamada (caminho: ${path.join(" → ")}).`,
        });
        for (const neighbor of neighborsOf(graph, vertex)) {
            if (!visited.has(neighbor)) visit(neighbor);
        }
        path.pop();
        const parent = path[path.length - 1];
        steps.push({
            current: parent,
            container: [...path],
            done: [...order],
            message: parent
                ? `${vertex} não tem vizinhos novos: volta (backtrack) para ${parent}.`
                : `${vertex} não tem vizinhos novos: a busca terminou. Ordem de visita: ${order.join(" → ")}.`,
        });
    };

    visit(start);
    return steps;
}

function traversalViz(initial: string[], kind: "bfs" | "dfs"): HTMLElement {
    const isBfs = kind === "bfs";
    const hint = isBfs
        ? "A BFS visita o grafo em camadas, usando uma fila. Edite as arestas e escolha o vértice inicial."
        : "A DFS mergulha por um caminho até o fim e só então volta. Edite as arestas e escolha o vértice inicial.";
    const shell = createShell(hint);
    const graph = parseGraph(initial);
    let step: TraversalStep | undefined;

    const draw = () => {
        shell.stage.replaceChildren();
        drawGraph(shell.stage, graph, {
            vertexState: (v) => {
                if (!step) return "";
                if (v === step.current) return "is-active";
                if (step.container.includes(v)) return "is-queued";
                if (step.done.includes(v)) return "is-found";
                return "";
            },
        });
        const container = step?.container ?? [];
        const group = captioned(isBfs ? "Fila" : "Pilha de chamadas (caminho atual)");
        drawCells(group, container, {
            top: () => "",
            bottom: (i) => {
                if (isBfs) return i === 0 ? "frente" : i === container.length - 1 ? "fim" : "";
                return i === 0 ? "base" : i === container.length - 1 ? "topo" : "";
            },
        });
        shell.stage.append(group);
        if (step && step.done.length > 0) shell.stage.append(el("p", "viz-order", `Ordem de visita: ${step.done.join(" → ")}`));
    };

    const from = labeledSelect("De");
    const to = labeledSelect("Para");
    const startSelect = labeledSelect("Início");
    from.setOptions(graph.vertices);
    to.setOptions(graph.vertices);
    startSelect.setOptions(graph.vertices);
    to.select.selectedIndex = Math.min(1, graph.vertices.length - 1);

    const addEdge = () => {
        const a = from.select.value;
        const b = to.select.value;
        if (a === b) return shell.say("Escolha dois vértices diferentes.", "error");
        if (hasEdge(graph, a, b)) return shell.say(`A aresta ${a}–${b} já existe.`, "error");
        graph.edges.push([a, b]);
        step = undefined;
        draw();
        shell.say(`Aresta ${a}–${b} adicionada.`, "success");
    };

    const removeEdge = () => {
        const a = from.select.value;
        const b = to.select.value;
        if (!hasEdge(graph, a, b)) return shell.say(`Não existe a aresta ${a}–${b}.`, "error");
        graph.edges = graph.edges.filter((edge) => !sameEdge(edge, a, b));
        step = undefined;
        draw();
        shell.say(`Aresta ${a}–${b} removida.`, "success");
    };

    const run = () => {
        const start = startSelect.select.value;
        const steps = isBfs ? bfsSteps(graph, start) : dfsSteps(graph, start);
        runSteps(shell, steps.length, 1000, (i) => {
            step = steps[i];
            draw();
            shell.say(`Passo ${i + 1} de ${steps.length}: ${steps[i].message}`, i === steps.length - 1 ? "success" : "info");
        });
    };

    shell.onStop = () => {
        step = undefined;
        draw();
        shell.say("Execução interrompida.");
    };

    const reset = () => {
        const fresh = parseGraph(initial);
        graph.edges = fresh.edges;
        step = undefined;
        draw();
        shell.say(hint);
    };

    shell.controls.append(
        row(from.wrap, to.wrap, actionButton("Adicionar aresta", addEdge), actionButton("Remover aresta", removeEdge, "danger")),
        row(startSelect.wrap, actionButton(isBfs ? "Executar BFS" : "Executar DFS", run), actionButton("Reiniciar", reset, "ghost")),
    );
    draw();
    return shell.root;
}

/* ------------------------------------------------------------------ */
/* Moedas: base para Greedy e Programação Dinâmica                     */
/* ------------------------------------------------------------------ */

function coinTable(coins: number[], amount: number) {
    const dp: number[] = new Array<number>(amount + 1).fill(Infinity);
    dp[0] = 0;
    for (let v = 1; v <= amount; v++) {
        for (const coin of coins) {
            if (coin <= v && dp[v - coin] + 1 < dp[v]) dp[v] = dp[v - coin] + 1;
        }
    }
    return dp;
}

/* ------------------------------------------------------------------ */
/* Greedy                                                              */
/* ------------------------------------------------------------------ */

interface GreedyStep {
    chosen: number[];
    remaining: number;
    current: number;
    message: string;
}

function greedyViz(initial: string[]): HTMLElement {
    const hint = "O guloso sempre pega a maior moeda que cabe. Adicione ou remova moedas e compare com o ótimo.";
    const shell = createShell(hint);
    const start = initial.map(Number);
    const startAmount = 41;
    let view: { chosen: number[]; remaining: number; current?: number } | undefined;

    const draw = () => {
        shell.stage.replaceChildren();
        const coins = [...list.state.nums].reverse();
        const available = captioned("moedas disponíveis (maiores primeiro)");
        drawCells(available, coins.map(String), {
            top: () => "",
            state: (i) => (view?.current === coins[i] ? "is-active" : ""),
        });
        const chosen = captioned(`moedas escolhidas${view ? ` (falta formar: ${view.remaining})` : ""}`);
        drawCells(chosen, (view?.chosen ?? []).map(String), { top: () => "", state: () => "is-found" });
        shell.stage.append(available, chosen);
    };

    const list = numberListControls({
        shell,
        initial: start,
        sorted: true,
        min: 1,
        max: 99,
        limit: 6,
        label: "Moeda",
        onChange: () => {
            view = undefined;
            draw();
        },
    });
    const amount = labeledInput("Valor a formar", { type: "number", min: 1, max: 99, value: String(startAmount) });
    amount.input.addEventListener("input", () => {
        view = undefined;
        draw();
    });

    const run = () => {
        const target = readInteger(amount.input);
        if (target === undefined || target < 1 || target > 99) return shell.say("O valor deve ser um inteiro de 1 a 99.", "error");
        if (list.state.nums.length === 0) return shell.say("Adicione pelo menos uma moeda.", "error");

        const sorted = [...new Set(list.state.nums)].sort((a, b) => b - a);
        const steps: GreedyStep[] = [];
        const chosen: number[] = [];
        let remaining = target;
        for (const coin of sorted) {
            while (remaining >= coin) {
                chosen.push(coin);
                remaining -= coin;
                steps.push({ chosen: [...chosen], remaining, current: coin, message: `Pega a moeda ${coin}, a maior que ainda cabe. Falta ${remaining}.` });
            }
        }

        const optimal = coinTable(sorted, target)[target];
        const finish = () => {
            view = { chosen, remaining };
            draw();
            if (remaining > 0) {
                shell.say(
                    `Sobrou ${remaining}: o guloso não conseguiu fechar o valor.${optimal !== Infinity ? ` Mas dá para formar com ${optimal} moeda(s) (veja Programação Dinâmica).` : ""}`,
                    "error",
                );
            } else if (chosen.length === optimal) {
                shell.say(`Guloso: ${chosen.length} moeda(s) (${chosen.join(" + ")}). Aqui ele acertou o ótimo.`, "success");
            } else {
                shell.say(`Guloso: ${chosen.length} moedas (${chosen.join(" + ")}), mas o ótimo é ${optimal}. O guloso errou neste caso!`, "error");
            }
        };

        if (steps.length === 0) {
            finish();
            return;
        }
        runSteps(
            shell,
            steps.length,
            700,
            (i) => {
                view = { chosen: steps[i].chosen, remaining: steps[i].remaining, current: steps[i].current };
                draw();
                shell.say(steps[i].message);
            },
            finish,
        );
    };

    const loadFailing = () => {
        list.state.nums = [1, 3, 4];
        amount.input.value = "6";
        view = undefined;
        draw();
        shell.say("Moedas {1, 3, 4} e valor 6: execute e compare com o ótimo (3 + 3).");
    };

    shell.onStop = () => {
        view = undefined;
        draw();
        shell.say("Execução interrompida.");
    };

    const reset = () => {
        list.state.nums = [...start];
        amount.input.value = String(startAmount);
        view = undefined;
        draw();
        shell.say(hint);
    };

    onEnter(amount.input, run);
    shell.controls.append(
        row(...list.elements),
        row(
            amount.wrap,
            actionButton("Executar guloso", run),
            actionButton("Exemplo em que falha", loadFailing, "ghost"),
            actionButton("Reiniciar", reset, "ghost"),
        ),
    );
    draw();
    return shell.root;
}

/* ------------------------------------------------------------------ */
/* Programação Dinâmica (troco mínimo)                                 */
/* ------------------------------------------------------------------ */

interface DpStep {
    upTo: number;
    from?: number;
    dp: number[];
    message: string;
}

function dynamicProgrammingViz(initial: string[]): HTMLElement {
    const hint = "dp[v] guarda o menor número de moedas para formar v. Veja a tabela ser preenchida de 0 até o valor.";
    const shell = createShell(hint);
    const start = initial.map(Number);
    const startAmount = 6;
    let view: DpStep | undefined;

    const draw = () => {
        shell.stage.replaceChildren();
        const target = readInteger(amount.input);
        const size = target !== undefined && target >= 1 && target <= 30 ? target : startAmount;
        const group = captioned("tabela dp");
        const cells: string[] = [];
        for (let v = 0; v <= size; v++) {
            if (!view || v > view.upTo) cells.push("·");
            else cells.push(view.dp[v] === Infinity ? "∞" : String(view.dp[v]));
        }
        drawCells(group, cells, {
            top: (v) => `dp[${v}]`,
            state: (v) => {
                if (!view) return "";
                if (v === view.upTo) return "is-active";
                if (v === view.from) return "is-found";
                return "";
            },
        });
        shell.stage.append(group);
    };

    const list = numberListControls({
        shell,
        initial: start,
        sorted: true,
        min: 1,
        max: 99,
        limit: 5,
        label: "Moeda",
        onChange: () => {
            view = undefined;
            draw();
        },
    });
    const amount = labeledInput("Valor a formar", { type: "number", min: 1, max: 30, value: String(startAmount) });
    amount.input.addEventListener("input", () => {
        view = undefined;
        draw();
    });

    const run = () => {
        const target = readInteger(amount.input);
        if (target === undefined || target < 1 || target > 30) return shell.say("O valor deve ser um inteiro de 1 a 30.", "error");
        const coins = [...new Set(list.state.nums)].sort((a, b) => a - b);
        if (coins.length === 0) return shell.say("Adicione pelo menos uma moeda.", "error");

        const dp: number[] = new Array<number>(target + 1).fill(Infinity);
        dp[0] = 0;
        const choice: number[] = new Array<number>(target + 1).fill(0);
        const steps: DpStep[] = [{ upTo: 0, dp: [...dp], message: "dp[0] = 0: zero moedas formam o valor 0." }];
        for (let v = 1; v <= target; v++) {
            for (const coin of coins) {
                if (coin <= v && dp[v - coin] + 1 < dp[v]) {
                    dp[v] = dp[v - coin] + 1;
                    choice[v] = coin;
                }
            }
            steps.push({
                upTo: v,
                from: choice[v] ? v - choice[v] : undefined,
                dp: [...dp],
                message: choice[v]
                    ? `dp[${v}] = dp[${v - choice[v]}] + 1 = ${dp[v]} (usando a moeda ${choice[v]}).`
                    : `dp[${v}] = ∞: nenhuma moeda fecha o valor ${v}.`,
            });
        }

        runSteps(
            shell,
            steps.length,
            600,
            (i) => {
                view = steps[i];
                draw();
                shell.say(steps[i].message);
            },
            () => {
                if (dp[target] === Infinity) {
                    shell.say(`Impossível formar ${target} com essas moedas.`, "error");
                    return;
                }
                const used: number[] = [];
                for (let v = target; v > 0; v -= choice[v]) used.push(choice[v]);
                shell.say(`Mínimo: dp[${target}] = ${dp[target]} moeda(s) (${used.join(" + ")}). Tempo O(valor · moedas).`, "success");
            },
        );
    };

    shell.onStop = () => {
        view = undefined;
        draw();
        shell.say("Execução interrompida.");
    };

    const reset = () => {
        list.state.nums = [...start];
        amount.input.value = String(startAmount);
        view = undefined;
        draw();
        shell.say(hint);
    };

    onEnter(amount.input, run);
    shell.controls.append(
        row(...list.elements),
        row(amount.wrap, actionButton("Preencher tabela", run), actionButton("Reiniciar", reset, "ghost")),
    );
    draw();
    return shell.root;
}

/* ------------------------------------------------------------------ */
/* Backtracking (N rainhas)                                            */
/* ------------------------------------------------------------------ */

interface QueenStep {
    cols: number[];
    active: string;
    message: string;
}

function nQueensSteps(n: number): QueenStep[] {
    const cols: number[] = [];
    const steps: QueenStep[] = [];
    const safe = (row: number, col: number) => cols.every((c, r) => c !== col && Math.abs(c - col) !== row - r);

    const solve = (row: number): boolean => {
        if (row === n) return true;
        for (let col = 0; col < n; col++) {
            if (!safe(row, col)) continue;
            cols.push(col);
            steps.push({ cols: [...cols], active: `${row},${col}`, message: `Linha ${row}: coloca a rainha na coluna ${col} (casa segura).` });
            if (solve(row + 1)) return true;
            cols.pop();
            steps.push({
                cols: [...cols],
                active: `${row},${col}`,
                message: `Nenhuma casa segura na linha ${row + 1}: desfaz e tira a rainha da linha ${row} (coluna ${col}). Backtrack!`,
            });
        }
        return false;
    };

    solve(0);
    return steps;
}

function backtrackingViz(initial: string[]): HTMLElement {
    const hint = "Clique nas casas para colocar ou tirar rainhas, ou deixe o backtracking resolver sozinho.";
    const shell = createShell(hint);
    let size = Number(initial[0]) || 4;
    let queens = new Set<string>();
    let active: string | undefined;

    const attacks = () => {
        const list = [...queens].map((key) => key.split(",").map(Number) as [number, number]);
        const bad = new Set<string>();
        let pairs = 0;
        for (let i = 0; i < list.length; i++) {
            for (let j = i + 1; j < list.length; j++) {
                const [r1, c1] = list[i];
                const [r2, c2] = list[j];
                if (r1 === r2 || c1 === c2 || Math.abs(r1 - r2) === Math.abs(c1 - c2)) {
                    bad.add(`${r1},${c1}`);
                    bad.add(`${r2},${c2}`);
                    pairs++;
                }
            }
        }
        return { bad, pairs };
    };

    const draw = () => {
        shell.stage.replaceChildren();
        const { bad } = attacks();
        const board = el("div", "viz-board");
        board.style.gridTemplateColumns = `repeat(${size}, 40px)`;
        for (let r = 0; r < size; r++) {
            for (let c = 0; c < size; c++) {
                const key = `${r},${c}`;
                const classes = ["viz-square"];
                if ((r + c) % 2 === 1) classes.push("is-dark");
                if (bad.has(key)) classes.push("is-conflict");
                if (active === key) classes.push("is-active");
                const square = el("button", classes.join(" "), queens.has(key) ? "♛" : "");
                square.type = "button";
                square.setAttribute("aria-label", `Linha ${r}, coluna ${c}${queens.has(key) ? ", com rainha" : ""}`);
                square.addEventListener("click", () => {
                    if (shell.busy) return;
                    if (queens.has(key)) queens.delete(key);
                    else queens.add(key);
                    active = undefined;
                    draw();
                    const { pairs } = attacks();
                    shell.say(
                        `${queens.size} rainha(s) no tabuleiro. ${pairs === 0 ? "Nenhuma se ataca." : `${pairs} par(es) se atacando (casas em vermelho).`}`,
                        pairs === 0 ? "success" : "error",
                    );
                });
                board.append(square);
            }
        }
        shell.stage.append(board);
    };

    const sizeField = labeledInput("Tamanho (4 a 6)", { type: "number", min: 4, max: 6, value: String(size) });
    sizeField.input.addEventListener("input", () => {
        const value = readInteger(sizeField.input);
        if (value === undefined || value < 4 || value > 6) return;
        size = value;
        queens = new Set();
        active = undefined;
        draw();
        shell.say(hint);
    });

    const solve = () => {
        queens = new Set();
        active = undefined;
        const steps = nQueensSteps(size);
        runSteps(
            shell,
            steps.length,
            300,
            (i) => {
                queens = new Set(steps[i].cols.map((col, row) => `${row},${col}`));
                active = steps[i].active;
                draw();
                shell.say(`Passo ${i + 1} de ${steps.length}: ${steps[i].message}`);
            },
            () => {
                active = undefined;
                draw();
                const cols = steps[steps.length - 1].cols;
                shell.say(`Solução encontrada: colunas [${cols.join(", ")}] em ${steps.length} passos.`, "success");
            },
        );
    };

    const clear = () => {
        queens = new Set();
        active = undefined;
        draw();
        shell.say(hint);
    };

    shell.onStop = () => {
        active = undefined;
        draw();
        shell.say("Execução interrompida.");
    };

    shell.controls.append(
        row(sizeField.wrap, actionButton("Resolver com backtracking", solve), actionButton("Limpar tabuleiro", clear, "ghost")),
    );
    draw();
    return shell.root;
}

/* ------------------------------------------------------------------ */
/* Sliding Window                                                      */
/* ------------------------------------------------------------------ */

interface WindowStep {
    win: [number, number];
    best: [number, number];
    message: string;
}

function windowSteps(nums: number[], k: number): { steps: WindowStep[]; bestSum: number } {
    let sum = 0;
    for (let i = 0; i < k; i++) sum += nums[i];
    let bestSum = sum;
    let best: [number, number] = [0, k - 1];
    const steps: WindowStep[] = [{ win: [0, k - 1], best: [...best], message: `Primeira janela [0..${k - 1}]: soma = ${sum}.` }];
    for (let i = k; i < nums.length; i++) {
        const leaving = nums[i - k];
        sum += nums[i] - leaving;
        let note = "";
        if (sum > bestSum) {
            bestSum = sum;
            best = [i - k + 1, i];
            note = " Nova melhor soma!";
        }
        steps.push({
            win: [i - k + 1, i],
            best: [...best],
            message: `Entra ${nums[i]}, sai ${leaving}: soma = ${sum} (sem somar tudo de novo).${note}`,
        });
    }
    return { steps, bestSum };
}

function slidingWindowViz(initial: string[]): HTMLElement {
    const hint = "Edite a lista, escolha k e veja a janela deslizar atualizando a soma sem recalcular tudo.";
    const shell = createShell(hint);
    const start = initial.map(Number);
    let view: { win?: [number, number]; best?: [number, number] } | undefined;

    const draw = () => {
        shell.stage.replaceChildren();
        const inRange = (i: number, range?: [number, number]) => range !== undefined && i >= range[0] && i <= range[1];
        drawCells(shell.stage, list.state.nums.map(String), {
            bottom: (i) => {
                if (!view?.win) return "";
                return i === view.win[0] && i === view.win[1] ? "L R" : i === view.win[0] ? "L" : i === view.win[1] ? "R" : "";
            },
            state: (i) => (inRange(i, view?.win) ? "is-active" : inRange(i, view?.best) ? "is-found" : ""),
        });
    };

    const list = numberListControls({
        shell,
        initial: start,
        sorted: false,
        min: -99,
        max: 99,
        limit: 10,
        onChange: () => {
            view = undefined;
            draw();
        },
    });
    const kField = labeledInput("Tamanho k", { type: "number", min: 1, value: "3" });

    const run = () => {
        const k = readInteger(kField.input);
        const nums = list.state.nums;
        if (k === undefined || k < 1 || k > nums.length) {
            return shell.say(nums.length === 0 ? "A lista está vazia." : `Escolha k de 1 a ${nums.length}.`, "error");
        }
        const { steps, bestSum } = windowSteps(nums, k);
        runSteps(
            shell,
            steps.length,
            900,
            (i) => {
                view = { win: steps[i].win, best: steps[i].best };
                draw();
                shell.say(`Passo ${i + 1}: ${steps[i].message}`);
            },
            () => {
                const best = steps[steps.length - 1].best;
                view = { best };
                draw();
                shell.say(`Melhor janela: [${best[0]}..${best[1]}] com soma ${bestSum}. Uma única passada: O(n).`, "success");
            },
        );
    };

    shell.onStop = () => {
        view = undefined;
        draw();
        shell.say("Execução interrompida.");
    };

    const reset = () => {
        list.state.nums = [...start];
        view = undefined;
        draw();
        shell.say(hint);
    };

    onEnter(kField.input, run);
    shell.controls.append(
        row(...list.elements),
        row(kField.wrap, actionButton("Deslizar a janela", run), actionButton("Reiniciar", reset, "ghost")),
    );
    draw();
    return shell.root;
}

/* ------------------------------------------------------------------ */
/* Utilitários para grafos ponderados                                  */
/* ------------------------------------------------------------------ */

type WeightedEdge = [string, string, number];

interface WeightedGraph {
    vertices: string[];
    edges: WeightedEdge[];
}

/** Itens com "-" são arestas ("A-B:7"); os demais são vértices. */
function parseWeighted(items: string[]): WeightedGraph {
    const vertices: string[] = [];
    const edges: WeightedEdge[] = [];
    for (const item of items) {
        if (item.includes("-")) {
            const [pair, weight] = item.split(":");
            const [a, b] = pair.split("-");
            edges.push([a, b, Number(weight)]);
        } else {
            vertices.push(item);
        }
    }
    return { vertices, edges };
}

const asPlainGraph = (graph: WeightedGraph): GraphData => ({
    vertices: graph.vertices,
    edges: graph.edges.map(([a, b]): [string, string] => [a, b]),
});

const edgeWeight = (graph: WeightedGraph, a: string, b: string) =>
    graph.edges.find((edge) => sameEdge([edge[0], edge[1]], a, b))?.[2];

function weightedNeighbors(graph: WeightedGraph, vertex: string): [string, number][] {
    const result: [string, number][] = [];
    for (const [a, b, weight] of graph.edges) {
        if (a === vertex) result.push([b, weight]);
        else if (b === vertex) result.push([a, weight]);
    }
    return result.sort((x, y) => (x[0] < y[0] ? -1 : x[0] > y[0] ? 1 : 0));
}

const formatDistance = (distance: number) => (distance === Infinity ? "∞" : String(distance));

/** Controles para adicionar, alterar e remover arestas com peso. */
function weightedEdgeControls(shell: Shell, graph: WeightedGraph, onChange: () => void) {
    const from = labeledSelect("De");
    const to = labeledSelect("Para");
    const weight = labeledInput("Peso (1 a 99)", { type: "number", min: 1, max: 99, value: "5" });
    from.setOptions(graph.vertices);
    to.setOptions(graph.vertices);
    to.select.selectedIndex = Math.min(1, graph.vertices.length - 1);

    const add = () => {
        const a = from.select.value;
        const b = to.select.value;
        const w = readInteger(weight.input);
        if (a === b) return shell.say("Escolha dois vértices diferentes.", "error");
        if (w === undefined || w < 1 || w > 99) return shell.say("O peso deve ser um inteiro de 1 a 99.", "error");
        const existing = graph.edges.findIndex(([x, y]) => sameEdge([x, y], a, b));
        if (existing !== -1) {
            graph.edges[existing][2] = w;
            onChange();
            return shell.say(`Peso da aresta ${a}–${b} alterado para ${w}.`, "success");
        }
        graph.edges.push([a, b, w]);
        onChange();
        shell.say(`Aresta ${a}–${b} (peso ${w}) adicionada.`, "success");
    };

    const remove = () => {
        const a = from.select.value;
        const b = to.select.value;
        if (edgeWeight(graph, a, b) === undefined) return shell.say(`Não existe a aresta ${a}–${b}.`, "error");
        graph.edges = graph.edges.filter(([x, y]) => !sameEdge([x, y], a, b));
        onChange();
        shell.say(`Aresta ${a}–${b} removida.`, "success");
    };

    onEnter(weight.input, add);
    return {
        elements: [
            from.wrap,
            to.wrap,
            weight.wrap,
            actionButton("Adicionar / alterar aresta", add),
            actionButton("Remover aresta", remove, "danger"),
        ],
    };
}

/* ------------------------------------------------------------------ */
/* DSU (Union-Find)                                                    */
/* ------------------------------------------------------------------ */

function forestLayout(parent: number[]) {
    const children = parent.map(() => [] as number[]);
    const roots: number[] = [];
    parent.forEach((p, i) => {
        if (p === i) roots.push(i);
        else children[p].push(i);
    });
    const x = new Map<number, number>();
    const depth = new Map<number, number>();
    let slot = 0;
    let maxDepth = 0;
    const place = (node: number, level: number) => {
        depth.set(node, level);
        maxDepth = Math.max(maxDepth, level);
        if (children[node].length === 0) {
            x.set(node, slot++);
            return;
        }
        children[node].forEach((child) => place(child, level + 1));
        const xs = children[node].map((child) => x.get(child)!);
        x.set(node, (Math.min(...xs) + Math.max(...xs)) / 2);
    };
    roots.forEach((root) => place(root, 0));
    return { x, depth, slots: slot, maxDepth, roots };
}

function dsuViz(initial: string[]): HTMLElement {
    const MAX = 10;
    const hint = "Cada conjunto é uma árvore. Una conjuntos com union e veja o caminho percorrido em find.";
    const shell = createShell(hint);
    const startSize = Number(initial[0]) || 8;
    let optimized = true;
    let parent = Array.from({ length: startSize }, (_, i) => i);
    let marks = new Map<number, string>();
    let newLink: number | undefined;

    const rootOf = (x: number) => {
        let current = x;
        while (parent[current] !== current) current = parent[current];
        return current;
    };
    const sizeOf = (root: number) => parent.filter((_, i) => rootOf(i) === root).length;

    const draw = () => {
        shell.stage.replaceChildren();
        const layout = forestLayout(parent);
        const width = Math.max(320, layout.slots * 46 + 20);
        const height = 40 + (layout.maxDepth + 1) * 54;
        const offset = (width - layout.slots * 46) / 2 + 23;
        const point = (node: number) => ({ x: offset + layout.x.get(node)! * 46, y: 34 + layout.depth.get(node)! * 54 });

        const svg = svgEl("svg", { viewBox: `0 0 ${width} ${height}`, class: "viz-graph", role: "img", "aria-label": "Floresta de conjuntos" });
        svg.style.maxWidth = `${Math.round(width * 1.25)}px`;
        parent.forEach((p, i) => {
            if (p === i) return;
            const child = point(i);
            const up = point(p);
            svg.append(svgEl("line", { x1: child.x, y1: child.y, x2: up.x, y2: up.y, class: `viz-edge ${newLink === i ? "is-new" : ""}`.trim() }));
        });
        parent.forEach((p, i) => {
            const spot = point(i);
            const group = svgEl("g", { class: `viz-vertex ${marks.get(i) ?? ""}`.trim() });
            group.append(
                svgEl("circle", { cx: spot.x, cy: spot.y, r: 16 }),
                svgEl("text", { x: spot.x, y: spot.y, "text-anchor": "middle", "dominant-baseline": "central" }, String(i)),
            );
            svg.append(group);
            if (p === i) svg.append(svgEl("text", { x: spot.x, y: spot.y - 22, class: "viz-vertex-note", "text-anchor": "middle" }, `tam ${sizeOf(i)}`));
        });
        shell.stage.append(svg);

        const group = captioned("pai[i] (quando pai[i] = i, o elemento é a raiz do conjunto)");
        drawCells(group, parent.map(String), {
            compact: true,
            bottom: (i) => (parent[i] === i ? "raiz" : ""),
            state: (i) => marks.get(i) ?? "",
        });
        shell.stage.append(group);
    };

    const a = labeledInput("Elemento a", { type: "number", min: 0, value: "0" });
    const b = labeledInput("Elemento b", { type: "number", min: 0, value: "1" });
    const modeSelect = labeledSelect("Modo", true);
    modeSelect.setOptions(["Com otimizações", "Sem otimizações"]);

    const readElement = (input: HTMLInputElement) => {
        const value = readInteger(input);
        if (value === undefined || value < 0 || value >= parent.length) {
            shell.say(`Use um elemento de 0 a ${parent.length - 1}.`, "error");
            return undefined;
        }
        return value;
    };

    const find = () => {
        const x = readElement(a.input);
        if (x === undefined) return;
        const path = [x];
        while (parent[path[path.length - 1]] !== path[path.length - 1]) path.push(parent[path[path.length - 1]]);
        const root = path[path.length - 1];
        const highlight = new Map<number, string>(path.map((node): [number, string] => [node, node === root ? "is-found" : "is-active"]));
        const steps: { parent?: number[]; message: string }[] = [
            { message: `find(${x}): sobe ${path.join(" → ")}. A raiz é ${root}, depois de ${path.length - 1} passo(s).` },
        ];
        if (optimized && path.length > 2) {
            const compressed = [...parent];
            for (const node of path) compressed[node] = root;
            steps.push({
                parent: compressed,
                message: `Compressão de caminho: ${path.slice(0, -1).join(", ")} passam a apontar direto para ${root}. O próximo find será mais rápido.`,
            });
        }
        newLink = undefined;
        runSteps(
            shell,
            steps.length,
            900,
            (i) => {
                if (steps[i].parent) parent = steps[i].parent!;
                marks = highlight;
                draw();
                shell.say(steps[i].message);
            },
            () => {
                marks = new Map();
                draw();
            },
        );
    };

    const union = () => {
        const x = readElement(a.input);
        const y = readElement(b.input);
        if (x === undefined || y === undefined) return;
        let rootX = rootOf(x);
        let rootY = rootOf(y);
        if (rootX === rootY) {
            marks = new Map([[rootX, "is-found"]]);
            newLink = undefined;
            draw();
            return shell.say(`union(${x}, ${y}): já estão no mesmo conjunto (raiz ${rootX}). Nada muda.`, "error");
        }
        let message: string;
        if (optimized) {
            if (sizeOf(rootX) < sizeOf(rootY)) [rootX, rootY] = [rootY, rootX];
            const bigger = sizeOf(rootX);
            const smaller = sizeOf(rootY);
            parent[rootY] = rootX;
            message = `union(${x}, ${y}): a raiz ${rootY} (tamanho ${smaller}) passa a apontar para a raiz ${rootX} (tamanho ${bigger}): a árvore menor, ou igual, vai para baixo. A altura cresce pouco.`;
            newLink = rootY;
        } else {
            parent[rootX] = rootY;
            message = `union(${x}, ${y}): a raiz ${rootX} aponta para a raiz ${rootY}, sem olhar o tamanho. Repita para formar uma corrente e veja o find ficar lento.`;
            newLink = rootX;
        }
        marks = new Map([[rootX, "is-active"], [rootY, "is-active"]]);
        draw();
        shell.say(message, "success");
    };

    const addElement = () => {
        if (parent.length >= MAX) return shell.say(`Limite de ${MAX} elementos nesta demonstração.`, "error");
        parent.push(parent.length);
        marks = new Map([[parent.length - 1, "is-new"]]);
        newLink = undefined;
        draw();
        shell.say(`Elemento ${parent.length - 1} criado como um conjunto só dele. (A DSU não remove elementos: use Reiniciar.)`, "success");
    };

    const reset = () => {
        parent = Array.from({ length: startSize }, (_, i) => i);
        marks = new Map();
        newLink = undefined;
        draw();
        shell.say(hint);
    };

    modeSelect.select.addEventListener("change", () => {
        optimized = modeSelect.select.value === "Com otimizações";
        reset();
        shell.say(optimized ? "Com união por tamanho e compressão de caminho: árvores baixas." : "Sem otimizações: a raiz de a aponta para a de b e o find não comprime. Tente unir 0–1, 1–2, 2–3…");
    });

    shell.onStop = () => {
        marks = new Map();
        draw();
        shell.say("Execução interrompida.");
    };

    shell.controls.append(
        row(a.wrap, b.wrap, modeSelect.wrap),
        row(
            actionButton("union(a, b)", union),
            actionButton("find(a)", find, "ghost"),
            actionButton("+ Elemento", addElement),
            actionButton("Reiniciar", reset, "ghost"),
        ),
    );
    draw();
    return shell.root;
}

/* ------------------------------------------------------------------ */
/* Segment Tree                                                        */
/* ------------------------------------------------------------------ */

interface SegNode {
    l: number;
    r: number;
    sum: number;
    depth: number;
    x: number;
    left?: SegNode;
    right?: SegNode;
}

function buildSegTree(nums: number[]) {
    let slot = 0;
    let maxDepth = 0;
    const build = (l: number, r: number, depth: number): SegNode => {
        maxDepth = Math.max(maxDepth, depth);
        if (l === r) return { l, r, sum: nums[l], depth, x: slot++ };
        const mid = Math.floor((l + r) / 2);
        const left = build(l, mid, depth + 1);
        const right = build(mid + 1, r, depth + 1);
        return { l, r, sum: left.sum + right.sum, depth, x: (left.x + right.x) / 2, left, right };
    };
    if (nums.length === 0) return { root: undefined, maxDepth: 0, leaves: 0 };
    const root = build(0, nums.length - 1, 0);
    return { root, maxDepth, leaves: nums.length };
}

const segKey = (node: SegNode) => `${node.l}-${node.r}`;

interface SegView {
    nums: number[];
    states: Map<string, string>;
}

function segmentTreeViz(initial: string[]): HTMLElement {
    const hint = "Cada nó guarda a soma de um intervalo. Faça uma consulta ou uma atualização e veja quais nós são usados.";
    const shell = createShell(hint);
    const start = initial.map(Number);
    let view: SegView | undefined;

    const draw = () => {
        shell.stage.replaceChildren();
        const nums = view?.nums ?? list.state.nums;
        const { root, maxDepth, leaves } = buildSegTree(nums);
        if (!root) {
            shell.stage.append(el("p", "viz-empty", "Lista vazia"));
            return;
        }
        const width = Math.max(320, leaves * 46 + 20);
        const height = 60 + maxDepth * 58;
        const offset = (width - leaves * 46) / 2 + 23;
        const svg = svgEl("svg", { viewBox: `0 0 ${width} ${height}`, class: "viz-graph", role: "img", "aria-label": "Árvore de segmentos" });
        svg.style.maxWidth = `${Math.round(width * 1.25)}px`;
        const point = (node: SegNode) => ({ x: offset + node.x * 46, y: 26 + node.depth * 58 });

        const edges: SegNode[][] = [];
        const nodes: SegNode[] = [];
        const walk = (node: SegNode) => {
            nodes.push(node);
            for (const child of [node.left, node.right]) {
                if (!child) continue;
                edges.push([node, child]);
                walk(child);
            }
        };
        walk(root);
        for (const [parentNode, childNode] of edges) {
            const p = point(parentNode);
            const c = point(childNode);
            svg.append(svgEl("line", { x1: p.x, y1: p.y, x2: c.x, y2: c.y, class: "viz-edge" }));
        }
        for (const node of nodes) {
            const p = point(node);
            const group = svgEl("g", { class: `viz-vertex ${view?.states.get(segKey(node)) ?? ""}`.trim() });
            group.append(
                svgEl("circle", { cx: p.x, cy: p.y, r: 16 }),
                svgEl("text", { x: p.x, y: p.y, "text-anchor": "middle", "dominant-baseline": "central" }, String(node.sum)),
            );
            svg.append(group, svgEl("text", { x: p.x, y: p.y + 28, class: "viz-vertex-note", "text-anchor": "middle" }, `${node.l}..${node.r}`));
        }
        shell.stage.append(svg);

        const group = captioned("dados");
        drawCells(group, nums.map(String), { compact: true });
        shell.stage.append(group);
    };

    const list = numberListControls({
        shell,
        initial: start,
        sorted: false,
        min: -99,
        max: 99,
        limit: 8,
        onChange: () => {
            view = undefined;
            draw();
        },
    });

    const indexField = labeledInput("Posição i", { type: "number", min: 0, value: "2" });
    const valueField = labeledInput("Novo valor", { type: "number", min: -99, max: 99, value: "10" });
    const leftField = labeledInput("De l", { type: "number", min: 0, value: "1" });
    const rightField = labeledInput("Até r", { type: "number", min: 0, value: "4" });

    const finishView = () => {
        view = undefined;
        draw();
    };

    const update = () => {
        const nums = list.state.nums;
        const i = readInteger(indexField.input);
        const value = readInteger(valueField.input);
        if (i === undefined || i < 0 || i >= nums.length) return shell.say(nums.length === 0 ? "A lista está vazia." : `Use uma posição de 0 a ${nums.length - 1}.`, "error");
        if (value === undefined || value < -99 || value > 99) return shell.say("O novo valor deve ser um inteiro de -99 a 99.", "error");

        const { root } = buildSegTree(nums);
        const path: SegNode[] = [];
        let node = root!;
        while (true) {
            path.push(node);
            if (node.l === node.r) break;
            const mid = Math.floor((node.l + node.r) / 2);
            node = i <= mid ? node.left! : node.right!;
        }
        const updated = [...nums];
        updated[i] = value;

        const steps: SegView[] = path.map((_, k) => ({
            nums,
            states: new Map(path.slice(0, k + 1).map((n): [string, string] => [segKey(n), "is-active"])),
        }));
        steps.push({ nums: updated, states: new Map(path.map((n): [string, string] => [segKey(n), "is-found"])) });

        runSteps(
            shell,
            steps.length,
            800,
            (k) => {
                view = steps[k];
                draw();
                shell.say(
                    k < path.length
                        ? `Desce em direção à posição ${i}: nó [${path[k].l}..${path[k].r}].`
                        : `A folha vira ${value} e cada pai da subida é recalculado como soma dos filhos (${path.length} nós): O(log n).`,
                    k < path.length ? "info" : "success",
                );
            },
            () => {
                list.state.nums = updated;
                finishView();
            },
        );
    };

    const query = () => {
        const nums = list.state.nums;
        const l = readInteger(leftField.input);
        const r = readInteger(rightField.input);
        if (l === undefined || r === undefined || l < 0 || r >= nums.length || l > r) {
            return shell.say(nums.length === 0 ? "A lista está vazia." : `Use 0 ≤ l ≤ r ≤ ${nums.length - 1}.`, "error");
        }
        const { root } = buildSegTree(nums);
        const events: { node: SegNode; kind: "out" | "in" | "part" }[] = [];
        const walk = (node: SegNode) => {
            if (node.r < l || node.l > r) {
                events.push({ node, kind: "out" });
                return;
            }
            if (l <= node.l && node.r <= r) {
                events.push({ node, kind: "in" });
                return;
            }
            events.push({ node, kind: "part" });
            walk(node.left!);
            walk(node.right!);
        };
        walk(root!);

        const classes = { out: "is-dim", in: "is-found", part: "is-active" } as const;
        const steps: { view: SegView; message: string }[] = [];
        const states = new Map<string, string>();
        let total = 0;
        let used = 0;
        for (const { node, kind } of events) {
            states.set(segKey(node), classes[kind]);
            if (kind === "in") {
                total += node.sum;
                used++;
            }
            const range = `[${node.l}..${node.r}]`;
            const message =
                kind === "out" ? `${range} está fora da consulta: ignora.`
                    : kind === "in" ? `${range} está totalmente dentro: usa a soma ${node.sum} sem descer. Soma parcial: ${total}.`
                        : `${range} cobre só uma parte da consulta: desce para os dois filhos.`;
            steps.push({ view: { nums, states: new Map(states) }, message });
        }

        runSteps(
            shell,
            steps.length,
            800,
            (k) => {
                view = steps[k].view;
                draw();
                const last = k === steps.length - 1;
                shell.say(last ? `${steps[k].message} Resultado: soma de [${l}..${r}] = ${total}, usando ${used} nó(s): O(log n).` : steps[k].message, last ? "success" : "info");
            },
        );
    };

    shell.onStop = finishView;

    const reset = () => {
        list.state.nums = [...start];
        finishView();
        shell.say(hint);
    };

    shell.controls.append(
        row(...list.elements),
        row(indexField.wrap, valueField.wrap, actionButton("update(i, valor)", update)),
        row(leftField.wrap, rightField.wrap, actionButton("query(l, r)", query, "ghost"), actionButton("Reiniciar", reset, "ghost")),
    );
    draw();
    return shell.root;
}

/* ------------------------------------------------------------------ */
/* Fenwick Tree                                                        */
/* ------------------------------------------------------------------ */

function fenwickViz(initial: string[]): HTMLElement {
    const hint = "tree[i] guarda a soma de um bloco que termina em i. Os saltos usam o bit menos significativo (i & -i).";
    const shell = createShell(hint);
    const start = initial.map(Number);

    interface FenwickView {
        nums: number[];
        tree: number[];
        active?: number;
        plus: number[];
        minus: number[];
    }
    let view: FenwickView | undefined;

    const buildTree = (nums: number[]) => {
        const tree: number[] = new Array<number>(nums.length + 1).fill(0);
        nums.forEach((value, index) => {
            for (let i = index + 1; i <= nums.length; i += i & -i) tree[i] += value;
        });
        return tree;
    };

    const draw = () => {
        shell.stage.replaceChildren();
        const nums = view?.nums ?? list.state.nums;
        const tree = view?.tree ?? buildTree(nums);
        const dataGroup = captioned("dados (posições de 1 a n)");
        drawCells(dataGroup, nums.map(String), { compact: true, top: (i) => String(i + 1) });
        const treeGroup = captioned("tree: cada célula soma o bloco indicado embaixo");
        drawCells(treeGroup, tree.slice(1).map(String), {
            compact: true,
            top: (i) => `t[${i + 1}]`,
            bottom: (i) => {
                const k = i + 1;
                return `${k - (k & -k) + 1}–${k}`;
            },
            state: (i) => {
                const k = i + 1;
                if (view?.active === k) return "is-active";
                if (view?.plus.includes(k)) return "is-found";
                if (view?.minus.includes(k)) return "is-conflict";
                return "";
            },
        });
        shell.stage.append(dataGroup, treeGroup);
    };

    const list = numberListControls({
        shell,
        initial: start,
        sorted: false,
        min: -99,
        max: 99,
        limit: 12,
        onChange: () => {
            view = undefined;
            draw();
        },
    });

    const positionField = labeledInput("Posição i", { type: "number", min: 1, value: "3" });
    const deltaField = labeledInput("Somar v", { type: "number", min: -99, max: 99, value: "10" });
    const leftField = labeledInput("De l", { type: "number", min: 1, value: "2" });
    const rightField = labeledInput("Até r", { type: "number", min: 1, value: "5" });

    const finishView = () => {
        view = undefined;
        draw();
    };

    const update = () => {
        const nums = list.state.nums;
        const i = readInteger(positionField.input);
        const delta = readInteger(deltaField.input);
        if (i === undefined || i < 1 || i > nums.length) return shell.say(nums.length === 0 ? "A lista está vazia." : `Use uma posição de 1 a ${nums.length}.`, "error");
        if (delta === undefined || delta < -99 || delta > 99) return shell.say("O valor a somar deve ser um inteiro de -99 a 99.", "error");

        const n = nums.length;
        const after = [...nums];
        after[i - 1] += delta;
        const tree = buildTree(nums);
        const steps: { view: FenwickView; message: string }[] = [];
        const touched: number[] = [];
        for (let k = i; k <= n; k += k & -k) {
            tree[k] += delta;
            touched.push(k);
            const low = k & -k;
            steps.push({
                view: { nums: after, tree: [...tree], active: k, plus: [...touched], minus: [] },
                message: `tree[${k}] += ${delta} (cobre ${k - low + 1}–${k}). Próximo salto: ${k} + ${low} = ${k + low}${k + low > n ? ", que passa de n: termina" : ""}.`,
            });
        }
        runSteps(
            shell,
            steps.length,
            800,
            (k) => {
                view = steps[k].view;
                draw();
                shell.say(steps[k].message, k === steps.length - 1 ? "success" : "info");
            },
            () => {
                list.state.nums = after;
                finishView();
                shell.say(`Posição ${i} atualizada com ${steps.length} salto(s): O(log n).`, "success");
            },
        );
    };

    const query = () => {
        const nums = list.state.nums;
        const l = readInteger(leftField.input);
        const r = readInteger(rightField.input);
        if (l === undefined || r === undefined || l < 1 || r > nums.length || l > r) {
            return shell.say(nums.length === 0 ? "A lista está vazia." : `Use 1 ≤ l ≤ r ≤ ${nums.length}.`, "error");
        }
        const tree = buildTree(nums);
        const steps: { view: FenwickView; message: string }[] = [];
        const plus: number[] = [];
        const minus: number[] = [];
        let upper = 0;
        let lower = 0;
        for (let k = r; k > 0; k -= k & -k) {
            const low = k & -k;
            upper += tree[k];
            plus.push(k);
            steps.push({
                view: { nums, tree, active: k, plus: [...plus], minus: [...minus] },
                message: `prefixo(${r}): soma tree[${k}] = ${tree[k]} (cobre ${k - low + 1}–${k}). Próximo salto: ${k} − ${low} = ${k - low}.`,
            });
        }
        for (let k = l - 1; k > 0; k -= k & -k) {
            const low = k & -k;
            lower += tree[k];
            minus.push(k);
            steps.push({
                view: { nums, tree, active: k, plus: [...plus], minus: [...minus] },
                message: `prefixo(${l - 1}): soma tree[${k}] = ${tree[k]} (cobre ${k - low + 1}–${k}) para subtrair depois. Próximo salto: ${k} − ${low} = ${k - low}.`,
            });
        }
        runSteps(
            shell,
            steps.length,
            800,
            (k) => {
                view = steps[k].view;
                draw();
                shell.say(steps[k].message);
            },
            () => {
                view = { nums, tree, plus, minus };
                draw();
                shell.say(
                    l === 1
                        ? `soma(1..${r}) = prefixo(${r}) = ${upper}: ${plus.length} salto(s), O(log n).`
                        : `soma(${l}..${r}) = prefixo(${r}) − prefixo(${l - 1}) = ${upper} − ${lower} = ${upper - lower}: O(log n).`,
                    "success",
                );
            },
        );
    };

    shell.onStop = finishView;

    const reset = () => {
        list.state.nums = [...start];
        finishView();
        shell.say(hint);
    };

    shell.controls.append(
        row(...list.elements),
        row(positionField.wrap, deltaField.wrap, actionButton("update(i, +v)", update)),
        row(leftField.wrap, rightField.wrap, actionButton("query(l, r)", query, "ghost"), actionButton("Reiniciar", reset, "ghost")),
    );
    draw();
    return shell.root;
}

/* ------------------------------------------------------------------ */
/* Sparse Table                                                        */
/* ------------------------------------------------------------------ */

function sparseTableViz(initial: string[]): HTMLElement {
    const hint = "Cada linha k guarda o mínimo de blocos de tamanho 2ᵏ. Uma consulta usa só dois blocos que se sobrepõem.";
    const shell = createShell(hint);
    const start = initial.map(Number);
    let view: { l: number; r: number; first: [number, number]; second: [number, number] } | undefined;

    const buildSparse = (nums: number[]) => {
        const levels: number[][] = [[...nums]];
        for (let k = 1; 2 ** k <= nums.length; k++) {
            const previous = levels[k - 1];
            const level: number[] = [];
            for (let i = 0; i + 2 ** k <= nums.length; i++) level.push(Math.min(previous[i], previous[i + 2 ** (k - 1)]));
            levels.push(level);
        }
        return levels;
    };

    const draw = () => {
        shell.stage.replaceChildren();
        const nums = list.state.nums;
        if (nums.length === 0) {
            shell.stage.append(el("p", "viz-empty", "Lista vazia"));
            return;
        }
        const levels = buildSparse(nums);
        const grid = el("div", "viz-sparse");
        grid.style.gridTemplateColumns = `auto repeat(${nums.length}, minmax(34px, 44px))`;
        grid.append(el("span", "viz-matrix-corner"));
        for (let i = 0; i < nums.length; i++) grid.append(el("span", "viz-cell-top", String(i)));
        levels.forEach((level, k) => {
            grid.append(el("span", "viz-matrix-row-label", `k=${k}`));
            for (let i = 0; i < nums.length; i++) {
                if (i >= level.length) {
                    grid.append(el("span"));
                    continue;
                }
                let state = "";
                if (view) {
                    const used = (k === view.first[0] && i === view.first[1]) || (k === view.second[0] && i === view.second[1]);
                    if (used) state = "is-found";
                    else if (k === 0 && i >= view.l && i <= view.r) state = "is-active";
                }
                grid.append(el("span", `viz-cell ${state}`.trim(), String(level[i])));
            }
        });
        shell.stage.append(grid);
    };

    const list = numberListControls({
        shell,
        initial: start,
        sorted: false,
        min: 0,
        max: 99,
        limit: 10,
        onChange: () => {
            view = undefined;
            draw();
        },
    });

    const leftField = labeledInput("De l", { type: "number", min: 0, value: "2" });
    const rightField = labeledInput("Até r", { type: "number", min: 0, value: "6" });

    const query = () => {
        const nums = list.state.nums;
        const l = readInteger(leftField.input);
        const r = readInteger(rightField.input);
        if (l === undefined || r === undefined || l < 0 || r >= nums.length || l > r) {
            return shell.say(nums.length === 0 ? "A lista está vazia." : `Use 0 ≤ l ≤ r ≤ ${nums.length - 1}.`, "error");
        }
        const levels = buildSparse(nums);
        const length = r - l + 1;
        const k = Math.floor(Math.log2(length));
        const second = r - 2 ** k + 1;
        view = { l, r, first: [k, l], second: [k, second] };
        draw();
        const a = levels[k][l];
        const b = levels[k][second];
        shell.say(
            `query(${l}, ${r}): tamanho ${length} → k = ${k} (blocos de ${2 ** k}). min(tabela[${k}][${l}] = ${a}, tabela[${k}][${second}] = ${b}) = ${Math.min(a, b)}. Dois blocos, sem percorrer o intervalo: O(1).`,
            "success",
        );
    };

    const reset = () => {
        list.state.nums = [...start];
        view = undefined;
        draw();
        shell.say(hint);
    };

    onEnter(leftField.input, query);
    onEnter(rightField.input, query);
    shell.controls.append(
        row(...list.elements),
        row(leftField.wrap, rightField.wrap, actionButton("query(l, r)", query), actionButton("Reiniciar", reset, "ghost")),
    );
    draw();
    return shell.root;
}

/* ------------------------------------------------------------------ */
/* Dijkstra                                                            */
/* ------------------------------------------------------------------ */

interface DijkstraStep {
    dist: number[];
    current?: string;
    done: string[];
    relaxing?: [string, string];
    tree?: [string, string][];
    message: string;
}

function dijkstraSteps(graph: WeightedGraph, source: string): DijkstraStep[] {
    const index = (v: string) => graph.vertices.indexOf(v);
    const dist = graph.vertices.map((v) => (v === source ? 0 : Infinity));
    const previous = new Map<string, string>();
    const done: string[] = [];
    const steps: DijkstraStep[] = [
        { dist: [...dist], done: [], message: `${source} está a distância 0 dele mesmo. Todos os outros começam em ∞.` },
    ];

    while (true) {
        let current: string | undefined;
        let best = Infinity;
        for (const v of graph.vertices) {
            if (!done.includes(v) && dist[index(v)] < best) {
                best = dist[index(v)];
                current = v;
            }
        }
        if (current === undefined) break;
        done.push(current);
        steps.push({
            dist: [...dist],
            current,
            done: [...done],
            message: `Extrai ${current} (distância ${best}): é a menor entre os pendentes, então já é definitiva.`,
        });
        for (const [neighbor, weight] of weightedNeighbors(graph, current)) {
            if (done.includes(neighbor)) continue;
            const candidate = best + weight;
            const old = dist[index(neighbor)];
            if (candidate < old) {
                dist[index(neighbor)] = candidate;
                previous.set(neighbor, current);
                steps.push({
                    dist: [...dist],
                    current,
                    done: [...done],
                    relaxing: [current, neighbor],
                    message: `Relaxa ${current}–${neighbor} (peso ${weight}): ${best} + ${weight} = ${candidate} < ${formatDistance(old)}. Atualiza ${neighbor}.`,
                });
            } else {
                steps.push({
                    dist: [...dist],
                    current,
                    done: [...done],
                    relaxing: [current, neighbor],
                    message: `${current}–${neighbor} (peso ${weight}): ${best} + ${weight} = ${candidate} não é menor que ${formatDistance(old)}. Mantém.`,
                });
            }
        }
    }

    const tree = [...previous].map(([child, parent]): [string, string] => [parent, child]);
    steps.push({
        dist: [...dist],
        done: [...done],
        tree,
        message: `Fim: ${graph.vertices.map((v, i) => `${v}=${formatDistance(dist[i])}`).join(" ")}. As arestas em verde formam a árvore dos menores caminhos.`,
    });
    return steps;
}

function dijkstraViz(initial: string[]): HTMLElement {
    const hint = "Dijkstra extrai sempre o vértice pendente mais próximo e relaxa suas arestas. Edite os pesos e execute.";
    const shell = createShell(hint);
    const graph = parseWeighted(initial);
    let step: DijkstraStep | undefined;

    const stateOf = (vertex: string) => {
        if (!step) return "";
        if (vertex === step.current) return "is-active";
        if (step.done.includes(vertex)) return "is-found";
        return step.dist[graph.vertices.indexOf(vertex)] !== Infinity ? "is-queued" : "";
    };

    const draw = () => {
        shell.stage.replaceChildren();
        drawGraph(shell.stage, asPlainGraph(graph), {
            vertexState: stateOf,
            edgeState: (a, b) => {
                if (!step) return "";
                if (step.relaxing && sameEdge(step.relaxing, a, b)) return "is-active";
                return step.tree?.some((edge) => sameEdge(edge, a, b)) ? "is-new" : "";
            },
            edgeLabel: (a, b) => String(edgeWeight(graph, a, b)),
            vertexNote: (v) => (step ? formatDistance(step.dist[graph.vertices.indexOf(v)]) : ""),
        });
        const group = captioned("distância a partir da origem");
        drawCells(group, graph.vertices.map((v, i) => (step ? formatDistance(step.dist[i]) : "·")), {
            compact: true,
            top: (i) => graph.vertices[i],
            state: (i) => stateOf(graph.vertices[i]),
        });
        shell.stage.append(group);
    };

    const editor = weightedEdgeControls(shell, graph, () => {
        step = undefined;
        draw();
    });
    const source = labeledSelect("Origem");
    source.setOptions(graph.vertices);

    const run = () => {
        const steps = dijkstraSteps(graph, source.select.value);
        runSteps(shell, steps.length, 900, (i) => {
            step = steps[i];
            draw();
            shell.say(`Passo ${i + 1} de ${steps.length}: ${steps[i].message}`, i === steps.length - 1 ? "success" : "info");
        });
    };

    shell.onStop = () => {
        step = undefined;
        draw();
        shell.say("Execução interrompida.");
    };

    const reset = () => {
        graph.edges = parseWeighted(initial).edges;
        step = undefined;
        draw();
        shell.say(hint);
    };

    shell.controls.append(
        row(...editor.elements),
        row(source.wrap, actionButton("Executar Dijkstra", run), actionButton("Reiniciar", reset, "ghost")),
    );
    draw();
    return shell.root;
}

/* ------------------------------------------------------------------ */
/* Kruskal                                                             */
/* ------------------------------------------------------------------ */

function sortEdges(graph: WeightedGraph): WeightedEdge[] {
    return graph.edges
        .map((edge, index) => ({ edge, index }))
        .sort((x, y) => x.edge[2] - y.edge[2] || x.index - y.index)
        .map(({ edge }) => edge);
}

interface KruskalStep {
    index: number;
    accepted: number[];
    rejected: number[];
    total: number;
    message: string;
}

function kruskalSteps(graph: WeightedGraph): { sorted: WeightedEdge[]; steps: KruskalStep[] } {
    const sorted = sortEdges(graph);
    const parent = new Map(graph.vertices.map((v): [string, string] => [v, v]));
    const root = (x: string): string => {
        const p = parent.get(x)!;
        if (p === x) return x;
        const r = root(p);
        parent.set(x, r);
        return r;
    };
    const accepted: number[] = [];
    const rejected: number[] = [];
    let total = 0;
    const steps: KruskalStep[] = [
        { index: -1, accepted: [], rejected: [], total: 0, message: "As arestas foram ordenadas do menor para o maior peso. Cada uma só entra se ligar conjuntos diferentes." },
    ];
    sorted.forEach(([a, b, weight], i) => {
        const rootA = root(a);
        const rootB = root(b);
        let message: string;
        if (rootA !== rootB) {
            parent.set(rootA, rootB);
            accepted.push(i);
            total += weight;
            message = `${a}–${b} (${weight}): ${a} e ${b} estão em conjuntos diferentes, então a aresta entra na árvore. Total: ${total}.`;
        } else {
            rejected.push(i);
            message = `${a}–${b} (${weight}): ${a} e ${b} já estão conectados; a aresta fecharia um ciclo. Descarta.`;
        }
        steps.push({ index: i, accepted: [...accepted], rejected: [...rejected], total, message });
    });
    const connected = accepted.length === graph.vertices.length - 1;
    steps.push({
        index: -1,
        accepted: [...accepted],
        rejected: [...rejected],
        total,
        message: `Fim: ${accepted.length} aresta(s) na árvore, peso total ${total}.${connected ? "" : " O grafo é desconexo, então o resultado é uma floresta geradora mínima."}`,
    });
    return { sorted, steps };
}

function kruskalViz(initial: string[]): HTMLElement {
    const hint = "Kruskal pega as arestas da mais leve para a mais pesada e descarta as que fechariam um ciclo.";
    const shell = createShell(hint);
    const graph = parseWeighted(initial);
    let sorted = sortEdges(graph);
    let step: KruskalStep | undefined;

    const edgeIndex = (a: string, b: string) => sorted.findIndex((edge) => sameEdge([edge[0], edge[1]], a, b));

    const draw = () => {
        shell.stage.replaceChildren();
        drawGraph(shell.stage, asPlainGraph(graph), {
            edgeState: (a, b) => {
                if (!step) return "";
                const i = edgeIndex(a, b);
                if (i === step.index) return step.rejected.includes(i) ? "is-conflict" : "is-new";
                if (step.accepted.includes(i)) return "is-new";
                return step.rejected.includes(i) ? "is-dim" : "";
            },
            edgeLabel: (a, b) => String(edgeWeight(graph, a, b)),
        });
        const group = captioned(`arestas por peso${step ? ` (total na árvore: ${step.total})` : ""}`);
        drawCells(group, sorted.map(([a, b, w]) => `${a}–${b} (${w})`), {
            compact: true,
            top: () => "",
            state: (i) => {
                if (!step) return "";
                if (i === step.index) return step.rejected.includes(i) ? "is-conflict" : "is-active";
                if (step.accepted.includes(i)) return "is-found";
                return step.rejected.includes(i) ? "is-dim" : "";
            },
        });
        shell.stage.append(group);
    };

    const editor = weightedEdgeControls(shell, graph, () => {
        sorted = sortEdges(graph);
        step = undefined;
        draw();
    });

    const run = () => {
        const result = kruskalSteps(graph);
        sorted = result.sorted;
        runSteps(shell, result.steps.length, 900, (i) => {
            step = result.steps[i];
            draw();
            shell.say(`Passo ${i + 1} de ${result.steps.length}: ${result.steps[i].message}`, i === result.steps.length - 1 ? "success" : "info");
        });
    };

    shell.onStop = () => {
        step = undefined;
        draw();
        shell.say("Execução interrompida.");
    };

    const reset = () => {
        graph.edges = parseWeighted(initial).edges;
        sorted = sortEdges(graph);
        step = undefined;
        draw();
        shell.say(hint);
    };

    shell.controls.append(
        row(...editor.elements),
        row(actionButton("Executar Kruskal", run), actionButton("Reiniciar", reset, "ghost")),
    );
    draw();
    return shell.root;
}

/* ------------------------------------------------------------------ */
/* Prim                                                                */
/* ------------------------------------------------------------------ */

interface PrimStep {
    inTree: string[];
    newest?: string;
    tree: [string, string][];
    candidates: [string, string][];
    total: number;
    message: string;
}

function primSteps(graph: WeightedGraph, start: string): PrimStep[] {
    const inTree = [start];
    const tree: [string, string][] = [];
    let total = 0;
    const crossing = () =>
        graph.edges
            .filter(([a, b]) => inTree.includes(a) !== inTree.includes(b))
            .map(([a, b, w]): WeightedEdge => (inTree.includes(a) ? [a, b, w] : [b, a, w]));

    const steps: PrimStep[] = [
        {
            inTree: [...inTree],
            tree: [],
            candidates: crossing().map(([a, b]): [string, string] => [a, b]),
            total: 0,
            message: `Começa em ${start}. As arestas em amarelo saem da árvore e são as candidatas.`,
        },
    ];
    while (true) {
        const candidates = crossing();
        if (candidates.length === 0) break;
        let best = candidates[0];
        for (const candidate of candidates) if (candidate[2] < best[2]) best = candidate;
        const [a, b, weight] = best;
        inTree.push(b);
        tree.push([a, b]);
        total += weight;
        steps.push({
            inTree: [...inTree],
            newest: b,
            tree: [...tree],
            candidates: candidates.map(([x, y]): [string, string] => [x, y]),
            total,
            message: `Candidatas: ${candidates.map(([x, y, w]) => `${x}–${y} (${w})`).join(", ")}. A menor é ${a}–${b} (${weight}): ${b} entra na árvore. Total: ${total}.`,
        });
    }
    steps.push({
        inTree: [...inTree],
        tree: [...tree],
        candidates: [],
        total,
        message:
            inTree.length < graph.vertices.length
                ? `Fim: só ${inTree.length} de ${graph.vertices.length} vértices são alcançáveis a partir de ${start}; o grafo é desconexo. Peso: ${total}.`
                : `Fim: árvore geradora mínima com peso total ${total}.`,
    });
    return steps;
}

function primViz(initial: string[]): HTMLElement {
    const hint = "Prim cresce a partir de um vértice, sempre pela aresta mais leve que sai da árvore.";
    const shell = createShell(hint);
    const graph = parseWeighted(initial);
    let step: PrimStep | undefined;

    const draw = () => {
        shell.stage.replaceChildren();
        drawGraph(shell.stage, asPlainGraph(graph), {
            vertexState: (v) => {
                if (!step) return "";
                if (v === step.newest) return "is-active";
                return step.inTree.includes(v) ? "is-found" : "";
            },
            edgeState: (a, b) => {
                if (!step) return "";
                if (step.tree.some((edge) => sameEdge(edge, a, b))) return "is-new";
                return step.candidates.some((edge) => sameEdge(edge, a, b)) ? "is-active" : "";
            },
            edgeLabel: (a, b) => String(edgeWeight(graph, a, b)),
        });
        const group = captioned(`ordem de entrada na árvore${step ? ` (peso total: ${step.total})` : ""}`);
        drawCells(group, step?.inTree ?? [], { compact: true, top: (i) => (i === 0 ? "início" : "") });
        shell.stage.append(group);
    };

    const editor = weightedEdgeControls(shell, graph, () => {
        step = undefined;
        draw();
    });
    const source = labeledSelect("Início");
    source.setOptions(graph.vertices);

    const run = () => {
        const steps = primSteps(graph, source.select.value);
        runSteps(shell, steps.length, 1000, (i) => {
            step = steps[i];
            draw();
            shell.say(`Passo ${i + 1} de ${steps.length}: ${steps[i].message}`, i === steps.length - 1 ? "success" : "info");
        });
    };

    shell.onStop = () => {
        step = undefined;
        draw();
        shell.say("Execução interrompida.");
    };

    const reset = () => {
        graph.edges = parseWeighted(initial).edges;
        step = undefined;
        draw();
        shell.say(hint);
    };

    shell.controls.append(
        row(...editor.elements),
        row(source.wrap, actionButton("Executar Prim", run), actionButton("Reiniciar", reset, "ghost")),
    );
    draw();
    return shell.root;
}

/* ------------------------------------------------------------------ */
/* Topological Sort (algoritmo de Kahn)                                */
/* ------------------------------------------------------------------ */

interface TopoStep {
    indegree: number[];
    queue: string[];
    order: string[];
    current?: string;
    message: string;
    tone: Tone;
}

function topoSteps(graph: GraphData): TopoStep[] {
    const index = (v: string) => graph.vertices.indexOf(v);
    const indegree = graph.vertices.map(() => 0);
    for (const [, to] of graph.edges) indegree[index(to)]++;
    const queue = graph.vertices.filter((v) => indegree[index(v)] === 0);
    const order: string[] = [];
    const steps: TopoStep[] = [
        {
            indegree: [...indegree],
            queue: [...queue],
            order: [],
            tone: "info",
            message: queue.length > 0
                ? `Graus de entrada calculados. Entram na fila os vértices sem dependências: ${queue.join(", ")}.`
                : "Nenhum vértice tem grau de entrada 0: todos dependem de outro, então existe um ciclo.",
        },
    ];
    while (queue.length > 0) {
        const current = queue.shift()!;
        order.push(current);
        const targets = graph.edges.filter(([from]) => from === current).map(([, to]) => to).sort();
        const freed: string[] = [];
        for (const target of targets) {
            indegree[index(target)]--;
            if (indegree[index(target)] === 0) {
                queue.push(target);
                freed.push(target);
            }
        }
        steps.push({
            indegree: [...indegree],
            queue: [...queue],
            order: [...order],
            current,
            tone: "info",
            message: `${current} sai da fila e vai para a ordem. ${targets.length > 0 ? `Diminui o grau de ${targets.join(", ")}` : "Não tem destinos"}${freed.length > 0 ? `; ${freed.join(", ")} chegou a 0 e entra na fila` : ""}.`,
        });
    }
    const remaining = graph.vertices.filter((v) => !order.includes(v));
    steps.push({
        indegree: [...indegree],
        queue: [],
        order: [...order],
        tone: remaining.length === 0 ? "success" : "error",
        message: remaining.length === 0
            ? `Ordem topológica: ${order.join(" → ")}.`
            : `Ciclo detectado: ${remaining.join(", ")} nunca chegaram a grau 0, então não existe ordem topológica.`,
    });
    return steps;
}

function topologicalSortViz(initial: string[]): HTMLElement {
    const hint = "Cada aresta A → B significa que A vem antes de B. Adicione arestas e crie um ciclo para ver o algoritmo falhar.";
    const shell = createShell(hint);
    const graph = parseGraph(initial);
    let step: TopoStep | undefined;

    const draw = () => {
        shell.stage.replaceChildren();
        const indegree = graph.vertices.map(() => 0);
        for (const [, to] of graph.edges) indegree[graph.vertices.indexOf(to)]++;
        drawGraph(shell.stage, graph, {
            directed: true,
            vertexState: (v) => {
                if (!step) return "";
                if (v === step.current) return "is-active";
                if (step.queue.includes(v)) return "is-queued";
                return step.order.includes(v) ? "is-found" : "";
            },
            vertexNote: (v) => `entrada ${(step?.indegree ?? indegree)[graph.vertices.indexOf(v)]}`,
        });
        const queueGroup = captioned("fila (grau de entrada 0)");
        drawCells(queueGroup, step?.queue ?? [], { compact: true, top: () => "" });
        const orderGroup = captioned("ordem topológica");
        drawCells(orderGroup, step?.order ?? [], { compact: true, top: () => "", state: () => "is-found" });
        shell.stage.append(queueGroup, orderGroup);
    };

    const from = labeledSelect("De");
    const to = labeledSelect("Para");
    from.setOptions(graph.vertices);
    to.setOptions(graph.vertices);
    to.select.selectedIndex = Math.min(1, graph.vertices.length - 1);

    const hasDirected = (a: string, b: string) => graph.edges.some(([x, y]) => x === a && y === b);

    const addEdgeBetween = (a: string, b: string) => {
        if (a === b) return shell.say("Escolha dois vértices diferentes.", "error");
        if (hasDirected(a, b)) return shell.say(`A aresta ${a} → ${b} já existe.`, "error");
        graph.edges.push([a, b]);
        step = undefined;
        draw();
        shell.say(`Aresta ${a} → ${b} adicionada: ${a} agora precisa vir antes de ${b}.`, "success");
    };

    const removeEdge = () => {
        const a = from.select.value;
        const b = to.select.value;
        if (!hasDirected(a, b)) return shell.say(`Não existe a aresta ${a} → ${b}.`, "error");
        graph.edges = graph.edges.filter(([x, y]) => !(x === a && y === b));
        step = undefined;
        draw();
        shell.say(`Aresta ${a} → ${b} removida.`, "success");
    };

    const run = () => {
        const steps = topoSteps(graph);
        runSteps(shell, steps.length, 1000, (i) => {
            step = steps[i];
            draw();
            shell.say(`Passo ${i + 1} de ${steps.length}: ${steps[i].message}`, steps[i].tone);
        });
    };

    shell.onStop = () => {
        step = undefined;
        draw();
        shell.say("Execução interrompida.");
    };

    const reset = () => {
        graph.edges = parseGraph(initial).edges;
        step = undefined;
        draw();
        shell.say(hint);
    };

    const closeCycle = () => addEdgeBetween("E", "A");

    shell.controls.append(
        row(from.wrap, to.wrap, actionButton("Adicionar aresta", () => addEdgeBetween(from.select.value, to.select.value)), actionButton("Remover aresta", removeEdge, "danger")),
        row(actionButton("Executar Kahn", run), actionButton("Criar ciclo (E → A)", closeCycle, "ghost"), actionButton("Reiniciar", reset, "ghost")),
    );
    draw();
    return shell.root;
}

/* ------------------------------------------------------------------ */
/* Bitmask DP (problema da atribuição)                                 */
/* ------------------------------------------------------------------ */

interface BitmaskStep {
    upTo: number;
    from: number[];
    dp: number[];
    message: string;
}

function bitmaskDpViz(initial: string[]): HTMLElement {
    const MAX = 5;
    const hint = "Cada máscara é um conjunto de tarefas já atribuídas. Edite os custos e preencha a tabela dp.";
    const shell = createShell(hint);
    const parse = () => initial.map((line) => line.trim().split(/\s+/).map(Number));
    let cost = parse();
    let view: BitmaskStep | undefined;

    const matrixBox = el("div", "viz-costs");
    const dpBox = el("div", "viz-group");
    shell.stage.append(matrixBox, dpBox);

    const bin = (mask: number, n: number) => mask.toString(2).padStart(n, "0");
    const popcount = (x: number) => {
        let total = 0;
        for (; x > 0; x >>= 1) total += x & 1;
        return total;
    };

    const drawDp = () => {
        dpBox.replaceChildren();
        const n = cost.length;
        dpBox.append(el("span", "viz-caption", "dp[máscara] = menor custo de atribuir os primeiros trabalhadores às tarefas ligadas (bit i = tarefa i)"));
        const cells = Array.from({ length: 1 << n }, (_, mask) => (!view || mask > view.upTo ? "·" : formatDistance(view.dp[mask])));
        drawCells(dpBox, cells, {
            compact: true,
            top: (mask) => bin(mask, n),
            state: (mask) => {
                if (!view) return "";
                if (mask === view.upTo) return "is-active";
                return view.from.includes(mask) ? "is-found" : "";
            },
        });
    };

    const drawMatrix = () => {
        const n = cost.length;
        matrixBox.replaceChildren();
        matrixBox.style.gridTemplateColumns = `auto repeat(${n}, 56px)`;
        matrixBox.append(el("span", "viz-matrix-corner"));
        for (let c = 0; c < n; c++) matrixBox.append(el("span", "viz-cell-top", `tarefa ${c}`));
        for (let r = 0; r < n; r++) {
            matrixBox.append(el("span", "viz-matrix-row-label", `trab. ${r}`));
            for (let c = 0; c < n; c++) {
                const input = el("input", "viz-cost-input");
                input.type = "number";
                input.min = "1";
                input.max = "99";
                input.value = String(cost[r][c]);
                input.setAttribute("aria-label", `Custo do trabalhador ${r} na tarefa ${c}`);
                input.addEventListener("input", () => {
                    if (shell.busy) {
                        input.value = String(cost[r][c]);
                        return;
                    }
                    const value = readInteger(input);
                    if (value === undefined || value < 1 || value > 99) return;
                    cost[r][c] = value;
                    view = undefined;
                    drawDp();
                });
                matrixBox.append(input);
            }
        }
    };

    const grow = () => {
        if (cost.length >= MAX) return shell.say(`Limite de ${MAX} trabalhadores e tarefas nesta demonstração.`, "error");
        cost.forEach((line) => line.push(5));
        cost.push(new Array<number>(cost.length + 1).fill(5));
        view = undefined;
        drawMatrix();
        drawDp();
        shell.say(`Agora são ${cost.length} trabalhadores e ${cost.length} tarefas: a tabela dp tem ${1 << cost.length} máscaras (2ⁿ).`, "success");
    };

    const shrink = () => {
        if (cost.length <= 2) return shell.say("Mantenha pelo menos 2 trabalhadores e 2 tarefas.", "error");
        cost.pop();
        cost.forEach((line) => line.pop());
        view = undefined;
        drawMatrix();
        drawDp();
        shell.say(`Agora são ${cost.length} trabalhadores e ${cost.length} tarefas: ${1 << cost.length} máscaras.`, "success");
    };

    const run = () => {
        const n = cost.length;
        const size = 1 << n;
        const dp: number[] = new Array<number>(size).fill(Infinity);
        const choice: number[] = new Array<number>(size).fill(-1);
        dp[0] = 0;
        const steps: BitmaskStep[] = [
            { upTo: 0, from: [], dp: [...dp], message: `dp[${bin(0, n)}] = 0: nenhuma tarefa atribuída custa zero.` },
        ];
        for (let mask = 1; mask < size; mask++) {
            const worker = popcount(mask) - 1;
            const previous: number[] = [];
            const options: string[] = [];
            for (let task = 0; task < n; task++) {
                if (!(mask & (1 << task))) continue;
                const before = mask ^ (1 << task);
                const candidate = dp[before] + cost[worker][task];
                previous.push(before);
                options.push(`dp[${bin(before, n)}] + c[${worker}][${task}] = ${candidate}`);
                if (candidate < dp[mask]) {
                    dp[mask] = candidate;
                    choice[mask] = task;
                }
            }
            steps.push({
                upTo: mask,
                from: previous,
                dp: [...dp],
                message: `dp[${bin(mask, n)}]: o trabalhador ${worker} recebe uma das tarefas da máscara. Mínimo de (${options.join("; ")}) = ${dp[mask]}.`,
            });
        }
        runSteps(
            shell,
            steps.length,
            550,
            (i) => {
                view = steps[i];
                drawDp();
                shell.say(`Passo ${i + 1} de ${steps.length}: ${steps[i].message}`);
            },
            () => {
                const assignment: number[] = [];
                for (let mask = size - 1; mask > 0; mask ^= 1 << choice[mask]) assignment[popcount(mask) - 1] = choice[mask];
                shell.say(
                    `Custo mínimo = ${dp[size - 1]}: ${assignment.map((task, worker) => `trabalhador ${worker} → tarefa ${task}`).join(", ")}. Tempo O(2ⁿ · n).`,
                    "success",
                );
            },
        );
    };

    shell.onStop = () => {
        view = undefined;
        drawDp();
        shell.say("Execução interrompida.");
    };

    const reset = () => {
        cost = parse();
        view = undefined;
        drawMatrix();
        drawDp();
        shell.say(hint);
    };

    shell.controls.append(
        row(
            actionButton("+ Trabalhador e tarefa", grow),
            actionButton("− Trabalhador e tarefa", shrink, "danger"),
            actionButton("Preencher dp", run),
            actionButton("Reiniciar", reset, "ghost"),
        ),
    );
    drawMatrix();
    drawDp();
    return shell.root;
}

/* ------------------------------------------------------------------ */
/* KMP                                                                 */
/* ------------------------------------------------------------------ */

function buildLps(pattern: string): number[] {
    const lps: number[] = new Array<number>(pattern.length).fill(0);
    let j = 0;
    for (let i = 1; i < pattern.length; i++) {
        while (j > 0 && pattern[i] !== pattern[j]) j = lps[j - 1];
        if (pattern[i] === pattern[j]) j++;
        lps[i] = j;
    }
    return lps;
}

interface KmpStep {
    i: number;
    j: number;
    mismatch: boolean;
    matches: number[];
    message: string;
}

function kmpSteps(text: string, pattern: string): KmpStep[] {
    const lps = buildLps(pattern);
    const steps: KmpStep[] = [];
    const matches: number[] = [];
    let i = 0;
    let j = 0;
    while (i < text.length) {
        if (text[i] === pattern[j]) {
            steps.push({ i, j, mismatch: false, matches: [...matches], message: `texto[${i}] = "${text[i]}" é igual a padrão[${j}]: casou, avança nos dois.` });
            i++;
            j++;
            if (j === pattern.length) {
                matches.push(i - j);
                steps.push({
                    i,
                    j,
                    mismatch: false,
                    matches: [...matches],
                    message: `Padrão encontrado na posição ${i - j}! Em vez de recomeçar, j volta para lps[${j - 1}] = ${lps[j - 1]} e o texto não é relido.`,
                });
                j = lps[j - 1];
            }
        } else if (j > 0) {
            steps.push({
                i,
                j,
                mismatch: true,
                matches: [...matches],
                message: `texto[${i}] = "${text[i]}" ≠ padrão[${j}] = "${pattern[j]}". O texto não volta: j passa de ${j} para lps[${j - 1}] = ${lps[j - 1]}.`,
            });
            j = lps[j - 1];
        } else {
            steps.push({
                i,
                j,
                mismatch: true,
                matches: [...matches],
                message: `texto[${i}] = "${text[i]}" ≠ padrão[0] = "${pattern[0]}". Nada casou ainda: avança no texto.`,
            });
            i++;
        }
    }
    steps.push({
        i,
        j,
        mismatch: false,
        matches: [...matches],
        message: matches.length > 0 ? `Fim: o padrão aparece nas posições ${matches.join(", ")}. O texto foi percorrido uma única vez: O(n + m).` : "Fim: o padrão não aparece no texto.",
    });
    return steps;
}

function kmpViz(initial: string[]): HTMLElement {
    const hint = "A tabela lps diz quantos caracteres ainda valem depois de um erro, então o texto nunca é relido.";
    const shell = createShell(hint);
    const textField = labeledInput("Texto", { maxLength: 14, value: initial[0] ?? "", wide: true });
    const patternField = labeledInput("Padrão", { maxLength: 6, value: initial[1] ?? "", wide: true });
    let view: KmpStep | undefined;

    const draw = () => {
        shell.stage.replaceChildren();
        const text = Array.from(textField.input.value);
        const pattern = Array.from(patternField.input.value);
        const matches = view?.matches ?? [];
        const inMatch = (i: number) => matches.some((start) => i >= start && i < start + pattern.length);

        const textGroup = captioned("texto");
        drawCells(textGroup, text, {
            compact: true,
            nowrap: true,
            state: (i) => {
                if (view && i === view.i) return view.mismatch ? "is-conflict" : "is-active";
                if (view && i >= view.i - view.j && i < view.i) return "is-found";
                return inMatch(i) ? "is-found" : "";
            },
        });

        const offset = view ? Math.max(view.i - view.j, 0) : 0;
        const patternGroup = captioned("padrão (deslocado conforme o ponto de comparação)");
        drawCells(patternGroup, [...Array<string>(offset).fill(""), ...pattern], {
            compact: true,
            nowrap: true,
            top: (col) => (col < offset ? "" : String(col - offset)),
            state: (col) => {
                if (col < offset) return "is-blank";
                const p = col - offset;
                if (!view) return "";
                if (p < view.j) return "is-found";
                if (p === view.j) return view.mismatch ? "is-conflict" : "is-active";
                return "";
            },
        });

        const lpsGroup = captioned("tabela lps (maior prefixo que também é sufixo)");
        drawCells(lpsGroup, buildLps(pattern.join("")).map(String), { compact: true, nowrap: true, top: (i) => pattern[i] });
        shell.stage.append(textGroup, patternGroup, lpsGroup);
    };

    const onEdit = () => {
        view = undefined;
        draw();
        shell.say(hint);
    };
    textField.input.addEventListener("input", onEdit);
    patternField.input.addEventListener("input", onEdit);

    const run = () => {
        const text = textField.input.value;
        const pattern = patternField.input.value;
        if (!text || !pattern) return shell.say("Preencha o texto e o padrão.", "error");
        if (pattern.length > text.length) return shell.say("O padrão é maior que o texto.", "error");
        const steps = kmpSteps(text, pattern);
        runSteps(shell, steps.length, 650, (index) => {
            view = steps[index];
            draw();
            shell.say(`Passo ${index + 1} de ${steps.length}: ${steps[index].message}`, index === steps.length - 1 ? "success" : "info");
        });
    };

    shell.onStop = () => {
        view = undefined;
        draw();
        shell.say("Execução interrompida.");
    };

    const reset = () => {
        textField.input.value = initial[0] ?? "";
        patternField.input.value = initial[1] ?? "";
        onEdit();
    };

    onEnter(textField.input, run);
    onEnter(patternField.input, run);
    shell.controls.append(
        row(textField.wrap, patternField.wrap),
        row(actionButton("Buscar com KMP", run), actionButton("Reiniciar", reset, "ghost")),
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
function createVisualization(kind: VisualizationKind, items: string[]): HTMLElement {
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
        case "deque": return dequeViz(items);
        case "priority-queue": return priorityQueueViz(items);
        case "heap": return heapViz(items);
        case "linked-list": return linkedListViz(items);
        case "graph": return graphViz(items);
        case "bfs": return traversalViz(items, "bfs");
        case "dfs": return traversalViz(items, "dfs");
        case "greedy": return greedyViz(items);
        case "backtracking": return backtrackingViz(items);
        case "sliding-window": return slidingWindowViz(items);
        case "dynamic-programming": return dynamicProgrammingViz(items);
        case "dsu": return dsuViz(items);
        case "segment-tree": return segmentTreeViz(items);
        case "fenwick": return fenwickViz(items);
        case "sparse-table": return sparseTableViz(items);
        case "dijkstra": return dijkstraViz(items);
        case "kruskal": return kruskalViz(items);
        case "prim": return primViz(items);
        case "topological-sort": return topologicalSortViz(items);
        case "bitmask-dp": return bitmaskDpViz(items);
        case "kmp": return kmpViz(items);
    }
}

/* ================================================================== */
/* 3. PÁGINA                                                           */
/* ================================================================== */

type LearningSection = "algoritimos" | "estruturas";
type LearningCategoryId =
    | "linear"
    | "hash-tables"
    | "heaps"
    | "graphs"
    | "sorting"
    | "searching"
    | "techniques"
    | "graph-algorithms"
    | "paradigms"
    | "advanced"
    | "string-algorithms";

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
        /** Exemplos por linguagem; o usuário escolhe qual ver. */
        code?: Partial<Record<CodeLanguage, string>>;
    };
}

const learningCategories: Record<LearningSection, Record<string, string>> = {
    estruturas: {
        linear: "Estruturas lineares",
        "hash-tables": "Tabelas de dispersão",
        heaps: "Heaps e filas de prioridade",
        graphs: "Grafos",
        advanced: "Estruturas avançadas",
    },
    algoritimos: {
        sorting: "Ordenação",
        searching: "Busca",
        techniques: "Técnicas",
        "graph-algorithms": "Algoritmos em grafos",
        paradigms: "Paradigmas de projeto",
        "string-algorithms": "Algoritmos em strings",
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
            code: codeExamples["arrays"],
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
            code: codeExamples["strings"],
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
            code: codeExamples["matrizes"],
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
            code: codeExamples["dicionarios"],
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
            code: codeExamples["sets"],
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
            code: codeExamples["pilhas"],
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
            code: codeExamples["filas"],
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
            code: codeExamples["ordenacao"],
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
            code: codeExamples["busca-binaria"],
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
            code: codeExamples["recursao"],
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
            code: codeExamples["prefix-sum"],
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
            code: codeExamples["two-pointers"],
        },
    },
    "deques": {
        name: "Deques",
        section: "estruturas",
        category: "linear",
        icon: `<svg viewBox="0 0 24 24" fill="currentColor"><path d="M3 12l4-4v3h10V8l4 4-4 4v-3H7v3l-4-4Z"/></svg>`,
        description: "Fila de duas pontas: insere e remove tanto no início quanto no fim.",
        details: {
            description: "Um deque (double-ended queue) permite inserir e remover elementos nas duas extremidades em O(1). Ele generaliza a pilha e a fila: usando só uma ponta vira pilha, e entrando por uma ponta e saindo pela outra vira fila. Também é a base de técnicas como a janela deslizante com máximo ou mínimo.",
            visualization: { kind: "deque", items: ["10", "20", "30"] },
            complexity: [
                { operation: "Inserir nas pontas", value: "O(1)" },
                { operation: "Remover nas pontas", value: "O(1)" },
                { operation: "Ver as pontas (peek)", value: "O(1)" },
                { operation: "Busca", value: "O(n)" },
            ],
            code: codeExamples["deques"],
        },
    },
    "priority-queue": {
        name: "Priority Queue",
        section: "estruturas",
        category: "heaps",
        icon: `<svg viewBox="0 0 24 24" fill="currentColor"><path d="M3 6h10v2H3V6Zm0 5h8v2H3v-2Zm0 5h6v2H3v-2Zm15-11 4 5h-3v8h-2v-8h-3l4-5Z"/></svg>`,
        description: "Cada elemento tem uma prioridade: sai primeiro o mais urgente, não o mais antigo.",
        details: {
            description: "Uma fila de prioridade remove sempre o elemento mais urgente (aqui, o menor número de prioridade), não importa a ordem de chegada. Em caso de empate, sai quem chegou primeiro. Costuma ser implementada com um heap binário e é usada em escalonadores de tarefas, no algoritmo de Dijkstra e no A*.",
            visualization: { kind: "priority-queue", items: ["relatório:3", "urgente:1", "e-mail:2"] },
            complexity: [
                { operation: "Enqueue (com heap)", value: "O(log n)" },
                { operation: "Dequeue (com heap)", value: "O(log n)" },
                { operation: "Peek", value: "O(1)" },
                { operation: "Enqueue (lista ordenada)", value: "O(n)" },
                { operation: "Dequeue (lista ordenada)", value: "O(1)" },
            ],
            code: codeExamples["priority-queue"],
        },
    },
    "heap": {
        name: "Heap",
        section: "estruturas",
        category: "heaps",
        icon: `<svg viewBox="0 0 24 24" fill="currentColor"><path fill-rule="evenodd" d="M12 2.5a3 3 0 1 0 0 6 3 3 0 0 0 0-6Zm-6.5 12a3 3 0 1 0 0 6 3 3 0 0 0 0-6Zm13 0a3 3 0 1 0 0 6 3 3 0 0 0 0-6ZM11.1 8l-4.6 7 1 .65 4.6-7L11.1 8Zm1.8 0 4.6 7-1 .65-4.6-7 1-.65Z"/></svg>`,
        description: "Árvore binária completa em um array, com o menor (ou maior) valor sempre na raiz.",
        details: {
            description: "Um heap é uma árvore binária completa que respeita a propriedade do heap: em um min-heap cada pai é menor ou igual aos filhos (no max-heap, maior ou igual), então a raiz é sempre o mínimo (ou o máximo). Ele cabe em um array: os filhos de i ficam em 2i + 1 e 2i + 2, e o pai em ⌊(i − 1) / 2⌋. Inserir faz o elemento subir (sift up); extrair a raiz coloca o último elemento no topo e o faz descer (sift down).",
            visualization: { kind: "heap", items: ["5", "3", "8", "1", "9"] },
            complexity: [
                { operation: "Inserir", value: "O(log n)" },
                { operation: "Extrair a raiz", value: "O(log n)" },
                { operation: "Ver a raiz (peek)", value: "O(1)" },
                { operation: "Construir a partir de n elementos", value: "O(n)" },
                { operation: "Buscar um valor qualquer", value: "O(n)" },
            ],
            code: codeExamples["heap"],
        },
    },
    "linked-list": {
        name: "Listas Encadeadas",
        section: "estruturas",
        category: "linear",
        icon: `<svg viewBox="0 0 24 24" fill="currentColor"><path fill-rule="evenodd" d="M2 8h6v8H2V8Zm1.5 1.5v5h3v-5h-3ZM9 11.25h2v1.5H9v-1.5ZM11 8h6v8h-6V8Zm1.5 1.5v5h3v-5h-3ZM18 11.25h1v1.5h-1v-1.5ZM19 8h3v8h-3V8Z"/></svg>`,
        description: "Sequência de nós, cada um apontando para o próximo; inserir no início é O(1).",
        details: {
            description: "Uma lista encadeada guarda cada valor em um nó que aponta para o próximo; o último aponta para null. Não há índices nem memória contígua: para chegar ao i-ésimo nó é preciso percorrer a lista desde a cabeça. Em troca, inserir ou remover no início é O(1) e nenhum elemento precisa ser deslocado.",
            visualization: { kind: "linked-list", items: ["10", "20", "30"] },
            complexity: [
                { operation: "Acesso pelo índice", value: "O(n)" },
                { operation: "Busca", value: "O(n)" },
                { operation: "Inserir no início", value: "O(1)" },
                { operation: "Inserir no fim (só com a cabeça)", value: "O(n)" },
                { operation: "Remover do início", value: "O(1)" },
                { operation: "Remover do meio ou do fim", value: "O(n)" },
            ],
            code: codeExamples["linked-list"],
        },
    },
    "graphs": {
        name: "Grafos",
        section: "estruturas",
        category: "graphs",
        icon: `<svg viewBox="0 0 24 24" fill="currentColor"><path fill-rule="evenodd" d="M6 3a3 3 0 1 0 0 6 3 3 0 0 0 0-6Zm12 0a3 3 0 1 0 0 6 3 3 0 0 0 0-6ZM12 15a3 3 0 1 0 0 6 3 3 0 0 0 0-6ZM8.6 6.2h6.8v1.6H8.6V6.2Zm-.5 2.5 2.9 6.9-1.5.6-2.9-6.9 1.5-.6Zm7.8 0 1.5.6-2.9 6.9-1.5-.6 2.9-6.9Z"/></svg>`,
        description: "Vértices ligados por arestas: modelam redes, mapas, dependências e relações.",
        details: {
            description: "Um grafo é um conjunto de vértices (nós) ligados por arestas. Pode ser direcionado ou não, com ou sem pesos. As duas representações mais comuns são a lista de adjacência (cada vértice guarda seus vizinhos: espaço O(V + E), ótima para grafos esparsos) e a matriz de adjacência (tabela V × V: espaço O(V²), verifica uma aresta em O(1)).",
            visualization: { kind: "graph", items: ["A", "B", "C", "D", "E", "A-B", "A-C", "B-D", "C-D", "D-E"] },
            complexity: [
                { operation: "Adicionar vértice (lista)", value: "O(1)" },
                { operation: "Adicionar aresta (lista)", value: "O(1)" },
                { operation: "Verificar aresta (lista)", value: "O(grau do vértice)" },
                { operation: "Verificar aresta (matriz)", value: "O(1)" },
                { operation: "Percorrer vizinhos (lista)", value: "O(grau do vértice)" },
                { operation: "Espaço (lista / matriz)", value: "O(V + E) / O(V²)" },
            ],
            code: codeExamples["graphs"],
        },
    },
    "bfs": {
        name: "BFS",
        section: "algoritimos",
        category: "graph-algorithms",
        icon: `<svg viewBox="0 0 24 24" fill="currentColor"><path d="M11 3h2v4h-2V3ZM6 8h12v2H6V8Zm0 0h2v4H6V8Zm10 0h2v4h-2V8Zm-5 0h2v4h-2V8ZM3 14h6v4H3v-4Zm12 0h6v4h-6v-4ZM3 19.5h18V21H3v-1.5Z"/></svg>`,
        description: "Busca em largura: explora o grafo em camadas, usando uma fila.",
        details: {
            description: "A busca em largura (BFS) visita primeiro o vértice inicial, depois todos os seus vizinhos, depois os vizinhos dos vizinhos, e assim por diante, usando uma fila. Em grafos sem pesos ela encontra o menor caminho em número de arestas. Marcar o vértice ao enfileirá-lo (e não ao visitá-lo) evita que ele entre duas vezes na fila.",
            visualization: { kind: "bfs", items: ["A", "B", "C", "D", "E", "A-B", "A-C", "B-D", "C-D", "D-E"] },
            complexity: [
                { operation: "Tempo", value: "O(V + E)" },
                { operation: "Espaço", value: "O(V)" },
                { operation: "Estrutura auxiliar", value: "Fila" },
                { operation: "Menor caminho (sem pesos)", value: "Sim" },
            ],
            code: codeExamples["bfs"],
        },
    },
    "dfs": {
        name: "DFS",
        section: "algoritimos",
        category: "graph-algorithms",
        icon: `<svg viewBox="0 0 24 24" fill="currentColor"><path d="M4 3h6v4H4V3Zm2 5h2v4h4v2H8v4h8v-2h-2v-2h6v4h-2v2H6v-2H4V8h2Zm10 0h4v4h-4V8Z"/></svg>`,
        description: "Busca em profundidade: mergulha por um caminho até o fim antes de voltar.",
        details: {
            description: "A busca em profundidade (DFS) segue um caminho o mais fundo possível antes de voltar (backtrack) e tentar outro vizinho. Na versão recursiva, a própria pilha de chamadas guarda o caminho atual. Serve para detectar ciclos, achar componentes conectados, fazer ordenação topológica e resolver labirintos.",
            visualization: { kind: "dfs", items: ["A", "B", "C", "D", "E", "A-B", "A-C", "B-D", "C-D", "D-E"] },
            complexity: [
                { operation: "Tempo", value: "O(V + E)" },
                { operation: "Espaço (profundidade da recursão)", value: "O(V)" },
                { operation: "Estrutura auxiliar", value: "Pilha (ou recursão)" },
                { operation: "Menor caminho", value: "Não garante" },
            ],
            code: codeExamples["dfs"],
        },
    },
    "greedy": {
        name: "Greedy",
        section: "algoritimos",
        category: "paradigms",
        icon: `<svg viewBox="0 0 24 24" fill="currentColor"><path fill-rule="evenodd" d="M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Zm0 2a7 7 0 1 1 0 14 7 7 0 0 1 0-14Zm0 4a3 3 0 1 0 0 6 3 3 0 0 0 0-6Z"/></svg>`,
        description: "Em cada passo escolhe a melhor opção local, esperando chegar à melhor solução global.",
        details: {
            description: "Um algoritmo guloso (greedy) toma sempre a decisão que parece melhor naquele momento e nunca volta atrás. É simples e rápido, mas só garante a solução ótima quando o problema tem a propriedade da escolha gulosa. No troco com moedas {25, 10, 5, 1} ele acerta; com {4, 3, 1} e valor 6 ele devolve 4 + 1 + 1 (3 moedas), enquanto 3 + 3 usa apenas 2. Teste isso na demonstração.",
            visualization: { kind: "greedy", items: ["25", "10", "5", "1"] },
            complexity: [
                { operation: "Ordenar as moedas", value: "O(m log m)" },
                { operation: "Escolher as moedas", value: "O(m + k)" },
                { operation: "Espaço extra", value: "O(k)" },
                { operation: "Garante o ótimo?", value: "Só se o problema permitir" },
            ],
            code: codeExamples["greedy"],
        },
    },
    "backtracking": {
        name: "Backtracking",
        section: "algoritimos",
        category: "paradigms",
        icon: `<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 5V2L7 6.5 12 11V8a5 5 0 1 1-5 5H5a7 7 0 1 0 7-8Z"/></svg>`,
        description: "Tenta construir a solução passo a passo e desfaz a escolha ao chegar a um beco sem saída.",
        details: {
            description: "Backtracking é uma busca recursiva por tentativa e erro: escolhe uma opção, avança e, se descobrir que o caminho não leva a lugar nenhum, desfaz a escolha (backtrack) e tenta a próxima. Podar caminhos inválidos cedo é o que o torna muito melhor que testar todas as combinações. O exemplo clássico é o problema das N rainhas.",
            visualization: { kind: "backtracking", items: ["4"] },
            complexity: [
                { operation: "N rainhas (pior caso)", value: "O(n!)" },
                { operation: "Espaço (profundidade da recursão)", value: "O(n)" },
                { operation: "Ideia central", value: "Escolher, explorar, desfazer" },
                { operation: "Efeito da poda", value: "Descarta ramos inteiros" },
            ],
            code: codeExamples["backtracking"],
        },
    },
    "sliding-window": {
        name: "Sliding Window",
        section: "algoritimos",
        category: "techniques",
        icon: `<svg viewBox="0 0 24 24" fill="currentColor"><path fill-rule="evenodd" d="M3 5h18v14H3V5Zm2 2v10h6V7H5Zm8 2h2v6h-2V9Zm4 1h2v4h-2v-4Z"/></svg>`,
        description: "Mantém uma janela que desliza pela lista, atualizando o resultado sem recalcular tudo.",
        details: {
            description: "Na janela deslizante (sliding window) um intervalo de tamanho fixo, ou variável, percorre a lista: ao avançar, um elemento entra e outro sai, e o resultado é atualizado em O(1) em vez de recalcular o intervalo inteiro. Aqui calculamos a maior soma de k elementos consecutivos.",
            visualization: { kind: "sliding-window", items: ["2", "1", "5", "1", "3", "2"] },
            complexity: [
                { operation: "Tempo", value: "O(n)" },
                { operation: "Espaço extra", value: "O(1)" },
                { operation: "Força bruta equivalente", value: "O(n · k)" },
                { operation: "Janela", value: "Fixa ou variável" },
            ],
            code: codeExamples["sliding-window"],
        },
    },
    "dynamic-programming": {
        name: "Programação Dinâmica",
        section: "algoritimos",
        category: "paradigms",
        icon: `<svg viewBox="0 0 24 24" fill="currentColor"><path d="M4 20v-4h4v-4h4V8h4V4h4v16H4Z"/></svg>`,
        description: "Resolve cada subproblema uma só vez e guarda a resposta em uma tabela.",
        details: {
            description: "A programação dinâmica divide um problema em subproblemas que se repetem e guarda cada resposta (memoização ou tabulação) para não recalcular. Serve quando há subproblemas sobrepostos e subestrutura ótima. No troco mínimo, dp[v] é o menor número de moedas que formam o valor v: dp[v] = min(dp[v − moeda] + 1). Diferente do guloso, ela acerta mesmo com moedas como {4, 3, 1}.",
            visualization: { kind: "dynamic-programming", items: ["1", "3", "4"] },
            complexity: [
                { operation: "Tempo", value: "O(valor · moedas)" },
                { operation: "Espaço", value: "O(valor)" },
                { operation: "Recursão sem memoização", value: "Exponencial" },
                { operation: "Garante o ótimo?", value: "Sim" },
            ],
            code: codeExamples["dynamic-programming"],
        },
    },
    "dsu": {
        name: "DSU",
        section: "estruturas",
        category: "advanced",
        icon: `<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 3a3 3 0 1 0 0 6 3 3 0 0 0 0-6Zm-6 12a3 3 0 1 0 0 6 3 3 0 0 0 0-6Zm12 0a3 3 0 1 0 0 6 3 3 0 0 0 0-6ZM11 8.5 7 14.5l1.2.8 4-6L11 8.5Zm2 0 4 6-1.2.8-4-6L13 8.5Z"/></svg>`,
        description: "Union-Find: junta conjuntos e diz se dois elementos estão no mesmo grupo quase em O(1).",
        details: {
            description: "A DSU (Disjoint Set Union, ou Union-Find) mantém uma partição de elementos em conjuntos disjuntos. Cada conjunto é uma árvore em que todo elemento aponta para um pai e a raiz representa o conjunto. find(x) sobe até a raiz; union(a, b) liga as raízes de dois conjuntos. Com união por tamanho e compressão de caminho, cada operação custa O(α(n)), na prática constante. Troque o modo na demonstração para ver a diferença sem otimizações.",
            visualization: { kind: "dsu", items: ["8"] },
            complexity: [
                { operation: "find (com otimizações)", value: "O(α(n)) amortizado" },
                { operation: "union (com otimizações)", value: "O(α(n)) amortizado" },
                { operation: "find / union (sem otimizações)", value: "O(n) no pior caso" },
                { operation: "Espaço", value: "O(n)" },
            ],
            code: codeExamples["dsu"],
        },
    },
    "segment-tree": {
        name: "Segment Tree",
        section: "estruturas",
        category: "advanced",
        icon: `<svg viewBox="0 0 24 24" fill="currentColor"><path d="M4 4h16v3H4V4Zm0 6h7v3H4v-3Zm9 0h7v3h-7v-3ZM4 16h3v3H4v-3Zm4.5 0h3v3h-3v-3Zm4.5 0h3v3h-3v-3Zm4.5 0H20v3h-2.5v-3Z"/></svg>`,
        description: "Árvore que guarda resultados de intervalos: consulta e atualização em O(log n).",
        details: {
            description: "Uma árvore de segmentos guarda em cada nó o resultado (aqui, a soma) de um intervalo do array: a raiz cobre tudo e cada filho cobre uma metade. Uma consulta de intervalo combina no máximo O(log n) nós, e atualizar uma posição só recalcula os nós do caminho da folha até a raiz. Serve para soma, mínimo, máximo, mdc e outras operações associativas.",
            visualization: { kind: "segment-tree", items: ["2", "1", "5", "3", "4", "2"] },
            complexity: [
                { operation: "Construção", value: "O(n)" },
                { operation: "Consulta de intervalo", value: "O(log n)" },
                { operation: "Atualização pontual", value: "O(log n)" },
                { operation: "Espaço", value: "O(n) (até 4n posições)" },
            ],
            code: codeExamples["segment-tree"],
        },
    },
    "fenwick-tree": {
        name: "Fenwick Tree",
        section: "estruturas",
        category: "advanced",
        icon: `<svg viewBox="0 0 24 24" fill="currentColor"><path d="M3 18h3v3H3v-3Zm5-5h3v8H8v-8Zm5 2h3v6h-3v-6Zm5-8h3v14h-3V7Z"/></svg>`,
        description: "Árvore indexada binária: somas de prefixo e atualizações em O(log n) com pouco código.",
        details: {
            description: "A Fenwick Tree (Binary Indexed Tree) guarda em tree[i] a soma de um bloco que termina em i e tem tamanho igual ao bit menos significativo de i (i & −i). Para somar um prefixo, vai-se subtraindo esse bit (i −= i & −i); para atualizar, vai-se somando (i += i & −i). É mais curta e rápida que a árvore de segmentos, mas serve só para operações invertíveis, como a soma.",
            visualization: { kind: "fenwick", items: ["3", "2", "5", "1", "4", "6", "2", "7"] },
            complexity: [
                { operation: "Construção", value: "O(n log n)" },
                { operation: "Soma de prefixo", value: "O(log n)" },
                { operation: "Soma de intervalo", value: "O(log n)" },
                { operation: "Atualização pontual", value: "O(log n)" },
                { operation: "Espaço", value: "O(n)" },
            ],
            code: codeExamples["fenwick-tree"],
        },
    },
    "sparse-table": {
        name: "Sparse Table",
        section: "estruturas",
        category: "advanced",
        icon: `<svg viewBox="0 0 24 24" fill="currentColor"><path d="M3 4h18v3H3V4Zm0 5h14v3H3V9Zm0 5h10v3H3v-3Zm0 5h6v2H3v-2Z"/></svg>`,
        description: "Pré-calcula mínimos de blocos de tamanho 2ᵏ para responder consultas de mínimo em O(1).",
        details: {
            description: "A Sparse Table guarda, para cada posição i e cada k, o mínimo do bloco de tamanho 2ᵏ que começa em i. Como o mínimo é idempotente (considerar um elemento duas vezes não muda o resultado), uma consulta [l, r] usa dois blocos de tamanho 2ᵏ, com k = ⌊log₂(tamanho)⌋, que podem se sobrepor, e responde em O(1). O preço é a pré-computação O(n log n) e o fato de a tabela ser estática: mudar um valor exige reconstruí-la.",
            visualization: { kind: "sparse-table", items: ["5", "2", "4", "7", "1", "3", "6", "2"] },
            complexity: [
                { operation: "Construção", value: "O(n log n)" },
                { operation: "Consulta de mínimo", value: "O(1)" },
                { operation: "Atualização", value: "O(n log n) (reconstruir)" },
                { operation: "Espaço", value: "O(n log n)" },
            ],
            code: codeExamples["sparse-table"],
        },
    },
    "dijkstra": {
        name: "Dijkstra",
        section: "algoritimos",
        category: "graph-algorithms",
        icon: `<svg viewBox="0 0 24 24" fill="currentColor"><path d="M5 3a3 3 0 1 0 0 6 3 3 0 0 0 0-6Zm14 12a3 3 0 1 0 0 6 3 3 0 0 0 0-6ZM8 5h6a4 4 0 0 1 4 4v3h-2V9a2 2 0 0 0-2-2H8V5Zm8 7h4l-2 3-2-3Z"/></svg>`,
        description: "Menor caminho a partir de uma origem em grafos com pesos não negativos.",
        details: {
            description: "O algoritmo de Dijkstra encontra a menor distância da origem até todos os vértices de um grafo com pesos não negativos. A cada passo ele extrai o vértice pendente de menor distância (com uma fila de prioridade) e relaxa suas arestas: se passar por ele encurta o caminho até um vizinho, a distância é atualizada. Com pesos negativos ele pode errar (use Bellman-Ford).",
            visualization: { kind: "dijkstra", items: ["A", "B", "C", "D", "E", "F", "A-B:7", "A-C:9", "A-F:14", "B-C:10", "B-D:15", "C-D:11", "C-F:2", "D-E:6", "E-F:9"] },
            complexity: [
                { operation: "Com heap (fila de prioridade)", value: "O((V + E) log V)" },
                { operation: "Com array simples", value: "O(V²)" },
                { operation: "Espaço", value: "O(V)" },
                { operation: "Pesos negativos", value: "Não suporta" },
            ],
            code: codeExamples["dijkstra"],
        },
    },
    "kruskal": {
        name: "Kruskal",
        section: "algoritimos",
        category: "graph-algorithms",
        icon: `<svg viewBox="0 0 24 24" fill="currentColor"><path d="M4 20 10 4h2l6 16h-2.2L11 7.6 6.2 20H4Zm13-9h4v2h-4v-2Z"/></svg>`,
        description: "Árvore geradora mínima: pega as arestas mais leves que não formam ciclo.",
        details: {
            description: "O algoritmo de Kruskal constrói a árvore geradora mínima (MST) ordenando as arestas por peso e adicionando cada uma, da menor para a maior, desde que ela não feche um ciclo. A verificação de ciclo é feita com uma DSU: se os dois extremos já estão no mesmo conjunto, a aresta é descartada. Em um grafo desconexo ele devolve uma floresta geradora mínima.",
            visualization: { kind: "kruskal", items: ["A", "B", "C", "D", "E", "F", "A-B:7", "A-C:9", "A-F:14", "B-C:10", "B-D:15", "C-D:11", "C-F:2", "D-E:6", "E-F:9"] },
            complexity: [
                { operation: "Ordenar as arestas", value: "O(E log E)" },
                { operation: "Verificações com DSU", value: "O(E α(V))" },
                { operation: "Total", value: "O(E log E)" },
                { operation: "Espaço", value: "O(V + E)" },
            ],
            code: codeExamples["kruskal"],
        },
    },
    "prim": {
        name: "Prim",
        section: "algoritimos",
        category: "graph-algorithms",
        icon: `<svg viewBox="0 0 24 24" fill="currentColor"><path d="M11 3h2v5h-2V3Zm1 5-5.5 5.5 1.4 1.4L12 10.8l4.1 4.1 1.4-1.4L12 8Zm-6 7a3 3 0 1 0 0 6 3 3 0 0 0 0-6Zm12 0a3 3 0 1 0 0 6 3 3 0 0 0 0-6Z"/></svg>`,
        description: "Árvore geradora mínima: cresce a partir de um vértice, sempre pela aresta mais leve que sai da árvore.",
        details: {
            description: "O algoritmo de Prim também constrói a árvore geradora mínima, mas cresce a partir de um vértice inicial: a cada passo adiciona a aresta de menor peso que liga a árvore atual a um vértice de fora. Com uma fila de prioridade guardando as arestas candidatas, ele costuma ser mais eficiente que Kruskal em grafos densos. Só alcança os vértices conectados ao inicial.",
            visualization: { kind: "prim", items: ["A", "B", "C", "D", "E", "F", "A-B:7", "A-C:9", "A-F:14", "B-C:10", "B-D:15", "C-D:11", "C-F:2", "D-E:6", "E-F:9"] },
            complexity: [
                { operation: "Com heap (fila de prioridade)", value: "O(E log V)" },
                { operation: "Com array simples", value: "O(V²)" },
                { operation: "Espaço", value: "O(V + E)" },
                { operation: "Grafo desconexo", value: "Só a componente do início" },
            ],
            code: codeExamples["prim"],
        },
    },
    "topological-sort": {
        name: "Topological Sort",
        section: "algoritimos",
        category: "graph-algorithms",
        icon: `<svg viewBox="0 0 24 24" fill="currentColor"><path d="M4 4h9v3H4V4Zm0 6h9v3H4v-3Zm0 6h9v3H4v-3Zm13-12h3v11h2.5L18.5 21 14.5 15H17V4Z"/></svg>`,
        description: "Ordena os vértices de um grafo dirigido sem ciclos respeitando as dependências.",
        details: {
            description: "A ordenação topológica coloca os vértices de um DAG (grafo dirigido acíclico) em uma ordem em que toda aresta u → v tem u antes de v. No algoritmo de Kahn, repete-se: tira da fila um vértice sem dependências pendentes (grau de entrada 0), coloca-o na ordem e diminui o grau de entrada dos seus destinos. Se sobrarem vértices, há um ciclo e não existe ordem válida.",
            visualization: { kind: "topological-sort", items: ["A", "B", "C", "D", "E", "F", "A-B", "A-C", "B-D", "C-D", "D-E", "F-C"] },
            complexity: [
                { operation: "Tempo", value: "O(V + E)" },
                { operation: "Espaço", value: "O(V)" },
                { operation: "Detecta ciclo", value: "Sim (ordem incompleta)" },
                { operation: "A ordem é única?", value: "Nem sempre" },
            ],
            code: codeExamples["topological-sort"],
        },
    },
    "bitmask-dp": {
        name: "Bitmask DP",
        section: "algoritimos",
        category: "paradigms",
        icon: `<svg viewBox="0 0 24 24" fill="currentColor"><path fill-rule="evenodd" d="M4 4h6v10H4V4Zm2 2v6h2V6H6Zm8-2h2v10h-2V4Zm-10 13h16v2H4v-2Z"/></svg>`,
        description: "Usa os bits de um inteiro para representar subconjuntos e fazer programação dinâmica sobre eles.",
        details: {
            description: "Na DP com bitmask, um inteiro representa um subconjunto: o bit i ligado significa que o elemento i está no conjunto. Isso permite indexar uma tabela dp[mascara] com os 2ⁿ subconjuntos e testar, ligar ou desligar elementos com operações de bits: mascara & (1 << i), mascara | (1 << i), mascara ^ (1 << i). No problema da atribuição, dp[mascara] é o menor custo de atribuir os primeiros k trabalhadores às tarefas da máscara (k = quantidade de bits ligados).",
            visualization: { kind: "bitmask-dp", items: ["9 2 7", "6 4 3", "5 8 1"] },
            complexity: [
                { operation: "Tempo", value: "O(2ⁿ · n)" },
                { operation: "Espaço", value: "O(2ⁿ)" },
                { operation: "Limite prático", value: "n ≲ 20" },
                { operation: "Testar ou alterar um bit", value: "O(1)" },
            ],
            code: codeExamples["bitmask-dp"],
        },
    },
    "kmp": {
        name: "KMP",
        section: "algoritimos",
        category: "string-algorithms",
        icon: `<svg viewBox="0 0 24 24" fill="currentColor"><path fill-rule="evenodd" d="M10 3a7 7 0 1 0 4.2 12.6l5.1 5.1 1.4-1.4-5.1-5.1A7 7 0 0 0 10 3Zm0 2a5 5 0 1 1 0 10 5 5 0 0 1 0-10Z"/></svg>`,
        description: "Busca de padrão em texto sem reler o texto, usando a tabela de prefixos (lps).",
        details: {
            description: "O KMP (Knuth-Morris-Pratt) procura um padrão em um texto em O(n + m) sem nunca recuar no texto. Para isso pré-calcula a tabela lps: lps[i] é o tamanho da maior borda de padrão[0..i], isto é, o maior prefixo que também é sufixo. Quando há um erro depois de j caracteres casados, em vez de recomeçar o padrão do zero ele continua de j = lps[j − 1], reaproveitando o que já casou.",
            visualization: { kind: "kmp", items: ["aabaabaaa", "aabaa"] },
            complexity: [
                { operation: "Construir a tabela lps", value: "O(m)" },
                { operation: "Busca no texto", value: "O(n)" },
                { operation: "Total", value: "O(n + m)" },
                { operation: "Espaço extra", value: "O(m)" },
                { operation: "Força bruta equivalente", value: "O(n · m)" },
            ],
            code: codeExamples["kmp"],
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

const codeLanguageStorageKey = "estruturas-algoritmos:linguagem-do-codigo";

function loadCodeLanguage(): CodeLanguage {
    try {
        const saved = localStorage.getItem(codeLanguageStorageKey);
        if (saved && Object.keys(codeLanguages).includes(saved)) return saved as CodeLanguage;
    } catch {
        // localStorage indisponível: usa a linguagem padrão
    }
    return "typescript";
}

function saveCodeLanguage(language: CodeLanguage) {
    try {
        localStorage.setItem(codeLanguageStorageKey, language);
    } catch {
        // sem persistência, a escolha vale apenas nesta sessão
    }
}

// A linguagem escolhida vale para todos os conteúdos e é lembrada entre visitas.
let preferredCodeLanguage = loadCodeLanguage();

function createCodeCard(examples: Partial<Record<CodeLanguage, string>> | undefined) {
    const codeSection = makeElement("section", "code-card");
    const codeHeading = makeElement("header", "code-heading");
    const codeTitle = makeElement("h3");
    codeHeading.append(codeTitle);
    const pre = makeElement("pre");
    const codeElement = makeElement("code");
    pre.append(codeElement);

    const languages = (Object.keys(codeLanguages) as CodeLanguage[]).filter((language) => examples?.[language]);
    if (!examples || languages.length === 0) {
        codeTitle.textContent = "Exemplo de implementação";
        codeElement.textContent = "Exemplo de implementação será adicionado futuramente.";
        codeSection.append(codeHeading, pre);
        return codeSection;
    }

    const sources = examples;
    let current: CodeLanguage = languages.includes(preferredCodeLanguage) ? preferredCodeLanguage : languages[0];

    const copyButton = makeElement("button", "copy-button", "Copiar");
    copyButton.type = "button";
    copyButton.addEventListener("click", async () => {
        try {
            await navigator.clipboard.writeText(sources[current] ?? "");
            copyButton.textContent = "Copiado";
            setTimeout(() => { copyButton.textContent = "Copiar"; }, 1400);
        } catch {
            copyButton.textContent = "Indisponível";
        }
    });
    codeHeading.append(copyButton);

    const tabs = makeElement("div", "code-tabs");
    tabs.setAttribute("role", "tablist");
    tabs.setAttribute("aria-label", "Linguagem do exemplo");
    pre.setAttribute("role", "tabpanel");
    pre.tabIndex = 0;

    const tabButtons = new Map<CodeLanguage, HTMLButtonElement>();

    const showLanguage = (language: CodeLanguage) => {
        current = language;
        codeTitle.textContent = `Exemplo em ${codeLanguages[language]}`;
        codeElement.textContent = sources[language] ?? "";
        copyButton.textContent = "Copiar";
        tabButtons.forEach((button, buttonLanguage) => {
            const selected = buttonLanguage === language;
            button.setAttribute("aria-selected", String(selected));
            button.tabIndex = selected ? 0 : -1;
        });
    };

    const choose = (language: CodeLanguage) => {
        preferredCodeLanguage = language;
        saveCodeLanguage(language);
        showLanguage(language);
    };

    languages.forEach((language, index) => {
        const button = makeElement("button", "code-tab", codeLanguages[language]);
        button.type = "button";
        button.setAttribute("role", "tab");
        button.addEventListener("click", () => choose(language));
        button.addEventListener("keydown", (event) => {
            if (event.key !== "ArrowRight" && event.key !== "ArrowLeft") return;
            event.preventDefault();
            const step = event.key === "ArrowRight" ? 1 : -1;
            const next = languages[(index + step + languages.length) % languages.length];
            choose(next);
            tabButtons.get(next)?.focus();
        });
        tabButtons.set(language, button);
        tabs.append(button);
    });

    showLanguage(current);
    codeSection.append(codeHeading, tabs, pre);
    return codeSection;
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
    secondaryColumn.append(createCodeCard(content.details?.code));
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