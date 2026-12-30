import Foundation
import Capacitor
import WidgetKit
import WatchConnectivity
import AlarmKit
import AppIntents
import SwiftUI
import EventKit
import EventKitUI
import Contacts
import ContactsUI
import Vision
import UserNotifications
#if canImport(FoundationModels)
import FoundationModels
#endif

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
    static let chiaveDati = "datiOrologio"
    var quandoArrivaPresa: (() -> Void)?
    /// Ultimi dati per l'orologio, salvati anche nell'App Group: così si possono rimandare quando
    /// l'orologio si collega, quando l'app dell'orologio viene installata o quando li chiede (BUG-52),
    /// anche se l'app sull'iPhone non ha ancora ricalcolato i promemoria.
    private var ultimo: String? {
        get { UserDefaults(suiteName: WidgetPlugin.gruppo)?.string(forKey: Orologio.chiaveDati) }
        set { UserDefaults(suiteName: WidgetPlugin.gruppo)?.set(newValue, forKey: Orologio.chiaveDati) }
    }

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
        // Visibile in Console.app (filtro "Cerottino Presa") per capire se il tocco sul Watch è arrivato.
        NSLog("Cerottino Presa ricevuta dall'orologio o dalla sveglia")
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
    /// L'orologio appena aperto chiede i dati: rispondiamo con gli ultimi salvati.
    func session(_ session: WCSession, didReceiveMessage message: [String: Any], replyHandler: @escaping ([String: Any]) -> Void) {
        if message["chiedi"] != nil { replyHandler(["dati": ultimo ?? "", "t": Date().timeIntervalSince1970]); return }
        accoda(message)
        replyHandler([:])
    }
    /// App dell'orologio installata (o orologio abbinato) dopo l'ultimo invio: si rimandano i dati.
    func sessionWatchStateDidChange(_ session: WCSession) {
        if let u = ultimo, !u.isEmpty { invia(u) }
    }
    func sessionDidBecomeInactive(_ session: WCSession) {}
    func sessionDidDeactivate(_ session: WCSession) { session.activate() }
}

// MARK: - Promemoria come sveglia (F-13)

