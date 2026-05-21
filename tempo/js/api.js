/* ============================================
   Tempo API Service Layer
   Source: https://www.api-couleur-tempo.fr/
   codeJour: 0=non défini, 1=bleu, 2=blanc, 3=rouge
   ============================================ */

const TempoAPI = (() => {
    const BASE = 'https://www.api-couleur-tempo.fr';

    const PROXIES = [
        url => 'https://api.allorigins.win/raw?url=' + encodeURIComponent(url),
        url => 'https://corsproxy.io/?' + encodeURIComponent(url),
    ];

    const QUOTA = { 1: 300, 2: 43, 3: 22 };

    const cache = new Map();
    const CACHE_TTL = 10 * 60 * 1000;

    async function fetchJSON(url) {
        const cached = cache.get(url);
        if (cached && Date.now() - cached.time < CACHE_TTL) return cached.data;

        try {
            const r = await fetch(url);
            if (r.ok) {
                const d = await r.json();
                cache.set(url, { data: d, time: Date.now() });
                return d;
            }
        } catch (e) { /* fall through to proxies */ }

        for (const makeProxy of PROXIES) {
            try {
                const r = await fetch(makeProxy(url));
                if (r.ok) {
                    const d = await r.json();
                    cache.set(url, { data: d, time: Date.now() });
                    return d;
                }
            } catch (e) { /* try next */ }
        }
        throw new Error('Tempo API unreachable');
    }

    function toISO(date) {
        const y = date.getFullYear();
        const m = String(date.getMonth() + 1).padStart(2, '0');
        const d = String(date.getDate()).padStart(2, '0');
        return `${y}-${m}-${d}`;
    }

    function startOfSeason(today = new Date()) {
        const y = today.getMonth() >= 8 ? today.getFullYear() : today.getFullYear() - 1;
        return new Date(y, 8, 1);
    }

    function seasonLabel(today = new Date()) {
        const start = startOfSeason(today);
        return `${start.getFullYear()}–${start.getFullYear() + 1}`;
    }

    return {
        getToday: () => fetchJSON(`${BASE}/api/jourTempo/today`),
        getTomorrow: () => fetchJSON(`${BASE}/api/jourTempo/tomorrow`),
        getDay: (isoDate) => fetchJSON(`${BASE}/api/jourTempo/${isoDate}`),
        async getRange(startISO, endISO) {
            const url = `${BASE}/api/joursTempo?dateJour%5Bafter%5D=${startISO}&dateJour%5Bbefore%5D=${endISO}`;
            const data = await fetchJSON(url);
            return Array.isArray(data) ? data : (data['hydra:member'] || data.member || []);
        },
        async getLastNDays(n) {
            const today = new Date();
            const start = new Date(today);
            start.setDate(start.getDate() - (n - 1));
            const list = await this.getRange(toISO(start), toISO(today));
            return list.sort((a, b) => a.dateJour.localeCompare(b.dateJour));
        },
        async getSeasonStats() {
            const today = new Date();
            const start = startOfSeason(today);
            const list = await this.getRange(toISO(start), toISO(today));
            const counts = { 1: 0, 2: 0, 3: 0 };
            for (const d of list) {
                if (counts[d.codeJour] !== undefined) counts[d.codeJour]++;
            }
            return {
                used: counts,
                remaining: {
                    1: Math.max(0, QUOTA[1] - counts[1]),
                    2: Math.max(0, QUOTA[2] - counts[2]),
                    3: Math.max(0, QUOTA[3] - counts[3]),
                },
                season: seasonLabel(today),
            };
        },
        colorName(codeJour) {
            return { 1: 'Bleu', 2: 'Blanc', 3: 'Rouge' }[codeJour] || 'Non publié';
        },
        colorClass(codeJour) {
            return { 1: 'pastille-blue', 2: 'pastille-white', 3: 'pastille-red' }[codeJour] || 'pastille-unknown';
        },
        toISO,
    };
})();
