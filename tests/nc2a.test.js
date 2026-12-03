import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFile } from 'node:fs/promises';
import { leitorOBJ } from '../cliente/leitorOBJ.js';
import { leitorMTL } from '../cliente/leitorMTL.js';
import { criarIluminacao, prepararIluminacao } from '../cliente/iluminacao.js';
import { obterPlacasSalasNC2A } from '../compartilhado/placasSalasNC2A.js';
import {
    ILUMINACAO_NC2A,
    obterAlvosPorta,
    obterObjetoInterativoProximo,
    obterObjetosMapa,
    obterSalaEmPosicao,
    PREDIO_NC2A
} from '../compartilhado/mapa.js';
import { CONFIGURACAO, Jogo } from '../servidor/jogo.js';
import { carregarColisoesOBJ, RAIO_JOGADOR } from '../servidor/colisaoOBJ.js';
import { LIMITES_JOGAVEIS_NC2A, SALA_EXTERIOR_NC2A } from '../compartilhado/areaExternaNC2A.js';

const EPSILON = 0.002;
const jogo = new Jogo();
await jogo.inicializar();

function limitesGlobais(caixas, { x, y, z, rotacaoY, escala = 1 }) {
    const c = Math.cos(rotacaoY) * escala;
    const s = Math.sin(rotacaoY) * escala;
    const pontos = caixas.flatMap(caixa =>
        [caixa.minimoX, caixa.maximoX].flatMap(px =>
            [caixa.minimoZ, caixa.maximoZ].map(pz => [
                x + c * px + s * pz,
                z - s * px + c * pz
            ])
        )
    );

    return {
        minX: Math.min(...pontos.map(ponto => ponto[0])),
        maxX: Math.max(...pontos.map(ponto => ponto[0])),
        minY: y + escala * Math.min(...caixas.map(caixa => caixa.minimoY)),
        maxY: y + escala * Math.max(...caixas.map(caixa => caixa.maximoY)),
        minZ: Math.min(...pontos.map(ponto => ponto[1])),
        maxZ: Math.max(...pontos.map(ponto => ponto[1]))
    };
}

function sobrepoem(a, b) {
    return ['X', 'Y', 'Z'].every(eixo =>
        Math.min(a[`max${eixo}`], b[`max${eixo}`]) -
        Math.max(a[`min${eixo}`], b[`min${eixo}`]) > EPSILON
    );
}

test('a mobília cabe nas salas e fica fora do giro das portas', async () => {
    const objetos = obterObjetosMapa().filter(objeto =>
        objeto.modelo && objeto.sala !== 'nc2a' && objeto.sala !== SALA_EXTERIOR_NC2A && !objeto.luz
    );
    const modelos = new Map(jogo.modelosColisao);

    for (const modelo of new Set(objetos.map(objeto => objeto.modelo))) {
        if (!modelos.has(modelo)) {
            const caminho = new URL(`../cliente/modelosOBJ/${modelo}`, import.meta.url);
            modelos.set(modelo, await carregarColisoesOBJ(caminho));
        }
    }

    const caixasPortas = new Map(
        modelos.get('nc2a.obj').colisores
            .filter(caixa => jogo.portas.has(caixa.nome))
            .map(caixa => [caixa.nome, caixa])
    );
    const mobilia = objetos.map(objeto => ({
        ...objeto,
        limites: limitesGlobais(modelos.get(objeto.modelo).colisores, objeto)
    }));
    const acessorios = new Set([
        'kit-perifericos.obj', 'ssd-externo.obj', 'switch-rede.obj',
        'zombot-miniatura.obj', 'soldado-miniatura.obj', 'zumbi-miniatura.obj'
    ]);
    const modelosDeTampo = new Set(['notebook.obj', 'chave.obj', 'chave-boca-dupla.obj', ...acessorios]);

    assert.equal(new Set(objetos.map(objeto => objeto.nome)).size, objetos.length);
    for (const andar of PREDIO_NC2A.andares) {
        assert.equal(new Set(andar.salas.map(sala => sala.nome)).size, andar.salas.length);
        for (const sala of andar.salas) {
            const moveis = mobilia.filter(objeto => objeto.andar === andar.nome && objeto.sala === sala.nome);
            const vazia = sala.nome === 'Escada' ||
                (sala.gerarMobiliario === false && sala.objetos.length === 0);
            if (vazia) {
                assert.equal(moveis.length, 0, sala.nome);
                continue;
            }
            assert.ok(moveis.length > 0, sala.nome);

            const piso = sala.ancora.y;
            const teto = piso === 0 ? 4 : 8;
            for (const [i, { nome, limites }] of moveis.entries()) {
                assert.ok(limites.minY >= piso - EPSILON && limites.maxY <= teto + EPSILON, nome);
                if (sala.area) {
                    for (const eixo of ['X', 'Z']) {
                        assert.ok(limites[`min${eixo}`] >= sala.area[`min${eixo}`] - EPSILON, nome);
                        assert.ok(limites[`max${eixo}`] <= sala.area[`max${eixo}`] + EPSILON, nome);
                    }
                } else {
                    assert.ok(limites.maxZ <= -2.8 || limites.minZ >= 2.8, nome);
                    assert.ok(limites.minZ >= -3.9 && limites.maxZ <= 3.9, nome);
                }
                for (const outro of moveis.slice(i + 1)) {
                    assert.ok(!sobrepoem(limites, outro.limites), `${nome} × ${outro.nome}`);
                }
            }
            for (const item of moveis.filter(objeto => modelosDeTampo.has(objeto.modelo))) {
                const apoios = moveis.filter(objeto => /^(mesa|bancada|rack)/.test(objeto.modelo));
                const b = item.limites;
                assert.ok(apoios.some(({ limites: a }) =>
                    Math.abs(a.maxY - b.minY) < EPSILON &&
                    b.minX >= a.minX && b.maxX <= a.maxX &&
                    b.minZ >= a.minZ && b.maxZ <= a.maxZ
                ), item.nome);
                if (acessorios.has(item.modelo)) {
                    assert.ok(!item.solido && !item.interativo && !item.item, item.nome);
                }
            }
        }
    }

    for (const [nome, porta] of jogo.portas) {
        const caixa = caixasPortas.get(nome);
        const relativa = {
            ...caixa,
            minimoX: caixa.minimoX - porta.pivoX,
            maximoX: caixa.maximoX - porta.pivoX,
            minimoZ: caixa.minimoZ - porta.pivoZ,
            maximoZ: caixa.maximoZ - porta.pivoZ
        };
        for (let passo = 0; passo <= 18; passo++) {
            const giro = limitesGlobais([relativa], {
                x: porta.pivoX,
                y: 0,
                z: porta.pivoZ,
                rotacaoY: porta.sentido * Math.PI * passo / 36
            });
            for (const { nome: movel, limites } of mobilia) {
                assert.ok(!sobrepoem(giro, limites), `${nome} × ${movel}`);
            }
        }
    }
});

test('o térreo respeita as salas vazias e os assentos e equipamentos da planta', () => {
    const objetos = obterObjetosMapa().filter(objeto => objeto.andar === 'Andar00' && !objeto.luz && !objeto.coletavel);
    const vazias = ['BanheiroFeminino', 'BanheiroMasculino'];
    for (const sala of vazias) {
        assert.ok(objetos.every(objeto => objeto.sala !== sala), sala);
    }

    const contar = (sala, modelo) =>
        objetos.filter(objeto => objeto.sala === sala && objeto.modelo === modelo).length;

    assert.equal(contar('Sala015', 'mesa-apoio-lab.obj'), 1);
    assert.equal(contar('Sala015', 'zombot-miniatura.obj'), 1);
    assert.equal(contar('Sala002.010', 'cadeira-aula-jogo.obj'), 41);
    for (const sala of ['Sala002', 'Sala002.001', 'Sala002.002']) {
        assert.equal(contar(sala, 'cadeira-aula-jogo.obj'), 7);
        assert.equal(contar(sala, 'lousa-terreo.obj'), 1);
    }
    assert.equal(contar('GesadEstagio', 'notebook.obj'), 6);
    assert.equal(contar('Laura', 'notebook.obj'), 12);
    assert.equal(contar('GesadEstagio', 'office-chair-jogo.obj'), 14);
    assert.equal(contar('Laura', 'office-chair-jogo.obj'), 12);
    assert.equal(contar('Google', 'mesa-google.obj'), 2);
    assert.equal(contar('Google', 'pufe.obj'), 8);
    assert.equal(contar('Google', 'baralho-cores.obj'), 1);
    assert.equal(contar('Sala002.004', 'office-chair-jogo.obj'), 9);
    assert.equal(contar('CAIS', 'cadeira.obj'), 12);
    assert.equal(contar('CAIS', 'armario-alto.obj'), 4);
    assert.equal(contar('CAIS', 'caneca.obj'), 1);
    assert.equal(contar('Corredor', 'filtro.obj'), 1);
    assert.equal(contar('Recepcao', 'extintor.obj'), 1);
    for (const sala of ['Sala002.016', 'Inetsys']) assert.equal(contar(sala, 'computador.obj'), 1);

    const cadeiras = objetos.filter(objeto => objeto.sala === 'Google' && objeto.modelo === 'cadeira.obj');
    assert.equal(cadeiras.length, 16);
    const cores = new Map();
    for (const cadeira of cadeiras) {
        const rgb = cadeira.corEstofado.join(',');
        cores.set(rgb, (cores.get(rgb) ?? 0) + 1);
    }
    assert.deepEqual([...cores.values()], [4, 4, 4, 4]);
});

