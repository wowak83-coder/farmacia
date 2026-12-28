package com.wowak83.farmaciadicasa;

import android.app.AlarmManager;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.ActivityNotFoundException;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import androidx.core.app.NotificationManagerCompat;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * Promemoria come sveglia su Android (F-13). Stessi metodi del plugin iOS (AlarmKit), così index.html
 * li usa allo stesso modo: programma, rimanda, annulla, svuota, tenute, stato, chiediPermesso.
 *
 * All'ora della dose AlarmManager.setAlarmClock sveglia SvegliaReceiver, che mostra una notifica sul canale
 * "Sveglia delle dosi": suono della sveglia (volume sveglia, suona anche in silenzioso), ripetuto finché non
 * si tocca un tasto. Testo sempre anonimo, compare a telefono bloccato.
 *   - "Presa": apre Cerottino, che segna la dose (azione in coda, letta con prendiAzioni).
 *   - "Rimanda": la sveglia risuona dopo minutiRimando minuti, senza aprire l'app.
 *   - tocco sulla notifica: apre Cerottino, che chiede se la dose è stata presa (come "Spegni" su iPhone).
 * Le sveglie si perdono se il telefono si riavvia: l'app le riprogramma alla prima apertura.
 */
@CapacitorPlugin(name = "Sveglia")
public class SvegliaPlugin extends Plugin {
    static final String PREF = "cerottino_sveglie";
    static final String CANALE = "sveglia_dosi";
    static final String EXTRA_AZIONE = "cerottino_sveglia_azione";
    static final String EXTRA_ID = "cerottino_sveglia_id";
    // Codici: 7000-7099 sveglie programmate (una per orario, max 48), 7100-7149 sveglie rimandate.
    static final int BASE_PROGRAMMATE = 7000, BASE_RIMANDATE = 7100, MAX_RIMANDATE = 50;

    private static SvegliaPlugin attivo;

    @Override
    public void load() { attivo = this; }

    static SharedPreferences pref(Context c) { return c.getSharedPreferences(PREF, Context.MODE_PRIVATE); }

    static boolean puoSuonare(Context c) {
        if (!NotificationManagerCompat.from(c).areNotificationsEnabled()) return false;
        if (Build.VERSION.SDK_INT >= 31) {
            AlarmManager am = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
            return am != null && am.canScheduleExactAlarms();
        }
        return true;
    }

