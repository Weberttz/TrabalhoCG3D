import {
  obterAlvosPorta,
  obterObjetosMapa,
  obterObjetoInterativoProximo,
} from "./mapa.js";
import { lerTeclas, configurarInteracao, configurarDrop, configurarLogPosicao, definirTecladoAtivo } from "./teclado.js";
import {
  conectar,
  configurarAtualizacaoEstado,
  enviarTeclas,
  enviarInteracao,
  obterSessao,
  enviarTrocaRadio,
  enviarDrop,
  enviarInteracaoPorta,
} from "./rede.js";
import { criarRenderizador } from './renderizador.js';
import { iniciarMouse, obterOrientacao } from './mouse.js';
import { leitorOBJ } from './leitorOBJ.js';
import { carregarGLB } from './leitorGLB.js';
import { criarHUD } from './hud.js';
import { criarAnimadorGLB } from './animador.js';
import { criarEfeitosSonoros } from "./efeitosSonoros.js";
import { criarRadio } from './radio.js';
import { leitorMTL } from "./leitorMTL.js";
import { criarMenuEntrada } from './menuEntrada.js';
import { obterCameraMenu } from './cameraMenu.js';

const menu = criarMenuEntrada(conectar);

// Carregamento dos modelos obj 

async function carregarModelos() {
  const nomesModelos = new Set([
    ...obterObjetosMapa().map(objeto => objeto.modelo).filter(Boolean),
    'guirlanda.obj'
  ]);

  const modelos = await Promise.all([...nomesModelos].map(async nome => {
    const modelo = await leitorOBJ.carregarArquivo(`./modelosOBJ/${nome}`);

    const resultadoMTL = await leitorMTL.carregarMateriais(modelo);
    modelo.materiais = resultadoMTL.materiais;
    modelo.caminhosMTL = resultadoMTL.caminhosMTL;

    return [nome, modelo];
  }));
  return Object.fromEntries(modelos);
}

// Missões

function obterNomeMissao(task) {
  if (Array.isArray(task.alvos) && task.alvos.length > 0) {
    const prontos = task.alvos.filter(a => a.concluido).length;
    const base = task.titulo || "Consertar computadores";
    return `${base} (${prontos}/${task.alvos.length})`;
  }

  if (typeof task.total === "number" && task.total > 0) {
    const qtd = task.descartados ?? task.coletados ?? 0;
    const base = task.titulo || "Missão";
    return `${base} (${qtd}/${task.total})`;
  }

  return (
    task.titulo ||
    String(task.id)
      .replace(/^task_/, "")
      .replaceAll("_", " ")
  );
}
// Animações

function escolherAnimacao(teclas = {}) {
  const frente = Number(!!teclas.w) - Number(!!teclas.s);

  const lateral = Number(!!teclas.d) - Number(!!teclas.a);

  if (frente > 0) return "Walking";
  if (frente < 0) return "WalkingBackwards";

  if (lateral < 0) return "StrafeLeft";
  if (lateral > 0) return "StrafeRight";

  return "Idle";
}

// Inicialização

