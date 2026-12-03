export async function rest(path,options={}){
 const url=process.env.SUPABASE_URL,key=process.env.SUPABASE_SECRET_KEY;
 if(!url||!key)throw Object.assign(new Error('Falta configurar Supabase en el servidor.'),{status:503});
 const response=await fetch(`${url}/rest/v1/${path}`,{...options,headers:{apikey:key,...(key.startsWith('eyJ')?{Authorization:`Bearer ${key}`} : {}),'Content-Type':'application/json',Prefer:'return=representation',...options.headers},signal:AbortSignal.timeout(12000)});
 if(!response.ok)throw Object.assign(new Error('Supabase no confirmó la operación. Reintenta; no se ha anunciado un guardado.'),{status:503});
 return response.status===204?null:response.json();
}
