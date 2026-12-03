function classificarOsso(nome) {
    const id = nome?.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase() ?? '';
    if (/hand|wrist|palm|finger|thumb|index|pinky|little|mao|pulso|punho|dedo|polegar/.test(id)) {
        return [1, 0];
    }
    if (/fore.?arm|lower.?arm|antebraco|elbow|cotovelo/.test(id)) return [0, 1];
    if (/(left|right|upper|[._-])[ ._-]*(arm|braco)(?:[ ._-]|$)/.test(id)) return [0, 0.55];
    return [0, 0];
}

export function obterAmostrasPrimeiraPessoa(modelo) {
    const juntas = modelo?.esqueletos?.[0]?.joints ?? [];
    const regioes = juntas.map(indice => classificarOsso(modelo.nos?.[indice]?.name));
    if (!regioes.some(([mao, manga]) => mao || manga)) return {};

    const melhores = [null, null];
    for (const { primitivas } of modelo.malhas) {
        for (const { material, indices, uv, ossos, pesos } of primitivas) {
            const cor = modelo.json.materials?.[material]?.pbrMetallicRoughness;
            if (cor?.baseColorTexture?.index == null || !uv || !ossos || !pesos) continue;

            const quantidade = uv.length / 2;
            const pesosMao = new Float32Array(quantidade);
            const pesosManga = new Float32Array(quantidade);
            const pesosRegiao = [pesosMao, pesosManga];
            for (let vertice = 0; vertice < quantidade; vertice++) {
                for (let i = vertice * 4; i < vertice * 4 + 4; i++) {
                    const regiao = regioes[ossos[i]];
                    if (!regiao) continue;
                    pesosMao[vertice] += pesos[i] * regiao[0];
                    pesosManga[vertice] += pesos[i] * regiao[1];
                }
            }

            const total = indices?.length ?? quantidade;
            for (let i = 0; i + 2 < total; i += 3) {
                const a = indices ? indices[i] : i;
                const b = indices ? indices[i + 1] : i + 1;
                const c = indices ? indices[i + 2] : i + 2;
                for (let regiao = 0; regiao < pesosRegiao.length; regiao++) {
                    const pesosVertices = pesosRegiao[regiao];
                    const influencia = Math.min(pesosVertices[a], pesosVertices[b], pesosVertices[c]);
                    if (!(influencia >= 0.45)) continue;

                    const ax = uv[a * 2], ay = uv[a * 2 + 1];
                    const bx = uv[b * 2], by = uv[b * 2 + 1];
                    const cx = uv[c * 2], cy = uv[c * 2 + 1];
                    const aresta = Math.max(Math.hypot(bx - ax, by - ay),
                        Math.hypot(cx - ax, cy - ay), Math.hypot(cx - bx, cy - by));
                    const area = Math.abs((bx - ax) * (cy - ay) - (by - ay) * (cx - ax));
                    // Prefere uma região uniforme e evita saltos entre ilhas UV.
                    if (!(area > 0.00000001) || aresta > 0.35) continue;
                    const pontuacao = area * influencia ** 3;
                    if (pontuacao > (melhores[regiao]?.pontuacao ?? 0)) {
                        melhores[regiao] = {
                            pontuacao,
                            material,
                            triangulo: [[ax, ay], [bx, by], [cx, cy]]
                        };
                    }
                }
            }
        }
    }

    const [mao, manga] = melhores;
    return { mao, manga };
}

export function projetarTexturaPrimeiraPessoa(posicoes, triangulo) {
    const uvs = new Float32Array(posicoes.length / 3 * 2);
    let minX = Infinity, maxX = -Infinity;
    let minZ = Infinity, maxZ = -Infinity;
    for (let i = 0; i < posicoes.length; i += 3) {
        minX = Math.min(minX, posicoes[i]);
        maxX = Math.max(maxX, posicoes[i]);
        minZ = Math.min(minZ, posicoes[i + 2]);
        maxZ = Math.max(maxZ, posicoes[i + 2]);
    }

    const [a, b, c] = triangulo;
    const largura = Math.max(0.00001, maxX - minX);
    const profundidade = Math.max(0.00001, maxZ - minZ);
    for (let i = 0, uv = 0; i < posicoes.length; i += 3, uv += 2) {
        // Mantém a amostragem no interior do triângulo de origem.
        const u = 0.12 + 0.34 * (posicoes[i] - minX) / largura;
        const v = 0.12 + 0.34 * (posicoes[i + 2] - minZ) / profundidade;
        uvs[uv] = a[0] * (1 - u - v) + b[0] * u + c[0] * v;
        uvs[uv + 1] = a[1] * (1 - u - v) + b[1] * u + c[1] * v;
    }

    return uvs;
}
