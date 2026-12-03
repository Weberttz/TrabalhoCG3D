import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ALTURA_JOGADOR, carregarColisoesOBJ, RAIO_JOGADOR } from './colisaoOBJ.js';
import { criarEscadaNC2A, PISO_SUPERIOR } from './escadaNC2A.js';
import { LIMITES_JOGAVEIS_NC2A } from '../compartilhado/areaExternaNC2A.js';
import { Predio } from '../compartilhado/estruturaPredio.js';
import {MAPA,obterAlvosPorta,obterObjetoInterativoProximo,obterObjetosMapa,obterSalaEmPosicao} from '../compartilhado/mapa.js';
import { catalogarNC2A } from '../compartilhado/classificadorNC2A.js';
import { TaskProximidade } from './tasks/TaskProximidade.js';
import { TaskJogarLixo } from './tasks/TaskJogarLixo.js';
import { TaskColetavel } from './tasks/TaskColetavel.js';

const MUSICAS_RADIO = [
    '/audios/Reflections.mp3',
    '/audios/DoIWannaKnow.mp3',
    '/audios/DarkRed.mp3',
    '/audios/ForroDaPisadinha.mp3'
];

const DIRETORIO_ATUAL = path.dirname(
    fileURLToPath(import.meta.url)
);

// Configurações do jogo.
export const CONFIGURACAO = Object.freeze({
    maximoJogadores: 2,

    atualizacoesPorSegundo: 30,
    estadosPorSegundo: 15,

    velocidade: 3,
    tamanhoCubo: 0.8,

    tempoLimiteEntradaMs: 250,
    maximoEntradasPorSegundo: 30,

    distanciaMaximaPasso: 0.05
});

const TECLAS_PERMITIDAS = ['w', 'a', 's', 'd'];
const INTERVALO_INTERACAO_PORTA_MS = 350;

const TECLAS_SOLTAS = Object.freeze({
    w: false,
    a: false,
    s: false,
    d: false
});

const limitar = (valor, minimo, maximo) =>
    Math.max(minimo, Math.min(maximo, valor));

export class Jogo {
    constructor() {
        this.jogadores = new Map();
        this.proximoId = 1;
        this.passo = 0;

        this.tasks = new Map();
        this.portas = new Map();
        this.paresPortas = new Map();

        this.predio = new Predio('NC2A');

        this.andar = this.predio.criarAndar('Andar00');

        // Armazena as geometrias OBJ carregadas.
        this.modelosColisao = new Map();

        // Armazena todas as instâncias com colisão.
        this.instanciasColisao = [];

        this.inicializado = false;

        this.radio = {
            ligado: false,
            indice: 0,
            iniciadoEm: 0,
            versao: 0
        };

        this.iluminacao = {
            energiaLigada : true,
        }
    }

