import Foundation
import Capacitor
import WidgetKit
import WatchConnectivity
import AlarmKit
import AppIntents
import SwiftUI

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

    /// Tasto "Presa" della sveglia (F-13): stessa coda dell'orologio, l'app la svuota all'apertura.
    func accodaPresa(_ presa: String) { accoda(["presa": presa]) }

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

// MARK: - Promemoria come sveglia (F-13)

/// Con iOS 26 (AlarmKit) un promemoria può suonare come la sveglia dell'app Orologio: anche in
/// silenzioso e con la Concentrazione, finché non si tocca "Presa" o "Rimanda".
/// Sta in questo file, e non in uno nuovo, per non cambiare il progetto Xcode.
/// Il testo è sempre anonimo: la sveglia compare a schermo intero anche a telefono bloccato.
/// I dati per "Presa" (dosi e account, JSON di widget.js creaSveglie) viaggiano dentro le App Intent.
@objc(SvegliaPlugin)
public class SvegliaPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "SvegliaPlugin"
    public let jsName = "Sveglia"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "stato", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "chiediPermesso", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "programma", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "svuota", returnType: CAPPluginReturnPromise)
    ]

    @objc func stato(_ call: CAPPluginCall) {
        if #available(iOS 26.0, *) {
            call.resolve(["disponibile": true, "permesso": SveglieDosi.permesso()])
        } else {
            call.resolve(["disponibile": false, "permesso": "nonDisponibile"])
        }
    }

    @objc func chiediPermesso(_ call: CAPPluginCall) {
        guard #available(iOS 26.0, *) else { call.resolve(["permesso": "nonDisponibile"]); return }
        Task { call.resolve(["permesso": await SveglieDosi.chiediPermesso()]) }
    }

    /// Sostituisce tutte le sveglie delle dosi con quelle nuove (le dosi rimandate restano).
    @objc func programma(_ call: CAPPluginCall) {
        guard #available(iOS 26.0, *) else { call.resolve(["programmate": 0]); return }
        let minuti = call.getInt("minutiRimando") ?? 10
        let titolo = call.getString("titolo") ?? "È ora della tua terapia"
        let sveglie: [(Date, String)] = (call.getArray("sveglie", JSObject.self) ?? []).compactMap { o in
            guard let ms = (o["quando"] as? NSNumber)?.doubleValue, let dati = o["dati"] as? String else { return nil }
            return (Date(timeIntervalSince1970: ms / 1000), dati)
        }
        Task {
            guard SveglieDosi.permesso() == "concesso" else { call.resolve(["programmate": 0]); return }
            SveglieDosi.cancella(tranneRimandi: true)
            var n = 0
            for (quando, dati) in sveglie where quando > Date() {
                do {
                    try await SveglieDosi.programma(quando: quando, titolo: titolo, dati: dati, minutiRimando: minuti, rimando: false)
                    n += 1
                } catch { print("Sveglia non programmata: \(error)") }
            }
            call.resolve(["programmate": n])
        }
    }

    @objc func svuota(_ call: CAPPluginCall) {
        if #available(iOS 26.0, *) { SveglieDosi.cancella(tranneRimandi: false) }
        call.resolve()
    }
}

@available(iOS 26.0, *)
struct DoseSveglia: AlarmMetadata {}

@available(iOS 26.0, *)
enum SveglieDosi {
    static let chiaveRimandi = "sveglieRimandate"
    static let colore = Color(red: 0x1F / 255, green: 0x6F / 255, blue: 0x55 / 255)

    static func permesso() -> String {
        switch AlarmManager.shared.authorizationState {
        case .authorized: return "concesso"
        case .denied: return "negato"
        default: return "daChiedere"
        }
    }

    static func chiediPermesso() async -> String {
        _ = try? await AlarmManager.shared.requestAuthorization()
        return permesso()
    }

