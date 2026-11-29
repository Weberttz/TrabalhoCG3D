import { TaskBase } from './TaskBase.js';
import { STATUS_TASK } from '../../compartilhado/constantesTasks.js';

export class TaskProximidade extends TaskBase {
  constructor(opcoes) {
    super({ ...opcoes, tipo: 'conserto' });
    this.tempoNecessario = opcoes.tempoNecessario || 4.0;
    this.nomeItemFerramenta = opcoes.nomeItemFerramenta ?? null;
    this.andar = opcoes.andar ?? null;
    this.estaCarregando = false;
  }

  liberar() {
    this.estaCarregando = false;
    super.liberar();
  }

  atualizar(tempoDecorrido, jogador) {
    if (this.status !== STATUS_TASK.EM_ANDAMENTO) {
      this.estaCarregando = false;
      return;
    }

    const temFerramenta =
      !this.nomeItemFerramenta ||
      jogador?.itemSegurado === this.nomeItemFerramenta;

    const perto = temFerramenta &&
      (!this.andar || jogador?.andar === this.andar) &&
      this.jogadorEstaNaArea(jogador);

    if (perto) {
      this.estaCarregando = true;
      this.progresso = Math.min(1, this.progresso + tempoDecorrido / this.tempoNecessario);

      if (this.progresso >= 1) {
        this.estaCarregando = false;
        this.concluir();
      }
    } else {
      this.estaCarregando = false;
    }
  }

  serializar() {
    return {
      ...super.serializar(),
      estaCarregando: this.estaCarregando
    };
  }
}
