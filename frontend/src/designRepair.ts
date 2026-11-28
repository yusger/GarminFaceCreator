import {designFields,designPayload,parseDesign,DesignValidationError,type DesignChoices,type DesignReference,type DesignIssue} from './aiDesign';
const object=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v);
const mutable=new Set<string>(designFields.filter(f=>!['id','name','kind'].includes(f)));
export const DESIGN_REPAIR_MAX_ROUNDS=2;
function read(raw:string){
 if(raw.length>300000)throw Error('设计响应过大，不能局部修复');
 const fenced=/^```(?:json)?\s*\n([\s\S]*?)\n```$/.exec(raw.trim()),data=JSON.parse(fenced?fenced[1]:raw);
 if(!object(data)||!Array.isArray(data.layers)||data.layers.length>80||data.layers.some(l=>!object(l)||typeof l.id!=='string'))throw Error('设计缺少可定位图层，不能局部修复');
 const ids=data.layers.map(l=>(l as Record<string,unknown>).id);
 if(new Set(ids).size!==ids.length)throw Error('重复图层ID不能安全局部修复');
 return data as {backgroundColor:string;layers:Record<string,unknown>[]};
}
export function designRepairScope(raw:string,c:DesignChoices,refs:DesignReference[],extraIssues:DesignIssue[]=[]):{issues:DesignIssue[];layerIds:string[]}|null{
 try{
  const data=read(raw);let issues:DesignIssue[]=[];
  try{parseDesign(raw,c,refs);if(!extraIssues.length)return null;}catch(e){if(!(e instanceof DesignValidationError))return null;issues=e.issues;}
  issues=[...issues,...extraIssues];
  if(!issues.length||issues.some(i=>!data.layers.some(l=>l.id===i.layerId)||!mutable.has(i.field)&&!['layer','bounds'].includes(i.field)))return null;
  return {issues,layerIds:[...new Set(issues.map(i=>i.layerId))]};
 }catch{return null;}
}
export function designRepairPayload(raw:string,c:DesignChoices,refs:DesignReference[],round:number,extraIssues:DesignIssue[]=[]){
 if(!Number.isInteger(round)||round<1||round>DESIGN_REPAIR_MAX_ROUNDS)throw Error('AI设计局部修复最多2轮');
 const scope=designRepairScope(raw,c,refs,extraIssues);if(!scope)throw Error('当前错误无法定位为安全局部修复，请调整设计要求后重新生成');
 return {protocol:'gfc-design-repair-v1',round,maxRounds:DESIGN_REPAIR_MAX_ROUNDS,designContract:designPayload(c,refs),design:read(raw),issues:scope.issues,
  repairContract:{allowedLayerIds:scope.layerIds,allowedFields:[...mutable],output:{patches:[{id:'an allowed existing layer id',set:{},unset:[]}]},maxPatches:scope.layerIds.length,
  policy:'Only repair the listed failing layers. Preserve IDs, names, kinds, order and all other layers exactly. No new layers, deletions, source files, images, URLs or scripts. Do not hide required data or enable allowClip to bypass geometry. Choose explicit selected sources only; missing source is not inferred by the client. Geometry changes are proposals reviewed in preview; avoid moving unrelated content. Omit all fields that do not need a change.'}};
}
export type DesignRepairChange={layerId:string;fields:string[]};
export function mergeDesignRepair(raw:string,reply:string,c:DesignChoices,refs:DesignReference[],extraIssues:DesignIssue[]=[]){
 const scope=designRepairScope(raw,c,refs,extraIssues);if(!scope)throw Error('当前设计无法局部修复');
 if(reply.length>100000)throw Error('局部补丁过大，设计未修改');
 const fenced=/^```(?:json)?\s*\n([\s\S]*?)\n```$/.exec(reply.trim());
 const data=read(raw),patch=JSON.parse(fenced?fenced[1]:reply);
 if(!object(patch)||Object.keys(patch).some(k=>k!=='patches')||!Array.isArray(patch.patches)||patch.patches.length<1||patch.patches.length>scope.layerIds.length)throw Error('模型须返回仅含patches的局部补丁');
 const changed:DesignRepairChange[]=[],seen=new Set<string>();
 for(const p of patch.patches){
  if(!object(p)||Object.keys(p).some(k=>!['id','set','unset'].includes(k))||typeof p.id!=='string'||!scope.layerIds.includes(p.id)||seen.has(p.id))throw Error('局部补丁只能修改报错图层，不能重复修改同一ID');
  seen.add(p.id);
  const set=p.set??{},unset=p.unset??[];
  if(!object(set)||!Array.isArray(unset)||unset.some(k=>typeof k!=='string')||new Set(unset).size!==unset.length)throw Error('局部补丁set/unset格式无效');
  const fields=[...Object.keys(set),...unset] as string[];
  if(!fields.length||fields.some(k=>!mutable.has(k))||unset.some(k=>Object.hasOwn(set,k)))throw Error('局部补丁包含未允许或冲突字段');
  if(set.opacity===0||set.allowClip===true||set.exportIncluded===false||set.activeVisible===false||set.aod===false)throw Error('局部修复不能通过裁切或隐藏图层绕过校验');
  const layer=data.layers.find(l=>l.id===p.id)!;const before=JSON.stringify(layer);
  for(const [k,v] of Object.entries(set))layer[k]=v;
  for(const k of unset)delete layer[k as string];
  if(JSON.stringify(layer)===before)throw Error('补丁未作修改，设计保持原样');
  changed.push({layerId:p.id,fields});
 }
 // Only a proposal is returned. The caller must run full parseDesign before adoption.
 return {raw:JSON.stringify(data,null,2),changes:changed};
}
