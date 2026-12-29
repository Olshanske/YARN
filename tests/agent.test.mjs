import test from 'node:test';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {spawnSync} from 'node:child_process';
import os from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {analyze,readRows,strictParse,snapshot,unpack,policy} from '../src/engine.mjs';
import {files,demo} from '../src/render.mjs';
const root=fileURLToPath(new URL('../',import.meta.url));
const first=path.join(root,'examples','first.csv'), second=path.join(root,'examples','second.csv');
const text=p=>fs.readFileSync(p,'utf8');
function sandbox(t){
  const dir=fs.mkdtempSync(path.join(fs.realpathSync(os.tmpdir()),'weaver case '));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  return dir;
}
function cli(cwd,args=[],fail=false,worker=false,base=root){
  const p=spawnSync(process.execPath,[path.join(base,worker?'weaver.mjs':'agent.mjs'),...args],{cwd,encoding:'utf8',timeout:30000});
  assert.equal(p.status===0,!fail,p.stdout+p.stderr);
  return p.stdout.trim().split('\n').map(s=>JSON.parse(s)).at(-1);
}
const read=(s)=>readRows(s,'csv');
const declines=(fn,code)=>assert.throws(fn,e=>e.code===code);
test('demo has pinned fingerprint, queues and order',()=>{
  assert.equal(demo.id,'4cfa907abb1f331267c2553e5296d45052966914b7044df99945bd69e42e5c5e');
  const a=analyze(demo);
  assert.deepEqual(a.queues,{urgent:1,ask:1,human:1,draft:1});
  assert.equal(a.cards.find(i=>i.id==='M-07').queue,'urgent');
  assert.equal(a.liveWrites,false);
});
test('equivalent CSV, BOM, JSON, reordered keys, TSV and localized aliases',async()=>{
  const a=read('\uFEFFIssue key,Summary,State\r\nb,"X, Y",Done\r\na,Hi,Draft');
  const b=readRows('Код\tНазвание\tСтатус\na\tHi\tDraft\nb\tX, Y\tDone','tsv');
  assert.deepEqual(a,b);
  assert.deepEqual(await snapshot('test',a),await snapshot('test',readRows(JSON.stringify([...a].reverse()),'json')));
});
test('mapping allows only known fields and never infers owner from assignee',()=>{
  const v=readRows('Code,Topic,Phase,Assignee,private\n1,Hi,Done,AI,secret','csv',{Code:'id',Topic:'title',Phase:'status'});
  assert.equal(v[0].owner,'');assert(!JSON.stringify(v).includes('secret'));
  declines(()=>readRows(text(first),'csv',{fake:'owner'}),'E_MAP');
});
test('reject ambiguous sources, duplicate JSON names, invalid encodings',()=>{
  declines(()=>strictParse('{"id":1,"\\u0069d":2}'),'E_COLUMNS');
  declines(()=>read('id,key,title,status\n1,2,X,Y'),'E_COLUMNS');
  declines(()=>read('id,title,status\n1,A,B\n1,C,D'),'E_DUPLICATE');
  declines(()=>unpack(new Uint8Array([0xff])),'E_ENCODING');
  declines(()=>read('id,title,status\n1,"x,y'),'E_CSV');
  declines(()=>read('id,title\n1,test'),'E_REQUIRED');
  declines(()=>read('id,title,status,risk\n1,X,ok,R9'),'E_POLICY');
});
test('input size, row and type bounds',()=>{
  declines(()=>unpack(new Uint8Array(1500001)),'E_SIZE');
  declines(()=>read('id,title,status\n'+Array.from({length:501},(_,i)=>i+',x,y').join('\n')),'E_COUNT');
  declines(()=>readRows('[{"id":1,"title":true,"status":"x"}]','json'),'E_TYPE');
});
test('R3 without independent review and R0 in use are never accepted',async()=>{
  const s=await snapshot('test',read('id,title,status,risk,reliance,validation\n1,A,Done,R3,yes,domain\n2,B,Done,R0,yes,self'));
  const r=analyze(s);
  assert.equal(r.queues.urgent,2);
  assert(r.cards[0].checks.includes('independent')&&r.cards[1].checks.includes('reclassify'));
});
test('missing data remains unknown, migration actions stay empty',async()=>{
  const s=await snapshot('test',read('id,title,status\n1,ok,Done'));
  const out=files(s,analyze(s));
  assert.equal(JSON.parse(out['shadow-lab.json'])[0].reliance,'unknown');
  const p=JSON.parse(out['migration-proposal.json']);
  assert.deepEqual(p.actions,[]);assert.equal(p.review[0].approval,null);
});
test('untrusted cell text cannot close script, unknown data never exported',async()=>{
  const s=await snapshot('test',read('id,title,status,private\n1,</script><img src=x>,Done,secret-483'));
  const out=files(s,analyze(s));
  assert(!out['board.html'].includes('<img src=x>'));
  assert(!JSON.stringify(out).includes('secret-483'));
});
test('a change is held across subsequent snapshots',async()=>{
  const next=await snapshot('demo',read(text(second)));
  const d=analyze(next,demo);assert.deepEqual(d.counts,{added:1,changed:1,same:2,absent:1});
  assert.deepEqual(d.holds,['UX-12']);assert.deepEqual(d.absent,['OPS-4']);
  const rows=read(text(second));rows[0].status='Changed';
  const after=analyze(await snapshot('demo',rows),next,d.holds);
  assert(after.cards.find(x=>x.id==='UX-12').checks.includes('revision'));
});
test('clean deployment and repeat keep the exact same five files',t=>{
  const dir=sandbox(t),a=cli(dir),b=cli(dir);
  assert.equal(a.state,'SHADOW_READY');assert.equal(b.operation,'unchanged');
  assert.equal(a.reportSHA256,'be29b02fac9a0eb7f902fe114d4aa273d6273dc28745ef0b409ed85b67b5fafd');
  assert.equal(a.snapshot,b.snapshot);assert.equal(a.policy,policy);
  assert.equal(fs.readdirSync(path.dirname(a.board)).length,5);
  assert.deepEqual(fs.readdirSync(path.join(dir,'weaver-demo')),['v000001']);
});
test('custom export, replay, verification and source immutability',t=>{
  const dir=sandbox(t),source=path.join(dir,'my input.csv'),args=['--source',source,'--project','private'];
  fs.copyFileSync(first,source);const a=cli(dir,args);assert.equal(text(source),text(first));
  fs.copyFileSync(second,source);const b=cli(dir,args);assert.equal(text(source),text(second));
  assert.equal(b.revision,'v000002');assert.equal(b.changes.changed,1);assert(fs.existsSync(a.board));
  assert.equal(cli(dir,['verify','--project','private'],false,true).reportSHA256,b.reportSHA256);
});
test('planning and a stale plan perform no deploy',t=>{
  const dir=sandbox(t),a=cli(dir,['plan','--source',first,'--project','test'],false,true);
  const stop=cli(dir,['start','--source',second,'--project','test','--expect',a.reportSHA256],true,true);
  assert.equal(stop.code,'E_DRIFT');assert.deepEqual(fs.readdirSync(dir),[]);
});
test('no change on foreign folder, unsupported option or wrong project',t=>{
  const dir=sandbox(t);fs.mkdirSync(path.join(dir,'foreign'));
  assert.equal(cli(dir,['--out','foreign'],true).code,'E_STATE');
  assert.equal(cli(dir,['--apply'],true).state,'STOP');
  cli(dir);
  assert.equal(cli(dir,['--source',first,'--project','other','--out','weaver-demo'],true).code,'E_SCOPE');
});
test('stop on altered history without replacing a byte',t=>{
  const dir=sandbox(t),a=cli(dir);fs.writeFileSync(a.board,'edited');
  assert.equal(cli(dir,[],true).code,'E_VERIFY');assert.equal(text(a.board),'edited');
});
test('corrupt package fails before launch',t=>{
  const dir=sandbox(t);const copy=path.join(dir,'copy');fs.mkdirSync(copy);
  for(const name of ['agent.mjs','runtime.json'])fs.copyFileSync(path.join(root,name),path.join(copy,name));
  fs.writeFileSync(path.join(copy,'weaver.mjs'),'throw Error("broken")');
  assert.equal(cli(dir,[],true,false,copy).code,'E_PACKAGE');
  assert.deepEqual(fs.readdirSync(dir),['copy']);
});
test('watch polls the same source twice without another revision',t=>{
  const dir=sandbox(t);
  const r=cli(dir,['watch','--source',first,'--project','demo-copy','--seconds','1','--cycles','2'],false,true);
  assert.equal(r.state,'unchanged');assert.equal(r.revision,'v000001');
});
test('prevent output writes through directory links or Windows junctions',t=>{
  const dir=sandbox(t);fs.symlinkSync(dir,path.join(dir,'other'),process.platform==='win32'?'junction':'dir');
  assert.equal(cli(dir,['--out','other'],true).code,'E_PATH');
  assert.deepEqual(fs.readdirSync(dir),['other']);
});

test('all five demo files match the pinned release bytes on this platform',t=>{
  const dir=sandbox(t),run=cli(dir),folder=path.dirname(run.board);
  const expected={
    "board.html": "5dcdd950bc31ce12bd09e84041238e3d503c35a64176387ba6b4d1292a251664",
    "migration-proposal.json": "888f51037ff67dfcf38bfefb4ae29fc95d54f2e4f0ea50c8f97e65421dfc02bb",
    "report.json": "be29b02fac9a0eb7f902fe114d4aa273d6273dc28745ef0b409ed85b67b5fafd",
    "shadow-lab.json": "9c91adfe6e801cadc4c79151bfd0dfe83ec271308e39bc32438b8c940fb1e1ed",
    "snapshot.json": "009b1c21d619791eec59fc5b15dc71ddd9208d0e1ee1b1a3b3419d5bccc7985e"
  };
  assert.deepEqual(fs.readdirSync(folder).sort(),Object.keys(expected));
  for (const [name,hash] of Object.entries(expected)){
    const bytes=fs.readFileSync(path.join(folder,name));
    assert.equal(createHash('sha256').update(bytes).digest('hex'),hash,name);
  }
});
