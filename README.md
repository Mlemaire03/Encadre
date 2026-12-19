# Encadré. — configurateur d'encadrement

Site statique : aucun build, aucune dépendance. Les fichiers se servent tels quels.

## Mettre en ligne (GitHub puis Vercel)

1. Créer un dépôt GitHub (par exemple `encadre`) et y déposer tout le contenu de ce dossier (`index.html`, `css/`, `js/`, `catalogue/`, `tissus/`).
2. Sur vercel.com : **Add New > Project**, importer le dépôt.
3. Réglages : *Framework Preset* = **Other**, laisser vide la commande de build et le dossier de sortie. **Deploy**.

Chaque modification poussée sur GitHub redéploie le site toute seule.

## Mettre à jour les tissus depuis Google Sheets

Le site lit une feuille Google publiée en CSV. Modifier la feuille suffit : pas besoin de toucher au code.

### 1. Créer la feuille

Un onglet **tissus** (obligatoire), un onglet **cadres** (facultatif). Les colonnes sont celles des fichiers `catalogue/tissus.csv` et `catalogue/cadres.csv`, à importer comme point de départ.

Onglet `tissus`

| colonne | rôle |
|---|---|
| `id` | identifiant court, sans espace (`lin-naturel`). Généré à partir du nom si vide. |
| `nom` | nom affiché |
| `collection` | regroupe les tissus ; des filtres apparaissent s'il y en a au moins deux |
| `image` | chemin de la photo du tissu, voir « Les images » |
| `largeur_reelle_cm` | largeur réelle, en cm, de toute la photo, d'un bord à l'autre (mesurée à la règle) ; sert à afficher le motif à l'échelle |
| `disponible` | `oui` ou `non` : un tissu `non` disparaît du site |
| `ordre` | ordre d'affichage (1, 2, 3…) |

Onglet `cadres`

| colonne | rôle |
|---|---|
| `id`, `nom` | comme ci-dessus |
| `finition` | `noir` ou `chene` ; toute autre valeur utilise la couleur de la colonne suivante |
| `couleur` | code hexadécimal (`#f3f0ea`) pour une finition autre que noir ou chêne |
| `profil_cm` | largeur du profil proposée par défaut (modifiable ensuite dans le configurateur) |
| `disponible`, `ordre` | comme ci-dessus |

### 2. Publier la feuille

Dans Google Sheets : **Fichier > Partager > Publier sur le web**, choisir l'onglet `tissus`, format **Valeurs séparées par des virgules (.csv)**, **Publier**. Copier le lien. Recommencer pour l'onglet `cadres`.

### 3. Brancher le site

Coller les liens dans `js/config.js` (`tissusCsv` et `cadresCsv`), puis pousser sur GitHub.

Google met environ cinq minutes à répercuter une modification. Si la feuille est injoignable, le site affiche le dernier catalogue mémorisé sur l'appareil, puis les fichiers du dossier `catalogue/`.

## Les images de tissus

- Le plus simple : déposer les photos dans le dossier `tissus/` du dépôt et écrire `tissus/nom-du-fichier.jpg` dans la colonne `image`.
- Une adresse complète (`https://…`) fonctionne si l'hébergeur autorise l'affichage depuis un autre site (en-tête CORS). C'est le cas de `raw.githubusercontent.com` et de Cloudinary. Les liens de partage Google Drive ne conviennent pas.
- Photo non recadrée, JPEG, environ 1100 px de large, moins de 300 Ko. La largeur réelle (`largeur_reelle_cm`) est celle de toute la photo, d'un bord à l'autre.

## Vérifier ce que le site a chargé

Ajouter `#admin` à l'adresse (par exemple `https://monsite.vercel.app/#admin`) : une ligne sous les tissus indique si le catalogue vient de la feuille, de la mémoire de l'appareil ou des fichiers du site.

## Fiche de production et aperçu

- **Télécharger l'aperçu** : image PNG du cadre.
- **Fiche de production** : fenêtre récapitulative (dimensions, tissu, positions des ouvertures mesurées depuis le bord du passe-partout), à imprimer ou à télécharger.

## Logo et typographie

- Logo : `assets/logo-encadre.png` (fond transparent), favicon : `assets/favicon.png`.
- Typographie : Courier Prime, fichiers hébergés dans `assets/fonts/` (licence SIL OFL), donc aucune dépendance à Google Fonts.
