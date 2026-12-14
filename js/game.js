/* ============================================================
 * MMI Linux Quest — Moteur de jeu
 * Gère : l'état du jeu, le monde initial, le cycle des missions,
 * les indices progressifs, la sauvegarde et le certificat final.
 * ============================================================ */

const Game = (() => {

  const V = (typeof VFS !== 'undefined' ? VFS : require('./vfs.js'));
  const M = (typeof MISSIONS !== 'undefined' ? MISSIONS : require('./missions.js'));
  const Q = (typeof QueteIA !== 'undefined' ? QueteIA : require('./quete-ia.js'));
  const { HOME } = V;

  /** Délai minimal entre deux demandes de quête à l'IA (limite les coûts). */
  const IA_DELAI_MS = 60 * 1000;

  /* v3 : sessions nominatives — une sauvegarde par étudiant sur le poste */
  const SAVE_PREFIX = 'mmi-linux-quest-v3';
  const REGISTRY_KEY = `${SAVE_PREFIX}:etudiants`;

  /** Identifiant technique à partir d'un nom (accents/espaces retirés). */
  function slug(s) {
    return String(s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
      .replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '') || 'x';
  }

  class GameEngine {
    /**
     * ui : callbacks fournis par l'interface (terminal web ou tests) :
     *  print(text, cls), clear(), openEditor(path, content, writable, user),
     *  onStateChange(), storage {get, set, remove} (facultatif)
     */
    constructor(ui) {
      this.ui = ui;
      this.storage = ui.storage || defaultStorage();
      this.fs = null;
      this.cwd = HOME;
      this.state = null;
      this.finished = false;
      this.player = null; // { prenom, nom } — demandé en début de session
    }

    /* ---------------- Sessions nominatives ---------------- */

    /** Liste des étudiants ayant une partie enregistrée sur ce poste. */
    listPlayers() {
      try {
        const arr = JSON.parse(this.storage.get(REGISTRY_KEY) || '[]');
        return Array.isArray(arr) ? arr : [];
      } catch { return []; }
    }

    playerId() { return `${slug(this.player.nom)}_${slug(this.player.prenom)}`; }

    saveKey() { return `${SAVE_PREFIX}:save:${this.playerId()}`; }

    /**
     * Démarre la session d'un étudiant : reprend sa sauvegarde si elle
     * existe sur ce poste, sinon crée une nouvelle partie.
     * Retourne true si une partie a été reprise.
     */
    startForPlayer(prenom, nom) {
      this.player = { prenom: String(prenom).trim(), nom: String(nom).trim() };
      const resumed = this.loadSave();
      if (!resumed) this.newGame();
      this.updateRegistry();
      this.ui.onStateChange && this.ui.onStateChange();
      return resumed;
    }

    /** Met à jour l'annuaire des parties du poste (pour l'écran d'accueil). */
    updateRegistry() {
      if (!this.player) return;
      try {
        const M2 = (typeof MISSIONS !== 'undefined' ? MISSIONS : require('./missions.js'));
        const players = this.listPlayers().filter(p => p.id !== this.playerId());
        players.unshift({
          id: this.playerId(),
          prenom: this.player.prenom,
          nom: this.player.nom,
          missionsDone: this.finished ? M2.missions.length : this.state.missionIndex,
          missionsTotal: M2.missions.length,
          finished: this.finished,
          lastPlayed: Date.now(),
        });
        this.storage.set(REGISTRY_KEY, JSON.stringify(players));
      } catch { /* stockage indisponible */ }
    }

    /** Fin de session : sauvegarde et retour à l'écran d'identification. */
    logoutRequest(ctx) {
      this.save();
      if (ctx && ctx.sink) {
        ctx.sink.line(`Session de ${this.player.prenom} sauvegardée sur ce poste. À bientôt ! 👋`, 'success');
      }
      if (this.ui.onLogout) this.ui.onLogout();
      else if (ctx && ctx.sink) {
        ctx.sink.line('(Le changement d\'étudiant n\'est disponible que dans le navigateur.)', 'info');
      }
    }

    newGame() {
      this.fs = new V.FileSystem();
      this.cwd = HOME;
      this.finished = false;
      this.state = {
        missionIndex: 0,
        hintLevel: 0,
        hintsUsedTotal: 0,
        startTime: Date.now(),
        endTime: null,
        used: new Set(),
        catted: new Set(),
        usedAppend: false,
        flags: {},
        services: {},
        verif: { cat: {}, curl: {}, perms: {} },
        history: [],
        ia: null, // Quête IA en cours ou dernière quête, voir startAIQuest
        iaCertifiee: null, // trace de la quête complète réussie (certifiée)
      };
      this.buildWorld();
      this.startMission(0, true);
      this.save();
    }

    /** Construit l'arborescence Linux de départ. */
    buildWorld() {
      const fs = this.fs;
      for (const d of ['bin', 'etc', 'tmp', 'usr', 'var']) fs.mkdir('/' + d, 'root', true);
      fs.mkdir('/var/www', 'root', true);
      fs.mkdir('/home', 'root', true);
      fs.mkdir(HOME, 'root', true);
      // Le home appartient à l'étudiant, mais /home reste à root
      fs.get(HOME).owner = 'etudiant';
      fs.mkdir(`${HOME}/missions`, 'etudiant', true);
      fs.writeFile(`${HOME}/README.txt`,
        `Bienvenue sur le serveur d'entraînement du département MMI ! 🎓

Ta première mission t'attend dans le dossier « missions » :
lis le fichier nommé mission_01.txt.

Rappels utiles à tout moment :
  aide         → liste des commandes disponibles
  mission      → rappelle la mission en cours
  indice       → un coup de pouce (jamais la réponse !)
  progression  → où en es-tu dans le jeu
`, 'etudiant');
    }

    /* ---------------- Cycle des missions ---------------- */

    currentMission() {
      return M.missions[this.state.missionIndex] || null;
    }

    startMission(index, silentIntro = false) {
      const m = M.missions[index];
      if (!m) return;
      this.state.missionIndex = index;
      this.state.hintLevel = 0;
      this.state.used = new Set();
      m.setup({ fs: this.fs, state: this.state });
      this.fs.writeFile(m.fichier, m.texte, 'etudiant');
      const p = V.pretty(m.fichier);
      if (!silentIntro) {
        this.ui.print('', null);
        this.ui.print(`📬 Nouvelle mission débloquée : « ${m.titre} »`, 'mission');
        this.ui.print(`   Lis les consignes dans le fichier ${p}`, 'mission');
      }
      this.ui.onStateChange && this.ui.onStateChange();
    }

    /** Appelé après chaque commande : vérifie la mission en cours. */
    checkMission() {
      if (this.finished) { this.checkAIDefi(); return; }
      const m = this.currentMission();
      if (!m) return;
      const ctx = { fs: this.fs, state: this.state, cwd: this.cwd };
      let ok = false;
      try { ok = m.check(ctx); } catch { ok = false; }
      if (!ok) return;

      this.ui.print('', null);
      this.ui.print(`✅ MISSION ${m.id} RÉUSSIE — ${m.titre}`, 'success');
      if (m.bravo) this.ui.print(m.bravo, 'success');

      const next = this.state.missionIndex + 1;
      if (next < M.missions.length) {
        this.startMission(next);
      } else {
        this.finishGame();
      }
      this.save();
    }

    finishGame() {
      this.finished = true;
      this.state.endTime = Date.now();
      const mins = Math.round((this.state.endTime - this.state.startTime) / 60000);
      const h = Math.floor(mins / 60), mn = mins % 60;
      const duree = h > 0 ? `${h} h ${String(mn).padStart(2, '0')} min` : `${mn} min`;
      this.ui.print('', null);
      this.ui.print(
        `
   ██████████████████████████████████████████████████████
   █                                                    █
   █          🏆  CERTIFICAT MMI LINUX QUEST  🏆         █
   █                                                    █
   █   Décerné à : etudiant@serveur-mmi                 █
   █                                                    █
   █   Pour avoir maîtrisé le terminal Linux :          █
   █   navigation, fichiers, droits, sudo, apt,         █
   █   services système et déploiement web !            █
   █                                                    █
   █   Durée du parcours : ${duree.padEnd(27)}█
   █   Indices utilisés  : ${String(this.state.hintsUsedTotal).padEnd(27)}█
   █                                                    █
   █   Félicitations, futur(e) pro du multimédia ! 🎓   █
   █                                                    █
   ██████████████████████████████████████████████████████
`, 'success');
      this.ui.print('Le jeu est terminé, mais le terminal reste ouvert : entraîne-toi librement !', 'info');
      this.ui.print('📜 Pour télécharger ton certificat officiel en PDF : tape  certificat', 'mission');
      this.ui.print('🤖 Dernière étape : la Quête IA ! Tape  quete-ia  : une IA te prépare 4 nouveaux défis', 'mission');
      this.ui.print('   sur les notions des 18 missions. Réussis-les tous : ils seront certifiés avec tes missions.', 'mission');
      this.ui.print('Pour tout recommencer : reset --confirm', 'info');
      this.ui.onStateChange && this.ui.onStateChange();
      this.ui.onGameFinished && this.ui.onGameFinished();
    }

    /** Statistiques pour le certificat PDF. */
    getStats() {
      const M2 = (typeof MISSIONS !== 'undefined' ? MISSIONS : require('./missions.js'));
      const mins = Math.round(((this.state.endTime || Date.now()) - this.state.startTime) / 60000);
      const h = Math.floor(mins / 60), mn = mins % 60;
      return {
        duree: h > 0 ? `${h} h ${String(mn).padStart(2, '0')} min` : `${mn} min`,
        missionsTotal: M2.missions.length,
        missionsDone: this.finished ? M2.missions.length : this.state.missionIndex,
        finished: this.finished,
        indices: this.state.hintsUsedTotal,
        date: new Date(this.state.endTime || Date.now())
          .toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }),
        ia: this.iaStats(),
      };
    }

    /* ---------------- Quête IA (certifiée une fois les 4 défis réussis) ---------------- */

    /**
     * Résumé de la Quête IA pour le certificat (null tant que les 18
     * missions ne sont pas terminées : la quête n'est pas encore accessible).
     *  - certifiee : une quête complète (4/4 défis) a été réussie. Elle reste
     *    certifiée même si l'étudiant relance ensuite une nouvelle quête ;
     *  - sinon : quête non commencée (commencee = false) ou en cours, NON certifiée.
     */
    iaStats() {
      if (!this.finished) return null;
      const ia = this.state.ia;
      const historyStart = ia ? ia.historyStart : undefined;
      // Sauvegardes antérieures : une quête terminée vaut certification
      const cert = this.state.iaCertifiee || (ia && ia.status === 'done' ? this.iaCertification(ia) : null);
      if (cert) {
        return {
          certifiee: true,
          commencee: true,
          total: cert.defis.length,
          reussis: cert.defis.length,
          defis: cert.defis.map(d => ({ ...d, reussi: true })),
          indices: cert.indices,
          theme: cert.theme,
          date: cert.date,
          historyStart,
        };
      }
      if (!ia || !ia.defis || !ia.defis.length) {
        return { certifiee: false, commencee: false, total: Q.NB_DEFIS, reussis: 0, defis: [], indices: 0, theme: null, historyStart };
      }
      return {
        certifiee: false,
        commencee: true,
        total: ia.defis.length,
        reussis: ia.results.filter(Boolean).length,
        defis: ia.defis.map((d, i) => ({ titre: d.titre, notions: d.notions, reussi: !!ia.results[i], source: d.source })),
        indices: ia.hintsUsed,
        theme: ia.theme,
        historyStart,
      };
    }

    /** Trace d'une quête entièrement réussie (ce qui sera certifié). */
    iaCertification(ia) {
      return {
        date: new Date(ia.endTime || Date.now())
          .toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }),
        theme: ia.theme || null,
        indices: ia.hintsUsed || 0,
        defis: ia.defis.map(d => ({ titre: d.titre, notions: d.notions, source: d.source })),
      };
    }

    /** Défi IA en cours (null si aucune quête active). */
    iaDefi() {
      const ia = this.state.ia;
      return ia && ia.status === 'active' ? ia.defis[ia.index] : null;
    }

    /**
     * Commande « quete-ia » : génère une quête de 4 défis par l'IA.
     * Disponible seulement après les 18 missions. Retourne la promesse
     * de génération (utile aux tests), ou null.
     */
    startAIQuest(ctx, args = []) {
      const say = (t, c) => (ctx && ctx.sink ? ctx.sink.line(t, c) : this.ui.print(t, c));
      if (!this.finished) {
        say('🔒 La Quête IA se débloque après les 18 missions. Courage, continue !', 'info');
        return null;
      }
      if (this.iaLoading) {
        say('⏳ L\'IA prépare déjà tes défis, patiente encore un peu...', 'info');
        return this.iaPromise;
      }
      const ia = this.state.ia;
      const nouvelle = args.includes('--nouvelle');
      if (ia && ia.status === 'active' && !nouvelle) {
        say(`🤖 Quête IA en cours : défi ${ia.index + 1}/${ia.defis.length} — ${ia.defis[ia.index].titre}`, 'mission');
        say('   Pour l\'abandonner et en générer une nouvelle : quete-ia --nouvelle', 'info');
        return null;
      }
      const attente = this.state.iaLastGen ? IA_DELAI_MS - (Date.now() - this.state.iaLastGen) : 0;
      if (attente > 0) {
        say(`⏳ Attends encore ${Math.ceil(attente / 1000)} s avant de demander une nouvelle quête à l'IA.`, 'info');
        return null;
      }
      this.iaPromise = this.generateAIQuest();
      return this.iaPromise;
    }

    async generateAIQuest() {
      const S = (typeof Shell !== 'undefined' ? Shell : require('./commands.js'));
      const print = (t, c) => this.ui.print(t, c);
      const h = this.state.history;
      const debutHistorique = h.length && /^quete-ia\b/.test(h[h.length - 1]) ? h.length - 1 : h.length;
      this.iaLoading = true;
      this.state.iaLastGen = Date.now();
      this.ui.onStateChange && this.ui.onStateChange();
      print('', null);
      print('🤖 L\'IA prépare 4 défis sur mesure à partir des notions des 18 missions...', 'mission');
      print('   (cela peut prendre jusqu\'à une minute : chaque défi est testé avant de t\'être proposé)', 'info');

      let res = null;
      try {
        res = await Q.generer({ appelerIA: this.ui.callAI || null, Shell: S, fs: this.fs, state: this.state });
      } catch (e) {
        res = null;
      }
      this.iaLoading = false;
      if (!res || !res.defis.length) {
        print('❌ Impossible de préparer la Quête IA pour le moment. Réessaie dans une minute : quete-ia', 'error');
        this.ui.onStateChange && this.ui.onStateChange();
        return;
      }

      // Nouvelle quête : on repart d'un dossier ~/quete_ia vide
      if (this.fs.exists(Q.BASE)) this.fs.remove(Q.BASE, 'root', true);
      this.fs.mkdir(Q.BASE, 'etudiant', true);
      for (let i = 1; i <= 9; i++) {
        const f = `${HOME}/missions/quete_ia_${i}.txt`;
        if (this.fs.exists(f)) this.fs.remove(f, 'root');
      }
      const precedente = this.state.ia;
      this.state.ia = {
        status: 'active',
        defis: res.defis,
        results: res.defis.map(() => false),
        index: 0,
        hintLevel: 0,
        hintsUsed: 0,
        theme: res.nbSecours < res.defis.length ? res.theme : null, // pas de thème pour des défis de secours
        fournisseur: res.fournisseur,
        nbSecours: res.nbSecours,
        startTime: Date.now(),
        endTime: null,
        quetes: (precedente && precedente.quetes) || 0,
        historyStart: precedente && precedente.historyStart != null ? precedente.historyStart : debutHistorique,
      };

      print('', null);
      if (res.nbSecours === res.defis.length) {
        print(`⚠️  L'IA n'est pas disponible pour le moment${res.erreurIA ? ` (${res.erreurIA})` : ''}.`, 'hint');
        print('   Voici 4 défis de secours préparés par l\'équipe pédagogique.', 'hint');
      } else if (res.nbSecours > 0) {
        print(`⚠️  L'IA a proposé ${res.defis.length - res.nbSecours} défi(s) valide(s) : ${res.nbSecours} défi(s) de secours complète(nt) la quête.`, 'hint');
      } else {
        print(`✨ L'IA a créé ta quête sur le thème : ${res.theme}.`, 'success');
      }
      print('🎓 Réussis les 4 défis : la Quête IA sera alors certifiée sur ton certificat PDF.', 'info');
      print('🔎 À tout moment, tape « verifier » pour voir les objectifs remplis (✔) et ceux à faire (✘).', 'info');
      this.startIADefi(0);
      this.save();
      this.ui.onStateChange && this.ui.onStateChange();
    }

    /** Prépare le défi IA n° i et écrit ses consignes dans ~/missions. */
    startIADefi(i) {
      const ia = this.state.ia;
      const d = ia.defis[i];
      ia.index = i;
      ia.hintLevel = 0;
      this.state.used = new Set();
      Q.preparer(this.fs, this.state, d.setup);
      const fichier = `${HOME}/missions/quete_ia_${i + 1}.txt`;
      this.fs.writeFile(fichier, Q.texteDefi(d, i, ia.defis.length), 'etudiant');
      this.ui.print('', null);
      this.ui.print(`📬 Quête IA — défi ${i + 1}/${ia.defis.length} débloqué : « ${d.titre} »`, 'mission');
      this.ui.print(`   Lis les consignes dans le fichier ${V.pretty(fichier)}`, 'mission');
      this.ui.onStateChange && this.ui.onStateChange();
    }

    /**
     * Commande « verifier » : liste les objectifs du défi IA en cours,
     * remplis (✔) ou à faire (✘), sans dévoiler la commande attendue.
     */
    verifyAIDefi(ctx) {
      if (!this.finished) {
        ctx.sink.line('🔎 La commande « verifier » sert pendant la Quête IA, après les 18 missions.', 'info');
        ctx.sink.line('   Pour une mission, relis ses objectifs avec « mission » et demande un « indice ».', 'info');
        return;
      }
      const d = this.iaDefi();
      if (!d) {
        ctx.sink.line(this.iaLoading
          ? '⏳ L\'IA prépare encore tes défis, patiente un peu...'
          : '🔎 Aucun défi IA en cours. Tape « quete-ia » pour lancer une quête.', 'info');
        return;
      }
      const ia = this.state.ia;
      const env = { fs: this.fs, state: this.state, cwd: this.cwd };
      ctx.sink.line(`🔎 Quête IA — défi ${ia.index + 1}/${ia.defis.length} « ${d.titre} » : où en es-tu ?`, 'mission');
      let remplis = 0;
      d.verifs.forEach((c) => {
        let ok = false;
        try { ok = Q.verifier(env, c); } catch { ok = false; }
        if (ok) remplis++;
        ctx.sink.line(`   ${ok ? '✔' : '✘'} ${Q.decrire(c)}`, ok ? 'success' : 'error');
      });
      ctx.sink.line(remplis === d.verifs.length
        ? '   Tous les objectifs sont remplis !'
        : `   ${remplis}/${d.verifs.length} objectif(s) rempli(s). Relis la consigne pour les ✘ (« mission »), ou demande un « indice ».`,
      'info');
    }

    /** Après chaque commande (jeu terminé) : vérifie le défi IA en cours. */
    checkAIDefi() {
      const d = this.iaDefi();
      if (!d) return;
      if (!Q.reussi({ fs: this.fs, state: this.state, cwd: this.cwd }, d)) return;
      const ia = this.state.ia;
      ia.results[ia.index] = true;
      this.ui.print('', null);
      this.ui.print(`✅ QUÊTE IA — DÉFI ${ia.index + 1} RÉUSSI — ${d.titre}`, 'success');
      if (d.bravo) this.ui.print(d.bravo, 'success');
      if (ia.index + 1 < ia.defis.length) {
        this.startIADefi(ia.index + 1);
      } else {
        ia.status = 'done';
        ia.endTime = Date.now();
        ia.quetes = (ia.quetes || 0) + 1;
        this.state.iaCertifiee = this.iaCertification(ia);
        this.ui.print('', null);
        this.ui.print(`🤖 QUÊTE IA TERMINÉE : ${ia.results.filter(Boolean).length}/${ia.defis.length} défis réussis. Bravo !`, 'success');
        this.ui.print('🎓 Tout est fait : tes 18 missions ET ta Quête IA sont maintenant certifiées.', 'success');
        this.ui.print('   Tape  certificat  pour télécharger ton certificat complet.', 'mission');
        this.ui.print('   Envie de nouveaux défis ? Tape  quete-ia  pour une nouvelle quête (entraînement).', 'mission');
        this.ui.onStateChange && this.ui.onStateChange();
        this.ui.onGameFinished && this.ui.onGameFinished();
      }
      this.save();
    }

    /**
     * Commande « certificat » : ouvre la fenêtre du certificat.
     * Disponible à tout moment — avant la fin, le document portera
     * la mention « NON TERMINÉ » (utile si la séance s'achève avant
     * la fin du parcours).
     */
    requestCertificate(ctx) {
      if (!this.ui.onGameFinished) {
        ctx.sink && ctx.sink.line('(La génération du certificat n\'est disponible que dans le navigateur.)', 'info');
        return;
      }
      if (!this.finished && ctx.sink) {
        const stats = this.getStats();
        ctx.sink.line(`Parcours en cours (${stats.missionsDone}/${stats.missionsTotal} missions) : le document portera la mention « NON TERMINÉ ».`, 'info');
        ctx.sink.line('Tu pourras rééditer un certificat complet quand tu auras tout terminé. 💪', 'info');
      }
      this.ui.onGameFinished();
    }

    /* ---------------- Indices (jamais la réponse) ---------------- */

    giveHint(ctx) {
      const m = this.currentMission();
      if (this.finished) {
        const d = this.iaDefi();
        if (!d) {
          ctx.sink.line(this.iaLoading
            ? '⏳ L\'IA prépare encore tes défis, patiente un peu...'
            : 'Le jeu est terminé, plus besoin d\'indices ! 🎉 (Envie de nouveaux défis ? Tape « quete-ia ».)');
          return;
        }
        const ia = this.state.ia;
        const lvl = Math.min(ia.hintLevel, d.indices.length - 1);
        ctx.sink.line(`💡 Indice ${lvl + 1}/${d.indices.length} — Quête IA, défi ${ia.index + 1} :`, 'hint');
        ctx.sink.line('   ' + d.indices[lvl], 'hint');
        ctx.sink.line(ia.hintLevel < d.indices.length - 1
          ? '   (retape « indice » pour un indice plus précis)'
          : '   (c\'était l\'indice le plus précis — relis aussi le défi avec « mission »)', 'info');
        if (ia.hintLevel < d.indices.length) { ia.hintLevel++; ia.hintsUsed++; }
        this.save();
        return;
      }
      if (!m) return;
      const level = Math.min(this.state.hintLevel, m.indices.length - 1);
      ctx.sink.line(`💡 Indice ${level + 1}/${m.indices.length} — Mission ${m.id} :`, 'hint');
      ctx.sink.line('   ' + m.indices[level], 'hint');
      if (this.state.hintLevel < m.indices.length - 1) {
        ctx.sink.line('   (retape « indice » pour un indice plus précis)', 'info');
      } else {
        ctx.sink.line('   (c\'était l\'indice le plus précis — relis aussi la mission avec « mission »)', 'info');
      }
      if (this.state.hintLevel < m.indices.length) {
        this.state.hintLevel++;
        this.state.hintsUsedTotal++;
      }
      this.save();
    }

    remindMission(ctx) {
      const m = this.currentMission();
      if (this.finished) {
        const d = this.iaDefi();
        if (d) {
          const ia = this.state.ia;
          ctx.sink.line(`Quête IA — défi en cours : n°${ia.index + 1}/${ia.defis.length} — ${d.titre}`, 'mission');
          ctx.sink.line(`Consignes complètes dans le fichier ~/missions/quete_ia_${ia.index + 1}.txt`, 'mission');
        } else {
          ctx.sink.line('🎉 Toutes les missions sont terminées !', 'success');
          ctx.sink.line(this.iaLoading ? '⏳ L\'IA prépare ta Quête IA...' : '🤖 Envie de nouveaux défis ? Tape « quete-ia ».', 'info');
        }
        return;
      }
      if (!m) return;
      ctx.sink.line(`Mission en cours : n°${m.id} — ${m.titre}`, 'mission');
      ctx.sink.line(`Consignes complètes dans le fichier ${V.pretty(m.fichier)}`, 'mission');
    }

    showProgress(ctx) {
      const idx = this.finished ? M.missions.length : this.state.missionIndex;
      ctx.sink.line(`Progression : ${idx}/${M.missions.length} missions réussies`, 'info');
      M.missions.forEach((m, i) => {
        const done = i < idx;
        const current = i === idx && !this.finished;
        const icon = done ? '✅' : current ? '👉' : '🔒';
        const title = done || current ? m.titre : '???';
        ctx.sink.line(` ${icon} Mission ${String(m.id).padStart(2)} : ${title}`, done ? 'success' : current ? 'mission' : null);
      });
      const mins = Math.round(((this.state.endTime || Date.now()) - this.state.startTime) / 60000);
      ctx.sink.line(`Temps de jeu : ${mins} min — Indices utilisés : ${this.state.hintsUsedTotal}`, 'info');
      const ia = this.state.ia;
      if (this.finished && this.state.iaCertifiee) {
        ctx.sink.line('🎓 Quête IA certifiée (une quête complète de 4 défis réussie).', 'success');
      }
      if (this.finished && ia && ia.defis && ia.defis.length) {
        ctx.sink.line(`🤖 Quête IA : ${ia.results.filter(Boolean).length}/${ia.defis.length} défis réussis`
          + (this.state.iaCertifiee ? '' : ' (certifiée quand les 4 sont réussis)'), 'info');
        ia.defis.forEach((d, i) => {
          const done = !!ia.results[i];
          const current = ia.status === 'active' && i === ia.index;
          ctx.sink.line(` ${done ? '✅' : current ? '👉' : '🔒'} Défi IA ${i + 1} : ${done || current ? d.titre : '???'}`,
            done ? 'success' : current ? 'mission' : null);
        });
      } else if (this.finished) {
        ctx.sink.line('🤖 Quête IA : pas encore lancée — tape « quete-ia » (4 défis à réussir pour la certifier).', 'info');
      }
    }

    /* ---------------- Callbacks appelés par le shell ---------------- */

    clearScreen() { this.ui.clear && this.ui.clear(); }

    openEditor(path, content, writable, user) {
      this.ui.openEditor(path, content, writable, user);
    }

    /** Appelé par l'éditeur quand l'utilisateur enregistre. */
    saveFromEditor(path, content, user) {
      const r = this.fs.writeFile(path, content, user);
      if (r.error) {
        this.ui.print(`nano: ${r.error}`, 'error');
        this.ui.print('   💡 Ce fichier appartient à root : il faut ouvrir nano avec sudo...', 'hint');
        return false;
      }
      this.ui.print(`[ ${V.pretty(path)} enregistré ]`, 'success');
      this.checkMission();
      this.save();
      return true;
    }

    resetGame() {
      this.storage.remove(this.saveKey());
      this.ui.print(`Partie de ${this.player.prenom} réinitialisée. Bonne chance pour cette nouvelle partie ! 🍀`, 'info');
      this.newGame();
      this.updateRegistry();
      this.ui.clear && this.ui.clear();
      this.printWelcome();
      this.ui.onStateChange && this.ui.onStateChange();
    }

    /* ---------------- Exécution d'une ligne ---------------- */

    execute(line) {
      const S = (typeof Shell !== 'undefined' ? Shell : require('./commands.js'));
      if (line.trim()) this.state.history.push(line.trim());
      S.run(line, {
        fs: this.fs,
        getCwd: () => this.cwd,
        setCwd: (p) => { this.cwd = p; },
        state: this.state,
        game: this,
        sink: {
          push: (text, cls) => this.ui.print(text, cls, true),
          line: (text, cls) => this.ui.print((text || '') + '\n', cls, true),
          text: () => '',
        },
      });
      this.checkMission();
      this.save();
    }

    printWelcome() {
      this.ui.print(
        ` __  __ __  __ ___   _     _                     ___                  _
|  \\/  |  \\/  |_ _| | |   (_)_ _  _  ___ __    / _ \\ _  _ ___ ___| |_
| |\\/| | |\\/| || |  | |__ | | ' \\| || \\ \\ /   | (_) | || / -_|_-<  _|
|_|  |_|_|  |_|___| |____||_|_||_|\\_,_/_\\_\\    \\__\\_\\\\_,_\\___/__/\\__|
`, 'logo');
      this.ui.print('Bienvenue sur le serveur d\'entraînement Linux du BUT MMI ! 🐧', 'info');
      const who = this.player ? ` — ${this.player.prenom} ${this.player.nom.toUpperCase()}` : '';
      this.ui.print(`Session ouverte : etudiant@serveur-mmi${who}`, 'info');
      this.ui.print('', null);
      this.ui.print('Pour commencer, lis le fichier d\'accueil nommé README.txt', 'mission');
      this.ui.print('', null);
    }

    /* ---------------- Sauvegarde ---------------- */

    /** État complet de la partie, tel qu'il est sauvegardé. */
    serialiser() {
      return {
        player: this.player,
        fs: this.fs.toJSON(),
        cwd: this.cwd,
        finished: this.finished,
        state: {
          ...this.state,
          used: [...this.state.used],
          catted: [...this.state.catted],
        },
      };
    }

    save() {
      if (!this.player) return;
      try {
        this.storage.set(this.saveKey(), JSON.stringify(this.serialiser()));
        this.updateRegistry();
      } catch { /* stockage indisponible : le jeu reste jouable sans sauvegarde */ }
    }

    /** Sauvegarde à glisser dans le certificat PDF (reprise sur un autre poste). */
    exportSave() {
      return encoderSauvegarde(JSON.stringify(this.serialiser()));
    }

    /**
     * Reprise depuis un certificat PDF : enregistre la partie importée sur ce
     * poste, au nom qu'elle porte. Refusée si la partie déjà enregistrée ici
     * pour ce nom est plus avancée. Retourne { ok, player } ou { erreur, player }.
     * La session démarre ensuite normalement (startForPlayer).
     */
    importSave(data) {
      const valide = data && typeof data === 'object' && data.player
        && typeof data.player.prenom === 'string' && data.player.prenom.trim()
        && typeof data.player.nom === 'string' && data.player.nom.trim()
        && data.fs && typeof data.fs === 'object' && data.fs.type === 'dir'
        && data.state && typeof data.state === 'object'
        && typeof data.state.missionIndex === 'number' && Array.isArray(data.state.history);
      if (!valide) return { erreur: 'contenu' };
      const player = { prenom: data.player.prenom.trim(), nom: data.player.nom.trim() };
      const cle = `${SAVE_PREFIX}:save:${slug(player.nom)}_${slug(player.prenom)}`;
      try {
        const locale = this.storage.get(cle);
        if (locale && avancement(JSON.parse(locale)) > avancement(data)) return { erreur: 'plus_avance', player };
      } catch { /* sauvegarde locale illisible : remplacée */ }
      this.storage.set(cle, JSON.stringify({ ...data, player }));
      return { ok: true, player };
    }

    loadSave() {
      try {
        const raw = this.storage.get(this.saveKey());
        if (!raw) return false;
        const data = JSON.parse(raw);
        this.fs = V.FileSystem.fromJSON(data.fs);
        this.cwd = data.cwd || HOME;
        this.finished = !!data.finished;
        if (data.player) this.player = data.player;
        this.state = {
          ...data.state,
          used: new Set(data.state.used),
          catted: new Set(data.state.catted),
        };
        if (this.state.ia === undefined) this.state.ia = null; // sauvegardes antérieures à la Quête IA
        if (!this.state.iaCertifiee) {
          // Quête terminée avant que la Quête IA ne devienne certifiante
          this.state.iaCertifiee = this.state.ia && this.state.ia.status === 'done'
            ? this.iaCertification(this.state.ia) : null;
        }
        return true;
      } catch { return false; }
    }
  }

  function defaultStorage() {
    if (typeof localStorage !== 'undefined') {
      return {
        get: k => localStorage.getItem(k),
        set: (k, v) => localStorage.setItem(k, v),
        remove: k => localStorage.removeItem(k),
      };
    }
    const mem = {};
    return { get: k => mem[k] || null, set: (k, v) => { mem[k] = v; }, remove: k => { delete mem[k]; } };
  }

  /* ============================================================
   * Sauvegarde embarquée dans le certificat PDF
   * Chaque PDF (certificat ou attestation) porte la partie complète, en
   * base64, dans ses propriétés : on peut la reprendre sur un autre poste.
   * L'empreinte détecte un PDF abîmé ou retouché à la main ; ce n'est pas
   * une signature (le jeu tourne entièrement dans le navigateur).
   * ============================================================ */
  const MARQUEUR = 'MMILQ-SAVE-v1';

  function empreinte(s) {
    let h1 = 0x811c9dc5, h2 = 0x9747b28c;
    for (let i = 0; i < s.length; i++) {
      const c = s.charCodeAt(i);
      h1 = Math.imul(h1 ^ c, 0x01000193) >>> 0;
      h2 = Math.imul(h2 ^ c, 0x5bd1e995) >>> 0;
    }
    return h1.toString(16).padStart(8, '0') + h2.toString(16).padStart(8, '0');
  }

  function versBase64(texte) {
    const octets = new TextEncoder().encode(texte);
    let bin = '';
    for (let i = 0; i < octets.length; i += 0x8000) bin += String.fromCharCode.apply(null, octets.subarray(i, i + 0x8000));
    return btoa(bin);
  }

  function depuisBase64(b64) {
    const bin = atob(b64);
    const octets = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) octets[i] = bin.charCodeAt(i);
    return new TextDecoder().decode(octets);
  }

  function encoderSauvegarde(json) {
    const b64 = versBase64(json);
    return `${MARQUEUR}:${b64}:${empreinte(b64)}`;
  }

  /**
   * Retrouve la sauvegarde dans le contenu d'un PDF (lu comme texte).
   * Retourne { data } ou { erreur : 'pas_pdf' | 'aucune' | 'abimee' | 'illisible' }.
   */
  function extraireSauvegarde(texte) {
    const t = String(texte);
    if (!t.startsWith('%PDF')) return { erreur: 'pas_pdf' };
    const m = t.match(/MMILQ-SAVE-v1:([A-Za-z0-9+/=\\\r\n]+):([0-9a-f]{16})/);
    if (!m) return { erreur: 'aucune' };
    const b64 = m[1].replace(/[\\\r\n]/g, '');
    if (empreinte(b64) !== m[2]) return { erreur: 'abimee' };
    try { return { data: JSON.parse(depuisBase64(b64)) }; } catch { return { erreur: 'illisible' }; }
  }

  /** Avancement d'une partie sauvegardée (pour ne pas écraser une partie plus avancée). */
  function avancement(d) {
    const st = (d && d.state) || {};
    if (!d || !d.finished) return st.missionIndex || 0;
    let score = M.missions.length;
    if (st.iaCertifiee) score += 10;
    if (st.ia && Array.isArray(st.ia.results)) score += st.ia.results.filter(Boolean).length;
    return score;
  }

  return { GameEngine, SAVE_PREFIX, REGISTRY_KEY, encoderSauvegarde, extraireSauvegarde };
})();

if (typeof module !== 'undefined') module.exports = Game;
