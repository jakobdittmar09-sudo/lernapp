// „Als App auf den Home-Bildschirm“: Hinweis nur auf Handys im normalen Browser
const ua = navigator.userAgent;
export const isIOS = /iPhone|iPad|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
export const isAndroid = /Android/.test(ua);
export const standalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;

// Gibt null zurück, wenn kein Hinweis nötig ist (Laptop oder schon als App geöffnet)
export function installSteps() {
  if (standalone() || !(isIOS || isAndroid)) return null;
  if (isIOS) return {
    how: 'Tippe in Safari auf <b>Teilen</b> <span aria-hidden="true">⬆️</span> (im neuen Safari erst auf <b>•••</b>) und dann auf <b>„Zum Home-Bildschirm“</b>.',
    note: 'Wichtig: Die App auf dem Home-Bildschirm hat ihren eigenen Speicher. Was du in Safari gelernt hast, wird nicht mitgenommen. Richte dich am besten direkt in der App ein.'
  };
  return {
    how: 'Tippe oben rechts auf <b>⋮</b> und dann auf <b>„App installieren“</b> oder <b>„Zum Startbildschirm hinzufügen“</b>.',
    note: ''
  };
}

export function installHtml({ closable = false, onboarding = false } = {}) {
  const s = installSteps();
  if (!s) return '';
  return `<section class="panel insthint"><span class="lt-emo" aria-hidden="true">📲</span><div>
    <b>${onboarding ? 'Tipp: Hol dir die Lern-App als App aufs Handy' : 'Lern-App als App auf dem Home-Bildschirm'}</b>
    <p class="muted small" style="margin:2px 0 0">${s.how} Dann öffnet sie sich wie eine richtige App, ohne Adressleiste.</p>
    ${s.note ? `<p class="small" style="margin:6px 0 0">${s.note}</p>` : ''}
    ${closable ? `<div class="row" style="margin-top:8px"><button type="button" class="b sm ghost" data-act="insthide">Ausblenden</button></div>` : ''}
  </div></section>`;
}
