import teste from 'node:test';
import verificar from 'node:assert/strict';
import { CONFIGURACAO, Jogo } from '../servidor/jogo.js';

const entrada = (sequencia, teclas = {}) => ({
  tipo: 'entrada', sequencia,
  teclas: { w: false, a: false, s: false, d: false, ...teclas },
});

function criarJogoComDoisJogadores() {
  const jogo = new Jogo();
  const primeiro = jogo.adicionarJogador({});
  const segundo = jogo.adicionarJogador({});
  return { jogo, primeiro, segundo };
}

teste('permite no máximo dois jogadores com IDs diferentes', () => {
  const { jogo, primeiro, segundo } = criarJogoComDoisJogadores();
  verificar.equal(jogo.adicionarJogador({}), null);
  verificar.notEqual(primeiro.id, segundo.id);
  verificar.equal(jogo.criarEstado().jogadores.length, 2);
});

teste('rejeita posição enviada, tipo inválido e sequência repetida', () => {
  const { jogo, primeiro } = criarJogoComDoisJogadores();
  verificar.equal(jogo.receberEntrada(primeiro.id,
    { ...entrada(0, { d: true }), x: 99 }), false);
  verificar.equal(jogo.receberEntrada(primeiro.id,
    entrada(0, { d: true })), true);
  verificar.equal(jogo.receberEntrada(primeiro.id,
    entrada(0, { d: false })), false);
  verificar.equal(jogo.receberEntrada(primeiro.id,
    entrada(1, { d: 'sim' })), false);
});

teste('a velocidade diagonal não é maior que a velocidade reta', () => {
  const reto = criarJogoComDoisJogadores();
  reto.jogo.receberEntrada(reto.primeiro.id, entrada(0, { d: true }));
  reto.jogo.atualizar(0.05);
  const deslocamentoReto = reto.primeiro.x + 2;

  const diagonal = criarJogoComDoisJogadores();
  diagonal.jogo.receberEntrada(diagonal.primeiro.id,
    entrada(0, { d: true, w: true }));
  diagonal.jogo.atualizar(0.05);
  const deslocamentoDiagonal = Math.hypot(
    diagonal.primeiro.x + 2, diagonal.primeiro.z);

  verificar.ok(Math.abs(deslocamentoReto - deslocamentoDiagonal) < 1e-10);
});

teste('limita as posições dentro das bordas da arena', () => {
  const { jogo, primeiro } = criarJogoComDoisJogadores();
  jogo.receberEntrada(primeiro.id, entrada(0, { a: true }));
  for (let contador = 0; contador < 400; contador++) jogo.atualizar(0.05);
  verificar.equal(primeiro.x,
    -CONFIGURACAO.metadeArena + CONFIGURACAO.tamanhoCubo / 2);
});

teste('impede que dois cubos ocupem o mesmo espaço', () => {
  const { jogo, primeiro, segundo } = criarJogoComDoisJogadores();
  jogo.receberEntrada(primeiro.id, entrada(0, { d: true }));
  jogo.receberEntrada(segundo.id, entrada(0, { a: true }));
  for (let contador = 0; contador < 60; contador++) jogo.atualizar(0.05);
  verificar.ok(segundo.x - primeiro.x >= CONFIGURACAO.tamanhoCubo - 1e-9);
});

teste('uma entrada antiga não mantém o cubo em movimento', () => {
  const { jogo, primeiro } = criarJogoComDoisJogadores();
  jogo.receberEntrada(primeiro.id, entrada(0, { d: true }));
  primeiro.instanteUltimaEntrada = Date.now() -
    CONFIGURACAO.tempoLimiteEntradaMs - 10;
  jogo.atualizar(0.05);
  verificar.equal(primeiro.x, -2);
});