/// Con iOS 26 (AlarmKit) un promemoria può suonare come la sveglia dell'app Orologio: anche in
/// silenzioso e con la Concentrazione, finché non si tocca "Rimanda" o "Spegni".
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
        CAPPluginMethod(name: "rimanda", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "annulla", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "tenute", returnType: CAPPluginReturnPromise),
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
            SveglieDosi.cancella(tranneAttive: true)
            var n = 0
            var fatte: [Double] = []   // orari (ms) delle sveglie riuscite: le altre dosi avranno la notifica
            for (quando, dati) in sveglie where quando > Date() {
                do {
                    try await SveglieDosi.programma(quando: quando, titolo: titolo, dati: dati, minutiRimando: minuti)
                    n += 1
                    fatte.append((quando.timeIntervalSince1970 * 1000).rounded())
                } catch { print("Sveglia non programmata: \(error)") }
            }
            call.resolve(["programmate": n, "fatte": fatte])
        }
    }

    /// "Non ancora" dopo "Spegni": una sveglia sola tra `minuti` minuti, con gli stessi dati. Resta anche
    /// quando l'app riprogramma le sveglie (vedi `SveglieDosi.rimandate`).
    @objc func rimanda(_ call: CAPPluginCall) {
        guard #available(iOS 26.0, *) else { call.resolve(["ok": false]); return }
        let minuti = call.getInt("minuti") ?? 10
        let titolo = call.getString("titolo") ?? "È ora della tua terapia"
        guard let dati = call.getString("dati") else { call.reject("dati mancanti"); return }
        Task {
            guard SveglieDosi.permesso() == "concesso" else { call.resolve(["ok": false]); return }
            do {
                let quando = Date().addingTimeInterval(TimeInterval(max(1, minuti) * 60))
                // Come il "Rimanda" di iOS: parte subito il conto alla rovescia, visibile sul blocco schermo.
                let id = try await SveglieDosi.programma(quando: quando, titolo: titolo, dati: dati, minutiRimando: minuti, contoSubito: true)
                SveglieDosi.segnaRimandata(id, quando: quando)
                SveglieDosi.riserva(id.uuidString, tra: quando.timeIntervalSinceNow)
                call.resolve(["ok": true, "id": id.uuidString])
            } catch {
                print("Sveglia rimandata non programmata: \(error)")
                call.resolve(["ok": false])
            }
        }
    }

    /// Toglie una sveglia rimandata (la dose è stata segnata nel frattempo, BUG-58).
    @objc func annulla(_ call: CAPPluginCall) {
        guard #available(iOS 26.0, *), let s = call.getString("id"), let id = UUID(uuidString: s) else { call.resolve(); return }
        try? AlarmManager.shared.cancel(id: id)
        SveglieDosi.togliRiserva(s)
        var tutte = UserDefaults.standard.dictionary(forKey: SveglieDosi.chiaveRimandate) as? [String: Double] ?? [:]
        tutte.removeValue(forKey: s)
        UserDefaults.standard.set(tutte, forKey: SveglieDosi.chiaveRimandate)
        SveglieDosi.dimenticaDati([s])
        call.resolve()
    }

    /// Sveglie che una riprogrammazione non tocca (suonano, rimandate col tasto di iOS o con "Non ancora"),
    /// con le loro dosi: l'app toglie quelle di terapie o farmaci eliminati nel frattempo.
    @objc func tenute(_ call: CAPPluginCall) {
        guard #available(iOS 26.0, *) else { call.resolve(["sveglie": []]); return }
        let tenute = SveglieDosi.rimandate(), dati = SveglieDosi.datiSveglie()
        var out: [[String: Any]] = []
        for a in (try? AlarmManager.shared.alarms) ?? [] where a.state != .scheduled || tenute.contains(a.id.uuidString) {
            if let d = dati[a.id.uuidString] { out.append(["id": a.id.uuidString, "dati": d]) }
        }
        call.resolve(["sveglie": out])
    }

    @objc func svuota(_ call: CAPPluginCall) {
        if #available(iOS 26.0, *) { SveglieDosi.cancella(tranneAttive: false) }
        call.resolve()
    }
}

@available(iOS 26.0, *)
struct DoseSveglia: AlarmMetadata {}

@available(iOS 26.0, *)
enum SveglieDosi {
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

    /// Toglie le sveglie programmate. Con `tranneAttive` restano quelle che stanno suonando o sono state
    /// rimandate (conto alla rovescia o pausa): le ha chieste la persona, una riprogrammazione non le tocca.
    /// Anche le sveglie di "Non ancora" (rimandate a mano) restano con `tranneAttive`.
    static func cancella(tranneAttive: Bool) {
        let tenute = tranneAttive ? rimandate() : []
        for a in (try? AlarmManager.shared.alarms) ?? [] {
            if tranneAttive, a.state != .scheduled || tenute.contains(a.id.uuidString) { continue }
            try? AlarmManager.shared.cancel(id: a.id)
        }
        if !tranneAttive { UserDefaults.standard.removeObject(forKey: chiaveRimandate); togliRiserve() }
        // Dati delle sveglie che non esistono più: via.
        let vive = Set(((try? AlarmManager.shared.alarms) ?? []).map { $0.id.uuidString })
        let dati = datiSveglie()
        dimenticaDati(dati.keys.filter { !vive.contains($0) })
    }

    /// Dosi (JSON di creaSveglie) di ogni sveglia programmata, per id: AlarmKit non le restituisce.
    static let chiaveDati = "sveglieDati"
    static func datiSveglie() -> [String: String] {
        UserDefaults.standard.dictionary(forKey: chiaveDati) as? [String: String] ?? [:]
    }
    static func ricordaDati(_ id: UUID, _ dati: String) {
        var tutte = datiSveglie()
        tutte[id.uuidString] = dati
        UserDefaults.standard.set(tutte, forKey: chiaveDati)
    }
    static func dimenticaDati(_ ids: [String]) {
        guard !ids.isEmpty else { return }
        var tutte = datiSveglie()
        ids.forEach { tutte.removeValue(forKey: $0) }
        UserDefaults.standard.set(tutte, forKey: chiaveDati)
    }

