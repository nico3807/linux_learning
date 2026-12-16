/* ============================================================
 * MMI Linux Quest — Test de jouabilité complet (Node.js)
 * Simule une partie entière : vérifie que chaque mission se
 * valide avec les bonnes commandes, et que les erreurs
 * pédagogiques s'affichent quand il le faut.
 *
 * Lancer :  node tests/playthrough.js
 * ============================================================ */

const Game = require('../js/game.js');

let outputLog = [];
let editorRequest = null;
let certModalOpened = 0;

const game = new Game.GameEngine({
  print: (text, cls) => outputLog.push(String(text)),
  clear: () => {},
  openEditor: (path, content, writable, user) => { editorRequest = { path, content, writable, user }; },
  onStateChange: () => {},
  onGameFinished: () => { certModalOpened++; },
});

let failures = 0;
let checks = 0;

function assert(cond, label) {
  checks++;
  if (cond) console.log(`  ✔ ${label}`);
  else { failures++; console.error(`  ✘ ÉCHEC : ${label}`); }
}

function run(line) {
  outputLog = [];
  game.execute(line);
  return outputLog.join('');
}

function atMission(n, label) {
  const idx = game.finished ? 19 : game.state.missionIndex + 1;
  assert(idx === n, `${label} (mission courante attendue : ${n}, obtenue : ${idx})`);
}

console.log('— Démarrage du jeu (session nominative) —');
const resumed0 = game.startForPlayer('Nicolas', 'Maurin');
const exportDebut = game.exportSave(); // partie à la mission 1, pour un test de reprise plus bas
assert(resumed0 === false, 'Première connexion : nouvelle partie (pas de reprise)');
atMission(1, 'Le jeu démarre à la mission 1');
assert(game.listPlayers().length === 1 && game.listPlayers()[0].prenom === 'Nicolas',
  'L\'étudiant est enregistré dans l\'annuaire du poste');

console.log('\n— Mission 1 : premiers pas —');
let out = run('certificat');
assert(out.includes('NON TERMINÉ'), 'certificat avant la fin : mention « Non terminé » annoncée');
assert(certModalOpened === 1, 'certificat avant la fin : la pop-up s\'ouvre quand même');
let s0 = game.getStats();
assert(s0.finished === false && s0.missionsDone === 0, 'getStats avant la fin : statut non terminé, 0 mission');
assert(s0.ia === null, 'Avant la fin des 18 missions : pas de rubrique Quête IA sur l\'attestation');
out = run('quete-ia');
assert(out.includes('après les 18 missions') && !game.state.ia, 'quete-ia avant la fin : verrouillée');
out = run('verifier');
assert(out.includes('après les 18 missions') && out.includes('mission'), 'verifier pendant les missions : renvoie vers « mission »');
out = run('cat README.txt');
assert(out.includes('mission_01.txt'), 'README oriente vers la mission 1');
out = run('cat missions/mission_01.txt');
assert(out.includes('MISSION 1'), 'La mission 1 se lit avec cat');
run('pwd');
atMission(1, 'pwd seul ne suffit pas');
run('ls');
atMission(2, 'pwd + ls valident la mission 1');

console.log('\n— Mission 2 : navigation et fichier caché —');
run('cat missions/mission_02.txt');
out = run('cd cours/culture_numerique && pwd');
out = run('cd cours/culture_numerique');
assert(game.cwd === '/home/etudiant/cours/culture_numerique', 'cd descend de deux niveaux');
out = run('ls');
assert(!out.includes('.acces_labo.txt'), 'ls simple ne montre pas le fichier caché');
out = run('ls -a');
assert(out.includes('.acces_labo.txt'), 'ls -a révèle le fichier caché');
out = run('cat .acces_labo.txt');
assert(out.includes('MMI-R101'), 'Le fichier caché se lit');
atMission(2, 'Il faut encore revenir au home');
run('cd');
atMission(3, 'Retour au home : mission 2 validée');

console.log('\n— Mission 3 : création de l\'arborescence projet —');
run('cat missions/mission_03.txt');
run('mkdir sae105');
run('mkdir sae105/maquettes sae105/contenus');
atMission(3, 'Dossiers seuls : pas encore validé');
run('touch sae105/notes.txt');
atMission(4, 'Arborescence complète : mission 3 validée');

console.log('\n— Mission 4 : mv / cp —');
run('cat missions/mission_04.txt');
run('mv telechargements/logo.png sae105/maquettes');
run('mv telechargements/banniere.jpg sae105/maquettes/');
run('mv telechargements/article.txt sae105/contenus/article_v1.txt');
atMission(4, 'Sans la copie du mp3 : pas encore validé');
run('cp telechargements/interview.mp3 sae105/contenus');
atMission(5, 'Rangement terminé : mission 4 validée');

console.log('\n— Mission 5 : suppressions —');
run('cat missions/mission_05.txt');
out = run('rmdir ancien_projet');
assert(out.includes('pas vide'), 'rmdir refuse un dossier plein');
out = run('rm ancien_projet');
assert(out.includes('dossier'), 'rm sans -r refuse un dossier');
run('rm rapport_old.txt');
run('rm capture_temp.tmp');
run('rmdir archives_vides');
run('rm -r ancien_projet');
atMission(6, 'Ménage complet : mission 5 validée');

