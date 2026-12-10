import { useCallback, useEffect, useRef, useState } from "react";
import { ShieldCheck, Search, Link2, MessageSquareText, ArrowUpRight, LockKeyhole, Menu, X, Globe2, ScanLine, LoaderCircle, CheckCircle2, AlertTriangle, House, BookOpen, Flag, Activity, FileText, Info, Mail, LayoutDashboard, Settings, History, Users, ClipboardList, BarChart3, ChevronRight, RefreshCw, Check, XCircle, Send, type LucideIcon } from "lucide-react";
import { analyzeMessage, analyzeUrl, type Analysis } from "./lib/analyze";
import { UserAuthPage, UserDashboard, type UserProfile } from "./AuthPages";

type Lang = "en" | "sw";
type Route = { path:string; label:string; icon: LucideIcon; group:"main"|"account"|"admin" };
const routes:Route[]=[
 {path:"/",label:"Home",icon:House,group:"main"},{path:"/scan",label:"Scam scanner",icon:ScanLine,group:"main"},{path:"/report-scam",label:"Report a scam",icon:Flag,group:"main"},{path:"/threats",label:"Threat alerts",icon:AlertTriangle,group:"main"},{path:"/intelligence",label:"Threat intelligence",icon:Activity,group:"main"},{path:"/learn",label:"Learning centre",icon:BookOpen,group:"main"},{path:"/resources",label:"Safety resources",icon:FileText,group:"main"},{path:"/about",label:"About",icon:Info,group:"main"},{path:"/contact",label:"Contact",icon:Mail,group:"main"},
 {path:"/dashboard",label:"Overview",icon:LayoutDashboard,group:"account"},{path:"/dashboard/scans",label:"Scan history",icon:History,group:"account"},{path:"/dashboard/reports",label:"My reports",icon:Flag,group:"account"},{path:"/dashboard/learning",label:"Learning progress",icon:BookOpen,group:"account"},{path:"/dashboard/settings",label:"Settings",icon:Settings,group:"account"},
 {path:"/admin",label:"Admin overview",icon:LayoutDashboard,group:"admin"},{path:"/admin/reports",label:"Moderation",icon:ClipboardList,group:"admin"},{path:"/admin/threats",label:"Threat management",icon:AlertTriangle,group:"admin"},{path:"/admin/users",label:"Users",icon:Users,group:"admin"},{path:"/admin/content",label:"Content",icon:BookOpen,group:"admin"},{path:"/admin/analytics",label:"Analytics",icon:BarChart3,group:"admin"},{path:"/admin/audit-logs",label:"Audit logs",icon:ClipboardList,group:"admin"}
];
const learning=[["Recognise phishing","Learn how fraudulent messages imitate trusted organisations and what details to verify."],["Protect mobile money","Practical checks before sending money, sharing codes or responding to payment requests."],["Verify links and websites","Understand domains, HTTPS, shortened links and suspicious redirects."],["Secure your accounts","Use unique passwords, multi-factor authentication and safe recovery practices."]];
function go(path:string){if(window.location.pathname!==path){window.history.pushState({},"",path);window.dispatchEvent(new PopStateEvent("popstate"));}window.scrollTo({top:0,behavior:"smooth"});}
function Link({to,children,className=""}:{to:string;children:React.ReactNode;className?:string}){return <a href={to} className={className} onClick={e=>{e.preventDefault();go(to);}}>{children}</a>}
function Shell({children,path,lang,setLang,user}:{children:React.ReactNode;path:string;lang:Lang;setLang:(v:Lang)=>void;user:UserProfile|null}){
 const [menu,setMenu]=useState(false);
 const main=routes.filter(r=>r.group==="main");
 const nav=(items:Route[])=>items.map(r=><Link key={r.path} to={r.path} className={path===r.path?"side-link active":"side-link"}><r.icon size={16}/>{r.label}</Link>);
 return <div className="app-shell"><header className="site-header"><div className="container nav-wrap"><Link to="/" className="brand"><span className="brand-mark"><ShieldCheck size={22}/></span><span>SCAMGUARD <b>TZ</b><small>DIGITAL SAFETY</small></span></Link><button className="menu-btn" aria-label="Toggle navigation" onClick={()=>setMenu(!menu)}>{menu?<X/>:<Menu/>}</button><nav className={menu?"top-nav open":"top-nav"}>{main.slice(0,6).map(r=><Link key={r.path} to={r.path} className={path===r.path?"top-link active":"top-link"}>{r.label}</Link>)}</nav><div className="nav-actions"><button className="lang-btn" onClick={()=>setLang(lang==="en"?"sw":"en")}><Globe2 size={14}/>{lang==="en"?"SW":"EN"}</button><Link to={user?"/dashboard":"/login"} className="nav-account">{user?"My account":"Sign in"}</Link>{!user&&<Link to="/register" className="nav-account nav-register">Create account</Link>}<Link to="/scan" className="nav-cta">Scan now <ArrowUpRight size={15}/></Link></div></div></header>
 <div className="app-layout"><aside className={menu?"sidebar mobile-open":"sidebar"}><div className="sidebar-label">EXPLORE</div>{nav(main)}<div className="sidebar-note"><ShieldCheck size={17}/><b>Think before you trust.</b><span>Verify suspicious requests through official channels.</span></div></aside><main className="page-content">{children}</main></div>
 <footer className="site-footer"><div className="container footer-grid"><div><Link to="/" className="brand"><span className="brand-mark"><ShieldCheck size={21}/></span><span>SCAMGUARD <b>TZ</b><small>DIGITAL SAFETY</small></span></Link><p>Digital safety and scam awareness, designed with Tanzania in mind.</p></div><div><b>Explore</b>{main.slice(1,6).map(r=><Link key={r.path} to={r.path}>{r.label}</Link>)}</div><div><b>Information</b><Link to="/resources">Safety resources</Link><Link to="/about">About SCAMGUARD</Link><Link to="/contact">Contact</Link></div><div className="footer-bottom"><span>© {new Date().getFullYear()} SCAMGUARD TZ. Independent digital-safety project.</span><span>Designed &amp; Developed by <strong>Manyusi Technologies Limited</strong></span></div></div></footer></div>
}
function PageHead({eyebrow,title,sub}:{eyebrow:string;title:string;sub:string}){return <div className="page-head"><span className="kicker">{eyebrow}</span><h1>{title}</h1><p>{sub}</p></div>}
function Home(){return <><section className="home-hero"><div className="hero-copy"><span className="kicker">TANZANIA DIGITAL SAFETY PLATFORM</span><h1>Pause before<br/><em>you trust.</em></h1><p>Understand suspicious links, report scam attempts and build safer digital habits with a platform designed for everyday online life in Tanzania.</p><div className="hero-actions"><Link to="/scan" className="primary-btn"><ScanLine size={17}/> Check a link <ArrowUpRight size={16}/></Link><Link to="/learn" className="text-link">Explore learning <ChevronRight size={16}/></Link></div><div className="trust-row"><span><LockKeyhole size={14}/> Private local scan</span><span><ShieldCheck size={14}/> Safety education</span><span><Globe2 size={14}/> Tanzania-focused</span></div></div><div className="hero-visual"><div className="orbit orbit-one"/><div className="orbit orbit-two"/><div className="shield-core"><ShieldCheck size={76}/><span>STAY<br/>ALERT</span></div><div className="float-card card-top"><CheckCircle2 size={17}/><div><b>Think first</b><small>Verify the source</small></div></div><div className="float-card card-bottom"><AlertTriangle size={17}/><div><b>Spot the signs</b><small>Pause suspicious requests</small></div></div></div></section><section className="home-section"><div className="section-title"><span className="kicker">PLATFORM MODULES</span><h2>One place for safer digital decisions.</h2></div><div className="module-grid">{routes.filter(r=>["/scan","/report-scam","/threats","/intelligence","/learn","/resources"].includes(r.path)).map(r=><Link key={r.path} to={r.path} className="module-card"><r.icon size={22}/><h3>{r.label}</h3><p>{moduleDescription(r.path)}</p><span>Open module <ArrowUpRight size={14}/></span></Link>)}</div></section></>}
function moduleDescription(path:string){return ({"/scan":"Inspect a suspicious URL or message using transparent local checks.","/report-scam":"Prepare a structured report about a suspected scam attempt.","/threats":"Review verified public warnings when trusted threat data is connected.","/intelligence":"Understand threat patterns and intelligence sources without fabricated statistics.","/learn":"Build practical knowledge through guided digital-safety topics.","/resources":"Find official reporting and account-protection resources."} as Record<string,string>)[path]||""}
function Scanner(){const [mode,setMode]=useState<"url"|"message">("url"),[value,setValue]=useState(""),[busy,setBusy]=useState(false),[step,setStep]=useState(-1),[result,setResult]=useState<Analysis|null>(null);
 const scan=async()=>{if(!value.trim()||busy)return;setBusy(true);setResult(null);for(let i=0;i<5;i++){setStep(i);await new Promise(r=>setTimeout(r,380));}setResult(mode==="url"?analyzeUrl(value):analyzeMessage(value));setBusy(false);};
 return <><PageHead eyebrow="01 / SCAM DETECTION" title="Check before you click." sub="Inspect a URL or suspicious message. Your input is analysed locally in this browser; the destination is never fetched."/><div className="tool-grid"><section className="panel"><div className="mode-tabs"><button className={mode==="url"?"mode active":"mode"} onClick={()=>{setMode("url");setResult(null);}}><Link2 size={16}/> URL scan</button><button className={mode==="message"?"mode active":"mode"} onClick={()=>{setMode("message");setResult(null);}}><MessageSquareText size={16}/> Message scan</button></div><label className="field-label">{mode==="url"?"WEBSITE ADDRESS":"MESSAGE CONTENT"}</label><textarea value={value} onChange={e=>setValue(e.target.value)} placeholder={mode==="url"?"https://example.com": "Paste suspicious message. Remove personal information first."} maxLength={mode==="url"?2048:5000}/><p className="privacy-note"><LockKeyhole size={14}/> Never enter passwords, PINs or OTPs.</p><button className="primary-btn full" disabled={!value.trim()||busy} onClick={scan}>{busy?<LoaderCircle className="spin"/>:<Search size={16}/>} {busy?"Inspecting…":"Run security check"}</button></section><section className="panel report-panel"><span className="kicker">ANALYSIS REPORT</span>{busy?<div className="stage-list">{["Validate input","Inspect hostname","Check warning indicators","Calculate risk","Prepare report"].map((s,i)=><div className="stage" key={s}><span>{i<step?<CheckCircle2 size={16}/>:i===step?<LoaderCircle className="spin" size={16}/>:i+1}</span>{s}<small>{i<step?"DONE":i===step?"RUNNING":"WAITING"}</small></div>)}</div>:result?<><div className="report-result"><h2>{result.valid?result.level.toUpperCase()+" RISK INDICATORS":"INPUT NEEDS ATTENTION"}</h2><p>{result.summary}</p>{result.valid&&<div className="score">{result.score}<small>/100</small></div>}<h3>Checks performed</h3>{result.checks.map(c=><div className="finding-row" key={c.name}><b>{c.name}</b><span>{c.status}</span><p>{c.detail}</p></div>)}<h3>Findings</h3>{result.findings.length?result.findings.map(f=><div className="finding-row" key={f.title}><b>{f.title}</b><p>{f.detail}</p></div>):<p>No indicators matched the current local rules.</p>}</div></>:<div className="empty-state"><ShieldCheck size={38}/><b>Your report will appear here</b><p>Run a check to see validation, inspection stages, findings and recommendations.</p></div>}<p className="disclaimer">This MVP uses local heuristics only. It does not query live reputation databases. A low score is not proof that something is safe.</p></section></div></>}
