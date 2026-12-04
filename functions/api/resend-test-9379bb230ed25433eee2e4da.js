const expires = 1796405069343;
const headers = { 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' };
export function onRequestGet() {
  if (Date.now() > expires) return new Response('Test expired.', { status: 410, headers });
  return new Response('<!doctype html><title>Resend test</title><h1>Resend test</h1><form method="post"><button>Run simulator test</button></form>', { headers: {...headers,'Content-Type':'text/html; charset=utf-8'} });
}
export async function onRequestPost({request, env}) {
  if (Date.now() > expires) return new Response('Test expired.', { status: 410, headers });
  if (request.headers.get('Origin') !== new URL(request.url).origin) return new Response('Forbidden', {status:403,headers});
  if (!env.RESEND_API_KEY) return Response.json({configured:false}, {status:503,headers});
  try {
    const response = await fetch('https://api.resend.com/emails', {
      method:'POST',
      headers:{Authorization:'Bearer '+env.RESEND_API_KEY,'Content-Type':'application/json','Idempotency-Key':'maa-preview-9379bb230ed25433eee2e4da'},
      body:JSON.stringify({from:'Miss Afro Austria <onboarding@resend.dev>', to:['delivered@resend.dev'],subject:'Miss Afro Austria preview test',text:'Preview delivery simulation.'}),
    });
    const data = await response.json().catch(()=>({}));
    return Response.json({configured:true,accepted:response.ok,status:response.status,id:response.ok?data.id:undefined,error:response.ok?undefined:data.name},{headers});
  } catch {
    return Response.json({configured:true,accepted:false,error:'network_error'},{status:502,headers});
  }
}
