import { ILUMINACAO_NC2A, obterObjetosMapa } from "./mapa.js";
import { SALA_EXTERIOR_NC2A } from "./areaExternaNC2A.js";
import { criarIluminacao, GLSL_ILUMINACAO } from "./iluminacao.js";
import { criarDesenhadorGLB } from "./renderizadorGLB.js";
import { Mesh } from "./mesh.js";
import {
  criarAnimacaoAberturaPorta,
  criarBalancoPrimeiraPessoa,
  criarMalhasPrimeiraPessoa,
  obterMaosPrimeiraPessoa,
} from "./primeiraPessoa.js";
import { criarPlacasNC2A } from "./placasNC2A.js";
import { criarNomesJogadores } from "./nomesJogadores.js";

const caminhosTexturas = {
  "office-desk.obj": "/texturas/office-desk_body_basecolor.jpg",
  "office-chair.obj": "/texturas/office-chair_body_basecolor.jpg",
  "radio.obj": "/texturas/radio_textura.jpg",
  "lousa.obj": "/texturas/lousa_textura.jpg",
};

const ESCALA_V_RADIO = 15.9874773;
const COR_CEU = [0.35, 0.5, 0.65];
const MATERIAIS_EXTERIORES_NC2A = new Set([
  "CorBege",
  "AzulejoBege",
  "cinzaColuna",
]);

const UV_RADIO = {
  escala: [15.4639206, ESCALA_V_RADIO],
  deslocamento: [0.000523090363, 1 - ESCALA_V_RADIO - 0.000523090363],
};

const DIRECAO_SOL = [0.758, 0.65, 0.487];

const SHADER_VERTICE = `#version 300 es
precision highp float;

uniform vec2 uEscalaUV;
uniform vec2 uDeslocamentoUV;

in vec3 aPosicao;
in vec2 aTextura;
in vec3 aNormal;

uniform mat4 uMatrizMVP;
uniform mat4 uModelo;

out vec2 vTextura;
out vec3 vNormal;
out vec3 vPosicaoMundo;

void main() {
  vec4 posicaoMundo = uModelo * vec4(aPosicao, 1.0);

  vNormal = mat3(uModelo) * aNormal;
  vTextura = aTextura * uEscalaUV + uDeslocamentoUV;

  vPosicaoMundo = posicaoMundo.xyz;

  gl_Position = uMatrizMVP * vec4(aPosicao, 1.0);
}
`;

const SHADER_FRAGMENTO = `#version 300 es
precision highp float;

in vec2 vTextura;
in vec3 vNormal;
in vec3 vPosicaoMundo;

uniform sampler2D uTextura;
uniform sampler2D uMapaEspecular;
uniform sampler2D uMapaEmissivo;
uniform bool uUsarMapaEmissivo;

uniform bool uUsarTextura;
uniform bool uUsarMapaEspecular;
uniform bool uExterior;
uniform bool uPrimeiraPessoa;

uniform vec3 uCor;
uniform vec3 uCorAmbiente;
uniform vec3 uCorEspecular;
uniform vec3 uCorEmissiva;

uniform float uBrilho;
uniform float uOpacidade;

uniform vec3 uPosicaoCamera;
uniform vec3 uDirecaoSol;

uniform bool uPiscaPisca;
uniform float uTempo;

out vec4 corFinal;

${GLSL_ILUMINACAO}

void main() {
    vec3 corTextura = vec3(1.0);

    if (uUsarTextura) {
      corTextura = texture(uTextura, vTextura).rgb;
    }

    vec3 corDifusa = uCor * corTextura;
    vec3 corAmbiente = uCorAmbiente * corTextura;
    vec3 corEspecular = uCorEspecular;

    if (uUsarMapaEspecular) {
      corEspecular *= texture(uMapaEspecular, vTextura).rgb;
    }

    vec3 normal = normalizarDirecao(vNormal);
    vec3 origemOlhar = uPrimeiraPessoa ? vec3(0.0) : uPosicaoCamera;
    vec3 paraCamera = normalizarDirecao(origemOlhar - vPosicaoMundo);
    if (uOpacidade < 1.0 && !gl_FrontFacing) normal = -normal;
    vec3 resultado;
    if (uPrimeiraPessoa) {
        // Luz suave no espaço da câmera, inclusive durante o apagão.
        vec3 direcao = normalize(vec3(-0.40, 0.70, 0.55));
        float incidencia = max(dot(normal, direcao), 0.0);
        vec3 meio = normalizarDirecao(direcao + paraCamera);
        float reflexo = pow(max(dot(normal, meio), 0.0), clamp(uBrilho, 8.0, 96.0));
        float ambiente = uEnergiaLigada ? 0.51 : 0.35;
        resultado = corDifusa * (ambiente + 0.43 * incidencia)
            + corEspecular * (0.12 * reflexo * incidencia);
    } else if (uExterior) {
        vec3 luzExterna = normalize(uDirecaoSol);
        float incidencia = max(dot(normal, luzExterna), 0.0);
        resultado = corDifusa * (0.25 + 0.75 * incidencia);
    } else {
        resultado = aplicarLuzes(vPosicaoMundo, normal, corDifusa,
            corAmbiente, corEspecular, uBrilho, paraCamera);
    }

    // Cor emissiva
    vec3 emissao = uCorEmissiva;

    if (uUsarMapaEmissivo) {
        emissao += texture(uMapaEmissivo, vTextura).rgb;
    }

    resultado += emissao;

    if (uPiscaPisca) {
      float pulsacao = 0.5 + 0.5 * sin(
        uTempo * 6.0 +
        vPosicaoMundo.x * 0.7 +
        vPosicaoMundo.z * 0.7
      );

      resultado += corDifusa * (0.8 + pulsacao * 1.2);
    }

    vec3 cor = limitarAltasLuzes(resultado);
    if (uExterior) {
        float neblina = smoothstep(100.0, 220.0, distance(vPosicaoMundo, uPosicaoCamera)) * 0.5;
        cor = mix(cor, vec3(${COR_CEU.join(", ")}), neblina);
    }
    float opacidade = uOpacidade;
    if (opacidade < 1.0) {
        float reflexoRasante = pow(1.0 - clamp(dot(normal, paraCamera), 0.0, 1.0), 4.0);
        cor = mix(cor, uCor, 0.34 + 0.35 * reflexoRasante);
        opacidade = mix(opacidade, 1.0, 0.40 * reflexoRasante);
    }
    corFinal = vec4(cor, opacidade);
}
`;

