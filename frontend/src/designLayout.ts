import {bitmapFontInfo} from "./bitmapFonts";
import {bitmapTextLayout} from "./bitmapFontLayout";
import {generationDevice} from "./devices";
import type {Layer,Project} from './domain';
import type {DesignIssue} from './aiDesign';
import {fontFamily,loadCustomFonts} from './customFonts';
import {metricDecorations} from './metricFormat';
import {reading,type Preview} from './previewData';
const textKinds=new Set(['time','date','metric','text']);
type Bounds={x:number;y:number;w:number;h:number};
export function designLayoutIssues(layers:(Layer|null)[],measure?:(l:Layer,aod:boolean)=>Bounds):DesignIssue[]{
 const issues:DesignIssue[]=[],seen=new Set<string>();
 for(const aod of [false,true]){
  const entries=layers.flatMap((l,index)=>{
   if(!l||l.hidden||l.exportIncluded===false||(aod?!l.aod:l.activeVisible===false)||l.rotation||!textKinds.has(l.kind)||l.kind==='text'&&!l.text?.trim())return [];
   return [{l,index,b:measure?measure(l,aod):{x:l.x,y:l.y,w:l.w,h:l.h}}];
  });
  for(let i=0;i<entries.length;i++)for(let j=i+1;j<entries.length;j++){
   const a=entries[i],b=entries[j];if(a.l.kind==='text'&&b.l.kind==='text')continue;
   const dx=Math.min(a.b.x+a.b.w,b.b.x+b.b.w)-Math.max(a.b.x,b.b.x),dy=Math.min(a.b.y+a.b.h,b.b.y+b.b.h)-Math.max(a.b.y,b.b.y);
   if(dx<=2||dy<=2||dx*dy<Math.min(a.b.w*a.b.h,b.b.w*b.b.h)*(measure?0.12:0.4))continue;
   for(const [one,other] of [[a,b],[b,a]]){const key=one.index+':'+other.index+':'+aod;if(seen.has(key))continue;seen.add(key);issues.push({index:one.index,layerId:one.l.id,field:'bounds',code:'TEXT_COLLISION',message:`${aod?'息屏':'亮屏'}文字“${one.l.name}”与“${other.l.name}”重叠；调整报错区域位置、字号或间距，背景/刻度/指针不参与此碰撞检查`});}
  }
 }
 return issues;
}
export async function measuredDesignLayout(p:Project,raw:string,preview:Preview):Promise<DesignIssue[]>{
 await loadCustomFonts(p);await document.fonts.ready;
 const ctx=document.createElement('canvas').getContext('2d');if(!ctx)throw Error('无法测量预览字体，请重试');
 const data=JSON.parse(raw.trim().replace(/^```(?:json)?\s*\n/,'').replace(/\n```$/,''));
 const layers=p.layers.map((l,i)=>({...l,id:data.layers[i]?.id||l.id}));
 const measure=(l:Layer,aod:boolean)=>{
  const value=(l.kind==="metric"&&l.metricDecoration!==false?metricDecorations[l.source]||"":"")+reading(l,aod?{...preview,seconds:0}:preview);
  if(l.bitmapFontId){
   const font=p.bitmapFonts?.find(f=>f.id===l.bitmapFontId);if(!font)throw Error("?????????????");
   const scale=generationDevice(p).screenWidth/454,layout=bitmapTextLayout(bitmapFontInfo(font),value,Math.trunc(l.x*scale),Math.trunc(l.y*scale),Math.trunc(l.w*scale),Math.trunc(l.h*scale),l.textAlign,l),b=layout.inkBounds;
   return b?{x:b.x/scale,y:b.y/scale,w:(b.right-b.x)/scale,h:(b.bottom-b.y)/scale}:{x:l.x,y:l.y,w:0,h:0};
  }
  const size=aod?l.aodSize||l.size:l.size;
  const custom=!!l.customFont||!!l.garminFont?.startsWith("chalk");
  ctx.font=`${custom?400:l.fontWeight||(l.kind==="time"?600:400)} ${size}px ${fontFamily(l)}`;

  const t=ctx.measureText(value);
  const w=Math.max(0,t.width+(!custom&&l.kind==="time"?-4*Math.max(0,Array.from(value).length-1):0)),h=Math.max(t.actualBoundingBoxAscent+t.actualBoundingBoxDescent,size*.72);
  return {x:l.textAlign==='left'?l.x:l.textAlign==='right'?l.x+l.w-w:l.x+(l.w-w)/2,y:l.y+(l.h-h)/2,w,h};
 };
 const issues=designLayoutIssues(layers,measure);
 for(const [index,l] of layers.entries())if(textKinds.has(l.kind)&&!l.hidden&&l.activeVisible!==false&&!l.rotation){
  const b=measure(l,false);if(b.w>l.w+2)issues.push({index,layerId:l.id,field:'bounds',code:'TEXT_OVERFLOW',message:`文字“${l.name}”预览宽度约${Math.ceil(b.w)}，超过图层宽度${l.w}（含单位/后缀）；请增宽区域或减小字号`});
 }
 return issues;
}
