import Foundation
import UIKit
import AVFoundation
import Vision
import VisionKit
import Capacitor

/// Lettore nativo di codici a barre, Data Matrix e testo stampato (VisionKit, iOS 16+).
/// scanner.js lo usa al posto del lettore web: legge meglio i codici piccoli e riconosce anche
/// il testo, così può trovare la scadenza "EXP 10/2027" sulle scatole che non hanno il Data Matrix.
/// La logica (quando fermarsi, cosa vuol dire un codice) resta in JavaScript: qui si mostra la
/// fotocamera e si inviano a JS i codici e i testi visti, con l'evento "letture".
@objc(ScannerPlugin)
public class ScannerPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "ScannerPlugin"
    public let jsName = "Scanner"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "disponibile", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "avvia", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "aggiorna", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "chiudi", returnType: CAPPluginReturnPromise)
    ]

    private var schermata: UIViewController?

    @objc func disponibile(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            if #available(iOS 16.0, *) {
                call.resolve(["disponibile": DataScannerViewController.isSupported])
            } else {
                call.resolve(["disponibile": false])
            }
        }
    }

    @objc func avvia(_ call: CAPPluginCall) {
        let testo = call.getBool("testo") ?? false
        let suggerimento = call.getString("suggerimento") ?? ""
        AVCaptureDevice.requestAccess(for: .video) { [weak self] concesso in
            DispatchQueue.main.async {
                guard let self else {
                    call.reject("Lettore non disponibile", "ERRORE")
                    return
                }
                guard concesso else {
                    call.reject("Permesso fotocamera negato", "PERMESSO")
                    return
                }
                guard #available(iOS 16.0, *) else {
                    call.reject("Lettore nativo non disponibile", "NON_DISPONIBILE")
                    return
                }
                guard self.schermata == nil, let principale = self.bridge?.viewController else {
                    call.reject("Lettore già aperto", "ERRORE")
                    return
                }
                let s = SchermataScanner(testo: testo, suggerimento: suggerimento)
                s.onLetture = { [weak self] codici, testi in
                    self?.notifyListeners("letture", data: ["codici": codici, "testi": testi])
                }
                s.onChiuso = { [weak self] motivo in
                    self?.schermata = nil
                    self?.notifyListeners("chiuso", data: ["motivo": motivo])
                }
                s.modalPresentationStyle = .fullScreen
                self.schermata = s
                principale.present(s, animated: true) {
                    call.resolve()
                }
            }
        }
    }

    @objc func aggiorna(_ call: CAPPluginCall) {
        let suggerimento = call.getString("suggerimento")
        let salta = call.getString("salta")
        let dettagli = call.getString("dettagli")
        DispatchQueue.main.async {
            if #available(iOS 16.0, *) {
                if let s = self.schermata as? SchermataScanner {
                    s.aggiorna(suggerimento: suggerimento, salta: salta, dettagli: dettagli)
                }
            }
            call.resolve()
        }
    }

    @objc func chiudi(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            if let s = self.schermata {
                self.schermata = nil
                if #available(iOS 16.0, *) {
                    if let scanner = s as? SchermataScanner {
                        scanner.ferma()
                    }
                }
                s.dismiss(animated: true)
            }
            call.resolve()
        }
    }
}

/// Schermata a tutto schermo con la fotocamera, "Annulla" in alto, il suggerimento in basso
/// e un pulsante facoltativo (es. "Continua senza scadenza") che JS mostra quando serve.
@available(iOS 16.0, *)
final class SchermataScanner: UIViewController, DataScannerViewControllerDelegate {
    var onLetture: (([[String: String]], [String]) -> Void)?
    var onChiuso: ((String) -> Void)?

    private let scanner: DataScannerViewController
    private let etichetta = UILabel()
    private let dettagli = UILabel()   // cosa è arrivato davvero dal lettore: serve per capire i casi che non vanno
    private var bottoneSalta: UIButton!
    private var finito = false
    private var ultimoInvio = Date.distantPast

    init(testo: Bool, suggerimento: String) {
        var tipi: Set<DataScannerViewController.RecognizedDataType> = [
            .barcode(symbologies: [.dataMatrix, .code39, .code39Checksum, .code39FullASCII,
                                   .code128, .ean13, .ean8, .upce, .qr])
        ]
        if testo {
            let lingue = DataScannerViewController.supportedTextRecognitionLanguages
                .filter { $0.hasPrefix("it") || $0.hasPrefix("en") }
            tipi.insert(.text(languages: lingue))
        }
        scanner = DataScannerViewController(
            recognizedDataTypes: tipi,
            qualityLevel: .accurate,
            recognizesMultipleItems: true,
            isHighFrameRateTrackingEnabled: false,
            isPinchToZoomEnabled: true,
            isGuidanceEnabled: false,
            isHighlightingEnabled: true
        )
        super.init(nibName: nil, bundle: nil)
        etichetta.text = suggerimento
    }

    required init?(coder: NSCoder) {
        fatalError("init(coder:) non usato")
    }

