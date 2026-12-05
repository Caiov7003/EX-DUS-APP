# EXÔDUS

App de música para Android (Capacitor + JavaScript + Firebase).

## Estrutura

| Caminho | Conteúdo |
|---|---|
| `src/main.js` | Fluxo de telas (sessão, login, nickname, Início) |
| `src/domain/` | Regras do perfil, sem dependências |
| `src/services/` | Firebase, autenticação e banco |
| `src/ui/` | Manipulação de tela |
| `www/` | HTML e CSS (`bundle.js` é gerado, não edite) |
| `firestore.rules` | Segurança do banco |

## Configuração (uma única vez, plano gratuito Spark)

1. Em https://console.firebase.google.com crie um projeto.
2. **Authentication > Sign-in method**: ative **Google**.
3. **Firestore Database**: crie o banco em modo de produção. Na aba **Regras**, cole o conteúdo de `firestore.rules` e publique.
4. **Configurações do projeto > Seus apps > Android**: pacote `com.exodus.music`. Adicione a impressão **SHA-1** da sua chave de teste. Depois baixe o `google-services.json` (baixe *depois* de cadastrar o SHA-1).
5. No mesmo lugar, adicione um app **Web** e copie o `firebaseConfig` para `src/firebase-config.js`.
6. No GitHub, **Settings > Secrets and variables > Actions**, crie:
   - `GOOGLE_SERVICES_JSON`: o conteúdo inteiro do `google-services.json`
   - `DEBUG_KEYSTORE_BASE64`: a chave de teste em base64
7. Faça push na `main` (ou rode o workflow **Build APK**) e baixe o artefato `exodus-debug-apk`. Desinstale uma versão antiga do app antes, pois a assinatura mudou.

### Gerar a chave de teste (se você não recebeu uma pronta)

    keytool -genkeypair -keystore debug.keystore -storetype PKCS12 -storepass android -keypass android -alias androiddebugkey -keyalg RSA -keysize 2048 -validity 10000 -dname "CN=Android Debug"
    keytool -list -v -keystore debug.keystore -storepass android   # mostra o SHA-1
    base64 -w0 debug.keystore                                      # valor do secret

Nunca envie a chave ao repositório. Para publicar na Play Store será preciso outra chave (release).

## Busca de músicas

