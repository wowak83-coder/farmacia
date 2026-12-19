import WidgetKit
import SwiftUI

// Widget di Cerottino (F-05): la prossima dose e quante dosi di oggi sono state segnate.
// Legge i dati che l'app salva nell'App Group (WidgetPlugin.swift, preparati da widget.js):
// il widget non ha accesso al database e non conosce nulla oltre a questi dati.
// Riservatezza: i nomi dei farmaci arrivano solo se la persona ha scelto le notifiche con i dettagli,
// e sul blocco schermo non li mostriamo mai.

let gruppoApp = "group.com.wowak83.farmaciadicasa"
let chiaveDati = "datiWidget"
let verdeCerottino = Color(red: 0x1F / 255, green: 0x6F / 255, blue: 0x55 / 255)

struct OrarioDose: Codable, Hashable {
    let quando: Double   // millisecondi, come Date.getTime() in JavaScript
    let giorno: String   // AAAA-MM-GG
    let ora: String      // HH:MM
    let n: Int           // quante dosi a quell'ora
    let nomi: [String]?  // solo con le notifiche con i dettagli
}

struct ContoGiorno: Codable, Hashable {
    let previste: Int
    let prese: Int
}

struct DatiWidget: Codable {
    let v: Int
    let aggiornato: Double
    let dettagli: Bool
    let giorni: [String: ContoGiorno]
    let orari: [OrarioDose]
}

func leggiDati() -> DatiWidget? {
    guard let testo = UserDefaults(suiteName: gruppoApp)?.string(forKey: chiaveDati),
          let byte = testo.data(using: .utf8) else { return nil }
    return try? JSONDecoder().decode(DatiWidget.self, from: byte)
}

func giornoIso(_ d: Date) -> String {
    let c = Calendar.current.dateComponents([.year, .month, .day], from: d)
    return String(format: "%04d-%02d-%02d", c.year ?? 0, c.month ?? 0, c.day ?? 0)
}

struct Momento: TimelineEntry {
    let date: Date
    let vuoto: Bool              // l'app non ha ancora scritto nulla (o l'utente è uscito)
    let conto: ContoGiorno?
    let prossime: [OrarioDose]   // la prima è la prossima dose
    let oggi: String
}

func momento(_ dati: DatiWidget?, _ adesso: Date) -> Momento {
    guard let dati = dati, dati.v == 1 else {
        return Momento(date: adesso, vuoto: true, conto: nil, prossime: [], oggi: giornoIso(adesso))
    }
    let ms = adesso.timeIntervalSince1970 * 1000
    let oggi = giornoIso(adesso)
    return Momento(date: adesso, vuoto: false, conto: dati.giorni[oggi],
                   prossime: Array(dati.orari.filter { $0.quando > ms }.prefix(4)), oggi: oggi)
}

struct Fornitore: TimelineProvider {
    func placeholder(in context: Context) -> Momento {
        Momento(date: Date(), vuoto: false, conto: ContoGiorno(previste: 3, prese: 1),
                prossime: [OrarioDose(quando: 0, giorno: giornoIso(Date()), ora: "20:00", n: 2, nomi: nil)],
                oggi: giornoIso(Date()))
    }

    func getSnapshot(in context: Context, completion: @escaping (Momento) -> Void) {
        completion(context.isPreview ? placeholder(in: context) : momento(leggiDati(), Date()))
    }

    // Una voce adesso, una subito dopo ogni dose (così "Prossima dose" avanza da sola) e una a
    // mezzanotte (cambia il conto di oggi). L'app chiede di ricaricare quando cambia qualcosa.
    func getTimeline(in context: Context, completion: @escaping (Timeline<Momento>) -> Void) {
        let dati = leggiDati()
        let adesso = Date()
        var istanti: Set<Date> = [adesso]
        for o in dati?.orari ?? [] {
            let d = Date(timeIntervalSince1970: o.quando / 1000 + 60)
            if d > adesso && istanti.count < 40 { istanti.insert(d) }
        }
        if let mezzanotte = Calendar.current.nextDate(after: adesso, matching: DateComponents(hour: 0, minute: 0, second: 30),
                                                      matchingPolicy: .nextTime) {
            istanti.insert(mezzanotte)
        }
        completion(Timeline(entries: istanti.sorted().map { momento(dati, $0) }, policy: .atEnd))
    }
}

// MARK: - Testi

func testoConto(_ c: ContoGiorno?) -> String {
    guard let c = c, c.previste > 0 else { return "Nessuna dose oggi" }
    return "Oggi \(c.prese) di \(c.previste)"
}

func testoQuando(_ o: OrarioDose, oggi: String) -> String {
    o.giorno == oggi ? o.ora : "domani \(o.ora)"
}

func testoDosi(_ o: OrarioDose) -> String {
    if let nomi = o.nomi, !nomi.isEmpty { return nomi.joined(separator: ", ") }
    return o.n == 1 ? "1 dose" : "\(o.n) dosi"
}

// MARK: - Viste

