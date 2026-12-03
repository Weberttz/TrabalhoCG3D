import { Mesh } from './mesh.js';
import { obterAmostrasPrimeiraPessoa, projetarTexturaPrimeiraPessoa } from './texturaPrimeiraPessoa.js';

const ACESSORIOS = {
    'chave.obj': {
        pega: [0.034, 0.002, 0], apoio: [-0.025, 0.015, -0.022], escala: 1.45,
        inclinacao: Math.PI * 0.43, giro: -0.57
    },
    'chave-boca-dupla.obj': {
        pega: [0.047, 0.005, 0], apoio: [-0.017, 0.014, -0.022], escala: 1,
        inclinacao: Math.PI * 0.39, giro: -0.70
    },
    'saco.obj': {
        pega: [0, 0.277, 0], apoio: [-0.012, 0.009, -0.045], escala: 0.74,
        inclinacao: 0, giro: 0, maoElevada: true
    },
    'pilha-aa.obj': {
        pega: [0, 0.014, 0], apoio: [-0.017, 0.019, -0.029], escala: 1.4,
        inclinacao: 0.2, giro: -0.38
    }
};
const PEGA_CENTRAL = {
    pega: null, apoio: [-0.019, 0.021, -0.052],
    inclinacao: 0, giro: 0
};

export function criarBalancoPrimeiraPessoa() {
    let posicaoAnterior;
    let fase = 0;
    let intensidade = 0;
    let tempoParado = 0;

    return (jogador, delta, reduzirMovimento = false) => {
        if (!jogador || reduzirMovimento) {
            posicaoAnterior = undefined;
            fase = intensidade = tempoParado = 0;
            return [0, 0];
        }

        const posicao = [jogador.x, jogador.z];
        if (posicaoAnterior) {
            const deslocamento = Math.hypot(
                posicao[0] - posicaoAnterior[0], posicao[1] - posicaoAnterior[1]
            );
            tempoParado = deslocamento > 0.001 && deslocamento < 0.6
                ? 0 : tempoParado + delta;
        } else {
            tempoParado = 0.16;
        }
        posicaoAnterior = posicao;

        // O intervalo cobre a cadência dos estados recebidos do servidor.
        const movendo = tempoParado < 0.14;
        intensidade += ((movendo ? 1 : 0) - intensidade) * (1 - Math.exp(-12 * delta));
        if (movendo) fase = (fase + delta * 9) % (2 * Math.PI);
        return [Math.sin(fase) * 0.008 * intensidade, Math.cos(fase * 2) * 0.009 * intensidade];
    };
}

export function obterMaosPrimeiraPessoa(jogador, itens, proporcao, [dx, dy]) {
    if (!jogador) return [];
    const item = itens.find(objeto => objeto.seguradoPor === jogador.id);
    const escala = Math.min(1, proporcao / 1.2);
    const lateral = Math.min(0.40, proporcao * 0.16);
    const maoLivre = lado => ({
        lado, escala,
        posicao: [
            lado * (lateral + dx * escala * 0.6),
            -0.220 + lado * dx * escala * 1.5 + dy * escala * 0.35,
            -0.65 - lado * dx * escala * 2.5
        ]
    });

    const esquerda = jogador.possuiLanterna ? {
        lado: -1, lanterna: true, escala,
        posicao: [-lateral - dx * escala, -0.182 - dy * escala, -0.67]
    } : maoLivre(-1);

    const encaixe = item && (ACESSORIOS[item.modelo] ?? PEGA_CENTRAL);
    const direita = item ? {
        lado: 1, item, encaixe, escala,
        posicao: [
            lateral + dx * escala,
            (encaixe.maoElevada ? -0.098 : -0.181) + dy * escala,
            encaixe.maoElevada ? -0.76 : -0.67
        ]
    } : maoLivre(1);

    return [esquerda, direita];
}

// Anéis elípticos, do mais distante ao mais próximo da câmera.
// Cada anel contém X, Y, Z e os dois raios, no espaço local da pegada.
function volume(aneis, lados = 12) {
    const pontos = aneis.map(([x, y, z, rx, ry]) =>
        Array.from({ length: lados }, (_, i) => {
            const angulo = i * 2 * Math.PI / lados;
            return [x + rx * Math.cos(angulo), y + ry * Math.sin(angulo), z];
        })
    );
    const posicoes = [];
    const primeiro = aneis[0].slice(0, 3);
    const ultimo = aneis.at(-1).slice(0, 3);

    for (let i = 0; i < lados; i++) {
        const proximo = (i + 1) % lados;
        posicoes.push(...primeiro, ...pontos[0][proximo], ...pontos[0][i]);
        for (let j = 0; j < pontos.length - 1; j++) {
            const a = pontos[j][i];
            const b = pontos[j][proximo];
            const c = pontos[j + 1][i];
            const d = pontos[j + 1][proximo];
            posicoes.push(...a, ...b, ...c, ...b, ...d, ...c);
        }
        posicoes.push(...ultimo, ...pontos.at(-1)[i], ...pontos.at(-1)[proximo]);
    }
    return posicoes;
}

function perfilLanterna(aneis) {
    return volume(aneis.map(([z, raio]) => [0, 0.035, z, raio, raio]), 20);
}

function espelhar(posicoes) {
    const resultado = [];
    for (let i = 0; i < posicoes.length; i += 9) {
        resultado.push(
            -posicoes[i], posicoes[i + 1], posicoes[i + 2],
            -posicoes[i + 6], posicoes[i + 7], posicoes[i + 8],
            -posicoes[i + 3], posicoes[i + 4], posicoes[i + 5]
        );
    }
    return resultado;
}

