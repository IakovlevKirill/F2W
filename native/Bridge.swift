import Foundation
import AppKit

let project:URL = {
    let fm=FileManager.default
    let support=fm.urls(for:.applicationSupportDirectory,in:.userDomainMask)[0].appendingPathComponent("F2W")
    let legacy=fm.homeDirectoryForCurrentUser.appendingPathComponent("WebstormProjects/reel-scout")
    if !fm.fileExists(atPath:support.appendingPathComponent(".data/.settings.sqlite").path),
       fm.fileExists(atPath:legacy.appendingPathComponent(".data/.settings.sqlite").path) {return legacy}
    return support
}()
let dataDir = project.appendingPathComponent(".data")
struct Track: Decodable {
    let lang: String
    let title: String
    var description: String {
        let name = ["rus":"Русский", "eng":"Английский", "jpn":"Японский", "kor":"Корейский"][lang] ?? (lang == "und" ? "" : lang)
        return name.isEmpty ? L(title) : L(name) + " · " + L(title)
    }
}
struct Entry: Decodable {
    var storage:DiskInfo?
    var directory:String?
    var previousKey:String?
    var nextKey:String?
    var skipScope:String?
    var versions:[String]?
    var saved:SavedInfo?
    var id: String?
    var name: String
    var provider: String
    var action: String
    var poster: String?
    var link: String?
    var year: String?
    var quality: Int?
    var duration: Double?
    var size: Int?
    var tracks: [Track]?
    var variants: [Entry]?
    var stage: String?
    var progress: Int?
    var status: String?
    var season: Int?
    var number: Double?
    var series: String?
    var collection: String?
    var labels: [String:String]?
    var localizedName:String {
        let lang=UserDefaults.standard.string(forKey:"uiLang") ?? "ru"
        return labels?[lang] ?? displayTitle(name)
    }
    var category: String?
    var count: Int?
    var catalogTitle: String?
    var hasPair: Bool?
    var groupTitle: String {
        if let title=catalogTitle,let n=season {return displayTitle(title)+" · "+L("Сезон")+" "+String(n)}
        return displayTitle(name.components(separatedBy:" · ").first ?? name)
    }
    var isOverlord: Bool { key?.hasPrefix("boom-100-")==true }
    var studio: String?
    var voice: String { studio ?? tracks?.first?.title ?? provider }
    var groupKey: String? {
        if let collection {return collection}
        guard let k=key else {return nil}
        if k.hasPrefix("boom-") { return k.split(separator:"-").prefix(3).joined(separator:"-")+"-"+String(quality ?? 0) }
        if k.hasPrefix("anime-") {return k.split(separator:"-").prefix(2).joined(separator:"-")+"-"+String(quality ?? 0)}
        if let saved,saved.episode != nil {return "episodes:"+saved.group+":"+String(saved.season ?? 0)}
        return nil
    }
    var episodeNumber: Double {
        saved?.episode ?? number ?? Double(key?.split(separator:"-").dropLast().last.map(String.init) ?? "") ?? 0
    }
    var key: String?
    var filename: String?
    var file: URL {
        let root=directory.map{URL(fileURLWithPath:$0)} ?? dataDir.appendingPathComponent("library")
        return root.appendingPathComponent((key ?? "") + ".mp4")
    }
    var info: String {
        var parts = [displayTitle(provider)]
        if let y=year, !y.isEmpty { parts.append(y) }
        if let q=quality { parts.append("\(q)p") }
        if let t=duration, t.isFinite && t>0 && t<1000000 { parts.append(String(format:"%d:%02d",Int(t)/60,Int(t)%60)) }
        if let s=size { parts.append(fileSize(s)) }
        if let ts=tracks,!ts.isEmpty { parts.append(ts.count == 1 ? ts[0].description : L("Дорожек")+" "+String(ts.count)) }
        return parts.joined(separator:"   ·   ")
    }
}
struct Reply: Decodable {
    let seq: Int
    var result: [Entry]?
    var error: String?
}
struct Failure: LocalizedError {
    var message: String
    var errorDescription: String? { message }
    init(_ msg:String) { message=msg }
}

@MainActor final class Bridge {
    private let worker=Process(), input=Pipe(), output=Pipe()
    private var next=0
    private var pending=[Int:CheckedContinuation<[Entry], Error>]()
    private var buffer=Data()
    func start() throws {
        let bundle=Bundle.main
        try FileManager.default.createDirectory(at:project,withIntermediateDirectories:true)
        worker.currentDirectoryURL=project
        worker.executableURL=bundle.bundleURL.appendingPathComponent("Contents/MacOS/node")
        worker.arguments=[bundle.resourceURL!.appendingPathComponent("engine/desktop.js").path]
        worker.standardInput=input
        worker.standardOutput=output
        worker.environment=["F2W_NETWORK":UserDefaults.standard.bool(forKey:"systemProxyOnly") ? "system":"auto","HOME":NSHomeDirectory(),"PATH":"/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin"]
        output.fileHandleForReading.readabilityHandler = { [weak self] handle in
            let bytes=handle.availableData
            if bytes.isEmpty { handle.readabilityHandler=nil }
            Task { @MainActor in self?.receive(bytes) }
        }
        try worker.run()
    }
    func stop() {
        try? input.fileHandleForWriting.close()
    }
    private func receive(_ data:Data) {
        if data.isEmpty {
            for c in pending.values { c.resume(throwing:Failure("Сервис остановился. Откройте приложение заново.")) }
            pending.removeAll()
            return
        }
        buffer.append(data)
        while let end=buffer.firstIndex(of:10) {
            let line=Data(buffer[..<end])
            buffer.removeSubrange(...end)
            do {
                let r=try JSONDecoder().decode(Reply.self,from:line)
                guard let c=pending.removeValue(forKey:r.seq) else { continue }
                if let e=r.error { c.resume(throwing:Failure(e)) }
                else { c.resume(returning:r.result ?? []) }
            } catch {
                if let obj=try? JSONSerialization.jsonObject(with:line) as? [String:Any], let seq=obj["seq"] as? Int {
                    pending.removeValue(forKey:seq)?.resume(throwing:Failure("Не удалось прочитать ответ каталога"))
                }
                NSLog("Reel Scout: %@",String(describing:error))
            }
        }
    }
    func call(_ op:String,_ id:String="",_ arg:String="") async throws -> [Entry] {
        guard worker.isRunning else {throw Failure("Не удалось запустить сервис")}
        next+=1
        let seq=next
        var line=try JSONSerialization.data(withJSONObject:["op":op,"seq":seq,"id":id,"arg":arg])
        line.append(10)
        return try await withCheckedThrowingContinuation { c in
            pending[seq]=c
            do { try input.fileHandleForWriting.write(contentsOf:line) }
            catch {pending.removeValue(forKey:seq)?.resume(throwing:error)}
        }
    }
}
