import SwiftUI

struct TitleList:View {
    @EnvironmentObject var m:Model
    let entries:[Entry]
    var body:some View {
        HStack {
            Text("«"+(m.stack.first?.title ?? m.query)+"»").font(.title2.bold()).lineLimit(1)
            Spacer()
            Button(L("По площадкам")){m.load("search","",m.stack.first?.title ?? m.query,m.stack.first?.title ?? m.query,nil)}
                .buttonStyle(.plain).foregroundStyle(secondaryInk)
        }
        if entries.isEmpty {
            Text(L("Совпадений нет")).font(.headline)
            Text(L("Попробуйте другое название или источник.")).foregroundStyle(secondaryInk)
        }
        LazyVStack(spacing:10){
            ForEach(entries,id:\.id){e in
                Button { m.action(e) } label:{
                    HStack(spacing:18) {
                        Art(source:cover(e)).frame(width:68,height:95).clipShape(RoundedRectangle(cornerRadius:9))
                        VStack(alignment:.leading,spacing:8) {
                            Text(e.localizedName).font(.title3.bold()).lineLimit(2)
                            Text([L(e.category=="anime" ? "Аниме":e.category=="film" ? "Фильм":"Сериал"),e.year].compactMap{$0}.joined(separator:"   ·   ")).foregroundStyle(secondaryInk)
                        }
                        Spacer()
                        Label(L("Открыть"),systemImage:"chevron.right").labelStyle(.titleOnly).foregroundStyle(accentInk)
                        Image(systemName:"chevron.right").foregroundStyle(accentInk)
                    }.padding(12).padding(.trailing,8).background(.white.opacity(0.055),in:RoundedRectangle(cornerRadius:15)).contentShape(Rectangle())
                }.buttonStyle(MediaCardStyle(radius:15))
            }
        }
    }
}