    async inicializar() {

        // 1. Carrega a estrutura principal do prédio apenas uma vez.
        const caminhoEstrutura = path.resolve(
            DIRETORIO_ATUAL,
            '../cliente/modelosOBJ/nc2a.obj'
        );

        const geometriaEstrutura =
            await carregarColisoesOBJ(caminhoEstrutura, { incluirSemColisao: true });
        this.escada = criarEscadaNC2A(geometriaEstrutura.semColisao);

        this.modelosColisao.set(
            'nc2a.obj',
            geometriaEstrutura
        );

        // 2. Identifica automaticamente os andares,
        // salas, paredes e portas a partir do OBJ.
        this.catalogo = catalogarNC2A(
            geometriaEstrutura.nomesObjetos
        );

        // 3. Cria a estrutura hierárquica no servidor.
        for (const descricaoAndar of Object.values(
            this.catalogo.andares
        )) {
            const andar = this.predio.criarAndar(
                descricaoAndar.nome
            );

            for (const descricaoSala of Object.values(
                descricaoAndar.salas
            )) {
                const sala = andar.criarSala(
                    descricaoSala.nome,
                    descricaoSala.categoria
                );

                sala.partesEstruturais =
                    descricaoSala.partesEstruturais;

                sala.portas = descricaoSala.portas;
            }
        }

        // 4. Aplica as configurações específicas de cada
        // sala, incluindo categoria, âncora e limites.
        for (const descricao of MAPA) {
            const nomeAndar = descricao.andar ?? 'Andar00';

            const andar = this.predio.criarAndar(nomeAndar);

            const sala = andar.criarSala(
                descricao.nome,
                descricao.categoria ?? 'generica'
            );

            sala.ancora = descricao.ancora ?? null;
            sala.limites = descricao.area ?? null;

            const registroCatalogo =
                this.catalogo.andares[nomeAndar]
                    ?.salas[descricao.nome];

            if (registroCatalogo && descricao.categoria) {
                registroCatalogo.categoria = descricao.categoria;
            }
        }

        // 5. Registra a mobília e os objetos interativos
        // dentro de seus respectivos andares e salas.
        for (const descricao of obterObjetosMapa()) {
            const nomeAndar = descricao.andar ?? 'Andar00';

            const andar = this.predio.criarAndar(nomeAndar);

            const sala = andar.criarSala(descricao.sala);

            let objeto;

            if (descricao.coletavel) {
                objeto = sala.criarColetavel(
                    descricao.nome,
                    descricao.modelo ?? null,
                    descricao.solido ?? false,
                    descricao.visivel ?? true
                );
            } else if (descricao.item) {
                objeto = sala.criarItem(
                    descricao.nome,
                    descricao.modelo ?? null,
                    descricao.solido ?? false,
                    descricao.podePegar ?? true
                );
            } else if (descricao.interativo) {
                objeto = sala.criarObjetoInterativo(
                    descricao.nome,
                    descricao.modelo,
                    descricao.solido
                );
                objeto.interativo = true;
            } else {
                objeto = sala.criarObjeto(
                    descricao.nome,
                    descricao.modelo,
                    descricao.solido
                );
            }

            objeto.ehBloco = Boolean(descricao.ehBloco);
            objeto.temColisao = Boolean(descricao.solido);
            objeto.cor = descricao.cor ?? [1, 1, 1];
            objeto.tamanho = descricao.tamanho ?? 0.8;

            objeto.posicao = {
                x: descricao.x,
                y: descricao.y,
                z: descricao.z
            };

            objeto.rotacaoY = descricao.rotacaoY ?? 0;
            objeto.escala = descricao.escala ?? 1;

            if (descricao.visivel === false) {
                objeto.visivel = false;
            }

            // Objetos sem colisão não precisam carregar
            // geometria de colisão.
            if (
                !objeto.temColisao ||
                objeto.ehBloco ||
                !descricao.modelo
            ) {
                continue;
            }

            // Modelos iguais compartilham a mesma geometria.
            if (!this.modelosColisao.has(descricao.modelo)) {
                const caminho = path.resolve(
                    DIRETORIO_ATUAL,
                    '../cliente/modelosOBJ',
                    descricao.modelo
                );

                const geometria =
                    await carregarColisoesOBJ(caminho);

                this.modelosColisao.set(
                    descricao.modelo,
                    geometria
                );
            }

            const geometria = this.modelosColisao.get(
                descricao.modelo
            );

            objeto.aabb = geometria.colisores;
            objeto.colisaoOBJ = geometria;

            this.instanciasColisao.push(objeto);
        }

        this.criarPortasDaEstrutura();

        this.trancarPortaComChave('Andar00__Sala002__Int__Porta.002', 'chave_sala_9');
        this.trancarPortaComChave('Andar01__Larces__Int__Porta', 'chave_larces');

        // Diagnóstico.
        for (const andar of Object.values(
            this.predio.andares
        )) {
            console.log(
                `[NC2A] ${andar.nome}:`,
                Object.keys(andar.salas).length,
                'salas'
            );

            for (const sala of Object.values(andar.salas)) {
                console.log(
                    `  ${sala.nome}`,
                    `[${sala.categoria}]`,
                    `${Object.keys(sala.objetos).length} objetos`
                );
            }
        }

        this.definirFuncaoInteracao(
            'CAIS',
            'radio01',
            () => {
                this.radio.ligado = !this.radio.ligado;
                this.radio.versao++;

                if (this.radio.ligado) {
                    this.radio.iniciadoEm = Date.now();
                } else {
                    this.radio.iniciadoEm = 0;
                }

                console.log(
                    '[RÁDIO]',
                    this.radio.ligado ? 'Ligado' : 'Desligado'
                );
            }
        );

        const alvosConserto = [
            { id: 'pc_1', nome: 'Sala 5', andar: 'Andar00', sala: 'Sala002', obj: 'equipamentoQuebrado01' },
            { id: 'pc_2', nome: 'CAIS', andar: 'Andar00', sala: 'CAIS', obj: 'equipamentoQuebrado02' },
            { id: 'pc_3', nome: 'Google (Norte)', andar: 'Andar00', sala: 'Google', obj: 'equipamentoQuebrado03' },
            { id: 'pc_4', nome: 'Google (Sul)', andar: 'Andar00', sala: 'Google', obj: 'equipamentoQuebrado04' },
            { id: 'pc_5', nome: 'Embrapii (Oeste)', andar: 'Andar01', sala: 'Embrapii', obj: 'equipamentoQuebrado05' },
            { id: 'pc_6', nome: 'Embrapii (Leste)', andar: 'Andar01', sala: 'Embrapii', obj: 'equipamentoQuebrado06' },
            { id: 'pc_7', nome: 'Sala 106', andar: 'Andar01', sala: 'Sala106', obj: 'equipamentoQuebrado07' },
            { id: 'pc_8', nome: 'Incubauece (Leste)', andar: 'Andar01', sala: 'Incubauece', obj: 'equipamentoQuebrado08' },
            { id: 'pc_9', nome: 'Incubauece (Norte)', andar: 'Andar01', sala: 'Incubauece', obj: 'equipamentoQuebrado09' },
        ].map(({ id, nome, andar, sala, obj }) => {
            const pos = this.predio.andares[andar].salas[sala].objetos[obj].posicao;
            return { id, nome, andar, x: pos.x, z: pos.z };
        });

        const taskConserto = new TaskProximidade({
            id: 'task_conserto_global',
            ferramentasValidas: ['ferramenta01', 'ferramenta02'],
            alvos: alvosConserto,
            raioInteracao: 2.0,
            tempoNecessario: 4.0
        });
        this.tasks.set(taskConserto.id, taskConserto);

        const NOMES_LIXOS = ['lixo01', 'lixo02', 'lixo03', 'lixo04', 'lixo05', 'lixo06'];

        const taskLixo = new TaskJogarLixo({
            id: 'task_lixo_global',
            titulo: 'Recolher e descartar lixos',
            itensLixo: NOMES_LIXOS,
            ativa: false
        });
        this.tasks.set(taskLixo.id, taskLixo);

        const NOMES_PILHAS = [
            'pilha01',
            'pilha02',
            'pilha03',
            'pilha04',
            'pilha05',
            'pilha06',
            'pilha07',
            'pilha08',
            'pilha09',
            'pilha10',
            'pilha11'
        ];

        const taskPilhas = new TaskColetavel({
            id: 'task_pilhas_global',
            titulo: 'Encontrar pilhas pelo prédio',
            coletaveis: NOMES_PILHAS,
            ativa: false
        });
        this.tasks.set(taskPilhas.id, taskPilhas);

        taskPilhas.aoConcluir = () => {
            console.log(`[Task ${taskPilhas.id}] CONCLUÍDA pela equipe! Religando luzes...`);
            this.definirEnergia(true);

            for (const jogador of this.jogadores.values()) {
                jogador.possuiLanterna = false;
            }
        };
        
        taskLixo.aoConcluir = () => {
            console.log(`[Task ${taskLixo.id}] CONCLUÍDA pela equipe! Apagando luzes...`);
            this.definirEnergia(false);

            for (const jogador of this.jogadores.values()) {
                jogador.possuiLanterna = true;
            }

            taskPilhas.ativar();

            for (const andar of Object.values(this.predio.andares)) {
                for (const sala of Object.values(andar.salas)) {
                    for (const nomePilha of NOMES_PILHAS) {
                        const pilha = sala.objetos[nomePilha];
                        if (pilha?.coletavel) {
                            pilha.revelar();
                        }
                    }
                }
            }
        };

        for (const andar of Object.values(this.predio.andares)) {
            for (const sala of Object.values(andar.salas)) {
                for (const nomePilha of NOMES_PILHAS) {
                    const pilha = sala.objetos[nomePilha];
                    if (!pilha?.coletavel) continue;

                    pilha.aoColetar = (objetoPilha) => {
                        taskPilhas.coletar(objetoPilha.nome);
                    };
                }
            }
        }

        // Quando todos os computadores forem consertados, libera a task do lixo e habilita pegar os lixos
        taskConserto.aoConcluir = () => {
            console.log(`[Task ${taskConserto.id}] CONCLUÍDA pela equipe!`);
            taskLixo.ativar();

            for (const andar of Object.values(this.predio.andares)) {
                for (const sala of Object.values(andar.salas)) {
                    for (const nomeLixo of NOMES_LIXOS) {
                        const itemLixo = sala.objetos[nomeLixo];
                        if (itemLixo) {
                            itemLixo.podePegar = true;
                        }
                    }
                }
            }
        };

        // Todas as lixeiras de qualquer andar aceitam 1 lixo cada enquanto a task estiver ativa
        for (const andar of Object.values(this.predio.andares)) {
            for (const sala of Object.values(andar.salas)) {
                for (const objeto of Object.values(sala.objetos)) {
                    if (!objeto.nome?.startsWith('lixeira_')) continue;

                    this.definirFuncaoInteracao(sala.nome, objeto.nome, (lixeira, jogador) => {
                        if (taskLixo.descartarLixo(jogador, lixeira.nome)) {
                            this.soltarItemJogador(
                                jogador.id,
                                {
                                    x: lixeira.posicao.x,
                                    // O saco tem a origem na base e deve assentar dentro da lixeira.
                                    y: lixeira.posicao.y + 0.085 * lixeira.escala,
                                    z: lixeira.posicao.z
                                },
                                false // fica visível dentro da lixeira e não pode mais ser pego
                            );
                        }
                    }, andar.nome);
                }
            }
        }

        this.inicializado = true;
    }


