import SwiftUI

struct SavedInfo:Decodable {
    let group,title,revision:String
    let bytes:Int
    let season:Int?
    let episode:Double?
}

private extension Array where Element==Entry {
    var bytes:Int {reduce(0){$0+($1.saved?.bytes ?? 0)}}
    var fileCount:String {L("Файлы")+"  "+String(count)}
}

private struct SavedTitle:Identifiable {
    let id:String
    let files:[Entry]
    let seasons:[Int]
    let bytes:Int
    var name:String {displayTitle(files.first?.saved?.title ?? "")}
    init(id:String,files:[Entry]) {
        self.id=id
        self.files=files.sorted {
            let a=($0.saved?.season ?? 0,$0.saved?.episode ?? 0,$0.key ?? "")
            let b=($1.saved?.season ?? 0,$1.saved?.episode ?? 0,$1.key ?? "")
            return a<b
        }
        seasons=Set(files.compactMap{$0.saved?.season}).sorted()
        bytes=files.bytes
    }
}

private struct RemoveButton:View {
    @EnvironmentObject var m:Model
    let label:String
    let detail:String
    let files:[Entry]
    @State private var hovered=false
    var body:some View {
        Button {
            m.confirmRemoval(files,label:label,detail:detail)
        } label:{
            Image(systemName:"trash").font(.system(size:14,weight:.medium))
                .foregroundStyle(hovered ? Color.red : secondaryInk)
                .frame(width:34,height:34)
                .background(.red.opacity(hovered ? 0.13:0),in:RoundedRectangle(cornerRadius:9))
                .contentShape(Rectangle())
        }.buttonStyle(.plain)
        .disabled(m.removing || m.jobs.contains{$0.status=="active"})
        .onHover{hovered=$0}
        .help(L(label)+" · "+detail)
        .accessibilityLabel(L(label)+" · "+detail)
    }
}

private struct SavedCard:View {
    let title:SavedTitle
    @State private var expanded=false
    @State private var openSeasons=Set<Int>()
    var canExpand:Bool {!title.seasons.isEmpty || title.files.count>1}
    var seasonList:String {
        if title.seasons.isEmpty {return ""}
        let seasons=title.seasons.map(String.init).joined(separator:", ")
        return L(title.seasons.count==1 ? "Сезон":"Сезоны")+" "+seasons
    }
    var subtitle:String {
        if !seasonList.isEmpty {return seasonList+"   ·   "+title.files.fileCount}
        return title.files.count>1 ? title.files.fileCount : format(title.files[0])
    }
    func format(_ entry:Entry)->String {
        [entry.quality.map{String($0)+"p"},L(entry.voice)].compactMap{$0}.joined(separator:"   ·   ")
    }
    func arrow(_ open:Bool)->some View {
        Image(systemName:"chevron.right").font(.system(size:11,weight:.bold))
            .foregroundStyle(open ? accentInk:secondaryInk).rotationEffect(.degrees(open ? 90:0)).frame(width:14)
    }
    func amount(_ bytes:Int)->some View {
        Text(fileSize(bytes)).monospacedDigit().fontWeight(.semibold).fixedSize()
    }
    var body:some View {
        VStack(spacing:0) {
            HStack(spacing:14) {
                Button {
                    if canExpand {withAnimation(.easeOut(duration:0.16)){expanded.toggle()}}
                } label:{
                    HStack(spacing:14) {
                        arrow(expanded).opacity(canExpand ? 1:0)
                        Art(source:cover(title.files[0])).frame(width:39,height:54).clipShape(RoundedRectangle(cornerRadius:7))
                        VStack(alignment:.leading,spacing:6) {
                            Text(title.name).font(.system(size:16,weight:.semibold)).lineLimit(2)
                            Text(subtitle).font(.callout).foregroundStyle(secondaryInk).lineLimit(1)
                        }
                        Spacer()
                        amount(title.bytes).foregroundStyle(accentInk).font(.system(size:15))
                    }.padding(.vertical,12).contentShape(Rectangle())
                }.buttonStyle(.plain)
                RemoveButton(label:"Удалить тайтл",detail:seasonList.isEmpty ? title.name : title.name+" · "+seasonList,files:title.files)
            }
            if expanded {
                if title.seasons.isEmpty {episodes(title.files,context:title.name)}
                ForEach(title.seasons,id:\.self){number in
                    let files=title.files.filter{$0.saved?.season==number}
                    let name=L("Сезон")+" "+String(number)
                    let detail=title.name+" · "+name
                    Divider()
                    HStack(spacing:14){
                        Button {
                            withAnimation(.easeOut(duration:0.15)) {
                                if !openSeasons.insert(number).inserted {openSeasons.remove(number)}
                            }
                        } label:{
                            HStack(spacing:14) {
                                arrow(openSeasons.contains(number))
                                Text(name).font(.headline)
                                Text(files.fileCount).foregroundStyle(secondaryInk)
                                Spacer()
                                amount(files.bytes)
                            }.frame(height:49).contentShape(Rectangle())
                        }.buttonStyle(.plain)
                        RemoveButton(label:"Удалить сезон",detail:detail,files:files)
                    }.padding(.leading,28)
                    if openSeasons.contains(number){episodes(files,context:detail)}
                }
            }
        }.padding(.leading,17).padding(.trailing,12)
        .background(.white.opacity(0.05),in:RoundedRectangle(cornerRadius:16))
    }
    func episodes(_ files:[Entry],context:String)->some View {
        ForEach(files,id:\.key){e in
            let episode=e.saved?.episode.map{L("Серия")+" "+$0.formatted(.number.grouping(.never))} ?? L("Видео")
            let detail=[context,episode,format(e)].joined(separator:" · ")
            Divider().padding(.leading,56)
            HStack(spacing:14){
                Text(episode).fontWeight(.medium).frame(minWidth:88,alignment:.leading)
                Text(format(e)).foregroundStyle(secondaryInk).lineLimit(1)
                Spacer()
                amount(e.saved?.bytes ?? 0)
                RemoveButton(label:e.saved?.episode==nil ? "Удалить видео":"Удалить серию",detail:detail,files:[e])
            }.padding(.leading,56).frame(height:44)
        }
    }
}

