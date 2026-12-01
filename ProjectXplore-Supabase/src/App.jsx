import React, { useEffect, useMemo, useRef, useState } from "react";
import { supabase, isSupabaseConfigured } from "./supabase";
import {
  LayoutDashboard, Compass, FolderKanban, Upload, Users, BookOpen, Settings,
  Search, Bell, ChevronDown, Plus, ArrowUpRight, FileText, Image, Link2,
  Clock3, CheckCircle2, GraduationCap, Menu, X, Filter, Download, Eye,
  Pencil, Trash2, LogOut, Mail, LockKeyhole, UserRound, Building2, CalendarDays,
  Sparkles, SlidersHorizontal, ExternalLink, Bookmark, MoreHorizontal, SearchX
} from "lucide-react";

const initialProjects = [];

const navStudent = [
  ["Overview", LayoutDashboard], ["Explore Projects", Compass], ["My Projects", FolderKanban], ["Upload Project", Upload], ["My Profile", UserRound]
];
const navFaculty = [
  ["Overview", LayoutDashboard], ["Explore Projects", Compass], ["Student Projects", FolderKanban], ["Guidance", BookOpen], ["My Profile", UserRound]
];

function App() {
  const [role, setRole] = useState("Student");
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [authStep, setAuthStep] = useState("choose");
  const [authRole, setAuthRole] = useState("Student");
  const [authMode, setAuthMode] = useState("signup");
  const [authUSN, setAuthUSN] = useState("");
  const [authError, setAuthError] = useState("");
  const [authBusy, setAuthBusy] = useState(false);
  const [authName, setAuthName] = useState("");
  const [authEmail, setAuthEmail] = useState("");
  const [authPassword, setAuthPassword] = useState("");
  const [user, setUser] = useState({ name: "", email: "", department: "Not specified", usn: "" });
  const [page, setPage] = useState("Overview");
  const [projects, setProjects] = useState(initialProjects);
  const [projectsLoading, setProjectsLoading] = useState(true);
  const [query, setQuery] = useState("");
  const [domain, setDomain] = useState("All domains");
  const [year, setYear] = useState("All years");
  const [selected, setSelected] = useState(null);
  const [showUpload, setShowUpload] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [notice, setNotice] = useState("");
  const [saved, setSaved] = useState([]);
  const [form, setForm] = useState({ title: "", description: "", domain: "Web Development", department: "Computer Science", year: "2025–26", semester: "5th", technologies: "", team: "", members: "3" });
  const [files, setFiles] = useState([]);

  const currentUserId = useRef(null);

  useEffect(() => {
    if (!isSupabaseConfigured) { setProjectsLoading(false); return; }
    let alive = true;
    const loadSession = async () => {
      const { data: { session } } = await supabase.auth.getSession();
      if (session?.user && alive) await loadProfile(session.user);
      else if (alive) { setIsAuthenticated(false); setProjectsLoading(false); }
    };
    loadSession();
    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!alive) return;
      if (session?.user) setTimeout(() => loadProfile(session.user), 0);
      else { setIsAuthenticated(false); setUser({ name: "", email: "", department: "Not specified", usn: "" }); setProjects([]); setProjectsLoading(false); }
    });
    return () => { alive = false; listener.subscription.unsubscribe(); };
  }, []);

  async function loadProfile(authUser) {
    const { data: profile, error } = await supabase.from("profiles").select("id,full_name,email,usn,role,department").eq("id", authUser.id).single();
    if (error || !profile) { console.error(error); toast("Your profile could not be loaded. Run the Supabase SQL setup and try again."); return; }
    currentUserId.current = authUser.id;
    const appRole = profile.role === "faculty" ? "Faculty" : "Student";
    setRole(appRole); setAuthRole(appRole);
    setUser({ name: profile.full_name, email: profile.email, department: profile.department || "Not specified", usn: profile.usn || "" });
    setIsAuthenticated(true); setPage("Overview");
    await loadProjects(profile);
  }

  async function loadProjects(profile) {
    setProjectsLoading(true);
    const { data, error } = await supabase.from("projects")
      .select("*, project_members(member_name,member_usn,is_team_lead), project_technologies(technologies(name)), project_files(id,file_name,file_type,storage_path,file_size_bytes)")
      .order("created_at", { ascending: false });
    if (error) { console.error(error); toast("Could not load projects. Check the Supabase SQL and RLS policies."); setProjectsLoading(false); return; }
    const loaded = await Promise.all((data || []).map(async (row) => {
      const members = row.project_members || [];
      const fileRows = row.project_files || [];
      const projectFiles = await Promise.all(fileRows.map(async (file) => {
        const { data: signed } = await supabase.storage.from("project-files").createSignedUrl(file.storage_path, 3600);
        return { name: file.file_name, url: signed?.signedUrl || "#", contentType: file.file_type, size: file.file_size_bytes };
      }));
      return {
        id: row.id, title: row.title, description: row.description, domain: row.domain || "Other",
        department: row.department || "Not specified", year: row.academic_year || "Not specified",
        semester: row.semester ? `${row.semester}${row.semester===1?"st":row.semester===2?"nd":row.semester===3?"rd":"th"}` : "Not specified",
        tech: (row.project_technologies || []).map(x => x.technologies?.name).filter(Boolean),
        tags: (row.project_technologies || []).map(x => x.technologies?.name).filter(Boolean),
        team: row.team_name || members.find(m=>m.is_team_lead)?.member_name || "Project team",
        members: row.members_count || members.length || 1, status: row.status === "draft" ? "Draft" : "Published",
        color: "lavender", icon: "✦", date: row.created_at ? new Date(row.created_at).toLocaleDateString() : "Recently added",
        ownerUid: row.owner_id, ownerName: members.find(m=>m.is_team_lead)?.member_name || "Student", files: projectFiles
      };
    }));
    setProjects(loaded); setProjectsLoading(false);
  }

  const filtered = useMemo(() => projects.filter(p => {
    const hay = [p.title, p.description, p.domain, p.department, p.year, p.tech.join(" "), p.tags.join(" ")].join(" ").toLowerCase();
    return hay.includes(query.toLowerCase()) && (domain === "All domains" || p.domain === domain) && (year === "All years" || p.year === year);
  }), [projects, query, domain, year]);

  const go = (p) => { setPage(p); setMobileOpen(false); setSelected(null); };
  const toast = (msg) => { setNotice(msg); setTimeout(() => setNotice(""), 2800); };
  const submitProject = async (e) => {
    e.preventDefault();
    const { data: { user: authUser } } = await supabase.auth.getUser();
    if (!authUser) return toast("Please log in again before uploading.");
    if (!form.title.trim() || !form.description.trim()) return toast("Add a project title and description to continue.");
    setAuthBusy(true);
    let createdProjectId = null;
    const uploadedPaths = [];
    try {
      const semesterNumber = Number.parseInt(form.semester, 10) || null;
      const technologies = [...new Set(form.technologies.split(",").map(x => x.trim()).filter(Boolean))];
      const { data: project, error: projectError } = await supabase.from("projects").insert({
        title: form.title.trim(), description: form.description.trim(), domain: form.domain,
        department: form.department, academic_year: form.year, semester: semesterNumber,
        owner_id: authUser.id, status: "published", team_name: form.team.trim() || user.name,
        members_count: Number(form.members) || 1
      }).select("id").single();
      if (projectError) throw projectError;
      createdProjectId = project.id;
      if (technologies.length) {
        const { data: existing, error: techReadError } = await supabase.from("technologies").select("id,name").in("name", technologies);
        if (techReadError) throw techReadError;
        const found = new Set((existing || []).map(t => t.name.toLowerCase()));
        const missing = technologies.filter(t => !found.has(t.toLowerCase()));
        let allTech = existing || [];
        if (missing.length) {
          const { data: added, error: techInsertError } = await supabase.from("technologies").insert(missing.map(name => ({ name }))).select("id,name");
          if (techInsertError) throw techInsertError;
          allTech = [...allTech, ...(added || [])];
        }
        const links = allTech.filter(t => technologies.some(name => name.toLowerCase() === t.name.toLowerCase())).map(t => ({ project_id: project.id, technology_id: t.id }));
        if (links.length) { const { error } = await supabase.from("project_technologies").insert(links); if (error) throw error; }
      }
      const memberRows = [{ project_id: project.id, member_name: user.name, member_usn: user.usn || null, is_team_lead: true }];
      const { error: memberError } = await supabase.from("project_members").insert(memberRows);
      if (memberError) throw memberError;
      for (const file of files) {
        const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
        const storagePath = `${authUser.id}/${project.id}/${Date.now()}-${safeName}`;
        const { error: uploadError } = await supabase.storage.from("project-files").upload(storagePath, file, { upsert: false });
        if (uploadError) throw uploadError;
        uploadedPaths.push(storagePath);
        const { error: metadataError } = await supabase.from("project_files").insert({ project_id: project.id, uploaded_by: authUser.id, file_name: file.name, storage_path: storagePath, file_type: file.type || null, file_size_bytes: file.size });
        if (metadataError) throw metadataError;
      }
      await loadProjects(user);
      setShowUpload(false); setPage("My Projects");
      setForm({ title:"", description:"", domain:"Web Development", department:"Computer Science", year:"2025–26", semester:"5th", technologies:"", team:"", members:"3" });
      setFiles([]); toast("Project uploaded and saved successfully.");
    } catch (error) {
      console.error(error);
      if (createdProjectId) await supabase.from("projects").delete().eq("id", createdProjectId);
      if (uploadedPaths.length) await supabase.storage.from("project-files").remove(uploadedPaths);
      toast(error.message || "Project could not be saved. Check your Supabase setup and permissions.");
    } finally { setAuthBusy(false); }
  };
  const openUpload = () => { if (role !== "Student") return toast("Project submission is available in the student workspace."); setShowUpload(true); };
  const nav = role === "Student" ? navStudent : navFaculty;

  const handleDemoLogin = async (e) => {
    e.preventDefault(); setAuthError("");
    const cleanEmail = authEmail.trim().toLowerCase();
    if (!cleanEmail.endsWith("@rvce.edu.in")) return setAuthError("Invalid email, enter correct email");
    if (!authPassword.trim()) return setAuthError("Please enter your password.");
    if (!isSupabaseConfigured) return setAuthError("Add your Supabase URL and anon key to the .env file first.");
    setAuthBusy(true);
    try {
      if (authMode === "signup") {
        if (authRole !== "Student") return setAuthError("Faculty accounts must be created or approved by the ProjectXplore administrator. Please use Faculty Login.");
        if (!authName.trim()) return setAuthError("Please enter your full name.");
        if (!authUSN.trim()) return setAuthError("Please enter your USN.");
        const { data, error } = await supabase.auth.signUp({ email: cleanEmail, password: authPassword, options: { data: { full_name: authName.trim(), usn: authUSN.trim().toUpperCase() } } });
        if (error) throw error;
        setAuthMode("login"); setAuthPassword("");
        setAuthError("");
        toast(data.session ? "Registration successful. You can now log in." : "Registration successful. Check your RVCE email to confirm your account, then log in.");
      } else {
        const { data, error } = await supabase.auth.signInWithPassword({ email: cleanEmail, password: authPassword });
        if (error) throw error;
        const { data: profile, error: profileError } = await supabase.from("profiles").select("full_name,email,usn,role,department").eq("id", data.user.id).single();
        if (profileError || !profile) throw new Error("Profile not found. Run the Supabase SQL setup or contact the administrator.");
        const actualRole = profile.role === "faculty" ? "Faculty" : "Student";
        if (actualRole !== authRole) { await supabase.auth.signOut(); return setAuthError(`This account is registered as ${actualRole}. Select the correct login option.`); }
        setRole(actualRole); setUser({ name: profile.full_name, email: profile.email, department: profile.department || "Not specified", usn: profile.usn || "" });
        setIsAuthenticated(true); setPage("Overview"); await loadProjects(profile); toast("Login successful. Welcome to ProjectXplore!");
      }
    } catch (error) {
      console.error(error);
      const msg = error.message || "Authentication failed. Please try again.";
      setAuthError(msg.includes("already registered") || msg.includes("already been registered") ? "This email is already registered. Please log in." : msg.includes("Invalid login") ? "Email or password is incorrect." : msg.includes("Password should be") ? "Password must contain at least 6 characters." : msg);
    } finally { setAuthBusy(false); }
  };

  if (!isAuthenticated) {
    return <LoginScreen
      step={authStep}
      setStep={setAuthStep}
      selectedRole={authRole}
      setSelectedRole={setAuthRole}
      mode={authMode}
      setMode={setAuthMode}
      name={authName}
      setName={setAuthName}
      email={authEmail}
      setEmail={setAuthEmail}
      password={authPassword}
      setPassword={setAuthPassword}
      usn={authUSN}
      setUSN={setAuthUSN}
      error={authError}
      busy={authBusy}
      onSubmit={handleDemoLogin}
    />;
  }

  return <div className="app-shell">
    <aside className={`sidebar ${mobileOpen ? "mobile-visible" : ""}`}>
      <div className="brand"><div className="brand-mark"><Compass size={22}/></div><div><b>Project<span>Xplore</span></b><small>ENGINEERING KNOWLEDGE HUB</small></div><button className="mobile-close" onClick={()=>setMobileOpen(false)}><X/></button></div>
      <div className="workspace-label">WORKSPACE</div>
      <div className="role-switch"><div className="role-avatar">{role === "Student" ? <GraduationCap size={17}/> : <Users size={17}/>}</div><div className="role-copy"><b>{role} workspace</b><small>{role === "Student" ? "Explore and share projects" : "Discover and guide projects"}</small></div></div>
      <nav className="side-nav">{nav.map(([label, Icon])=><button key={label} className={`nav-item ${page===label ? "active":""}`} onClick={()=>label==="Upload Project"?openUpload():go(label)}><Icon size={18}/><span>{label}</span>{label==="Explore Projects"&&<span className="nav-count">{projects.length}</span>}</button>)}</nav>
      <div className="sidebar-bottom"><div className="help-card"><div className="help-icon"><Sparkles size={17}/></div><b>Have a project idea?</b><p>Explore what others have built and turn inspiration into innovation.</p><button onClick={()=>go("Explore Projects")}>Explore projects <ArrowUpRight size={14}/></button></div><button className="nav-item settings" onClick={()=>toast("Settings are part of this frontend demo.")}><Settings size={18}/><span>Settings</span></button><div className="user-mini"><div className="avatar">{user.name.split(" ").map(x=>x[0]).join("").slice(0,2)}</div><div className="user-mini-copy"><b>{user.name}</b><small>{role}</small></div><button onClick={async()=>{await supabase.auth.signOut();setIsAuthenticated(false);setAuthStep("choose");setAuthMode("signup");setAuthPassword("");setAuthEmail("");setAuthName("");setAuthUSN("");setAuthError("");}} title="Log out"><LogOut size={18}/></button></div></div>
    </aside>
    {mobileOpen&&<div className="mobile-scrim" onClick={()=>setMobileOpen(false)}/>}
    <main className="main-area">
      <header className="topbar"><div className="top-left"><button className="mobile-menu" onClick={()=>setMobileOpen(true)}><Menu/></button><div className="breadcrumb">Workspace <span>/</span> <b>{page}</b></div></div><div className="top-actions"><div className="top-search"><Search size={16}/><input placeholder="Search anything..." value={query} onChange={e=>{setQuery(e.target.value);if(page!=="Explore Projects")setPage("Explore Projects");}}/><kbd>⌘ K</kbd></div><button className="icon-btn notification" onClick={()=>toast("You're all caught up.")}><Bell size={19}/><i/></button><div className="top-user"><div className="avatar small">{user.name.split(" ").map(x=>x[0]).join("").slice(0,2)}</div><ChevronDown size={15}/></div></div></header>
      <div className="content">
        {page==="Overview" && <Overview role={role} user={user} projects={projects} go={go} setSelected={setSelected} openUpload={openUpload}/>}
        {page==="Explore Projects" && <Explore projects={filtered} query={query} setQuery={setQuery} domain={domain} setDomain={setDomain} year={year} setYear={setYear} setSelected={setSelected} saved={saved} setSaved={setSaved}/>}
        {page==="My Projects" && <MyProjects projects={projects} setSelected={setSelected} openUpload={openUpload} role={role}/>}
        {page==="Student Projects" && <MyProjects projects={projects} setSelected={setSelected} openUpload={openUpload} role="Faculty"/>}
        {page==="Guidance" && <Guidance projects={projects} setSelected={setSelected}/>}
        {page==="My Profile" && <Profile user={user} setUser={setUser} role={role} toast={toast}/>}
        {selected && <ProjectDetail project={selected} onClose={()=>setSelected(null)} saved={saved} setSaved={setSaved} toast={toast}/>}
      </div>
    </main>
    {showUpload&&<Modal title="Submit a new project" subtitle="Share your work with the ProjectXplore community." onClose={()=>setShowUpload(false)} wide><form className="upload-form" onSubmit={submitProject}>
      <div className="form-section-title">Project information</div><div className="field full"><label>Project title *</label><input required placeholder="e.g. Smart Campus Energy Monitor" value={form.title} onChange={e=>setForm({...form,title:e.target.value})}/></div>
      <div className="field full"><label>Project description *</label><textarea required rows="3" placeholder="Describe the problem, solution and key outcomes..." value={form.description} onChange={e=>setForm({...form,description:e.target.value})}/></div>
      <div className="form-grid"><div className="field"><label>Domain</label><select value={form.domain} onChange={e=>setForm({...form,domain:e.target.value})}>{["Web Development","AI & Machine Learning","IoT & Embedded","Data Science","Environment","Cybersecurity","Other"].map(x=><option>{x}</option>)}</select></div><div className="field"><label>Department</label><select value={form.department} onChange={e=>setForm({...form,department:e.target.value})}>{["Computer Science","Information Science","Electronics","Electrical","Mechanical","Civil","Other"].map(x=><option>{x}</option>)}</select></div><div className="field"><label>Academic year</label><select value={form.year} onChange={e=>setForm({...form,year:e.target.value})}>{["2025–26","2024–25","2023–24","2022–23"].map(x=><option>{x}</option>)}</select></div><div className="field"><label>Semester</label><select value={form.semester} onChange={e=>setForm({...form,semester:e.target.value})}>{["3rd","4th","5th","6th","7th","8th"].map(x=><option>{x}</option>)}</select></div></div>
      <div className="form-section-title">Team and technologies</div><div className="form-grid"><div className="field"><label>Team name / leader</label><input placeholder="Team name or captain" value={form.team} onChange={e=>setForm({...form,team:e.target.value})}/></div><div className="field"><label>Number of members</label><input type="number" min="1" max="10" value={form.members} onChange={e=>setForm({...form,members:e.target.value})}/></div></div><div className="field full"><label>Technologies (comma separated)</label><input placeholder="React, Python, Supabase..." value={form.technologies} onChange={e=>setForm({...form,technologies:e.target.value})}/></div>
      <div className="form-section-title">Project materials</div><label className="dropzone"><Upload size={22}/><b>Choose project files</b><span>Reports, research papers, images and references · Saved securely in Supabase Storage</span><input type="file" multiple onChange={e=>setFiles(Array.from(e.target.files || []))}/>{files.length>0&&<small className="file-names">{files.map(file=>file.name).join(" · ")}</small>}</label>
      <div className="modal-actions"><button type="button" className="btn secondary" onClick={()=>setShowUpload(false)}>Cancel</button><button type="submit" className="btn primary" disabled={authBusy}><Upload size={16}/>{authBusy ? "Saving..." : "Upload project"}</button></div>
    </form></Modal>}
    {notice&&<div className="toast"><CheckCircle2 size={17}/>{notice}</div>}
  </div>;
}


