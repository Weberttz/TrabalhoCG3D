import { gerarIluminacaoNC2A } from './iluminacaoNC2A.js';
import { gerarClimatizacaoNC2A } from './climatizacaoNC2A.js';
import { gerarMobiliarioSala } from './mobiliarioNC2A.js';
import { MOBILIARIO_TERREO_NC2A } from './mobiliarioTerreoNC2A.js';
import { MOBILIARIO_SUPERIOR_NC2A } from './mobiliarioSuperiorNC2A.js';
import { OBJETOS_AREA_EXTERNA_NC2A, SALA_EXTERIOR_NC2A } from './areaExternaNC2A.js';

const PISO_SUPERIOR = 4;
const NOMES_EXIBICAO_NC2A = {
    Recepcao: 'Recepção',
    'Sala002': 'Sala 5',
    'Sala002.001': 'Sala 7',
    'Sala002.002': 'Sala 9',
    'Sala015': 'Gesad Projetos',
    'Sala002.004': 'Fábrica de Testadores',
    'Sala002.010': 'Auditório',
    'Sala002.016': 'Reunião',
    Inetsys: 'L.L.',
    Ldi: 'LDI',
    GesadEstagio: 'Gesad Estágio',
    GesadPesquisa: 'Gesad Pesquisa',
    BanheiroFeminino: 'Banheiro feminino',
    BanheiroMasculino: 'Banheiro masculino'
};

// Os limites X vêm das paredes laterais. No espaço local da sala,
// o eixo +Z sempre aponta do fundo para a porta.
function salaRetangular(nome, categoria, esquerda, direita, lado, y, configuracao = {}) {
    const margemParede = 0.12;
    return {
        nome,
        nomeExibicao: NOMES_EXIBICAO_NC2A[nome] ?? nome.replace(/^Sala(\d+)$/, 'Sala $1'),
        categoria,
        area: {
            minX: esquerda + margemParede,
            maxX: direita - margemParede,
            minZ: lado > 0 ? 4.1 : -11.9,
            maxZ: lado > 0 ? 11.9 : -4.1
        },
        ancora: {
            x: (esquerda + direita) / 2,
            y,
            z: lado * 8,
            rotacaoY: lado > 0 ? Math.PI : 0
        },
        ...configuracao
    };
}

function terreo(nome, categoria, esquerda, direita, lado) {
    const objetos = MOBILIARIO_TERREO_NC2A[nome];
    if (!objetos && categoria === 'laboratorio') {
        return salaRetangular(nome, categoria, esquerda, direita, lado, 0);
    }
    return salaRetangular(nome, categoria, esquerda, direita, lado, 0, {
        ancora: { x: 0, y: 0, z: 0 },
        gerarMobiliario: false,
        objetos: objetos ?? []
    });
}

function superior(nome, categoria, esquerda, direita, lado) {
    const objetos = MOBILIARIO_SUPERIOR_NC2A[nome];
    return salaRetangular(nome, categoria, esquerda, direita, lado, PISO_SUPERIOR, objetos && {
        ancora: { x: 0, y: PISO_SUPERIOR, z: 0 },
        gerarMobiliario: false,
        objetos
    });
}

function corredor(y, objetos) {
    return { nome: 'Corredor', categoria: 'circulacao', ancora: { x: 0, y, z: 0 }, objetos };
}

