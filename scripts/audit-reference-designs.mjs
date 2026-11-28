// Read-only browser design audit. No AI, compile or simulator request.
import {build} from "vite";
import {chromium} from "@playwright/test";
import fs from "node:fs/promises";
import path from "node:path";
const base=new URL(process.env.GFC_TEST_URL||"http://172.16.88.113:18380");if(base.hostname!=="172.16.88.113"||base.username||base.password)throw Error("Restricted to113 staging");
const out=path.resolve("release/plan-carryover/reference-design-audit");await fs.mkdir(out,{recursive:true});
const b=await build({configFile:false,logLevel:"silent",define:{"process.env.NODE_ENV":JSON.stringify("production")},build:{write:false,minify:false,lib:{entry:"scripts/reference-design-harness.ts",name:"ReferenceDesignAudit",formats:["iife"]}}});
const code=(Array.isArray(b)?b[0]:b).output.find(x=>x.type==="chunk"&&x.isEntry).code;
const browser=await chromium.launch({channel:process.env.PLAYWRIGHT_CHANNEL||"msedge",headless:true});
try{const page=await browser.newPage();await page.goto(base.href);await page.addScriptTag({content:code});
 const descriptors=await page.evaluate(()=>window.gfcReferenceDesign.referenceAttributions.map(d=>({id:d.id,name:d.name,template:d.template}))),records=[];
 for(const descriptor of descriptors){const dir=path.join(out,descriptor.template);await fs.mkdir(dir,{recursive:true});
  const source=process.env.GFC_REFERENCE_SOURCE==="1"?JSON.parse(await fs.readFile(path.join("resources/default-watchfaces",descriptor.template,"design.json"),"utf8")):null;
  const result=await page.evaluate(async ({descriptor,source})=>{const h=window.gfcReferenceDesign,hydrated=await h.loadReferencePackage(descriptor),p=source?{...hydrated,...source,layers:source.layers.map(l=>({...l,image:hydrated.layers.find(x=>x.id===l.id)?.image||l.image})),files:hydrated.files,assets:hydrated.assets}:hydrated,preview={time:"12:34",calendarDate:"2026-11-29",utcOffsetMinutes:0,seconds:30,heartRate:80,steps:4500,battery:50,values:{heartRate:80,steps:4500,battery:50}};
   const perTheme=[];for(const theme of p.themes?.presets||[{id:"default"}]){const q=p.themes?{...p,themes:{...p.themes,activeId:theme.id}}:p,resolved=h.resolveControls(q);let report,error;try{report=await h.inspectReadability(q,preview);}catch(e){error=e.message;}
    perTheme.push({theme:theme.id,layers:resolved.layers.length,sources:[...new Set(resolved.layers.filter(l=>["metric","chart","meter"].includes(l.kind)).map(l=>l.source))],aodClock:resolved.layers.some(l=>l.aod&&["time","hand","wordTime"].includes(l.kind)),staticNumericText:resolved.layers.filter(l=>l.kind==="text"&&!l.sourceLabelFor&&/\d/.test(l.text||"")).map(l=>({id:l.id,text:l.text})),error,errors:report?.errors,warnings:report?.warnings,coverage:report?.coverage});}
   const sourceChoices=[];for(const control of p.controls||[]){if(control.type!=="dataSource")continue;for(const source of control.options){try{const q=h.resolveControls(h.setControl(p,control.id,source),true);const mismatched=control.targets.filter(t=>t.property==="source").filter(t=>q.layers.find(l=>l.id===t.layerId)?.source!==source);sourceChoices.push({id:control.id,source,ok:!mismatched.length,mismatched});}catch(e){sourceChoices.push({id:control.id,source,ok:false,error:e.message});}}}
   const shots=[];for(const aod of [false,true])try{const shot=await h.captureWatchface(p,preview,aod);shots.push({aod,data:shot.data,warnings:shot.warnings});}catch(e){shots.push({aod,error:e.message});}
   let pulse;if(p.starterId==="pulsemaniac"){const bodies=p.layers.filter(l=>l.kind==="image"&&l.visibility&&!l.libraryIcon&&!l.assetId?.endsWith("-heart"));pulse=[null,0,99,100,119,120,140,141,160].map(hr=>({hr,active:bodies.filter(l=>h.conditionVisible(l.visibility,{heartRate:hr},false)).map(l=>l.id),aod:bodies.filter(l=>l.aod&&h.conditionVisible(l.visibility,{heartRate:hr},true)).map(l=>l.id)}));}
   return {descriptor:{id:descriptor.id,name:descriptor.name,slug:descriptor.template},controlCount:p.controls?.length||0,settingsEntry:p.files.some(f=>f.path.endsWith(".mc")&&f.content.includes("getSettingsView")),perTheme,sourceChoices,pulse,shots,scope:"Browser design and fixed values only; not native source semantics, real history, SDK lifecycle or hardware"};
  },{descriptor:await page.evaluate(id=>window.gfcReferenceDesign.referenceAttributions.find(d=>d.id===id),descriptor.id),source});
  for(const shot of result.shots)if(shot.data)await fs.writeFile(path.join(dir,shot.aod?"aod.png":"active.png"),Buffer.from(shot.data.split(",")[1],"base64"));
  result.shots=result.shots.map(({data,...rest})=>rest);records.push(result);await fs.writeFile(path.join(dir,"report.json"),JSON.stringify(result,null,2));await fs.writeFile(path.join(out,"summary.json"),JSON.stringify({at:new Date().toISOString(),modelCalls:0,records},null,2));console.log(descriptor.template+": "+result.perTheme.reduce((n,t)=>n+(t.errors?.length||0),0)+" rendered-state issues, "+result.sourceChoices.filter(c=>!c.ok).length+" source-choice mismatches");
 }
}finally{await browser.close();}
