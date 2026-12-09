package bo.tropigo.app;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.location.Location;
import android.location.LocationListener;
import android.location.LocationManager;
import android.os.Build;
import android.os.Bundle;
import android.os.IBinder;
import android.util.Log;

import androidx.annotation.NonNull;
import androidx.annotation.Nullable;
import androidx.core.app.NotificationCompat;
import androidx.core.content.ContextCompat;

import org.json.JSONObject;

import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * Servicio en primer plano que comparte el GPS del repartidor con TropiGO
 * incluso con la pantalla apagada o la app en segundo plano.
 *
 * El enlace por token del repartidor es la credencial: el servicio hace POST a
 * /api/repartidor/acceso/[token]/location, igual que la web.
 */
public class RiderLocationService extends Service implements LocationListener {
  public static final String ACTION_START = "bo.tropigo.app.LOCATION_START";
  public static final String ACTION_STOP = "bo.tropigo.app.LOCATION_STOP";

  private static final String TAG = "RiderLocationService";
  private static final String CHANNEL_ID = "tropigo_rider_location";
  private static final int NOTIFICATION_ID = 4242;
  private static final long MIN_INTERVAL_MS = 10_000L;
  private static final long MIN_SEND_GAP_MS = 5_000L;
  private static final String API_BASE =
      "https://tropigo-ai.vercel.app/api/repartidor/acceso/";

  private static final String PREFS = "tropigo_rider_location";
  private static final String PREF_TOKEN = "token";
  private static final String PREF_RUNNING = "running";
  private static final String PREF_LAST_SENT = "last_sent";
  private static final String PREF_LAST_LAT = "last_lat";
  private static final String PREF_LAST_LNG = "last_lng";

  private LocationManager locationManager;
  private ExecutorService executor;
  private String token;
  private long lastSentAt = 0;

  public static void start(Context context, String token) {
    Intent intent = new Intent(context, RiderLocationService.class);
    intent.setAction(ACTION_START);
    intent.putExtra("token", token);
    ContextCompat.startForegroundService(context, intent);
  }

  public static void stop(Context context) {
    Intent intent = new Intent(context, RiderLocationService.class);
    intent.setAction(ACTION_STOP);
    context.startService(intent);
  }

  public static boolean isRunning(Context context) {
    return prefs(context).getBoolean(PREF_RUNNING, false);
  }

  /** Última coordenada conocida ("lat,lng") o null si aún no hay. */
  public static String lastLocation(Context context) {
    SharedPreferences p = prefs(context);
    String lat = p.getString(PREF_LAST_LAT, null);
    String lng = p.getString(PREF_LAST_LNG, null);
    return lat != null && lng != null ? lat + "," + lng : null;
  }

  private static SharedPreferences prefs(Context context) {
    return context.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
  }

  private SharedPreferences prefs() {
    return prefs(this);
  }

  @Override
  public void onCreate() {
    super.onCreate();
    executor = Executors.newSingleThreadExecutor();
    locationManager = (LocationManager) getSystemService(Context.LOCATION_SERVICE);
    createChannel();
  }

  @Override
  public int onStartCommand(Intent intent, int flags, int startId) {
    if (intent != null && ACTION_STOP.equals(intent.getAction())) {
      stopSharing();
      return START_NOT_STICKY;
    }

    String fromIntent = intent != null ? intent.getStringExtra("token") : null;
    if (fromIntent != null && !fromIntent.trim().isEmpty()) {
      token = fromIntent.trim();
    }
    if (token == null) {
      token = prefs().getString(PREF_TOKEN, null);
    }
    if (token == null || token.isEmpty()) {
      Log.w(TAG, "Sin token de repartidor; no se comparte ubicación.");
      stopSelf();
      return START_NOT_STICKY;
    }

    prefs().edit().putString(PREF_TOKEN, token).putBoolean(PREF_RUNNING, true).apply();

    if (!hasLocationPermission()) {
      prefs().edit().putBoolean(PREF_RUNNING, false).apply();
      Log.w(TAG, "Sin permiso de ubicación; no se inicia el servicio.");
      stopSelf();
      return START_NOT_STICKY;
    }

    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
      startForeground(
          NOTIFICATION_ID,
          buildNotification("Compartiendo tu ubicación en vivo"),
          android.content.pm.ServiceInfo.FOREGROUND_SERVICE_TYPE_LOCATION);
    } else {
      startForeground(NOTIFICATION_ID, buildNotification("Compartiendo tu ubicación en vivo"));
    }

