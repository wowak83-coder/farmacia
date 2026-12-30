import SwiftUI
import Capacitor

/// Punto di ingresso dell'app (Capacitor 9): SwiftUI tiene la finestra, dentro c'è la schermata di
/// Capacitor (CerottinoViewController). I link che aprono l'app (accesso con Google, inviti) passano da qui.
@main
struct CerottinoApp: App {
    @UIApplicationDelegateAdaptor(AppDelegate.self) var appDelegate

    var body: some Scene {
        WindowGroup {
            CapacitorView()
                .ignoresSafeArea()
                .onOpenURL { url in
                    SceneDelegateProxy.shared.handle(openURL: url)
                }
                .onContinueUserActivity(NSUserActivityTypeBrowsingWeb) { activity in
                    SceneDelegateProxy.shared.handle(userActivity: activity)
                }
        }
    }
}
