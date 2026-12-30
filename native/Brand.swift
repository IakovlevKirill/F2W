import SwiftUI

// Normalized outline shared by the sidebar mark and the generated .icns.
let arrowVertices:[CGPoint] = [
    .init(x:0.00,y:0.995),.init(x:0.285,y:0.105),.init(x:0.748,y:0.105),
    .init(x:0.765,y:0.00),.init(x:1.00,y:0.213),.init(x:0.701,y:0.43),
    .init(x:0.72,y:0.32),.init(x:0.47,y:0.32),.init(x:0.42,y:0.473),
    .init(x:0.663,y:0.473),.init(x:0.597,y:0.678),.init(x:0.353,y:0.678),
    .init(x:0.25,y:0.995)
]
struct ArrowLogo:Shape {
    func path(in rect:CGRect)->Path {
        var path=Path()
        path.addLines(arrowVertices.map{CGPoint(x:rect.minX+$0.x*rect.width,y:rect.minY+$0.y*rect.height)})
        path.closeSubpath()
        return path
    }
}
