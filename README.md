# 🐧 MMI Linux Quest

Un jeu sérieux pour apprendre les commandes principales de **Linux** dans un
**terminal virtuel**, sur le thème du **BUT MMI** (Métiers du Multimédia et de
l'Internet).

L'étudiant incarne un étudiant de première année qui découvre le serveur Linux
de son IUT pour réaliser sa **SAÉ 105 — Produire un site web** : navigation
dans l'arborescence, manipulation de fichiers, droits, `sudo`, installation
d'un serveur web Apache, mise en ligne d'une page HTML...

## 🎮 Jouer

Le jeu est 100 % statique (HTML/CSS/JavaScript, sans framework ni build) :

- **En ligne** : via GitHub Pages (voir « Mise en production » ci-dessous)
- **En local** : ouvrir simplement `index.html` dans un navigateur

## 📖 Principe du jeu

- Les **consignes sont des fichiers texte** dans le terminal virtuel : le
  joueur les affiche avec `cat` (par exemple `cat missions/mission_01.txt`)
  puis tape les commandes correspondantes.
- **18 missions progressives** (~3 à 4 heures de jeu au total) :

| # | Mission | Notions |
|---|---------|---------|
| 1 | Premiers pas | `pwd`, `ls` |
| 2 | Se déplacer | `cd`, `ls -a`, `cat`, fichiers cachés |
| 3 | Créer son espace projet | `mkdir`, `touch` |
| 4 | Ranger ses fichiers | `mv`, `cp`, renommage |
| 5 | Faire le ménage | `rm`, `rmdir`, `rm -r` |
| 6 | Écrire dans des fichiers | `echo`, redirections `>` et `>>` |
| 7 | Chercher dans les contenus | `grep -r` |
| 8 | Droits et exécution | `ls -l`, `chmod +x`, `./script.sh` |
| 9 | Devenir administrateur | `sudo`, `apt update`, `apt install` |
| 10 | Serveur web (panne à diagnostiquer) | `systemctl start/stop/status`, `curl`, port 80 occupé |
| 11 | Publier sa page | `sudo nano`, HTML dans `/var/www/html` |
| 12 | Analyser des fichiers | `head`, `tail`, `wc`, pipes `\|` |
| 13 | Retrouver ses fichiers | `find -name`, jokers `*` |
| 14 | Rédiger avec l'éditeur | `nano` (création et édition), vérification avec `cat` |
| 15 | Droits numériques | `chmod 600/644/755`, lecture de `ls -l` |
| 16 | Configuration du serveur | `grep` dans `/etc/apache2/apache2.conf`, DocumentRoot |
| 17 | Site multi-pages | seconde page dans `/var/www/html`, `curl localhost/...` |
| 18 | Validation finale | révision : `chmod` + `sudo` + exécution |

- **Jamais la réponse, toujours de l'aide** : la commande `indice` donne
  jusqu'à 3 indices progressifs par mission, les messages d'erreur orientent
  le joueur, `man <commande>` explique chaque commande — mais la solution
  exacte n'est jamais donnée.
- **Identification en début de session** : l'étudiant saisit son prénom et
  son nom au démarrage. Sa partie est **enregistrée à son nom** dans le
  navigateur (`localStorage`) : **plusieurs étudiants peuvent se succéder
  sur le même poste**, chacun retrouve sa propre progression. L'écran
  d'accueil liste les parties déjà présentes sur le poste (reprise en un
  clic), et le bouton « 👤 changer d'étudiant » (ou les commandes `exit` /
  `logout` / `deconnexion`) sauvegarde la session et rend la main à
  l'étudiant suivant. `reset --confirm` réinitialise uniquement la partie
  de l'étudiant connecté.
- À la fin : un certificat s'affiche dans le terminal, puis une pop-up
  propose de générer un **certificat PDF téléchargeable au nom de
  l'étudiant identifié** (généré côté navigateur avec jsPDF, embarqué dans
  le dépôt). Première page : le certificat avec les logos de part et d'autre
  du titre, la date, la durée du parcours et les indices utilisés — suivi de
  **l'historique complet des commandes saisies** pendant la partie. La
  commande `certificat` permet de le régénérer à tout moment après la fin.
- **Changement de poste ?** Chaque certificat ou attestation PDF contient la
  sauvegarde complète de la partie (invisible, dans les propriétés du PDF).
  Sur un autre poste, le bouton « 📂 Reprendre ma partie depuis un
  certificat PDF » de l'écran d'accueil la recharge : missions, fichiers,
  Quête IA et historique. Une partie déjà présente sur le poste et plus
  avancée n'est jamais écrasée.
