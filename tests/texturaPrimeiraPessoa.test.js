import assert from 'node:assert/strict';
import { test } from 'node:test';
import { obterAmostrasPrimeiraPessoa, projetarTexturaPrimeiraPessoa } from '../cliente/texturaPrimeiraPessoa.js';

function criarPrimitiva(material, coordenadas, junta, comIndices = true) {
    return {
        material,
        uv: Float32Array.from(coordenadas),
        ossos: [junta, 0, 0, 0, junta, 0, 0, 0, junta, 0, 0, 0],
        pesos: [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0],
        indices: comIndices ? [0, 1, 2] : null
    };
}

test('as mãos e mangas usam regiões da textura do próprio personagem', () => {
    const malhas = [
        criarPrimitiva(0, [0.2, 0.1, 0.28, 0.1, 0.2, 0.19], 1, false),
        criarPrimitiva(1, [0.3, 0.65, 0.33, 0.65, 0.3, 0.71], 2),
        criarPrimitiva(2, [0.6, 0.1, 0.8, 0.1, 0.6, 0.3], 0),
        criarPrimitiva(2, [0.99, 0.5, 0.01, 0.5, 0.04, 0.75], 1),
        criarPrimitiva(3, [0.1, 0.1, 0.25, 0.1, 0.1, 0.25], 1),
    ];
    const modelo = {
        nos: [
            { name: 'mixamorig:Head' },
            { name: 'mixamorig:RightHandIndex2' },
            { name: 'mixamorig:LeftForeArm' },
        ],
        esqueletos: [{ joints: [0, 1, 2] }],
        json: {
            materials: [0, 1, 2].map(index => ({
                pbrMetallicRoughness: { baseColorTexture: { index } }
            }))
        },
        malhas: [{ primitivas: malhas }]
    };
    const { mao, manga } = obterAmostrasPrimeiraPessoa(modelo);
    assert.equal(mao.material, 0);
    assert.equal(manga.material, 1);
    assert.deepEqual(mao.triangulo.flat(), Array.from(malhas[0].uv));
    assert.deepEqual(manga.triangulo.flat(), Array.from(malhas[1].uv));
    assert.deepEqual(obterAmostrasPrimeiraPessoa(null), {});
});

test('as UVs das mãos ficam dentro da região escolhida da textura', () => {
    const uvs = projetarTexturaPrimeiraPessoa(
        [-1, 0, -1, 1, 0, 1, 1, 0, -1],
        [[0, 0], [1, 0], [0, 1]]
    );
    assert.equal(uvs.length, 6);
    for (let i = 0; i < uvs.length; i += 2) {
        assert.ok(uvs[i] > 0 && uvs[i + 1] > 0 && uvs[i] + uvs[i + 1] < 1);
    }
    assert.ok(uvs[0] < uvs[2]);
    assert.ok(uvs[1] < uvs[3]);
});
