/* ============================================================
 * MMI Linux Quest — Interface du terminal (navigateur)
 * Gère : affichage, saisie, historique (flèches), complétion Tab,
 * éditeur nano (modale) et barre de progression.
 * ============================================================ */

(() => {
  const output = document.getElementById('output');
  const input = document.getElementById('cmdline');
  const promptEl = document.getElementById('prompt');
  const screen = document.getElementById('screen');
  const missionLabel = document.getElementById('mission-label');
  const progressBar = document.getElementById('progress-bar');
  const timerEl = document.getElementById('timer');

  /* Éditeur nano */
  const editor = document.getElementById('editor');
  const editorTitle = document.getElementById('editor-title');
  const editorArea = document.getElementById('editor-area');
  const editorSave = document.getElementById('editor-save');
  const editorQuit = document.getElementById('editor-quit');
  let editorCtx = null; // { path, user, writable }

  let histIndex = -1;
  let histDraft = '';

  /* ---------------- Affichage ---------------- */

  function print(text, cls, raw = false) {
    const span = document.createElement('span');
    span.textContent = raw ? text : text + '\n';
    if (cls) span.className = 'c-' + cls;
    output.appendChild(span);
    screen.scrollTop = screen.scrollHeight;
  }

  function clear() {
    output.innerHTML = '';
  }

  /* ---------------- Accès à l'IA (Quête IA) ----------------
   * Même principe que Code Coach (dépôt CCJS) : AUCUNE clé d'API dans la
   * page. Les requêtes passent par le Cloudflare Worker qui détient les
   * clés en secret : Mammouth AI d'abord, puis Claude (Anthropic) si
   * Mammouth refuse (crédits épuisés, quota...). Le worker n'accepte que
   * les pages servies depuis https://nico3807.github.io. */
  const IA_URL = 'https://round-lake-72da.nicolas-maurin1.workers.dev/';
  const IA_DELAI_MAX_MS = 120000;

  async function callAI(system, user) {
    const ctrl = new AbortController();
    const minuteur = setTimeout(() => ctrl.abort(), IA_DELAI_MAX_MS);
    try {
      const res = await fetch(IA_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: 'claude-haiku-5-5',
          max_tokens: 8192,
          thinking: { type: 'disabled' },
          system,
          messages: [{ role: 'user', content: user }],
        }),
        signal: ctrl.signal,
      });
      if (!res.ok) throw new Error(`serveur IA indisponible, code ${res.status}`);
      const data = await res.json();
      const texte = (data.content || []).filter(b => b.type === 'text').map(b => b.text).join('');
      return { texte, fournisseur: res.headers.get('X-AI-Provider') };
    } catch (e) {
      if (e.name === 'AbortError') throw new Error('l\'IA met trop de temps à répondre');
      if (e instanceof TypeError) throw new Error('serveur IA injoignable');
      throw e;
    } finally {
      clearTimeout(minuteur);
    }
  }

  /* ---------------- Moteur de jeu ---------------- */

  const game = new Game.GameEngine({
    print: (text, cls, raw) => print(text, cls, raw),
    clear,
    openEditor,
    onStateChange: updateHeader,
    onGameFinished: openCertModal,
    onLogout: showLogin,
    callAI,
  });

  function promptText() {
    const p = VFS.pretty(game.cwd);
    return `etudiant@serveur-mmi:${p}$ `;
  }

  const studentLabel = document.getElementById('student-label');

  function updateHeader() {
    if (!game.state) return;
    const total = MISSIONS.missions.length;
    const done = game.finished ? total : game.state.missionIndex;
    const m = game.currentMission();
    const ia = game.state.ia;
    const defi = game.iaDefi();
    // « Nouvelle quête » : seulement après les 18 missions, inactif pendant une génération
    const boutonQuete = document.getElementById('quest-btn');
    boutonQuete.hidden = !game.finished;
    boutonQuete.disabled = !!game.iaLoading;
    if (!game.finished) {
      missionLabel.textContent = `Mission ${m.id}/${total} — ${m.titre}`;
      progressBar.style.width = Math.round((done / total) * 100) + '%';
    } else if (game.iaLoading) {
      missionLabel.textContent = '🤖 Quête IA — l\'IA prépare tes défis…';
    } else if (defi) {
      missionLabel.textContent = `🤖 Quête IA — Défi ${ia.index + 1}/${ia.defis.length} — ${defi.titre}`;
      progressBar.style.width = Math.round((ia.index / ia.defis.length) * 100) + '%';
    } else {
      missionLabel.textContent = game.state.iaCertifiee
        ? '🏆 Jeu terminé — 🎓 18 missions et Quête IA certifiées'
        : '🏆 18 missions terminées — dernière étape : tape « quete-ia »';
      progressBar.style.width = '100%';
    }
    promptEl.textContent = promptText();
    studentLabel.textContent = game.player
      ? `👤 ${game.player.prenom} ${game.player.nom.toUpperCase()}`
      : '';
  }

  function tickTimer() {
    if (!game.state) return;
    const end = game.state.endTime || Date.now();
    const mins = Math.floor((end - game.state.startTime) / 60000);
    const h = Math.floor(mins / 60), mn = mins % 60;
    timerEl.textContent = `⏱ ${h}:${String(mn).padStart(2, '0')}`;
  }

  /* ---------------- Saisie ---------------- */

  /** Exécute une ligne comme si elle avait été tapée (affichée et gardée dans l'historique). */
  function executer(line) {
    print(promptText(), 'prompt', true);
    print(line + '\n', 'typed', true);
    game.execute(line);
    updateHeader();
  }

  function submit() {
    const line = input.value;
    input.value = '';
    histIndex = -1;
    histDraft = '';
    executer(line);
  }

  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      submit();
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      const h = game.state.history;
      if (!h.length) return;
      if (histIndex === -1) { histDraft = input.value; histIndex = h.length - 1; }
      else if (histIndex > 0) histIndex--;
      input.value = h[histIndex];
      requestAnimationFrame(() => input.setSelectionRange(input.value.length, input.value.length));
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      const h = game.state.history;
      if (histIndex === -1) return;
      histIndex++;
      if (histIndex >= h.length) { histIndex = -1; input.value = histDraft; }
      else input.value = h[histIndex];
    } else if (e.key === 'Tab') {
      e.preventDefault();
      autocomplete();
    } else if (e.key === 'l' && e.ctrlKey) {
      e.preventDefault();
      clear();
    } else if (e.key === 'c' && e.ctrlKey && !window.getSelection().toString()) {
      e.preventDefault();
      print(promptText(), 'prompt', true);
      print(input.value + '^C\n', 'typed', true);
      input.value = '';
    }
  });

  /* Clic n'importe où dans le terminal → focus sur la saisie */
  screen.addEventListener('mouseup', () => {
    if (!window.getSelection().toString()) input.focus();
  });

  /* ---------------- Copier-coller désactivé ----------------
   * Les étudiants doivent TAPER leurs commandes : coller (Ctrl+V, clic
   * droit, clic molette) ou glisser-déposer du texte est refusé dans la
   * ligne de commande et dans l'éditeur, et le texte du terminal ne peut
   * pas être copié. Les champs prénom / nom de l'accueil restent libres. */
  const NO_PASTE_MSG = '📋 Copier-coller désactivé : tape la commande toi-même, c\'est en tapant qu\'on la retient !';
  let lastNoPaste = 0;

  function warnNoPaste() {
    const now = Date.now();
    if (now - lastNoPaste < 300) return; // paste + beforeinput : un seul message par tentative
    lastNoPaste = now;
    if (editorCtx) {
      editorTitle.textContent = '📋 Coller est désactivé : tape ton texte toi-même.';
      clearTimeout(warnNoPaste.timer);
      warnNoPaste.timer = setTimeout(() => {
        if (editorCtx) editorTitle.textContent = editorCtx.title;
      }, 2500);
    } else {
      print(NO_PASTE_MSG + '\n', 'hint', true);
    }
  }

  function refuse(e) {
    e.preventDefault();
    warnNoPaste();
  }

  [input, editorArea].forEach((el) => {
    el.addEventListener('paste', refuse);
    el.addEventListener('drop', refuse);
    el.addEventListener('beforeinput', (e) => {
      if (/^insertFrom(Paste|Drop|Yank)/.test(e.inputType || '')) refuse(e);
    });
  });

  ['copy', 'cut'].forEach((type) => {
    document.addEventListener(type, (e) => {
      if (screen.contains(e.target) || screen.contains(document.activeElement)) refuse(e);
    });
  });

  /* ---------------- Complétion Tab ---------------- */

  function autocomplete() {
    const line = input.value;
    const beforeCursor = line.slice(0, input.selectionStart);
    const m = beforeCursor.match(/(^|[\s|>]+)([^\s|>]*)$/);
    if (!m) return;
    const partial = m[2];
    const isFirstWord = beforeCursor.trim() === partial
      || beforeCursor.trim() === 'sudo ' + partial;

    let candidates = [];
    if (isFirstWord && !partial.includes('/')) {
      candidates = Object.keys(Shell.COMMANDS).filter(c => c.startsWith(partial));
      if ('sudo'.startsWith(partial)) candidates.push('sudo');
    } else {
      /* Complétion de chemin */
      const slash = partial.lastIndexOf('/');
      const dirPart = slash >= 0 ? partial.slice(0, slash + 1) : '';
      const base = slash >= 0 ? partial.slice(slash + 1) : partial;
      const absDir = VFS.normalize(dirPart || '.', game.cwd);
      const node = game.fs.get(absDir);
      if (node && node.type === 'dir') {
        candidates = Object.entries(node.children)
          .filter(([name]) => name.startsWith(base) && (base.startsWith('.') || !name.startsWith('.')))
          .map(([name, child]) => dirPart + name + (child.type === 'dir' ? '/' : ''));
      }
    }
    candidates = [...new Set(candidates)].sort();
    if (!candidates.length) return;

    if (candidates.length === 1) {
      const completed = candidates[0] + (candidates[0].endsWith('/') ? '' : ' ');
      replacePartial(partial, completed);
    } else {
      /* Complète le préfixe commun, sinon liste les possibilités */
      let common = candidates[0];
      for (const c of candidates) {
        while (!c.startsWith(common)) common = common.slice(0, -1);
      }
      if (common.length > partial.length) {
        replacePartial(partial, common);
      } else {
        print(promptText() + line + '\n', 'prompt', true);
        print(candidates.map(c => c.replace(/\/$/, '')).join('  ') + '\n', null, true);
      }
    }
  }

  function replacePartial(partial, completed) {
    const pos = input.selectionStart;
    const before = input.value.slice(0, pos - partial.length);
    const after = input.value.slice(pos);
    input.value = before + completed + after;
    const newPos = (before + completed).length;
    input.setSelectionRange(newPos, newPos);
  }

  /* ---------------- Éditeur nano ---------------- */

  function openEditor(path, content, writable, user) {
    const title = `GNU nano (simulé) — ${VFS.pretty(path)}${writable ? '' : '  [lecture seule]'}`;
    editorCtx = { path, user, writable, title };
    editorTitle.textContent = title;
    editorArea.value = content;
    editor.classList.add('visible');
    editorArea.focus();
  }

  function closeEditor() {
    editor.classList.remove('visible');
    editorCtx = null;
    input.focus();
  }

  function saveEditor() {
    if (!editorCtx) return;
    game.saveFromEditor(editorCtx.path, editorArea.value, editorCtx.user);
    updateHeader();
  }

  editorSave.addEventListener('click', saveEditor);
  editorQuit.addEventListener('click', closeEditor);
  editorArea.addEventListener('keydown', (e) => {
    if (e.ctrlKey && (e.key === 'o' || e.key === 's')) { e.preventDefault(); saveEditor(); }
    if (e.ctrlKey && e.key === 'x') { e.preventDefault(); closeEditor(); }
    if (e.key === 'Escape') { e.preventDefault(); closeEditor(); }
  });

  /* ---------------- Fenêtres d'aide de la barre du haut ----------------
   * « 📋 Commandes » (mémo des commandes) et « 🌳 Arborescence » (schéma
   * de l'arborescence Linux) : ouverture par le bouton, fermeture par
   * « Fermer », Échap ou un clic à côté, puis retour au terminal. */
  function fenetreAide(modalId, btnId, closeId, avantOuverture) {
    const modal = document.getElementById(modalId);
    const closeBtn = document.getElementById(closeId);
    const fermer = () => { modal.classList.remove('visible'); input.focus(); };
    document.getElementById(btnId).addEventListener('click', () => {
      if (avantOuverture) avantOuverture();
      modal.classList.add('visible');
      closeBtn.focus();
    });
    closeBtn.addEventListener('click', fermer);
    modal.addEventListener('click', (e) => { if (e.target === modal) fermer(); });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && modal.classList.contains('visible')) { e.preventDefault(); fermer(); }
    });
    return fermer;
  }

  fenetreAide('memomodal', 'memo-btn', 'memo-close');
  fenetreAide('treemodal', 'tree-btn', 'tree-close');

  /* « 🔄 Nouvelle quête » : abandonne la Quête IA en cours et en demande
   * une autre (visible après les 18 missions). Passe par la commande
   * « quete-ia --nouvelle », affichée et gardée dans l'historique. */
  const questDesc = document.getElementById('questmodal-desc');
  const fermerQuete = fenetreAide('questmodal', 'quest-btn', 'quest-cancel', () => {
    const ia = game.state.ia;
    const defi = game.iaDefi();
    const certifiee = !!game.state.iaCertifiee;
    questDesc.textContent = (defi
      ? `Tu vas abandonner le défi en cours (défi ${ia.index + 1}/${ia.defis.length} « ${defi.titre} ») : `
        + 'la progression de cette quête sera perdue. L\'IA va te préparer 4 nouveaux défis.'
      : 'L\'IA va te préparer 4 nouveaux défis sur les notions des 18 missions.')
      + (certifiee ? ' Ta Quête IA déjà certifiée le reste.' : '')
      + ' Une nouvelle quête peut être demandée au plus une fois par minute.';
  });
  document.getElementById('quest-confirm').addEventListener('click', () => {
    fermerQuete();
    executer('quete-ia --nouvelle');
  });

  /* ---------------- Pop-up du certificat PDF ---------------- */

  const certModal = document.getElementById('certmodal');
  const certTitle = document.getElementById('certmodal-title');
  const certDesc = document.getElementById('certmodal-desc');
  const certIdentity = document.getElementById('cert-identity');
  const certError = document.getElementById('cert-error');
  const certGenerate = document.getElementById('cert-generate');
  const certCancel = document.getElementById('cert-cancel');

  function openCertModal() {
    certError.textContent = '';
    certIdentity.textContent = `👤 ${game.player.prenom} ${game.player.nom.toUpperCase()}`;
    if (game.finished) {
      const ia = game.iaStats();
      certTitle.textContent = '🏆 Certificat de réussite';
      certDesc.innerHTML = 'Félicitations, tu as terminé les 18 missions de MMI Linux Quest !<br>'
        + 'Ton certificat officiel en PDF (avec l\'historique de toutes tes commandes) '
        + (ia.certifiee
          ? 'certifie les <b>18 missions et la Quête IA</b>. '
          : 'certifie les 18 missions. La Quête IA y figure comme <b>non certifiée</b> '
            + (ia.commencee ? `(${ia.reussis}/${ia.total} défis réussis)` : '(pas encore commencée)')
            + ' : réussis ses 4 défis pour qu\'elle soit certifiée. ')
        + '<b>Garde ce PDF</b> : il permet aussi de reprendre ta partie sur un autre poste. Il sera établi au nom de :';
    } else {
      const s = game.getStats();
      certTitle.textContent = '📜 Attestation de parcours';
      certDesc.innerHTML = `Séance terminée avant la fin du jeu ? Pas de souci !<br>`
        + `Le document PDF portera la mention <b>« NON TERMINÉ »</b> `
        + `(${s.missionsDone}/${s.missionsTotal} missions réussies) et inclura `
        + `l'historique de tes commandes. <b>Garde ce PDF</b> : il te permettra de reprendre ta partie, même sur un autre poste. Il sera établi au nom de :`;
    }
    certModal.classList.add('visible');
    certGenerate.focus();
  }

  function closeCertModal() {
    certModal.classList.remove('visible');
    input.focus();
  }

  async function generateCertificate() {
    const { prenom, nom } = game.player;
    certError.textContent = '';
    certGenerate.disabled = true;
    certGenerate.textContent = 'Génération en cours…';
    try {
      const res = await Certificate.generate({
        prenom, nom,
        stats: game.getStats(),
        history: game.state.history,
        sauvegarde: game.exportSave(),
      });
      closeCertModal();
      const mention = game.finished ? `Bravo ${prenom} !` : `(mention « Non terminé » — reviens le compléter !)`;
      print(`📜 Certificat PDF généré et téléchargé (${res.pages} page${res.pages > 1 ? 's' : ''}). ${mention}\n`, 'success', true);
      if (!res.logosOk) {
        print('⚠️  Les logos n\'ont pas pu être intégrés (ouverture en fichier local ?) — le certificat reste valide.\n', 'hint', true);
      }
    } catch (e) {
      certError.textContent = 'Échec de la génération du PDF : ' + e.message;
    } finally {
      certGenerate.disabled = false;
      certGenerate.textContent = '📜 Télécharger le certificat PDF';
    }
  }

  certGenerate.addEventListener('click', generateCertificate);
  certCancel.addEventListener('click', () => {
    closeCertModal();
    print('Tu pourras générer ton certificat à tout moment avec la commande « certificat »\nou le bouton 📜 de la barre du bas.\n', 'info', true);
  });

  /* Bouton « certificat » de la barre du bas : disponible à tout moment */
  const hintCert = document.getElementById('hint-cert');
  hintCert.addEventListener('click', openCertModal);
  hintCert.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openCertModal(); }
  });

  /* ---------------- Écran d'identification ---------------- */

  const loginModal = document.getElementById('loginmodal');
  const loginPrenom = document.getElementById('login-prenom');
  const loginNom = document.getElementById('login-nom');
  const loginError = document.getElementById('login-error');
  const loginStart = document.getElementById('login-start');
  const loginSessions = document.getElementById('login-sessions');
  const loginList = document.getElementById('login-list');

  /** Affiche l'écran d'identification (au chargement et à chaque changement d'étudiant). */
  function showLogin() {
    loginError.textContent = '';
    loginPrenom.value = '';
    loginNom.value = '';
    studentLabel.textContent = '';

    /* Parties déjà présentes sur ce poste */
    const players = game.listPlayers();
    loginList.innerHTML = '';
    loginSessions.hidden = players.length === 0;
    for (const p of players) {
      const btn = document.createElement('button');
      btn.className = 'login-session';
      btn.type = 'button';
      const name = document.createElement('span');
      name.textContent = `👤 ${p.prenom} ${p.nom.toUpperCase()}`;
      const prog = document.createElement('span');
      prog.className = 'progress' + (p.finished ? ' done' : '');
      prog.textContent = p.finished ? '🏆 terminé' : `mission ${p.missionsDone + 1}/${p.missionsTotal}`;
      btn.appendChild(name);
      btn.appendChild(prog);
      btn.addEventListener('click', () => beginSession(p.prenom, p.nom));
      loginList.appendChild(btn);
    }

    loginModal.classList.add('visible');
    loginPrenom.focus();
  }

  /** Démarre (ou reprend) la session de l'étudiant identifié. */
  /* Reprise depuis un certificat PDF (changement de poste) */
  const loginImport = document.getElementById('login-import');
  const loginFile = document.getElementById('login-file');
  let messageImport = null;
  const ERREURS_IMPORT = {
    pas_pdf: 'Ce fichier n\'est pas un PDF. Choisis le certificat ou l\'attestation téléchargé(e) depuis le jeu.',
    aucune: 'Ce PDF ne contient pas de sauvegarde de partie. Seuls les certificats et attestations '
      + 'téléchargés depuis le jeu après sa mise à jour de décembre 2026 en contiennent une.',
    abimee: 'Ce PDF a été modifié ou abîmé : la sauvegarde qu\'il contient n\'est plus valide.',
    illisible: 'La sauvegarde contenue dans ce PDF est illisible.',
    contenu: 'La sauvegarde contenue dans ce PDF est incomplète.',
  };

  loginImport.addEventListener('click', () => loginFile.click());
  loginFile.addEventListener('change', async () => {
    const fichier = loginFile.files[0];
    loginFile.value = '';
    if (!fichier) return;
    loginError.textContent = '';
    try {
      const texte = new TextDecoder('latin1').decode(await fichier.arrayBuffer());
      const lu = Game.extraireSauvegarde(texte);
      if (lu.erreur) { loginError.textContent = ERREURS_IMPORT[lu.erreur]; return; }
      const res = game.importSave(lu.data);
      if (res.erreur === 'plus_avance') {
        loginError.textContent = `La partie de ${res.player.prenom} ${res.player.nom.toUpperCase()} déjà enregistrée `
          + 'sur ce poste est plus avancée que celle du certificat : elle est conservée. Clique sur ton nom dans la liste pour la reprendre.';
        return;
      }
      if (res.erreur) { loginError.textContent = ERREURS_IMPORT[res.erreur]; return; }
      messageImport = `📂 Partie de ${res.player.prenom} reprise depuis le certificat « ${fichier.name} » : `
        + 'tu continues exactement où tu t\'étais arrêté(e).';
      beginSession(res.player.prenom, res.player.nom);
    } catch (e) {
      loginError.textContent = 'Lecture du fichier impossible : ' + e.message;
    }
  });

  function beginSession(prenom, nom) {
    prenom = prenom.trim();
    nom = nom.trim();
    if (!prenom || !nom) {
      loginError.textContent = 'Merci d\'indiquer ton prénom ET ton nom.';
      (prenom ? loginNom : loginPrenom).focus();
      return;
    }
    loginModal.classList.remove('visible');
    clear();
    const resumed = game.startForPlayer(prenom, nom);
    if (messageImport) {
      print(messageImport + '\n', 'success', true);
      print('', null);
      messageImport = null;
    } else if (resumed) {
      print(`💾 Bon retour ${game.player.prenom} ! Ta partie reprend là où tu l'avais laissée.\n`, 'info', true);
      print('', null);
    }
    game.printWelcome();
    updateHeader();
    tickTimer();
    input.focus();
  }

  loginStart.addEventListener('click', () => beginSession(loginPrenom.value, loginNom.value));
  [loginPrenom, loginNom].forEach(el => el.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { e.preventDefault(); beginSession(loginPrenom.value, loginNom.value); }
  }));

  /* Bouton « changer d'étudiant » de la barre du bas */
  const hintLogout = document.getElementById('hint-logout');
  const doLogout = () => { if (game.player) game.logoutRequest(null); };
  hintLogout.addEventListener('click', doLogout);
  hintLogout.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); doLogout(); }
  });

  /* ---------------- Démarrage ---------------- */

  showLogin();
  setInterval(tickTimer, 10000);
})();
