import { Mesh } from './mesh.js';

const ESCALA_PIXEL = 0.006;

export function criarNomesJogadores(gl) {
    const malha = new Mesh(gl,
        [-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0],
        [0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1]);
    const etiquetas = new Map();
    const canvas = document.createElement('canvas');
    const contexto = canvas.getContext('2d');
    const fonte = '700 25px Arial, sans-serif';

    function obter(nome) {
        const existente = etiquetas.get(nome);
        if (existente) return existente;

        contexto.font = fonte;
        canvas.width = Math.ceil(contexto.measureText(nome).width) + 26;
        canvas.height = 38;
        contexto.fillStyle = '#243b57';
        contexto.fillRect(0, 0, canvas.width, canvas.height);
        contexto.fillStyle = '#a3b6c9';
        contexto.fillRect(0, 0, canvas.width, 2);
        contexto.fillStyle = '#f7f3ea';
        contexto.font = fonte;
        contexto.textAlign = 'center';
        contexto.textBaseline = 'middle';
        contexto.fillText(nome, canvas.width / 2, canvas.height / 2 + 1);

        const textura = gl.createTexture();
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, textura);
        const inverterY = gl.getParameter(gl.UNPACK_FLIP_Y_WEBGL);
        gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, canvas);
        gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, inverterY);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        gl.generateMipmap(gl.TEXTURE_2D);

        const etiqueta = {
            largura: canvas.width * ESCALA_PIXEL,
            altura: canvas.height * ESCALA_PIXEL,
            material: { ambient: [0, 0, 0], specular: [0, 0, 0], emissiveMap: textura }
        };
        etiquetas.set(nome, etiqueta);
        return etiqueta;
    }

    return {
        malha,
        obter,
        manter(jogadores) {
            for (const [nome, etiqueta] of etiquetas) {
                if (jogadores.some(jogador => jogador.nome === nome)) continue;
                gl.deleteTexture(etiqueta.material.emissiveMap);
                etiquetas.delete(nome);
            }
        }
    };
}
