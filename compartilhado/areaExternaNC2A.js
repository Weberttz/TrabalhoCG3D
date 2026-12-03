// A área jogável inclui o prédio, a circulação coberta e o gramado ao redor.
export const LIMITES_JOGAVEIS_NC2A = Object.freeze({
    minX: -57, maxX: 57, minZ: -24, maxZ: 41.2
});

export const SALA_EXTERIOR_NC2A = 'Exterior';

const ARVORE_DO_ET = { x: 51, z: -33 };

const arvoresJogaveis = [
    [-45, -19, 0.97], [-25, -20, 0.88], [20, -18, 1.07], [44, -19, 1.05],
    [52, -4, 0.91], [47, 29, 1.01], [28, 35, 1.04], [-24, 37, 0.89],
    [-49, 35, 0.85], [-50, 7, 0.99]
];

const arvoresCenario = [
    [-41, -45, 0.98], [-38, -37, 1.14], [-22, -49, 1.15], [-17, -34, 0.86],
    [3, -36, 0.93], [15, -49, 0.99], [23, -36, 0.88], [35, -52, 1.14],
    [43, -42, 1.13], [ARVORE_DO_ET.x, ARVORE_DO_ET.z, 1.14], [-82, -11, 1.00], [-91, -17, 1.02],
    [-96, -5, 0.86], [-83, 3, 0.94], [-96, 12, 0.99], [-79, 18, 1.07],
    [-91, 26, 1.01], [-82, 35, 1.06], [-96, 46, 0.86], [-81, 51, 0.87],
    [-90, 62, 1.16], [-79, 72, 0.92], [-98, 69, 1.18]
];

function instanciarArvores(posicoes, setor, solido) {
    return posicoes.map(([x, z, escala], i) => ({
        nome: `arvore_${setor}_${i + 1}`,
        modelo: 'arvore-campus.obj',
        x, y: 0, z, escala, solido,
        rotacaoY: (i * 2.4) % (2 * Math.PI)
    }));
}

function instanciarPiscaPisca() {
    const ALTURA = 6.85;

    const LIMITE_X = 46.94;
    const LIMITE_Z = 13.43;

    const QUANTIDADE_FRENTE_FUNDOS = 46;
    const QUANTIDADE_LATERAIS = 13;

    const objetos = [];

    // frente e fundos
    for (let i = 0; i < QUANTIDADE_FRENTE_FUNDOS; i++) {
        const x = -LIMITE_X +
            (2 * LIMITE_X / QUANTIDADE_FRENTE_FUNDOS) * (i + 0.5);

        objetos.push({
            nome: `pisca_pisca_frente_${i}`,
            modelo: 'pisca-pisca.obj',
            x,
            y: ALTURA,
            z: LIMITE_Z,
            solido: false
        });

        objetos.push({
            nome: `pisca_pisca_fundos_${i}`,
            modelo: 'pisca-pisca.obj',
            x,
            y: ALTURA,
            z: -LIMITE_Z,
            solido: false
        });
    }

    // laterais - girando para acompanhar o eixo z
    for (let i = 0; i < QUANTIDADE_LATERAIS; i++) {
        const z = -LIMITE_Z +
            (2 * LIMITE_Z / QUANTIDADE_LATERAIS) * (i + 0.5);

        objetos.push({
            nome: `pisca_pisca_esquerda_${i}`,
            modelo: 'pisca-pisca.obj',
            x: -LIMITE_X,
            y: ALTURA,
            z,
            rotacaoY: Math.PI / 2,
            solido: false
        });

        objetos.push({
            nome: `pisca_pisca_direita_${i}`,
            modelo: 'pisca-pisca.obj',
            x: LIMITE_X,
            y: ALTURA,
            z,
            rotacaoY: Math.PI / 2,
            solido: false
        });
    }

    return objetos;
}

export const OBJETOS_AREA_EXTERNA_NC2A = [
    { nome: 'entorno_campus', modelo: 'entorno-campus.obj', x: 0, y: 0, z: 0, solido: false },
    { nome: 'jardim_nc2a', modelo: 'jardim-nc2a.obj', x: 0, y: 0, z: 0, solido: false },
    { nome : 'sol', modelo: 'sol.obj', x: 85, y: 60, z: 45, escala: 3, solido: false},
    { nome: 'sapo', modelo: 'sapo.obj', x: -30.98, y: 0, z: 17.93, escala: 0.8, rotacaoY: Math.PI / 3, solido: false },
    { nome: 'pombo', modelo: 'pombo.obj', x: -40.72, y: 0, z: 16.85, escala: 0.5, rotacaoY: -0.52, solido: false },
    {
        nome: 'et_verde', modelo: 'et-verde.obj',
        x: ARVORE_DO_ET.x + 0.62, y: 0, z: ARVORE_DO_ET.z - 1.36,
        rotacaoY: -0.10, solido: false
    },
    ...instanciarArvores(arvoresJogaveis, 'gramado', true),
    ...instanciarArvores(arvoresCenario, 'entorno', false),
    ...instanciarPiscaPisca()
].map(objeto => ({ ...objeto, sala: SALA_EXTERIOR_NC2A, andar: 'Andar00' }));
