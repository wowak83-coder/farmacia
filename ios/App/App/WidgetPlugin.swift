import Foundation
import Capacitor
import WidgetKit

/// Collegamento tra l'app e il widget della schermata Home / del blocco schermo (F-05).
/// widget.js prepara i dati (prossime dosi, conto di oggi; senza nomi dei farmaci salvo notifiche
/// con i dettagli) e li passa qui come testo JSON. Li salviamo nello spazio condiviso dell'App Group,
/// che il widget legge, e gli chiediamo di ridisegnarsi.
@objc(WidgetPlugin)
public class WidgetPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "WidgetPlugin"
    public let jsName = "Widget"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "aggiorna", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "svuota", returnType: CAPPluginReturnPromise)
    ]

    /// Deve essere uguale in App.entitlements, nel widget (WidgetCerottino/CerottinoWidget.swift)
    /// e nella capacità "App Groups" di Xcode dei due target.
    static let gruppo = "group.com.wowak83.farmaciadicasa"
    static let chiave = "datiWidget"

    @objc func aggiorna(_ call: CAPPluginCall) {
        guard let dati = call.getString("dati") else { call.reject("Dati mancanti"); return }
        UserDefaults(suiteName: WidgetPlugin.gruppo)?.set(dati, forKey: WidgetPlugin.chiave)
        WidgetCenter.shared.reloadAllTimelines()
        call.resolve()
    }

    /// All'uscita dall'account il widget non deve più mostrare nulla.
    @objc func svuota(_ call: CAPPluginCall) {
        UserDefaults(suiteName: WidgetPlugin.gruppo)?.removeObject(forKey: WidgetPlugin.chiave)
        WidgetCenter.shared.reloadAllTimelines()
        call.resolve()
    }
}