- **Séance finie avant la fin du jeu ?** Le certificat peut être édité **à
  tout moment** via le bouton « 📜 certificat » de la barre du bas (ou la
  commande `certificat`) : le document devient une « Attestation de
  parcours » portant la mention **« NON TERMINÉ »** (filigrane + statut),
  avec le nombre de missions réussies (ex. 7/18) et l'historique des
  commandes déjà saisies. L'étudiant garde ainsi une trace de sa séance et
  pourra reprendre sa partie plus tard (sauvegarde automatique).

### Commandes du jeu (hors Linux)

| Commande | Effet |
|----------|-------|
| `aide` / `help` | liste des commandes disponibles |
| `mission` | rappelle la mission en cours |
| `indice` | un coup de pouce (progressif, jamais la réponse) |
| `progression` | avancement, temps de jeu, indices utilisés |
| `certificat` | télécharge le certificat PDF (mention « Non terminé » avant la fin) |
| `quete-ia` | après les 18 missions : lance la Quête IA (4 défis générés par une IA) |
| `quete-ia --nouvelle` | abandonne la quête IA en cours et en génère une autre |
| `verifier` | Quête IA : objectifs du défi en cours, remplis (✔) ou à faire (✘) |
| bouton « 🔄 Nouvelle quête » | après les 18 missions : abandonne la quête IA en cours et en demande une autre (après confirmation) |
| `exit` / `logout` / `deconnexion` | sauvegarde la session et change d'étudiant |
| `reset --confirm` | recommence la partie de l'étudiant connecté |

**Mémo des commandes** : le bouton « 📋 Commandes » de la barre du haut ouvre
une fenêtre qui liste les 22 commandes Linux du jeu (rôle, options et
formes), sans dire laquelle utiliser pour chaque mission.
Le bouton « 🌳 Arborescence » ouvre un schéma de l'arborescence Linux
(`assets/arborescence_linux.jpg`) : racine, dossiers système, dossier
personnel `/home/etudiant` et site web Apache dans `/var/www/html`.

Le terminal gère aussi : **historique** (flèches ↑↓), **complétion Tab**
(commandes et chemins), `Ctrl+L` (effacer), les **pipes** (`cat x | wc -l`)
et les **redirections** (`>`, `>>`).

