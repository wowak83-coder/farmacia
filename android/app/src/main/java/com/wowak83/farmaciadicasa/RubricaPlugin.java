package com.wowak83.farmaciadicasa;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.database.Cursor;
import android.net.Uri;
import android.provider.ContactsContract;
import androidx.activity.result.ActivityResult;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * Contatti (F-27): "Dalla rubrica". Apre il selettore di sistema dei numeri di telefono e legge solo
 * la riga scelta (nome e numero), con il permesso temporaneo che Android dà per quella riga:
 * nessun permesso READ_CONTACTS, l'app non vede il resto della rubrica.
 */
@CapacitorPlugin(name = "Rubrica")
public class RubricaPlugin extends Plugin {
    @PluginMethod
    public void scegli(PluginCall call) {
        Intent i = new Intent(Intent.ACTION_PICK, ContactsContract.CommonDataKinds.Phone.CONTENT_URI);
        try {
            startActivityForResult(call, i, "sceltaFatta");
        } catch (ActivityNotFoundException e) {
            JSObject r = new JSObject();
            r.put("esito", "nonDisponibile");
            call.resolve(r);
        }
    }

    @ActivityCallback
    private void sceltaFatta(PluginCall call, ActivityResult risultato) {
        if (call == null) return;
        JSObject r = new JSObject();
        Uri uri = risultato.getData() != null ? risultato.getData().getData() : null;
        if (risultato.getResultCode() != Activity.RESULT_OK || uri == null) {
            r.put("esito", "annullato");
            call.resolve(r);
            return;
        }
        String[] campi = {
            ContactsContract.CommonDataKinds.Phone.DISPLAY_NAME,
            ContactsContract.CommonDataKinds.Phone.NUMBER,
            ContactsContract.CommonDataKinds.Phone.TYPE
        };
        try (Cursor c = getContext().getContentResolver().query(uri, campi, null, null, null)) {
            if (c == null || !c.moveToFirst()) { r.put("esito", "annullato"); call.resolve(r); return; }
            JSObject tel = new JSObject();
            tel.put("numero", c.getString(1));
            tel.put("mobile", c.getInt(2) == ContactsContract.CommonDataKinds.Phone.TYPE_MOBILE);
            JSArray telefoni = new JSArray();
            telefoni.put(tel);
            r.put("esito", "scelto");
            r.put("nome", c.getString(0));
            r.put("telefoni", telefoni);
            r.put("email", new JSArray());
            r.put("indirizzo", "");
            call.resolve(r);
        } catch (Exception e) {
            call.reject("Contatto non letto", e);
        }
    }
}