struct SavedLibrary:View {
    @EnvironmentObject var m:Model
    private var titles:[SavedTitle] {
        let groups=Dictionary(grouping:m.local.filter{$0.saved != nil}){$0.saved?.group ?? ""}
        return groups.map{SavedTitle(id:$0.key,files:$0.value)}.sorted{
            $0.bytes==$1.bytes ? $0.id<$1.id : $0.bytes>$1.bytes
        }
    }
    var body:some View {
        VStack(alignment:.leading,spacing:10){
            HStack {
                Text(L("На этом Mac")).font(.title2.bold())
                Spacer()
                if m.removing {ProgressView().controlSize(.small)}
                else if m.jobs.contains(where:{$0.status=="active"}) {
                    Text(L("Дождитесь окончания обработки")).foregroundStyle(secondaryInk)
                } else if !m.local.isEmpty {
                    Text(L("Сначала самые большие")).foregroundStyle(secondaryInk)
                }
            }.padding(.bottom,3)
            if m.local.isEmpty {Text(L("Пока нет видео")).foregroundStyle(secondaryInk)}
            ForEach(titles){title in SavedCard(title:title)}
        }
    }
}

extension Model {
    func confirmRemoval(_ files:[Entry],label:String,detail:String) {
        guard !removing,!files.isEmpty,watching==nil else{return}
        let items=files.compactMap{ e -> [String:String]? in
            guard let key=e.key,let saved=e.saved else{return nil}
            return ["key":key,"revision":saved.revision]
        }
        guard items.count==files.count else{return}
        let alert=NSAlert()
        alert.alertStyle = .warning
        alert.messageText=L(label)+(lang=="zh" ? "？" : lang=="fr" ? " ?" : "?")
        alert.informativeText=detail+"\n\n"+files.fileCount+"   ·   "+fileSize(files.bytes)+"\n"+L("Файлы F2W и прогресс просмотра будут удалены безвозвратно.")
        alert.addButton(withTitle:L("Отменить")).keyEquivalent="\r"
        alert.addButton(withTitle:L("Удалить")).hasDestructiveAction=true
        guard alert.runModal() == .alertSecondButtonReturn else{return}
        removing=true
        notice=""
        Task {
            defer {removing=false}
            do {
                let data=try JSONEncoder().encode(items)
                _=try await engine.call("remove","",String(decoding:data,as:UTF8.self))
            } catch {notice=error.localizedDescription}
            await refresh()
            let defaults=UserDefaults.standard
            for key in files.compactMap(\.key) where !local.contains(where:{$0.key==key}) {
                position.removeValue(forKey:key)
                defaults.removeObject(forKey:"audio-"+key)
                if defaults.string(forKey:"recentOverlord")==key {defaults.removeObject(forKey:"recentOverlord")}
            }
            defaults.set(position,forKey:"positions")
        }
    }
}
