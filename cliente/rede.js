// Conexão do cliente com o servidor
const protocolo = location.protocol === 'https:' ? 'wss' : 'ws';
const conexao = new WebSocket(`${protocolo}://${location.host}/ws`);

let meuId = null;
let estado = { tipo: 'estado', passo: 0, jogadores: [] };
let situacao = 'Conectando...';
let sequencia = 0;
let aoAtualizarEstado = null;

// Se o listener escutar a string, ele muda a situação, que muda no html
conexao.addEventListener('open', () => { situacao = 'Conectado'; });

conexao.addEventListener('close', evento => {
  situacao = evento.reason === 'Sala cheia'
    ? 'Sala cheia (máximo de 2)' : 'Desconectado';
  meuId = null;
  estado = { tipo: 'estado', passo: 0, jogadores: [] };
  aoAtualizarEstado?.(estado, meuId);
});

conexao.addEventListener('error', () => {
  situacao = 'Erro de conexão';
});

conexao.addEventListener('message', evento => {
  let mensagem;
  try {
    mensagem = JSON.parse(evento.data);
  } catch {
    situacao = 'Mensagem inválida do servidor';
    return;
  }

  if (mensagem?.tipo === 'boas-vindas') meuId = mensagem.id;
  if (mensagem?.tipo === 'estado') {
    estado = mensagem;
    aoAtualizarEstado?.(estado, meuId);
  }
});

export function configurarAtualizacaoEstado(callback) {
  aoAtualizarEstado = callback;
  aoAtualizarEstado(estado, meuId);
}

export function enviarTeclas(teclas, anguloHorizontal) {
  if (conexao.readyState !== WebSocket.OPEN || meuId === null) return;
  conexao.send(JSON.stringify({ 
    tipo: 'entrada', 
    sequencia: 
    sequencia++, 
    teclas,
    anguloHorizontal 
  }));
}

export function enviarInteracao() {
  if (conexao.readyState !== WebSocket.OPEN || meuId === null) return;
  conexao.send(JSON.stringify({ tipo: 'interagir' }));
}

export function obterSessao() {
  return { meuId, estado, situacao };
}

export function enviarTrocaRadio() {
    if (
        conexao.readyState !== WebSocket.OPEN ||
        meuId === null
    ) {
        return;
    }

    conexao.send(JSON.stringify({
        tipo: 'radio_proxima'
    }));
}

export function enviarDrop() {
  if (conexao.readyState !== WebSocket.OPEN || meuId === null) return;
  conexao.send(JSON.stringify({ tipo: 'dropar' }));
}

export function enviarInteracaoPorta(nome) {
    if (
        conexao.readyState !== WebSocket.OPEN ||
        meuId === null
    ) {
        return;
    }

    conexao.send(JSON.stringify({
        tipo: 'porta_interagir',
        nome
    }));
}