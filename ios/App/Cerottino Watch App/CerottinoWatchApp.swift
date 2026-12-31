import SwiftUI
import Combine
import WatchConnectivity
import WidgetKit

// App per Apple Watch (F-05, fase 2).
// L'iPhone manda le dosi (widget.js › creaDatiOrologio) con WatchConnectivity; qui le mostriamo
// e il tasto "Presa" rimanda all'iPhone le stesse "voci" delle notifiche, che l'app segna nel database.
// L'orologio non legge il database e non ha account: senza iPhone mostra l'ultima lista ricevuta.
// Riservatezza: i nomi dei farmaci arrivano solo se sull'iPhone sono attive le notifiche con i dettagli.

struct Voce: Codable, Hashable { let o, p, t, g, c: String }
struct Dose: Codable, Hashable, Identifiable {
    let quando: Double; let giorno: String; let ora: String; let n: Int
    let segnabile: Bool; let voci: [Voce]; let nomi: [String]?
    var id: Double { quando }
    var data: Date { Date(timeIntervalSince1970: quando / 1000) }
}
struct Presa: Codable { let voci: [Voce]; let u: String }
struct Conto: Codable { let previste: Int; let prese: Int }
struct DatiOrologio: Codable {
    let v: Int; let aggiornato: Double; let u: String; let dettagli: Bool
    let oggi: String; let conto: Conto; let dosi: [Dose]
}

final class Modello: NSObject, ObservableObject, WCSessionDelegate {
    @Published var dati: DatiOrologio?
    /// Dosi segnate dal polso e non ancora confermate dall'iPhone (spariscono al prossimo aggiornamento).
    @Published var segnate: Set<Double> = []
    private let chiave = "datiOrologio"

    /// Solo per i test automatici (ios/App/CerottinoWatchUITests, XCUITest): dati finti passati all'avvio, niente iPhone.
    private var prova = false

    override init() {
        super.init()
        #if DEBUG
        if let s = ProcessInfo.processInfo.environment["CEROTTINO_DATI_PROVA"] { prova = true; leggi(s); return }
        #endif
        if let s = UserDefaults.standard.string(forKey: chiave) { leggi(s) }
        if WCSession.isSupported() { WCSession.default.delegate = self; WCSession.default.activate() }
    }

    private func leggi(_ s: String) {
        guard !s.isEmpty, let d = s.data(using: .utf8),
              let x = try? JSONDecoder().decode(DatiOrologio.self, from: d), x.v == 1 else { dati = nil; return }
        dati = x
        segnate = segnate.filter { q in x.dosi.contains { $0.quando == q } }
    }

    private func ricevi(_ ctx: [String: Any]) {
        guard let s = ctx["dati"] as? String else { return }
        DispatchQueue.main.async {
            UserDefaults.standard.set(s, forKey: self.chiave)
            self.leggi(s)
            // Complicazione sul quadrante (F-30): legge gli stessi dati dal gruppo condiviso.
            // Senza App Group sul target (vedi WATCH.md) suiteName è nil e la complicazione mostra "Apri Cerottino".
            UserDefaults(suiteName: "group.com.wowak83.farmaciadicasa")?.set(s, forKey: self.chiave)
            WidgetCenter.shared.reloadAllTimelines()
        }
    }

    func segna(_ dose: Dose) {
        // {"voci":[...],"u":"..."}: le stesse voci che l'app passa ad azioneNotifica.
        guard let dati, dose.segnabile,
              let j = try? JSONEncoder().encode(Presa(voci: dose.voci, u: dati.u)),
              let corpo = String(data: j, encoding: .utf8) else { return }
        // Con l'iPhone raggiungibile sendMessage arriva subito (con Cerottino aperta la dose si segna in
        // un attimo); transferUserInfo invece può metterci minuti, iOS lo consegna "appena possibile".
        // Se l'iPhone è lontano o il messaggio fallisce si ripiega su transferUserInfo, che arriva comunque.
        if !prova {
            let s = WCSession.default
            if s.activationState == .activated && s.isReachable {
                s.sendMessage(["presa": corpo], replyHandler: { _ in }, errorHandler: { e in
                    NSLog("Cerottino Presa: messaggio non consegnato (\(e.localizedDescription)), riprovo in coda")
                    WCSession.default.transferUserInfo(["presa": corpo])
                })
            } else {
                s.transferUserInfo(["presa": corpo])
            }
        }
        segnate.insert(dose.quando)
    }

