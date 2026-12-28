package com.wowak83.farmaciadicasa;

import android.os.Bundle;
import androidx.activity.EdgeToEdge;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        // Plugin scritti per Cerottino (non arrivano da npm): vanno registrati prima di super.onCreate.
        registerPlugin(WidgetPlugin.class);
        registerPlugin(CalendarioPlugin.class);
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);
    }
}
