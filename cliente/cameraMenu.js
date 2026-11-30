export function obterCameraMenu(segundos, proporcao) {
    const angulo = 2.13 + segundos * 0.048;
    const olho = [
        70 * Math.cos(angulo),
        12.7 + 1.8 * Math.sin(angulo - 1),
        46 * Math.sin(angulo)
    ];

    // Deixa o cartão à esquerda e o prédio em destaque no restante da tela.
    const deslocamento = proporcao > 1.25 ? 10 : 0;
    const distancia = Math.hypot(olho[0], olho[2]);
    const alvo = [
        -olho[2] / distancia * deslocamento,
        proporcao < 1 ? -6.8 : 4.8,
        olho[0] / distancia * deslocamento
    ];
    return { olho, alvo, campoVisao: proporcao < 1 ? Math.PI / 3 : Math.PI / 4 };
}