struct VistaPiccola: View {
    let m: Momento
    var body: some View {
        VStack(alignment: .leading, spacing: 4) {
            Text("Cerottino").font(.caption2).fontWeight(.semibold).foregroundColor(verdeCerottino)
            Spacer(minLength: 0)
            if m.vuoto {
                Text("Apri Cerottino per vedere le prossime dosi").font(.footnote).foregroundColor(.secondary)
            } else if let p = m.prossime.first {
                Text(p.giorno == m.oggi ? "Prossima dose" : "Domani").font(.caption).foregroundColor(.secondary)
                Text(p.ora).font(.system(size: 34, weight: .bold, design: .rounded)).minimumScaleFactor(0.7)
                Text(testoDosi(p)).font(.caption).lineLimit(1)
            } else {
                Text("Nessuna dose in programma").font(.footnote).foregroundColor(.secondary)
            }
            Spacer(minLength: 0)
            if !m.vuoto { BarraOggi(conto: m.conto) }
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
    }
}

struct BarraOggi: View {
    let conto: ContoGiorno?
    var body: some View {
        VStack(alignment: .leading, spacing: 3) {
            Text(testoConto(conto)).font(.caption2).foregroundColor(.secondary)
            if let c = conto, c.previste > 0 {
                GeometryReader { g in
                    ZStack(alignment: .leading) {
                        Capsule().fill(Color.secondary.opacity(0.2))
                        Capsule().fill(verdeCerottino)
                            .frame(width: g.size.width * CGFloat(min(c.prese, c.previste)) / CGFloat(c.previste))
                    }
                }
                .frame(height: 4)
            }
        }
    }
}

struct VistaMedia: View {
    let m: Momento
    var body: some View {
        HStack(alignment: .top, spacing: 16) {
            VistaPiccola(m: m)
            if !m.vuoto && m.prossime.count > 1 {
                VStack(alignment: .leading, spacing: 6) {
                    Text("Dopo").font(.caption).foregroundColor(.secondary)
                    ForEach(Array(m.prossime.dropFirst().prefix(3)), id: \.self) { o in
                        HStack(spacing: 6) {
                            Text(testoQuando(o, oggi: m.oggi)).font(.subheadline).fontWeight(.semibold)
                            Text(testoDosi(o)).font(.caption).foregroundColor(.secondary).lineLimit(1)
                        }
                    }
                    Spacer(minLength: 0)
                }
                .frame(maxWidth: .infinity, alignment: .leading)
            }
        }
    }
}

// Blocco schermo: mai i nomi dei farmaci, solo orario e numeri.
struct VistaRettangolare: View {
    let m: Momento
    var body: some View {
        VStack(alignment: .leading, spacing: 1) {
            if let p = m.prossime.first {
                Text(p.giorno == m.oggi ? "Prossima dose" : "Domani").font(.caption).widgetAccentable()
                Text(p.ora).font(.headline)
            } else {
                Text("Cerottino").font(.caption).widgetAccentable()
                Text(m.vuoto ? "Apri l'app" : "Nessuna dose").font(.headline)
            }
            Text(testoConto(m.conto)).font(.caption2)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }
}

struct VistaCerchio: View {
    let m: Momento
    var body: some View {
        if let c = m.conto, c.previste > 0 {
            Gauge(value: Double(min(c.prese, c.previste)), in: 0...Double(c.previste)) {
                Image(systemName: "pills")
            } currentValueLabel: {
                Text(m.prossime.first.map { $0.giorno == m.oggi ? $0.ora : "✓" } ?? "✓").font(.system(size: 11, weight: .semibold))
            }
            .gaugeStyle(.accessoryCircularCapacity)
        } else {
            ZStack {
                AccessoryWidgetBackground()
                Image(systemName: "pills")
            }
        }
    }
}

struct VistaWidget: View {
    @Environment(\.widgetFamily) var famiglia
    let m: Momento
    var body: some View {
        switch famiglia {
        case .accessoryInline:
            Text(m.prossime.first.map { "Prossima dose \(testoQuando($0, oggi: m.oggi))" } ?? "Cerottino")
        case .accessoryRectangular:
            VistaRettangolare(m: m)
        case .accessoryCircular:
            VistaCerchio(m: m)
        case .systemMedium:
            VistaMedia(m: m)
        default:
            VistaPiccola(m: m)
        }
    }
}

extension View {
    /// iOS 17 vuole lo sfondo dichiarato con containerBackground; prima bastava il padding.
    @ViewBuilder func sfondoWidget() -> some View {
        if #available(iOSApplicationExtension 17.0, *) {
            self.containerBackground(for: .widget) { Color(.systemBackground) }
        } else {
            self.padding()
        }
    }
}

struct CerottinoWidget: Widget {
    let kind = "CerottinoWidget"
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: kind, provider: Fornitore()) { m in
            VistaWidget(m: m).sfondoWidget()
        }
        .configurationDisplayName("Prossima dose")
        .description("L'orario della prossima dose e quante ne hai segnate oggi.")
        .supportedFamilies([.systemSmall, .systemMedium, .accessoryRectangular, .accessoryCircular, .accessoryInline])
    }
}

@main
struct CerottinoWidgetBundle: WidgetBundle {
    var body: some Widget {
        CerottinoWidget()
    }
}