export const PREDIO_NC2A = {
    nome: 'NC2A',
    modelo: 'nc2a.obj',

    andares: [
        {
            nome: 'Andar00',
            nivel: 0,

            salas: [
                corredor(0, MOBILIARIO_TERREO_NC2A.Corredor),
                terreo('Recepcao', 'recepcao', -1, 7, 1),
                terreo('CAIS', 'laboratorio', 20, 45, -1),
                terreo('Sala002', 'aula', 24, 31, 1),
                // As portas do térreo ainda usam os identificadores do OBJ anterior.
                terreo('Sala002.001', 'aula', 31, 38, 1),
                terreo('Sala002.002', 'aula', 38, 45, 1),
                terreo('Sala015', 'aula', -45, -34, 1),
                terreo('Sala002.004', 'aula', -34, -27, 1),
                terreo('Ldi', 'laboratorio', -27, -10, 1),
                terreo('Sala002.010', 'aula', 7, 24, 1),
                terreo('Sala002.016', 'laboratorio', -45, -38, -1),
                terreo('GesadEstagio', 'laboratorio', -38, -31, -1),
                terreo('Inetsys', 'laboratorio', -31, -24, -1),
                terreo('Laura', 'laboratorio', -24, -9, -1),
                terreo('BanheiroFeminino', 'banheiro', -9, -2, -1),
                terreo('BanheiroMasculino', 'banheiro', -2, 5, -1),
                terreo('Google', 'laboratorio', 5, 20, -1)
            ]
        },
        {
            nome: 'Andar01',
            nivel: 1,

            salas: [
                corredor(PISO_SUPERIOR, MOBILIARIO_SUPERIOR_NC2A.Corredor),
                { nome: 'Escada', categoria: 'circulacao' },
                superior('Ladesc', 'laboratorio', -45, -38, -1),
                superior('Lamac', 'laboratorio', -38, -31, -1),
                superior('Incubauece', 'laboratorio', -31, -18.9, -1),
                superior('GesadPesquisa', 'laboratorio', -18.9, -9, -1),
                superior('LabChain', 'laboratorio', -45, -38, 1),
                superior('Lagic', 'laboratorio', -38, -31, 1),
                superior('Lasid', 'laboratorio', -31, -24, 1),
                superior('Larces', 'laboratorio', -24, -10, 1),
                superior('Embrapii', 'laboratorio', 7, 21.1, 1),
                superior('Secretaria', 'administrativo', -1, 7, 1),
                superior('Copa', 'copa', 5.1, 15.1, -1),
                superior('BanheiroFeminino', 'banheiro', -9, -2, -1),
                superior('BanheiroMasculino', 'banheiro', -2, 5.1, -1),
                superior('Sala104', 'aula', 15.1, 21.1, -1),
                superior('Sala105', 'aula', 21.1, 27.1, 1),
                superior('Sala106', 'aula', 21.1, 27.1, -1),
                superior('Sala107', 'aula', 27.1, 33.1, 1),
                superior('Sala108', 'aula', 27.1, 33.1, -1),
                superior('Sala109', 'aula', 33.1, 39.1, 1),
                superior('Sala110', 'aula', 33.1, 39.1, -1),
                superior('Sala111', 'aula', 39.1, 45, 1),
                superior('Sala112', 'aula', 39.1, 45, -1)
            ]
        }
    ]
};

// Formato de compatibilidade com o código atual.
//
// Existe uma única instância da geometria do NC2A.
// As outras entradas representam salas e mobília.
export const MAPA = [
    {
        nome: 'nc2a',
        andar: 'Andar00',
        categoria: 'estrutura',
        modelo: PREDIO_NC2A.modelo,

        x: 0,
        y: 0,
        z: 0,

        solido: true,
        objetos: []
    },

    ...PREDIO_NC2A.andares.flatMap(andar =>
        andar.salas.map(sala => ({
            nome: sala.nome,
            nomeExibicao: sala.nomeExibicao ?? sala.nome,
            andar: andar.nome,
            categoria: sala.categoria,
            ancora: sala.ancora ?? null,
            area: sala.area ?? null,

            // Não replica a geometria estrutural.
            modelo: null,

            objetos: gerarMobiliarioSala(
                sala,
                andar.nome
            )
        }))
    )
];

export const ILUMINACAO_NC2A = gerarIluminacaoNC2A(PREDIO_NC2A.andares);
const CLIMATIZACAO_NC2A = gerarClimatizacaoNC2A(PREDIO_NC2A.andares);

