import SwiftUI
import Capacitor

@main
struct CapacitorApp: App {
    @UIApplicationDelegateAdaptor(AppDelegate.self) var appDelegate

    var body: some Scene {
        WindowGroup {
            // the game stands between the clock and the home bar, on its own green; the keyboard goes over it and doesn't squeeze it
            CapacitorView()
                .ignoresSafeArea(.keyboard)
                .background(Color(red: 46 / 255, green: 74 / 255, blue: 44 / 255).ignoresSafeArea())
                .onOpenURL { url in
                    SceneDelegateProxy.shared.handle(openURL: url)
                }
                .onContinueUserActivity(NSUserActivityTypeBrowsingWeb) { activity in
                    SceneDelegateProxy.shared.handle(userActivity: activity)
                }
        }
    }
}
