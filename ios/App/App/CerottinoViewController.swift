import UIKit
import Capacitor

/// La schermata principale dell'app: è quella di Capacitor, in più registra i plugin scritti
/// apposta per Cerottino (che non arrivano da npm e quindi Capacitor non trova da solo).
class CerottinoViewController: CAPBridgeViewController {
    override func capacitorDidLoad() {
        bridge?.registerPluginInstance(ScannerPlugin())
    }
}
