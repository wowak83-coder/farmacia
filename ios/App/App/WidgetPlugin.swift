import Foundation
import Capacitor
import WidgetKit
import WatchConnectivity

/// Collegamento tra l'app e il widget della schermata Home / del blocco schermo (F-05),
/// e con l'app per Apple Watch.
/// widget.js prepara i dati (prossime dosi, conto di oggi; senza nomi dei farmaci salvo notifiche
/// con i dettagli) e li passa qui come testo JSON. Li salviamo nello spazio condiviso dell'App Group,
/// che il widget legge, e gli chiediamo di ridisegnarsi. I dati per l'orologio vanno via WatchConnectivity.
@objc(WidgetPlugin)
public class WidgetPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "WidgetPlugin"
    public let jsName = "Widget"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "aggiorna", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "svuota", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "prendiPreseOrologio", returnType: CAPPluginReturnPromise)
    ]

    /// Deve essere uguale nel widget (CerottinoWidget.swift) e nella capacità "App Groups"
    /// di Xcode dei due target.
    static let gruppo = "group.com.wowak83.farmaciadicasa"
    static let chiave = "datiWidget"

    public override func load() {
        Orologio.shared.attiva()
        Orologio.shared.quandoArrivaPresa = { [weak self] in
            self?.notifyListeners("presaOrologio", data: [:])
        }
    }

    @objc func aggiorna(_ call: CAPPluginCall) {
        guard let dati = call.getString("dati") else { call.reject("Dati mancanti"); return }
        UserDefaults(suiteName: WidgetPlugin.gruppo)?.set(dati, forKey: WidgetPlugin.chiave)
        WidgetCenter.shared.reloadAllTimelines()
        if let orologio = call.getString("orologio") { Orologio.shared.invia(orologio) }
        call.resolve()
    }

    /// All'uscita dall'account il widget e l'orologio non devono più mostrare nulla.
    @objc func svuota(_ call: CAPPluginCall) {
        UserDefaults(suiteName: WidgetPlugin.gruppo)?.removeObject(forKey: WidgetPlugin.chiave)
        WidgetCenter.shared.reloadAllTimelines()
        Orologio.shared.invia("")
        call.resolve()
    }

    /// Le dosi segnate "Presa" sull'orologio, in coda finché l'app non le scrive nel database.
    @objc func prendiPreseOrologio(_ call: CAPPluginCall) {
        call.resolve(["prese": Orologio.shared.prendiCoda()])
    }
}

/// WatchConnectivity lato iPhone. Si attiva all'avvio (AppDelegate), così riceve i tocchi "Presa"
/// dell'orologio anche quando iOS sveglia l'app in background: li mette in coda nell'App Group
/// e, se la pagina è aperta, avvisa il JavaScript.
final class Orologio: NSObject, WCSessionDelegate {
    static let shared = Orologio()
    static let chiaveCoda = "preseOrologio"
    var quandoArrivaPresa: (() -> Void)?
    private var ultimo: String?

    func attiva() {
        guard WCSession.isSupported() else { return }
        let s = WCSession.default
        if s.delegate == nil { s.delegate = self }
        if s.activationState != .activated { s.activate() }
    }

    func invia(_ dati: String) {
        ultimo = dati
        guard WCSession.isSupported() else { return }
        let s = WCSession.default
        guard s.activationState == .activated, s.isPaired, s.isWatchAppInstalled else { return }
        try? s.updateApplicationContext(["dati": dati, "t": Date().timeIntervalSince1970])
    }

    func prendiCoda() -> [String] {
        let d = UserDefaults(suiteName: WidgetPlugin.gruppo)
        let coda = d?.stringArray(forKey: Orologio.chiaveCoda) ?? []
        d?.removeObject(forKey: Orologio.chiaveCoda)
        return coda
    }

    private func accoda(_ info: [String: Any]) {
        guard let presa = info["presa"] as? String else { return }
        let d = UserDefaults(suiteName: WidgetPlugin.gruppo)
        var coda = d?.stringArray(forKey: Orologio.chiaveCoda) ?? []
        coda.append(presa)
        d?.set(Array(coda.suffix(50)), forKey: Orologio.chiaveCoda)
        DispatchQueue.main.async { self.quandoArrivaPresa?() }
    }

    func session(_ session: WCSession, activationDidCompleteWith activationState: WCSessionActivationState, error: Error?) {
        if activationState == .activated, let u = ultimo { invia(u) }
    }
    func session(_ session: WCSession, didReceiveUserInfo userInfo: [String: Any] = [:]) { accoda(userInfo) }
    func session(_ session: WCSession, didReceiveMessage message: [String: Any]) { accoda(message) }
    func sessionDidBecomeInactive(_ session: WCSession) {}
    func sessionDidDeactivate(_ session: WCSession) { session.activate() }
}