function LoginScreen({step,setStep,selectedRole,setSelectedRole,mode,setMode,name,setName,email,setEmail,password,setPassword,usn,setUSN,error,busy,onSubmit}) {
  const inputStyle = {
    width: "100%", boxSizing: "border-box", padding: "13px 14px",
    border: "1px solid #dce2eb", borderRadius: "11px", outline: "none",
    fontSize: "14px", background: "#fff", color: "#182230"
  };
  const labelStyle = { display: "block", fontSize: "13px", fontWeight: 650, marginBottom: "7px", color: "#344054" };
  const primaryStyle = {
    width: "100%", border: 0, borderRadius: "11px", padding: "13px 16px",
    background: "#5b55d9", color: "#fff", fontWeight: 700, fontSize: "14px",
    cursor: "pointer", marginTop: "8px"
  };
  return <div className="px-login-layout" style={{minHeight:"100vh",display:"grid",gridTemplateColumns:"minmax(0,1.05fr) minmax(360px,.95fr)",background:"#f6f7fb",fontFamily:"Inter, ui-sans-serif, system-ui, sans-serif"}}>
    <section style={{display:"flex",flexDirection:"column",justifyContent:"space-between",padding:"clamp(28px,6vw,76px)",background:"linear-gradient(145deg,#171a35 0%,#29265e 58%,#514bb4 100%)",color:"#fff"}}>
      <div style={{display:"flex",alignItems:"center",gap:"12px"}}>
        <div style={{width:42,height:42,borderRadius:13,display:"grid",placeItems:"center",background:"rgba(255,255,255,.14)"}}><Compass size={23}/></div>
        <div><div style={{fontSize:23,fontWeight:800,letterSpacing:"-.7px"}}>Project<span style={{color:"#aaa6ff"}}>Xplore</span></div><div style={{fontSize:9,letterSpacing:"1.7px",opacity:.7,fontWeight:700}}>ENGINEERING KNOWLEDGE HUB</div></div>
      </div>
      <div style={{maxWidth:560,margin:"60px 0"}}>
        <div style={{fontSize:12,letterSpacing:"2px",fontWeight:750,color:"#c5c2ff",marginBottom:18}}>IDEAS GROW WHEN THEY ARE SHARED</div>
        <h1 style={{fontSize:"clamp(36px,5vw,62px)",lineHeight:1.08,letterSpacing:"-2px",margin:"0 0 20px"}}>Discover projects.<br/><span style={{color:"#b8b4ff"}}>Build what’s next.</span></h1>
        <p style={{fontSize:16,lineHeight:1.8,color:"rgba(255,255,255,.76)",maxWidth:470}}>A shared space for engineering students and faculty to explore ideas, document innovation, and learn from projects across campus.</p>
        <div style={{display:"flex",gap:12,flexWrap:"wrap",marginTop:30}}>
          {["Explore student work","Share project knowledge","Support innovation"].map(x=><span key={x} style={{fontSize:12,padding:"9px 12px",border:"1px solid rgba(255,255,255,.2)",borderRadius:30,color:"#eee"}}>{x}</span>)}
        </div>
      </div>
      <div style={{fontSize:12,color:"rgba(255,255,255,.58)"}}>ProjectXplore · Engineering project repository</div>
    </section>
    <section style={{display:"grid",placeItems:"center",padding:"32px 22px"}}>
      <div style={{width:"100%",maxWidth:440,background:"#fff",border:"1px solid #e8ebf2",borderRadius:22,padding:"clamp(24px,4vw,40px)",boxShadow:"0 20px 60px rgba(28,35,70,.08)"}}>
        {step === "choose" ? <>
          <div style={{fontSize:12,fontWeight:750,letterSpacing:"1.5px",color:"#6b65d8",marginBottom:12}}>WELCOME TO PROJECTXPLORE</div>
          <h2 style={{fontSize:30,letterSpacing:"-1px",margin:"0 0 9px",color:"#171b2b"}}>Register to continue</h2>
          <p style={{fontSize:14,lineHeight:1.6,color:"#667085",margin:"0 0 26px"}}>Create your account first using your RVCE college email address.</p>
          <div style={{display:"grid",gap:13}}>
            {[["Student",GraduationCap,"Explore projects, upload your work and manage your contributions."],["Faculty",Users,"Explore student projects and provide academic guidance."]].map(([r,Icon,desc])=><button key={r} onClick={()=>{setSelectedRole(r);setStep("form");setMode(r === "Faculty" ? "login" : "signup");}} style={{display:"flex",alignItems:"center",gap:15,textAlign:"left",padding:17,border:"1px solid #e2e6ef",borderRadius:14,background:"#fff",cursor:"pointer",color:"#202638"}}>
              <span style={{width:48,height:48,display:"grid",placeItems:"center",borderRadius:13,background:r==="Student"?"#eeedff":"#eaf7f1",color:r==="Student"?"#5b55d9":"#16835d"}}><Icon size={24}/></span>
              <span style={{flex:1}}><strong style={{display:"block",fontSize:16,marginBottom:4}}>{r} {r === "Faculty" ? "Login" : "Register"}</strong><span style={{fontSize:12,lineHeight:1.5,color:"#667085"}}>{desc}</span></span>
              <ArrowUpRight size={18}/>
            </button>)}
          </div>
        </> : <>
          <button type="button" onClick={()=>setStep("choose")} style={{border:0,background:"transparent",color:"#667085",padding:0,marginBottom:22,cursor:"pointer",fontSize:13}}>← Change account type</button>
          <div style={{display:"flex",alignItems:"center",gap:10,marginBottom:16}}>
            <span style={{width:42,height:42,display:"grid",placeItems:"center",borderRadius:12,background:selectedRole==="Student"?"#eeedff":"#eaf7f1",color:selectedRole==="Student"?"#5b55d9":"#16835d"}}>{selectedRole==="Student"?<GraduationCap size={22}/>:<Users size={22}/>}</span>
            <div><div style={{fontWeight:750,color:"#202638"}}>{selectedRole} account</div><div style={{fontSize:12,color:"#667085"}}>{mode==="login"?"Sign in to your workspace":"Create your ProjectXplore account"}</div></div>
          </div>
          <h2 style={{fontSize:28,letterSpacing:"-1px",margin:"0 0 8px",color:"#171b2b"}}>{mode==="login"?"Welcome back":"Create an account"}</h2>
          <p style={{fontSize:13,color:"#667085",margin:"0 0 23px"}}>Enter your details to continue.</p>
          {error&&<div role="alert" style={{padding:"11px 12px",borderRadius:10,background:"#fef3f2",color:"#b42318",fontSize:13,lineHeight:1.5,marginBottom:14}}>{error}</div>}
          <form onSubmit={onSubmit} style={{display:"grid",gap:15}}>
            {mode==="signup"&&<div><label style={labelStyle}>Full name</label><input required value={name} onChange={e=>setName(e.target.value)} placeholder="Enter your full name" style={inputStyle}/></div>}
            {mode==="signup"&&selectedRole==="Student"&&<div><label style={labelStyle}>USN</label><input required value={usn} onChange={e=>setUSN(e.target.value.toUpperCase())} placeholder="Enter your student USN" style={inputStyle}/></div>}
            <div><label style={labelStyle}>RVCE college email address</label><input required type="email" value={email} onChange={e=>setEmail(e.target.value)} placeholder="yourname@rvce.edu.in" style={inputStyle}/><small style={{display:"block",marginTop:6,color:"#667085",fontSize:11}}>Email must end with @rvce.edu.in</small></div>
            <div><label style={labelStyle}>Password</label><input required type="password" minLength={6} value={password} onChange={e=>setPassword(e.target.value)} placeholder="Enter your password" style={inputStyle}/></div>
            <button type="submit" style={primaryStyle}>{busy?"Please wait...":mode==="login"?"Log in as "+selectedRole:"Register as "+selectedRole}</button>
          </form>
          <div style={{textAlign:"center",fontSize:13,color:"#667085",marginTop:22}}>{mode==="login"?"New to ProjectXplore?":"Already have an account?"} <button type="button" onClick={()=>setMode(mode==="login"?(selectedRole==="Faculty"?"login":"signup"):"login")} style={{border:0,background:"transparent",color:"#5b55d9",fontWeight:750,cursor:"pointer"}}>{mode==="login"?"Create account":"Log in"}</button></div>
        </>}
        <div style={{marginTop:25,paddingTop:16,borderTop:"1px solid #edf0f5",fontSize:11,lineHeight:1.5,color:"#98a2b3",textAlign:"center"}}>Accounts, projects and files are securely managed with Supabase Auth, Database and Storage.</div>
      </div>
    </section>
    <style>{`@media(max-width:800px){.px-login-layout{grid-template-columns:1fr!important}}`}</style>
  </div>;
}

