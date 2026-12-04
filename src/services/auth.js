import { FirebaseAuthentication } from '@capacitor-firebase/authentication';
import {
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithCredential,
  signInWithPopup,
  signOut
} from 'firebase/auth';
import { getServices, isNative } from './firebase.js';
import { firebaseConfig } from '../firebase-config.js';
import { clientProject, tokenClaims } from '../domain/token.js';

/**
 * auth/invalid-credential não diz o motivo. Junta a resposta do servidor e,
 * se o ID de cliente for de outro projeto, avisa qual é.
 */
function explainDesktopError(error, idToken) {
  if (error?.code !== 'auth/invalid-credential') return error;
  const server = error.customData?._serverResponse?.error?.message ?? '';
  const claims = tokenClaims(idToken);
  const foreign = claims && clientProject(claims.aud) !== firebaseConfig.messagingSenderId;
  const explained = new Error(`desktop-invalid-credential|${server}|${claims?.aud ?? ''}|${foreign}`);
  explained.code = 'desktop-invalid-credential';
  return explained;
}

/** Chama o callback com o usuário da sessão salva (ou null) e a cada mudança. */
export function observeSession(callback) {
  return onAuthStateChanged(getServices().auth, callback);
}

export function currentUser() {
  return getServices().auth.currentUser;
}

export async function signInWithGoogle() {
  const { auth } = getServices();
  if (window.exodusDesktop) {
    // Windows: o login abre no navegador do sistema e devolve o token.
    const { idToken, accessToken } = await window.exodusDesktop.googleSignIn();
    try {
      await signInWithCredential(auth, GoogleAuthProvider.credential(idToken, accessToken));
    } catch (error) {
      throw explainDesktopError(error, idToken);
    }
    return;
  }
  if (!isNative) {
    // Apenas para testar no navegador do computador.
    await signInWithPopup(auth, new GoogleAuthProvider());
    return;
  }
  // O Google bloqueia login dentro de WebView, por isso usamos a tela nativa
  // e repassamos o token para o SDK do Firebase.
  const result = await FirebaseAuthentication.signInWithGoogle();
  const idToken = result.credential?.idToken;
  if (!idToken) throw new Error('O Google não retornou o token de acesso.');
  await signInWithCredential(auth, GoogleAuthProvider.credential(idToken));
}

export async function logout() {
  if (isNative) {
    // Faz o Google perguntar a conta novamente no próximo login.
    await FirebaseAuthentication.signOut().catch(console.warn);
  }
  await signOut(getServices().auth);
}

/** Texto para o usuário, ou null quando ele apenas cancelou o login. */
export function describeSignInError(error) {
  const text = `${error?.code ?? ''} ${error?.message ?? ''}`.toLowerCase();
  if (/cancel|popup-closed-by-user|12501/.test(text)) return null;
  if (error?.code === 'desktop-invalid-credential') {
    const [, server, aud, foreign] = error.message.split('|');
    const hint = foreign === 'true'
      ? ' O ID de cliente é de outro projeto do Google Cloud: crie o cliente OAuth de computador no projeto do Firebase (exodus-app-7c6a2).'
      : '';
    return `O Firebase recusou o login do PC.${hint} (${server || 'sem detalhe'}; cliente ${aud})`;
  }
  if (/invalid_client/.test(text)) {
    return 'O Google recusou o ID ou o segredo do cliente OAuth do PC. Confira se os dois secrets são do mesmo cliente (tipo "Aplicativo para computador") e gere o instalador de novo.';
  }
  if (/desktop-not-configured/.test(text)) {
    return 'Login do PC não configurado: faltam o ID e o segredo do cliente OAuth (veja o README).';
  }
  if (/timeout/.test(text)) return 'O login demorou demais. Tente de novo.';
  if (/network/.test(text)) return 'Sem conexão. Verifique a internet e tente de novo.';
  if (/(^|\D)10(\D|$)|developer_error/.test(text)) {
    return 'Login não configurado para este APK. Confira a impressão SHA-1 no Firebase (erro 10).';
  }
  return `Não foi possível entrar. (${error?.code || error?.message || 'erro desconhecido'})`;
}
