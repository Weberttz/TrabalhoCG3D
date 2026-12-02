const QUARTO_DE_VOLTA = Math.PI / 2;
const ALTURA_INSTALACAO = 3.44;
const FOLGA_PAREDE = 0.008;
const SPLIT = 'ar-condicionado.obj';
const SPLIT_MURAL = 'ar-condicionado-mural.obj';

function sobreMural(x, z, altura, rotacaoY, escala = 1) {
    return { x, z, altura, rotacaoY, escala, modelo: SPLIT_MURAL };
}

const INSTALACOES_ESPECIFICAS = {
    // Posições e dimensões medidas pela projeção UV das fotografias na parede.
    Recepcao: [sobreMural(6.878, 5.95, 3.13, -QUARTO_DE_VOLTA, 1.79)],
    Google: [
        sobreMural(5.122, -7.351, 3.22, QUARTO_DE_VOLTA),
        sobreMural(19.878, -8.655, 3.278, -QUARTO_DE_VOLTA)
    ],
    // As janelas panorâmicas chegam até a faixa de instalação na parede de fundo.
    GesadPesquisa: [{ x: -13.95, z: -4.108, rotacaoY: Math.PI }],
    Larces: [{ x: -11.62, z: 4.108, rotacaoY: 0 }]
};

export function gerarClimatizacaoNC2A(andares) {
    return andares.flatMap(andar => andar.salas
        .filter(sala => sala.area && sala.categoria !== 'banheiro')
        .flatMap(sala => {
            const { minX, maxX, minZ, maxZ } = sala.area;
            const fachadaSul = minZ > 0;
            const pontos = INSTALACOES_ESPECIFICAS[sala.nome] ?? [{
                x: (minX + maxX) / 2,
                z: fachadaSul ? maxZ - FOLGA_PAREDE : minZ + FOLGA_PAREDE,
                rotacaoY: fachadaSul ? Math.PI : 0
            }];

            return pontos.map(({
                x, z, rotacaoY, altura = ALTURA_INSTALACAO, modelo = SPLIT, escala = 1
            }, indice) => ({
                nome: `${andar.nome}_${sala.nome}_ar_condicionado_${indice + 1}`,
                andar: andar.nome,
                sala: sala.nome,
                modelo,
                x,
                y: sala.ancora.y + altura,
                z,
                rotacaoY,
                escala,
                solido: false,
                interativo: false,
                item: false
            }));
        }));
}
