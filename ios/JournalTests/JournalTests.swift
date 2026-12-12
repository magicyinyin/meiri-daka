import XCTest
import UIKit
import WebKit
@testable import OneBiteOnePage

@MainActor
final class JournalTests: XCTestCase {
    private func waitForPage(_ browser: WKWebView) async throws {
        for _ in 0..<200 {
            if (try? await browser.evaluateJavaScript("document.readyState === 'complete' && typeof startBook === 'function'")) as? Bool == true {
                return
            }
            try await Task.sleep(nanoseconds: 100_000_000)
        }
        throw NSError(domain: "JournalTests", code: 1, userInfo: [NSLocalizedDescriptionKey: "Bundled journal did not load"])
    }

    func testPhotographedMealAndSecondPortionSurviveReopening() async throws {
        // Use the same on-disk IndexedDB blob backend as the app, in a fresh test-only store.
        let identifier = UUID()
        let store = WKWebsiteDataStore(forIdentifier: identifier)
        addTeardownBlock { try await WKWebsiteDataStore.remove(forIdentifier: identifier) }
        let scene = try XCTUnwrap(UIApplication.shared.connectedScenes.compactMap { $0 as? UIWindowScene }.first)
        let previous = scene.keyWindow
        let window = UIWindow(windowScene: scene)
        defer {
            window.isHidden = true
            window.rootViewController = nil
            previous?.makeKeyAndVisible()
        }
        let first = JournalController(store: store)
        window.rootViewController = first
        window.makeKeyAndVisible()
        let browser = try XCTUnwrap(first.view as? WKWebView)
        try await waitForPage(browser)
        let scriptURL = try XCTUnwrap(Bundle(for: Self.self).url(forResource: "record-meal", withExtension: "js"))
        let meal = try await browser.callAsyncJavaScript(String(contentsOf: scriptURL, encoding: .utf8),
                                                        arguments: [:], in: nil, contentWorld: .page)
        XCTAssertNotNil(meal as? String)

        let second = JournalController(store: store)
        window.rootViewController = second
        let reopened = try XCTUnwrap(second.view as? WKWebView)
        try await waitForPage(reopened)
        let result = try await reopened.callAsyncJavaScript("""
            const names = intakes(todayKey()).map(row => row.name);
            const photos = await listGuestStickerEntries();
            const pending = await draftTransaction("readonly", store => store.index("owner").count(draftOwner()));
            const canvas = document.createElement('canvas');
            canvas.width = canvas.height = 192;
            canvas.getContext('2d').fillRect(0, 0, 192, 192);
            const candidates = await recognizeFood(canvas);
            return pending === 0 && names.length === 2 && names.includes('面包') && names.includes('鸡蛋') && photos.length === 1 && candidates?.length > 0;
            """, arguments: [:], in: nil, contentWorld: .page)
        XCTAssertEqual(result as? Bool, true)
    }
}
