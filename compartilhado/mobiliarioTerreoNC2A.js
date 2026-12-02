import {
    CORES_ESTOFADO, COR_ESTOFADO_ESCURO, estacaoLaboratorio, movel, pilhaCaixas, itemMissao, pilhaMissao
} from './mobiliarioNC2A.js';

// Coordenadas X/Z da planta anotada do térreo, com origem em (0, 0, 0).
const QUARTO_DE_VOLTA = Math.PI / 2;
const ALTURA_TAMPO = 0.78;
const ALTURA_MESA_AULA = 0.79;
const ALTURA_MESA_GOOGLE = 0.817;
const MESA_REDONDA_NORTE = [12.39, -9.83];

function cadeiraGamer(id, x, z, angulo) {
    return movel(id, 'office-chair-jogo.obj', x, z, angulo);
}

function notebook(id, x, z, angulo) {
    return movel(id, 'notebook.obj', x, z, angulo, { dy: ALTURA_TAMPO, solido: false });
}

function bancada(id, x, z, lado, lugares) {
    return [
        movel(id, 'bancada-laboratorio.obj', x, z, QUARTO_DE_VOLTA),
        ...lugares.flatMap((posicaoZ, i) => [
            cadeiraGamer(`${id}_cadeira_${i + 1}`, x + lado * 1.04, posicaoZ, -lado * QUARTO_DE_VOLTA),
            notebook(`${id}_notebook_${i + 1}`, x + lado * 0.04, posicaoZ, lado * QUARTO_DE_VOLTA)
        ])
    ];
}

function mesaReuniao(x, z) {
    const cadeiras = [
        [-0.46, -0.8, 0], [0.46, -0.8, 0],
        [-0.46, 0.8, Math.PI], [0.46, 0.8, Math.PI],
        [-1.38, 0, QUARTO_DE_VOLTA], [1.38, 0, -QUARTO_DE_VOLTA]
    ];

    return [
        movel('mesa_reuniao', 'mesa-reuniao.obj', x, z),
        ...cadeiras.map(([dx, dz, angulo], i) =>
            cadeiraGamer(`reuniao_cadeira_${i + 1}`, x + dx, z + dz, angulo)
        )
    ];
}

function mesaApoio(id, x, z, ladoNotebook) {
    return [
        movel(id, 'mesa-apoio-lab.obj', x, z),
        cadeiraGamer(`${id}_cadeira_1`, x - 0.39, z - 0.85, 0),
        cadeiraGamer(`${id}_cadeira_2`, x + 0.39, z - 0.85, 0),
        notebook(`${id}_notebook`, x + ladoNotebook * 0.38, z, Math.PI)
    ];
}

function mesaGrupo(id, x, z) {
    const lugares = [[-1, -0.37], [-1, 0.37], [1, -0.37], [1, 0.37]];
    return [
        movel(id, 'mesa-grupo.obj', x, z),
        ...lugares.map(([lado, dz], i) =>
            movel(`${id}_cadeira_${i + 1}`, 'cadeira.obj', x + lado * 1.08, z + dz, lado * QUARTO_DE_VOLTA,
                { corEstofado: CORES_ESTOFADO[i] })
        )
    ];
}

function mesaComPufes(id, x, z) {
    const lugares = [[1.04, 0], [-1.04, 0], [0, 1.04], [0, -1.04]];
    return [
        movel(id, 'mesa-google.obj', x - 0.18, z - 0.18, 0, { dy: 0.254, escala: 0.58 }),
        ...lugares.map(([dx, dz], i) =>
            movel(`${id}_pufe_${i + 1}`, 'pufe.obj', x + dx + 0.299, z + dz + 0.299, 0,
                { dy: 0.588, escala: 0.59, corEstofado: CORES_ESTOFADO[i] })
        )
    ];
}

function salaAula(esquerda, xProfessor, zProfessor, colunas, fileiras, mesa = {}) {
    return [
        movel('lousa', 'lousa-terreo.obj', esquerda + 0.225, zProfessor, -QUARTO_DE_VOLTA, { dy: 1.02 }),
        movel('mesa_professor', 'mesa.obj', xProfessor, zProfessor, QUARTO_DE_VOLTA, mesa),
        movel('cadeira_professor', 'cadeira-aula-jogo.obj', xProfessor - 1, zProfessor, QUARTO_DE_VOLTA),
        ...fileiras.flatMap((z, fila) =>
            colunas.map((x, coluna) =>
                movel(`cadeira_${fila + 1}_${coluna + 1}`, 'cadeira-aula-jogo.obj', x, z, -QUARTO_DE_VOLTA)
            )
        )
    ];
}

const FILEIRAS_SALA = [7.47, 8.93, 10.42];