export function obterObjetosMapa() {
    const objetos = [];

    for (const sala of MAPA) {
        // A geometria principal só é registrada uma vez.
        if (sala.modelo) {
            objetos.push({
                nome: `${sala.nome}_estrutura`,
                andar: sala.andar,
                sala: sala.nome,
                modelo: sala.modelo,

                x: sala.x ?? 0,
                y: sala.y ?? 0,
                z: sala.z ?? 0,

                cor: [1, 1, 1],
                rotacaoY: 0,
                solido: sala.solido ?? true,
                interativo: false,
                item: false
            });
        }

        // Os objetos da sala já estão em coordenadas globais.
        for (const objeto of sala.objetos ?? []) {
            objetos.push({
                ...objeto,
                andar: sala.andar,
                sala: sala.nome
            });
        }
    }

    return [...objetos, ...CLIMATIZACAO_NC2A, ...ILUMINACAO_NC2A.luminarias, ...OBJETOS_AREA_EXTERNA_NC2A];
}

// Determina a sala lógica do jogador em áreas
// que já possuem limites configurados.
export function obterSalaEmPosicao(andar, x, z) {
    const descricaoAndar = PREDIO_NC2A.andares.find(
        item => item.nome === andar
    );

    if (!descricaoAndar) return 'Corredor';

    for (const sala of descricaoAndar.salas) {
        const area = sala.area;
        if (!area) continue;

        if (
            x >= area.minX &&
            x <= area.maxX &&
            z >= area.minZ &&
            z <= area.maxZ
        ) {
            return sala.nome;
        }
    }

    if (andar === 'Andar00' && (Math.abs(x) > 45 || Math.abs(z) > 12)) {
        return SALA_EXTERIOR_NC2A;
    }

    return 'Corredor';
}

export const COLISORES_QUARTO =
    obterObjetosMapa().filter(objeto => objeto.solido);


export function obterAlvosPorta(porta, jogador) {
    if (!jogador || Math.abs((jogador.y ?? 0) + 1.25 - porta.y) > 1.75) return [];

    const alvo = { ...porta, porta: true, interativo: true };
    const alvos = [alvo];

    if (porta.centroPar) {
        alvos.push({ ...alvo, ...porta.centroPar });
    }

    if (porta.aberta) {
        alvos.push({ ...alvo, ...porta.centroAberto });
    }

    return alvos;
}

// Retorna o objeto próximo ao jogador, se ele estiver olhando
export function obterObjetoInterativoProximo(
    jogador,
    objetos,
    direcaoOlhar,
    distanciaMaxima = 2,
    anguloMaximo = 35
) {
    if (!jogador || !direcaoOlhar) return null;

    const moduloOlhar = Math.hypot(
        direcaoOlhar.x,
        direcaoOlhar.z
    );

    if (moduloOlhar === 0) return null;

    // Normaliza o vetor de direção do olhar.
    const olharX = direcaoOlhar.x / moduloOlhar;
    const olharZ = direcaoOlhar.z / moduloOlhar;

    // Limite do produto escalar.
    const cosLimite = Math.cos(
        anguloMaximo * Math.PI / 180
    );

    let objetoProximo = null;
    let menorDistancia = Infinity;

    for (const objeto of objetos) {
        if (objeto.visivel === false) continue;
        if (objeto.item && objeto.podePegar === false) continue;
        if (!objeto.interativo && !objeto.item) continue;
        if (jogador.andar && objeto.andar && objeto.andar !== jogador.andar) continue;

        // Vetor do jogador até o objeto.
        const dx = (objeto.posicao?.x ?? objeto.x) - jogador.x;
        const dz = (objeto.posicao?.z ?? objeto.z) - jogador.z;

        const distancia = Math.hypot(dx, dz);

        const alcance =
            objeto.alcanceInteracao ?? distanciaMaxima;

        if (distancia > alcance) continue;

        // Produto escalar entre o olhar e o
        // vetor normalizado em direção ao objeto.
        const alinhamento = distancia > 0.000001
            ? (olharX * dx + olharZ * dz) / distancia
            : 1;

        // Objeto fora do cone de visão.
        if (alinhamento < cosLimite) continue;

        if (distancia < menorDistancia) {
            menorDistancia = distancia;
            objetoProximo = objeto;
        }
    }

    return objetoProximo;
}