    adicionarJogador(conexao, nome = 'Jogador') {
        if (!this.inicializado) {
            return null;
        }

        if (
            this.jogadores.size >=
            CONFIGURACAO.maximoJogadores
        ) {
            return null;
        }

        const cubosOcupados = new Set(
            [...this.jogadores.values()].map(
                jogador => jogador.cubo
            )
        );

        const cubo = cubosOcupados.has(0) ? 1 : 0;
        const agora = Date.now();

        const posicoesIniciais = [
            { x: -48.5, y: 0, z: 23.5 },
            { x: -50.0, y: 0, z: 23.5 },
            { x: -52.5, y: 0, z: 23.5 },
            { x: -54.0, y: 0, z: 23.5 }
        ];

        const posicoesPorPreferencia = [posicoesIniciais[cubo], ...posicoesIniciais.filter((_, i) => i !== cubo)];
        const posicao = posicoesPorPreferencia.find(posicao =>
            this.podeOcupar(
                { id: -1, y: posicao.y },
                posicao.x,
                posicao.z
            )
        );

        if (!posicao) {
            console.warn('[Jogo] Nenhuma posição inicial disponível.');
            return null;
        }

        const jogador = {
            id: this.proximoId++,
            nome,
            cubo,
            conexao,

            x: posicao.x,
            y: posicao.y,
            z: posicao.z,

            teclas: { ...TECLAS_SOLTAS },

            ultimaSequencia: -1,
            instanteUltimaEntrada: agora,

            inicioJanelaTaxa: agora,
            contagemEntradas: 0,

            anguloHorizontal: 0,

            possuiLanterna: !this.iluminacao.energiaLigada,
            aberturaPorta: null,
        };

        this.localizarJogador(jogador);
        this.jogadores.set(jogador.id, jogador);

        console.log(
            `[Jogo] Jogador ${jogador.id} conectado em ` +
            `(${jogador.x}, ${jogador.z})`
        );

        return jogador;
    }

