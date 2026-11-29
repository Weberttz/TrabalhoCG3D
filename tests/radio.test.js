import assert from 'node:assert/strict';
import { setImmediate } from 'node:timers/promises';
import test from 'node:test';
import { criarRadio } from '../cliente/radio.js';

function parametroAudio() {
    return {
        value: 0,
        tempo: 0,
        setTargetAtTime(alvo, _agora, tempo) {
            this.value = alvo;
            this.tempo = tempo;
        }
    };
}

test('cada cliente ajusta o rádio ao se mover sem reiniciar a faixa', async (t) => {
    const contextos = [];

    class ContextoAudio {
        sampleRate = 48000;
        currentTime = 0;
        state = 'running';
        destination = {};
        reproducoes = 0;

        constructor() { contextos.push(this); }
        resume() { return Promise.resolve(); }
        decodeAudioData() { return Promise.resolve({ duration: 180 }); }

        createBiquadFilter() {
            this.frequencia = parametroAudio();
            return { frequency: this.frequencia, Q: { value: 0 }, connect() {} };
        }

        createGain() {
            this.volume = parametroAudio();
            return { gain: this.volume, connect() {} };
        }

        createBufferSource() {
            return { connect() {}, start: () => { this.reproducoes++; } };
        }
    }

    globalThis.window = { AudioContext: ContextoAudio };
    t.after(() => { delete globalThis.window; });
    t.mock.method(globalThis, 'fetch', async () => ({
        ok: true,
        arrayBuffer: async () => new ArrayBuffer(0)
    }));

    const origem = { x: 0, y: 1.25, z: 0 };
    const estado = { ligado: true, versao: 1, musica: '/audio.mp3', iniciadoEm: 0, servidorAgora: 1000 };
    const perto = { x: 1, y: 0, z: 0 };
    const longe = { x: 12, y: 0, z: 0 };
    const primeiro = criarRadio(origem);
    const segundo = criarRadio(origem);

    primeiro.sincronizar(estado, perto);
    segundo.sincronizar(estado, longe);
    primeiro.habilitarAudio();
    segundo.habilitarAudio();
    await setImmediate();

    const [a, b] = contextos;
    const volumePerto = a.volume.value;
    const volumeLonge = b.volume.value;
    const cortePerto = a.frequencia.value;
    const corteLonge = b.frequencia.value;
    assert.ok(volumeLonge > 0 && volumeLonge < volumePerto);
    assert.ok(corteLonge > 2000 && corteLonge < cortePerto && cortePerto > 10000);

    primeiro.sincronizar(estado, longe);
    segundo.sincronizar(estado, perto);
    assert.equal(a.volume.value, volumeLonge);
    assert.equal(a.frequencia.value, corteLonge);
    assert.equal(b.volume.value, volumePerto);
    assert.equal(b.frequencia.value, cortePerto);
    assert.ok(a.volume.tempo > 0 && a.frequencia.tempo > 0);

    primeiro.sincronizar(estado, { ...longe, x: 25 });
    assert.equal(a.volume.value, 0);
    assert.equal(b.volume.value, volumePerto);
    assert.deepEqual(contextos.map(contexto => contexto.reproducoes), [1, 1]);
});
