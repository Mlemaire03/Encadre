/* Réglages du site Encadré.
   Pour brancher le catalogue sur Google Sheets :
   Fichier > Partager > Publier sur le web > choisir l'onglet > format « CSV » > Publier,
   puis coller le lien obtenu ci-dessous (un lien par onglet).
   Laisser vide pour utiliser les fichiers du dossier « catalogue ». */
window.ENCADRE_CONFIG = {
  tissusCsv: '',
  cadresCsv: '',

  /* Repli : fichiers livrés avec le site (utilisés si le lien Google est vide ou injoignable). */
  tissusLocal: 'catalogue/tissus.csv',
  cadresLocal: 'catalogue/cadres.csv'
};