function ReportForm(){
 const [kind,setKind]=useState("mobile_money_payment");
 const [channel,setChannel]=useState("sms");
 const [region,setRegion]=useState("");
 const [details,setDetails]=useState("");
 const [siteKey,setSiteKey]=useState<string|null>(null);
 const [configLoaded,setConfigLoaded]=useState(false);
 const [token,setToken]=useState("");
 const [sending,setSending]=useState(false);
 const [reference,setReference]=useState("");
 const [error,setError]=useState("");
 const widgetRef=useRef<HTMLDivElement>(null);
 const widgetId=useRef<string|null>(null);

 useEffect(()=>{
  let cancelled=false;
  const renderWidget=(key:string)=>{
   if(cancelled||!widgetRef.current||!window.turnstile||widgetId.current)return;
   widgetId.current=window.turnstile.render(widgetRef.current,{
    sitekey:key,
    callback:(value)=>setToken(value),
    "expired-callback":()=>setToken(""),
    "error-callback":()=>setToken("")
   });
  };
  fetch("/api/config").then(async response=>{
   if(!response.ok)throw new Error("Configuration unavailable");
   return response.json() as Promise<{turnstileSiteKey:string|null}>;
  }).then(config=>{
   if(cancelled)return;
   setSiteKey(config.turnstileSiteKey);
   setConfigLoaded(true);
   if(!config.turnstileSiteKey)return;
   if(window.turnstile){renderWidget(config.turnstileSiteKey);return;}
   let script=document.querySelector<HTMLScriptElement>('script[data-turnstile="scamguard"]');
   if(!script){
    script=document.createElement("script");
    script.src="https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
    script.async=true;script.defer=true;script.dataset.turnstile="scamguard";
    document.head.appendChild(script);
   }
   script.addEventListener("load",()=>renderWidget(config.turnstileSiteKey!),{once:true});
  }).catch(()=>{if(!cancelled)setConfigLoaded(true);});
  return ()=>{cancelled=true;};
 },[]);

 const submit=async()=>{
  if(!token||!details.trim()||sending)return;
  setSending(true);setError("");
  try{
   const response=await fetch("/api/reports",{
    method:"POST",
    headers:{"Content-Type":"application/json"},
    body:JSON.stringify({category:kind,channel,description:details.trim(),region:region||null,turnstileToken:token,website:""})
   });
   const data=await response.json() as {success?:boolean;referenceCode?:string;error?:string};
   if(!response.ok||!data.success)throw new Error(data.error||"The report could not be submitted.");
   setReference(data.referenceCode||"");
   setDetails("");
  }catch(e){setError(e instanceof Error?e.message:"The report could not be submitted.");}
  finally{
   setSending(false);setToken("");
   if(widgetId.current&&window.turnstile)window.turnstile.reset(widgetId.current);
  }
 };

 return <><PageHead eyebrow="COMMUNITY SAFETY" title="Report a suspected scam." sub="Submit a structured report for review. Do not include passwords, PINs, OTPs or full financial details."/><section className="panel form-panel">
 {reference?<div className="notice"><CheckCircle2/><h2>Report received</h2><p>Your report has been saved for review. It is not automatically published as a verified threat.</p><p><b>Reference: {reference}</b></p><button className="secondary-btn" onClick={()=>setReference("")}>Submit another report</button></div>:<>
 <label>Scam category</label><select value={kind} onChange={e=>setKind(e.target.value)}>{[["mobile_money_payment","Mobile money / payment scam"],["phishing_website","Phishing link or fake website"],["impersonation","Impersonation"],["online_shopping","Online shopping fraud"],["job_investment","Job or investment offer"],["other","Other"]].map(([v,l])=><option value={v} key={v}>{l}</option>)}</select>
 <label>Where did it happen?</label><select value={channel} onChange={e=>setChannel(e.target.value)}>{[["sms","SMS"],["whatsapp","WhatsApp"],["phone_call","Phone call"],["social_media","Social media"],["website","Website"],["email","Email"],["other","Other"]].map(([v,l])=><option value={v} key={v}>{l}</option>)}</select>
 <label>Region (optional)</label><select value={region} onChange={e=>setRegion(e.target.value)}><option value="">Prefer not to say</option>{["Dar es Salaam","Arusha","Dodoma","Geita","Iringa","Kagera","Katavi","Kigoma","Kilimanjaro","Lindi","Manyara","Mara","Mbeya","Morogoro","Mtwara","Mwanza","Njombe","Pemba North","Pemba South","Pwani","Rukwa","Ruvuma","Shinyanga","Simiyu","Singida","Songwe","Tabora","Tanga","Zanzibar North","Zanzibar South and Central","Zanzibar West"].map(x=><option key={x}>{x}</option>)}</select>
 <label>What happened?</label><textarea value={details} onChange={e=>setDetails(e.target.value)} placeholder="Describe the suspicious request. Remove personal details." maxLength={4000}/>
 <div ref={widgetRef} className="turnstile-slot"/>
 {!configLoaded?<p className="privacy-note">Checking secure reporting configuration…</p>:!siteKey?<p className="privacy-note">Secure reporting is not configured yet. The platform administrator must connect D1 and Cloudflare Turnstile before reports can be accepted.</p>:null}
 {error&&<p className="form-error" role="alert">{error}</p>}
 <button className="primary-btn" disabled={!details.trim()||details.trim().length<20||!token||sending||!siteKey} onClick={submit}>{sending?<LoaderCircle className="spin"/>:<ArrowUpRight size={15}/>} {sending?"Submitting report…":"Submit report"}</button>
 <p className="privacy-note">Reports are private and pending moderation. Only reviewed records may become public threat alerts.</p>
 </>}
 </section></>
}
function Learning(){const [opened,setOpened]=useState<number|null>(null);return <><PageHead eyebrow="LEARNING CENTRE" title="Build your digital safety skills." sub="Practical lessons for recognising scams, protecting accounts and verifying online requests."/><div className="lesson-list">{learning.map(([title,desc],i)=><article className="lesson-card" key={title}><span className="lesson-number">0{i+1}</span><div><h2>{title}</h2><p>{desc}</p>{opened===i&&<div className="lesson-detail"><b>Key practices</b><ul><li>Pause and check the sender using a separate trusted channel.</li><li>Never share a one-time code, PIN or password.</li><li>Do not make payments under pressure.</li><li>Keep evidence without forwarding harmful links.</li></ul></div>}</div><button className="secondary-btn" onClick={()=>setOpened(opened===i?null:i)}>{opened===i?"Close lesson":"Open lesson"}</button></article>)}</div></>}
type PublicThreat = {id:string;title:string;summary:string;category:string;channel:string;region:string|null;source_label:string;published_at:string};
function ThreatsPage(){
 const [items,setItems]=useState<PublicThreat[]>([]);
 const [loading,setLoading]=useState(true);
 const [error,setError]=useState("");
 useEffect(()=>{
  let active=true;
  fetch("/api/threats").then(async response=>{
   const data=await response.json() as {items?:PublicThreat[];error?:string};
   if(!response.ok)throw new Error(data.error||"Threat alerts could not be loaded.");
   if(active)setItems(data.items||[]);
  }).catch(e=>{if(active)setError(e instanceof Error?e.message:"Threat alerts could not be loaded.");})
   .finally(()=>{if(active)setLoading(false);});
  return ()=>{active=false;};
 },[]);
 return <><PageHead eyebrow="PUBLIC WARNINGS" title="Threat alerts." sub="Reviewed scam warnings and safety notices. Only published records from the platform database appear here."/>
 {loading?<div className="panel empty-state"><LoaderCircle className="spin"/><b>Loading published alerts…</b></div>
 :error?<div className="notice"><AlertTriangle/><div><b>Alerts are currently unavailable.</b><p>{error}</p><button className="secondary-btn" onClick={()=>window.location.reload()}>Try again</button></div></div>
 :items.length===0?<div className="notice"><ShieldCheck/><div><b>No published threat alerts yet.</b><p>There are currently no reviewed and published alerts in the database. Submitted reports remain private until moderators verify them.</p></div></div>
 :<div className="lesson-list">{items.map(item=><article className="lesson-card" key={item.id}><span className="lesson-number"><AlertTriangle size={18}/></span><div><h2>{item.title}</h2><p>{item.summary}</p><div className="privacy-note">{item.category.replaceAll("_"," ")} · {item.channel.replaceAll("_"," ")}{item.region ? " · "+item.region : ""} · {item.source_label} · {new Date(item.published_at).toLocaleDateString()}</div></div></article>)}</div>}
 </>;
}
type ModerationReport = {id:string;reference_code:string;category:string;channel:string;description:string;region:string|null;status:string;created_at:string;published_threat_id:string|null;published_threat_status:string|null};
function AdminModeration(){
 const [items,setItems]=useState<ModerationReport[]>([]);
 const [loading,setLoading]=useState(true);
 const [error,setError]=useState("");
 const [selected,setSelected]=useState<string|null>(null);
 const [title,setTitle]=useState("");
 const [summary,setSummary]=useState("");
 const [evidenceNote,setEvidenceNote]=useState("");
 const [busy,setBusy]=useState(false);
 const [notice,setNotice]=useState("");
 const [authenticated,setAuthenticated]=useState(false);
 const [authLoading,setAuthLoading]=useState(true);
 const [adminEmail,setAdminEmail]=useState("");
 const [password,setPassword]=useState("");
 const [csrfToken,setCsrfToken]=useState("");
 const [signingIn,setSigningIn]=useState(false);
 const active=items.find(item=>item.id===selected)||null;
 const load=useCallback(async()=>{
  setLoading(true);setError("");
  try{
   const response=await fetch("/api/admin/reports",{headers:{Accept:"application/json"},credentials:"same-origin"});
   const data=await response.json() as {items?:ModerationReport[];error?:string};
   if(!response.ok)throw new Error(data.error||"Could not load reports. Confirm the administrator session is active.");
   setItems(data.items||[]);
  }catch(e){setError(e instanceof Error?e.message:"Moderation service is unavailable.");}
  finally{setLoading(false);}
 },[]);
 useEffect(()=>{
  let active=true;
  fetch("/api/admin/session",{credentials:"same-origin",headers:{Accept:"application/json"}})
   .then(async response=>{const data=await response.json() as {authenticated?:boolean;email?:string;csrfToken?:string};if(!response.ok)throw new Error("Session check failed.");if(!active)return;setAuthenticated(!!data.authenticated);setAdminEmail(data.email||"");setCsrfToken(data.csrfToken||"");if(data.authenticated)void load();})
   .catch(()=>{if(active)setError("Could not verify the administrator session. Refresh and try again.");})
   .finally(()=>{if(active)setAuthLoading(false);});
  return ()=>{active=false;};
 },[load]);
 const signIn=async(event:React.FormEvent<HTMLFormElement>)=>{
  event.preventDefault();if(signingIn)return;setSigningIn(true);setError("");
  try{
   const response=await fetch("/api/admin/session",{method:"POST",credentials:"same-origin",headers:{"Content-Type":"application/json",Accept:"application/json"},body:JSON.stringify({email:adminEmail,password})});
   const data=await response.json() as {authenticated?:boolean;email?:string;csrfToken?:string;error?:string};
   if(!response.ok||!data.authenticated)throw new Error(data.error||"Sign-in failed.");
   setAuthenticated(true);setAdminEmail(data.email||adminEmail);setCsrfToken(data.csrfToken||"");setPassword("");setError("");await load();
  }catch(e){setError(e instanceof Error?e.message:"Sign-in failed.");}
  finally{setSigningIn(false);}
 };
 const signOut=async()=>{
  try{await fetch("/api/admin/session",{method:"DELETE",credentials:"same-origin",headers:{"X-CSRF-Token":csrfToken,Accept:"application/json"}});}finally{setAuthenticated(false);setCsrfToken("");setItems([]);setSelected(null);}
 };
 const act=async(payload:Record<string,string>)=>{
  if(busy)return;
  setBusy(true);setError("");setNotice("");
  try{
   const response=await fetch("/api/admin/reports",{method:"PATCH",credentials:"same-origin",headers:{"Content-Type":"application/json",Accept:"application/json","X-CSRF-Token":csrfToken},body:JSON.stringify(payload)});
   const data=await response.json() as {success?:boolean;error?:string;threatId?:string};
   if(!response.ok||!data.success)throw new Error(data.error||"Moderation action failed.");
   setNotice(payload.action==="approve"?"Report verified. A draft threat was created; it is not public yet.":payload.action==="publish"?"Threat published and now eligible for the public alerts feed.":"Report rejected.");
   setTitle("");setSummary("");setEvidenceNote("");
   await load();
  }catch(e){setError(e instanceof Error?e.message:"Moderation action failed.");}
  finally{setBusy(false);}
 };
 if(authLoading)return <><PageHead eyebrow="ADMINISTRATION / SECURE SIGN-IN" title="Administrator access." sub="Checking the secure administrator session."/><div className="panel empty-state"><LoaderCircle className="spin"/><b>Verifying session…</b></div></>;
 if(!authenticated)return <section className="auth-page admin-auth-page"><div className="auth-intro"><span className="kicker">SCAMGUARD TZ / RESTRICTED AREA</span><div className="auth-emblem"><ShieldCheck size={34}/></div><h1>Administrator<br/><em>access only.</em></h1><p>This secure workspace is reserved for the designated SCAMGUARD TZ administrator. Public user accounts cannot access moderation tools.</p><div className="auth-benefits"><span><CheckCircle2 size={15}/> Server-verified administrator session</span><span><CheckCircle2 size={15}/> Protected moderation actions</span><span><CheckCircle2 size={15}/> Audit-logged review workflow</span></div><div className="auth-side-note"><LockKeyhole size={15}/> Sessions expire after 8 hours. Sign-in attempts are rate-limited.</div></div><div className="auth-form-wrap"><form className="auth-card admin-auth-card" onSubmit={signIn}><div className="auth-card-head"><span className="kicker">ADMINISTRATION / SECURE SIGN-IN</span><h2>Sign in to the console</h2><p>Use your designated administrator credentials.</p></div><label className="auth-field"><span>Administrator email</span><div className="auth-input-wrap"><Mail size={17}/><input type="email" autoComplete="username" value={adminEmail} onChange={e=>setAdminEmail(e.target.value)} placeholder="admin@example.com" required/></div></label><label className="auth-field"><span>Password</span><div className="auth-input-wrap"><LockKeyhole size={17}/><input type="password" autoComplete="current-password" value={password} onChange={e=>setPassword(e.target.value)} minLength={12} maxLength={256} placeholder="Enter administrator password" required/></div></label>{error&&<div className="auth-alert" role="alert">{error}</div>}<button className="primary-btn auth-submit" type="submit" disabled={signingIn||!adminEmail.trim()||password.length<12}>{signingIn?<LoaderCircle className="spin"/>:<LockKeyhole size={15}/>} {signingIn?"Signing in securely…":"Sign in securely"}</button><p className="auth-legal">Administrator access is separate from public registration. Never share these credentials.</p></form></div></section>;
 const pending=items.filter(item=>item.status==="pending"||item.status==="under_review").length;
 const verified=items.filter(item=>item.status==="verified").length;
 return <><PageHead eyebrow="ADMINISTRATION / MODERATION" title="Community report review." sub="Review submitted evidence, write a factual public warning, and publish only after a separate confirmation. User-submitted text is untrusted."/>
 <div className="admin-stats"><div className="admin-stat"><span>AWAITING REVIEW</span><b>{pending}</b></div><div className="admin-stat"><span>VERIFIED / DRAFT</span><b>{verified}</b></div><div className="admin-stat"><span>LOADED REPORTS</span><b>{items.length}</b></div></div>
 <div className="admin-toolbar"><div><span className="kicker">MODERATION QUEUE</span><p>Signed in as {adminEmail}. Oldest reports are shown first. Maximum 100 per request.</p></div><div className="admin-actions"><button className="secondary-btn" onClick={()=>void load()} disabled={loading||busy}><RefreshCw size={14}/> Refresh</button><button className="secondary-btn" onClick={()=>void signOut()} disabled={busy}>Sign out</button></div></div>
 {notice&&<div className="admin-success" role="status"><Check size={16}/>{notice}</div>}
 {error&&<div className="admin-error" role="alert"><AlertTriangle size={16}/><span>{error}</span></div>}
 {loading?<div className="panel empty-state"><LoaderCircle className="spin"/><b>Loading moderation queue…</b></div>
 :items.length===0&&!error?<div className="panel empty-state"><ShieldCheck size={34}/><b>No reports in the review queue</b><p>New community submissions will appear here when available.</p></div>
 :<div className="admin-workspace"><section className="admin-queue">{items.map(item=><button key={item.id} className={selected===item.id?"admin-report selected":"admin-report"} onClick={()=>setSelected(item.id)}><div className="admin-report-top"><b>{item.reference_code}</b><span className={"status-pill "+item.status}>{item.status.replace("_"," ")}</span></div><strong>{item.category.replaceAll("_"," ")}</strong><p>{item.description.slice(0,125)}{item.description.length>125?"…":""}</p><small>{item.channel.replaceAll("_"," ")} · {item.region||"Region not supplied"} · {new Date(item.created_at).toLocaleDateString()}</small></button>)}</section>
 <section className="panel admin-detail">{active?<><div className="admin-detail-head"><div><span className="kicker">REPORT DETAILS</span><h2>{active.reference_code}</h2></div><span className={"status-pill "+active.status}>{active.status.replace("_"," ")}</span></div><dl className="admin-meta"><div><dt>Category</dt><dd>{active.category.replaceAll("_"," ")}</dd></div><div><dt>Channel</dt><dd>{active.channel.replaceAll("_"," ")}</dd></div><div><dt>Region</dt><dd>{active.region||"Not provided"}</dd></div><div><dt>Submitted</dt><dd>{new Date(active.created_at).toLocaleString()}</dd></div></dl><h3>Submitted description</h3><blockquote className="admin-evidence">{active.description}</blockquote><p className="admin-warning">Treat this content as unverified evidence. Do not copy personal information into public summaries or open suspicious links.</p>
 {active.status==="pending"||active.status==="under_review"?<><div className="admin-form-divider"/><h3>Approve and create draft threat</h3><label>Public warning title (8–180 characters)</label><input className="admin-input" value={title} onChange={e=>setTitle(e.target.value)} maxLength={180} placeholder="Describe the scam pattern, not the victim"/><label>Public summary (20–2,000 characters)</label><textarea className="admin-textarea" value={summary} onChange={e=>setSummary(e.target.value)} maxLength={2000} placeholder="Write a factual warning without personal data."/><label>Internal evidence note (optional)</label><textarea className="admin-textarea compact" value={evidenceNote} onChange={e=>setEvidenceNote(e.target.value)} maxLength={2000} placeholder="Internal review context only"/><div className="admin-actions"><button className="primary-btn" disabled={busy||title.trim().length<8||summary.trim().length<20} onClick={()=>void act({action:"approve",reportId:active.id,title,summary,evidenceNote})}><Check size={15}/> Approve to draft</button><button className="danger-btn" disabled={busy} onClick={()=>void act({action:"reject",reportId:active.id})}><XCircle size={15}/> Reject report</button></div></>
 :active.status==="verified"&&active.published_threat_id&&active.published_threat_status==="draft"?<><div className="admin-form-divider"/><h3>Publication</h3><p className="admin-warning">This report has been verified. Its linked threat remains a draft until explicitly published.</p><button className="primary-btn" disabled={busy} onClick={()=>void act({action:"publish",reportId:active.id,threatId:active.published_threat_id!})}><Send size={15}/> Publish public warning</button></>:active.status==="verified"&&active.published_threat_status==="published"?<div className="admin-success"><Check size={16}/> Public warning has been published.</div>
 :<p className="admin-warning">No further action is available for this report in its current state.</p>}
 </>:<div className="empty-state"><ClipboardList size={34}/><b>Select a report to review</b><p>Choose an item from the queue to inspect its details and moderation actions.</p></div>}</section></div>}
 </>;
}

