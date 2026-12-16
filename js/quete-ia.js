/* ============================================================
 * MMI Linux Quest — La Quête IA (certifiée une fois les 4 défis réussis)
 *
 * Après les 18 missions, une IA génère 4 défis sur les notions vues.
 * L'IA ne renvoie pas du texte libre mais des défis STRUCTURÉS que le
 * moteur sait exécuter : fichiers à préparer (setup), conditions de
 * réussite (verifs) et une solution. Chaque défi est contrôlé :
 *   - format, chemins autorisés, aucune commande nommée dans la
 *     consigne ni dans les indices ;
 *   - la solution est REJOUÉE dans une copie invisible du terminal :
 *     le défi n'est gardé que s'il est faisable avec les commandes
 *     simulées et pas déjà réussi juste après sa préparation.
 * La solution est ensuite oubliée (jamais montrée ni sauvegardée).
 * Si l'IA est injoignable ou trop peu de défis sont valides, des
 * défis de secours (ci-dessous) complètent la quête.
 * ============================================================ */

const QueteIA = (() => {

  const V = (typeof VFS !== 'undefined' ? VFS : require('./vfs.js'));
  const H = V.HOME;
  const NB_DEFIS = 4;              // défis joués
  const NB_DEMANDES = 5;           // défis demandés à l'IA (marge en cas de rejet)
  const BASE = `${H}/quete_ia`;    // dossier de travail de la quête
  const WEB = '/var/www/html';
  const PAGES_PROTEGEES = [`${WEB}/index.html`, `${WEB}/equipe.html`];

  /* Commandes qu'une consigne ou un indice ne doit JAMAIS nommer */
  const COMMANDES_INTERDITES = ['pwd', 'ls', 'cd', 'cat', 'tree', 'mkdir', 'touch', 'mv', 'cp',
    'rm', 'rmdir', 'echo', 'grep', 'find', 'chmod', 'sudo', 'apt', 'apt-get', 'systemctl',
    'curl', 'nano', 'head', 'tail', 'wc'];
  const RE_COMMANDE = new RegExp(
    `(^|[^\\p{L}\\p{N}_./-])(${COMMANDES_INTERDITES.join('|')})(?![\\p{L}\\p{N}_-])`, 'u');

  /* Indices de remplacement quand celui de l'IA nomme une commande */
  const INDICES_GENERIQUES = [
    'Découpe le défi en étapes : pour chacune, cherche dans « aide » la commande dont la description correspond à l\'action demandée.',
    'Une fois la commande repérée, lis son manuel avec « man » : il décrit les options dont tu peux avoir besoin.',
    'Relis la consigne ligne par ligne : chaque objectif correspond à une commande déjà utilisée dans les 18 missions. Pense aussi à la vérification finale demandée.',
  ];

  /* Commandes interchangeables pour une vérification « commande_utilisee » :
   * la consigne ne nomme jamais la commande, donc toute commande qui fait
   * la même chose compte (afficher un dossier : ls ou tree ; synonymes). */
  const EQUIVALENTS = [['ls', 'tree'], ['apt', 'apt-get'], ['systemctl', 'service']];

  function commandeUtilisee(used, nom) {
    if (used.has(nom)) return true;
    const groupe = EQUIVALENTS.find(g => g.includes(nom));
    return !!groupe && groupe.some(n => used.has(n));
  }

  /**
   * Une vérification doit porter sur un fichier ou un dossier que l'étudiant
   * peut connaître : nommé dans le titre ou la consigne, ou présent dans ce
   * que le défi prépare (à découvrir en explorant). Vaut pour son nom et pour
   * le nom de son dossier parent. Retourne la raison d'un écart, ou null.
   */
  function incoherence(titre, consigne, setup, verifs) {
    const texte = `${titre}\n${consigne}`.toLowerCase();
    const prepares = new Set();
    for (const s of setup) if (s.chemin) s.chemin.toLowerCase().split('/').forEach(seg => prepares.add(seg));
    const racines = new Set(['', 'home', 'etudiant', 'quete_ia', 'var', 'www', 'html', 'etc', 'apache2']);
    const connu = nom => racines.has(nom) || /^(defi|secours)_\d+$/.test(nom) || prepares.has(nom) || texte.includes(nom);
    for (const c of verifs) {
      if (!c.chemin) continue;
      const segs = c.chemin.toLowerCase().split('/');
      const nom = segs[segs.length - 1];
      const parent = segs.length > 1 ? segs[segs.length - 2] : '';
      if (!connu(nom)) return `« ${nom} » n'apparaît pas dans la consigne`;
      if (!connu(parent)) return `le dossier « ${parent} » n'apparaît pas dans la consigne`;
    }
    return null;
  }

  /* Commandes interdites dans une solution (jeu, interactif, sortie) */
  const SOLUTION_INTERDITES = ['nano', 'quete-ia', 'reset', 'exit', 'logout', 'deconnexion',
    'certificat', 'indice', 'mission', 'progression', 'aide', 'help', 'clear', 'verifier'];

  const THEMES = [
    'un festival de courts-métrages étudiants', 'la webradio du BDE MMI', 'un portfolio de photographe',
    'un jeu vidéo indépendant en préparation', 'un podcast sur la culture numérique',
    'une agence de communication fictive', 'un concert organisé par les MMI', 'une exposition de motion design',
    'le site d\'un club de sport universitaire', 'une chaîne vidéo de tutoriels', 'un studio de son',
    'une boutique en ligne de goodies MMI',
  ];

  const NOTIONS = [
    'se repérer et lister (dossier courant, contenu d\'un dossier)',
    'se déplacer dans l\'arborescence, fichiers cachés (commençant par un point)',
    'créer des dossiers (y compris toute une profondeur) et des fichiers vides',
    'copier, déplacer, renommer',
    'supprimer fichiers, dossiers vides et dossiers pleins (récursif)',
    'écrire dans un fichier avec les redirections > (écrase) et >> (ajoute)',
    'chercher un texte dans le contenu des fichiers, récursivement, sans tenir compte de la casse',
    'droits r/w/x, rendre un script exécutable et le lancer avec ./',
    'administration : préfixe administrateur, gestionnaire de paquets',
    'services : démarrer, arrêter, consulter l\'état ; tester un serveur web en local (localhost)',
    'publier une page HTML dans /var/www/html (fichiers appartenant à root)',
    'analyser un fichier : premières / dernières lignes, compter les lignes, pipes |',
    'chercher des fichiers par leur nom avec des jokers (*.png)',
    'éditeur de texte du terminal (création et modification de fichiers)',
    'droits en notation numérique (600, 644, 755…), lecture des droits en liste détaillée',
    'configuration d\'Apache (DocumentRoot dans /etc/apache2/apache2.conf)',
  ];

  /* ============================================================
   * Demande envoyée à l'IA
   * ============================================================ */

  function systemPrompt(commandes) {
    return `Tu es un concepteur d'exercices pour « MMI Linux Quest », un jeu sérieux où des étudiants de 1re année de BUT MMI (Métiers du Multimédia et de l'Internet) apprennent le terminal Linux dans un terminal SIMULÉ dans le navigateur.

L'étudiant vient de terminer 18 missions. Notions vues :
${NOTIONS.map(n => '- ' + n).join('\n')}

Le terminal simulé ne connaît QUE ces commandes et ces syntaxes :
${commandes}
Autres possibilités : pipes « | », redirections « > » et « >> », guillemets "…" ou '…', chemins relatifs, absolus ou avec « ~ ».
Pas de jokers (*) en dehors du motif de find -name. Pas de « && », « ; », « $(…) », variables, tee, sed, awk, sort, uniq, cut, ni aucune autre commande.

État de la machine au début de la quête : dossier personnel /home/etudiant ; Apache (service apache2) installé et actif, sert /var/www/html ; le service nginx est arrêté ; /var/www/html/index.html et /var/www/html/equipe.html sont les pages de l'étudiant (à ne jamais modifier).

Tu réponds UNIQUEMENT avec un objet JSON valide (aucun texte autour, pas de bloc de code), de la forme :
{"defis": [ DEFI, DEFI, ... ]}

Chaque DEFI :
{
  "titre": "titre court et motivant (60 caractères max)",
  "notions": ["notion 1", "notion 2"],
  "consigne": "texte de la mission (français, tutoiement, 6 à 15 lignes, lignes de 60 caractères max)",
  "indices": ["indice 1 (vague)", "indice 2 (plus précis)", "indice 3 (le plus précis)"],
  "setup": [ ÉLÉMENTS À PRÉPARER ],
  "verifs": [ CONDITIONS DE RÉUSSITE ],
  "solution": [ COMMANDES QUI RÉUSSISSENT LE DÉFI ],
  "bravo": "message de félicitations (1 à 2 lignes)"
}

ÉLÉMENTS de "setup" (créés automatiquement au début du défi) :
- {"type": "dossier", "chemin": "~/quete_ia/defi_N/sous_dossier"}
- {"type": "fichier", "chemin": "~/quete_ia/defi_N/nom.txt", "contenu": "texte\\n", "droits": "644"}   ("droits" facultatif, 3 chiffres)
- {"type": "service", "nom": "apache2", "etat": "arrete"}   (simule une panne du serveur web)

CONDITIONS de "verifs" (toutes doivent être vraies pour réussir) :
- {"type": "existe", "chemin": "…"}            {"type": "absent", "chemin": "…"}
- {"type": "est_dossier", "chemin": "…"}       {"type": "est_fichier", "chemin": "…"}
- {"type": "contient", "chemin": "…", "texte": "…"}   (sans tenir compte des majuscules)
- {"type": "ne_contient_pas", "chemin": "…", "texte": "…"}
- {"type": "nb_lignes_min", "chemin": "…", "n": 3}    (lignes non vides)
- {"type": "droits", "chemin": "…", "valeur": "640"}
- {"type": "commande_utilisee", "nom": "grep"}         (commande tapée pendant le défi)
- {"type": "fichier_affiche", "chemin": "…"}          (contenu ACTUEL du fichier affiché en entier dans le terminal)
- {"type": "droits_affiches", "chemin": "…"}          (droits ACTUELS affichés en liste détaillée)
- {"type": "page_testee", "chemin": "/var/www/html/page.html"}   (page ACTUELLE récupérée depuis le terminal via localhost)
- {"type": "service", "nom": "apache2", "etat": "actif"}   (ou "arrete")
- {"type": "dossier_courant", "chemin": "…"}

"solution" : liste de lignes de commande (chaînes) tapées depuis /home/etudiant, dans l'ordre. Pour utiliser l'éditeur de texte, mets un objet {"editeur": "/chemin/fichier", "contenu": "texte complet du fichier\\n", "sudo": true} (sudo seulement si le fichier appartient à root, c'est-à-dire dans /var/www/html).

RÈGLES IMPÉRATIVES :
1. Génère exactement ${NB_DEMANDES} défis de difficulté progressive (du plus simple au plus exigeant). Chacun combine au moins DEUX notions différentes et ne ressemble pas à une copie d'une des 18 missions.
2. Le défi numéro N travaille uniquement dans ~/quete_ia/defi_N (N = 1 à ${NB_DEMANDES}). Seule exception : un défi web peut créer ou modifier /var/www/html/defi_N.html (jamais index.html ni equipe.html).
3. Les "verifs" ne doivent PAS être toutes vraies juste après le setup : l'étudiant doit agir pour réussir.
4. La consigne indique précisément le résultat attendu (noms de fichiers et dossiers, texte exact à écrire, droits voulus), de façon à ce que les verifs soient justes. Si une verif est de type fichier_affiche, droits_affiches ou page_testee, la consigne demande explicitement cette vérification finale.
5. INTERDIT dans le titre, la consigne et les indices : écrire le nom d'une commande (${COMMANDES_INTERDITES.join(', ')}), une option (-r, -l, -a, -n…) ou une ligne de commande. L'étudiant doit chercher lui-même la commande. Décris l'action (« affiche… », « liste… », « cherche dans le contenu… »).
6. Les indices guident sans donner la réponse : ils décrivent ce que fait la commande recherchée et renvoient vers « aide » (liste des commandes avec leur description) et « man » (leurs options). Le 3e indice est le plus précis, MAIS LA RÈGLE 5 S'APPLIQUE AUSSI À LUI : aucun nom de commande, aucune option, aucune ligne de commande.
   Mauvais 3e indice (interdit) : « Lance chmod 600 sur notes.txt puis ls -l sur le dossier. »
   Bon 3e indice : « Avec la commande qui modifie les droits, calcule 6-0-0 pour notes.txt ; termine par la liste détaillée du dossier (option « format long », voir son manuel). »
7. Avant de répondre, relis chaque titre, consigne et indice : s'il contient un nom de commande, réécris la phrase en décrivant l'action.
8. Chaque vérification porte sur un fichier ou un dossier nommé dans la consigne (ou présent dans le setup, à découvrir) : jamais sur un élément dont l'étudiant ne peut pas deviner le nom ou l'emplacement.
9. N'utilise « commande_utilisee » que si UNE SEULE commande permet l'action demandée (par exemple chercher un texte dans le contenu des fichiers). Pour « affiche le contenu ou la structure d'un dossier », plusieurs commandes conviennent : préfère « droits_affiches » si les droits comptent, sinon aucune vérification d'affichage.
10. Respecte strictement le format JSON et les types listés ci-dessus. Chemins sans espace ni accent.`;
  }

  function userPrompt(theme) {
    return `Thème de la quête : ${theme}. Génère les ${NB_DEMANDES} défis en JSON.`;
  }

  /** Liste des commandes simulées (nom + syntaxe), tirée de commands.js. */
  function listeCommandes(COMMANDS) {
    const jeu = ['aide', 'help', 'indice', 'mission', 'progression', 'certificat', 'exit', 'logout',
      'deconnexion', 'reset', 'quete-ia', 'clear', 'history', 'verifier'];
    return Object.entries(COMMANDS)
      .filter(([k]) => !jeu.includes(k))
      .map(([k, v]) => `- ${v.usage || k}`)
      .join('\n');
  }

  /* ============================================================
   * Lecture et contrôle de la réponse
   * ============================================================ */

  /** Extrait l'objet JSON de la réponse (tolère un bloc ```json ou du texte autour). */
  function extraireJSON(texte) {
    if (!texte) throw new Error('réponse vide');
    const t = String(texte).replace(/```(?:json)?/gi, '');
    const debut = t.indexOf('{');
    const fin = t.lastIndexOf('}');
    if (debut === -1 || fin <= debut) throw new Error('aucun JSON dans la réponse');
    const obj = JSON.parse(t.slice(debut, fin + 1));
    const defis = Array.isArray(obj) ? obj : obj.defis;
    if (!Array.isArray(defis)) throw new Error('champ « defis » absent');
    return defis;
  }

  const estTexte = (s, max) => typeof s === 'string' && s.trim() !== '' && s.length <= max;

  function cheminValide(p) {
    if (typeof p !== 'string' || p.length > 200) return null;
    if (!/^[~\w./-]+$/.test(p)) return null;          // pas d'espace ni de caractère spécial
    const abs = V.normalize(p, H);
    return abs;
  }

  const dansBase = abs => abs.startsWith(BASE + '/');
  const dansWeb = abs => abs.startsWith(WEB + '/');
  const lisible = abs => abs === H || abs.startsWith(H + '/') || dansWeb(abs) || abs === WEB
    || abs.startsWith('/etc/apache2');

  function nommeUneCommande(texte) {
    return RE_COMMANDE.test(texte);
  }

  /**
   * Vérifie la forme d'un défi et le « nettoie » (chemins absolus).
   * Retourne { defi } ou { erreur }.
   */
  function controler(brut, COMMANDS) {
    const err = (m) => ({ erreur: m });
    if (!brut || typeof brut !== 'object') return err('défi illisible');
    if (!estTexte(brut.titre, 70)) return err('titre manquant');
    if (!estTexte(brut.consigne, 2500)) return err('consigne manquante');
    if (!Array.isArray(brut.indices) || brut.indices.length < 3) return err('il faut 3 indices');
    const indices = brut.indices.slice(0, 3);
    if (!indices.every(i => estTexte(i, 500))) return err('indice invalide');
    for (const t of [brut.titre, brut.consigne]) {
      if (nommeUneCommande(t)) return err('une commande est nommée dans le titre ou la consigne');
    }
    // Un indice qui nomme une commande est remplacé (le défi reste jouable)
    let indicesRemplaces = 0;
    indices.forEach((t, i) => {
      if (nommeUneCommande(t)) { indices[i] = INDICES_GENERIQUES[i]; indicesRemplaces++; }
    });

    /* setup */
    const setup = [];
    if (!Array.isArray(brut.setup) || brut.setup.length > 25) return err('setup invalide');
    for (const s of brut.setup) {
      if (!s || typeof s !== 'object') return err('élément de setup invalide');
      if (s.type === 'service') {
        if (s.nom !== 'apache2' || !['arrete', 'actif'].includes(s.etat)) return err('service de setup invalide');
        setup.push({ type: 'service', nom: 'apache2', etat: s.etat });
        continue;
      }
      const abs = cheminValide(s.chemin);
      if (!abs || !(dansBase(abs) || dansWeb(abs))) return err(`chemin de setup interdit : ${s.chemin}`);
      if (PAGES_PROTEGEES.includes(abs)) return err('setup sur une page de l\'étudiant');
      if (s.type === 'dossier') setup.push({ type: 'dossier', chemin: abs });
      else if (s.type === 'fichier') {
        if (typeof s.contenu !== 'string' || s.contenu.length > 3000) return err('contenu de fichier invalide');
        if (s.droits !== undefined && !/^[0-7]{3}$/.test(String(s.droits))) return err('droits de setup invalides');
        setup.push({ type: 'fichier', chemin: abs, contenu: s.contenu, droits: s.droits ? String(s.droits) : '644' });
      } else return err(`type de setup inconnu : ${s.type}`);
    }

    /* verifs */
    if (!Array.isArray(brut.verifs) || !brut.verifs.length || brut.verifs.length > 10) return err('verifs invalides');
    const verifs = [];
    for (const v of brut.verifs) {
      if (!v || typeof v !== 'object') return err('verif invalide');
      const t = v.type;
      if (t === 'commande_utilisee') {
        if (!COMMANDS[v.nom]) return err(`commande inconnue : ${v.nom}`);
        verifs.push({ type: t, nom: v.nom });
        continue;
      }
      if (t === 'service') {
        if (!['apache2', 'nginx'].includes(v.nom) || !['actif', 'arrete'].includes(v.etat)) return err('verif de service invalide');
        verifs.push({ type: t, nom: v.nom, etat: v.etat });
        continue;
      }
      const abs = cheminValide(v.chemin);
      if (!abs || !lisible(abs)) return err(`chemin de verif interdit : ${v.chemin}`);
      const c = { type: t, chemin: abs };
      if (['existe', 'absent', 'est_dossier', 'est_fichier', 'fichier_affiche', 'droits_affiches', 'dossier_courant'].includes(t)) {
        // rien de plus
      } else if (t === 'contient' || t === 'ne_contient_pas') {
        if (!estTexte(v.texte, 300)) return err('texte de verif manquant');
        c.texte = v.texte;
      } else if (t === 'nb_lignes_min') {
        const n = Number(v.n);
        if (!Number.isInteger(n) || n < 1 || n > 50) return err('nb_lignes_min invalide');
        c.n = n;
      } else if (t === 'droits') {
        if (!/^[0-7]{3}$/.test(String(v.valeur))) return err('droits de verif invalides');
        c.valeur = String(v.valeur);
      } else if (t === 'page_testee') {
        if (!dansWeb(abs)) return err('page_testee hors de /var/www/html');
      } else return err(`type de verif inconnu : ${t}`);
      verifs.push(c);
    }

    /* cohérence : les vérifications ne portent que sur ce que la consigne annonce */
    const ecart = incoherence(brut.titre, brut.consigne, setup, verifs);
    if (ecart) return err(`vérification sans rapport avec la consigne : ${ecart}`);

    /* solution */
    if (!Array.isArray(brut.solution) || !brut.solution.length || brut.solution.length > 25) return err('solution invalide');
    const solution = [];
    for (const l of brut.solution) {
      if (typeof l === 'string') {
        if (!l.trim() || l.length > 400) return err('ligne de solution invalide');
        const premier = l.trim().split(/\s+/)[0] === 'sudo' ? l.trim().split(/\s+/)[1] : l.trim().split(/\s+/)[0];
        if (SOLUTION_INTERDITES.includes(premier)) return err(`commande interdite dans la solution : ${premier}`);
        if (/&&|;|\$\(|`/.test(l)) return err('syntaxe non simulée dans la solution');
        solution.push(l.trim());
      } else if (l && typeof l === 'object' && typeof l.editeur === 'string') {
        const abs = cheminValide(l.editeur);
        if (!abs || typeof l.contenu !== 'string' || l.contenu.length > 3000) return err('étape d\'éditeur invalide');
        solution.push({ editeur: abs, contenu: l.contenu, sudo: !!l.sudo });
      } else return err('ligne de solution invalide');
    }

    return {
      defi: {
        titre: brut.titre.trim(),
        notions: Array.isArray(brut.notions) ? brut.notions.filter(n => typeof n === 'string').slice(0, 4) : [],
        consigne: brut.consigne.trim(),
        indices,
        setup,
        verifs,
        solution,
        bravo: estTexte(brut.bravo, 300) ? brut.bravo.trim() : 'Défi réussi, bien joué !',
      },
      indicesRemplaces,
    };
  }

  /* ============================================================
   * Préparation, vérification et rejeu
   * ============================================================ */

  const proprietaire = abs => (dansWeb(abs) || abs === WEB ? 'root' : 'etudiant');

  /** Crée les fichiers / dossiers du défi (droits d'administration : setup du jeu). */
  function preparer(fs, state, setup) {
    for (const s of setup) {
      if (s.type === 'service') {
        if (s.etat === 'arrete') state.services.apache2 = 'stopped';
        else { state.services.apache2 = 'running'; if (state.services.nginx === 'running') state.services.nginx = 'stopped'; }
        continue;
      }
      if (s.type === 'dossier') {
        fs.mkdir(s.chemin, proprietaire(s.chemin), true);
        continue;
      }
      const parent = s.chemin.slice(0, s.chemin.lastIndexOf('/')) || '/';
      fs.mkdir(parent, proprietaire(parent), true);
      const existant = fs.get(s.chemin);
      if (existant && existant.type === 'dir') fs.remove(s.chemin, 'root', true);
      fs.writeFile(s.chemin, s.contenu, 'root');
      const node = fs.get(s.chemin);
      if (node) { node.owner = proprietaire(s.chemin); node.perms = s.droits || '644'; }
    }
  }

  /** Une condition de réussite est-elle remplie ? env = { fs, state, cwd } */
  function verifier(env, c) {
    const { fs, state } = env;
    const verif = state.verif || { cat: {}, curl: {}, perms: {} };
    const node = c.chemin ? fs.get(c.chemin) : null;
    const estF = node && node.type === 'file';
    switch (c.type) {
      case 'existe': return !!node;
      case 'absent': return !node;
      case 'est_dossier': return !!node && node.type === 'dir';
      case 'est_fichier': return !!estF;
      case 'contient': return !!estF && node.content.toLowerCase().includes(c.texte.toLowerCase());
      case 'ne_contient_pas': return !!estF && !node.content.toLowerCase().includes(c.texte.toLowerCase());
      case 'nb_lignes_min': return !!estF && node.content.split('\n').filter(l => l.trim() !== '').length >= c.n;
      case 'droits': return !!node && node.perms === c.valeur;
      case 'commande_utilisee': return commandeUtilisee(state.used, c.nom);
      case 'fichier_affiche': return !!estF && verif.cat && verif.cat[c.chemin] === node.content;
      case 'droits_affiches': return !!node && verif.perms && verif.perms[c.chemin] === node.perms;
      case 'page_testee': return !!estF && verif.curl && verif.curl[c.chemin] === node.content;
      case 'service': {
        const actif = state.services[c.nom] === 'running';
        return c.etat === 'actif' ? actif : !actif;
      }
      case 'dossier_courant': return env.cwd === c.chemin;
      default: return false;
    }
  }

  function reussi(env, defi) {
    try { return defi.verifs.every(c => verifier(env, c)); } catch { return false; }
  }

  /** « game » factice pour les commandes du jeu pendant un rejeu. */
  const JEU_FACTICE = new Proxy({}, { get: () => () => {} });
  const SORTIE_MUETTE = { push() {}, line() {}, text: () => '' };

  /** Copie indépendante de l'état du jeu (système de fichiers + état utile aux vérifications). */
  function copieMonde(fs, state) {
    return {
      fs: V.FileSystem.fromJSON(JSON.parse(JSON.stringify(fs.toJSON()))),
      state: {
        used: new Set(),
        catted: new Set(),
        usedAppend: false,
        flags: JSON.parse(JSON.stringify(state.flags || {})),
        services: JSON.parse(JSON.stringify(state.services || {})),
        verif: { cat: {}, curl: {}, perms: {} },
        history: [],
      },
      cwd: H,
    };
  }

  /** Exécute une ligne (ou une étape d'éditeur) de solution dans un monde copié. */
  function rejouerLigne(Shell, monde, ligne) {
    if (typeof ligne === 'object') {
      monde.state.used.add('nano');
      monde.fs.writeFile(ligne.editeur, ligne.contenu, ligne.sudo ? 'root' : 'etudiant');
      return;
    }
    Shell.run(ligne, {
      fs: monde.fs,
      getCwd: () => monde.cwd,
      setCwd: (p) => { monde.cwd = p; },
      state: monde.state,
      game: JEU_FACTICE,
      sink: SORTIE_MUETTE,
    });
  }

  /**
   * Rejoue les défis dans l'ordre sur une copie du monde.
   * Garde au plus `max` défis faisables, non réussis d'avance.
   * Retourne { valides: [...], rejets: [{ titre, raison }] }.
   */
  function selectionner(Shell, fs, state, defis, max) {
    const monde = copieMonde(fs, state);
    // La quête repart d'un dossier vide (voir nouvelleQuete)
    if (monde.fs.exists(BASE)) monde.fs.remove(BASE, 'root', true);
    monde.fs.mkdir(BASE, 'etudiant', true);
    const valides = [];
    const rejets = [];
    for (const defi of defis) {
      if (valides.length >= max) break;
      const sauvegarde = {
        fs: JSON.stringify(monde.fs.toJSON()),
        services: JSON.stringify(monde.state.services),
        flags: JSON.stringify(monde.state.flags),
        cwd: monde.cwd,
      };
      monde.state.used = new Set();
      monde.state.verif = { cat: {}, curl: {}, perms: {} };
      monde.cwd = H;
      let raison = null;
      try {
        preparer(monde.fs, monde.state, defi.setup);
        if (reussi(monde, defi)) raison = 'déjà réussi juste après la préparation';
        else {
          for (const l of defi.solution) rejouerLigne(Shell, monde, l);
          if (!reussi(monde, defi)) raison = 'la solution ne réussit pas le défi dans le terminal simulé';
        }
      } catch (e) {
        raison = 'erreur pendant le rejeu : ' + e.message;
      }
      if (raison) {
        rejets.push({ titre: defi.titre, raison });
        monde.fs = V.FileSystem.fromJSON(JSON.parse(sauvegarde.fs));
        monde.state.services = JSON.parse(sauvegarde.services);
        monde.state.flags = JSON.parse(sauvegarde.flags);
        monde.cwd = sauvegarde.cwd;
      } else {
        valides.push(defi);
      }
    }
    return { valides, rejets };
  }

  /** Texte du fichier de consignes d'un défi (même présentation que les missions). */
  function texteDefi(defi, i, total) {
    const ligne = '═'.repeat(58);
    const origine = defi.source === 'secours'
      ? '🛟 Défi de secours (l\'IA était indisponible).'
      : '🤖 Défi généré par une IA.';
    return `╔${ligne}╗
  QUÊTE IA — DÉFI ${i + 1}/${total} — ${defi.titre.toUpperCase()}
╚${ligne}╝

${defi.consigne}

  💡 Bloqué(e) ? Tape : indice
  🔎 Où en es-tu ? Tape : verifier
  ${origine}
  🎓 La Quête IA est certifiée une fois ses ${total} défis réussis.
`;
  }

  /**
   * Objectif d'un défi en mots, pour la commande « verifier ». Ne dévoile
   * que ce que la consigne dit déjà : ni la commande attendue, ni les
   * droits numériques à calculer.
   */
  function decrire(c) {
    const p = c.chemin ? V.pretty(c.chemin) : '';
    switch (c.type) {
      case 'existe': return `${p} existe`;
      case 'absent': return `${p} n'existe plus`;
      case 'est_dossier': return `le dossier ${p} existe`;
      case 'est_fichier': return `le fichier ${p} existe`;
      case 'contient': return `${p} contient « ${c.texte} »`;
      case 'ne_contient_pas': return `${p} ne contient pas « ${c.texte} »`;
      case 'nb_lignes_min': return `${p} contient au moins ${c.n} ligne${c.n > 1 ? 's' : ''} non vide${c.n > 1 ? 's' : ''}`;
      case 'droits': return `${p} a les droits demandés dans la consigne`;
      case 'commande_utilisee': return 'la commande attendue a été utilisée pendant ce défi (voir les indices)';
      case 'fichier_affiche': return `le contenu actuel de ${p} a été affiché dans le terminal`;
      case 'droits_affiches': return `les droits actuels de ${p} ont été affichés (liste détaillée)`;
      case 'page_testee': {
        const chemin = c.chemin.slice(WEB.length);
        return `la page localhost${chemin === '/index.html' ? '' : chemin} a été récupérée depuis le terminal`
          + ' après sa dernière modification';
      }
      case 'service': return `le service ${c.nom} est ${c.etat === 'actif' ? 'actif' : 'arrêté'}`;
      case 'dossier_courant': return `tu te trouves dans ${p}`;
      default: return 'objectif du défi';
    }
  }

  /**
   * Le défi n° N travaille dans ~/quete_ia/defi_N (et /var/www/html/defi_N.html) :
   * remplace le seul numéro de dossier utilisé par le défi (defi_K ou secours_K).
   * Un défi qui en mêle plusieurs est laissé tel quel.
   */
  function renumeroter(defi, n) {
    const jetons = new Set();
    const collecte = (v) => {
      if (typeof v === 'string') { for (const m of v.matchAll(/\b(?:defi|secours)_\d+(?!\d)/g)) jetons.add(m[0]); }
      else if (Array.isArray(v)) v.forEach(collecte);
      else if (v && typeof v === 'object') Object.values(v).forEach(collecte);
    };
    collecte(defi);
    const nouveau = `defi_${n}`;
    if (jetons.size !== 1 || jetons.has(nouveau)) return defi;
    const re = new RegExp(`\\b${[...jetons][0]}(?!\\d)`, 'g');
    const remplace = (v) => {
      if (typeof v === 'string') return v.replace(re, nouveau);
      if (Array.isArray(v)) return v.map(remplace);
      if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, remplace(x)]));
      return v;
    };
    return remplace(defi);
  }

  /** Défi prêt à jouer : sans la solution (jamais montrée ni sauvegardée). */
  function sansSolution(defi, source) {
    const { solution, ...reste } = defi; // eslint-disable-line no-unused-vars
    return { ...reste, source };
  }

  /* ============================================================
   * Défis de secours (IA injoignable ou réponse inutilisable)
   * ============================================================ */

  const S = (n) => `~/quete_ia/secours_${n}`;
  const SECOURS = [
    {
      titre: 'La note cachée du réalisateur',
      notions: ['fichiers cachés', 'redirections'],
      consigne: `Le réalisateur du court-métrage a glissé une note dans
le dossier ${S(1)}/rushs... mais elle est invisible !

  OBJECTIFS :
  1. Trouve la note cachée et lis le nom du plan préféré
     du réalisateur.
  2. Crée le fichier ${S(1)}/selection.txt contenant
     uniquement le nom de ce plan.
  3. Affiche selection.txt pour vérifier ton travail.`,
      indices: [
        'Les fichiers cachés ont un nom qui commence par un point : la commande qui liste a une option pour les montrer (voir son manuel avec « man »).',
        'Affiche le contenu de la note cachée : elle indique le nom du plan préféré.',
        'Écris ce nom dans selection.txt avec une redirection, comme à la mission 6, puis affiche le fichier pour finir.',
      ],
      setup: [
        { type: 'fichier', chemin: `${S(1)}/rushs/plan_03.txt`, contenu: 'Plan large de la salle.\n' },
        { type: 'fichier', chemin: `${S(1)}/rushs/plan_07.txt`, contenu: 'Gros plan sur le visage.\n' },
        { type: 'fichier', chemin: `${S(1)}/rushs/plan_12.txt`, contenu: 'Travelling final.\n' },
        { type: 'fichier', chemin: `${S(1)}/rushs/.note_realisateur.txt`, contenu: 'Mon plan préféré : plan_07\n' },
      ],
      verifs: [
        { type: 'contient', chemin: `${S(1)}/selection.txt`, texte: 'plan_07' },
        { type: 'fichier_affiche', chemin: `${S(1)}/selection.txt` },
      ],
      solution: [
        `cat ${S(1)}/rushs/.note_realisateur.txt`,
        `echo "plan_07" > ${S(1)}/selection.txt`,
        `cat ${S(1)}/selection.txt`,
      ],
      bravo: 'Note retrouvée ! Les fichiers cachés n\'ont plus de secret pour toi.',
    },
    {
      titre: 'Le dossier de presse',
      notions: ['droits numériques', 'liste détaillée'],
      consigne: `Le dossier de presse du festival est dans ${S(2)}.
Règle les droits avant de le partager :

  OBJECTIFS :
  1. brouillon_interne.txt : toi seul(e) peux le lire et
     le modifier, personne d'autre n'y a accès.
  2. publier.sh : tout le monde peut le lire et l'exécuter,
     toi seul(e) peux le modifier.
  3. Affiche les droits des fichiers du dossier pour
     contrôler ton travail.`,
      indices: [
        'Il te faut la commande qui « modifie les droits d\'un fichier » (voir « aide »), avec la notation numérique : r = 4, w = 2, x = 1.',
        'Calcule les 3 chiffres (propriétaire, groupe, autres) pour chaque fichier, comme à la mission 15.',
        'Pour contrôler, affiche la liste détaillée du dossier : la commande qui liste a une option « format long » (voir son manuel).',
      ],
      setup: [
        { type: 'fichier', chemin: `${S(2)}/communique.txt`, contenu: 'Communiqué : le festival MMI ouvre ses portes le 12 juin.\n' },
        { type: 'fichier', chemin: `${S(2)}/brouillon_interne.txt`, contenu: 'Budget prévisionnel (confidentiel).\n' },
        { type: 'fichier', chemin: `${S(2)}/publier.sh`, contenu: '#!/bin/bash\necho "Dossier de presse publié."\n' },
      ],
      verifs: [
        { type: 'droits', chemin: `${S(2)}/brouillon_interne.txt`, valeur: '600' },
        { type: 'droits', chemin: `${S(2)}/publier.sh`, valeur: '755' },
        { type: 'droits_affiches', chemin: `${S(2)}/brouillon_interne.txt` },
        { type: 'droits_affiches', chemin: `${S(2)}/publier.sh` },
      ],
      solution: [
        `chmod 600 ${S(2)}/brouillon_interne.txt`,
        `chmod 755 ${S(2)}/publier.sh`,
        `ls -l ${S(2)}`,
      ],
      bravo: 'Droits parfaitement réglés : le dossier de presse peut partir !',
    },
    {
      titre: 'Le grand tri des médias',
      notions: ['créer des dossiers', 'déplacer', 'supprimer'],
      consigne: `Les médias de la webradio sont en vrac dans
${S(3)}/import. Range-les !

  OBJECTIFS :
  1. Crée les dossiers ${S(3)}/images et ${S(3)}/audio.
  2. Déplace les deux photos (.jpg) dans images et le
     son (.mp3) dans audio.
  3. Supprime le dossier import et tout ce qu'il contient
     encore.`,
      indices: [
        'Trois actions : créer des dossiers, déplacer des fichiers, supprimer un dossier plein. Retrouve les commandes dans « aide ».',
        'Déplace chaque fichier un par un : d\'abord la source, puis le dossier de destination.',
        'Le dossier import n\'est pas vide à la fin : la suppression a besoin de l\'option récursive (voir le manuel de la commande de suppression).',
      ],
      setup: [
        { type: 'fichier', chemin: `${S(3)}/import/affiche.jpg`, contenu: '[image JPG simulée]\n' },
        { type: 'fichier', chemin: `${S(3)}/import/studio.jpg`, contenu: '[image JPG simulée]\n' },
        { type: 'fichier', chemin: `${S(3)}/import/jingle.mp3`, contenu: '[son MP3 simulé]\n' },
        { type: 'fichier', chemin: `${S(3)}/import/notes_brouillon.txt`, contenu: 'À supprimer.\n' },
      ],
      verifs: [
        { type: 'est_fichier', chemin: `${S(3)}/images/affiche.jpg` },
        { type: 'est_fichier', chemin: `${S(3)}/images/studio.jpg` },
        { type: 'est_fichier', chemin: `${S(3)}/audio/jingle.mp3` },
        { type: 'absent', chemin: `${S(3)}/import` },
      ],
      solution: [
        `mkdir ${S(3)}/images ${S(3)}/audio`,
        `mv ${S(3)}/import/affiche.jpg ${S(3)}/images`,
        `mv ${S(3)}/import/studio.jpg ${S(3)}/images`,
        `mv ${S(3)}/import/jingle.mp3 ${S(3)}/audio`,
        `rm -r ${S(3)}/import`,
      ],
      bravo: 'Médiathèque rangée : créer, déplacer, supprimer, tout y est !',
    },
    {
      titre: 'Panne sur la page actualités',
      notions: ['services', 'publier une page', 'tester en local'],
      consigne: `Catastrophe : le serveur web est tombé en panne et la
page /var/www/html/actus.html annonce encore un
brouillon.

  OBJECTIFS :
  1. Remets le service apache2 en marche.
  2. Modifie la page /var/www/html/actus.html pour qu'elle
     contienne la phrase :  Festival MMI le 12 juin
  3. Récupère la page actus.html depuis le terminal, à
     l'adresse localhost/actus.html, pour vérifier.`,
      indices: [
        'Le serveur se pilote avec la commande qui « pilote les services système » (voir « aide »), en administrateur.',
        'La page appartient à root : ouvre-la dans l\'éditeur de texte avec le préfixe administrateur, comme à la mission 11.',
        'Pour finir, interroge l\'adresse localhost/actus.html comme à la mission 17 : tu dois voir ta nouvelle phrase.',
      ],
      setup: [
        { type: 'service', nom: 'apache2', etat: 'arrete' },
        { type: 'fichier', chemin: `${WEB}/actus.html`, contenu: '<h2>Actualités MMI</h2>\n<p>Brouillon : à compléter</p>\n' },
      ],
      verifs: [
        { type: 'service', nom: 'apache2', etat: 'actif' },
        { type: 'contient', chemin: `${WEB}/actus.html`, texte: 'Festival MMI le 12 juin' },
        { type: 'page_testee', chemin: `${WEB}/actus.html` },
      ],
      solution: [
        'sudo systemctl start apache2',
        { editeur: `${WEB}/actus.html`, sudo: true, contenu: '<h2>Actualités MMI</h2>\n<p>Festival MMI le 12 juin</p>\n' },
        'curl localhost/actus.html',
      ],
      bravo: 'Serveur relancé et page à jour : tu gères la production comme un pro !',
    },
  ];

  /** Défis de secours, contrôlés comme ceux de l'IA (chemins absolus). */
  function secours(COMMANDS) {
    return SECOURS.map(d => controler(d, COMMANDS).defi).filter(Boolean);
  }

  /* ============================================================
   * Génération complète d'une quête
   * ============================================================ */

  /**
   * Produit les 4 défis d'une nouvelle quête.
   * appelerIA(system, user) → Promise<{ texte, fournisseur }> (ou null si indisponible).
   * Retourne { defis, fournisseur, nbSecours, rejets, erreurIA }.
   */
  async function generer({ appelerIA, Shell, fs, state, tentatives = 2, aleatoire = Math.random }) {
    const COMMANDS = Shell.COMMANDS;
    const theme = THEMES[Math.floor(aleatoire() * THEMES.length)];
    const system = systemPrompt(listeCommandes(COMMANDS));
    let retenus = [];
    let rejets = [];
    let fournisseur = null;
    let erreurIA = null;

    if (appelerIA) {
      for (let essai = 0; essai < tentatives && retenus.length < NB_DEFIS; essai++) {
        try {
          const rep = await appelerIA(system, userPrompt(theme));
          fournisseur = (rep && rep.fournisseur) || fournisseur;
          const bruts = extraireJSON(rep && rep.texte);
          const controles = [];
          bruts.forEach((b, i) => {
            const r = controler(b, COMMANDS);
            if (r.defi) controles.push(r.defi);
            else rejets.push({ titre: (b && b.titre) || `défi ${i + 1}`, raison: r.erreur });
          });
          // On rejoue les défis déjà retenus + les nouveaux, dans l'ordre
          const sel = selectionner(Shell, fs, state, retenus.concat(controles), NB_DEFIS);
          retenus = sel.valides;
          rejets = rejets.concat(sel.rejets);
        } catch (e) {
          erreurIA = e.message || String(e);
          break; // IA injoignable : inutile d'insister
        }
      }
    } else {
      erreurIA = 'aucun accès à l\'IA dans cet environnement';
    }

    const deIA = retenus.length;
    if (retenus.length < NB_DEFIS) {
      const sel = selectionner(Shell, fs, state, retenus.concat(secours(COMMANDS)), NB_DEFIS);
      retenus = sel.valides;
    }
    // Numérotation : le défi n° N travaille dans defi_N. Les défis renumérotés
    // sont rejoués une dernière fois ; au moindre écart, on garde l'original.
    let finaux = retenus.slice(0, NB_DEFIS);
    const renumerotes = finaux.map((d, i) => renumeroter(d, i + 1));
    if (selectionner(Shell, fs, state, renumerotes, NB_DEFIS).valides.length === finaux.length) finaux = renumerotes;
    const defis = finaux.map((d, i) => sansSolution(d, i < deIA ? 'ia' : 'secours'));
    return { defis, fournisseur, nbSecours: defis.length - Math.min(deIA, defis.length), rejets, erreurIA, theme };
  }

  return {
    NB_DEFIS, BASE, THEMES, SECOURS,
    systemPrompt, userPrompt, listeCommandes,
    extraireJSON, controler, nommeUneCommande,
    preparer, verifier, reussi, selectionner, generer, secours, texteDefi,
    decrire, renumeroter,
  };
})();

if (typeof module !== 'undefined') module.exports = QueteIA;
