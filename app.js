
        const firebaseConfig = {
            apiKey: "AIzaSyBxZQF5OO5-znaipaPYeFcjOARjFXO1_gc",
            authDomain: "mastersabba-games.firebaseapp.com",
            databaseURL: "https://mastersabba-games-default-rtdb.firebaseio.com",
            projectId: "mastersabba-games",
            storageBucket: "mastersabba-games.firebasestorage.app",
            messagingSenderId: "254141019232",
            appId: "1:254141019232:web:29702c03b91f8a76677f05",
        };

        const ALLOWED_ORIGINS = new Set([
            'https://mastersabba.github.io',
            window.location.origin
        ]);

        const MAX_LEVEL_UPGRADE = 35;
        const STORAGE_KEY_QUESTS = 'mastersabba_quests_data';

        let db = null;
        let auth = null;
        let currentUser = null;
        let isFirebaseActive = false;
        let isRegistering = false;
        let currentLbView = 'global';
        let deferredPrompt = null;
        let guestReminderShownInSession = false;
        let isSpinning = false;
        let logoClickCount = 0;
        let logoClickTimer = null;
        let adminFailedAttempts = 0;
        let resetTimerInterval = null;
        let currentCategory = 'all';

        window.addEventListener('beforeinstallprompt', (e) => {
            e.preventDefault();
            deferredPrompt = e;
        });

        if ('serviceWorker' in navigator) {
            window.addEventListener('load', () => {
                navigator.serviceWorker.register('sw.js')
                    .then(reg => console.log('Service Worker registrato:', reg.scope))
                    .catch(err => console.log('Service Worker non disponibile:', err));
            });
        }

        async function requestAndSaveFCMToken(userId) {
            try {
                if (!firebase.messaging || !firebase.messaging.isSupported()) return;
                if (Notification.permission === 'granted') {
                    const messaging = firebase.messaging();
                    const token = await messaging.getToken({ vapidKey: 'BGMHpglDpMEF04QohnSyhLHXiDRGlyXcvafOjL2UePvQFfrCTELw4wGszUykipzMPFRKZEoZeMrYPRANKx2BF2k' });
                    if (token && db && userId) {
                        db.ref('users/' + userId).update({ fcmToken: token });
                    }
                    return;
                }

                if (Notification.permission === 'default') {
                    const permission = await Notification.requestPermission();
                    if (permission === 'granted') {
                        const messaging = firebase.messaging();
                        const token = await messaging.getToken({ vapidKey: 'BGMHpglDpMEF04QohnSyhLHXiDRGlyXcvafOjL2UePvQFfrCTELw4wGszUykipzMPFRKZEoZeMrYPRANKx2BF2k' });
                        if (token && db && userId) {
                            db.ref('users/' + userId).update({ fcmToken: token });
                        }
                    }
                }
            } catch (error) {
                console.log("Notifiche push non supportate o errore token", error);
            }
        }

        function triggerAppInstall() {
            const ua = navigator.userAgent;
            const isIOS = /iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
            const isMobile = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(ua);
            const isStandalone = window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone;

            if (isStandalone) {
                showCyberPopup("App Installata", "L'applicazione è già installata sul tuo dispositivo!", "✅");
                return;
            }

            if (deferredPrompt) {
                deferredPrompt.prompt();
                deferredPrompt.userChoice.then(() => { deferredPrompt = null; });
            } else if (isIOS) {
                const content = document.getElementById('installModalContent');
                content.innerHTML = `
                    <p style="color: var(--text-secondary); margin-bottom: 1rem;">Per installare l'app su iPhone o iPad:</p>
                    <div class="ios-step"><div class="ios-step-num">1</div><div>Tocca il pulsante <strong>Condividi</strong> ⎋ in Safari.</div></div>
                    <div class="ios-step"><div class="ios-step-num">2</div><div>Scorri e seleziona <strong>"Aggiungi alla schermata Home"</strong> ➕.</div></div>
                    <div class="ios-step"><div class="ios-step-num">3</div><div>Conferma premendo <strong>Aggiungi</strong>.</div></div>
                `;
                openModal('installAppModal');
            } else if (isMobile) {
                const content = document.getElementById('installModalContent');
                content.innerHTML = `
                    <p style="color: var(--text-secondary); margin-bottom: 1rem;">Per installare l'app da telefono o tablet:</p>
                    <div class="ios-step"><div class="ios-step-num">1</div><div>Apri il menu e clicca su <strong>Condividi</strong> o sul menu del browser.</div></div>
                    <div class="ios-step"><div class="ios-step-num">2</div><div>Scorri le opzioni disponibili.</div></div>
                    <div class="ios-step"><div class="ios-step-num">3</div><div>Clicca su <strong>"Aggiungi alla schermata Home"</strong> o <strong>"Installa app"</strong> ➕.</div></div>
                `;
                openModal('installAppModal');
            } else {
                const content = document.getElementById('installModalContent');
                content.innerHTML = `
                    <p style="color: var(--text-secondary); margin-bottom: 1rem;">Per installare l'app su PC:</p>
                    <div class="ios-step"><div class="ios-step-num">1</div><div>Clicca sui tre puntini in alto a destra nel browser.</div></div>
                    <div class="ios-step"><div class="ios-step-num">2</div><div>Seleziona <strong>"Installa MasterSabba Arcade"</strong> o salva la pagina come app.</div></div>
                `;
                openModal('installAppModal');
            }
        }

        try {
            if (firebaseConfig.apiKey) {
                if (!firebase.apps.length) { firebase.initializeApp(firebaseConfig); }
                db = firebase.database();
                auth = firebase.auth();
                isFirebaseActive = true;
            }
        } catch (e) { console.warn("Firebase non attivo, uso localStorage.", e); }

        const gameDataMap = {
            'non-fidarti': { title: 'Non Fidarti', desc: "Leggi le chat, scopri gli indizi nascosti e fai le scelte giuste per svelare la verità.", controls: 'Click ed elementi interattivi di scelta.', url: 'https://mastersabba.github.io/Non-Fidarti/' },
            'color-clash': { title: 'Unos', desc: 'Gioca le tue carte abbinando colori e numeri o usa quelle speciali per bloccare gli avversari.', controls: 'Click o Touch sulle carte compatibili.', url: 'https://mastersabba.github.io/MasterUno/' },
            'last-spark': { title: 'Exploding Bomb', desc: 'Pesca carte a turno dal mazzo: evita la bomba usando i disinneschi o bluffa sugli avversari.', controls: 'Click sul mazzo per pescare o azioni.', url: 'https://mastersabba.github.io/MasterKittens/' },
            'WORD-RUSH': { title: 'Word Rush', desc: 'Indovina la parola segreta in pochi tentativi sfruttando gli indizi di colore sulle lettere.', controls: 'Tastiera fisica o touch.', url: 'https://mastersabba.github.io/MasterWordle/' },
            'master-murder': { title: 'Impostore', desc: 'Esamina la scena del crimine, analizza le prove digitali e smaschera l’assassino.', controls: 'Click su oggetti ed elementi di dialogo.', url: 'https://mastersabba.github.io/MasterMurder/' },
            'master-verbum': { title: 'Word Duel', desc: 'Trova e componi più parole possibili contro il tempo per battere il rivale.', controls: 'Digitazione da tastiera.', url: 'https://mastersabba.github.io/MasterVerbum/' },
            'master-sudoku': { title: 'Sudoku', desc: 'Riempi la griglia inserendo i numeri da 1 a 9 senza ripeterli nelle righe o nei blocchi.', controls: 'Selezione casella e tasti 1-9.', url: 'https://mastersabba.github.io/MasterSudoku/' },
            'master-key': { title: 'Free the Key', desc: 'Digita velocemente i codici che compaiono sullo schermo per superare i blocchi di sicurezza.', controls: 'Digita i tasti visualizzati.', url: 'https://mastersabba.github.io/MasterKey/' },
            'master-block': { title: 'Tetra Block', desc: 'Incastra i blocchi geometrici in caduta per completare le righe e liberare spazio.', controls: 'Trascina e rilascia nella griglia.', url: 'https://mastersabba.github.io/MasterBlock/' },
            'master-tris': { title: 'Tris Battle', desc: 'Allinea tre simboli uguali in verticale, orizzontale o diagonale per vincere la partita.', controls: 'Click per posizionare il simbolo.', url: 'https://mastersabba.github.io/MasterTris/' },
            'master-password': { title: 'Code Breaker', desc: 'Crea una password che rispetti contemporaneamente decine di bizzarre regole logiche.', controls: 'Inserimento cifre e verifica feedback.', url: 'https://mastersabba.github.io/MasterPassword/' },
            'master-chess': { title: 'Royal Chess', desc: 'Muovi i tuoi pezzi sulla scacchiera con strategia per dare scacco matto all’avversario.', controls: 'Trascina i pezzi sulla scacchiera.', url: 'https://mastersabba.github.io/MasterChess/' },
            'master-blackjack': { title: 'BlackJack', desc: 'Avvicinati a 21 con le tue carte senza superarlo per battere il dealer e vincere le fiches.', controls: 'Tasti Carta, Stai, Puntata.', url: 'https://mastersabba.github.io/MasterBlackJack/' },
            'snake': { title: 'Snake', desc: 'Guida il serpente, raccogli le mele e sblocca skin e temi di legno nello Shop!', controls: 'Frecce direzionali, WASD o Swipe sul touch screen.', url: 'https://mastersabba.github.io/MasterSnake/' },
            'neural-glitch': { title: 'Neural Glitch', desc: 'Clicca rapidamente sui nodi dati che si accendono per stabilizzare il sistema prima del crash.', controls: 'Clicca rapidamente sui nodi energetici attivi.', url: '#' },
            'fanta-classe': { title: 'FantaClasse', desc: "Il portale collaborativo per la classe: gestisci dinamiche, contenuti e strumenti condivisi.", controls: 'Click ed elementi interattivi di navigazione.', url: 'https://mastersabba.github.io/FantaClasse/' }
        };

        window.globalRivals = {
            "Non Fidarti": [{ n: "Tommy;)", s: 120 }, { n: "Ludo", s: 80 }, { n: "Gio09", s: 40 }],
            "Impostore": [{ n: "Tommy;)", s: 30 }, { n: "Ludo", s: 20 }, { n: "Gio09", s: 10 }],
            "Word Duel": [{ n: "Auri", s: 30 }, { n: "Tommy;)", s: 20 }, { n: "Andres", s: 10 }],
            "Sudoku": [{ n: "Fedex", s: 30 }, { n: "Gio09", s: 20 }, { n: "Ludo", s: 10 }],
            "Free the Key": [{ n: "Enry", s: 140 }, { n: "Fedex", s: 90 }, { n: "Tommy;)", s: 30 }],
            "Word Rush": [{ n: "Auri", s: 160 }, { n: "Ludo", s: 100 }, { n: "Enry", s: 50 }],
            "Exploding Bomb": [{ n: "Edu", s: 30 }, { n: "Andres", s: 20 }, { n: "Fedex", s: 10 }],
            "Unos": [{ n: "Giulyy", s: 40 }, { n: "Tommy;)", s: 20 }, { n: "Edu", s: 10 }],
            "Tetra Block": [{ n: "Francis", s: 500 }, { n: "Fedex", s: 300 }, { n: "Gio09", s: 150 }],
            "Tris Battle": [{ n: "Andres", s: 50 }, { n: "Giulyy", s: 30 }, { n: "Ludo", s: 10 }],
            "Code Breaker": [{ n: "Enry", s: 30 }, { n: "Tommy;)", s: 20 }, { n: "Auri", s: 10 }],
            "Royal Chess": [{ n: "Lucy", s: 30 }, { n: "Gio09", s: 20 }, { n: "Andres", s: 10 }],
            "BlackJack": [{ n: "Marty", s: 250 }, { n: "Simbi", s: 150 }, { n: "Max", s: 100 }],
            "Snake": [{ n: "Tommy;)", s: 120 }, { n: "Ludo", s: 90 }, { n: "Gio09", s: 60 }]
        };

        window.hubCurrentUser = null;

        const defaultState = {
            username: "Ospite",
            avatar: "⚡",
            xp: 0,
            gamesPlayed: 0,
            ratings: {},
            achievements: { firstVote: false, firstPlay: false, labTester: false, customProfile: false, nightOwl: false, winStreak: false },
            claimedQuests: {},
            claimedTournaments: {},
            tournamentScores: {},
            winsPerGame: {},
            playsPerGame: {},
            bestScoresPerGame: {},
            inventory: {},
            boosterMultiplier: 1,
            boosterUntil: 0,
            wheelMultiplier: 1,
            wheelMultiplierUntil: 0,
            purchaseCounts: { booster_2x: 0, booster_3x: 0 },
            levelUpgrade: 1,
            skinEffectLevel: 1,
            lastFreeRerollDate: "",
            rerollCount: 0,
            lastGachaClaim: 0,
            activeTheme: 'default',
            redeemedCodes: {}
        };

        function normalizeState(raw) {
            const base = JSON.parse(JSON.stringify(defaultState));
            const src = (raw && typeof raw === 'object') ? raw : {};
            return {
                ...base,
                ...src,
                username: String(src.username || base.username).trim() || base.username,
                avatar: src.avatar || base.avatar,
                xp: Math.max(0, Number(src.xp) || 0),
                gamesPlayed: Math.max(0, Number(src.gamesPlayed) || 0),
                ratings: (src.ratings && typeof src.ratings === 'object') ? src.ratings : {},
                achievements: { ...base.achievements, ...((src.achievements && typeof src.achievements === 'object') ? src.achievements : {}) },
                claimedQuests: (src.claimedQuests && typeof src.claimedQuests === 'object') ? src.claimedQuests : {},
                claimedTournaments: (src.claimedTournaments && typeof src.claimedTournaments === 'object') ? src.claimedTournaments : {},
                tournamentScores: (src.tournamentScores && typeof src.tournamentScores === 'object') ? src.tournamentScores : {},
                winsPerGame: (src.winsPerGame && typeof src.winsPerGame === 'object') ? src.winsPerGame : {},
                playsPerGame: (src.playsPerGame && typeof src.playsPerGame === 'object') ? src.playsPerGame : {},
                bestScoresPerGame: (src.bestScoresPerGame && typeof src.bestScoresPerGame === 'object') ? src.bestScoresPerGame : {},
                inventory: (src.inventory && typeof src.inventory === 'object') ? src.inventory : {},
                boosterMultiplier: Number(src.boosterMultiplier) || 1,
                boosterUntil: Number(src.boosterUntil) || 0,
                wheelMultiplier: Number(src.wheelMultiplier) || 1,
                wheelMultiplierUntil: Number(src.wheelMultiplierUntil) || 0,
                purchaseCounts: { booster_2x: 0, booster_3x: 0, ...((src.purchaseCounts && typeof src.purchaseCounts === 'object') ? src.purchaseCounts : {}) },
                levelUpgrade: Math.min(MAX_LEVEL_UPGRADE, Math.max(1, Number(src.levelUpgrade) || 1)),
                skinEffectLevel: Math.min(3, Math.max(1, Number(src.skinEffectLevel) || 1)),
                lastFreeRerollDate: String(src.lastFreeRerollDate || ""),
                rerollCount: Math.max(0, Number(src.rerollCount) || 0),
                lastGachaClaim: Number(src.lastGachaClaim) || 0,
                activeTheme: src.activeTheme || 'default',
                redeemedCodes: (src.redeemedCodes && typeof src.redeemedCodes === 'object') ? src.redeemedCodes : {}
            };
        }

        let userState = normalizeState(JSON.parse(localStorage.getItem('mastersabba_arcade_v2')));

        function getActiveXpMultiplier() {
            let mult = 1;
            if (userState.boosterUntil && Date.now() < userState.boosterUntil) {
                mult = Math.max(mult, Number(userState.boosterMultiplier) || 2);
            } else {
                userState.boosterMultiplier = 1;
                userState.boosterUntil = 0;
            }
            if (userState.wheelMultiplierUntil && Date.now() < userState.wheelMultiplierUntil) {
                mult = Math.max(mult, Number(userState.wheelMultiplier) || 1);
            } else {
                userState.wheelMultiplier = 1;
                userState.wheelMultiplierUntil = 0;
            }
            return mult;
        }

        function applyLevelMultiplier(basePoints) {
            const safePts = Math.max(0, Number(basePoints) || 0);
            const lvl = Math.max(1, Number(userState.levelUpgrade) || 1);
            const lvlBonus = 1 + ((lvl - 1) * 0.05);
            return Math.round(safePts * lvlBonus);
        }

        function applySavedTheme() {
            document.body.classList.remove('theme-matrix', 'theme-synthwave', 'theme-gold');
            if (userState.activeTheme && userState.activeTheme !== 'default') {
                document.body.classList.add('theme-' + userState.activeTheme);
            }
            const fxLvl = Math.min(3, Math.max(1, Number(userState.skinEffectLevel) || 1));
            document.body.classList.remove('effect-lv-1', 'effect-lv-2', 'effect-lv-3');
            document.body.classList.add('effect-lv-' + fxLvl);
        }

        function upgradeSkinEffects() {
            const fxLvl = Math.min(3, Math.max(1, Number(userState.skinEffectLevel) || 1));
            if (fxLvl >= 3) {
                showToast("✨ Effetti LED & Sfondo già al massimo (Lv.3/3)!");
                return;
            }
            const cost = fxLvl === 1 ? 3000 : 6000;
            const currentXp = Math.max(0, Number(userState.xp) || 0);
            if (currentXp < cost) {
                showToast("❌ XP insufficienti per potenziare LED e sfondo!");
                return;
            }
            userState.xp = currentXp - cost;
            userState.skinEffectLevel = fxLvl + 1;
            saveState();
            showToast(`✨ Effetti LED & Sfondo portati al Livello ${userState.skinEffectLevel}/3!`);
        }

        function getShopPrice(itemKey) {
            if (itemKey === 'booster_2x') return 5000 + ((userState.purchaseCounts.booster_2x || 0) * 2500);
            if (itemKey === 'booster_3x') return 10000 + ((userState.purchaseCounts.booster_3x || 0) * 5000);
            if (itemKey === 'level_upgrade') return 3000 * (userState.levelUpgrade || 1);
            if (itemKey === 'extra_spin') return 4000;
            if (itemKey === 'reroll') return 2500;
            if (itemKey === 'mystery_box') return 2500;
            if (itemKey === 'title_hacker') return 3000;
            if (itemKey === 'avatar_robot') return 2500;
            if (itemKey === 'avatar_dragon') return 5000;
            return 0;
        }

        function updateShopButtons() {
            const inv = userState.inventory || {};
            const currentLvlUpgrade = Math.min(MAX_LEVEL_UPGRADE, Math.max(1, Number(userState.levelUpgrade) || 1));
            const isUpgradeMaxed = currentLvlUpgrade >= MAX_LEVEL_UPGRADE;

            document.getElementById('btn_shop_2x').textContent = getShopPrice('booster_2x').toLocaleString('it-IT') + " XP";
            document.getElementById('btn_shop_3x').textContent = getShopPrice('booster_3x').toLocaleString('it-IT') + " XP";

            const btnLvl = document.getElementById('btn_shop_lvl');
            if (btnLvl) {
                btnLvl.disabled = isUpgradeMaxed;
                btnLvl.textContent = isUpgradeMaxed ? "MAX (35/35)" : getShopPrice('level_upgrade').toLocaleString('it-IT') + " XP";
            }

            const fxLvl = Math.min(3, Math.max(1, Number(userState.skinEffectLevel) || 1));
            const fxValEl = document.getElementById('skinEffectLevelVal');
            if (fxValEl) fxValEl.textContent = fxLvl;
            const btnFx = document.getElementById('btn_shop_led_fx');
            if (btnFx) {
                if (fxLvl >= 3) {
                    btnFx.disabled = true;
                    btnFx.textContent = "MAX (3/3)";
                } else {
                    btnFx.disabled = false;
                    btnFx.textContent = (fxLvl === 1 ? "3.000" : "6.000") + " XP";
                }
            }

            const btnHacker = document.getElementById('btn_shop_hacker');
            if (btnHacker) {
                btnHacker.disabled = !!inv.title_hacker;
                btnHacker.textContent = inv.title_hacker ? "SBLOCCATO" : "3.000 XP";
            }

            const btnRobot = document.getElementById('btn_shop_robot');
            if (btnRobot) {
                btnRobot.disabled = !!inv.avatar_robot;
                btnRobot.textContent = inv.avatar_robot ? "SBLOCCATO" : "2.500 XP";
            }

            const btnDragon = document.getElementById('btn_shop_dragon');
            if (btnDragon) {
                btnDragon.disabled = !!inv.avatar_dragon;
                btnDragon.textContent = inv.avatar_dragon ? "SBLOCCATO" : "5.000 XP";
            }

            const themes = [
                { key: 'matrix', id: 'btn_theme_matrix', price: '3.500 XP' },
                { key: 'synthwave', id: 'btn_theme_synthwave', price: '4.500 XP' },
                { key: 'gold', id: 'btn_theme_gold', price: '6.000 XP' }
            ];
            themes.forEach(t => {
                const el = document.getElementById(t.id);
                if (!el) return;
                const owned = !!(inv['theme_' + t.key]);
                if (owned) {
                    el.textContent = userState.activeTheme === t.key ? "ATTIVO (DISATTIVA)" : "APPLICA";
                } else {
                    el.textContent = t.price;
                }
            });

            document.getElementById('count_2x').textContent = userState.purchaseCounts.booster_2x || 0;
            document.getElementById('count_3x').textContent = userState.purchaseCounts.booster_3x || 0;
            document.getElementById('levelUpgradeVal').textContent = currentLvlUpgrade;
        }

        function buyOrEquipTheme(themeKey, cost) {
            if (!userState.inventory) userState.inventory = {};
            const invKey = 'theme_' + themeKey;

            if (userState.inventory[invKey]) {
                userState.activeTheme = (userState.activeTheme === themeKey) ? 'default' : themeKey;
                saveState();
                showToast(userState.activeTheme === 'default' ? "🎨 Tema classico ripristinato!" : `🎨 Tema ${themeKey.toUpperCase()} attivato!`);
                return;
            }

            const currentXp = Math.max(0, Number(userState.xp) || 0);
            if (currentXp < cost) {
                showToast("❌ XP insufficienti! Gioca per guadagnarne altri.");
                return;
            }

            userState.xp = currentXp - cost;
            userState.inventory[invKey] = true;
            userState.activeTheme = themeKey;
            saveState();
            showToast(`🎨 Tema ${themeKey.toUpperCase()} sbloccato e applicato!`);
        }

        function performRerollQuests() {
            userState.rerollCount = (Number(userState.rerollCount) || 0) + 1;
            localStorage.removeItem(getScopedKey(STORAGE_KEY_QUESTS));
            userState.claimedQuests = {};
            saveState();
            renderQuests();
        }

        function useDailyFreeReroll() {
            const todayStr = new Date().toDateString();
            if (userState.lastFreeRerollDate === todayStr) {
                showToast("⏳ Hai già usato il tuo re-roll giornaliero gratuito oggi!");
                updateDailyRerollButton();
                return;
            }
            userState.lastFreeRerollDate = todayStr;
            performRerollQuests();
            showToast("🔄 Re-roll giornaliero usato! Nuove sfide generate.");
        }

        function updateDailyRerollButton() {
            const btn = document.getElementById('dailyRerollBtn');
            if (!btn) return;
            const todayStr = new Date().toDateString();
            const alreadyUsed = userState.lastFreeRerollDate === todayStr;
            btn.disabled = alreadyUsed;
            btn.textContent = alreadyUsed
                ? "✅ Re-roll Giornaliero Usato (0/1 oggi)"
                : "🔄 Re-roll Giornaliero (Disponibile 1/1)";
        }

        function buyShopItem(itemKey) {
            const cost = Math.max(0, Number(getShopPrice(itemKey)) || 0);
            const currentXp = Math.max(0, Number(userState.xp) || 0);
            if (currentXp < cost) {
                showToast("❌ XP insufficienti! Gioca per guadagnarne altri.");
                return;
            }

            if (itemKey === 'booster_2x') {
                userState.xp = currentXp - cost;
                userState.purchaseCounts.booster_2x = (userState.purchaseCounts.booster_2x || 0) + 1;
                userState.boosterMultiplier = 2;
                userState.boosterUntil = Date.now() + (10 * 60 * 1000);
                showToast("⚡ Moltiplicatore 2x XP Attivo per 10 Minuti!");
            } else if (itemKey === 'booster_3x') {
                userState.xp = currentXp - cost;
                userState.purchaseCounts.booster_3x = (userState.purchaseCounts.booster_3x || 0) + 1;
                userState.boosterMultiplier = 3;
                userState.boosterUntil = Date.now() + (10 * 60 * 1000);
                showToast("🔥 Super Booster 3x XP Attivo per 10 Minuti!");
            } else if (itemKey === 'level_upgrade') {
                const currentLvlUpgrade = Math.min(MAX_LEVEL_UPGRADE, Math.max(1, Number(userState.levelUpgrade) || 1));
                if (currentLvlUpgrade >= MAX_LEVEL_UPGRADE) {
                    showToast("⭐ Potenziatore già al livello massimo (35/35)!");
                    return;
                }
                userState.xp = currentXp - cost;
                userState.levelUpgrade = currentLvlUpgrade + 1;
                showToast(`⭐ Potenziatore passato al Livello ${userState.levelUpgrade}/35! Bonus XP aumentato.`);
            } else if (itemKey === 'extra_spin') {
                userState.xp = currentXp - cost;
                userState.lastGachaClaim = 0;
                showToast("🎰 Timer Ruota azzerato! Puoi girare subito.");
            } else if (itemKey === 'mystery_box') {
                userState.xp = currentXp - cost;
                const roll = Math.random();
                if (roll < 0.6) {
                    const prize = [1500, 3000, 4500, 6000][Math.floor(Math.random() * 4)];
                    userState.xp += prize;
                    showToast(`📦 Cassa Misteriosa: hai trovato +${prize.toLocaleString('it-IT')} XP!`);
                } else {
                    userState.boosterMultiplier = 2;
                    userState.boosterUntil = Date.now() + (10 * 60 * 1000);
                    showToast("📦 Cassa Misteriosa: hai trovato un Booster 2x XP (10 min)!");
                }
            } else if (itemKey === 'reroll') {
                userState.xp = currentXp - cost;
                performRerollQuests();
                showToast("🎯 Re-roll extra acquistato! Nuove sfide generate.");
                return;
            } else if (itemKey === 'avatar_robot') {
                if (userState.inventory && userState.inventory.avatar_robot) {
                    showToast("Hai già sbloccato questo avatar!");
                    return;
                }
                userState.xp = currentXp - cost;
                if (!userState.inventory) userState.inventory = {};
                userState.inventory.avatar_robot = true;
                document.getElementById('optAvatarRobot').style.display = 'block';
                showToast("🦾 Avatar Mecha Robot Sbloccato!");
            } else if (itemKey === 'avatar_dragon') {
                if (userState.inventory && userState.inventory.avatar_dragon) {
                    showToast("Hai già sbloccato questo avatar!");
                    return;
                }
                userState.xp = currentXp - cost;
                if (!userState.inventory) userState.inventory = {};
                userState.inventory.avatar_dragon = true;
                document.getElementById('optAvatarDragon').style.display = 'block';
                showToast("👑 Avatar Dragon Cyber Sbloccato!");
            } else if (itemKey === 'title_hacker') {
                if (userState.inventory && userState.inventory.title_hacker) {
                    showToast("Hai già questo titolo!");
                    return;
                }
                userState.xp = currentXp - cost;
                if (!userState.inventory) userState.inventory = {};
                userState.inventory.title_hacker = true;
                showToast("🛡️ Titolo Cyber Hacker Sbloccato!");
            }

            saveState();
        }

        function spinWheel() {
            const now = Date.now();
            const cooldown = 24 * 60 * 60 * 1000;
            if (userState.lastGachaClaim && (now - userState.lastGachaClaim) < cooldown) {
                const remaining = cooldown - (now - userState.lastGachaClaim);
                const hrs = Math.floor(remaining / (1000 * 60 * 60));
                const mins = Math.floor((remaining % (1000 * 60 * 60)) / (1000 * 60));
                showToast(`⏳ Riprova tra ${hrs}h e ${mins}m per il premio giornaliero!`);
                return;
            }

            if (isSpinning) return;
            isSpinning = true;

            const wheel = document.getElementById('wheelBox');
            const pointer = document.getElementById('wheelPointer');

            const rewardsConfig = [
                { type: 'xp', xp: 500, label: '+500 XP', angleMin: 5, angleMax: 55 },
                { type: 'xp', xp: 1500, label: '+1.500 XP', angleMin: 65, angleMax: 115 },
                { type: 'xp', xp: 2500, label: '+2.500 XP', angleMin: 125, angleMax: 175 },
                { type: 'mult', mult: 2, label: 'Moltiplicatore x2 XP (15m)', angleMin: 185, angleMax: 235 },
                { type: 'mult', mult: 3, label: 'Moltiplicatore x3 XP (15m)', angleMin: 245, angleMax: 295 },
                { type: 'xp', xp: 5000, label: '+5.000 XP', angleMin: 305, angleMax: 355 }
            ];

            const winningSegment = rewardsConfig[Math.floor(Math.random() * rewardsConfig.length)];
            const targetSectorAngle = winningSegment.angleMin + Math.floor(Math.random() * (winningSegment.angleMax - winningSegment.angleMin));
            const totalDeg = (5 * 360) + (360 - targetSectorAngle);

            wheel.style.transform = `rotate(${totalDeg}deg)`;

            let bounces = 0;
            const bounceInterval = setInterval(() => {
                if (pointer) {
                    pointer.classList.add('bounce');
                    setTimeout(() => pointer.classList.remove('bounce'), 100);
                }
                bounces++;
                if (bounces > 25) clearInterval(bounceInterval);
            }, 130);

            setTimeout(() => {
                isSpinning = false;
                userState.lastGachaClaim = Date.now();

                if (winningSegment.type === 'mult') {
                    userState.wheelMultiplier = winningSegment.mult;
                    userState.wheelMultiplierUntil = Date.now() + (15 * 60 * 1000);
                    saveState();
                    showToast(`🎰 Hai vinto ${winningSegment.label}!`);
                } else {
                    const activeMult = getActiveXpMultiplier();
                    const finalReward = applyLevelMultiplier(winningSegment.xp) * activeMult;
                    userState.xp = (Number(userState.xp) || 0) + finalReward;
                    saveState();
                    showToast(`🎉 Hai vinto +${finalReward.toLocaleString('it-IT')} XP dalla Ruota!`);
                }
                closeModal('gachaModal');
            }, 3600);
        }

        function startHubBoosterTimer() {
            setInterval(() => {
                const timerContainer = document.getElementById('hubBoosterTimer');
                const timerLabel = document.getElementById('hubTimerLabel');
                const timerVal = document.getElementById('hubTimerVal');

                const now = Date.now();
                const hasBooster = !!(userState.boosterUntil && now < userState.boosterUntil);
                const hasWheelMult = !!(userState.wheelMultiplierUntil && now < userState.wheelMultiplierUntil);

                if (!hasBooster) {
                    userState.boosterMultiplier = 1;
                    userState.boosterUntil = 0;
                }
                if (!hasWheelMult) {
                    userState.wheelMultiplier = 1;
                    userState.wheelMultiplierUntil = 0;
                }

                if (!timerContainer || (!hasBooster && !hasWheelMult)) {
                    if (timerContainer) timerContainer.style.display = 'none';
                    return;
                }

                let activeMult = 1;
                let endTime = 0;
                if (hasBooster && hasWheelMult) {
                    if ((Number(userState.wheelMultiplier) || 1) >= (Number(userState.boosterMultiplier) || 1)) {
                        activeMult = Number(userState.wheelMultiplier) || 2;
                        endTime = userState.wheelMultiplierUntil;
                    } else {
                        activeMult = Number(userState.boosterMultiplier) || 2;
                        endTime = userState.boosterUntil;
                    }
                } else if (hasWheelMult) {
                    activeMult = Number(userState.wheelMultiplier) || 2;
                    endTime = userState.wheelMultiplierUntil;
                } else {
                    activeMult = Number(userState.boosterMultiplier) || 2;
                    endTime = userState.boosterUntil;
                }

                const remainingMs = Math.max(0, endTime - now);
                const mins = Math.floor(remainingMs / (1000 * 60)).toString().padStart(2, '0');
                const secs = Math.floor((remainingMs % (1000 * 60)) / 1000).toString().padStart(2, '0');

                timerLabel.textContent = activeMult === 3 ? "🔥 3x XP" : "⚡ 2x XP";
                timerVal.textContent = `${mins}:${secs}`;
                timerContainer.style.display = 'inline-flex';
            }, 1000);
        }

        const eligibleTournamentGames = [
            { name: "Non Fidarti" },
            { name: "Unos" },
            { name: "Exploding Bomb" },
            { name: "Word Rush" },
            { name: "Word Duel" },
            { name: "Sudoku" },
            { name: "Free the Key" },
            { name: "Tetra Block" },
            { name: "Tris Battle" },
            { name: "Code Breaker" },
            { name: "Royal Chess" },
            { name: "BlackJack" },
            { name: "Snake" }
        ];

        function getWeekNumber(d) {
            d = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
            d.setUTCDate(d.getUTCDate() + 4 - (d.getUTCDay() || 7));
            const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
            return Math.ceil((((d - yearStart) / 86400000) + 1) / 7);
        }

        function getWeekKey(date = new Date()) {
            const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
            const dayNum = d.getUTCDay() || 7;
            d.setUTCDate(d.getUTCDate() + 4 - dayNum);
            const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
            const weekNo = Math.ceil((((d - yearStart) / 86400000) + 1) / 7);
            return `week_${d.getUTCFullYear()}_${weekNo}`;
        }

        function addTournamentScore(gameName, points) {
            const activeGame = getActiveTournamentGame();
            if (!activeGame || gameName.toLowerCase() !== activeGame.toLowerCase()) return;

            const weekKey = getWeekKey();
            const pts = Math.max(0, Number(points) || 0);
            if (pts <= 0) return;

            if (!userState.tournamentScores) userState.tournamentScores = {};
            userState.tournamentScores[weekKey] = (userState.tournamentScores[weekKey] || 0) + pts;

            if (isFirebaseActive && db && currentUser) {
                db.ref(`tournaments/${weekKey}/${currentUser.uid}`).set({
                    username: userState.username,
                    score: userState.tournamentScores[weekKey]
                }).catch(() => {});
            }
            saveState();
        }

        function payoutWinnerForWeek(weekKey, scoresByUser) {
            if (!userState.claimedTournaments) userState.claimedTournaments = {};
            if (userState.claimedTournaments[weekKey]) {
                updateTournamentClaimedBadge();
                return;
            }

            let topScore = -1;
            let winners = [];

            Object.entries(scoresByUser || {}).forEach(([uidOrName, entry]) => {
                const score = typeof entry === 'number' ? entry : (entry?.score || 0);
                if (score > topScore) {
                    topScore = score;
                    winners = [uidOrName];
                } else if (score === topScore && score > 0) {
                    winners.push(uidOrName);
                }
            });

            const myUid = currentUser && currentUser.uid;
            const myName = userState.username;
            const isWinner = topScore > 0 && (
                (myUid && winners.includes(myUid)) ||
                (myName && myName !== "Ospite" && winners.some(w => String(w).toLowerCase() === String(myName).toLowerCase()))
            );
            if (isWinner) {
                userState.xp = (Number(userState.xp) || 0) + 20000;
                userState.claimedTournaments[weekKey] = true;
                saveState();
                showToast("👑 Sei stato il campione del torneo settimanale! +20.000 XP!");
            } else {
                userState.claimedTournaments[weekKey] = true;
                saveState();
            }
            updateTournamentClaimedBadge();
        }

        function checkPreviousWeekTournament() {
            const prevDate = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
            const prevWeekKey = getWeekKey(prevDate);

            if (userState.claimedTournaments && userState.claimedTournaments[prevWeekKey]) {
                updateTournamentClaimedBadge();
                return;
            }

            if (isFirebaseActive && db) {
                db.ref(`tournaments/${prevWeekKey}`).once('value').then((snap) => {
                    payoutWinnerForWeek(prevWeekKey, snap.exists() ? snap.val() : {});
                }).catch(() => {});
            } else {
                const localScores = {};
                if (userState.tournamentScores && userState.tournamentScores[prevWeekKey]) {
                    localScores[userState.username] = userState.tournamentScores[prevWeekKey];
                }
                payoutWinnerForWeek(prevWeekKey, localScores);
            }
        }

        function updateTournamentClaimedBadge() {
            const badge = document.getElementById('tournamentClaimedBadge');
            if (!badge) return;
            const prevWeekKey = getWeekKey(new Date(Date.now() - 7 * 24 * 60 * 60 * 1000));
            const isClaimed = !!(userState.claimedTournaments && userState.claimedTournaments[prevWeekKey]);
            badge.style.display = isClaimed ? 'inline-flex' : 'none';
        }

        function highlightTournamentCard(activeGameName) {
            document.querySelectorAll('#gameList .game-card').forEach(card => {
                const title = card.getAttribute('data-title') || '';
                card.classList.toggle('tournament-active', title.toLowerCase() === activeGameName.toLowerCase());
            });
        }

        function launchMasterKey(event) {
            if (event) event.preventDefault();
            registerPlay(event, 'master-key');
        }

        function startWeeklyTournamentTimer() {
            function updateTournament() {
                const now = new Date();
                const currentGameName = getActiveTournamentGame();

                const gameTitleEl = document.getElementById('weeklyTournamentGame');
                if (gameTitleEl) gameTitleEl.textContent = currentGameName;
                highlightTournamentCard(currentGameName);
                updateTournamentClaimedBadge();

                const dayOfWeek = now.getDay();
                const daysUntilSunday = (7 - dayOfWeek) % 7;
                const nextReset = new Date(now.getFullYear(), now.getMonth(), now.getDate() + daysUntilSunday, 23, 59, 59);
                const diff = Math.max(0, nextReset - now);

                const d = Math.floor(diff / (1000 * 60 * 60 * 24));
                const h = Math.floor((diff % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60)).toString().padStart(2, '0');
                const m = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60)).toString().padStart(2, '0');
                const s = Math.floor((diff % (1000 * 60)) / 1000).toString().padStart(2, '0');

                const timerEl = document.getElementById('weeklyTournamentTimer');
                if (timerEl) timerEl.textContent = `${d}g ${h}:${m}:${s}`;
            }

            updateTournament();
            setInterval(updateTournament, 1000);
        }

        async function redeemPromoCode() {
            const input = document.getElementById('promoCodeInput');
            const code = (input?.value || '').trim().toUpperCase();
            if (!code) return;

            if (!userState.redeemedCodes) userState.redeemedCodes = {};
            if (userState.redeemedCodes[code]) {
                showToast("❌ Hai già riscattato questo codice sul tuo account.");
                return;
            }

            if (isFirebaseActive && db) {
                try {
                    const snap = await db.ref('promoCodes/' + code).once('value');
                    if (!snap.exists()) {
                        showToast("❌ Codice non valido o già esaurito.");
                        return;
                    }
                    const data = snap.val();
                    const baseXp = typeof data === 'object' ? Number(data.xp) : Number(data);
                    const singleUse = typeof data === 'object' ? (data.singleUse !== false) : true;

                    if (!baseXp || baseXp <= 0) {
                        showToast("❌ Codice non valido.");
                        return;
                    }

                    if (singleUse) {
                        await db.ref('promoCodes/' + code).remove();
                    }

                    const reward = applyLevelMultiplier(baseXp);
                    userState.xp = (Number(userState.xp) || 0) + reward;
                    userState.redeemedCodes[code] = true;
                    input.value = '';
                    saveState();
                    showToast(`🎉 Codice valido! Riscatto: +${reward.toLocaleString('it-IT')} XP!`);
                } catch (e) {
                    showToast("❌ Errore Firebase durante la verifica del codice.");
                }
            } else {
                showToast("⚠️ Firebase non attivo: impossibile verificare il codice.");
            }
        }

        function handleForgotPassword() {
            const email = document.getElementById('email').value.trim();
            const errorDiv = document.getElementById('authError');

            if (!email) {
                errorDiv.innerText = "Inserisci prima la tua email nel campo sopra.";
                return;
            }

            if (isFirebaseActive && auth) {
                auth.sendPasswordResetEmail(email).then(() => {
                    showToast("✉️ Email di reset inviata con successo!");
                    errorDiv.style.color = "var(--neon-green)";
                    errorDiv.innerText = "Link di reset inviato all'email!";
                }).catch(err => {
                    errorDiv.style.color = "var(--neon-pink)";
                    errorDiv.innerText = "Errore: " + err.message;
                });
            } else {
                showToast("✉️ Link di reset password inviato a " + email);
            }
        }

        function handleLogoClick() {
            logoClickCount++;
            clearTimeout(logoClickTimer);
            if (logoClickCount >= 5) {
                logoClickCount = 0;
                openModal('adminModal');
            } else {
                logoClickTimer = setTimeout(() => {
                    if (logoClickCount === 1) openModal('infoModal');
                    logoClickCount = 0;
                }, 400);
            }
        }

        window.addEventListener('DOMContentLoaded', () => {
            if (localStorage.getItem("masterSabba_banned") === "true") {
                document.body.innerHTML = `
                    <div style="background: #000; color: #ff0055; height: 100vh; display: flex; flex-direction: column; align-items: center; justify-content: center; font-family: sans-serif; text-align: center; padding: 20px;">
                        <h1 style="font-size: 2.5rem; margin-bottom: 10px;">🛑 ACCESSO NEGATO</h1>
                        <p style="color: #fff; font-size: 1.2rem;">Questo dispositivo/account è stato permanentemente bannato per ripetuti tentativi di violazione del sistema di sicurezza.</p>
                    </div>
                `;
            }
        });

        function verifySecretPin(inputStr) {
            const encodedPin = "NTYxMjA4NTQyNjc5ODA2";
            try {
                return inputStr === atob(encodedPin);
            } catch (e) {
                return false;
            }
        }

        async function loginAdmin() {
            const passInput = document.getElementById('adminPass').value.trim();
            const pinInput = document.getElementById('adminPin').value.trim();
            const ADMIN_PASSWORD_CORRETTA = "ciabattinaio01";

            if (passInput === ADMIN_PASSWORD_CORRETTA && pinInput === "5319") {
                adminFailedAttempts = 0;
                document.getElementById('adminAuthSection').style.display = 'none';
                document.getElementById('adminSecondAuthSection').style.display = 'block';
                showToast("⚠️ Inserisci il PIN definitivo...");
            } else {
                handleAdminFailedAttempt();
            }
        }

        async function verifyFinalPin() {
            const finalPinInput = document.getElementById('adminSecondPin').value.trim();

            if (verifySecretPin(finalPinInput)) {
                adminFailedAttempts = 0;
                document.getElementById('adminSecondAuthSection').style.display = 'none';
                document.getElementById('adminPanelSection').style.display = 'block';
                loadAdminStats();
                showToast("🔴 Accesso Admin Autorizzato.");
            } else {
                adminFailedAttempts++;
                checkSecurityProtocol();
            }
        }

        function handleAdminFailedAttempt() {
            adminFailedAttempts++;
            checkSecurityProtocol();
        }

        function checkSecurityProtocol() {
            if (adminFailedAttempts === 1) {
                showCyberPopup("⚠️ Attenzione", "Tentativo di accesso non autorizzato registrato!", "⚠️");
                if (isFirebaseActive && db) {
                    db.ref('security_alerts').push({ timestamp: Date.now(), alert: "Tentativo fallito Admin" }).catch(() => {});
                }
            } else if (adminFailedAttempts === 2) {
                showCyberPopup("🚨 Attenzione Critica (2/3)", "Credenziali errate per la seconda volta.", "🚨");
            } else if (adminFailedAttempts >= 3) {
                localStorage.clear();
                localStorage.setItem("masterSabba_banned", "true");
                location.reload();
            }
        }

        function adminAddXP(amount) {
            const pts = Number(amount) || 0;
            if (pts <= 0) return;
            userState.xp = (userState.xp || 0) + pts;
            saveState();
            showToast(`⚡ Iniettati +${pts.toLocaleString('it-IT')} XP!`);
        }

        function adminCreateCode() {
            const codeEl = document.getElementById('newPromoCode');
            const valEl = document.getElementById('newPromoVal');
            const code = (codeEl?.value || '').trim().toUpperCase();
            const xpVal = parseInt(valEl?.value, 10);

            if (!code || !xpVal || xpVal <= 0) {
                showCyberPopup("⚠️ Errore", "Inserisci un codice valido e un valore XP positivo.", "⚠️");
                return;
            }

            if (isFirebaseActive && db) {
                db.ref('promoCodes/' + code).set({ xp: xpVal, singleUse: true, createdAt: Date.now() }).then(() => {
                    codeEl.value = '';
                    valEl.value = '';
                    showCyberPopup("Codice Creato", `Codice ${code} (+${xpVal} XP) salvato su Firebase!`, "🔑");
                }).catch(() => {
                    showCyberPopup("Errore Firebase", "Permessi negati o errore di salvataggio su promoCodes.", "❌");
                });
            } else {
                showCyberPopup("Errore", "Firebase non connesso.", "❌");
            }
        }

        async function adminClearAppCache() {
            try {
                if ('caches' in window) {
                    const keys = await caches.keys();
                    await Promise.all(keys.map(k => caches.delete(k)));
                }
                showCyberPopup("Cache Svuotata", "Cache applicativa pulita. Riavvio in corso...", "🧹");
                setTimeout(() => location.reload(), 700);
            } catch (e) {
                showCyberPopup("Errore", "Impossibile svuotare la cache.", "❌");
            }
        }

        function showCyberPopup(title, message, icon = "ℹ️") {
            let modal = document.getElementById('cyberNoticeModal');
            if (!modal) {
                modal = document.createElement('div');
                modal.id = 'cyberNoticeModal';
                modal.className = 'modal-overlay';
                modal.style.zIndex = '10000';
                modal.innerHTML = `
                    <div class="modal-card" style="text-align: center; max-width: 400px; border-color: var(--neon-cyan);">
                        <div class="modal-header" style="justify-content: center; gap: 8px;">
                            <span id="cyberPopupIcon" style="font-size: 1.5rem;">ℹ️</span>
                            <h3 id="cyberPopupTitle" style="color: var(--neon-cyan);">Avviso</h3>
                        </div>
                        <p id="cyberPopupMessage" style="color: var(--text-primary); margin: 1.2rem 0; font-size: 0.95rem; line-height: 1.4;"></p>
                        <button class="hub-btn" style="width: 100%; color: var(--neon-cyan); border-color: var(--neon-cyan);" onclick="closeModal('cyberNoticeModal')">CHIUDI</button>
                    </div>
                `;
                document.body.appendChild(modal);
            }
            document.getElementById('cyberPopupIcon').textContent = icon;
            document.getElementById('cyberPopupTitle').textContent = title;
            document.getElementById('cyberPopupMessage').textContent = message;
            modal.style.display = 'flex';
        }

        function loadAdminStats() {
            if (isFirebaseActive && db) {
                db.ref('users').once('value').then(snapshot => {
                    let totalUsers = 0;
                    let totalGames = 0;
                    if (snapshot.exists()) {
                        const usersObj = snapshot.val();
                        totalUsers = Object.keys(usersObj).length;
                        Object.values(usersObj).forEach(u => {
                            totalGames += (Number(u.gamesPlayed) || 0);
                        });
                    }
                    document.getElementById('adminTotalUsersCount').textContent = totalUsers;
                    document.getElementById('adminTotalGamesCount').textContent = totalGames;
                }).catch(() => {});
            }
        }

        function adminModifyXP(action) {
            const targetUser = document.getElementById('adminTargetUser').value.trim();
            const amount = parseInt(document.getElementById('adminXpAmount').value) || 0;

            if (!targetUser) {
                showCyberPopup("⚠️ Attenzione", "Inserisci il nome utente target.", "⚠️");
                return;
            }

            if (isFirebaseActive && db) {
                db.ref('users').once('value').then(snapshot => {
                    if (snapshot.exists()) {
                        let foundKey = null;
                        let userData = null;
                        snapshot.forEach(child => {
                            if (child.val().username && child.val().username.toLowerCase() === targetUser.toLowerCase()) {
                                foundKey = child.key;
                                userData = child.val();
                            }
                        });

                        if (foundKey && userData) {
                            const prevXp = Number(userData.xp) || 0;
                            let nextXp = prevXp;
                            if (action === 'add') nextXp = prevXp + amount;
                            else if (action === 'remove') nextXp = Math.max(0, prevXp - amount);
                            else if (action === 'reset') nextXp = 0;

                            db.ref('users/' + foundKey).update({ xp: nextXp }).catch(() => {});
                            if ((currentUser && currentUser.uid === foundKey) || (userState.username && userState.username.toLowerCase() === targetUser.toLowerCase())) {
                                userState.xp = nextXp;
                                localStorage.setItem('mastersabba_arcade_v2', JSON.stringify(userState));
                                updateUI();
                                buildLeaderboards();
                            }
                            showCyberPopup("Modifica XP", `XP dell'utente "${targetUser}" aggiornati a ${nextXp}.`, "💎");
                        } else {
                            showCyberPopup("Errore", `Utente "${targetUser}" non trovato su Firebase.`, "❌");
                        }
                    }
                }).catch(() => {});
            }
        }

        function adminBanUserAction(shouldBan) {
            const targetUser = document.getElementById('adminBanUser').value.trim().toLowerCase();
            if (!targetUser) {
                showCyberPopup("⚠️ Attenzione", "Inserisci l'username da bannare o sbannare.", "⚠️");
                return;
            }

            if (isFirebaseActive && db) {
                db.ref('users').once('value').then(snapshot => {
                    if (snapshot.exists()) {
                        let foundKey = null;
                        snapshot.forEach(child => {
                            if (child.val().username && child.val().username.toLowerCase() === targetUser) {
                                foundKey = child.key;
                            }
                        });

                        if (foundKey) {
                            db.ref('users/' + foundKey).update({ banned: shouldBan }).then(() => {
                                const stato = shouldBan ? "bannato" : "sbannato";
                                showCyberPopup("Moderazione Utenti", `Utente "${targetUser}" ${stato} con successo su Firebase!`, shouldBan ? "🚫" : "✅");
                                document.getElementById('adminBanUser').value = "";
                            }).catch(() => {});
                        } else {
                            showCyberPopup("Errore", `Utente "${targetUser}" non trovato nel database Firebase.`, "❌");
                        }
                    }
                }).catch(() => {});
            }
        }

        function saveBroadcastLocally(title, message, channel) {
            const ts = Date.now();
            const payload = { title, message, channel, timestamp: ts };
            localStorage.setItem('last_broadcast_payload', JSON.stringify(payload));
            sessionStorage.setItem('current_broadcast_timestamp', String(ts));
            return payload;
        }

        function sendInAppOnly() {
            const input = document.getElementById('adminMsgInApp');
            const msg = input.value.trim();
            if (!msg) { showCyberPopup("⚠️ Attenzione", "Scrivi un messaggio.", "⚠️"); return; }

            const payload = saveBroadcastLocally("📢 Annuncio Hub", msg, "in-app");
            if (isFirebaseActive && db) {
                db.ref('broadcast').set(payload).then(() => {
                    showCyberPopup("Inviato", "Messaggio inviato agli utenti nell'Hub!", "💬");
                    input.value = "";
                }).catch(() => {
                    showCyberPopup("Inviato in Locale", "Messaggio salvato in locale (Firebase non raggiungibile).", "💬");
                    input.value = "";
                });
            } else {
                showCyberPopup("Inviato", "Messaggio Hub registrato.", "💬");
                input.value = "";
            }
        }

        async function sendPushOnly() {
            const input = document.getElementById('adminMsgPush');
            const msg = input.value.trim();
            if (!msg) { showCyberPopup("⚠️ Attenzione", "Scrivi un messaggio.", "⚠️"); return; }

            await triggerPushNotification(msg);
            showCyberPopup("Accodato", "Richiesta notifica Push salvata per l'invio!", "🔔");
            input.value = "";
        }

        async function sendBoth() {
            const input = document.getElementById('adminMsgBoth');
            const msg = input.value.trim();
            if (!msg) { showCyberPopup("⚠️ Attenzione", "Scrivi un messaggio.", "⚠️"); return; }

            await triggerPushNotification(msg);
            const payload = saveBroadcastLocally("⚡ Annuncio Globale", msg, "both");

            if (isFirebaseActive && db) {
                db.ref('broadcast').set(payload).then(() => {
                    showCyberPopup("Inviato", "Messaggio inviato in Hub e accodato per Push!", "⚡");
                    input.value = "";
                }).catch(() => {
                    showCyberPopup("Accodato", "Push accodata e annuncio salvato in locale.", "⚡");
                    input.value = "";
                });
            } else {
                showCyberPopup("Inviato", "Annuncio globale e Push accodati.", "⚡");
                input.value = "";
            }
        }

        async function triggerPushNotification(messageText) {
            const item = { title: "MasterSabba Arcade", body: messageText, timestamp: Date.now() };
            const queue = JSON.parse(localStorage.getItem('arcade_push_queue') || '[]');
            queue.push(item);
            localStorage.setItem('arcade_push_queue', JSON.stringify(queue.slice(-30)));
            if (!isFirebaseActive || !db) return;
            try {
                await db.ref('pushQueue').push(item);
            } catch (e) {
                console.error("Errore accodamento Push:", e);
            }
        }

        function getActiveTournamentGame() {
            if (window.forcedTournamentGame) return window.forcedTournamentGame;
            const forcedGame = localStorage.getItem('forced_tournament_game');
            if (forcedGame) return forcedGame;

            if (typeof eligibleTournamentGames !== 'undefined' && eligibleTournamentGames.length > 0) {
                const now = new Date();
                const currentWeek = getWeekNumber(now);
                return eligibleTournamentGames[currentWeek % eligibleTournamentGames.length].name;
            }
            return "Free the Key";
        }

        function adminSetTournamentGame() {
            const selector = document.getElementById('adminGameSelector');
            if (!selector) return;
            const selectedGame = selector.value;

            localStorage.setItem('forced_tournament_game', selectedGame);
            window.forcedTournamentGame = selectedGame;
            highlightTournamentCard(selectedGame);

            if (isFirebaseActive && db) {
                db.ref('settings/forcedTournament').set(selectedGame).then(() => {
                    showCyberPopup("Torneo Aggiornato", `Torneo impostato e salvato su Firebase: ${selectedGame}`, "⚔️");
                }).catch(() => {
                    showCyberPopup("Torneo Aggiornato", `Torneo impostato in locale su: ${selectedGame}`, "⚔️");
                });
            } else {
                showCyberPopup("Torneo Aggiornato", `Torneo impostato in locale su: ${selectedGame}`, "⚔️");
            }

            const gameTitleEl = document.getElementById('weeklyTournamentGame');
            if (gameTitleEl) gameTitleEl.textContent = selectedGame;
            if (typeof buildLeaderboards === 'function') buildLeaderboards();
        }

        function adminResetLeaderboard() {
            if (confirm("⚠️ SEI SICURO? Questo azzererà tutti i dati della classifica!")) {
                if (typeof window.globalRivals !== 'undefined') {
                    Object.keys(window.globalRivals).forEach(g => { window.globalRivals[g] = []; });
                }
                userState.xp = 0;
                userState.winsPerGame = {};
                userState.bestScoresPerGame = {};
                saveState();

                if (isFirebaseActive && db) {
                    db.ref('users').once('value').then(snapshot => {
                        if (snapshot.exists()) {
                            snapshot.forEach(child => {
                                db.ref('users/' + child.key).update({ xp: 0, winsPerGame: {}, bestScoresPerGame: {} }).catch(() => {});
                            });
                        }
                    }).catch(() => {});
                }

                showCyberPopup("Classifiche Resettate", "Tutte le classifiche sono state svuotate con successo!", "🗑️");
                if (typeof buildLeaderboards === 'function') buildLeaderboards();
            }
        }

        function getScopedKey(baseKey) {
            const uid = (currentUser && currentUser.uid) || localStorage.getItem('masterhub_logged_user') || 'guest';
            return `${baseKey}_${uid}`;
        }

        document.addEventListener('DOMContentLoaded', () => {
            startHubBoosterTimer();
            startWeeklyTournamentTimer();

            document.addEventListener('keydown', (e) => {
                if (e.key === 'Escape') {
                    document.querySelectorAll('.modal-overlay').forEach(modal => {
                        if (modal.style.display === 'flex') closeModal(modal.id);
                    });
                }
            });

            document.addEventListener('click', (e) => {
                if (e.target && e.target.classList && e.target.classList.contains('modal-overlay')) {
                    closeModal(e.target.id);
                }
            });

            if (isFirebaseActive && db) {
                db.ref('broadcast').on('value', snapshot => {
                    if (snapshot.exists()) {
                        const data = snapshot.val();
                        if (!data || !data.message || !data.timestamp) return;
                        const msgTimestamp = String(data.timestamp);
                        sessionStorage.setItem('current_broadcast_timestamp', msgTimestamp);

                        if (currentUser) {
                            db.ref('users/' + currentUser.uid + '/readBroadcasts/' + msgTimestamp).once('value').then(readSnap => {
                                if (!readSnap.exists()) {
                                    showCyberPopup(data.title || "📢 ANNUNCIO", data.message, "📢");
                                }
                            }).catch(() => {});
                        } else {
                            const lastSeen = localStorage.getItem('last_seen_broadcast');
                            if (msgTimestamp !== lastSeen) {
                                showCyberPopup(data.title || "📢 ANNUNCIO", data.message, "📢");
                            }
                        }
                    }
                });

                db.ref('settings/forcedTournament').on('value', snapshot => {
                    if (snapshot.exists()) {
                        const forcedGame = snapshot.val();
                        window.forcedTournamentGame = forcedGame;
                        const gameTitleEl = document.getElementById('weeklyTournamentGame');
                        if (gameTitleEl) gameTitleEl.textContent = forcedGame;
                        highlightTournamentCard(forcedGame);
                        if (typeof buildLeaderboards === 'function') buildLeaderboards();
                    }
                });

                db.ref('promoCodes').on('value', snapshot => {
                    if (snapshot.exists()) {
                        localStorage.setItem('arcade_promo_codes', JSON.stringify(snapshot.val()));
                    }
                });

                auth.onAuthStateChanged((user) => {
                    if (user) {
                        currentUser = user;
                        localStorage.setItem('masterhub_logged_user', user.uid);

                        db.ref('users/' + user.uid + '/banned').on('value', snapshot => {
                            if (snapshot.val() === true) {
                                document.body.innerHTML = `
                                    <div style="background: #000; color: #ff0055; height: 100vh; display: flex; flex-direction: column; align-items: center; justify-content: center; font-family: sans-serif; text-align: center; padding: 20px;">
                                        <h1 style="font-size: 2.5rem; margin-bottom: 10px;">🛑 ACCESSO NEGATO</h1>
                                        <p style="color: #fff; font-size: 1.2rem;">Il tuo account è stato permanentemente bannato dall'amministratore.</p>
                                    </div>
                                `;
                            }
                        });

                        loadUserData(user.uid);
                    } else {
                        currentUser = null;
                        showAuthUI(false);
                        checkPreviousWeekTournament();
                        updateUI();
                        syncFromGamesLocalStorage();
                    }
                });
            } else {
                checkLocalSession();
                checkPreviousWeekTournament();
                updateUI();
                syncFromGamesLocalStorage();
            }
        });

        function generateProceduralQuests(currentState) {
            const lvl = Math.floor((currentState.xp || 0) / 300) + 1;
            const baseReward = 50 + (lvl * 5);
            const todayStr = new Date().toDateString();
            const rIdx = Number(currentState.rerollCount) || 0;

            const questPool = [
                { id: `q_play_multi_${todayStr}_r${rIdx}`, title: `🎮 Esploratore: Gioca a 3 giochi diversi`, reward: baseReward + 20, target: 3, type: 'unique_plays' },
                { id: `q_win_streak_${todayStr}_r${rIdx}`, title: `🔥 Serie Vincente: Ottieni 3 vittorie`, reward: baseReward + 40, target: 3, type: 'wins' },
                { id: `q_win_master_${todayStr}_r${rIdx}`, title: `🏆 Campione: Ottieni 5 vittorie totali`, reward: baseReward + 75, target: 5, type: 'wins' },
                { id: `q_diverse_wins_${todayStr}_r${rIdx}`, title: `🌟 Versatile: Vinci in 2 giochi differenti`, reward: baseReward + 50, target: 2, type: 'unique_wins' },
                { id: `q_lab_daily_${todayStr}_r${rIdx}`, title: `🧪 Tester Lab: Avvia Neural Glitch`, reward: baseReward + 15, target: 1, type: 'lab' },
                { id: `q_lb_daily_${todayStr}_r${rIdx}`, title: `👁️ Controlla la Classifica Generale`, reward: baseReward, target: 1, type: 'leaderboard' }
            ];

            return [
                questPool[0],
                (Math.random() > 0.5 ? questPool[1] : questPool[2]),
                questPool[3],
                (Math.random() > 0.5 ? questPool[4] : questPool[5])
            ];
        }

        function registerWin(gameKey, pointsAwarded = 50, gameScoreAwarded = null) {
            const basePts = Math.max(0, Number(pointsAwarded) || 0);
            if (!gameKey || basePts <= 0) return;

            if (!userState.winsPerGame) userState.winsPerGame = {};
            if (!userState.bestScoresPerGame) userState.bestScoresPerGame = {};

            userState.winsPerGame[gameKey] = (Number(userState.winsPerGame[gameKey]) || 0) + 1;

            const prevBest = Number(userState.bestScoresPerGame[gameKey]) || 0;
            const hasExplicitScore = (
                gameScoreAwarded !== null &&
                gameScoreAwarded !== undefined &&
                gameScoreAwarded !== '' &&
                Number.isFinite(Number(gameScoreAwarded)) &&
                Number(gameScoreAwarded) > 0
            );

            const candidateScore = hasExplicitScore
                ? Math.round(Number(gameScoreAwarded))
                : Math.max(prevBest + basePts, userState.winsPerGame[gameKey] * 10);

            userState.bestScoresPerGame[gameKey] = Math.max(prevBest, candidateScore);

            const currentHour = new Date().getHours();
            if (currentHour >= 0 && currentHour <= 5) {
                userState.achievements.nightOwl = true;
            }

            let totalWins = 0;
            Object.values(userState.winsPerGame).forEach(w => totalWins += (Number(w) || 0));
            if (totalWins >= 5) {
                userState.achievements.winStreak = true;
            }

            const activeMult = getActiveXpMultiplier();
            const finalXp = applyLevelMultiplier(basePts) * activeMult;

            userState.xp = (Number(userState.xp) || 0) + finalXp;

            const todayKey = new Date().toDateString();
            const dailyKey = getScopedKey('arcade_daily_activity');
            let dailyActivity = JSON.parse(localStorage.getItem(dailyKey)) || { date: todayKey, playedGames: [], wonGames: [], wins: 0, checkedLb: false, testedLab: false };
            dailyActivity.wins = (dailyActivity.wins || 0) + 1;

            if (!dailyActivity.wonGames) dailyActivity.wonGames = [];
            if (!dailyActivity.wonGames.includes(gameKey)) dailyActivity.wonGames.push(gameKey);

            localStorage.setItem(dailyKey, JSON.stringify(dailyActivity));

            try {
                const snapshotKey = getScopedKey('arcade_synced_game_totals');
                const synced = JSON.parse(localStorage.getItem(snapshotKey) || '{}');
                const prevSnap = synced[gameKey] || { wins: 0, points: 0 };
                synced[gameKey] = {
                    wins: Math.max(Number(prevSnap.wins) || 0, Number(userState.winsPerGame[gameKey]) || 0),
                    points: Math.max(Number(prevSnap.points) || 0, Number(userState.bestScoresPerGame[gameKey]) || 0)
                };
                localStorage.setItem(snapshotKey, JSON.stringify(synced));
            } catch (e) {}

            addTournamentScore(gameKey, basePts);
            saveState();
            buildLeaderboards();
            showToast(`🏆 ${gameKey}: +${finalXp} XP (Record: ${userState.bestScoresPerGame[gameKey]} pts)`);
        }

        function getOrUpdateDailyQuests(currentState) {
            const now = Date.now();
            const ONE_DAY_MS = 24 * 60 * 60 * 1000;
            const scopedQuestKey = getScopedKey(STORAGE_KEY_QUESTS);
            let savedData = JSON.parse(localStorage.getItem(scopedQuestKey)) || null;
            const todayStr = new Date().toDateString();

            if (!savedData || (now - savedData.lastResetTimestamp) >= ONE_DAY_MS || savedData.dateKey !== todayStr) {
                savedData = {
                    lastResetTimestamp: now,
                    dateKey: todayStr,
                    quests: generateProceduralQuests(currentState),
                    completedIds: []
                };
                localStorage.setItem(scopedQuestKey, JSON.stringify(savedData));
                currentState.claimedQuests = {};
                saveState();
            }
            return savedData;
        }

        function getTimeUntilReset(lastResetTimestamp) {
            const ONE_DAY_MS = 24 * 60 * 60 * 1000;
            const nextReset = lastResetTimestamp + ONE_DAY_MS;
            const diff = Math.max(0, nextReset - Date.now());

            const hours = Math.floor(diff / (1000 * 60 * 60)).toString().padStart(2, '0');
            const minutes = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60)).toString().padStart(2, '0');
            const seconds = Math.floor((diff % (1000 * 60)) / 1000).toString().padStart(2, '0');

            return `${hours}:${minutes}:${seconds}`;
        }

        function startResetCountdown(lastResetTimestamp) {
            if (resetTimerInterval) clearInterval(resetTimerInterval);

            const display = document.getElementById('quest-timer');
            const updateTimer = () => {
                const timeRemaining = getTimeUntilReset(lastResetTimestamp);
                if (display) display.innerText = `Nuove sfide tra: ${timeRemaining}`;
                if (timeRemaining === "00:00:00") {
                    clearInterval(resetTimerInterval);
                    localStorage.removeItem(getScopedKey(STORAGE_KEY_QUESTS));
                    updateUI();
                }
            };
            updateTimer();
            resetTimerInterval = setInterval(updateTimer, 1000);
        }

        function claimQuestReward(questId) {
            const scopedQuestKey = getScopedKey(STORAGE_KEY_QUESTS);
            let savedData = JSON.parse(localStorage.getItem(scopedQuestKey));
            if (!savedData) return;

            const quest = savedData.quests.find(q => q.id === questId);
            if (quest && !savedData.completedIds.includes(questId)) {
                const reward = applyLevelMultiplier(quest.reward) * getActiveXpMultiplier();
                userState.xp = (Number(userState.xp) || 0) + reward;
                savedData.completedIds.push(questId);
                localStorage.setItem(scopedQuestKey, JSON.stringify(savedData));

                if (!userState.claimedQuests) userState.claimedQuests = {};
                userState.claimedQuests[questId] = true;
                saveState();
                renderQuests();
                showToast(`🎯 Sfida riscattata! +${reward} XP!`);
            }
        }

        function showAuthUI(isLoggedIn) {
            document.getElementById('authSection').style.display = isLoggedIn ? 'none' : 'block';
            document.getElementById('userSection').style.display = isLoggedIn ? 'block' : 'none';
            document.getElementById('profileModalTitle').textContent = isLoggedIn ? "👤 Profilo Utente" : "🔐 Accedi";
            if (userState.inventory && userState.inventory.avatar_robot) {
                document.getElementById('optAvatarRobot').style.display = 'block';
            }
            if (userState.inventory && userState.inventory.avatar_dragon) {
                document.getElementById('optAvatarDragon').style.display = 'block';
            }
        }

        function toggleAuthMode() {
            isRegistering = !isRegistering;
            const usernameInput = document.getElementById('username');
            const privacyContainer = document.getElementById('privacyContainer');
            const privacyConsent = document.getElementById('privacyConsent');

            usernameInput.style.display = isRegistering ? 'block' : 'none';
            privacyContainer.style.display = isRegistering ? 'flex' : 'none';

            if (privacyConsent) privacyConsent.checked = false;

            document.getElementById('profileModalTitle').textContent = isRegistering ? "📝 Registrati" : "🔐 Accedi";
            document.getElementById('btnSubmit').innerText = isRegistering ? "Registrati" : "Accedi";
            document.getElementById('toggleText').textContent = isRegistering ? "Hai già un account?" : "Non hai un account?";
            document.getElementById('toggleActionText').textContent = isRegistering ? "Accedi" : "Registrati";
            document.getElementById('authError').innerText = "";
        }

        function handleAuthAction() {
            const email = document.getElementById('email').value.trim();
            const password = document.getElementById('password').value.trim();
            const username = document.getElementById('username').value.trim();
            const privacyConsent = document.getElementById('privacyConsent');
            const errorDiv = document.getElementById('authError');

            errorDiv.innerText = "";

            if (!email || !password) { errorDiv.innerText = "Inserisci email e password."; return; }

            if (isRegistering) {
                if (!username) { errorDiv.innerText = "Inserisci un nome utente."; return; }
                if (!privacyConsent || !privacyConsent.checked) {
                    errorDiv.innerText = "⚠️ Devi accettare la Privacy Policy per registrarti.";
                    return;
                }
            }

            if (isFirebaseActive && auth) {
                if (isRegistering) {
                    auth.createUserWithEmailAndPassword(email, password).then(cred => {
                        currentUser = cred.user;
                        userState.username = username;
                        window.hubCurrentUser = username;
                        localStorage.setItem('masterhub_logged_user', cred.user.uid);
                        db.ref('users/' + cred.user.uid).set(normalizeState(userState)).catch(() => {});
                        showAuthUI(true);
                        checkPreviousWeekTournament();
                        updateUI();
                        requestAndSaveFCMToken(cred.user.uid);
                        showCyberPopup("Benvenuto!", "Registrazione completata con successo!", "🎉");
                    }).catch(err => errorDiv.innerText = "Errore: " + err.message);
                } else {
                    auth.signInWithEmailAndPassword(email, password).then(cred => {
                        currentUser = cred.user;
                        localStorage.setItem('masterhub_logged_user', cred.user.uid);
                        loadUserData(cred.user.uid);
                    }).catch(() => errorDiv.innerText = "Credenziali errate.");
                }
            } else {
                let localAccounts = JSON.parse(localStorage.getItem('mockAccounts')) || {};
                if (isRegistering) {
                    if (localAccounts[email]) {
                        errorDiv.innerText = "Account già esistente.";
                    } else {
                        localAccounts[email] = { password, username, xp: userState.xp, gamesPlayed: userState.gamesPlayed, winsPerGame: userState.winsPerGame, bestScoresPerGame: userState.bestScoresPerGame };
                        localStorage.setItem('mockAccounts', JSON.stringify(localAccounts));
                        startLocalSession(email, localAccounts[email]);
                    }
                } else {
                    const acc = localAccounts[email];
                    if (acc && acc.password === password) {
                        startLocalSession(email, acc);
                    } else {
                        errorDiv.innerText = "Credenziali non valide.";
                    }
                }
            }
        }

        function handleLogout() {
            if (isFirebaseActive && auth) auth.signOut().catch(() => {});
            currentUser = null;
            window.hubCurrentUser = null;
            localStorage.removeItem('currentSession');
            localStorage.removeItem('masterhub_logged_user');
            userState = normalizeState(defaultState);
            localStorage.removeItem('mastersabba_arcade_v2');
            showAuthUI(false);
            updateUI();
        }

        function loadUserData(uid) {
            if (!db) return;
            localStorage.setItem('masterhub_logged_user', uid);
            requestAndSaveFCMToken(uid);

            db.ref('users/' + uid).once('value').then((snapshot) => {
                if (snapshot.exists()) {
                    const remoteData = snapshot.val();
                    const localGuestXp = (userState.username === "Ospite") ? (Number(userState.xp) || 0) : 0;

                    userState = normalizeState({
                        ...remoteData,
                        achievements: { ...defaultState.achievements, ...(remoteData.achievements || {}) },
                        purchaseCounts: { booster_2x: 0, booster_3x: 0, ...(remoteData.purchaseCounts || {}) }
                    });

                    if (localGuestXp > 0) {
                        userState.xp = (Number(userState.xp) || 0) + localGuestXp;
                        db.ref('users/' + uid).update({ xp: userState.xp }).catch(() => {});
                    }
                    window.hubCurrentUser = userState.username;
                }
                showAuthUI(true);
                checkPreviousWeekTournament();
                updateUI();
                syncFromGamesLocalStorage();
            }).catch(() => {
                showAuthUI(true);
                updateUI();
            });
        }

        function startLocalSession(email, accountData) {
            localStorage.setItem('currentSession', email);
            localStorage.setItem('masterhub_logged_user', email);
            userState.username = accountData.username || email.split('@')[0];
            userState.xp = Number(accountData.xp) || 0;
            userState.gamesPlayed = Number(accountData.gamesPlayed) || 0;
            userState.winsPerGame = accountData.winsPerGame || {};
            userState.bestScoresPerGame = accountData.bestScoresPerGame || {};
            window.hubCurrentUser = userState.username;
            showAuthUI(true);
            saveState();
        }

        function checkLocalSession() {
            const sessionEmail = localStorage.getItem('currentSession');
            if (sessionEmail) {
                const localAccounts = JSON.parse(localStorage.getItem('mockAccounts'));
                if (localAccounts && localAccounts[sessionEmail]) {
                    startLocalSession(sessionEmail, localAccounts[sessionEmail]);
                } else { showAuthUI(false); }
            } else { showAuthUI(false); }
        }

        function saveState() {
            userState = normalizeState(userState);
            localStorage.setItem('mastersabba_arcade_v2', JSON.stringify(userState));

            const sessionEmail = localStorage.getItem('currentSession');
            if (sessionEmail) {
                const localAccounts = JSON.parse(localStorage.getItem('mockAccounts')) || {};
                if (localAccounts[sessionEmail]) {
                    localAccounts[sessionEmail] = {
                        ...localAccounts[sessionEmail],
                        username: userState.username,
                        xp: userState.xp,
                        gamesPlayed: userState.gamesPlayed,
                        winsPerGame: userState.winsPerGame,
                        bestScoresPerGame: userState.bestScoresPerGame,
                        avatar: userState.avatar
                    };
                    localStorage.setItem('mockAccounts', JSON.stringify(localAccounts));
                }
            }

            if (isFirebaseActive && currentUser && db) {
                db.ref('users/' + currentUser.uid).update(userState).catch(() => {});
            }
            updateUI();
        }

        function updateUI() {
            document.getElementById('navUsername').textContent = userState.username;
            document.getElementById('navAvatar').textContent = userState.avatar;
            document.getElementById('usernameInput').value = userState.username;
            document.getElementById('shopXpDisplay').textContent = (userState.xp || 0).toLocaleString('it-IT') + " XP";

            document.querySelectorAll('.avatar-opt').forEach(opt => {
                opt.classList.toggle('selected', opt.textContent === userState.avatar);
            });

            const xp = Number(userState.xp) || 0;
            const level = Math.floor(xp / 300) + 1;
            const currentLevelXP = xp % 300;
            const fillPct = (currentLevelXP / 300) * 100;

            const heroLevelEl = document.getElementById('heroLevelVal');
            const heroXpEl = document.getElementById('heroXpVal');
            const heroFillEl = document.getElementById('heroXpFill');
            if (heroLevelEl) heroLevelEl.textContent = level;
            if (heroXpEl) heroXpEl.textContent = xp.toLocaleString('it-IT');
            if (heroFillEl) heroFillEl.style.width = fillPct + '%';

            let rank = "[0x00] Ghost in Shell";
            let rankColor = "var(--text-secondary)";

            if (level >= 3) { rank = "[0x01] Syntax Wraith"; rankColor = "var(--neon-cyan)"; }
            if (level >= 6) { rank = "[0x02] Neural Overclock"; rankColor = "var(--neon-purple)"; }
            if (level >= 10) { rank = "[0x03] Quantum Breach"; rankColor = "var(--neon-pink)"; }
            if (level >= 15) { rank = "[0x04] Sabba Singularity"; rankColor = "var(--neon-green)"; }
            if (userState.inventory && userState.inventory.title_hacker) {
                rank = "[ROOT] Architetto della Rete 🖥️";
                rankColor = "var(--neon-yellow)";
            }

            document.getElementById('userLevel').textContent = level;
            const rankEl = document.getElementById('userRank');
            rankEl.textContent = rank;
            rankEl.style.color = rankColor;

            document.getElementById('userXP').textContent = xp.toLocaleString('it-IT');
            document.getElementById('gamesPlayedCount').textContent = userState.gamesPlayed || 0;
            document.getElementById('xpBarFill').style.width = fillPct + '%';

            let favGame = "-";
            let maxPlays = 0;
            Object.keys(userState.playsPerGame || {}).forEach(g => {
                if (userState.playsPerGame[g] > maxPlays) {
                    maxPlays = userState.playsPerGame[g];
                    favGame = g;
                }
            });
            let totalWins = 0;
            Object.values(userState.winsPerGame || {}).forEach(w => totalWins += (Number(w) || 0));
            let winrate = userState.gamesPlayed > 0 ? Math.min(100, Math.round((totalWins / userState.gamesPlayed) * 100)) : 0;

            document.getElementById('favoriteGameVal').textContent = favGame;
            document.getElementById('totalWinsVal').textContent = totalWins;
            document.getElementById('winRateVal').textContent = `${winrate}%`;

            document.getElementById('badge-first-vote').classList.toggle('unlocked', !!userState.achievements?.firstVote);
            document.getElementById('badge-first-play').classList.toggle('unlocked', !!userState.achievements?.firstPlay);
            document.getElementById('badge-lab-tester').classList.toggle('unlocked', !!userState.achievements?.labTester);
            document.getElementById('badge-custom-profile').classList.toggle('unlocked', !!userState.achievements?.customProfile);
            document.getElementById('badge-night-owl').classList.toggle('unlocked', !!userState.achievements?.nightOwl);
            document.getElementById('badge-win-streak').classList.toggle('unlocked', !!userState.achievements?.winStreak);

            document.querySelectorAll('.game-card').forEach(card => {
                const gameId = card.getAttribute('data-id');
                const title = card.getAttribute('data-title') || gameId;
                const val = (userState.ratings && userState.ratings[gameId]) || 0;
                card.querySelectorAll('.star').forEach((s, idx) => s.classList.toggle('active', idx < val));

                const playedCount = (userState.playsPerGame && userState.playsPerGame[title]) || 0;
                card.classList.toggle('played', playedCount > 0);
            });

            applySavedTheme();
            updateShopButtons();
            updateTournamentClaimedBadge();
            renderQuests();
            checkGuestPopupTrigger(xp);
        }

        function checkGuestPopupTrigger(xp) {
            if (guestReminderShownInSession) return;
            if (userState.username === "Ospite" && xp >= 100) {
                const lastShown = Number(localStorage.getItem('last_guest_reminder') || 0);
                const now = Date.now();
                if (!lastShown || (now - lastShown) > 1000 * 60 * 30) {
                    guestReminderShownInSession = true;
                    localStorage.setItem('last_guest_reminder', String(now));
                    setTimeout(() => openModal('registerReminderModal'), 1000);
                }
            }
        }

        function exportData() {
            const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(userState, null, 2));
            const dlAnchor = document.createElement('a');
            dlAnchor.setAttribute("href", dataStr);
            dlAnchor.setAttribute("download", `mastersabba_backup_${userState.username}.json`);
            document.body.appendChild(dlAnchor);
            dlAnchor.click();
            dlAnchor.remove();
        }

        function renderQuests() {
            const container = document.getElementById('questContainer');
            if (!container) return;

            const questData = getOrUpdateDailyQuests(userState);
            const { quests, completedIds, lastResetTimestamp } = questData;
            startResetCountdown(lastResetTimestamp);

            const todayKey = new Date().toDateString();
            const dailyKey = getScopedKey('arcade_daily_activity');
            let dailyActivity = JSON.parse(localStorage.getItem(dailyKey)) || { date: todayKey, playedGames: [], wonGames: [], wins: 0, checkedLb: false, testedLab: false };
            if (dailyActivity.date !== todayKey) {
                dailyActivity = { date: todayKey, playedGames: [], wonGames: [], wins: 0, checkedLb: false, testedLab: false };
                localStorage.setItem(dailyKey, JSON.stringify(dailyActivity));
            }

            let hasClaimableQuests = false;
            container.innerHTML = '';

            quests.forEach(q => {
                const isCompleted = completedIds.includes(q.id) || (userState.claimedQuests && userState.claimedQuests[q.id]);
                let isConditionMet = false;

                if (q.type === 'unique_plays') isConditionMet = (dailyActivity.playedGames || []).length >= q.target;
                else if (q.type === 'wins') isConditionMet = (dailyActivity.wins || 0) >= q.target;
                else if (q.type === 'unique_wins') isConditionMet = (dailyActivity.wonGames || []).length >= q.target;
                else if (q.type === 'lab') isConditionMet = !!dailyActivity.testedLab;
                else if (q.type === 'leaderboard') isConditionMet = !!dailyActivity.checkedLb;

                let progText = "0/1";
                if (q.type === 'unique_plays') progText = `${Math.min((dailyActivity.playedGames || []).length, q.target)}/${q.target}`;
                if (q.type === 'wins') progText = `${Math.min(dailyActivity.wins || 0, q.target)}/${q.target}`;
                if (q.type === 'unique_wins') progText = `${Math.min((dailyActivity.wonGames || []).length, q.target)}/${q.target}`;
                if (q.type === 'lab') progText = dailyActivity.testedLab ? "1/1" : "0/1";
                if (q.type === 'leaderboard') progText = dailyActivity.checkedLb ? "1/1" : "0/1";

                const canClaim = isConditionMet && !isCompleted;
                if (canClaim) hasClaimableQuests = true;

                const div = document.createElement('div');
                div.className = `quest-item ${isCompleted ? 'completed' : ''}`;
                div.innerHTML = `
                    <div class="quest-info">
                        <h4>${q.title}</h4>
                        <p>Progresso: <strong>${progText}</strong> | Premio: <strong style="color:var(--neon-cyan)">+${applyLevelMultiplier(q.reward)} XP</strong></p>
                    </div>
                    <button class="btn-claim" ${!canClaim ? 'disabled' : ''} onclick="claimQuestReward('${q.id}')">
                        ${isCompleted ? 'Completata' : (canClaim ? 'RISCATTA' : 'In corso')}
                    </button>
                `;
                container.appendChild(div);
            });

            const dot = document.getElementById('questNotificationDot');
            if (dot) dot.style.display = hasClaimableQuests ? 'block' : 'none';
            updateDailyRerollButton();
        }

        function switchLbView(view) {
            currentLbView = view;
            document.getElementById('lbTabGlobal').classList.toggle('active', view === 'global');
            document.getElementById('lbTabGames').classList.toggle('active', view === 'games');
            buildLeaderboards();
        }

        window.buildLeaderboards = function () {
            const container = document.getElementById("leaderboardScoresContainer");
            if (!container) return;

            let allUsersList = [];

            function render(realPlayers, fullUsersData) {
                if (!container) return;
                container.innerHTML = "";

                const activePlayerName = (userState.username && userState.username !== "Ospite")
                    ? userState.username
                    : "Tu (Ospite)";

                realPlayers[activePlayerName] = Math.max(Number(realPlayers[activePlayerName]) || 0, Number(userState.xp) || 0);
                allUsersList = allUsersList.filter(u => String(u.username || '').toLowerCase() !== activePlayerName.toLowerCase());
                allUsersList.push({ username: activePlayerName, ...userState });
                fullUsersData[activePlayerName.toLowerCase()] = { ...fullUsersData[activePlayerName.toLowerCase()], ...userState };

                let finalPlayers = { ...realPlayers };
                if (Object.keys(finalPlayers).length < 5) {
                    const botList = [{ n: "Tommy;)", s: 1200 }, { n: "Ludo", s: 950 }, { n: "Gio09", s: 800 }, { n: "Auri", s: 650 }, { n: "Fedex", s: 500 }];
                    for (const bot of botList) {
                        if (Object.keys(finalPlayers).length < 5 && !finalPlayers[bot.n]) {
                            finalPlayers[bot.n] = bot.s;
                        }
                    }
                }

                let absoluteWinner = "Nessuno", maxOverallScore = -1;
                Object.keys(finalPlayers).forEach(name => {
                    const val = Number(finalPlayers[name]) || 0;
                    if (val > maxOverallScore) { maxOverallScore = val; absoluteWinner = name; }
                });

                document.getElementById("globalOverlordName").textContent = absoluteWinner.toUpperCase();
                document.getElementById("globalOverlordScore").textContent = `${Math.max(0, maxOverallScore).toLocaleString('it-IT')} XP Totali`;

                if (currentLbView === 'global') {
                    const sortedList = Object.keys(finalPlayers).map(name => ({ n: name, s: Number(finalPlayers[name]) || 0 })).sort((a, b) => b.s - a.s);
                    sortedList.forEach((row, i) => {
                        const isMe = row.n.toLowerCase() === activePlayerName.toLowerCase();
                        const medal = i === 0 ? "🥇" : i === 1 ? "🥈" : i === 2 ? "🥉" : `#${i + 1}`;
                        const podiumClass = i === 0 ? "podium-1" : i === 1 ? "podium-2" : i === 2 ? "podium-3" : "";
                        const div = document.createElement("div");
                        div.className = `lb-row ${podiumClass} ${isMe ? 'me' : ''}`;
                        div.style.cursor = "pointer";

                        const rankEl = document.createElement("div");
                        rankEl.className = "lb-rank";
                        rankEl.textContent = medal;

                        const userEl = document.createElement("div");
                        userEl.className = "lb-user";
                        userEl.textContent = `${row.n}${isMe ? ' (Tu)' : ''}`;

                        const scoreEl = document.createElement("div");
                        scoreEl.className = "lb-score";
                        scoreEl.textContent = `${row.s.toLocaleString('it-IT')} XP`;

                        div.append(rankEl, userEl, scoreEl);
                        div.onclick = () => showPlayerStatsModal(row.n, row.s, fullUsersData);
                        container.appendChild(div);
                    });
                } else {
                    const currentTournamentGame = document.getElementById('weeklyTournamentGame')?.textContent?.trim() || "";

                    Object.keys(window.globalRivals).forEach(game => {
                        let structure = JSON.parse(JSON.stringify(window.globalRivals[game] || []));
                        allUsersList.forEach(u => {
                            if (!u.username) return;
                            const bestScore = Number(u.bestScoresPerGame?.[game]) || 0;
                            const wins = Number(u.winsPerGame?.[game]) || 0;
                            const score = Math.max(bestScore, wins * 50);
                            if (score <= 0) return;

                            const idx = structure.findIndex(item => item.n.toLowerCase() === u.username.toLowerCase());
                            if (idx !== -1) {
                                structure[idx].s = Math.max(Number(structure[idx].s) || 0, score);
                            } else {
                                structure.push({ n: u.username, s: score });
                            }
                        });
                        structure.sort((a, b) => (Number(b.s) || 0) - (Number(a.s) || 0));

                        const isTournamentGame = game.toLowerCase() === currentTournamentGame.toLowerCase();
                        const section = document.createElement("div");
                        section.style.cssText = isTournamentGame
                            ? "margin-bottom: 15px; padding: 10px; border-radius: 10px; border: 1px solid var(--neon-yellow); background: rgba(255, 183, 0, 0.08);"
                            : "margin-bottom: 15px; padding: 10px; border-radius: 10px; border: 1px solid rgba(255,255,255,0.12); background: rgba(0,0,0,0.22);";

                        const header = document.createElement("h4");
                        header.style.cssText = "font-size:0.85rem; color:var(--neon-cyan); margin:0 0 8px 0; text-transform:uppercase;";
                        header.textContent = game;
                        if (isTournamentGame) {
                            const badge = document.createElement("span");
                            badge.style.cssText = "font-size:0.7rem; color:var(--neon-yellow); font-family:var(--font-heading); margin-left:6px;";
                            badge.textContent = "(⚔️ TORNEO)";
                            header.appendChild(badge);
                        }
                        section.appendChild(header);

                        structure.slice(0, 3).forEach((row, i) => {
                            const isMe = row.n.toLowerCase() === activePlayerName.toLowerCase();
                            const medal = i === 0 ? "🥇" : i === 1 ? "🥈" : i === 2 ? "🥉" : `#${i + 1}`;
                            const rowEl = document.createElement("div");
                            rowEl.style.cssText = isMe
                                ? "display:flex; justify-content:space-between; align-items:center; font-size:0.82rem; padding:6px 6px; cursor:pointer; border-radius:6px; background:rgba(0,255,102,0.1); border:1px solid rgba(0,255,102,0.35); margin-bottom:3px;"
                                : "display:flex; justify-content:space-between; align-items:center; font-size:0.82rem; padding:6px 4px; cursor:pointer; border-radius:4px; transition: background 0.2s;";
                            rowEl.onmouseover = () => { if (!isMe) rowEl.style.background = "rgba(255,255,255,0.06)"; };
                            rowEl.onmouseout = () => { if (!isMe) rowEl.style.background = "transparent"; };

                            const leftSpan = document.createElement("span");
                            leftSpan.textContent = `${medal} ${row.n}${isMe ? ' (Tu)' : ''}`;

                            const rightSpan = document.createElement("span");
                            rightSpan.style.cssText = "color:var(--neon-cyan); font-family:var(--font-heading);";
                            rightSpan.textContent = `${(Number(row.s) || 0).toLocaleString('it-IT')} pts`;

                            rowEl.append(leftSpan, rightSpan);
                            rowEl.onclick = () => showPlayerStatsModal(row.n, row.s, fullUsersData);
                            section.appendChild(rowEl);
                        });
                        container.appendChild(section);
                    });
                }
            }

            if (isFirebaseActive && db) {
                db.ref('users').once('value').then(snapshot => {
                    const fetched = {};
                    const fullUsers = {};
                    if (snapshot.exists()) {
                        snapshot.forEach(child => {
                            const u = child.val();
                            if (u && u.banned !== true && u.username && u.username !== "Ospite") {
                                allUsersList.push(u);
                                fetched[u.username] = Number(u.xp) || 0;
                                fullUsers[u.username.toLowerCase()] = u;
                            }
                        });
                    }
                    render(fetched, fullUsers);
                }).catch(() => render({}, {}));
            } else {
                const fetched = {};
                const fullUsers = {};
                const mockAccounts = JSON.parse(localStorage.getItem('mockAccounts')) || {};
                Object.values(mockAccounts).forEach(acc => {
                    if (acc.username && acc.username !== "Ospite") {
                        allUsersList.push(acc);
                        fetched[acc.username] = Number(acc.xp) || 0;
                        fullUsers[acc.username.toLowerCase()] = acc;
                    }
                });
                render(fetched, fullUsers);
            }
        };

        function showPlayerStatsModal(username, xp, fullUsersData) {
            const userData = fullUsersData[username.toLowerCase()] || { gamesPlayed: 0, winsPerGame: {}, avatar: '⚡' };
            let totalWins = 0;
            if (userData.winsPerGame) {
                Object.values(userData.winsPerGame).forEach(w => totalWins += (Number(w) || 0));
            }

            let modal = document.getElementById('playerStatsModal');
            if (!modal) {
                modal = document.createElement('div');
                modal.id = 'playerStatsModal';
                modal.className = 'modal-overlay';
                modal.style.zIndex = '10000';
                modal.innerHTML = `
                    <div class="modal-card" style="text-align: center; max-width: 400px;">
                        <div class="modal-header">
                            <h3>🔍 Dossier Giocatore</h3>
                            <button class="modal-close" onclick="closeModal('playerStatsModal')">✕</button>
                        </div>
                        <div id="dossierAvatar" style="font-size: 3rem; margin: 0.5rem 0;"></div>
                        <h2 id="dossierUsername" style="font-family: var(--font-heading); color: var(--neon-cyan); margin-bottom: 1rem;"></h2>
                        <div class="stats-grid" style="grid-template-columns: repeat(2, 1fr); gap: 0.8rem; margin-bottom: 1.2rem;">
                            <div class="stat-card"><div class="val" id="dossierXp">0</div><div class="lbl">XP Totali</div></div>
                            <div class="stat-card"><div class="val" id="dossierGames">0</div><div class="lbl">Partite</div></div>
                            <div class="stat-card"><div class="val" id="dossierWins">0</div><div class="lbl">Vittorie</div></div>
                            <div class="stat-card"><div class="val" id="dossierLevel">1</div><div class="lbl">Livello</div></div>
                        </div>
                        <button class="hub-btn" style="width: 100%; color: var(--neon-cyan); border-color: var(--neon-cyan);" onclick="closeModal('playerStatsModal')">CHIUDI</button>
                    </div>
                `;
                document.body.appendChild(modal);
            }

            const safeXp = Number(xp) || 0;
            document.getElementById('dossierAvatar').textContent = userData.avatar || '⚡';
            document.getElementById('dossierUsername').textContent = username;
            document.getElementById('dossierXp').textContent = safeXp.toLocaleString('it-IT');
            document.getElementById('dossierGames').textContent = userData.gamesPlayed || 0;
            document.getElementById('dossierWins').textContent = totalWins;
            document.getElementById('dossierLevel').textContent = Math.floor(safeXp / 300) + 1;
            modal.style.display = 'flex';
        }

        window.openLeaderboard = () => {
            const todayKey = new Date().toDateString();
            const dailyKey = getScopedKey('arcade_daily_activity');
            let dailyActivity = JSON.parse(localStorage.getItem(dailyKey)) || { date: todayKey, playedGames: [], wins: 0, checkedLb: false, testedLab: false };
            dailyActivity.checkedLb = true;
            localStorage.setItem(dailyKey, JSON.stringify(dailyActivity));

            buildLeaderboards();
            openModal('leaderboardModal');
        };

        function setAvatar(emoji) {
            userState.avatar = emoji;
            userState.achievements.customProfile = true;
            saveState();
        }

        function updateUsername() {
            const inputVal = document.getElementById('usernameInput').value.trim();
            if (inputVal) {
                userState.username = inputVal;
                window.hubCurrentUser = inputVal;
                userState.achievements.customProfile = true;
                saveState();
            }
        }

        function buildLaunchUrl(baseUrl) {
            if (!baseUrl || baseUrl === '#') return '#';
            const currentUid = (currentUser && currentUser.uid) ? currentUser.uid : localStorage.getItem('masterhub_logged_user') || 'guest';
            let finalUrl = baseUrl;
            const separator = finalUrl.includes('?') ? '&' : '?';
            finalUrl += `${separator}player=${encodeURIComponent(userState.username || 'Ospite')}&userId=${encodeURIComponent(currentUid)}`;
            return finalUrl;
        }

        function openGamePreview(gameId) {
            const data = gameDataMap[gameId];
            if (!data) return;
            document.getElementById('prevTitle').textContent = data.title;
            document.getElementById('prevDesc').textContent = data.desc;
            document.getElementById('prevControls').textContent = data.controls;

            const playBtn = document.getElementById('prevPlayBtn');
            const isExperimental = !data.url || data.url === '#';
            playBtn.href = buildLaunchUrl(data.url);
            playBtn.textContent = isExperimental ? 'AVVIA TEST' : 'AVVIA ORA';
            playBtn.onclick = (e) => registerPlay(e, gameId);
            openModal('previewModal');
        }

        function showGameLaunchScreen(gameId, onComplete) {
            const overlay = document.getElementById('gameLaunchOverlay');
            const titleEl = document.getElementById('gameLaunchTitle');
            const fillEl = document.getElementById('gameLaunchFill');
            const gameTitle = gameDataMap[gameId]?.title || gameId;

            if (!overlay || !titleEl || !fillEl) {
                if (typeof onComplete === 'function') onComplete();
                return;
            }

            titleEl.textContent = gameTitle;
            fillEl.style.width = '0%';
            overlay.style.display = 'flex';

            requestAnimationFrame(() => {
                fillEl.style.width = '100%';
            });

            setTimeout(() => {
                overlay.style.display = 'none';
                fillEl.style.width = '0%';
                if (typeof onComplete === 'function') onComplete();
            }, 700);
        }

        function registerPlay(event, gameId) {
            if (event) {
                event.preventDefault();
                event.stopPropagation();
            }
            userState.gamesPlayed = (userState.gamesPlayed || 0) + 1;
            userState.achievements.firstPlay = true;
            if (gameId === 'neural-glitch') userState.achievements.labTester = true;

            const titleName = gameDataMap[gameId]?.title || gameId;
            userState.playsPerGame[titleName] = (userState.playsPerGame[titleName] || 0) + 1;

            const todayKey = new Date().toDateString();
            const dailyKey = getScopedKey('arcade_daily_activity');
            let dailyActivity = JSON.parse(localStorage.getItem(dailyKey)) || { date: todayKey, playedGames: [], wins: 0, checkedLb: false, testedLab: false };
            if (!dailyActivity.playedGames.includes(gameId)) dailyActivity.playedGames.push(gameId);
            if (gameId === 'neural-glitch') dailyActivity.testedLab = true;
            localStorage.setItem(dailyKey, JSON.stringify(dailyActivity));

            saveState();

            const cardData = gameDataMap[gameId];
            showGameLaunchScreen(gameId, () => {
                if (cardData && cardData.url && cardData.url !== '#') {
                    window.open(buildLaunchUrl(cardData.url), '_blank');
                } else {
                    showToast("🧪 Test MasterLab completato! +XP Tester registrato.");
                }
            });
        }

        window.addEventListener('message', (event) => {
            const isLocalhost = event.origin.startsWith('http://localhost') || event.origin.startsWith('http://127.0.0.1');
            if (!ALLOWED_ORIGINS.has(event.origin) && !isLocalhost) return;
            if (!event.data || typeof event.data !== 'object') return;

            const payload = event.data.payload && typeof event.data.payload === 'object' ? event.data.payload : event.data;
            const targetKey = payload.gameKey || payload.gameId || payload.game;
            const rawGameScore = payload.score !== undefined
                ? Number(payload.score)
                : (payload.points !== undefined ? Number(payload.points) : null);
            const rawXp = payload.xp !== undefined ? Number(payload.xp) : (payload.points !== undefined ? Number(payload.points) : 50);
            const finalXp = Number.isFinite(rawXp) && rawXp > 0 ? rawXp : 50;

            if (!targetKey) return;

            const gameNameMap = {
                'non-fidarti': 'Non Fidarti', 'color-clash': 'Unos', 'master-uno': 'Unos', 'unos': 'Unos',
                'last-spark': 'Exploding Bomb', 'master-kittens': 'Exploding Bomb',
                'WORD-RUSH': 'Word Rush', 'word-rush': 'Word Rush', 'master-wordle': 'Word Rush',
                'master-murder': 'Impostore', 'impostore': 'Impostore',
                'master-verbum': 'Word Duel', 'word-duel': 'Word Duel',
                'master-sudoku': 'Sudoku', 'sudoku': 'Sudoku',
                'master-key': 'Free the Key', 'free-the-key': 'Free the Key',
                'master-block': 'Tetra Block', 'tetra-block': 'Tetra Block',
                'master-tris': 'Tris Battle', 'tris-battle': 'Tris Battle',
                'master-password': 'Code Breaker', 'code-breaker': 'Code Breaker',
                'master-chess': 'Royal Chess', 'royal-chess': 'Royal Chess',
                'master-blackjack': 'BlackJack', 'blackjack': 'BlackJack',
                'snake': 'Snake', 'fanta-classe': 'FantaClasse'
            };
            const mappedName = gameNameMap[targetKey] || gameNameMap[String(targetKey).toLowerCase()] || String(targetKey);
            registerWin(mappedName, finalXp, rawGameScore);
        });

        const GAME_STORAGE_KEYS_MAP = [
            { gameName: 'Unos', winKeys: ['wins_MasterUno', 'wins_Unos'], pointKeys: ['points_MasterUno', 'points_Unos'], statsKeys: ['MasterUnoStats'] },
            { gameName: 'Word Rush', winKeys: ['wins_Word Rush', 'wins_WORD-RUSH'], pointKeys: ['points_Word Rush', 'points_WORD-RUSH'], statsKeys: ['Word RushStats'] },
            { gameName: 'Non Fidarti', winKeys: ['wins_Non Fidarti', 'wins_non-fidarti'], pointKeys: ['points_Non Fidarti', 'points_non-fidarti'], statsKeys: ['NonFidartiStats'] },
            { gameName: 'Exploding Bomb', winKeys: ['wins_Exploding Bomb', 'wins_MasterKittens'], pointKeys: ['points_Exploding Bomb', 'points_MasterKittens'], statsKeys: ['MasterKittensStats'] },
            { gameName: 'Impostore', winKeys: ['wins_Impostore', 'wins_MasterMurder'], pointKeys: ['points_Impostore', 'points_MasterMurder'], statsKeys: ['MasterMurderStats'] },
            { gameName: 'Word Duel', winKeys: ['wins_Word Duel', 'wins_MasterVerbum'], pointKeys: ['points_Word Duel', 'points_MasterVerbum'], statsKeys: ['MasterVerbumStats'] },
            { gameName: 'Sudoku', winKeys: ['wins_Sudoku', 'wins_MasterSudoku'], pointKeys: ['points_Sudoku', 'points_MasterSudoku'], statsKeys: ['MasterSudokuStats'] },
            { gameName: 'Free the Key', winKeys: ['wins_Free the Key', 'wins_MasterKey'], pointKeys: ['points_Free the Key', 'points_MasterKey'], statsKeys: ['MasterKeyStats'] },
            { gameName: 'Tetra Block', winKeys: ['wins_Tetra Block', 'wins_MasterBlock'], pointKeys: ['points_Tetra Block', 'points_MasterBlock'], statsKeys: ['MasterBlockStats'] },
            { gameName: 'Tris Battle', winKeys: ['wins_Tris Battle', 'wins_MasterTris'], pointKeys: ['points_Tris Battle', 'points_MasterTris'], statsKeys: ['MasterTrisStats'] },
            { gameName: 'Code Breaker', winKeys: ['wins_Code Breaker', 'wins_MasterPassword'], pointKeys: ['points_Code Breaker', 'points_MasterPassword'], statsKeys: ['MasterPasswordStats'] },
            { gameName: 'Royal Chess', winKeys: ['wins_Royal Chess', 'wins_MasterChess'], pointKeys: ['points_Royal Chess', 'points_MasterChess'], statsKeys: ['MasterChessStats'] },
            { gameName: 'BlackJack', winKeys: ['wins_BlackJack', 'wins_MasterBlackJack'], pointKeys: ['points_BlackJack', 'points_MasterBlackJack'], statsKeys: ['MasterBlackJackStats'] },
            { gameName: 'Snake', winKeys: ['wins_Snake', 'wins_MasterSnake'], pointKeys: ['points_Snake', 'points_MasterSnake', 'snake_best_score'], statsKeys: ['MasterSnakeStats'] }
        ];

        function syncFromGamesLocalStorage() {
            const snapshotKey = getScopedKey('arcade_synced_game_totals');
            let synced = {};
            try { synced = JSON.parse(localStorage.getItem(snapshotKey) || '{}'); } catch (e) { synced = {}; }

            let changed = false;
            let totalXpGained = 0;

            GAME_STORAGE_KEYS_MAP.forEach(cfg => {
                let detectedWins = 0;
                let detectedPoints = 0;

                cfg.winKeys.forEach(k => {
                    const v = Number(localStorage.getItem(k)) || 0;
                    if (v > detectedWins) detectedWins = v;
                });
                cfg.pointKeys.forEach(k => {
                    const v = Number(localStorage.getItem(k)) || 0;
                    if (v > detectedPoints) detectedPoints = v;
                });
                cfg.statsKeys.forEach(k => {
                    try {
                        const obj = JSON.parse(localStorage.getItem(k) || 'null');
                        if (obj && typeof obj === 'object') {
                            if (Number(obj.wins) > detectedWins) detectedWins = Number(obj.wins);
                            if (Number(obj.points) > detectedPoints) detectedPoints = Number(obj.points);
                            if (Number(obj.score) > detectedPoints) detectedPoints = Number(obj.score);
                            if (Number(obj.bestScore) > detectedPoints) detectedPoints = Number(obj.bestScore);
                        }
                    } catch (e) {}
                });

                const prev = synced[cfg.gameName] || { wins: 0, points: 0 };
                const currentStateWins = Number(userState.winsPerGame?.[cfg.gameName]) || 0;
                const currentStatePoints = Number(userState.bestScoresPerGame?.[cfg.gameName]) || 0;

                if (!synced[cfg.gameName]) {
                    synced[cfg.gameName] = {
                        wins: Math.max(detectedWins, currentStateWins),
                        points: Math.max(detectedPoints, currentStatePoints)
                    };
                    if (detectedWins > currentStateWins) {
                        userState.winsPerGame[cfg.gameName] = detectedWins;
                        changed = true;
                    }
                    if (detectedPoints > currentStatePoints) {
                        userState.bestScoresPerGame[cfg.gameName] = detectedPoints;
                        changed = true;
                    }
                    return;
                }

                const prevWins = Math.max(Number(prev.wins) || 0, currentStateWins);
                const prevPoints = Math.max(Number(prev.points) || 0, currentStatePoints);
                const deltaWins = Math.max(0, detectedWins - prevWins);
                const deltaPoints = Math.max(0, detectedPoints - prevPoints);

                if (deltaWins > 0 || deltaPoints > 0) {
                    const baseReward = deltaPoints > 0 ? deltaPoints : (deltaWins * 50);
                    const earnedXp = applyLevelMultiplier(baseReward) * getActiveXpMultiplier();

                    userState.xp = (Number(userState.xp) || 0) + earnedXp;
                    if (deltaWins > 0) {
                        userState.winsPerGame[cfg.gameName] = (Number(userState.winsPerGame[cfg.gameName]) || 0) + deltaWins;
                    }
                    if (detectedPoints > 0) {
                        userState.bestScoresPerGame[cfg.gameName] = Math.max(Number(userState.bestScoresPerGame[cfg.gameName]) || 0, detectedPoints);
                    } else if (deltaWins > 0) {
                        const prevBest = Number(userState.bestScoresPerGame[cfg.gameName]) || 0;
                        userState.bestScoresPerGame[cfg.gameName] = Math.max(prevBest + baseReward, userState.winsPerGame[cfg.gameName] * 50);
                    }

                    addTournamentScore(cfg.gameName, baseReward);

                    const todayKey = new Date().toDateString();
                    const dailyKey = getScopedKey('arcade_daily_activity');
                    let dailyActivity = JSON.parse(localStorage.getItem(dailyKey)) || { date: todayKey, playedGames: [], wonGames: [], wins: 0, checkedLb: false, testedLab: false };
                    dailyActivity.wins = (dailyActivity.wins || 0) + Math.max(1, deltaWins);
                    if (!dailyActivity.wonGames) dailyActivity.wonGames = [];
                    if (!dailyActivity.wonGames.includes(cfg.gameName)) dailyActivity.wonGames.push(cfg.gameName);
                    localStorage.setItem(dailyKey, JSON.stringify(dailyActivity));

                    synced[cfg.gameName] = { wins: detectedWins, points: detectedPoints };
                    totalXpGained += earnedXp;
                    changed = true;
                }
            });

            localStorage.setItem(snapshotKey, JSON.stringify(synced));

            if (changed) {
                let totalWins = 0;
                Object.values(userState.winsPerGame || {}).forEach(w => totalWins += (Number(w) || 0));
                if (totalWins >= 5) userState.achievements.winStreak = true;
                saveState();
                buildLeaderboards();
                if (totalXpGained > 0) {
                    showToast(`🏆 Sincronizzati +${totalXpGained} XP dai giochi!`);
                }
            }
        }

        window.addEventListener('storage', () => syncFromGamesLocalStorage());
        window.addEventListener('focus', syncFromGamesLocalStorage);
        document.addEventListener('visibilitychange', () => {
            if (document.visibilityState === 'visible') syncFromGamesLocalStorage();
        });

        function rateGame(event, gameId) {
            event.stopPropagation();
            if (event.target.classList.contains('star')) {
                const val = parseInt(event.target.getAttribute('data-value'), 10);
                if (!userState.ratings) userState.ratings = {};
                if (!userState.ratings[gameId]) {
                    const voteBonus = applyLevelMultiplier(50);
                    userState.xp = (Number(userState.xp) || 0) + voteBonus;
                    showToast(`⭐ Voto registrato! +${voteBonus} XP bonus.`);
                } else {
                    showToast(`⭐ Valutazione aggiornata a ${val}/5!`);
                }
                userState.ratings[gameId] = val;
                if (!userState.achievements) userState.achievements = { ...defaultState.achievements };
                userState.achievements.firstVote = true;
                saveState();
            }
        }

        function openModal(id) { document.getElementById(id).style.display = 'flex'; }

        function closeModal(id) {
            const el = document.getElementById(id);
            if (el) el.style.display = 'none';
            if (id === 'cyberNoticeModal') {
                const activeTimestamp = sessionStorage.getItem('current_broadcast_timestamp');
                if (activeTimestamp) {
                    if (currentUser && isFirebaseActive && db) {
                        db.ref('users/' + currentUser.uid + '/readBroadcasts/' + activeTimestamp).set(true).catch(() => {});
                    } else {
                        localStorage.setItem('last_seen_broadcast', activeTimestamp);
                    }
                }
            }
        }

        function applyGameFilters() {
            const input = (document.getElementById("gameSearch")?.value || '').toLowerCase().trim();
            const mainCards = document.querySelectorAll("#gameList .game-card");
            const labCards = document.querySelectorAll("#labGameList .game-card");
            let mainVisible = 0;
            let labVisible = 0;

            const matchesCard = (card) => {
                const text = (card.getAttribute("data-name") || card.textContent).toLowerCase();
                const matchesSearch = !input || text.includes(input);

                let matchesCategory = true;
                if (currentCategory === 'multiplayer') {
                    matchesCategory = card.getAttribute("data-multiplayer") === "true";
                } else if (currentCategory !== 'all') {
                    matchesCategory = card.getAttribute("data-category") === currentCategory;
                }

                return matchesSearch && matchesCategory;
            };

            mainCards.forEach(card => {
                const show = matchesCard(card);
                card.style.display = show ? "flex" : "none";
                if (show) mainVisible++;
            });

            labCards.forEach(card => {
                const show = matchesCard(card);
                card.style.display = show ? "flex" : "none";
                if (show) labVisible++;
            });

            const labTitle = document.getElementById("labSectionTitle");
            if (labTitle) {
                labTitle.style.display = labVisible > 0 ? "flex" : "none";
            }

            const emptyMsg = document.getElementById("emptyFilterMsg");
            if (emptyMsg) {
                emptyMsg.style.display = (mainVisible + labVisible) === 0 ? "block" : "none";
            }
        }

        function filterGames() {
            applyGameFilters();
        }

        function filterCategory(cat, btn) {
            currentCategory = cat;
            document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
            if (btn) btn.classList.add('active');
            applyGameFilters();
        }

        function toggleChat() {
            const chat = document.getElementById('chatWindow');
            chat.style.display = chat.style.display === 'flex' ? 'none' : 'flex';
        }

        function toggleBugForm() {
            const form = document.getElementById('bugReportForm');
            const chatInputGroup = document.getElementById('chatInputGroup');
            if (form.style.display === 'flex') {
                form.style.display = 'none';
                chatInputGroup.style.display = 'flex';
            } else {
                form.style.display = 'flex';
                chatInputGroup.style.display = 'none';
            }
        }

        async function sendBugReport(e) {
            e.preventDefault();

            const form = document.getElementById('bugReportForm');
            const submitBtn = document.getElementById('bugSubmitBtn');
            const emailVal = (document.getElementById('bugEmail')?.value || '').trim();
            const msgVal = (document.getElementById('bugMessage')?.value || '').trim();
            const catVal = document.getElementById('bugCategory')?.value || 'Bug / Errore Gioco';

            const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
            if (!emailRegex.test(emailVal)) {
                showToast("⚠️ Inserisci un indirizzo email valido.");
                return;
            }
            if (msgVal.length < 5) {
                showToast("⚠️ Scrivi una descrizione di almeno 5 caratteri.");
                return;
            }

            const formData = new FormData(form);
            formData.set("email", emailVal);
            formData.set("message", msgVal);
            formData.append("access_key", "6e6208b4-87b9-4d2b-9786-686f4b0c32e7");
            formData.append("subject", `[MasterSabba Arcade] ${catVal}`);
            formData.append("player_username", userState.username || "Ospite");
            formData.append("player_xp", String(Number(userState.xp) || 0));
            formData.append("player_level", String(Math.floor((Number(userState.xp) || 0) / 300) + 1));
            formData.append("active_tournament", getActiveTournamentGame());
            formData.append("page_url", window.location.href);
            formData.append("timestamp_iso", new Date().toISOString());

            const originalText = submitBtn.textContent;
            submitBtn.textContent = "Invio in corso...";
            submitBtn.disabled = true;

            try {
                const response = await fetch("https://api.web3forms.com/submit", {
                    method: "POST",
                    body: formData
                });

                const data = await response.json();

                if (response.ok && data.success !== false) {
                    if (isFirebaseActive && db) {
                        db.ref('bugReports').push({
                            category: catVal,
                            email: emailVal,
                            message: msgVal,
                            username: userState.username || "Ospite",
                            xp: Number(userState.xp) || 0,
                            timestamp: Date.now()
                        }).catch(() => {});
                    }
                    appendChatMessage(`Segnalazione (${catVal}) inviata allo sviluppatore. Grazie per l'aiuto!`, "bot");
                    showToast("✉️ Segnalazione inviata con successo!");
                    form.reset();
                    toggleBugForm();
                } else {
                    showToast("❌ Errore: " + (data.message || "Invio fallito"));
                }
            } catch (error) {
                showToast("❌ Connessione assente o errore di rete. Riprova più tardi.");
            } finally {
                submitBtn.textContent = originalText;
                submitBtn.disabled = false;
            }
        }

        function sendQuickMsg(text) {
            document.getElementById('chatInput').value = text;
            sendChatMessage();
        }

        function showToast(message) {
            let toast = document.getElementById('toastNotification');
            if (!toast) {
                toast = document.createElement('div');
                toast.id = 'toastNotification';
                document.body.appendChild(toast);
            }
            toast.textContent = message;
            toast.classList.add('show');
            setTimeout(() => { toast.classList.remove('show'); }, 3000);
        }

        function appendChatMessage(text, sender = 'bot') {
            const messages = document.getElementById('chatMessages');
            if (!messages) return;
            const div = document.createElement('div');
            div.className = `msg ${sender}`;
            div.textContent = text;
            messages.appendChild(div);
            messages.scrollTop = messages.scrollHeight;
        }

        function handleChatKey(e) { if (e.key === 'Enter') sendChatMessage(); }

        function sendChatMessage() {
            const input = document.getElementById('chatInput');
            const text = input.value.trim();
            if (!text) return;

            appendChatMessage(text, 'user');
            input.value = '';

            setTimeout(() => {
                let reply = "Non ho capito la domanda. Chiedimi come guadagnare XP o seleziona l'opzione 'Segnala Bug' per contattare lo sviluppatore!";
                const lower = text.toLowerCase();

                if (lower.includes('progressi') || lower.includes('livello') || lower.includes('statistiche')) {
                    reply = `📊 Statistiche attuali: Livello ${Math.floor((userState.xp || 0) / 300) + 1} (${(userState.xp || 0).toLocaleString('it-IT')} XP totali) e ${userState.gamesPlayed || 0} partite giocate!`;
                } else if (lower.includes('xp') || lower.includes('accumulo') || lower.includes('punti')) {
                    reply = "⭐ Guadagni XP vincendo partite nei vari giochi, votando con le stelle ⭐, completando le sfide, partecipando al Torneo (+20k XP) e acquistando booster dallo Shop!";
                } else if (lower.includes('consiglio') || lower.includes('gioco')) {
                    const games = ['Non Fidarti', 'Unos', 'Exploding Bomb', 'Word Rush', 'Impostore', 'Royal Chess', 'Sudoku', 'BlackJack', 'Free the Key'];
                    const picked = games[Math.floor(Math.random() * games.length)];
                    reply = `🎲 Ti consiglio di provare subito ${picked} e scalare la classifica!`;
                } else if (lower.includes('ciao') || lower.includes('salve')) {
                    reply = `Ciao ${userState.username}! Sono il MasterBot Cyber AI. Come posso aiutarti oggi?`;
                }

                appendChatMessage(reply, 'bot');
            }, 350);
        }

        async function forzaRichiestaNotifiche() {
            if (!('Notification' in window)) {
                showCyberPopup("Non Supportato", "Il tuo browser non supporta le notifiche push.", "❌");
                return;
            }
            try {
                const permission = await Notification.requestPermission();
                if (permission === 'granted') {
                    showCyberPopup("Notifiche Attive", "Permesso accordato con successo!", "🔔");
                    if (isFirebaseActive && currentUser && db && firebase.messaging && firebase.messaging.isSupported()) {
                        const messaging = firebase.messaging();
                        const token = await messaging.getToken({ vapidKey: 'BGMHpglDpMEF04QohnSyhLHXiDRGlyXcvafOjL2UePvQFfrCTELw4wGszUykipzMPFRKZEoZeMrYPRANKx2BF2k' }).catch(() => null);
                        if (token) {
                            db.ref('users/' + currentUser.uid).update({ fcmToken: token }).catch(() => {});
                        }
                    }
                } else {
                    showCyberPopup("Permesso Negato", "Hai rifiutato il permesso per le notifiche.", "⚠️");
                }
            } catch (e) {
                showCyberPopup("Info Notifiche", "Le notifiche in-app sono attive e funzionanti nel portale.", "ℹ️");
            }
        }


/* MasterSabba Arcade UI: sidebar Dashboard dropdown */
function toggleArcadeDashboardMenu(button) {
    const menu = document.getElementById('msDashboardMenu');
    if (!menu || !button) return;
    const isOpen = button.getAttribute('aria-expanded') === 'true';
    button.setAttribute('aria-expanded', String(!isOpen));
    menu.classList.toggle('is-open', !isOpen);
}