    removerJogador(id) {
        this.soltarItemJogador(id);
        this.jogadores.delete(id);
    }

    // Receber input do cliente

    receberEntrada(id, mensagem) {
        const jogador = this.jogadores.get(id);

        if (
            !jogador ||
            !mensagem ||
            typeof mensagem !== 'object' ||
            Array.isArray(mensagem)
        ) {
            return false;
        }

        if (
            Object.keys(mensagem).length !== 4 ||
            !Object.hasOwn(mensagem, 'anguloHorizontal') ||
            typeof mensagem.anguloHorizontal !== 'number' ||
            !Number.isFinite(mensagem.anguloHorizontal) ||
            mensagem.anguloHorizontal < -Math.PI ||
            mensagem.anguloHorizontal > Math.PI ||
            mensagem.tipo !== 'entrada' ||
            !Number.isSafeInteger(mensagem.sequencia) ||
            mensagem.sequencia <= jogador.ultimaSequencia
        ) {
            return false;
        }

        const teclas = mensagem.teclas;

        if (
            !teclas ||
            typeof teclas !== 'object' ||
            Array.isArray(teclas) ||
            Object.keys(teclas).length !== 4 ||
            !TECLAS_PERMITIDAS.every(
                tecla =>
                    Object.hasOwn(teclas, tecla) &&
                    typeof teclas[tecla] === 'boolean'
            )
        ) {
            return false;
        }

        const agora = Date.now();

        // Reinicia janela de limite de entradas.
        if (
            agora - jogador.inicioJanelaTaxa >= 1000
        ) {
            jogador.inicioJanelaTaxa = agora;
            jogador.contagemEntradas = 0;
        }

        if (
            jogador.contagemEntradas >=
            CONFIGURACAO.maximoEntradasPorSegundo
        ) {
            return false;
        }

        jogador.contagemEntradas++;

        jogador.ultimaSequencia = mensagem.sequencia;
        jogador.instanteUltimaEntrada = agora;

        jogador.teclas = { ...teclas };
        jogador.anguloHorizontal = mensagem.anguloHorizontal;

        return true;
    }

    receberAcaoTask(jogadorId, mensagem) {
        const jogador = this.jogadores.get(jogadorId);

        if (
            !jogador ||
            !mensagem ||
            typeof mensagem.taskId !== 'string'
        ) {
            return false;
        }

        const task = this.tasks.get(mensagem.taskId);

        if (!task) {
            return false;
        }

        return task.processarAcao(jogador, mensagem);
    }

    interagirComObjetoProximo(jogadorId, raioMaximo = 2.0) {
        const jogador = this.jogadores.get(jogadorId);
        if (!jogador) return false;

        const andar = this.predio.andares[jogador.andar];
        if (!andar) return false;

        const direcaoOlhar = {
            x: Math.sin(jogador.anguloHorizontal),
            z: -Math.cos(jogador.anguloHorizontal)
        };

        const candidatos = Object.values(andar.salas)
            .flatMap(sala => Object.values(sala.objetos))
            .filter(objeto =>
                !('podePegar' in objeto) ||
                (objeto.podePegar && objeto.nome !== jogador.itemSegurado)
            );

        const objetoMaisProximo = obterObjetoInterativoProximo(
            jogador,
            candidatos,
            direcaoOlhar,
            raioMaximo,
            35
        );

        if (!objetoMaisProximo || typeof objetoMaisProximo.interagir !== 'function') {
            return false;
        }

        // Se estiver interagindo com um item pegável enquanto segura outro, solta o atual antes de pegar o novo
        if ('podePegar' in objetoMaisProximo && jogador.itemSegurado) {
            const posicaoDestino = objetoMaisProximo.posicao
                ? { ...objetoMaisProximo.posicao }
                : undefined;

            this.soltarItemJogador(jogadorId, posicaoDestino);
        }

        objetoMaisProximo.interagir(jogador);
        return true;
    }


