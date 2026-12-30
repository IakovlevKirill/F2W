import SwiftUI
import AVKit

struct Page {
    var title: String
    var entries: [Entry]
    var url: String?
    var op=""
    var card:Entry?
}
@MainActor final class Model: ObservableObject {
    @Published var lang=UserDefaults.standard.string(forKey:"uiLang") ?? "ru" {
        didSet {UserDefaults.standard.set(lang,forKey:"uiLang")}
    }
    @Published var screen="Главная"
    @Published var query=""
    @Published var jobs=[Entry]()
    @Published var disk:DiskInfo?
    @Published var removing=false
    @Published var maintenance=false
    @Published var automaticUpdates = !UserDefaults.standard.bool(forKey:"hideUpdatePrompts") {
        didSet {UserDefaults.standard.set(!automaticUpdates,forKey:"hideUpdatePrompts")}
    }
    @Published var allowDirect = !UserDefaults.standard.bool(forKey:"systemProxyOnly") {
        didSet {
            UserDefaults.standard.set(!allowDirect,forKey:"systemProxyOnly")
            let mode=allowDirect ? "auto":"system"
            Task {do{_=try await engine.call("network","",mode)}catch{notice=error.localizedDescription}}
        }
    }
    @Published var checkingUpdate=false
    @Published var updateStatus=""
    var lastRead=Date.distantPast
    var readID=UUID()
    @Published var stack=[Page]()
    @Published var loading=false
    @Published var notice=""
    @Published var filter=""
    @Published var watching:Entry?
    @Published var chosen=0
    @Published var audio=[String]()
    @Published var position=[String:Double]()
    let player=AVPlayer()
    let engine=Bridge()
    var requestID=UUID()
    var timeObserver:Any?
    var group:AVMediaSelectionGroup?
    var local:[Entry] { jobs.filter{$0.status=="ready"} }
    @Published var openGroup:String?
    @Published var returnEpisodeKey:String?
    @Published var showAnime=true
    var season:[Entry] {
        let options=local.filter{$0.isOverlord}
        let recent=UserDefaults.standard.string(forKey:"recentOverlord")
        guard let group=(options.first(where:{$0.key==recent}) ?? options.first(where:{$0.key?.contains("-studioband-")==true}) ?? options.first)?.groupKey else {return []}
        return members(group)
    }
    var currentEpisode:Entry? {
        if let key=UserDefaults.standard.string(forKey:"recentOverlord"),let e=season.first(where:{$0.key==key}) {return e}
        return season.first
    }
    @Published var elapsed=0.0
    @Published var volume:Float=0.8 {didSet{ player.volume=volume;UserDefaults.standard.set(volume,forKey:"volume") }}
    @Published var muted=false {didSet{player.isMuted=muted}}
    @Published var paused=false
    @Published var speed:Float=1 {didSet{
        player.defaultRate=speed
        if player.rate>0 { player.rate=speed }
        UserDefaults.standard.set(speed,forKey:"speed")
    }}
    @Published var autoplay = !UserDefaults.standard.bool(forKey:"noAutoplay") {
        didSet{UserDefaults.standard.set(!autoplay,forKey:"noAutoplay")}
    }
    @Published var intervals=[0,90,90]
    var recent:[String] {
        get {UserDefaults.standard.stringArray(forKey:"recentFiles") ?? []}
        set {UserDefaults.standard.set(newValue,forKey:"recentFiles")}
    }
    var resumeEntry:Entry? {
        let options=local.filter{(position[$0.key ?? ""] ?? 0)>0}
        for key in recent { if let e=options.first(where:{$0.key==key}) {return e} }
        return options.first
    }
    var currentFile:Entry? {local.first{$0.key==watching?.key} ?? watching}
    var previousVideo:Entry? {
        guard let key=currentFile?.previousKey else{return nil}
        return local.first{$0.key==key}
    }
    var nextVideo:Entry? {
        guard let key=currentFile?.nextKey else{return nil}
        return local.first{$0.key==key}
    }
    var versions:[Entry] {
        guard let keys=currentFile?.versions else{return []}
        return local.filter{keys.contains($0.key ?? "")}
    }
    var shelf:[Entry] {
        var seen=Set<String>()
        return local.filter{e in
            guard let group=e.groupKey else {return true}
            return seen.insert(group).inserted
        }
    }
    func members(_ group:String)->[Entry] {
        local.filter{$0.groupKey==group}.sorted{$0.episodeNumber<$1.episodeNumber}
    }
    var downloads:[Entry] { jobs.filter{$0.status != "ready"} }
    init() {
        position=UserDefaults.standard.dictionary(forKey:"positions") as? [String:Double] ?? [:]
        let prefs=UserDefaults.standard
        if let v=prefs.object(forKey:"volume") as? Float {volume=v}
        if let v=prefs.object(forKey:"speed") as? Float, v>=0.5,v<=2 {speed=v}
        player.volume=volume
        player.defaultRate=speed
        do { try engine.start() } catch {notice=error.localizedDescription}
        timeObserver=player.addPeriodicTimeObserver(forInterval: CMTime(seconds:0.5,preferredTimescale:600),queue:.main) { [weak self] _ in
            Task { @MainActor in self?.tick() }
        }
        Task {
            checkUpdate(automatic:true)
            while !Task.isCancelled {
                await refresh()
                try? await Task.sleep(for:.seconds(1.5))
            }
        }
    }
    func refresh() async {
        guard !maintenance else{return}
        do {
            let count=local.count
            jobs=try await engine.call("jobs")
            if count != local.count || screen=="Хранилище" || !downloads.isEmpty || Date().timeIntervalSince(lastRead)>10 {
                await readStorage()
            }
        }
        catch {notice=error.localizedDescription}
    }
    func readStorage() async {
        let id=UUID()
        readID=id
        do {
            let info=try await engine.call("storage").first?.storage
            guard readID==id else{return}
            if disk != info {disk=info}
            lastRead=Date()
        } catch {notice=error.localizedDescription}
    }
    func resumeQueue(){
        Task {
            do {
                _=try await engine.call("resume")
                await refresh()
            } catch {notice=error.localizedDescription}
        }
    }
    func tick() {
        guard watching != nil else{return}
        let current=player.currentTime().seconds
        if current.isFinite {elapsed=max(0,current)}
        paused=player.timeControlStatus == .paused
        if abs(elapsed-(position[watching?.key ?? ""] ?? 0))>=2 {savePosition()}
    }
    func savePosition() {
        guard let e=watching,let k=e.key,let duration=e.duration else {return}
        let t=player.currentTime().seconds
        if t.isFinite && t>=0 {
            position[k]=(t>=duration-3 || t<2) ? 0:t
            UserDefaults.standard.set(position,forKey:"positions")
        }
    }
    // Only a user exit changes the destination. Replacing an item during
    // autoplay, version changes or stepping must keep the player on screen.
    func exitPlayback(){
        if let file=currentFile,let group=file.groupKey,screen=="Главная" || screen=="Медиатека" {
            navigate("Медиатека")
            openGroup=group
            returnEpisodeKey=file.key
        }else{leavePlayer()}
    }
    func leavePlayer() {
        player.pause()
        savePosition()
        player.replaceCurrentItem(with:nil)
        watching=nil
        audio=[]
        group=nil
    }
    func play(_ e:Entry,reset:Bool=false,at:Double?=nil) {
        guard let k=e.key, FileManager.default.fileExists(atPath:e.file.path) else {notice="Файл отсутствует на диске";return}
        leavePlayer()
        watching=e
        recent=Array(([k]+recent.filter{$0 != k}).prefix(80))
        let ranges=UserDefaults.standard.array(forKey:"skip."+(e.skipScope ?? k)) as? [Int]
        intervals=ranges?.count==3 ? ranges! : [0,90,90]
        paused=false
        elapsed=at ?? (reset ? 0:position[k] ?? 0)
        chosen=0
        if e.isOverlord { UserDefaults.standard.set(k,forKey:"recentOverlord") }
        let asset=AVURLAsset(url:e.file)
        let item=AVPlayerItem(asset:asset)
        player.replaceCurrentItem(with:item)
        if elapsed>0 {seek(elapsed)}
        player.play()
        Task {
            guard let g=try? await asset.loadMediaSelectionGroup(for:.audible),player.currentItem === item else {return}
            group=g
            audio=g.options.enumerated().map { n,opt in
                if let tracks=e.tracks,tracks.indices.contains(n) { return tracks[n].description }
                return opt.displayName
            }
            chosen=g.options.firstIndex(where:{$0==item.currentMediaSelection.selectedMediaOption(in:g)}) ?? 0
            if let pref=UserDefaults.standard.object(forKey:"audio-"+k) as? Int { choose(pref) }
        }
    }
    func choose(_ i:Int) {
        guard let g=group, g.options.indices.contains(i),let k=watching?.key else {return}
        player.currentItem?.select(g.options[i],in:g)
        chosen=i
        UserDefaults.standard.set(i,forKey:"audio-"+k)
    }
    func navigate(_ name:String) {
        leavePlayer()
        requestID=UUID()
        loading=false
        notice=""
        screen=name
        if name=="Хранилище" {Task {await readStorage()}}
        openGroup=nil
        returnEpisodeKey=nil
        filter=""
        stack=[]
    }
    func search(_ q:String) {
        let term=q.trimmingCharacters(in:.whitespacesAndNewlines)
        guard !term.isEmpty else { return }
        navigate("Поиск")
        query=term
        load("titles",lang,term,term,nil)
    }
    func load(_ op:String,_ id:String,_ arg:String,_ title:String,_ link:String?,card:Entry?=nil) {
        let current=UUID()
        requestID=current
        loading=true
        notice=""
        Task {
            do {
                let rows=try await engine.call(op,id,arg)
                guard current==requestID else {return}
                stack.append(Page(title:title,entries:rows,url:link,op:op,card:card))
                filter=""
            } catch {if current==requestID {notice=error.localizedDescription}}
            if current==requestID {loading=false}
        }
    }
    func external(_ value:String?) {
        guard let s=value,let url=URL(string:s),url.scheme=="https",
              ["animego.me","smotret-anime.co","smotret-anime.online","rutube.ru","www.tvmaze.com"].contains(url.host ?? "") else {
            notice="Нет доступной ссылки";return
        }
        NSWorkspace.shared.open(url)
    }
    func action(_ row:Entry) {
        if row.action=="cancel" {submit([row]);return}
        if let key=row.key,let saved=local.first(where:{$0.key==key}) {play(saved);return}
        switch row.action {
        case "title":load("seasons",row.id ?? "","",row.name,nil,card:row)
        case "variants":stack.append(Page(title:row.name,entries:row.variants ?? []));filter=""
        case "link":external(row.link)
        case "download","cancel":submit([row])
        case "notice":break
        default:load(row.action,row.id ?? "",row.name,row.name,row.link)
        }
    }
    func submit(_ rows:[Entry]) {
        Task {
            do {
                for e in rows { _=try await engine.call(e.action,e.id ?? "") }
                await refresh()
                if rows.first?.action=="download" { navigate("Загрузки") }
            } catch {notice=error.localizedDescription}
        }
    }
    func batch(_ rows:[Entry],_ quality:Int) {
        let done=Set(jobs.filter{$0.status != "error"}.compactMap{$0.key})
        let files=rows.compactMap{$0.variants?.first(where:{$0.quality==quality})}.filter{!done.contains($0.key ?? "")}
        guard !files.isEmpty else {notice="Все серии в этом качестве уже добавлены";return}
        confirmDownload(files,quality:quality,studio:"",season:nil)
    }
    func confirmDownload(_ files:[Entry],quality:Int,studio:String,season:Int?) {
        let alert=NSAlert()
        alert.messageText=L("Загрузить выбранное?")
        let heading=season.map{L("Сезон")+" "+String($0)} ?? ""
        let parts=[heading,L(studio),String(quality)+"p",L("Файлы")+" "+String(files.count)]
        alert.informativeText=parts.filter{!$0.isEmpty}.joined(separator:" · ")+"\n"+L("Будут добавлены только недостающие серии.")
        alert.addButton(withTitle:L("Скачать"))
        alert.addButton(withTitle:L("Отменить"))
        if alert.runModal() == .alertFirstButtonReturn {submit(files)}
    }
    func importVideo() {
        guard !maintenance else{return}
        let panel=NSOpenPanel()
        panel.allowsMultipleSelection=true
        panel.canChooseDirectories=false
        panel.message=L("MOV, MP4, M4V или MKV до 1 ГиБ. Видео пройдёт проверку и конвертацию.")
        guard panel.runModal() == .OK else {return}
        navigate("Загрузки")
        Task {
            do {for url in panel.urls {_=try await engine.call("import","",url.path)};await refresh()}
            catch { notice=error.localizedDescription }
        }
    }
}

struct Cinema: NSViewRepresentable {
    let player:AVPlayer
    @Binding var ready:Bool
    final class Coordinator {var display:NSKeyValueObservation?}
    func makeCoordinator()->Coordinator {Coordinator()}
    func makeNSView(context: Context) -> AVPlayerView {
        let v=AVPlayerView()
        v.controlsStyle = .none
        v.showsFullScreenToggleButton=false
        v.player=player
        context.coordinator.display=v.observe(\.isReadyForDisplay,options:[.initial,.new]) { view,_ in
            DispatchQueue.main.async {ready=view.isReadyForDisplay}
        }
        return v
    }
    func updateNSView(_ view: AVPlayerView,context:Context) {}
}
