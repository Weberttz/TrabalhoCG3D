import { CORES_ESTOFADO, COR_ESTOFADO_ESCURO, movel, pilhaCaixas, pilhaMissao, itemMissao } from './mobiliarioNC2A.js';

// Coordenadas da planta superior, medidas na origem do OBJ do NC2A.
const Q = Math.PI / 2;
const TAMPO = 0.78;
const TAMPO_MESA_LATERAL = 0.5775;
const CORES = [[0.12, 0.42, 0.96], [0.16, 0.73, 0.28], [1, 0.81, 0.16], [0.95, 0.19, 0.19]];

function gamer(id, x, z, angulo, escala = 1) {
    return movel(id, 'office-chair-jogo.obj', x, z, angulo, { escala });
}

function cadeira(id, x, z, angulo, cor) {
    return movel(id, 'cadeira.obj', x, z, angulo,
        { corEstofado: CORES_ESTOFADO[cor % CORES_ESTOFADO.length] });
}

function pc(id, x, z, angulo, escala = 1, dy = TAMPO, modelo = 'computador.obj') {
    return movel(id, modelo, x, z, angulo, { dy, escala, solido: false });
}

function posto(id, x, z, angulo = 0) {
    return [
        movel(`${id}_mesa`, 'mesa-apoio-lab.obj', x, z, angulo),
        pc(`${id}_pc`, x, z, angulo),
        gamer(`${id}_cadeira`, x + 0.91 * Math.sin(angulo), z + 0.91 * Math.cos(angulo), angulo + Math.PI)
    ];
}

function bancadaDupla(id, x, z, lugares, escala = 1, modeloPcLeste = 'computador.obj') {
    return [
        movel(id, 'bancada-dupla.obj', x, z, Q, { escala }),
        ...lugares.flatMap((dz, i) =>
            [-1, 1].flatMap(lado => [
                pc(`${id}_pc_${i}_${lado}`, x + 0.26 * lado, z + dz, lado * Q, 1, TAMPO * escala,
                    lado > 0 ? modeloPcLeste : undefined),
                gamer(`${id}_cadeira_${i}_${lado}`, x + 0.98 * lado, z + dz, -lado * Q)
            ]))
    ];
}

function bancadaPesquisa(id, x, z, lados) {
    const anguloPC = lados[0] > 0 ? 0 : Math.PI;
    return [
        movel(id, 'bancada-laboratorio.obj', x, z),
        ...[-1.5, 0, 1.5].flatMap((dx, i) => [
            pc(`${id}_pc_${i}`, x + dx, z, anguloPC),
            ...lados.map(lado => gamer(`${id}_cadeira_${i}_${lado}`, x + dx, z + 1.02 * lado,
                lado > 0 ? Math.PI : 0))
        ])
    ];
}

function reuniaoVertical(id, x, z, modelo, genericas) {
    const lugares = [-1.36, 0, 1.36];
    return [
        movel(id, modelo, x, z, Q),
        ...lugares.flatMap((dz, i) => [-1, 1].map(lado => {
            const nome = `${id}_cadeira_${i}_${lado}`;
            return genericas
                ? cadeira(nome, x + lado * 1.08, z + dz, -lado * Q + Math.PI, i + (lado > 0 ? 2 : 0))
                : gamer(nome, x + lado * 1.08, z + dz, -lado * Q);
        }))
    ];
}

function salaComDoisPostos(xPrimeiro, xSegundo, lado) {
    return lado < 0
        ? [...posto('posto_1', xPrimeiro, -9.59, Math.PI), ...posto('posto_2', xSegundo, -6.02)]
        : [...posto('posto_1', xSegundo, 6.25, Math.PI), ...posto('posto_2', xPrimeiro, 10.25)];
}

function salaComMesaDeApoio(x, opcoes = {}) {
    return [
        ...posto('posto', x, -8.14, Q),
        movel('apoio', 'mesa-apoio-lab.obj', x + 0.51, -6.12),
        ...(opcoes.pcQuebrado ? [
            movel('equipamento_quebrado', 'computador2.obj', x + 0.51, -6.12, Math.PI,
                { nome: opcoes.pcQuebrado, dy: 1.178, escala: 0.72, solido: false })
        ] : []),
        ...(opcoes.lixeira ? [
            movel('lixeira', 'lixeira.obj', opcoes.lixeira.x, opcoes.lixeira.z, 0,
                { nome: opcoes.lixeira.nome, interativo: true })
        ] : [])
    ];
}