    criarPortasDaEstrutura() {
        const estrutura = this.andar.salas['nc2a']
            ?.objetos['nc2a_estrutura'];

        if (!estrutura?.colisaoOBJ) {
            throw new Error('Estrutura nc2a não encontrada.');
        }

        const nomesPortas = new Set();
        for (const andar of Object.values(this.catalogo.andares)) {
            for (const sala of Object.values(andar.salas)) {
                for (const nome of sala.portas) nomesPortas.add(nome);
            }
        }

        const { x: origemX, y: origemY, z: origemZ } = estrutura.posicao;
        for (const caixa of estrutura.colisaoOBJ.colisores) {
            if (!nomesPortas.has(caixa.nome)) continue;

            const centroX = (caixa.minimoX + caixa.maximoX) / 2;
            const centroY = (caixa.minimoY + caixa.maximoY) / 2;
            const centroZ = (caixa.minimoZ + caixa.maximoZ) / 2;
            const larguraX = caixa.maximoX - caixa.minimoX;
            const larguraZ = caixa.maximoZ - caixa.minimoZ;
            const portaNoEixoX = larguraX >= larguraZ;

            // As folhas de cada par usam as bordas opostas do vão.
            const sufixoFolha = caixa.nome.match(/__(Min|Max)$/);
            const par = sufixoFolha ? caixa.nome.slice(0, sufixoFolha.index) : null;
            const naBordaMaxima = sufixoFolha?.[1] === 'Max';
            const borda = naBordaMaxima ? 'maximo' : 'minimo';
            const pivoX = portaNoEixoX ? caixa[`${borda}X`] : centroX;
            const pivoZ = portaNoEixoX ? centroZ : caixa[`${borda}Z`];
            const sentidoBase = portaNoEixoX
                ? (centroZ >= 0 ? -1 : 1)
                : (centroX >= 0 ? 1 : -1);
            const sentido = naBordaMaxima ? -sentidoBase : sentidoBase;

            const porta = {
                nome: caixa.nome,
                par,
                material: caixa.materiais.includes('PortaVidro') ? 'vidro' : 'madeira',
                x: centroX + origemX,
                y: centroY + origemY,
                z: centroZ + origemZ,
                pivoX,
                pivoZ,
                sentido,
                centroAberto: {
                    x: origemX + pivoX + sentido * (centroZ - pivoZ),
                    z: origemZ + pivoZ - sentido * (centroX - pivoX)
                },
                aberta: false,
                chaveNecessaria: null,
                ultimaInteracaoEm: 0,
                tentativaTrancadaEm: 0,
                aoInteragir: null
            };

            this.portas.set(porta.nome, porta);
            if (par) {
                const folhas = this.paresPortas.get(par) ?? [];
                folhas.push(porta);
                this.paresPortas.set(par, folhas);
            }
        }

        for (const [folha, outraFolha] of this.paresPortas.values()) {
            if (!outraFolha) continue;
            const centroPar = {
                x: (folha.x + outraFolha.x) / 2,
                z: (folha.z + outraFolha.z) / 2
            };
            folha.centroPar = centroPar;
            outraFolha.centroPar = centroPar;
        }

        console.log(`[PORTAS] ${this.portas.size} portas encontradas.`);
    }

    alternarPorta(jogadorId, nomePorta) {
        const jogador = this.jogadores.get(jogadorId);
        const porta = this.portas.get(nomePorta);
        if (!jogador || !porta) return false;

        // O cliente usa os mesmos alvos no indicador de interação.
        const direcaoOlhar = {
            x: Math.sin(jogador.anguloHorizontal),
            z: -Math.cos(jogador.anguloHorizontal)
        };
        const alvos = obterAlvosPorta(porta, jogador);
        if (!obterObjetoInterativoProximo(jogador, alvos, direcaoOlhar)) {
            return false;
        }

        const agora = Date.now();
        if (agora - porta.ultimaInteracaoEm < INTERVALO_INTERACAO_PORTA_MS) return false;

        const folhas = this.paresPortas.get(porta.par) ?? [porta];
        if (porta.chaveNecessaria !== null && jogador.itemSegurado !== porta.chaveNecessaria) {
            if (agora - porta.tentativaTrancadaEm >= INTERVALO_INTERACAO_PORTA_MS) {
                for (const folha of folhas) folha.tentativaTrancadaEm = agora;
            }
            return false;
        }

        const aberta = !porta.aberta;
        const novoEstado = new Map(this.portas);
        for (const folha of folhas) {
            novoEstado.set(folha.nome, { ...folha, aberta });
        }

        // As duas folhas mudam juntas. Nenhuma delas pode prender um jogador.
        const estrutura = this.andar.salas.nc2a.objetos.nc2a_estrutura;
        for (const ocupante of this.jogadores.values()) {
            const colisor = estrutura.colisaoOBJ.detectarColisao(
                ocupante.x - estrutura.posicao.x,
                ocupante.y - estrutura.posicao.y,
                ocupante.z - estrutura.posicao.z,
                novoEstado
            );
            if (folhas.some(folha => folha.nome === colisor?.nome)) return false;
        }

        if (typeof porta.aoInteragir === 'function' && !porta.aoInteragir(porta, jogador)) {
            return false;
        }

        for (const folha of folhas) {
            folha.ultimaInteracaoEm = agora;
            folha.aberta = aberta;
            folha.chaveNecessaria = null;
        }

        if (aberta) {
            jogador.aberturaPorta = {
                nome: porta.nome,
                sequencia: (jogador.aberturaPorta?.sequencia ?? 0) + 1
            };
        }

        console.log(`[PORTA] ${porta.par ?? porta.nome}:`, aberta ? 'Aberta' : 'Fechada');
        return true;
    }

