import { TaskBase } from './TaskBase.js';

export class TaskProximidade extends TaskBase {
  constructor(opcoes) {
    super({
      id: opcoes.id,
      tipo: 'conserto',
      titulo: opcoes.titulo ?? 'Consertar computadores'
    });

    this.tempoNecessario = opcoes.tempoNecessario || 4.0;
    this.ferramentasValidas = new Set(
      opcoes.ferramentasValidas ?? []
    );

    this.alvos = (opcoes.alvos ?? []).map(alvo => ({
      id: alvo.id,
      nome: alvo.nome,
      andar: alvo.andar ?? 'Andar00',
      x: alvo.x,
      z: alvo.z,
      raioInteracao: alvo.raioInteracao ?? opcoes.raioInteracao ?? 2.0,
      progresso: 0,
      concluido: false
    }));

    // Mapeia jogadorId -> progresso do alvo em que ele está trabalhando agora
    this.carregandoPorJogador = new Map();
  }

  atualizar(tempoDecorrido, jogadores = []) {
    this.carregandoPorJogador.clear();

    if (this.estaConcluida() || this.alvos.length === 0) {
      return;
    }

    for (const alvo of this.alvos) {
      if (alvo.concluido) continue;

      const operadores = [];

      for (const jogador of jogadores) {
        const temFerramenta =
          this.ferramentasValidas.size === 0 ||
          this.ferramentasValidas.has(jogador.itemSegurado);

        if (!temFerramenta || jogador.andar !== alvo.andar) continue;

        const distancia = Math.hypot(jogador.x - alvo.x, jogador.z - alvo.z);
        if (distancia <= alvo.raioInteracao) {
          operadores.push(jogador);
        }
      }

      if (operadores.length > 0) {
        alvo.progresso = Math.min(
          1,
          alvo.progresso + (operadores.length * tempoDecorrido) / this.tempoNecessario
        );

        if (alvo.progresso >= 1) {
          alvo.concluido = true;
        } else {
          for (const jogador of operadores) {
            this.carregandoPorJogador.set(jogador.id, alvo.progresso);
          }
        }
      }
    }

    const soma = this.alvos.reduce((total, alvo) => total + alvo.progresso, 0);
    this.progresso = soma / this.alvos.length;

    if (this.alvos.every(alvo => alvo.concluido)) {
      this.concluir();
    }
  }

  serializar() {
    return {
      ...super.serializar(),
      alvos: this.alvos.map(alvo => ({
        id: alvo.id,
        nome: alvo.nome,
        progresso: Number(alvo.progresso.toFixed(2)),
        concluido: alvo.concluido
      })),
      progressoPorJogador: Object.fromEntries(
        [...this.carregandoPorJogador.entries()].map(([id, prog]) => [
          id,
          Number(prog.toFixed(2))
        ])
      )
    };
  }
}