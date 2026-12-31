// Separate Node smoke test for HD and voxel dimensions before and after animation.
import './fake-dom.js';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import * as L from '../js/digi/glb-loader.js';
import { speciesHeight } from '../js/digi/model-sizes.js';

const repo=path.resolve(path.dirname(process.env.DIGIMON_WORLD_TEMPLATE),'..');
globalThis.ProgressEvent ??= class { constructor(type,init) { Object.assign(this,{type},init); } };
const manifest=JSON.parse(fs.readFileSync(path.join(repo,'world/models/manifest.json')));
const rules=JSON.parse(fs.readFileSync(path.join(repo,'world-src/data/world-rules.json')));
function get(file){
 const b=fs.readFileSync(path.join(repo,'world/models',file));
 if(!file.endsWith('.glb'))return b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength);
 const n=b.readUInt32LE(12);
 const d=JSON.parse(b.subarray(20,20+n).toString());
 delete d.textures;delete d.images;delete d.samplers;
 for(const m of d.materials||[]){delete m.normalTexture;delete m.occlusionTexture;delete m.emissiveTexture;delete m.extensions; if(m.pbrMetallicRoughness){delete m.pbrMetallicRoughness.baseColorTexture;delete m.pbrMetallicRoughness.metallicRoughnessTexture;}}
 let js=Buffer.from(JSON.stringify(d));js=Buffer.concat([js,Buffer.alloc((4-js.length%4)%4,32)]);
 const rest=b.subarray(20+n);
 const h=Buffer.alloc(20);h.write('glTF');h.writeUInt32LE(2,4);h.writeUInt32LE(20+js.length+rest.length,8);h.writeUInt32LE(js.length,12);h.writeUInt32LE(0x4e4f534a,16);
 const out=Buffer.concat([h,js,rest]);return out.buffer.slice(out.byteOffset,out.byteOffset+out.byteLength);
}

globalThis.fetch=async(u)=>{
 if(String(u).includes('manifest'))return new Response(JSON.stringify(manifest));
 throw new Error('Unexpected fetch '+u);
};
const loaded=new Map();
GLTFLoader.prototype.loadAsync=async function(u){
 const file=String(u).replace('./models/','');
 const g=await this.parseAsync(get(file),'');
 loaded.set(file,g);
 return g;
};
const wait=()=>new Promise(r=>setTimeout(r,10));
const skinOf=g=>g.children.find(c=>c.name==='glb-skin');
const origin=new THREE.Vector3(3,2,-4);

function bounds(group){
 group.updateMatrixWorld(true);
 const inv=group.matrixWorld.clone().invert(), box=new THREE.Box3(),v=new THREE.Vector3();
 skinOf(group)?.traverse(o=>{
  if(!o.isMesh)return;
  for(let i=0;i<o.geometry.attributes.position.count;i++){
   o.getVertexPosition(i,v);v.applyMatrix4(o.matrixWorld).applyMatrix4(inv);box.expandByPoint(v);
  }
 });
 return box;
}
function check(group,id,target,tolerance,label){
 const skin=skinOf(group);
 assert(skin,id+' missing model');
 const saved=[];
 for(const o of [skin,skin.children[0]])if(o){saved.push([o,o.rotation.clone(),o.scale.clone()]);o.rotation.set(0,0,0);}
 // Undo only the HD wrapper's small whole-body breathing/squash.
 const motion=skin.userData.hd?skin.children[0]:null;
 let pos=null;
 if(motion){motion.scale.set(1,1,1);pos=motion.position.clone();motion.position.set(0,0,0);}
 const b=bounds(group);
 for(const [o,r,s] of saved){o.rotation.copy(r);o.scale.copy(s);}
 if(motion)motion.position.copy(pos);
 group.updateMatrixWorld(true);
 const h=b.max.y-b.min.y;
 assert(Number.isFinite(h)&&h<=target*tolerance&&h>=target*(2-tolerance),
  id+' '+label+' height '+h.toFixed(3)+' m; expected '+target+' m');
 assert(Math.abs(b.min.y)<Math.max(.2,target*.35),id+' '+label+' is not on the ground: '+b.min.y);
 return h;
}
async function setup(id,h,far=false){
 const scene=new THREE.Scene(),group=new THREE.Group();
 group.position.copy(origin);
 if(far)group.position.x+=100;
 scene.add(group);
 const sprite=new THREE.Group();group.add(sprite);
 await L.tryAttachGLB(id,group,sprite,h);
 if(!far)L.updateGLBSkins(.3,null,origin,false,0);
 for(let i=0;i<100;i++){
  const s=skinOf(group);
  if(s&&(far?!s.userData.hd:!!s.userData.hd))break;
  await wait();
 }
 return {scene,group,sprite};
}
function done(x){
 x.scene.remove(x.group);
 L.updateGLBSkins(.3,null,new THREE.Vector3(1000,0,1000),false,0);
}