    definirFuncaoInteracaoPorta(nomePorta, funcaoDeInteracao) {
        const porta = this.portas.get(nomePorta);
        if (!porta) return false;

        porta.aoInteragir = funcaoDeInteracao;
        return true;
    }

    trancarPortaComChave(nomePorta, nomeItemChave) {
        const porta = this.portas.get(nomePorta);
        if (!porta) return false;

        const folhas = this.paresPortas.get(porta.par) ?? [porta];

        for (const folha of folhas) {
            folha.chaveNecessaria = nomeItemChave;
        }

        return true;
    }

    definirFuncaoInteracao(nomeSala, nomeObjeto, funcaoDeInteracao, nomeAndar = 'Andar00') {
        const objeto = this.predio.andares[nomeAndar]?.salas[nomeSala]?.objetos[nomeObjeto];
        if (!objeto || typeof objeto.interagir !== 'function') return false;

        objeto.acao = funcaoDeInteracao;
        return true;
    }

    configurarEventosItem(nomeSala, nomeItem, eventos) {
        const item = this.obterItem(nomeSala, nomeItem);
        if (!item) return false;

        item.configurarEventos(eventos);
        return true;
    }

    obterItem(nomeSala, nomeItem) {
        const objeto = this.andar.salas[nomeSala]?.objetos[nomeItem];
        return objeto && 'podePegar' in objeto ? objeto : null;
    }

    soltarItemJogador(jogadorId, posicao, podePegar = true) {
        const jogador = this.jogadores.get(jogadorId);
        if (!jogador || !jogador.itemSegurado) return false;

        for (const andar of Object.values(this.predio.andares)) {
            for (const sala of Object.values(andar.salas)) {
                const item = sala.objetos[jogador.itemSegurado];

                if (item && typeof item.soltar === 'function') {
                    item.soltar(
                        posicao ?? {
                            x: jogador.x,
                            y: jogador.y + (item.mesh ? 0 : 0.2),
                            z: jogador.z
                        },
                        podePegar,
                        jogador
                    );

                    const { x, y, z } = item.posicao;
                    const andarDestino = y >= PISO_SUPERIOR ? 'Andar01' : 'Andar00';
                    const nomeSala = obterSalaEmPosicao(andarDestino, x, z);
                    const salaDestino = this.predio.andares[andarDestino].salas[nomeSala];
                    if (salaDestino && salaDestino !== sala) {
                        delete sala.objetos[item.nome];
                        salaDestino.objetos[item.nome] = item;
                    }

                    jogador.itemSegurado = null;
                    return true;
                }
            }
        }
        return false;
    }

    podeControlarRadio(jogadorId) {
        const jogador = this.jogadores.get(jogadorId);

        const radio = this.predio.andares['Andar00']
            ?.salas['CAIS']
            ?.objetos['radio01'];

        if (!jogador || !radio) {
            return false;
        }

        if (jogador.andar !== 'Andar00') {
            return false;
        }

        const dx = radio.posicao.x - jogador.x;
        const dz = radio.posicao.z - jogador.z;

        const distancia = Math.hypot(dx, dz);

        // Somente jogadores a até 2 metros.
        if (distancia > 2) {
            return false;
        }

        // Exige que o jogador esteja olhando para o rádio.
        if (distancia > 0.000001) {
            const direcaoX = Math.sin(
                jogador.anguloHorizontal
            );

            const direcaoZ = -Math.cos(
                jogador.anguloHorizontal
            );

            const alinhamento =
                (direcaoX * dx + direcaoZ * dz) / distancia;

            const limite = Math.cos(35 * Math.PI / 180);

            if (alinhamento < limite) {
                return false;
            }
        }

        return true;
    }

