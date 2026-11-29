// As letras WASD continuam iguais, pois representam as teclas do teclado.
const teclas = { w: false, a: false, s: false, d: false };
const teclaPorCodigo = { KeyW: 'w', KeyA: 'a', KeyS: 's', KeyD: 'd' };
let ativo = false;

function soltarTeclas() {
  for (const tecla of Object.keys(teclas)) teclas[tecla] = false;
}

export function definirTecladoAtivo(valor) {
  ativo = valor;
  if (!ativo) soltarTeclas();
}

let aoPressionarInteragir = null;

export function configurarInteracao(callback) {
  aoPressionarInteragir = callback;
}

let aoPressionarPosicao = null;

export function configurarLogPosicao(callback) {
  aoPressionarPosicao = callback;
}

let aoPressionarDrop = null;

export function configurarDrop(callback) {
  aoPressionarDrop = callback;
}
for (const [nomeEvento, pressionada] of [['keydown', true], ['keyup', false]]) {
  window.addEventListener(nomeEvento, evento => {
    if (!ativo) return;
    if (evento.code === 'KeyE') {
      if (pressionada && !evento.repeat && aoPressionarInteragir) {
        aoPressionarInteragir();
      }
      evento.preventDefault();
      return;
    }
    if (evento.code === 'KeyG') {
      if (pressionada && !evento.repeat && aoPressionarDrop) {
        aoPressionarDrop();
      }
      evento.preventDefault();
      return;
    }
    if (evento.code === 'KeyP') {
      if (pressionada && !evento.repeat && aoPressionarPosicao) {
        aoPressionarPosicao();
      }
      evento.preventDefault();
      return;
    }
    const tecla = teclaPorCodigo[evento.code];
    if (!tecla) return;
    teclas[tecla] = pressionada;
    evento.preventDefault();
  });
}

window.addEventListener('blur', soltarTeclas);

export function lerTeclas() {
  return { ...teclas }; // Entrega uma cópia, não o objeto interno.
}
