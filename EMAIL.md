# Email dell'account con i link di Cerottino (F-07)

Le email di conferma, di nuova password e di cambio indirizzo partono dalla funzione `emailAccount`
(functions/index.js). Il link porta a **www.cerottino.it/azione.html** e non più a farmacia-di-casa-eu.firebaseapp.com.
Finché la funzione non è pubblicata o l'SMTP non è configurato, l'app usa da sola le email standard di Firebase:
nessuno resta senza email.

## Da fare una volta (sul Mac, nella cartella del progetto)

0. **Prima di tutto, privacy:** controlla di aver accettato con Aruba l'accordo sul trattamento dei dati
   (art. 28 GDPR, di solito nelle condizioni del servizio di posta o nell'area clienti). Poi avvisa il thread della
   privacy: aggiorna il registro dei trattamenti e la DPIA nel momento in cui attivi l'invio.

1. **Casella da cui spedire.** Su Aruba usa una casella del dominio, per esempio `info@cerottino.it`
   (o `noreply@cerottino.it`, se la crei). Ti servono indirizzo e password della casella.
2. **Password nei segreti di Firebase** (non finisce mai nel repository):
   ```
   firebase functions:secrets:set SMTP_PASSWORD --project farmacia-di-casa-eu
   ```
   Incolla la password quando la chiede.
3. **Gli altri dati** in `functions/.env` (non sono segreti: il file si può anche committare):
   ```
   SMTP_USER=info@cerottino.it
   SMTP_FROM=Cerottino <info@cerottino.it>
   SMTP_HOST=smtps.aruba.it
   SMTP_PORT=465
   ```
4. **Pubblica:** `cd functions && npm ci && cd .. && firebase deploy --only functions --project farmacia-di-casa-eu`
5. **Prova:** dal sito, "Password dimenticata?" con la tua email. Il pulsante dell'email deve aprire
   www.cerottino.it/azione.html.
6. **Consegna (consigliato):** nel pannello DNS di Aruba controlla che `cerottino.it` abbia il record SPF di Aruba
   (`v=spf1 include:_spf.aruba.it ~all`) e attiva DKIM per la casella, così le email non finiscono nello spam.

## Come funziona
- Verifica e cambio email: solo per chi ha fatto l'accesso, sul proprio indirizzo (token Firebase).
- Nuova password: chiunque, ma al massimo 1 email al minuto e 5 all'ora per indirizzo (`limitiEmail/{hash}`,
  leggibile solo dal server). Se l'indirizzo non ha un account la risposta è la stessa: non si scopre chi è iscritto.
- Il testo dell'email non contiene dati sanitari.
- Facoltativo: in Firestore › TTL imposta una regola sul campo `scade` della raccolta `limitiEmail` per cancellare
  i contatori vecchi.
