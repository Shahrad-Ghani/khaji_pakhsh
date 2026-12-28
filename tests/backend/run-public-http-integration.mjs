import { execFileSync, spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { once } from "node:events";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import net from "node:net";
import { setTimeout as sleep } from "node:timers/promises";
import pg from "pg";
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { runPublicHttpScenarios,seedP9 } from "./public-http.scenarios.mjs";
import {runPublicBrowserScenarios} from "./public-browser.scenarios.mjs";

const ROOT = process.cwd();
const NAME = "khaji-v12-official-23d9cb81d3";
const ID = "705f51c8e9b7059af39ea5b45c5420f32911787a85135a949cd662c8635d4be5";
const BASELINE = "c8091b453643c101dcb5ea154581870c7d58f4cf";
const DB = "khaji_p10_" + randomBytes(6).toString("hex");
const git = args => execFileSync("git", args, {cwd:ROOT,encoding:"utf8",stdio:["ignore","pipe","pipe"]}).trim();
const docker = args => execFileSync("docker", args, {encoding:"utf8",stdio:["ignore","pipe","pipe"]}).trim();
const inspect = () => {
  const item = JSON.parse(docker(["inspect",NAME]))[0];
  if(item.Id!==ID || item.State.Status!=="running") throw Error("Official isolated container is not running or identity differs");
  const b=item.NetworkSettings.Ports["5432/tcp"];
  if(!Array.isArray(b)||b.length!==1||b[0].HostIp!=="127.0.0.1"||!/^\d+$/.test(b[0].HostPort)) throw Error("Expected loopback-only PostgreSQL binding");
  const port=Number(b[0].HostPort);
  if(!Number.isInteger(port)||port<1||port>65535) throw Error("Invalid port");
  const env=Object.fromEntries(item.Config.Env.map(s=>{const i=s.indexOf("=");return [s.slice(0,i),s.slice(i+1)];}));
  if(!env.POSTGRES_PASSWORD) throw Error("Official container password unavailable");
  return {port,user:env.POSTGRES_USER||"postgres",password:env.POSTGRES_PASSWORD};
};
async function freePort(){
  const server=net.createServer();
  server.listen(0,"127.0.0.1"); await once(server,"listening");
  const port=server.address().port; await new Promise((resolve,reject)=>server.close(e=>e?reject(e):resolve()));
  return port;
}
let target, created=false, client, tmp, child, stage="preflight", failure=false;
let serverLog="";
async function terminate(){
  if(!child || child.exitCode!==null || child.signalCode!==null) return;
  if(process.platform==="win32") {
    try{execFileSync("taskkill",["/PID",String(child.pid),"/T","/F"],{stdio:"ignore"});}catch{}
  } else {
    try{process.kill(-child.pid,"SIGTERM");}catch{}
  }
  for(let i=0;i<50&&child.exitCode===null&&child.signalCode===null;i++) await sleep(100);
  if(child.exitCode===null&&child.signalCode===null){
    if(process.platform==="win32"){try{child.kill("SIGKILL");}catch{}}
    else{try{process.kill(-child.pid,"SIGKILL");}catch{}}
    for(let i=0;i<20&&child.exitCode===null&&child.signalCode===null;i++)await sleep(100);
  }
  if(child.exitCode===null&&child.signalCode===null) throw Error("Test server did not stop");
}
try{
  if(path.resolve(git(["rev-parse","--show-toplevel"])).toLowerCase()!==path.resolve(ROOT).toLowerCase())throw Error("Run at repository root");
  git(["merge-base","--is-ancestor",BASELINE,"HEAD"]);
  const journal=JSON.parse(fs.readFileSync("drizzle/migrations/meta/_journal.json","utf8"));
  if(journal.entries.length!==11||!journal.entries.at(-1).tag.startsWith("0010_"))throw Error("Expected V1.2 migrations through 0010");
  const normalize=s=>s.replace(/\r\n/g,"\n");
  for(const file of ["drizzle/migrations/meta/_journal.json",...journal.entries.map(e=>"drizzle/migrations/"+e.tag+".sql")]){
    if(normalize(fs.readFileSync(file,"utf8"))!==normalize(execFileSync("git",["show",BASELINE+":"+file],{cwd:ROOT,encoding:"utf8"})))throw Error("Migrations differ from approved baseline: "+file);
  }
  target=inspect();
  stage="create disposable DB";
  docker(["exec",NAME,"createdb","-U",target.user,"-T","template0",DB]);created=true;
  const url=new URL("postgresql://127.0.0.1:"+target.port+"/"+DB);url.username=target.user;url.password=target.password;
  client=new pg.Client({connectionString:url.toString()});await client.connect();
  const identity=(await client.query("SELECT current_database() AS name,current_setting('server_version_num') AS version")).rows[0];
  if(identity.name!==DB||!/^16\d{4}$/.test(identity.version))throw Error("Unexpected DB or PostgreSQL version");
  stage="migrate disposable DB";
  await migrate(drizzle(client),{migrationsFolder:"./drizzle/migrations",migrationsSchema:"drizzle",migrationsTable:"__drizzle_migrations"});
  if((await client.query("SELECT count(*)::int AS n FROM drizzle.__drizzle_migrations")).rows[0].n!==11)throw Error("Migration count differs");
  console.log("PASS isolated PostgreSQL 16, disposable DB and approved migrations 0000-0010");
  stage="prepare isolated Next workspace";
  tmp=fs.mkdtempSync(path.join(os.tmpdir(),"khaji-p10-http-"));
  for(const filename of ["src","scripts","drizzle","package.json","package-lock.json","tsconfig.json","next.config.ts","next-env.d.ts"]){
    const from=path.join(ROOT,filename);if(fs.existsSync(from))fs.cpSync(from,path.join(tmp,filename),{recursive:true});
  }
  for(const filename of ["node_modules","public"]){
    const from=path.join(ROOT,filename);if(fs.existsSync(from))fs.symlinkSync(from,path.join(tmp,filename),process.platform==="win32"?"junction":"dir");
  }
  const port=await freePort(), origin="http://127.0.0.1:"+port;
  const env={...process.env,KHAJI_PUBLIC_SITE_URL:"https://khaji.example.test",KHAJI_PUBLIC_INDEXING:"1",KHAJI_PRIVATE_IMPORT_DIR:path.join(tmp,"private-imports"),KHAJI_PRIVATE_MEDIA_DIR:path.join(tmp,"private-media"),NODE_ENV:"production",NEXT_TELEMETRY_DISABLED:"1",DATABASE_URL:url.toString(),BETTER_AUTH_URL:origin,BETTER_AUTH_SECRET:randomBytes(48).toString("hex")};
  const nextPath=path.join(tmp,"node_modules","next","dist","bin","next");
  const launch = args => {
    const processHandle=spawn(process.execPath,[nextPath,...args],{
      cwd:tmp,env,stdio:["ignore","pipe","pipe"],windowsHide:true,detached:process.platform!=="win32",
    });
    const log=chunk=>{serverLog=(serverLog+String(chunk)).slice(-16000);};
    processHandle.stdout.on("data",log);processHandle.stderr.on("data",log);
    return processHandle;
  };
  stage="bootstrap plan and apply";
  const user=await seedP9(client,"super_admin","p10");
  const counts=async()=>JSON.stringify((await client.query("SELECT (SELECT count(*) FROM content_items) content,(SELECT count(*) FROM media_assets) media,(SELECT count(*) FROM page_revisions) revisions,(SELECT count(*) FROM audit_logs) audit,(SELECT count(*) FROM navigation_items) nav")).rows[0]);
  const boot=mode=>execFileSync(process.execPath,["--conditions=react-server","--import","tsx","scripts/bootstrap-public-p10.ts",mode,"--db",DB],{cwd:tmp,env,encoding:"utf8",stdio:["ignore","pipe","pipe"],timeout:120000});
  const before=await counts();
  boot("--plan");if(await counts()!==before||fs.existsSync(env.KHAJI_PRIVATE_MEDIA_DIR))throw Error("Dry run wrote data");
  boot("--apply");const after=await counts();boot("--apply");if(await counts()!==after)throw Error("Bootstrap repeat changed data");
  console.log("PASS read-only plan, explicit bootstrap, repeat unchanged");
  stage="production build";
  console.log("Building temporary production Next.js app (no main worktree build artifacts)...");
  child=launch(["build"]);
  const built=await Promise.race([
    once(child,"exit").then(([status])=>status===0),
    sleep(300000,undefined,{ref:false}).then(()=>false),
  ]);
  if(!built)throw Error("Production build failed or timed out");
  console.log("PASS isolated production build");
  child=undefined;
  stage="start temporary production Next server";
  child=launch(["start","--hostname","127.0.0.1","--port",String(port)]);
  let ready=false;
  for(let i=0;i<120;i++){
    if(child.exitCode!==null||child.signalCode!==null)throw Error("Test Next server exited");
    try{const response=await fetch(origin+"/api/health",{signal:AbortSignal.timeout(5000)});if(response.ok){await response.text();ready=true;break;}}catch{}
    await sleep(1000);
  }
  if(!ready)throw Error("Test Next server did not become ready");
  process.env.KHAJI_PRIVATE_IMPORT_DIR=path.join(tmp,"private-imports");
  stage="real HTTP scenarios";
  await runPublicHttpScenarios({origin,client,database:DB,user});
  if(process.argv.includes("--browser")){stage="browser UAT";await runPublicBrowserScenarios({origin,client,database:DB,tmp});}
  console.log("PASS P10 public integration");
}catch(error){
  failure=true;
  // Do not dump raw HTTP HTML, database credentials, tokens or environment.
  const safe=stage==="preflight"&&error instanceof Error&&!("stderr" in error)?error.message:
    ((stage==="real HTTP scenarios"||stage==="browser UAT"))&&error instanceof Error?String(error.message).split("\n")[0].slice(0,200):
    "operation failed";
  console.error("STOP at "+stage+": "+safe);
}finally{
  try{await terminate();}catch{failure=true;console.error("STOP: test server teardown failed");}
  if(client)await client.end().catch(()=>{failure=true;});
  if(created){
    try{const current=inspect();if(current.user!==target.user)throw Error("Container changed");docker(["exec",NAME,"dropdb","-U",target.user,DB]);console.log("Disposable P10 database removed; original databases retained.");}
    catch{failure=true;console.error("STOP: cleanup failed for disposable DB "+DB);}
  }
  if(tmp){
    try{for(const filename of ["node_modules","public"]){const link=path.join(tmp,filename);if(fs.existsSync(link)){if(!fs.lstatSync(link).isSymbolicLink())throw Error("Unsafe link");try{fs.unlinkSync(link);}catch(error){if(process.platform!=="win32")throw error;fs.rmdirSync(link);}}}
      fs.rmSync(tmp,{recursive:true,force:true});}
    catch{failure=true;console.error("STOP: temporary test workspace cleanup failed");}
  }
  process.exitCode=failure?1:0;
}