    override func viewDidLoad() {
        super.viewDidLoad()
        view.backgroundColor = .black

        addChild(scanner)
        scanner.view.frame = view.bounds
        scanner.view.autoresizingMask = [.flexibleWidth, .flexibleHeight]
        view.addSubview(scanner.view)
        scanner.didMove(toParent: self)
        scanner.delegate = self

        let annulla = UIButton(configuration: SchermataScanner.stile("Annulla"), primaryAction: UIAction { [weak self] _ in
            self?.chiudi("annulla")
        })
        bottoneSalta = UIButton(configuration: SchermataScanner.stile(""), primaryAction: UIAction { [weak self] _ in
            self?.chiudi("salta")
        })
        bottoneSalta.isHidden = true

        etichetta.textColor = .white
        etichetta.font = UIFont.systemFont(ofSize: 17, weight: .semibold)
        etichetta.numberOfLines = 0
        etichetta.textAlignment = .center
        etichetta.layer.shadowColor = UIColor.black.cgColor
        etichetta.layer.shadowOpacity = 0.8
        etichetta.layer.shadowRadius = 3
        etichetta.layer.shadowOffset = .zero

        dettagli.textColor = UIColor(white: 1, alpha: 0.8)
        dettagli.font = UIFont.monospacedSystemFont(ofSize: 11, weight: .regular)
        dettagli.numberOfLines = 0
        dettagli.textAlignment = .left
        dettagli.backgroundColor = UIColor(white: 0, alpha: 0.45)
        dettagli.isHidden = true

        let sotto = UIStackView(arrangedSubviews: [etichetta, bottoneSalta, dettagli])
        sotto.axis = .vertical
        sotto.alignment = .center
        sotto.spacing = 14

        for v in [annulla, sotto] as [UIView] {
            v.translatesAutoresizingMaskIntoConstraints = false
            view.addSubview(v)
        }
        let g = view.safeAreaLayoutGuide
        NSLayoutConstraint.activate([
            annulla.topAnchor.constraint(equalTo: g.topAnchor, constant: 12),
            annulla.leadingAnchor.constraint(equalTo: g.leadingAnchor, constant: 16),
            sotto.leadingAnchor.constraint(equalTo: g.leadingAnchor, constant: 24),
            sotto.trailingAnchor.constraint(equalTo: g.trailingAnchor, constant: -24),
            sotto.bottomAnchor.constraint(equalTo: g.bottomAnchor, constant: -24)
        ])
    }

    override func viewDidAppear(_ animated: Bool) {
        super.viewDidAppear(animated)
        guard !finito, !scanner.isScanning else { return }
        do {
            try scanner.startScanning()
        } catch {
            chiudi("errore")
        }
    }

    private static func stile(_ titolo: String) -> UIButton.Configuration {
        var c = UIButton.Configuration.filled()
        c.title = titolo
        c.baseBackgroundColor = UIColor(white: 0.15, alpha: 0.6)
        c.baseForegroundColor = .white
        c.cornerStyle = .capsule
        c.contentInsets = NSDirectionalEdgeInsets(top: 11, leading: 18, bottom: 11, trailing: 18)
        return c
    }

    func aggiorna(suggerimento: String?, salta: String?, dettagli testoDettagli: String?) {
        if let d = testoDettagli {
            dettagli.text = d
            dettagli.isHidden = d.isEmpty
        }
        if let s = suggerimento, !s.isEmpty { etichetta.text = s }
        if let s = salta {
            bottoneSalta.configuration?.title = s
            bottoneSalta.isHidden = s.isEmpty
        }
    }

    /// Chiusura decisa da JS (lettura completa): niente evento "chiuso".
    func ferma() {
        finito = true
        if scanner.isScanning { scanner.stopScanning() }
    }

    /// Chiusura decisa dall'utente (Annulla / Continua) o per un errore.
    private func chiudi(_ motivo: String) {
        guard !finito else { return }
        ferma()
        onChiuso?(motivo)
        dismiss(animated: true)
    }

    private func invia(_ elementi: [RecognizedItem], subito: Bool) {
        guard !finito else { return }
        let ora = Date()
        if !subito && ora.timeIntervalSince(ultimoInvio) < 0.25 { return }
        ultimoInvio = ora
        var codici: [[String: String]] = []
        var testi: [String] = []
        for e in elementi {
            switch e {
            case .barcode(let b):
                if let p = b.payloadStringValue, !p.isEmpty {
                    codici.append(["testo": p, "formato": b.observation.symbology.rawValue])
                }
            case .text(let t):
                testi.append(t.transcript)
            @unknown default:
                break
            }
        }
        if codici.isEmpty && testi.isEmpty { return }
        onLetture?(codici, testi)
    }

    func dataScanner(_ dataScanner: DataScannerViewController, didAdd addedItems: [RecognizedItem], allItems: [RecognizedItem]) {
        invia(allItems, subito: true)
    }

    func dataScanner(_ dataScanner: DataScannerViewController, didUpdate updatedItems: [RecognizedItem], allItems: [RecognizedItem]) {
        invia(allItems, subito: false)
    }

    func dataScanner(_ dataScanner: DataScannerViewController, becameUnavailableWithError error: DataScannerViewController.ScanningUnavailable) {
        chiudi("errore")
    }
}
