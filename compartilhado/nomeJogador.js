export const LIMITE_NOME_JOGADOR = 20;

export function normalizarNomeJogador(valor) {
    return typeof valor === 'string' ? valor.normalize('NFC').trim().replace(/ +/g, ' ') : '';
}

export function validarNomeJogador(valor) {
    const nome = normalizarNomeJogador(valor);
    if (!nome) return { erro: 'Digite o nome do seu jogador.' };
    if (Array.from(nome).length > LIMITE_NOME_JOGADOR) {
        return { erro: `Use até ${LIMITE_NOME_JOGADOR} caracteres.` };
    }
    if (!/^[\p{L}\p{N}][\p{L}\p{M}\p{N} ._’'-]*$/u.test(nome)) {
        return { erro: 'Comece com uma letra ou número e use apenas caracteres de nome.' };
    }
    return { nome };
}
