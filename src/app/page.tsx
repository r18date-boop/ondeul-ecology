"use client";
import dynamic from "next/dynamic";
import { useEffect, useMemo, useState } from "react";
import { Leaf, MapPinned, Plus, Search, Sprout, Users, X, LogOut, ShieldCheck, BookOpen, Menu } from "lucide-react";
import { supabase, isSupabaseConfigured, getProfile, type EcoRecord, type RecordType } from "@/lib/supabase";

const MapView = dynamic(()=>import("@/components/MapView"),{ssr:false,loading:()=> <div className="empty">지도를 불러오는 중...</div>});
const TYPES = ["전체","생물 관찰","주민 인터뷰","학생 해설","자연의 소리","생태 이야기"];
type Profile={user_id:string;class_id:string;display_name:string;role:"student"|"teacher"};
export default function Home(){
 const [profile,setProfile]=useState<Profile|null>(null);
 const [records,setRecords]=useState<EcoRecord[]>([]);
 const [center,setCenter]=useState<[number,number]|null>(null);
 const [tab,setTab]=useState("홈");
 const [filter,setFilter]=useState("전체");
 const [search,setSearch]=useState("");
 const [selected,setSelected]=useState<EcoRecord|null>(null);
 const [showForm,setShowForm]=useState(false);
 const [loading,setLoading]=useState(true);
 const [notice,setNotice]=useState("");
 const [loginCode,setLoginCode]=useState("");
 const [alias,setAlias]=useState("");
 const [loginBusy,setLoginBusy]=useState(false);
 const [teacherMode,setTeacherMode]=useState(false);
 const [teacherEmail,setTeacherEmail]=useState("");
 const [teacherPassword,setTeacherPassword]=useState("");
 const [form,setForm]=useState({title:"",record_type:"생물 관찰" as RecordType,subject_name:"",category:"",observed_at:new Date().toISOString().slice(0,10),latitude:"",longitude:"",description:""});
 const [uploads,setUploads]=useState<File[]>([]);
 const [reviewBusy,setReviewBusy]=useState<string|null>(null);

 useEffect(()=>{(async()=>{if(!supabase){setLoading(false);return;} const {data:{session}}=await supabase.auth.getSession(); if(session){const p=await getProfile();if(p)setProfile(p as Profile);} setLoading(false);})();},[]);
 async function load(){
  if(!supabase||!profile)return;
  const {data:cls}=await supabase.from("classes").select("map_center_lat,map_center_lng").eq("id",profile.class_id).maybeSingle();
  if(cls?.map_center_lat!=null&&cls?.map_center_lng!=null)setCenter([cls.map_center_lat,cls.map_center_lng]);
  let q=supabase.from("observations").select("*,media(id,media_type,source_type,storage_path,external_url,title)").eq("class_id",profile.class_id).order("created_at",{ascending:false});
  if(profile.role!=="teacher")q=q.or(`status.eq.approved,created_by.eq.${profile.user_id}`);
  const {data,error}=await q;
  if(error)setNotice("기록을 불러오지 못했습니다: "+error.message); else setRecords((data||[]) as EcoRecord[]);
 }
 useEffect(()=>{load();},[profile]);
 async function login(e:React.FormEvent){
  e.preventDefault();if(!supabase)return;setLoginBusy(true);setNotice("");
  let {data:{session}}=await supabase.auth.getSession();
  if(!session){const {data,error}=await supabase.auth.signInAnonymously();if(error){setNotice("익명 로그인 기능이 Supabase에서 활성화되어 있는지 확인해 주세요.");setLoginBusy(false);return;}session=data.session;}
  const {data,error}=await supabase.functions.invoke("join-class",{body:{classCode:loginCode,displayName:alias}});
  if(error||!data?.ok){setNotice(data?.error||"학급 코드 확인에 실패했습니다.");setLoginBusy(false);return;}
  const p=await getProfile();setProfile(p as Profile);setLoginBusy(false);
 }
 async function teacherLogin(e:React.FormEvent){
  e.preventDefault();if(!supabase)return;setLoginBusy(true);setNotice("");
  const {error}=await supabase.auth.signInWithPassword({email:teacherEmail.trim(),password:teacherPassword});
  if(error){setNotice("교사 이메일 또는 비밀번호를 확인해 주세요.");setLoginBusy(false);return;}
  const p=await getProfile();
  if(!p||p.role!=="teacher"){
   await supabase.auth.signOut();
   setNotice("이 계정에는 교사 권한이 등록되어 있지 않습니다. 관리자에게 교사 계정 등록을 요청해 주세요.");
   setLoginBusy(false);return;
  }
  setProfile(p as Profile);setLoginBusy(false);
 }
 async function logout(){if(supabase)await supabase.auth.signOut();setProfile(null);setRecords([]);}
 async function submitRecord(e:React.FormEvent){
  e.preventDefault();if(!supabase||!profile)return;
  if(!form.title||!form.subject_name||!form.description){setNotice("제목, 생물/대상 이름, 설명을 입력해 주세요.");return;}
  setNotice("기록을 저장하고 있습니다...");
  const {data:obs,error}=await supabase.from("observations").insert({
   class_id:profile.class_id,title:form.title,record_type:form.record_type,subject_name:form.subject_name,
   category:form.category||null,observed_at:form.observed_at,latitude:form.latitude?Number(form.latitude):null,
   longitude:form.longitude?Number(form.longitude):null,description:form.description,author_alias:profile.display_name,
   created_by:profile.user_id,status:"pending"
  }).select().single();
  if(error){setNotice("저장 실패: "+error.message);return;}
  for(const file of uploads){
   const max=file.type.startsWith("image/")?10:file.type.startsWith("video/")?100:file.type.startsWith("audio/")?20:0;
   if(!max||file.size>max*1024*1024){setNotice(`${file.name}: 지원하지 않는 형식이거나 ${max}MB 제한을 초과했습니다.`);continue;}
   const path=`${profile.class_id}/${profile.user_id}/${obs.id}/${Date.now()}-${file.name.replace(/[^a-zA-Z0-9._-]/g,"_")}`;
   const {error:upErr}=await supabase.storage.from("ecology-media").upload(path,file,{upsert:false});
   if(!upErr)await supabase.from("media").insert({observation_id:obs.id,media_type:file.type.startsWith("image/")?"image":file.type.startsWith("video/")?"video":"audio",source_type:"upload",storage_path:path,title:file.name,created_by:profile.user_id});
   else setNotice("기록은 저장됐지만 파일 업로드에 실패했습니다: "+upErr.message);
  }
  setShowForm(false);setUploads([]);setForm({title:"",record_type:"생물 관찰",subject_name:"",category:"",observed_at:new Date().toISOString().slice(0,10),latitude:"",longitude:"",description:""});
  setNotice("기록이 등록되었습니다. 교사 승인 후 학급 지도에 공개됩니다.");await load();
 }
 async function review(id:string,status:"approved"|"rejected"){
  if(!supabase)return;let reason="";
  if(status==="rejected"){reason=window.prompt("반려 사유를 입력해 주세요.")||"";if(!reason.trim())return;}
  setReviewBusy(id);
  const {error}=await supabase.from("observations").update({status,rejection_reason:status==="rejected"?reason:null,reviewed_by:profile?.user_id,reviewed_at:new Date().toISOString()}).eq("id",id);
  setReviewBusy(null);if(error)setNotice("처리 실패: "+error.message);else{setNotice(status==="approved"?"기록을 승인했습니다.":"기록을 반려했습니다.");await load();}
 }
 const visible=useMemo(()=>records.filter(r=>(profile?.role==="teacher"||r.status==="approved")&&(filter==="전체"||r.record_type===filter)&&(`${r.title} ${r.subject_name} ${r.description}`.toLowerCase().includes(search.toLowerCase()))),[records,filter,search,profile]);
 const approved=records.filter(r=>r.status==="approved");
 const speciesCount=new Set(approved.filter(r=>r.record_type==="생물 관찰").map(r=>r.subject_name)).size;
 const pending=records.filter(r=>r.status==="pending");
 if(loading)return <div className="login-wrap"><div className="login-card">온들마을 생태 아카이브를 준비하고 있어요...</div></div>;
 if(!isSupabaseConfigured)return <div className="login-wrap"><div className="login-card"><div className="brandmark"><Leaf size={24}/></div><h1>먼저 Supabase를 연결해 주세요</h1><p>프로젝트 폴더의 <b>.env.example</b>을 복사해 <b>.env.local</b>을 만들고 Supabase URL과 anon key를 입력한 뒤 개발 서버를 다시 실행하세요.</p><p className="help">설치·설정 방법은 README.md를 참고해 주세요.</p></div></div>;
 if(!profile)return <div className="login-wrap"><div className="login-card"><div className="login-kicker">온들마을 · 현장 기록실</div><div className="brandmark"><Leaf size={24}/></div><h1>온들마을 생태 아카이브</h1><p>우리 마을의 생태 이야기를, 우리 손으로 기록하다.</p><div style={{display:"flex",gap:8,marginTop:22}}><button type="button" className={!teacherMode?"primary":"secondary"} style={{flex:1}} onClick={()=>{setTeacherMode(false);setNotice("");}}>학생 입장</button><button type="button" className={teacherMode?"primary":"secondary"} style={{flex:1}} onClick={()=>{setTeacherMode(true);setNotice("");}}>교사 입장</button></div>{teacherMode?<form onSubmit={teacherLogin}><div className="field" style={{marginTop:20}}><label>교사 이메일</label><input type="email" value={teacherEmail} onChange={e=>setTeacherEmail(e.target.value)} placeholder="등록한 교사 이메일" autoComplete="username" required/></div><div className="field" style={{marginTop:14}}><label>비밀번호</label><input type="password" value={teacherPassword} onChange={e=>setTeacherPassword(e.target.value)} placeholder="교사 계정 비밀번호" autoComplete="current-password" required/></div>{notice&&<p style={{color:"#a45246"}}>{notice}</p>}<button className="primary" disabled={loginBusy} style={{width:"100%",marginTop:20}}>{loginBusy?"로그인 중...":"교사 관리실 들어가기"}</button><p className="help" style={{marginTop:16}}>교사 계정은 관리자가 미리 등록한 이메일만 사용할 수 있습니다.</p></form>:<form onSubmit={login}><div className="field" style={{marginTop:20}}><label>나를 부를 별칭 또는 모둠 이름</label><input value={alias} onChange={e=>setAlias(e.target.value)} placeholder="예: 새싹 모둠" required maxLength={30}/></div><div className="field" style={{marginTop:14}}><label>우리 학급 코드</label><input value={loginCode} onChange={e=>setLoginCode(e.target.value)} placeholder="선생님이 알려주신 학급 코드" required/></div>{notice&&<p style={{color:"#a45246"}}>{notice}</p>}<button className="primary" disabled={loginBusy} style={{width:"100%",marginTop:20}}>{loginBusy?"입장 중...":"우리 마을 지도 들어가기"}</button><p className="help" style={{marginTop:16}}>학생은 별칭이나 모둠명으로 참여해요. 실명·전화번호는 입력하지 마세요.</p></form>}</div></div>;
 return <><header className="topbar"><div className="shell" style={{display:"flex",alignItems:"center",justifyContent:"space-between",width:"100%"}}><div className="brand"><div className="brandmark"><Leaf size={21}/></div>온들마을 생태 아카이브</div><nav className="nav">{["홈","생태지도","생물도감","마을이야기",...(profile.role==="teacher"?["교사관리"]:[])].map(n=><button key={n} className={tab===n?"active":""} onClick={()=>setTab(n)}>{n}</button>)}<button title="로그아웃" onClick={logout}><LogOut size={16}/></button></nav></div></header>
 <main className="shell">
 {tab==="홈"&&<><section className="village-intro"><div><div className="eyebrow">ONDEUL VILLAGE · FIELD ECOLOGY ARCHIVE</div><h1>우리 마을의 생태를<br/><em>함께 발견하고 기록해요.</em></h1></div><button className="primary" onClick={()=>setTab("생태지도")}><MapPinned size={16} style={{verticalAlign:"middle",marginRight:7}}/>실제 관찰 기록 지도 보기</button></section><section className="illustrated-map-panel"><div className="illustrated-map-heading"><span>온들마을 생태 탐험 지도</span><small>마을의 자연을 한눈에 살펴보는 안내 그림</small></div><img src="/village-eco-map.png" alt="숲과 연못, 텃밭과 마을 길을 그린 온들마을 생태 탐험 지도 삽화"/><div className="map-art-note">이 그림은 마을 생태 탐험을 위한 안내 삽화입니다. 학생들의 실제 위치별 기록은 ‘생태지도’에서 확인할 수 있어요.</div></section><div className="stats"><div className="stat"><small>승인된 생태 기록</small><strong>{approved.length}개</strong></div><div className="stat"><small>기록된 생물 종류</small><strong>{speciesCount}종</strong></div><div className="stat"><small>승인 대기 기록</small><strong>{profile.role==="teacher"?pending.length:"내 기록 확인"}</strong></div></div><div className="section-head"><div><div className="eyebrow">현장 기록</div><h2>최근에 남긴 관찰</h2></div><button className="secondary" onClick={()=>setTab("생태지도")}>모두 보기</button></div><div className="gridcards">{approved.slice(0,3).map(r=><RecordCard key={r.id} r={r} onClick={()=>setSelected(r)}/>)}{approved.length===0&&<div className="empty" style={{gridColumn:"1/-1"}}>아직 공개된 관찰 기록이 없습니다. 학생들의 첫 현장 기록을 기다리고 있어요.</div>}</div></>}
 {tab==="생태지도"&&<><div className="section-head"><div><h2>온들마을 생태지도</h2><p>지도 위의 초록 마커를 눌러 생태 기록을 살펴보세요.</p></div><button className="primary" onClick={()=>setShowForm(true)}><Plus size={16} style={{verticalAlign:"middle",marginRight:5}}/>기록 등록</button></div><div className="filterrow">{TYPES.map(t=><button key={t} className={`chip ${filter===t?"selected":""}`} onClick={()=>setFilter(t)}>{t}</button>)}</div><div className="map-layout"><div className="mapbox"><MapView records={visible.filter(r=>r.status==="approved")} center={center} onSelect={setSelected} onPick={(lat,lng)=>{setForm(f=>({...f,latitude:lat.toFixed(6),longitude:lng.toFixed(6)}));setShowForm(true);}}/></div><div className="sidepanel"><div className="field"><label>기록 검색</label><input value={search} onChange={e=>setSearch(e.target.value)} placeholder="생물, 장소, 이야기 검색"/></div>{visible.filter(r=>r.status==="approved").map(r=><RecordCard key={r.id} r={r} onClick={()=>setSelected(r)}/>)}{visible.filter(r=>r.status==="approved").length===0&&<div className="empty">조건에 맞는 기록이 없어요.</div>}</div></div></>}
 {tab==="생물도감"&&<><div className="section-head"><div><div className="eyebrow">생물 관찰 기록</div><h2>온들마을 생물 도감</h2><p>실제 관찰 사진과 발견 장소를 중심으로 모은 생물 도감</p></div><button className="primary" onClick={()=>{setForm(f=>({...f,record_type:"생물 관찰"}));setShowForm(true)}}><Plus size={16}/> 생물 추가</button></div><div className="gridcards">{approved.filter(r=>r.record_type==="생물 관찰").map(r=><RecordCard key={r.id} r={r} onClick={()=>setSelected(r)}/>)}{approved.filter(r=>r.record_type==="생물 관찰").length===0&&<div className="empty" style={{gridColumn:"1/-1"}}>아직 등록된 생물이 없어요. 주변의 작은 생명을 찾아 기록해 보세요.</div>}</div></>}
 {tab==="마을이야기"&&<><div className="section-head"><div><div className="eyebrow">마을 구술 기록</div><h2>마을 사람들의 이야기</h2><p>주민 인터뷰와 학생 해설, 자연의 소리를 기록합니다. 실제 등록된 자료만 공개합니다.</p></div><button className="primary" type="button" onClick={()=>{setForm(f=>({...f,record_type:"주민 인터뷰"}));setShowForm(true);}}><Plus size={16} style={{verticalAlign:"middle",marginRight:5}}/>이야기 추가</button></div><div className="gridcards">{approved.filter(r=>r.record_type!=="생물 관찰").map(r=><RecordCard key={r.id} r={r} onClick={()=>setSelected(r)}/>)}{approved.filter(r=>r.record_type!=="생물 관찰").length===0&&<div className="empty" style={{gridColumn:"1/-1"}}>아직 등록된 이야기가 없어요.</div>}</div></>}
 {tab==="교사관리"&&profile.role==="teacher"&&<><div className="section-head"><div><h2><ShieldCheck size={22} style={{verticalAlign:"middle",marginRight:7}}/>교사 관리실</h2><p>학생들이 등록한 생태 기록을 검토하고 공개 여부를 결정합니다.</p></div><span className="tag pending">{pending.length}건 승인 대기</span></div>{pending.map(r=><div className="panel" key={r.id} style={{marginBottom:12}}><div style={{display:"flex",justifyContent:"space-between",gap:12,flexWrap:"wrap"}}><div><span className="tag pending">승인 대기</span><h3 style={{margin:"10px 0 5px"}}>{r.title}</h3><p className="help">{r.record_type} · {r.subject_name} · {r.author_alias}</p><p>{r.description}</p></div><div style={{display:"flex",gap:8,alignItems:"center"}}><button className="primary" disabled={reviewBusy===r.id} onClick={()=>review(r.id,"approved")}>승인</button><button className="secondary" disabled={reviewBusy===r.id} onClick={()=>review(r.id,"rejected")}>반려</button></div></div></div>)}{pending.length===0&&<div className="empty">검토할 기록이 없습니다.</div>}</>}
 {notice&&<div className="panel" style={{marginTop:18,background:"#f2f7ef"}}>{notice}<button className="softbtn" onClick={()=>setNotice("")}>닫기</button></div>}
 <footer className="footer">온들마을 생태 아카이브 · 학급 전용 생태 기록 공간<br/>사람과 자연을 촬영하거나 인터뷰할 때는 학교와 당사자의 동의를 먼저 확인해 주세요.</footer>
 </main>
 {showForm&&<div className="modalback"><div className="modal"><div className="modalhead"><div><div className="eyebrow">새 기록</div><h2 style={{margin:"6px 0 0"}}>{form.record_type==="주민 인터뷰"?"새로운 주민 인터뷰":form.record_type==="학생 해설"?"새로운 학생 해설":form.record_type==="자연의 소리"?"새로운 자연의 소리":form.record_type==="생태 이야기"?"새로운 생태 이야기":"새로운 생태 기록"}</h2></div><button className="close" onClick={()=>setShowForm(false)}><X/></button></div><form onSubmit={submitRecord}><div className="formgrid">
 <div className="field full"><label>기록 제목 *</label><input value={form.title} onChange={e=>setForm({...form,title:e.target.value})} placeholder="예: 논둑에서 만난 청개구리" required/></div>
 <div className="field"><label>기록 유형</label><select value={form.record_type} onChange={e=>setForm({...form,record_type:e.target.value as RecordType})}>{TYPES.slice(1).map(t=><option key={t}>{t}</option>)}</select></div>
 <div className="field"><label>{form.record_type==="주민 인터뷰"?"이야기를 들려주신 분의 별칭 또는 장소 *":form.record_type==="학생 해설"?"해설 주제 *":form.record_type==="자연의 소리"?"소리의 이름 또는 장소 *":"생물 또는 대상 이름 *"}</label><input value={form.subject_name} onChange={e=>setForm({...form,subject_name:e.target.value})} placeholder={form.record_type==="주민 인터뷰"?"예: 마을 어르신(별칭) / 마을회관":form.record_type==="학생 해설"?"예: 논 습지의 생태":form.record_type==="자연의 소리"?"예: 논에서 들리는 개구리 소리":"예: 청개구리 / 마을의 오래된 느티나무"} required/></div>
 <div className="field"><label>분류 (자유 입력)</label><input value={form.category} onChange={e=>setForm({...form,category:e.target.value})} placeholder="예: 양서류, 논 생태"/></div>
 <div className="field"><label>관찰 날짜</label><input type="date" value={form.observed_at} onChange={e=>setForm({...form,observed_at:e.target.value})}/></div>
 <div className="field"><label>위도</label><input value={form.latitude} onChange={e=>setForm({...form,latitude:e.target.value})} placeholder="지도 클릭으로 입력 가능"/></div>
 <div className="field"><label>경도</label><input value={form.longitude} onChange={e=>setForm({...form,longitude:e.target.value})} placeholder="지도 클릭으로 입력 가능"/></div>
 <div className="field full"><label>관찰·인터뷰 내용 *</label><textarea value={form.description} onChange={e=>setForm({...form,description:e.target.value})} placeholder="무엇을 발견했나요? 어떤 이야기를 들었나요?" required/></div>
 <div className="field full"><label>사진·영상·음성 첨부</label><input type="file" multiple accept="image/*,video/*,audio/*" onChange={e=>setUploads(Array.from(e.target.files||[]))}/><span className="help">사진 10MB, 영상 100MB, 음성 20MB 이하. 업로드 파일은 학급 구성원에게만 제공되도록 비공개 저장소를 사용합니다.</span></div>
 <div className="field full"><label>외부 영상 링크 (선택)</label><input placeholder="YouTube 링크는 별도 추가 기능에서 연결할 수 있습니다." disabled/><span className="help">현재 버전은 파일 첨부를 먼저 지원합니다. 외부 영상 링크 등록은 다음 개발 단계에서 추가합니다.</span></div>
 </div><p className="help" style={{margin:"15px 0"}}>얼굴·목소리가 포함된 자료는 촬영 및 공개 동의를 확인해 주세요. 실명 대신 별칭을 사용하고, 개인 주거지 등 민감한 위치는 표시하지 마세요. 등록한 이야기는 교사 승인 후 공개됩니다.</p><button className="primary" style={{width:"100%"}}>{form.record_type==="주민 인터뷰"||form.record_type==="학생 해설"||form.record_type==="자연의 소리"||form.record_type==="생태 이야기"?"이야기 등록하고 승인 요청하기":"기록 등록하고 승인 요청하기"}</button></form></div></div>}
 {selected&&<div className="modalback" onClick={()=>setSelected(null)}><div className="modal" onClick={e=>e.stopPropagation()}><div className="modalhead"><div><span className="tag">{selected.record_type}</span><h2 style={{margin:"9px 0 0"}}>{selected.title}</h2></div><button className="close" onClick={()=>setSelected(null)}><X/></button></div><p className="help">{selected.subject_name} · {selected.observed_at} · {selected.author_alias}</p><p style={{lineHeight:1.8,whiteSpace:"pre-wrap"}}>{selected.description}</p>{selected.status!=="approved"&&<span className={`tag ${selected.status}`}>{selected.status==="pending"?"승인 대기":"반려"}</span>}{selected.media?.map(m=><MediaItem key={m.id} media={m}/> )}</div></div>}
 </>;
}
function HeroPhoto({record}:{record?:EcoRecord}){
 const media=record?.media?.find(m=>m.media_type==="image");
 const [url,setUrl]=useState<string|null>(media?.external_url||null);
 useEffect(()=>{let active=true;(async()=>{if(media?.storage_path&&supabase){const {data}=await supabase.storage.from("ecology-media").createSignedUrl(media.storage_path,900);if(active)setUrl(data?.signedUrl||null);}})();return()=>{active=false;};},[media]);
 return <div className="hero-photo">{url?<><img src={url} alt={record?.title||"온들마을에서 학생이 촬영한 생태 현장"}/><div className="hero-photo-caption"><span>학생이 남긴 현장 사진</span><strong>{record?.title}</strong></div></>:<div className="hero-photo-empty"><span className="photo-index">현장 기록실 · 01</span><strong>마을의 풍경은<br/>우리의 관찰로<br/>채워집니다.</strong><span>학생들이 직접 촬영한 첫 사진이 등록되면 이 자리에 소개됩니다.</span></div>}</div>
}
function RecordCard({r,onClick}:{r:EcoRecord;onClick:()=>void}){const firstImage=r.media?.find(m=>m.media_type==="image");return <article className="record-card" onClick={onClick} tabIndex={0} onKeyDown={e=>{if(e.key==="Enter")onClick();}}><RecordThumbnail media={firstImage}/><div className="record-body"><span className="tag">{r.record_type}</span><h3>{r.title}</h3><p className="record-meta">{r.subject_name} <span>·</span> {r.observed_at} <span>·</span> {r.author_alias}</p><p className="record-description">{r.description.slice(0,95)}{r.description.length>95?"…":""}</p></div></article>}
function RecordThumbnail({media}:{media?:NonNullable<EcoRecord["media"]>[number]}){const [url,setUrl]=useState<string|null>(media?.external_url||null);useEffect(()=>{let active=true;(async()=>{if(media?.storage_path&&supabase){const {data}=await supabase.storage.from("ecology-media").createSignedUrl(media.storage_path,900);if(active)setUrl(data?.signedUrl||null);}})();return()=>{active=false;};},[media]);return <div className="record-thumb">{url?<img src={url} alt={media?.title||"학생이 첨부한 현장 사진"}/>:<div className="no-photo"><span>사진 기록 없음</span><small>현장 사진이 등록되면 여기에 표시됩니다</small></div>}</div>}
function MediaItem({media}:{media:NonNullable<EcoRecord["media"]>[number]}){const [url,setUrl]=useState<string|null>(media.external_url);useEffect(()=>{(async()=>{if(media.storage_path&&supabase){const {data}=await supabase.storage.from("ecology-media").createSignedUrl(media.storage_path,900);setUrl(data?.signedUrl||null);}})();},[media]);if(!url)return null;return <div style={{marginTop:15}}>{media.media_type==="image"?<img src={url} alt={media.title||"생태 기록 이미지"} style={{maxWidth:"100%",borderRadius:14}}/>:media.media_type==="video"?<video src={url} controls style={{maxWidth:"100%",borderRadius:14}}/>:<audio src={url} controls/>}</div>}
