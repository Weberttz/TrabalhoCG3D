import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
    criarBalancoPrimeiraPessoa, obterMaosPrimeiraPessoa
} from '../cliente/primeiraPessoa.js';

const jogador = { id: 11, cubo: 1, x: 0, z: 0 };
const selecionar = (estado, itens = [], proporcao = 16 / 9) =>
    obterMaosPrimeiraPessoa(estado, itens, proporcao, [0, 0]);

test('as duas mãos ficam na câmera com o inventário vazio e ao soltar o item local', () => {
    const alheio = { modelo: 'chave.obj', seguradoPor: 12 };
    const noChao = { modelo: 'saco.obj', seguradoPor: null, visivel: true };
    const local = { modelo: 'chave-boca-dupla.obj', seguradoPor: 11, visivel: false };

    const maos = selecionar(jogador, [alheio, noChao]);
    assert.deepEqual(maos.map(mao => mao.lado), [-1, 1]);
    assert.ok(maos.every(mao => !mao.item && !mao.lanterna));
    assert.ok(maos[0].posicao[0] < 0 && maos[1].posicao[0] > 0);
    assert.ok(maos.every(mao => mao.posicao[1] < -0.2));

    const [esquerda, direita] = selecionar(jogador, [alheio, noChao, local]);
    assert.equal(esquerda.item, undefined);
    assert.equal(direita.item, local);
    assert.equal(direita.lado, 1);

    const aposSoltar = selecionar(jogador, [{ ...local, seguradoPor: null }]);
    assert.deepEqual(aposSoltar, maos);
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
    const [lanternaSozinha, livre] = selecionar({ ...jogador, possuiLanterna: true });
    assert.equal(lanternaSozinha.lanterna, true);
    assert.equal(livre.item, undefined);
    assert.ok(livre.posicao[1] < -0.2);
    assert.ok(selecionar({ ...jogador, possuiLanterna: false }).every(mao => !mao.lanterna));
});

test('as mãos vazias alternam o avanço durante os passos', () => {
    const repouso = selecionar(jogador);
    const emMovimento = obterMaosPrimeiraPessoa(jogador, [], 16 / 9, [0.008, 0]);
    assert.ok(emMovimento[0].posicao[2] > repouso[0].posicao[2]);
    assert.ok(emMovimento[1].posicao[2] < repouso[1].posicao[2]);
});

test('o balanço segue o deslocamento real e respeita a preferência de movimento reduzido', () => {
    const atualizar = criarBalancoPrimeiraPessoa();
    assert.deepEqual(atualizar(jogador, 0.016), [0, 0]);
    assert.deepEqual(atualizar({ ...jogador, teclas: { w: true } }, 0.016), [0, 0]);
    assert.ok(atualizar({ ...jogador, x: 0.08 }, 0.016).some(componente => Math.abs(componente) > 0));
    assert.deepEqual(atualizar({ ...jogador, x: 0.15 }, 0.016, true), [0, 0]);
    assert.deepEqual(atualizar(jogador, 0.016), [0, 0]);
});
