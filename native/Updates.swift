import AppKit
import Foundation

struct AppUpdate:Decodable {
    static var installed:String {Bundle.main.object(forInfoDictionaryKey:"CFBundleShortVersionString") as? String ?? "?"}
    let version:String?
    let size:Int?
    let digest:String?
    let file:String?

    static func run(_ tool:String,_ args:[String]) throws -> Data {
        let process=Process(),output=Pipe()
        process.executableURL=URL(fileURLWithPath:tool)
        process.arguments=args
        process.standardOutput=output
        process.standardInput=FileHandle.nullDevice
        process.environment=["F2W_NETWORK":UserDefaults.standard.bool(forKey:"systemProxyOnly") ? "system":"auto","HOME":NSHomeDirectory(),"PATH":"/usr/bin:/bin:/usr/sbin:/sbin","TMPDIR":NSTemporaryDirectory()]
        try process.run()
        let bytes=output.fileHandleForReading.readDataToEndOfFile()
        process.waitUntilExit()
        guard process.terminationStatus==0 else {throw Failure("Update failed")}
        return bytes
    }
    static func fetch(_ expected:AppUpdate?=nil) throws -> AppUpdate {
        let bin=Bundle.main.bundleURL.appendingPathComponent("Contents/MacOS/node")
        let script=Bundle.main.resourceURL!.appendingPathComponent("engine/lib/update.js")
        var args=[script.path,"mac"]
        if let version=expected?.version,let digest=expected?.digest {args += [version,digest]}
        return try JSONDecoder().decode(AppUpdate.self,from:run(bin.path,args))
    }
    static func prepare(_ image:URL,version:String,installed:URL) throws -> URL {
        let fm=FileManager.default
        let mount=fm.temporaryDirectory.appendingPathComponent("F2W-mount-"+UUID().uuidString)
        let parent=installed.deletingLastPathComponent().appendingPathComponent(".f2w-update-"+UUID().uuidString)
        let staged=parent.appendingPathComponent("F2W.app")
        try fm.createDirectory(at:mount,withIntermediateDirectories:false,attributes:[.posixPermissions:0o700])
        defer {_ = rmdir(mount.path)}
        _=try run("/usr/bin/hdiutil",["attach","-readonly","-nobrowse","-noautoopen","-mountpoint",mount.path,image.path])
        defer {_ = try? run("/usr/bin/hdiutil",["detach",mount.path])}
        try fm.createDirectory(at:parent,withIntermediateDirectories:false,attributes:[.posixPermissions:0o700])
        do {
            _=try run("/usr/bin/ditto",[mount.appendingPathComponent("F2W.app").path,staged.path])
            _=try run("/usr/bin/codesign",["--verify","--strict","--deep",staged.path])
            guard (try staged.resourceValues(forKeys:[.isSymbolicLinkKey])).isSymbolicLink != true,
                let bundle=Bundle(url:staged),bundle.bundleIdentifier=="local.reelscout.desktop",
                bundle.object(forInfoDictionaryKey:"CFBundleShortVersionString") as? String == version,
                fm.isExecutableFile(atPath:staged.appendingPathComponent("Contents/MacOS/ReelScout").path),
                fm.isExecutableFile(atPath:staged.appendingPathComponent("Contents/MacOS/node").path)
            else {throw Failure("Invalid application")}
            return staged
        } catch {try? fm.removeItem(at:parent);throw error}
    }
    func stage() throws -> URL {
        let package=try Self.fetch(self)
        guard let path=package.file,let version=version,package.version==version else {throw Failure("Invalid update")}
        let image=URL(fileURLWithPath:path)
        defer {try? FileManager.default.removeItem(at:image);_=rmdir(image.deletingLastPathComponent().path)}
        return try Self.prepare(image,version:version,installed:Bundle.main.bundleURL)
    }
    static func swap(_ a:URL,_ b:URL)->Bool {
        renamex_np(a.path,b.path,UInt32(RENAME_SWAP))==0
    }
}

extension Model {
    var updateBusy:Bool {
        maintenance || removing || loading || watching != nil || downloads.contains{$0.status != "error"}
    }
    func checkUpdate(automatic:Bool=false) {
        guard !checkingUpdate, !maintenance, !automatic || automaticUpdates else{return}
        checkingUpdate=true
        updateStatus="Проверяем обновления…"
        Task {
            defer {checkingUpdate=false}
            do {
                let next=try await Task.detached(priority:.utility){try AppUpdate.fetch()}.value
                guard let version=next.version,let size=next.size else {
                    updateStatus="Установлена последняя версия"
                    return
                }
                updateStatus="Обновление доступно в настройках"
                if automatic {
                    while automaticUpdates && (updateBusy || !NSApp.isActive || NSApp.modalWindow != nil || NSApp.keyWindow==nil){
                        try await Task.sleep(for:.seconds(2))
                    }
                    guard automaticUpdates else{return}
                }
                guard !updateBusy else{updateStatus="Сначала завершите или отмените загрузки";return}
                let alert=NSAlert()
                alert.messageText="F2W  "+AppUpdate.installed+"  →  "+version
                alert.informativeText=L("Скачать обновление и перезапустить F2W?")
                alert.addButton(withTitle:L("Позже"))
                alert.addButton(withTitle:L("Обновить")+" · "+fileSize(size))
                alert.showsSuppressionButton=true
                alert.suppressionButton?.title=L("Больше не показывать")
                alert.suppressionButton?.state=automaticUpdates ? .off:.on
                let choice=alert.runModal()
                automaticUpdates=alert.suppressionButton?.state != .on
                guard choice == .alertSecondButtonReturn, !updateBusy else{return}
                maintenance=true
                updateStatus="Загружаем и проверяем обновление…"
                let staged=try await Task.detached(priority:.userInitiated){try next.stage()}.value
                let current=Bundle.main.bundleURL
                guard AppUpdate.swap(staged,current) else {
                    try? FileManager.default.removeItem(at:staged.deletingLastPathComponent())
                    throw Failure("Swap failed")
                }
                let config=NSWorkspace.OpenConfiguration()
                config.createsNewApplicationInstance=true
                do {
                    _=try await NSWorkspace.shared.openApplication(at:current,configuration:config)
                    try? FileManager.default.trashItem(at:staged,resultingItemURL:nil)
                    _=rmdir(staged.deletingLastPathComponent().path)
                    NSApp.terminate(nil)
                } catch {
                    if !AppUpdate.swap(staged,current){NSWorkspace.shared.activateFileViewerSelecting([staged])}
                    else {try? FileManager.default.removeItem(at:staged.deletingLastPathComponent())}
                    throw error
                }
            } catch {
                if updateStatus=="Загружаем и проверяем обновление…" {
                    maintenance=false
                    updateStatus="Не удалось установить обновление. Повторите позже."
                    notice=updateStatus
                } else {updateStatus=automatic ? "":"Не удалось проверить обновления. Повторите позже."}
            }
        }
    }
}
