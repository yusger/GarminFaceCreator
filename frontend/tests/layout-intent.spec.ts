import {test,expect} from "@playwright/test";
import {build} from "vite";
import {parseLayoutIntent,layoutIntentSchema,LAYOUT_INTENT_VERSION} from "../src/layoutIntent";
import {validateProject} from "../src/domain";
import {layoutTemplates} from "../src/layoutTemplates";
const base={name:"Intent",target:"venu445mm",deviceSize:"45mm",style:"DIGITAL" as const,seconds:false,date:true,dateLocale:"en" as const,sources:["heartRate","steps","battery"],instruction:"Use an editable yin-yang motif",layoutMode:"intent" as const,complexity:3 as const};
const intent={protocol:LAYOUT_INTENT_VERSION,composition:"balanced",palette:{background:"#0B1B2B",primary:"#E8EDF2",secondary:"#A0B0C0",accent:"#20DBD0",aod:"#778899"},fonts:{clock:"rajdhani_bold",data:"rajdhani_light"},density:"comfortable",sourceOrder:base.sources,labels:"short",motif:"yinYang",aodSources:[]};
let harness:string;
test.beforeAll(async()=>{const b=await build({configFile:false,logLevel:"silent",build:{write:false,minify:false,lib:{entry:"frontend/tests/fixtures/layoutIntentHarness.ts",name:"GfcIntentHarness",formats:["iife"]}}});harness=(Array.isArray(b)?b[0]:b).output.find(x=>x.type==="chunk"&&x.isEntry)!.code;});
test('intent contract rejects missing or extra data, hostile fields, unapproved images/fonts and template replacement',()=>{
 expect(layoutTemplates).toHaveLength(15);expect(layoutIntentSchema(base,[]).$id).toBe('urn:gfc:layout-intent:1');
 expect(parseLayoutIntent(JSON.stringify(intent),base,[]).sourceOrder).toEqual(base.sources);
 for(const patch of [{layers:[]},{sourceOrder:['heartRate']},{sourceOrder:['heartRate','steps','steps']},{fonts:{clock:'missing',data:'rajdhani_light'}},{motif:'asset',assetReferenceId:'unknown'},{palette:{...intent.palette,primary:'url(bad)'}},{aodSources:['notificationCount']}])expect(()=>parseLayoutIntent(JSON.stringify({...intent,...patch}),base,[])).toThrow();
 expect(()=>parseLayoutIntent(JSON.stringify({...intent,templateId:'orbit'}),{...base,layoutTemplateId:'stack'},[])).toThrow('不得更换');
 expect(()=>parseLayoutIntent(JSON.stringify({...intent,templateId:'classic'}),base,[])).toThrow('不匹配');
});
test('deterministic circular layout preserves 0/1/3/5 sources in both sizes and all time modes without code or model calls',async({page})=>{
 test.setTimeout(120000);await page.goto('/');await page.addScriptTag({content:harness});
 const results=await page.evaluate(async({base,intent})=>{
  const h=(window as any).gfcIntent,results:any[]=[];
  for(const [target,deviceSize] of [['venu445mm','45mm'],['venu441mm','41mm']])for(const style of ['DIGITAL','ANALOG','HYBRID'])for(const count of [0,1,3,5]){
   const c={...base,target,deviceSize,style,seconds:true,sources:['heartRate','steps','battery','calories','distance'].slice(0,count)};
   try{const out=await h.instantiateLayoutIntent(JSON.stringify({...intent,sourceOrder:c.sources,aodSources:c.sources.slice(0,1)}),c,[]),p=out.project;
    h.validateProject(JSON.parse(JSON.stringify(p)));h.localGenerate(p);
    for(const values of [{heartRate:0,steps:0,battery:0},{heartRate:199,steps:99999,battery:100},{heartRate:72,steps:4500,battery:78,missing:true}]){
      const problems=await h.measuredDesignLayout(p,out.raw,{time:'23:59',seconds:59,calendarDate:'2026-12-31',...values});if(problems.length)throw Error(JSON.stringify(problems));
    }
    results.push({target,style,count,sources:p.layers.filter((l:any)=>l.kind==='metric').map((l:any)=>l.source),overflow:p.layers.some((l:any)=>h.crossesScreen(l)),code:p.files?.length||0,subject:p.layers.filter((l:any)=>l.groupId==='subject').length,brief:JSON.parse(p.designBrief).layoutIntent.version});
   }catch(e){results.push({target,style,count,error:(e as Error).message});}
  }return results;
 },{base,intent});
 expect(results.filter(r=>r.error),JSON.stringify(results.filter(r=>r.error),null,2)).toEqual([]);
 for(const r of results){expect(r.sources).toHaveLength(r.count);expect(r.overflow).toBe(false);expect(r.subject).toBe(6);expect(r.code).toBe(0);expect(r.brief).toBe(LAYOUT_INTENT_VERSION);}
});

test('new wizard defaults to intent generation, previews editable groups and never compiles on adoption',async({page})=>{
 let calls=0,builds=0;
 await page.addInitScript(()=>localStorage.setItem('gfc-profiles',JSON.stringify([{id:'intent-test',name:'Intent test',url:'https://api.example.com/v1',model:'mock-model',key:'',remember:false,temperature:.2,tokens:4096}])));
 await page.route('https://api.example.com/v1/chat/completions',async r=>{calls++;const body=r.request().postDataJSON(),content=body.messages[1].content,p=JSON.parse(typeof content==='string'?content:content[0].text);expect(p.protocol).toBe(LAYOUT_INTENT_VERSION);expect(p.responseSchema.properties.layers).toBeUndefined();expect(body.messages[0].content).toContain('browser owns geometry');await r.fulfill({json:{choices:[{message:{content:JSON.stringify({...intent,sourceOrder:p.choices.sources})}}]}});});
 page.on('request',r=>{if(r.method()==='POST'&&r.url().endsWith('/api/builds'))builds++;});
 await page.goto('/');await page.getByRole('button',{name:'AI 创建表盘',exact:false}).click();await expect(page.getByLabel('生成方式',{exact:true})).toHaveValue('intent');
 await page.getByRole('button',{name:'下一步',exact:true}).click();await page.getByRole('button',{name:'下一步',exact:true}).click();await page.getByRole('button',{name:'生成表盘项目',exact:true}).click();
 await expect(page.getByRole('button',{name:'采用设计并编辑',exact:true})).toBeVisible({timeout:30000});expect(calls).toBe(1);expect(builds).toBe(0);
 await page.getByRole('button',{name:'采用设计并编辑',exact:true}).click();await expect(page.locator('.ai-design-dialog')).toHaveCount(0);expect(calls).toBe(1);expect(builds).toBe(0);
});

test('all fifteen existing templates remain available as explicit bounded composition guides',async({page})=>{
 await page.goto('/');await page.addScriptTag({content:harness});const failures=await page.evaluate(async({base,intent})=>{
  const h=(window as any).gfcIntent,failures:any[]=[];
  for(const t of h.layoutTemplates){const c={...base,style:t.mode,layoutTemplateId:t.id,complexity:4};try{await h.instantiateLayoutIntent(JSON.stringify({...intent,templateId:t.id,motif:'none'}),c,[]);}catch(e){failures.push({template:t.id,message:(e as Error).message});}}return failures;
 },{base,intent});expect(failures).toEqual([]);
});