test('o perímetro invisível bloqueia os quatro lados e deixa a circulação externa livre', () => {
    const { minX, maxX, minZ, maxZ } = LIMITES_JOGAVEIS_NC2A;
    const bordas = [
        [minX + 1, 16, -4, 0, 'x', minX + RAIO_JOGADOR],
        [maxX - 1, 29, 4, 0, 'x', maxX - RAIO_JOGADOR],
        [13, minZ + 1, 0, -4, 'z', minZ + RAIO_JOGADOR],
        [11, maxZ - 1, 0, 4, 'z', maxZ - RAIO_JOGADOR]
    ];

    for (const [x, z, dx, dz, eixo, limite] of bordas) {
        const jogador = { id: -1, x, y: 0, z };
        assert.ok(jogo.podeOcupar(jogador, x, z));
        assert.equal(jogo.podeOcupar(jogador, x + dx, z + dz), false);
        jogo.movimentarComColisao(jogador, dx, dz);
        assert.ok(Math.abs(jogador[eixo] - limite) <= 0.05 + EPSILON);
        assert.ok(jogador.x >= minX + RAIO_JOGADOR && jogador.x <= maxX - RAIO_JOGADOR);
        assert.ok(jogador.z >= minZ + RAIO_JOGADOR && jogador.z <= maxZ - RAIO_JOGADOR);
        jogo.movimentarComColisao(jogador, -dx, -dz);
        assert.ok(Math.abs(jogador[eixo] - limite) >= 4 - EPSILON);
    }

    const jogador = { id: -1, x: 3, y: 0, z: 13.4 };
    jogo.movimentarComColisao(jogador, 0, 23.6);
    assert.ok(Math.abs(jogador.z - 37) < EPSILON);
    assert.equal(obterSalaEmPosicao('Andar00', jogador.x, jogador.z), SALA_EXTERIOR_NC2A);

    const arvore = obterObjetosMapa().find(objeto => objeto.modelo === 'arvore-campus.obj' && objeto.solido);
    assert.equal(jogo.podeOcupar(jogador, arvore.x, arvore.z), false);
    assert.ok(jogo.podeOcupar(jogador, arvore.x + 1.25, arvore.z));
});

test('é possível atravessar os quatro corredores entre fileiras do auditório', () => {
    const porta = jogo.portas.get('Andar00__Sala002__Int__Porta.010');
    const jogador = { id: -1, x: porta.x, y: 0, z: 2.5 };
    porta.aberta = true;
    try {
        function caminhar(x, z) {
            jogo.movimentarComColisao(jogador, x - jogador.x, z - jogador.z);
            assert.ok(Math.hypot(jogador.x - x, jogador.z - z) < EPSILON, `Destino (${x}, ${z})`);
        }

        caminhar(porta.x, 5.86);
        caminhar(12.32, 5.86);
        for (const fileira of [5.86, 7.285, 8.715, 10.14]) {
            caminhar(12.32, fileira);
            caminhar(23.53, fileira);
            caminhar(12.32, fileira);
        }
    } finally {
        porta.aberta = false;
    }
});

async function lerModeloComMateriais(nome) {
    const caminho = new URL(`../cliente/modelosOBJ/${nome}`, import.meta.url);
    const modelo = leitorOBJ.parseOBJ(await readFile(caminho, 'utf8'));
    const bibliotecas = modelo.materialLibs.map(arquivo => new URL(arquivo, caminho));
    const materiais = await Promise.all(bibliotecas.map(async arquivo =>
        leitorMTL.parseMTL(await readFile(arquivo, 'utf8'))));
    return { ...modelo, biblioteca: bibliotecas[0], materiais: Object.assign({}, ...materiais) };
}

test('as miniaturas ficam no mapa e o ET fica atrás da árvore fora da área jogável', async () => {
    const nomes = ['zombot-miniatura.obj', 'soldado-miniatura.obj', 'zumbi-miniatura.obj', 'et-verde.obj'];
    const objetos = obterObjetosMapa();
    const referencias = nomes.map(nome => objetos.find(objeto => objeto.modelo === nome));
    const [zombot, soldado, zumbi, et] = referencias;
    assert.equal(zombot.sala, 'Sala015');
    assert.equal(soldado.sala, 'Larces');
    assert.equal(zumbi.sala, soldado.sala);
    for (const [figura, outra] of [[soldado, zumbi], [zumbi, soldado]]) {
        const rumo = Math.atan2(outra.x - figura.x, outra.z - figura.z);
        assert.equal(figura.rotacaoY, rumo);
    }
    assert.equal(et.sala, SALA_EXTERIOR_NC2A);
    const arvore = objetos.find(objeto => objeto.modelo === 'arvore-campus.obj' && objeto.x === 51 && objeto.z === -33);
    assert.ok(arvore && !arvore.solido && et.z < arvore.z && Math.abs(et.x - arvore.x) < 1);
    assert.equal(jogo.podeOcupar({ id: -1, y: 0 }, et.x, et.z), false);

    for (const [i, modelo] of (await Promise.all(nomes.map(lerModeloComMateriais))).entries()) {
        const objeto = referencias[i];
        assert.equal(objeto.solido, false);
        assert.ok(!objeto.interativo && !objeto.item);
        const alturas = modelo.posicoes.filter((_, indice) => indice % 3 === 1);
        assert.equal(Math.min(...alturas), 0);
        const altura = Math.max(...alturas) * (objeto.escala ?? 1);
        assert.ok(objeto === et ? altura >= 1.7 && altura <= 2.0 : altura >= 0.12 && altura <= 0.25);
        for (const malha of modelo.malhas) {
            assert.ok(modelo.materiais[malha.material], malha.material);
            assert.equal(malha.posicoes.length, malha.normais.length);
        }
    }
});

test('as referências de arcade ficam na LDI e as telas de Pong em dois PCs da Incubauece', async () => {
    const objetos = obterObjetosMapa();
    const poster = objetos.find(objeto => objeto.modelo === 'poster-navinha.obj');
    const bola = objetos.find(objeto => objeto.modelo === 'bola-vermelha.obj');
    const pombo = objetos.find(objeto => objeto.modelo === 'pombo-campus.obj');
    const computadores = objetos.filter(objeto => objeto.modelo === 'computador-pong.obj');
    assert.equal(poster.sala, 'Ldi');
    assert.equal(bola.sala, poster.sala);
    assert.equal(bola.y, 0);
    assert.equal(pombo.sala, SALA_EXTERIOR_NC2A);
    assert.equal(pombo.y, 0);
    assert.ok(jogo.podeOcupar({ id: -1, y: 0 }, pombo.x, pombo.z));
    assert.equal(computadores.length, 2);
    assert.ok(computadores.every(objeto => objeto.sala === 'Incubauece' && objeto.andar === 'Andar01'));
    for (const objeto of [poster, bola, pombo, ...computadores]) {
        assert.ok(!objeto.solido && !objeto.interativo && !objeto.item);
    }

    for (const [arquivo, material] of [
        ['poster-navinha.obj', 'arte_navinha'],
        ['computador-pong.obj', 'tela_pong']
    ]) {
        const modelo = await lerModeloComMateriais(arquivo);
        assert.ok(modelo.malhas.every(malha => modelo.materiais[malha.material]));
        const quads = modelo.malhas.filter(malha => malha.material === material);
        assert.equal(quads.length, 1);
        assert.equal(quads[0].posicoes.length, 18);
        assert.equal(quads[0].texturas.length, 12);
        await readFile(new URL(modelo.materiais[material].diffuseMap, modelo.biblioteca));
    }
});

