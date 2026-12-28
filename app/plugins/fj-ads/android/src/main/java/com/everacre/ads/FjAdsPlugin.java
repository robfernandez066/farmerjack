package com.everacre.ads;

import android.app.Activity;
import android.content.Context;
import android.content.pm.PackageManager;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import android.util.Log;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.google.android.libraries.ads.mobile.sdk.MobileAds;
import com.google.android.libraries.ads.mobile.sdk.common.AdLoadCallback;
import com.google.android.libraries.ads.mobile.sdk.common.AdRequest;
import com.google.android.libraries.ads.mobile.sdk.common.FullScreenContentError;
import com.google.android.libraries.ads.mobile.sdk.common.LoadAdError;
import com.google.android.libraries.ads.mobile.sdk.common.RequestConfiguration;
import com.google.android.libraries.ads.mobile.sdk.initialization.InitializationConfig;
import com.google.android.libraries.ads.mobile.sdk.rewarded.RewardedAd;
import com.google.android.libraries.ads.mobile.sdk.rewarded.RewardedAdEventCallback;
import com.google.android.ump.ConsentInformation;
import com.google.android.ump.ConsentInformation.PrivacyOptionsRequirementStatus;
import com.google.android.ump.ConsentRequestParameters;
import com.google.android.ump.UserMessagingPlatform;
import java.util.ArrayList;
import java.util.List;
import java.util.function.Consumer;

/**
 * Rewarded ads, and nothing else: there is no code here for banners or ads that open by themselves (Rob's rule).
 * Nothing is sent to Google before the game calls prepare, which it does when the player taps "Watch ad".
 * Every ad is asked for without personalization and without the phone's advertising id.
 * The same four calls as on iPhone (ios/Sources/FjAds/FjAds.swift). Everything here runs on the main thread; Google's answers come on others.
 *
 *   prepare({quiet}) -> { ready, why }   privacy question where the law asks for one, then one ad is loaded and kept. quiet: never show the question
 *   show({muted}) -> { shown, earned }   answers once the ad is closed
 *   status()   -> { choices, known }  must Settings offer the privacy choices again; known: false when Google has not said
 *   choices()  -> { ok }              opens them
 */
@CapacitorPlugin(name = "FjAds")
public class FjAdsPlugin extends Plugin {

    private static final String TAG = "FjAds";
    /** Google's public test ad: what an app has that was built without a unit of our own (app/build.gradle). */
    private static final String TEST_UNIT = "ca-app-pub-3940256099942544/5224354917";
    /** Google drops a loaded ad after an hour. */
    private static final long AD_LIFE = 55 * 60 * 1000;
    /** How long the player waits for the privacy check, for Google's kit to start, and then for the ad. */
    private static final long PATIENCE = 12000;

    private final Handler main = new Handler(Looper.getMainLooper());
    private String app = "";
    private String unit = TEST_UNIT;
    private boolean started;
    private boolean starting;
    private List<Consumer<String>> waitingForStart = new ArrayList<>();
    private RewardedAd ad;
    private long loadedAt;
    private boolean loading;
    private List<Consumer<String>> waiting = new ArrayList<>();
    private PluginCall showCall;
    private boolean earned;

    @Override
    public void load() {
        try {
            Context c = getContext();
            Bundle set = c.getPackageManager().getApplicationInfo(c.getPackageName(), PackageManager.GET_META_DATA).metaData;
            app = set.getString("com.google.android.gms.ads.APPLICATION_ID", "");
            unit = set.getString("com.everacre.AD_UNIT", TEST_UNIT);
        } catch (PackageManager.NameNotFoundException e) {
            Log.w(TAG, "no settings", e);
        }
    }

    // ---- called by the game

    @PluginMethod
    public void prepare(PluginCall call) {
        boolean quiet = Boolean.TRUE.equals(call.getBoolean("quiet", false));
        main.post(() ->
            consent(quiet, allowed -> {
                if (!allowed) {
                    ready(call, "consent");
                    return;
                }
                Consumer<String> answer = why -> {
                    Log.i(TAG, why == null ? "ad ready" : "no ad, " + why);
                    ready(call, why);
                };
                start(why -> {
                    if (why == null) loadAd(answer);
                    else answer.accept(why);
                });
            })
        );
    }

    @PluginMethod
    public void show(PluginCall call) {
        boolean muted = Boolean.TRUE.equals(call.getBoolean("muted", false));
        main.post(() -> {
            Activity screen = getActivity();
            RewardedAd now = fresh();
            if (showCall != null || now == null || screen == null || screen.isFinishing()) {
                shown(call, false, false);
                return;
            }
            showCall = call;
            earned = false;
            MobileAds.setUserMutedApp(muted);
            now.setAdEventCallback(
                new RewardedAdEventCallback() {
                    @Override
                    public void onAdDismissedFullScreenContent() {
                        main.post(() -> finish(true));
                    }

                    @Override
                    public void onAdFailedToShowFullScreenContent(FullScreenContentError error) {
                        Log.w(TAG, "not shown: " + error);
                        main.post(() -> finish(false));
                    }
                }
            );
            now.show(screen, reward -> main.post(() -> earned = true));
        });
    }

    @PluginMethod
    public void status(PluginCall call) {
        main.post(() -> {
            PrivacyOptionsRequirementStatus need = info().getPrivacyOptionsRequirementStatus();
            JSObject r = new JSObject();
            r.put("choices", need == PrivacyOptionsRequirementStatus.REQUIRED);
            r.put("known", need != PrivacyOptionsRequirementStatus.UNKNOWN);
            call.resolve(r);
        });
    }