function GenericPage({path}:{path:string}){if(path==="/intelligence")return <><PageHead eyebrow="THREAT RESEARCH" title="Threat intelligence." sub="Transparent intelligence requires trusted sources, provenance, timestamps and review."/><div className="module-grid"><article className="module-card"><Activity/><h3>Source monitoring</h3><p>External threat feeds are not connected yet.</p></article><article className="module-card"><BarChart3/><h3>Trend analysis</h3><p>Analytics will appear when verified reports and data pipelines exist.</p></article><article className="module-card"><ClipboardList/><h3>Evidence and review</h3><p>Threat claims must be traceable to reviewed evidence.</p></article></div></>;if(path==="/resources")return <><PageHead eyebrow="HELPFUL LINKS" title="Safety resources." sub="Use official channels to verify, report and secure your accounts."/><div className="resource-list"><a href="https://www.tcra.go.tz/" target="_blank" rel="noreferrer">Tanzania Communications Regulatory Authority <ArrowUpRight/></a><a href="https://www.bot.go.tz/" target="_blank" rel="noreferrer">Bank of Tanzania <ArrowUpRight/></a><a href="https://www.polisi.go.tz/" target="_blank" rel="noreferrer">Tanzania Police Force <ArrowUpRight/></a></div></>;if(path==="/about")return <><PageHead eyebrow="ABOUT THE PROJECT" title="Safer digital decisions for everyone." sub="SCAMGUARD TZ is an independent digital-safety project focused on scam awareness, transparent checks and practical education in Tanzania."/><div className="panel"><h2>Our principles</h2><ul><li>Never invent threat statistics or confirmed incidents.</li><li>Explain what a scan checks and what it cannot establish.</li><li>Protect sensitive information and minimise data collection.</li><li>Encourage verification through official channels.</li></ul></div></>;if(path==="/contact")return <><PageHead eyebrow="GET IN TOUCH" title="Contact SCAMGUARD TZ." sub="For project questions and collaboration enquiries."/><div className="panel"><p>Contact details will be published here when an official support channel is configured.</p><p>Do not send passwords, PINs, OTPs or sensitive financial information.</p></div></>;if(path==="/admin"||path==="/admin/reports")return <AdminModeration/>;if(path.startsWith("/admin")||path.startsWith("/dashboard"))return <><PageHead eyebrow="RESTRICTED AREA" title="Account access required." sub="This workspace is not part of the public SCAMGUARD TZ experience."/><div className="notice"><LockKeyhole/><div><b>Private workspace — access disabled</b><p>User accounts, dashboard access and the remaining administration modules are not implemented yet. The report moderation console requires administrator sign-in.</p><Link to="/" className="secondary-btn">Return to public home</Link></div></div></>;return <><PageHead eyebrow="SCAMGUARD TZ" title="Page not found." sub="The requested page does not exist."/><Link to="/" className="primary-btn">Return home</Link></>}
export default function App(){
 const [path,setPath]=useState(window.location.pathname);
 const [lang,setLang]=useState<Lang>("en");
 const [user,setUser]=useState<UserProfile|null>(null);
 const handleAuthenticated=useCallback((profile:UserProfile)=>setUser(profile),[]);
 const handleSignedOut=useCallback(()=>setUser(null),[]);
 useEffect(()=>{
  const update=()=>setPath(window.location.pathname);
  window.addEventListener("popstate",update);
  return()=>window.removeEventListener("popstate",update);
 },[]);
 useEffect(()=>{
  let active=true;
  fetch("/api/auth/session",{credentials:"same-origin",headers:{Accept:"application/json"}})
   .then(async response=>{const data=await response.json() as {authenticated?:boolean;user?:UserProfile};if(active&&response.ok&&data.authenticated&&data.user)setUser(data.user);})
   .catch(()=>undefined);
  return()=>{active=false;};
 },[]);
 let page;
 if(path==="/")page=<Home/>;
 else if(path==="/scan")page=<Scanner/>;
 else if(path==="/report-scam")page=<ReportForm/>;
 else if(path==="/learn")page=<Learning/>;
 else if(path==="/threats")page=<ThreatsPage/>;
 else if(path==="/login")page=<UserAuthPage key="login" mode="login" onAuthenticated={handleAuthenticated}/>;
 else if(path==="/register")page=<UserAuthPage key="register" mode="register" onAuthenticated={handleAuthenticated}/>;
 else if(path==="/dashboard"||path.startsWith("/dashboard/"))page=<UserDashboard user={user} onSignedOut={handleSignedOut}/>;
 else page=<GenericPage path={path}/>;
 return <Shell path={path} lang={lang} setLang={setLang} user={user}>{page}</Shell>;
}