    static let chiaveRimandate = "sveglieRimandate"

    /// Id delle sveglie rimandate a mano che devono ancora suonare (le passate si dimenticano).
    static func rimandate() -> Set<String> {
        let tutte = UserDefaults.standard.dictionary(forKey: chiaveRimandate) as? [String: Double] ?? [:]
        let adesso = Date().timeIntervalSince1970
        let vive = tutte.filter { $0.value > adesso - 3600 }
        if vive.count != tutte.count { UserDefaults.standard.set(vive, forKey: chiaveRimandate) }
        return Set(vive.keys)
    }

    // BUG-60: su iOS 26, con l'iPhone bloccato, una sveglia rimandata a volte suona solo quando si sblocca
    // il telefono (limite di AlarmKit segnalato anche da altri sviluppatori). Per non perdere la dose, a ogni
    // rimando programmiamo una notifica di riserva 1 minuto dopo la fine del conto alla rovescia. Anonima come
    // le altre. Si toglie quando la persona tocca "Spegni" o l'app segna la dose (annulla).
    static let prefissoRiserva = "riserva-"
    static func riserva(_ sveglia: String, tra secondi: TimeInterval) {
        let c = UNMutableNotificationContent()
        c.title = "Cerottino"
        c.body = "È ora della tua terapia. Apri l'app per i dettagli."
        c.sound = .default
        c.interruptionLevel = .timeSensitive
        let quando = UNTimeIntervalNotificationTrigger(timeInterval: max(60, secondi + 60), repeats: false)
        UNUserNotificationCenter.current().add(UNNotificationRequest(identifier: prefissoRiserva + sveglia, content: c, trigger: quando))
    }
    static func togliRiserva(_ sveglia: String) {
        UNUserNotificationCenter.current().removePendingNotificationRequests(withIdentifiers: [prefissoRiserva + sveglia])
    }
    static func togliRiserve() {
        UNUserNotificationCenter.current().getPendingNotificationRequests { r in
            let ids = r.map(\.identifier).filter { $0.hasPrefix(prefissoRiserva) }
            UNUserNotificationCenter.current().removePendingNotificationRequests(withIdentifiers: ids)
        }
    }

    static func segnaRimandata(_ id: UUID, quando: Date) {
        var tutte = UserDefaults.standard.dictionary(forKey: chiaveRimandate) as? [String: Double] ?? [:]
        tutte[id.uuidString] = quando.timeIntervalSince1970
        UserDefaults.standard.set(tutte, forKey: chiaveRimandate)
    }

    /// Aggiunge "chiedi": true al JSON {voci, u}: presaDaOrologio chiede conferma prima di segnare.
    static func conConferma(_ dati: String) -> String {
        guard var o = (try? JSONSerialization.jsonObject(with: Data(dati.utf8))) as? [String: Any] else { return dati }
        o["chiedi"] = true
        guard let d = try? JSONSerialization.data(withJSONObject: o) else { return dati }
        return String(decoding: d, as: UTF8.self)
    }

