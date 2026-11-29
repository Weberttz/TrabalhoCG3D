const ARQUIVOS = {
    passo: '/audios/passos2.mp3',
    porta: '/audios/abrir-porta.mp3'
};

// Inícios de impactos individuais na gravação de passos.
const AMOSTRAS_PASSO = [0.70, 1.24, 1.71, 4.56, 5.10, 6.80];
const DURACAO_AMOSTRA = 0.23;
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
            if (!anterior || anterior.jogador.andar !== jogador.andar) continue;

            const deslocamento = Math.hypot(
                jogador.x - anterior.jogador.x,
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
            portasAtuais.set(porta.nome, porta.aberta);
            if (porta.aberta && portasAnteriores.get(porta.nome) === false) {
                const volume = volumePorDistancia(ouvinte, porta, 16);
                if (volume > 0) tocar('porta', volume);
            }
        }
        portasAnteriores = portasAtuais;
    };
}

export function criarEfeitosSonoros() {
    let contexto = null;
    let proximaAmostra = 0;
    const buffers = new Map();
    const arquivos = new Map(Object.entries(ARQUIVOS).map(([efeito, caminho]) => [
        efeito,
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
            for (const [efeito, arquivo] of arquivos) {
                buffers.set(efeito, arquivo.then(dados =>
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
        buffers.get(efeito)?.then(buffer => {
            const atrasoMaximo = passo ? 300 : 900;
            if (!buffer || contexto.state !== 'running' ||
                performance.now() - instante > atrasoMaximo) return;

            const inicio = passo ? AMOSTRAS_PASSO[proximaAmostra++ % AMOSTRAS_PASSO.length] : 0;
            const duracao = passo ? DURACAO_AMOSTRA : buffer.duration;
            const agora = contexto.currentTime;
            const ganho = contexto.createGain();
            const intensidade = volume * (passo ? 0.52 : 0.32);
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