export function criarMalhasPrimeiraPessoa(gl, personagens, desenhadores) {
    const manga = volume([
        [0.041, -0.054, 0.069, 0.040, 0.034],
        [0.063, -0.101, 0.107, 0.046, 0.042],
        [0.102, -0.184, 0.201, 0.058, 0.052],
        [0.131, -0.286, 0.300, 0.066, 0.060]
    ]);
    const punho = volume([
        [0.024, -0.029, 0.039, 0.033, 0.027],
        [0.029, -0.039, 0.053, 0.039, 0.030],
        [0.044, -0.059, 0.080, 0.042, 0.034],
        [0.050, -0.066, 0.089, 0.038, 0.032]
    ]);
    const palma = volume([
        [0.008, -0.023, -0.055, 0.030, 0.015],
        [0.015, -0.022, -0.034, 0.045, 0.022],
        [0.021, -0.019, 0.007, 0.046, 0.029],
        [0.024, -0.025, 0.040, 0.033, 0.027],
        [0.022, -0.030, 0.056, 0.025, 0.021]
    ]);
    const dedos = [-0.028, -0.007, 0.015, 0.036].flatMap((x, i) => {
        const alcance = [0.055, 0.065, 0.063, 0.051][i];
        return volume([
            [x, 0.028, -alcance, 0.007, 0.007],
            [x, 0.027, -alcance + 0.011, 0.011, 0.010],
            [x, 0.012, -0.026, 0.011, 0.015],
            [x + 0.007, -0.005, 0.005, 0.011, 0.011]
        ], 8);
    });
    const polegar = volume([
        [-0.032, 0.023, -0.016, 0.008, 0.009],
        [-0.023, 0.020, -0.003, 0.013, 0.012],
        [-0.010, 0.001, 0.025, 0.016, 0.012],
        [0.012, -0.005, 0.043, 0.015, 0.010]
    ], 10);

    const dedosRelaxados = [-0.023, -0.003, 0.017, 0.035].flatMap((x, i) => {
        const alcance = [0.093, 0.105, 0.101, 0.085][i];
        return volume([
            [x - 0.008, -0.031, -alcance, 0.006, 0.006],
            [x - 0.005, -0.020, -alcance + 0.009, 0.009, 0.009],
            [x, -0.012, -0.060, 0.010, 0.010],
            [x + 0.004, -0.018, -0.029, 0.011, 0.012]
        ], 8);
    });
    const polegarRelaxado = volume([
        [-0.047, -0.028, -0.065, 0.007, 0.007],
        [-0.045, -0.021, -0.051, 0.010, 0.010],
        [-0.031, -0.013, -0.024, 0.014, 0.012],
        [-0.009, -0.021, 0.012, 0.017, 0.014]
    ], 10);
    const pegada = [...dedos, ...polegar];
    const dedosLivres = [...dedosRelaxados, ...polegarRelaxado];

    const tecido = { diffuse: [0.14, 0.19, 0.26], specular: [0.04, 0.04, 0.05] };
    const jaleco = { ...tecido, diffuse: [0.78, 0.81, 0.82] };
    const pele = { diffuse: [0.77, 0.57, 0.46], specular: [0.07, 0.06, 0.05] };
    const borracha = { diffuse: [0.12, 0.15, 0.18], specular: [0.06, 0.06, 0.06] };
    const corpo = { ...borracha, diffuse: [0.14, 0.19, 0.21] };
    const metal = { diffuse: [0.42, 0.48, 0.50], specular: [0.55, 0.56, 0.6], shininess: 52 };
    const lente = { diffuse: [0.72, 0.80, 0.79], emissive: [0.23, 0.23, 0.19] };
    const indicador = { diffuse: [0.31, 0.72, 0.63], emissive: [0.03, 0.13, 0.09] };
    const parte = (posicoes, material, amostra, desenhador) => {
        const origem = amostra && desenhador.obterMaterialCor(amostra.material);
        const uv = origem?.texturaCor
            ? projetarTexturaPrimeiraPessoa(posicoes, amostra.triangulo)
            : null;
        return { malha: new Mesh(gl, posicoes, uv, null), material, origem };
    };

    function criarMaos(modelo, desenhador, materialManga) {
        const amostras = obterAmostrasPrimeiraPessoa(modelo);
        function montarLado(transformar) {
            const base = [
                parte(transformar(manga), materialManga, amostras.manga, desenhador),
                parte(transformar(punho), materialManga, amostras.manga, desenhador),
                parte(transformar(palma), pele, amostras.mao, desenhador)
            ];
            return {
                segurando: [...base, parte(transformar(pegada), pele, amostras.mao, desenhador)],
                livre: [...base, parte(transformar(dedosLivres), pele, amostras.mao, desenhador)]
            };
        }

        return { direita: montarLado(posicoes => posicoes), esquerda: montarLado(espelhar) };
    }

    return {
        maos: personagens.map((modelo, i) =>
            criarMaos(modelo, desenhadores[i], i === 1 ? jaleco : tecido)),
        maosPadrao: criarMaos(null, null, tecido),
        lanterna: [
            parte(perfilLanterna([[-0.101, 0.033], [-0.087, 0.033], [-0.057, 0.025], [0.098, 0.025], [0.110, 0.022]]), corpo),
            parte(perfilLanterna([[-0.127, 0.038], [-0.123, 0.041], [-0.099, 0.041], [-0.096, 0.036]]), metal),
            parte(perfilLanterna([[-0.129, 0.032], [-0.126, 0.032]]), lente),
            parte(perfilLanterna([[0.067, 0.024], [0.068, 0.028], [0.092, 0.028], [0.098, 0.023]]), borracha),
            parte(volume([[0, 0.060, -0.066, 0.011, 0.005], [0, 0.060, -0.048, 0.011, 0.005]], 10), indicador)
        ]
    };
}
