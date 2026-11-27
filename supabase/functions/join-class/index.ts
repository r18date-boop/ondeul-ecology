import { createClient } from "npm:@supabase/supabase-js@2";

async function sha256(value: string) {
  const bytes = new TextEncoder().encode(value.trim().toUpperCase());
  const hash = await crypto.subtle.digest("SHA-256", bytes);
  return [...new Uint8Array(hash)].map(b=>b.toString(16).padStart(2,"0")).join("");
}
Deno.serve(async (req) => {
  if(req.method!=="POST") return new Response("Method not allowed",{status:405});
  const auth=req.headers.get("Authorization");
  if(!auth) return Response.json({error:"로그인 세션이 필요합니다."},{status:401});
  const {classCode,displayName}=await req.json();
  if(typeof classCode!=="string"||typeof displayName!=="string"||!displayName.trim()||displayName.length>30)
    return Response.json({error:"학급 코드와 별칭을 확인해 주세요."},{status:400});
  const url=Deno.env.get("SUPABASE_URL")!;
  const anon=Deno.env.get("SUPABASE_ANON_KEY")!;
  const service=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const client=createClient(url,anon,{global:{headers:{Authorization:auth}}});
  const {data:{user},error:userError}=await client.auth.getUser();
  if(userError||!user) return Response.json({error:"로그인 세션이 만료되었습니다."},{status:401});
  const admin=createClient(url,service);
  const hash=await sha256(classCode);
  const {data:cls,error}=await admin.from("classes").select("id").eq("join_code_hash",hash).maybeSingle();
  if(error||!cls) return Response.json({error:"학급 코드가 올바르지 않습니다."},{status:403});
  const {error:upsertError}=await admin.from("profiles").upsert({
    user_id:user.id,class_id:cls.id,display_name:displayName.trim(),role:"student"
  },{onConflict:"user_id"});
  if(upsertError) return Response.json({error:"학급 가입 처리에 실패했습니다."},{status:500});
  return Response.json({ok:true});
});
