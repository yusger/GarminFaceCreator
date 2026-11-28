import {test,expect} from '@playwright/test';
import {layer,project} from '../src/domain';
import {designLayoutIssues} from '../src/designLayout';
test('critical text overlap rejects shared clock bounds and time/data collisions but excludes decorative geometry',()=>{
 const clock={...layer('time'),id:'clock',x:127,y:300,w:200,h:70,size:60,aod:true};
 const data={...layer('metric'),id:'distance',x:180,y:325,w:90,h:30,size:24};
 expect(designLayoutIssues([clock,data]).some(i=>i.code==='TEXT_COLLISION')).toBe(true);
 const minute={...clock,id:'minutes',timePart:'minutes' as const};expect(designLayoutIssues([clock,minute])).toHaveLength(4);
 expect(designLayoutIssues([clock,{...layer('circle'),x:0,y:0,w:454,h:454},{...layer('hand'),x:100,y:100,w:254,h:254}])).toEqual([]);
 expect(designLayoutIssues([clock,{...clock,id:'sleep',activeVisible:false,aod:true},{...data,y:390}]).filter(i=>i.message.startsWith('亮屏'))).toEqual([]);
});
test('measured text detects collisions outside declared rectangles',()=>{
 const a={...layer('metric'),id:'a',x:100,y:300,w:40,h:30},b={...layer('time'),id:'b',x:150,y:300,w:100,h:40};
 expect(designLayoutIssues([a,b])).toEqual([]);
 expect(designLayoutIssues([a,b],l=>({x:l.x,y:l.y,w:l.id==='a'?100:l.w,h:l.h})).length).toBeGreaterThan(0);
});

test('latest failed layouts expose duplicate centered hours and minutes independently of decorative polygons',async()=>{
 const {readFile}=await import('node:fs/promises');const cases=JSON.parse(await readFile('frontend/tests/fixtures/ai-layout-failures-20261128.json','utf8'));
 const {layer}=await import('../src/domain');const layers=cases[0].layers.filter(l=>['time','text','metric','date'].includes(l.kind)).map(l=>({...layer(l.kind),...l}));
 const issues=designLayoutIssues(layers);expect(issues.some(i=>i.layerId==='time_hours'&&i.code==='TEXT_COLLISION')).toBe(true);expect(issues.some(i=>i.layerId==='time_minutes')).toBe(true);
});