Uma barra de busca única, só de áudio, que consulta ao mesmo tempo o [Internet Archive](https://archive.org) (domínio público, Creative Commons, shows ao vivo; `src/services/archive.js`) e o [Audius](https://audius.co) (artistas independentes; `src/services/audius.js`) e intercala os resultados (`src/services/audio-search.js`). Se uma fonte falhar, a outra segue. Nenhuma exige chave nem cadastro.

- O Audius tem [termos da API](https://audius.co/documents/ApiTerms.pdf) que pedem mostrar aos usuários os termos e a política de privacidade deles e limitam cache à sessão. Revise antes de distribuir.
- O catálogo do Archive varia em qualidade e licença de item para item.
- O app não usa o YouTube (nem extrai áudio dele) e não integra serviços que distribuem músicas comerciais sem licença (JioSaavn não oficial, SoundCloud por scraping etc.).
- Para ampliar o catálogo de forma legal, a próxima fonte candidata é o Jamendo (Creative Commons, exige chave gratuita).

O `www/bundle.js` não é versionado: os workflows o geram a cada push na `main` ou em branches `etapa-*`.

## Biblioteca, letra e segundo plano

- **Histórico e playlists** ficam no aparelho (`localStorage`), separados por conta. Desinstalar o app apaga os dados.
- **Estilos** (até 3) são salvos em `generosMusicais`. As sugestões ficam em cache por 24 horas.
- **Letras** vêm do [LRCLIB](https://lrclib.net), base colaborativa. Podem faltar ou estar erradas; dá para buscar outra ou colar (inclusive no formato LRC, com sincronia). A licença das letras precisa ser avaliada antes de distribuir o app.

## Reprodução em segundo plano

Toda faixa é áudio e toca no motor de áudio: player nativo (Media3) no Android, `<audio>` no navegador e no Windows. Minimizar ou apagar a tela não interrompe.

- `PlaybackService` (Media3 `MediaSessionService`) é o dono da fila; o JavaScript só o controla (`src/services/audio-engine.js`). Notificação e tela de bloqueio vêm da `MediaSession` nativa, com capa.
- `navigator.mediaSession` (`src/services/media-session.js`) cobre o navegador e o Windows (teclas de mídia).
- Faixa que falha (link quebrado) é pulada para a próxima, até 3 seguidas.
- A fila e a posição são guardadas por conta e restauradas ao reabrir o app.
- O código nativo (`native/`) é aplicado por `scripts/patch-android.py`, pois `android/` é recriada a cada build.
- Alguns fabricantes encerram apps para poupar bateria; libere o app nas configurações de bateria se o som parar.

## Player

O quadrado do player mostra só a capa (ou uma nota musical quando a faixa não tem capa). Recolhido, vira uma barra com capa, título, artista, progresso, anterior, tocar/pausar, próxima e expandir.

## Minhas Músicas

Três visões: **Músicas**, **Artistas** e **Álbuns**; tocar vale para a lista aberta (todas, ou as do artista/álbum). Playlists ficam na aba própria.

- No app: **Buscar no aparelho** lista a biblioteca do Android com artista e álbum (`READ_MEDIA_AUDIO`; até o Android 12, `READ_EXTERNAL_STORAGE`), até 1000 faixas. **Escolher arquivos** abre o seletor do Android e guarda o acesso (até 100). Código em `LocalMusicPlugin.java`.
- No Windows: **Escolher arquivos** ou **Escolher pasta** (MP3, WAV, FLAC, OGG, OPUS, M4A, AAC). Sem leitura de etiquetas: a pasta vira o álbum e nomes no formato "Artista - Música" definem o artista.
- No navegador: `<input type="file">`; os arquivos valem até fechar a página.

## Marca

`www/assets/logo.jpg` e `nome.jpg` são os originais. As versões sem fundo, os ícones e a splash são gerados por `python3 scripts/make-assets.py` (Pillow e numpy).

## Versão para Windows (Electron)

Mesma interface do Android (`www/` e `src/`), dentro de uma janela Electron (`desktop/`).

| Arquivo | Função |
|---|---|
| `desktop/main.cjs` | Janela, servidor local de `www/`, protocolo `exodus-file://` e diálogos de arquivo |
| `desktop/preload.cjs` | Ponte segura `window.exodusDesktop` (login, escolher arquivos e pasta) |
| `desktop/lib.cjs` | Lógica testável sem Electron (login PKCE, varredura de pasta, servidor) |

**Rodar no PC** (Node 22; no Windows, PowerShell):

    npm install
    npm run desktop:install
    npm run desktop:dev

**Gerar o instalador** (`desktop/dist/EXODUS-Setup-1.0.0.exe`):

    npm run desktop:build

**Login do Google no PC.** O Google bloqueia login dentro de janelas embutidas, então o app abre o navegador do sistema (fluxo PKCE com retorno em `127.0.0.1`). Falta uma credencial própria:

1. Google Cloud Console, **obrigatoriamente no projeto do Firebase** (`exodus-app-7c6a2`; ID de cliente de outro projeto dá `auth/invalid-credential` se não estiver na lista de permissões do provedor Google): **Credenciais > Criar credenciais > ID do cliente OAuth > Aplicativo para computador**.
2. Para rodar localmente, defina `EXODUS_GOOGLE_CLIENT_ID` e `EXODUS_GOOGLE_CLIENT_SECRET`.
3. No GitHub, crie os secrets `GOOGLE_DESKTOP_CLIENT_ID` e `GOOGLE_DESKTOP_CLIENT_SECRET`. Eles vão dentro do instalador (o segredo de app de computador não é confidencial para o Google).

**Build no GitHub:** o workflow **Build Windows** (`build-desktop.yml`) roda a cada push em `main` ou `etapa-*` e gera o artefato `exodus-windows-setup`. Uma tag `v*` (ex.: `v1.0.0`) também cria uma release com o instalador. O workflow do APK não foi alterado.

**Comportamento no PC**
- O áudio segue tocando com a janela minimizada.
- Arquivos locais: MP3, WAV, FLAC, OGG, OPUS, M4A e AAC, por arquivos ou pasta (até 1000 faixas). Os caminhos são guardados; se o arquivo for movido, a faixa mostra erro.
- Teclas de mídia e controles do Windows usam a `MediaSession` da página.
- O instalador não é assinado: o Windows SmartScreen avisa ao abrir ("Mais informações > Executar assim mesmo").

## Banco de dados

Coleção `users`, um documento por pessoa (`users/{uid}`):

| Campo | Tipo | Observação |
|---|---|---|
| `uid` | string | igual ao ID do documento |
| `email` | string | da conta Google |
| `nickname` | string | 3 a 20: letras, números, `.` ou `_` (pode repetir entre usuários) |
| `avatarUrl` | string | foto do Google; vazio se não houver |
| `generosMusicais` | lista de string | no máximo 5 |
| `historicoPesquisas` | lista de `{ termo, em }` | no máximo 50 |
| `preferencias` | mapa | `idioma`, `tema`, `salvarHistorico` |
| `criadoEm`, `atualizadoEm` | timestamp | horário do servidor |

A **sessão** não é gravada no banco: o Firebase Auth a guarda no próprio aparelho.

## Comandos

    npm install
    npm test
    npm run bundle

## Fontes de música e Rádios

A busca única mistura, em paralelo e intercalando os resultados: **Audius**, **Internet Archive**, **Jamendo**, **HearThis.at** e **ccMixter**. Cada fonte que falha (sem rede, sem chave, sem CORS) é ignorada sem derrubar as outras, e os créditos aparecem só das fontes que entregaram faixas. O Free Music Archive foi encerrado e não é usado.

**Jamendo** precisa de uma chave gratuita (https://developer.jamendo.com). Crie o secret `JAMENDO_CLIENT_ID` no GitHub (Settings → Secrets → Actions); os dois builds o injetam em `scripts/bundle.js`. Sem o secret o Jamendo fica desligado, sem aviso. A chave fica visível no app (é pública por natureza no Jamendo).

**Rádios** (aba própria) usam o [Radio Browser](https://www.radio-browser.info), aberto e sem chave: país pelo idioma do aparelho, botão "Usar minha localização" (pede permissão; converte coordenadas em país/estado/cidade pelo serviço gratuito BigDataCloud, para destacar "Rádios locais"), filtro manual de país/estado/gênero e busca por nome. Rádios tocam ao vivo no mesmo player (logo da estação como capa, "AO VIVO", sem barra de progresso) e continuam em segundo plano. O Android aceita streams `http` (`usesCleartextTraffic`) e declara as permissões de localização; streams HLS (.m3u8) são filtrados.

## Amigos e chat

Aba **Amigos**: busca por apelido (começa com) ou e-mail completo, pedidos de amizade (enviar, aceitar, recusar, cancelar), lista com status online / "ouvindo agora" e chat 1 para 1 em tempo real. No chat, o botão **♪+** envia a música tocando (ou rádio) ou uma playlist inteira como card; quem recebe toca na hora ou salva nas próprias playlists. Só músicas da internet podem ser enviadas (arquivos do aparelho não existem para o amigo). Há uma opção para esconder o que você está ouvindo.

Coleções do Firestore: `users/{uid}` (privada, com o e-mail, como antes), **`publicProfiles/{uid}`** (apelido, foto, estilos, `online`, `ouvindoAgora`, `lastSeen`, `emailHash`), `friendships/{uidMenor_uidMaior}` e `chats/{uidMenor_uidMaior}/messages/{id}`. O e-mail nunca é publicado: a busca por e-mail compara um hash SHA-256. Quem não manda sinal por 5 minutos aparece como offline.

**Publicar as regras:** console do Firebase → Firestore Database → aba **Regras** → apague tudo, cole o conteúdo de `firestore.rules` → **Publicar**. Sem isso o app mostra "O Firestore recusou".

## ID de amigo, foto de perfil e Comunidade

- **ID de amigo:** cada pessoa recebe um ID de 8 caracteres (ex.: `K7P2-M4QX`), gravado em `publicProfiles/{uid}.amigoId`. A unicidade vem de `friendIds/{código}`, que só pode ser criado uma vez. O ID aparece no menu do perfil e na aba Amigos, com botão **Copiar**, e a busca de amigos aceita apelido, e-mail ou ID.
- **Foto de perfil:** menu do perfil → **Alterar foto**. A imagem é recortada e reduzida para 160×160 (JPEG) e guardada como texto no Firestore (`users` e `publicProfiles`), então aparece na hora na lista de amigos e no chat, no PC e no celular.
- **Rádios:** "Usar minha localização" tenta o GPS do celular (pede permissão). No Windows, ou se o GPS não estiver disponível, usa a localização aproximada pelo IP (serviço BigDataCloud, que recebe seu IP ou as coordenadas). Se a permissão for negada, o app não contorna sozinho: explica como liberar e oferece a localização aproximada como botão.
- **Aba Pública (Comunidade):** qualquer pessoa pode compartilhar uma música ou rádio que veio das fontes livres do app (Audius, Internet Archive, Jamendo, HearThis, ccMixter, Radio Browser). Os outros veem a lista, tocam, salvam nas playlists ou denunciam; o autor pode remover. As regras do Firestore só aceitam links dessas fontes (rádios ao vivo podem ter qualquer endereço). Denúncias ficam na coleção `reports`, que só se lê pelo console do Firebase.
- **Playlists públicas:** em Playlists → abra uma playlist → **Publicar na aba Pública** (ou **+ Compartilhar** na aba Pública). Só entram faixas das fontes livres, até 50; arquivos do aparelho ficam de fora e o app avisa quantos. A aba tem filtros Tudo / Músicas / Rádios / Playlists; cada card mostra capa, criador, nº de faixas e permite **Ouvir agora**, **Salvar** (copia para as suas playlists) e **Denunciar** ou **Remover** (autor). Cada playlist vira `publicPlaylists/{uid_chave}` com uma faixa por documento em `tracks/{00..49}`, para as regras validarem cada link.

**Atualize as regras:** console do Firebase → Firestore Database → Regras → cole todo o `firestore.rules` → Publicar.

## Faixa por link direto de áudio

Em **Playlists** (e dentro de cada playlist) use **+ Adicionar link de áudio**: cole uma URL http/https de um arquivo de áudio (.mp3, .ogg, .wav, .m4a, .flac…), informe o título e, se quiser, o artista. O Exôdus testa o link, guarda só o endereço (nada é enviado) e a faixa entra na playlist. Ela pode ser publicada na aba **Pública** junto com as faixas das bibliotecas livres — tudo só com o Cloud Firestore gratuito, sem Firebase Storage. Publique apenas áudios que você tem o direito de compartilhar; endereços locais/privados não são publicados. Republique o `firestore.rules` no console do Firebase.

## Tema visual

Todo o visual novo fica em `www/theme.css` (carregado depois de `style.css`): fundo em degradê com brilho laranja, superfícies translúcidas, botões em pílula, glow do botão de tocar e da marca, equalizador no item tocando, barra lateral fixa no PC (≥ 900 px) e mini-player flutuante com barra de abas arredondada no celular. Nenhum JavaScript ou ID foi alterado. Capas e avatares em GIF animado funcionam onde a imagem é exibida (`object-fit: cover`).

## Desempenho

O tema não usa `backdrop-filter`, fundo fixo repintando nem animações de `box-shadow`/`filter`: só `transform` e `opacity` animam. Listas longas usam `content-visibility: auto`; as telas Pública e Amigos agrupam as atualizações do Firestore em um redesenho por quadro; o relógio do player só mexe no DOM quando o texto muda e pausa com a tela oculta. No celular (≤ 899 px) o layout é próprio: cabeçalho enxuto, listas em coluna única, player compacto e abas grandes. No PC a barra lateral continua igual.

## Abertura e TV

- **Abertura:** a logo gira e desacelera por 1,7 s e para firme; a tela principal só entra depois disso. Brilho e raios usam só `transform`/`opacity` e somem junto com a abertura.
- **Botão de TV (ícone de Cast no player):** mostra na TV um bloco preto translúcido com o que está tocando (música, rádio ao vivo ou playlist), e o controle fica sempre no aparelho. Usa o que o ambiente suportar: Chromecast via Presentation API, envio só do áudio (Remote Playback), a janela `cast.html` em outro monitor (PC) ou o bloco na própria tela para espelhar (Transmitir tela / Smart View no Android, Win+K ou Win+P no Windows).
