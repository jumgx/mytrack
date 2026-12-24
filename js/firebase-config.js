// Configuration Firebase pour l'historique personnel (une fois par projet Firebase).
// Console Firebase → Paramètres du projet → Vos applications → Application Web → « Configuration ».
// Ces valeurs ne sont pas secrètes : la protection des données vient des règles
// de sécurité Firestore (voir README). Laisser apiKey vide = historique local seulement.
const prod = {
  apiKey: "AIzaSyCYs0JmFsPB9lgpnkpCNwfEG_-tE1FOfMs",
  authDomain: "mytrack-3c062.firebaseapp.com",
  projectId: "mytrack-3c062",
  appId: "1:949935382559:web:a694af265324c511e1752a",
};

// Préprod (preprod.mytrackeditions.com) : un projet Firebase à part, pour que les essais ne touchent jamais les cartes
// des utilisateurs ni les compteurs. Tant que apiKey est vide, la préprod garde les cartes dans le navigateur.
const preprod = { apiKey: "", authDomain: "", projectId: "", appId: "" };

export const isPreprod = /^preprod\./.test(location.hostname);
export const firebaseConfig = isPreprod ? preprod : prod;

// Version du SDK Firebase chargée depuis le CDN de Google
export const FIREBASE_VERSION = "13.5.1";