    @discardableResult
    static func programma(quando: Date, titolo: String, dati: String, minutiRimando: Int, contoSubito: Bool = false) async throws -> UUID {
        let id = UUID()
        // "Rimanda" è il tasto di iOS per posticipare: la sveglia risuona dopo `minutiRimando` minuti e nel
        // frattempo il conto alla rovescia compare sul blocco schermo (Live Activity nel widget, SvegliaLiveActivity).
        // "Spegni" (il nome lo decide iOS) apre l'app, che chiede se la dose è stata presa.
        let rimanda = AlarmButton(text: "Rimanda", textColor: .white, systemImageName: "zzz")
        let spegni = AlarmButton(text: "Spegni", textColor: .white, systemImageName: "checkmark")
        let avviso = AlarmPresentation.Alert(title: LocalizedStringResource(stringLiteral: titolo),
                                             stopButton: spegni, secondaryButton: rimanda, secondaryButtonBehavior: .countdown)
        let conto = AlarmPresentation.Countdown(title: "Promemoria rimandato",
                                                pauseButton: AlarmButton(text: "Pausa", textColor: .white, systemImageName: "pause.fill"))
        let pausa = AlarmPresentation.Paused(title: "Promemoria in pausa",
                                             resumeButton: AlarmButton(text: "Riprendi", textColor: .white, systemImageName: "play.fill"))
        let attributi = AlarmAttributes<DoseSveglia>(presentation: AlarmPresentation(alert: avviso, countdown: conto, paused: pausa),
                                                     metadata: DoseSveglia(), tintColor: colore)
        let configurazione = AlarmManager.AlarmConfiguration<DoseSveglia>(
            // contoSubito: nessun orario, la sveglia parte col conto alla rovescia (preAlert) e suona alla fine.
            countdownDuration: Alarm.CountdownDuration(preAlert: contoSubito ? max(60, quando.timeIntervalSinceNow) : nil,
                                                       postAlert: TimeInterval(max(1, minutiRimando) * 60)),
            schedule: contoSubito ? nil : .fixed(quando),
            attributes: attributi,
            stopIntent: PresaDoseIntent(dati: dati, sveglia: id.uuidString),
            // Il "Rimanda" di iOS: avvia il conto alla rovescia e programma la notifica di riserva (BUG-60).
            secondaryIntent: RimandaSvegliaIntent(sveglia: id.uuidString, minuti: max(1, minutiRimando)),
            sound: .default)
        _ = try await AlarmManager.shared.schedule(id: id, configuration: configurazione)
        ricordaDati(id, dati)
        return id
    }
}

/// "Spegni" sulla sveglia: apre l'app e mette le dosi in coda (come l'orologio) con la richiesta di conferma:
/// l'app chiede "Hai preso la dose?" e solo con un sì la segna.
@available(iOS 26.0, *)
struct PresaDoseIntent: LiveActivityIntent {
    static let title: LocalizedStringResource = "Conferma la dose"
    static let openAppWhenRun: Bool = true
    static let isDiscoverable: Bool = false

    @Parameter(title: "Dosi") var dati: String
    @Parameter(title: "Sveglia") var sveglia: String?

    init() {}
    init(dati: String, sveglia: String? = nil) { self.dati = dati; self.sveglia = sveglia }

    func perform() async throws -> some IntentResult {
        if let sveglia { SveglieDosi.togliRiserva(sveglia) }   // la struct è già solo iOS 26
        Orologio.shared.accodaPresa(SveglieDosi.conConferma(dati))
        return .result()
    }
}

/// Tasto "Rimanda" della sveglia: fa partire il conto alla rovescia (come farebbe iOS da solo) e programma
/// una notifica di riserva per quando dovrebbe risuonare (BUG-60). Gira in background, senza aprire l'app.
@available(iOS 26.0, *)
struct RimandaSvegliaIntent: LiveActivityIntent {
    static let title: LocalizedStringResource = "Rimanda la dose"
    static let openAppWhenRun: Bool = false
    static let isDiscoverable: Bool = false

    @Parameter(title: "Sveglia") var sveglia: String
    @Parameter(title: "Minuti") var minuti: Int

    init() {}
    init(sveglia: String, minuti: Int) { self.sveglia = sveglia; self.minuti = minuti }

    func perform() async throws -> some IntentResult {
        if let id = UUID(uuidString: sveglia) { try? AlarmManager.shared.countdown(id: id) }
        SveglieDosi.riserva(sveglia, tra: TimeInterval(max(1, minuti) * 60))
        return .result()
    }
}

// MARK: - Agenda: "Aggiungi al calendario" (F-12)

