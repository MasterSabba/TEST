# ScegliBene — confronto tramite link

## File inclusi
- `index.html`: sito pronto per GitHub Pages, con la nuova sezione per confrontare due link.
- `worker.js`: backend per Cloudflare Workers.
- `README.txt`: queste istruzioni.

## 1. Pubblica il backend gratuito
1. Crea un account su https://dash.cloudflare.com/ (il piano gratuito è sufficiente per iniziare).
2. Apri **Workers & Pages** → **Create** → **Create Worker**.
3. Dai un nome, ad esempio `sceglibene-api`, e crea il Worker.
4. Apri **Edit code**, sostituisci tutto il codice con quello contenuto in `worker.js` e fai **Deploy**.
5. Copia l'indirizzo assegnato, simile a `https://sceglibene-api.NOME-ACCOUNT.workers.dev`.

## 2. Collega il sito al backend
1. Apri `index.html` con un editor.
2. Cerca `INSERISCI_QUI_URL_DEL_TUO_CLOUDFLARE_WORKER`.
3. Sostituiscilo con l'indirizzo del Worker, senza aggiungere `/compare`.
4. Carica `index.html` nella repository GitHub Pages al posto del vecchio file e assicurati che si chiami proprio `index.html`.

## 3. Cosa fa e cosa non può garantire
- Prova a leggere titolo, descrizione e prezzo da dati strutturati (JSON-LD) o metadati della pagina.
- Se il prezzo non viene trovato, puoi inserirlo manualmente nel risultato.
- Il confronto indica il prezzo minore quando entrambi i prezzi sono disponibili.
- Amazon e alcuni negozi possono bloccare le richieste automatiche o mostrare pagine anti-bot: in quei casi il prezzo potrebbe non essere recuperabile.
- Non vengono inventati prezzi, valutazioni o recensioni. Il prezzo va sempre verificato sul negozio, incluse spedizione e condizioni.
- Per ora il backend analizza due link per volta e non usa API a pagamento.

## Nota
Il backend usa un endpoint pubblico. Per un progetto pubblico che cresce, aggiungi limiti di richieste (rate limiting) e una lista di origini consentite per CORS. Non inserire chiavi segrete nel file HTML.