const ALTURA_CAMERA = 1.55;
const ESCALA_PERSONAGEM = 0.85;

function compilarShader(gl, tipo, codigoFonte) {
  const shader = gl.createShader(tipo);
  gl.shaderSource(shader, codigoFonte);
  gl.compileShader(shader);

  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    const erro = gl.getShaderInfoLog(shader);
    gl.deleteShader(shader);
    throw new Error(erro);
  }

  return shader;
}

function criarPrograma(gl) {
  const programa = gl.createProgram();

  const shaderVertice = compilarShader(gl, gl.VERTEX_SHADER, SHADER_VERTICE);

  const shaderFragmento = compilarShader(
    gl,
    gl.FRAGMENT_SHADER,
    SHADER_FRAGMENTO,
  );

  gl.attachShader(programa, shaderVertice);
  gl.attachShader(programa, shaderFragmento);
  gl.linkProgram(programa);

  gl.deleteShader(shaderVertice);
  gl.deleteShader(shaderFragmento);

  if (!gl.getProgramParameter(programa, gl.LINK_STATUS)) {
    const erro = gl.getProgramInfoLog(programa);
    gl.deleteProgram(programa);
    throw new Error(erro);
  }

  return programa;
}

// Matrizes 4 × 4, com elementos armazenados por coluna (padrão WebGL).
function multiplicar(matrizA, matrizB) {
  const resultado = new Float32Array(16);

  for (let coluna = 0; coluna < 4; coluna++) {
    for (let linha = 0; linha < 4; linha++) {
      for (let indice = 0; indice < 4; indice++) {
        resultado[coluna * 4 + linha] +=
          matrizA[indice * 4 + linha] * matrizB[coluna * 4 + indice];
      }
    }
  }

  return resultado;
}

function perspectiva(campoVisao, proporcao, perto, longe) {
  const fator = 1 / Math.tan(campoVisao / 2);
  const matriz = new Float32Array(16);
  matriz[0] = fator / proporcao;
  matriz[5] = fator;
  matriz[10] = (longe + perto) / (perto - longe);
  matriz[11] = -1;
  matriz[14] = (2 * longe * perto) / (perto - longe);
  return matriz;
}

function olharPara(olho, alvo) {
  const normalizar = (vetor) => {
    const comprimento = Math.hypot(...vetor);
    return vetor.map((valor) => valor / comprimento);
  };

  const produtoVetorial = (a, b) => [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ];

  const produtoEscalar = (a, b) =>
    a.reduce((soma, valor, indice) => soma + valor * b[indice], 0);

  const eixoZ = normalizar(olho.map((valor, indice) => valor - alvo[indice]));
  const eixoX = normalizar(produtoVetorial([0, 1, 0], eixoZ));
  const eixoY = produtoVetorial(eixoZ, eixoX);

  return new Float32Array([
    eixoX[0],
    eixoY[0],
    eixoZ[0],
    0,
    eixoX[1],
    eixoY[1],
    eixoZ[1],
    0,
    eixoX[2],
    eixoY[2],
    eixoZ[2],
    0,
    -produtoEscalar(eixoX, olho),
    -produtoEscalar(eixoY, olho),
    -produtoEscalar(eixoZ, olho),
    1,
  ]);
}

function translacao(x, y, z) {
  return new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, z, 1]);
}

function rotacaoY(angulo, escala = 1) {
  const c = Math.cos(angulo) * escala;
  const s = Math.sin(angulo) * escala;

  return new Float32Array([
    c,
    0,
    -s,
    0,
    0,
    escala,
    0,
    0,
    s,
    0,
    c,
    0,
    0,
    0,
    0,
    1,
  ]);
}

function matrizEncaixe(encaixe, centroModelo, escalaModelo) {
  const { apoio, inclinacao, giro } = encaixe;
  const pega = encaixe.pega ?? centroModelo;
  const cx = Math.cos(inclinacao);
  const sx = Math.sin(inclinacao);
  const cz = Math.cos(giro);
  const sz = Math.sin(giro);
  const rotacao = new Float32Array([
    cz, sz, 0, 0,
    -sz * cx, cz * cx, sx, 0,
    sz * sx, -cz * sx, cx, 0,
    0, 0, 0, 1,
  ]);

  return multiplicar(
    translacao(...apoio),
    multiplicar(
      rotacao,
      multiplicar(escalaUniforme(escalaModelo), translacao(...pega.map(valor => -valor))),
    ),
  );
}

function alvoDaMacaneta(porta, angulo, vista) {
  const dx = 1.75 * (porta.x - porta.pivoX);
  const dz = 1.75 * (porta.z - porta.pivoZ);
  const c = Math.cos(angulo);
  const s = Math.sin(angulo);
  const x = porta.pivoX + c * dx + s * dz;
  const y = porta.y - 0.17;
  const z = porta.pivoZ - s * dx + c * dz;
  const xCamera = vista[0] * x + vista[4] * y + vista[8] * z + vista[12];
  const yCamera = vista[1] * x + vista[5] * y + vista[9] * z + vista[13];
  const profundidade = -(vista[2] * x + vista[6] * y + vista[10] * z + vista[14]);
  if (profundidade < 0.25) return [0, -0.17];
  return [
    xCamera * 0.87 / profundidade,
    Math.max(-0.30, Math.min(-0.09, yCamera * 0.87 / profundidade)),
  ];
}

