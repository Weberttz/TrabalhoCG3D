import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
    criarAnimacaoAberturaPorta, criarBalancoPrimeiraPessoa, obterMaosPrimeiraPessoa
} from '../cliente/primeiraPessoa.js';

const jogador = { id: 11, cubo: 1, x: 0, z: 0 };
const parado = { fase: 0, intensidade: 0 };
const andando = { fase: Math.PI / 2, intensidade: 1 };
const selecionar = (estado, itens = [], balanco = parado, reduzir = false) =>
    obterMaosPrimeiraPessoa(estado, itens, 16 / 9, balanco, reduzir);

test('mãos vazias aparecem em movimento e somem quando o jogador para', () => {
    const alheio = { modelo: 'chave.obj', seguradoPor: 12 };
    assert.deepEqual(selecionar(jogador, [alheio]), []);
    assert.deepEqual(selecionar(null, [], andando), []);
    const maos = selecionar(jogador, [alheio], andando);
    assert.deepEqual(maos.map(mao => mao.lado), [-1, 1]);
    assert.ok(maos.every(mao => !mao.item && mao.gesto));
});

test('o passo alterna a altura e o giro dos punhos nas laterais', () => {
    const [esquerda, direita] = selecionar(jogador, [], andando);
    const [esquerdaSeguinte, direitaSeguinte] = selecionar(jogador, [], {
        ...andando, fase: andando.fase + Math.PI
    });
    assert.ok(esquerda.posicao[0] < 0 && direita.posicao[0] > 0);
    assert.ok(esquerda.posicao[1] < direita.posicao[1]);
    assert.ok(esquerdaSeguinte.posicao[1] > direitaSeguinte.posicao[1]);
    assert.ok(direita.gesto.giro < 0 && direitaSeguinte.gesto.giro > 0);
    assert.deepEqual(
        selecionar(jogador, [], andando, true),
        selecionar(jogador, [], { ...andando, fase: andando.fase + Math.PI }, true)
    );
});

test('as mãos ocupadas mantêm item e lanterna em lados independentes', () => {
    const item = { modelo: 'saco.obj', seguradoPor: jogador.id, visivel: false };
    const [lanterna, maoComItem] = selecionar({ ...jogador, possuiLanterna: true }, [item], andando);
    assert.equal(lanterna.lanterna, true);
    assert.equal(lanterna.lado, -1);
    assert.equal(maoComItem.item, item);
    assert.equal(maoComItem.lado, 1);
    assert.ok(maoComItem.encaixe.maoElevada);
    assert.equal(maoComItem.gesto, undefined);
    const [maoLivre, maoDireita] = selecionar(jogador, [item], andando);
    assert.ok(maoLivre.gesto);
    assert.equal(maoDireita.item, item);
});

test('o balanço usa deslocamento real e volta ao repouso, inclusive após teleporte', () => {
    const atualizar = criarBalancoPrimeiraPessoa();
    assert.deepEqual(atualizar(jogador, 0.016), parado);
    assert.deepEqual(atualizar({ ...jogador, teclas: { w: true } }, 0.016), parado);
    const depoisDoPasso = { ...jogador, x: 0.08 };
    assert.ok(atualizar(depoisDoPasso, 0.016).intensidade > 0);
    for (let i = 0; i < 45; i++) atualizar(depoisDoPasso, 0.016);
    assert.equal(atualizar(depoisDoPasso, 0.016).intensidade, 0);
    assert.deepEqual(atualizar({ ...jogador, x: 12 }, 0.016), parado);
    assert.deepEqual(atualizar(null, 0.016), parado);
});

test('a abertura confirmada aciona um gesto único e restaura a pose anterior', () => {
    const atualizar = criarAnimacaoAberturaPorta();
    const aberto = { ...jogador, aberturaPorta: { nome: 'Porta.002', sequencia: 1 } };
    assert.equal(atualizar(jogador, false, 0.016), null);
    assert.equal(atualizar(aberto, false, 0.016).alcance, 0);
    const pegando = atualizar(aberto, false, 0.16);
    assert.equal(pegando.porta, 'Porta.002');
    assert.equal(pegando.alcance, 1);
    assert.equal(pegando.fechada, true);
    assert.equal(pegando.lado, 1);
    const [mao] = obterMaosPrimeiraPessoa(jogador, [], 16 / 9, parado, false, pegando);
    assert.equal(mao.gesto.fechada, true);
    assert.ok(mao.posicao[2] < -0.85);
    const recolhendo = atualizar(aberto, false, 0.31);
    assert.ok(recolhendo.alcance < 1 && recolhendo.alcance > 0);
    assert.equal(recolhendo.fechada, false);
    assert.equal(atualizar(aberto, false, 0.14), null);
    assert.equal(atualizar(aberto, false, 1), null);
    assert.equal(atualizar({ ...aberto, id: 12 }, false, 0.016), null);
});

test('a abertura prefere a mão livre e a preferência de movimento reduzido é respeitada', () => {
    const atualizar = criarAnimacaoAberturaPorta();
    const item = { modelo: 'chave.obj', seguradoPor: jogador.id };
    const aberto = { ...jogador, aberturaPorta: { nome: 'Porta.002', sequencia: 1 } };
    atualizar(jogador, true, 0.016);
    const gesto = atualizar(aberto, true, 0.016);
    assert.equal(gesto.lado, -1);
    const [esquerda, direita] = obterMaosPrimeiraPessoa(jogador, [item], 16 / 9, parado, false, gesto);
    assert.ok(esquerda.gesto);
    assert.equal(direita.item, item);
    const outro = { ...aberto, aberturaPorta: { nome: 'Porta.003', sequencia: 2 } };
    assert.equal(atualizar(outro, true, 0.016, true), null);
    const comLanterna = { ...outro, possuiLanterna: true, aberturaPorta: { nome: 'Porta.003', sequencia: 3 } };
    const alcanceDireita = atualizar(comLanterna, true, 0.016);
    const [lanterna, maoDireita] = obterMaosPrimeiraPessoa(comLanterna, [item], 16 / 9, parado, false, alcanceDireita);
    assert.equal(lanterna.lanterna, true);
    assert.equal(maoDireita.lado, 1);
    assert.ok(maoDireita.gesto);
    assert.equal(maoDireita.item, undefined);
});
