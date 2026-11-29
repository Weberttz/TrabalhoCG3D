import { ALTURA_JOGADOR } from './colisaoOBJ.js';

export const PISO_SUPERIOR = 4;
const PASSO_VERTICAL_MAXIMO = 0.31;
const MARGEM = 0.001;

// Abertura do piso superior no OBJ, entre os dois lances e o patamar.
const VAO = { minimoX: -9.902311, maximoX: -1.281022, minimoZ: 4.088912, maximoZ: 12.680963 };

function contem({ minimoX, maximoX, minimoZ, maximoZ }, x, z) {
    return x >= minimoX && x <= maximoX && z >= minimoZ && z <= maximoZ;
}

export function criarEscadaNC2A(superficies) {
    const degraus = superficies.filter(({ nome }) =>
        /^Andar00__Escada__Est__(Degrau|Patamar)SemCol/.test(nome));

    if (!degraus.length) throw new Error('Superfícies da escada do NC2A ausentes no OBJ.');

    return {
        alturaParaPasso(x, y, z) {
            let altura = null;
            if (y <= PASSO_VERTICAL_MAXIMO) {
                altura = 0;
            } else if (y >= PISO_SUPERIOR - PASSO_VERTICAL_MAXIMO && !contem(VAO, x, z)) {
                altura = Math.max(y, PISO_SUPERIOR);
            }

            // O lance superior e o patamar também têm espaço sob eles no térreo.
            // Só sobe para a superfície que o jogador consegue alcançar num passo.
            for (const degrau of degraus) {
                if (contem(degrau, x, z) &&
                    Math.abs(degrau.maximoY - y) <= PASSO_VERTICAL_MAXIMO &&
                    (altura === null || degrau.maximoY > altura)) {
                    altura = degrau.maximoY;
                }
            }

            return altura;
        },

        bloqueiaCorpo(x, y, z) {
            return degraus.some(degrau =>
                contem(degrau, x, z) &&
                y < degrau.maximoY - MARGEM &&
                y + ALTURA_JOGADOR > degrau.minimoY + MARGEM
            );
        },

        contemApoio(x, y, z) {
            return degraus.some(degrau => contem(degrau, x, z) && Math.abs(degrau.maximoY - y) < MARGEM);
        }
    };
}