function PageHeading({eyebrow,title,subtitle,action}) { return <div className="page-heading"><div><div className="eyebrow">{eyebrow}</div><h1>{title}</h1><p>{subtitle}</p></div>{action}</div>; }
function Overview({role,user,projects,go,setSelected,openUpload}) {
  const [period,setPeriod]=useState("This semester");
  return <><PageHeading eyebrow="YOUR WORKSPACE" title={`Good morning, ${user.name.split(" ")[0]} 👋`} subtitle={role==="Student"?"Discover ideas, share your work, and learn from projects across campus.":"Explore student innovation and help teams move their ideas forward."} action={role==="Student"?<button className="btn primary" onClick={openUpload}><Plus size={17}/> Upload project</button>:<button className="btn secondary" onClick={()=>go("Explore Projects")}><Compass size={17}/> Explore projects</button>}/>
    <div className="welcome-banner"><div className="welcome-copy"><div className="banner-kicker"><Sparkles size={14}/> YOUR CAMPUS, YOUR IDEAS</div><h2>Great projects start with<br/><em>shared knowledge.</em></h2><p>Explore what your peers are building. Find inspiration, discover references, and make your next idea even better.</p><button className="banner-btn" onClick={()=>go("Explore Projects")}>Explore the repository <ArrowUpRight size={16}/></button></div><div className="banner-art"><div className="art-orbit orbit-one"/><div className="art-orbit orbit-two"/><div className="art-core"><Compass size={50}/></div><div className="float-card fc-one"><FileText size={17}/><span>Project reports</span><b>↗</b></div><div className="float-card fc-two"><Users size={17}/><span>Team projects</span><b>✦</b></div><div className="float-card fc-three"><Sparkles size={17}/><span>New ideas</span><b>+</b></div></div></div>
    <div className="section-row"><div><h3>Workspace overview</h3><p>A quick look at the project community</p></div><select className="period-select" value={period} onChange={e=>setPeriod(e.target.value)}><option>This semester</option><option>This academic year</option><option>All time</option></select></div>
    <div className="stats-grid"><Stat icon={FolderKanban} label="Total projects" value={projects.length} trend="+12%" tone="purple"/><Stat icon={Users} label="Project teams" value="24" trend="+8%" tone="green"/><Stat icon={BookOpen} label="Domains covered" value="08" trend="+2" tone="orange"/><Stat icon={Building2} label="Departments" value="06" trend="Across campus" tone="blue"/></div>
    <div className="section-row recent-head"><div><h3>{role==="Student"?"Recently explored projects":"Recently added projects"}</h3><p>Fresh ideas from across the engineering community</p></div><button className="text-btn" onClick={()=>go("Explore Projects")}>View all projects <ArrowUpRight size={15}/></button></div>
    <div className="project-grid">{projects.slice(0,3).map(p=><ProjectCard key={p.id} p={p} onClick={()=>setSelected(p)}/>)}</div>{projects.length===0&&<div className="empty-state"><FolderKanban size={34}/><b>No projects have been uploaded yet</b><p>Student submissions will appear here after they are saved.</p></div>}
    <div className="bottom-note"><div className="note-icon"><Sparkles size={18}/></div><div><b>Make your work part of the community</b><p>Document your project clearly so the next team can learn from your journey.</p></div><button className="text-btn" onClick={openUpload}>Share a project <ArrowUpRight size={15}/></button></div>
  </>;
}
function Stat({icon:Icon,label,value,trend,tone}) { return <div className="stat-card"><div className={`stat-icon ${tone}`}><Icon size={19}/></div><div className="stat-label">{label}</div><div className="stat-bottom"><b>{value}</b><span>{trend}</span></div></div>; }
function ProjectCard({p,onClick}) { return <article className="project-card"><div className={`project-cover ${p.color}`}><span className="cover-symbol">{p.icon}</span><span className="cover-domain">{p.domain}</span><button className="cover-open" onClick={onClick}><ArrowUpRight size={17}/></button><div className="cover-lines"/></div><div className="project-card-body"><div className="project-meta"><span>{p.department}</span><span>•</span><span>{p.year}</span></div><h4>{p.title}</h4><p>{p.description}</p><div className="tag-row">{p.tech.slice(0,3).map(t=><span className="tag" key={t}>{t}</span>)}</div><div className="project-card-footer"><div className="team-mini"><div className="tiny-avatar">{p.team.slice(0,1)}</div><span>{p.team}</span></div><span className="time-label"><Clock3 size={13}/>{p.date}</span></div></div></article>; }
function Explore({projects,query,setQuery,domain,setDomain,year,setYear,setSelected,saved,setSaved}) { return <><PageHeading eyebrow="PROJECT DIRECTORY" title="Explore projects" subtitle="Discover engineering work, explore new domains, and find inspiration for your next idea." action={<div className="result-count"><b>{projects.length}</b> projects found</div>}/><div className="explore-tools"><div className="large-search"><Search size={19}/><input placeholder="Search by title, keyword, technology or domain..." value={query} onChange={e=>setQuery(e.target.value)}/>{query&&<button onClick={()=>setQuery("")}><X size={16}/></button>}</div><div className="filter-row"><div className="filter-label"><SlidersHorizontal size={16}/> FILTER BY</div><select value={domain} onChange={e=>setDomain(e.target.value)}><option>All domains</option>{["Web Development","AI & Machine Learning","IoT & Embedded","Data Science","Environment","Cybersecurity"].map(x=><option>{x}</option>)}</select><select value={year} onChange={e=>setYear(e.target.value)}><option>All years</option>{["2025–26","2024–25","2023–24"].map(x=><option>{x}</option>)}</select><button className="clear-filters" onClick={()=>{setDomain("All domains");setYear("All years");setQuery("");}}>Clear filters</button></div></div><div className="explore-results"><div className="section-row"><div><h3>All projects</h3><p>Browse the engineering project repository</p></div><span className="sort-label">Sorted by: <b>Recently added</b></span></div>{projects.length?<div className="project-grid">{projects.map(p=><ProjectCard key={p.id} p={p} onClick={()=>setSelected(p)}/>)}</div>:<div className="empty-state"><SearchX size={34}/><b>No projects found</b><p>Try another keyword or clear your filters.</p></div>}</div></>; }
function MyProjects({projects,setSelected,openUpload,role}) { const [tab,setTab]=useState("All projects");const shown=role==="Faculty"?projects:projects.filter(p=>p.ownerUid===currentUserId.current);return <><PageHeading eyebrow={role==="Faculty"?"FACULTY WORKSPACE":"YOUR CONTRIBUTIONS"} title={role==="Faculty"?"Student projects":"My projects"} subtitle={role==="Faculty"?"Explore project submissions from student teams.":"Keep track of the projects you have shared with the community."} action={role==="Student"?<button className="btn primary" onClick={openUpload}><Plus size={17}/> New project</button>:null}/><div className="tab-row">{["All projects","Published","Drafts"].map(t=><button className={tab===t?"selected":""} onClick={()=>setTab(t)}>{t}</button>)}</div><div className="table-card"><div className="table-head"><span>PROJECT</span><span>DOMAIN</span><span>ACADEMIC YEAR</span><span>STATUS</span><span>ACTION</span></div>{shown.filter(p=>tab==="All projects"||(tab==="Drafts"?p.status==="Draft":p.status==="Published")).map(p=><div className="table-row" key={p.id}><div className="table-project"><div className={`table-icon ${p.color}`}>{p.icon}</div><div><b>{p.title}</b><small>{p.team} · {p.members} members</small></div></div><span>{p.domain}</span><span>{p.year}</span><span><i className={`status-dot ${p.status==="Draft"?"draft":""}`}/>{p.status}</span><button className="row-action" onClick={()=>setSelected(p)}>View <ArrowUpRight size={14}/></button></div>)}</div>{shown.length===0&&<div className="empty-state">{role==="Faculty"?"No student projects have been submitted yet.":"You have not uploaded any projects yet. Upload your first project to get started."}</div>}</>; }
function Guidance({projects,setSelected}) { return <><PageHeading eyebrow="FACULTY TOOLS" title="Student guidance" subtitle="Review project ideas and help teams find useful references."/><div className="guidance-banner"><div><span className="banner-kicker"><BookOpen size={14}/> FACULTY RESOURCE</span><h2>Guide the next generation<br/>of engineering ideas.</h2><p>Explore student work, identify related projects, and share constructive guidance.</p></div><div className="guidance-illustration"><GraduationCap size={70}/></div></div><div className="section-row"><div><h3>Projects to explore</h3><p>Open a project to review its information</p></div></div><div className="project-grid">{projects.slice(0,6).map(p=><ProjectCard p={p} onClick={()=>setSelected(p)}/>)}</div></>; }
function Profile({user,setUser,role,toast}) { const [draft,setDraft]=useState(user); const [saving,setSaving]=useState(false); return <><PageHeading eyebrow="ACCOUNT SETTINGS" title="My profile" subtitle="Manage your personal and academic information."/><div className="profile-layout"><div className="profile-card"><div className="profile-cover"/><div className="profile-avatar">{user.name.split(" ").map(x=>x[0]).join("").slice(0,2)}</div><h3>{user.name}</h3><p>{user.email}</p><span className="profile-role">{role} account</span><div className="profile-divider"/><div className="profile-info"><span><Building2 size={15}/> {user.department}</span>{user.usn&&<span><GraduationCap size={15}/> {user.usn}</span>}</div></div><form className="edit-profile" onSubmit={async e=>{e.preventDefault();setSaving(true);const {data:{user:authUser}}=await supabase.auth.getUser();const {error}=await supabase.from("profiles").update({full_name:draft.name.trim(),department:draft.department.trim()||null}).eq("id",authUser.id);setSaving(false);if(error){toast(error.message);return;}setUser({...draft,email:user.email,usn:user.usn});toast("Profile updated successfully.");}}><div className="section-row"><div><h3>Personal information</h3><p>Update your personal and academic information</p></div></div><div className="field"><label>Full name</label><input required value={draft.name} onChange={e=>setDraft({...draft,name:e.target.value})}/></div><div className="field"><label>Email address</label><input value={draft.email} disabled/></div><div className="field"><label>Department</label><input value={draft.department} onChange={e=>setDraft({...draft,department:e.target.value})}/></div>{role==="Student"&&<div className="field"><label>USN</label><input value={draft.usn||""} disabled/></div>}<button className="btn primary" disabled={saving}>{saving?"Saving...":"Save changes"}</button></form></div></>; }
function ProjectDetail({project:p,onClose,saved,setSaved,toast}) { const isSaved=saved.includes(p.id);return <Modal title="Project overview" subtitle="Explore project details and available resources." onClose={onClose} wide><div className="detail-top"><div className={`detail-art ${p.color}`}><span>{p.icon}</span></div><div className="detail-main"><div className="eyebrow">{p.domain} · {p.year}</div><h2>{p.title}</h2><p>{p.description}</p><div className="detail-byline"><span className="tiny-avatar">{p.team.slice(0,1)}</span><b>{p.team}</b><span>·</span><span>{p.members} team members</span></div></div></div><div className="detail-facts"><div><small>DEPARTMENT</small><b>{p.department}</b></div><div><small>SEMESTER</small><b>{p.semester}</b></div><div><small>STATUS</small><b><i className="status-dot"/> {p.status}</b></div></div><div className="detail-section"><h3>Technologies used</h3><div className="tag-row">{p.tech.map(t=><span className="tag">{t}</span>)}</div></div><div className="detail-section"><h3>Project resources</h3><div className="resource-list">{(p.files||[]).length ? p.files.map((file,index)=><div key={index}><FileText/><span><b>{file.name}</b><small>{file.contentType || "Project file"}</small></span><a href={file.url} target="_blank" rel="noreferrer" className="row-action"><Download size={15}/> Download</a></div>) : <p>No project files were attached.</p>}</div></div><div className="modal-actions"><button className="btn secondary" onClick={()=>{setSaved(isSaved?saved.filter(x=>x!==p.id):[...saved,p.id]);toast(isSaved?"Removed from saved projects.":"Project saved.");}}><Bookmark size={16}/>{isSaved?"Saved":"Save project"}</button><button className="btn primary" onClick={()=>toast("Contact and download features can be connected in a later phase.")}>Connect with team <ArrowUpRight size={16}/></button></div></Modal>; }
function Modal({title,subtitle,onClose,children,wide}) { return <div className="modal-backdrop" onMouseDown={e=>{if(e.target===e.currentTarget)onClose();}}><div className={`modal ${wide?"modal-wide":""}`}><div className="modal-header"><div><h2>{title}</h2><p>{subtitle}</p></div><button className="icon-btn" onClick={onClose}><X size={19}/></button></div>{children}</div></div>; }

export default App;
