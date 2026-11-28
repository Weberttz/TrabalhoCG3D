
const ALIASES = {
    LabChian: 'LabChain',
    BanheiroMascuino: 'BanheiroMasculino'
};

// O térreo conserva os nomes antigos das folhas usados na interação.
const SALAS_PORTAS_TERREO = {
    'Porta.001': 'Sala002.001',
    'Porta.002': 'Sala002.002',
    'Porta.003': 'CAIS',
    'Porta.004': 'Sala002.004',
    'Porta.005': 'Sala015',
    'Porta.007': 'GesadEstagio',
    'Porta.008': 'Inetsys',
    'Porta.009': 'Laura',
    'Porta.010': 'Sala002.010',
    'Porta.011': 'BanheiroFeminino',
    'Porta.012': 'BanheiroMasculino',
    'Porta.013': 'Ldi',
    'Porta.014': 'Google',
    'Porta.016': 'Sala002.016'
};

const LABORATORIOS = new Set([
    'CAIS',
    'GesadEstagio',
    'Inetsys',
    'Laura',
    'Ldi',
    'Google',
    'Ladesc',
    'Lamac',
    'LabChain',
    'Lagic',
    'Lasid',
    'Larces',
    'GesadPesquisa',
    'Incubauece',
    'Embrapii'
]);

export function obterCategoriaSala(nome) {
    if (LABORATORIOS.has(nome)) return 'laboratorio';
    if (nome === 'Recepcao') return 'recepcao';
    if (nome === 'Secretaria') return 'administrativo';
    if (nome === 'Copa') return 'copa';

    if (nome.startsWith('Banheiro')) {
        return 'banheiro';
    }

    if (
        nome === 'Corredor' ||
        nome === 'Escada'
    ) {
        return 'circulacao';
    }

    return 'generica';
}

export function catalogarNC2A(nomesObjetos) {
    const catalogo = {
        nome: 'NC2A',
        modelo: 'nc2a.obj',
        partesGerais: [],
        andares: {
            Andar00: {
                nome: 'Andar00',
                nivel: 0,
                salas: {}
            },
            Andar01: {
                nome: 'Andar01',
                nivel: 1,
                salas: {}
            }
        }
    };

    for (const nomeOriginal of nomesObjetos) {
        const partes = nomeOriginal.split('__');

        const andar = catalogo.andares[partes[0]];

        if (
            !andar ||
            partes.length < 4 ||
            partes[1] === 'Predio'
        ) {
            catalogo.partesGerais.push(nomeOriginal);
            continue;
        }

        const tipo = partes[2];
        const elemento = partes.slice(3).join('__');
        const salaExportada = partes[1];
        const salaDaPorta = andar.nivel === 0 && salaExportada === 'Sala002' && tipo === 'Int'
            ? SALAS_PORTAS_TERREO[elemento]
            : null;
        const nomeSala = salaDaPorta ?? ALIASES[salaExportada] ?? salaExportada;

        if (!andar.salas[nomeSala]) {
            andar.salas[nomeSala] = {
                nome: nomeSala,
                andar: andar.nome,
                categoria: obterCategoriaSala(nomeSala),
                partesEstruturais: [],
                portas: []
            };
        }

        const sala = andar.salas[nomeSala];

        const parte = {
            nome: nomeOriginal,
            tipo,
            elemento,
            solido: !/SemCol/i.test(nomeOriginal),
            interativo:
                tipo === 'Int' && /Porta/i.test(elemento)
        };

        sala.partesEstruturais.push(parte);

        if (parte.interativo) {
            sala.portas.push(nomeOriginal);
        }
    }

    return catalogo;
}
