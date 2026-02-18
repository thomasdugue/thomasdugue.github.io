/**
 * Noir Desktop Beta Feedback - Module JS
 *
 * Utilisation dans le webview Tauri :
 *   import { openFeedback, closeFeedback } from './feedback.js';
 *
 *   // Ouvrir le widget (ex: raccourci Ctrl+Shift+F ou bouton)
 *   openFeedback();
 */

const FEEDBACK_CATEGORIES = {
  bug: { label: 'Bug', icon: '\u{1F41B}' },
  feature: { label: 'Feature', icon: '\u2728' },
  ux: { label: 'UX / Design', icon: '\u{1F3A8}' },
  performance: { label: 'Perf', icon: '\u26A1' },
  crash: { label: 'Crash', icon: '\u{1F4A5}' },
  other: { label: 'Autre', icon: '\u{1F4AC}' }
};

const SEVERITY_LEVELS = ['low', 'medium', 'high', 'critical'];

let feedbackOverlay = null;

/**
 * Ouvre le widget de feedback en overlay
 */
export function openFeedback() {
  if (feedbackOverlay) return;

  feedbackOverlay = document.createElement('div');
  feedbackOverlay.id = 'noir-feedback-overlay';
  feedbackOverlay.innerHTML = buildWidgetHTML();
  document.body.appendChild(feedbackOverlay);
  injectStyles();
  bindEvents();

  // Keyboard shortcut to close
  const escHandler = (e) => {
    if (e.key === 'Escape') closeFeedback();
  };
  document.addEventListener('keydown', escHandler);
  feedbackOverlay._escHandler = escHandler;
}

/**
 * Ferme le widget de feedback
 */
export function closeFeedback() {
  if (!feedbackOverlay) return;
  document.removeEventListener('keydown', feedbackOverlay._escHandler);
  feedbackOverlay.remove();
  feedbackOverlay = null;
}

/**
 * Raccourci clavier global pour ouvrir le feedback
 * Appeler une fois au démarrage de l'app
 */
export function registerFeedbackShortcut(combo = 'ctrl+shift+f') {
  document.addEventListener('keydown', (e) => {
    const keys = combo.toLowerCase().split('+');
    const match =
      (!keys.includes('ctrl') || e.ctrlKey || e.metaKey) &&
      (!keys.includes('shift') || e.shiftKey) &&
      (!keys.includes('alt') || e.altKey) &&
      keys.includes(e.key.toLowerCase());

    if (match) {
      e.preventDefault();
      feedbackOverlay ? closeFeedback() : openFeedback();
    }
  });
}

function buildWidgetHTML() {
  const categoryButtons = Object.entries(FEEDBACK_CATEGORIES)
    .map(([key, val]) => `<button type="button" class="nf-cat-btn" data-category="${key}"><span class="nf-icon">${val.icon}</span>${val.label}</button>`)
    .join('');

  const severityButtons = SEVERITY_LEVELS
    .map(s => `<button type="button" class="nf-sev-btn ${s}" data-severity="${s}">${s === 'low' ? 'Faible' : s === 'medium' ? 'Moyen' : s === 'high' ? '\u00C9lev\u00E9' : 'Critique'}</button>`)
    .join('');

  return `
    <div class="nf-backdrop" id="nfBackdrop"></div>
    <div class="nf-panel">
      <div class="nf-header">
        <div class="nf-logo">N</div>
        <h2>Feedback</h2>
        <span class="nf-badge">Beta</span>
        <button class="nf-close" id="nfClose">&times;</button>
      </div>
      <form id="nfForm">
        <div class="nf-group">
          <label>Type</label>
          <div class="nf-cat-grid">${categoryButtons}</div>
        </div>
        <div class="nf-group">
          <label>Titre</label>
          <input type="text" id="nfTitle" placeholder="R\u00E9sum\u00E9 court..." required>
        </div>
        <div class="nf-group">
          <label>Description</label>
          <textarea id="nfDesc" placeholder="D\u00E9cris ce qui s'est pass\u00E9..." required></textarea>
        </div>
        <div class="nf-group nf-severity-group" id="nfSeverityGroup" style="display:none">
          <label>S\u00E9v\u00E9rit\u00E9</label>
          <div class="nf-sev-grid">${severityButtons}</div>
        </div>
        <button type="submit" class="nf-submit" id="nfSubmit">
          <span class="nf-submit-text">Envoyer</span>
          <span class="nf-spinner"></span>
        </button>
      </form>
      <div class="nf-success" id="nfSuccess" style="display:none">
        <div class="nf-check">\u2713</div>
        <h3>Merci !</h3>
        <p>Ton feedback a \u00E9t\u00E9 transmis.</p>
        <button id="nfAnother">Envoyer un autre</button>
      </div>
    </div>
  `;
}