    proximaMusicaRadio(jogadorId) {
        if (!this.radio.ligado) {
            return false;
        }

        if (!this.podeControlarRadio(jogadorId)) {
            return false;
        }

        this.radio.indice =
            (this.radio.indice + 1) % MUSICAS_RADIO.length;

        this.radio.iniciadoEm = Date.now();
        this.radio.versao++;

        console.log(
            '[RÁDIO] Nova faixa:',
            MUSICAS_RADIO[this.radio.indice]
        );

        return true;
    }

    // Validação de colisão
    podeOcupar(jogador, x, z, y = jogador.y) {
        const { minX, maxX, minZ, maxZ } = LIMITES_JOGAVEIS_NC2A;
        if (
            !Number.isFinite(x) ||
            !Number.isFinite(z) ||
            x < minX + RAIO_JOGADOR || x > maxX - RAIO_JOGADOR ||
            z < minZ + RAIO_JOGADOR || z > maxZ - RAIO_JOGADOR
        ) {
            return false;
        }

        // Colisão entre os jogadores.
        for (const outro of this.jogadores.values()) {
            if (outro.id === jogador.id) {
                continue;
            }

            if (
                Math.abs(y - outro.y) < ALTURA_JOGADOR &&
                Math.abs(x - outro.x) <
                CONFIGURACAO.tamanhoCubo &&
                Math.abs(z - outro.z) <
                CONFIGURACAO.tamanhoCubo
            ) {
                return false;
            }
        }

        if (this.escada.bloqueiaCorpo(x, y, z)) return false;

        // Todas as instâncias sólidas participam da colisão,
        // independentemente da sala à qual pertencem.
        for (const objeto of this.instanciasColisao) {
            if (
                !objeto.temColisao ||
                !objeto.colisaoOBJ
            ) {
                continue;
            }

            const {
                x: objetoX,
                y: objetoY,
                z: objetoZ
            } = objeto.posicao;

            const dx = x - objetoX;
            const dz = z - objetoZ;
            const c = Math.cos(objeto.rotacaoY);
            const s = Math.sin(objeto.rotacaoY);
            const escala = objeto.escala;

            // Usa a inversa da transformação aplicada pelo renderizador.
            const xLocal = (c * dx - s * dz) / escala;
            const yLocal = (y - objetoY) / escala;
            const zLocal = (s * dx + c * dz) / escala;

            const bloqueado =
                objeto.colisaoOBJ.posicaoBloqueada(
                    xLocal,
                    yLocal,
                    zLocal,

                    // As portas continuam usando seus
                    // colisores dinâmicos.
                    objeto.mesh === 'nc2a.obj' ? this.portas : null,
                    escala
                );

            if (bloqueado) {
                return false;
            }
        }

        return true;
    }

    tentarPasso(jogador, x, z) {
        const y = this.escada.alturaParaPasso(x, jogador.y, z);
        if (y === null || !this.podeOcupar(jogador, x, z, y)) return;
        jogador.x = x;
        jogador.y = y;
        jogador.z = z;
    }

    // Movimentar se colidiu, deslizamento de personagem
    movimentarComColisao(jogador, dx, dz) {
        const distancia = Math.hypot(dx, dz);

        if (distancia === 0) {
            return;
        }

        const quantidadePassos = Math.ceil(
            distancia /
            CONFIGURACAO.distanciaMaximaPasso
        );

        const passoX = dx / quantidadePassos;
        const passoZ = dz / quantidadePassos;

        for (let i = 0; i < quantidadePassos; i++) {
            if (passoX !== 0) this.tentarPasso(jogador, jogador.x + passoX, jogador.z);
            if (passoZ !== 0) this.tentarPasso(jogador, jogador.x, jogador.z + passoZ);
        }
    }

    localizarJogador(jogador) {
        const { x, y, z } = jogador;
        jogador.andar = y >= PISO_SUPERIOR ? 'Andar01' : 'Andar00';
        jogador.sala = this.escada.contemApoio(x, y, z)
            ? 'Escada'
            : obterSalaEmPosicao(jogador.andar, x, z);
    }

