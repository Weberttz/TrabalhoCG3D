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
    let anterior;
    let fase = 0;
    let intensidade = 0;
    let tempoParado = Infinity;

    return (jogador, delta) => {
        if (!jogador || !anterior || anterior.id !== jogador.id) {
            fase = intensidade = 0;
            tempoParado = Infinity;
        } else {
            const distancia = Math.hypot(jogador.x - anterior.x, jogador.z - anterior.z);
            if (distancia >= 0.6) {
                fase = intensidade = 0;
                tempoParado = Infinity;
            } else if (distancia > 0.001) {
                tempoParado = 0;
            } else {
                tempoParado += delta;
            }
        }
        anterior = jogador && { id: jogador.id, x: jogador.x, z: jogador.z };

        // Dá tempo para o próximo estado chegar sem interromper um passo.
        const andando = tempoParado < 0.14;
        intensidade += ((andando ? 1 : 0) - intensidade) * (1 - Math.exp(-12 * delta));
        if (intensidade < 0.025 && !andando) intensidade = 0;
        if (intensidade > 0) fase = (fase + delta * 9) % (2 * Math.PI);
        return { fase, intensidade };
    };
}

function suavizarTransicao(inicio, fim, tempo) {
    const t = Math.max(0, Math.min(1, (tempo - inicio) / (fim - inicio)));
    return t * t * (3 - 2 * t);
}

export function criarAnimacaoAberturaPorta() {
    let jogadorAtual;
    let sequencia = 0;
    let porta;
    let lado = 1;
    let tempo = Infinity;

    return (jogador, temItem, delta, reduzirMovimento = false) => {
        const abertura = jogador?.aberturaPorta;
        if (!jogador || jogador.id !== jogadorAtual) {
            jogadorAtual = jogador?.id;
            sequencia = abertura?.sequencia ?? 0;
            tempo = Infinity;
        } else if (abertura && abertura.sequencia > sequencia) {
            sequencia = abertura.sequencia;
            porta = abertura.nome;
            lado = temItem && !jogador.possuiLanterna ? -1 : 1;
            tempo = 0;
        } else {
            tempo += delta;
        }

        if (reduzirMovimento || tempo >= 0.60) return null;

        return {
            porta, lado,
            alcance: suavizarTransicao(0, 0.16, tempo) * (1 - suavizarTransicao(0.32, 0.60, tempo)),
            puxada: suavizarTransicao(0.17, 0.40, tempo),
            fechada: tempo >= 0.13 && tempo < 0.41
        };
    };
}

