import SwiftUI
import AVKit

func clockText(_ value:Double)->String {
    let n=Int(max(0,value.isFinite ? value:0))
    return n>=3600 ? String(format:"%d:%02d:%02d",n/3600,n/60%60,n%60) : String(format:"%d:%02d",n/60,n%60)
}

extension Entry {
    var versionName:String {
        [studio ?? tracks?.first?.title,quality.map{"\($0)p"}].compactMap{$0}.joined(separator:" · ")
    }
}
extension Model {
    var duration:Double {watching?.duration ?? 0}
    func seek(_ seconds:Double){
        elapsed=min(max(0,seconds),duration)
        player.seek(to:CMTime(seconds:elapsed,preferredTimescale:600),toleranceBefore:.zero,toleranceAfter:.zero)
    }
    func togglePlayback(){
        if player.timeControlStatus == .paused {
            if elapsed>=duration-0.25 {seek(0)}
            player.play();paused=false
        }else{player.pause();paused=true}
    }
    func adjustVolume(_ change:Float){
        muted=false;volume=min(1,max(0,volume+change))
    }
    var skipAction:String? {
        let start=Double(intervals[0]),end=start+Double(intervals[1]),credits=Double(intervals[2])
        if elapsed>=start && elapsed<end && end<duration-credits {return "Пропустить заставку"}
        if credits>0 && credits<duration/2 && elapsed>=duration-credits && elapsed<duration-0.25 {return "Пропустить титры"}
        return nil
    }
    func skip(){
        guard let action=skipAction else{return}
        if action=="Пропустить заставку" {seek(Double(intervals[0]+intervals[1]))}
        else {
            let finished=watching?.key
            if let next=nextVideo {play(next,reset:true)}else{exitPlayback()}
            if let finished {position[finished]=0;UserDefaults.standard.set(position,forKey:"positions")}
        }
    }
}

struct ResumeTile:View {
    @EnvironmentObject var m:Model
    let entry:Entry
    var body:some View{
        let t=m.position[entry.key ?? ""] ?? 0,d=entry.duration ?? 0
        Button{m.play(entry)} label:{
            HStack(spacing:15){
                Art(source:cover(entry)).frame(width:48,height:65).clipShape(RoundedRectangle(cornerRadius:8))
                VStack(alignment:.leading,spacing:6){
                    Text(L("Продолжить просмотр")).font(.caption.bold()).foregroundStyle(accentInk)
                    Text(displayTitle(entry.name)).font(.headline).lineLimit(1)
                    Text(entry.versionName).font(.caption).foregroundStyle(secondaryInk).lineLimit(1)
                }
                Spacer()
                VStack(alignment:.trailing,spacing:8){
                    Text(clockText(t)+" / "+clockText(d)).monospacedDigit().foregroundStyle(secondaryInk)
                    ProgressView(value:min(1,t/max(1,d))).frame(width:150)
                }
                Image(systemName:"play.circle.fill").font(.system(size:36)).foregroundStyle(accentInk)
            }.padding(14).background(.white.opacity(0.06),in:RoundedRectangle(cornerRadius:17)).contentShape(Rectangle())
        }.buttonStyle(MediaCardStyle(radius:17))
    }
}

struct PlayerOptions:View {
    @EnvironmentObject var m:Model
    var body:some View{
        VStack(alignment:.leading,spacing:13){
            Text(L("Воспроизведение")).font(.title2.bold())
            Toggle(L("Автопереход к следующей серии"),isOn:$m.autoplay).toggleStyle(.switch)
            Picker(L("Скорость"),selection:$m.speed){
                ForEach([Float(0.5),0.75,1,1.25,1.5,1.75,2],id:\.self){v in Text(String(format:"%g×",v)).tag(v)}
            }
            if m.versions.count>1 {
                Picker(L("Версия на диске"),selection:Binding(get:{m.watching?.key ?? ""},set:{key in
                    if let file=m.versions.first(where:{$0.key==key}) {m.play(file,at:m.elapsed)}
                })){
                    ForEach(m.versions,id:\.key){e in Text(e.versionName.isEmpty ? e.name:e.versionName).tag(e.key ?? "")}
                }
            }
            if m.audio.count>1 {
                Picker(L("Звук"),selection:Binding(get:{m.chosen},set:{m.choose($0)})){
                    ForEach(m.audio.indices,id:\.self){i in Text(m.audio[i]).tag(i)}
                }
            } else {Label(m.watching?.tracks?.first?.description ?? L("Одна дорожка"),systemImage:"waveform").foregroundStyle(secondaryInk)}
            Divider()
            ForEach(0..<3,id:\.self){i in
                HStack{
                    Text(L(["Начало заставки","Длина заставки","Титры до конца"][i]))
                    Spacer()
                    let value=Binding<Int>(get:{m.intervals[i]},set:{n in
                        m.intervals[i]=min(i==0 ? 21600:1800,max(0,n))
                        if let e=m.watching {UserDefaults.standard.set(m.intervals,forKey:"skip."+(e.skipScope ?? e.key ?? ""))}
                    })
                    TextField("",value:value,format:.number.grouping(.never)).frame(width:65).multilineTextAlignment(.trailing)
                    Stepper("",value:value,in:0...(i==0 ? 21600:1800),step:5).labelsHidden()
                }
            }
            Text(L("Интервалы в секундах для этого сезона или видео. Ноль отключает пропуск.")).font(.caption).foregroundStyle(secondaryInk)
            Divider()
            Text(L("Горячие клавиши")).font(.headline)
            Text(L("Пробел — пауза · ← → 10 с · ↑ ↓ звук · F экран · M без звука · E серии · P назад · N далее · S пропуск")).foregroundStyle(secondaryInk)
        }.fixedSize(horizontal:false,vertical:true).padding(20).frame(width:380)
    }
}

