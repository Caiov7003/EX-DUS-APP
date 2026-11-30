// Cole aqui o "firebaseConfig" do seu app Web no console do Firebase
// (Configurações do projeto > Seus apps > Web).
// Esses valores identificam o projeto e não são senhas: a proteção dos dados
// é feita pelo login e pelo arquivo firestore.rules.
export const firebaseConfig = {
  apiKey: 'AIzaSyCYcjuy4eIDI3fkI__is5tVTwvizMbIrdc',
  authDomain: 'exodus-app-7c6a2.firebaseapp.com',
  projectId: 'exodus-app-7c6a2',
  storageBucket: 'exodus-app-7c6a2.firebasestorage.app',
  messagingSenderId: '1072621251820',
  appId: '1:1072621251820:web:f3133f4136468bfd23c9c9'
};

export const isConfigured = Object.values(firebaseConfig)
  .every(value => value && !value.startsWith('COLE_'));
