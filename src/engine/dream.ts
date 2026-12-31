import rune from "../../assets/voimariimu.svg?url";
import { parseAppRoute, sceneUrl } from "../app/route";
import { teacher } from "../dreamLayout";
import { teacherPose } from "../dreamTeacher";
import { getLanguage } from "../i18n";
import { createSlidingPuzzle } from "../slidingPuzzle";
import { learnPowerRune } from "../world/dreamQuest";
import { withFlag } from "../world/state";
import { peace, type Encounter } from "./encounter";
import { createDreamVipers } from "./dreamVipers";
import { showMsg } from "./hud";
import { clearInputs } from "./input";
import { aim, g } from "./state";
import { campaignStore, isCampaignVisit } from "./store";
import { camera, scene, world } from "./view";
import "./dream.css";

// Omistajan myöhemmin toimittaman laulun URL. Tallenteen kesto korvaa kokeiluajan.
const lesson: { audio: string | null; seconds: number } = { audio: null, seconds: 120 };
const tr = (fi:string,en:string) => getLanguage()==="fi"?fi:en;
type Phase = "path"|"talk"|"puzzle"|"result"|"fade";
let phase:Phase="path";
let snakes:ReturnType<typeof createDreamVipers>;
let board:ReturnType<typeof createSlidingPuzzle>|undefined;
let track: HTMLAudioElement | undefined;
let panel:HTMLElement;
let startedAt=0, line=0, won=false;

export function enterDream(){
  location.replace(sceneUrl(location.href,"dream",isCampaignVisit(),isCampaignVisit()?"muori":null));
}

export function prepareDream(){
  const route=parseAppRoute(location.href);
  if(route.mode!=="scene") return;
  if(route.scene==="muori" && isCampaignVisit() && campaignStore().get().engine.flags["dream.pending"]){
    // Selain suljettiin kesken unen. Kattila saa tarjota uuden yrityksen.
    campaignStore().update(state=>({...state,engine:withFlag(state.engine,"dream.pending",false)}));
  }
  if(route.scene!=="dream") return;
  if(route.returnToMap && (!isCampaignVisit() || !campaignStore().get().engine.flags["dream.pending"])){
    location.replace(sceneUrl(location.href,"muori",true,"muori"));
    return;
  }
  snakes=createDreamVipers(scene);
  if(isCampaignVisit()){
    // Kuluta matka jo sisään tultaessa. Sivun päivitys ei anna uutta yritystä.
    if(!campaignStore().update(state=>({...state,engine:withFlag(state.engine,"dream.pending",false)})).ok){
      location.replace(sceneUrl(location.href,"muori",true,"muori"));
      return;
    }
  }
  const start=document.querySelector<HTMLButtonElement>("#startBtn")!;
  start.disabled=true;
  Promise.all([world.ready,snakes.ready]).then(()=>{start.disabled=false;}).catch(err=>{
    console.error(err);
    start.textContent=tr("Lataus epäonnistui · Yritä uudelleen","Load failed · Retry");
    start.disabled=false;
    start.addEventListener("click",e=>{ e.stopImmediatePropagation(); location.reload(); },true);
  });
  window.addEventListener("keydown",event=>{
    if(!dreamBusy()) return;
    event.stopImmediatePropagation();
    if(event.key==="Escape" && phase==="puzzle"){ finish(false); return; }
    if(event.key==="Escape" && phase==="talk"){ fade(); return; }
    if(phase==="puzzle" && board?.key(event.key)) event.preventDefault();
    if(!event.repeat && (event.key==="Enter"||event.key===" ") && phase==="talk"){
      event.preventDefault();
      advance();
    }
  },true);
}

export function wakeFromDream(){
  if(isCampaignVisit()){
    const saved=campaignStore().update(state=>won?learnPowerRune(state):state);
    if(!saved.ok){
      if(!panel){ panel=document.createElement("section"); panel.className="dream-dialog"; document.body.append(panel); }
      panel.textContent=tr("Tallennus epäonnistui. Yritä uudelleen.","Save failed. Retry.");
      panel.onclick=wakeFromDream;
      return;
    }
    location.replace(sceneUrl(location.href,"muori",true,"muori"));
  } else location.reload();
}

function focus(){
  clearInputs();
  if(document.pointerLockElement){g.choiceUnlock=true;document.exitPointerLock();}
  document.body.classList.add("dream-focus");
  panel=document.createElement("section");
  panel.className="dream-dialog";
  document.body.append(panel);
  g.player.fighter.root.visible=false;
}

function fade(){
  if(phase==="path") { focus(); g.player.fighter.root.visible=true; }
  phase="fade";
  panel.hidden=false;
  panel.onclick=null;
  panel.className="dream-fade";
  panel.textContent=won?tr("Voimariimu opittu · Riimuseppo +10","Rune of power learned · Runesmith +10")
    :tr("Uni katkeaa…","The dream breaks…");
  window.setTimeout(wakeFromDream,1900);
}

