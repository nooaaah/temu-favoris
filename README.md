# Temu Favoris

Extension de navigateur (Chrome & Firefox) qui ajoute une vraie liste de favoris/souhaits sur Temu — une fonctionnalité que le site ne propose pas nativement (seulement un panier).

## Fonctionnalités

- ❤️ Un cœur apparaît sur chaque carte produit (accueil, recherche, catégories) pour l'ajouter aux favoris en un clic
- 🛍️ Sur une fiche produit, un bouton permet d'ajouter/retirer l'article en cours de consultation, et indique s'il est déjà dans la liste
- 📋 Liste de favoris consultable directement sur la page (titre, prix, photo, lien), ou via l'icône de l'extension
- 🔒 Toutes les données sont stockées localement (`chrome.storage.local`) — rien n'est envoyé à un serveur externe

## Installation

### Chrome / navigateurs Chromium (Edge, Brave...)

1. Télécharge ou clone ce repo
2. Ouvre `chrome://extensions`
3. Active le **Mode développeur** (en haut à droite)
4. Clique sur **Charger l'extension non empaquetée**
5. Sélectionne le dossier du projet

### Firefox

1. Ouvre `about:debugging#/runtime/this-firefox`
2. Clique sur **Charger un module complémentaire temporaire**
3. Sélectionne le fichier `manifest.json` du projet

> Le chargement Firefox est temporaire (il disparaît à la fermeture du navigateur), c'est normal pour du développement local.

## Utilisation

Le bouton flottant en bas à droite change de comportement selon la page :

- **Sur une fiche produit** : affiche "♡ Favoris" → ajoute/retire ce produit (devient "♥ Ajouté")
- **Sur les autres pages** (accueil, recherche, panier...) : affiche "🛍 Mes favoris (N)" → ouvre/ferme le panneau listant tes favoris

Un petit cœur apparaît aussi directement sur chaque carte produit dans les grilles, pour ajouter sans ouvrir la fiche.

## Architecture technique

| Fichier | Rôle |
|---|---|
| `manifest.json` | Déclaration de l'extension (Manifest V3, compatible Chrome & Firefox) |
| `content.js` | Injecté sur les pages Temu : détection des cartes produits, gestion des favoris, panneau in-page |
| `content.css` | Styles du bouton flottant, des cœurs et du panneau |
| `popup.html` / `popup.js` / `popup.css` | Interface accessible via l'icône de la barre d'outils |

La détection des produits se base en priorité sur les attributs `data-tooltip="goodContainer-{id}"` que Temu utilise sur la plupart de ses cartes (plus fiable que les classes CSS, générées aléatoirement), avec un repli sur les liens `<a href>` classiques pour les pages qui en ont.

## Limites connues

- Certains blocs publicitaires tiers (iframes cross-origin) ne peuvent pas être modifiés par l'extension, pour des raisons de sécurité du navigateur — ce n'est pas un bug corrigeable côté extension.
- La structure HTML de Temu peut évoluer ; si des cœurs ou des informations (prix, image, titre) cessent de s'afficher correctement sur un type de carte particulier, ouvre une issue avec une capture du HTML concerné (clic droit → Inspecter → Copy outerHTML).

## Contribuer

Les issues et pull requests sont bienvenues. Pour signaler un bug, le plus utile est une capture d'écran du problème *et* le HTML de l'élément concerné (clic droit → Inspecter → Copy outerHTML).

## Licence

MIT — voir [LICENSE](LICENSE)

---

*Extension non affiliée, non sponsorisée et non approuvée par Temu.*
