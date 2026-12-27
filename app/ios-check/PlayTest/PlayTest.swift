import StoreKitTest
import XCTest

/// Each test is one visit to the app; run.sh starts them in turn and looks at the saved farm in between.
/// The game is one drawn picture, so taps go to places on the screen and the pictures are for a person to look at.
final class PlayTest: XCTestCase {
    let app = XCUIApplication(bundleIdentifier: "com.everacre.game")
    let home = XCUIApplication(bundleIdentifier: "com.apple.springboard")

    override func setUp() { continueAfterFailure = false }

    func testVisit() {
        open()
        shot("farm")
        leave()
    }

    /// Places are points on an iPhone 17e (390 x 844)
    func testPlay() {
        open()
        shot("farm")
        // scythe along the first row of ripe wheat
        at(135, 317).press(forDuration: 0.15, thenDragTo: at(350, 317), withVelocity: 200, thenHoldForDuration: 0.1)
        pause(2)
        shot("harvest")
        at(113, 775).tap(); pause(1.5)
        shot("inventory")
        at(195, 120).tap(); pause(1.5)
        at(359, 81).tap(); pause(1.5)
        shot("settings")
        at(195, 120).tap(); pause(1.5)
        // away and back
        XCUIDevice.shared.press(.home); pause(4)
        app.activate(); pause(3)
        XCTAssertFalse(app.buttons["Tap to start"].exists, "the game started over after a moment in the background")
        shot("back")
        at(30, 775).tap(); pause(1.5)
        shot("map")
        leave()
    }

    /// The shop with Apple's test store (store/Everacre.storekit): no account, no money. Apple's own question is answered by itself
    func testBuy() throws {
        let store = try testStore()
        store.resetToDefaultState()
        store.clearTransactions()
        store.disableDialogs = true
        open()
        shop()
        shot("shop")
        at(200, 598).tap(); pause(2)
        shot("product")
        at(195, 765).tap(); pause(5)
        shot("bought")
        leave()
        open()
        // closed and opened again: still owned
        shop()
        shot("owned")
        leave()
        open()
        // bag, Nails, Info, Go, price, Buy
        for (x, y) in [(113, 776), (192, 687), (106, 763), (195, 695), (316, 553)] { at(Double(x), Double(y)).tap(); pause(2) }
        shot("pouch")
        at(195, 765).tap(); pause(5)
        shot("pouch-bought")
        leave()
        open()
        leave()
        let sold = store.allTransactions()
        print("SOLD \(sold.map(\.productIdentifier))")
        XCTAssertEqual(Set(sold.map(\.productIdentifier)), ["com.everacre.game.autofish", "com.everacre.game.nails5"])
    }

    /// Apple gives the money for auto-fishing back
    func testRefund() throws {
        let store = try testStore()
        let sold = try XCTUnwrap(store.allTransactions().first { $0.productIdentifier == "com.everacre.game.autofish" })
        try store.refundTransaction(identifier: sold.identifier)
        open()
        shop()
        shot("refunded")
        leave()
    }

    private func testStore() throws -> SKTestSession {
        let file = try XCTUnwrap(Bundle(for: PlayTest.self).url(forResource: "Everacre", withExtension: "storekit"))
        return try SKTestSession(contentsOf: file)
    }

    private func shop() {
        at(360, 776).tap(); pause(2)
        at(360, 618).tap(); pause(3)
    }

    private func open() {
        app.launch()
        shot("start")
        let start = app.webViews.buttons["Tap to start"]
        XCTAssertTrue(start.waitForExistence(timeout: 90), "the welcome screen never got ready")
        shot("welcome")
        pause(1)
        app.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.75)).tap()
        pause(5)
        XCTAssertFalse(start.exists, "the game did not start")
        XCTAssertFalse(app.webViews.staticTexts["Something went wrong. If the game looks stuck, close it and open it again."].exists, "the game shows an error")
    }

    private func leave() {
        if let left = ProcessInfo.processInfo.environment["LEFT"] {
            try? String(Int(Date().timeIntervalSince1970)).write(toFile: left, atomically: true, encoding: .utf8)
        }
        XCUIDevice.shared.press(.home)
        pause(3)
        app.terminate()
    }

    private func at(_ x: Double, _ y: Double) -> XCUICoordinate {
        app.coordinate(withNormalizedOffset: .zero).withOffset(CGVector(dx: x, dy: y))
    }

    private func pause(_ seconds: Double) { Thread.sleep(forTimeInterval: seconds) }

    /// a simulator can write straight to the Mac's disk
    private func shot(_ name: String) {
        let env = ProcessInfo.processInfo.environment
        guard let dir = env["SHOTS"] else { return }
        try? XCUIScreen.main.screenshot().pngRepresentation.write(to: URL(fileURLWithPath: "\(dir)/\(env["VISIT"] ?? "")-\(name).png"))
    }
}