private struct PlayerEpisodes:View {
    @EnvironmentObject var m:Model
    let current:Entry
    let close:()->Void

    private var seasons:[(number:Int,files:[Entry])] {
        guard let group=current.saved?.group else{return []}
        let files=m.local.filter{$0.saved?.group==group && $0.saved?.episode != nil}
        let grouped=Dictionary(grouping:files){$0.saved?.season ?? 1}
        return grouped.keys.sorted().map { season in
            let rows=grouped[season,default:[]].sorted {
                if $0.episodeNumber != $1.episodeNumber {return $0.episodeNumber < $1.episodeNumber}
                if $0.voice != $1.voice {return $0.voice < $1.voice}
                return ($0.quality ?? 0) > ($1.quality ?? 0)
            }
            return (season,rows)
        }
    }

    private func row(_ file:Entry)->some View {
        let selected=file.key==current.key
        let position=selected ? m.elapsed : m.position[file.key ?? ""] ?? 0
        let duration=file.duration ?? 0
        return Button {
            close()
            if !selected {m.play(file)}
        } label:{
            HStack(spacing:16) {
                VStack(alignment:.leading,spacing:4){
                    Text(L("Серия")+" "+file.episodeNumber.formatted(.number.grouping(.never)))
                        .font(.system(size:15,weight:.semibold)).foregroundStyle(selected ? accentInk:.white)
                    HStack(spacing:8) {
                        Text(file.versionName).lineLimit(1)
                        if duration>0 {Text(clockText(duration)).monospacedDigit().fixedSize()}
                    }.font(.caption).foregroundStyle(secondaryInk)
                    if position>1 && duration>0 {
                        ProgressView(value:min(position,duration),total:duration).controlSize(.small)
                    }
                }
                Spacer(minLength:0)
                Image(systemName:selected ? "checkmark.circle.fill":"play.fill")
                    .foregroundStyle(selected ? accentInk:secondaryInk).font(.system(size:15))
            }.padding(.horizontal,13).padding(.vertical,9)
                .background(accentInk.opacity(selected ? 0.16:0),in:RoundedRectangle(cornerRadius:10))
        }.buttonStyle(MediaCardStyle(radius:10))
            .accessibilityAddTraits(selected ? .isSelected:[])
    }

    var body:some View {
        let groups=seasons
        let height=groups.reduce(0){$0+36+$1.files.count*66}
        VStack(spacing:10){
            HStack {
                VStack(alignment:.leading,spacing:3){
                    Text(L("Серии")).font(.title2.bold())
                    Text(displayTitle(current.saved?.title ?? current.groupTitle))
                        .lineLimit(1).foregroundStyle(secondaryInk)
                }
                Spacer()
                Button(action:close){
                    Image(systemName:"xmark").frame(width:32,height:32).background(.white.opacity(0.08),in:Circle())
                }.buttonStyle(.plain).accessibilityLabel(L("Закрыть"))
            }.padding(.horizontal,6)
            Divider()
            ScrollViewReader { reader in
                ScrollView {
                    LazyVStack(alignment:.leading,spacing:4){
                        ForEach(groups,id:\.number){group in
                            Text(L("Сезон")+" "+String(group.number))
                                .font(.callout.bold()).foregroundStyle(accentInk).padding(.horizontal,12).padding(.vertical,6)
                            ForEach(group.files,id:\.key){file in row(file).id(file.key ?? "")}
                        }
                    }.padding(.trailing,6)
                }.frame(maxHeight:CGFloat(min(350,height)))
                    .onAppear {
                        if let key=current.key {DispatchQueue.main.async{reader.scrollTo(key,anchor:.center)}}
                    }
            }
        }.padding(14).frame(width:400)
            .background(Color(red:0.115,green:0.126,blue:0.158).opacity(0.98),in:RoundedRectangle(cornerRadius:18))
            .overlay(RoundedRectangle(cornerRadius:18).stroke(.white.opacity(0.15)))
            .shadow(color:.black.opacity(0.45),radius:20,y:6)
    }
}