function bindEvents() {
  const state = { category: null, severity: null };

  document.getElementById('nfBackdrop').addEventListener('click', closeFeedback);
  document.getElementById('nfClose').addEventListener('click', closeFeedback);

  // Category
  feedbackOverlay.querySelectorAll('.nf-cat-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      feedbackOverlay.querySelectorAll('.nf-cat-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      state.category = btn.dataset.category;
      document.getElementById('nfSeverityGroup').style.display =
        ['bug', 'crash', 'performance'].includes(state.category) ? 'block' : 'none';
    });
  });

  // Severity
  feedbackOverlay.querySelectorAll('.nf-sev-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      feedbackOverlay.querySelectorAll('.nf-sev-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      state.severity = btn.dataset.severity;
    });
  });

  // Submit
  document.getElementById('nfForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!state.category) return;

    const submitBtn = document.getElementById('nfSubmit');
    submitBtn.classList.add('loading');
    submitBtn.disabled = true;

    const payload = {
      category: state.category,
      title: document.getElementById('nfTitle').value.trim(),
      description: document.getElementById('nfDesc').value.trim(),
      severity: state.severity
    };

    try {
      if (window.__TAURI__) {
        await window.__TAURI__.core.invoke('submit_feedback', { feedback: payload });
      } else {
        console.log('[Feedback]', payload);
        await new Promise(r => setTimeout(r, 600));
      }
      document.getElementById('nfForm').style.display = 'none';
      document.getElementById('nfSuccess').style.display = 'block';
    } catch (err) {
      console.error(err);
      alert('Erreur lors de l\'envoi.');
    } finally {
      submitBtn.classList.remove('loading');
      submitBtn.disabled = false;
    }
  });

  // Another
  document.getElementById('nfAnother').addEventListener('click', () => {
    document.getElementById('nfForm').reset();
    document.getElementById('nfForm').style.display = 'block';
    document.getElementById('nfSuccess').style.display = 'none';
    feedbackOverlay.querySelectorAll('.nf-cat-btn, .nf-sev-btn').forEach(b => b.classList.remove('active'));
    state.category = null;
    state.severity = null;
  });
}

function injectStyles() {
  if (document.getElementById('nf-styles')) return;
  const style = document.createElement('style');
  style.id = 'nf-styles';
  style.textContent = `
    #noir-feedback-overlay { position: fixed; top: 0; left: 0; width: 100%; height: 100%; z-index: 99999; display: flex; align-items: center; justify-content: center; }
    .nf-backdrop { position: absolute; inset: 0; background: rgba(0,0,0,0.6); backdrop-filter: blur(4px); }
    .nf-panel { position: relative; background: #0a0a0a; border: 1px solid #2a2a2a; border-radius: 12px; width: 480px; max-height: 90vh; overflow-y: auto; padding: 24px; }
    .nf-header { display: flex; align-items: center; gap: 10px; margin-bottom: 20px; }
    .nf-logo { width: 28px; height: 28px; background: #6366f1; border-radius: 6px; display: flex; align-items: center; justify-content: center; font-weight: 700; font-size: 13px; color: #fff; }
    .nf-header h2 { font-size: 16px; color: #e0e0e0; flex: 1; }
    .nf-badge { background: #6366f1; color: #fff; font-size: 9px; font-weight: 700; padding: 2px 7px; border-radius: 99px; text-transform: uppercase; }
    .nf-close { background: none; border: none; color: #808080; font-size: 22px; cursor: pointer; padding: 4px 8px; }
    .nf-close:hover { color: #e0e0e0; }
    .nf-group { margin-bottom: 14px; }
    .nf-group label { display: block; font-size: 12px; font-weight: 500; color: #808080; margin-bottom: 5px; }
    .nf-cat-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 6px; }
    .nf-cat-btn { background: #141414; border: 1px solid #2a2a2a; border-radius: 6px; padding: 10px 6px; color: #808080; cursor: pointer; text-align: center; font-size: 12px; transition: all .15s; }
    .nf-cat-btn:hover { border-color: #6366f1; color: #e0e0e0; }
    .nf-cat-btn.active { background: #6366f1; border-color: #6366f1; color: #fff; }
    .nf-icon { display: block; font-size: 18px; margin-bottom: 2px; }
    .nf-group input, .nf-group textarea { width: 100%; background: #141414; border: 1px solid #2a2a2a; border-radius: 6px; padding: 9px 11px; color: #e0e0e0; font-size: 13px; font-family: inherit; }
    .nf-group input:focus, .nf-group textarea:focus { outline: none; border-color: #6366f1; }
    .nf-group textarea { min-height: 90px; resize: vertical; }
    .nf-sev-grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 5px; }
    .nf-sev-btn { background: #141414; border: 1px solid #2a2a2a; border-radius: 5px; padding: 7px 3px; color: #808080; cursor: pointer; font-size: 11px; transition: all .15s; }
    .nf-sev-btn.active.low { background: #164e2e; border-color: #22c55e; color: #22c55e; }
    .nf-sev-btn.active.medium { background: #422006; border-color: #f59e0b; color: #f59e0b; }
    .nf-sev-btn.active.high { background: #7f1d1d; border-color: #f87171; color: #f87171; }
    .nf-sev-btn.active.critical { background: #450a0a; border-color: #ef4444; color: #ef4444; }
    .nf-submit { width: 100%; background: #6366f1; border: none; border-radius: 6px; padding: 12px; color: #fff; font-size: 13px; font-weight: 600; cursor: pointer; transition: background .15s; position: relative; }
    .nf-submit:hover { background: #818cf8; }
    .nf-submit:disabled { opacity: .5; }
    .nf-spinner { display: none; width: 14px; height: 14px; border: 2px solid rgba(255,255,255,.3); border-top-color: #fff; border-radius: 50%; animation: nf-spin .6s linear infinite; margin: 0 auto; }
    .nf-submit.loading .nf-submit-text { display: none; }
    .nf-submit.loading .nf-spinner { display: block; }
    @keyframes nf-spin { to { transform: rotate(360deg); } }
    .nf-success { text-align: center; padding: 40px 16px; color: #e0e0e0; }
    .nf-check { width: 52px; height: 52px; background: #22c55e; border-radius: 50%; display: flex; align-items: center; justify-content: center; margin: 0 auto 12px; font-size: 24px; color: #fff; }
    .nf-success h3 { font-size: 16px; margin-bottom: 6px; }
    .nf-success p { color: #808080; font-size: 13px; margin-bottom: 18px; }
    .nf-success button { background: #141414; border: 1px solid #2a2a2a; border-radius: 6px; padding: 9px 20px; color: #e0e0e0; cursor: pointer; font-size: 13px; }
  `;
  document.head.appendChild(style);
}
