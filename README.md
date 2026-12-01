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
| Áudio comum (elemento `<audio>`, hoje as faixas de teste) | Continua, com serviço em primeiro plano `mediaPlayback` |
| Vídeo do YouTube | Pausa. As [políticas do YouTube](https://developers.google.com/youtube/terms/developer-policies) proíbem player em segundo plano |

- O código nativo está em `native/android/` e é aplicado por `scripts/patch-android.py`, pois a pasta `android/` é recriada a cada build.
- Durante um vídeo, a tela não apaga sozinha.
- A notificação só abre o app (sem botões de pausar/avançar na tela de bloqueio).
- Alguns fabricantes encerram apps para poupar bateria; nesse caso, libere o app nas configurações de bateria.
- Para ter músicas de verdade em segundo plano, é preciso uma fonte de áudio com direito de uso (arquivos do aparelho, servidor próprio ou catálogo licenciado).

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
