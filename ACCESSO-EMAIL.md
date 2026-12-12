# Accesso con email e password: cosa fare nella console Firebase

Progetto: **farmacia-di-casa-eu** → https://console.firebase.google.com/project/farmacia-di-casa-eu/authentication

## 1. Attivare l'accesso con email (obbligatorio)

Authentication → **Metodo di accesso** (Sign-in method) → **Aggiungi nuovo provider** → **Email/password**
→ attiva il **primo** interruttore "Email/password" → lascia spento "Link via email (accesso senza password)" → **Salva**.

Finché non lo fai, chi prova a registrarsi vede "L'accesso con email non è ancora attivo. Usa Google per ora."

## 2. Pubblicare le regole nuove (obbligatorio)

Le regole ora chiedono che chi entra con email e password abbia **confermato l'indirizzo**
(per Google e Apple non cambia nulla). Pubblica entrambe, come le altre volte:

- Firestore Database → Regole → incolla `firestore.rules` → Pubblica
- Storage → Regole → incolla `storage.rules` → Pubblica

## 3. Email in italiano e col nome Cerottino (consigliato)

Authentication → **Modelli** (Templates):

1. In alto, icona del mondo / **Lingua del modello** → **Italiano**.
2. Apri un modello con la matita (es. "Verifica indirizzo email") e imposta:
   - **Nome del mittente**: `Cerottino`
   - **Rispondi a**: `info@cerottino.it`
   - in basso **Personalizza URL azione** → `https://www.cerottino.it/azione.html` → Salva.
     Vale per tutti i modelli: i link delle email aprono la pagina di Cerottino (conferma email,
     nuova password, cambio email) invece di quella grigia di Firebase.
3. Ripeti nome mittente e "Rispondi a" su "Reimpostazione password" e "Modifica indirizzo email".
   Dove la console lo permette puoi anche cambiare oggetto e testo.

## 4. Mittente @cerottino.it (facoltativo)

Di base le email partono da `noreply@farmacia-di-casa-eu.firebaseapp.com`. Per farle partire da
`noreply@cerottino.it`:

Authentication → Modelli → matita su un modello → **Personalizza dominio** → `cerottino.it`.
La console mostra alcuni record DNS (di solito TXT e CNAME): aggiungili su Aruba
(Gestione DNS di cerottino.it) **senza toccare MX e i record della posta**. Poi torna e premi
**Verifica**: può volerci fino a 48 ore.

## 5. Facoltativo

- Authentication → Impostazioni → **Criteri per le password**: puoi chiedere almeno 8 caratteri anche
  lato server (l'app lo controlla già). Se lo attivi, lascia "Notifica" e non "Applica" finché non hai provato.
- Lascia attiva la **Protezione dall'enumerazione delle email** (Impostazioni → Azioni utente):
  così nessuno può scoprire quali email sono registrate.

## Cosa provare

1. Su https://www.cerottino.it/login.html → "Continua con email" → "Crea account" con un'email tua.
2. Apri il link nell'email (anche nello spam), torna e tocca "Ho confermato, continua".
3. Account (icona in alto a destra): email, "Cambia password", "Cambia email", spazio usato e limite.
4. Esci → "Password dimenticata?" → apri il link → scegli una nuova password → accedi.
5. Elimina account: ti chiede la password e cancella tutto.
6. Nell'app iPhone (`npm run ios`) lo stesso: email e password funzionano anche lì.

## Note

- L'accesso con link via email (senza password) non è attivo: nell'app iPhone il link si aprirebbe in
  Safari e non nell'app, servirebbero gli "Universal Links" (account sviluppatore Apple). Si può
  aggiungere dopo.
- Per l'App Store resta obbligatorio "Accedi con Apple", perché c'è anche Google (linea guida 4.8).
