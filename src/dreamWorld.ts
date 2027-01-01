import * as T from "three";
import { setBloodLight } from "./bloodLook";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import forestUrl from "../assets/forest.glb?url";
import mossUrl from "../assets/ground/moss_diff.webp";
import normalUrl from "../assets/ground/moss_nor.webp";
import { CollisionWorld } from "./collision";
import { dreamLayout, teacher } from "./dreamLayout";
import { loadGltf } from "./folk";
import type { World } from "./world";
import { loadTeacher } from "./dreamTeacher";

function heavens(scene: T.Scene) {
  const clock = { value: 0 };
  const sky = new T.Mesh(new T.SphereGeometry(160,48,32), new T.ShaderMaterial({
    uniforms: {clock}, side: T.BackSide, depthWrite: false,
    vertexShader: `varying vec3 dir;
      void main(){dir=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: `varying vec3 dir; uniform float clock;
      void main(){
        vec3 p=normalize(dir);
        float h=p.y;
        vec3 col=mix(vec3(.006,.009,.06),vec3(.055,.32,.68),exp(-abs(h+.06)*4.));
        float a=3.*p.x+2.7*p.z+clock*.045;
        float y=h-.29-.11*sin(a*2.)-.05*cos(3.*a);
        float folds=.68+.16*sin(a*22.+sin(a*6.)*4.)+.11*cos(a*79.);
        col+=vec3(.035,.48,.56)*folds*exp(-abs(y)*(y<0.?58.:7.));
        col+=vec3(.18,.09,.45)*exp(-abs(y-.24)*9.)*folds;
        col+=vec3(.02,.16,.28)*exp(-abs(h+.43+.08*sin(a*4.))*13.);
        gl_FragColor=vec4(col,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  scene.add(sky);
  return {sky,clock};
}

export function buildDreamWorld(scene: T.Scene, renderer: T.WebGLRenderer, environment: World["environment"]): World {
  const {sky,clock} = heavens(scene);
  const pmrem = new T.PMREMGenerator(renderer);
  const backdrop = new T.Scene();
  backdrop.add(sky.clone());
  const envMap = pmrem.fromScene(backdrop,0,1,250).texture;
  pmrem.dispose();
  const moon = new T.DirectionalLight(0xbdeaff,2.1);
  moon.position.set(-14,28,12);
  moon.castShadow=true;
  Object.assign(moon.shadow.camera,{left:-36,right:36,top:36,bottom:-36,near:0.1,far:90});
  moon.shadow.camera.updateProjectionMatrix();
  moon.shadow.mapSize.setScalar(2048);
  moon.shadow.normalBias=0.025;
  const fire = new T.PointLight(0xffcd86,24,8);
  fire.position.set(-1.6,3,0.5);
  scene.add(moon,new T.HemisphereLight(0xa6caff,0x6463ae,1.25),fire);
  setBloodLight({sunGlint:.5,direct:moon.intensity,indirect:1.25,sunPosition:moon.position});
  const tex = (url:string) => {
    const t = new T.TextureLoader().load(url);
    t.wrapS=t.wrapT=T.RepeatWrapping;
    t.anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy());
    t.repeat.setScalar(.32);
    return t;
  };
  const mossDiff=tex(mossUrl), mossNor=tex(normalUrl);
  mossDiff.colorSpace=T.SRGBColorSpace;
  const moss=new T.MeshStandardMaterial({map:mossDiff,normalMap:mossNor,color:0x9bc8de});
  const stone=new T.MeshStandardMaterial({map:mossDiff,color:0x9db8ec,roughness:.9,flatShading:true});
  // Kallion pintakuvio jatkuu maailman koordinaateissa myös jyrkillä seinämillä.
  stone.onBeforeCompile=shader=>{
    shader.vertexShader="varying vec3 cliffPoint;\n"+shader.vertexShader.replace("#include <begin_vertex>",
      "#include <begin_vertex>\ncliffPoint=(modelMatrix*vec4(position,1.)).xyz;");
    shader.fragmentShader="varying vec3 cliffPoint;\n"+shader.fragmentShader.replace("#include <map_fragment>",`
      vec3 p=cliffPoint*.31;
      vec3 n=abs(normalize(cross(dFdx(p),dFdy(p))));
      vec3 w=n*n;
      vec3 granite=texture2D(map,p.yz).rgb*w.x + texture2D(map,p.xz).rgb*w.y + texture2D(map,p.xy).rgb*w.z;
      float shade=smoothstep(-6.,1.,cliffPoint.y);
      diffuseColor.rgb*=mix(vec3(.045,.09,.19),vec3(.12,.17,.22)+granite*.7,shade);
      totalEmissiveRadiance+=vec3(.005,.024,.062)*(1.-shade);
    `);
  };
  const collision=new CollisionWorld();
  // Tuodaan reunan pitkille suorille pieni vaihtelu. Törmäysraja jää aina kannen sisään.
  const path = new T.Shape();
  const rim:T.Vector3[]=[];
  let seed=9103;
  const rand=()=> (seed=seed*16807%2147483647)/2147483647;
  const bounds=dreamLayout.bounds;
  for(let i=0;i<bounds.length;i++){
    const a=bounds[i], b=bounds[(i+1)%bounds.length];
    const dx=b.x-a.x,dz=b.z-a.z,len=Math.hypot(dx,dz);
    for(let j=0;j<len;j++){
      const d=j===0?0:rand()*.32;
      const x=a.x+(dx*j+dz*d)/len,z=a.z+(dz*j-dx*d)/len;
      if(!rim.length) path.moveTo(x,-z); else path.lineTo(x,-z);
      rim.push(new T.Vector3(x,0,z));
    }
  }
  path.closePath();
  const ground=new T.Mesh(new T.ExtrudeGeometry(path,{depth:1.6,bevelEnabled:false}).rotateX(-Math.PI/2),[moss,stone]);
  ground.position.y=-1.6;
  ground.receiveShadow=true;
  scene.add(ground);
  const rocks:T.BufferGeometry[]=[];
  function crag(x:number,y:number,z:number,w:number,h:number,l:number){
    const geo=new T.IcosahedronGeometry(1,h>4?3:1);
    const pos=geo.attributes.position;
    for(let i=0;i<pos.count;i++){
      const a=pos.getX(i),b=pos.getY(i),c=pos.getZ(i);
      const k=(.9+.16*Math.sin(13*a+9*b+7*c))*(1+.4*b);
      pos.setXYZ(i,a*k,b,c*k);
    }
    rocks.push(geo.scale(w,h,l).rotateY(rand()*6).translate(x,y,z));
  }
  for(const p of rim) {
    const depth=1.6+rand()*2.2;
    crag(p.x,-depth,p.z,.6+rand(),depth-.28+rand()*.4,.65+rand());
  }
  // Polkujen väliset katveet, irrallaan leijuvat kivipaadet ja riippuvat juuret.
  for(const [x,z,r,h] of [[-9,11,4,8],[-1,13.4,2.7,5.4],[6,13,3,6],[-10,-4,3.8,9],[10,-5,3.5,7],[22,14,4,9],[-22,13,3,7]]){
    crag(x,-1,z,r,h,r);
    collision.add({id:"cliff"+x,kind:"circle",x,z,radius:r*1.14,blocksCamera:true,blocksMelee:false,blocksMovement:false});
  }
  for(let i=0;i<95;i++){
    const a=rand()*6.28,d=38+rand()*65,r=.45+rand()**3*6;
    crag(Math.sin(a)*d,rand()*46-32,Math.cos(a)*d,r,r*(1.2+rand()*2),r);
  }
  const roots:T.BufferGeometry[]=[];
  for(let i=0;i<rim.length;i+=3){
    const p=rim[i], depth=3+rand()*6;
    const curve=new T.CatmullRomCurve3([p.clone().setY(-.6),p.clone().add(new T.Vector3(rand(),-2,rand())),
      p.clone().add(new T.Vector3(-.5,-depth*.75,.6)),p.clone().add(new T.Vector3(.2,-depth,0))]);
    roots.push(new T.TubeGeometry(curve,9,.035+rand()*.07,5,false));
  }
  scene.add(new T.Mesh(mergeGeometries(roots),new T.MeshStandardMaterial({color:0x35273a})));
  const cliffs=new T.Mesh(mergeGeometries(rocks),stone);
  cliffs.receiveShadow=true;
  scene.add(cliffs);
  // Tasainen kontaktipinta ja jyrkkä etureuna jättävät jaloille tilaa.
  const block=new T.CylinderGeometry(1.05,1.45,1.48,13,4);
  const surface=block.attributes.position;
  for(let i=0;i<surface.count;i++){
    const x=surface.getX(i), y=surface.getY(i), z=surface.getZ(i);
    const k=1+.12*Math.sin(5*x+7*z+3*y);
    surface.setXYZ(i,x*k,y>.72?.74:y+.1*Math.cos(z*4+x),z*k);
  }
  block.computeVertexNormals();
  const seat=new T.Mesh(block,stone);
  seat.position.set(0,.35,teacher.z-.39);
  seat.scale.z=.85;
  seat.castShadow=seat.receiveShadow=true;
  scene.add(seat);
  const dust = new T.BufferGeometry();
  dust.setAttribute("position",new T.Float32BufferAttribute(Array.from({length:5400},(_,i)=>(rand()-.5)*(i%3===1?32:100)),3));
  // Lähellä kameraa leijuva hiukkanen ei saa täyttää ruutua kirkkaana neliönä.
  const mote=new T.PointsMaterial({color:0xb8f7ff,size:.043,transparent:true,opacity:.8,depthWrite:false});
  mote.onBeforeCompile=shader=>{
    shader.vertexShader=shader.vertexShader
      .replace("#include <logdepthbuf_vertex>","gl_PointSize=min(gl_PointSize, 6.);\n#include <logdepthbuf_vertex>");
    shader.fragmentShader=shader.fragmentShader.replace("#include <opaque_fragment>",
      "diffuseColor.a*=1.-smoothstep(.15,.5,length(gl_PointCoord-.5));\n#include <opaque_fragment>");
  };
  const stars=new T.Points(dust,mote);
  scene.add(stars);
  const forest=loadGltf(forestUrl).then(({scene:source})=>{
    const spruce=source.getObjectByName("spruce_a")!.clone();
    const rock=source.getObjectByName("rock_3") as T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>;
    stone.map=rock.material.map!;
    stone.needsUpdate=true;
    spruce.position.set(.4,-.17,-5.35);
    spruce.scale.set(1.16,1.7,1.16);
    spruce.traverse(o=>{o.castShadow=o.receiveShadow=true;});
    scene.add(spruce);
    for(const name of ["fern_a","grass_c","rock_3"]){
      const o=source.getObjectByName(name) as T.Mesh;
      if(!o?.isMesh) continue;
      const scatter=new T.InstancedMesh(o.geometry,o.material,rim.length);
      const m=new T.Object3D();
      for(let i=0;i<rim.length;i++){
        m.position.copy(rim[i]).add(new T.Vector3(rand()-.5,-.08,rand()-.5));
        m.scale.setScalar((.25+rand()*.95)*(name==="rock_3" ? .19 : 1));
        m.rotation.y=rand()*6.28;
        m.updateMatrix();
        scatter.setMatrixAt(i,m.matrix);
      }
      scatter.receiveShadow=true;
      scene.add(scatter);
    }
  });
  const actor=loadTeacher(scene,1.09);
  let animate: ((dt:number)=>void)|undefined;
  const ready=Promise.all([forest,actor]).then(([,update])=>{ animate=update; });
  return {
    environment,envMap,campfireLight:fire,puddles:[],ready,collision,
    groundTex:{mossDiff,mossNor,dirtDiff:mossDiff,dirtNor:mossNor},
    proto:()=>[],sceneItems:()=>[],sceneItem:()=>undefined,setTakenSceneItemIds(){},
    removeSceneItem:()=>false,removeNpc:()=>false,setNpcState:()=>false,songbirdDistance:()=>Infinity,
    clearCamera(){},
    update(t,dt,camera){
      sky.position.copy(camera.position);
      clock.value=t;
      stars.rotation.y=t*.008;
      stars.position.y=Math.sin(t*.23)*1.5;
      animate?.(dt);
    },
  };
}
