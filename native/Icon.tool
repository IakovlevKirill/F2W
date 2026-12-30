import AppKit

let folder=CommandLine.arguments[1]
func rgb(_ r:CGFloat,_ g:CGFloat,_ b:CGFloat,_ a:CGFloat=1)->CGColor {
    CGColor(srgbRed:r/255,green:g/255,blue:b/255,alpha:a)
}
func colors(_ c:[CGColor])->CGGradient {
    CGGradient(colorsSpace:CGColorSpace(name:CGColorSpace.sRGB),colors:c as CFArray,locations:nil)!
}
for n in [16,32,128,256,512] {
    for s in 1...2 {
        let dim=n*s
        let ctx=CGContext(data:nil,width:dim,height:dim,bitsPerComponent:8,bytesPerRow:0,
            space:CGColorSpace(name:CGColorSpace.sRGB)!,bitmapInfo:CGImageAlphaInfo.premultipliedLast.rawValue)!
        ctx.translateBy(x:0,y:CGFloat(dim))
        ctx.scaleBy(x:CGFloat(dim)/1024,y:-CGFloat(dim)/1024)
        let rect=CGRect(x:72,y:72,width:880,height:880)
        let tile=CGPath(roundedRect:rect,cornerWidth:196,cornerHeight:196,transform:nil)
        ctx.saveGState()
        ctx.setShadow(offset:CGSize(width:0,height:-10),blur:20,color:rgb(0,0,0,0.35))
        ctx.addPath(tile);ctx.setFillColor(rgb(11,17,28));ctx.fillPath()
        ctx.restoreGState()
        ctx.addPath(tile);ctx.clip()
        ctx.drawLinearGradient(colors([rgb(34,54,78),rgb(14,24,37),rgb(7,11,18)]),
            start:CGPoint(x:280,y:70),end:CGPoint(x:520,y:960),options:[.drawsBeforeStartLocation,.drawsAfterEndLocation])
        ctx.saveGState()
        ctx.translateBy(x:66,y:326)
        ctx.rotate(by:-0.14)
        ctx.scaleBy(x:1,y:0.34)
        ctx.drawRadialGradient(colors([rgb(168,222,255,0.86),rgb(84,150,230,0.36),rgb(61,131,222,0)]),
            startCenter:.zero,startRadius:0,endCenter:.zero,endRadius:742,options:[])
        ctx.scaleBy(x:1,y:0.27)
        ctx.drawRadialGradient(colors([rgb(215,244,255,0.85),rgb(119,188,255,0.21),rgb(90,149,232,0)]),
            startCenter:.zero,startRadius:0,endCenter:.zero,endRadius:696,options:[])
        ctx.restoreGState()
        ctx.addPath(tile);ctx.setLineWidth(10);ctx.setStrokeColor(rgb(190,221,255,0.27));ctx.strokePath()
        let mark=CGMutablePath()
        mark.addLines(between:arrowVertices.map{CGPoint(x:191+$0.x*641,y:250+$0.y*533)})
        mark.closeSubpath()
        ctx.setShadow(offset:CGSize(width:0,height:-6),blur:16,color:rgb(9,24,56,0.34))
        ctx.addPath(mark);ctx.setFillColor(rgb(134,182,251));ctx.fillPath()
        ctx.setShadow(offset:.zero,blur:0,color:nil)
        ctx.addPath(mark);ctx.clip()
        ctx.drawLinearGradient(colors([rgb(212,243,255),rgb(143,196,255),rgb(105,147,244)]),
            start:CGPoint(x:356,y:270),end:CGPoint(x:566,y:760),options:[.drawsBeforeStartLocation,.drawsAfterEndLocation])
        let data=NSBitmapImageRep(cgImage:ctx.makeImage()!).representation(using:.png,properties:[:])!
        try! data.write(to:URL(fileURLWithPath:folder+"/icon_\(n)x\(n)"+(s==1 ? "":"@2x")+".png"))
    }
}