/// Apre la schermata di sistema per creare un evento, già compilata: la persona controlla e tocca
/// "Aggiungi". Da iOS 17 questa schermata non chiede alcun permesso sul calendario (l'app non legge
/// né vede gli eventi). Prima di iOS 17 risponde "nonDisponibile" e l'app offre il file .ics.
/// Sta in questo file per non cambiare il progetto Xcode.
@objc(CalendarioPlugin)
public class CalendarioPlugin: CAPPlugin, CAPBridgedPlugin, EKEventEditViewDelegate {
    public let identifier = "CalendarioPlugin"
    public let jsName = "Calendario"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "aggiungi", returnType: CAPPluginReturnPromise)
    ]
    private let archivio = EKEventStore()
    private var chiamata: CAPPluginCall?

    @objc func aggiungi(_ call: CAPPluginCall) {
        guard #available(iOS 17.0, *) else { call.resolve(["esito": "nonDisponibile"]); return }
        guard let inizio = call.getDouble("inizio"), let fine = call.getDouble("fine") else {
            call.reject("Data mancante"); return
        }
        DispatchQueue.main.async { [weak self] in
            guard let self = self, let vc = self.bridge?.viewController else { call.resolve(["esito": "nonDisponibile"]); return }
            let evento = EKEvent(eventStore: self.archivio)
            evento.title = call.getString("titolo") ?? "Appuntamento"
            evento.startDate = Date(timeIntervalSince1970: inizio / 1000)
            evento.endDate = Date(timeIntervalSince1970: fine / 1000)
            evento.isAllDay = call.getBool("tuttoIlGiorno") ?? false
            if let luogo = call.getString("luogo"), !luogo.isEmpty { evento.location = luogo }
            if let note = call.getString("note"), !note.isEmpty { evento.notes = note }
            let editor = EKEventEditViewController()
            editor.eventStore = self.archivio
            editor.event = evento
            editor.editViewDelegate = self
            self.chiamata?.resolve(["esito": "annullato"])
            self.chiamata = call
            vc.present(editor, animated: true)
        }
    }

    public func eventEditViewController(_ controller: EKEventEditViewController, didCompleteWith action: EKEventEditViewAction) {
        controller.dismiss(animated: true)
        chiamata?.resolve(["esito": action == .saved ? "aggiunto" : "annullato"])
        chiamata = nil
    }
}

// MARK: - Lettura sul telefono (F-16)

/// Riconosce il testo di una foto (Vision) e, dove c'è Apple Intelligence, chiede al modello sul
/// telefono di estrarre i campi in JSON. Niente esce dal telefono. L'app usa il risultato solo per
/// precompilare i moduli: la persona controlla e salva. Sta in questo file per non cambiare il progetto Xcode.
@objc(LettorePlugin)
public class LettorePlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "LettorePlugin"
    public let jsName = "Lettore"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "testoDaImmagine", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "estrai", returnType: CAPPluginReturnPromise)
    ]

    /// immagine: JPEG o PNG in base64 (già girata dall'app). Risponde { testo } con una riga per riga letta.
    @objc func testoDaImmagine(_ call: CAPPluginCall) {
        guard let b64 = call.getString("immagine"), let dati = Data(base64Encoded: b64),
              let foto = UIImage(data: dati), let cg = foto.cgImage else {
            call.reject("Immagine non valida"); return
        }
        let richiesta = VNRecognizeTextRequest { req, errore in
            if let errore = errore { call.reject(errore.localizedDescription); return }
            let righe = (req.results as? [VNRecognizedTextObservation] ?? []).compactMap { $0.topCandidates(1).first?.string }
            call.resolve(["testo": righe.joined(separator: "\n")])
        }
        richiesta.recognitionLevel = .accurate
        richiesta.usesLanguageCorrection = true
        richiesta.recognitionLanguages = ["it-IT", "en-US"]
        DispatchQueue.global(qos: .userInitiated).async {
            do { try VNImageRequestHandler(cgImage: cg, options: [:]).perform([richiesta]) }
            catch { call.reject(error.localizedDescription) }
        }
    }

    /// istruzioni + testo al modello di Apple Intelligence sul telefono. Risponde { esito: "ok", risposta }
    /// oppure { esito: "nonDisponibile" } (iPhone senza Apple Intelligence, spenta, o iOS prima del 26).
    @objc func estrai(_ call: CAPPluginCall) {
        #if canImport(FoundationModels)
        if #available(iOS 26.0, *) {
            guard case .available = SystemLanguageModel.default.availability else {
                call.resolve(["esito": "nonDisponibile"]); return
            }
            let richiesta = (call.getString("istruzioni") ?? "") + "\n\nTesto:\n" + String((call.getString("testo") ?? "").prefix(6000))
            Task {
                do {
                    let sessione = LanguageModelSession()
                    let risposta = try await sessione.respond(to: richiesta)
                    call.resolve(["esito": "ok", "risposta": risposta.content])
                } catch {
                    call.resolve(["esito": "errore", "messaggio": error.localizedDescription])
                }
            }
            return
        }
        #endif
        call.resolve(["esito": "nonDisponibile"])
    }
}

