// swift-tools-version: 5.9
import PackageDescription
import AppleProductTypes

let package = Package(
    name: "SpaceRunner",
    platforms: [
        .iOS("17.0")
    ],
    products: [
        .iOSApplication(
            name: "SpaceRunner",
            targets: ["SpaceRunner"],
            bundleIdentifier: "com.musemain.spacerunner",
            teamIdentifier: "",
            displayVersion: "1.0",
            bundleVersion: "1",
            appIcon: .placeholder(icon: .rocket),
            accentColor: .presetColor(.blue),
            supportedDeviceFamilies: [
                .pad,
                .phone
            ],
            supportedInterfaceOrientations: [
                .portrait,
                .landscapeLeft,
                .landscapeRight(.when(device: .pad))
            ],
            additionalInfoPlistContentFilePath: "AdditionalInfo.plist"
        )
    ],
    targets: [
        .executableTarget(
            name: "SpaceRunner",
            path: "Sources/SpaceRunner",
            linkerSettings: [
                .linkedLibrary("sqlite3")
            ]
        )
    ]
)
