/* Réglages du site Encadré.
   Pour brancher le catalogue sur Google Sheets :
   Fichier > Partager > Publier sur le web > choisir l'onglet > format « CSV » > Publier,
   puis coller le lien obtenu ci-dessous (un lien par onglet).
   Laisser vide pour utiliser les fichiers du dépôt (fichiers tissus.csv et cadres.csv). */
window.ENCADRE_CONFIG = {
  tissusCsv: '',
  cadresCsv: '',

  /* Repli : fichiers livrés avec le site (utilisés si le lien Google est vide ou injoignable). */
  tissusLocal: 'tissus.csv',
  cadresLocal: 'cadres.csv',

  /* Envoi des créations pendant la phase de test.
     true = le bouton « Envoyer ma création » apparaît (nécessite le dossier api/ et le stockage Blob sur Vercel).
     false = le bouton est masqué. */
  collecte: true
};
