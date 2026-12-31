import * as T from "three";
import { loadGltf } from "./folk";
import { teacher } from "./dreamLayout";
import modelUrl from "../assets/vainamoinen.glb?url";

type Pose = "soitto" | "kuuntelee" | "opettaa" | "havahtuu" | "puhuu";
let pose: Pose = "soitto";
export function teacherPose(next: Pose) { pose=next; }

// Normaali GLB säilyy käyttökelpoisena myös päivänvalossa. Hehku seuraa ihon,
// hiusten ja vaatteiden animoitua normaalia. Syvyyspuskuri peittää takimmaiset pinnat.
export async function loadTeacher(scene:T.Scene, height:number) {
  const {scene:root,animations}=await loadGltf(modelUrl);
  const instrument=root.getObjectByName("kantele")!;
  const mount=root.getObjectByName("mount_kantele")!;
  mount.add(instrument);
  instrument.position.set(0,0,0);
  instrument.quaternion.identity();
  const scale=1.14;
  root.scale.setScalar(scale);
  root.position.set(teacher.x,height-.38*scale,teacher.z);
  const glimmer={value:.45};
  const materials=new Map<T.Material,T.Material>();
  function spirit(base:T.Material){
    let m=materials.get(base);
    if(m) return m;
    m=base.clone();
    if(m instanceof T.MeshStandardMaterial){
      m.color.lerp(new T.Color(.6,.81,1),.18);
      m.onBeforeCompile=shader=>{
        shader.uniforms.glimmer=glimmer;
        shader.fragmentShader="uniform float glimmer;\n"+shader.fragmentShader.replace("#include <opaque_fragment>",`
          // Kaksipuolisen villakankaan taitteessa interpoloitu normaali voi kääntyä
          // kamerasta poispäin. Älä sytytä koko taitetta siluettina.
          vec3 viewDir=normalize(vViewPosition);
          vec3 plane=normalize(cross(dFdx(vViewPosition),dFdy(vViewPosition)));
          float edge=pow(1.-abs(dot(normal,viewDir)),2.5);
          edge*=1.-smoothstep(.42,.93,abs(dot(plane,viewDir)));
          outgoingLight=outgoingLight*vec3(.8,.92,1.)+vec3(.15,.64,1.)*(.055+glimmer*edge);
          #include <opaque_fragment>`);
      };
    }
    materials.set(base,m);
    return m;
  }
  root.traverse(o=>{
    if(o instanceof T.Mesh){
      o.material=Array.isArray(o.material)?o.material.map(spirit):spirit(o.material);
      o.castShadow=true;
      o.frustumCulled=false;
    }
  });
  scene.add(root);
  const mixer=new T.AnimationMixer(root);
  const actions=new Map(animations.map(c=>[c.name,mixer.clipAction(c)]));
  let active:T.AnimationAction|undefined;
  function update(dt:number){
    const action=actions.get(pose);
    if(!action) throw new Error("Väinämöinen: "+pose);
    if(action!==active){
      const once=pose==="havahtuu"||pose==="opettaa";
      action.reset().setLoop(once?T.LoopOnce:T.LoopRepeat,once?1:Infinity);
      action.clampWhenFinished=once;
      action.play();
      if(active) action.crossFadeFrom(active,.24,false);
      active=action;
    }
    mixer.update(dt);
    if(action.paused) pose="kuuntelee";
    glimmer.value=.52+.08*Math.sin(mixer.time*1.6);
  }
  update(0);
  return update;
}
