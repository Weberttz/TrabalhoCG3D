import { TaskBase } from './TaskBase.js';

export class TaskColetavel extends TaskBase {
  constructor(opcoes) {
    super({
      id: opcoes.id,
      tipo: 'coletavel',
      titulo: opcoes.titulo ?? 'Coletar pilhas pelo prédio'
    });

    this.coletaveis = new Set(opcoes.coletaveis ?? []);
    this.total = this.coletaveis.size;
    this.coletados = new Set();
    this.ativa = opcoes.ativa !== false;
  }

  ativar() {
    this.ativa = true;
  }

  atualizar(tempoDecorrido, jogadores) {
    // Task concluída por interação direta (tecla E) nos coletáveis.
  }

  coletar(nomeObjeto) {
    if (!this.ativa || this.estaConcluida()) {
      return false;
    }

    if (!this.coletaveis.has(nomeObjeto) || this.coletados.has(nomeObjeto)) {
      return false;
    }

    this.coletados.add(nomeObjeto);
    this.progresso = this.total > 0
      ? this.coletados.size / this.total
      : 1;

    if (this.coletados.size >= this.total) {
      this.concluir();
    }

    return true;
  }

  serializar() {
    return {
      ...super.serializar(),
      ativa: this.ativa,
      coletados: this.coletados.size,
      total: this.total
    };
  }
}