console.log('\n— Mission 6 : redirections —');
run('cat missions/mission_06.txt');
run('echo "Le multimedia autrement" > sae105/contenus/slogan.txt');
run('echo "Slogan bis" > sae105/contenus/slogan.txt');
atMission(6, 'Deux fois > (écrasement) : pas validé');
run('echo "Creatif et connecte" >> sae105/contenus/slogan.txt');
atMission(6, '> puis >> mais résultat pas encore affiché : pas validé');
out = run('cat sae105/contenus/slogan.txt');
assert(out.includes('Slogan bis') && out.includes('Creatif'), 'Le fichier contient bien les 2 lignes');
atMission(7, '> puis >> puis vérification : mission 6 validée');

console.log('\n— Mission 7 : grep —');
run('cat missions/mission_07.txt');
out = run('grep -r CODE cours');
assert(out.includes('serveurs.txt') && out.includes('KERNEL-42'), 'grep -r trouve le fichier au code');
out = run('cat cours/culture_numerique/serveurs.txt');
assert(out.includes('KERNEL-42'), 'Le code se lit dans le fichier');
run('echo "KERNEL-42" > sae105/code_serveur.txt');
atMission(8, 'Code enregistré : mission 7 validée');

console.log('\n— Mission 8 : droits et exécution —');
run('cat missions/mission_08.txt');
out = run('./scripts/preparation.sh');
assert(out.includes('Permission non accordée'), 'Script non exécutable : refus');
out = run('ls -l scripts');
assert(out.includes('-rw-r--r--'), 'ls -l montre les droits 644');
run('chmod +x scripts/preparation.sh');
out = run('ls -l scripts');
assert(out.includes('-rwxr-xr-x'), 'chmod +x visible dans ls -l');
out = run('./scripts/preparation.sh');
assert(out.includes('Serveur prêt'), 'Le script s\'exécute');
atMission(9, 'Script exécuté : mission 8 validée');

console.log('\n— Mission 9 : sudo & apt —');
run('cat missions/mission_09.txt');
out = run('apt update');
assert(out.includes('Permission non accordée'), 'apt sans sudo : refus pédagogique');
out = run('sudo apt install apache2');
assert(out.includes('périmée') || out.includes('update'), 'install avant update : message d\'aide');
run('sudo apt update');
atMission(9, 'update seul : pas encore validé');
out = run('sudo apt install apache2');
assert(out.includes('installé avec succès'), 'apache2 s\'installe');
atMission(10, 'Apache installé : mission 9 validée');

console.log('\n— Mission 10 : systemctl & curl —');
run('cat missions/mission_10.txt');
out = run('curl localhost');
assert(out.includes('Welcome to nginx'), 'curl avant démarrage : c\'est nginx (laissé par le stagiaire) qui répond');
out = run('systemctl start apache2');
assert(out.includes('Access denied'), 'systemctl start sans sudo : refus');
out = run('sudo systemctl start apache2');
assert(out.includes('failed'), 'apache2 ne démarre pas : port 80 occupé');
out = run('systemctl status apache2');
assert(out.includes('failed') && out.includes('Address already in use'), 'status apache2 : échec, adresse déjà utilisée');
out = run('systemctl status nginx');
assert(out.includes('active (running)'), 'status nginx : le fautif tourne');
out = run('systemctl stop nginx');
assert(out.includes('Access denied'), 'systemctl stop sans sudo : refus');
run('sudo systemctl stop nginx');
out = run('curl localhost');
assert(out.includes('Connexion refusée'), 'nginx arrêté, Apache pas démarré : connexion refusée');
out = run('sudo systemctl start apache2');
assert(out.includes('démarré'), 'apache2 démarre une fois le port 80 libéré');
out = run('curl localhost');
assert(out.includes('Apache2 Ubuntu Default Page'), 'curl renvoie la page par défaut d\'Apache');
atMission(10, 'Page testée mais état du service pas vérifié : pas validé');
out = run('systemctl status apache2');
assert(out.includes('active (running)'), 'status : service actif');
atMission(11, 'Panne réparée, état vérifié, serveur testé : mission 10 validée');
out = run('sudo systemctl start nginx');
assert(out.includes('failed'), 'nginx ne peut plus démarrer : le port 80 est pris par Apache');

console.log('\n— Mission 11 : page web perso —');
run('cat missions/mission_11.txt');
run('nano /var/www/html/index.html');
assert(editorRequest && editorRequest.writable === false, 'nano sans sudo : lecture seule');
assert(game.saveFromEditor('/var/www/html/index.html', '<h1>pirate</h1> MMI', 'etudiant') === false,
  'Enregistrement sans droits : refusé');
editorRequest = null;
run('sudo nano /var/www/html/index.html');
assert(editorRequest && editorRequest.writable === true, 'sudo nano : écriture possible');
game.saveFromEditor(editorRequest.path, '<html><body><p>Brouillon</p></body></html>\n', editorRequest.user);
run('curl localhost');
atMission(11, 'Brouillon sans <h1> testé : pas validé');
game.saveFromEditor(editorRequest.path, '<html><body><h1>Portfolio MMI</h1><p>Bienvenue !</p></body></html>\n', editorRequest.user);
atMission(11, 'Page complétée après le dernier curl : pas validé à l\'enregistrement');
out = run('curl localhost');
assert(out.includes('Portfolio MMI'), 'curl affiche la page personnalisée');
atMission(12, 'Page vérifiée : mission 11 validée');

