# Plasoft Superkart: contexto inicial

## Referência: Brasil Super Kart
- Site: https://www.brasilsuperkart.com.br/
- Jogo de kart 3D satírico que roda no navegador, no estilo Mario Kart, com caricaturas de políticos brasileiros.
- Autor: leonardorib. Ele apresentou o jogo no TabNews e diz que o fez com vibecoding:
  https://www.tabnews.com.br/leonardorib/vibecodei-um-mario-kart-com-personagens-da-politica-brasileira-tem-ate-um-banqueiro-famoso

### Funcionalidades
- Corrida offline contra bots (8 pilotos, 3 voltas)
- Online: partida rápida ou sala privada com código para chamar os amigos
- Todos os pilotos têm os mesmos atributos
- HUD: posição (ex.: 8º/8), velocidade em km/h, volta, tempo, minimapa e contagem regressiva
- Controles: W/↑ para acelerar, S/↓ para frear e dar ré, A/D para virar
- Conteúdo pago: os candidatos são gratuitos; outros personagens e skins de kart são pagos

### Stack (segundo o autor)
- Cliente: Three.js e TypeScript. Não usa uma engine tradicional como Unity, Unreal ou Godot.
- Multiplayer: Colyseus, num servidor da Fly.io em São Paulo
- Contas: Supabase
- Pagamento: Pix via Asaas
- O autor não cita nenhuma biblioteca de física.

### Código-fonte
- Não é público: não há repositório no GitHub nem link no post.
- O JS do cliente pode ser visto no navegador (F12), mas vem minificado. Isso não dá permissão para copiar o código.
- O servidor (Colyseus), as contas e os pagamentos não ficam visíveis.

## Direção para o Plasoft Superkart
- Uso interno: jogo para a galera da empresa jogar junto na rede local.
- **Personagens: funcionários da empresa, não políticos.** Por enquanto, estes 5:
  1. Tio Cleiton
  2. Gabriel Coelho
  3. Zelazowki
  4. Frantchelle
  5. Luiz Felipe
- Visual: caricatura 3D de cabeção, montada com geometria do Three.js a partir de fotos de referência (as fotos não vão para o repositório). Todos usam o mesmo kart; só mudam as cores e o número.
- Todos os pilotos têm os mesmos atributos.
- **Sem contas, login, Supabase, pagamentos (Pix/Asaas) ou conteúdo pago.** Todo o conteúdo é liberado. Basta escolher o personagem, digitar o nome e jogar.
- Vagas vazias na corrida são preenchidas por bots.
- Criar o jogo do zero, sem copiar código ou assets do Brasil Super Kart.
- Stack sugerida, a mesma da referência: Three.js e TypeScript (Vite), e Colyseus para o multiplayer.
- Para a física, avaliar Rapier ou cannon-es, ou fazer uma física arcade simples à mão.
- Usar personagens e marcas originais.
- Estrutura sugerida: monorepo com `client` (Vite, Three.js e TypeScript) e `server` (Colyseus).

## Funcionalidades do Plasoft Superkart

### Controles
- W/↑: acelerar
- S/↓: frear e dar ré
- A/D (←/→): virar
- **Q: olhar para trás.** Enquanto Q estiver pressionado, a câmera vira para trás do kart.
- Espaço: usar item (padrão adotado na base do projeto; pode ser trocado)

### Itens arremessáveis
- O item é lançado **para frente** por padrão.
- **Se o jogador estiver olhando para trás (Q pressionado) quando usar um item arremessável (bola de papel), o item é lançado para trás.**
- A casca de banana sempre cai atrás do kart, sem precisar olhar para trás.
- Implementação: no momento do uso, o cliente envia ao servidor a direção do arremesso (`forward` ou `backward`, de acordo com o estado do Q). O servidor cria o projétil com a velocidade nessa direção, partindo da frente ou da traseira do kart.

## Execução: local / LAN (fase inicial)
No começo, o projeto roda local, com o PC de um jogador sendo o host. Os amigos jogam pela rede, sem nuvem.

