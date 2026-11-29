import assert from 'node:assert/strict';
import test from 'node:test';
import { criarRastreadorEfeitos } from '../cliente/efeitosSonoros.js';

const jogador = (id, x, z = 0) => ({ id, x, y: 0, z, andar: 'Andar00', teclas: { w: true } });
const porta = (nome, aberta, x = 1) => ({ nome, aberta, x, y: 1.25, z: 0 });

test('os passos acompanham o deslocamento local e remoto, com menor volume à distância', () => {
    const sons = [];
    const atualizar = criarRastreadorEfeitos((tipo, volume) => sons.push({ tipo, volume }));
    atualizar({ passo: 1, jogadores: [jogador(1, 0), jogador(2, 2)] }, 1);
    atualizar({ passo: 3, jogadores: [jogador(1, 0), jogador(2, 2)] }, 1);
    assert.deepEqual(sons, []);

    const movendo = { passo: 5, jogadores: [jogador(1, 0.2), jogador(2, 2.2)] };
    atualizar(movendo, 1);
    atualizar(movendo, 1);
    assert.equal(sons.length, 2);
    assert.equal(sons[0].tipo, 'passo');
    assert.equal(sons[0].volume, 1);
    assert.equal(sons[1].tipo, 'passo');
    assert.ok(sons[1].volume > 0 && sons[1].volume < 1);

    atualizar({ passo: 7, jogadores: [jogador(1, 0.4), jogador(2, 25)] }, 1);
    atualizar({ passo: 9, jogadores: [jogador(1, 0.4), jogador(2, 25.2)] }, 1);
    assert.equal(sons.length, 2);

    atualizar({ passo: 20, jogadores: [jogador(1, 0.4)] }, 1);
    atualizar({ passo: 22, jogadores: [jogador(1, 0.6)] }, 1);
    assert.equal(sons.length, 3);
});

test('a abertura de uma porta toca uma vez e aguarda nova abertura para repetir', () => {
    const sons = [];
    const rastrear = criarRastreadorEfeitos(tipo => sons.push(tipo));
    const atualizar = (passo, portas) => rastrear({ passo, jogadores: [jogador(1, 0)], portas }, 1);

    atualizar(1, [porta('entrada', false), porta('distante', false, 22), porta('ja-aberta', true)]);
    assert.deepEqual(sons, []);

    atualizar(1, [porta('entrada', true), porta('distante', true, 22), porta('ja-aberta', true)]);
    atualizar(3, [porta('entrada', true), porta('distante', true, 22), porta('ja-aberta', true)]);
    atualizar(5, [porta('entrada', false), porta('distante', true, 22), porta('ja-aberta', true)]);
    assert.deepEqual(sons, ['porta']);

    atualizar(7, [porta('entrada', true), porta('distante', true, 22), porta('ja-aberta', true)]);
    assert.deepEqual(sons, ['porta', 'porta']);

    rastrear({ passo: 0, jogadores: [] }, null);
    atualizar(1, [porta('entrada', true)]);
    assert.deepEqual(sons, ['porta', 'porta']);
});
