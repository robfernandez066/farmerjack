// swift-tools-version: 5.9
import PackageDescription

let package = Package(
    name: "FjAds",
    platforms: [.iOS(.v16)],
    products: [.library(name: "FjAds", targets: ["FjAds"])],
    dependencies: [
        // the same copy of Capacitor the app uses, written the way `cap sync` writes it
        .package(name: "capacitor-ios", path: "../../ios/App/CapApp-SPM/symlinks/capacitor-ios"),
        .package(url: "https://github.com/googleads/swift-package-manager-google-mobile-ads.git", exact: "13.13.0"),
        .package(url: "https://github.com/googleads/swift-package-manager-google-user-messaging-platform.git", exact: "3.1.0")
    ],
    targets: [
        .target(
            name: "FjAds",
            dependencies: [
                .product(name: "Capacitor", package: "capacitor-ios"),
                .product(name: "GoogleMobileAds", package: "swift-package-manager-google-mobile-ads"),
                .product(name: "GoogleUserMessagingPlatform", package: "swift-package-manager-google-user-messaging-platform")
            ],
            path: "ios/Sources/FjAds")
    ]
)
