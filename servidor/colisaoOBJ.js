
import { readFile } from 'node:fs/promises';

export const RAIO_JOGADOR = 0.3;
export const ALTURA_JOGADOR = 1.7;
const MARGEM = 0.001;

export async function carregarColisoesOBJ(caminho, { incluirSemColisao = false } = {}) {
    const texto = await readFile(caminho, 'utf8');

    const vertices = [[]];
    const objetos = [];

    let objetoAtual = null;
    let materialAtual = null;

    function criarObjeto(nome) {
        objetoAtual = {
            nome,
            indices: new Set(),
            materiais: new Set()
        };

        objetos.push(objetoAtual);
    }

    for (const linhaBruta of texto.split(/\r?\n/)) {
        const linha = linhaBruta.trim();

        if (!linha || linha.startsWith('#')) continue;

        const [tipo, ...valores] = linha.split(/\s+/);

        if (tipo === 'v') {
            const posicao = valores.slice(0, 3).map(Number);

            if (
                posicao.length !== 3 ||
                !posicao.every(Number.isFinite)
            ) {
                throw new Error('Vértice OBJ inválido');
            }

            vertices.push(posicao);
        }

        if (tipo === 'o') {
            criarObjeto(valores.join(' '));
        }

        if (tipo === 'usemtl') {
            materialAtual = valores.join(' ');
        }

        if (tipo === 'f') {
            if (!objetoAtual) {
                criarObjeto('ObjetoSemNome');
            }
            if (materialAtual) objetoAtual.materiais.add(materialAtual);

            for (const valor of valores) {
                const indiceOriginal = Number(
                    valor.split('/')[0]
                );

                if (
                    !Number.isInteger(indiceOriginal) ||
                    indiceOriginal === 0
                ) {
                    throw new Error('Índice OBJ inválido');
                }

                const indice = indiceOriginal > 0
                    ? indiceOriginal
                    : vertices.length + indiceOriginal;

                if (!vertices[indice]) {
                    throw new Error('Face OBJ inválida');
                }

                objetoAtual.indices.add(indice);
            }
        }
    }

    const colisores = [];
    const semColisao = [];

    for (const objeto of objetos) {
        if (objeto.indices.size === 0) continue;

        // Objetos explicitamente marcados sem colisão.
        const ignorarColisao = /SemCol/i.test(objeto.nome);
        if (ignorarColisao && !incluirSemColisao) continue;

        const limites = {
            nome: objeto.nome,
            materiais: [...objeto.materiais],
            minimoX: Infinity,
            maximoX: -Infinity,
            minimoY: Infinity,
            maximoY: -Infinity,
            minimoZ: Infinity,
            maximoZ: -Infinity
        };

        for (const indice of objeto.indices) {
            const [x, y, z] = vertices[indice];

            limites.minimoX = Math.min(limites.minimoX, x);
            limites.maximoX = Math.max(limites.maximoX, x);

            limites.minimoY = Math.min(limites.minimoY, y);
            limites.maximoY = Math.max(limites.maximoY, y);

            limites.minimoZ = Math.min(limites.minimoZ, z);
            limites.maximoZ = Math.max(limites.maximoZ, z);
        }

        (ignorarColisao ? semColisao : colisores).push(limites);
    }

    function detectarColisao(x, y, z, portas = null, escala = 1) {
        const raio = RAIO_JOGADOR / escala;
        const altura = ALTURA_JOGADOR / escala;
        const margem = MARGEM / escala;

        for (const caixa of colisores) {
            const sobrepoeAltura =
                y < caixa.maximoY - margem &&
                y + altura > caixa.minimoY + margem;

            if (!sobrepoeAltura) continue;

            let pontoX = x;
            let pontoZ = z;

            const porta = portas?.get(caixa.nome);

            if (porta?.aberta) {
                const angulo = porta.sentido * Math.PI / 2;

                const c = Math.cos(angulo);
                const s = Math.sin(angulo);

                const dx = x - porta.pivoX;
                const dz = z - porta.pivoZ;

                // Rotação inversa do jogador em relação à porta.
                pontoX = porta.pivoX + c * dx - s * dz;
                pontoZ = porta.pivoZ + s * dx + c * dz;
            }

            const proximoX = Math.max(
                caixa.minimoX,
                Math.min(pontoX, caixa.maximoX)
            );

            const proximoZ = Math.max(
                caixa.minimoZ,
                Math.min(pontoZ, caixa.maximoZ)
            );

            const distanciaX = pontoX - proximoX;
            const distanciaZ = pontoZ - proximoZ;

            if (
                distanciaX * distanciaX +
                distanciaZ * distanciaZ <
                raio * raio
            ) {
                return caixa;
            }
        }

        return null;
    }

    return {
        totalObjetos: objetos.length,
        totalColisores: colisores.length,
        colisores,
        semColisao,
        nomesObjetos: objetos.map(objeto => objeto.nome),
        detectarColisao,

        posicaoBloqueada(x, y, z, portas = null, escala = 1) {
            return detectarColisao(x, y, z, portas, escala) !== null;
        }
    };
}
