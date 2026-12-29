#!/usr/bin/env node
// Weaver 0.1.0. All state is local. No dependencies, network, subprocesses or source writes.
import fs from 'node:fs';
import path from 'node:path';
import {setTimeout as delay} from 'node:timers/promises';
import {expect,policy,projectName,readRows,unpack,json,digest,strictParse,
        snapshot,validateSnapshot,analyze} from './src/engine.mjs';

const emit=x=>process.stdout.write(json(x));
function parse(args){
  const [cmd='start',...rest]=args;
  const help='node weaver.mjs start|plan|verify|watch|doctor [--source FILE --project SLUG] [--out NEW_DIRECTORY] [--map FILE.json] [--seconds 10 --cycles 2]';
  if(['-h','help','--help'].includes(cmd))return {cmd:'help',help};
  const common=['--project','--out'],intake=common.concat('--source','--map');
  const spec={doctor:[],verify:common,start:intake.concat('--expect'),plan:intake,watch:intake.concat('--seconds','--cycles')};
  expect(Object.hasOwn(spec,cmd)&&rest.length%2===0,'E_USAGE',help);
  const a={cmd};
  for(let i=0;i<rest.length;i+=2){
    const flag=rest[i],key=flag.slice(2),val=rest[i+1];
    expect(spec[cmd].includes(flag)&&!Object.hasOwn(a,key)&&val&&!val.startsWith('--'),'E_USAGE',help);
    a[key]=val;
  }
  if(a.source)expect(a.project&&a.project!=='demo','E_PROJECT','With --source supply --project, different from demo.');
  else expect((cmd==='verify'||!a.project||a.project==='demo')&&!a.map&&cmd!=='watch','E_USAGE',help);
  a.project=projectName(a.project||'demo');
  a.out=path.resolve(a.out||'weaver-'+a.project);
  for(const [k,max] of [['seconds',86400],['cycles',10000]]){
    if(k in a)expect(/^[1-9]\d*$/.test(a[k])&&Number(a[k])<=max,'E_USAGE','Invalid '+k+'.');
  }
  return a;
}
function stat(file){
  try{return fs.lstatSync(file);}
  catch(e){if(e.code==='ENOENT')return null;throw e;}
}
function plain(s){return s&&s.isFile()&&!s.isSymbolicLink()&&s.nlink===1;}
function safeDir(dir,exists=true){
  const parent=path.dirname(dir);
  if(dir!==parent)safeDir(parent);
  const s=stat(dir);
  expect((!s&&!exists)||(s?.isDirectory()&&!s.isSymbolicLink()),'E_PATH','Use a real folder under an existing directory. Avoid symbolic links.');
}
function read(file,max=1500000){
  const f=path.resolve(file),s=stat(f);
  expect(plain(s),'E_FILE','Expected a regular local file without links.');
  expect(s.size<=max,'E_SIZE','File is larger than allowed.');
  const bytes=fs.readFileSync(f),after=stat(f);
  expect(plain(after)&&s.dev===after.dev&&s.ino===after.ino&&s.mtimeMs===after.mtimeMs&&s.size===bytes.length&&s.size===after.size,
    'E_BUSY','File changed while reading. Finish exporting before retrying.');
  return bytes;
}
function sourceFile(file,out){
  const f=path.resolve(file);
  safeDir(path.dirname(f));
  const rel=path.relative(out,f);
  expect(rel==='..'||rel.startsWith('..'+path.sep)||path.isAbsolute(rel),'E_PATH','Keep the export and mapping outside the output directory.');
  return unpack(read(f));
}
async function intake(a,demo){
  if(!a.source)return demo;
  const mapping=a.map?strictParse(sourceFile(a.map,a.out)):{};
  return snapshot(a.project,readRows(sourceFile(a.source,a.out),path.extname(a.source).slice(1).toLowerCase(),mapping));
}
const vname=i=>'v'+String(i).padStart(6,'0');
function checkFiles(dir,outputs){
  safeDir(dir);
  expect(json(fs.readdirSync(dir).sort())===json(Object.keys(outputs).sort()),'E_VERIFY','Unexpected or missing output file.');
  for(const [name,value] of Object.entries(outputs)){
    expect(read(path.join(dir,name),30000000).equals(Buffer.from(value)),'E_VERIFY','Content mismatch: '+name);
  }
}
async function verify(a,files){
  safeDir(a.out,false);
  let prev=null,report=null,index=0;
  if(stat(a.out)){
    const dirs=fs.readdirSync(a.out).sort();
    expect(dirs.length&&dirs.every((n,i)=>n===vname(i+1)),'E_STATE','Existing folder is foreign, locked, incomplete or contains a gap. Preserve it. Use a fresh output folder.');
    for(const n of dirs){
      const folder=path.join(a.out,n);
      safeDir(folder);
      const s=await validateSnapshot(strictParse(read(path.join(folder,'snapshot.json'),5000000).toString('utf8')),a.project);
      expect(prev?.id!==s.id,'E_VERIFY','Duplicate adjacent revision.');
      report=analyze(s,prev,report?.holds);
      checkFiles(folder,files(s,report));
      prev=s;index++;
    }
  }
  return {prev,report,index};
}
async function publish(a,state,s,report,files){
  const root=a.out,folder=path.join(root,vname(state.index+1));
  const outputs=files(s,report);
  const isNew=!stat(root);
  if(isNew)fs.mkdirSync(root,{mode:0o700});
  const lock=path.join(root,'.pending');
  let owned=false;
  try{
    fs.mkdirSync(lock,{mode:0o700});owned=true;
    const entries=fs.readdirSync(root).filter(x=>x!=='.pending').sort();
    expect(entries.length===state.index&&entries.every((n,i)=>n===vname(i+1))&&!stat(folder),'E_BUSY','State changed. Verify again.');
    for(const [key,value] of Object.entries(outputs)){
      fs.writeFileSync(path.join(lock,key),value,{flag:'wx',mode:0o600});
    }
    checkFiles(lock,outputs);
    fs.renameSync(lock,folder);
    owned=false;
    checkFiles(folder,outputs);
  }finally{
    // Only clean a staging directory created by this invocation. Never remove an existing release.
    if(owned){
      for(const name of Object.keys(outputs)){
        const part=path.join(lock,name);
        if(plain(stat(part)))fs.unlinkSync(part);
      }
      fs.rmdirSync(lock);
    }
    if(isNew&&stat(root)&&!fs.readdirSync(root).length)fs.rmdirSync(root);
  }
}
async function run(a,modules){
  const {demo,files}=modules;
  if(a.cmd==='doctor'){
    return emit({ok:true,state:'reference-passed',policy,reference:demo.id,network:false});
  }
  const s=a.cmd==='verify'?null:await intake(a,demo);
  const last=await verify(a,files);
  const {prev,index}=last;
  expect(s||prev,'E_EMPTY','Nothing to verify. Run start first.');
  const now=s||prev,changed=now.id!==prev?.id;
  const report=changed?analyze(now,prev,last.report?.holds):last.report;
  const info={policy,project:a.project,snapshot:now.id,rows:now.rows.length,
    queues:report.queues,changes:report.counts,liveWrites:false,modelCalls:0};
  const manifest=await digest(json(report));
  if(a.cmd==='plan')return emit({ok:true,state:'planned',wouldCreate:changed,reportSHA256:manifest,...info});
  if(a.expect)expect(a.expect===manifest,'E_DRIFT','Input or history changed after planning. Prepare a new plan.');
  if(changed)await publish(a,last,now,report,files);
  const revision=vname(index+Number(changed));
  emit({ok:true,state:a.cmd==='verify'?'verified':changed?'created':'unchanged',...info,
    revision,reportSHA256:manifest,board:path.join(a.out,revision,'board.html')});
}
async function main(){
  const a=parse(process.argv.slice(2));
  if(a.cmd==='help')return emit({usage:a.help});
  expect([20,22,24].includes(Number(process.versions.node.split('.')[0])),'E_RUNTIME','Use Node 20, 22 or 24, or open Weaver.html.');
  const modules=await import('./src/render.mjs');
  if(a.cmd!=='watch')return run(a,modules);
  for(let i=1;i<=Number(a.cycles||Infinity);i++){
    await run(a,modules);
    if(i===Number(a.cycles))return;
    await delay(Number(a.seconds||10)*1000);
  }
}
main().catch(e=>{
  const code=typeof e.code==='string'&&e.code.startsWith('E_')?e.code:'E_IO';
  emit({ok:false,code,hint:code==='E_IO'?'Check local paths, permissions and available space. Verify saved revisions before retrying.':e.message});
  process.exitCode=code==='E_VERIFY'||code==='E_STATE'?3:2;
});