struct PlayerScreen:View {
    @EnvironmentObject var m:Model
    let entry:Entry
    @State private var options=false
    @State private var episodes=false
    @State private var drag:Double?
    @State private var monitor:Any?
    @State private var active=Date()
    @State private var window:NSWindow?
    @State private var enteredFull=false
    @State private var ready=false
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    func fullscreen(){
        guard let window else{return}
        enteredFull = !window.styleMask.contains(.fullScreen)
        window.toggleFullScreen(nil)
    }
    func handle(_ event:NSEvent)->Bool {
        guard !options,event.window===window,event.modifierFlags.intersection([.command,.control,.option]).isEmpty else{return false}
        active=Date()
        switch event.keyCode {
        case 14:if serial && !event.isARepeat {episodes.toggle()}
        case 49: if !event.isARepeat {m.togglePlayback()}
        case 123:m.seek(m.elapsed-10)
        case 124:m.seek(m.elapsed+10)
        case 125:m.adjustVolume(-0.05)
        case 126:m.adjustVolume(0.05)
        case 3:if !event.isARepeat {fullscreen()}
        case 46:if !event.isARepeat {m.muted.toggle()}
        case 35:if !event.isARepeat,let previous=m.previousVideo {m.play(previous)}
        case 45:if !event.isARepeat,let next=m.nextVideo {m.play(next)}
        case 1:if !event.isARepeat {m.skip()}
        case 53:
            if episodes {episodes=false}
            else if window?.styleMask.contains(.fullScreen)==true {fullscreen()} else {m.exitPlayback()}
        default:return false
        }
        return true
    }
    var show:Bool {episodes || options || drag != nil || m.paused || Date().timeIntervalSince(active)<3}
    var serial:Bool {entry.saved?.episode != nil}
    func episodeButton(_ label:String,_ icon:String,_ shortcut:String,trailing:Bool=false,
                       enabled:Bool=true,action:@escaping ()->Void)->some View {
        Button(action:action){
            HStack(spacing:8){
                if !trailing {Image(systemName:icon).foregroundStyle(accentInk)}
                Text(L(label)).lineLimit(1)
                if trailing {Image(systemName:icon).foregroundStyle(accentInk)}
            }.font(.system(size:14,weight:.semibold))
                .padding(.horizontal,16).frame(height:36)
                .background(label=="Серии" ? accentInk.opacity(episodes ? 0.35:0.22):Color.white.opacity(0.13),in:Capsule())
        }.buttonStyle(MediaCardStyle(radius:18)).disabled(!enabled).opacity(enabled ? 1:0.4)
            .accessibilityLabel(L(label)).help(L(label)+" ("+shortcut+")")
    }
    var episodeControls:some View {
        HStack(spacing:10){
            episodeButton("Предыдущая серия","chevron.left","P",enabled:m.previousVideo != nil){
                if let file=m.previousVideo {m.play(file)}
            }
            episodeButton("Серии","list.bullet","E"){
                active=Date();episodes.toggle()
            }
            episodeButton("Следующая серия","chevron.right","N",trailing:true,enabled:m.nextVideo != nil){
                if let file=m.nextVideo {m.play(file)}
            }
        }
    }
    var bar:some View{
        VStack(spacing:12){
            if serial {episodeControls}
            HStack{
                Text(clockText(drag ?? m.elapsed)).monospacedDigit()
                Slider(value:Binding(get:{min(drag ?? m.elapsed,max(1,m.duration))},set:{drag=$0}),in:0...max(1,m.duration),onEditingChanged:{editing in
                    if !editing,let t=drag {m.seek(t);drag=nil;active=Date()}
                })
                Text(clockText(m.duration)).monospacedDigit()
            }
            HStack(spacing:15){
                Button{m.togglePlayback()}label:{Image(systemName:m.paused ? "play.fill":"pause.fill").frame(width:23)}
                Button{m.seek(m.elapsed-10)}label:{Image(systemName:"gobackward.10")}
                Button{m.seek(m.elapsed+10)}label:{Image(systemName:"goforward.10")}
                Button{m.muted.toggle()}label:{Image(systemName:m.muted || m.volume==0 ? "speaker.slash.fill":"speaker.wave.2.fill")}.help(L("Громкость"))
                Slider(value:Binding(get:{m.muted ? 0:m.volume},set:{m.muted=false;m.volume=$0}),in:0...1).frame(width:105)
                Spacer()
                Button{episodes=false;options=true}label:{
                    Label(String(format:"%g×",m.speed),systemImage:"slider.horizontal.3")
                }.help(L("Воспроизведение")).popover(isPresented:$options,arrowEdge:.bottom){PlayerOptions().environmentObject(m)}
                Button{fullscreen()}label:{Image(systemName:"arrow.up.left.and.arrow.down.right")}.help(L("На весь экран"))
            }.font(.system(size:19,weight:.medium)).buttonStyle(.plain)
        }.padding(24).background(LinearGradient(colors:[.clear,.black.opacity(0.95)],startPoint:.top,endPoint:.bottom))
    }
    var body:some View {
        ZStack{
            Color.black
            Cinema(player:m.player,ready:$ready).allowsHitTesting(false)
            ZStack {
                RadialGradient(colors:[Color(red:0.10,green:0.15,blue:0.22),.black],center:.center,startRadius:0,endRadius:480)
                VStack(spacing:15) {
                    ArrowLogo().fill(accentInk).frame(width:40,height:34)
                    Text(displayTitle(entry.name)).font(.headline).lineLimit(1)
                    ProgressView().controlSize(.small).accessibilityLabel(L("Открываем видео…"))
                }.padding(.horizontal,40)
            }.opacity(ready ? 0:1).allowsHitTesting(false).accessibilityHidden(ready)
                .animation(reduceMotion || !ready ? nil:.easeOut(duration:0.17),value:ready)
            if episodes {
                Color.black.opacity(0.18).contentShape(Rectangle()).onTapGesture{episodes=false;active=Date()}
            } else {
                Color.clear.contentShape(Rectangle()).onTapGesture(count:2){fullscreen()}.onTapGesture{m.togglePlayback()}
            }
            VStack(spacing:0){
                HStack(spacing:18){
                    Button{m.exitPlayback()}label:{Label(L("Назад"),systemImage:"chevron.left")}
                    Text(displayTitle(entry.name)).font(.headline).lineLimit(1)
                    Spacer()
                    Text(entry.versionName).foregroundStyle(secondaryInk).lineLimit(1)
                }.padding(24).background(LinearGradient(colors:[.black.opacity(0.8),.clear],startPoint:.top,endPoint:.bottom))
                .opacity(show ? 1:0).allowsHitTesting(show)
                Spacer()
                if episodes {
                    PlayerEpisodes(current:entry){episodes=false;active=Date()}
                        .transition(.opacity.combined(with:.offset(y:6)))
                }else if let action=m.skipAction {
                    Button(L(action)){m.skip()}.controlSize(.large).buttonStyle(.borderedProminent)
                        .frame(maxWidth:.infinity,alignment:.trailing).padding(.trailing,24)
                }
                bar.opacity(show ? 1:0).allowsHitTesting(show)
            }
        }.animation(reduceMotion ? nil:.easeOut(duration:0.14),value:episodes)
        .onContinuousHover{phase in if case .active=phase {active=Date()}}
        .onAppear{
            window=NSApp.keyWindow ?? NSApp.windows.first{$0.title=="F2W"}
            monitor=NSEvent.addLocalMonitorForEvents(matching:.keyDown){event in handle(event) ? nil:event}
        }.onDisappear{
            if let monitor {NSEvent.removeMonitor(monitor);self.monitor=nil}
            if enteredFull,window?.styleMask.contains(.fullScreen)==true {fullscreen()}
        }.onChange(of:entry.key){_,_ in drag=nil;active=Date();options=false;episodes=false}
        .onReceive(NotificationCenter.default.publisher(for:.AVPlayerItemDidPlayToEndTime)){event in
            guard let item=event.object as? AVPlayerItem,item===m.player.currentItem else{return}
            m.savePosition()
            // AVPlayer can still pause the player as it finishes delivering this notification.
            DispatchQueue.main.async {
                guard item===m.player.currentItem,m.autoplay,let next=m.nextVideo else{return}
                m.play(next,reset:true)
            }
        }
    }
}