function esferaModelo(posicoes) {
  const minimo = [Infinity, Infinity, Infinity];
  const maximo = [-Infinity, -Infinity, -Infinity];

  for (let i = 0; i < posicoes.length; i += 3) {
    for (let eixo = 0; eixo < 3; eixo++) {
      const coordenada = posicoes[i + eixo];
      minimo[eixo] = Math.min(minimo[eixo], coordenada);
      maximo[eixo] = Math.max(maximo[eixo], coordenada);
    }
  }

  return {
    centro: minimo.map((valor, eixo) => (valor + maximo[eixo]) / 2),
    raio: Math.hypot(...maximo.map((valor, eixo) => valor - minimo[eixo])) / 2,
  };
}

function planosCamera(matriz) {
  return [0, 1, 2].flatMap((eixo) =>
    [-1, 1].map((sinal) => {
      const x = matriz[3] + sinal * matriz[eixo];
      const y = matriz[7] + sinal * matriz[4 + eixo];
      const z = matriz[11] + sinal * matriz[8 + eixo];
      const d = matriz[15] + sinal * matriz[12 + eixo];
      const comprimento = Math.hypot(x, y, z);
      return [
        x / comprimento,
        y / comprimento,
        z / comprimento,
        d / comprimento,
      ];
    }),
  );
}

function verticesCubo() {
  const pontos = [
    [-0.4, -0.4, -0.4],
    [0.4, -0.4, -0.4],
    [0.4, 0.4, -0.4],
    [-0.4, 0.4, -0.4],
    [-0.4, -0.4, 0.4],
    [0.4, -0.4, 0.4],
    [0.4, 0.4, 0.4],
    [-0.4, 0.4, 0.4],
  ];

  const faces = [
    [0, 1, 2, 3],
    [5, 4, 7, 6],
    [4, 0, 3, 7],
    [1, 5, 6, 2],
    [3, 2, 6, 7],
    [4, 5, 1, 0],
  ];

  return new Float32Array(
    faces.flatMap(([a, b, c, d]) => [
      ...pontos[a],
      ...pontos[b],
      ...pontos[c],
      ...pontos[a],
      ...pontos[c],
      ...pontos[d],
    ]),
  );
}

// Mantemos uma única malha-base, reutilizada por todos os móveis.
function modeloCaixa(x, y, z, largura, altura, profundidade) {
  return new Float32Array([
    largura / 0.8,
    0,
    0,
    0,
    0,
    altura / 0.8,
    0,
    0,
    0,
    0,
    profundidade / 0.8,
    0,
    x,
    y,
    z,
    1,
  ]);
}

function escalaUniforme(s) {
  return new Float32Array([s, 0, 0, 0, 0, s, 0, 0, 0, 0, s, 0, 0, 0, 0, 1]);
}

