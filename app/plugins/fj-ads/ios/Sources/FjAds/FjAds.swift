import Capacitor
import Foundation
import GoogleMobileAds
import UIKit
import UserMessagingPlatform

/// Rewarded ads, and nothing else: there is no code here for banners or ads that open by themselves (Rob's rule).
/// Nothing is sent to Google before the game calls `prepare`, which it does when the player taps "Watch ad".
/// Every ad is asked for without personalization and without Apple's tracking permission.
///
///   prepare({quiet}) -> { ready, why }   privacy question where the law asks for one, then one ad is loaded and kept. quiet: never show the question
///   show({muted}) -> { shown, earned }   answers once the ad is closed
///   status()   -> { choices, known }  must Settings offer the privacy choices again; known: false when Google has not said
///   choices()  -> { ok }              opens them
@objc(FjAdsPlugin)
public class FjAdsPlugin: CAPPlugin, CAPBridgedPlugin, FullScreenContentDelegate {
    public let identifier = "FjAdsPlugin"
    public let jsName = "FjAds"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "prepare", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "show", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "status", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "choices", returnType: CAPPluginReturnPromise)
    ]

    /// Google's public test ad. Used until the app is built with a unit of our own (Info.plist, FjAdUnit), and always in the simulator.
    static let testUnit = "ca-app-pub-3940256099942544/1712485313"
    /// Google drops a loaded ad after an hour.
    static let adLife: TimeInterval = 55 * 60
    /// How long the player waits for the privacy check, and then for the ad.
    static let patience: TimeInterval = 12

    private var unit = FjAdsPlugin.testUnit
    private var started = false
    private var ad: RewardedAd?
    private var loadedAt = Date.distantPast
    private var loading = false
    private var waiting: [(Bool, String) -> Void] = []
    private var showCall: CAPPluginCall?
    private var earned = false

    override public func load() {
        #if !targetEnvironment(simulator)
        if let own = Bundle.main.object(forInfoDictionaryKey: "FjAdUnit") as? String, own.hasPrefix("ca-app-pub-") { unit = own }
        #endif
    }

    // MARK: called by the game

    @objc func prepare(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            self.consent(quiet: call.getBool("quiet") ?? false) { allowed in
                guard allowed else { return call.resolve(["ready": false, "why": "consent"]) }
                self.start()
                self.loadAd { ready, why in
                    NSLog("FjAds: %@", ready ? "ad ready" : "no ad, \(why)")
                    call.resolve(["ready": ready, "why": why])
                }
            }
        }
    }

    @objc func show(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            guard self.showCall == nil, let ad = self.fresh(), let root = self.bridge?.viewController else {
                return call.resolve(["shown": false, "earned": false])
            }
            self.showCall = call
            self.earned = false
            MobileAds.shared.isApplicationMuted = call.getBool("muted") ?? false
            ad.fullScreenContentDelegate = self
            ad.present(from: root) { self.earned = true }
        }
    }

    @objc func status(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            let need = ConsentInformation.shared.privacyOptionsRequirementStatus
            call.resolve(["choices": need == .required, "known": need != .unknown])
        }
    }

    @objc func choices(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            // Google's form needs a check in this same visit
            ConsentInformation.shared.requestConsentInfoUpdate(with: RequestParameters()) { _ in
                DispatchQueue.main.async {
                    ConsentForm.presentPrivacyOptionsForm(from: self.bridge?.viewController) { error in
                        self.ad = nil // it was asked for under the old choice
                        call.resolve(["ok": error == nil])
                    }
                }
            }
        }
    }

    // MARK: steps

    /// Google's own privacy form, shown only where it is required (Europe, the UK, Switzerland, some US states).
    /// Google's test ad belongs to no account of ours, so it has no form to ask for.
    private func consent(quiet: Bool, _ done: @escaping (Bool) -> Void) {
        let info = ConsentInformation.shared
        if unit == FjAdsPlugin.testUnit || info.canRequestAds && started { return done(true) }
        let answer = once(done)
        // only the check has a time limit: the form stays open for as long as the player reads it
        var late = false, checked = false
        DispatchQueue.main.asyncAfter(deadline: .now() + FjAdsPlugin.patience) {
            if !checked { late = true; answer(info.canRequestAds) }
        }
        info.requestConsentInfoUpdate(with: RequestParameters()) { error in
            DispatchQueue.main.async {
                checked = true
                if late { return } // the player has moved on: no form out of nowhere
                if quiet || error != nil { return answer(info.canRequestAds) }
                ConsentForm.loadAndPresentIfRequired(from: self.bridge?.viewController) { _ in
                    DispatchQueue.main.async { answer(info.canRequestAds) }
                }
            }
        }
    }

    private func start() {
        if started { return }
        started = true
        UserDefaults.standard.set(true, forKey: "gad_rdp") // restricted data processing (US state privacy laws), for everyone
        let set = MobileAds.shared.requestConfiguration
        set.maxAdContentRating = .general
        set.publisherPrivacyPersonalizationState = .disabled
        set.setPublisherFirstPartyIDEnabled(false)
        set.coarseLocationCollectionEnabled = false
        MobileAds.shared.start()
    }

    /// The loaded ad, unless it is too old to pay.
    private func fresh() -> RewardedAd? {
        if Date().timeIntervalSince(loadedAt) > FjAdsPlugin.adLife { ad = nil }
        return ad
    }

    private func loadAd(_ done: @escaping (Bool, String) -> Void) {
        if fresh() != nil { return done(true, "") }
        let answer = once { (r: (Bool, String)) in done(r.0, r.1) }
        waiting.append { answer(($0, $1)) }
        // an ad that comes later than this is kept for the next tap
        DispatchQueue.main.asyncAfter(deadline: .now() + FjAdsPlugin.patience) { answer((false, "slow")) }
        if loading { return }
        loading = true
        RewardedAd.load(with: unit, request: Request()) { [weak self] ad, error in
            DispatchQueue.main.async {
                guard let self else { return }
                self.loading = false
                self.ad = ad
                self.loadedAt = Date()
                let all = self.waiting
                self.waiting = []
                all.forEach { $0(ad != nil, error?.localizedDescription ?? "") }
            }
        }
    }

    /// Runs `done` for the first answer and ignores the rest.
    private func once<T>(_ done: @escaping (T) -> Void) -> (T) -> Void {
        var open = true
        return { value in
            if open { open = false; done(value) }
        }
    }

    // MARK: the ad on screen

    public func ad(_ ad: FullScreenPresentingAd, didFailToPresentFullScreenContentWithError error: Error) { finish(shown: false) }
    public func adDidDismissFullScreenContent(_ ad: FullScreenPresentingAd) { finish(shown: true) }

    private func finish(shown: Bool) {
        ad = nil
        let call = showCall
        showCall = nil
        call?.resolve(["shown": shown, "earned": shown && earned])
    }
}