L.setModelMode('3d',false);
let count=0;
for(const [id,e] of Object.entries(manifest.models)){
 if(!e.hd)continue;
 const stage=rules.species[id]?.stage||'child';
 const h=speciesHeight(id,stage);
 const x=await setup(id,h);
 assert(skinOf(x.group)?.userData.hd,id+' did not load HD');
 assert(!x.sprite.visible,id+' sprite should hide behind HD');
 check(x.group,id,h,1.02,'initial HD');
 const g=loaded.get(e.hd.file);
 const skin=skinOf(x.group);
 const candidates=[];skin.getObjectByName('hd-normalized').traverse(o=>candidates.push(o));
 const model=candidates.find(o=>o!==skin.getObjectByName('hd-normalized')&&o.name===g.scene.name&&o.children.length===g.scene.children.length&&
   o.children.every((c,i)=>c.name===g.scene.children[i].name));
 assert(model,id+' animation root missing');
 const mixer=new THREE.AnimationMixer(model);
 const names=g.animations.map(c=>c.name.toLowerCase());
 for(const name of ['idle','walk','talk','attack'])assert(names.some(n=>n.includes(name)),id+' missing '+name);
 let moved=false;
 const pose=()=>{
  const values=[];
  model.traverse(o=>{if(o.isBone)values.push(...o.position.toArray(),...o.quaternion.toArray(),...o.scale.toArray());});
  return values;
 };
 for(const clip of g.animations){
  mixer.stopAllAction();
  const action=mixer.clipAction(clip);action.reset().play();
  mixer.setTime(0);
  const before=pose();
  mixer.setTime(clip.duration*.37);
  const after=pose();
  if(before.some((v,i)=>Math.abs(v-after[i])>1e-6))moved=true;
  check(x.group,id,h,1.35,clip.name);
 }
 assert(moved,id+' animations did not move any bones');
 mixer.stopAllAction();mixer.uncacheRoot(model);
 L.updateGLBSkins(.2,null,origin,false,.5);
 done(x);

 if(e.file&&['agumon','greymon','palmon'].includes(id)){
  const v=await setup(id,h,true);
  assert(skinOf(v.group)&&!skinOf(v.group).userData.hd,id+' did not load voxel');
  check(v.group,id,h,1.02,'initial voxel');
  L.updateGLBSkins(.1,null,v.group.position,false,1);
  v.group.position.z+=.3;
  L.updateGLBSkins(.1,null,new THREE.Vector3(),false,1.1);
  assert(!skinOf(v.group).userData.hd,'distant voxel unexpectedly upgraded');
  check(v.group,id,h,1.15,'animated voxel');
  L.setModelMode('sprite',false);
  assert(v.sprite.visible&&!skinOf(v.group).visible,id+' sprite fallback failed');
  L.setModelMode('3d',false);
  assert(!v.sprite.visible&&skinOf(v.group).visible,id+' 3d switch failed');
  done(v);
 }
 count++;
}

// An oversized request and manifest multiplier must still respect the stage height.
manifest.models.agumon.hd.scale=10;
const oversized=await setup('agumon',100);
check(oversized.group,'agumon',speciesHeight('agumon','child'),1.35,'clamped HD');
const clamped=skinOf(oversized.group);
const normalized=clamped.getObjectByName('hd-normalized');
assert(normalized.scale.x<=.4505,'HD clamp failed');
delete manifest.models.agumon.hd.scale;
done(oversized);

// Phone mode keeps at most eight HD models.
const phone=new THREE.Scene();
const ids=Object.keys(manifest.models).filter(id=>manifest.models[id].hd);
for(const id of ids){
 const g=new THREE.Group();g.position.copy(origin);phone.add(g);
 await L.tryAttachGLB(id,g,null,speciesHeight(id,rules.species[id]?.stage||'child'));
}
L.updateGLBSkins(.3,null,origin,false,2);
for(let i=0;i<10;i++)await wait();
const hdCount=phone.children.filter(g=>skinOf(g)?.userData.hd).length;
assert.equal(L.HD_LIMITS.phone.max,8);
assert(hdCount>0&&hdCount<=8,'phone HD count '+hdCount);
console.log('[SMOKE] Model heights OK ->',count,'HD models, animations, voxel and sprite fallbacks; phone HD:',hdCount);
process.exit(0);