    // Intent per SvegliaReceiver: suona la sveglia con quel codice.
    static PendingIntent intentSuona(Context c, int id) {
        Intent i = new Intent(c, SvegliaReceiver.class).setAction(SvegliaReceiver.SUONA).putExtra(EXTRA_ID, id);
        return PendingIntent.getBroadcast(c, id, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    static PendingIntent apriApp(Context c, int id, String azione) {
        Intent i = new Intent(c, MainActivity.class)
            .setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP)
            .putExtra(EXTRA_AZIONE, azione).putExtra(EXTRA_ID, id);
        // Codice diverso per azione, altrimenti Android riusa lo stesso PendingIntent con gli extra vecchi.
        int codice = id * 4 + ("presa".equals(azione) ? 1 : 2);
        return PendingIntent.getActivity(c, codice, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    static boolean programmaUna(Context c, int id, long quando, String dati) {
        AlarmManager am = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
        if (am == null) return false;
        pref(c).edit().putString("dati_" + id, dati).apply();
        try {
            // L'icona della sveglia nella barra apre solo l'app (senza azioni sulla dose).
            PendingIntent mostra = PendingIntent.getActivity(c, 0, new Intent(c, MainActivity.class).setFlags(Intent.FLAG_ACTIVITY_NEW_TASK),
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
            am.setAlarmClock(new AlarmManager.AlarmClockInfo(quando, mostra), intentSuona(c, id));
            return true;
        } catch (SecurityException e) {   // "Sveglie e promemoria" non consentito
            return false;
        }
    }

    static void annullaUna(Context c, int id) {
        AlarmManager am = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
        if (am != null) am.cancel(intentSuona(c, id));
        NotificationManager nm = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm != null) nm.cancel(id);
        SharedPreferences p = pref(c);
        JSONArray r = leggiArray(p, "rimandate"), resto = new JSONArray();
        for (int k = 0; k < r.length(); k++) if (r.optInt(k) != id) resto.put(r.optInt(k));
        p.edit().remove("dati_" + id).putString("rimandate", resto.toString()).apply();
    }

    static JSONArray leggiArray(SharedPreferences p, String chiave) {
        try { return new JSONArray(p.getString(chiave, "[]")); } catch (JSONException e) { return new JSONArray(); }
    }

    // Rimanda: la stessa dose risuona dopo `minuti`. Restituisce il codice usato.
    static int rimandaDose(Context c, String dati, int minuti) {
        SharedPreferences p = pref(c);
        int prossimo = p.getInt("prossimaRimandata", 0);
        int id = BASE_RIMANDATE + (prossimo % MAX_RIMANDATE);
        annullaUna(c, id);
        if (!programmaUna(c, id, System.currentTimeMillis() + minuti * 60000L, dati)) return -1;
        JSONArray r = leggiArray(p, "rimandate");
        r.put(id);
        p.edit().putInt("prossimaRimandata", prossimo + 1).putString("rimandate", r.toString()).apply();
        return id;
    }

    // Azione toccata nella notifica (Presa o tocco): in coda finché l'app la legge.
    static void gestisciIntent(Context c, Intent i) {
        if (i == null || !i.hasExtra(EXTRA_AZIONE)) return;
        String azione = i.getStringExtra(EXTRA_AZIONE);
        int id = i.getIntExtra(EXTRA_ID, -1);
        i.removeExtra(EXTRA_AZIONE);
        SharedPreferences p = pref(c);
        String dati = p.getString("dati_" + id, null);
        annullaUna(c, id);
        if (dati == null) return;
        try {
            JSONObject x = new JSONObject(dati);
            if (!"presa".equals(azione)) x.put("chiedi", true);
            JSONArray coda = leggiArray(p, "azioni");
            coda.put(x.toString());
            p.edit().putString("azioni", coda.toString()).apply();
        } catch (JSONException ignored) { return; }
        if (attivo != null) attivo.notifyListeners("azioneSveglia", new JSObject());
    }

    @PluginMethod
    public void stato(PluginCall call) {
        JSObject r = new JSObject();
        r.put("disponibile", true);
        r.put("permesso", puoSuonare(getContext()) ? "concesso" : "negato");
        call.resolve(r);
    }

    @PluginMethod
    public void chiediPermesso(PluginCall call) {
        Context c = getContext();
        if (Build.VERSION.SDK_INT >= 31 && NotificationManagerCompat.from(c).areNotificationsEnabled()) {
            AlarmManager am = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
            if (am != null && !am.canScheduleExactAlarms()) {
                try {
                    getActivity().startActivity(new Intent(Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM, Uri.parse("package:" + c.getPackageName())));
                } catch (ActivityNotFoundException ignored) {}
            }
        }
        JSObject r = new JSObject();
        r.put("permesso", puoSuonare(c) ? "concesso" : "negato");
        call.resolve(r);
    }

    @PluginMethod
    public void programma(PluginCall call) {
        Context c = getContext();
        SharedPreferences p = pref(c);
        p.edit().putInt("minutiRimando", call.getInt("minutiRimando", 10)).apply();
        for (int id = BASE_PROGRAMMATE; id < BASE_RIMANDATE; id++) {
            AlarmManager am = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
            if (am != null) am.cancel(intentSuona(c, id));
            p.edit().remove("dati_" + id).apply();
        }
        JSArray fatte = new JSArray();
        int n = 0;
        if (puoSuonare(c)) {
            try {
                JSONArray sveglie = call.getArray("sveglie", new JSArray());
                long adesso = System.currentTimeMillis();
                for (int k = 0; k < sveglie.length() && n < BASE_RIMANDATE - BASE_PROGRAMMATE; k++) {
                    JSONObject s = sveglie.getJSONObject(k);
                    long quando = s.getLong("quando");
                    if (quando <= adesso) continue;
                    if (programmaUna(c, BASE_PROGRAMMATE + n, quando, s.optString("dati", "{}"))) { fatte.put(quando); n++; }
                }
            } catch (JSONException e) { /* sveglie non valide: restano le notifiche */ }
        }
        JSObject r = new JSObject();
        r.put("programmate", n);
        r.put("fatte", fatte);
        call.resolve(r);
    }

    @PluginMethod
    public void rimanda(PluginCall call) {
        int id = rimandaDose(getContext(), call.getString("dati", "{}"), call.getInt("minuti", 10));
        JSObject r = new JSObject();
        r.put("ok", id >= 0);
        if (id >= 0) r.put("id", String.valueOf(id));
        call.resolve(r);
    }

    @PluginMethod
    public void annulla(PluginCall call) {
        try { annullaUna(getContext(), Integer.parseInt(call.getString("id", ""))); } catch (NumberFormatException ignored) {}
        call.resolve();
    }

    @PluginMethod
    public void svuota(PluginCall call) {
        Context c = getContext();
        for (int id = BASE_PROGRAMMATE; id < BASE_RIMANDATE + MAX_RIMANDATE; id++) annullaUna(c, id);
        pref(c).edit().clear().apply();
        call.resolve();
    }

    // Sveglie rimandate ancora da suonare: l'app toglie quelle delle dosi già segnate.
    @PluginMethod
    public void tenute(PluginCall call) {
        SharedPreferences p = pref(getContext());
        JSONArray r = leggiArray(p, "rimandate");
        JSArray out = new JSArray();
        for (int k = 0; k < r.length(); k++) {
            int id = r.optInt(k);
            JSObject s = new JSObject();
            s.put("id", String.valueOf(id));
            s.put("dati", p.getString("dati_" + id, "{}"));
            out.put(s);
        }
        JSObject res = new JSObject();
        res.put("sveglie", out);
        call.resolve(res);
    }

    // Azioni toccate nelle notifiche (stesso formato di Widget.prendiPreseOrologio su iPhone).
    @PluginMethod
    public void prendiAzioni(PluginCall call) {
        SharedPreferences p = pref(getContext());
        JSONArray coda = leggiArray(p, "azioni");
        p.edit().remove("azioni").apply();
        JSArray prese = new JSArray();
        for (int k = 0; k < coda.length(); k++) prese.put(coda.optString(k));
        JSObject r = new JSObject();
        r.put("prese", prese);
        call.resolve(r);
    }
}
