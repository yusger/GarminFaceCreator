import {designCacheIdentity,findDesignCache,putDesignCache,readDesignRuns} from "./designCache";
import {startDesignTask,readDesignTask,resumeDesignTask,type DesignTask} from "./designTask";
import ReadabilityPanel from "./ReadabilityPanel";
import {READABILITY_VERSION,readabilityCases} from "./readability";
import {proposeLayoutCorrections,applyLayoutCorrection} from "./layoutCorrections";
import DesignDraftPanel from "./DesignDraftPanel";
import {analyzeDesignDraft,listDesignDrafts,saveDesignDraft,validateDesignDraft,describeDraftPatch,patchDraft,removeOptionalDraftLayer,type DesignDraft} from "./designDrafts";
import {instantiateLayoutIntent} from "./layoutIntent";
import {measuredDesignLayout} from "./designLayout";
import {DesignValidationError,type DesignIssue} from "./aiDesign";
import {designRepairScope,mergeDesignRepair,DESIGN_REPAIR_MAX_ROUNDS,type DesignRepairChange} from "./designRepair";
import {prepareVisualKit} from "./visualKits";
import TemplatePicker from "./TemplatePicker";
import BackgroundPicker from "./BackgroundPicker";
import { layoutTemplate } from "./layoutTemplates";
import { applyBackground, defaultBackground, type BackgroundChoice } from "./background";
import { useEffect, useRef, useState } from "react";
import { Sparkles, Plus, X } from "lucide-react";
import type { Profile, Project } from "./domain";
import { devices } from "./devices";
import {
  designSources,designLooks,designBudget,normalizeDesignResponse,
  parseDesign,
  readDesignReference,
  type DesignChoices,
  type DesignNormalization,
  type DesignReference,
  type DesignStyle,
} from "./aiDesign";
import { requestDesign, requestDesignRepair, GenerationFailure } from "./api";
import Scene, { type Preview } from "./Scene";
import Models from "./Models";
import { download } from "./storage";