test('os itens de missão têm materiais resolvidos, UVs normalizados e escala em metros', async () => {
    const nomes = ['chave.obj', 'chave-boca-dupla.obj', 'saco.obj', 'pilha-aa.obj'];
    const [chave, ferramenta, saco, pilha] = await Promise.all(nomes.map(lerModeloComMateriais));
    for (const [i, modelo] of [chave, ferramenta, saco, pilha].entries()) {
        const ys = modelo.posicoes.filter((_, posicao) => posicao % 3 === 1);
        assert.equal(Math.min(...ys), 0, nomes[i]);
        assert.ok(modelo.totalVertices <= 21_000, nomes[i]);
        assert.ok(modelo.malhas.every(malha => modelo.materiais[malha.material]), nomes[i]);
        const mapeadas = modelo.malhas.filter(malha => modelo.materiais[malha.material].diffuseMap);
        assert.ok(mapeadas.length, nomes[i]);
        for (const malha of mapeadas) {
            assert.equal(malha.texturas.length * 3, malha.posicoes.length * 2, nomes[i]);
            assert.ok(malha.texturas.every(uv => uv >= 0 && uv <= 1), nomes[i]);
            const imagem = new URL(modelo.materiais[malha.material].diffuseMap, modelo.biblioteca);
            const dados = await readFile(imagem);
            assert.equal(dados.toString('ascii', 8, 12), 'WEBP', nomes[i]);
        }
    }

    for (const [modelo, comprimento, espessuraMaxima] of [[chave, 0.09, 0.005], [ferramenta, 0.19, 0.012]]) {
        const xs = modelo.posicoes.filter((_, i) => i % 3 === 0);
        const ys = modelo.posicoes.filter((_, i) => i % 3 === 1);
        assert.ok(Math.abs(Math.max(...xs) - Math.min(...xs) - comprimento) < EPSILON);
        assert.ok(Math.max(...ys) < espessuraMaxima);
    }
    const alturaPilha = Math.max(...pilha.posicoes.filter((_, i) => i % 3 === 1));
    assert.ok(alturaPilha >= 0.049 && alturaPilha <= 0.052);

    const lixeira = leitorOBJ.parseOBJ(await readFile(new URL('../cliente/modelosOBJ/lixeira.obj', import.meta.url), 'utf8'));
    const parede = lixeira.malhas.filter(malha => malha.nomeObjeto === 'Lixeira__ParedeInterna')
        .flatMap(malha => malha.posicoes);
    const anel = new Map();
    const interiorY = parede.filter((_, i) => i % 3 === 1);
    const borda = Math.max(...interiorY);
    for (let i = 0; i < parede.length; i += 3) {
        const [x, y, z] = parede.slice(i, i + 3);
        if (y === borda) anel.set(Math.atan2(z || 0, x || 0), [x, z]);
    }
    const vertices = [...anel.entries()].sort(([a], [b]) => a - b).map(([, ponto]) => ponto);
    assert.ok(vertices.length >= 8);
    const abertura = Math.min(...vertices.map(([x, z], i) => {
        const [px, pz] = vertices[(i + 1) % vertices.length];
        return Math.abs(x * pz - z * px) / Math.hypot(px - x, pz - z);
    }));
    const raioSaco = Math.max(...saco.posicoes.filter((_, i) => i % 3 === 0)
        .map((x, i) => Math.hypot(x, saco.posicoes[i * 3 + 2])));
    const alturaSaco = Math.max(...saco.posicoes.filter((_, i) => i % 3 === 1));
    assert.ok(raioSaco + 0.01 < abertura);
    assert.ok(alturaSaco + Math.min(...interiorY) < borda);
});

test('a climatização cobre as salas dos dois pisos e alinha os splits às fotos das paredes', async () => {
    const modelos = new Set(['ar-condicionado.obj', 'ar-condicionado-mural.obj']);
    const splits = obterObjetosMapa().filter(objeto => modelos.has(objeto.modelo));
    assert.equal(splits.length, 35);
    for (const andar of PREDIO_NC2A.andares) {
        for (const sala of andar.salas) {
            const instalacoes = splits.filter(objeto => objeto.andar === andar.nome && objeto.sala === sala.nome);
            const quantidade = !sala.area || sala.categoria === 'banheiro' ? 0 : sala.nome === 'Google' ? 2 : 1;
            assert.equal(instalacoes.length, quantidade, sala.nome);
            for (const split of instalacoes) {
                assert.ok(!split.solido && !split.interativo && !split.item, split.nome);
                assert.ok(split.y >= sala.ancora.y + 3.1 && split.y < sala.ancora.y + 4, split.nome);
            }
        }
    }

    const modelo = await carregarColisoesOBJ(new URL('../cliente/modelosOBJ/ar-condicionado-mural.obj', import.meta.url));
    const fotos = [
        { sala: 'Google', parede: 5.1, minZ: -7.848, maxZ: -6.854, minY: 3.236, maxY: 3.667 },
        { sala: 'Google', parede: 19.9, minZ: -9.151, maxZ: -8.160, minY: 3.294, maxY: 3.719 },
        { sala: 'Recepcao', parede: 6.9, minZ: 5.009, maxZ: 6.892, minY: 3.159, maxY: 3.923 }
    ];
    const murais = splits.filter(objeto => objeto.modelo === 'ar-condicionado-mural.obj');
    assert.equal(murais.length, fotos.length);
    for (const foto of fotos) {
        const split = murais.find(objeto => objeto.sala === foto.sala && Math.abs(objeto.x - foto.parede) < 0.025);
        assert.ok(split, foto.sala);
        const limites = limitesGlobais(modelo.colisores, split);
        assert.ok(limites.minZ <= foto.minZ && limites.maxZ >= foto.maxZ, split.nome);
        assert.ok(limites.minY <= foto.minY && limites.maxY >= foto.maxY, split.nome);
        assert.ok(limites.maxY < 4, split.nome);
    }
});

test('o gramado cobre os jardins e preserva o piso do NC2A e a rua', async () => {
    const modelo = await lerModeloComMateriais('entorno-campus.obj');
    const gramado = modelo.malhas.find(malha => malha.nomeObjeto === 'Gramado');
    assert.equal(gramado.texturas.length * 3, gramado.posicoes.length * 2);
    await readFile(new URL(modelo.materiais[gramado.material].diffuseMap, modelo.biblioteca));

    const triangulos = [];
    for (let i = 0; i < gramado.posicoes.length; i += 9) {
        const p = gramado.posicoes;
        triangulos.push([[p[i], p[i + 2]], [p[i + 3], p[i + 5]], [p[i + 6], p[i + 8]]]);
    }
    function temGrama(x, z) {
        return triangulos.some(triangulo => {
            const lados = triangulo.map(([ax, az], i) => {
                const [bx, bz] = triangulo[(i + 1) % 3];
                return (bx - ax) * (z - az) - (bz - az) * (x - ax);
            });
            return lados.every(lado => lado >= 0) || lados.every(lado => lado <= 0);
        });
    }

    for (const ponto of [[-51, 15], [16, 16], [3, 30], [-74, 16], [-90, 26], [56, -23]]) {
        assert.ok(temGrama(...ponto), ponto);
    }
    for (const ponto of [[0, 0], [3, 18], [-25, 24], [-64.5, 16], [0, 61], [-87, -41]]) {
        assert.equal(temGrama(...ponto), false, ponto);
    }

    for (const { nome, x, z } of obterObjetosMapa().filter(objeto => objeto.modelo === 'arvore-campus.obj')) {
        assert.ok(temGrama(x, z), nome);
    }
});

test('os canteiros e o sapo ficam fora da passagem e usam os materiais do entorno', async () => {
    const [jardim, sapo] = await Promise.all([
        lerModeloComMateriais('jardim-nc2a.obj'),
        lerModeloComMateriais('sapo.obj')
    ]);
    for (const nome of ['folha_verde', 'flor_coral', 'forracao_roxa', 'dracena_bordo', 'capim_verde']) {
        assert.ok(jardim.malhas.some(malha => malha.material === nome), nome);
    }
    const passagem = (x, z) => (x >= -43 && x <= 7 && z >= 20 && z <= 28) ||
        (x >= -1 && x <= 7 && z >= 12 && z < 20);
    for (const malha of jardim.malhas) {
        assert.ok(jardim.materiais[malha.material], malha.material);
        assert.equal(malha.normais.length, malha.posicoes.length);
        for (let i = 0; i < malha.posicoes.length; i += 3) {
            const [x, y, z] = malha.posicoes.slice(i, i + 3);
            assert.ok(y >= 0 && !passagem(x, z), `${malha.material} em ${x}, ${z}`);
        }
    }
    const instancia = obterObjetosMapa().find(objeto => objeto.nome === 'sapo');
    assert.equal(instancia.solido, false);
    assert.equal(instancia.y, 0);
    assert.equal(passagem(instancia.x, instancia.z), false);
    assert.ok(sapo.totalVertices / 3 < 10000);
    assert.equal(sapo.texturas.length * 3, sapo.posicoes.length * 2);
    await readFile(new URL(sapo.materiais.Sapo.diffuseMap, sapo.biblioteca));
});

test('a estrada encara a placa e o vizinho paralelo tem a entrada na fachada oposta', async () => {
    const [nc2a, entorno] = await Promise.all([
        lerModeloComMateriais('nc2a.obj'),
        lerModeloComMateriais('entorno-campus.obj')
    ]);

    function limites(malha) {
        const resultado = {};
        for (const [i, eixo] of ['X', 'Y', 'Z'].entries()) {
            const valores = malha.posicoes.filter((_, j) => j % 3 === i);
            resultado[`min${eixo}`] = Math.min(...valores);
            resultado[`max${eixo}`] = Math.max(...valores);
        }
        return resultado;
    }

    const piso = limites(nc2a.malhas.find(malha => malha.nomeObjeto === 'Andar00__Predio__Est__ChaoSemCol'));
    const vizinho = limites(entorno.malhas.find(malha =>
        malha.nomeObjeto === 'PredioLeste' && malha.material === 'bloco_claro'
    ));
    assert.deepEqual([vizinho.minX, vizinho.maxX], [piso.minX, piso.maxX]);
    assert.equal(vizinho.maxZ - vizinho.minZ, piso.maxZ - piso.minZ);
    assert.ok(vizinho.minZ > LIMITES_JOGAVEIS_NC2A.maxZ);

    const telhado = limites(nc2a.malhas.find(malha => malha.nomeObjeto === 'Predio__TelhadoSemCol'));
    assert.ok(Math.abs(vizinho.maxY - telhado.maxY) < 0.01);
    const coberturaPasseio = limites(nc2a.malhas.find(malha =>
        malha.nomeObjeto === 'Predio__TelhadoSemCol.002'
    ));
    assert.ok(Math.abs(coberturaPasseio.minY - 4.877485) < EPSILON);
    assert.ok(Math.abs(coberturaPasseio.maxY - 9.491976) < EPSILON);

    const acesso = limites(entorno.malhas.find(malha =>
        malha.nomeObjeto === 'PredioLeste' && malha.material === 'vidro_acesso'
    ));
    const [folha] = jogo.paresPortas.get('Andar00__Recepcao__Int__PortaExterior');
    const entrada = folha.centroPar;
    assert.ok(acesso.minZ >= vizinho.maxZ - EPSILON && acesso.minZ > entrada.z);
    assert.ok(acesso.minX <= entrada.x && acesso.maxX >= entrada.x);

    const placa = nc2a.malhas.find(malha => malha.material === 'PlacaNc2a');
    const posicaoPlaca = limites(placa);
    const rua = limites(entorno.malhas.find(malha => malha.nomeObjeto === 'Rua'));
    assert.equal(placa.normais[0], -1);
    assert.ok(rua.maxX < posicaoPlaca.minX && rua.maxX < LIMITES_JOGAVEIS_NC2A.minX);
    assert.ok(rua.minZ < posicaoPlaca.minZ && rua.maxZ > posicaoPlaca.maxZ);
});

