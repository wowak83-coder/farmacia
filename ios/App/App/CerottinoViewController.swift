import UIKit
import WebKit
import Capacitor

/// La schermata principale dell'app: è quella di Capacitor, in più registra i plugin scritti
/// apposta per Cerottino (che non arrivano da npm e quindi Capacitor non trova da solo).
class CerottinoViewController: CAPBridgeViewController {
    /// Il WebView tiene il suo uiDelegate come riferimento debole: lo teniamo vivo noi.
    private var dialoghi: DialoghiItaliani?

    override func capacitorDidLoad() {
        bridge?.registerPluginInstance(ScannerPlugin())
        bridge?.registerPluginInstance(WidgetPlugin())
        bridge?.registerPluginInstance(SvegliaPlugin())
        bridge?.registerPluginInstance(CalendarioPlugin())
        bridge?.registerPluginInstance(LettorePlugin())
        bridge?.registerPluginInstance(RubricaPlugin())
        // Le finestre di conferma di Capacitor hanno i pulsanti "Cancel" / "Ok" scritti in inglese:
        // alert e confirm li mostriamo noi in italiano, tutto il resto va al delegato di Capacitor.
        if let webView = webView {
            let d = DialoghiItaliani(originale: webView.uiDelegate, controller: self)
            dialoghi = d
            webView.uiDelegate = d
        }
        // Testo dinamico (BUG-49): quando cambia la dimensione del testo nelle Impostazioni,
        // passiamo alla pagina quella nuova (testo-ios.js), senza aspettare che WebKit la aggiorni.
        NotificationCenter.default.addObserver(self, selector: #selector(testoCambiato),
                                               name: UIContentSizeCategory.didChangeNotification, object: nil)
    }

    @objc private func testoCambiato() {
        let px = UIFont.preferredFont(forTextStyle: .body).pointSize
        webView?.evaluateJavaScript("window.cerottinoTesto && window.cerottinoTesto(\(px))", completionHandler: nil)
    }
}

/// Mostra alert() e confirm() della pagina con i pulsanti in italiano.
/// Ogni altro metodo di WKUIDelegate (prompt usato da Capacitor per i cookie, permessi di
/// fotocamera e microfono, finestre nuove...) passa al delegato originale di Capacitor.
final class DialoghiItaliani: NSObject, WKUIDelegate {
    private weak var originale: WKUIDelegate?
    private weak var controller: UIViewController?

    init(originale: WKUIDelegate?, controller: UIViewController) {
        self.originale = originale
        self.controller = controller
    }

    override func responds(to aSelector: Selector!) -> Bool {
        if super.responds(to: aSelector) { return true }
        return originale?.responds(to: aSelector) ?? false
    }

    override func forwardingTarget(for aSelector: Selector!) -> Any? {
        if super.responds(to: aSelector) { return nil }
        return originale
    }

    private func presentatore() -> UIViewController? {
        guard var vc = controller else { return nil }
        while let p = vc.presentedViewController, !p.isBeingDismissed { vc = p }
        return vc
    }

    func webView(_ webView: WKWebView, runJavaScriptAlertPanelWithMessage message: String,
                 initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping () -> Void) {
        let r = RispostaUnica<Void>(predefinita: ()) { _ in completionHandler() }
        guard let vc = presentatore(), vc.view.window != nil else { r.rispondi(()); return }
        let a = UIAlertController(title: nil, message: message, preferredStyle: .alert)
        a.addAction(UIAlertAction(title: "OK", style: .default) { _ in r.rispondi(()) })
        vc.present(a, animated: true)
    }

    func webView(_ webView: WKWebView, runJavaScriptConfirmPanelWithMessage message: String,
                 initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping (Bool) -> Void) {
        let r = RispostaUnica<Bool>(predefinita: false, completionHandler)
        guard let vc = presentatore(), vc.view.window != nil else { r.rispondi(false); return }
        let a = UIAlertController(title: nil, message: message, preferredStyle: .alert)
        a.addAction(UIAlertAction(title: "Annulla", style: .cancel) { _ in r.rispondi(false) })
        a.addAction(UIAlertAction(title: "OK", style: .default) { _ in r.rispondi(true) })
        vc.present(a, animated: true)
    }
}

/// WebKit esige che la risposta a alert/confirm arrivi sempre, una volta sola: se la finestra viene tolta
/// senza un tocco (per esempio da Face ID all'apertura dalla sveglia) l'app si chiudeva. Se nessuno ha
/// risposto quando la finestra sparisce, rispondiamo noi con il valore predefinito (Annulla).
private final class RispostaUnica<T> {
    private var gestore: ((T) -> Void)?
    private let predefinita: T
    init(predefinita: T, _ gestore: @escaping (T) -> Void) { self.predefinita = predefinita; self.gestore = gestore }
    func rispondi(_ v: T) { let g = gestore; gestore = nil; g?(v) }
    deinit {
        guard let g = gestore else { return }
        let v = predefinita
        gestore = nil
        DispatchQueue.main.async { g(v) }
    }
}
