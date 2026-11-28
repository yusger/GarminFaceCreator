// Staging-only verification of an existing engineering project. Never calls AI.
import {build} from "vite";
import {chromium} from "@playwright/test";
import fs from "node:fs/promises";
import path from "node:path";
import {createHash} from "node:crypto";
const url=new URL(process.env.GFC_TEST_URL||"http://172.16.88.113:18380");
if(url.hostname!=="172.16.88.113"||url.username||url.password)throw Error("This audit is restricted to the113 test environment");
const [input,output]=process.argv.slice(2);if(!input||!output)throw Error("Usage: input-project.json release/output-directory");
const release=path.resolve("release"),out=path.resolve(output);if(!out.startsWith(release+path.sep))throw Error("Private outputs must be below ignored release/");
await fs.mkdir(out,{recursive:true});
const project=JSON.parse(await fs.readFile(input,"utf8"));
const b=await build({configFile:false,logLevel:"silent",define:{"process.env.NODE_ENV":JSON.stringify("production")},build:{write:false,minify:false,lib:{entry:"scripts/native-project-harness.ts",name:"NativeProject",formats:["iife"]}}});
const code=(Array.isArray(b)?b[0]:b).output.find(x=>x.type==="chunk"&&x.isEntry).code;
const browser=await chromium.launch({channel:process.env.PLAYWRIGHT_CHANNEL||"msedge",headless:true});
let submission;
try{const page=await browser.newPage();await page.goto(url.href);await page.addScriptTag({content:code});
 const prepared=await page.evaluate(async p=>{const h=window.gfcNativeProject;return {files:await h.preparedCodeFiles(p),assets:await h.preparedAssets(p)};},project);
 const directory=path.join(out,"prepared");await fs.mkdir(directory,{recursive:true});
 for(const file of [...prepared.files,...prepared.assets]){const target=path.resolve(directory,file.path);if(!target.startsWith(directory+path.sep))throw Error("Invalid prepared path");await fs.mkdir(path.dirname(target),{recursive:true});await fs.writeFile(target,file.content!==undefined?file.content:Buffer.from(file.data.split(",")[1],"base64"));}
 console.log("Prepared files: "+(prepared.files.length+prepared.assets.length));
 if(process.env.GFC_PREPARE_ONLY==="1")process.exitCode=0;
 else{
  if(process.env.GFC_NATIVE_AUDIT!=="1")throw Error("Set GFC_NATIVE_AUDIT=1 for explicit staging compile/runtime test");
  submission=await page.evaluate(async({p,prepared})=>{const form=new FormData();form.append("project",JSON.stringify({projectId:p.id,projectName:p.name,target:p.target,appId:p.appId,revision:p.revision}));for(const f of prepared.files)form.append("files",new Blob([f.content]),f.path);for(const a of prepared.assets)form.append("files",await(await fetch(a.data)).blob(),a.path);const r=await fetch("/api/builds",{method:"POST",body:form});return {status:r.status,job:await r.json()};},{p:project,prepared});
  if(submission.status!==202)throw Error("Compile submission rejected: "+submission.status+" "+JSON.stringify(submission.job));
 }
 try{const shot=await page.evaluate(p=>window.gfcNativeProject.captureWatchface(p,{time:"12:34",seconds:56,calendarDate:"2026-11-29",utcOffsetMinutes:0,heartRate:80,steps:4500,battery:50,values:{heartRate:80,steps:4500,battery:50}},false),project);await fs.writeFile(path.join(out,"browser.png"),Buffer.from(shot.data.split(",")[1],"base64"));}catch(e){console.log("Browser reference unavailable: "+e.message);}
}finally{await browser.close();}
if(submission){
 await fs.writeFile(path.join(out,"private-job.json"),JSON.stringify(submission.job));
 const root=new URL("/api/builds/"+submission.job.buildId,url),headers={Authorization:"Bearer "+submission.job.accessToken};
 const get=async suffix=>{const r=await fetch(root.href+suffix,{headers});if(!r.ok)throw Error("Protected state/artifact HTTP "+r.status);return r;};
 const poll=async suffix=>{for(let i=0;i<100;i++){const state=await(await get(suffix)).json();if(["succeeded","failed","cancelled"].includes(state.status))return state;await new Promise(r=>setTimeout(r,1500));}throw Error("Verification timeout");};
 const compiled=await poll(""),logs=await(await get("/logs")).json();await fs.writeFile(path.join(out,"compile.json"),JSON.stringify({compiled,logs},null,2));
 console.log("SDK: "+compiled.status);if(compiled.status!=="succeeded")throw Error(logs.lines.filter(l=>l.includes("ERROR")).join("\n"));
 const nativeStart=await fetch(root.href+"/native-verification",{method:"POST",headers});if(nativeStart.status!==202)throw Error("Native submission rejected: "+nativeStart.status+" "+await nativeStart.text());
 const native=await poll("/native-verification");await fs.writeFile(path.join(out,"native.json"),JSON.stringify(native,null,2));console.log("Native: "+native.status+", cleanup: "+native.report?.cleanupStatus);if(native.status!=="succeeded")throw Error(native.error||"Native runtime failed");
 const png=Buffer.from(await(await get("/native-verification/artifacts/screen.png")).arrayBuffer());await fs.writeFile(path.join(out,"native.png"),png);
 await fs.writeFile(path.join(out,"result.json"),JSON.stringify({projectId:project.id,appId:project.appId,repairRootId:project.codeProvenance?.repairRootId,sdk:compiled.status,native:native.status,cleanup:native.report?.cleanupStatus,sourceSha256:native.sourceSha256,prgSha256:native.prgSha256,frameSha256:createHash("sha256").update(png).digest("hex"),modelCalls:0,visual:"pending-manual-review",hardware:"unverified",dataMode:native.report?.dataMode},null,2));
}
