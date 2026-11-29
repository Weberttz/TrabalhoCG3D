import { Mesh } from './mesh.js';
import { obterPlacasSalasNC2A } from './placasSalasNC2A.js';

const COLUNAS = 5;
const CELULA_X = 384;
const CELULA_Y = 96;
const MARGEM = 7;
const COR_BORDA = '#263947';

export function criarPlacasNC2A(gl, modelo) {
    if (!modelo) return null;
    const placas = obterPlacasSalasNC2A(modelo);
    if (!placas.length) return null;

    const atlas = document.createElement('canvas');
    atlas.width = COLUNAS * CELULA_X;
    atlas.height = Math.ceil(placas.length / COLUNAS) * CELULA_Y;
    const contexto = atlas.getContext('2d');
    contexto.fillStyle = COR_BORDA;
    contexto.fillRect(0, 0, atlas.width, atlas.height);
    contexto.textAlign = 'center';
    contexto.textBaseline = 'middle';

    const posicoes = [];
    const normais = [];
    const texturas = [];
    const uvBorda = [2 / atlas.width, 2 / atlas.height];

    function face(vertices, normal, uvs) {
        for (const i of [0, 1, 2, 0, 2, 3]) {
            posicoes.push(...vertices[i]);
            normais.push(...normal);
            texturas.push(...uvs[i]);
        }
    }

    for (const [indice, placa] of placas.entries()) {
        const u = indice % COLUNAS * CELULA_X + MARGEM;
        const v = Math.floor(indice / COLUNAS) * CELULA_Y + MARGEM;
        const largura = CELULA_X - 2 * MARGEM;
        const altura = CELULA_Y - 2 * MARGEM;
        contexto.fillStyle = '#f1eee4';
        contexto.fillRect(u, v, largura, altura);
        contexto.fillStyle = '#35576b';
        contexto.fillRect(u, v + altura - 9, largura, 9);
        contexto.fillStyle = '#102a3b';
        contexto.font = '600 40px Arial, sans-serif';
        const medida = contexto.measureText(placa.texto).width;
        if (medida > largura - 42) {
            contexto.font = `600 ${Math.floor(40 * (largura - 42) / medida)}px Arial, sans-serif`;
        }
        contexto.fillText(placa.texto, u + largura / 2, v + (altura - 9) / 2);
        contexto.fillStyle = '#73838b';
        for (const canto of [u + 10, u + largura - 10]) {
            contexto.beginPath();
            contexto.arc(canto, v + (altura - 9) / 2, 2.6, 0, Math.PI * 2);
            contexto.fill();
        }

        const { x, y, z, largura: w, altura: h, normalZ } = placa;
        const frente = [
            [x - w / 2 * normalZ, y - h / 2, z], [x + w / 2 * normalZ, y - h / 2, z],
            [x + w / 2 * normalZ, y + h / 2, z], [x - w / 2 * normalZ, y + h / 2, z]
        ];
        const tras = frente.map(([px, py, pz]) => [px, py, pz - 0.025 * normalZ]);
        const u0 = (u + 0.5) / atlas.width;
        const u1 = (u + largura - 0.5) / atlas.width;
        const v0 = 1 - (v + altura - 0.5) / atlas.height;
        const v1 = 1 - (v + 0.5) / atlas.height;
        face(frente, [0, 0, normalZ], [[u0, v0], [u1, v0], [u1, v1], [u0, v1]]);
        const normaisBorda = [[0, -1, 0], [normalZ, 0, 0], [0, 1, 0], [-normalZ, 0, 0]];
        for (let i = 0; i < 4; i++) {
            const j = (i + 1) % 4;
            face([frente[i], tras[i], tras[j], frente[j]], normaisBorda[i], [uvBorda, uvBorda, uvBorda, uvBorda]);
        }
    }

    const textura = gl.createTexture();
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, textura);
    const inverterY = gl.getParameter(gl.UNPACK_FLIP_Y_WEBGL);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, atlas);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, inverterY);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.generateMipmap(gl.TEXTURE_2D);
    return { malha: new Mesh(gl, posicoes, texturas, normais), textura };
}