console.log('\n— Mission 12 : head, tail, wc —');
run('cat missions/mission_12.txt');
out = run('head -n 5 sae105/stats_visites.txt');
assert(out.includes('date ; visites') && out.includes('2026-06-04'), 'head -n 5 affiche le début du fichier');
out = run('tail -n 3 sae105/stats_visites.txt');
assert(out.includes('2026-06-14') && !out.includes('2026-06-01 '), 'tail -n 3 affiche la fin du fichier');
atMission(12, 'head + tail : pas encore validé');
out = run('wc -l sae105/stats_visites.txt');
assert(out.trim().startsWith('15'), 'wc -l compte les 15 lignes');
atMission(13, 'head + tail + wc : mission 12 validée');
out = run('cat sae105/stats_visites.txt | wc -l');
assert(out.trim() === '15', 'Le pipe cat | wc -l fonctionne aussi');

console.log('\n— Mission 13 : find —');
run('cat missions/mission_13.txt');
out = run('find projet_v2 -name "*.png"');
assert(out.includes('logo_final.png') && out.includes('vieux_logo.png'), 'find liste les .png de tous les sous-dossiers');
run('mv projet_v2/exports/hd/logo_final.png sae105/maquettes');
atMission(14, 'Logo retrouvé et rangé : mission 13 validée');

console.log('\n— Mission 14 : nano —');
run('cat missions/mission_14.txt');
editorRequest = null;
run('nano sae105/contenus/bio.txt');
assert(editorRequest && editorRequest.writable === true, 'nano ouvre l\'éditeur sur bio.txt');
game.saveFromEditor(editorRequest.path, 'Etudiante en 1re annee de BUT MMI.\nPassionnee de web design.\n', editorRequest.user);
run('cat sae105/contenus/bio.txt');
atMission(14, 'Bio de 2 lignes affichée : pas validé');
game.saveFromEditor(editorRequest.path, 'Etudiante en 1re annee de BUT MMI.\nPassionnee de web design.\nFuture integratrice.\n', editorRequest.user);
atMission(14, 'Bio complète enregistrée mais pas encore affichée : pas validé');
out = run('cat sae105/contenus/bio.txt');
assert(out.includes('Future integratrice'), 'cat affiche la bio complète');
atMission(15, 'Bio de 3 lignes avec MMI affichée : mission 14 validée');

console.log('\n— Mission 15 : droits numériques —');
run('cat missions/mission_15.txt');
run('ls -l sae105 scripts');
run('chmod 600 sae105/notes_jury.txt');
atMission(15, 'Un seul chmod : pas encore validé');
run('chmod 755 scripts/partage.sh');
atMission(15, 'Droits corrects mais contrôlés AVANT les chmod : pas validé');
out = run('ls -l sae105');
assert(out.includes('-rw-------'), 'ls -l montre bien -rw------- (600)');
atMission(15, 'Un seul fichier contrôlé : pas validé');
out = run('ls -l scripts');
assert(out.includes('-rwxr-xr-x'), 'ls -l montre bien -rwxr-xr-x (755)');
atMission(16, 'chmod 600 + 755 puis contrôle : mission 15 validée');

console.log('\n— Mission 16 : configuration Apache —');
run('cat missions/mission_16.txt');
out = run('grep DocumentRoot /etc/apache2/apache2.conf');
assert(out.includes('/var/www/html'), 'grep trouve la directive DocumentRoot');
run('echo "/var/www/html" > sae105/docroot.txt');
atMission(17, 'DocumentRoot enregistré : mission 16 validée');

console.log('\n— Mission 17 : page équipe —');
run('cat missions/mission_17.txt');
out = run('curl localhost/equipe.html');
assert(out.includes('404'), 'curl sur une page inexistante : 404');
run('sudo nano /var/www/html/equipe.html');
assert(editorRequest && editorRequest.path === '/var/www/html/equipe.html' && editorRequest.writable === true,
  'sudo nano ouvre la page équipe en écriture');
game.saveFromEditor(editorRequest.path, '<html><body><h2>L\'equipe MMI</h2><p>Camille & Nico</p></body></html>\n', editorRequest.user);
atMission(17, 'Page créée mais pas encore testée avec curl');
out = run('curl localhost/equipe.html');
assert(out.includes('equipe MMI'), 'curl localhost/equipe.html sert la nouvelle page');
atMission(18, 'Page équipe en ligne : mission 17 validée');
out = run('curl localhost');
assert(out.includes('Portfolio MMI'), 'curl localhost sert toujours l\'accueil');

console.log('\n— Mission 18 : validation finale —');
run('cat missions/mission_18.txt');
out = run('sudo ./scripts/validation_finale.sh');
assert(out.includes('Permission non accordée'), 'Script final non exécutable : refus');
run('chmod +x scripts/validation_finale.sh');
out = run('./scripts/validation_finale.sh');
assert(out.includes('administrateur'), 'Script final sans sudo : refus');
outputLog = [];
run('sudo ./scripts/validation_finale.sh');
out = outputLog.join('');
assert(out.includes('CERTIFICAT MMI LINUX QUEST'), 'Le certificat final s\'affiche');
assert(game.finished, 'Le jeu est marqué comme terminé');
assert(certModalOpened === 2, 'La pop-up du certificat s\'ouvre à la fin du jeu');
run('certificat');
assert(certModalOpened === 3, 'La commande « certificat » rouvre la pop-up');
const stats = game.getStats();
assert(stats.missionsTotal === 18 && typeof stats.duree === 'string' && stats.date.length > 5,
  'getStats fournit durée, date et total de missions');
