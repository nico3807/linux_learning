# 👩‍🏫 Guide enseignant — MMI Linux Quest

> ⚠️ **Document réservé à l'encadrement** : il contient les solutions
> complètes des 18 missions. Ne pas le diffuser aux étudiants.
> (Un étudiant curieux peut toujours lire le code source du jeu — c'est
> d'ailleurs un excellent signe : le code est ouvert et commenté.)

## Vue d'ensemble

- **Public** : BUT MMI 1re année (aucun prérequis Linux).
- **Durée** : 3 à 4 h — découpable en 2 séances de 2 h (voir ci-dessous).
- **Matériel** : un navigateur par étudiant. Rien à installer.
- **Identification** : chaque étudiant saisit **prénom + nom en début de
  session**. Sa partie est enregistrée à son nom sur le poste : plusieurs
  étudiants (TP en demi-groupes, postes partagés) peuvent se succéder sur
  le même ordinateur sans se marcher dessus. L'écran d'accueil liste les
  parties du poste avec leur avancement : l'étudiant clique sur son nom
  pour reprendre. En fin de passage : bouton « 👤 changer d'étudiant » ou
  commande `exit`.
- **Sauvegarde** : automatique et nominative dans le navigateur
  (`localStorage`). La partie reprend au même endroit **sur le même poste
  et le même navigateur** (un profil réseau/nettoyage des postes efface les
  sauvegardes : faire éditer l'attestation en fin de séance par précaution).
- **Traçabilité** : à tout moment, le bouton « 📜 certificat » (barre du
  bas) génère un PDF : « Attestation de parcours — NON TERMINÉ » en cours
  de jeu, « Certificat de réussite » après la mission 18. Le PDF liste
  **toutes les commandes saisies** : très utile pour évaluer la démarche
  de l'étudiant (essais, erreurs, autonomie).

### Découpage conseillé en 2 séances

| Séance | Missions | Contenu |
|--------|----------|---------|
| 1 (2 h) | 1 → 8 | navigation, fichiers, redirections, recherche, droits |
| 2 (2 h) | 9 → 18 | sudo, apt, Apache, pages web, approfondissements |

En fin de séance 1 : faire générer l'attestation « Non terminé » et
ramasser les PDF (dépôt Moodle par exemple).

### Aides intégrées (à rappeler aux étudiants)

`aide` (liste des commandes) · `mission` (rappel des consignes) ·
`indice` (3 niveaux, jamais la réponse) · `progression` · `man <cmd>` ·
Tab (complétion) · ↑↓ (historique) · `reset --confirm` (tout recommencer).

---

## Solutions mission par mission

Les chemins sont donnés depuis `~` (le jeu accepte les variantes :
chemins absolus, `cd` préalable, etc.).

### Mission 1 — Premiers pas
```bash
cat missions/mission_01.txt
pwd
ls
```
Validation : `pwd` **et** `ls` utilisés.

### Mission 2 — Se déplacer / fichier caché
```bash
cd cours/culture_numerique
ls -a                      # révèle .acces_labo.txt
cat .acces_labo.txt
cd                         # ou cd ~
```
Validation : lecture du fichier caché **et** retour dans `~`.
Blocage fréquent : oubli du `.` au début du nom du fichier.

### Mission 3 — Créer l'espace projet
```bash
mkdir sae105
mkdir sae105/maquettes sae105/contenus
touch sae105/notes.txt
```
(Variante acceptée : `mkdir -p sae105/maquettes` etc.)

### Mission 4 — Ranger (mv / cp)
```bash
mv telechargements/logo.png sae105/maquettes
mv telechargements/banniere.jpg sae105/maquettes
mv telechargements/article.txt sae105/contenus/article_v1.txt
cp telechargements/interview.mp3 sae105/contenus
```
Piège pédagogique : le mp3 doit être **copié** (l'original doit rester).

### Mission 5 — Supprimer
```bash
rm rapport_old.txt
rm capture_temp.tmp
rmdir archives_vides
rm -r ancien_projet
```
`rmdir` sur `ancien_projet` échoue (non vide) : c'est voulu, pour amener
l'option `-r`.

### Mission 6 — Redirections
```bash
echo "Mon slogan" > sae105/contenus/slogan.txt
echo "Deuxième ligne" >> sae105/contenus/slogan.txt
cat sae105/contenus/slogan.txt
```
Validation : fichier d'au moins 2 lignes, usage réel de `>>` **et**
affichage du fichier (`cat`) après la dernière écriture (deux `>`
successifs écrasent : le jeu ne valide pas, c'est le piège).

> Règle commune aux missions 6, 11, 14, 15 et 17 : la vérification
> demandée (`cat`, `curl`, `ls -l`) n'est prise en compte que si elle a
> lieu **après** la dernière modification. Une mission ne se valide donc
> jamais à l'enregistrement dans `nano`.

### Mission 7 — grep
```bash
grep -r CODE cours          # → cours/culture_numerique/serveurs.txt
cat cours/culture_numerique/serveurs.txt
echo "KERNEL-42" > sae105/code_serveur.txt
```
Le code à retrouver est `KERNEL-42` (défini dans `js/missions.js`).

### Mission 8 — Droits et exécution
```bash
ls -l scripts
chmod +x scripts/preparation.sh
./scripts/preparation.sh
```

### Mission 9 — sudo & apt
```bash
sudo apt update
sudo apt install apache2
```
Sans `sudo` : refus. `install` avant `update` : refus (liste périmée).

### Mission 10 — Démarrer le serveur (diagnostic de panne)
Au début de la mission, un serveur **nginx** « laissé par un ancien
stagiaire » occupe déjà le port 80 : Apache refuse de démarrer.
```bash
sudo systemctl start apache2    # → Job for apache2.service failed...
systemctl status apache2        # → failed : Address already in use (port 80)
curl localhost                  # → « Welcome to nginx! » : le coupable
systemctl status nginx          # (facultatif) nginx est actif
sudo systemctl stop nginx
sudo systemctl start apache2
systemctl status apache2        # → active (running)
curl localhost                  # → page par défaut d'Apache
```
Validation : Apache actif, **état vérifié** (`status` affichant
`active (running)`) **et** page d'Apache récupérée avec `curl`.
Démarche visée : lire un message d'erreur, consulter l'état d'un service,
comprendre qu'un port ne sert qu'un seul serveur à la fois.

### Mission 11 — Page web personnelle
```bash
sudo nano /var/www/html/index.html
# → remplacer le contenu, avec au minimum : <h1>Portfolio MMI</h1>
# → Enregistrer (Ctrl+O), Quitter (Ctrl+X)
curl localhost
```
Validation : la page contient `<h1>` et « MMI », n'est plus la page par
défaut, et a été re-testée avec `curl`. `nano` sans `sudo` ouvre en
lecture seule : c'est le piège.

### Mission 12 — head, tail, wc
```bash
head -n 5 sae105/stats_visites.txt
tail -n 3 sae105/stats_visites.txt
wc -l sae105/stats_visites.txt
```
Validation : usage des trois commandes. Bonus à montrer :
`cat sae105/stats_visites.txt | wc -l`.

### Mission 13 — find
```bash
find projet_v2 -name "*.png"
mv projet_v2/exports/hd/logo_final.png sae105/maquettes
```

### Mission 14 — nano (local)
```bash
nano sae105/contenus/bio.txt
# → au moins 3 lignes non vides, dont le mot MMI quelque part
cat sae105/contenus/bio.txt
```
Validation : bio conforme **et** affichée avec `cat` après le dernier
enregistrement.

### Mission 15 — Droits numériques
```bash
chmod 600 sae105/notes_jury.txt
chmod 755 scripts/partage.sh
ls -l sae105 scripts
```
Validation : droits 600 et 755 **et** contrôlés avec `ls -l` après les
`chmod`. Les consignes ne donnent plus les chiffres : l'étudiant les
calcule avec le tableau r=4, w=2, x=1.

### Mission 16 — Configuration Apache
```bash
grep DocumentRoot /etc/apache2/apache2.conf
echo "/var/www/html" > sae105/docroot.txt
```

### Mission 17 — Page équipe
```bash
sudo nano /var/www/html/equipe.html
# → au minimum : <h2>L'équipe MMI</h2>
curl localhost/equipe.html
```
`curl` sur un nom de fichier erroné renvoie une 404 pédagogique.
Validation : la page contient `<h2>` **et** a été récupérée avec `curl`
après le dernier enregistrement (idem mission 11 pour l'accueil).

### Mission 18 — Validation finale (révision)
```bash
chmod +x scripts/validation_finale.sh
sudo ./scripts/validation_finale.sh
```
→ certificat dans le terminal + pop-up du certificat PDF.

### Après la mission 18 — La Quête IA (certifiée si les 4 défis sont réussis)
Commande `quete-ia` : une IA génère 4 défis sur les notions des 18
missions (thème tiré au hasard). Les défis changent d'un étudiant à
l'autre : **il n'y a donc pas de solution type** à donner. Pour aider un
étudiant, partir de la consigne (`mission`) et des indices (`indice`).

- Chaque défi a été **rejoué automatiquement** avant d'être proposé : il
  est forcément faisable avec les commandes du jeu.
- Un étudiant bloqué sur un défi IA tape **`verifier`** : chaque objectif
  s'affiche avec ✔ (rempli) ou ✘ (à faire), par exemple « ✘ le fichier
  ~/quete_ia/defi_1/clients/cafe_lumiere/brief.txt existe ». La commande
  attendue et les droits numériques ne sont jamais dévoilés.
- Le défi N travaille toujours dans `~/quete_ia/defi_N`.
- Un défi dont une vérification porte sur un fichier ou un dossier absent de
  la consigne est écarté avant d'être proposé. Pour « afficher un dossier »,
  `ls` et `tree` sont acceptés indifféremment.
- Si l'IA est injoignable (réseau, quota), 4 **défis de secours** fixes
  sont proposés à la place : la note cachée (fichiers cachés +
  redirection), le dossier de presse (`chmod 600` / `755` + `ls -l`), le
  tri des médias (`mkdir`, `mv`, `rm -r`), la panne de la page actualités
  (`sudo systemctl start apache2`, `sudo nano /var/www/html/actus.html`,
  `curl localhost/actus.html`).
- **Certification** :
  - 18 missions terminées, Quête IA non commencée ou incomplète : le
    certificat est délivré pour les 18 missions, la Quête IA y figure
    comme **NON CERTIFIÉE** (avec le nombre de défis réussis) ;
  - 18 missions + 4 défis réussis : **tout est certifié** (phrase de
    certification, ligne « Quête IA : Certifiée », encadré vert). Les
    défis de secours comptent comme les défis générés par l'IA.
  - Un séparateur indique où la Quête IA commence dans l'historique.
- Une nouvelle quête au plus **une fois par minute** et par étudiant
  (`quete-ia --nouvelle` pour abandonner la quête en cours).
- L'IA est appelée via le Cloudflare Worker de Code Coach (dépôt CCJS) :
  Mammouth AI d'abord, puis Claude. Les clés restent dans Cloudflare,
  jamais dans ce dépôt public.

---

## Points de vigilance en salle

- **Rien ne sort du navigateur** : aucune vraie commande n'est exécutée,
  aucun risque pour les postes.
- **Mémo des commandes** : le bouton « 📋 Commandes » (barre du haut) liste
  les 22 commandes du jeu avec leur rôle et leurs options, sans indiquer
  la mission où les utiliser (ni nginx, ni les droits 600 / 755).
- **Arborescence Linux** : le bouton « 🌳 Arborescence » (barre du haut)
  affiche le schéma de l'arborescence (`assets/arborescence_linux.jpg`,
  à remplacer par une autre image du même nom si besoin).
- **Changement de poste** : faire télécharger le certificat ou l'attestation
  PDF en fin de séance. Il contient la sauvegarde de la partie : sur un autre
  poste, l'étudiant clique sur « 📂 Reprendre ma partie depuis un certificat
  PDF » dans l'écran d'accueil. Les PDF produits avant la mise à jour de
  décembre 2026 ne contiennent pas cette sauvegarde. La sauvegarde est
  protégée contre les erreurs (PDF abîmé), pas contre une falsification
  volontaire : l'historique des commandes reste la trace de référence.
- **Quête IA bloquée** (défi mal compris, IA décevante) : le bouton
  « 🔄 Nouvelle quête » (barre du haut, après les 18 missions) en génère
  une autre après confirmation, au plus une fois par minute.
- **Copier-coller désactivé** dans le terminal et l'éditeur : les
  étudiants doivent taper chaque commande (un message le rappelle s'ils
  essaient de coller). L'historique (flèches ↑↓) et la complétion Tab
  restent disponibles.
- Un étudiant bloqué doit épuiser ses 3 `indice` avant d'appeler :
  ni les consignes ni les indices ne nomment la commande à utiliser.
  Les indices renvoient vers `aide` (ce que fait chaque commande) et
  `man` (ses options) ; le 3ᵉ décrit la démarche la plus précise.
- Les messages d'erreur contiennent souvent un 💡 : apprendre aux
  étudiants à LIRE les erreurs, c'est l'objectif caché du jeu.
- Le nombre d'indices utilisés figure sur le certificat : il peut servir
  de critère d'autonomie (sans le pénaliser trop — demander de l'aide est
  aussi une compétence).
- `reset --confirm` efface la partie de l'étudiant **connecté** (pas
  celles des autres) : à connaître, à ne pas laisser traîner sur l'écran
  d'un voisin farceur.
- Le certificat PDF est établi au nom saisi à l'identification : faire
  vérifier l'orthographe au démarrage (elle figure sur le document remis).

## Enquête de satisfaction (Moodle)

`docs/enquete_satisfaction_moodle_feedback.xml` : 23 questions sur 5 pages
(utilisation, intérêt et facilité, aide, exercices, améliorations), à importer
dans une activité **Feedback** de Moodle : onglet *Questions* → *Importer des
questions*. Penser à régler l'activité en **anonyme** dans ses paramètres.

## Personnalisation rapide

- **Logos du certificat** : remplacer `assets/logo_UM_hack26.png`
  (gauche) et `assets/logo_mmi.jpg` (droite) — mêmes noms de fichiers,
  aucun code à modifier.
- **Code secret de la mission 7** : constante `SECRET_CODE` en tête de
  `js/missions.js`.
- **Ajouter/modifier des missions** : voir la section « Ajouter une
  mission » du `README.md`.
- Après toute modification : `node tests/playthrough.js` doit rester
  100 % vert (le déploiement GitHub Pages est bloqué sinon).
