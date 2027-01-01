# Bordostrada

App personale per corsa, piano di allenamento, pasti e peso. Nessun server: pagine statiche su GitHub Pages, dati su Firestore, corse lette da Google Health dal browser.

**Non caricare mai qui `bordostrada-dati.json`**: contiene dieta, peso e tracciati, e questo repository è pubblico. Si importa dentro l'app.

## 1. Firebase (obbligatorio)

1. Su console.firebase.google.com crea il progetto `bordostrada`.
2. **Authentication > Metodo di accesso**: attiva Google.
3. **Authentication > Impostazioni > Domini autorizzati**: aggiungi `bussolasuperiori.github.io`.
4. **Firestore Database > Crea database**: modalità produzione, area `europe-west8` (Milano).
5. **Firestore > Regole**: incolla il contenuto di `firestore.rules` e pubblica.
6. **Impostazioni progetto > Le tue app > Web**: registra l'app e copia `apiKey`, `authDomain`, `projectId`, `appId` in `config.js`.

## 2. Google Health (per la sincronizzazione)

Su console.cloud.google.com, con lo stesso progetto selezionato:

1. Libreria API: attiva **Google Health API**.
2. Google Auth Platform > **Accesso ai dati**: aggiungi i permessi
   `googlehealth.activity_and_fitness.readonly`, `googlehealth.location.readonly`, `googlehealth.health_metrics_and_measurements.readonly`.
3. Google Auth Platform > **Pubblico**: se lo stato è "Test", aggiungi il tuo indirizzo Gmail tra gli utenti di test.

Alla prima sincronizzazione Google avvisa che l'app non è verificata: è normale per un'app personale. Spunta tutti i permessi richiesti.

## 3. Google Maps (facoltativo, richiede la fatturazione attiva)

1. Attiva **Maps JavaScript API**, **Routes API** ed **Elevation API**.
2. Crea una chiave API e limitala: siti web `https://bussolasuperiori.github.io/bordostrada/*` e solo le tre API sopra.
3. Imposta quote giornaliere basse (per esempio 100 richieste) e un avviso di budget.
4. Incolla la chiave in `config.js`.

## 4. Pubblicazione

Repository `bordostrada`, poi **Settings > Pages > Deploy from a branch > main / root**.
Indirizzo: https://bussolasuperiori.github.io/bordostrada/

## File

- `app.js` interfaccia e piano di allenamento
- `servizi.js` accesso, archivio, Google Health, Google Maps
- `config.js` valori del progetto
- `firestore.rules` regole di accesso ai dati