assert(stats.finished === true && stats.missionsDone === 18, 'getStats après la fin : terminé, 18/18');
assert(stats.ia && stats.ia.certifiee === false && stats.ia.commencee === false,
  '18 missions finies, Quête IA non commencée : figure comme NON certifiée');
assert(game.state.history.includes('sudo apt update'), 'L\'historique complet est disponible pour le PDF');

console.log('\n— Commandes transverses —');
out = run('indice');
assert(out.includes('terminé'), 'indice après la fin : message adapté');
out = run('progression');
assert(out.includes('18/18'), 'progression : 18/18');
out = run('tree sae105');
assert(out.includes('maquettes') && out.includes('└──'), 'tree fonctionne');
out = run('grep -i portfolio /var/www/html/index.html');
assert(out.includes('Portfolio'), 'grep -i insensible à la casse');
out = run('cat sae105/contenus/slogan.txt | wc -l');
assert(out.trim() === '2', 'pipe cat | wc -l fonctionne');
out = run('lls');
assert(out.includes('introuvable') && out.includes('ls'), 'Commande inconnue : suggestion proposée');
out = run('man chmod');
assert(out.includes('Change Mode'), 'man affiche le manuel');
out = run('history');
assert(out.includes('sudo apt update'), 'history retrace les commandes');

