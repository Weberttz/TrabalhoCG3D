import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
    criarBalancoPrimeiraPessoa, obterAcessoriosPrimeiraPessoa
} from '../cliente/primeiraPessoa.js';

const jogador = { id: 11, cubo: 1, x: 0, z: 0 };
const selecionar = (estado, itens = [], proporcao = 16 / 9) =>
    obterAcessoriosPrimeiraPessoa(estado, itens, proporcao, [0, 0]);

test('a câmera só mostra o item equipado do jogador local', () => {
    const alheio = { modelo: 'chave.obj', seguradoPor: 12 };
    const noChao = { modelo: 'saco.obj', seguradoPor: null, visivel: true };
    const local = { modelo: 'chave-boca-dupla.obj', seguradoPor: 11, visivel: false };

    assert.deepEqual(selecionar(jogador, [alheio, noChao]), []);
    const [acessorio] = selecionar(jogador, [alheio, noChao, local]);
    assert.equal(acessorio.item, local);
    assert.equal(acessorio.lado, 1);
    assert.deepEqual(selecionar(null, [local]), []);
});

test('o apagão mostra a lanterna junto ao item sem ocupar a mão direita', () => {
    const item = { modelo: 'saco.obj', seguradoPor: 11, visivel: false };
    const [lanterna, acessorio] = selecionar({ ...jogador, possuiLanterna: true }, [item], 9 / 16);

    assert.equal(lanterna.lanterna, true);
    assert.ok(lanterna.posicao[0] < 0 && acessorio.posicao[0] > 0);
    assert.equal(acessorio.item, item);
    assert.ok(acessorio.escala < 1);
    assert.ok(acessorio.encaixe.maoElevada);
    assert.deepEqual(selecionar({ ...jogador, possuiLanterna: false }), []);
});

test('o balanço segue o deslocamento real e respeita a preferência de movimento reduzido', () => {
    const atualizar = criarBalancoPrimeiraPessoa();
    assert.deepEqual(atualizar(jogador, 0.016), [0, 0]);
    assert.deepEqual(atualizar({ ...jogador, teclas: { w: true } }, 0.016), [0, 0]);
    assert.ok(atualizar({ ...jogador, x: 0.08 }, 0.016).some(componente => Math.abs(componente) > 0));
    assert.deepEqual(atualizar({ ...jogador, x: 0.15 }, 0.016, true), [0, 0]);
    assert.deepEqual(atualizar(jogador, 0.016), [0, 0]);
});
