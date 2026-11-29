import { catalogarNC2A } from './classificadorNC2A.js';
import { PREDIO_NC2A } from './mapa.js';

const LARGURA_PLACA = 1.55;
const ALTURA_PLACA = 0.34;
const FOLGA_DO_BATENTE = 0.18;

export function obterPlacasSalasNC2A(modelo) {
    const catalogo = catalogarNC2A(modelo.objetos);
    const limites = new Map();

    for (const { nomeObjeto, posicoes } of modelo.malhas) {
        const caixa = limites.get(nomeObjeto) ?? {
            minX: Infinity, maxX: -Infinity, minY: Infinity, maxY: -Infinity, minZ: Infinity, maxZ: -Infinity
        };
        for (let i = 0; i < posicoes.length; i += 3) {
            caixa.minX = Math.min(caixa.minX, posicoes[i]);
            caixa.maxX = Math.max(caixa.maxX, posicoes[i]);
            caixa.minY = Math.min(caixa.minY, posicoes[i + 1]);
            caixa.maxY = Math.max(caixa.maxY, posicoes[i + 1]);
            caixa.minZ = Math.min(caixa.minZ, posicoes[i + 2]);
            caixa.maxZ = Math.max(caixa.maxZ, posicoes[i + 2]);
        }
        limites.set(nomeObjeto, caixa);
    }
    const paredes = [...limites].filter(([nome, caixa]) =>
        nome && !nome.includes('__Int__Porta') && caixa.maxZ - caixa.minZ < 0.4).map(([, caixa]) => caixa);

    const placas = [];
    for (const andar of PREDIO_NC2A.andares) {
        for (const sala of andar.salas.filter(sala => sala.area)) {
            const { minX, maxX, minZ, maxZ } = sala.area;
            const normalZ = maxZ < 0 ? 1 : -1;
            const zEntrada = normalZ === 1 ? maxZ : minZ;
            const portas = catalogo.andares[andar.nome].salas[sala.nome]?.portas ?? [];
            // Uma entrada dupla usa as duas folhas. Na recepção, identifica o acesso pelo corredor.
            const folhas = portas.map(nome => limites.get(nome)).filter(caixa =>
                caixa && Math.abs((caixa.minZ + caixa.maxZ) / 2 - zEntrada) < 0.5);
            if (!folhas.length) continue;

            const inicio = Math.min(...folhas.map(caixa => caixa.minX));
            const fim = Math.max(...folhas.map(caixa => caixa.maxX));
            const esquerda = inicio - minX;
            const direita = maxX - fim;
            const aoLado = Math.max(esquerda, direita) >= LARGURA_PLACA + FOLGA_DO_BATENTE + 0.08;
            const x = !aoLado ? (inicio + fim) / 2 : esquerda >= direita
                ? inicio - FOLGA_DO_BATENTE - LARGURA_PLACA / 2
                : fim + FOLGA_DO_BATENTE + LARGURA_PLACA / 2;
            const y = aoLado ? sala.ancora.y + 1.78 : Math.max(...folhas.map(caixa => caixa.maxY)) + 0.29;
            const batenteZ = normalZ === 1
                ? Math.max(...folhas.map(caixa => caixa.maxZ))
                : Math.min(...folhas.map(caixa => caixa.minZ));
            const ladoDaParede = normalZ === 1 ? 'maxZ' : 'minZ';
            const apoio = paredes.find(caixa =>
                caixa.minX <= x - LARGURA_PLACA / 2 && caixa.maxX >= x + LARGURA_PLACA / 2 &&
                caixa.minY <= y - ALTURA_PLACA / 2 && caixa.maxY >= y + ALTURA_PLACA / 2 &&
                Math.abs(caixa[ladoDaParede] - batenteZ) < 0.08
            );
            const paredeZ = apoio?.[ladoDaParede] ?? batenteZ;
            placas.push({ andar: andar.nome, sala: sala.nome, texto: sala.nomeExibicao,
                x, y, z: paredeZ + normalZ * 0.027, normalZ, largura: LARGURA_PLACA, altura: ALTURA_PLACA });
        }
    }
    return placas;
}
