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

## 3. Mappe

Non serve nessuna chiave. Le mappe sono di OpenStreetMap (Leaflet 1.9.4, in `leaflet.js`) e i percorsi a piedi arrivano da routing.openstreetmap.de, al massimo una richiesta al secondo. La scritta "© OpenStreetMap" sulla mappa è obbligatoria.

## 4. Pubblicazione

Repository `bordostrada`, poi **Settings > Pages > Deploy from a branch > main / root**.
Indirizzo: https://bussolasuperiori.github.io/bordostrada/

## File

- `app.js` interfaccia e piano di allenamento
- `coach.js` giudizi sulle corse, settimana e riepilogo (regole fisse, nessun servizio esterno)
- `servizi.js` accesso, archivio, Google Health, mappe
- `config.js` valori del progetto
- `firestore.rules` regole di accesso ai dati
