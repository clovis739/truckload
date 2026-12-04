import {createHash,randomUUID} from 'node:crypto';
import {readFile} from 'node:fs/promises';

async function main() {
  const configured=new URL(process.env.CLOUDINARY_URL||'');
  if(configured.protocol!=='cloudinary:')throw Error('Configure CLOUDINARY_URL locally');
  const key=decodeURIComponent(configured.username),secret=decodeURIComponent(configured.password),cloud=configured.hostname;
  if(!key||!secret||!cloud)throw Error('Cloudinary credentials are incomplete');
  const folder=(process.env.CLOUDINARY_FOLDER||'truckload').replace(/^\/+|\/+$/g,'');
  if(!/^[a-zA-Z0-9_-]+(?:\/[a-zA-Z0-9_-]+)*$/.test(folder))throw Error('Invalid project folder');
  console.log(JSON.stringify({credentialsConfigured:true,projectFolder:folder,localCatalogDelivery:process.env.NEXT_PUBLIC_IMAGE_DELIVERY!=='cdn'}));
  if(!process.argv.includes('--test-upload'))return;
  const sign=params=>createHash('sha1').update(Object.keys(params).sort().map(name=>`${name}=${params[name]}`).join('&')+secret).digest('hex');
  const leaf=`connection-check-${randomUUID()}`;
  const params={folder:`${folder}/diagnostics`,public_id:leaf,overwrite:'false',timestamp:String(Math.floor(Date.now()/1000))};
  const body=new FormData();
  body.set('file',new Blob([await readFile('public/images/payments/chime.png')],{type:'image/png'}),'connection-check.png');
  for(const[name,value]of Object.entries(params))body.set(name,value);
  body.set('api_key',key);body.set('signature',sign(params));
  const response=await fetch(`https://api.cloudinary.com/v1_1/${encodeURIComponent(cloud)}/image/upload`,{method:'POST',body,signal:AbortSignal.timeout(30000)});
  const uploaded=await response.json().catch(()=>({}));
  if(!response.ok)throw Error(`Cloudinary upload rejected (${response.status}); no provider details logged`);
  const expected=`${params.folder}/${leaf}`;
  if(uploaded.public_id!==expected)throw Error('Unexpected uploaded public ID; inspect the diagnostic asset in Cloudinary');
  console.log(JSON.stringify({signedUploadPassed:true,uploadedIntoProjectFolder:true,assetFolder:uploaded.asset_folder||params.folder}));
  const cleanup={public_id:expected,timestamp:String(Math.floor(Date.now()/1000))};
  const destroy=new FormData();for(const[name,value]of Object.entries(cleanup))destroy.set(name,value);
  destroy.set('api_key',key);destroy.set('signature',sign(cleanup));
  const removed=await fetch(`https://api.cloudinary.com/v1_1/${encodeURIComponent(cloud)}/image/destroy`,{method:'POST',body:destroy,signal:AbortSignal.timeout(30000)});
  const result=await removed.json().catch(()=>({}));
  if(!removed.ok||result.result!=='ok')throw Error('Test upload passed, but its temporary diagnostic image needs cleanup');
  console.log('Temporary diagnostic image removed. Existing images were not moved or deleted.');
}
main().catch(error=>{console.error(error.message);process.exitCode=1;});
