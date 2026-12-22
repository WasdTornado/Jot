// @vitest-environment jsdom
import { expect, test, vi } from 'vitest';
import { notePath } from '../../Website/experience/motion';
import { createPlacement } from '../../Website/experience/placement';

test.each([
 ['宽屏吸顶', {x:678.1,y:245.9,scale:.96}, {x:851,y:40,scale:.85}],
 ['宽屏向左拖动后', {x:678.1,y:245.9,scale:.96}, {x:10,y:351,scale:.85}],
 ['窄屏向右拖动后', {x:428.4,y:140.5,scale:.77}, {x:487,y:200,scale:.62}],
 ['顶部贴边', {x:760,y:202,scale:.96}, {x:408,y:19,scale:.97}],
])('%s正反向都从当前便签直接过渡到实际落点', (_,from,to)=>{
 const path=t=>notePath(t,from,to);
 const start=path(0),end=path(1);
 expect(path(.19)).toEqual(start);
 expect(start.px).toBe(from.x);
 expect(start.py).toBe(from.y);
 expect(start.ratio*to.scale).toBeCloseTo(from.scale);
 expect(end).toEqual({px:to.x,py:to.y,ratio:1});
 const progress=Array.from({length:101},(_,i)=>i/100);
 const forward=progress.map(path);
 expect(progress.reverse().map(path).reverse()).toEqual(forward);
 for(let i=1;i<forward.length;i++){
  const a=forward[i],b=forward[i-1];
  const fraction=(a.px-start.px)/(end.px-start.px);
  expect(fraction).toBeGreaterThanOrEqual(0);
  expect(fraction).toBeLessThanOrEqual(1);
  expect(a.py).toBeCloseTo(from.y+(to.y-from.y)*fraction);
  expect(Math.abs(a.px-b.px)).toBeLessThanOrEqual(.023*Math.abs(end.px-start.px));
 }
});

test('桌面重排和圆点回调不能覆盖滚动中的变换，结束后恢复拖动落点',()=>{
 document.body.innerHTML='<div id="stage" class="on-board"><div class="scenes"></div><div id="desk"><div class="bar"></div><div id="panel"></div></div></div>';
 const desk=document.querySelector('#desk'),panel=desk.querySelector('#panel');
 Object.defineProperties(desk,{clientWidth:{value:1267},clientHeight:{value:826}});
 Object.defineProperties(panel,{offsetWidth:{value:408},offsetHeight:{value:398}});
 const placement=createPlacement(desk,panel,()=>true,vi.fn(),()=>null);
 placement.refresh();
 placement.start(540,100);
 placement.move(210,240);
 placement.end();
 const position=placement.current(),end=panel.style.transform;
 placement.travelling(true);
 panel.style.transform='translate3d(665px,220px,0) scale(1.1)';
 const moving=panel.style.transform;
 placement.refresh();
 placement.follow({side:'左',y:200});
 expect(panel.style.transform).toBe(moving);
 expect(placement.current()).toEqual(position);
 placement.travelling(false);
 expect(panel.style.transform).toBe(end);
 document.body.replaceChildren();
});
