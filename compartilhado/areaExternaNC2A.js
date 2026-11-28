// A área jogável inclui o prédio, a circulação coberta e o gramado ao redor.
export const LIMITES_JOGAVEIS_NC2A = Object.freeze({
    minX: -57, maxX: 57, minZ: -24, maxZ: 41.2
});

export const SALA_EXTERIOR_NC2A = 'Exterior';

const arvoresJogaveis = [
    [-51.8, -13.4, 0.95], [-53.0, 2.2, 1.12], [-51.6, 15.3, 1.07], [-51.8, 31, 0.87],
    [-37.6, 33.1, 1.08], [-22.1, 34.1, 0.91], [-10.9, 32.8, 1.02], [13.3, 19.5, 1.06],
    [19.8, 33.6, 0.83], [35.4, 24.9, 1.14], [50.9, 32.8, 0.97], [52.6, 12.1, 0.91],
    [51.9, -5.6, 0.99], [46.2, -19, 1.12], [24.8, -18.7, 0.87], [3.3, -19.4, 1.03],
    [-21.3, -18.4, 0.93], [-38.8, -18.9, 1.04]
];

const arvoresCenario = [
    [-65, -22, 1.08], [-79, -27, 1.32], [-91, -14, 1.18], [-68, -8, 0.96], [-83, -2, 1.24],
    [-62, 9, 0.98], [-74, 16, 1.22], [-90, 12, 1.10], [-98, 26, 1.26], [-66, 31, 1.13],
    [-84, 32, 0.89], [-99, -38, 1.15], [-61, -40, 1.27], [-27, -34, 1.05], [41, -37, 1.14],
    [76, -25, 1.17], [98, 19, 0.93], [73, 29, 1.04], [-39, 62, 1.18], [-24, 57, 0.94],
    [-13, 67, 1.24], [2.7, 59, 1.11], [17, 65, 0.94], [29, 58, 1.27], [44, 66, 1.16],
    [59, 57, 1.02], [73, 68, 1.19], [89, 59, 0.96], [-31, 79, 1.29], [-3.8, 81, 1.03],
    [21, 77, 1.08], [37, 83, 1.22], [61, 80, 1.09], [85, 82, 1.25]
];

function instanciarArvores(posicoes, setor, solido) {
    return posicoes.map(([x, z, escala], i) => ({
        nome: `arvore_${setor}_${i + 1}`,
        modelo: 'arvore-campus.obj',
        x, y: 0, z, escala, solido,
        rotacaoY: (i * 2.4) % (2 * Math.PI)
    }));
}

export const OBJETOS_AREA_EXTERNA_NC2A = [
    { nome: 'entorno_campus', modelo: 'entorno-campus.obj', x: 0, y: 0, z: 0, solido: false },
    ...instanciarArvores(arvoresJogaveis, 'gramado', true),
    ...instanciarArvores(arvoresCenario, 'entorno', false)
].map(objeto => ({ ...objeto, sala: SALA_EXTERIOR_NC2A, andar: 'Andar00' }));
