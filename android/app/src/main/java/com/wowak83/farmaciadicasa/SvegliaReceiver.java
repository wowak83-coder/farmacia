package com.wowak83.farmaciadicasa;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.media.AudioAttributes;
import android.media.RingtoneManager;
import android.net.Uri;
import android.os.Build;
import androidx.core.app.NotificationCompat;
import androidx.core.content.ContextCompat;

/**
 * Sveglia delle dosi (F-13, Android): suona all'ora della dose (SUONA) e gestisce "Rimanda" (RIMANDA)
 * senza aprire l'app. Vedi SvegliaPlugin.
 */
public class SvegliaReceiver extends BroadcastReceiver {
    static final String SUONA = "com.wowak83.farmaciadicasa.SVEGLIA_SUONA";
    static final String RIMANDA = "com.wowak83.farmaciadicasa.SVEGLIA_RIMANDA";
    // Se nessuno tocca niente la sveglia smette dopo 30 minuti (la dose resta da segnare in Oggi).
    static final long DURATA_MAX = 30 * 60000L;

    @Override
    public void onReceive(Context c, Intent i) {
        int id = i.getIntExtra(SvegliaPlugin.EXTRA_ID, -1);
        if (id < 0) return;
        SharedPreferences p = SvegliaPlugin.pref(c);
        String dati = p.getString("dati_" + id, null);
        if (dati == null) return;   // annullata nel frattempo
        if (RIMANDA.equals(i.getAction())) {
            int minuti = p.getInt("minutiRimando", 10);
            SvegliaPlugin.annullaUna(c, id);
            SvegliaPlugin.rimandaDose(c, dati, minuti);
            return;
        }
        if (SUONA.equals(i.getAction())) suona(c, id);
    }

    static void creaCanale(Context c) {
        if (Build.VERSION.SDK_INT < 26) return;
        NotificationManager nm = c.getSystemService(NotificationManager.class);
        if (nm == null || nm.getNotificationChannel(SvegliaPlugin.CANALE) != null) return;
        NotificationChannel ch = new NotificationChannel(SvegliaPlugin.CANALE, "Sveglia delle dosi", NotificationManager.IMPORTANCE_HIGH);
        ch.setDescription("Le dosi suonano come una sveglia finché non tocchi Presa o Rimanda");
        Uri suono = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_ALARM);
        if (suono == null) suono = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION);
        ch.setSound(suono, new AudioAttributes.Builder()
            .setUsage(AudioAttributes.USAGE_ALARM)
            .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build());
        ch.enableVibration(true);
        ch.setVibrationPattern(new long[] { 0, 800, 600, 800 });
        ch.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
        ch.setBypassDnd(true);   // vale solo se la persona lo consente nelle impostazioni del canale
        nm.createNotificationChannel(ch);
    }

    static void suona(Context c, int id) {
        creaCanale(c);
        Intent rimanda = new Intent(c, SvegliaReceiver.class).setAction(RIMANDA).putExtra(SvegliaPlugin.EXTRA_ID, id);
        PendingIntent piRimanda = PendingIntent.getBroadcast(c, id * 4 + 3, rimanda, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        int minuti = SvegliaPlugin.pref(c).getInt("minutiRimando", 10);
        // Testo anonimo: compare anche a telefono bloccato.
        NotificationCompat.Builder b = new NotificationCompat.Builder(c, SvegliaPlugin.CANALE)
            .setSmallIcon(R.drawable.ic_stat_cerottino)
            .setColor(ContextCompat.getColor(c, R.color.cerottino_notifica))
            .setContentTitle("Cerottino")
            .setContentText("È ora della tua terapia")
            .setPriority(NotificationCompat.PRIORITY_MAX)
            .setCategory(NotificationCompat.CATEGORY_ALARM)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .setOngoing(true)
            .setAutoCancel(true)
            .setTimeoutAfter(DURATA_MAX)
            .setContentIntent(SvegliaPlugin.apriApp(c, id, "chiedi"))
            .addAction(0, "Presa", SvegliaPlugin.apriApp(c, id, "presa"))
            .addAction(0, "Rimanda " + minuti + " min", piRimanda);
        Notification n = b.build();
        n.flags |= Notification.FLAG_INSISTENT;   // il suono si ripete finché non si tocca la notifica
        NotificationManager nm = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm != null) {
            try { nm.notify(id, n); } catch (SecurityException ignored) { /* notifiche negate */ }
        }
    }
}