    @PluginMethod
    public void choices(PluginCall call) {
        main.post(() -> {
            // Google's form needs a check in this same visit. Without a connection the form itself says so
            Runnable open = () ->
                UserMessagingPlatform.showPrivacyOptionsForm(getActivity(), error -> {
                    ad = null; // it was asked for under the old choice
                    JSObject r = new JSObject();
                    r.put("ok", error == null);
                    call.resolve(r);
                });
            info().requestConsentInfoUpdate(getActivity(), asking(), open::run, error -> open.run());
        });
    }

    // ---- steps

    private ConsentInformation info() {
        return UserMessagingPlatform.getConsentInformation(getContext());
    }

    private static ConsentRequestParameters asking() {
        return new ConsentRequestParameters.Builder().build();
    }

    /**
     * Google's own privacy form, shown only where it is required (Europe, the UK, Switzerland, some US states).
     * Google's test ad belongs to no account of ours, so it has no form to ask for.
     */
    private void consent(boolean quiet, Consumer<Boolean> done) {
        if (unit.equals(TEST_UNIT) || (started && info().canRequestAds())) {
            done.accept(true);
            return;
        }
        ConsentInformation info = info();
        Consumer<Boolean> answer = once(done);
        // only the check has a time limit: the form stays open for as long as the player reads it
        boolean[] late = { false };
        Runnable tooLate = () -> {
            late[0] = true;
            answer.accept(info.canRequestAds());
        };
        main.postDelayed(tooLate, PATIENCE);
        info.requestConsentInfoUpdate(
            getActivity(),
            asking(),
            () -> {
                main.removeCallbacks(tooLate);
                if (late[0]) return; // the player has moved on: no form out of nowhere
                if (quiet) answer.accept(info.canRequestAds());
                else UserMessagingPlatform.loadAndShowConsentFormIfRequired(getActivity(), error -> answer.accept(info.canRequestAds()));
            },
            error -> {
                main.removeCallbacks(tooLate);
                answer.accept(info.canRequestAds());
            }
        );
    }

    /** Starts Google's kit once, away from the main thread, so the game never stutters for it. Answers null once it runs, or why it does not. */
    private void start(Consumer<String> done) {
        if (started) {
            done.accept(null);
            return;
        }
        Consumer<String> answer = once(done);
        waitingForStart.add(answer);
        main.postDelayed(() -> answer.accept("slow start"), PATIENCE);
        if (starting) return;
        starting = true;
        Context c = getContext().getApplicationContext();
        // restricted data processing (US state privacy laws), for everyone. Google's kit reads it from the app's default settings file
        c.getSharedPreferences(c.getPackageName() + "_preferences", Context.MODE_PRIVATE).edit().putInt("gad_rdp", 1).apply();
        RequestConfiguration set = new RequestConfiguration.Builder()
            .setMaxAdContentRating(RequestConfiguration.MaxAdContentRating.MAX_AD_CONTENT_RATING_G)
            .setPublisherPrivacyPersonalizationState(RequestConfiguration.PublisherPrivacyPersonalizationState.DISABLED)
            .setCoarseLocationCollectionEnabled(false)
            .build();
        new Thread(() -> {
            String why = null;
            try {
                MobileAds.initialize(c, new InitializationConfig.Builder(app).setRequestConfiguration(set).build());
                MobileAds.putPublisherFirstPartyIdEnabled(false);
            } catch (RuntimeException | LinkageError e) {
                Log.w(TAG, "Google's kit did not start", e);
                why = "start: " + e;
            }
            String result = why;
            main.post(() -> {
                starting = false;
                started = result == null;
                List<Consumer<String>> all = waitingForStart;
                waitingForStart = new ArrayList<>();
                all.forEach(w -> w.accept(result));
            });
        }).start();
    }

    /** The loaded ad, unless it is too old to pay. */
    private RewardedAd fresh() {
        if (SystemClock.elapsedRealtime() - loadedAt > AD_LIFE) ad = null;
        return ad;
    }

    /** Answers null once an ad is there, or why there is none. */
    private void loadAd(Consumer<String> done) {
        if (fresh() != null) {
            done.accept(null);
            return;
        }
        Consumer<String> answer = once(done);
        waiting.add(answer);
        // an ad that comes later than this is kept for the next tap
        main.postDelayed(() -> answer.accept("slow"), PATIENCE);
        if (loading) return;
        loading = true;
        RewardedAd.load(
            new AdRequest.Builder(unit).build(),
            new AdLoadCallback<RewardedAd>() {
                @Override
                public void onAdLoaded(RewardedAd loaded) {
                    main.post(() -> loaded(loaded, null));
                }

                @Override
                public void onAdFailedToLoad(LoadAdError error) {
                    main.post(() -> loaded(null, String.valueOf(error)));
                }
            }
        );
    }

    private void loaded(RewardedAd now, String why) {
        loading = false;
        ad = now;
        loadedAt = SystemClock.elapsedRealtime();
        List<Consumer<String>> all = waiting;
        waiting = new ArrayList<>();
        all.forEach(w -> w.accept(why));
    }

    /** Runs done for the first answer and ignores the rest. */
    private static <T> Consumer<T> once(Consumer<T> done) {
        boolean[] open = { true };
        return value -> {
            if (!open[0]) return;
            open[0] = false;
            done.accept(value);
        };
    }

    private void finish(boolean seen) {
        ad = null;
        PluginCall call = showCall;
        showCall = null;
        if (call != null) shown(call, seen, seen && earned);
    }

    private static void ready(PluginCall call, String why) {
        JSObject r = new JSObject();
        r.put("ready", why == null);
        r.put("why", why == null ? "" : why);
        call.resolve(r);
    }

    private static void shown(PluginCall call, boolean seen, boolean paid) {
        JSObject r = new JSObject();
        r.put("shown", seen);
        r.put("earned", paid);
        call.resolve(r);
    }
}
