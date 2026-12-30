package com.wowak83.farmaciadicasa;

import android.content.Intent;
import android.os.Bundle;
import androidx.activity.EdgeToEdge;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        // Plugin scritti per Cerottino (non arrivano da npm): vanno registrati prima di super.onCreate.
        registerPlugin(WidgetPlugin.class);
        registerPlugin(CalendarioPlugin.class);
        registerPlugin(SvegliaPlugin.class);
        registerPlugin(RubricaPlugin.class);
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);
        // App aperta da un tasto della sveglia delle dosi (F-13).
        SvegliaPlugin.gestisciIntent(this, getIntent());
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        SvegliaPlugin.gestisciIntent(this, intent);
    }
}