async function iniciarJogo() {
  const estadoAnteriorMissoes = new Map();
  let idsMissoesAnteriores = new Set();

  let hud = null;
  const mira = document.getElementById('mira');
  const efeitosSonoros = criarEfeitosSonoros();
  window.addEventListener('keydown', efeitosSonoros.habilitarAudio);
  window.addEventListener('pointerdown', efeitosSonoros.habilitarAudio);

  // O servidor mantém o mesmo slot enquanto o jogador está conectado.
  const caminhosPersonagens = [
    "./modelosGLB/personagem_textura.glb",
    "./modelosGLB/cientista-animado.glb",
  ];
  const [modelos, personagensGLB] = await Promise.all([
    carregarModelos(),
    Promise.all(caminhosPersonagens.map(carregarGLB))
  ]);

  // Um animador por jogador remoto.
  const animadores = new Map();

  const canvas = document.getElementById("jogo");

  const renderizador = criarRenderizador(canvas, modelos, personagensGLB);
  const objetosInterativos = obterObjetosMapa()
    .filter(objeto => objeto.interativo && !objeto.item);
  const radio = criarRadio(objetosInterativos.find(objeto => objeto.nome === 'radio01'));
  let objetoInterativoAtual = null;
  let itemEmMaos = null;
  configurarAtualizacaoEstado(sessao => {
    const { estado, meuId } = sessao;
    menu.atualizarSessao(sessao);
    efeitosSonoros.atualizar(estado, meuId);
    const ouvinte = estado.jogadores.find(jogador => jogador.id === meuId);
    itemEmMaos = ouvinte ? estado.itens?.find(item => item.seguradoPor === meuId) ?? null : null;
    radio.sincronizar(estado.radio, ouvinte);
    if (ouvinte && !hud) {
      hud = criarHUD();
      mira.hidden = false;
      definirTecladoAtivo(true);
    } else if (!ouvinte && hud) {
      hud.destruir();
      hud = null;
      mira.hidden = true;
      objetoInterativoAtual = null;
      definirTecladoAtivo(false);
      if (document.pointerLockElement === canvas) document.exitPointerLock();

      estadoAnteriorMissoes.clear();
      idsMissoesAnteriores.clear();
      for (const id of animadores.keys()) renderizador.removerMatrizesOssos(id);
      animadores.clear();
    }
    hud?.atualizarInventario(itemEmMaos, ouvinte?.possuiLanterna);
  });

  iniciarMouse(canvas);

  // O clique no jogo libera a reprodução de áudio
  // mesmo quando outro jogador ligou o rádio.
  canvas.addEventListener('click', () => {
    radio.habilitarAudio();
  });

  // E continua sendo a tecla de interação geral.
  configurarInteracao(() => {
    radio.habilitarAudio();

    if (objetoInterativoAtual?.porta === true) {
      enviarInteracaoPorta(objetoInterativoAtual.nome);
      return;
    }
    // O servidor decide qual objeto foi acionado.
    enviarInteracao();
  });
  configurarDrop(enviarDrop);

  configurarLogPosicao(() => {
    const { meuId, estado } = obterSessao();
    const meuJogador = (estado?.jogadores ?? []).find(
      jogador => String(jogador.id) === String(meuId)
    );

    if (!meuJogador) {
      console.warn('[POSIÇÃO] Jogador local ainda não sincronizado.');
      return;
    }

    console.log(
      `[POSIÇÃO] Andar: ${meuJogador.andar} | Sala: ${meuJogador.sala} | ` +
      `x: ${meuJogador.x}, y: ${meuJogador.y}, z: ${meuJogador.z}`,
      {
        x: meuJogador.x,
        y: meuJogador.y,
        z: meuJogador.z,
        andar: meuJogador.andar,
        sala: meuJogador.sala
      }
    );
  });

  // T solicita a próxima música ao servidor.
  window.addEventListener('keydown', evento => {
    if (
      evento.code !== 'KeyT' ||
      evento.repeat
    ) {
      return;
    }

    if (evento.target?.closest?.(
      'input, textarea, select, [contenteditable="true"]'
    )) {
      return;
    }

    if (
      objetoInterativoAtual?.nome !== 'radio01' ||
      !radio.estaLigado()
    ) {
      return;
    }

    evento.preventDefault();

    radio.habilitarAudio();
    enviarTrocaRadio();
  });

  // Envio de teclas para o servidor
  setInterval(() => {
    const { anguloHorizontal } = obterOrientacao();

    enviarTeclas(lerTeclas(), anguloHorizontal);
  }, 50);

  // Loop de renderização

  let tempoAnterior = null;
  let inicioMenu = null;
  let ultimoQuadroMenu = -Infinity;
  const reduzirMovimento = window.matchMedia('(prefers-reduced-motion: reduce)');

  function desenharQuadro(tempoAtual) {
    try {
      const { meuId, estado } = obterSessao();

      const jogadores = estado?.jogadores ?? [];

      const { anguloHorizontal } = obterOrientacao();

      const deltaSegundos =
        tempoAnterior === null
          ? 0
          : Math.min(Math.max((tempoAtual - tempoAnterior) / 1000, 0), 0.05);

      tempoAnterior = tempoAtual;

      if (!hud) {
        inicioMenu ??= tempoAtual;
        if (tempoAtual - ultimoQuadroMenu < 1000 / 30) return;
        ultimoQuadroMenu = tempoAtual;
        const segundos = reduzirMovimento.matches ? 0 : (tempoAtual - inicioMenu) / 1000;
        const cameraMenu = obterCameraMenu(segundos, canvas.clientWidth / Math.max(1, canvas.clientHeight));
        renderizador.desenhar([], null, obterOrientacao(), [], [], undefined, cameraMenu);
        return;
      }
      inicioMenu = null;

      const coletaveis = estado?.coletaveis ?? [];
      const coletaveisServidor = coletaveis
        .filter(coletavel => coletavel.visivel && !coletavel.coletado)
        .map(coletavel => ({
          ...coletavel,
          coletavel: true,
          interativo: true,
        }));

      const minhasMissoes = (estado?.tasks ?? [])
        .filter((task) => task.ativa !== false)
        .map((task) => ({
          id: task.id,
          nome: obterNomeMissao(task),
          concluida: task.concluida === true || task.status === "concluida",
        }));

      // Alerta de missões

      const novasMissoes = minhasMissoes.filter(
        (missao) =>
          !missao.concluida && !idsMissoesAnteriores.has(String(missao.id)),
      );

      if (novasMissoes.length > 0) {
        hud.mostrarRecebimentoMissoes(novasMissoes.length);
      }

      // Guarda as missões conhecidas.
      idsMissoesAnteriores = new Set(
        minhasMissoes.map((missao) => String(missao.id)),
      );

      // Conclusão de missões

      for (const missao of minhasMissoes) {
        const id = String(missao.id);

        const anterior = estadoAnteriorMissoes.get(id);

        if (
          anterior === false &&
          missao.concluida
        ) {
          hud.mostrarConclusaoMissao(missao.nome);
        }

        estadoAnteriorMissoes.set(
          id,
          missao.concluida
        );
      }

      // Atualiza a lista de missões do HUD.
      hud.atualizarMissoes(minhasMissoes);

      const taskEmProgresso = (estado?.tasks ?? []).find(
        task =>
          task.status === 'em_andamento' &&
          task.progressoPorJogador &&
          Object.hasOwn(task.progressoPorJogador, String(meuId))
      );

      hud.atualizarProgressoTask(
        taskEmProgresso
          ? {
              titulo: 'Consertando computador...',
              progresso: taskEmProgresso.progressoPorJogador[String(meuId)]
            }
          : null
      );
      // Interação com os objetos
      const direcaoOlhar = {
        x: Math.sin(anguloHorizontal),
        z: -Math.cos(anguloHorizontal)
      };

      const meuJogador = jogadores.find(
        jogador =>
          String(jogador.id) === String(meuId)
      );

      const itens = estado?.itens ?? [];
      const itensServidor = itemEmMaos ? [] : itens.map(item => ({
        ...item,
        item: true,
        interativo: item.visivel && item.podePegar,
      }));

      const portasInterativas = (estado?.portas ?? [])
        .flatMap(porta => obterAlvosPorta(porta, meuJogador));

      const objetoProximo = meuJogador
        ? obterObjetoInterativoProximo(
          meuJogador,
          [
            ...objetosInterativos,
            ...itensServidor,
            ...portasInterativas,
            ...coletaveisServidor
          ],
          direcaoOlhar,
          2,
          35
        )
        : null;

      hud.atualizarInteracao(objetoProximo, radio.estaLigado());
      objetoInterativoAtual = objetoProximo;

      // Animações do jogador

      const idsAtivos = new Set();

      for (const jogador of jogadores) {
        // Não desenha o jogador local.
        if (
          String(jogador.id) === String(meuId)
        ) {
          continue;
        }

        const id = String(jogador.id);
        const personagemGLB = personagensGLB[jogador.cubo];
        if (!personagemGLB) continue;

        idsAtivos.add(id);

        let animador = animadores.get(id);

        // Cria o animador uma única vez.
        if (!animador) {
          animador = criarAnimadorGLB(personagemGLB);

          animador.tocar('Idle');

          animadores.set(id, animador);
        }

        // Seleciona a animação.
        const proximaAnimacao =
          escolherAnimacao(jogador.teclas);

        // Troca somente quando necessário.
        if (
          animador.obterAnimacaoAtual() !==
          proximaAnimacao
        ) {
          console.log(
            `[ANIMAÇÃO] Jogador ${id}:`,
            animador.obterAnimacaoAtual(),
            '→',
            proximaAnimacao
          );

          animador.tocar(proximaAnimacao);
        }

        // Avança os keyframes.
        animador.atualizar(deltaSegundos);

        // Envia as matrizes exclusivas do jogador.
        renderizador.definirMatrizesOssos(
          id,
          animador.obterMatrizesOssos()
        );
      }

      // Limpeza de animadores

      for (const id of animadores.keys()) {
        if (!idsAtivos.has(id)) {
          animadores.delete(id);

          renderizador.removerMatrizesOssos(
            id
          );
        }
      }

      // Renderização

      renderizador.desenhar(
        jogadores,
        meuId,
        obterOrientacao(),
        [...itens, ...coletaveis],
        estado?.portas ?? [],
        estado?.iluminacao
      );

    } catch (erro) {
      console.error(
        'Erro no loop do jogo:',
        erro
      );

    } finally {
      // Sempre agenda o próximo quadro.
      requestAnimationFrame(desenharQuadro);
    }

    //estadoAnteriorMissoes.set(id, missao.concluida);
  }
  // Inicia o loop uma única vez.
  menu.habilitar();
  requestAnimationFrame(desenharQuadro);
}

iniciarJogo().catch((erro) => {
  menu.mostrarFalhaAoCarregar();
  console.error("Erro ao iniciar o jogo:", erro);
});
