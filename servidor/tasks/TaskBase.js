import { STATUS_TASK } from '../../compartilhado/constantesTasks.js';

export class TaskBase {
  constructor({ id, tipo, titulo = '' }) {
    if (new.target === TaskBase) {
      throw new Error('TaskBase é uma classe abstrata e não pode ser instanciada diretamente.');
    }

    this.id = id;
    this.tipo = tipo;
    this.titulo = titulo;
    this.progresso = 0;
    this.status = STATUS_TASK.EM_ANDAMENTO;
  }

  estaConcluida() {
    return this.status === STATUS_TASK.CONCLUIDA;
  }

  concluir() {
    if (this.estaConcluida()) return;
    this.progresso = 1;
    this.status = STATUS_TASK.CONCLUIDA;
    this.aoConcluir();
  }

  atualizar(tempoDecorrido, jogadores) {
    throw new Error(`O método atualizar() deve ser implementado pela subclasse ${this.constructor.name}`);
  }

  processarAcao(jogador, dadosAcao) {
    return false;
  }

  aoConcluir() {
    console.log(`[Task ${this.id}] CONCLUÍDA pela equipe!`);
  }

  serializar() {
    return {
      id: this.id,
      tipo: this.tipo,
      titulo: this.titulo,
      status: this.status,
      progresso: Number(this.progresso.toFixed(2)),
    };
  }
}