function reuniaoCAIS() {
    return [
        movel('mesa_central', 'mesa-cais.obj', 33.5, -8.08),
        ...[30.1, 31.22, 32.34, 33.46, 34.58, 35.70].flatMap((x, i) => [
            movel(`reuniao_${i}_norte`, 'cadeira.obj', x, -9.21, Math.PI),
            movel(`reuniao_${i}_sul`, 'cadeira.obj', x, -6.95, 0)
        ]),
        movel('armario_noroeste', 'armario-alto.obj', 25, -11.4),
        movel('armario_nordeste', 'armario-alto.obj', 39.55, -11.4),
        movel('armario_oeste', 'armario-alto.obj', 20.64, -9.45, QUARTO_DE_VOLTA),
        movel('armario_sudeste', 'armario-alto.obj', 44.34, -5.17, -QUARTO_DE_VOLTA),
        movel('bancada_leste', 'bancada-laboratorio.obj', 44.31, -8.56, QUARTO_DE_VOLTA,
            { escala: 0.78 }),
        movel('apoio_noroeste', 'mesa-apoio-lab.obj', 28.31, -11.35),
        movel('apoio_noroeste_switch', 'switch-rede.obj', 28.16, -11.34, 0.1,
            { dy: ALTURA_TAMPO, solido: false }),
        movel('apoio_nordeste', 'mesa-apoio-lab.obj', 33.0, -11.35),
        movel('apoio_nordeste_perifericos', 'kit-perifericos.obj', 33.0, -11.30, -0.14,
            { dy: ALTURA_TAMPO, solido: false }),
        movel('apoio_sudeste', 'mesa-apoio-lab.obj', 39.65, -4.72),
        movel('apoio_sudeste_ssd', 'ssd-externo.obj', 39.57, -4.75, Math.PI - 0.29,
            { dy: ALTURA_TAMPO, solido: false }),
        movel('caneca', 'caneca.obj', 36.5, -8.32, 0, { dy: ALTURA_TAMPO, solido: false }),
        movel('radio', 'radio.obj', 29.1, -7.57, Math.PI,
            { nome: 'radio01', dy: 0.954, interativo: true }),
        itemMissao('ferramenta02', 'chave-boca-dupla.obj', 28.31, ALTURA_TAMPO, -11.35,
            { rotacaoY: QUARTO_DE_VOLTA }),
        movel('equipamento_quebrado_02', 'computador2.obj', 44.31, -8.56, QUARTO_DE_VOLTA,
            { nome: 'equipamentoQuebrado02', dy: 1.0, escala: 0.72, solido: false }),
        itemMissao('lixo03', 'saco.obj', 20.41, 0, -10.41, { podePegar: false })
    ];
}

