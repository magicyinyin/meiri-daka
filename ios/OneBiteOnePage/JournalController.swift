import UIKit
import WebKit

final class JournalController: UIViewController, WKNavigationDelegate, WKUIDelegate, WKDownloadDelegate {
    // Keep this origin stable across updates. WebKit keys the local journal and photos by origin.
    private let origin = URL(string: "https://journal.yikouyiye.invalid/")!
    private var browser: WKWebView!
    private var exports: [ObjectIdentifier: URL] = [:]
    private let journalStore: WKWebsiteDataStore

    init(store: WKWebsiteDataStore = .default()) {
        journalStore = store
        super.init(nibName: nil, bundle: nil)
    }

    required init?(coder: NSCoder) { fatalError("Use init(store:)") }

    override func loadView() {
        let config = WKWebViewConfiguration()
        config.websiteDataStore = journalStore
        browser = WKWebView(frame: .zero, configuration: config)
        browser.navigationDelegate = self
        browser.uiDelegate = self
        browser.scrollView.contentInsetAdjustmentBehavior = .never
        browser.underPageBackgroundColor = UIColor(red: 1, green: 0.97, blue: 0.94, alpha: 1)
        view = browser
    }

    override func viewDidLoad() {
        super.viewDidLoad()
        openJournal()
    }

    private func openJournal() {
        guard let file = Bundle.main.url(forResource: "journal", withExtension: "html"),
              let html = try? Data(contentsOf: file, options: .mappedIfSafe) else {
            presentError("未能读取随 App 安装的手账页面。")
            return
        }
        let response = URLResponse(url: origin, mimeType: "text/html",
                                   expectedContentLength: html.count, textEncodingName: "utf-8")
        browser.loadSimulatedRequest(URLRequest(url: origin), response: response, responseData: html)
    }

    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
        openJournal()
    }

    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction,
                 decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        let url = action.request.url
        if action.shouldPerformDownload && url?.scheme == "blob"
            && action.sourceFrame.securityOrigin.host == origin.host {
            decisionHandler(.download)
        } else if url == origin && action.targetFrame?.isMainFrame == true {
            decisionHandler(.allow)
        } else {
            decisionHandler(.cancel)
            // Use the existing Safari sign-in flow and browser session for the account journal.
            if action.navigationType == .linkActivated, url?.scheme == "https", let url {
                UIApplication.shared.open(url)
            }
        }
    }

    func webView(_ webView: WKWebView, navigationAction: WKNavigationAction, didBecome download: WKDownload) {
        download.delegate = self
    }

    func download(_ download: WKDownload, decideDestinationUsing response: URLResponse,
                  suggestedFilename: String, completionHandler: @escaping (URL?) -> Void) {
        guard (suggestedFilename as NSString).pathExtension.lowercased() == "daka" else {
            completionHandler(nil)
            return
        }
        let folder = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString, isDirectory: true)
        do {
            try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
            let file = folder.appendingPathComponent((suggestedFilename as NSString).lastPathComponent)
            exports[ObjectIdentifier(download)] = file
            completionHandler(file)
        } catch {
            completionHandler(nil)
            presentError("暂时无法保存备份文件，请再试一次。")
        }
    }

    func downloadDidFinish(_ download: WKDownload) {
        guard let url = exports.removeValue(forKey: ObjectIdentifier(download)) else { return }
        let share = UIActivityViewController(activityItems: [url], applicationActivities: nil)
        share.popoverPresentationController?.sourceView = view
        share.completionWithItemsHandler = { _, _, _, _ in
            try? FileManager.default.removeItem(at: url.deletingLastPathComponent())
        }
        present(share, animated: true)
    }

    func download(_ download: WKDownload, didFailWithError error: Error, resumeData: Data?) {
        if let url = exports.removeValue(forKey: ObjectIdentifier(download)) {
            try? FileManager.default.removeItem(at: url.deletingLastPathComponent())
            presentError("手账备份未能导出，请重试。")
        }
    }

    private func presentError(_ message: String) {
        let alert = UIAlertController(title: "一口一页", message: message, preferredStyle: .alert)
        alert.addAction(UIAlertAction(title: "知道了", style: .default))
        present(alert, animated: true)
    }

    func webView(_ webView: WKWebView, runJavaScriptAlertPanelWithMessage message: String,
                 initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping () -> Void) {
        let alert = UIAlertController(title: nil, message: message, preferredStyle: .alert)
        alert.addAction(UIAlertAction(title: "知道了", style: .default) { _ in completionHandler() })
        present(alert, animated: true)
    }

    func webView(_ webView: WKWebView, runJavaScriptConfirmPanelWithMessage message: String,
                 initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping (Bool) -> Void) {
        let alert = UIAlertController(title: nil, message: message, preferredStyle: .alert)
        alert.addAction(UIAlertAction(title: "取消", style: .cancel) { _ in completionHandler(false) })
        alert.addAction(UIAlertAction(title: "确认", style: .default) { _ in completionHandler(true) })
        present(alert, animated: true)
    }
}
