import StoreKit
import StoreKitTest
import UIKit
import WebKit
import XCTest

/// Buys in the shop with Apple's test store (store/Everacre.storekit): no account, no money.
/// This test runs inside the app: Apple's test store works for the app it is started from, and a tester from the outside only gets a store of its own.
@MainActor
final class ShopTest: XCTestCase {
    private struct Stored: Decodable, Equatable { var paid: [String], nails: Int, receipts: Int, own: [String] }
    private var page: WKWebView!
    // Apple's test store is there as long as this is
    private var store: SKTestSession!

    override func setUp() async throws { continueAfterFailure = false }

    /// Run this first, by itself: Apple's store stays the real one for an app that has already asked it something, and ours asks as it starts.
    /// The test store stays behind and is there when the app starts the next time.
    func testPrepare() async throws {
        let store = try testStore()
        store.resetToDefaultState()
        store.clearTransactions()
        store.disableDialogs = true
        say("test store for \(Bundle.main.bundleIdentifier ?? "nobody")")
        try await pause(3)
    }

    private func testStore() throws -> SKTestSession {
        let store = try SKTestSession(contentsOf: XCTUnwrap(Bundle(for: ShopTest.self).url(forResource: "Everacre", withExtension: "storekit")))
        self.store = store
        return store
    }

    func testBuyAndRefund() async throws {
        let store = try testStore()
        store.disableDialogs = true
        let known = try await Product.products(for: ["com.everacre.game.autofish", "com.everacre.game.nails5"])
        say("the store knows \(known.map { "\($0.id) \($0.displayPrice)" })")
        XCTAssertEqual(known.count, 2, "the app does not see the test store")

        try await until("the app has its page", 60) { self.page = self.find(); return self.page != nil }
        await hurry()
        try await open()
        let before = try await stored()
        XCTAssertEqual(before.paid, [])

        // auto-fishing
        try await shop()
        try await tap(180, 528)
        await shot("product")
        try await tap(195, 765)
        try await until("auto-fishing is owned", 40) { try await self.stored().paid == ["autoFish"] }
        await shot("bought")
        // the phone forgets what it remembered: only Apple's answer can bring it back
        try await js("localStorage.removeItem('farmerjack.public.paid')")
        try await open()
        try await until("auto-fishing came back from Apple after loading the page again", 40) { try await self.stored().paid == ["autoFish"] }
        try await shop()
        await shot("owned")
        try await same("auto-fishing after loading the page again") { $0.paid == ["autoFish"] && $0.nails == before.nails }

        // the pouch of nails: bag, Nails, Info, Go, price, Buy
        try await open()
        for (x, y) in [(113, 776), (192, 687), (106, 763), (195, 695), (310, 541)] { try await tap(Double(x), Double(y)) }
        await shot("pouch")
        try await tap(195, 765)
        try await until("the nails are there", 40) { try await self.stored().nails == before.nails + 5 }
        await shot("pouch-bought")
        // once: Apple was told that both were delivered, so it does not hand them over again
        try await until("Apple has nothing left to deliver", 20) { await self.unfinished().isEmpty }
        try await open()
        try await pause(5)
        try await same("the pouch after loading the page again") { $0.nails == before.nails + 5 && $0.receipts == 1 && $0.own.isEmpty }

        let sold = store.allTransactions()
        say("sold \(sold.map(\.productIdentifier).sorted())")
        XCTAssertEqual(sold.map(\.productIdentifier).sorted(), ["com.everacre.game.autofish", "com.everacre.game.nails5"])

        // Apple gives the money for auto-fishing back
        let fishing = try XCTUnwrap(sold.first { $0.productIdentifier == "com.everacre.game.autofish" })
        try store.refundTransaction(identifier: fishing.identifier)
        try await pause(5)
        let refunded = try await stored()
        say("after the refund, still playing: \(refunded)")
        try await open()
        try await until("auto-fishing is gone", 40) { try await self.stored().paid.isEmpty }
        try await same("the farm after the refund") { $0.nails == before.nails + 5 && $0.receipts == 1 }
        try await shop()
        await shot("refunded")
        say("PASS")
    }

    /// A purchase that fails, one that waits for a parent. With auto-chopping, so it doesn't meet the other test
    func testFailAndWait() async throws {
        let store = try testStore(), chopping = "com.everacre.game.autochop"
        store.disableDialogs = true
        try await until("the app has its page", 60) { self.page = self.find(); return self.page != nil }
        try await until("the first welcome screen", 60, stop: false) { try await self.js("String(!!document.querySelector('#load.ready'))") == "true" }
        try await open()
        try await shop()
        try await tap(180, 614)

        store.failTransactionsEnabled = true
        try await tap(195, 765)
        try await pause(2)
        await shot("failed")
        try await same("after a failed purchase") { $0.paid.isEmpty }
        store.failTransactionsEnabled = false

        store.askToBuyEnabled = true
        try await tap(195, 765)
        try await pause(2)
        await shot("waiting")
        try await same("while a parent has not answered") { $0.paid.isEmpty }
        let asked = try XCTUnwrap(store.allTransactions().last { $0.productIdentifier == chopping && $0.pendingAskToBuyConfirmation }, "nothing waits for a parent")
        try store.approveAskToBuyTransaction(identifier: asked.identifier)
        store.askToBuyEnabled = false
        var live = false
        for _ in 0..<20 where !live { try await pause(1); live = try await stored().paid == ["autoChop"] }
        say("approved while the game is open: \(live ? "arrived by itself" : "NOT there after 20 s")")
        if !live { try await open() }
        try await until("auto-chopping is there after the approval", 40) { try await self.stored().paid == ["autoChop"] }

        try await until("Apple has nothing left to deliver", 20) { await self.unfinished().isEmpty }
        say("PASS 2")
    }