export function criarRenderizador(canvas, modelos, personagensGLB = []) {
  const gl = canvas.getContext("webgl2", { antialias: true });

  if (!gl) {
    throw new Error("WebGL2 não disponível neste navegador");
  }

  const programa = criarPrograma(gl);

  const uniformeLanternaLigada = gl.getUniformLocation(
    programa,
    "uLanternaLigada[0]",
  );
  const uniformePosicaoLanterna = gl.getUniformLocation(
    programa,
    "uPosicaoLanterna[0]",
  );
  const uniformeDirecaoLanterna = gl.getUniformLocation(
    programa,
    "uDirecaoLanterna[0]",
  );

  // pega a localização dos atributos que serão usados pela Mesh p/ conectar os buffers de posição, uv e normais
  const localAtributos = {
    attribLocations: {
      vertexPosition: gl.getAttribLocation(programa, "aPosicao"),
      textureCoord: gl.getAttribLocation(programa, "aTextura"),
      vertexNormal: gl.getAttribLocation(programa, "aNormal"),
    },
  };

  const uniformeMatriz = gl.getUniformLocation(programa, "uMatrizMVP");
  const uniformeCor = gl.getUniformLocation(programa, "uCor");
  const uniformeModelo = gl.getUniformLocation(programa, "uModelo");
  const uniformeTextura = gl.getUniformLocation(programa, "uTextura");
  const uniformeUsarTextura = gl.getUniformLocation(programa, "uUsarTextura");
  const uniformePosicaoCamera = gl.getUniformLocation(
    programa,
    "uPosicaoCamera",
  );
  const uniformeCorAmbiente = gl.getUniformLocation(programa, "uCorAmbiente");
  const uniformeCorEspecular = gl.getUniformLocation(programa, "uCorEspecular");
  const uniformeCorEmissiva = gl.getUniformLocation(programa, "uCorEmissiva");
  const uniformeBrilho = gl.getUniformLocation(programa, "uBrilho");
  const uniformeOpacidade = gl.getUniformLocation(programa, "uOpacidade");
  const uniformeMapaEspecular = gl.getUniformLocation(
    programa,
    "uMapaEspecular",
  );
  const uniformeUsarMapaEspecular = gl.getUniformLocation(
    programa,
    "uUsarMapaEspecular",
  );
  const uniformeEscalaUV = gl.getUniformLocation(programa, "uEscalaUV");
  const uniformeDeslocamentoUV = gl.getUniformLocation(
    programa,
    "uDeslocamentoUV",
  );
  const uniformeMapaEmissivo = gl.getUniformLocation(programa, "uMapaEmissivo");
  const uniformeUsarMapaEmissivo = gl.getUniformLocation(
    programa,
    "uUsarMapaEmissivo",
  );
  const uniformeExterior = gl.getUniformLocation(programa, "uExterior");
  const uniformePrimeiraPessoa = gl.getUniformLocation(programa, "uPrimeiraPessoa");
  const uniformeEnergiaLigada = gl.getUniformLocation(
    programa,
    "uEnergiaLigada",
  );
  const uniformeDirecaoSol = gl.getUniformLocation(programa, "uDirecaoSol");
  const uniformePiscaPisca = gl.getUniformLocation(programa, "uPiscaPisca");

  const uniformeTempo = gl.getUniformLocation(programa, "uTempo");

  const cubo = new Mesh(gl, verticesCubo(), null, null);
  const atualizarBalanco = criarBalancoPrimeiraPessoa();
  const atualizarAberturaPorta = criarAnimacaoAberturaPorta();
  const reduzirMovimento = window.matchMedia("(prefers-reduced-motion: reduce)");
  const placas = criarPlacasNC2A(gl, modelos["nc2a.obj"]);
  const nomesJogadores = criarNomesJogadores(gl);
  const matrizPlacas = translacao(0, 0, 0);
  const materialPlacas = { ambient: [1.8, 1.8, 1.8], specular: [0, 0, 0] };

  const malhasOBJ = {};

  for (const [nome, modelo] of Object.entries(modelos)) {
    malhasOBJ[nome] = modelo.malhas.map((malha) => {
      const material = modelo.materiais?.[malha.material] ?? null;

      return {
        nomeObjeto: malha.nomeObjeto,
        malha: new Mesh(gl, malha.posicoes, malha.texturas, malha.normais),
        material,
        exterior:
          nome === "nc2a.obj" && MATERIAIS_EXTERIORES_NC2A.has(malha.material),
        centroTransparente:
          material?.opacity < 1 ? esferaModelo(malha.posicoes).centro : null,
      };
    });
  }
  // carrega as texturas associadas manualmente aos .objs
  const texturasOBJ = {};

  for (const [modelo, caminho] of Object.entries(caminhosTexturas)) {
    if (malhasOBJ[modelo]) texturasOBJ[modelo] = carregarTextura(gl, caminho);
  }

  const esferas = new Map(
    Object.entries(modelos)
      .filter(([nome]) => nome !== "nc2a.obj")
      .map(([nome, modelo]) => [nome, esferaModelo(modelo.posicoes)]),
  );

  const objetos = obterObjetosMapa()
    .filter(
      (objeto) => !objeto.item && !objeto.coletavel && malhasOBJ[objeto.modelo],
    )
    .map((objeto) => {
      const matrizModelo = multiplicar(
        translacao(objeto.x, objeto.y, objeto.z),
        rotacaoY(objeto.rotacaoY ?? 0, objeto.escala ?? 1),
      );

      const esfera = esferas.get(objeto.modelo);
      if (!esfera) return { ...objeto, matrizModelo };

      const [x, y, z] = esfera.centro;
      return {
        ...objeto,
        matrizModelo,
        centro: [
          matrizModelo[0] * x + matrizModelo[8] * z + objeto.x,
          matrizModelo[5] * y + objeto.y,
          matrizModelo[2] * x + matrizModelo[10] * z + objeto.z,
        ],
        raio: esfera.raio * (objeto.escala ?? 1),
      };
    });
  const objetosDoMenu = objetos.filter(
    (objeto) =>
      objeto.modelo === "nc2a.obj" ||
      objeto.sala === SALA_EXTERIOR_NC2A ||
      objeto.luz,
  );

  gl.useProgram(programa);
  gl.enable(gl.DEPTH_TEST);

  const iluminacao = criarIluminacao(gl, ILUMINACAO_NC2A);
  iluminacao.configurarPrograma(programa);
  gl.uniform3fv(uniformeDirecaoSol, DIRECAO_SOL);

  function desenharMalha(
    malha,
    matrizFinal,
    matrizModelo,
    cor,
    textura,
    material = null,
    transformacaoUV = null,
    corAmbiente = material?.ambient ?? cor,
    exterior = false,
    piscaPisca = false,
  ) {
    gl.uniform2fv(uniformeEscalaUV, transformacaoUV?.escala ?? [1, 1]);

    gl.uniform2fv(
      uniformeDeslocamentoUV,
      transformacaoUV?.deslocamento ?? [0, 0],
    );

    gl.uniformMatrix4fv(uniformeMatriz, false, matrizFinal);
    gl.uniformMatrix4fv(uniformeModelo, false, matrizModelo);
    gl.uniform3fv(uniformeCor, cor);

    gl.uniform3fv(uniformeCorAmbiente, corAmbiente);
    gl.uniform3fv(uniformeCorEspecular, material?.specular ?? [1, 1, 1]);
    gl.uniform3fv(uniformeCorEmissiva, material?.emissive ?? [0, 0, 0]);
    gl.uniform1f(uniformeBrilho, material?.shininess ?? 400);
    gl.uniform1f(uniformeOpacidade, material?.opacity ?? 1);
    gl.uniform1i(uniformeExterior, exterior);

    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, textura ?? null);
    gl.uniform1i(uniformeTextura, 0);

    const usarTextura = textura != null && malha.texCoordBuffer != null;
    gl.uniform1i(uniformeUsarTextura, usarTextura);

    const mapaEspecular = material?.specularMap ?? null;

    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, mapaEspecular);
    gl.uniform1i(uniformeMapaEspecular, 1);

    gl.uniform1i(
      uniformeUsarMapaEspecular,
      mapaEspecular != null && malha.texCoordBuffer != null,
    );

    const mapaEmissivo = material?.emissiveMap ?? null;

    gl.activeTexture(gl.TEXTURE2);

    gl.bindTexture(gl.TEXTURE_2D, mapaEmissivo);

    gl.uniform1i(uniformeMapaEmissivo, 2);

    gl.uniform1i(
      uniformeUsarMapaEmissivo,
      mapaEmissivo != null && malha.texCoordBuffer != null,
    );
    gl.uniform1i(uniformePiscaPisca, piscaPisca);
    gl.uniform1f(uniformeTempo, performance.now() / 1000);
    malha.desenhar(localAtributos);
  }

  function carregarTextura(gl, caminhoTextura, repetir = false) {
    const textura = gl.createTexture();

    gl.bindTexture(gl.TEXTURE_2D, textura);

    const usarRepeticao =
      repetir || String(caminhoTextura).includes("radio_textura.jpg");

    gl.texParameteri(
      gl.TEXTURE_2D,
      gl.TEXTURE_WRAP_S,
      usarRepeticao ? gl.REPEAT : gl.CLAMP_TO_EDGE,
    );

    gl.texParameteri(
      gl.TEXTURE_2D,
      gl.TEXTURE_WRAP_T,
      usarRepeticao ? gl.REPEAT : gl.CLAMP_TO_EDGE,
    );

    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);

    const imagem = new Image();

    imagem.onload = () => {
      gl.bindTexture(gl.TEXTURE_2D, textura);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);

      gl.texImage2D(
        gl.TEXTURE_2D,
        0,
        gl.RGBA,
        gl.RGBA,
        gl.UNSIGNED_BYTE,
        imagem,
      );
      if (usarRepeticao) {
        gl.generateMipmap(gl.TEXTURE_2D);
        gl.texParameteri(
          gl.TEXTURE_2D,
          gl.TEXTURE_MIN_FILTER,
          gl.LINEAR_MIPMAP_LINEAR,
        );
      }
    };

    imagem.src = caminhoTextura;

    return textura;
  }

  function carregarTexturasMateriais(gl, modelo) {
    const caminhoMTL = modelo.caminhosMTL?.[0];

    if (!caminhoMTL) return;

    const cacheTexturas = new Map();

    const propriedades = [
      ["diffuseMap", "uvTransform"],
      ["specularMap", "specularUVTransform"],
      ["emissiveMap", "emissiveUVTransform"],
      ["normalMap", "normalUVTransform"],
    ];

    for (const material of Object.values(modelo.materiais ?? {})) {
      for (const [propriedade, campoUV] of propriedades) {
        const arquivo = material[propriedade];

        if (!arquivo) continue;

        const repetir = material[campoUV] != null;

        const caminhoTextura = new URL(`../texturas/${arquivo}`, caminhoMTL);

        const chave = `${caminhoTextura.href}:${repetir}`;

        if (!cacheTexturas.has(chave)) {
          const textura = carregarTextura(gl, caminhoTextura.href, repetir);

          cacheTexturas.set(chave, textura);
        }

        material[propriedade] = cacheTexturas.get(chave);
      }
    }
  }

  for (const modelo of Object.values(modelos)) {
    carregarTexturasMateriais(gl, modelo);
  }

  const desenhadoresPersonagens = personagensGLB.map((personagemGLB) =>
    criarDesenhadorGLB(gl, personagemGLB, iluminacao),
  );

  const primeiraPessoa = criarMalhasPrimeiraPessoa(gl, personagensGLB, desenhadoresPersonagens);

  function desenharBraco(partes, projecao, modelo) {
    const mvp = multiplicar(projecao, modelo);
    for (const { malha, material, origem } of partes) {
      const recurso = origem?.texturaCor;
      const textura = recurso?.pronta ? recurso.textura : null;
      const cor = textura ? origem.cor : material.diffuse;
      desenharMalha(malha, mvp, modelo, cor, textura, material);
    }
  }

  function desenharMaos(jogador, itens, proporcao, deltaQuadro, portasPorNome, vista) {
    const balanco = atualizarBalanco(jogador, deltaQuadro);
    const temItem = jogador && itens.some(item => item.seguradoPor === jogador.id);
    const reduzir = reduzirMovimento.matches;
    const gesto = atualizarAberturaPorta(jogador, temItem, deltaQuadro, reduzir);
    const porta = gesto && portasPorNome.get(gesto.porta);
    const abertura = porta
      ? { ...gesto, alvo: alvoDaMacaneta(porta, angulosPortas.get(porta.nome) ?? 0, vista) }
      : null;
    const poses = obterMaosPrimeiraPessoa(jogador, itens, proporcao, balanco, reduzir, abertura);
    if (poses.length === 0) return;

    // Mantém a cor da cena, com profundidade própria para braços e itens.
    gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.uniform1i(uniformePrimeiraPessoa, true);
    const projecao = perspectiva(Math.PI / 4, proporcao, 0.025, 3);

    const maos = primeiraPessoa.maos[jogador.cubo] ?? primeiraPessoa.maosPadrao;
    for (const { lado, lanterna, item, encaixe, escala, posicao, gesto } of poses) {
      const modeloBraco = multiplicar(translacao(...posicao), escalaUniforme(escala));
      const mao = lado < 0 ? maos.esquerda : maos.direita;
      desenharBraco(mao.antebraco, projecao, modeloBraco);

      if (gesto) {
        const punho = [lado * 0.024, -0.031, 0.046];
        const encaixePunho = { ...gesto, apoio: punho, pega: punho };
        const modeloMao = multiplicar(modeloBraco, matrizEncaixe(encaixePunho, punho, 1));
        desenharBraco(gesto.fechada ? mao.pega : mao.livre, projecao, modeloMao);
        continue;
      }

      desenharBraco(mao.pega, projecao, modeloBraco);
      if (lanterna) {
        desenharBraco(primeiraPessoa.lanterna, projecao, modeloBraco);
        continue;
      }

      const partes = malhasOBJ[item.modelo];
      if (!partes && !item.ehBloco) continue;
      const esfera = esferas.get(item.modelo) ?? { centro: [0, 0, 0], raio: 0.693 };
      const escalaItem = encaixe.pega
        ? encaixe.escala
        : Math.min(item.escala ?? 1, 0.12 / Math.max(0.001, esfera.raio));
      const modeloItem = multiplicar(
        modeloBraco, matrizEncaixe(encaixe, esfera.centro, escalaItem),
      );
      const mvpItem = multiplicar(projecao, modeloItem);
      const cor = item.cor ?? [0.7, 0.7, 0.7];

      if (!partes) {
        desenharMalha(cubo, mvpItem, modeloItem, cor, null);
        continue;
      }

      for (const { malha, material } of partes) {
        const textura = material?.diffuseMap ?? texturasOBJ[item.modelo] ?? null;
        desenharMalha(
          malha, mvpItem, modeloItem,
          material?.diffuse ?? (textura ? [1, 1, 1] : cor),
          textura, material, material?.uvTransform,
        );
      }
    }

    gl.uniform1i(uniformePrimeiraPessoa, false);
  }

  const matrizesOssosPorJogador = new Map();
  const angulosPortas = new Map();
  let alturasVisuais = new Map();
  let ultimoQuadro = performance.now();

  return {
    definirMatrizesOssos(id, matrizes) {
      matrizesOssosPorJogador.set(String(id), matrizes);
    },

    removerMatrizesOssos(id) {
      matrizesOssosPorJogador.delete(String(id));
    },

    desenhar(
      jogadores,
      meuId,
      orientacao,
      itens = [],
      portas = [],
      estadoEnergia = {},
      cameraExterna = null,
    ) {
      const energiaLigada = estadoEnergia.energiaLigada ?? true;
      gl.useProgram(programa);
      gl.uniform1i(uniformeEnergiaLigada, energiaLigada ? 1 : 0);
      gl.uniform1i(uniformePrimeiraPessoa, false);

      const escalaTela = Math.min(
        window.devicePixelRatio || 1,
        cameraExterna ? 1 : 2,
      );
      const largura = Math.floor(canvas.clientWidth * escalaTela);
      const altura = Math.floor(canvas.clientHeight * escalaTela);

      const agora = performance.now();

      const deltaQuadro = Math.min((agora - ultimoQuadro) / 1000, 0.05);

      ultimoQuadro = agora;

      // Suaviza os degraus na câmera, nos personagens remotos e nas lanternas.
      const alturasDoQuadro = new Map();
      const interpolacao = 1 - Math.exp(-20 * deltaQuadro);
      jogadores = jogadores.map((jogador) => {
        const alvo = jogador.y ?? 0;
        const anterior = alturasVisuais.get(jogador.id) ?? alvo;
        const diferenca = alvo - anterior;
        const y =
          Math.abs(diferenca) > 0.5
            ? alvo
            : anterior + diferenca * interpolacao;
        alturasDoQuadro.set(jogador.id, y);
        return { ...jogador, y };
      });
      alturasVisuais = alturasDoQuadro;
      nomesJogadores.manter(jogadores);

      const portasPorNome = new Map(portas.map((porta) => [porta.nome, porta]));
      const matrizesPortas = new Map();
      const guirlandasDesenhadas = new Set();

      if (canvas.width !== largura || canvas.height !== altura) {
        canvas.width = Math.max(1, largura);
        canvas.height = Math.max(1, altura);
      }

      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.clearColor(...COR_CEU, 1);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

      const projecao = perspectiva(
        cameraExterna?.campoVisao ?? Math.PI / 4,
        canvas.width / canvas.height,
        0.1,
        150,
      );

      const meuJogador = jogadores.find(
        (jogador) => String(jogador.id) === String(meuId),
      );

      const olho =
        cameraExterna?.olho ??
        (meuJogador
          ? [meuJogador.x, (meuJogador.y ?? 0) + ALTURA_CAMERA, meuJogador.z]
          : [0, 2, 3]);

      const { anguloHorizontal, anguloVertical } = orientacao;
      // limitar o yaw e o pitch
      const cosVertical = Math.cos(anguloVertical);

      gl.uniform3fv(uniformePosicaoCamera, olho);

      // olha + direção produz um alvo da câmera em primeira pessoa
      const alvo = cameraExterna?.alvo ?? [
        olho[0] + Math.sin(anguloHorizontal) * cosVertical,
        olho[1] + Math.sin(anguloVertical),
        olho[2] - Math.cos(anguloHorizontal) * cosVertical,
      ];

      const lanternasLigadas = new Int32Array(2);
      const posicoesLanterna = new Float32Array(6);
      const direcoesLanterna = new Float32Array(6);

      jogadores.slice(0, 2).forEach((jogador, i) => {
        if (!jogador.possuiLanterna) return;
        lanternasLigadas[i] = 1;

        const ehLocal = String(jogador.id) === String(meuId);
        const yaw = ehLocal
          ? anguloHorizontal
          : (jogador.anguloHorizontal ?? 0);
        const pitch = ehLocal ? anguloVertical : 0;
        const cosV = Math.cos(pitch);

        posicoesLanterna.set(
          [jogador.x, (jogador.y ?? 0) + ALTURA_CAMERA, jogador.z],
          i * 3,
        );
        direcoesLanterna.set(
          [Math.sin(yaw) * cosV, Math.sin(pitch), -Math.cos(yaw) * cosV],
          i * 3,
        );
      });

      gl.uniform1iv(uniformeLanternaLigada, lanternasLigadas);
      gl.uniform3fv(uniformePosicaoLanterna, posicoesLanterna);
      gl.uniform3fv(uniformeDirecaoLanterna, direcoesLanterna);

      const vista = olharPara(olho, alvo);
      const camera = multiplicar(projecao, vista);

      const planos = planosCamera(camera);
      const transparentes = [];

      function desenharParte(
        parte,
        mvp,
        modelo,
        cor,
        textura,
        uv,
        ambiente,
        exterior = parte.exterior,
        piscaPisca = false,
      ) {
        if (!parte.centroTransparente) {
          desenharMalha(
            parte.malha,
            mvp,
            modelo,
            cor,
            textura,
            parte.material,
            uv,
            ambiente,
            exterior,
            piscaPisca,
          );
          return;
        }

        const [x, y, z] = parte.centroTransparente;
        // Na projeção em perspectiva, W corresponde à profundidade da câmera.
        const profundidade = mvp[3] * x + mvp[7] * y + mvp[11] * z + mvp[15];
        transparentes.push({
          profundidade,
          parametros: [
            parte.malha,
            mvp,
            modelo,
            cor,
            textura,
            parte.material,
            uv,
            ambiente,
            exterior,
            piscaPisca,
          ],
        });
      }

      for (const objeto of cameraExterna ? objetosDoMenu : objetos) {
        // Evita enviar malhas de mobília fora do campo de visão à GPU.
        if (objeto.centro) {
          const [x, y, z] = objeto.centro;
          if (
            planos.some(
              ([a, b, c, d]) => a * x + b * y + c * z + d < -objeto.raio,
            )
          ) {
            continue;
          }
        }

        const partes = malhasOBJ[objeto.modelo];
        const matrizModelo = objeto.matrizModelo;
        const matrizFinal = multiplicar(camera, matrizModelo);
        const exterior = objeto.sala === SALA_EXTERIOR_NC2A;
        const piscaPisca = objeto.modelo === "pisca-pisca.obj";

        const textura = texturasOBJ[objeto.modelo] ?? null;

        const cor = textura ? [1.0, 1.0, 1.0] : (objeto.cor ?? [0.7, 0.7, 0.7]);

        for (const parte of partes) {
          const material = parte.material;

          const texturaMaterial = material?.diffuseMap || textura;
          const corEstofado = material?.nome.startsWith("tecido_")
            ? objeto.corEstofado
            : null;
          const corMaterial = corEstofado ?? material?.diffuse ?? cor;

          // Portas são partes individuais do nc2a.obj.
          const porta =
            objeto.modelo === "nc2a.obj"
              ? portasPorNome.get(parte.nomeObjeto)
              : null;

          if (porta && !matrizesPortas.has(porta.nome)) {
            const anguloAtual = angulosPortas.get(porta.nome) ?? 0;

            const anguloAlvo = porta.aberta ? (porta.sentido * Math.PI) / 2 : 0;

            // Animação gradual, aproximadamente 0,5 segundo.
            const diferenca = anguloAlvo - anguloAtual;
            const passoMaximo = Math.PI * deltaQuadro;

            const novoAngulo =
              anguloAtual +
              Math.sign(diferenca) * Math.min(Math.abs(diferenca), passoMaximo);

            angulosPortas.set(porta.nome, novoAngulo);

            // Translada até a dobradiça, gira e retorna.
            const matrizPorta = multiplicar(
              translacao(porta.pivoX, 0, porta.pivoZ),
              multiplicar(
                rotacaoY(novoAngulo),
                translacao(-porta.pivoX, 0, -porta.pivoZ),
              ),
            );

            const modelo = multiplicar(matrizModelo, matrizPorta);
            matrizesPortas.set(porta.nome, {
              modelo,
              mvp: multiplicar(camera, modelo),
            });
          }

          const matrizes = porta ? matrizesPortas.get(porta.nome) : null;

          const transformacaoUV =
            material?.uvTransform ??
            (objeto.modelo === "radio.obj" ||
            objeto.modelo === "computador2.obj"
              ? UV_RADIO
              : null);

          // desenha uma guilanda pra cada porta de madeira
          if (
            porta?.material === "madeira" &&
            !guirlandasDesenhadas.has(porta.nome)
          ) {
            guirlandasDesenhadas.add(porta.nome);

            const partesGuirlanda = malhasOBJ["guirlanda.obj"];

            if (partesGuirlanda && matrizes) {
              const xLocal = porta.x - objeto.x;
              const yLocal = porta.y - objeto.y;
              const zLocal = porta.z - objeto.z;

              const ladoPorta = porta.z >= 0 ? 1 : -1;

              const rotacaoGuirlanda = porta.z >= 0 ? Math.PI : 0;

              const modeloGuirlanda = multiplicar(
                matrizes.modelo,
                multiplicar(
                  translacao(xLocal, yLocal + 0.25, zLocal - 0.25 * ladoPorta),
                  rotacaoY(rotacaoGuirlanda),
                ),
              );

              const mvpGuirlanda = multiplicar(camera, modeloGuirlanda);
              const texturaGuirlanda = texturasOBJ["guirlanda.obj"] ?? null;

              for (const parteGuirlanda of partesGuirlanda) {
                const materialGuirlanda = parteGuirlanda.material;
                const corBase = materialGuirlanda?.diffuse ?? [1, 1, 1];
                const corGuirlanda = corBase.map((valor) => valor * 3.5);

                const ambienteBase = materialGuirlanda?.ambient ?? [1, 1, 1];
                const ambienteGuirlanda = ambienteBase.map(
                  (valor) => valor * 5.0,
                );

                desenharParte(
                  parteGuirlanda,
                  mvpGuirlanda,
                  modeloGuirlanda,
                  corGuirlanda,
                  materialGuirlanda?.diffuseMap ?? texturaGuirlanda,
                  materialGuirlanda?.uvTransform,
                  ambienteGuirlanda,
                  exterior,
                );
              }
            }
          }

          desenharParte(
            parte,
            matrizes?.mvp ?? matrizFinal,
            matrizes?.modelo ?? matrizModelo,
            corMaterial,
            texturaMaterial,
            transformacaoUV,
            corEstofado ?? material?.ambient ?? corMaterial,
            exterior || parte.exterior,
            piscaPisca,
          );
        }
      }

      if (placas) {
        desenharMalha(
          placas.malha,
          camera,
          matrizPlacas,
          [1, 1, 1],
          placas.textura,
          materialPlacas,
        );
      }

      for (const jogador of jogadores) {
        // Não desenha nosso próprio corpo na câmera FPS.
        if (jogador === meuJogador) continue;

        const desenhadorPersonagem = desenhadoresPersonagens[jogador.cubo];
        const matrizesJogador = matrizesOssosPorJogador.get(String(jogador.id));
        const usarPersonagem = desenhadorPersonagem && matrizesJogador;

        if (usarPersonagem) {
          // Usa a direção informada pelo servidor, se existir.
          let angulo = jogador.anguloHorizontal ?? 0;

          const posicao = translacao(
            jogador.x,
            jogador.y +
              desenhadorPersonagem.deslocamentoSolo * ESCALA_PERSONAGEM,
            jogador.z,
          );

          // subtrai de 180º o angulo e ajusta renderização frontal do personagem
          const rotacao = rotacaoY(Math.PI - angulo);

          const matrizModelo = multiplicar(
            posicao,
            multiplicar(rotacao, escalaUniforme(ESCALA_PERSONAGEM)),
          );

          const matrizMVP = multiplicar(camera, matrizModelo);
          const lanternas = {
            ligadas: lanternasLigadas,
            posicoes: posicoesLanterna,
            direcoes: direcoesLanterna,
          };

          desenhadorPersonagem.desenhar(
            matrizMVP,
            matrizModelo,
            matrizesJogador,
            energiaLigada,
            lanternas,
          );
        } else {
          // Cubo original enquanto o GLB não estiver disponível.
          const matrizModelo = translacao(
            jogador.x,
            jogador.y + 0.4,
            jogador.z,
          );

          const cor =
            jogador.cubo === 0 ? [0.16, 0.76, 0.94] : [1.0, 0.57, 0.22];

          desenharMalha(
            cubo,
            multiplicar(camera, matrizModelo),
            matrizModelo,
            cor,
            null,
          );
        }

        if (jogador.nome) {
          const { largura, altura, material } = nomesJogadores.obter(
            jogador.nome,
          );
          const alturaPersonagem = usarPersonagem
            ? desenhadorPersonagem.altura * ESCALA_PERSONAGEM
            : 0.8;
          const matrizNome = rotacaoY(
            Math.atan2(olho[0] - jogador.x, olho[2] - jogador.z),
          );
          matrizNome[0] *= largura;
          matrizNome[2] *= largura;
          matrizNome[5] = altura;
          matrizNome[12] = jogador.x;
          matrizNome[13] = jogador.y + alturaPersonagem + 0.23;
          matrizNome[14] = jogador.z;
          desenharMalha(
            nomesJogadores.malha,
            multiplicar(camera, matrizNome),
            matrizNome,
            [0, 0, 0],
            null,
            material,
          );
        }
      }

      for (const item of itens) {
        if (!item.visivel) continue;

        const partes = malhasOBJ[item.modelo];
        if (partes) {
          const matrizModelo = multiplicar(
            translacao(item.x, item.y, item.z),
            rotacaoY(item.rotacaoY ?? 0, item.escala ?? 1),
          );
          const matrizFinal = multiplicar(camera, matrizModelo);
          const textura = texturasOBJ[item.modelo] ?? null;

          for (const parte of partes) {
            const material = parte.material;
            desenharParte(
              parte,
              matrizFinal,
              matrizModelo,
              material?.diffuse ||
                (textura ? [1, 1, 1] : (item.cor ?? [0.7, 0.7, 0.7])),
              material?.diffuseMap || textura,
              material?.uvTransform,
            );
          }
        } else if (item.ehBloco) {
          const escala = (item.tamanho ?? 0.8) / 0.8;
          const matrizModelo = multiplicar(
            translacao(item.x, item.y, item.z),
            escalaUniforme(escala),
          );
          const matrizFinal = multiplicar(camera, matrizModelo);

          desenharMalha(
            cubo,
            matrizFinal,
            matrizModelo,
            item.cor ?? [0.9, 0.2, 0.2],
            null,
          );
        }
      }

      // O vidro deixa aparecer a cena opaca e as folhas mais distantes.
      if (transparentes.length > 0) {
        transparentes.sort((a, b) => b.profundidade - a.profundidade);
        gl.enable(gl.BLEND);
        gl.blendFuncSeparate(
          gl.SRC_ALPHA,
          gl.ONE_MINUS_SRC_ALPHA,
          gl.ONE,
          gl.ONE_MINUS_SRC_ALPHA,
        );
        gl.depthMask(false);
        for (const { parametros } of transparentes)
          desenharMalha(...parametros);
        gl.depthMask(true);
        gl.disable(gl.BLEND);
      }

      desenharMaos(
        cameraExterna ? null : meuJogador,
        itens,
        canvas.width / canvas.height,
        deltaQuadro,
        portasPorNome,
        vista,
      );
    },
  };
}