    startLocationUpdates();
    return START_STICKY;
  }

  @Nullable
  @Override
  public IBinder onBind(Intent intent) {
    return null;
  }

  @Override
  public void onDestroy() {
    try {
      if (locationManager != null) locationManager.removeUpdates(this);
    } catch (Exception ignored) {
    }
    if (executor != null) executor.shutdown();
    prefs().edit().putBoolean(PREF_RUNNING, false).apply();
    super.onDestroy();
  }

  @Override
  public void onTaskRemoved(Intent rootIntent) {
    // La app se cerró desde recientes: el repartidor sigue en turno y el
    // servicio continúa hasta que él lo detenga o el sistema lo elimine.
    super.onTaskRemoved(rootIntent);
  }

  @Override
  public void onLocationChanged(@NonNull Location location) {
    sendLocation(location);
  }

  @Override
  public void onProviderEnabled(@NonNull String provider) {}

  @Override
  public void onProviderDisabled(@NonNull String provider) {
    updateNotification("GPS desactivado; activa la ubicación del celular");
  }

  // Deprecado en Android moderno; se conserva por compatibilidad.
  public void onStatusChanged(String provider, int status, Bundle extras) {}

  private boolean hasLocationPermission() {
    return ContextCompat.checkSelfPermission(this, android.Manifest.permission.ACCESS_FINE_LOCATION)
            == PackageManager.PERMISSION_GRANTED
        || ContextCompat.checkSelfPermission(this, android.Manifest.permission.ACCESS_COARSE_LOCATION)
            == PackageManager.PERMISSION_GRANTED;
  }

  private void startLocationUpdates() {
    try {
      String provider = locationManager.isProviderEnabled(LocationManager.GPS_PROVIDER)
          ? LocationManager.GPS_PROVIDER
          : LocationManager.NETWORK_PROVIDER;
      locationManager.requestLocationUpdates(provider, MIN_INTERVAL_MS, 0f, this);
      Location last = locationManager.getLastKnownLocation(provider);
      if (last != null) sendLocation(last);
    } catch (SecurityException e) {
      Log.w(TAG, "Permiso de ubicación denegado", e);
      updateNotification("Permiso de ubicación denegado");
    } catch (Exception e) {
      Log.w(TAG, "No se pudo iniciar el GPS", e);
      updateNotification("GPS no disponible");
    }
  }

  private void stopSharing() {
    prefs().edit().putBoolean(PREF_RUNNING, false).apply();
    try {
      if (locationManager != null) locationManager.removeUpdates(this);
    } catch (Exception ignored) {
    }
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
      stopForeground(STOP_FOREGROUND_REMOVE);
    } else {
      stopForeground(true);
    }
    stopSelf();
  }

  private void sendLocation(Location location) {
    long now = System.currentTimeMillis();
    if (now - lastSentAt < MIN_SEND_GAP_MS) return;
    lastSentAt = now;

    final String currentToken = token;
    if (currentToken == null || currentToken.isEmpty()) return;
    final double lat = location.getLatitude();
    final double lng = location.getLongitude();
    final float accuracy = location.getAccuracy();
    final float speed = location.getSpeed();

    prefs()
        .edit()
        .putString(PREF_LAST_LAT, String.valueOf(lat))
        .putString(PREF_LAST_LNG, String.valueOf(lng))
        .apply();

    updateNotification(String.format("Enviando GPS: %.5f, %.5f", lat, lng));

    executor.execute(() -> {
      HttpURLConnection conn = null;
      try {
        URL url = new URL(API_BASE + currentToken + "/location");
        conn = (HttpURLConnection) url.openConnection();
        conn.setConnectTimeout(12_000);
        conn.setReadTimeout(12_000);
        conn.setRequestMethod("POST");
        conn.setDoOutput(true);
        conn.setRequestProperty("Content-Type", "application/json; charset=utf-8");

        JSONObject body = new JSONObject();
        body.put("latitude", lat);
        body.put("longitude", lng);
        body.put("accuracy", accuracy);
        body.put("speed", speed);
        byte[] bytes = body.toString().getBytes(StandardCharsets.UTF_8);
        conn.setFixedLengthStreamingMode(bytes.length);
        try (OutputStream os = conn.getOutputStream()) {
          os.write(bytes);
        }

        int code = conn.getResponseCode();
        if (code >= 200 && code < 300) {
          prefs().edit().putLong(PREF_LAST_SENT, System.currentTimeMillis()).apply();
        } else {
          Log.w(TAG, "El servidor rechazó la ubicación: HTTP " + code);
        }
      } catch (Exception e) {
        Log.w(TAG, "No se pudo enviar la ubicación", e);
      } finally {
        if (conn != null) conn.disconnect();
      }
    });
  }

  private void createChannel() {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return;
    NotificationManager manager =
        (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
    if (manager == null) return;
    NotificationChannel channel =
        new NotificationChannel(
            CHANNEL_ID, "Ubicación del repartidor", NotificationManager.IMPORTANCE_LOW);
    channel.setDescription("Muestra cuando TropiGO comparte tu GPS con el cliente.");
    channel.setShowBadge(false);
    manager.createNotificationChannel(channel);
  }

  private Notification buildNotification(String text) {
    Intent openIntent = new Intent(this, MainActivity.class);
    openIntent.setFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
    PendingIntent contentIntent =
        PendingIntent.getActivity(
            this,
            0,
            openIntent,
            PendingIntent.FLAG_UPDATE_CURRENT
                | (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M
                    ? PendingIntent.FLAG_IMMUTABLE
                    : 0));

    Intent stopIntent = new Intent(this, RiderLocationService.class);
    stopIntent.setAction(ACTION_STOP);
    PendingIntent stopPending =
        PendingIntent.getService(
            this,
            1,
            stopIntent,
            PendingIntent.FLAG_UPDATE_CURRENT
                | (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M
                    ? PendingIntent.FLAG_IMMUTABLE
                    : 0));

    return new NotificationCompat.Builder(this, CHANNEL_ID)
        .setSmallIcon(android.R.drawable.ic_menu_mylocation)
        .setContentTitle("TropiGO · Repartidor en línea")
        .setContentText(text)
        .setOngoing(true)
        .setOnlyAlertOnce(true)
        .setPriority(NotificationCompat.PRIORITY_LOW)
        .setContentIntent(contentIntent)
        .addAction(0, "Detener", stopPending)
        .build();
  }

  private void updateNotification(String text) {
    NotificationManager manager =
        (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
    if (manager != null) manager.notify(NOTIFICATION_ID, buildNotification(text));
  }
}