**Copier-coller désactivé** : coller (Ctrl+V, clic droit, glisser-déposer)
est refusé dans la ligne de commande et dans l'éditeur, et le texte du
terminal n'est pas sélectionnable. Les étudiants tapent eux-mêmes chaque
commande (les champs prénom / nom de l'accueil restent libres).

## 🤖 La Quête IA (certifiée une fois ses 4 défis réussis)

Une fois les 18 missions terminées, la commande `quete-ia` demande à une
IA de générer **4 défis** sur les notions vues, dans la même interface :
consignes à lire dans `~/missions/quete_ia_N.txt`, `indice`, `mission`,
`progression`, validation automatique après chaque commande.

- **Défis contrôlés avant d'être proposés** : l'IA renvoie des défis
  structurés (fichiers à préparer, conditions de réussite, solution). Le
  jeu vérifie leur format et les chemins utilisés (`~/quete_ia` et des
  pages `defi_N.html` dans `/var/www/html`, jamais les pages de
  l'étudiant). Il refuse toute consigne qui nomme une commande et remplace
  un indice fautif par un indice générique. Surtout, il **rejoue la
  solution** dans une copie invisible du terminal : il ne garde que les
  défis faisables avec les commandes simulées et pas déjà réussis
  d'avance. La solution n'est ensuite ni affichée ni sauvegardée.
- **Numérotation** : le défi N travaille toujours dans `~/quete_ia/defi_N`
  (et `/var/www/html/defi_N.html`), même si l'IA a écarté un de ses défis.
- **`verifier`** : liste les objectifs du défi en cours (✔ rempli / ✘ à
  faire), sans dévoiler la commande attendue ni les droits à calculer.
- **Cohérence consigne / vérifications** : un défi est écarté si une de ses
  vérifications porte sur un fichier ou un dossier que la consigne ne nomme
  pas (et que le défi ne prépare pas). Quand une vérification exige une
  commande, les commandes équivalentes comptent aussi (`ls` / `tree`,
  `apt` / `apt-get`, `systemctl` / `service`).
- **Défis de secours** : si l'IA est injoignable ou propose trop peu de
  défis valides, des défis préparés à l'avance complètent la quête.
- **Certificat** : après les 18 missions, le certificat est délivré. La
  Quête IA y figure dans un encadré et une ligne « Quête IA » :
  - tant que ses 4 défis ne sont pas tous réussis (quête non commencée ou
    en cours), elle est indiquée **NON CERTIFIÉE** : seules les 18
    missions sont certifiées ;
  - quand les 4 défis sont réussis, **tout est certifié** : la phrase de
    certification mentionne la Quête IA et l'encadré passe à
    « Quête IA — CERTIFIÉE ». Une quête réussie reste certifiée même si
    l'étudiant en relance une autre ensuite (`quete-ia --nouvelle`).

  Un séparateur marque le début de la Quête IA dans l'historique des
  commandes.
- **Appel à l'IA, sans clé dans le dépôt** : comme Code Coach (dépôt
  CCJS), la page appelle le Cloudflare Worker
  `round-lake-72da.nicolas-maurin1.workers.dev`. C'est lui qui détient les
  clés en secret et essaie **Mammouth AI d'abord, puis Claude** si
  Mammouth refuse. Le worker n'accepte que les pages servies depuis
  `https://nico3807.github.io` : en local (fichier ou localhost), la quête
  bascule donc sur les défis de secours.
- Une nouvelle quête ne peut être demandée qu'**une fois par minute** et
  par étudiant, pour limiter les coûts.

## 🚀 Mise en production sur GitHub Pages

Aucune compilation nécessaire. Deux options :

1. **Via GitHub Actions** (recommandé, déjà configuré) : dans
   *Settings → Pages*, choisir **Source : GitHub Actions**. Le workflow
   `.github/workflows/deploy-pages.yml` publie le site à chaque push sur
   `main`.
2. **Depuis une branche** : dans *Settings → Pages*, choisir
   **Deploy from a branch** → `main` → `/ (root)`.

## 🧪 Tests

Un test automatique rejoue une partie complète (les 18 missions, plus les cas
d'erreur pédagogiques) :

```bash
node tests/playthrough.js
```

## 🏗️ Architecture (pour faire évoluer le jeu)

```
index.html          page unique du jeu
css/style.css       thème « terminal rétro »
assets/             logos utilisés sur le certificat PDF
js/vfs.js           système de fichiers virtuel (arborescence, droits, propriétaires)
js/commands.js      interpréteur : parsing, pipes, redirections, sudo + toutes les commandes
js/missions.js      ⭐ les 18 missions : consignes, indices, validation
js/game.js          moteur : cycle des missions, sauvegarde, certificat
js/quete-ia.js      Quête IA : demande à l'IA, contrôle et rejeu des défis, défis de secours
js/terminal.js      interface navigateur : saisie, historique, Tab, éditeur nano, appel à l'IA
js/certificate.js   génération du certificat PDF (logos + historique des commandes)
js/vendor/          jsPDF (bibliothèque embarquée, licence MIT)
tests/playthrough.js  partie complète automatisée (Node.js), Quête IA comprise (IA simulée)
tests/fixtures/     exemple de réponse réelle de l'IA, rejoué par les tests
docs/GUIDE_ENSEIGNANT.md  déroulé conseillé + solutions (à ne pas diffuser !)
```

### Logos du certificat

Le certificat PDF utilise deux images placées de part et d'autre du titre :

- `assets/logo_UM_hack26.png` (gauche) — **à remplacer par le logo officiel
  Université de Montpellier / IUT Béziers** : il suffit d'écraser ce fichier
  (même nom) dans le dépôt, aucun changement de code n'est nécessaire.
- `assets/logo_mmi.jpg` (droite) — logo MMI Béziers.

### Ajouter une mission

Le jeu est conçu pour être évolutif : tout se passe dans `js/missions.js`.
Ajouter un objet dans le tableau `missions` avec :

- `titre`, `fichier` (chemin du fichier de consignes dans le jeu), `texte`
  (les consignes affichées par `cat`) ;
- `indices` : 3 indices progressifs (guider sans donner la réponse !) ;
- `setup(ctx)` : prépare les fichiers nécessaires (`ctx.fs`) au démarrage de
  la mission ;
- `check(ctx)` : retourne `true` quand la mission est réussie (appelée après
  chaque commande — `ctx.fs`, `ctx.state`, `ctx.cwd` disponibles) ;
- `bravo` : message de félicitations.

### Ajouter une commande Linux

Dans `js/commands.js`, ajouter une entrée à `COMMANDS` :

```js
ma_commande: {
  desc: 'description courte (affichée par « aide »)',
  usage: 'ma_commande <argument>',
  man: 'texte détaillé pour « man ma_commande »',
  run(ctx, args) { ctx.sink.line('résultat'); },
},
```

Puis compléter `tests/playthrough.js` et vérifier que tout reste vert.

## 📚 Contexte pédagogique

Jeu conçu pour la ressource « Système d'information » / culture numérique du
**BUT MMI** : il couvre les commandes essentielles attendues d'un étudiant
(navigation, fichiers, droits, paquets, services) en les mettant en scène
dans un scénario de production web réaliste, du premier `pwd` jusqu'au
déploiement d'une page sur Apache.
