package com.wowak83.farmaciadicasa;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.view.View;
import android.widget.RemoteViews;
import java.util.Calendar;
import java.util.Locale;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * Widget "Prossima dose" (F-05): orario della prossima dose e quante dosi di oggi sono segnate.
 * Legge solo i dati salvati da WidgetPlugin (stessa logica di vistaWidget in widget.js).
 * Si ridisegna quando l'app salva dati nuovi, subito dopo ogni dose e a mezzanotte.
 */
public class WidgetCerottino extends AppWidgetProvider {

    static void aggiornaTutti(Context c) {
        AppWidgetManager m = AppWidgetManager.getInstance(c);
        int[] ids = m.getAppWidgetIds(new ComponentName(c, WidgetCerottino.class));
        if (ids.length > 0) new WidgetCerottino().onUpdate(c, m, ids);
    }

    @Override
    public void onUpdate(Context c, AppWidgetManager m, int[] ids) {
        long adesso = System.currentTimeMillis();
        String oggi = giorno(adesso);
        String testoProssima = null, etichetta = "Prossima dose", testoDosi = "", testoConto = "Apri Cerottino per vedere le dosi";
        int prese = 0, previste = 0;
        long prossimoAggiornamento = mezzanotte(adesso);
        try {
            String s = c.getSharedPreferences(WidgetPlugin.PREFERENZE, Context.MODE_PRIVATE).getString(WidgetPlugin.CHIAVE, null);
            if (s != null) {
                JSONObject dati = new JSONObject(s);
                if (dati.optInt("v") == 1) {
                    JSONObject conto = dati.optJSONObject("giorni") != null ? dati.getJSONObject("giorni").optJSONObject(oggi) : null;
                    if (conto != null) { previste = conto.optInt("previste"); prese = conto.optInt("prese"); }
                    testoConto = previste > 0 ? "Oggi " + prese + " di " + previste : "Nessuna dose oggi";
                    JSONArray orari = dati.optJSONArray("orari");
                    for (int i = 0; orari != null && i < orari.length(); i++) {
                        JSONObject o = orari.getJSONObject(i);
                        long quando = o.optLong("quando");
                        if (quando <= adesso) continue;
                        testoProssima = o.optString("ora");
                        if (!oggi.equals(o.optString("giorno"))) etichetta = giornoRelativo(o.optString("giorno"), adesso);
                        JSONArray nomi = o.optJSONArray("nomi");
                        if (nomi != null && nomi.length() > 0) {
                            StringBuilder b = new StringBuilder();
                            for (int k = 0; k < nomi.length(); k++) { if (k > 0) b.append(", "); b.append(nomi.optString(k)); }
                            testoDosi = b.toString();
                        } else {
                            int n = o.optInt("n", 1);
                            testoDosi = n == 1 ? "1 dose" : n + " dosi";
                        }
                        // Subito dopo questa dose il widget passa alla successiva.
                        prossimoAggiornamento = Math.min(prossimoAggiornamento, quando + 60_000);
                        break;
                    }
                    if (testoProssima == null) { etichetta = "Cerottino"; testoDosi = "Nessuna dose in programma"; }
                }
            }
        } catch (Exception e) {
            testoProssima = null;
        }

        Intent apri = new Intent(c, MainActivity.class).setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        PendingIntent toccando = PendingIntent.getActivity(c, 0, apri, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        for (int id : ids) {
            RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.widget_cerottino);
            v.setTextViewText(R.id.widget_etichetta, etichetta);
            v.setTextViewText(R.id.widget_ora, testoProssima != null ? testoProssima : "—");
            v.setViewVisibility(R.id.widget_ora, testoProssima != null ? View.VISIBLE : View.GONE);
            v.setTextViewText(R.id.widget_dosi, testoDosi);
            v.setTextViewText(R.id.widget_conto, testoConto);
            v.setProgressBar(R.id.widget_barra, Math.max(previste, 1), Math.min(prese, previste), false);
            v.setViewVisibility(R.id.widget_barra, previste > 0 ? View.VISIBLE : View.GONE);
            v.setOnClickPendingIntent(R.id.widget_radice, toccando);
            m.updateAppWidget(id, v);
        }
        programma(c, prossimoAggiornamento);
    }

    /** Sveglia non esatta (basta qualche minuto di tolleranza) per ridisegnare il widget. */
    private static void programma(Context c, long quando) {
        AlarmManager am = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
        if (am == null) return;
        Intent i = new Intent(c, WidgetCerottino.class).setAction(AppWidgetManager.ACTION_APPWIDGET_UPDATE);
        int[] ids = AppWidgetManager.getInstance(c).getAppWidgetIds(new ComponentName(c, WidgetCerottino.class));
        i.putExtra(AppWidgetManager.EXTRA_APPWIDGET_IDS, ids);
        PendingIntent p = PendingIntent.getBroadcast(c, 1, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        if (ids.length == 0) { am.cancel(p); return; }
        am.set(AlarmManager.RTC, quando, p);
    }

    @Override
    public void onDisabled(Context c) {
        programma(c, 0);
    }

    /** "Domani" solo per domani (BUG-51), poi il giorno della settimana ("Sabato"). */
    private static String giornoRelativo(String giorno, long adesso) {
        Calendar k = Calendar.getInstance();
        k.setTimeInMillis(adesso);
        k.add(Calendar.DAY_OF_MONTH, 1);
        if (giorno.equals(giorno(k.getTimeInMillis()))) return "Domani";
        try {
            String[] p = giorno.split("-");
            Calendar g = Calendar.getInstance();
            g.set(Integer.parseInt(p[0]), Integer.parseInt(p[1]) - 1, Integer.parseInt(p[2]));
            String t = g.getDisplayName(Calendar.DAY_OF_WEEK, Calendar.LONG, Locale.ITALIAN);
            return t == null ? "Prossima dose" : t.substring(0, 1).toUpperCase(Locale.ITALIAN) + t.substring(1);
        } catch (RuntimeException e) {
            return "Prossima dose";
        }
    }

    private static String giorno(long ms) {
        Calendar k = Calendar.getInstance();
        k.setTimeInMillis(ms);
        return String.format(Locale.ROOT, "%04d-%02d-%02d", k.get(Calendar.YEAR), k.get(Calendar.MONTH) + 1, k.get(Calendar.DAY_OF_MONTH));
    }

    private static long mezzanotte(long ms) {
        Calendar k = Calendar.getInstance();
        k.setTimeInMillis(ms);
        k.add(Calendar.DAY_OF_MONTH, 1);
        k.set(Calendar.HOUR_OF_DAY, 0);
        k.set(Calendar.MINUTE, 0);
        k.set(Calendar.SECOND, 30);
        k.set(Calendar.MILLISECOND, 0);
        return k.getTimeInMillis();
    }
}
