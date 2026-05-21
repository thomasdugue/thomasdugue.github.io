/* ============================================
   Notifications navigateur
   - Une seule notif par nouvelle date publiée (dedup via localStorage)
   ============================================ */

const TempoNotify = (() => {
    const STORAGE_KEY = 'tempo.lastNotifiedDate';

    function supported() {
        return typeof window !== 'undefined' && 'Notification' in window;
    }

    function permission() {
        return supported() ? Notification.permission : 'unsupported';
    }

    async function requestPermission() {
        if (!supported()) return 'unsupported';
        return Notification.requestPermission();
    }

    function bodyFor(codeJour) {
        return {
            1: 'Demain : BLEU. Tarif au plus bas, consommez normalement.',
            2: 'Demain : BLANC. Tarif intermédiaire, prudence aux heures pleines.',
            3: 'Demain : ROUGE. Tarif très élevé de 06h à 22h, anticipez.',
        }[codeJour];
    }

    async function notifyIfNew(tomorrow) {
        if (!supported() || Notification.permission !== 'granted') return false;
        if (!tomorrow || !tomorrow.codeJour || tomorrow.codeJour === 0) return false;

        const last = localStorage.getItem(STORAGE_KEY);
        if (last === tomorrow.dateJour) return false;

        const body = bodyFor(tomorrow.codeJour);
        if (!body) return false;

        const options = {
            body,
            tag: 'tempo-tomorrow',
            icon: 'icon-192.png',
            badge: 'icon-192.png',
        };

        try {
            if ('serviceWorker' in navigator && navigator.serviceWorker.ready) {
                const reg = await navigator.serviceWorker.ready;
                await reg.showNotification('Tempo Demain', options);
            } else {
                new Notification('Tempo Demain', options);
            }
            localStorage.setItem(STORAGE_KEY, tomorrow.dateJour);
            return true;
        } catch (e) {
            return false;
        }
    }

    return { supported, permission, requestPermission, notifyIfNew };
})();
