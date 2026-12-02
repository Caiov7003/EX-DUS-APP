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

## Busca de músicas (YouTube)

1. Em https://console.cloud.google.com selecione o mesmo projeto do Firebase.
2. **APIs e serviços > Biblioteca**: ative a **YouTube Data API v3**.
3. **APIs e serviços > Credenciais > Criar credenciais > Chave de API**. Em "Restrições de API", permita só a YouTube Data API v3 (não restrinja por app Android: a chamada é feita pelo WebView).
4. No GitHub, crie o secret `YOUTUBE_API_KEY` com a chave e rode o build de novo.

Sem a chave, sem internet ou sem cota, a busca mostra um catálogo de demonstração (faixas do SoundHelix).
O limite padrão é de 100 buscas por dia para o projeto inteiro (todos os usuários somados).
A chave vai dentro do APK: antes de distribuir o app, mova a busca para um servidor.
O vídeo pausa quando o app vai para segundo plano, como o YouTube exige.

O `www/bundle.js` não é versionado: o workflow **Build APK** o gera a cada push na `main` ou em branches `etapa-*`.

## Biblioteca, letra e segundo plano

- **Histórico e playlists** ficam no aparelho (`localStorage`), separados por conta. Desinstalar o app apaga os dados.
- **Estilos** (até 3) são salvos em `generosMusicais`. As sugestões ficam em cache por 24 horas para poupar a cota do YouTube.
- **Letras** vêm do [LRCLIB](https://lrclib.net), base colaborativa. Podem faltar ou estar erradas; dá para buscar outra ou colar (inclusive no formato LRC, com sincronia). A licença das letras precisa ser avaliada antes de distribuir o app.

## Reprodução em segundo plano

| Fonte | Minimizado / tela bloqueada |
|---|---|
| Áudio (`kind: 'audio'`): Audius, músicas do aparelho e faixas de teste | Toca no player nativo (Media3), com notificação de mídia e capa |
| Vídeo do YouTube | Pausa. As [políticas do YouTube](https://developers.google.com/youtube/terms/developer-policies) proíbem player em segundo plano |

- `PlaybackService` (Media3 `MediaSessionService`) é o dono da fila de áudio; o JavaScript só o controla (`src/services/audio-engine.js`).
- A fila nativa é o trecho contínuo de faixas de áudio. Se o próximo item for um vídeo, ele espera o app voltar.
- A fila e a posição são guardadas por conta e restauradas ao reabrir o app.
- O código nativo (`native/`) é aplicado por `scripts/patch-android.py`, pois `android/` é recriada a cada build.
- Alguns fabricantes encerram apps para poupar bateria; libere o app nas configurações de bateria se o som parar.

## Player recolhido

Capa, título, artista, progresso, anterior, tocar/pausar, próxima e expandir. O vídeo fica oculto. Como o YouTube não permite tocar sem o vídeo na tela, minimizar **pausa o vídeo**; tocar de novo expande e continua. Áudio não é interrompido.

## Fontes de áudio

A busca tem duas abas: **Áudio** e **Vídeo** (YouTube, o único que usa o player de vídeo).

**Áudio** consulta ao mesmo tempo o [Internet Archive](https://archive.org) (domínio público, Creative Commons, shows ao vivo; `src/services/archive.js`) e o [Audius](https://audius.co) (artistas independentes; `src/services/audius.js`) e intercala os resultados (`src/services/audio-search.js`). Se uma fonte falhar, a outra segue. Nenhuma exige chave. A faixa toca num `<audio>` (navegador e Windows) ou no player nativo Media3 (Android), com a capa no lugar do vídeo e reprodução contínua ao minimizar ou bloquear a tela.

- O Audius tem [termos da API](https://audius.co/documents/ApiTerms.pdf) que pedem mostrar aos usuários os termos e a política de privacidade deles e limitam cache à sessão. Revise antes de distribuir.
- O catálogo do Archive varia em qualidade e licença de item para item.
- O app não extrai áudio de vídeos do YouTube (Piped, Invidious e similares): as políticas do YouTube não permitem.

## Minhas Músicas

- No app: **Buscar no aparelho** lista a biblioteca do Android (`READ_MEDIA_AUDIO`; até o Android 12, `READ_EXTERNAL_STORAGE`), até 1000 faixas. **Escolher arquivos** abre o seletor do Android e guarda o acesso (até 100). Código em `LocalMusicPlugin.java`.
- No navegador: `<input type="file">`; os arquivos valem até fechar a página.

No app Android os controles de tela de bloqueio vêm da `MediaSession` nativa. `navigator.mediaSession` (`src/services/media-session.js`) é usado só no navegador.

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

Variáveis opcionais antes do build: `YOUTUBE_API_KEY` (busca em Vídeo).

**Login do Google no PC.** O Google bloqueia login dentro de janelas embutidas, então o app abre o navegador do sistema (fluxo PKCE com retorno em `127.0.0.1`). Falta uma credencial própria:

1. Google Cloud Console, **obrigatoriamente no projeto do Firebase** (`exodus-app-7c6a2`; ID de cliente de outro projeto dá `auth/invalid-credential` se não estiver na lista de permissões do provedor Google): **Credenciais > Criar credenciais > ID do cliente OAuth > Aplicativo para computador**.
2. Para rodar localmente, defina `EXODUS_GOOGLE_CLIENT_ID` e `EXODUS_GOOGLE_CLIENT_SECRET`.
3. No GitHub, crie os secrets `GOOGLE_DESKTOP_CLIENT_ID` e `GOOGLE_DESKTOP_CLIENT_SECRET`. Eles vão dentro do instalador (o segredo de app de computador não é confidencial para o Google).

**Build no GitHub:** o workflow **Build Windows** (`build-desktop.yml`) roda a cada push em `main` ou `etapa-*` e gera o artefato `exodus-windows-setup`. Uma tag `v*` (ex.: `v1.0.0`) também cria uma release com o instalador. O workflow do APK não foi alterado.

**Comportamento no PC**
- Áudio (Audius, arquivos locais) segue tocando com a janela minimizada. Vídeo do YouTube pausa, como no Android (política do YouTube).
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
