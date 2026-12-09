// swift-tools-version: 6.0
import PackageDescription
let package = Package(name: "GFoundation", platforms: [.macOS(.v14), .iOS("26.0")],
    products: [.library(name: "GFoundation", targets: ["GFoundation"])],
    targets: [.target(name: "GFoundation"), .testTarget(name: "GFoundationTests", dependencies: ["GFoundation"])])
