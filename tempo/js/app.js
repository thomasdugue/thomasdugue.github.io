/* ============================================
   Tempo Demain — app entry
   ============================================ */

(function () {
    const $ = (id) => document.getElementById(id);

    function setTopbarDate() {
        const el = $('topbar-date');
        if (el) {
            el.textContent = new Date().toLocaleDateString('fr-FR', {
                weekday: 'long', day: 'numeric', month: 'long', year: 'numeric',
            });
        }
    }

    function adviceFor(codeJour, when) {
        const today = when === 'today';
        return {
            1: today
                ? 'Tarif au plus bas, consommation normale.'
                : 'Aucune restriction à prévoir.',
            2: today
                ? 'Tarif intermédiaire, attention aux heures pleines.'
                : 'Modérez chauffage et gros appareils en heures pleines.',
            3: today
                ? 'Tarif très élevé de 06h à 22h, limitez chauffage et électroménager.'
                : 'Préparez-vous : décalez lave-linge, four et chauffage.',
            0: today
                ? '—'
                : 'Couleur publiée chaque jour vers 11h.',
        }[codeJour] || '';
    }

    function renderDayCard(prefix, data, when) {
        const code = data && data.codeJour;
        const pastille = $(`${prefix}-pastille`);
        const name = $(`${prefix}-name`);
        const advice = $(`${prefix}-advice`);

        pastille.className = 'pastille ' + TempoAPI.colorClass(code);
        pastille.querySelector('.pastille-text').textContent = TempoAPI.colorName(code).toUpperCase();
        name.textContent = TempoAPI.colorName(code);
        advice.textContent = adviceFor(code, when);
    }

    function renderStrip(days) {
        const strip = $('strip-week');
        strip.innerHTML = '';
        days.forEach((d) => {
            const dateObj = new Date(d.dateJour);
            const dayEl = document.createElement('div');
            dayEl.className = 'strip-day';
            const label = dateObj.toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric' });
            dayEl.innerHTML = `
                <span class="strip-date">${label}</span>
                <span class="strip-pastille ${TempoAPI.colorClass(d.codeJour)}"></span>
            `;
            strip.appendChild(dayEl);
        });
    }

    function renderStats(stats) {
        $('stat-blue').textContent = stats.remaining[1];
        $('stat-white').textContent = stats.remaining[2];
        $('stat-red').textContent = stats.remaining[3];
        $('season-label').textContent = stats.season;
    }

    function setupNotifBanner(tomorrow) {
        const banner = $('notif-banner');
        const btn = $('notif-enable-btn');
        const txt = $('notif-banner-text');

        if (!TempoNotify.supported()) {
            banner.classList.add('hidden');
            return;
        }

        const perm = TempoNotify.permission();
        if (perm === 'granted' || perm === 'denied') {
            banner.classList.add('hidden');
            return;
        }

        banner.classList.remove('hidden');
        btn.addEventListener('click', async () => {
            btn.disabled = true;
            const res = await TempoNotify.requestPermission();
            if (res === 'granted') {
                banner.classList.add('hidden');
                TempoNotify.notifyIfNew(tomorrow);
            } else {
                txt.textContent = 'Notifications refusées. Vous pouvez réactiver dans les paramètres du navigateur.';
                btn.classList.add('hidden');
            }
        });
    }

    function registerServiceWorker() {
        if (!('serviceWorker' in navigator)) return;
        navigator.serviceWorker.register('sw.js').then(async (reg) => {
            if ('periodicSync' in reg) {
                try {
                    await reg.periodicSync.register('tempo-check', {
                        minInterval: 12 * 60 * 60 * 1000,
                    });
                } catch (e) { /* permission denied or unsupported */ }
            }
        }).catch(() => { /* SW failed, app still works */ });
    }

    async function init() {
        setTopbarDate();
        registerServiceWorker();

        try {
            const [today, tomorrow] = await Promise.all([
                TempoAPI.getToday(),
                TempoAPI.getTomorrow(),
            ]);
            renderDayCard('today', today, 'today');
            renderDayCard('tomorrow', tomorrow, 'tomorrow');
            setupNotifBanner(tomorrow);
            TempoNotify.notifyIfNew(tomorrow);
        } catch (e) {
            $('today-name').textContent = 'Erreur de chargement';
            $('tomorrow-name').textContent = 'Erreur de chargement';
            $('today-advice').textContent = 'Impossible de joindre l’API Tempo.';
        }

        try {
            const days = await TempoAPI.getLastNDays(7);
            renderStrip(days);
        } catch (e) { /* strip optional */ }

        try {
            const stats = await TempoAPI.getSeasonStats();
            renderStats(stats);
        } catch (e) { /* stats optional */ }
    }

    document.addEventListener('DOMContentLoaded', init);
})();
