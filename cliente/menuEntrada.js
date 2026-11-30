import { LIMITE_NOME_JOGADOR, normalizarNomeJogador, validarNomeJogador } from './nomeJogador.js';

export function criarMenuEntrada(conectar) {
    const menu = document.querySelector('#menu-entrada');
    const formulario = document.querySelector('#menu-formulario');
    const campo = document.querySelector('#menu-nome');
    const contagem = document.querySelector('#menu-contagem');
    const confirmacao = document.querySelector('#menu-confirmar');
    const aviso = document.querySelector('#menu-aviso');

    let pronto = false;
    campo.maxLength = LIMITE_NOME_JOGADOR * 2;

    function mostrarAviso(texto, erro = false) {
        aviso.textContent = texto;
        aviso.classList.toggle('erro', erro);
    }

    function atualizarContagem() {
        const quantidade = Array.from(normalizarNomeJogador(campo.value)).length;
        contagem.textContent = `${quantidade}/${LIMITE_NOME_JOGADOR}`;
        contagem.classList.toggle('excedido', quantidade > LIMITE_NOME_JOGADOR);
    }

    campo.addEventListener('input', () => {
        atualizarContagem();
        campo.removeAttribute('aria-invalid');
        if (pronto && !confirmacao.disabled) mostrarAviso('');
    });
    atualizarContagem();

    formulario.addEventListener('submit', evento => {
        evento.preventDefault();
        if (confirmacao.disabled) return;
        const { nome, erro } = validarNomeJogador(campo.value);
        if (erro) {
            campo.setAttribute('aria-invalid', 'true');
            mostrarAviso(erro, true);
            campo.focus();
            return;
        }
        campo.value = nome;
        atualizarContagem();
        conectar(nome);
    });

    return {
        habilitar() {
            pronto = true;
            confirmacao.disabled = false;
            mostrarAviso('');
        },
        mostrarFalhaAoCarregar() {
            mostrarAviso('Não foi possível carregar o campus. Recarregue a página para tentar novamente.', true);
        },
        atualizarSessao({ situacao, aviso: mensagem }) {
            if (situacao === 'conectado') {
                menu.hidden = true;
                return;
            }
            const voltou = menu.hidden;
            menu.hidden = false;
            campo.readOnly = situacao === 'conectando';
            confirmacao.disabled = !pronto || situacao === 'conectando';
            if (situacao === 'conectando') mostrarAviso('Conectando ao jogo…');
            else if (pronto) mostrarAviso(mensagem, Boolean(mensagem));
            if (voltou) campo.focus();
        }
    };
}
