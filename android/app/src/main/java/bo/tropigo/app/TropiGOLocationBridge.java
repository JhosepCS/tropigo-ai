package bo.tropigo.app;

import android.Manifest;
import android.content.pm.PackageManager;
import android.webkit.JavascriptInterface;

import androidx.core.content.ContextCompat;

/**
 * Puente JavaScript para que el panel del repartidor (WebView) active el
 * servicio de ubicación en segundo plano.
 */
public class TropiGOLocationBridge {
  private final MainActivity activity;

  public TropiGOLocationBridge(MainActivity activity) {
    this.activity = activity;
  }

  @JavascriptInterface
  public boolean isRunning() {
    return RiderLocationService.isRunning(activity);
  }

  @JavascriptInterface
  public String status() {
    return isRunning() ? "running" : "stopped";
  }

  /** Última coordenada conocida como "lat,lng", o "" si todavía no hay. */
  @JavascriptInterface
  public String lastLocation() {
    String value = RiderLocationService.lastLocation(activity);
    return value != null ? value : "";
  }

  @JavascriptInterface
  public boolean start(String token) {
    if (token == null || token.trim().isEmpty()) return false;
    final String cleanToken = token.trim();
    activity.runOnUiThread(
        () -> {
          if (hasLocationPermission()) {
            RiderLocationService.start(activity, cleanToken);
          } else {
            activity.requestLocationPermissions(cleanToken);
          }
        });
    return true;
  }

  @JavascriptInterface
  public void stop() {
    activity.runOnUiThread(() -> RiderLocationService.stop(activity));
  }

  @JavascriptInterface
  public String version() {
    return "1.1";
  }

  private boolean hasLocationPermission() {
    return ContextCompat.checkSelfPermission(activity, Manifest.permission.ACCESS_FINE_LOCATION)
            == PackageManager.PERMISSION_GRANTED
        || ContextCompat.checkSelfPermission(activity, Manifest.permission.ACCESS_COARSE_LOCATION)
            == PackageManager.PERMISSION_GRANTED;
  }
}
