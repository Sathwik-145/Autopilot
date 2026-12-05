// Cron worker: generate with Claude -> publish through Zapier -> email with Brevo.
// Secrets (wrangler secret put): SUPABASE_SECRET_KEY, BREVO_API_KEY, optional ANTHROPIC_KEY, ZAPIER_HOOK
export default{
  async scheduled(_e,env,ctx){ctx.waitUntil(run(env))},
  async fetch(){return new Response("Autopilot worker is running")}
};
const sb=async(env,path,opt={})=>{const r=await fetch(env.SUPABASE_URL+"/rest/v1/"+path,{...opt,headers:{apikey:env.SUPABASE_SECRET_KEY,Authorization:"Bearer "+env.SUPABASE_SECRET_KEY,"Content-Type":"application/json",Prefer:"return=representation",...(opt.headers||{})}});const t=await r.text();if(!r.ok)throw new Error(t);return t?JSON.parse(t):[]};
const upd=(env,id,body)=>sb(env,"posts?id=eq."+id,{method:"PATCH",body:JSON.stringify(body)});
async function secrets(env,uid){const [s]=await sb(env,"user_secrets?user_id=eq."+uid+"&select=*");return s||{}}
async function run(env){
  for(const p of await sb(env,"posts?status=eq.pending_generation&select=*,accounts(*)&limit=10")){
    try{
      const s=await secrets(env,p.user_id),key=s.anthropic_key||env.ANTHROPIC_KEY;
      if(!key)throw new Error("No Claude API key saved for this user");
      const a=p.accounts||{};
      const prompt=`You are a ${a.platform} content strategist. Account: ${a.name}. Niche: ${a.niche||"general"}. Format: ${p.format}.\nBrief: ${p.prompt}\nReturn ONLY JSON: {"title":"","description":"","tags":[""],"pinned_comment":""}`;
      const r=await fetch("https://api.anthropic.com/v1/messages",{method:"POST",headers:{"x-api-key":key,"anthropic-version":"2023-06-01","content-type":"application/json"},body:JSON.stringify({model:"claude-sonnet-5-5",max_tokens:1200,messages:[{role:"user",content:prompt}]})});
      const j=await r.json();if(!r.ok)throw new Error(JSON.stringify(j));
      const o=JSON.parse(j.content[0].text.replace(/```json|```/g,"").trim());
      await upd(env,p.id,{title:o.title,description:o.description,tags:o.tags,pinned_comment:o.pinned_comment,status:"scheduled",error:null});
    }catch(e){await upd(env,p.id,{status:"failed",error:String(e.message).slice(0,500)})}
  }
  const now=new Date().toISOString();
  for(const p of await sb(env,"posts?status=eq.scheduled&or=(publish_at.is.null,publish_at.lte."+now+")&select=*,accounts(*)&limit=10")){
    try{
      const s=await secrets(env,p.user_id),hook=s.zapier_hook||env.ZAPIER_HOOK;
      if(!hook)throw new Error("No Zapier webhook saved");
      const z=await fetch(hook,{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({platform:p.accounts?.platform,account:p.accounts?.name,format:p.format,title:p.title,description:p.description,tags:p.tags,pinned_comment:p.pinned_comment,video_url:p.video_url})});
      if(!z.ok)throw new Error("Zapier returned "+z.status);
      await upd(env,p.id,{status:"published",error:null});
      const [u]=await sb(env,"profiles?id=eq."+p.user_id+"&select=email");
      if(u&&env.BREVO_API_KEY)await fetch("https://api.brevo.com/v3/smtp/email",{method:"POST",headers:{"api-key":env.BREVO_API_KEY,"content-type":"application/json"},body:JSON.stringify({sender:{email:env.MAIL_FROM,name:"Autopilot"},to:[{email:u.email}],subject:"Published: "+p.title,htmlContent:"<p>Your "+p.format+" <b>"+String(p.title).replace(/</g,"&lt;")+"</b> was sent to "+p.accounts?.platform+".</p>"})});
    }catch(e){await upd(env,p.id,{status:"failed",error:String(e.message).slice(0,500)})}
  }
}