test('as luminárias ficam junto ao teto e cada pavimento recebe as próprias fontes', async () => {
    const { luminarias, zonas } = ILUMINACAO_NC2A;
    const limites = new Map();
    for (const modelo of new Set(luminarias.map(luminaria => luminaria.modelo))) {
        const arquivo = new URL(`../cliente/modelosOBJ/${modelo}`, import.meta.url);
        limites.set(modelo, (await carregarColisoesOBJ(arquivo)).colisores);
    }

    const luminariasDoMapa = obterObjetosMapa().filter(objeto => objeto.luz);
    assert.deepEqual(luminariasDoMapa, luminarias);
    assert.equal(new Set(luminarias.map(luminaria => luminaria.nome)).size, luminarias.length);
    for (const luminaria of luminarias) {
        const { nome, modelo, andar, sala, y, luz } = luminaria;
        const teto = andar === 'Andar00' ? 4 : 8;
        const caixas = limites.get(modelo);
        assert.ok(Math.abs(y + Math.max(...caixas.map(caixa => caixa.maximoY)) - teto) < EPSILON, nome);
        assert.ok(y + Math.min(...caixas.map(caixa => caixa.minimoY)) > teto - 0.90, nome);
        assert.ok(luz.y > teto - 0.90 && luz.y < teto, nome);
        assert.equal(luminaria.solido, false, nome);

        if (sala === 'Corredor') {
            assert.equal(modelo, 'plafon-corredor.obj');
        } else if (andar === 'Andar00' && sala === 'Google') {
            assert.equal(modelo, 'ceiling-lamp.obj');
            assert.ok(luz.cor[0] > luz.cor[1] && luz.cor[1] > luz.cor[2]);
        } else {
            assert.equal(modelo, 'lampada-bulbo.obj');
        }
    }

    for (const andar of PREDIO_NC2A.andares) {
        for (const sala of andar.salas) {
            assert.equal(luminarias.some(l => l.andar === andar.nome && l.sala === sala.nome),
                Boolean(sala.area || sala.nome === 'Corredor'), sala.nome);
        }
    }

    const { dados, indices, larguraFontes } = prepararIluminacao({ luminarias, zonas });
    assert.ok(larguraFontes < 256);
    for (const [nivel, andar] of PREDIO_NC2A.andares.entries()) {
        const metade = indices.length / 2;
        const ids = new Set(indices.subarray(nivel * metade, (nivel + 1) * metade));
        ids.delete(0);
        const fontesEsperadas = luminarias.filter(l => l.andar === andar.nome);
        assert.equal(ids.size, fontesEsperadas.length);
        for (const id of ids) {
            assert.equal(luminarias[id - 1].andar, andar.nome);
            assert.ok(dados[(id - 1) * 4 + 3] > 0);
        }

        const zonaEm = (x, z) => zonas.find(({ nivel: n, limites }) =>
            n === nivel && x >= limites.minX && x < limites.maxX && z >= limites.minZ && z < limites.maxZ
        );
        const fontesCorredor = zonaEm(0, 0).luminarias;
        for (const [x, z] of [[-11, 0], [8, 0], [-5, 5]]) {
            assert.equal(zonaEm(x, z).luminarias, fontesCorredor);
        }
        assert.ok(zonaEm(13, -8).luminarias.every(luminaria => luminaria.sala !== 'Corredor'));
    }
});

test('a inversão de imagens do WebGL fica isolada das tabelas de iluminação', () => {
    let inverterY = true;
    const uploads = [];
    const gl = {
        TEXTURE0: 0x84c0,
        UNPACK_FLIP_Y_WEBGL: 0x9240,
        getParameter: () => inverterY,
        pixelStorei(parametro, valor) {
            assert.equal(parametro, this.UNPACK_FLIP_Y_WEBGL);
            inverterY = valor;
        },
        activeTexture() {},
        bindTexture() {},
        createTexture() {},
        texParameteri() {},
        texImage2D(...argumentos) {
            assert.equal(inverterY, false);
            uploads.push(argumentos.at(-1).constructor);
        }
    };
    criarIluminacao(gl, ILUMINACAO_NC2A);
    assert.deepEqual(uploads, [Uint8Array, Float32Array]);
    assert.equal(inverterY, true);
});

test('a laje tem duas superfícies sem sobreposição e conserva o vão da escada', async () => {
    const nc2a = await lerModeloComMateriais('nc2a.obj');
    const laje = nc2a.malhas.filter(malha => malha.nomeObjeto === 'Andar01__Predio__Est__ChaoSemCol');
    const piso = laje.find(malha => malha.normais[1] > 0.9);
    const teto = laje.find(malha => malha.normais[1] < -0.9);
    assert.ok(piso && teto);
    assert.equal(teto.material, 'Forro');
    for (const [malha, sentido] of [[piso, 1], [teto, -1]]) {
        const triangulos = [];
        for (let i = 0; i < malha.posicoes.length; i += 9) {
            const [ax, ay, az, bx, by, bz, cx, cy, cz] = malha.posicoes.slice(i, i + 9);
            assert.ok([ay, by, cy].every(y => (y - 4) * sentido > 0.01));
            const areaOrientada = (bz - az) * (cx - ax) - (bx - ax) * (cz - az);
            assert.ok(areaOrientada * sentido > 0);
            triangulos.push({ pontos: [[ax, az], [bx, bz], [cx, cz]], area: Math.abs(areaOrientada) / 2 });
        }
        // Área projetada do contorno original, descontado o vão.
        assert.ok(Math.abs(triangulos.reduce((total, t) => total + t.area, 0) - 2253.7788) < 0.01);
        const cobertura = (x, z) => triangulos.filter(({ pontos }) => pontos.every(([ax, az], i) => {
            const [bx, bz] = pontos[(i + 1) % 3];
            return sentido * ((bz - az) * (x - ax) - (bx - ax) * (z - az)) > 0;
        })).length;
        for (const [x, z] of [[-27, 9.15], [14, 9.7], [-5.6, 3.72], [5.2, -8.4]]) {
            assert.equal(cobertura(x, z), 1, `${x}, ${z}`);
        }
        assert.equal(cobertura(-5.6, 8.25), 0);
    }
    const forro = nc2a.malhas.find(malha => malha.nomeObjeto === 'Andar01__Predio__Est__ForroSemCol');
    assert.ok(forro.posicoes.every((valor, i) => i % 3 !== 1 || valor < 8));
});

test('as cadeiras de aula preservadas usam pés no piso e textura UV', async () => {
    const arquivo = 'cadeira-aula-jogo.obj';
    const modelo = await lerModeloComMateriais(arquivo);
    assert.equal(modelo.malhas.length, 1);
    const [malha] = modelo.malhas;
    assert.equal(malha.texturas.length, modelo.totalVertices * 2);
    const material = modelo.materiais[malha.material];
    assert.equal(material.diffuseMap, '../texturas/Image_0.001.jpg');
    await readFile(new URL(material.diffuseMap, modelo.biblioteca));

    for (const caixa of jogo.modelosColisao.get(arquivo).colisores) {
        assert.equal(caixa.minimoY, 0);
        assert.ok(Math.abs(caixa.minimoX + caixa.maximoX) < EPSILON);
        assert.ok(Math.abs(caixa.minimoZ + caixa.maximoZ) < EPSILON);
    }

    const cadeiras = obterObjetosMapa().filter(objeto => objeto.modelo === arquivo);
    assert.ok(cadeiras.length > 0);
    for (const cadeira of cadeiras) {
        assert.equal(cadeira.y, 0, cadeira.nome);
        assert.equal(cadeira.solido, true, cadeira.nome);
    }
});

