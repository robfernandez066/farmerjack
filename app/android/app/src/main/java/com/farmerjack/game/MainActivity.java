package com.farmerjack.game;

import android.os.Bundle;
import android.os.SystemClock;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.WebView;
import androidx.activity.EdgeToEdge;
import androidx.activity.OnBackPressedCallback;
import androidx.core.splashscreen.SplashScreen;
import com.getcapacitor.BridgeActivity;
import com.getcapacitor.WebViewListener;

public class MainActivity extends BridgeActivity {

    private static long pageLostAt = -60000;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        SplashScreen.installSplashScreen(this);
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);
        if (getBridge() == null) return; // no WebView on this phone: Capacitor shows a note

        // the sound comes back when the player does, without waiting for a tap
        getBridge().getWebView().getSettings().setMediaPlaybackRequiresUserGesture(false);

        // Back: the game closes a window or goes back to the farm (src/js/11c_back.js); with nothing left to close, the app goes to the background
        getOnBackPressedDispatcher()
            .addCallback(
                this,
                new OnBackPressedCallback(true) {
                    @Override
                    public void handleOnBackPressed() {
                        WebView page = getBridge().getWebView();
                        // no answer (still loading, or stuck): Back must always work
                        Runnable leave = () -> moveTaskToBack(true);
                        page.postDelayed(leave, 1500);
                        page.evaluateJavascript("!!(window.fjBack&&window.fjBack())", used -> {
                            page.removeCallbacks(leave);
                            if (!"true".equals(used)) moveTaskToBack(true);
                        });
                    }
                }
            );

        // Android may stop the page to free memory while the app is in the background: open it again from the saved farm.
        // Twice within a minute means that something is really wrong, and then the app closes as usual
        getBridge()
            .addWebViewListener(
                new WebViewListener() {
                    @Override
                    public boolean onRenderProcessGone(WebView view, RenderProcessGoneDetail detail) {
                        long now = SystemClock.elapsedRealtime();
                        if (now - pageLostAt < 60000) return false;
                        pageLostAt = now;
                        recreate();
                        return true;
                    }
                }
            );
    }
}