export default function AiCreateWatchface({
  profiles,
  onProfiles,
  preview,
  onClose,
  onCreate,
}: {
  profiles: Profile[];
  onProfiles: (profiles: Profile[]) => void;
  preview: Preview;
  onClose: () => void;
  onCreate: (p: Project) => Promise<void>;
}) {
  const [choices, setChoices] = useState<DesignChoices>({
    name: "AIWatch",
    layoutMode:"intent",layoutSafeInset:12,
    target: "venu445mm",
    deviceSize: "45mm",
    style: "DIGITAL",
    look:"free",complexity:3,
    seconds: false,
    date: true,
    dateLocale: "en",
    sources: ["heartRate", "steps", "battery"],
    instruction: "简洁清晰，时间突出，青色点缀，保留独立可编辑的数据控件。",
  });
  const [task,setTask]=useState<DesignTask|null>(null), [cacheSession,setCacheSession]=useState<{identity:string;taskId:string}|null>(null),[cacheMessage,setCacheMessage]=useState("");
  const cacheQueue=useRef<Promise<unknown>>(Promise.resolve());
  const [resultPreview,setResultPreview]=useState<Preview|null>(null),[resultAod,setResultAod]=useState(false),[resultSelected,setResultSelected]=useState("");
  const [draftHistory,setDraftHistory]=useState<DesignDraft["history"]>([]);
  const [draftLosses,setDraftLosses]=useState<DesignDraft["losses"]>([]);
  const [savedDraftId,setSavedDraftId]=useState<string|undefined>();
  const [savedDrafts,setSavedDrafts]=useState<DesignDraft[]>([]);
  const [draftMessage,setDraftMessage]=useState("");
  useEffect(()=>{void listDesignDrafts().then(d=>{if(alive.current)setSavedDrafts(d);}).catch(()=>{if(alive.current)setDraftMessage("浏览器草稿存储暂不可用；仍可下载备份。");});},[]);
  const [layoutProblems,setLayoutProblems]=useState<DesignIssue[]>([]);
  const [workingRaw,setWorkingRaw]=useState("");
  const [repairRounds,setRepairRounds]=useState(0);
  const [repairChanges,setRepairChanges]=useState<DesignRepairChange[]>([]);
  const [repairResponses,setRepairResponses]=useState<string[]>([]);
  const [preparingFonts,setPreparingFonts]=useState(false);
  const [normalizations,setNormalizations]=useState<DesignNormalization[]>([]);
  const [background,setBackground]=useState<BackgroundChoice>(defaultBackground);
  const [backgroundBusy,setBackgroundBusy]=useState(false);
  const [step, setStep] = useState(0),
    [profileId, setProfileId] = useState(profiles[0]?.id || ""),
    [configuring, setConfiguring] = useState(false);
  const [refs, setRefs] = useState<DesignReference[]>([]),
    [busy, setBusy] = useState(false),
    [loadingImages, setLoadingImages] = useState(false),
    [saving, setSaving] = useState(false);
  const [error, setError] = useState(""),
    [raw, setRaw] = useState(""),
    [result, setResult] = useState<Project | null>(null);
  const controller = useRef<AbortController | null>(null),
    alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      controller.current?.abort();
    };
  }, []);
  const device = devices.find(
    (d) => d.id === choices.target && d.size === choices.deviceSize,
  )!;
  const profile = profiles.find((p) => p.id === profileId) || profiles[0];
  const input = useRef<HTMLInputElement>(null);
  function change(patch: Partial<DesignChoices>) {
    setChoices((c) => ({ ...c, ...patch }));
    setResult(null);
    setError("");
    setRaw("");setLayoutProblems([]);setWorkingRaw("");setRepairRounds(0);setRepairChanges([]);setRepairResponses([]);setNormalizations([]);
  }
  function changeRefs(next: DesignReference[]) {
    setRefs(next);
    setResult(null);
    setRaw("");setLayoutProblems([]);setWorkingRaw("");setRepairRounds(0);setRepairChanges([]);setRepairResponses([]);setNormalizations([]);
    setError("");
  }
  async function addImages(files: FileList | null) {
    if (!files?.length) return;
    if (refs.length + files.length > 3) {
      setError("最多添加3张参考图");
      return;
    }
    setLoadingImages(true);
    setError("");
    try {
      const images = await Promise.all(
        Array.from(files).map(readDesignReference),
      );
      if (!alive.current) return;
      const next = [...refs, ...images];
      if (next.reduce((n, r) => n + r.data.length, 0) > 12_000_000)
        throw Error("参考图总量过大，请减少图片或缩小尺寸");
      changeRefs(next);
    } catch (e) {
      if (alive.current) setError((e as Error).message);
    } finally {
      if (alive.current) setLoadingImages(false);
    }
  }
  async function run() {
    if (backgroundBusy || (background.mode==="image"&&!background.image)) { setError("请先选择并处理背景图片");return; }
    if (!profile?.model.trim()) {
      setError("请先配置并选择模型");
      return;
    }
    const c = new AbortController();
    controller.current = c;
    setResult(null);setResultPreview(null);setResultAod(false);setResultSelected("");setDraftHistory([]);setDraftLosses([]);setSavedDraftId(undefined);setDraftMessage("");setCacheSession(null);
    setBusy(true);
    setError("");
    setRaw("");setLayoutProblems([]);setWorkingRaw("");setRepairRounds(0);setRepairChanges([]);setRepairResponses([]);setNormalizations([]);
    try {
      const started=startDesignTask();setTask(started);
      setCacheSession({identity:designCacheIdentity(profile,choices,refs,background),taskId:started.id});setCacheMessage("");
      const text = await requestDesign(profile, choices, refs, c.signal, started.id);
      if (!alive.current || c.signal.aborted) return;
      setRaw(text);setWorkingRaw(text);
      const safe = {
        ...choices,
        instruction: profile.key
          ? choices.instruction.replaceAll(profile.key, "[REDACTED]")
          : choices.instruction,
      };
      setPreparingFonts(!!choices.layoutTemplateId);
      const instantiated=choices.layoutMode==="intent"?await instantiateLayoutIntent(text,safe,refs,c.signal):null;
      const effectiveRaw=instantiated?.raw||text;
      if(instantiated)setWorkingRaw(effectiveRaw);
      const candidate = await prepareVisualKit(instantiated?.project||parseDesign(text, safe, refs),instantiated?.intent.templateId||choices.layoutTemplateId);
      const layout=await measuredDesignLayout(applyBackground(candidate,background),effectiveRaw,preview);if(layout.length)throw new DesignValidationError(layout);
      if(!alive.current||c.signal.aborted)return;
      setResult(applyBackground(candidate,background));
    } catch (e) {
      if (!alive.current) return;
      if(e instanceof DesignValidationError)setLayoutProblems(e.issues);
      if (e instanceof GenerationFailure) setRaw(e.raw);
      setError(
        c.signal.aborted
          ? "已取消，未保存新项目；可修改要求后重试。"
          : (e as Error).message,
      );
    } finally {
      if (alive.current) {
        setBusy(false);setPreparingFonts(false);
        controller.current = null;
      }
    }
  }
  async function applySafeCorrections(){
    const proposal=normalizeDesignResponse(workingRaw||raw);if(!proposal.edits.length||busy)return;
    const c=new AbortController();controller.current=c;setBusy(true);setPreparingFonts(true);setNormalizations(previous=>[...previous,...proposal.edits]);setWorkingRaw(proposal.raw);
    try{
      const safe={...choices,instruction:profile?.key?choices.instruction.replaceAll(profile.key,"[REDACTED]"):choices.instruction};
      const p=await prepareVisualKit(parseDesign(proposal.raw,safe,refs),choices.layoutTemplateId);
      const layout=await measuredDesignLayout(applyBackground(p,background),proposal.raw,preview);if(layout.length)throw new DesignValidationError(layout);setLayoutProblems([]);
      if(!alive.current||c.signal.aborted)return;
      p.designBrief=JSON.stringify({...JSON.parse(p.designBrief||"{}"),normalizations:[...normalizations,...proposal.edits],designRepair:{rounds:repairRounds,changes:repairChanges}});setResult(applyBackground(p,background));setError("");
    }catch(e){if(e instanceof DesignValidationError)setLayoutProblems(e.issues);if(alive.current&&!c.signal.aborted)setError("格式修正后仍未通过校验：\n"+(e as Error).message);}
    finally{if(alive.current){setBusy(false);setPreparingFonts(false);controller.current=null;}}
  }
  const currentRaw=workingRaw||raw;
  useEffect(()=>{
    if(busy||(!raw&&!error)||!cacheSession)return;
    let recorded:DesignTask|undefined;try{recorded=readDesignTask(cacheSession.taskId);}catch(e){setCacheMessage("无法读取缓存预算："+(e as Error).message);return;}if(!recorded)return;
    const value={error:profile?.key?error.replaceAll(profile.key,"[REDACTED]"):error,losses:draftLosses,history:draftHistory,originalRaw:raw,currentRaw,normalizations,repair:{rounds:Math.max(repairRounds,recorded.repairs),changes:repairChanges,responses:repairResponses},task:recorded};
    // Serialize writes so a slow earlier revision cannot replace a newer repair.
    cacheQueue.current=cacheQueue.current.catch(()=>{}).then(()=>putDesignCache(cacheSession.identity,value)).catch(e=>{if(alive.current)setCacheMessage("设计缓存未保存："+(e as Error).message+"；可下载设计备份。");});
  },[busy,raw,currentRaw,cacheSession,repairRounds,repairChanges,repairResponses,normalizations,draftLosses,draftHistory,error]);
  async function reuseCached(){
    if(!profile||busy||saving)return;
    const c=new AbortController();controller.current=c;setBusy(true);setCacheMessage("");
    try{
      await cacheQueue.current;
      const identity=designCacheIdentity(profile,choices,refs,background),cached=await findDesignCache(identity);
      if(!cached){setCacheMessage("没有与当前型号、需求、资源及模型参数完全匹配的设计缓存。");return;}
      if(!alive.current||c.signal.aborted)return;
      const resumed=resumeDesignTask(cached.task);setTask(resumed);setCacheSession({identity,taskId:resumed.id});
      setRaw(cached.originalRaw);setWorkingRaw(cached.currentRaw);setRepairRounds(Math.max(cached.repair.rounds,resumed.repairs));setRepairChanges(cached.repair.changes);setRepairResponses(cached.repair.responses);setNormalizations(cached.normalizations);setDraftHistory(cached.history||[]);setDraftLosses(cached.losses||[]);setSavedDraftId(undefined);setLayoutProblems([]);setResult(null);setError("");setResultPreview(null);setResultAod(false);
      setCacheMessage("已复用浏览器设计，正在重新校验；未调用模型，原任务修复次数保留。");
      try{
        const intentRaw=JSON.parse(cached.currentRaw.trim().replace(/^```(?:json)?\s*\n/,"").replace(/\n```$/,""))?.protocol==="gfc-layout-intent-v1";
        const instantiated=intentRaw?await instantiateLayoutIntent(cached.currentRaw,choices,refs,c.signal):null;
        const effective=instantiated?.raw||cached.currentRaw;if(instantiated)setWorkingRaw(effective);
        const candidate=await prepareVisualKit(instantiated?.project||parseDesign(effective,choices,refs),instantiated?.intent.templateId||choices.layoutTemplateId);
        const issues=await measuredDesignLayout(applyBackground(candidate,background),effective,preview);if(issues.length)throw new DesignValidationError(issues);
        if(!alive.current||c.signal.aborted)return;
        candidate.designBrief=JSON.stringify({...JSON.parse(candidate.designBrief||"{}"),cacheReuse:{taskId:resumed.id},draftRecovery:{edits:cached.history?.length||0,contentWaivers:(cached.losses||[]).map(l=>({id:l.id,reason:l.reason}))},designRepair:{rounds:Math.max(cached.repair.rounds,resumed.repairs),changes:cached.repair.changes},normalizations:cached.normalizations});
        setResult(applyBackground(candidate,background));setCacheMessage("已复用并重新校验浏览器设计；未调用模型，采用前仍会再次检查。");
      }catch(e){if(e instanceof DesignValidationError)setLayoutProblems(e.issues);setError("缓存设计仍待修复：\n"+(e as Error).message);}
    }catch(e){setCacheMessage("无法复用缓存："+(e as Error).message);}
    finally{if(alive.current){setBusy(false);controller.current=null;}}
  }

  const localProposal=error&&currentRaw?normalizeDesignResponse(currentRaw):{raw:currentRaw,edits:[]};
  const repairScope=error&&currentRaw&&!result?designRepairScope(currentRaw,choices,refs,layoutProblems):null;
  const draftAnalysis=error&&currentRaw&&!result?analyzeDesignDraft(currentRaw,choices,refs,layoutProblems.length?layoutProblems:[{index:-1,layerId:"$design",field:"design",code:"PENDING_VALIDATION",message:error}]):null;
  const draftRecord=()=>({task:task?readDesignTask(task.id)||task:undefined,issues:layoutProblems,validationVersion:READABILITY_VERSION,mapping:draftAnalysis?.kind==="draft"?draftAnalysis.entries.map(({index,id,safeLayerId})=>({index,id,safeLayerId})):[],id:savedDraftId,choices:{...choices,instruction:profile?.key?choices.instruction.replaceAll(profile.key,"[REDACTED]"):choices.instruction},references:refs,background,originalRaw:raw,currentRaw,history:draftHistory,losses:draftLosses,normalizations,repair:{rounds:repairRounds,changes:repairChanges,responses:repairResponses}});
  async function persistDraft(){
    try{const saved=await saveDesignDraft(draftRecord());setSavedDraftId(saved.id);setSavedDrafts(await listDesignDrafts());setDraftMessage("待修复草稿已保存在当前浏览器；未创建正常项目。");}catch(e){setDraftMessage("草稿保存失败："+(e as Error).message+"；页面内容保留，可下载备份。");}
  }
  function restoreDraft(id:string){
    try{const d=savedDrafts.find(d=>d.id===id);if(!d)return;const checked=validateDesignDraft(d);if(checked.kind==="fatal")throw Error(checked.message);
      setTask(d.task?resumeDesignTask(d.task):null);setCacheSession(null);setCacheMessage("");setChoices(d.choices);setRefs(d.references);setBackground(d.background);setRaw(d.originalRaw);setWorkingRaw(d.currentRaw);setDraftHistory(d.history);setDraftLosses(d.losses);setNormalizations(d.normalizations);setRepairRounds(Math.max(d.repair.rounds,d.task?readDesignTask(d.task.id)?.repairs||0:0));setRepairChanges(d.repair.changes);setRepairResponses(d.repair.responses);setSavedDraftId(d.id);setResult(null);setLayoutProblems(d.validationVersion===READABILITY_VERSION?d.issues||[]:[]);setStep(2);setError("已恢复待修复草稿，请检查并修复后再采用。");setDraftMessage("原始响应、素材、修改历史及修复轮数已恢复。");
    }catch(e){setDraftMessage("无法载入该草稿："+(e as Error).message);}
  }
  async function applyDraftRaw(nextRaw:string,loss?:DesignDraft["losses"][number],undo=false){
    if(busy||saving)return;
    nextRaw=profile?.key?nextRaw.replaceAll(profile.key,"[REDACTED]"):nextRaw;
    if(!undo&&draftHistory.length>=20){setDraftMessage("草稿撤销历史已到20步，请先保存或下载备份。");return;}
    const c=new AbortController();controller.current=c;setBusy(true);setResult(null);setLayoutProblems([]);
    if(undo)setDraftHistory(h=>h.slice(0,-1));else if(nextRaw!==currentRaw||loss)setDraftHistory(h=>[...h,{raw:currentRaw,lossCount:draftLosses.length}]);
    const losses=undo?draftLosses.slice(0,draftHistory.at(-1)?.lossCount??0):loss?[...draftLosses,loss]:draftLosses;setDraftLosses(losses);setWorkingRaw(nextRaw);
    try{
      const safe={...choices,instruction:profile?.key?choices.instruction.replaceAll(profile.key,"[REDACTED]"):choices.instruction};
      const p=await prepareVisualKit(parseDesign(nextRaw,safe,refs),choices.layoutTemplateId);
      const issues=await measuredDesignLayout(applyBackground(p,background),nextRaw,resultPreview||preview);if(issues.length)throw new DesignValidationError(issues);
      if(!alive.current||c.signal.aborted)return;
      p.designBrief=JSON.stringify({...JSON.parse(p.designBrief||"{}"),draftRecovery:{edits:draftHistory.length+(undo?-1:1),contentWaivers:losses.map(l=>({id:l.id,reason:l.reason}))},designRepair:{rounds:repairRounds,changes:repairChanges}});
      setResult(applyBackground(p,background));setError("");setDraftMessage("草稿已通过完整校验，可检查预览后采用；尚未生成工程。");
    }catch(e){if(alive.current&&!c.signal.aborted){if(e instanceof DesignValidationError)setLayoutProblems(e.issues);setError("草稿仍待修复：\n"+(e as Error).message);}}
    finally{if(alive.current){setBusy(false);controller.current=null;}}
  }
  function editDraft(index:number,patch:unknown){try{void applyDraftRaw(patchDraft(currentRaw,index,patch));}catch(e){setDraftMessage((e as Error).message);}}
  function removeDraft(index:number){if(!window.confirm("确认该层不是必需时间、数据或用户要求的主体？删除将记录内容损失，原始响应仍保留。"))return;try{const proposal=removeOptionalDraftLayer(currentRaw,index);void applyDraftRaw(proposal.raw,proposal.loss);}catch(e){setDraftMessage((e as Error).message);}}
  async function repairDesign(){
    if(!profile||busy||saving||controller.current||!repairScope||repairRounds>=DESIGN_REPAIR_MAX_ROUNDS)return;
    const c=new AbortController();controller.current=c;setBusy(true);setResult(null);
    const round=repairRounds+1;setRepairRounds(round);
    try{
      const resumed=task||resumeDesignTask({id:savedDraftId||("legacy-"+Date.now()),at:Date.now(),initial:1,repairs:repairRounds,cacheHits:0});if(!task)setTask(resumed);
      const reply=await requestDesignRepair(profile,currentRaw,choices,refs,round,c.signal,layoutProblems,resumed.id);
      if(!alive.current||c.signal.aborted)return;
      setRepairResponses(previous=>[...previous,reply]);
      const proposal=mergeDesignRepair(currentRaw,reply,choices,refs,layoutProblems);
      setWorkingRaw(proposal.raw);setRepairChanges(previous=>[...previous,...proposal.changes]);
      setPreparingFonts(!!choices.layoutTemplateId);
      const candidate=await prepareVisualKit(parseDesign(proposal.raw,choices,refs),choices.layoutTemplateId);
      const layout=await measuredDesignLayout(applyBackground(candidate,background),proposal.raw,preview);if(layout.length)throw new DesignValidationError(layout);setLayoutProblems([]);
      if(!alive.current||c.signal.aborted)return;
      candidate.designBrief=JSON.stringify({...JSON.parse(candidate.designBrief||"{}"),designRepair:{rounds:round,changes:[...repairChanges,...proposal.changes]},normalizations});
      setResult(applyBackground(candidate,background));setError("");
    }catch(e){if(e instanceof DesignValidationError)setLayoutProblems(e.issues);if(alive.current)setError(c.signal.aborted?"已取消局部修复，原始响应和已定位问题保留。":"局部修复尚未通过：\n"+(e as Error).message);}
    finally{if(alive.current){setBusy(false);setPreparingFonts(false);controller.current=null;}}
  }
  function downloadRepairRecord(){
    download("ai-design-repair-record.json",{original:raw,current:currentRaw,normalizations,rounds:repairRounds,changes:repairChanges,responses:repairResponses});
  }
  function downloadResponse() {
    const url = URL.createObjectURL(
      new Blob([raw], { type: "text/plain;charset=utf-8" }),
    );
    const link = document.createElement("a");
    link.href = url;
    link.download = "ai-design-response.txt";
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  async function adopt() {
    if (!result) return;
    setSaving(true);
    setError("");
    try {
      const latestIssues=await measuredDesignLayout(result,currentRaw,resultPreview||preview);if(latestIssues.length)throw new DesignValidationError(latestIssues);
      await onCreate(result);
    } catch (e) {
      if(e instanceof DesignValidationError){setResult(null);setLayoutProblems(e.issues);setError("采用前可读性检查未通过：\n"+e.message);return;}
      if (alive.current)
        setError(
          "采用或保存失败：" +
            (e as Error).message +
            "；有效设计仍保留，可重试或下载备份。",
        );
    } finally {
      if (alive.current) setSaving(false);
    }
  }
  if (configuring)
    return (
      <div className="ai-design-overlay">
        <section className="ai-design-dialog ai-design-models">
          <Models
            profiles={profiles}
            onSave={onProfiles}
            onBack={() => setConfiguring(false)}
          />
        </section>
      </div>
    );
  return (
    <div className="ai-design-overlay">
      <section
        className="ai-design-dialog"
        role="dialog"
        aria-modal="true"
        aria-label="AI 创建表盘"
      >
        <header className="ai-design-heading">
          <div>
            <h2>
              <Sparkles size={22} /> AI 创建表盘
            </h2>
            <p>先生成可编辑设计，调整满意后再生成工程、编译。</p>
          </div>
          <button disabled={saving} onClick={onClose} aria-label="关闭AI创建">
            <X size={20} />
          </button>
        </header>
        {savedDrafts.length>0&&<label>恢复待修复草稿<select aria-label="恢复待修复草稿" disabled={busy||saving} value="" onChange={e=>restoreDraft(e.target.value)}><option value="">选择已保存草稿</option>{savedDrafts.map(d=><option key={d.id} value={d.id}>{d.choices?.name||"草稿"} · {new Date(d.updatedAt).toLocaleString()}</option>)}</select></label>}
        {draftMessage&&<p role="status">{draftMessage}</p>}
        <nav className="ai-design-steps" aria-label="创建步骤">
          {["设备", "时间与数据", "参考与生成"].map((title, i) => (
            <button
              key={title}
              disabled={busy || saving || loadingImages || backgroundBusy}
              aria-current={i === step ? "step" : undefined}
              className={i === step ? "active" : ""}
              onClick={() => setStep(i)}
            >
              {i + 1}. {title}
            </button>
          ))}
        </nav>
        <div className="ai-design-body">
          <div className="ai-design-form">
            <fieldset disabled={busy || saving || loadingImages || backgroundBusy}>
              <label>生成方式<select aria-label="生成方式" value={choices.layoutMode||"free"} onChange={e=>change({layoutMode:e.target.value as "intent"|"free"})}><option value="intent">程序排版 · 推荐</option><option value="free">自由坐标 · 高级</option></select></label>
              <p className="hint">{choices.layoutMode==="intent"?"AI选择构图、配色、字体与主体，程序测量后安排时间和数据。支持太极或已有图片主体；任意几何与原生效果请选高级模式。":"模型直接输出全部坐标，保留自由设计能力；复杂布局可能需要修复。"}</p>
              {choices.layoutMode==="intent"&&step===1&&<label>安全边距<input aria-label="程序排版安全边距" type="number" min={8} max={28} value={choices.layoutSafeInset??12} onChange={e=>change({layoutSafeInset:Number(e.target.value)})}/></label>}
              {step === 0 && (
                <>
                  <label>
                    项目名称
                    <input
                      aria-label="AI项目名称"
                      maxLength={80}
                      value={choices.name}
                      onChange={(e) => change({ name: e.target.value })}
                    />
                  </label>
                  <label>
                    系列
                    <select
                      aria-label="AI手表系列"
                      value={device.series}
                      onChange={(e) => {
                        const d = devices.find(
                          (d) => d.series === e.target.value,
                        )!;
                        change({ target: d.id, deviceSize: d.size });
                      }}
                    >
                      {[...new Set(devices.map((d) => d.series))].map((s) => (
                        <option key={s}>{s}</option>
                      ))}
                    </select>
                  </label>
                  <label>
                    型号
                    <select
                      aria-label="AI手表型号"
                      value={device.model}
                      onChange={(e) => {
                        const d = devices.find(
                          (d) =>
                            d.series === device.series &&
                            d.model === e.target.value,
                        )!;
                        change({ target: d.id, deviceSize: d.size });
                      }}
                    >
                      {[
                        ...new Set(
                          devices
                            .filter((d) => d.series === device.series)
                            .map((d) => d.model),
                        ),
                      ].map((m) => (
                        <option key={m}>{m}</option>
                      ))}
                    </select>
                  </label>
                  <label>
                    尺寸
                    <select
                      aria-label="AI手表尺寸"
                      value={device.size}
                      onChange={(e) => {
                        const d = devices.find(
                          (d) =>
                            d.series === device.series &&
                            d.model === device.model &&
                            d.size === e.target.value,
                        )!;
                        change({ target: d.id, deviceSize: d.size });
                      }}
                    >
                      {devices
                        .filter(
                          (d) =>
                            d.series === device.series &&
                            d.model === device.model,
                        )
                        .map((d) => (
                          <option key={d.size}>{d.size}</option>
                        ))}
                    </select>
                  </label>
                  <p className="hint">
                    {device.model} {device.size} · {device.pixels} ×{" "}
                    {device.pixels} 像素
                    <br />
                    设计坐标保持454 × 454，工程生成时适配目标分辨率。
                  </p>
                </>
              )}
              {step === 1 && (
                <>
                  <TemplatePicker target={choices.target} value={choices.layoutTemplateId||""} onChange={id=>{const t=layoutTemplate(id);change({layoutTemplateId:id||undefined,...(t?{style:t.mode,sources:t.defaultSources,date:t.layers.some(l=>l.kind==="date"),seconds:false}:{})});}}/>
                  <p className="hint">模板作为构图起点，选择后可继续修改时间模式和数据；更换时间模式会取消原模板选择。</p>
                  <BackgroundPicker value={background} onBusy={setBackgroundBusy} onChange={value=>{setBackground(value);change({backgroundPreference:value.mode==="auto"?undefined:{mode:value.mode,color:value.color}});}}/>
                  <label>
                    时间风格
                    <select
                      aria-label="时间风格"
                      value={choices.style}
                      onChange={(e) =>
                        change({ style: e.target.value as DesignStyle, layoutTemplateId:undefined })
                      }
                    >
                      <option value="DIGITAL">数字模式</option>
                      <option value="ANALOG">指针模式</option>
                      <option value="HYBRID">混合模式</option>
                    </select>
                  </label>
                  <p className="hint">
                    时分必选。混合模式包含时针、分针和数字时分。
                  </p>
                  <label>视觉风格<select aria-label="视觉风格" value={choices.look||"free"} onChange={e=>change({look:e.target.value as DesignChoices["look"]})}>{Object.entries(designLooks).map(([id,label])=><option key={id} value={id}>{label}</option>)}</select></label>
                  <label>设计复杂度<select aria-label="设计复杂度" value={choices.complexity||4} onChange={e=>change({complexity:Number(e.target.value) as DesignChoices["complexity"]})}><option value={1}>1 · 极简（最多12层）</option><option value={2}>2 · 基础数据（最多24层）</option><option value={3}>3 · 圆环仪表（最多40层）</option><option value={4}>4 · 完整设计（最多80层）</option></select></label>
                  <p className="hint">当前最多{designBudget(choices).maxRings}个圆环、{designBudget(choices).maxImages}层图片。风格不会更改时间模式或所选数据。</p>
                  <div className="ai-design-options">
                    <label>
                      <input
                        type="checkbox"
                        checked={choices.seconds}
                        onChange={(e) => change({ seconds: e.target.checked })}
                      />
                      显示秒数
                    </label>
                    <label>
                      <input
                        type="checkbox"
                        checked={choices.date}
                        onChange={(e) => change({ date: e.target.checked })}
                      />
                      显示日期
                    </label>
                  </div>
                  {choices.date && (
                    <label>
                      日期语言
                      <select
                        aria-label="AI日期语言"
                        value={choices.dateLocale}
                        onChange={(e) =>
                          change({ dateLocale: e.target.value as "en" | "zh" })
                        }
                      >
                        <option value="en">英文</option>
                        <option value="zh">中文</option>
                      </select>
                    </label>
                  )}
                  <h3>
                    子数据 <small>可全部取消，由AI安排布局</small>
                  </h3>
                  <div className="ai-design-sources">
                    {designSources.map(([id, label]) => (
                      <label key={id}>
                        <input
                          type="checkbox"
                          checked={choices.sources.includes(id)}
                          onChange={(e) =>
                            change({
                              sources: e.target.checked
                                ? [...choices.sources, id]
                                : choices.sources.filter((s) => s !== id),
                            })
                          }
                        />
                        {label}
                      </label>
                    ))}
                  </div>
                  <p className="hint">
                    当前使用24小时制和整数秒。12h、农历、节气、节假日、通知数与平滑扫秒暂未开放。部分健康/天气数据可能在设备上缺失。
                  </p>
                </>
              )}
              {step === 2 && (
                <>
                  <label>
                    本次模型
                    <select
                      aria-label="AI创建模型"
                      value={profile?.id || ""}
                      onChange={(e) => {
                        setProfileId(e.target.value);
                        setError("");
                      }}
                    >
                      {!profiles.length && <option value="">尚未配置</option>}
                      {profiles.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name} / {p.model || "未选择模型"}
                        </option>
                      ))}
                    </select>
                  </label>
                  <button onClick={() => setConfiguring(true)}>
                    配置创建模型
                  </button>
                  <label>
                    设计提示词
                    <textarea
                      aria-label="设计提示词"
                      rows={5}
                      maxLength={4000}
                      value={choices.instruction}
                      onChange={(e) => change({ instruction: e.target.value })}
                      placeholder="描述配色、布局、风格和特殊效果。"
                    />
                  </label>
                  <div className="inline">
                    <h3>参考图片</h3>
                    <button
                      onClick={() => input.current?.click()}
                      disabled={refs.length >= 3}
                    >
                      <Plus size={14} />
                      添加参考图
                    </button>
                  </div>
                  <input
                    ref={input}
                    type="file"
                    hidden
                    multiple
                    accept="image/png,image/jpeg,image/webp"
                    onChange={(e) => {
                      void addImages(e.target.files);
                      e.target.value = "";
                    }}
                  />
                  <div className="ai-design-references">
                    {refs.map((r) => (
                      <div key={r.id}>
                        <img src={r.data} alt={r.name} />
                        <span>{r.name}</span>
                        <select
                          aria-label={"参考图用途 " + r.name}
                          value={r.usage}
                          onChange={(e) =>
                            changeRefs(
                              refs.map((v) =>
                                v.id === r.id
                                  ? {
                                      ...v,
                                      usage: e.target
                                        .value as DesignReference["usage"],
                                    }
                                  : v,
                              ),
                            )
                          }
                        >
                          <option value="style">风格参考</option>
                          <option value="layout">布局参考</option>
                          <option value="asset">实际素材</option>
                        </select>
                        <button
                          onClick={() =>
                            changeRefs(refs.filter((v) => v.id !== r.id))
                          }
                          aria-label={"移除参考图 " + r.name}
                        >
                          移除
                        </button>
                      </div>
                    ))}
                  </div>
                  <p className="hint">
                    最多3张，每张4MB；图片在浏览器转换为PNG并限制最长边1600。参考图将直发所选模型，需要模型支持图片理解。标为“实际素材”且被采用的图片会进入项目，并在后续编译时发送到编译服务。
                  </p>
                </>
              )}
            </fieldset>
            {loadingImages && <p role="status">正在读取参考图…</p>}
            {step===2&&<><button disabled={busy||saving||loadingImages||backgroundBusy||!profile?.model.trim()} onClick={()=>void reuseCached()}>复用已有设计（不调用模型）</button><button disabled={busy||saving} onClick={()=>{void cacheQueue.current.then(()=>readDesignRuns()).then(records=>download("ai-design-tasks.json",{version:"gfc-design-runs-v1",records})).catch(e=>setCacheMessage("任务记录导出失败："+(e as Error).message));}}>下载设计任务记录</button>{cacheMessage&&<p role="status">{cacheMessage}</p>}{task&&<p className="hint">本任务预算：首轮最多1次，主动修复最多2次；缓存命中另计。重新生成会新建任务，前次失败与用量继续保留。</p>}</>}

            <div className="inline ai-design-actions">
              {step > 0 && (
                <button
                  disabled={busy || saving || loadingImages || backgroundBusy}
                  onClick={() => setStep(step - 1)}
                >
                  上一步
                </button>
              )}
              {step < 2 ? (
                <button
                  className="primary"
                  disabled={
                    !choices.name.trim() || busy || saving || loadingImages
                  }
                  onClick={() => setStep(step + 1)}
                >
                  下一步
                </button>
              ) : (
                <button
                  className="primary"
                  disabled={
                    busy ||
                    saving ||
                    loadingImages ||
                    !choices.name.trim() ||
                    !profile?.model.trim()
                  }
                  onClick={() => void run()}
                >
                  {result ? "重新生成设计" : "生成表盘项目"}
                </button>
              )}
              {busy && (
                <button onClick={() => controller.current?.abort()}>
                  取消设计生成
                </button>
              )}
            </div>
            <p className="hint">
              调用所选模型可能消耗Token。此步骤只生成设计，不生成工程、不编译、不自动重试。
            </p>
            {busy && <p role="status">{preparingFonts?"正在本地准备字体…":"AI正在设计表盘，请稍候…"}</p>}
            {error && (
              <div className="ai-design-error" role="alert" style={{whiteSpace:"pre-line"}}>{error}</div>
            )}
            {error&&localProposal.edits.length>0&&<details><summary>可在本地修正的格式问题</summary><ul>{localProposal.edits.map((e,i)=><li key={i}>{e.layerId} · {e.message}</li>)}</ul><button disabled={busy||saving} onClick={applySafeCorrections}>{localProposal.edits.some(e=>e.requiresReview)?"应用已列出的本地修正":"应用安全格式修正"}</button><p className="hint">不调用模型，不移动控件或猜测数据源。字体二选一需确认上方选择；修正后重新完整校验，原始响应保留。</p></details>}
            {repairScope&&<div className="ai-design-repair"><p>可仅修复{repairScope.layerIds.length}个报错图层；将调用当前配置模型，可能产生费用。不会自动采用设计，请在预览中检查位置、字体和绑定。</p><button disabled={busy||saving||repairRounds>=DESIGN_REPAIR_MAX_ROUNDS} onClick={()=>void repairDesign()}>AI 局部修复（{repairRounds}/{DESIGN_REPAIR_MAX_ROUNDS}）</button>{repairRounds>=DESIGN_REPAIR_MAX_ROUNDS&&<p>本次设计的2轮局部修复已用完；原始响应保留，可调整要求后重新生成。</p>}</div>}
            {(normalizations.length>0||repairRounds>0)&&<details><summary>修正记录</summary><ul>{normalizations.map((e,i)=><li key={"local"+i}>{e.layerId} · {e.message}</li>)}{repairChanges.map((e,i)=><li key={"ai"+i}>{e.layerId} · AI调整字段：{e.fields.join("、")}</li>)}</ul><button onClick={downloadRepairRecord}>下载修正记录</button></details>}
            {workingRaw&&workingRaw!==raw&&<details><summary>{choices.layoutMode==="intent"?"程序实例化后的设计响应":"修正后的设计响应"}</summary><pre className="ai-design-raw">{workingRaw}</pre></details>}
            {normalizations.length>0&&<p role="status">已应用{normalizations.length}项本地格式修正，布局问题仍需通过校验。</p>}
            {raw && (
              <details>
                <summary>模型响应</summary>
                <pre className="ai-design-raw">{raw}</pre>
                <button onClick={downloadResponse}>下载模型响应</button>
              </details>
            )}
          </div>
          <aside className="ai-design-result">
            {result ? (
              <>
                <h3>设计预览</h3>
                {draftHistory.length>0&&<button disabled={busy||saving} onClick={()=>{const previous=draftHistory.at(-1);if(previous)void applyDraftRaw(previous.raw,undefined,true);}}>撤销草稿修改</button>}
                <label><input type="checkbox" checked={resultAod} onChange={e=>setResultAod(e.target.checked)}/>查看息屏预览</label>
                <Scene project={result} preview={resultPreview||preview} aod={resultAod} selected={resultSelected}/>
                <ReadabilityPanel project={result} preview={resultPreview||preview} aod={resultAod} onLocate={id=>{setResultSelected(id);const node=document.querySelector(`[data-layer="${id}"]`);node?.scrollIntoView({block:"nearest"});}} onScenario={(next,mode)=>{setResultPreview(next);setResultAod(mode);}}/>
                <p>
                  {result.layers.length}个独立图层 · {device.model}{" "}
                  {device.size}
                </p>
                <p className="hint">
                  可继续手动调整。
                  {result.layers.some((l) => l.effectPrompt?.trim())
                    ? "包含原生效果说明，网页仅显示基础静态布局，生成工程后验证实际效果。"
                    : "网页字体和颜色为近似效果。"}
                </p>
                <button
                  className="primary"
                  disabled={busy || saving || loadingImages || backgroundBusy}
                  onClick={() => void adopt()}
                >
                  {saving ? "正在保存…" : "采用设计并编辑"}
                </button>
                <button
                  disabled={saving}
                  onClick={() => download(result.name + ".json", result)}
                >
                  下载设计备份
                </button>
              </>
            ) : (
              draftAnalysis?.kind==="draft"?<DesignDraftPanel analysis={{...draftAnalysis,preview:applyBackground(draftAnalysis.preview,background)}} preview={resultPreview||preview} aod={resultAod} onMode={setResultAod} onInspectIssue={issue=>{const state=readabilityCases(preview,choices.sources).find(c=>c.id===issue.scenario);setResultPreview(state?.preview||preview);setResultAod(!!issue.aod);}} busy={busy||saving||loadingImages||backgroundBusy} canUndo={draftHistory.length>0} onRecheck={()=>void applyDraftRaw(currentRaw)} onPatch={editDraft} onUndo={()=>{const previous=draftHistory.at(-1);if(previous)void applyDraftRaw(previous.raw,undefined,true);}} onDescribePatch={(index,patch)=>describeDraftPatch(currentRaw,index,patch)} onPropose={index=>proposeLayoutCorrections(currentRaw,index,choices,refs,preview)} onApplyProposal={proposal=>{try{void applyDraftRaw(applyLayoutCorrection(currentRaw,proposal));}catch(e){setDraftMessage((e as Error).message);}}} onRemove={removeDraft} onSave={()=>void persistDraft()} onDownload={()=>download("ai-design-draft.json",{...draftRecord(),version:"gfc-design-draft-v1"})}/>:<div className="ai-design-placeholder">
                <Sparkles size={42} />
                <h3>从想法到可编辑表盘</h3>
                <p>选择时间和数据，再用参考图与描述完成设计。</p>
                <p className="hint">
                  设计完成后再生成工程，减少反复修改代码的Token消耗。
                </p>
              </div>
            )}
          </aside>
        </div>
      </section>
    </div>
  );
}