### Como funciona
- O PC host roda o **cliente** (Vite, porta 5173) e o **servidor Colyseus** (porta 2567).
- Os amigos abrem `http://IP_DO_HOST:5173` no navegador, e o jogo conecta em `ws://IP_DO_HOST:2567`.

### Configuração
1. **Escutar na rede, não só no localhost:**
   - Vite: `npx vite --host`
   - Colyseus: `gameServer.listen(2567, "0.0.0.0");`
2. **Cliente conectando no host certo** (nunca deixar `localhost` fixo no código):
   ```ts
   const client = new Client(`ws://${location.hostname}:2567`);
   ```
3. **Descobrir o IP do host:** `ipconfig` no Windows ("Endereço IPv4", ex.: 192.168.0.15); `ip a` ou `ifconfig` no Linux ou Mac.
4. **Firewall:** liberar as portas 5173 e 2567. No Windows, permitir em redes privadas.

### Amigos fora da mesma rede
- Recomendado: **Tailscale** (ou Radmin VPN/ZeroTier). Todos entram na mesma rede virtual e usam o IP do Tailscale do host. Não precisa mexer no roteador.
- Alternativa: port forwarding no roteador. Dá mais trabalho e expõe o PC.

### Boas práticas de rede
- O servidor é autoritativo: decide posições, voltas, colocação e itens.
- Enviar atualizações de 20 a 30 vezes por segundo, com interpolação no cliente para os karts dos outros jogadores.

## Status da base do projeto (07/12/2026)
Pasta `plasoft-superkart/` (monorepo npm workspaces):
- `shared/`: constantes, personagens, pista (spline), física arcade, itens, protocolo
- `server/`: Colyseus 0.18 autoritativo (`RaceRoom.ts`), IA dos bots (`bot.ts`); serve `client/dist` na porta 2567
- `client/`: Vite, Three.js e TypeScript (menu, lobby, HUD, minimapa, karts, câmera, Q olhar pra trás)

Comandos: `npm install` → `npm run dev` (desenvolvimento; abrir :5173) ou `npm start` (compila e serve tudo em http://IP:2567).

Testado: corrida completa com bots (3 voltas, chegada, resultado e volta ao lobby), itens arremessados para trás com Q, visão traseira, typecheck e build sem erros.

Pendências:
- ~~Limpar script de teste e adicionar `.gitignore`~~ (feito)
- README com instruções
- ~~Mais pistas~~ (Parque Jonas Ramos, 08/12/2026)
- Itens: definir o que sai e o que entra

## Física de batida e itens (07/12/2026)
- Batida entre karts em `shared/src/physics.ts` (`resolveKartContact` e `collideKarts`), usada pelo servidor e pela predição do cliente.
- Cada kart é um retângulo orientado (SAT) de 2,3 × 3,7 m, com impulso, atrito no contato e empurrão (`pushX`/`pushZ`) que some aos poucos.
- Massas: kart parado sem acelerar fica "plantado" (quase imóvel; quem vem atrás trava). Kart no café é pesado e arremessa quem está na frente (a vítima roda e não ganha velocidade). Kart rodando é leve.
- Itens: bola de papel, casca de banana, café, **narguilé** e **cartão do Trello**.
  - Narguilé: fumaça por 5,5 s em todos que estão à frente de quem usou. A tela fica coberta e com neblina cinza, e os bots enxergam mal e ziguezagueiam. Chance baixa: 0% no 1º lugar, até ~7% no último.
  - Cartão do Trello: "task" teleguiada que persegue o kart mais próximo à frente. Segue a pista e, a menos de 10 m do alvo, vai direto nele. O alvo vê o alerta "TEM UMA TASK VINDO PRA VOCÊ!". Chance de 0% no 1º lugar até ~18% no último.
  - Ícones do HUD em `client/src/itemIcons.ts` (narguilé e cartão desenhados em SVG).

## Caricaturas e kart (07/12/2026)
- `shared/src/characters.ts`: cada piloto tem `kartColor`, `accentColor`, `number` e `look` (pele, cabelo, barba, olhos, boca, nariz, formato da cabeça, roupa e acessórios). Para adicionar alguém, basta incluir uma entrada nova.
- `client/src/caricature.ts`: monta o boneco a partir de `look`.
- `client/src/kartModel.ts`: kart padrão.
- `client/src/portraits.ts`: retratos para o menu, o lobby e o HUD, renderizados a partir do modelo 3D.
- Galeria para desenvolvimento: `http://localhost:5173/preview.html` (`?faces=1` mostra os rostos, `?view=back|side|chase`, `?spin=1`, `?only=N`).

