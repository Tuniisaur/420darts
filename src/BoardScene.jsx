import React, { useLayoutEffect, useMemo, useRef } from 'react';
import { Canvas, useLoader, useThree, useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { scoreBoardPoint, missResult, offBoardPoint, NUMBERS } from './boardScoring.js';

function Dart({d,index,replay}) {
  const group=useRef(null),started=useRef(null);
  // Local +Z runs from the flight toward the point. Keep the point on the
  // photographed board and let the barrel and flight project toward camera.
  const p=d.point, direction=new THREE.Vector3(-p.x*.18,-p.y*.18,-1).normalize(), quat=new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,0,1),direction);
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
