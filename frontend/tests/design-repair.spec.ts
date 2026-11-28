import {test,expect} from '@playwright/test';
import Ajv2020 from 'ajv/dist/2020.js';
import failures from './fixtures/ai-design-failures-20261128.json' with {type:'json'};
import {parseDesign,normalizeDesignResponse,designResponseSchema,designPayload,type DesignChoices} from '../src/aiDesign';
import {validPolygon,polygonArea} from '../src/geometry';
import {designRepairScope,designRepairPayload,mergeDesignRepair} from '../src/designRepair';
const c=failures[0].choices as DesignChoices;
function good(){return JSON.parse(normalizeDesignResponse(JSON.stringify(failures[0].response)).raw);}
test('logged font conflicts have explicit local choices while original responses and geometry remain unchanged',()=>{
 for(const sample of failures){const raw=JSON.stringify(sample.response),fix=normalizeDesignResponse(raw),after=JSON.parse(fix.raw);expect(JSON.stringify(sample.response)).toBe(raw);
  sample.response.layers.forEach((layer,i)=>{const next=after.layers[i];for(const k of ['x','y','w','h','source','id','name','kind'])expect(next[k]).toEqual(layer[k]);});
  for(const edit of fix.edits.filter(e=>e.field==='garminFont')){expect(edit.requiresReview).toBe(true);expect(after.layers.find(l=>l.id===edit.layerId).fontId).toBeTruthy();expect(after.layers.find(l=>l.id===edit.layerId).garminFont).toBeUndefined();}
  expect(normalizeDesignResponse(fix.raw).edits).toEqual([]);
 }
 const unknown=good();unknown.layers[5].fontId='invented';unknown.layers[5].garminFont='small';expect(normalizeDesignResponse(JSON.stringify(unknown)).edits).toEqual([]);
});
test('equivalent polygon cleanup preserves area and rejects crossing or out-of-range shapes',()=>{
 const raw=JSON.stringify(failures[2].response),fix=normalizeDesignResponse(raw),after=JSON.parse(fix.raw);
 for(const l of failures[2].response.layers.filter(l=>l.kind==='polygon')){const p=after.layers.find(n=>n.id===l.id).polygonPoints;expect(validPolygon(p)).toBe(true);expect(polygonArea(p)).toBeCloseTo(polygonArea(l.polygonPoints as [number,number][]),12);}
 for(const points of [[[0,0],[1,1],[0,1],[1,0],[0,0]],[[0,0],[2,0],[1,1],[0,0]]]){const r={layers:[{id:'p',kind:'polygon',size:20,polygonPoints:points}]};expect(normalizeDesignResponse(JSON.stringify(r)).edits).toEqual([]);}
});
test('schema enforces exclusive font routes, kind-specific bindings and selected meter sources',()=>{
 for(const sources of [[],['heartRate']]){const validateSubset=new Ajv2020({strict:false}).compile(designResponseSchema({...c,sources}));const sample=good();sample.layers=sample.layers.filter(l=>l.kind==='time');expect(validateSubset(sample)).toBe(true);}
 const validate=new Ajv2020({strict:false}).compile(designResponseSchema(c));const r=good();expect(validate(r),JSON.stringify(validate.errors)).toBe(true);
 const conflict=structuredClone(r);conflict.layers[5].garminFont='numberHot';expect(validate(conflict)).toBe(false);
 for(const kind of ['metric','meter','chart']){const bad=structuredClone(r);bad.layers.push({id:'missing',name:'Missing',kind,x:200,y:200,w:20,h:20,size:20,color:'#FFFFFF',aod:false});expect(validate(bad)).toBe(false);}
 const meter=structuredClone(r);meter.layers.find(l=>l.kind==='meter').source='heartRate';expect(validate(meter)).toBe(false);
 for(const band of designPayload(c,[]).coordinateSystem.safeRectangleBands)for(const x of [band.minX,band.maxRight])for(const y of [band.top,band.bottom])expect(Math.hypot(x-227,y-227)).toBeLessThanOrEqual(215);
});
test('local cleanup never guesses omitted sources or hides remaining circular boundary failures',()=>{
 const sample=failures[2],fixed=normalizeDesignResponse(JSON.stringify(sample.response));expect(()=>parseDesign(fixed.raw,sample.choices as DesignChoices,[])).toThrow('source');
 const overflow=failures[1];expect(normalizeDesignResponse(JSON.stringify(overflow.response)).edits).toEqual([]);const scope=designRepairScope(JSON.stringify(overflow.response),overflow.choices as DesignChoices,[])!;expect(scope.issues.filter(e=>e.code==='CIRCLE_OVERFLOW')).toHaveLength(4);
});
test('bounded design patch only changes failing layers and revalidates before acceptance',()=>{
 const raw=JSON.stringify(failures[0].response),payload=designRepairPayload(raw,c,[],1);expect(payload.repairContract.allowedLayerIds).toEqual(['digital-time']);
 const reply={patches:[{id:'digital-time',unset:['garminFont']}]};const fixed=mergeDesignRepair(raw,JSON.stringify(reply),c,[]);expect(()=>parseDesign(fixed.raw,c,[])).not.toThrow();expect(JSON.parse(fixed.raw).layers.filter(l=>l.id!=='digital-time')).toEqual(failures[0].response.layers.filter(l=>l.id!=='digital-time'));expect(()=>designRepairPayload(raw,c,[],3)).toThrow('2');
 for(const patch of [{id:'date-text',set:{x:150}},{id:'digital-time',set:{id:'other'}},{id:'digital-time',set:{allowClip:true}},{id:'digital-time',set:{aod:false}},{id:'digital-time',set:{x:900}},{id:'digital-time',set:{garminFont:'small'},unset:['garminFont']}]){
  if(patch.id==='digital-time'&&'x' in (patch.set||{})){const merged=mergeDesignRepair(raw,JSON.stringify({patches:[patch]}),c,[]);expect(()=>parseDesign(merged.raw,c,[])).toThrow();}
  else expect(()=>mergeDesignRepair(raw,JSON.stringify({patches:[patch]}),c,[])).toThrow();
 }
 expect(()=>mergeDesignRepair(raw,JSON.stringify({patches:[reply.patches[0],reply.patches[0]]}),c,[])).toThrow();
 expect(()=>mergeDesignRepair(raw,JSON.stringify({layers:[]}),c,[])).toThrow();
});

test('six real failure samples retain honest local recovery outcomes',async()=>{
 const rows=failures.map(sample=>{let originalPassed=true,correctedPassed=true,error='';try{parseDesign(JSON.stringify(sample.response),sample.choices as DesignChoices,[]);}catch{originalPassed=false;}const fixed=normalizeDesignResponse(JSON.stringify(sample.response));try{parseDesign(fixed.raw,sample.choices as DesignChoices,[]);}catch(e){correctedPassed=false;error=(e as Error).message;}return {id:sample.id,originalPassed,correctedPassed,edits:fixed.edits.length,error};});
 expect(rows.every(r=>!r.originalPassed)).toBe(true);expect(rows.filter(r=>r.correctedPassed).length).toBeGreaterThan(0);
 await test.info().attach('local-log-recovery',{body:JSON.stringify(rows,null,2),contentType:'application/json'});console.log('LOG_REPLAY '+JSON.stringify(rows));
});
