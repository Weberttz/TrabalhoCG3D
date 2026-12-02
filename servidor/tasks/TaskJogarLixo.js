import { TaskBase } from './TaskBase.js';

export class TaskJogarLixo extends TaskBase {
  constructor(opcoes) {
    super({
      id: opcoes.id,
      tipo: 'jogar_lixo',
      titulo: opcoes.titulo ?? 'Recolher e descartar lixos'
    });

    this.itensLixo = new Set(opcoes.itensLixo ?? []);
    this.totalLixos = this.itensLixo.size;
    this.lixosDescartados = new Set();
    this.lixeirasOcupadas = new Set();
    this.ativa = opcoes.ativa !== false;
  }

  ativar() {
    this.ativa = true;
  }

  atualizar(tempoDecorrido, jogadores) {
    // Task baseada em interação direta (tecla E) nas lixeiras.
  }

  descartarLixo(jogador, nomeLixeira) {
    if (!this.ativa || this.estaConcluida()) {
      return false;
    }

    const item = jogador?.itemSegurado;
    if (!item || !this.itensLixo.has(item)) {
      return false;
    }

    if (this.lixosDescartados.has(item)) {
      return false;
    }

    // Cada lixeira aceita no máximo 1 lixo
    if (this.lixeirasOcupadas.has(nomeLixeira)) {
      return false;
    }

    this.lixosDescartados.add(item);
    this.lixeirasOcupadas.add(nomeLixeira);
    this.progresso = this.totalLixos > 0
      ? this.lixosDescartados.size / this.totalLixos
      : 1;

    if (this.lixosDescartados.size >= this.totalLixos) {
      this.concluir();
    }

    return true;
  }

  serializar() {
    return {
      ...super.serializar(),
      ativa: this.ativa,
      descartados: this.lixosDescartados.size,
      total: this.totalLixos
    };
  }
}