    /// what Apple would hand over again at the next start
    private func unfinished() async -> [String] {
        var open: [String] = []
        for await left in Transaction.unfinished { open.append(left.unsafePayloadValue.productID) }
        return open
    }

    /// what went wrong inside the game so far
    private func errors() async {
        say("errors the game kept: \((try? await js("String(localStorage.getItem('farmerjack.public.errs'))")) ?? "?")")
    }

    /// loads the page again and again while it is still starting, and tells what the game says about it. No player can do that, so it fails nothing;
    /// what comes after starts from a page at rest
    private func hurry() async {
        try? await until("the first welcome screen", 60, stop: false) { try await self.js("String(!!document.querySelector('#load.ready'))") == "true" }
        await errors()
        for wait in [0.3, 1, 2, 4] {
            page.reload()
            try? await pause(wait)
        }
        try? await until("the welcome screen after four hurried loads", 60, stop: false) { try await self.js("String(!!document.querySelector('#load.ready'))") == "true" }
        await errors()
    }

    /// loads the page again in the same running app, and goes past the welcome screen
    private func open() async throws {
        try await js("window.old = 1")
        page.reload()
        let script = try String(contentsOf: XCTUnwrap(Bundle(for: ShopTest.self).url(forResource: "page", withExtension: "js")), encoding: .utf8)
        try await until("the welcome screen is ready", 120) {
            guard try await self.js("String(!window.old && document.readyState === 'complete')") == "true" else { return false }
            try await self.js(script)
            return try await self.js("String(check.ready())") == "true"
        }
        try await js("window.drawn = 0; (function count() { window.drawn++; requestAnimationFrame(count) })(); check.start()")
        try await settle(6, 150)
    }

    private func shop() async throws {
        try await tap(360, 776)
        try await tap(360, 618)
        // Packs, down to the end
        try await tap(280, 210)
        for _ in 0..<2 {
            try await js("check.drag(195, 600, 200)")
            try await settle(3, 60)
        }
        await shot("shop")
    }

    /// Places are points on the screen of an iPhone 17e (390 x 844)
    private func tap(_ x: Double, _ y: Double) async throws {
        let at = page.convert(CGPoint(x: x, y: y), from: nil)
        try await js("check.tap(\(at.x), \(at.y))")
        try await settle(2, 60)
    }

    /// Time for the game to answer: at least these seconds, and on a slow Mac until it has drawn so many pictures. A window takes no taps while it opens
    private func settle(_ seconds: Double, _ pictures: Int) async throws {
        let from = Int(try await js("String(window.drawn)")) ?? 0
        try await pause(seconds)
        for _ in 0..<60 where (Int(try await js("String(window.drawn)")) ?? 0) < from + pictures { try await pause(0.5) }
    }

    private func stored() async throws -> Stored {
        let text = try await js("check.stored()")
        return try JSONDecoder().decode(Stored.self, from: Data(text.utf8))
    }

    private func same(_ what: String, _ good: (Stored) -> Bool) async throws {
        let now = try await stored()
        say("\(what): \(now)")
        XCTAssertTrue(good(now), "\(what): \(now)")
    }

    @discardableResult
    private func js(_ code: String) async throws -> String {
        try await withCheckedThrowingContinuation { done in
            page.evaluateJavaScript(code + "\n;") { answer, error in
                if let error { done.resume(throwing: error) } else { done.resume(returning: answer as? String ?? "") }
            }
        }
    }

    private func until(_ what: String, _ seconds: Double, stop: Bool = true, _ good: () async throws -> Bool) async throws {
        let end = Date().addingTimeInterval(seconds)
        while Date() < end {
            if (try? await good()) == true { say("ok: \(what)"); return }
            try await pause(0.5)
        }
        await shot(stop ? "stuck" : "hurried")
        say("NOT in \(Int(seconds)) s: \(what). Stored: \((try? await js("check.stored()")) ?? "?")")
        await errors()
        if !stop { return }
        XCTFail("not in \(Int(seconds)) s: \(what)")
        throw CancellationError()
    }

    private func pause(_ seconds: Double) async throws { try await Task.sleep(nanoseconds: UInt64(seconds * 1e9)) }

    private func find() -> WKWebView? {
        var views: [UIView] = UIApplication.shared.connectedScenes.compactMap { $0 as? UIWindowScene }.flatMap(\.windows)
        while let view = views.popLast() {
            if let page = view as? WKWebView { return page }
            views += view.subviews
        }
        return nil
    }

    // a simulator can write straight to the Mac's disk
    private let out = ProcessInfo.processInfo.environment["OUT"] ?? NSTemporaryDirectory()

    /// run.sh prints this file; xcodebuild itself says little
    private func say(_ line: String) {
        let file = URL(fileURLWithPath: out + "/said"), old = (try? String(contentsOf: file, encoding: .utf8)) ?? ""
        try? (old + "\(Date()) \(line)\n").write(to: file, atomically: true, encoding: .utf8)
    }

    /// the page as it is drawn; the test runs inside the app and can't see the rest of the screen
    private func shot(_ name: String) async {
        guard let dir = ProcessInfo.processInfo.environment["SHOTS"], let page else { return }
        let picture: UIImage? = await withCheckedContinuation { done in
            page.takeSnapshot(with: nil) { picture, _ in done.resume(returning: picture) }
        }
        try? picture?.pngData()?.write(to: URL(fileURLWithPath: "\(dir)/6-shop-\(name).png"))
    }
}
