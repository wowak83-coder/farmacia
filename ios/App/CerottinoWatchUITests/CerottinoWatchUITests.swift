import XCTest

// Test dell'app per Apple Watch sul simulatore watchOS (prova 5 delle prove a mano, parte Watch).
// Va copiato nel target "CerottinoWatchUITests" (vedi test/ios/README.md, "Apple Watch").
// L'app riceve dati finti all'avvio (CEROTTINO_DATI_PROVA, solo nelle build Debug), così non serve
// l'iPhone abbinato e il test non dipende dall'account: controlla quello che il Watch mostra e il tasto "Presa".
final class CerottinoWatchUITests: XCTestCase {
    override func setUp() { continueAfterFailure = false }

    private func giorno(_ d: Date) -> String {
        let f = DateFormatter(); f.calendar = Calendar(identifier: .gregorian); f.locale = Locale(identifier: "en_US_POSIX")
        f.dateFormat = "yyyy-MM-dd"; return f.string(from: d)
    }
    private func ora(_ d: Date) -> String {
        let f = DateFormatter(); f.locale = Locale(identifier: "en_US_POSIX"); f.dateFormat = "HH:mm"; return f.string(from: d)
    }

    /// Stessa forma di widget.js › creaDatiOrologio: una dose tra 10 minuti, oggi 1 presa su 2.
    private func dati(quando: Date, segnabile: Bool = true) -> String {
        let oggi = giorno(Date()), g = giorno(quando)
        let ms = Int(quando.timeIntervalSince1970 * 1000), adesso = Int(Date().timeIntervalSince1970 * 1000)
        return """
        {"v":1,"aggiornato":\(adesso),"u":"prova","dettagli":true,"oggi":"\(oggi)",
         "conto":{"previste":2,"prese":1},
         "dosi":[{"quando":\(ms),"giorno":"\(g)","ora":"\(ora(quando))","n":1,"segnabile":\(segnabile),
                  "voci":[{"o":"\(ora(quando))","p":"p1","t":"t1","g":"\(g)","c":"c1"}],"nomi":["Tachipirina"]}]}
        """
    }

    private func avvia(_ dati: String) -> XCUIApplication {
        let app = XCUIApplication()
        app.launchEnvironment["CEROTTINO_DATI_PROVA"] = dati
        app.launch()
        return app
    }
    /// Il primo elemento (testo, riga, indicatore…) la cui etichetta o il cui valore contiene `parte`
    /// (una riga della lista può riunire i testi in un elemento solo).
    private func testo(_ app: XCUIApplication, _ parte: String) -> XCUIElement {
        app.descendants(matching: .any).matching(NSPredicate(format: "label CONTAINS %@ OR value CONTAINS %@", parte, parte)).firstMatch
    }

    func testMostraLaProssimaDose() {
        let quando = Date().addingTimeInterval(10 * 60)
        let app = avvia(dati(quando: quando))
        let etichetta = giorno(quando) == giorno(Date()) ? ora(quando) : "Domani \(ora(quando))"
        XCTAssertTrue(testo(app, etichetta).waitForExistence(timeout: 30), "Il Watch non mostra la dose delle \(etichetta). Albero:\n\(app.debugDescription)")
        XCTAssertTrue(testo(app, "Tachipirina").exists, "Manca il nome del farmaco")
        XCTAssertTrue(testo(app, "1 dose").exists)
        if giorno(quando) == giorno(Date()) {
            XCTAssertTrue(testo(app, "1 di 2").exists, "Manca il conto di oggi (1 di 2)")
        }
    }

    func testPresaSegnaLaDose() {
        let quando = Date().addingTimeInterval(10 * 60)
        let app = avvia(dati(quando: quando))
        let presa = app.buttons["Presa"].firstMatch
        XCTAssertTrue(presa.waitForExistence(timeout: 30), "Manca il tasto Presa")
        presa.tap()
        XCTAssertTrue(testo(app, "Nessuna dose in programma").waitForExistence(timeout: 10), "Dopo Presa la dose è ancora in lista")
        if giorno(quando) == giorno(Date()) {
            XCTAssertTrue(testo(app, "2 di 2").exists, "Dopo Presa il conto di oggi non è 2 di 2")
        }
    }

    func testDoseNonSegnabileSenzaPresa() {
        let app = avvia(dati(quando: Date().addingTimeInterval(10 * 60), segnabile: false))
        XCTAssertTrue(testo(app, "Tachipirina").waitForExistence(timeout: 30), "Manca il nome del farmaco. Albero:\n\(app.debugDescription)")
        XCTAssertFalse(app.buttons["Presa"].exists, "Una dose non segnabile non deve avere il tasto Presa")
    }

    func testSenzaDatiChiedeDiAprireLIphone() {
        // Non "" : una variabile d'ambiente vuota può non arrivare all'app, che allora legge i dati veri
        // (dall'iPhone del simulatore, dove i flussi Maestro hanno appena fatto accesso). Un testo che non è JSON
        // tiene l'app in modalità prova senza dati.
        let app = avvia("nessun-dato")
        XCTAssertTrue(testo(app, "Apri Cerottino sull").waitForExistence(timeout: 30))
    }
}
