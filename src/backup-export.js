import {createCipheriv,createDecipheriv,randomBytes} from 'node:crypto';
import {readFile,writeFile,rename,unlink,stat,lstat,realpath} from 'node:fs/promises';
import {basename,join,dirname,resolve} from 'node:path';
import {DatabaseSync} from 'node:sqlite';
import {pathToFileURL} from 'node:url';
const magic=Buffer.from('MALINA-BACKUP-1\n');
export function encryptBackup(data,key) {
  if(!Buffer.isBuffer(key)||key.length!==32)throw Error('Backup key must be 32 bytes');
  const nonce=randomBytes(12),cipher=createCipheriv('aes-256-gcm',key,nonce);
  cipher.setAAD(magic);
  const bytes=Buffer.concat([cipher.update(data),cipher.final()]);
  return Buffer.concat([magic,nonce,cipher.getAuthTag(),bytes]);
}
export function decryptBackup(data,key) {
  if(key.length!==32||!data.subarray(0,magic.length).equals(magic)||data.length<=magic.length+28)throw Error('Invalid encrypted backup');
  const n=magic.length,d=createDecipheriv('aes-256-gcm',key,data.subarray(n,n+12));
  d.setAAD(magic);d.setAuthTag(data.subarray(n+12,n+28));
  return Buffer.concat([d.update(data.subarray(n+28)),d.final()]);
}
export function verifyDatabase(path) {
  const db=new DatabaseSync(path,{readOnly:true});
  try {
    const rows=db.prepare('PRAGMA quick_check').all();
    if(rows.length!==1||Object.values(rows[0])[0]!=='ok')throw Error('Invalid SQLite database');
    if(!db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='modules'").get())throw Error('Not a Malina backup');
  } finally {db.close();}
}
async function keyFrom(path) {
  const info=await lstat(path);
  if(!info.isFile()||info.mode&0o077)throw Error('Backup key must be a private regular file (0600)');
  const key=await readFile(path);if(key.length!==32)throw Error('Backup key must be exactly 32 bytes');return key;
}
export async function exportBackup(source,destination,keyPath,{requireSeparateDevice=true}={}) {
  const input=await realpath(source),dir=await realpath(destination);
  if(!/^\d{4}-\d{2}-\d{2}\.sqlite$/.test(basename(input)))throw Error('Export only a completed dated SQLite snapshot');
  const [a,b]=await Promise.all([stat(input),stat(dir)]);
  if(!a.isFile()||!b.isDirectory()||a.size>128*1024*1024)throw Error('Invalid backup source or target');
  if(requireSeparateDevice&&a.dev===b.dev)throw Error('Target is on the same filesystem; mount an independent backup target');
  if(dirname(input)===dir)throw Error('Target must differ from source');
  verifyDatabase(input);
  const encrypted=encryptBackup(await readFile(input),await keyFrom(keyPath));
  const filename=basename(input)+'.aes';
  const tmp=join(dir,'.'+filename+'.'+randomBytes(8).toString('hex'));
  try{
    await writeFile(tmp,encrypted,{mode:0o600,flag:'wx'});
    await rename(tmp,join(dir,filename));
  }finally{await unlink(tmp).catch(()=>{});}
  return join(dir,filename);
}
export async function restoreBackup(source,output,keyPath){
  const info=await stat(source);if(!info.isFile()||info.size>129*1024*1024)throw Error('Invalid encrypted backup size');
  const encrypted=await readFile(source);
  const data=decryptBackup(encrypted,await keyFrom(keyPath));
  await writeFile(output,data,{mode:0o600,flag:'wx'});
  try{verifyDatabase(output);}catch(e){await unlink(output);throw e;}
  return output;
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
  const [action,source,target,key]=process.argv.slice(2);
  if(!['export','restore'].includes(action)||!source||!target||!key)throw Error('Usage: node src/backup-export.js export|restore SOURCE TARGET KEY');
  console.log(await (action==='export'?exportBackup(source,target,key):restoreBackup(source,target,key)));
}
