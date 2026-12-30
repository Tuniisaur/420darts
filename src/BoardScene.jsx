import React, { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { Canvas, useLoader, useThree, useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { scoreBoardPoint, missResult, offBoardPoint, NUMBERS } from './boardScoring.js';

function Dart({d,index,replay,orientation}) {
  const group=useRef(null),started=useRef(null);
  // Local +Z runs from the flight toward the point. Keep the point on the
  // photographed board and let the barrel and flight project toward camera.
  const p=d.point, direction=orientation?new THREE.Vector3(...orientation).normalize():new THREE.Vector3(-p.x*.18,-p.y*.18,-1).normalize(), quat=new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,0,1),direction);
  const vane=useMemo(()=>{const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute([-.004,0,-.265,.004,0,-.265,.012,0,-.29,.028,0,-.355,.028,0,-.373,-.028,0,-.373,-.028,0,-.355,-.012,0,-.29],3));g.setIndex([0,1,2,0,2,3,0,3,4,0,4,5,0,5,6,0,6,7]);g.computeVertexNormals();return g},[]);
  useFrame(({clock})=>{
    if(!group.current)return;
    if(!replay){started.current=null;group.current.position.set(p.x,p.y,p.z+index*.002);return}
    if(started.current===null)started.current=clock.elapsedTime;
    const t=Math.min(1,(clock.elapsedTime-started.current)/.5),ease=1-Math.pow(1-t,3);
    group.current.position.set(p.x,p.y,p.z+index*.002+(1-ease)*.55);
  });
  const finish=['#d4fc78','#ef9d59','#7ec4ef'][index%3];
  return <group ref={group} position={[p.x,p.y,p.z+index*.002]} quaternion={quat}>
    {/* A fine steel point, with the sharp end exactly on the board. */}
    <mesh position={[0,0,-.055]} rotation={[Math.PI/2,0,0]} castShadow><coneGeometry args={[.0042,.11,12]}/><meshStandardMaterial color="#d7d4ca" metalness={.92} roughness={.22}/></mesh>
    {/* Narrow nose and ringed tungsten barrel. */}
    <mesh position={[0,0,-.106]} rotation={[Math.PI/2,0,0]} castShadow><cylinderGeometry args={[.0055,.011,.025,16]}/><meshStandardMaterial color="#85827a" metalness={.88} roughness={.24}/></mesh>
    <mesh position={[0,0,-.158]} rotation={[Math.PI/2,0,0]} castShadow><cylinderGeometry args={[.012,.0135,.082,20]}/><meshStandardMaterial color="#b5b2a7" metalness={.55} roughness={.28}/></mesh>
    <mesh position={[0,0,-.205]} rotation={[Math.PI/2,0,0]} castShadow><cylinderGeometry args={[.009,.012,.018,16]}/><meshStandardMaterial color="#87847b" metalness={.88} roughness={.24}/></mesh>
    {[-.119,-.13,-.141,-.152,-.163,-.174,-.185,-.196].map((z,i)=><mesh key={z} position={[0,0,z]}><torusGeometry args={[.0121,.00115,6,20]}/><meshStandardMaterial color={i%2?'#bbb5a7':'#4d4c47'} metalness={.86} roughness={.25}/></mesh>)}
    <mesh position={[0,0,-.208]} rotation={[Math.PI/2,0,0]}><cylinderGeometry args={[.006,.008,.012,12]}/><meshStandardMaterial color="#c39d52" metalness={.83} roughness={.24}/></mesh>
    {/* Slim polymer stem and four thin, aerodynamic flight vanes. */}
    <mesh position={[0,0,-.245]} rotation={[Math.PI/2,0,0]}><cylinderGeometry args={[.004,.005,.064,12]}/><meshStandardMaterial color="#c7c5bc" metalness={.52} roughness={.32}/></mesh>
    {[0,Math.PI/2].map(a=><mesh key={a} geometry={vane} rotation={[0,0,a]} castShadow><meshStandardMaterial color={finish} metalness={.08} roughness={.42} side={THREE.DoubleSide}/></mesh>)}
    <mesh position={[0,0,-.374]} rotation={[Math.PI/2,0,0]}><cylinderGeometry args={[.003,.003, .008,10]}/><meshStandardMaterial color="#b8b5aa" metalness={.45} roughness={.3}/></mesh>
  </group>
}
function BackgroundDartCamera(){
 const {camera,size}=useThree();
 useLayoutEffect(()=>{camera.left=-size.width/2;camera.right=size.width/2;camera.top=size.height/2;camera.bottom=-size.height/2;camera.position.set(0,0,100);camera.lookAt(0,0,0);camera.updateProjectionMatrix();camera.updateMatrixWorld()},[camera,size.width,size.height]);
 return null;
}
function BackgroundThrows({motion}){
 const roots=useRef([]),start=useRef(new THREE.Vector3()),target=useRef(new THREE.Vector3()),direction=useRef(new THREE.Vector3()),orientation=useRef(new THREE.Quaternion()),wobbleRotation=useRef(new THREE.Quaternion());
 const {size}=useThree();
 useFrame(({clock})=>{
  const phase=clock.elapsedTime%6.4,diameter=Math.min(size.height*.94,size.width*1.08),modelScale=diameter/1.416,cx=size.width*(size.width<650?.76:.72),cy=size.height*.52,sx=size.width*1.01,sy=size.height*.89,flightDuration=.34;
  const shots=[{at:.78,x:cx-diameter*.026,y:cy-diameter*.2152},{at:1.55,x:cx,y:cy-diameter*.2168},{at:2.32,x:cx+diameter*.026,y:cy-diameter*.2152}];
  roots.current.forEach((root,index)=>{
   if(!root)return;
   const shot=shots[index],impactAt=shot.at+flightDuration;
   if(!motion||phase<shot.at||phase>5.85){root.visible=false;return}
   root.visible=true;
   const startX=sx-size.width/2,startY=size.height/2-sy,targetX=shot.x-size.width/2,targetY=size.height/2-shot.y,elapsed=phase-shot.at;
   start.current.set(startX,startY,64);target.current.set(targetX,targetY,0);
   let tipX,targetZ,tipY,travel,scale,wobble=0,depth=1,fade=phase>5.15?Math.max(0,1-(phase-5.15)/.7):1;
   if(phase<impactAt){
    const raw=Math.min(1,Math.max(0,elapsed/flightDuration)),travel=raw*raw*(3-2*raw);
    const arc=Math.min(7,diameter*.0045),pathVelocity=6*raw*(1-raw);
    tipX=THREE.MathUtils.lerp(startX,targetX,travel);tipY=THREE.MathUtils.lerp(startY,targetY,travel)-Math.sin(Math.PI*raw)*arc;targetZ=64*(1-travel);
    direction.current.set((targetX-startX)*pathVelocity,(targetY-startY-Math.PI*Math.cos(Math.PI*raw)*arc)*pathVelocity,-64).normalize();scale=modelScale*.92;
   }else{
    const impactElapsed=phase-impactAt,recoil=Math.sin(impactElapsed*35)*Math.exp(-impactElapsed*13)*2.5;
    tipX=targetX;tipY=targetY;targetZ=0;direction.current.set(targetX-startX,targetY-startY,-64).normalize();wobble=Math.sin(impactElapsed*52)*Math.exp(-impactElapsed*12)*.055;depth=.78+.22*Math.exp(-impactElapsed*15);scale=modelScale*.92;
    tipX+=direction.current.x*recoil;tipY+=direction.current.y*recoil;targetZ+=direction.current.z*recoil;
   }
   root.position.set(tipX,tipY,targetZ);orientation.current.setFromUnitVectors(new THREE.Vector3(0,0,-1),direction.current);wobbleRotation.current.setFromAxisAngle(new THREE.Vector3(1,0,0),wobble);root.quaternion.copy(orientation.current).multiply(wobbleRotation.current);
   root.scale.set(scale*fade,scale*fade,scale*depth*fade);
  });
 });
 return <>{[0,1,2].map(index=><group key={index} ref={node=>{roots.current[index]=node}}><Dart d={{point:{x:0,y:0,z:0}}} index={index} replay={false} orientation={[0,0,-1]}/></group>)}</>;
}
function BackgroundDartFrameDriver(){
 const invalidate=useThree(state=>state.invalidate);
 useEffect(()=>{invalidate();const timer=window.setInterval(invalidate,1000/30);return()=>window.clearInterval(timer)},[invalidate]);
 return null;
}
export function BackgroundDartLayer({motion=true}){
 return <Canvas className="menu-dart-layer" frameloop="demand" orthographic dpr={1} camera={{position:[0,0,100],near:.1,far:200}} gl={{alpha:true,antialias:false,powerPreference:'low-power'}}><BackgroundDartCamera/><ambientLight intensity={1.8}/><directionalLight position={[-180,230,150]} intensity={2.2}/><pointLight position={[240,-100,100]} intensity={.8} color="#e7c894"/>{motion&&<BackgroundDartFrameDriver/>}<BackgroundThrows motion={motion}/></Canvas>;
}
function Board({darts,onHit,replay}) {
 const image=useLoader(THREE.TextureLoader,'/dartboard-reference.png');
 image.colorSpace=THREE.SRGBColorSpace;image.anisotropy=8;
 const onBoard=(e)=>{e.stopPropagation();onHit(scoreBoardPoint(e.point.x,e.point.y))};
 return <group>
  <mesh position={[0,0,-.09]} rotation={[Math.PI/2,0,0]} castShadow receiveShadow><cylinderGeometry args={[.715,.715,.15,128]}/><meshStandardMaterial color="#141516" roughness={.48} metalness={.18}/></mesh>
  <mesh position={[0,0,-.006]} rotation={[Math.PI/2,0,0]} castShadow><cylinderGeometry args={[.709,.709,.024,128]}/><meshStandardMaterial color="#292929" roughness={.68} metalness={.12}/></mesh>
  <mesh position={[0,0,.012]} onPointerDown={onBoard} castShadow><circleGeometry args={[.708,160]}/><meshBasicMaterial map={image} toneMapped={false}/></mesh>
  <mesh position={[0,0,.014]}><torusGeometry args={[.709,.003,8,160]}/><meshStandardMaterial color="#aaa9a4" metalness={.8} roughness={.32}/></mesh>
  {/* Capture clicks on the wall around the board, preserving their location. */}
  <mesh position={[0,0,.011]} onPointerDown={e=>{e.stopPropagation();onHit({...missResult(),point:{x:e.point.x,y:e.point.y,z:.012}})}}>
   <planeGeometry args={[100,100]}/><meshBasicMaterial transparent opacity={0} depthWrite={false}/>
  </mesh>
  {darts.map((d,i)=>{const point=d.point||(d.zone==='miss'?offBoardPoint(i):null);return point?<Dart key={d.id||i} d={{...d,point}} index={i} replay={replay}/>:null})}
 </group>
}
function FitBoardCamera({zoomTarget}) {
 const {camera,size}=useThree();
 useLayoutEffect(()=>{
  if(!size.width||!size.height)return;
  const aspect=size.width/size.height;
  let x=0,y=0;
  if(zoomTarget&&zoomTarget!=='bull'){
   const [ring,number]=zoomTarget.split(':'),index=NUMBERS.indexOf(Number(number));
   if(index>=0){const angle=index*Math.PI/10,r=.708*(ring==='D'?491.5:303.5)/700;x=Math.sin(angle)*r;y=Math.cos(angle)*r}
  }
  camera.position.set(x,y-.16,2.75);
  camera.lookAt(x,y,0);
  const distance=Math.hypot(.16,2.75)-.012;
  const half=Math.atan(.87/(distance*Math.min(1,aspect)*.96));
  camera.fov=Math.min(100,2*Math.atan(Math.tan(half)/(zoomTarget?3:1))*180/Math.PI);
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld();
 },[camera,size.width,size.height,zoomTarget]);
 return null;
}
export default function BoardScene({darts,onHit,zoomTarget,replay}) {return <Canvas onPointerMissed={()=>onHit(missResult())} shadows dpr={[1,1.8]} camera={{position:[0,-.16,2.75],fov:36,near:.1,far:20}} gl={{antialias:true,alpha:true}}><FitBoardCamera zoomTarget={zoomTarget}/><ambientLight intensity={1.6}/><directionalLight position={[-3,4,5]} intensity={3.1} castShadow shadow-mapSize={[1024,1024]}/><pointLight position={[3,-1,2]} intensity={.6} color="#e7c894"/><Board darts={darts} onHit={onHit} replay={replay}/></Canvas>}
