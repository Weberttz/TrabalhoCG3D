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

test('a passagem entre andares pela escada mantém os passos e um salto de posição é ignorado', () => {
    const sons = [];
    const rastrear = criarRastreadorEfeitos(tipo => sons.push(tipo));
    rastrear({ passo: 1, jogadores: [{ ...jogador(1, 0), y: 3.9 }] }, 1);
    rastrear({ passo: 3, jogadores: [{ ...jogador(1, 0.16), y: 4, andar: 'Andar01' }] }, 1);
    assert.deepEqual(sons, ['passo']);
    rastrear({ passo: 5, jogadores: [jogador(1, 0.16)] }, 1);
    assert.deepEqual(sons, ['passo']);
});

test('portas de vidro e madeira tocam ao abrir e fechar, uma vez por vão', () => {
    const sons = [];
    const rastrear = criarRastreadorEfeitos((tipo, volume) => sons.push({ tipo, volume }));
    const atualizar = (passo, portas) => rastrear({ passo, jogadores: [jogador(1, 0)], portas }, 1);
    const folhasVidro = aberta => ['Min', 'Max'].map(sufixo => ({
        ...porta(`entrada_${sufixo}`, aberta, 3),
        par: 'entrada',
        material: 'vidro',
        centroPar: { x: 2, z: 0 }
    }));

    atualizar(1, [...folhasVidro(false), porta('sala', false), porta('distante', false, 22), porta('ja-aberta', true)]);
    assert.deepEqual(sons, []);

    const abertas = [...folhasVidro(true), porta('sala', true), porta('distante', true, 22)];
    atualizar(1, abertas);
    atualizar(3, abertas);
    atualizar(5, [...folhasVidro(false).reverse(), porta('sala', false), porta('distante', false, 22)]);
    assert.deepEqual(sons.map(som => som.tipo), [
        'vidro_abrir', 'madeira_abrir', 'vidro_fechar', 'madeira_fechar'
    ]);
    assert.equal(sons[0].volume, (1 - Math.hypot(2, 2.5) / 16) ** 2);
});

test('o som de madeira trancada só acompanha novas tentativas próximas durante a sessão', () => {
    const sons = [];
    const rastrear = criarRastreadorEfeitos(tipo => sons.push(tipo));
    const atualizar = (passo, tentativaTrancadaEm) => rastrear({
        passo,
        jogadores: [jogador(1, 0)],
        portas: [
            { ...porta('sala', false), material: 'madeira', tentativaTrancadaEm },
            { ...porta('distante', false, 25), tentativaTrancadaEm }
        ]
    }, 1);

    atualizar(1, 100);
    atualizar(3, 200);
    atualizar(5, 200);
    atualizar(7, 550);
    rastrear({ passo: 0, jogadores: [] }, null);
    atualizar(9, 550);
    assert.deepEqual(sons, ['madeira_trancada', 'madeira_trancada']);
});
