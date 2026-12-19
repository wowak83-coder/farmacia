package com.wowak83.farmaciadicasa;

import android.content.Context;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * Collegamento tra l'app e il widget della schermata Home (F-05).
 * widget.js prepara i dati (prossime dosi e conto di oggi, senza nomi dei farmaci salvo notifiche
 * con i dettagli) e li passa qui come testo JSON: li salviamo e ridisegniamo i widget.
 */
@CapacitorPlugin(name = "Widget")
public class WidgetPlugin extends Plugin {
    static final String PREFERENZE = "cerottino_widget";
    static final String CHIAVE = "dati";

    @PluginMethod
    public void aggiorna(PluginCall call) {
        String dati = call.getString("dati");
        if (dati == null) { call.reject("Dati mancanti"); return; }
        Context c = getContext();
        c.getSharedPreferences(PREFERENZE, Context.MODE_PRIVATE).edit().putString(CHIAVE, dati).apply();
        WidgetCerottino.aggiornaTutti(c);
        call.resolve();
    }

    /** All'uscita dall'account il widget non deve più mostrare nulla. */
    @PluginMethod
    public void svuota(PluginCall call) {
        Context c = getContext();
        c.getSharedPreferences(PREFERENZE, Context.MODE_PRIVATE).edit().remove(CHIAVE).apply();
        WidgetCerottino.aggiornaTutti(c);
        call.resolve();
    }
}
