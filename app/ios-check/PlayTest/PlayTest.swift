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

    /// Google's own test ad, for +30 stamina at the pond. Needs the internet
    func testAd() {
        open()
        at(30, 775).tap(); pause(1.5)
        at(30, 617).tap(); pause(4)
        shot("pond")
        // on a slow Mac the first ad can take longer than the game waits. It is kept for the next tap
        for _ in 1...3 where gameOnTop() {
            at(192, 131).tap()
            for _ in 1...10 where gameOnTop() { pause(2) }
        }
        shot("ad")
        XCTAssertFalse(gameOnTop(), "no ad opened")
        // the ad can be closed for its reward after up to 30 seconds
        pause(30)
        shot("ad-over")
        // the X of "Reward granted". It can take a moment before a tap on it counts
        for _ in 1...6 where !gameOnTop() { at(365, 71).tap(); pause(5) }
        XCTAssertTrue(gameOnTop(), "the ad did not close")
        shot("reward")
        leave()
    }

    private func open() {
        app.launch()
        shot("start")
        let start = app.webViews.buttons["Tap to start"]
        let ready = start.waitForExistence(timeout: 180)
        if !ready { shot("stuck") }
        XCTAssertTrue(ready, "the welcome screen never got ready")
        shot("welcome")
        pause(1)
        app.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.75)).tap()
        pause(5)
        XCTAssertFalse(start.exists, "the game did not start")
        XCTAssertFalse(app.webViews.staticTexts["Something went wrong. If the game looks stuck, close it and open it again."].exists, "the game shows an error")
    }

    /// the green strip behind the clock is the game's. An ad covers it
    private func gameOnTop() -> Bool {
        guard let screen = XCUIScreen.main.screenshot().image.cgImage, let corner = screen.cropping(to: CGRect(x: 6, y: 6, width: 1, height: 1)) else { return true }
        var rgba = [UInt8](repeating: 0, count: 4)
        let space = CGColorSpaceCreateDeviceRGB(), alpha = CGImageAlphaInfo.premultipliedLast.rawValue
        rgba.withUnsafeMutableBytes {
            CGContext(data: $0.baseAddress, width: 1, height: 1, bitsPerComponent: 8, bytesPerRow: 4, space: space, bitmapInfo: alpha)?
                .draw(corner, in: CGRect(x: 0, y: 0, width: 1, height: 1))
        }
        return rgba[1] > rgba[0] + 15 && rgba[1] > rgba[2] + 15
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