test('o mobiliário dos dois andares deixa livres a circulação e o vão da escada', () => {
    const objetos = obterObjetosMapa().filter(objeto => objeto.modelo && !objeto.luz);
    const contar = (sala, modelo) => objetos.filter(o => o.andar === 'Andar01' && o.sala === sala && o.modelo === modelo).length;

    for (const sala of ['Ladesc', 'Lamac', 'LabChain', 'Lagic']) assert.equal(contar(sala, 'computador.obj'), 1);
    for (const [sala, quantidade] of Object.entries({ Incubauece: 2, GesadPesquisa: 8, Larces: 24, Secretaria: 3 })) {
        assert.equal(contar(sala, 'computador.obj'), quantidade, sala);
    }
    for (const sala of PREDIO_NC2A.andares[1].salas.filter(sala => sala.categoria === 'aula')) {
        assert.equal(contar(sala.nome, 'mesa-apoio-lab.obj'), 2, sala.nome);
        assert.equal(contar(sala.nome, 'computador.obj'), ['Sala104', 'Sala106'].includes(sala.nome) ? 1 : 2, sala.nome);
    }
    assert.equal(contar('Larces', 'tv.obj'), 1);
    assert.equal(contar('Larces', 'impressora-tanque.obj'), 2);
    assert.equal(contar('GesadPesquisa', 'rack-baixo.obj'), 1);
    assert.equal(contar('Copa', 'geladeira.obj'), 1);
    assert.equal(contar('Copa', 'filtro.obj'), 1);
    const caixas = objetos.filter(o => o.modelo === 'caixa.obj');
    assert.deepEqual(new Set(caixas.map(o => o.sala)), new Set(['Ldi', 'Lasid']));

    const estrutura = jogo.modelosColisao.get('nc2a.obj');
    assert.ok(estrutura.nomesObjetos.includes('Andar00__Escada__Est__PatamarSemCol'));
    for (const y of [0, 4]) {
        const jogador = { id: -1, x: -5.5, y, z: 0 };
        jogo.movimentarComColisao(jogador, 0, 3.4);
        assert.ok(Math.abs(jogador.z - 3.4) < EPSILON);
    }
});

test('a escada liga os dois pisos pelos degraus e pelo patamar', () => {
    const superior = jogo.adicionarJogador(null);
    const terreo = jogo.adicionarJogador(null);
    assert.ok(superior && terreo);
    try {
        Object.assign(superior, { x: -3.1, y: 4, z: 3.25 });
        jogo.localizarJogador(superior);
        assert.deepEqual([superior.y, superior.andar, terreo.y, terreo.andar], [4, 'Andar01', 0, 'Andar00']);
        Object.assign(terreo, { x: -3.1, z: 9.3 });
        const caminho = [
            [-3.1, 3.25, 4], [-3.1, 4.3, 4], [-3.1, 5.2, 3.5], [-3.1, 7.2, 2.5],
            [-3.1, 9.3, 2.1], [-7.7, 9.3, 2.1], [-7.7, 7.6, 1.9], [-7.7, 5.6, 0.9], [-7.7, 3.2, 0]
        ];
        let sequencia = 0;
        for (const [x, z, y] of [...caminho, ...caminho.toReversed()]) {
            const dx = x - superior.x;
            const dz = z - superior.z;
            const distancia = Math.hypot(dx, dz);
            if (distancia > EPSILON) {
                const anguloHorizontal = Math.atan2(dx, -dz);
                assert.ok(jogo.receberEntrada(superior.id, {
                    tipo: 'entrada', sequencia: sequencia++, anguloHorizontal,
                    teclas: { w: true, a: false, s: false, d: false }
                }));
                const duracao = distancia / CONFIGURACAO.velocidade;
                const quadros = Math.ceil(duracao * CONFIGURACAO.atualizacoesPorSegundo);
                for (let i = 0; i < quadros; i++) jogo.atualizar(duracao / quadros);
                assert.equal(superior.anguloHorizontal, anguloHorizontal);
            }
            assert.ok(Math.hypot(superior.x - x, superior.z - z) < EPSILON, `${x}, ${z}`);
            assert.ok(Math.abs(superior.y - y) < EPSILON, `Altura em ${x}, ${z}`);
            jogo.atualizar(0);
            const { jogadores } = jogo.criarEstado();
            const remoto = jogadores.find(jogador => jogador.id === superior.id);
            assert.equal(remoto.y, y);
            assert.equal(remoto.andar, y >= 4 ? 'Andar01' : 'Andar00');
            assert.equal(remoto.sala, z >= 4 ? 'Escada' : 'Corredor');
            assert.ok(jogadores.some(jogador => jogador.id === terreo.id && jogador.y === 0));
        }

        // O jogador no corredor superior não atravessa o guarda-corpo.
        Object.assign(superior, { x: -7.7, y: 4, z: 3.25 });
        jogo.movimentarComColisao(superior, 0, 3);
        assert.ok(superior.z < 3.7 && superior.y === 4);

        // A divisória só permite trocar de lance no patamar, atrás dela.
        Object.assign(superior, { x: -3.1, y: 3.1, z: 6.1 });
        jogo.movimentarComColisao(superior, -4, 0);
        assert.ok(superior.x > -5.2 && superior.y === 3.1);

        // Jogadores em alturas diferentes podem ocupar a mesma projeção X/Z.
        assert.ok(jogo.podeOcupar(superior, terreo.x, terreo.z, 2.1));
        assert.equal(jogo.podeOcupar(superior, terreo.x, terreo.z, 0), false);
    } finally {
        jogo.removerJogador(superior.id);
        jogo.removerJogador(terreo.id);
    }
});

test('o NC2A tem acabamento externo bege e paredes internas brancas', async () => {
    const modelo = await lerModeloComMateriais('nc2a.obj');
    const fachada = modelo.malhas.filter(malha => malha.nomeObjeto === 'Andar00__Sala002__Est__ParedeFundo' &&
        !malha.material.startsWith('Janela'));
    assert.deepEqual(new Set(fachada.map(malha => malha.material)), new Set(['CorBege', 'ParedeBranca']));
    for (const malha of fachada) {
        for (let i = 2; i < malha.normais.length; i += 3) {
            assert.equal(malha.material === 'CorBege', malha.normais[i] > 0.9);
        }
    }

    const { CorBege: bege, ParedeBranca: branco, cinzaColuna: coluna } = modelo.materiais;
    assert.ok(bege.diffuse[0] > bege.diffuse[1] && bege.diffuse[1] > bege.diffuse[2]);
    assert.ok(branco.diffuse.every(cor => cor >= 0.95));
    assert.ok(coluna.diffuse.every((cor, i) => cor < bege.diffuse[i]));
    assert.ok(modelo.malhas.filter(malha => /^Coluna/.test(malha.nomeObjeto))
        .every(malha => malha.material === 'cinzaColuna'));
    const texturaAzulejo = modelo.materiais.AzulejoBege.diffuseMap;
    const facesAzulejadas = modelo.malhas.filter(malha => modelo.materiais[malha.material]?.diffuseMap === texturaAzulejo);
    assert.ok(facesAzulejadas.length);
    for (const { posicoes, normais, nomeObjeto } of facesAzulejadas) {
        for (let i = 0; i < posicoes.length; i += 3) {
            const oeste = posicoes[i] < -45 && normais[i] < -0.9;
            const ponta = Math.abs(posicoes[i + 2]) >= 12 && posicoes[i + 2] * normais[i + 2] > 11;
            assert.ok(oeste || ponta, nomeObjeto);
        }
    }
});

test('as 38 salas têm placas no corredor, com os nomes da planta e apoio na parede', async () => {
    const modelo = await lerModeloComMateriais('nc2a.obj');
    const placas = obterPlacasSalasNC2A(modelo);
    assert.deepEqual(placas.map(placa => [placa.andar, placa.sala, placa.texto]),
        PREDIO_NC2A.andares.flatMap(andar => andar.salas.filter(sala => sala.area)
            .map(sala => [andar.nome, sala.nome, sala.nomeExibicao])));
    assert.equal(placas.length, 38);
    const nomesTerreo = new Map(placas.filter(placa => placa.andar === 'Andar00')
        .map(placa => [placa.sala, placa.texto]));
    assert.equal(nomesTerreo.get('Sala002'), 'Sala 5');
    assert.equal(nomesTerreo.get('Sala002.001'), 'Sala 7');
    assert.equal(nomesTerreo.get('Sala002.002'), 'Sala 9');
    assert.equal(nomesTerreo.get('Sala002.004'), 'Fábrica de Testadores');
    assert.equal(nomesTerreo.get('Inetsys'), 'L.L.');

    const { colisores } = jogo.modelosColisao.get('nc2a.obj');
    for (const { x, y, z, normalZ, largura, altura, texto } of placas) {
        assert.ok(Math.abs(z) < 3.90 && Math.sign(z) === -normalZ, texto);
        const apoiada = colisores.some(caixa => {
            const faceZ = normalZ > 0 ? caixa.maximoZ : caixa.minimoZ;
            return !jogo.portas.has(caixa.nome) &&
                caixa.minimoX <= x - largura / 2 + EPSILON && caixa.maximoX >= x + largura / 2 - EPSILON &&
                caixa.minimoY <= y - altura / 2 + EPSILON && caixa.maximoY >= y + altura / 2 - EPSILON &&
                Math.abs((z - faceZ) * normalZ - 0.027) < EPSILON;
        });
        assert.ok(apoiada, texto);
    }
});

