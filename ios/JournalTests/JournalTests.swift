import XCTest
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
        // A private store lets tests run without touching the tester's journal.
        let store = WKWebsiteDataStore.nonPersistent()
        let first = JournalController(store: store)
        let browser = try XCTUnwrap(first.view as? WKWebView)
        try await waitForPage(browser)
        let scriptURL = try XCTUnwrap(Bundle(for: Self.self).url(forResource: "record-meal", withExtension: "js"))
        let meal = try await browser.callAsyncJavaScript(String(contentsOf: scriptURL, encoding: .utf8),
                                                        arguments: [:], in: nil, contentWorld: .page)
        XCTAssertNotNil(meal as? String)

        let second = JournalController(store: store)
        let reopened = try XCTUnwrap(second.view as? WKWebView)
        try await waitForPage(reopened)
        let result = try await reopened.callAsyncJavaScript("""
            const names = intakes(todayKey()).map(row => row.name);
            const photos = await listGuestStickerEntries();
            return names.includes('面包') && names.includes('鸡蛋') && photos.length === 1;
            """, arguments: [:], in: nil, contentWorld: .page)
        XCTAssertEqual(result as? Bool, true)
    }
}
