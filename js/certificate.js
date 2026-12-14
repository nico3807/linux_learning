/* ============================================================
 * MMI Linux Quest — Génération du certificat PDF (jsPDF)
 * Page 1 : certificat officiel avec les logos de part et
 * d'autre du titre (logo_UM_hack26.png à gauche, logo MMI à
 * droite), identité de l'étudiant et statistiques de jeu.
 * Ensuite : l'historique complet des commandes de la partie.
 * ============================================================ */

const Certificate = (() => {

  const LOGO_LEFT = 'assets/logo_UM_hack26.png';
  const LOGO_RIGHT = 'assets/logo_mmi.jpg';

  /** Charge une image et retourne { dataURL, ratio largeur/hauteur, format }. */
  function loadImage(url) {
    return new Promise((resolve) => {
      const img = new Image();
      img.onload = () => {
        try {
          const canvas = document.createElement('canvas');
          canvas.width = img.naturalWidth;
          canvas.height = img.naturalHeight;
          const ctx2d = canvas.getContext('2d');
          const isJpeg = /\.jpe?g$/i.test(url);
          if (isJpeg) { ctx2d.fillStyle = '#ffffff'; ctx2d.fillRect(0, 0, canvas.width, canvas.height); }
          ctx2d.drawImage(img, 0, 0);
          resolve({
            dataURL: isJpeg ? canvas.toDataURL('image/jpeg', 0.9) : canvas.toDataURL('image/png'),
            ratio: img.naturalWidth / img.naturalHeight,
            format: isJpeg ? 'JPEG' : 'PNG',
          });
        } catch { resolve(null); /* canvas « tainted » (ouverture en file://) */ }
      };
      img.onerror = () => resolve(null);
      img.src = url;
    });
  }

  /** Nettoie une chaîne pour les polices standard du PDF (latin-1). */
  function sanitize(s) {
    return String(s).replace(/[^\x20-\x7EÀ-ÿŒœ€«»'’‘…–—°]/g, '').replace(/\s+/g, ' ').trim();
  }

  /**
   * Génère et télécharge le certificat.
   * opts = {
   *   prenom, nom,
   *   stats: { duree, missionsTotal, missionsDone, indices, date, finished },
   *   history: [...]
   * }
   * Si le parcours n'est pas terminé, le document porte la mention
   * « NON TERMINÉ » (filigrane + statut).
   */
  async function generate(opts) {
    const { jsPDF } = window.jspdf;
    const doc = new jsPDF({ unit: 'mm', format: 'a4' });
    const W = 210, H = 297;
    const MARGIN = 14;
    const finished = !!opts.stats.finished;

    const prenom = sanitize(opts.prenom);
    const nom = sanitize(opts.nom).toUpperCase();

    // Sauvegarde de la partie, invisible à l'écran (propriétés du PDF) :
    // permet de reprendre la partie sur un autre poste depuis ce PDF.
    doc.setProperties({
      title: `MMI Linux Quest — ${prenom} ${nom}`,
      subject: finished ? 'Certificat de réussite' : 'Attestation de parcours',
      creator: 'MMI Linux Quest',
      ...(opts.sauvegarde ? { keywords: opts.sauvegarde } : {}),
    });

    const [logoLeft, logoRight] = await Promise.all([loadImage(LOGO_LEFT), loadImage(LOGO_RIGHT)]);

    /* ---------- Filigrane « NON TERMINÉ » (avant le contenu) ---------- */
    if (!finished) {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(52);
      try {
        doc.saveGraphicsState();
        doc.setGState(new doc.GState({ opacity: 0.13 }));
        doc.setTextColor(200, 40, 40);
        doc.text('NON TERMINÉ', W / 2, H / 2 + 30, { angle: 45, align: 'center' });
        doc.restoreGraphicsState();
      } catch {
        doc.setTextColor(246, 214, 214);
        doc.text('NON TERMINÉ', W / 2, H / 2 + 30, { angle: 45, align: 'center' });
      }
    }

    /* ---------- Cadre décoratif ---------- */
    doc.setDrawColor(123, 92, 255);
    doc.setLineWidth(1.2);
    doc.roundedRect(7, 7, W - 14, H - 14, 4, 4);
    doc.setDrawColor(finished ? 87 : 255, finished ? 211 : 160, finished ? 100 : 100);
    doc.setLineWidth(0.4);
    doc.roundedRect(9.5, 9.5, W - 19, H - 19, 3, 3);

    /* ---------- Logos de part et d'autre du titre ---------- */
    const logoTop = 16, logoH = 20;
    if (logoLeft) {
      const w = Math.min(logoH * logoLeft.ratio, 48);
      doc.addImage(logoLeft.dataURL, logoLeft.format, MARGIN, logoTop + (logoH - w / logoLeft.ratio) / 2, w, w / logoLeft.ratio);
    }
    if (logoRight) {
      const w = Math.min(logoH * logoRight.ratio, 48);
      doc.addImage(logoRight.dataURL, logoRight.format, W - MARGIN - w, logoTop + (logoH - w / logoRight.ratio) / 2, w, w / logoRight.ratio);
    }

    /* ---------- Titre (entre les deux logos) ---------- */
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(30, 30, 60);
    doc.setFontSize(19);
    doc.text(finished ? 'CERTIFICAT DE RÉUSSITE' : 'ATTESTATION DE PARCOURS', W / 2, logoTop + 9, { align: 'center' });
    doc.setFontSize(12);
    doc.setTextColor(123, 92, 255);
    doc.text('MMI Linux Quest', W / 2, logoTop + 16, { align: 'center' });

    doc.setDrawColor(180, 180, 200);
    doc.setLineWidth(0.3);
    doc.line(MARGIN + 6, 42, W - MARGIN - 6, 42);

    /* ---------- Corps du certificat ---------- */
    let y = 52;
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(60, 60, 80);
    doc.setFontSize(11);
    doc.text('Le département MMI certifie que', W / 2, y, { align: 'center' });

    y += 11;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(20);
    doc.setTextColor(20, 20, 40);
    doc.text(`${prenom} ${nom}`, W / 2, y, { align: 'center' });

    y += 10;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(11);
    doc.setTextColor(60, 60, 80);
    const ia = opts.stats.ia;
    const iaCertifiee = !!(ia && ia.certifiee);
    const intro = doc.splitTextToSize(
      finished
        ? `a terminé avec succès les ${opts.stats.missionsTotal} missions du jeu sérieux « MMI Linux Quest » : `
          + 'navigation dans l\'arborescence, gestion de fichiers et de répertoires, droits et permissions, '
          + 'administration (sudo, apt), installation et démarrage du serveur web Apache, '
          + 'et publication d\'une page web'
          + (iaCertifiee
            ? `, ainsi que les ${ia.total} défis de la Quête IA, générés par une intelligence artificielle sur ces mêmes notions.`
            : '.')
        : `a suivi le jeu sérieux « MMI Linux Quest » (apprentissage du terminal Linux) et a réussi `
          + `${opts.stats.missionsDone} mission${opts.stats.missionsDone > 1 ? 's' : ''} sur ${opts.stats.missionsTotal} `
          + `à la date d'édition de ce document. Le parcours pourra être repris et complété lors d'une prochaine séance.`,
      W - 2 * MARGIN - 20);
    doc.text(intro, W / 2, y, { align: 'center' });
    y += intro.length * 5 + 8;

    /* ---------- Statistiques ---------- */
    const stats = [
      ['Statut', finished ? 'Terminé' : 'NON TERMINÉ'],
      ['Date d\'édition', opts.stats.date],
      ['Durée du parcours', opts.stats.duree],
      ['Missions réussies', `${opts.stats.missionsDone} / ${opts.stats.missionsTotal}`],
      ...(ia ? [['Quête IA', iaCertifiee
        ? `Certifiée (${ia.reussis} / ${ia.total} défis)`
        : `Non certifiée (${ia.commencee ? `${ia.reussis} / ${ia.total} défis` : 'non commencée'})`]] : []),
      ['Indices utilisés', String(opts.stats.indices)],
      ['Commandes saisies', String(opts.history.length)],
    ];
    doc.setFontSize(10.5);
    for (const [label, value] of stats) {
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(80, 80, 110);
      doc.text(label + ' :', W / 2 - 4, y, { align: 'right' });
      doc.setFont('helvetica', label === 'Statut' || label === 'Quête IA' ? 'bold' : 'normal');
      if (label === 'Statut') doc.setTextColor(finished ? 30 : 200, finished ? 140 : 40, finished ? 60 : 40);
      else if (label === 'Quête IA') doc.setTextColor(iaCertifiee ? 30 : 200, iaCertifiee ? 140 : 110, iaCertifiee ? 60 : 30);
      else doc.setTextColor(40, 40, 60);
      doc.text(sanitize(value), W / 2 + 2, y);
      y += 6.5;
    }

    /* ---------- Quête IA : certifiée si ses 4 défis sont réussis ---------- */
    if (ia) {
      y += 4;
      if (iaCertifiee) doc.setDrawColor(87, 211, 100);
      else doc.setDrawColor(255, 170, 90);
      doc.setLineDashPattern([1.5, 1.2], 0);
      const boxTop = y;
      y += 7;
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(11.5);
      doc.setTextColor(iaCertifiee ? 30 : 200, iaCertifiee ? 140 : 110, iaCertifiee ? 60 : 30);
      doc.text(iaCertifiee ? 'Quête IA — CERTIFIÉE' : 'Quête IA — NON CERTIFIÉE', W / 2, y, { align: 'center' });
      y += 5.5;
      doc.setFont('helvetica', 'italic');
      doc.setFontSize(8.5);
      doc.setTextColor(110, 110, 130);
      const avert = doc.splitTextToSize(
        iaCertifiee
          ? `Les ${ia.total} défis de la Quête IA, générés par une intelligence artificielle sur les notions `
            + `des 18 missions, ont tous été réussis${ia.date ? ` (le ${ia.date})` : ''} : la Quête IA est certifiée.`
          : (ia.commencee
            ? `La Quête IA (${ia.total} défis générés par une intelligence artificielle après les 18 missions) `
              + `n'est pas terminée : ${ia.reussis} défi${ia.reussis > 1 ? 's' : ''} réussi${ia.reussis > 1 ? 's' : ''} sur ${ia.total}. `
            : `La Quête IA (${ia.total} défis générés par une intelligence artificielle après les 18 missions) `
              + 'n\'a pas encore été commencée. ')
            + 'Elle n\'est donc pas certifiée : seules les 18 missions ci-dessus le sont. '
            + 'Elle le sera une fois ses défis tous réussis.',
        W - 2 * MARGIN - 24);
      doc.text(avert, W / 2, y, { align: 'center' });
      y += avert.length * 3.8 + 2;
      doc.setFontSize(9.5);
      ia.defis.forEach((d, i) => {
        doc.setFont('helvetica', 'normal');
        doc.setTextColor(40, 40, 60);
        const libelle = doc.splitTextToSize(
          `Défi ${i + 1} : ${sanitize(d.titre)}${d.source === 'secours' ? ' (défi de secours)' : ''}`, W - 2 * MARGIN - 60);
        doc.text(libelle, MARGIN + 12, y);
        doc.setFont('helvetica', 'bold');
        doc.setTextColor(d.reussi ? 30 : 170, d.reussi ? 140 : 110, d.reussi ? 60 : 40);
        doc.text(d.reussi ? 'réussi' : 'non terminé', W - MARGIN - 12, y, { align: 'right' });
        y += libelle.length * 4.6;
      });
      if (ia.commencee) {
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(9);
        doc.setTextColor(80, 80, 110);
        doc.text(sanitize(`Défis réussis : ${ia.reussis} / ${ia.total} — indices utilisés : ${ia.indices}`
          + (ia.theme ? ` — thème : ${ia.theme}` : '')), W / 2, y + 1, { align: 'center', maxWidth: W - 2 * MARGIN - 24 });
        y += 5;
      }
      doc.roundedRect(MARGIN + 6, boxTop, W - 2 * MARGIN - 12, y - boxTop, 2, 2);
      doc.setLineDashPattern([], 0);
      y += 2;
    }

    /* ---------- Historique des commandes ---------- */
    y += 6;
    doc.setDrawColor(180, 180, 200);
    doc.line(MARGIN + 6, y, W - MARGIN - 6, y);
    y += 8;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.setTextColor(30, 30, 60);
    doc.text('Historique des commandes de la session', MARGIN, y);
    y += 6;

    doc.setFont('courier', 'normal');
    doc.setFontSize(8);
    const lineH = 3.8;
    const bottom = H - 16;
    const numW = 11;

    opts.history.forEach((cmd, i) => {
      if (ia && i === ia.historyStart) {
        // Séparateur : la suite de l'historique relève de la Quête IA
        if (y + 2 * lineH > bottom) { doc.addPage(); y = 18; }
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(8.5);
        doc.setTextColor(123, 92, 255);
        doc.text('— Début de la Quête IA —', W / 2, y + 1, { align: 'center' });
        y += lineH + 2;
        doc.setFont('courier', 'normal');
        doc.setFontSize(8);
      }
      const wrapped = doc.splitTextToSize('$ ' + sanitize(cmd), W - 2 * MARGIN - numW);
      if (y + wrapped.length * lineH > bottom) {
        doc.addPage();
        y = 18;
        doc.setFont('courier', 'normal');
        doc.setFontSize(8);
      }
      doc.setTextColor(150, 150, 170);
      doc.text(String(i + 1).padStart(3) + '.', MARGIN, y);
      doc.setTextColor(40, 40, 60);
      doc.text(wrapped, MARGIN + numW, y);
      y += wrapped.length * lineH;
    });

    /* ---------- Pieds de page ---------- */
    const pages = doc.getNumberOfPages();
    for (let p = 1; p <= pages; p++) {
      doc.setPage(p);
      doc.setFont('helvetica', 'italic');
      doc.setFontSize(8);
      doc.setTextColor(140, 140, 160);
      doc.text(`MMI Linux Quest — document généré automatiquement par le jeu${finished ? '' : ' (parcours en cours)'}`, MARGIN, H - 9);
      doc.text(`page ${p} / ${pages}`, W - MARGIN, H - 9, { align: 'right' });
    }

    const slug = (s) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
      .replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '') || 'etudiant';
    const suffix = finished ? '' : '_non_termine';
    doc.save(`certificat_mmi_linux_quest_${slug(opts.nom)}_${slug(opts.prenom)}${suffix}.pdf`);
    return { pages, logosOk: !!(logoLeft && logoRight) };
  }

  return { generate };
})();

if (typeof module !== 'undefined') module.exports = Certificate;