test('as janelas dos corredores têm dois vidros, abertura visual e colisão', async () => {
    const modelo = await lerModeloComMateriais('nc2a.obj');
    const vidros = modelo.malhas.filter(malha => malha.material === 'JanelaVidro' &&
        malha.nomeObjeto.includes('__Corredor__'));
    assert.equal(vidros.length, 8);
    assert.ok(modelo.materiais.JanelaVidro.opacity > 0 && modelo.materiais.JanelaVidro.opacity < 0.25);

    for (const andar of PREDIO_NC2A.andares) {
        const piso = andar.nivel * 4;
        for (const [lado, sinal] of [['Direita', 1], ['Esquerda', -1]]) {
            const nome = `${andar.nome}__Corredor__Est__Parede${lado}`;
            const folhas = vidros.filter(vidro => vidro.nomeObjeto === nome);
            assert.equal(folhas.length, 2, nome);
            const opacas = modelo.malhas.filter(malha => malha.nomeObjeto === nome && malha.material !== 'JanelaVidro');
            for (const folha of folhas) {
                assert.equal(folha.posicoes.length, 18);
                const zs = folha.posicoes.filter((_, i) => i % 3 === 2);
                const minZ = Math.min(...zs);
                const maxZ = Math.max(...zs);
                assert.ok(maxZ - minZ > 2.8 && minZ * maxZ > 0);
                const z = (minZ + maxZ) / 2;
                const y = piso + 1.55;
                for (const malha of opacas) {
                    for (let i = 0; i < malha.posicoes.length; i += 9) {
                        const [, ay, az, , by, bz, , cy, cz] = malha.posicoes.slice(i, i + 9);
                        assert.ok(y < Math.min(ay, by, cy) || y > Math.max(ay, by, cy) ||
                            z < Math.min(az, bz, cz) || z > Math.max(az, bz, cz), nome);
                    }
                }
                const jogador = { id: -1, y: piso };
                assert.ok(jogo.podeOcupar(jogador, sinal * 44.5, z));
                assert.equal(jogo.podeOcupar(jogador, sinal * 44.8, z), false);
            }
        }
    }
});

test('as salas dos dois andares têm janelas na fachada, com colisão e privacidade nos banheiros', async () => {
    const modelo = await lerModeloComMateriais('nc2a.obj');
    const janelas = modelo.malhas.filter(malha =>
        ['JanelaVidro', 'JanelaFosca'].includes(malha.material) && Math.abs(malha.posicoes[2]) === 12);
    const estrutura = jogo.modelosColisao.get('nc2a.obj');
    const fachadas = new Set(janelas.map(malha => malha.nomeObjeto));
    assert.equal(fachadas.size, 41);
    assert.ok(modelo.materiais.JanelaFosca.opacity > 0.95);

    const nomesEscada = ['Andar00__Recepcao__Est__ParedeEsquerda.001', 'Andar01__Escada__Est__ParedeFundo'];
    const [terrea, superior] = nomesEscada.map(nome => janelas.find(malha =>
        malha.nomeObjeto === nome && malha.material === 'JanelaVidro'));
    assert.equal(terrea.posicoes.length, 36);
    assert.equal(superior.posicoes.length, 36);
    assert.ok(terrea.posicoes.every((valor, i) =>
        Math.abs(superior.posicoes[i] - valor - (i % 3 === 1 ? 4 : 0)) < EPSILON));
    for (const [nivel, nome] of nomesEscada.entries()) {
        assert.ok(modelo.malhas.some(malha => malha.nomeObjeto === nome && malha.material === 'JanelaAluminio'));
        assert.equal(estrutura.detectarColisao(-7.8, nivel * 4, 12)?.nome, nome);
    }

    const quantidadePorSala = new Map();
    for (const andar of PREDIO_NC2A.andares) {
        const piso = andar.nivel * 4;
        for (const sala of andar.salas.filter(sala => sala.area)) {
            const { minX, maxX, minZ } = sala.area;
            const z = minZ < 0 ? -12 : 12;
            const modulos = janelas.filter(malha => {
                const [x, y, zVidro] = malha.posicoes;
                return x > minX && x < maxX && y > piso && y < piso + 4 && zVidro === z;
            });
            assert.ok(modulos.length, `${andar.nome} ${sala.nome}`);
            quantidadePorSala.set(sala.nome, modulos.length);

            for (const modulo of modulos) {
                assert.equal(modulo.posicoes.length, 36, 'dois panos por módulo');
                const fosca = sala.categoria === 'banheiro';
                assert.equal(modulo.material, fosca ? 'JanelaFosca' : 'JanelaVidro');
                const y = piso + (fosca ? 2.9 : 1.55);
                const opacas = modelo.malhas.filter(malha => malha.nomeObjeto === modulo.nomeObjeto &&
                    !['JanelaVidro', 'JanelaFosca'].includes(malha.material));
                for (const inicio of [0, 18]) {
                    const pontos = modulo.posicoes.slice(inicio, inicio + 18);
                    const xs = pontos.filter((_, i) => i % 3 === 0);
                    const ys = pontos.filter((_, i) => i % 3 === 1);
                    const x = (Math.min(...xs) + Math.max(...xs)) / 2;
                    assert.ok(Math.min(...ys) < y && Math.max(...ys) > y);
                    for (const malha of opacas) {
                        for (let i = 0; i < malha.posicoes.length; i += 9) {
                            const [ax, ay, , bx, by, , cx, cy] = malha.posicoes.slice(i, i + 9);
                            assert.ok(x < Math.min(ax, bx, cx) || x > Math.max(ax, bx, cx) ||
                                y < Math.min(ay, by, cy) || y > Math.max(ay, by, cy), modulo.nomeObjeto);
                        }
                    }
                    assert.equal(estrutura.detectarColisao(x, piso, z)?.nome, modulo.nomeObjeto);
                }
            }
        }
    }
    assert.equal(quantidadePorSala.get('Google'), 2);
    assert.equal(quantidadePorSala.get('GesadPesquisa'), 2);
    assert.equal(quantidadePorSala.get('Larces'), 3);
    const paredeGoogle = modelo.malhas.find(malha => malha.material === 'paredeGoogle3');
    assert.ok(paredeGoogle.posicoes.filter((_, i) => i % 3 === 1).every(y => y <= 1.12));
});

test('o NC2A usa vidro com ferragens nas entradas selecionadas e mantém as outras portas brancas', async () => {
    const modelo = await lerModeloComMateriais('nc2a.obj');
    const portas = new Set(jogo.portas.keys());
    assert.equal(portas.size, 49);
    const portaGoogle = 'Andar00__Sala002__Int__Porta.014';
    const portasVidro = new Set([
        portaGoogle,
        ...['Andar00__Corredor__Int__PortaLeste', 'Andar00__Corredor__Int__PortaOeste',
            'Andar01__Corredor__Int__PortaLeste', 'Andar01__Corredor__Int__PortaOeste',
            'Andar00__Recepcao__Int__PortaCorredor', 'Andar00__Recepcao__Int__PortaExterior'
        ].flatMap(par => [`${par}__Min`, `${par}__Max`])
    ]);
    for (const porta of jogo.criarEstado().portas) {
        assert.equal(porta.material, portasVidro.has(porta.nome) ? 'vidro' : 'madeira', porta.nome);
    }

    const material = modelo.materiais.PortaBranca;
    assert.equal(material.diffuseMap, '../texturas/porta_branca.jpg');
    await readFile(new URL(material.diffuseMap, modelo.biblioteca));

    const azulejo = modelo.materiais.AzulejoBege;
    assert.equal(azulejo.diffuseMap, '../texturas/parede_azulejo_branco.jpg');
    assert.deepEqual(azulejo.uvTransform.escala, [1, 1]);
    const telhado = modelo.malhas.find(malha => malha.nomeObjeto === 'Predio__TelhadoSemCol');
    assert.equal(modelo.materiais[telhado.material].diffuseMap, '../texturas/telha_nc2a.webp');
    assert.deepEqual(modelo.materiais[telhado.material].uvTransform.escala, [1, 1]);
    const materiaisUsados = new Set(modelo.malhas.map(malha => malha.material));
    for (const nome of materiaisUsados) {
        const material = modelo.materiais[nome];
        assert.ok(material, nome);
        if (material.diffuseMap) await readFile(new URL(material.diffuseMap, modelo.biblioteca));
    }

    const materiaisPorta = new Set(['PortaVidro', 'FerragensPortaVidro', 'PortaBranca']);
    const folhas = modelo.malhas.filter(malha => materiaisPorta.has(malha.material));
    assert.deepEqual(new Set(folhas.map(malha => malha.nomeObjeto)), portas);
    assert.ok(modelo.materiais.PortaVidro.opacity > 0 && modelo.materiais.PortaVidro.opacity < 0.5);
    assert.equal(modelo.materiais.FerragensPortaVidro.opacity, 1);

    for (const nome of portas) {
        const partes = folhas.filter(malha => malha.nomeObjeto === nome);
        if (portasVidro.has(nome)) {
            const [painel, ferragens] = partes;
            assert.deepEqual(partes.map(malha => malha.material), ['PortaVidro', 'FerragensPortaVidro'], nome);
            assert.equal(painel.posicoes.length / 3, 6, nome);
            const porta = jogo.portas.get(nome);
            const eixoLargura = porta.x === porta.pivoX ? 2 : 0;
            const eixoEspessura = 2 - eixoLargura;
            const dobradica = eixoLargura === 0 ? porta.pivoX : porta.pivoZ;
            const centro = eixoEspessura === 0 ? porta.x : porta.z;
            assert.ok(painel.posicoes.every((valor, i) =>
                i % 3 !== eixoEspessura || Math.abs(valor - centro) < EPSILON
            ), nome);
            assert.ok(ferragens.posicoes.some((valor, i) =>
                i % 3 === eixoLargura && Math.abs(valor - dobradica) < EPSILON
            ), nome);
            for (let i = 0; i < ferragens.posicoes.length; i += 9) {
                const [ax, ay, az, bx, by, bz, cx, cy, cz] = ferragens.posicoes.slice(i, i + 9);
                const area = Math.hypot(
                    (by - ay) * (cz - az) - (bz - az) * (cy - ay),
                    (bz - az) * (cx - ax) - (bx - ax) * (cz - az),
                    (bx - ax) * (cy - ay) - (by - ay) * (cx - ax)
                );
                assert.ok(area > 0, nome);
            }
            continue;
        }
        const [malha] = partes;
        assert.deepEqual(partes.map(parte => parte.material), ['PortaBranca'], nome);
        assert.equal(malha.texturas.length, malha.posicoes.length * 2 / 3, nome);
        assert.equal(Math.min(...malha.texturas), 0, nome);
        assert.equal(Math.max(...malha.texturas), 1, nome);

    }
    assert.deepEqual(jogo.andar.salas.Google.portas, [portaGoogle]);
    assert.deepEqual(jogo.andar.salas.CAIS.portas, ['Andar00__Sala002__Int__Porta.003']);
});

