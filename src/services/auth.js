import { FirebaseAuthentication } from '@capacitor-firebase/authentication';
import {
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithCredential,
  signInWithPopup,
  signOut
} from 'firebase/auth';
import { getServices, isNative } from './firebase.js';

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
    const idToken = await window.exodusDesktop.googleSignIn();
    await signInWithCredential(auth, GoogleAuthProvider.credential(idToken));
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