export function obterMaosPrimeiraPessoa(jogador, itens, proporcao, balanco, reduzirMovimento = false, abertura = null) {
    if (!jogador) return [];
    const item = itens.find(objeto => objeto.seguradoPor === jogador.id);
    const escala = Math.min(1, proporcao / 1.2);
    const lateral = Math.min(0.34, proporcao * 0.142);
    const intensidade = balanco.intensidade;
    const ciclo = reduzirMovimento ? 0 : Math.sin(balanco.fase) * intensidade;
    const maos = [];

    function mostrarMaoLivre(lado) {
        if (intensidade === 0) return;
        const passo = lado * ciclo;
        const subida = reduzirMovimento ? 1 : intensidade;
        maos.push({
            lado, escala,
            posicao: [
                lado * Math.min(0.35, proporcao * 0.151),
                -0.203 - 0.145 * (1 - subida) + 0.068 * passo * escala,
                -0.72 - 0.046 * passo * escala
            ],
            gesto: {
                inclinacao: -0.025 - 0.12 * passo,
                giro: -lado * (0.78 + 0.96 * passo)
            }
        });
    }

    function mostrarGestoPorta(lado) {
        if (abertura?.lado !== lado) return false;
        const { alcance, puxada, fechada, alvo = [0, -0.17] } = abertura;
        const largura = Math.max(0.05 * escala, Math.min(lateral, lado * alvo[0] + 0.055 * escala));
        const alturaInicial = -0.22 - 0.10 * (1 - intensidade);
        maos.push({
            lado, escala,
            posicao: [
                lado * (lateral + (largura - lateral) * alcance),
                alturaInicial + (alvo[1] - alturaInicial) * alcance,
                -0.69 - (0.22 - 0.05 * puxada) * alcance
            ],
            gesto: {
                inclinacao: 0.08 + alcance * 0.13,
                giro: -lado * (0.48 + 0.26 * alcance - 0.32 * puxada),
                fechada
            }
        });
        return true;
    }

    const esquerdaOcupada = mostrarGestoPorta(-1);
    if (!esquerdaOcupada && jogador.possuiLanterna) {
        maos.push({
            lado: -1, lanterna: true, escala,
            posicao: [-lateral - ciclo * 0.008 * escala, -0.182 - ciclo * 0.022 * escala, -0.70]
        });
    } else if (!esquerdaOcupada) {
        mostrarMaoLivre(-1);
    }

    if (mostrarGestoPorta(1)) return maos;

    if (item) {
        const encaixe = ACESSORIOS[item.modelo] ?? PEGA_CENTRAL;
        maos.push({
            lado: 1, item, encaixe, escala,
            posicao: [
                lateral + ciclo * 0.008 * escala,
                (encaixe.maoElevada ? -0.098 : -0.181) + ciclo * 0.022 * escala,
                encaixe.maoElevada ? -0.79 : -0.70
            ]
        });
    } else {
        mostrarMaoLivre(1);
    }

    return maos;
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

function suavizarNormais(posicoes) {
    const somas = new Map();
    const chaves = [];
    for (let i = 0; i < posicoes.length; i += 9) {
        const [ax, ay, az, bx, by, bz, cx, cy, cz] = posicoes.slice(i, i + 9);
        const ab = [bx - ax, by - ay, bz - az];
        const ac = [cx - ax, cy - ay, cz - az];
        const normal = [
            ab[1] * ac[2] - ab[2] * ac[1],
            ab[2] * ac[0] - ab[0] * ac[2],
            ab[0] * ac[1] - ab[1] * ac[0]
        ];
        const comprimento = Math.hypot(...normal) || 1;
        for (let v = i; v < i + 9; v += 3) {
            const chave = posicoes.slice(v, v + 3).join(',');
            const soma = somas.get(chave) ?? [0, 0, 0];
            for (let eixo = 0; eixo < 3; eixo++) soma[eixo] += normal[eixo] / comprimento;
            somas.set(chave, soma);
            chaves.push(chave);
        }
    }
    const normais = new Float32Array(posicoes.length);
    for (const [i, chave] of chaves.entries()) normais.set(somas.get(chave), i * 3);
    return normais;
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
            [x, 0.028, -alcance - 0.001, 0.004, 0.004],
            [x, 0.028, -alcance + 0.003, 0.008, 0.008],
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

    const dedosEmMovimento = [-0.025, -0.005, 0.015, 0.034].flatMap((x, i) => {
        const alcance = [0.078, 0.090, 0.086, 0.070][i];
        return volume([
            [x - 0.007, -0.045, -alcance, 0.004, 0.004],
            [x - 0.006, -0.042, -alcance + 0.004, 0.007, 0.007],
            [x - 0.003, -0.031, -alcance + 0.011, 0.009, 0.009],
            [x, -0.016, -0.050, 0.010, 0.011],
            [x + 0.004, -0.019, -0.024, 0.011, 0.013]
        ], 8);
    });
    const polegarEmMovimento = volume([
        [-0.043, -0.038, -0.059, 0.007, 0.007],
        [-0.039, -0.027, -0.045, 0.011, 0.011],
        [-0.028, -0.019, -0.018, 0.014, 0.012],
        [-0.009, -0.023, 0.013, 0.016, 0.013]
    ], 10);
    const dedosFechados = [...dedos, ...polegar];
    const dedosSoltos = [...dedosEmMovimento, ...polegarEmMovimento];

    const tecido = { diffuse: [0.14, 0.19, 0.26], specular: [0.04, 0.04, 0.05] };
    const jaleco = { ...tecido, diffuse: [0.78, 0.81, 0.82] };
    const pele = { diffuse: [0.77, 0.57, 0.46], specular: [0.07, 0.06, 0.05] };
    const borracha = { diffuse: [0.12, 0.15, 0.18], specular: [0.06, 0.06, 0.06] };
    const corpo = { ...borracha, diffuse: [0.14, 0.19, 0.21] };
    const metal = { diffuse: [0.42, 0.48, 0.50], specular: [0.55, 0.56, 0.6], shininess: 52 };
    const lente = { diffuse: [0.72, 0.80, 0.79], emissive: [0.23, 0.23, 0.19] };
    const indicador = { diffuse: [0.31, 0.72, 0.63], emissive: [0.03, 0.13, 0.09] };
    const parte = (posicoes, material, amostra, desenhador, suavizar = false) => {
        const origem = amostra && desenhador.obterMaterialCor(amostra.material);
        const uv = origem?.texturaCor
            ? projetarTexturaPrimeiraPessoa(posicoes, amostra.triangulo)
            : null;
        const normais = suavizar ? suavizarNormais(posicoes) : null;
        return { malha: new Mesh(gl, posicoes, uv, normais), material, origem };
    };

    function criarMaos(modelo, desenhador, materialManga) {
        const amostras = obterAmostrasPrimeiraPessoa(modelo);
        function montarLado(transformar) {
            const antebraco = [manga, punho].map(posicoes =>
                parte(transformar(posicoes), materialManga, amostras.manga, desenhador));
            const peleTexturizada = posicoes =>
                parte(transformar(posicoes), pele, amostras.mao, desenhador, true);
            const mao = peleTexturizada(palma);
            return {
                antebraco,
                pega: [mao, peleTexturizada(dedosFechados)],
                livre: [mao, peleTexturizada(dedosSoltos)]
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
