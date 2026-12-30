import WidgetKit
import SwiftUI

// Complicazione di Cerottino sul quadrante dell'Apple Watch (F-30).
// Legge gli ultimi dati che l'app del Watch ha ricevuto dall'iPhone (widget.js › creaDatiOrologio),
// salvati dall'app nel gruppo condiviso. Mostra solo orari e numeri, MAI i nomi dei farmaci:
// il quadrante è sempre in vista. Toccandola si apre Cerottino sul Watch.

let gruppoOrologio = "group.com.wowak83.farmaciadicasa"
let chiaveOrologio = "datiOrologio"

private let oreDaPrendere: Double = 3   // widget.js › ORE_INDIETRO

private struct DoseC: Decodable { let quando: Double; let giorno: String; let ora: String; let n: Int }
private struct ContoC: Decodable { let previste: Int; let prese: Int }
private struct DatiC: Decodable { let v: Int; let oggi: String; let conto: ContoC; let dosi: [DoseC] }

struct VoceComplicazione: TimelineEntry {
    let date: Date
    /// Prima dose non segnata: la prossima dopo `date` o una delle ultime 3 ore ancora da prendere
    /// (come nell'app del Watch). nil = nessuna nei prossimi giorni ricevuti.
    let prossima: Date?
    var daPrendere: Bool { prossima.map { $0 <= date } ?? false }
    let oraProssima: String
    let domani: Bool
    /// Conto di oggi; nil se i dati non sono di oggi (l'iPhone non li ha ancora aggiornati).
    let fatte: Int?
    let previste: Int?
    let vuoto: Bool
}

struct FornitoreComplicazione: TimelineProvider {
    private func leggi() -> DatiC? {
        guard let s = UserDefaults(suiteName: gruppoOrologio)?.string(forKey: chiaveOrologio),
              let d = s.data(using: .utf8), let x = try? JSONDecoder().decode(DatiC.self, from: d), x.v == 1 else { return nil }
        return x
    }
    private func oggiISO(_ d: Date) -> String {
        let c = Calendar.current.dateComponents([.year, .month, .day], from: d)
        return String(format: "%04d-%02d-%02d", c.year ?? 0, c.month ?? 0, c.day ?? 0)
    }
    private func voce(_ dati: DatiC?, al momento: Date) -> VoceComplicazione {
        guard let dati else { return VoceComplicazione(date: momento, prossima: nil, oraProssima: "", domani: false, fatte: nil, previste: nil, vuoto: true) }
        // L'iPhone manda solo dosi non segnate (comprese quelle delle ultime ore, spostate all'orario del rimando).
        let p = dati.dosi.first { Date(timeIntervalSince1970: $0.quando / 1000) > momento.addingTimeInterval(-oreDaPrendere * 3600) }
        let oggi = oggiISO(momento)
        let diOggi = dati.oggi == oggi && dati.conto.previste > 0
        return VoceComplicazione(date: momento, prossima: p.map { Date(timeIntervalSince1970: $0.quando / 1000) },
                                 oraProssima: p?.ora ?? "", domani: p.map { $0.giorno > oggi } ?? false,
                                 fatte: diOggi ? min(dati.conto.prese, dati.conto.previste) : nil,
                                 previste: diOggi ? dati.conto.previste : nil, vuoto: false)
    }

    func placeholder(in context: Context) -> VoceComplicazione {
        VoceComplicazione(date: .now, prossima: .now.addingTimeInterval(3600), oraProssima: "20:00", domani: false, fatte: 1, previste: 2, vuoto: false)
    }
    func getSnapshot(in context: Context, completion: @escaping (VoceComplicazione) -> Void) {
        completion(context.isPreview ? placeholder(in: context) : voce(leggi(), al: .now))
    }
    // Una voce adesso e una subito dopo ogni dose in arrivo (così "prossima" avanza da sola),
    // più la mezzanotte (il conto di ieri non vale più). L'app del Watch chiede di ricaricare a ogni dato nuovo.
    func getTimeline(in context: Context, completion: @escaping (Timeline<VoceComplicazione>) -> Void) {
        let dati = leggi(), adesso = Date.now
        var momenti: [Date] = [adesso]
        for d in dati?.dosi ?? [] {
            let t = Date(timeIntervalSince1970: d.quando / 1000).addingTimeInterval(60)
            if t > adesso { momenti.append(t) }
            let fine = Date(timeIntervalSince1970: d.quando / 1000).addingTimeInterval(oreDaPrendere * 3600)
            if fine > adesso { momenti.append(fine) }   // smette di essere "da prendere"
            if momenti.count >= 24 { break }
        }
        if let mezzanotte = Calendar.current.nextDate(after: adesso, matching: DateComponents(hour: 0, minute: 0), matchingPolicy: .nextTime) {
            momenti.append(mezzanotte)
        }
        momenti = Array(Set(momenti)).sorted()
        let voci = momenti.map { voce(dati, al: $0) }
        completion(Timeline(entries: voci, policy: .after(momenti.last ?? adesso.addingTimeInterval(3600))))
    }
}

private let verde = Color(red: 0.12, green: 0.44, blue: 0.33)

struct VistaComplicazione: View {
    @Environment(\.widgetFamily) private var famiglia
    let voce: VoceComplicazione

    private var testoProssima: String {
        if voce.vuoto { return "Apri Cerottino" }
        guard voce.prossima != nil else { return "Nessuna dose" }
        if voce.daPrendere { return "Da prendere \(voce.oraProssima)" }
        return voce.domani ? "Domani \(voce.oraProssima)" : voce.oraProssima
    }

    var body: some View {
        switch famiglia {
        case .accessoryCircular:
            if let f = voce.fatte, let p = voce.previste {
                Gauge(value: Double(f), in: 0...Double(max(p, 1))) {
                    Image(systemName: "bandage.fill")
                } currentValueLabel: { Text("\(f)/\(p)") }
                .gaugeStyle(.accessoryCircularCapacity).tint(verde)
            } else {
                ZStack { AccessoryWidgetBackground(); Image(systemName: "bandage.fill").font(.title3) }
            }
        case .accessoryCorner:
            Image(systemName: "bandage.fill").font(.title3)
                .widgetLabel { Text(voce.vuoto || voce.prossima == nil ? "Cerottino" : testoProssima) }
        case .accessoryInline:
            Label(voce.vuoto || voce.prossima == nil ? "Cerottino" : voce.daPrendere ? testoProssima : "Prossima dose \(testoProssima)", systemImage: "bandage.fill")
        default:   // .accessoryRectangular
            VStack(alignment: .leading, spacing: 2) {
                Label("Cerottino", systemImage: "bandage.fill").font(.headline).widgetAccentable()
                Text(voce.prossima == nil || voce.vuoto || voce.daPrendere ? testoProssima : "Prossima: \(testoProssima)")
                if let f = voce.fatte, let p = voce.previste { Text("Oggi \(f) di \(p)").foregroundStyle(.secondary) }
            }
            .frame(maxWidth: .infinity, alignment: .leading)
        }
    }
}

@main
struct CerottinoComplicazione: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "CerottinoComplicazione", provider: FornitoreComplicazione()) { voce in
            VistaComplicazione(voce: voce).containerBackground(.clear, for: .widget)
        }
        .configurationDisplayName("Cerottino")
        .description("Prossima dose e dosi di oggi, senza nomi di farmaci.")
        .supportedFamilies([.accessoryCircular, .accessoryRectangular, .accessoryInline, .accessoryCorner])
    }
}
