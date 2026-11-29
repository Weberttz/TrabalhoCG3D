import assert from 'node:assert/strict';
import { test } from 'node:test';
import { LIMITE_NOME_JOGADOR, validarNomeJogador } from '../compartilhado/nomeJogador.js';

test('o nome de entrada preserva acentos e conta caracteres Unicode normalizados', () => {
    assert.deepEqual(validarNomeJogador('  Álvaro   D’Ávila '), { nome: 'Álvaro D’Ávila' });
    const nome = '𝔄'.repeat(LIMITE_NOME_JOGADOR);
    assert.deepEqual(validarNomeJogador(nome), { nome });
    assert.ok(validarNomeJogador(nome + 'Z').erro);
});

test('a validação compartilhada rejeita nomes vazios, controles e marcação', () => {
    for (const nome of [null, 33, '', '  ', '<Ana>', 'Ana\u0000B', 'A\nB', 'A\u202EB', '-Ana']) {
        assert.ok(validarNomeJogador(nome).erro, JSON.stringify(nome));
    }
});
