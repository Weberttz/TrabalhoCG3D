# NC2A Simulator

Jogo cooperativo em primeira pessoa ambientado no Núcleo de Computação. Até dois jogadores exploram o prédio, seus dois pavimentos e a área externa enquanto completam missões em equipe. O navegador renderiza a cena em WebGL2, e o servidor Node.js mantém a partida sincronizada.

![Vista aérea do NC2A com o prédio, a passarela e o entorno](docs/imagens/vista-aerea.png)

## Vídeo no YouTube

Link da demonstração a adicionar.

<!-- Substitua a linha acima por [Assistir à demonstração do NC2A Simulator](URL_DO_VIDEO_NO_YOUTUBE). -->

## Como executar

| Requisito | Versão ou recurso |
| --- | --- |
| Node.js | 20 ou superior |
| npm | Instalação das dependências por meio do `package-lock.json` |
| Navegador | Suporte a WebGL2, WebSocket e Web Audio API |

```bash
git clone --branch develop https://github.com/Weberttz/TrabalhoCG3D.git
cd TrabalhoCG3D
npm ci
npm start
```

Abra [http://localhost:3000](http://localhost:3000), informe um nome de até **20 caracteres**, confirme e clique na cena para capturar o mouse.

| Onde jogar | Como conectar |
| --- | --- |
| Um jogador | Abra uma aba com o servidor rodando. |
| Dois jogadores no mesmo computador | Abra o mesmo endereço em duas abas e confirme um nome em cada uma. |
| Dois jogadores na mesma rede | Inicie o servidor em um computador. No outro, abra `http://IP_DO_SERVIDOR:3000`. Use `hostname -I` no Linux ou `ipconfig` no Windows para localizar o IP do computador que hospeda o jogo. |

A porta padrão é `3000`. Para personalizá-la, defina a variável de ambiente `PORT` antes de executar `npm start`.

## Controles

| Comando | Ação |
| --- | --- |
| `W` / `S` | Andar para frente ou para trás |
| `A` / `D` | Andar lateralmente |
| Clique na cena e movimento do mouse | Capturar o ponteiro e olhar ao redor |
| `Esc` | Liberar o ponteiro |
| `E` | Interagir com a porta ou o objeto indicado pela mira |
| `G` | Largar o item equipado |
| `M` | Recolher ou expandir o painel de missões |
| `T` | Trocar a faixa ao mirar o rádio ligado do CAIS |
| `P` | Registrar coordenadas, sala e pavimento no console do navegador |

## Partida e missões

O inventário tem um espaço para o item equipado. Algumas portas exigem uma chave. As missões são compartilhadas pelos dois jogadores, e o HUD mostra o progresso da equipe.

| Etapa | Como completar |
| --- | --- |
| Consertar computadores | Pegue uma chave de boca dupla e fique perto dos nove computadores marcados. O conserto de cada computador progride pela proximidade com a ferramenta equipada. |
| Recolher o lixo | Depois dos consertos, recolha os seis sacos e use `E` junto às lixeiras. Cada lixeira usada na missão recebe um saco. |
| Restaurar a energia | O descarte provoca um apagão e ativa as lanternas. Encontre e recolha as 11 pilhas nos dois pavimentos para religar a iluminação. |

## Arquitetura e servidor multiplayer

O servidor entrega a página, os scripts, os modelos e os áudios por HTTP. Depois da confirmação no menu, cada navegador abre uma conexão WebSocket em `/ws` no mesmo endereço da página. O servidor valida o nome, atribui um ID e um dos dois personagens e retorna o estado da partida.

```mermaid
sequenceDiagram
    participant A as Cliente A
    participant S as Servidor Node.js
    participant B as Cliente B
    A->>S: Entrar e enviar comandos
    B->>S: Entrar e enviar comandos
    S-->>A: Estado compartilhado da partida
    S-->>B: Estado compartilhado da partida
```

| Responsabilidade | Onde acontece |
| --- | --- |
| Entrada e câmera | O navegador atualiza a câmera com o mouse e envia as teclas e a orientação horizontal a cada 50 ms. [rede.js](cliente/rede.js) |
| Simulação | O servidor calcula o movimento, trata colisões e valida portas, inventário e missões. A simulação roda 30 vezes por segundo. [jogo.js](servidor/jogo.js) |
| Distribuição do estado | O servidor envia 15 estados periódicos por segundo aos clientes, com atualizações imediatas para ações como abrir portas. O estado inclui jogadores, itens, portas, energia, missões e rádio. [servidor.js](servidor/servidor.js) |
| Apresentação | Cada navegador usa o último estado recebido para desenhar o cenário e o outro jogador, atualizar o HUD e reproduzir o áudio. [principal.js](cliente/principal.js) |

## Renderização e iluminação

| Parte da cena | Como funciona |
| --- | --- |
| Menu de entrada | Uma câmera percorre o entorno do prédio enquanto o jogador preenche o nome. [cameraMenu.js](cliente/cameraMenu.js) |
| Cenário | O renderizador carrega o prédio e as instâncias de mobília, envia posições, normais e UVs para a GPU e aplica as matrizes de modelo, câmera e projeção. O teste de profundidade mantém as superfícies próximas na frente. [renderizador.js](cliente/renderizador.js) |
| Iluminação | As luminárias têm cor, intensidade, alcance e posição. O shader consulta até quatro fontes locais por célula e pavimento, combina a luz ambiente com as contribuições das fontes e reduz a intensidade com a distância. No exterior, as superfícies marcadas usam uma luz direcional. Durante o apagão, as lanternas iluminam a cena com feixes direcionais. [iluminacao.js](cliente/iluminacao.js) · [iluminacaoNC2A.js](compartilhado/iluminacaoNC2A.js) |
| Portas e janelas | A opacidade vem dos materiais MTL. O vidro é desenhado após as superfícies opacas, do mais distante para o mais próximo, com mistura de cores e teste de profundidade. A escrita no Z-buffer fica suspensa durante essa etapa. [nc2a.mtl](cliente/modelosMTL/nc2a.mtl) · [renderizador.js](cliente/renderizador.js) |
| Movimento das portas | O servidor valida a interação e define o estado da porta. Cada folha é girada em torno da sua própria dobradiça, e o cliente anima o movimento entre a posição fechada e a abertura de 90°. [jogo.js](servidor/jogo.js) |
| Personagens | Cada jogador remoto tem um animador. O cliente escolhe o clipe conforme as teclas recebidas, interpola os quadros-chave e envia as matrizes dos ossos à GPU. O shader deforma a malha por meio dos pesos gravados no GLB. [animador.js](cliente/animador.js) · [renderizadorGLB.js](cliente/renderizadorGLB.js) |

### Colisões, escada e interação

O servidor lê as peças dos OBJ sólidos e gera caixas delimitadoras. Ele verifica a altura do jogador e a distância horizontal a cada caixa nas coordenadas locais do objeto. O deslocamento é subdividido e os eixos são testados separadamente, o que permite deslizar junto às paredes. As folhas abertas usam a rotação da dobradiça ao validar a passagem. [colisaoOBJ.js](servidor/colisaoOBJ.js)

Na escada, a altura do próximo apoio é escolhida entre degraus e patamares alcançáveis. As interações verificam a distância e a direção do olhar. As portas também consideram a altura do jogador. [escadaNC2A.js](servidor/escadaNC2A.js) · [mapa.js](compartilhado/mapa.js)

## Modelos, leitores e texturas

| Formato | Uso no jogo | Leitor e arquivos |
| --- | --- | --- |
| OBJ | Geometria do prédio, da mobília, dos itens e dos objetos externos. | [leitorOBJ.js](cliente/leitorOBJ.js) · [modelosOBJ/](cliente/modelosOBJ/) |
| MTL | Materiais dos OBJ, como cores difusa e especular, emissão, opacidade e arquivos de textura. | [leitorMTL.js](cliente/leitorMTL.js) · [modelosMTL/](cliente/modelosMTL/) |
| GLB | Modelos dos personagens com malha, textura, esqueleto, pesos e clipes de animação. | [leitorGLB.js](cliente/leitorGLB.js) · [modelosGLB/](cliente/modelosGLB/) |
| Imagens | Texturas dos OBJ e ícones do inventário. | [texturas/](cliente/texturas/) · [icones/](cliente/icones/) |

O GLB 2.0 combina um bloco JSON que descreve o modelo com um bloco binário que armazena os dados. O leitor usa os `accessors` do JSON para localizar atributos como vértices, UVs, índices, pesos e quadros-chave. Os modelos de jogador são definidos em `principal.js`. [personagem_textura.glb](cliente/modelosGLB/personagem_textura.glb) · [cientista-animado.glb](cliente/modelosGLB/cientista-animado.glb)

O arquivo do prédio é `nc2a.obj`. A organização em pavimentos e salas, as posições dos objetos e a mobília são definidas nos módulos compartilhados. Para acrescentar um OBJ à cena, inclua a geometria, seus materiais e texturas e registre a instância com posição, rotação, escala e indicação de colisão. [nc2a.obj](cliente/modelosOBJ/nc2a.obj) · [mapa.js](compartilhado/mapa.js) · [mobiliarioTerreoNC2A.js](compartilhado/mobiliarioTerreoNC2A.js) · [mobiliarioSuperiorNC2A.js](compartilhado/mobiliarioSuperiorNC2A.js)

## Áudio

| Som | Reprodução |
| --- | --- |
| Passos | Cada cliente compara o deslocamento real dos jogadores entre estados e toca recortes do áudio conforme a distância percorrida. O volume diminui para ouvintes mais distantes. [efeitosSonoros.js](cliente/efeitosSonoros.js) |
| Portas | As mudanças no estado disparam sons de abertura e fechamento distintos para madeira e vidro. Uma tentativa registrada de abrir uma porta de madeira trancada tem seu próprio som. [efeitosSonoros.js](cliente/efeitosSonoros.js) |
| Rádio do CAIS | O servidor compartilha a faixa e o instante de início. Cada cliente começa no ponto correspondente e ajusta o volume e o filtro passa-baixas pela distância ao aparelho. [radio.js](cliente/radio.js) |

Os sons são reproduzidos pela Web Audio API depois de uma interação do jogador. Os arquivos MP3 ficam em [cliente/audios/](cliente/audios/).

## Estrutura do projeto

| Diretório | Conteúdo |
| --- | --- |
| [cliente/](cliente/) | Interface, renderizadores WebGL2, leitores, controles, rede e áudio |
| [compartilhado/](compartilhado/) | Mapa, mobília, iluminação, classificação de salas e funções usadas pelo cliente e pelo servidor |
| [servidor/](servidor/) | Servidor HTTP e WebSocket, estado da partida, colisões, escadas e missões |
| [tests/](tests/) | Testes automatizados do mapa, do jogo, do menu e dos efeitos de áudio |
| [docs/imagens/](docs/imagens/) | Capturas usadas neste README |

## Testes

Execute a suíte automatizada com o executor de testes do Node.js.

```bash
npm test
```

## Capturas do jogo

| Entrada da recepção | Sala Google |
| --- | --- |
| ![Entrada da recepção com portas de vidro](docs/imagens/entrada-da-recepcao.png) | ![Sala Google com mobília colorida e luminárias pendentes](docs/imagens/sala-google.png) |

| Auditório | Corredor do pavimento superior |
| --- | --- |
| ![Auditório com fileiras de cadeiras e lousa](docs/imagens/auditorio.png) | ![Corredor superior com iluminação e placas das salas](docs/imagens/corredor-superior.png) |

| Rádio na sala do CAIS | Pong no laboratório Incubauece |
| --- | --- |
| ![Rádio sobre a mesa central no CAIS](docs/imagens/cais-radio-na-mesa.png) | ![Computadores do laboratório com Pong nas telas](docs/imagens/pong-incubauece.png) |

A galeria completa e as capturas de desenvolvimento estão na branch [`capturas-nc2a`](https://github.com/Weberttz/TrabalhoCG3D/tree/capturas-nc2a).
