const estadoInicial = { tipo: 'estado', passo: 0, jogadores: [] };
let conexao = null;
let meuId = null;
let estado = estadoInicial;
let situacao = 'menu';
let aviso = '';
let sequencia = 0;
let aoAtualizarEstado = null;

export function obterSessao() {
  return { meuId, estado, situacao, aviso };
}

function publicarSessao() {
  aoAtualizarEstado?.(obterSessao());
}

export function configurarAtualizacaoEstado(callback) {
  aoAtualizarEstado = callback;
  publicarSessao();
}

export function conectar(nome) {
  if (conexao) return;
  situacao = 'conectando';
  aviso = '';
  publicarSessao();

  const protocolo = location.protocol === 'https:' ? 'wss' : 'ws';
  const socket = new WebSocket(`${protocolo}://${location.host}/ws`);
  conexao = socket;
  let tempoEsgotado = false;
  const prazo = setTimeout(() => {
    tempoEsgotado = true;
    socket.close();
  }, 12_000);

  socket.addEventListener('open', () => {
    socket.send(JSON.stringify({ tipo: 'entrar', nome }));
  });

  socket.addEventListener('message', evento => {
    let mensagem;
    try {
      mensagem = JSON.parse(evento.data);
    } catch {
      return;
    }

    if (mensagem?.tipo === 'boas-vindas') meuId = mensagem.id;
    if (mensagem?.tipo !== 'estado' || meuId === null) return;
    clearTimeout(prazo);
    estado = mensagem;
    situacao = 'conectado';
    publicarSessao();
  });

  socket.addEventListener('close', evento => {
    clearTimeout(prazo);
    const estavaConectado = situacao === 'conectado';
    conexao = null;
    meuId = null;
    estado = estadoInicial;
    situacao = 'menu';
    sequencia = 0;
    if (evento.reason === 'Sala cheia') {
      aviso = 'A sala está cheia. Tente novamente quando houver uma vaga.';
    } else if (evento.reason === 'Nome inválido') {
      aviso = 'O servidor recusou esse nome. Escolha outro e tente novamente.';
    } else if (tempoEsgotado || evento.reason === 'Tempo de entrada esgotado') {
      aviso = 'O servidor demorou a responder. Tente novamente.';
    } else {
      aviso = estavaConectado
        ? 'A conexão caiu. Confirme seu nome para voltar.'
        : 'Não foi possível conectar ao servidor. Tente novamente.';
    }
    publicarSessao();
  });
}

function enviar(mensagem) {
  if (conexao?.readyState === WebSocket.OPEN && meuId !== null) {
    conexao.send(JSON.stringify(mensagem));
  }
}

export function enviarTeclas(teclas, anguloHorizontal) {
  if (meuId === null) return;
  enviar({ tipo: 'entrada', sequencia: sequencia++, teclas, anguloHorizontal });
}

export function enviarInteracao() {
  enviar({ tipo: 'interagir' });
}

export function enviarTrocaRadio() {
  enviar({ tipo: 'radio_proxima' });
}

export function enviarDrop() {
  enviar({ tipo: 'dropar' });
}

export function enviarInteracaoPorta(nome) {
  enviar({ tipo: 'porta_interagir', nome });
}