struct TitleDetail:View {
    @EnvironmentObject var m:Model
    let title:Entry
    let seasons:[Entry]
    @State private var selected=""
    @State private var choices=[Entry]()
    @State private var studio=""
    @State private var quality=0
    @State private var busy=true
    @State private var retry=0
    @State private var issue=""
    var season:Entry? { seasons.first{$0.id==selected} ?? seasons.first{$0.season==title.season} ?? seasons.first }
    var voices:[String] {
        var seen=Set<String>()
        return choices.map{$0.name}.filter{seen.insert($0).inserted}
    }
    var qualities:[Int] { choices.filter{$0.name==studio}.compactMap{$0.quality}.sorted(by:>) }
    var selection:Entry? { choices.first{$0.name==studio && $0.quality==quality} }
    var episodes:[Entry] { selection?.variants ?? [] }
    var remaining:[Entry] {episodes.filter{e in e.action=="download" && !m.jobs.contains{$0.key==e.key && $0.status != "error"}}}
    var isFilm:Bool { title.category=="film" }
    var body:some View {
        HStack(alignment:.top,spacing:24) {
            Art(source:season?.poster ?? cover(title)).frame(width:152,height:220).clipShape(RoundedRectangle(cornerRadius:14))
            VStack(alignment:.leading,spacing:13) {
                Text(title.localizedName).font(.system(size:28,weight:.bold)).tracking(-0.7).lineLimit(2)
                if !isFilm {
                    HStack {
                        Text(L("Сезон")).foregroundStyle(secondaryInk)
                        Picker("",selection:Binding(get:{season?.id ?? ""},set:{selected=$0;busy=true;choices=[]})){
                            ForEach(seasons,id:\.id){s in
                                Text(s.name+(s.year.map{"    ·    "+$0} ?? "")).tag(s.id ?? "")
                            }
                        }.labelsHidden().frame(width:144)
                    }
                }
                if busy {
                    HStack{ProgressView().controlSize(.small);Text(L("Подбираем варианты…"))}
                } else if choices.isEmpty {
                    Text(issue.isEmpty ? L("Нет подходящих загрузок") : message(issue)).foregroundStyle(secondaryInk)
                    Button(L("Повторить")){retry+=1}
                } else {
                    HStack(spacing:18) {
                        VStack(alignment:.leading,spacing:5) {
                            Text(L("Озвучка")).foregroundStyle(secondaryInk)
                            Picker("",selection:Binding(get:{studio},set:{value in
                                studio=value
                                if !qualities.contains(quality) {quality=choices.first{$0.name==value}?.quality ?? 0}
                            })) {
                                ForEach(voices,id:\.self){v in Text(L(v)).tag(v)}
                            }.labelsHidden().frame(minWidth:160,maxWidth:260)
                        }
                        VStack(alignment:.leading,spacing:5) {
                            Text(L("Качество")).foregroundStyle(secondaryInk)
                            Picker("",selection:$quality){
                                ForEach(qualities,id:\.self){q in Text(String(q)+"p").tag(q)}
                            }.labelsHidden().frame(width:110)
                        }
                    }
                    if !remaining.isEmpty {
                        Button { m.confirmDownload(remaining,quality:quality,studio:studio,season:isFilm ? nil:season?.season) } label:{
                            Label(L(isFilm ? "Скачать":"Скачать серии")+(isFilm ? "":"  ·  "+String(remaining.count)),systemImage:"arrow.down.circle.fill")
                                .font(.headline).padding(.horizontal,18).frame(height:38).background(accentInk,in:Capsule()).foregroundStyle(.black)
                        }.buttonStyle(.plain)
                    } else if let saved=m.local.first(where: { $0.key==episodes.first?.key }) {
                        Button {m.play(saved)} label:{Label(L("Смотреть"),systemImage:"play.fill")}.controlSize(.large)
                    } else {Button(L("Загрузки")){m.navigate("Загрузки")}}
                }
            }.frame(maxWidth:.infinity,alignment:.leading)
        }.padding(20).background(.white.opacity(0.05),in:RoundedRectangle(cornerRadius:19))
        .task(id:(season?.id ?? "")+String(retry)) {
            busy=true
            issue=""
            do {
                guard let id=season?.id else { busy=false;return }
                let items=try await m.engine.call("choices",id)
                guard !Task.isCancelled else{return}
                choices=items
                if !voices.contains(studio) {studio=voices.first ?? ""}
                if !qualities.contains(quality) {quality=choices.first{$0.name==studio}?.quality ?? 0}
            } catch {
                guard !Task.isCancelled else{return}
                choices=[]
                issue=error.localizedDescription
            }
            busy=false
        }
        if !busy,let option=selection {
            HStack {
                if !isFilm {
                    Text(L("Серии")+"  "+String(episodes.count)+" / "+String(option.count ?? episodes.count)).font(.title3.bold())
                }
                Spacer()
                Label(L("Автовыбор источника"),systemImage:"wand.and.stars").foregroundStyle(accentInk)
            }
            if episodes.count < (option.count ?? 0) { Text(L("Доступна только часть сезона")).foregroundStyle(.orange) }
            if option.hasPair==true && !remaining.isEmpty { Text(L("Проверим качество каждой серии при загрузке")).font(.callout).foregroundStyle(secondaryInk) }
            LazyVStack(spacing:7) {
                ForEach(episodes,id:\.id){e in
                    let job=m.jobs.first(where:{$0.key==e.key})
                    let name=isFilm ? title.localizedName:L("Серия")+" "+String(format:"%02d",Int(e.number ?? 0))
                    if let job,job.status=="ready" {
                        Button {m.play(job)} label:{
                            HStack {
                                Text(name).fontWeight(.semibold)
                                Spacer()
                                Label(L("На этом Mac"),systemImage:"checkmark.circle.fill").foregroundStyle(accentInk)
                                Label(L("Смотреть"),systemImage:"play.fill").fontWeight(.semibold)
                            }.padding(13).background(.white.opacity(0.045),in:RoundedRectangle(cornerRadius:11))
                        }.buttonStyle(MediaCardStyle(radius:11))
                    } else {
                    HStack {
                        Text(name).fontWeight(.semibold)
                        Spacer()
                        if let job,job.status != "error" {
                            Button(L("Загрузки")){m.navigate("Загрузки")}
                        } else if e.action=="download" {
                            Button(L("Скачать")){m.action(e)}
                        } else {Button(L("Повторить")){retry+=1}}
                    }.padding(13).background(.white.opacity(0.045),in:RoundedRectangle(cornerRadius:11))
                    }
                }
            }
        }
    }
}