// MARK: - Rubrica (F-27)

/// "Dalla rubrica" nei Contatti: apre il selettore di sistema e restituisce solo il contatto scelto
/// (nome, telefoni, email, indirizzo). Il selettore non chiede il permesso sulla rubrica e l'app non
/// vede gli altri contatti. Sta in questo file per non cambiare il progetto Xcode.
@objc(RubricaPlugin)
public class RubricaPlugin: CAPPlugin, CAPBridgedPlugin, CNContactPickerDelegate {
    public let identifier = "RubricaPlugin"
    public let jsName = "Rubrica"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "scegli", returnType: CAPPluginReturnPromise)
    ]
    private var chiamata: CAPPluginCall?

    @objc func scegli(_ call: CAPPluginCall) {
        DispatchQueue.main.async { [weak self] in
            guard let self = self, let vc = self.bridge?.viewController else { call.resolve(["esito": "nonDisponibile"]); return }
            let picker = CNContactPickerViewController()
            picker.delegate = self
            picker.displayedPropertyKeys = [CNContactPhoneNumbersKey, CNContactEmailAddressesKey, CNContactPostalAddressesKey]
            self.chiamata?.resolve(["esito": "annullato"])
            self.chiamata = call
            vc.present(picker, animated: true)
        }
    }

    public func contactPickerDidCancel(_ picker: CNContactPickerViewController) {
        chiamata?.resolve(["esito": "annullato"])
        chiamata = nil
    }

    public func contactPicker(_ picker: CNContactPickerViewController, didSelect contatto: CNContact) {
        // Si legge solo ciò che il selettore ha caricato (una chiave mancante farebbe chiudere l'app).
        let ha = { (k: String) in contatto.isKeyAvailable(k) }
        let nome = [ha(CNContactNamePrefixKey) ? contatto.namePrefix : "", ha(CNContactGivenNameKey) ? contatto.givenName : "",
                    ha(CNContactFamilyNameKey) ? contatto.familyName : ""]
            .filter { !$0.isEmpty }.joined(separator: " ")
        let mobili: Set<String> = [CNLabelPhoneNumberMobile, CNLabelPhoneNumberiPhone]
        let telefoni: [[String: Any]] = (ha(CNContactPhoneNumbersKey) ? contatto.phoneNumbers : []).map { t in
            ["numero": t.value.stringValue, "mobile": mobili.contains(t.label ?? "")]
        }
        let email = (ha(CNContactEmailAddressesKey) ? contatto.emailAddresses : []).map { String($0.value) }
        let organizzazione = ha(CNContactOrganizationNameKey) ? contatto.organizationName : ""
        var indirizzo = ""
        if ha(CNContactPostalAddressesKey), let a = contatto.postalAddresses.first?.value {
            indirizzo = [a.street, [a.postalCode, a.city].filter { !$0.isEmpty }.joined(separator: " ")]
                .filter { !$0.isEmpty }.joined(separator: ", ")
        }
        chiamata?.resolve(["esito": "scelto", "nome": nome, "organizzazione": organizzazione,
                           "telefoni": telefoni, "email": email, "indirizzo": indirizzo])
        chiamata = nil
    }
}
