import {config} from "dotenv";
config({path:".env.local"});
async function main(){
 const args=process.argv.slice(2);if(args.length!==2||args[0]!=="--db"||!/^[a-zA-Z0-9_]+$/.test(args[1]))throw new Error("Usage: backup-p11.ts --db EXACT_DATABASE");
 const {scheduledBackup}=await import("@/server/system/backups");
 const {pool}=await import("@/db/client");try{const result=await scheduledBackup(args[1]);console.log("PASS backup",result.id,"files",result.files);}finally{await pool.end();}
}
main().catch(()=>{console.error("STOP: backup failed; check configuration, private storage and PostgreSQL tools.");process.exitCode=1;});
