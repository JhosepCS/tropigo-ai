package bo.tropigo.app;

import android.Manifest;
import android.content.pm.PackageManager;
import android.os.Build;
import android.os.Bundle;
import android.webkit.WebView;

import androidx.annotation.NonNull;
import androidx.core.app.ActivityCompat;
import androidx.core.content.ContextCompat;

import com.getcapacitor.BridgeActivity;

import java.util.ArrayList;
import java.util.List;

public class MainActivity extends BridgeActivity {
  private static final int LOCATION_PERMISSION_REQUEST = 7101;

  private String pendingLocationToken;

  @Override
  public void onCreate(Bundle savedInstanceState) {
    super.onCreate(savedInstanceState);

    WebView webView = getBridge() != null ? getBridge().getWebView() : null;
    if (webView != null) {
      webView.addJavascriptInterface(new TropiGOLocationBridge(this), "TropiGOLocation");
    }
  }

  /** Pide ubicación (y notificaciones en Android 13+) y arranca el GPS al aceptar. */
  public void requestLocationPermissions(String token) {
    pendingLocationToken = token;

    List<String> permissions = new ArrayList<>();
    permissions.add(Manifest.permission.ACCESS_FINE_LOCATION);
    permissions.add(Manifest.permission.ACCESS_COARSE_LOCATION);
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
      permissions.add(Manifest.permission.POST_NOTIFICATIONS);
    }

    ActivityCompat.requestPermissions(
        this, permissions.toArray(new String[0]), LOCATION_PERMISSION_REQUEST);
  }

  @Override
  public void onRequestPermissionsResult(
      int requestCode, @NonNull String[] permissions, @NonNull int[] grantResults) {
    super.onRequestPermissionsResult(requestCode, permissions, grantResults);

    if (requestCode != LOCATION_PERMISSION_REQUEST) return;

    boolean canLocate =
        ContextCompat.checkSelfPermission(this, Manifest.permission.ACCESS_FINE_LOCATION)
                == PackageManager.PERMISSION_GRANTED
            || ContextCompat.checkSelfPermission(this, Manifest.permission.ACCESS_COARSE_LOCATION)
                == PackageManager.PERMISSION_GRANTED;

    String token = pendingLocationToken;
    pendingLocationToken = null;

    if (token != null && canLocate) {
      RiderLocationService.start(this, token);
    }
  }
}