## Áudio (07/12/2026)
- `client/src/audio.ts`: todo o som é sintetizado com Web Audio, sem arquivos.
  - Efeitos de cada item, batidas, tosse da fumaça, contagem, voltas, chegada e alerta do cartão teleguiado.
  - Motor do kart (rotação pela velocidade, turbo e grama) e música procedural (lobby e corrida).
- Os sons dos outros karts saem posicionados, com volume pela distância e lado esquerdo ou direito.
- O áudio destrava no primeiro clique ou tecla (regra dos navegadores).
- Volumes de geral, música e efeitos ficam em Configurações e são salvos no navegador.

## Pista "Circuito Plasoft" v2 (07/12/2026)
- `shared/src/track.ts`: 1,36 km por volta (antes 772 m), 26 m de asfalto (antes 18 m), 5 fileiras de caixas.
- Traçado: reta principal → curva 1 rápida → grampo → "S" → reta oposta → curvão → chicane → última curva.
- Identidade visual, tirada de plasoft.com.br:
  - Logo oficial em `client/public/brand/` (`plasoft-logo.png` e `plasoft-logo-white.png`).
  - Cores: azul-marinho `#2b3a52`, vermelho `#e82028` e branco.
  - Frases dos outdoors: "30 anos rodando empresas que não podem parar", "Sempre um passo à frente.", produtos (Venda Mobile, BI, E-Commerce, NF-e…) e valores.
- `client/src/plasoftScenery.ts`:
  - Prédio da sede (Rua Josefina Amorim, 45, Lages/SC), modelado a partir das fotos do site, na reta de largada.
  - Arquibancada com torcida, 12 outdoors, logo gigante na grama e serra ao fundo.
- Muros, pórtico e faixa da largada nas cores da marca.

## Bots com dificuldade (07/12/2026)
- O anfitrião escolhe no lobby: **Normal** (a IA antiga), **Difícil** (padrão) ou **Insano**. Ajuste fino em `DIFFICULTY_TUNING`, em `server/src/bot.ts`.
- No Difícil e no Insano, os bots:
  - seguem o traçado de piloto (abre, fecha no ápice, abre);
  - freiam antes de curva fechada quando estão no turbo;
  - desviam de banana e de kart lento ou parado;
  - usam itens na hora certa: bola com alguém na mira, banana com alguém atrás, café na reta;
  - correm no mesmo ritmo dos jogadores.
- "Vácuo": bot muito atrás do melhor jogador acelera até +3,5% (Difícil) ou +6% (Insano). Bot muito na frente segura só 40% disso.
- Benchmark offline: `npm run bench:bots -w server -- dificil` (com `FIX=1`, todos correm no mesmo ritmo). Tempos de 2 voltas na pista atual: Normal ~94 s, Difícil ~87 s, Insano ~86 s.

