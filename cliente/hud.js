const ICONES_INVENTARIO = new Map([
    ['chave.obj', { arquivo: 'chave.png', nome: 'Chave' }],
    ['chave-boca-dupla.obj', { arquivo: 'chave-boca-dupla.png', nome: 'Chave de boca dupla' }],
    ['saco.obj', { arquivo: 'saco.png', nome: 'Saco de lixo' }],
    ['pilha-aa.obj', { arquivo: 'pilha-aa.png', nome: 'Pilha AA' }]
]);

export function recolherSubString(valor) {
    const letras = Array.from(String(valor ?? ''));
    const indice = letras.findIndex((letra, posicao) =>
        posicao > 0 &&
        /[\p{Lu}\p{N}]/u.test(letra) &&
        /[\p{Ll}]/u.test(letras[posicao - 1])
    );
    return indice === -1 ? letras.join('') : letras.slice(0, indice).join('');
}

export function criarHUD() {
    // Evita painéis duplicados em caso de reinicialização do jogo.
    document.getElementById('hud-cozy')?.remove();

    const hud = document.createElement('div');
    hud.id = 'hud-cozy';
    hud.className = 'nc2a-hud';

    hud.innerHTML = `
        <section class="nc2a-canto-esquerdo" aria-label="Identidade">
            <div class="nc2a-identidade">
                <div class="nc2a-logo" aria-hidden="true">N</div>
                <div class="nc2a-identidade-textos">
                    <span class="nc2a-subtitulo">Núcleo de Computação</span>
                    <strong class="nc2a-nome">NC2A</strong>
                </div>
            </div>

            <!-- Relógio do HUD desativado.
            <div class="nc2a-relogio" aria-label="Horário">
                <svg class="nc2a-calendario" viewBox="0 0 24 24" aria-hidden="true">
                    <rect x="3" y="5" width="18" height="16" rx="0" />
                    <path d="M3 9h18M8 3v4M16 3v4" />
                    <path d="M7 13h2M12 13h2M7 17h2M12 17h2" />
                </svg>
                <time id="hud-horario" class="nc2a-hora">00:00</time>
                <span class="nc2a-hora-divisor" aria-hidden="true"></span>
                <span id="hud-periodo" class="nc2a-periodo">Expediente</span>
            </div>
            -->
        </section>

        <section id="painel-missoes" class="nc2a-missoes" aria-label="Lista de missões">
            <button id="botao-missoes" class="nc2a-missoes-titulo"
                    type="button" aria-controls="lista-missoes" aria-expanded="true"
                    title="Recolher ou mostrar missões (M)">
                <span>Missões</span>
                <span id="hud-missoes-seta" class="nc2a-missoes-seta" aria-hidden="true">▾</span>
            </button>
            <div id="lista-missoes" class="nc2a-missoes-lista"></div>
        </section>

        <div id="hud-interacao" class="nc2a-interacao" hidden>
            <kbd class="nc2a-interacao-tecla">E</kbd>

            <div class="nc2a-interacao-conteudo">
                <strong>Interagir</strong>
                <span id="hud-interacao-nome">Objeto</span>
            </div>

            <!-- Aparece somente quando estiver olhando para o rádio -->
            <div id="hud-comando-radio" class="nc2a-interacao-extra" hidden>
                <kbd class="nc2a-interacao-tecla">T</kbd>
                <span id="nc2a-interacao-conteudo">Próxima música</span>
            </div>
        </div>

        <div id="hud-progresso-task" class="nc2a-progresso-task" hidden>
            <div class="nc2a-progresso-cabecalho">
                <span id="hud-progresso-titulo">Consertando...</span>
                <span id="hud-progresso-porcentagem">0%</span>
            </div>
            <div class="nc2a-progresso-trilha">
                <div id="hud-progresso-barra" class="nc2a-progresso-barra"></div>
            </div>
        </div>

        <div class="nc2a-hotbar" role="status" aria-label="Inventário">
            <div class="nc2a-slot">
                <img id="hud-item-icone" class="nc2a-slot-icone" alt="" hidden>
                <span id="hud-item-nome" class="nc2a-slot-item" hidden></span>
            </div>
            <div id="hud-lanterna" class="nc2a-slot nc2a-slot-lanterna" title="Lanterna" hidden>
                <img class="nc2a-slot-icone" src="/icones/lanterna.png" alt="Lanterna">
            </div>
        </div>

        <div id="hud-largar-item" class="nc2a-controles nc2a-controles-largar" hidden>
            <div class="nc2a-controles-acao">
                <kbd>G</kbd>
                <span>Largar item</span>
            </div>
        </div>

        <div class="nc2a-controles" aria-label="Controles do jogo">
            <div class="nc2a-controles-movimento">
                <div class="nc2a-teclas">
                    <div class="nc2a-teclas-cima">
                        <kbd>W</kbd>
                    </div>
                    <div class="nc2a-teclas-baixo">
                        <kbd>A</kbd>
                        <kbd>S</kbd>
                        <kbd>D</kbd>
                    </div>
                </div>

                <span class="nc2a-controles-descricao">
                    Movimentar
                </span>
            </div>

            <div class="nc2a-controles-divisor"></div>

            <div class="nc2a-controles-acao">
                <kbd>M</kbd>
                <span>Missões</span>
            </div>
        </div>

        <div id="hud-toast-missao" class="nc2a-toast" role="status" aria-live="polite" hidden></div>
    `;

    document.body.appendChild(hud);

    const painelMissoes = hud.querySelector('#painel-missoes');
    const botaoMissoes = hud.querySelector('#botao-missoes');
    const listaMissoes = hud.querySelector('#lista-missoes');
    const setaMissoes = hud.querySelector('#hud-missoes-seta');
    const elementoInteracao = hud.querySelector('#hud-interacao');
    const nomeInteracao = hud.querySelector('#hud-interacao-nome');
    const acaoInteracao = elementoInteracao.querySelector('strong');
    const toast = hud.querySelector('#hud-toast-missao');
    const slot = hud.querySelector('.nc2a-slot');
    const iconeItem = hud.querySelector('#hud-item-icone');
    const indicadorLanterna = hud.querySelector('#hud-lanterna');
    const nomeItem = hud.querySelector('#hud-item-nome');
    const comandoLargar = hud.querySelector('#hud-largar-item');
    const comandoRadio = hud.querySelector('#hud-comando-radio');
    const boxProgresso = hud.querySelector('#hud-progresso-task');
    const tituloProgresso = hud.querySelector('#hud-progresso-titulo');
    const textoPorcentagem = hud.querySelector('#hud-progresso-porcentagem');
    const barraProgresso = hud.querySelector('#hud-progresso-barra');

    let missoesVisiveis = true;
    let assinaturaMissoes = null;
    let tempoToast = null;
    let assinaturaInventario = null;

    function alternarMissoes() {
        missoesVisiveis = !missoesVisiveis;
        painelMissoes.classList.toggle('nc2a-recolhido', !missoesVisiveis);
        botaoMissoes.setAttribute('aria-expanded', String(missoesVisiveis));
        setaMissoes.textContent = missoesVisiveis ? '▾' : '▸';
    }

    function atualizarProgressoTask(taskAtiva) {
        if (!taskAtiva) {
            boxProgresso.hidden = true;
            return;
        }

        const percentual = Math.max(0, Math.min(100, Math.round((taskAtiva.progresso ?? 0) * 100)));
        tituloProgresso.textContent = taskAtiva.titulo ?? 'Consertando equipamento...';
        textoPorcentagem.textContent = `${percentual}%`;
        barraProgresso.style.width = `${percentual}%`;
        boxProgresso.hidden = false;
    }

    botaoMissoes.addEventListener('click', alternarMissoes);

    function atualizarMissoes(missoes = []) {
        const dados = (Array.isArray(missoes) ? missoes : []).map(missao => ({
            id: String(missao.id ?? ''),
            nome: String(missao.nome ?? missao.id ?? 'Missão sem nome'),
            concluida: missao.concluida === true || missao.status === 'concluida'
        }));

        // principal.js pode chamar esta função a cada frame.
        const assinaturaAtual = JSON.stringify(dados);
        if (assinaturaAtual === assinaturaMissoes) return;
        assinaturaMissoes = assinaturaAtual;

        const fragmento = document.createDocumentFragment();

        if (dados.length === 0) {
            const vazio = document.createElement('div');
            vazio.className = 'nc2a-missao-vazia';
            vazio.textContent = 'Nenhuma missão atribuída';
            fragmento.appendChild(vazio);
        } else {
            for (const missao of dados) {
                const linha = document.createElement('div');
                linha.className = `nc2a-missao${missao.concluida ? ' nc2a-missao-concluida' : ''}`;
                linha.title = missao.nome;

                const texto = document.createElement('span');
                texto.className = 'nc2a-missao-nome';
                texto.textContent = missao.nome;

                const caixa = document.createElement('span');
                caixa.className = 'nc2a-missao-check';
                caixa.setAttribute('aria-label', missao.concluida ? 'Concluída' : 'Pendente');

                linha.append(texto, caixa);
                fragmento.appendChild(linha);
            }
        }

        listaMissoes.replaceChildren(fragmento);
    }

    function atualizarInteracao(objeto, radioLigado = false) {
        if (!objeto) {
            elementoInteracao.hidden = true;
            comandoRadio.hidden = true;
            return;
        }

        const nome = String(objeto.nome ?? '').toLowerCase();
        const ehItem = objeto.item === true;
        const ehColetavel = objeto.coletavel === true;
        const ehPorta = objeto.porta === true;
        const ehRadio = nome === 'radio01';

        if (ehItem) {
            acaoInteracao.textContent = 'Pegar';
        } else if (ehColetavel) {
            acaoInteracao.textContent = 'Coletar';
        } else if (ehPorta) {
            acaoInteracao.textContent = objeto.aberta ? 'Fechar' : 'Abrir';
        } else if (ehRadio) {
            acaoInteracao.textContent = radioLigado ? 'Desligar' : 'Ligar';
        } else {
            acaoInteracao.textContent = 'Interagir';
        }

        nomeInteracao.textContent = ehRadio
            ? 'Rádio'
            : ehPorta
                ? 'Porta'
                : recolherSubString(nome).replace(/[-_]+/g, ' ');

        elementoInteracao.hidden = false;

        // T somente se estiver olhando para o rádio ligado.
        comandoRadio.hidden = !(ehRadio && radioLigado);
}

    function exibirToast(mensagem, tipo = 'conclusao') {
        clearTimeout(tempoToast);

        toast.classList.toggle(
            'nc2a-toast-recebimento',
            tipo === 'recebimento'
        );

        toast.textContent = mensagem;
        toast.hidden = false;

        tempoToast = setTimeout(() => {
            toast.hidden = true;
        }, 3500);
    }

    function mostrarConclusaoMissao(nome) {
        exibirToast(`✓ Missão concluída: ${nome}`);
    }

    function mostrarRecebimentoMissoes(quantidade) {
        if (quantidade <= 0) return;

        const mensagem = quantidade === 1
            ? 'Nova missão recebida'
            : `${quantidade} novas missões recebidas`;

        exibirToast(`▤ ${mensagem}`, 'recebimento');
    }

    function atualizarInventario(item, possuiLanterna = false) {
        indicadorLanterna.hidden = !possuiLanterna;
        const assinatura = item ? `${item.modelo ?? ''}/${item.nome}` : null;
        if (assinatura === assinaturaInventario) return;
        assinaturaInventario = assinatura;

        const icone = ICONES_INVENTARIO.get(item?.modelo);
        iconeItem.hidden = !icone;
        iconeItem.alt = icone?.nome ?? '';
        if (icone) {
            iconeItem.src = `/icones/${icone.arquivo}`;
        } else {
            iconeItem.removeAttribute('src');
        }
        nomeItem.hidden = !item || Boolean(icone);
        nomeItem.textContent = nomeItem.hidden ? '' : recolherSubString(item.nome);
        slot.classList.toggle('nc2a-slot-ocupado', Boolean(item));
        comandoLargar.hidden = !item;
    }

    function aoPressionarTecla(evento) {
        const alvo = evento.target;
        if (alvo?.closest?.('input, textarea, select, [contenteditable="true"]')) return;

        if (evento.code === 'KeyM' && !evento.repeat) {
            alternarMissoes();
        }
    }

    document.addEventListener('keydown', aoPressionarTecla);
    atualizarMissoes([]);

    return {
        atualizarMissoes,
        atualizarInteracao,
        mostrarRecebimentoMissoes,
        mostrarConclusaoMissao,
        atualizarInventario,
        atualizarProgressoTask,

        // O painel é permanente, não modal: não deve bloquear as interações do jogo.
        estaComMissoesAbertas: () => false,

        destruir() {
            document.removeEventListener('keydown', aoPressionarTecla);
            botaoMissoes.removeEventListener('click', alternarMissoes);
            clearTimeout(tempoToast);
            hud.remove();
        }
    };
}