    // Dosi da mostrare: quelle delle ultime 3 ore non segnate e le prossime.
    func visibili(_ adesso: Date) -> [Dose] {
        guard let dati else { return [] }
        let dal = adesso.addingTimeInterval(-3 * 3600)
        return dati.dosi.filter { $0.data >= dal && !segnate.contains($0.quando) }
    }

    func session(_ session: WCSession, activationDidCompleteWith activationState: WCSessionActivationState, error: Error?) {
        let ctx = session.receivedApplicationContext
        if !ctx.isEmpty { ricevi(ctx) }
        chiediDati()
    }
    /// Chiede all'iPhone gli ultimi dati (BUG-52): senza, l'orologio restava su "Apri Cerottino
    /// sull'iPhone" finché l'app non ricalcolava i promemoria.
    func chiediDati() {
        let s = WCSession.default
        guard s.activationState == .activated, s.isReachable else { return }
        s.sendMessage(["chiedi": 1], replyHandler: { [weak self] r in self?.ricevi(r) }, errorHandler: nil)
    }
    func sessionReachabilityDidChange(_ session: WCSession) { if session.isReachable { chiediDati() } }
    func session(_ session: WCSession, didReceiveApplicationContext applicationContext: [String: Any]) { ricevi(applicationContext) }
}

@main
struct CerottinoWatchApp: App {
    @StateObject private var modello = Modello()
    var body: some Scene {
        WindowGroup { ListaDosi().environmentObject(modello) }
    }
}

struct ListaDosi: View {
    @EnvironmentObject var modello: Modello
    private let verde = Color(red: 0.12, green: 0.44, blue: 0.33)

    var body: some View {
        TimelineView(.periodic(from: .now, by: 60)) { ctx in
            let adesso = ctx.date
            NavigationStack {
                if let dati = modello.dati {
                    let dosi = modello.visibili(adesso)
                    List {
                        Section {
                            let dalPolso = dati.dosi.filter { $0.giorno == dati.oggi && modello.segnate.contains($0.quando) }.reduce(0) { $0 + $1.n }
                            let fatte = min(dati.conto.prese + dalPolso, dati.conto.previste)
                            if dati.oggi == oggiISO(adesso) && dati.conto.previste > 0 {
                                Gauge(value: Double(fatte), in: 0...Double(dati.conto.previste)) {
                                    Text("Oggi")
                                } currentValueLabel: { Text("\(fatte) di \(dati.conto.previste)") }
                                .gaugeStyle(.accessoryLinearCapacity).tint(verde)
                            }
                        }
                        if dosi.isEmpty {
                            Text("Nessuna dose in programma").foregroundStyle(.secondary)
                        }
                        ForEach(dosi) { d in riga(d, adesso: adesso, oggi: oggiISO(adesso)) }
                    }
                    .navigationTitle("Cerottino")
                } else {
                    VStack(spacing: 8) {
                        Image(systemName: "pills").font(.title2).foregroundStyle(verde)
                        Text("Apri Cerottino sull'iPhone per vedere le prossime dosi")
                            .font(.footnote).multilineTextAlignment(.center)
                    }.padding()
                }
            }
        }
    }

    @ViewBuilder func riga(_ d: Dose, adesso: Date, oggi: String) -> some View {
        let passata = d.data <= adesso
        VStack(alignment: .leading, spacing: 4) {
            HStack {
                Text(d.giorno == oggi ? d.ora : (d.giorno < oggi ? "Ieri \(d.ora)" : "Domani \(d.ora)")).font(.headline)
                    .foregroundStyle(passata ? .orange : .primary)
                Spacer()
                Text(d.n == 1 ? "1 dose" : "\(d.n) dosi").font(.footnote).foregroundStyle(.secondary)
            }
            if let nomi = d.nomi, !nomi.isEmpty {
                Text(nomi.joined(separator: ", ")).font(.footnote).lineLimit(2)
            }
            // Il tasto c'è per le dosi già passate e per quelle entro 30 minuti.
            if d.segnabile && d.data.timeIntervalSince(adesso) < 30 * 60 {
                Button { modello.segna(d) } label: { Label("Presa", systemImage: "checkmark") }
                    .tint(verde)
            }
        }.padding(.vertical, 2)
        // Ora, nomi e tasto restano elementi distinti per VoiceOver e per i test (XCUITest li cerca uno per uno).
        .accessibilityElement(children: .contain)
    }

    private func oggiISO(_ d: Date) -> String {
        let c = Calendar.current.dateComponents([.year, .month, .day], from: d)
        return String(format: "%04d-%02d-%02d", c.year ?? 0, c.month ?? 0, c.day ?? 0)
    }
}