## Veículos de meme (07/12/2026)
- Cada piloto tem um `vehicle` em `shared/src/characters.ts`. Todos usam a mesma física e o mesmo tamanho; muda só o visual (`client/src/vehicles.ts`).
  - Tio Cleiton: **jet ski**, de cueca samba-canção com a calça arriada (meme de baixar as calças para andar de jet ski).
  - Gabriel: **privada** sobre rodas, de calça arriada, com rolo de papel e desentupidor de antena.
  - Zela: **hambúrguer** com rodas de anel de cebola e bandeirinha "X-ZELA". O Zela está gordinho (barrigão e papada).
  - Frantchelle: kart padrão, **vestido de gorila**. O apelido "gorilão" vem de ele ser alto e peludo. Usa uma fantasia peluda com o rosto à mostra no capuz e a máscara levantada na cabeça (roupa `"gorila"`).
  - Luiz Felipe: kart padrão.
- Opções novas em `look`: `belly`, `doubleChin`, `pantsDown` e roupas `"cueca"` e `"gorila"`.
- Tamanho visual: `normalizeSize` (em `client/src/kartModel.ts`) mede cada veículo de meme e ajusta a escala para ocupar a mesma área do kart padrão (no máximo 2,7 × 3,9 m). A caixa de colisão e o raio de acerto dos itens são iguais para todos.
- Câmera de perseguição mais alta (`CHASE_CAMERA`): 5,2 m de altura, 8,2 m atrás, olhando 9 m à frente. Os bonecos não tapam mais a pista.
- O jet ski não tem mais rastro de espuma; a poça d'água é do tamanho do casco.

## Hitbox (07/12/2026)
- Caixa de colisão do kart do tamanho do kart desenhado: 2,6 × 3,84 m (`PHYS.kartHalfWidth` e `PHYS.kartHalfLength`). Vale para batidas e itens.
- Itens: teste contínuo `itemHitsKart` (`shared/src/physics.ts`). O caminho do item relativo ao kart no passo é testado contra a caixa aumentada pelo raio do item, com quinas arredondadas. Item rápido não atravessa e banana pega quem passa com a roda por cima. Raios em `ITEM_TUNING.objectRadius`.
- Itens nascem a 3 m do centro (`ITEM_TUNING.spawnOffset`), fora da caixa de quem lançou.
- Cliente:
  - A predição de batidas usa os outros karts exatamente onde aparecem na tela. Antes eles eram extrapolados até 0,25 s no futuro, o que causava o "empurrão de longe".
  - Os itens são desenhados no mesmo tempo de interpolação dos karts.
  - `INTERP_DELAY` caiu de 90 para 55 ms (rede local).

## Pista "Parque Jonas Ramos" e escolha de pista (08/12/2026)
- O anfitrião escolhe a pista no lobby (campo **Pista**). A escolha fica salva no navegador. Lista em `TRACKS` (`shared/src/track.ts`). Mensagem `setTrack` e campo `track` no snapshot.
  - O servidor guarda a pista na sala (`RaceRoom.track`). O cliente remonta o cenário e o minimapa quando a pista muda (`useTrack` em `client/src/main.ts`, `World.dispose`).
- `JONAS_RAMOS_PARK`: o Tanque de Lages, desenhado por cima do mapa do parque. 1,55 km por volta, 24 m de asfalto, e o lago sempre à direita de quem corre.
  - Traçado: reta no calçadão leste → diagonal sul → grampo na ponta sudoeste → "S" pelo lado oeste → Rua Zeca Neves, com a biblioteca por dentro → grampo da rotatória.
- `client/src/jonasRamosScenery.ts`:
  - Lago verde com marolas, borda de pedra e calçadão de lajotas.
  - Chafariz, pedalinhos de cisne (e um patinho amarelo), postes brancos curvos e de coluna, e bancos.
  - Ciprestes, uma palmeira e araucárias.
  - Biblioteca Pública, letreiro "PARQUE JONAS RAMOS" e prédios brancos em volta.
- Benchmark: `TRACK=jonas-ramos npm run bench:bots -w server -- dificil`. Tempos de 2 voltas: Normal ~110 s, Difícil ~103 s, Insano ~99 s. Nenhuma batida no muro.
- Correção: a grama (plano gigante com 2 triângulos) aparecia por cima do asfalto em alguns ângulos. Agora ela é subdividida e usa `polygonOffset`.

