// 复用 Windows 交互稿中七颗页点的弧长、糖霜、抓取偏移和回弹曲线。
export function drawing(W,H,colors){
  const clamp=(n,a=0,b=1)=>Math.max(a,Math.min(b,n)),mix=(a,b,t)=>a+(b-a)*t;
  function smooth(n){const t=clamp(n);return t*t*(3-2*t);}
  function dock(side='右',track=H/2){
    const top=side==='上'
    return {side,x:top?clamp(track,65,W-65):side==='右'?W-7:7,y:top?7:clamp(track,65,H-65),
      angle:top?-Math.PI/2:0,bend:0,grip:0}
  }
  // 沿同一条中心线画烘焙外沿、糖霜和七个页色圆点。点距沿弧长保持 18。
  function pathPoint(s,p,normal=0){
    const k=p.bend*2*Math.PI/126
    const u=n=>k<.00001?0:(1-Math.cos(k*n))/k
    const v=n=>k<.00001?n:Math.sin(k*n)/k
    const dx=(u(s)-u(p.grip)+normal*Math.cos(k*s))*(p.side==='左'?-1:1)
    const dy=v(s)-v(p.grip)-normal*Math.sin(k*s)
    return [p.x+dx*Math.cos(p.angle)-dy*Math.sin(p.angle),p.y+dx*Math.sin(p.angle)+dy*Math.cos(p.angle)]
  }
  function center(p){
    let x=0,y=0
    for(let i=-3;i<=3;i++){
      const pt=pathPoint(i*18,p)
      x+=pt[0]/7;y+=pt[1]/7
    }
    return [x,y]
  }
  function fit(p){
    if(p.from){
      const [x0,y0]=center(p.from),[cx,cy]=center(p)
      p={...p,x:p.x+mix(x0,p.to.x,p.travel)-cx,y:p.y+mix(y0,p.to.y,p.travel)-cy}
    }
    // 靠边迅速成环时，优先让七点都留在屏幕内。
    const margin=7+4*p.bend
    let xs=[],ys=[]
    for(let i=-63;i<=63;i+=3){
      const [x,y]=pathPoint(i,p)
      xs.push(x);ys.push(y)
    }
    return {...p,x:p.x+clamp(0,margin-Math.min(...xs),W-margin-Math.max(...xs)),
      y:p.y+clamp(0,margin-Math.min(...ys),H-margin-Math.max(...ys))}
  }
  function rail(c,pose,variant){
    const p=pose,[cx,cy]=center(p)
    const icing=variant==='classic'?0:smooth((p.bend-.12)/.78),length=57+6*smooth((p.bend-.82)/.18)
    const pink=variant==='strawberry'
    c.save()
    const pulse=p.pulse||0
    c.translate(cx,cy)
    const horizontal=(p.to||p).side==='上'
    c.scale(1+pulse*(horizontal?.66:-1),1+pulse*(horizontal?-1:.66))
    c.translate(-cx,-cy)
    c.lineCap=c.lineJoin='round'
    function strip(width,color,dy=0,wiggle=0){
      c.beginPath()
      for(let i=0;i<=100;i++){
        const s=length*(i/50-1)
        const [x,y]=pathPoint(s,p,wiggle*(.78*Math.sin(.45*s)+.38*Math.sin(.8*s)))
        if(i)c.lineTo(x,y+dy);else c.moveTo(x,y+dy)
      }
      if(p.bend>=.999)c.closePath()
      c.strokeStyle=color;c.lineWidth=width;c.stroke()
    }
    c.shadowColor='#16203252';c.shadowBlur=10;c.shadowOffsetY=4
    strip(15+6*icing,'#3f34484a',icing)
    c.shadowColor='transparent'
    strip(14+6*icing,'#fffcf8')
    if(icing>0){
      c.globalAlpha=icing
      strip(14+6*icing,'#b65d2b',1.25*icing)
      strip(14+6*icing,'#e79347')
      strip(14+5*icing,'#ffc675',-.75*icing)
      strip(14+1.5*icing,pink?'#dc6b85':'#e9ac62',.35,icing)
      strip(14+1.5*icing,pink?'#ff9db6':'#ffe5b3',-1.2,icing)
      strip(13,pink?'#ffbdcc':'#fff2d9',-1.8,icing)
      for(let i=0;i<14;i++){
        let s=-49.5+i*9,offset=(i%2?1:-1)*(i%3?4:3.2)
        let [x,y]=pathPoint(s,p,offset)
        c.beginPath()
        c.moveTo(x-.95,y-1.6);c.lineTo(x+1,y+(i%3?-2.8:-.25))
        c.strokeStyle=i%3?'#fffef5':pink?'#ffeb89':'#f29b82';c.lineWidth=1.35;c.stroke()
      }
      c.globalAlpha=1
    }
    colors.forEach((color,i)=>{
      const [x,y]=pathPoint((i-3)*18,p)
      const dot=(x,y,r,color)=>{c.beginPath();c.arc(x,y, r,0,2*Math.PI);c.fillStyle=color;c.fill()}
      if(icing>0)dot(x,y+.65*icing,2.8,'rgba(104,49,22,'+icing*.29+')')
      dot(x,y-.48*icing,2.5,color)
      if(icing>0)dot(x-.8,y-1.55*icing,.8,'rgba(255,255,255,'+icing*.62+')')
    })
    c.restore()
  }
  function curvature(start,x,y){
    const away=start.side==='上'?y-7:start.side==='左'?x-7:W-7-x
    return smooth((away-4)/20)
  }
  function held(start,x,y,grip,bend=curvature(start,x,y)){
    return fit({...start,x,y,grip,bend})
  }
  function nearest(p){
    const [x,y]=center(p)
    return y<Math.min(x,W-x)?dock('上',x):dock(x<W/2?'左':'右',y)
  }
  // 按住时由距离控制，松手后由时间控制。回弹只改变形状，停靠点不参与振荡。
  function spring(ms){
    if(ms<=0||ms>=210)return 0
    return Math.sin(ms*.047)*Math.exp(-ms/80)*(1-smooth((ms-155)/55))
  }
  function settle(p,to,ms){
    if(ms>=530)return to
    const t=clamp(ms/340),turn=smooth(t/.91)
    const bend=p.bend*(1-.55*t-.45*smooth(t))
    const pulse=(p.pulse||0)*(1-smooth(ms/100))+.21*spring(ms-320)*p.bend
    return {...p,from:p,to,travel:smooth(t),angle:mix(p.angle,to.angle,turn),bend,pulse}
  }

  return {smooth,clamp,mix,rail,pathPoint,center,fit,dock,held,nearest,settle,spring};
}
