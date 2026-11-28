// Explicit manual continuation of one archived AI failure. No model calls.
import fs from "node:fs";
import path from "node:path";
import {createHash,randomUUID} from "node:crypto";
import {fileURLToPath} from "node:url";
const sha=s=>createHash("sha256").update(s).digest("hex");
const expectedSource="97aa61d4d23db59eed24104cb8417518c76e29b01f4330c62c68c6f7348890b6";
export function repairTrailAudit(input){
 if(input.id!=="6a79989d-27ca-446e-aa7e-434063968ebe" || input.codeProvenance?.repairRootId!=="ada4cee6-a99f-4857-872b-353907f8ced0")throw Error("Expected the independent failed trail root; default references and other successful roots are not accepted");
 const p=structuredClone(input),view=p.files.find(f=>f.path==="source/GeneratedWatchFace.mc"),data=p.files.find(f=>f.path==="source/GfcData.mc");
 if(!view||sha(view.content)!==expectedSource||!data)throw Error("Source changed; manual review required instead of ambiguous patching");
 const registry=p.files.find(f=>f.path==="resources/fonts/gfc-managed-fonts.xml");if(!registry)throw Error("Managed font registry missing");
 const corrected=view.content.replaceAll("bitmap_ca17a1fbe681eef4b8435810000000000","bitmap_ca17a1fbe681eef4b843581000000000");
 const ids=[...new Set([...corrected.matchAll(/Rez[.]Fonts[.](bitmap_[a-z0-9]+)/g)].map(m=>m[1]))];
 if(!ids.length||ids.some(id=>!registry.content.includes(`id="GfcBitmap_${id}"`)))throw Error("Font resource mapping is not exact");
 let s=corrected.replace(/Rez[.]Fonts[.](bitmap_[a-z0-9]+)/g,(_,id)=>JSON.stringify(id));
 const replaceOnce=(before,after)=>{if(s.split(before).length!==2)throw Error("Patch anchor not unique");s=s.replace(before,after);};
 const start=s.indexOf("    function drawText("),end=s.indexOf("    function drawIcon(",start);if(start<0||end<0)throw Error("Text helper missing");
 const fontSwitch=ids.map((id,i)=>`${i?"else ":""}if(id.equals("${id}")){return WatchUi.loadResource(Rez.Fonts.GfcBitmap_${id});}`).join("\n        ");
 s=s.slice(0,start)+`    function exactFont(id as String) {
        ${fontSwitch}
        throw new Lang.InvalidValueException("Unknown audited bitmap font");
    }
    function drawText(dc as Dc, x as Number, y as Number, w as Number, h as Number, fontId as String, text as String, color as Number, align as String) as Void {
        var font = exactFont(fontId);
        dc.setColor(color, Graphics.COLOR_TRANSPARENT);
        GfcBitmapText.drawDetailed(dc,sx(dc,x),sy(dc,y),sx(dc,w),sy(dc,h),font,fontId,text,align,0,false,0,0);
    }

`+s.slice(end);
 // Only called clock/date helpers now pass registered bitmap font keys.
 s=s.replace(/fontId as Symbol/g,"fontId as String");
 // Unused legacy icon helper has a resource-ID route and is deliberately left untyped.
 s=s.replace("function drawIcon(dc as Dc, x as Number, y as Number, fontId as String", "function drawIcon(dc as Dc, x as Number, y as Number, fontId");
 s=s.replace("asset as Drawable","asset");
 s=s.replace("return (v * dc.getWidth()) / 454;","return (v * dc.getWidth() / 454.0).toNumber();").replace("return (v * dc.getHeight()) / 454;","return (v * dc.getHeight() / 454.0).toNumber();");
 replaceOnce("        _lowPower = false;\n        draw(dc, false);","        draw(dc, _lowPower);");
 replaceOnce("        var theme = GfcTheme.current();","        GfcData.prepare(lowPower);\n        var theme = GfcTheme.current();");
 replaceOnce('["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"]','["SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT"]');
 view.content=s;
 // Snapshot reads are shared within a frame and frozen during actual sleep.
 let ds=data.content.replace("module GfcData {",`module GfcData {
    var low = false; var values = {};
    function prepare(sleep) { low=sleep; if(!sleep){values={};} }
`);
 const names=["battery","steps","calories","distance","heartRate","temperature"];
 for(const name of names){const pattern=new RegExp(`    function ${name}\\(\\)`);if(!pattern.test(ds))throw Error("Missing data collector "+name);ds=ds.replace(pattern,`    function actual_${name}()`);}
 const getters=names.map(name=>`    function ${name}() {if(values.hasKey("${name}")){return values["${name}"];}if(low){return null;}var value=null;try{value=actual_${name}();}catch(e){}values["${name}"]=value;return value;}`).join("\n");
 ds=ds.replace(/\n}\s*$/,`\n${getters}\n}\n`);data.content=ds;
 const beforeRoot=input.codeProvenance.repairRootId,at=Date.now();p.updated=at;p.activeCodeVersion=randomUUID();p.codeRevision=p.revision;
 p.codeProvenance={...p.codeProvenance,patches:[...(p.codeProvenance.patches||[]),{source:"manual",at}]};
 p.versions=[...(p.versions||[]),{id:p.activeCodeVersion,at,revision:p.revision,files:structuredClone(p.files),assets:structuredClone(p.assets||[]),provenance:structuredClone(p.codeProvenance)}];
 return {project:p,evidence:{classification:"Manual continuation of independent AI failure; not a new AI success",originalProjectId:input.id,originalAppId:input.appId,repairRootId:beforeRoot,existingAiRepairs:1,manualRepairSteps:1,additionalModelCalls:0,beforeSourceSha256:expectedSource,afterSourceSha256:sha(s),fontMappings:ids.length,explicitTypoMappings:{bitmap_ca17a1fbe681eef4b8435810000000000:"bitmap_ca17a1fbe681eef4b843581000000000"},scope:["exact managed bitmap resources","shared bitmap metrics/anchors","uppercase supported weekday glyphs","respect actual sleep flag","per-frame snapshot frozen in sleep"],unverified:["all source/label combinations","all theme settings and thresholds","physical watch and sustained AOD"]}};
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const [input,output]=process.argv.slice(2);if(!input||!output||path.resolve(input)===path.resolve(output))throw Error("Use distinct input and output JSON files");const result=repairTrailAudit(JSON.parse(fs.readFileSync(input,"utf8")));fs.mkdirSync(path.dirname(output),{recursive:true});fs.writeFileSync(output,JSON.stringify(result.project));fs.writeFileSync(output+".repair.json",JSON.stringify(result.evidence,null,2)+"\n");console.log(JSON.stringify(result.evidence));
}