(async () => {

/* ============================================================
 * Quête IA (certifiée une fois ses 4 défis réussis) — IA simulée, aucun appel réseau
 * ============================================================ */
console.log('\n— Quête IA : génération contrôlée —');
const Q = require('../js/quete-ia.js');
const D = '~/quete_ia';
const DEFIS_IA = [
  { // 1. valide : redirections + affichage
    titre: 'La playlist de la webradio', notions: ['redirections', 'affichage'],
    consigne: 'Crée le fichier ~/quete_ia/defi_1/playlist.txt avec deux lignes :\nIntro puis Jingle. Affiche-le ensuite pour vérifier.',
    indices: ['Pense aux redirections de la mission 6.', 'Une redirection écrase, l\'autre ajoute.', 'Affiche le fichier pour finir.'],
    setup: [{ type: 'dossier', chemin: `${D}/defi_1` }],
    verifs: [{ type: 'nb_lignes_min', chemin: `${D}/defi_1/playlist.txt`, n: 2 },
      { type: 'contient', chemin: `${D}/defi_1/playlist.txt`, texte: 'jingle' },
      { type: 'fichier_affiche', chemin: `${D}/defi_1/playlist.txt` }],
    solution: [`echo "Intro" > ${D}/defi_1/playlist.txt`, `echo "Jingle" >> ${D}/defi_1/playlist.txt`, `cat ${D}/defi_1/playlist.txt`],
    bravo: 'Playlist prête !',
  },
  { // 2. rejeté : la consigne nomme une commande
    titre: 'Défi trop bavard', notions: ['grep'],
    consigne: 'Utilise grep pour trouver le mot SECRET.',
    indices: ['a', 'b', 'c'], setup: [{ type: 'fichier', chemin: `${D}/defi_2/a.txt`, contenu: 'SECRET\n' }],
    verifs: [{ type: 'commande_utilisee', nom: 'grep' }], solution: [`grep -r SECRET ${D}/defi_2`],
  },
  { // 3. rejeté : déjà réussi juste après la préparation
    titre: 'Défi déjà gagné', notions: ['fichiers'],
    consigne: 'Vérifie que le fichier existe.', indices: ['a', 'b', 'c'],
    setup: [{ type: 'fichier', chemin: `${D}/defi_3/ok.txt`, contenu: 'ok\n' }],
    verifs: [{ type: 'existe', chemin: `${D}/defi_3/ok.txt` }], solution: [`ls ${D}/defi_3`],
  },
  { // 4. rejeté : la solution ne réussit pas le défi
    titre: 'Défi impossible', notions: ['droits'],
    consigne: 'Mets les droits 700 sur le fichier.', indices: ['a', 'b', 'c'],
    setup: [{ type: 'fichier', chemin: `${D}/defi_4/x.sh`, contenu: 'echo x\n' }],
    verifs: [{ type: 'droits', chemin: `${D}/defi_4/x.sh`, valeur: '700' }], solution: [`chmod 755 ${D}/defi_4/x.sh`],
  },
  { // 5. valide : recherche dans le contenu
    titre: 'Le mot de passe du studio', notions: ['recherche', 'redirections'],
    consigne: 'Un mot de passe suit « CODE- » dans les archives de\n~/quete_ia/defi_5. Écris-le seul dans ~/quete_ia/defi_5/reponse.txt.',
    indices: ['Cherche dans le contenu de tous les fichiers.', 'Fouille récursivement le dossier archives.', 'Écris le mot trouvé avec une redirection.'],
    setup: [{ type: 'fichier', chemin: `${D}/defi_5/archives/2024/notes.txt`, contenu: 'rien\n' },
      { type: 'fichier', chemin: `${D}/defi_5/archives/2025/studio.txt`, contenu: 'CODE-ZEPHYR\n' }],
    verifs: [{ type: 'contient', chemin: `${D}/defi_5/reponse.txt`, texte: 'ZEPHYR' },
      { type: 'commande_utilisee', nom: 'grep' }],
    solution: [`grep -r CODE ${D}/defi_5/archives`, `echo "ZEPHYR" > ${D}/defi_5/reponse.txt`],
  },
  { // 6. valide : page web (éditeur + test local)
    titre: 'La page du concert', notions: ['publier une page', 'tester en local'],
    consigne: 'Crée la page /var/www/html/defi_6.html avec un sous-titre <h2>\net vérifie-la à l\'adresse localhost/defi_6.html.',
    indices: ['La page appartient à root.', 'Ouvre l\'éditeur en administrateur.', 'Interroge ensuite l\'adresse.'],
    setup: [],
    verifs: [{ type: 'contient', chemin: '/var/www/html/defi_6.html', texte: '<h2>' },
      { type: 'page_testee', chemin: '/var/www/html/defi_6.html' }],
    solution: [{ editeur: '/var/www/html/defi_6.html', sudo: true, contenu: '<h2>Concert MMI</h2>\n' }, 'curl localhost/defi_6.html'],
  },
  { // 7. valide : droits numériques + contrôle
    titre: 'Le script de montage', notions: ['droits numériques'],
    consigne: 'Le script ~/quete_ia/defi_7/monter.sh doit être lisible et\nexécutable par toi et ton groupe, modifiable par toi seul,\ninaccessible aux autres. Affiche ensuite ses droits.',
    indices: ['r = 4, w = 2, x = 1.', 'Calcule les 3 chiffres.', 'Affiche la liste détaillée pour finir.'],
    setup: [{ type: 'fichier', chemin: `${D}/defi_7/monter.sh`, contenu: '#!/bin/bash\necho montage\n' }],
    verifs: [{ type: 'droits', chemin: `${D}/defi_7/monter.sh`, valeur: '750' },
      { type: 'droits_affiches', chemin: `${D}/defi_7/monter.sh` }],
    solution: [`chmod 750 ${D}/defi_7/monter.sh`, `ls -l ${D}/defi_7`],
  },
];
let promptRecu = null;
game.ui.callAI = async (system, user) => {
  promptRecu = { system, user };
  return { texte: 'Voici les défis :\n```json\n' + JSON.stringify({ defis: DEFIS_IA }) + '\n```', fournisseur: 'mammouth' };
};
outputLog = [];
const p1 = game.startAIQuest(null, []);
assert(game.iaLoading === true, 'quete-ia : génération en cours (asynchrone)');
out = run('quete-ia');
assert(out.includes('patiente'), 'quete-ia pendant la génération : pas de double demande');
await p1;
const ia = game.state.ia;
assert(promptRecu && promptRecu.system.includes('quete_ia/defi_N') && promptRecu.system.includes('grep [-r]'),
  'La demande à l\'IA décrit les règles et les commandes simulées');
assert(ia && ia.status === 'active' && ia.defis.length === 4, 'Quête IA créée avec 4 défis');
assert(ia.defis.map(d => d.titre).join('|') === 'La playlist de la webradio|Le mot de passe du studio|La page du concert|Le script de montage',
  'Seuls les défis valides sont retenus (commande nommée, déjà réussi, solution fausse : rejetés)');
assert(ia.nbSecours === 0 && ia.defis.every(d => d.source === 'ia'), 'Aucun défi de secours nécessaire');
assert(!JSON.stringify(ia).includes('solution'), 'Les solutions ne sont ni gardées ni sauvegardées');
assert(game.fs.isFile('/home/etudiant/missions/quete_ia_1.txt'), 'Consignes du défi 1 écrites dans ~/missions');
assert(ia.defis[1].consigne.includes('~/quete_ia/defi_2/reponse.txt') && !JSON.stringify(ia.defis[1]).includes('defi_5'),
  'Renumérotation : le défi 2 travaille dans defi_2 (et non defi_5 choisi par l\'IA)');
assert(ia.defis[2].verifs.some(c => c.chemin === '/var/www/html/defi_3.html') && ia.defis[3].setup[0].chemin.includes('/quete_ia/defi_4/'),
  'Renumérotation : page web defi_3.html, dossier defi_4 pour le défi 4');

/** Numéros de dossier après renumérotation (le défi N travaille dans defi_N). */
let RENUM = { defi_5: 'defi_2', defi_6: 'defi_3', defi_7: 'defi_4' };
const ren = (t) => t.replace(/\b(?:defi|secours)_\d+(?!\d)/g, (j) => RENUM[j] || j);
/** Joue une ligne de solution (chaîne ou étape d'éditeur). */
function jouer(l) {
  if (typeof l === 'string') return run(ren(l));
  editorRequest = null;
  run(`${l.sudo ? 'sudo ' : ''}nano ${ren(l.editeur)}`);
  game.saveFromEditor(editorRequest.path, l.contenu, editorRequest.user);
  return '';
}
const surDefi = (n, label) => assert(game.state.ia.status === 'active' && game.state.ia.index === n - 1, `${label} (défi IA attendu : ${n})`);

console.log('\n— Quête IA : on joue les 4 défis —');
out = run('cat missions/quete_ia_1.txt');
assert(out.includes('QUÊTE IA — DÉFI 1/4') && out.includes('certifiée une fois ses 4 défis réussis'),
  'Le défi 1 se lit avec cat, avec la règle de certification');
jouer(DEFIS_IA[0].solution[0]); jouer(DEFIS_IA[0].solution[1]);
surDefi(1, 'Fichier écrit mais pas encore affiché : pas validé');
jouer(DEFIS_IA[0].solution[2]);
surDefi(2, 'Fichier affiché : défi IA 1 validé');
out = run('indice');
assert(out.includes('Quête IA, défi 2') && out.includes('Cherche dans le contenu'), 'indice : indices du défi IA en cours');
out = run('mission');
assert(out.includes('quete_ia_2.txt'), 'mission : rappelle le défi IA en cours');
out = run('verifier');
assert(out.includes('défi 2/4') && out.includes('✘') && out.includes('~/quete_ia/defi_2/reponse.txt contient « ZEPHYR »'),
  'verifier : liste les objectifs du défi en cours (✘ à faire)');
assert(out.includes('commande attendue') && !out.includes('grep'), 'verifier : ne dévoile pas la commande attendue');
run(`echo "ZEPHYR" > ${D}/defi_2/reponse.txt`);
out = run('verifier');
assert(out.includes('✔ ~/quete_ia/defi_2/reponse.txt contient') && out.includes('1/2 objectif'),
  'verifier : objectif rempli (✔) et compte des objectifs');
surDefi(2, 'Bonne réponse sans avoir cherché : pas validé (commande de recherche exigée)');
jouer(DEFIS_IA[4].solution[0]);
surDefi(3, 'Recherche faite : défi IA 2 validé');
jouer(DEFIS_IA[5].solution[0]);
surDefi(3, 'Page créée mais pas testée : pas validé');
jouer(DEFIS_IA[5].solution[1]);
surDefi(4, 'Page testée : défi IA 3 validé');
out = run('progression');
assert(out.includes('18/18') && out.includes('Quête IA : 3/4 défis réussis'), 'progression : missions + Quête IA');
const stEnCours = game.getStats().ia;
assert(stEnCours.certifiee === false && stEnCours.commencee === true && stEnCours.reussis === 3,
  'Quête IA en cours (3/4) : figure comme NON certifiée');
out = run('verifier');
assert(out.includes('droits demandés') && !out.includes('750'), 'verifier : ne dévoile pas les droits numériques à calculer');
const avantFin = certModalOpened;
jouer(DEFIS_IA[6].solution[0]);
assert(game.state.ia.status === 'active', 'chmod seul : pas encore validé');
jouer(DEFIS_IA[6].solution[1]);
assert(game.state.ia.status === 'done', 'Droits affichés : Quête IA terminée');
assert(certModalOpened === avantFin + 1, 'Fin de la Quête IA : la pop-up du certificat s\'ouvre');
const st = game.getStats();
assert(st.finished && st.missionsDone === 18 && st.ia && st.ia.reussis === 4 && st.ia.total === 4 && st.ia.certifiee === true,
  'Tout est fait (18 missions + 4 défis) : la Quête IA est certifiée');
assert(game.state.history[st.ia.historyStart] === 'quete-ia'
  && game.state.history[st.ia.historyStart - 1] === 'history',
  'Le début de la Quête IA est repéré dans l\'historique (séparateur dans le PDF)');

console.log('\n— Quête IA : contrôles complémentaires —');
const S = require('../js/commands.js');
const indiceFautif = { ...DEFIS_IA[6], indices: ['a', 'b', 'Lance chmod 750 puis ls -l sur le dossier.'] };
const rIndice = Q.controler(indiceFautif, S.COMMANDS);
assert(rIndice.defi && rIndice.indicesRemplaces === 1 && !Q.nommeUneCommande(rIndice.defi.indices[2]),
  'Un indice qui nomme une commande est remplacé, le défi reste jouable');
const consigneFautive = { ...DEFIS_IA[6], consigne: 'Fais un chmod 750 sur le script.' };
assert(Q.controler(consigneFautive, S.COMMANDS).erreur, 'Une consigne qui nomme une commande fait rejeter le défi');
const envCmd = (cmds) => ({ fs: game.fs, cwd: '/home/etudiant', state: { used: new Set(cmds), services: {}, verif: {} } });
assert(Q.verifier(envCmd(['tree']), { type: 'commande_utilisee', nom: 'ls' })
  && Q.verifier(envCmd(['ls']), { type: 'commande_utilisee', nom: 'tree' }),
  'Afficher un dossier : ls et tree sont acceptés l\'un pour l\'autre');
assert(Q.verifier(envCmd(['service']), { type: 'commande_utilisee', nom: 'systemctl' })
  && !Q.verifier(envCmd(['cat']), { type: 'commande_utilisee', nom: 'ls' }),
  'Synonymes acceptés (service / systemctl), mais pas une commande sans rapport');
const defiCoherent = {
  titre: 'Le dossier client', consigne: 'Dans ~/quete_ia/defi_1, crée clients/lumiere/visuels et un fichier vide brief.txt dans clients/lumiere.',
  indices: ['a', 'b', 'c'], setup: [{ type: 'dossier', chemin: '~/quete_ia/defi_1' }],
  verifs: [{ type: 'est_fichier', chemin: '~/quete_ia/defi_1/clients/lumiere/brief.txt' }],
  solution: ['mkdir -p ~/quete_ia/defi_1/clients/lumiere/visuels', 'touch ~/quete_ia/defi_1/clients/lumiere/brief.txt'],
};
assert(Q.controler(defiCoherent, S.COMMANDS).defi, 'Vérification sur un fichier nommé dans la consigne : défi accepté');
const defiIncoherent = { ...defiCoherent, verifs: [{ type: 'est_fichier', chemin: '~/quete_ia/defi_1/clients/lumiere/textes/brief.txt' }],
  solution: ['mkdir -p ~/quete_ia/defi_1/clients/lumiere/textes', 'touch ~/quete_ia/defi_1/clients/lumiere/textes/brief.txt'] };
const rInc = Q.controler(defiIncoherent, S.COMMANDS);
assert(rInc.erreur && rInc.erreur.includes('textes'), 'Vérification sur un dossier que la consigne ne nomme pas : défi écarté');
assert(Q.controler(Q.SECOURS[2], S.COMMANDS).defi,
  'Fichiers à découvrir (présents dans la préparation, pas nommés dans la consigne) : acceptés');
const exemple = require('./fixtures/reponse_ia_exemple.json');
const resReel = await Q.generer({ appelerIA: async () => ({ texte: exemple.texte }), Shell: S, fs: game.fs, state: game.state });
assert(resReel.defis.length === 4 && resReel.nbSecours === 0,
  'Réponse réelle de l\'IA (exemple de référence) : 4 défis jouables retenus après rejeu');

console.log('\n— Quête IA : IA injoignable → défis de secours —');
out = run('quete-ia');
assert(out.includes('Attends encore'), 'Délai minimal entre deux quêtes (limite les coûts)');
game.state.iaLastGen = 0;
game.ui.callAI = async () => { throw new Error('réseau indisponible'); };
outputLog = [];
await game.startAIQuest(null, []);
const ia2 = game.state.ia;
assert(ia2.status === 'active' && ia2.defis.length === 4 && ia2.defis.every(d => d.source === 'secours'),
  'IA injoignable : 4 défis de secours');
assert(outputLog.join('').includes('pas disponible') && outputLog.join('').includes('défis de secours'),
  'L\'étudiant est prévenu que l\'IA n\'est pas disponible');
assert(ia2.theme === null, 'Défis de secours : pas de thème inventé');
assert(!game.fs.exists('/home/etudiant/quete_ia/defi_1/playlist.txt') && !game.fs.exists('/home/etudiant/quete_ia/defi_4/monter.sh'),
  'Nouvelle quête : ancien dossier ~/quete_ia vidé');
assert(ia2.defis.every((d, i) => !JSON.stringify(d).includes('secours_')
  && (!d.consigne.includes('quete_ia/') || d.consigne.includes(`quete_ia/defi_${i + 1}`))),
  'Défis de secours renumérotés : le défi N travaille dans defi_N');
RENUM = { secours_1: 'defi_1', secours_2: 'defi_2', secours_3: 'defi_3', secours_4: 'defi_4' };
Q.SECOURS.forEach((defi, i) => {
  defi.solution.forEach(jouer);
  if (i < 3) surDefi(i + 2, `Défi de secours ${i + 1} réussi`);
});
assert(game.state.ia.status === 'done' && game.state.ia.results.every(Boolean), 'Les 4 défis de secours sont faisables');
assert(game.getStats().ia.certifiee === true && game.getStats().ia.defis.every(d => d.source === 'secours'),
  'Quête de secours réussie : certifiée elle aussi');
assert(game.state.services.apache2 === 'running', 'Après le défi « panne », Apache tourne de nouveau');
out = run('curl localhost');
assert(out.includes('Portfolio MMI'), 'La page d\'accueil de l\'étudiant n\'a pas été touchée par la quête');

console.log('\n— Quête IA : abandon et reprise —');
game.state.iaLastGen = 0;
game.ui.callAI = async () => ({ texte: JSON.stringify({ defis: DEFIS_IA }) });
await game.startAIQuest(null, []);
out = run('quete-ia');
assert(out.includes('Quête IA en cours') && out.includes('--nouvelle'), 'quete-ia pendant une quête : rappel + option --nouvelle');
game.state.iaLastGen = 0;
const p3 = game.startAIQuest(null, ['--nouvelle']);
await p3;
assert(game.state.ia.status === 'active' && game.state.ia.index === 0, 'quete-ia --nouvelle : nouvelle quête générée');
assert(game.getStats().ia.certifiee === true, 'Une nouvelle quête en cours ne retire pas la certification déjà obtenue');
game.save();

console.log('\n— Reprise de partie depuis un certificat PDF (changement de poste) —');
const pdf = (sauvegarde) => `%PDF-1.3\n1 0 obj\n<< /Title (Certificat) /Keywords (${sauvegarde}) >>\nendobj\n%%EOF`;
const exportFin = game.exportSave();
const lu = Game.extraireSauvegarde(pdf(exportFin));
assert(lu.data && lu.data.player.prenom === 'Nicolas' && lu.data.finished === true, 'La sauvegarde est retrouvée dans le PDF');
const memPoste2 = {};
const storagePoste2 = { get: k => memPoste2[k] ?? null, set: (k, v) => { memPoste2[k] = v; }, remove: k => { delete memPoste2[k]; } };
const poste2 = new Game.GameEngine({ print() {}, clear() {}, openEditor() {}, onStateChange() {}, storage: storagePoste2 });
const imp = poste2.importSave(lu.data);
assert(imp.ok && imp.player.nom === 'Maurin', 'Import sur un autre poste accepté');
assert(poste2.startForPlayer(imp.player.prenom, imp.player.nom) === true && poste2.finished === true,
  'La session reprend la partie importée');
assert(poste2.iaDefi() && poste2.iaDefi().titre === game.iaDefi().titre && poste2.state.history.length === game.state.history.length,
  'Quête IA en cours et historique complet restaurés');
assert(poste2.fs.isFile('/var/www/html/index.html') && poste2.state.iaCertifiee,
  'Système de fichiers et certification de la Quête IA restaurés');
assert(poste2.listPlayers().some(p => p.prenom === 'Nicolas'), 'La partie importée apparaît dans la liste du poste');
const coupe = exportFin.replace(/^(MMILQ-SAVE-v1:.{40})(.{40})/, '$1\\\n$2');
assert(Game.extraireSauvegarde(pdf(coupe)).data, 'Sauvegarde coupée sur plusieurs lignes dans le PDF : relue quand même');
const retouche = exportFin.replace(/^(MMILQ-SAVE-v1:.{50})(.)/, (m, a, c) => a + (c === 'A' ? 'B' : 'A'));
assert(Game.extraireSauvegarde(pdf(retouche)).erreur === 'abimee', 'PDF retouché : sauvegarde refusée');
assert(Game.extraireSauvegarde('%PDF-1.3\n<< /Title (x) >>').erreur === 'aucune', 'PDF sans sauvegarde (ancien certificat) : signalé');
assert(Game.extraireSauvegarde('bonjour').erreur === 'pas_pdf', 'Fichier qui n\'est pas un PDF : signalé');
const ancien = poste2.importSave(Game.extraireSauvegarde(pdf(exportDebut)).data);
assert(ancien.erreur === 'plus_avance', 'Certificat plus ancien que la partie du poste : la partie du poste est conservée');
assert(poste2.importSave({ player: { prenom: 'X' } }).erreur === 'contenu', 'Sauvegarde incomplète : refusée');

/* Sessions multi-étudiants sur le même poste */
console.log('\n— Sessions multi-étudiants —');
out = run('deconnexion');
assert(out.includes('sauvegardée'), 'deconnexion : la session est sauvegardée');

const stubs = { print: () => {}, clear: () => {}, openEditor: () => {}, onStateChange: () => {}, storage: game.storage };
const game2 = new Game.GameEngine(stubs);
const resumed2 = game2.startForPlayer('Camille', 'Dupont');
assert(resumed2 === false && game2.finished === false && game2.state.missionIndex === 0,
  'Un 2e étudiant sur le même poste démarre une partie vierge');
game2.execute('pwd');
game2.execute('ls');
assert(game2.state.missionIndex === 1, 'La partie du 2e étudiant progresse indépendamment');

const game3 = new Game.GameEngine(stubs);
const resumed3 = game3.startForPlayer('Nicolas', 'Maurin');
assert(resumed3 === true && game3.finished === true, 'Le 1er étudiant retrouve sa partie terminée');
assert(game3.fs.isFile('/var/www/html/index.html'), 'La sauvegarde restaure le système de fichiers');
assert(game3.player.prenom === 'Nicolas' && game3.player.nom === 'Maurin', 'L\'identité est restaurée avec la partie');
assert(game3.iaDefi() && game3.iaDefi().titre === 'La playlist de la webradio', 'La Quête IA en cours est restaurée avec la partie');
assert(game3.iaStats().certifiee === true, 'La certification de la Quête IA est restaurée avec la partie');

/* Sauvegarde d'avant la Quête IA certifiante : une quête terminée devient certifiée */
const ancienne = JSON.parse(game.storage.get(game3.saveKey()));
ancienne.state.ia.status = 'done';
delete ancienne.state.iaCertifiee;
game.storage.set(game3.saveKey(), JSON.stringify(ancienne));
const game5 = new Game.GameEngine(stubs);
game5.startForPlayer('Nicolas', 'Maurin');
assert(game5.iaStats().certifiee === true, 'Ancienne sauvegarde avec une quête terminée : Quête IA certifiée');

const game4 = new Game.GameEngine(stubs);
const resumed4 = game4.startForPlayer('  camille ', 'DUPONT');
assert(resumed4 === true && game4.state.missionIndex === 1,
  'La reprise tolère casse et espaces (camille/DUPONT = Camille Dupont)');

const registry = game4.listPlayers();
assert(registry.length === 2, 'L\'annuaire du poste liste bien les 2 étudiants');
assert(registry.some(p => p.finished) && registry.some(p => !p.finished),
  'L\'annuaire distingue parties terminées et en cours');

console.log(`\n════════════════════════════════════════`);
if (failures === 0) {
  console.log(`✅ ${checks}/${checks} vérifications réussies — le jeu est finissable de bout en bout !`);
} else {
  console.error(`❌ ${failures} échec(s) sur ${checks} vérifications`);
  process.exit(1);
}

})().catch((e) => { console.error('❌ Erreur inattendue :', e); process.exit(1); });