export const MOBILIARIO_TERREO_NC2A = {
    Corredor: [
        movel('extintor', 'extintor.obj', -1.43, -3.74, 0, { dy: 0.66 }),
        movel('filtro', 'filtro.obj', 12.65, 3.51, Math.PI),
        itemMissao('lixo01', 'saco.obj', 44.59, 0, 3.59, { podePegar: false })
    ],
    Recepcao: [
        movel('sofa', 'sofa-recepcao.obj', 6.2, 8.76, -QUARTO_DE_VOLTA,
            { corEstofado: COR_ESTOFADO_ESCURO }),
        movel('lixeira', 'lixeira.obj', 6.45, 4.85, 0,
            { nome: 'lixeira_recepcao', interativo: true }),
        movel('extintor', 'extintor.obj', 6.73, 5.88, -QUARTO_DE_VOLTA, { dy: 0.66 }),
        pilhaMissao('pilha01', 6.60, 0, 10.87)
    ],
    CAIS: reuniaoCAIS(),
    Sala002: [
        ...salaAula(24, 26.92, 9.12, [28.48, 29.94], FILEIRAS_SALA,
            { nome: 'mesaEscritorio01', interativo: false }),
        movel('equipamento_quebrado', 'computador2.obj', 26.67, 9.3, -QUARTO_DE_VOLTA,
            { nome: 'equipamentoQuebrado01', dy: 1.178, escala: 0.72, solido: false }),
        movel('lixeira', 'lixeira.obj', 30.42, 4.93, 0,
            { nome: 'lixeira_sala002_000', interativo: true }),
        itemMissao('chave_sala_9', 'chave.obj', 27.22, ALTURA_MESA_AULA, 8.53),
        itemMissao('ferramenta01', 'chave-boca-dupla.obj', 27.22, ALTURA_MESA_AULA, 9.65,
            { rotacaoY: QUARTO_DE_VOLTA })
    ],
    'Sala002.001': [
        ...salaAula(31, 33.98, 9.15, [35.59, 37.04], FILEIRAS_SALA),
        movel('lixeira', 'lixeira.obj', 37.36, 5.05, 0,
            { nome: 'lixeira_sala002_001', interativo: true })
    ],
    'Sala002.002': [
        ...salaAula(38, 41.0, 9.16, [42.63, 44.07], FILEIRAS_SALA),
        movel('lixeira', 'lixeira.obj', 44.42, 4.87, 0,
            { nome: 'lixeira_sala002_002', interativo: true }),
        itemMissao('lixo02', 'saco.obj', 38.40, 0, 11.60, { podePegar: false })
    ],
    'Sala002.004': [7, 8.82, 10.65].flatMap((z, i) => [
        movel(`mesa_${i}`, 'mesa-reuniao.obj', -28.9, z),
        ...[-0.62, 0, 0.62].map((dx, lado) => movel(`mesa_${i}_cadeira_${lado}`,
            'office-chair-jogo.obj', -28.9 + dx, z + 0.8, Math.PI, { escala: 0.83 }))
    ]),
    Ldi: [
        ...pilhaCaixas('caixas_oeste', -25.9, 11.05),
        ...pilhaCaixas('caixas_centro', -24.68, 11.05, 0.13),
        ...pilhaCaixas('caixas_leste', -23.43, 11.05, -0.15),
        movel('caixa_avulsa', 'caixa.obj', -25.9, 9.93),
        movel('poster_navinha', 'poster-navinha.obj', -26.88, 8.85, QUARTO_DE_VOLTA,
            { dy: 1.22, solido: false }),
        movel('bola_vermelha', 'bola-vermelha.obj', -25.26, 8.68, 0, { solido: false })
    ],
    GesadEstagio: [
        ...mesaReuniao(-34.9, -10.69),
        ...bancada('bancada_oeste', -37.08, -6.98, 1, [-8.68, -7.52, -6.36, -5.20]),
        ...mesaApoio('mesa_norte', -32.23, -8.23, -1),
        ...mesaApoio('mesa_sul', -32.23, -6.07, 1)
    ],
    BanheiroFeminino: [
        pilhaMissao('pilha03', -2.41, 0, -4.43)
    ],
    Laura: [
        ...bancada('bancada_oeste', -22.87, -8.74, 1, [-10.37, -9.23, -8.09, -6.95]),
        ...bancada('bancada_central', -16.62, -8.60, -1, [-10.31, -9.16, -8.01, -6.86]),
        ...bancada('bancada_leste', -10.13, -8.62, -1, [-10.35, -9.19, -8.03, -6.87]),
        pilhaMissao('pilha04', -9.43, 0, -4.40)
    ],
    'Sala002.016': [
        ...estacaoLaboratorio(1, -41.5, -8),
        pilhaMissao('pilha05', -44.59, 0, -11.58)
    ],
    Sala015: [
        movel('mesa_exposicao', 'mesa-apoio-lab.obj', -41, 10.73),
        movel('zombot', 'zombot-miniatura.obj', -41, 10.72, Math.PI - 0.24,
            { dy: ALTURA_TAMPO, solido: false }),
        pilhaMissao('pilha06', -44.60, 0, 8.08)
    ],
    'Sala002.010': [
        ...salaAula(7, 10.32, 8.75,
            [13.2, 14.58, 15.96, 17.34, 18.72, 20.1, 21.48, 22.86],
            [5.15, 6.57, 8, 9.43, 10.85]),
        movel('lixeira', 'lixeira.obj', 7.95, 4.92, 0,
        { nome: 'lixeira_sala002_010', interativo: true })
    ],
    Google: [
        movel('lixeira', 'lixeira.obj', 5.55, -8.2, 0,
        { nome: 'lixeira_google', interativo: true }),
        ...mesaGrupo('grupo_noroeste', 7.02, -9.83),
        ...mesaGrupo('grupo_sudoeste', 6.76, -6.69),
        ...mesaGrupo('grupo_nordeste', 17.63, -10.14),
        ...mesaGrupo('grupo_sudeste', 17.72, -6.52),
        ...mesaComPufes('mesa_redonda_norte', ...MESA_REDONDA_NORTE),
        movel('baralho', 'baralho-cores.obj', ...MESA_REDONDA_NORTE, 0.26,
            { dy: ALTURA_MESA_GOOGLE, solido: false }),
        ...mesaComPufes('mesa_redonda_sul', 12.51, -6.65),
        movel('equipamento_quebrado_03', 'computador2.obj', 7.02, -9.83, Math.PI,
            { nome: 'equipamentoQuebrado03', dy: 1.178, escala: 0.72, solido: false }),
        movel('equipamento_quebrado_04', 'computador2.obj', 17.72, -6.52, 0,
            { nome: 'equipamentoQuebrado04', dy: 1.178, escala: 0.72, solido: false })
    ]
};