## Pista "Volta de Lages": ponte e vau (10/12/2026)
- `LAGES_TOUR`: um 8 pela cidade, com ~1,77 km por volta e 24 m de asfalto. O cruzamento fica em (0, 0).
  - A diagonal de ida passa por baixo do viaduto. A de volta passa por cima, a 8 m de altura.
  - No "S" do leste fica o vau do Rio Caveiras: a pista passa dentro da água.
- Altura na pista: `TrackDef.bridges` gera `Track.heights`, com rampas suaves (smoothstep).
  - `heightAt` dá a altura num ponto. `KartPhysics.y` é atualizado em `stepKart`.
  - Snapshot: os karts têm `y` e os itens também (`ObjectSnap.y`).
- Andares: a física continua 2D. A busca local da pista (`queryTrack` com dica) já mantém cada kart no seu trecho.
  - Batidas entre karts, acerto de itens e caixas só valem com diferença de altura menor que `LEVEL_GAP` (3 m).
  - O cliente corrige a predição com `queryTrack` perto do índice atual, e não com a busca global (que poderia escolher o outro andar).
- Água: `TrackDef.water` (trechos de/até, em frações da volta) e `inWater(track, índice)`. Fora do turbo, a máxima cai para `WATER_TOP_FACTOR` (80%). O kart espirra água (`animateSplash`).
- `client/src/world.ts` é genérico para qualquer pista com altura:
  - Asfalto, zebras e muros acompanham `heights`. Nas rampas há aterro até o chão.
  - No vão livre só existe a laje, com as cabeceiras (`openSpan`, `buildBridgeDeck`).
  - Vau: lâmina de água com espuma (`buildFords`).
- `client/src/lagesScenery.ts`:
  - Catedral Diocesana na reta da largada, Monumento ao Tropeiro e Festa Nacional do Pinhão (pórtico, pinhão gigante, barracas).
  - Rio Caveiras desaguando numa lagoa, faixa "LAGES • PRINCESA DA SERRA" no viaduto, outdoor do turismo rural, gado e araucárias.
  - Torcida barriguda animada (barrigão de fora, pompons, bigode), em dois palquinhos.
- Ver a pista sem entrar numa corrida: `trackview.html?track=lages&at=0.785&cam=chase|aerial|side|map`.
- Benchmark: `TRACK=lages npm run bench:bots -w server -- dificil`. Tempos de 2 voltas: Normal ~125 s, Difícil ~117 s, Insano ~113 s.

## Pista "Praia de Água Doce" (10/12/2026)
- O meme do Frantchelle: "praia" de rio no Pará. `FRESHWATER_BEACH` tem ~1,46 km por volta e 22 m de asfalto. É curta e travada, para o pelotão brigar.
  - Traçado: reta da largada na areia, 166 m dentro do rio (mais lento), grampo, chicane apertada, curvão, grampo do sul, "S" pela mata das redes e a curva final.
  - Turbos em linhas alternativas: um de cada lado dentro do rio, um só de um lado na reta e outro no "S".
- `client/src/praiaScenery.ts`:
  - Rio ao norte da linha `SHORE`, com areia molhada na beira, Ilha do Amor com coqueiros, barcos regionais e canoas.
  - Caras dormindo na rede entre duas árvores: a rede balança, a barriga respira, um pé fica de fora e sobem uns "Z".
  - Barracas (Tapajós, açaí), guarda-sóis de palha, a placa "PRAIA DE ÁGUA DOCE — SIM, É PRAIA. CONFIA. — FRANTCHELLE" e "ÁGUA DOCE, SEM SAL / PODE BEBER (NÃO BEBA)".
  - O cenário pode trocar a cor do chão (`ground`: areia) e desligar os prédios em volta (`skyline: false`).
- Benchmark: `TRACK=praia npm run bench:bots -w server -- dificil`. Tempos de 2 voltas: Normal ~104 s, Difícil ~98 s, Insano ~96 s. No Difícil, os 7 bots chegam dentro de 3 s.