export const MOBILIARIO_SUPERIOR_NC2A = {
    Corredor: [
        movel('extintor', 'extintor.obj', -1.43, -3.74, 0, { dy: 0.66 }),
        movel('filtro', 'filtro.obj', 12.85, 3.48, Math.PI),
        itemMissao('lixo04', 'saco.obj', -44.58, 0, 3.59, { podePegar: false }),
        pilhaMissao('pilha09', -10.41, 0, 3.58),
        pilhaMissao('pilha10', 13.40, 0, 3.58),
        pilhaMissao('pilha11', 26.67, 0, -3.60)
    ],
    BanheiroFeminino: [],
    BanheiroMasculino: [
        movel('lixeira', 'lixeira.obj', 4.69, -4.42, 0,
            { nome: 'lixeira_banheiro_masc', interativo: true })
    ],
    Incubauece: [
        ...bancadaDupla('posto_duplo', -28.74, -7.52, [-0.77, 0.77], 0.81, 'computador-pong.obj'),
        movel('mesa_redonda', 'mesa-google.obj', -24.49, -8.53, 0, { dy: 0.254, escala: 0.58 }),
        gamer('mesa_redonda_oeste', -25.46, -9.29, 0.90),
        gamer('mesa_redonda_sul', -25.17, -7.12, Math.PI - 0.52),
        gamer('mesa_redonda_leste', -23.04, -8.37, -Q),
        movel('bancada_norte', 'bancada-laboratorio.obj', -22.42, -10.91, 0, { escala: 0.79 }),
        movel('equipamento_quebrado_09', 'computador2.obj', -22.42, -10.91, 0,
            { nome: 'equipamentoQuebrado09', dy: TAMPO * 0.79 + 0.398, escala: 0.72, solido: false }),
        movel('bancada_norte_perifericos', 'kit-perifericos.obj', -23.64, -10.87, 0.12,
            { dy: TAMPO * 0.79, solido: false }),
        movel('bancada_leste', 'bancada-laboratorio.obj', -20.03, -7.47, Q, { escala: 0.83 }),
        movel('equipamento_quebrado_08', 'computador2.obj', -20.03, -7.47, -Q,
            { nome: 'equipamentoQuebrado08', dy: TAMPO * 0.83 + 0.398, escala: 0.72, solido: false }),
        movel('armario', 'armario-alto.obj', -30.17, -4.67, Math.PI),
        itemMissao('chave_larces', 'chave.obj', -21.30, TAMPO * 0.79, -10.91)
    ],
    GesadPesquisa: [
        ...bancadaPesquisa('bancada_norte', -16.28, -11.21, [1]),
        ...bancadaPesquisa('bancada_central', -16.11, -8.12, [1]),
        ...posto('posto_sul_oeste', -17.74, -4.77, Math.PI),
        ...posto('posto_sul_leste', -15.55, -4.77, Math.PI),
        movel('sofa_norte', 'sofa-recepcao.obj', -11.81, -11.47, 0, { escala: 0.73 }),
        movel('sofa_leste', 'sofa-recepcao.obj', -9.66, -9.29, -Q, { escala: 0.73 }),
        ...[[-12.22, -9.96], [-11.40, -9.24], [-12.34, -8.82]].map(([x, z], i) =>
            movel(`pufe_${i}`, 'pufe.obj', x + 0.299, z + 0.299, 0,
                { dy: 0.588, escala: 0.59, corEstofado: COR_ESTOFADO_ESCURO })),
        movel('rack', 'rack-baixo.obj', -9.57, -5.79, -Q),
        movel('rack_switch', 'switch-rede.obj', -9.57, -6.03, -Q, { dy: 0.70, solido: false }),
        movel('rack_ssd', 'ssd-externo.obj', -9.55, -5.44, -Q + 0.23, { dy: 0.70, solido: false }),
        movel('lousa', 'lousa-terreo.obj', -9.13, -5.79, -Q, { dy: 1.18, escala: 0.56 })
    ],
    Lasid: [
        ...pilhaCaixas('caixas_oeste', -30.13, 10.96, -0.16),
        ...pilhaCaixas('caixas_centro', -28.98, 11.01),
        ...pilhaCaixas('caixas_leste', -27.65, 11.0, 0.14),
        movel('caixa_avulsa', 'caixa.obj', -30.08, 9.83),
        movel('lixeira', 'lixeira.obj', -30.55, 5.52, 0,
            { nome: 'lixeira_lasid', interativo: true }),
        itemMissao('lixo05', 'saco.obj', -30.65, 0, 11.59, { podePegar: false }),
        pilhaMissao('pilha07', -30.60, 0, 4.41)
    ],
    Larces: [
        ...[-22.37, -19.04, -15.71].flatMap((x, i) =>
            bancadaDupla(`bancada_${i}`, x, 9.48, [-1.56, -0.52, 0.52, 1.56])),
        movel('tv', 'tv.obj', -23.77, 5.59, Q, { dy: 1.14 }),
        movel('armario', 'armario-alto.obj', -16.56, 4.65, 0),
        movel('mesa_exposicao', 'mesa-lateral.obj', -15.45, 4.70),
        movel('soldado', 'soldado-miniatura.obj', -15.57, 4.70, Q,
            { dy: TAMPO_MESA_LATERAL, solido: false }),
        movel('zumbi', 'zumbi-miniatura.obj', -15.33, 4.70, -Q,
            { dy: TAMPO_MESA_LATERAL, solido: false }),
        movel('lixeira', 'lixeira.obj', -10.78, 5.02, 0,
            { nome: 'lixeira_larces', interativo: true }),
        movel('sofa', 'sofa-recepcao.obj', -10.78, 9.08, -Q, { escala: 0.84 }),
        ...[['norte', 8.87], ['sul', 10.01]].flatMap(([lado, z]) => [
            movel(`mesa_lateral_${lado}`, 'mesa-lateral.obj', -12.57, z),
            //movel(`impressora_${lado}`, 'impressora-tanque.obj', -12.57, z, -Q,
            //   { dy: TAMPO_MESA_LATERAL, solido: false })
        ]),
        movel('poltrona', 'poltrona.obj', -12.53, 11.18, Math.PI),
        pilhaMissao('pilha08', -17.95, 0, 4.43)
    ],
    Secretaria: [
        ...posto('principal', 3.73, 6.43),
        ...posto('posto_oeste', 1.17, 10.03),
        ...posto('posto_leste', 4.65, 10.03),
        movel('armario', 'armario-alto.obj', 4.44, 4.63),
        itemMissao('lixo06', 'saco.obj', 6.60, 0, 11.57, { podePegar: false })
    ],
    Copa: [
        movel('geladeira', 'geladeira.obj', 5.93, -9.22, Q),
        ...reuniaoVertical('mesa_grande', 12.48, -8.24, 'bancada-dupla.obj', true),
        movel('mesa_pequena', 'mesa-apoio-lab.obj', 14.13, -10.95, Q),
        cadeira('mesa_pequena_cadeira_1', 13.34, -11.17, Q + Math.PI, 0),
        movel('filtro', 'filtro.obj', 14.50, -4.79, -Math.PI/2)
    ],
    Embrapii: [
        ...reuniaoVertical('mesa_oeste', 11.37, 8.75, 'bancada-dupla.obj', false),
        movel('equipamento_quebrado_05', 'computador2.obj', 11.37, 7.39, Q,
            { nome: 'equipamentoQuebrado05', dy: 1.178, escala: 0.72, solido: false }),
        ...reuniaoVertical('mesa_leste', 15.83, 8.75, 'bancada-dupla.obj', false),
        movel('equipamento_quebrado_06', 'computador2.obj', 15.83, 10.11, -Q,
            { nome: 'equipamentoQuebrado06', dy: 1.178, escala: 0.72, solido: false }),
        pilhaMissao('pilha02', 11.37, TAMPO, 10.10)
    ],
    Sala104: [
        ...salaComMesaDeApoio(18.86),
        movel('apoio_ssd', 'ssd-externo.obj', 19.26, -6.14, 0.38, { dy: TAMPO, solido: false })
    ],
    Sala105: salaComDoisPostos(22.69, 25.24, 1),
    Sala106: salaComMesaDeApoio(24.54, {
        pcQuebrado: 'equipamentoQuebrado07',
        lixeira: { nome: 'lixeira_sala106', x: 21.50, z: -4.40 }
    }),
    Sala107: salaComDoisPostos(28.82, 31.46, 1),
    Sala108: salaComDoisPostos(28.79, 31.56, -1),
    Sala109: salaComDoisPostos(34.83, 37.46, 1),
    Sala110: salaComDoisPostos(34.81, 37.47, -1),
    Sala111: salaComDoisPostos(40.78, 43.40, 1),
    Sala112: salaComDoisPostos(40.72, 43.37, -1)
};
