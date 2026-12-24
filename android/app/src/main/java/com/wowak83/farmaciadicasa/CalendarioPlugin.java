package com.wowak83.farmaciadicasa;

import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.provider.CalendarContract;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * Agenda (F-12): "Aggiungi al calendario". Apre l'app Calendario con l'evento già compilato;
 * la persona lo salva da lì. Nessun permesso: l'app non legge e non scrive il calendario.
 */
@CapacitorPlugin(name = "Calendario")
public class CalendarioPlugin extends Plugin {
    @PluginMethod
    public void aggiungi(PluginCall call) {
        Double inizio = call.getDouble("inizio"), fine = call.getDouble("fine");
        if (inizio == null || fine == null) { call.reject("Data mancante"); return; }
        Intent i = new Intent(Intent.ACTION_INSERT).setData(CalendarContract.Events.CONTENT_URI)
            .putExtra(CalendarContract.EXTRA_EVENT_BEGIN_TIME, inizio.longValue())
            .putExtra(CalendarContract.EXTRA_EVENT_END_TIME, fine.longValue())
            .putExtra(CalendarContract.EXTRA_EVENT_ALL_DAY, Boolean.TRUE.equals(call.getBoolean("tuttoIlGiorno", false)))
            .putExtra(CalendarContract.Events.TITLE, call.getString("titolo", "Appuntamento"));
        String luogo = call.getString("luogo", ""), note = call.getString("note", "");
        if (luogo != null && !luogo.isEmpty()) i.putExtra(CalendarContract.Events.EVENT_LOCATION, luogo);
        if (note != null && !note.isEmpty()) i.putExtra(CalendarContract.Events.DESCRIPTION, note);
        JSObject r = new JSObject();
        try {
            getActivity().startActivity(i);
            r.put("esito", "aperto");
        } catch (ActivityNotFoundException e) {
            r.put("esito", "nonDisponibile");
        }
        call.resolve(r);
    }
}
