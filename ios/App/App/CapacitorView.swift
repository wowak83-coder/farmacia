import SwiftUI
import Capacitor

/// La schermata di Capacitor dentro SwiftUI: è la nostra, con i plugin scritti per Cerottino.
public struct CapacitorView: UIViewControllerRepresentable {
    public func makeUIViewController(context: Context) -> CAPBridgeViewController {
        CerottinoViewController()
    }

    public func updateUIViewController(_ vc: CAPBridgeViewController, context: Context) {}
}
