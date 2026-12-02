const EFEITOS = {
    passo: { arquivo: '/audios/passos2.mp3', ganho: 0.88, duracao: 0.20 },
    madeira_abrir: { arquivo: '/audios/abrir-porta.mp3', ganho: 0.32, inicio: 0.012, duracao: 0.85 },
    madeira_fechar: { arquivo: '/audios/abrir-porta.mp3', ganho: 0.32, inicio: 1.49, duracao: 0.78 },
    madeira_trancada: { arquivo: '/audios/porta-madeira-trancada.mp3', ganho: 0.25 },
    vidro_abrir: { arquivo: '/audios/abrir-porta-vidro.mp3', ganho: 0.29 },
    vidro_fechar: { arquivo: '/audios/fechar-porta-vidro.mp3', ganho: 0.28 }
};

// Recortes de passos2.mp3, começando alguns milissegundos antes de cada impacto.
const AMOSTRAS_PASSO = [0.391, 1.097, 1.794, 2.470, 3.137, 3.791, 4.484, 5.141, 5.838, 6.518];
const PRIMEIRO_PASSO = 0.17;
const DISTANCIA_PASSO = 1.05;
const PAUSA_EM_ATUALIZACOES = 6;
const DESLOCAMENTO_MAXIMO = 1.5;

function volumePorDistancia(ouvinte, origem, alcance) {
    const distancia = Math.hypot(
        origem.x - ouvinte.x,
        (origem.y - ouvinte.y) * 2,
        origem.z - ouvinte.z
    );
    return Math.max(0, 1 - distancia / alcance) ** 2;
}

export function criarRastreadorEfeitos(tocar) {
    let idAnterior = null;
    let passoAnterior = -1;
    let jogadoresAnteriores = new Map();
    let portasAnteriores = new Map();

    return function atualizar(estado, meuId) {
        const ouvinte = estado.jogadores.find(jogador => jogador.id === meuId);
        const passo = estado.passo;
        if (!ouvinte || idAnterior !== meuId || passo < passoAnterior) {
            jogadoresAnteriores.clear();
            portasAnteriores.clear();
        }

        idAnterior = meuId;
        passoAnterior = passo;
        if (!ouvinte) return;

        const jogadoresAtuais = new Map();
        for (const jogador of estado.jogadores) {
            const anterior = jogadoresAnteriores.get(jogador.id);
            const atual = { jogador, distancia: 0, limite: PRIMEIRO_PASSO, ultimoMovimento: -Infinity };
            jogadoresAtuais.set(jogador.id, atual);
            if (!anterior) continue;

            const deslocamento = Math.hypot(
                jogador.x - anterior.jogador.x,
                jogador.y - anterior.jogador.y,
                jogador.z - anterior.jogador.z
            );
            if (deslocamento > DESLOCAMENTO_MAXIMO) continue;

            if (passo - anterior.ultimoMovimento <= PAUSA_EM_ATUALIZACOES) {
                atual.distancia = anterior.distancia;
                atual.limite = anterior.limite;
                atual.ultimoMovimento = anterior.ultimoMovimento;
            }
            if (deslocamento < 0.002) continue;

            atual.ultimoMovimento = passo;
            atual.distancia += deslocamento;
            if (atual.distancia >= atual.limite) {
                atual.distancia = (atual.distancia - atual.limite) % DISTANCIA_PASSO;
                atual.limite = DISTANCIA_PASSO;
                const volume = volumePorDistancia(ouvinte, jogador, 12);
                if (volume > 0) tocar('passo', volume);
            }
        }
        jogadoresAnteriores = jogadoresAtuais;

        const portasAtuais = new Map();
        for (const porta of estado.portas ?? []) {
            // As duas folhas de um mesmo vão compartilham o som.
            const chave = porta.par ?? porta.nome;
            if (portasAtuais.has(chave)) continue;
            portasAtuais.set(chave, porta);
            const anterior = portasAnteriores.get(chave);
            if (!anterior) continue;

            const material = porta.material === 'vidro' ? 'vidro' : 'madeira';
            let efeito;
            if (anterior.aberta !== porta.aberta) {
                efeito = `${material}_${porta.aberta ? 'abrir' : 'fechar'}`;
            } else if (material === 'madeira' && porta.tentativaTrancadaEm > (anterior.tentativaTrancadaEm ?? 0)) {
                efeito = 'madeira_trancada';
            }
            if (efeito) {
                const origem = { ...porta, ...porta.centroPar };
                const volume = volumePorDistancia(ouvinte, origem, 16);
                if (volume > 0) tocar(efeito, volume);
            }
        }
        portasAnteriores = portasAtuais;
    };
}

export function criarEfeitosSonoros() {
    let contexto = null;
    let proximaAmostra = 0;
    const buffers = new Map();
    const caminhos = new Set(Object.values(EFEITOS).map(efeito => efeito.arquivo));
    const arquivos = new Map([...caminhos].map(caminho => [
        caminho,
        fetch(caminho).then(resposta => {
            if (!resposta.ok) throw new Error(`${caminho} retornou HTTP ${resposta.status}`);
            return resposta.arrayBuffer();
        }).catch(erro => {
            console.warn('[EFEITOS SONOROS]', erro);
            return null;
        })
    ]));

    function habilitarAudio() {
        const AudioContextClass = window.AudioContext ?? window.webkitAudioContext;
        if (!AudioContextClass) return;
        if (!contexto) {
            contexto = new AudioContextClass();
            for (const [caminho, arquivo] of arquivos) {
                buffers.set(caminho, arquivo.then(dados =>
                    dados ? contexto.decodeAudioData(dados) : null
                ).catch(erro => {
                    console.warn('[EFEITOS SONOROS]', erro);
                    return null;
                }));
            }
        }
        if (contexto.state !== 'running') {
            contexto.resume().catch(erro => console.warn('[EFEITOS SONOROS]', erro));
        }
    }

    function tocar(efeito, volume) {
        const instante = performance.now();
        const passo = efeito === 'passo';
        const configuracao = EFEITOS[efeito];
        buffers.get(configuracao.arquivo)?.then(buffer => {
            const atrasoMaximo = passo ? 300 : 900;
            if (!buffer || contexto.state !== 'running' ||
                performance.now() - instante > atrasoMaximo) return;

            const inicio = passo ? AMOSTRAS_PASSO[proximaAmostra++ % AMOSTRAS_PASSO.length] : configuracao.inicio ?? 0;
            const duracao = Math.min(configuracao.duracao ?? buffer.duration, buffer.duration - inicio);
            if (duracao <= 0.024) return;
            const agora = contexto.currentTime;
            const ganho = contexto.createGain();
            const intensidade = volume * configuracao.ganho;
            ganho.gain.setValueAtTime(0, agora);
            ganho.gain.linearRampToValueAtTime(intensidade, agora + 0.008);
            ganho.gain.setValueAtTime(intensidade, agora + duracao - 0.024);
            ganho.gain.linearRampToValueAtTime(0, agora + duracao);

            const fonte = contexto.createBufferSource();
            fonte.buffer = buffer;
            fonte.connect(ganho);
            ganho.connect(contexto.destination);
            fonte.onended = () => {
                fonte.disconnect();
                ganho.disconnect();
            };
            fonte.start(agora, inicio, duracao);
        });
    }

    return { habilitarAudio, atualizar: criarRastreadorEfeitos(tocar) };
}
