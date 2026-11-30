# Êxodus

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