    /// Le sveglie create da "Rimanda": le ha chieste la persona, una riprogrammazione non le toglie.
    static func rimandi() -> Set<String> {
        Set(UserDefaults.standard.stringArray(forKey: chiaveRimandi) ?? [])
    }

    static func cancella(tranneRimandi: Bool) {
        let ids = ((try? AlarmManager.shared.alarms) ?? []).map { $0.id }
        let tenere = tranneRimandi ? rimandi() : []
        for id in ids where !tenere.contains(id.uuidString) { try? AlarmManager.shared.cancel(id: id) }
        // Teniamo nell'elenco solo i rimandi che non hanno ancora suonato.
        let ancora = tenere.intersection(ids.map { $0.uuidString })
        UserDefaults.standard.set(Array(ancora), forKey: chiaveRimandi)
    }

    static func programma(quando: Date, titolo: String, dati: String, minutiRimando: Int, rimando: Bool) async throws {
        let id = UUID()
        // Il tasto principale (quello che ferma la sveglia) rimanda: chi la spegne senza segnare la dose
        // se la ritrova dopo qualche minuto. "Presa" apre l'app, che segna la dose.
        let rimanda = AlarmButton(text: "Rimanda \(minutiRimando) min", textColor: .white, systemImageName: "zzz")
        let presa = AlarmButton(text: "Presa", textColor: .white, systemImageName: "checkmark")
        let avviso = AlarmPresentation.Alert(title: LocalizedStringResource(stringLiteral: titolo),
                                             stopButton: rimanda, secondaryButton: presa, secondaryButtonBehavior: .custom)
        let attributi = AlarmAttributes<DoseSveglia>(presentation: AlarmPresentation(alert: avviso),
                                                     metadata: DoseSveglia(), tintColor: colore)
        let configurazione = AlarmManager.AlarmConfiguration<DoseSveglia>(
            countdownDuration: nil,
            schedule: .fixed(quando),
            attributes: attributi,
            stopIntent: RimandaDoseIntent(titolo: titolo, dati: dati, minuti: minutiRimando),
            secondaryIntent: PresaDoseIntent(dati: dati),
            sound: .default)
        _ = try await AlarmManager.shared.schedule(id: id, configuration: configurazione)
        if rimando {
            var r = rimandi(); r.insert(id.uuidString)
            UserDefaults.standard.set(Array(r), forKey: chiaveRimandi)
        }
    }
}

/// "Presa" sulla sveglia: mette le dosi nella coda che l'app scrive nel database (come l'orologio) e apre l'app.
@available(iOS 26.0, *)
struct PresaDoseIntent: LiveActivityIntent {
    static let title: LocalizedStringResource = "Segna la dose come presa"
    static let openAppWhenRun: Bool = true
    static let isDiscoverable: Bool = false

    @Parameter(title: "Dosi") var dati: String

    init() {}
    init(dati: String) { self.dati = dati }

    func perform() async throws -> some IntentResult {
        Orologio.shared.accodaPresa(dati)
        return .result()
    }
}

/// "Rimanda" sulla sveglia: la stessa sveglia suona di nuovo tra qualche minuto, senza aprire l'app.
@available(iOS 26.0, *)
struct RimandaDoseIntent: LiveActivityIntent {
    static let title: LocalizedStringResource = "Rimanda la dose"
    static let isDiscoverable: Bool = false

    @Parameter(title: "Titolo") var titolo: String
    @Parameter(title: "Dosi") var dati: String
    @Parameter(title: "Minuti") var minuti: Int

    init() {}
    init(titolo: String, dati: String, minuti: Int) {
        self.titolo = titolo
        self.dati = dati
        self.minuti = minuti
    }

    func perform() async throws -> some IntentResult {
        try? await SveglieDosi.programma(quando: Date().addingTimeInterval(Double(max(1, minuti)) * 60),
                                         titolo: titolo, dati: dati, minutiRimando: minuti, rimando: true)
        return .result()
    }
}