    atualizar(tempoDecorrido) {
        if (!this.inicializado) {
            return;
        }

        // Evita saltos de movimento por atrasos.
        tempoDecorrido = limitar(
            tempoDecorrido,
            0,
            0.05
        );

        const agora = Date.now();

        for (const jogador of this.jogadores.values()) {
            const teclas =
                agora - jogador.instanteUltimaEntrada <=
                    CONFIGURACAO.tempoLimiteEntradaMs
                    ? jogador.teclas
                    : TECLAS_SOLTAS;

            const lateral =
                Number(teclas.d) - Number(teclas.a);

            const frente =
                Number(teclas.w) - Number(teclas.s);

            const angulo = jogador.anguloHorizontal;

            // Movimento relativo à câmera FPS.
            let direcaoX =
                lateral * Math.cos(angulo) +
                frente * Math.sin(angulo);

            let direcaoZ =
                lateral * Math.sin(angulo) -
                frente * Math.cos(angulo);

            const comprimento = Math.hypot(
                direcaoX,
                direcaoZ
            );

            // Não interrompe a atualização das tasks.
            if (comprimento === 0) {
                continue;
            }

            // Normaliza para não acelerar na diagonal.
            direcaoX /= comprimento;
            direcaoZ /= comprimento;

            const dx =
                direcaoX *
                CONFIGURACAO.velocidade *
                tempoDecorrido;

            const dz =
                direcaoZ *
                CONFIGURACAO.velocidade *
                tempoDecorrido;

            this.movimentarComColisao(
                jogador,
                dx,
                dz
            );
        }

        // Atualiza a localização lógica de cada jogador.
        for (const jogador of this.jogadores.values()) {
            this.localizarJogador(jogador);
        }

        // Tasks globais atualizam para todos os jogadores.
        const listaJogadores = [...this.jogadores.values()];
        for (const task of this.tasks.values()) {
            task.atualizar(tempoDecorrido, listaJogadores);
        }
        
        this.passo++;
    }

    // Estado enviado aos clientes
    criarEstado() {
        return {
            tipo: 'estado',
            passo: this.passo,

            jogadores: [
                ...this.jogadores.values()
            ].map(jogador => ({
                id: jogador.id,
                nome: jogador.nome,
                cubo: jogador.cubo,

                x: Number(jogador.x.toFixed(4)),
                z: Number(jogador.z.toFixed(4)),
                y: Number(jogador.y.toFixed(4)),
                andar: jogador.andar,
                sala: jogador.sala,
                teclas: Date.now() - jogador.instanteUltimaEntrada
                    <= CONFIGURACAO.tempoLimiteEntradaMs
                    ? { ...jogador.teclas }
                    : { w: false, a: false, s: false, d: false },

                anguloHorizontal: jogador.anguloHorizontal,
                possuiLanterna : jogador.possuiLanterna,
                aberturaPorta: jogador.aberturaPorta,
            })),

            tasks: [
                ...this.tasks.values()
            ].map(task => task.serializar()),

            itens: Object.values(this.predio.andares).flatMap(
                andar =>
                    Object.values(andar.salas).flatMap(
                        sala =>
                            Object.values(sala.objetos)
                                .filter(obj => 'podePegar' in obj)
                                .map(item => ({
                                    nome: item.nome,
                                    andar: andar.nome,
                                    sala: sala.nome,

                                    ehBloco: item.ehBloco,
                                    modelo: item.mesh,
                                    cor: item.cor,
                                    tamanho: item.tamanho,
                                    rotacaoY: item.rotacaoY,
                                    escala: item.escala,

                                    x: item.posicao.x,
                                    y: item.posicao.y,
                                    z: item.posicao.z,

                                    visivel: item.visivel,
                                    podePegar: item.podePegar,
                                    seguradoPor: item.seguradoPor
                                }))
                    )
            ),

            coletaveis: Object.values(this.predio.andares).flatMap(
                andar =>
                    Object.values(andar.salas).flatMap(
                        sala =>
                            Object.values(sala.objetos)
                                .filter(obj => obj.coletavel === true)
                                .map(coletavel => ({
                                    nome: coletavel.nome,
                                    andar: andar.nome,
                                    sala: sala.nome,

                                    ehBloco: coletavel.ehBloco,
                                    modelo: coletavel.mesh,
                                    cor: coletavel.cor,
                                    tamanho: coletavel.tamanho,
                                    rotacaoY: coletavel.rotacaoY,
                                    escala: coletavel.escala,

                                    x: coletavel.posicao.x,
                                    y: coletavel.posicao.y,
                                    z: coletavel.posicao.z,

                                    visivel: coletavel.visivel,
                                    coletado: coletavel.coletado
                                }))
                    )
            ),

            radio: {
                ligado: this.radio.ligado,
                indice: this.radio.indice,
                musica: MUSICAS_RADIO[this.radio.indice],
                iniciadoEm: this.radio.iniciadoEm,
                versao: this.radio.versao,
                servidorAgora: Date.now()
            },
            portas: [...this.portas.values()].map(porta => ({
                nome: porta.nome,
                par: porta.par,
                material: porta.material,
                x: porta.x,
                y: porta.y,
                z: porta.z,
                pivoX: porta.pivoX,
                pivoZ: porta.pivoZ,
                sentido: porta.sentido,
                centroPar: porta.centroPar,
                centroAberto: porta.centroAberto,
                aberta: porta.aberta,
                tentativaTrancadaEm: porta.tentativaTrancadaEm
            })),

            iluminacao : {
                energiaLigada : this.iluminacao.energiaLigada,
            }

            
        };
    }

    definirEnergia(ligada){
        this.iluminacao.energiaLigada = Boolean(ligada);
    }

    definirLanterna(jogadorId, possuiLanterna){
        const jogador = this.jogadores.get(jogadorId)

        jogador.possuiLanterna = Boolean(possuiLanterna)
        return true;
    }
}
