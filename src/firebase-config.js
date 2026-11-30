// Cole aqui o "firebaseConfig" do seu app Web no console do Firebase
// (Configurações do projeto > Seus apps > Web).
// Esses valores identificam o projeto e não são senhas: a proteção dos dados
// é feita pelo login e pelo arquivo firestore.rules.
export const firebaseConfig = {
  apiKey: 'COLE_AQUI',
  authDomain: 'COLE_AQUI',
  projectId: 'COLE_AQUI',
  storageBucket: 'COLE_AQUI',
  messagingSenderId: 'COLE_AQUI',
  appId: 'COLE_AQUI'
};

export const isConfigured = Object.values(firebaseConfig)
  .every(value => value && !value.startsWith('COLE_'));
