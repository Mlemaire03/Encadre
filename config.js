/* Réglages du site Encadré.
   Pour brancher le catalogue sur Google Sheets :
   Fichier > Partager > Publier sur le web > choisir l'onglet > format « CSV » > Publier,
   puis coller le lien obtenu ci-dessous (un lien par onglet).
   Laisser vide pour utiliser les fichiers du dépôt (fichiers tissus.csv et cadres.csv). */
window.ENCADRE_CONFIG = {
  tissusCsv: '',
  cadresCsv: '',

  /* Repli : fichiers livrés avec le site (utilisés si le lien Google est vide ou injoignable). */
  tissusLocal: 'https://docs.google.com/spreadsheets/d/e/2PACX-1vRXnRc25orWSVurDOPW59bXdlRSSaGFHVgPLAcH4Llyf-YbV8EIQI-fIBHSqhtU1g/pub?gid=1009997260&single=true&output=csv',
  cadresLocal: 'https://docs.google.com/spreadsheets/d/e/2PACX-1vRXnRc25orWSVurDOPW59bXdlRSSaGFHVgPLAcH4Llyf-YbV8EIQI-fIBHSqhtU1g/pub?gid=1690854233&single=true&output=csv',
  optionsLocal: 'https://docs.google.com/spreadsheets/d/e/2PACX-1vRXnRc25orWSVurDOPW59bXdlRSSaGFHVgPLAcH4Llyf-YbV8EIQI-fIBHSqhtU1g/pub?gid=1567899875&single=true&output=csv',

  /* Envoi des créations pendant la phase de test.
     true = le bouton « Envoyer ma création » apparaît (nécessite le dossier api/ et le stockage Blob sur Vercel).
     false = le bouton est masqué. */
  collecte: true
};
