import React, { useMemo } from 'react';
import { Canvas, useLoader } from '@react-three/fiber';
import * as THREE from 'three';

const NUMBERS = [20,1,18,4,13,6,10,15,2,17,3,19,7,16,8,11,14,9,12,5];
const STEP = Math.PI * 2 / 20;
function Dart({d,index}) {
  // Local +Z runs from the flight toward the point. Keep the point on the
  // photographed board and let the barrel and flight project toward camera.
  const p=d.point, direction=new THREE.Vector3(-p.x*.18,-p.y*.18,-1).normalize(), quat=new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,0,1),direction);
  const vane=useMemo(()=>{const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute([-.004,0,-.265,.004,0,-.265,.012,0,-.29,.028,0,-.355,.028,0,-.373,-.028,0,-.373,-.028,0,-.355,-.012,0,-.29],3));g.setIndex([0,1,2,0,2,3,0,3,4,0,4,5,0,5,6,0,6,7]);g.computeVertexNormals();return g},[]);
  const finish=['#303733','#513c35','#314353'][index%3];
  return <group position={[p.x,p.y,p.z+index*.002]} quaternion={quat}>
    {/* A fine steel point, with the sharp end exactly on the board. */}
    <mesh position={[0,0,-.055]} rotation={[Math.PI/2,0,0]} castShadow><coneGeometry args={[.0042,.11,12]}/><meshStandardMaterial color="#d7d4ca" metalness={.92} roughness={.22}/></mesh>
    {/* Narrow nose and ringed tungsten barrel. */}
    <mesh position={[0,0,-.106]} rotation={[Math.PI/2,0,0]} castShadow><cylinderGeometry args={[.0055,.011,.025,16]}/><meshStandardMaterial color="#85827a" metalness={.88} roughness={.24}/></mesh>
    <mesh position={[0,0,-.158]} rotation={[Math.PI/2,0,0]} castShadow><cylinderGeometry args={[.012,.0135,.082,20]}/><meshStandardMaterial color="#74736d" metalness={.9} roughness={.23}/></mesh>
    <mesh position={[0,0,-.205]} rotation={[Math.PI/2,0,0]} castShadow><cylinderGeometry args={[.009,.012,.018,16]}/><meshStandardMaterial color="#87847b" metalness={.88} roughness={.24}/></mesh>
    {[-.119,-.13,-.141,-.152,-.163,-.174,-.185,-.196].map((z,i)=><mesh key={z} position={[0,0,z]}><torusGeometry args={[.0121,.00115,6,20]}/><meshStandardMaterial color={i%2?'#bbb5a7':'#4d4c47'} metalness={.86} roughness={.25}/></mesh>)}
    <mesh position={[0,0,-.208]} rotation={[Math.PI/2,0,0]}><cylinderGeometry args={[.006,.008,.012,12]}/><meshStandardMaterial color="#c39d52" metalness={.83} roughness={.24}/></mesh>
    {/* Slim polymer stem and four thin, aerodynamic flight vanes. */}
    <mesh position={[0,0,-.245]} rotation={[Math.PI/2,0,0]}><cylinderGeometry args={[.004,.005,.064,12]}/><meshStandardMaterial color="#c7c5bc" metalness={.52} roughness={.32}/></mesh>
    {[0,Math.PI/2].map(a=><mesh key={a} geometry={vane} rotation={[0,0,a]} castShadow><meshStandardMaterial color={finish} metalness={.08} roughness={.42} side={THREE.DoubleSide}/></mesh>)}
    <mesh position={[0,0,-.374]} rotation={[Math.PI/2,0,0]}><cylinderGeometry args={[.003,.003, .008,10]}/><meshStandardMaterial color="#b8b5aa" metalness={.45} roughness={.3}/></mesh>
  </group>
}
function Board({darts,onHit}) {
 const image=useLoader(THREE.TextureLoader,'/dartboard-reference.png');
 image.colorSpace=THREE.SRGBColorSpace;image.anisotropy=8;
 const onBoard=(e)=>{e.stopPropagation();const p=e.point.clone();const r=Math.hypot(p.x,p.y),idx=Math.floor((((Math.atan2(p.x,p.y)+Math.PI/20)%(2*Math.PI)+2*Math.PI)%(2*Math.PI))/STEP),n=NUMBERS[idx];if(r>.708){onHit({score:0,label:'FUORI BERSAGLIO',point:p,zone:'miss',number:null});return}let score=n,label=String(n),zone='single';if(r<=.022){score=50;label='BULLSEYE';zone='bull'}else if(r<=.05){score=25;label='25';zone='outerbull'}else if(r>=.559&&r<=.609){score=n*2;label=`DOPPIO ${n}`;zone='double'}else if(r>=.304&&r<=.326){score=n*3;label=`TRIPLO ${n}`;zone='triple'}onHit({score,label,point:p,zone,number:n,x:p.x/.708,y:p.y/.708})};
 return <group onPointerDown={onBoard}>
  <mesh position={[0,0,-.09]} rotation={[Math.PI/2,0,0]} castShadow receiveShadow><cylinderGeometry args={[.715,.715,.15,128]}/><meshStandardMaterial color="#141516" roughness={.48} metalness={.18}/></mesh>
  <mesh position={[0,0,-.006]} rotation={[Math.PI/2,0,0]} castShadow><cylinderGeometry args={[.709,.709,.024,128]}/><meshStandardMaterial color="#292929" roughness={.68} metalness={.12}/></mesh>
  <mesh position={[0,0,.012]} onPointerDown={onBoard} castShadow><circleGeometry args={[.708,160]}/><meshBasicMaterial map={image} toneMapped={false}/></mesh>
  <mesh position={[0,0,.014]}><torusGeometry args={[.709,.003,8,160]}/><meshStandardMaterial color="#aaa9a4" metalness={.8} roughness={.32}/></mesh>
  {darts.map((d,i)=><Dart key={d.id} d={d} index={i}/>)}
 </group>
}
export default function BoardScene({darts,onHit}) {return <Canvas shadows dpr={[1,1.8]} camera={{position:[0,-.16,2.75],fov:36,near:.1,far:20}} gl={{antialias:true,alpha:true}}><ambientLight intensity={1.6}/><directionalLight position={[-3,4,5]} intensity={3.1} castShadow shadow-mapSize={[1024,1024]}/><pointLight position={[3,-1,2]} intensity={.6} color="#e7c894"/><Board darts={darts} onHit={onHit}/></Canvas>}