test('o servidor informa a tentativa de abrir a porta trancada sem mudar seu estado', async t => {
    const partida = new Jogo();
    await partida.inicializar();
    const jogador = partida.adicionarJogador(null);
    const nome = 'Andar00__Sala002__Int__Porta.002';
    const porta = partida.portas.get(nome);
    const estadoPorta = () => partida.criarEstado().portas.find(folha => folha.nome === nome);
    const segundo = partida.adicionarJogador(null);
    const aberturaDe = id => partida.criarEstado().jogadores.find(estado => estado.id === id).aberturaPorta;
    let agora = 1000;
    t.mock.method(Date, 'now', () => agora);

    Object.assign(jogador, { x: porta.x, y: 0, z: porta.z - 3, andar: 'Andar00', anguloHorizontal: Math.PI });
    assert.equal(partida.alternarPorta(jogador.id, nome), false);
    assert.equal(estadoPorta().tentativaTrancadaEm, 0);

    jogador.z = porta.z - 1.25;
    assert.equal(partida.alternarPorta(jogador.id, nome), false);
    assert.equal(estadoPorta().aberta, false);
    assert.equal(estadoPorta().tentativaTrancadaEm, 1000);
    agora += 100;
    assert.equal(partida.alternarPorta(jogador.id, nome), false);
    assert.equal(estadoPorta().tentativaTrancadaEm, 1000);
    assert.equal(aberturaDe(jogador.id), null);

    jogador.itemSegurado = 'chave_sala_9';
    assert.equal(partida.alternarPorta(jogador.id, nome), true);
    assert.equal(estadoPorta().aberta, true);
    assert.equal(estadoPorta().tentativaTrancadaEm, 1000);
    assert.deepEqual(aberturaDe(jogador.id), { nome, sequencia: 1 });
    assert.equal(aberturaDe(segundo.id), null);
    agora += 500;
    jogador.itemSegurado = null;
    assert.equal(partida.alternarPorta(jogador.id, nome), true);
    assert.equal(estadoPorta().aberta, false);
    assert.deepEqual(aberturaDe(jogador.id), { nome, sequencia: 1 });
});

test('o centro de cada folha continua transitável com a porta aberta', () => {
    const caixas = jogo.modelosColisao.get('nc2a.obj').colisores;
    for (const porta of jogo.portas.values()) {
        const caixa = caixas.find(caixa => caixa.nome === porta.nome);
        const perpendicularEmZ = caixa.maximoX - caixa.minimoX >= caixa.maximoZ - caixa.minimoZ;
        const eixo = perpendicularEmZ ? 'z' : 'x';
        const lado = Math.sign(porta[eixo]);
        const jogador = {
            id: -1,
            x: porta.x,
            y: porta.nome.startsWith('Andar01') ? 4 : 0,
            z: porta.z
        };
        jogador[eixo] -= lado * 1.25;

        assert.equal(jogo.podeOcupar(jogador, porta.x, porta.z), false, porta.nome);
        porta.aberta = true;
        try {
            assert.ok(jogo.podeOcupar(jogador, jogador.x, jogador.z), porta.nome);
            const passo = lado * 3.5;
            jogo.movimentarComColisao(jogador, perpendicularEmZ ? 0 : passo, perpendicularEmZ ? passo : 0);
            assert.ok(Math.abs(jogador[eixo] - porta[eixo] - lado * 2.25) < EPSILON, porta.nome);
        } finally {
            porta.aberta = false;
        }
    }
});

test('a interação no centro abre as portas duplas e conecta os setores do térreo', () => {
    const jogador = jogo.adicionarJogador(null);
    const outro = jogo.adicionarJogador(null);
    assert.ok(jogador && outro);
    Object.assign(jogador, { y: 0, andar: 'Andar00' });

    function caminhar(x, z) {
        jogo.movimentarComColisao(jogador, x - jogador.x, z - jogador.z);
        assert.ok(Math.hypot(jogador.x - x, jogador.z - z) < EPSILON, `Destino (${x}, ${z})`);
    }

    function mirarEInteragir(grupo, angulo) {
        const alvos = jogo.criarEstado().portas
            .filter(porta => porta.nome.startsWith(`${grupo}__`))
            .flatMap(porta => obterAlvosPorta(porta, jogador));
        assert.ok(alvos.length > 0, grupo);
        jogador.anguloHorizontal = angulo;
        const olhar = { x: Math.sin(angulo), z: -Math.cos(angulo) };
        const alvo = obterObjetoInterativoProximo(jogador, alvos, olhar);
        assert.ok(alvo, grupo);
        return jogo.alternarPorta(jogador.id, alvo.nome);
    }

    const leste = 'Andar00__Corredor__Int__PortaLeste';
    const oeste = 'Andar00__Corredor__Int__PortaOeste';
    const recepcao = 'Andar00__Recepcao__Int__PortaCorredor';
    const exterior = 'Andar00__Recepcao__Int__PortaExterior';

    try {
        caminhar(jogador.x, 0);
        caminhar(8.5, 0);
        assert.ok(mirarEInteragir(leste, -Math.PI / 2));
        assert.ok(jogo.paresPortas.get(leste).every(folha => folha.aberta));

        // Com outro jogador no vão, o fechamento deve aguardar.
        jogo.movimentarComColisao(outro, 0, 1 - outro.z);
        jogo.movimentarComColisao(outro, 7 - outro.x, 0);
        assert.ok(Math.abs(outro.x - 7) < EPSILON);
        for (const folha of jogo.paresPortas.get(leste)) folha.ultimaInteracaoEm = 0;
        assert.equal(mirarEInteragir(leste, -Math.PI / 2), false);
        assert.ok(jogo.paresPortas.get(leste).every(folha => folha.aberta));
        jogo.removerJogador(outro.id);

        caminhar(3, 0);
        caminhar(3, 2.5);
        assert.ok(mirarEInteragir(recepcao, Math.PI));
        caminhar(3, 10.5);
        jogo.atualizar(0);
        assert.equal(jogador.sala, 'Recepcao');
        assert.ok(mirarEInteragir(exterior, Math.PI));
        caminhar(3, 13.5);
        caminhar(3, 0);

        caminhar(-8.5, 0);
        assert.ok(mirarEInteragir(oeste, -Math.PI / 2));
        caminhar(-23.5, 0);
        caminhar(-23.5, 2.5);
        jogador.anguloHorizontal = Math.PI;
        assert.ok(jogo.alternarPorta(jogador.id, 'Andar00__Sala002__Int__Porta.013'));
        caminhar(-23.5, 6.25);
        jogo.atualizar(0);
        assert.equal(jogador.sala, 'Ldi');
    } finally {
        jogo.removerJogador(jogador.id);
        jogo.removerJogador(outro.id);
        for (const porta of jogo.portas.values()) {
            porta.aberta = false;
            porta.ultimaInteracaoEm = 0;
        }
    }
});

test('a colisão acompanha a mesa girada e a escala da lousa', () => {
    const terreo = { id: -1, y: 0 };
    assert.equal(jogo.podeOcupar(terreo, 26.92, 8.48), false);
    assert.equal(jogo.podeOcupar(terreo, 27.68, 8.48), true);

    const superior = { id: -1, y: 4 };
    const quadro = obterObjetosMapa().find(objeto =>
        objeto.sala === 'GesadPesquisa' && objeto.modelo === 'lousa-terreo.obj'
    );
    // Mede a folga na face da lousa voltada para o interior da sala.
    assert.equal(jogo.podeOcupar(superior, quadro.x - 0.338, quadro.z + 1.06), false);
    assert.equal(jogo.podeOcupar(superior, quadro.x - 0.36, quadro.z + 1.06), true);
});