function finish(solved:boolean){
  if(phase!=="puzzle") return;
  phase="result";
  track?.pause();
  won=solved;
  if(won && isCampaignVisit()) campaignStore().update(learnPowerRune); // Herääminen yrittää uudelleen, jos tallennus epäonnistui.
  teacherPose("kuuntelee");
  window.setTimeout(()=>{
    board?.dispose();
    board=undefined;
    panel.hidden=false;
    teacherPose("puhuu");
    panel.textContent=solved?tr("»Nyt tunnet merkin. Raudalle se on annettava, tulella siihen sidottava.»",
      "“You know the sign. Give it to iron and bind it there with fire.”")
      :tr("»Lauluni päättyi. Herään töihini.»","“My song has ended. I wake to my work.”");
    window.setTimeout(fade,2900);
  },1300);
}

function puzzle(){
  panel.hidden=true;
  phase="puzzle";
  teacherPose("soitto");
  startedAt=performance.now();
  if(lesson.audio){
    const audio=track=new Audio(lesson.audio);
    audio.onended=()=>finish(false);
    audio.onerror=()=>{track=undefined;};
    void audio.play().catch(()=>{track=undefined;});
  }
  board=createSlidingPuzzle({seconds:lesson.seconds,image:rune,title:tr("Voimariimu","Rune of power"),onFinish:finish});
}

function speak(){
  const lines=[
    tr("Kuka hiipii uniini, kuka vaatii lauluja lepäävältä?","Who creeps into my dreams, who demands songs of one at rest?"),
    tr("Pohjolan väki ahdistaa Kalevalan kansaa, Vaka vanha Väinämöinen. Laulua en pyydä, mutta riimuja voimallisia puuttuu. Voitko sellaisen opettaa?",
      "The people of Pohjola harry Kalevala, steadfast old Väinämöinen. I ask for no song, but we lack powerful runes. Can you teach me one?"),
    tr("Riimua ei anneta valmiina. Itse on sinun sen muoto löydettävä.","No rune is given whole. You must find its shape yourself."),
    tr("Tämän lauluni ajan on riimu osaavan otettavissa. Sitten herään töihini.",
      "While my song lasts, the rune is yours if you have the skill. Then I wake to my work."),
  ];
  teacherPose(line===0?"havahtuu":line===1?"kuuntelee":line===2?"opettaa":"puhuu");
  panel.innerHTML="<strong></strong><p></p><button></button>";
  panel.querySelector("strong")!.textContent=line===1?tr("Sankari","Hero"):"Väinämöinen";
  panel.querySelector("p")!.textContent="»"+lines[line]+"»";
  const btn=panel.querySelector("button")!;
  btn.textContent=line===3?tr("Kokoa riimu","Assemble the rune"):tr("Jatka","Continue");
  btn.onclick=advance;
}
function advance(){
  if(phase!=="talk") return;
  if(++line===4) puzzle(); else speak();
}

export function dreamBusy(){return phase!=="path";}

export function dreamFrame(dt:number){
  if(phase==="puzzle"){
    const elapsed=(performance.now()-startedAt)/1000;
    const duration=track?.duration;
    if(track && duration && Number.isFinite(duration)) board?.update(duration-track.currentTime,duration);
    else board?.update(lesson.seconds-elapsed);
  }
  if(phase!=="fade"){
    const playing=phase==="puzzle"||phase==="result";
    // Jätä riimulle vasen puoli myös kapealla näytöllä.
    const distance=playing?Math.max(2.5,3.8/camera.aspect):1.62;
    const side=playing?-Math.min(1.05,.23*camera.aspect*distance):0;
    const k=1-Math.exp(-dt*5);
    camera.position.lerp({x:.38,y:2.0,z:teacher.z+distance},k);
    camera.lookAt(side,playing?1.58:1.61,teacher.z);
    camera.fov+=(42-camera.fov)*k;
    camera.updateProjectionMatrix();
  }
  world.update(g.realTime,dt,camera,g.player.pos);
}

export const dreamVisit:Encounter={
  ...peace,
  start(){
    peace.start();
    snakes.start();
    aim.yaw=Math.PI;
    showMsg(tr("Kalevalan uni","Dream of Kalevala"),
      tr("Etsi suuri kuusi. Hiivi kyyn ohi tai torju sen isku.","Find the great spruce. Sneak past the vipers or block their strike."),5);
    // Tallentamaton katselulinkki lähikuvalle ja soitolle.
    if(!isCampaignVisit() && new URLSearchParams(location.search).get("lesson")==="1") g.player.pos.set(0,0,2);
  },
  update(dt){
    if(snakes.update(dt)){fade();return;}
    if(Math.hypot(g.player.pos.x-teacher.x,g.player.pos.z-teacher.z)<4){
      focus();
      phase="talk";
      speak();
    }
  },
};
