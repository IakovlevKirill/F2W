import SwiftUI
import CryptoKit

let accentInk=Color(red:0.56,green:0.76,blue:1.0)
let secondaryInk=Color.white.opacity(0.64)
let tvArt="https://static.tvmaze.com/uploads/images/"
let animeArt="https://anilibria.top/storage/releases/posters/"
let banner=tvArt+"original_untouched/225/563237.jpg"
let overlordBanner=tvArt+"original_untouched/228/570210.jpg"
let overlordArt="https://smotret-anime.online/posters/16282.5648185934.jpg"
let catArt=animeArt+"2086/ElflOY8dSG2J3DQ2gKadfihCJOuGRxFK.jpg"

struct Pick:Identifiable {
    var id:String {title}
    var title:String
    var image:String
    var year:String
    var query:String
    init(_ title:String,_ image:String,_ year:String,_ query:String="") {
        self.title=title
        self.image=image.first=="a" ? animeArt+image.dropFirst()+".jpg" : tvArt+"medium_portrait/"+image+".jpg"
        self.year=year
        self.query=query.isEmpty ? title : query
    }
}
let picks=[
    Pick("Фрирен","a9542/PaDTDJMU3ybqwWr5BRXydhSM8qbwIhBd","2023"),
    Pick("Во все тяжкие","501/1253519","2008"),
    Pick("Настоящий детектив","490/1226764","2014"),
    Pick("Семья шпиона","a9161/cd7NdGwnpqSltVbZQZ9PEbWYVG98JSvj","2022"),
    Pick("Одни из нас","563/1409008","2023","The Last of Us"),
    Pick("Чёрное зеркало","564/1411764","2011","Black Mirror"),
    Pick("Игра престолов","498/1245274","2011"),
    Pick("Ван-Пис","a10290/9hzZgHAJRHkGWLE8zXC0vORihiaOkZe9","1999","Ван Пис"),
    Pick("Банши","504/1260183","2013")
]
func cover(_ e:Entry)->String? {
    if e.isOverlord || e.name.hasPrefix("Повелитель 2") {return overlordArt}
    if e.key=="ok-7297997474550-1-480" {return picks.last?.image}
    if e.key?.hasPrefix("anime-2086-")==true {return catArt}
    if let url=e.poster {return url}
    return picks.first(where:{e.name.hasPrefix($0.title)})?.image
}

struct Art: View {
    @EnvironmentObject var model:Model
    let source:String?
    @State private var image:NSImage?
    var body: some View {
        GeometryReader { geo in
            ZStack {
                LinearGradient(colors:[Color(white:0.21),Color(white:0.1)],startPoint:.topLeading,endPoint:.bottomTrailing)
                if let image {
                    Image(nsImage:image).resizable().scaledToFill().frame(width:geo.size.width,height:geo.size.height)
                } else { Image(systemName:"film.stack").foregroundStyle(secondaryInk) }
            }.frame(width:geo.size.width,height:geo.size.height).clipped()
        }.task(id:source) {
            image=nil
            guard let source,let url=URL(string:source),url.scheme=="https",
                  ["static.tvmaze.com","anilibria.top","smotret-anime.online"].contains(url.host ?? "") else {return}
            let folder=dataDir.appendingPathComponent("art")
            let key=SHA256.hash(data:Data(source.utf8)).map{String(format:"%02x",$0)}.joined()
            let file=folder.appendingPathComponent(key)
            if let cached=NSImage(contentsOf:file) {image=cached;return}
            guard let data=try? await model.engine.call("poster","",source).first?.name,
                  let bytes=Data(base64Encoded:data),bytes.count<8_000_000,
                  let pic=NSImage(data:bytes), !Task.isCancelled else {return}
            image=pic
            _=try? await model.engine.call("art",key,bytes.base64EncodedString())
        }
    }
}

struct RailButton:View {
    let symbol:String
    let label:String
    let active:Bool
    let count:Int
    @State private var hovered=false
    let action:()->Void
    var body:some View {
        Button(action:action) {
            HStack(spacing:12){
                Image(systemName:symbol).font(.system(size:15,weight:.medium)).frame(width:20).foregroundStyle(active ? accentInk : secondaryInk)
                Text(label).font(.system(size:14,weight:.medium)).lineLimit(1).minimumScaleFactor(0.9)
                Spacer()
                if count>0 {Text(String(count)).font(.caption).foregroundStyle(secondaryInk)}
            }.padding(.horizontal,13).frame(maxWidth:.infinity,minHeight:41,maxHeight:41)
                .background(.white.opacity(active ? 0.095 : hovered ? 0.055 : 0),in:RoundedRectangle(cornerRadius:11))
                .contentShape(Rectangle())
        }.buttonStyle(.plain).onHover{hovered=$0}
    }
}
struct Poster:View {
    let pick:Pick
    @State var hover=false
    var body:some View {
        VStack(alignment:.leading,spacing:7){
            Art(source:pick.image).aspectRatio(0.706,contentMode:.fit)
                .clipShape(RoundedRectangle(cornerRadius:13))
                .overlay(RoundedRectangle(cornerRadius:13).stroke(hover ? accentInk : Color.white.opacity(0.10),lineWidth:hover ? 2 : 1))
            Text(L(pick.title)).lineLimit(1).font(.system(size:14,weight:.semibold))
            Text(pick.year).font(.system(size:12)).foregroundStyle(secondaryInk)
        }.onHover {hover=$0}
    }
}

// The entire padded label is one accessible button, including the empty space.
struct MediaCardStyle:ButtonStyle {
    var radius:CGFloat=14
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @State private var hover=false
    func makeBody(configuration:Configuration)->some View {
        let shape=RoundedRectangle(cornerRadius:radius,style:.continuous)
        configuration.label
            .contentShape(Rectangle())
            .overlay {
                shape.fill(accentInk.opacity(hover ? 0.075:0))
                    .strokeBorder(accentInk.opacity(hover ? 0.4:0),lineWidth:1)
                    .allowsHitTesting(false)
            }
            .brightness(configuration.isPressed ? -0.07:0)
            .scaleEffect(reduceMotion ? 1:configuration.isPressed ? 0.995:hover ? 1.004:1)
            .animation(reduceMotion ? nil:.easeOut(duration:0.14),value:hover)
            .animation(reduceMotion ? nil:.easeOut(duration:0.08),value:configuration.isPressed)
            .onHover {hover=$0}
    }
}