test('dois jogadores usam os itens OBJ, destrancam a Sala 9 e controlam o rádio no CAIS', t => {
    const primeiro = jogo.adicionarJogador(null);
    const segundo = jogo.adicionarJogador(null);
    assert.ok(primeiro && segundo);
    t.after(() => {
        jogo.removerJogador(primeiro.id);
        jogo.removerJogador(segundo.id);
    });
    assert.notEqual(primeiro.x, segundo.x);

    function caminhar(jogador, x, z) {
        jogo.movimentarComColisao(jogador, x - jogador.x, z - jogador.z);
        assert.ok(Math.hypot(jogador.x - x, jogador.z - z) < EPSILON, `Destino (${x}, ${z})`);
    }

    function mirar(jogador, { x, z }) {
        jogador.anguloHorizontal = Math.atan2(x - jogador.x, jogador.z - z);
    }

    function interagir(jogador, objeto) {
        mirar(jogador, objeto.posicao);
        assert.ok(jogo.interagirComObjetoProximo(jogador.id), objeto.nome);
    }

    const itemNoEstado = nome => jogo.criarEstado().itens.find(item => item.nome === nome);
    const { ferramenta01, chave_sala_9: chave } = jogo.andar.salas.Sala002.objetos;
    const radio = jogo.andar.salas.CAIS.objetos.radio01;
    const porta = jogo.portas.get('Andar00__Sala002__Int__Porta.002');

    primeiro.anguloHorizontal = Math.PI;
    assert.ok(jogo.alternarPorta(primeiro.id, 'Andar00__Sala002__Int__Porta'));
    caminhar(primeiro, 27.55, 6.3);
    jogo.atualizar(0);
    assert.equal(primeiro.sala, 'Sala002');
    caminhar(primeiro, 27.68, 6.35);
    caminhar(primeiro, 27.68, 10.35);
    interagir(primeiro, ferramenta01);
    assert.equal(primeiro.itemSegurado, 'ferramenta01');
    assert.equal(itemNoEstado('ferramenta01').visivel, false);

    caminhar(primeiro, 27.68, 7.6);
    interagir(primeiro, chave);
    assert.equal(primeiro.itemSegurado, chave.nome);
    assert.equal(itemNoEstado(chave.nome).visivel, false);
    const ferramentaSolta = itemNoEstado('ferramenta01');
    assert.equal(ferramentaSolta.modelo, 'chave-boca-dupla.obj');
    assert.equal(ferramentaSolta.visivel, true);
    assert.equal(ferramentaSolta.y, chave.posicao.y);
    assert.equal(ferramentaSolta.rotacaoY, Math.PI / 2);

    caminhar(segundo, porta.x, 2.5);
    mirar(segundo, porta);
    assert.equal(jogo.alternarPorta(segundo.id, porta.nome), false);
    assert.equal(jogo.podeOcupar(segundo, porta.x, porta.z), false);
    assert.equal(porta.ultimaInteracaoEm, 0);

    caminhar(segundo, porta.x, -2.5);
    const portaCais = jogo.portas.get('Andar00__Sala002__Int__Porta.003');
    caminhar(segundo, portaCais.x, -2.5);
    mirar(segundo, portaCais);
    assert.ok(jogo.alternarPorta(segundo.id, portaCais.nome));
    caminhar(segundo, portaCais.x, -6.45);
    caminhar(segundo, radio.posicao.x, -6.45);
    jogo.atualizar(0);
    assert.equal(segundo.sala, 'CAIS');
    interagir(segundo, radio);
    assert.equal(jogo.radio.ligado, true);
    assert.ok(jogo.proximaMusicaRadio(segundo.id));
    assert.equal(jogo.radio.indice, 1);
    assert.equal(jogo.proximaMusicaRadio(primeiro.id), false);

    caminhar(primeiro, 27.55, 2.5);
    caminhar(primeiro, porta.x, 2.5);
    mirar(primeiro, porta);
    assert.ok(jogo.alternarPorta(primeiro.id, porta.nome));
    assert.equal(porta.aoInteragir, null);
    caminhar(primeiro, porta.x, 5.45);

    jogo.removerJogador(primeiro.id);
    caminhar(segundo, radio.posicao.x, -5.25);
    caminhar(segundo, portaCais.x, -5.25);
    caminhar(segundo, portaCais.x, 2.5);
    caminhar(segundo, porta.x, 2.5);
    mirar(segundo, porta);
    porta.ultimaInteracaoEm = 0;
    assert.ok(jogo.alternarPorta(segundo.id, porta.nome));
    assert.equal(porta.aberta, false);
});

test('a equipe conclui os consertos, descarta os sacos OBJ e coleta as pilhas OBJ nos dois andares', async () => {
    const partida = new Jogo();
    await partida.inicializar();
    const jogador = partida.adicionarJogador(null);
    const conserto = partida.tasks.get('task_conserto_global');
    const lixo = partida.tasks.get('task_lixo_global');
    const pilhas = partida.tasks.get('task_pilhas_global');
    const salas = Object.values(partida.predio.andares).flatMap(andar => Object.values(andar.salas));
    const objetos = salas.flatMap(sala => Object.values(sala.objetos));
    const buscar = nome => objetos.find(objeto => objeto.nome === nome);
    const itemNoEstado = nome => partida.criarEstado().itens.find(item => item.nome === nome);

    function posicionar(x, y, z) {
        Object.assign(jogador, { x, y, z });
        partida.localizarJogador(jogador);
    }

    function interagir(objeto, y = objeto.posicao.y >= 4 ? 4 : 0) {
        const { x, z } = objeto.posicao;
        posicionar(x, y, z);
        assert.ok(partida.interagirComObjetoProximo(jogador.id), objeto.nome);
    }

    const inicial = partida.criarEstado();
    const modelos = { 'saco.obj': 6, 'chave.obj': 2, 'chave-boca-dupla.obj': 2, 'pilha-aa.obj': 11 };
    const itens = [...inicial.itens, ...inicial.coletaveis];
    for (const [modelo, quantidade] of Object.entries(modelos)) {
        assert.equal(itens.filter(item => item.modelo === modelo).length, quantidade, modelo);
    }
    assert.ok(itens.every(item => !item.ehBloco && item.escala === 1));
    assert.ok(inicial.itens.filter(item => item.modelo === 'saco.obj').every(item => item.visivel && !item.podePegar));
    assert.ok(inicial.coletaveis.every(item => !item.visivel && !item.coletado));

    const portaLarces = partida.portas.get('Andar01__Larces__Int__Porta');
    posicionar(portaLarces.x, 4, portaLarces.z - 1.2);
    jogador.anguloHorizontal = Math.PI;
    assert.equal(partida.alternarPorta(jogador.id, portaLarces.nome), false);
    interagir(buscar('chave_larces'));
    assert.equal(jogador.itemSegurado, 'chave_larces');
    posicionar(portaLarces.x, 4, portaLarces.z - 1.2);
    assert.ok(partida.alternarPorta(jogador.id, portaLarces.nome));

    const ferramenta = buscar('ferramenta01');
    interagir(ferramenta);
    assert.equal(jogador.itemSegurado, ferramenta.nome);
    assert.equal(lixo.ativa, false);
    assert.equal(pilhas.ativa, false);
    for (const alvo of conserto.alvos) {
        posicionar(alvo.x, alvo.andar === 'Andar01' ? 4 : 0, alvo.z);
        for (let passo = 0; passo < 81; passo++) partida.atualizar(0.05);
        assert.equal(alvo.concluido, true, alvo.nome);
    }
    assert.equal(conserto.status, 'concluida');
    assert.equal(lixo.ativa, true);
    assert.equal(partida.iluminacao.energiaLigada, true);

    posicionar(-10, 4, 0);
    assert.ok(partida.soltarItemJogador(jogador.id));
    const ferramentaSolta = itemNoEstado(ferramenta.nome);
    assert.equal(ferramentaSolta.andar, 'Andar01');
    assert.equal(ferramentaSolta.y, 4);
    interagir(ferramenta);
    assert.equal(jogador.itemSegurado, ferramenta.nome);
    assert.ok(partida.soltarItemJogador(jogador.id));

    const lixeiras = objetos.filter(objeto => objeto.nome.startsWith('lixeira_'));
    for (const [indice, nome] of [...lixo.itensLixo].entries()) {
        interagir(buscar(nome));
        assert.equal(jogador.itemSegurado, nome);
        assert.equal(itemNoEstado(nome).visivel, false);
        const lixeira = lixeiras[indice];
        interagir(lixeira);
        const sacoDescartado = itemNoEstado(nome);
        assert.equal(jogador.itemSegurado, null);
        assert.equal(sacoDescartado.modelo, 'saco.obj');
        assert.equal(sacoDescartado.visivel, true);
        assert.equal(sacoDescartado.podePegar, false);
        assert.equal(sacoDescartado.y, lixeira.posicao.y + 0.085 * lixeira.escala);
    }

    assert.equal(lixo.status, 'concluida');
    assert.equal(pilhas.ativa, true);
    assert.equal(partida.iluminacao.energiaLigada, false);
    assert.equal(jogador.possuiLanterna, true);
    assert.ok(partida.criarEstado().coletaveis.every(item => item.visivel && !item.coletado));
    for (const nome of pilhas.coletaveis) {
        interagir(buscar(nome));
        const coletado = partida.criarEstado().coletaveis.find(item => item.nome === nome);
        assert.equal(coletado.visivel, false);
        assert.equal(coletado.coletado, true);
        assert.equal(jogador.itemSegurado, null);
    }
    assert.equal(pilhas.status, 'concluida');
    assert.equal(partida.iluminacao.energiaLigada, true);
    assert.equal(jogador.possuiLanterna, false);
});
