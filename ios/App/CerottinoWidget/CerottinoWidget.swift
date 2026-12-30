import WidgetKit
import SwiftUI
import AlarmKit
import ActivityKit

// Widget di Cerottino (F-05): la prossima dose e quante dosi di oggi sono state segnate.
// Legge i dati che l'app salva nell'App Group (WidgetPlugin.swift, preparati da widget.js):
// il widget non ha accesso al database e non conosce nulla oltre a questi dati.
// Riservatezza: i nomi dei farmaci arrivano solo se la persona ha scelto le notifiche con i dettagli,
// e sul blocco schermo non li mostriamo mai.

let gruppoApp = "group.com.wowak83.farmaciadicasa"
let chiaveDati = "datiWidget"
let verdeCerottino = Color(red: 0x1F / 255, green: 0x6F / 255, blue: 0x55 / 255)
/// Una dose non segnata resta "da prendere" per 3 ore dopo il suo orario (come sul Watch, widget.js › ORE_INDIETRO).
let oreDaPrendere: Double = 3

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
    let prossime: [OrarioDose]   // la prima è la prossima dose (o una passata non ancora segnata)
    let oggi: String
    /// La prima dose è già passata e non è segnata (saltata o rimandata).
    var daPrendere: Bool { (prossime.first?.quando ?? .infinity) <= date.timeIntervalSince1970 * 1000 }
}

func titoloPrima(_ m: Momento, _ p: OrarioDose) -> String {
    if m.daPrendere { return "Da prendere" }
    return p.giorno == m.oggi ? "Prossima dose" : giornoRelativo(p.giorno, oggi: m.oggi, lungo: true)
}

func momento(_ dati: DatiWidget?, _ adesso: Date) -> Momento {
    guard let dati = dati, dati.v == 1 else {
        return Momento(date: adesso, vuoto: true, conto: nil, prossime: [], oggi: giornoIso(adesso))
    }
    let ms = adesso.timeIntervalSince1970 * 1000
    let oggi = giornoIso(adesso)
    return Momento(date: adesso, vuoto: false, conto: dati.giorni[oggi],
                   prossime: Array(dati.orari.filter { $0.quando > ms - oreDaPrendere * 3_600_000 }.prefix(4)), oggi: oggi)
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
            // e quando una dose non segnata smette di essere "da prendere"
            let fine = Date(timeIntervalSince1970: o.quando / 1000 + oreDaPrendere * 3600)
            if fine > adesso && istanti.count < 40 { istanti.insert(fine) }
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

/// "domani" solo per domani (BUG-51: prima ogni giorno dopo oggi diceva "domani"); poi il giorno della settimana.
func giornoRelativo(_ giorno: String, oggi: String, lungo: Bool = false) -> String {
    let f = DateFormatter(); f.dateFormat = "yyyy-MM-dd"; f.locale = Locale(identifier: "en_US_POSIX")
    guard let g = f.date(from: giorno), let o = f.date(from: oggi) else { return "" }
    let giorni = Calendar.current.dateComponents([.day], from: o, to: g).day ?? 0
    if giorni == 0 { return lungo ? "Oggi" : "oggi" }
    if giorni == 1 { return lungo ? "Domani" : "domani" }
    let w = DateFormatter(); w.locale = Locale(identifier: "it_IT"); w.dateFormat = lungo ? "EEEE" : "EEE"
    let t = w.string(from: g)
    return lungo ? t.prefix(1).uppercased() + t.dropFirst() : t
}

func testoQuando(_ o: OrarioDose, oggi: String) -> String {
    o.giorno == oggi ? o.ora : "\(giornoRelativo(o.giorno, oggi: oggi)) \(o.ora)"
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
                Text(titoloPrima(m, p)).font(.caption).foregroundColor(m.daPrendere ? .orange : .secondary)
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
                        // L'orario non si taglia né va a capo (BUG-51): se manca spazio si accorcia il testo delle dosi.
                        HStack(spacing: 6) {
                            Text(testoQuando(o, oggi: m.oggi)).font(.subheadline).fontWeight(.semibold)
                                .lineLimit(1).fixedSize(horizontal: true, vertical: false).layoutPriority(1)
                            Text(testoDosi(o)).font(.caption).foregroundColor(.secondary).lineLimit(1).truncationMode(.tail)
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
                Text(titoloPrima(m, p)).font(.caption).widgetAccentable()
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
            Text(m.prossime.first.map { "\(m.daPrendere ? "Da prendere" : "Prossima dose") \(testoQuando($0, oggi: m.oggi))" } ?? "Cerottino")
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
        if #available(iOS 26.0, *) { SvegliaLiveActivity() }
    }
}

// MARK: - Promemoria rimandato (F-13)

/// Deve avere lo stesso nome della struttura nell'app (WidgetPlugin.swift): iOS abbina la Live Activity
/// alla sveglia tramite il tipo AlarmAttributes<DoseSveglia>.
@available(iOS 26.0, *)
struct DoseSveglia: AlarmMetadata {}

/// Dopo "Rimanda" la sveglia aspetta qualche minuto: sul blocco schermo e nella Dynamic Island si vede
/// il conto alla rovescia. Testo anonimo, come la sveglia.
@available(iOS 26.0, *)
struct SvegliaLiveActivity: Widget {
    var body: some WidgetConfiguration {
        ActivityConfiguration(for: AlarmAttributes<DoseSveglia>.self) { context in
            VistaSveglia(stato: context.state, titolo: titoloSveglia(context))
                .padding(16)
        } dynamicIsland: { context in
            DynamicIsland {
                DynamicIslandExpandedRegion(.center) {
                    VistaSveglia(stato: context.state, titolo: titoloSveglia(context))
                }
            } compactLeading: {
                Image(systemName: "pills.fill").foregroundStyle(.green)
            } compactTrailing: {
                ContoSveglia(stato: context.state).frame(maxWidth: 52)
            } minimal: {
                Image(systemName: "pills.fill").foregroundStyle(.green)
            }
        }
    }

    private func titoloSveglia(_ context: ActivityViewContext<AlarmAttributes<DoseSveglia>>) -> String {
        switch context.state.mode {
        case .paused: return "Promemoria in pausa"
        case .countdown: return "Promemoria rimandato"
        default: return "È ora della tua terapia"   // sta suonando (BUG-59)
        }
    }
}

@available(iOS 26.0, *)
private struct VistaSveglia: View {
    let stato: AlarmPresentationState
    let titolo: String
    var body: some View {
        HStack(spacing: 12) {
            Image(systemName: "pills.fill").font(.title2).foregroundStyle(.green)
            VStack(alignment: .leading, spacing: 2) {
                Text("Cerottino").font(.caption).foregroundStyle(.secondary)
                Text(titolo).font(.headline)
            }
            Spacer()
            ContoSveglia(stato: stato).font(.title2.weight(.semibold))
        }
    }
}

@available(iOS 26.0, *)
private struct ContoSveglia: View {
    let stato: AlarmPresentationState
    var body: some View {
        if case let .countdown(c) = stato.mode {
            Text(timerInterval: Date.now ... c.fireDate, countsDown: true)
                .monospacedDigit()
                .multilineTextAlignment(.trailing)
        } else if case .paused = stato.mode {
            Image(systemName: "pause.fill")
        } else {
            Image(systemName: "alarm.fill")
        }
    }
}
