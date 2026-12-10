import { useEffect, useState, type FormEvent } from "react";
import { ArrowRight, CheckCircle2, Eye, EyeOff, LoaderCircle, LockKeyhole, Mail, ShieldCheck, UserRound, LogOut, LayoutDashboard, History, BookOpen, Settings } from "lucide-react";

export type UserProfile = {
  id: string;
  email: string;
  displayName: string;
  emailVerified: boolean;
};
type AuthResponse = { success?: boolean; authenticated?: boolean; role?: "admin" | "user"; redirectTo?: string; user?: UserProfile; error?: string };
type SessionResponse = { authenticated?: boolean; role?: "admin" | "user"; redirectTo?: string; user?: UserProfile; error?: string };

function navigate(path: string) {
  if (window.location.pathname !== path) {
    window.history.pushState({}, "", path);
    window.dispatchEvent(new PopStateEvent("popstate"));
  }
  window.scrollTo({ top: 0, behavior: "smooth" });
}

export function UserAuthPage({ mode, onAuthenticated }: { mode: "login" | "register"; onAuthenticated: (user: UserProfile | null) => void }) {
  const [displayName, setDisplayName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const isRegister = mode === "register";

  useEffect(() => {
    let active = true;
    fetch("/api/auth/session", { credentials: "same-origin", headers: { Accept: "application/json" } })
      .then(async response => {
        const data = await response.json() as SessionResponse;
        if (active && response.ok && data.authenticated) {
          if (data.role === "admin") { onAuthenticated(null); navigate("/admin"); }
          else if (data.user) { onAuthenticated(data.user); navigate("/dashboard"); }
        }
      })
      .catch(() => undefined);
    return () => { active = false; };
  }, [onAuthenticated]);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (busy) return;
    setError("");
    if (isRegister && password !== confirmation) {
      setError("Your passwords do not match.");
      return;
    }
    if (password.length < 12) {
      setError("Use at least 12 characters for a stronger password.");
      return;
    }
    setBusy(true);
    try {
      const response = await fetch(isRegister ? "/api/auth/register" : "/api/auth/login", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify(isRegister ? { displayName, email, password } : { email, password })
      });
      const data = await response.json() as AuthResponse;
      if (!response.ok || !data.authenticated) throw new Error(data.error || "We could not complete your request.");
      setPassword("");
      setConfirmation("");
      if (data.role === "admin") {
        onAuthenticated(null);
        navigate("/admin");
        return;
      }
      if (!data.user) throw new Error("Your account profile could not be loaded.");
      onAuthenticated(data.user);
      navigate("/dashboard");
    } catch (e) {
      setError(e instanceof Error ? e.message : "We could not complete your request. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  return <section className="auth-page">
    <div className="auth-intro">
      <span className="kicker">SCAMGUARD TZ / YOUR SAFE SPACE</span>
      <div className="auth-emblem"><ShieldCheck size={34}/></div>
      <h1>{isRegister ? <>Create your<br/><em>safer digital life.</em></> : <>Welcome<br/><em>back.</em></>}</h1>
      <p>{isRegister ? "Create a free account to build your personal space as SCAMGUARD TZ grows." : "Sign in to continue to your SCAMGUARD TZ account."}</p>
      <div className="auth-benefits">
        <span><CheckCircle2 size={15}/> One account for your workspace</span>
        <span><CheckCircle2 size={15}/> Private, secure sign-in</span>
        <span><CheckCircle2 size={15}/> Built for everyday digital safety</span>
      </div>
      <div className="auth-side-note"><LockKeyhole size={15}/> We will never ask for your mobile-money PIN, password or OTP.</div>
    </div>
    <div className="auth-form-wrap">
      <form className="auth-card" onSubmit={submit}>
        <div className="auth-card-head">
          <span className="kicker">{isRegister ? "GET STARTED" : "ACCOUNT ACCESS"}</span>
          <h2>{isRegister ? "Create your account" : "Sign in to your account"}</h2>
          <p>{isRegister ? "It takes less than a minute to get started." : "Enter the email and password linked to your account."}</p>
        </div>
        {isRegister && <label className="auth-field"><span>Full name</span><div className="auth-input-wrap"><UserRound size={17}/><input autoComplete="name" value={displayName} onChange={e=>setDisplayName(e.target.value)} placeholder="Your name" minLength={2} maxLength={80} required/></div></label>}
        <label className="auth-field"><span>Email address</span><div className="auth-input-wrap"><Mail size={17}/><input type="email" autoComplete="email" value={email} onChange={e=>setEmail(e.target.value)} placeholder="you@example.com" maxLength={254} required/></div></label>
        <label className="auth-field"><span>Password</span><div className="auth-input-wrap"><LockKeyhole size={17}/><input type={showPassword ? "text" : "password"} autoComplete={isRegister ? "new-password" : "current-password"} value={password} onChange={e=>setPassword(e.target.value)} placeholder={isRegister ? "At least 12 characters" : "Enter your password"} minLength={isRegister ? 12 : 1} maxLength={128} required/><button className="password-toggle" type="button" aria-label={showPassword ? "Hide password" : "Show password"} onClick={()=>setShowPassword(!showPassword)}>{showPassword?<EyeOff size={16}/>:<Eye size={16}/>}</button></div></label>
        {isRegister && <label className="auth-field"><span>Confirm password</span><div className="auth-input-wrap"><LockKeyhole size={17}/><input type={showPassword ? "text" : "password"} autoComplete="new-password" value={confirmation} onChange={e=>setConfirmation(e.target.value)} placeholder="Enter your password again" minLength={12} maxLength={128} required/></div></label>}
        {isRegister && <p className="auth-hint">Use 12–128 characters. A unique passphrase is easier to remember and harder to guess.</p>}
        {error && <div className="auth-alert" role="alert">{error}</div>}
        <button className="primary-btn auth-submit" type="submit" disabled={busy || !email.trim() || password.length < (isRegister ? 12 : 1) || (isRegister && (!displayName.trim() || !confirmation))}>{busy?<LoaderCircle className="spin" size={17}/>:<ArrowRight size={17}/>} {busy ? (isRegister ? "Creating account…" : "Signing in…") : (isRegister ? "Create account" : "Sign in securely")}</button>
        <div className="auth-switch">{isRegister ? "Already have an account?" : "New to SCAMGUARD TZ?"} <a href={isRegister ? "/login" : "/register"} onClick={e=>{e.preventDefault();navigate(isRegister?"/login":"/register");}}>{isRegister ? "Sign in" : "Create an account"}</a></div>
        <p className="auth-legal">By continuing, you agree to use SCAMGUARD TZ responsibly. Do not submit other people's private information.</p>
      </form>
    </div>
  </section>;
}

export function UserDashboard({ user: initialUser, onSignedOut }: { user: UserProfile | null; onSignedOut: () => void }) {
  const [user, setUser] = useState<UserProfile | null>(initialUser);
  const [loading, setLoading] = useState(!initialUser);
  const [error, setError] = useState("");
  const [signingOut, setSigningOut] = useState(false);

  useEffect(() => {
    let active = true;
    fetch("/api/auth/session", { credentials: "same-origin", headers: { Accept: "application/json" } })
      .then(async response => {
        const data = await response.json() as SessionResponse;
        if (!response.ok) throw new Error(data.error || "Your account session could not be checked.");
        if (!active) return;
        if (!data.authenticated || !data.user) { onSignedOut(); navigate("/login"); return; }
        setUser(data.user);
      })
      .catch(e => { if (active) { setError(e instanceof Error ? e.message : "Account service is unavailable."); setUser(null); onSignedOut(); } })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [onSignedOut]);

  const signOut = async () => {
    if (signingOut) return;
    setSigningOut(true);
    setError("");
    try {
      const response = await fetch("/api/auth/logout", { method: "DELETE", credentials: "same-origin", headers: { Accept: "application/json" } });
      const data = await response.json() as { authenticated?: boolean; error?: string };
      if (!response.ok) throw new Error(data.error || "Could not sign out safely.");
      onSignedOut();
      navigate("/login");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not sign out safely.");
    } finally {
      setSigningOut(false);
    }
  };

  if (loading) return <section className="auth-loading"><LoaderCircle className="spin"/><span>Checking your account…</span></section>;
  if (!user) return <section className="auth-card"><h2>Account session unavailable</h2><p>{error || "Please sign in again."}</p><a href="/login" onClick={e=>{e.preventDefault();navigate("/login");}}>Go to sign in</a></section>;

  return <section className="account-page">
    <div className="account-heading"><div><span className="kicker">PERSONAL WORKSPACE</span><h1>Welcome, {user.displayName.split(" ")[0]}.</h1><p>Your SCAMGUARD TZ account and digital-safety workspace.</p></div><button className="secondary-btn" onClick={()=>void signOut()} disabled={signingOut}>{signingOut?<LoaderCircle className="spin" size={15}/>:<LogOut size={15}/>} Sign out</button></div>
    {error && <div className="auth-alert" role="alert">{error}</div>}
    <div className="account-profile panel"><div className="account-avatar"><UserRound size={24}/></div><div><span className="kicker">ACCOUNT PROFILE</span><h2>{user.displayName}</h2><p>{user.email}</p><span className={user.emailVerified ? "account-status verified" : "account-status"}>{user.emailVerified ? "Email verified" : "Email not verified"}</span>{!user.emailVerified && <p className="auth-legal account-verification-note">Email verification is not enabled yet. Your account is active, but this address has not been verified.</p>}</div></div>
    <div className="account-grid">
      <article className="module-card"><LayoutDashboard/><h3>Overview</h3><p>Your account is active. Additional workspace features are being prepared.</p></article>
      <article className="module-card"><History/><h3>Scan history</h3><p>Personal scan history is not enabled yet. No scan records are being invented or displayed.</p></article>
      <article className="module-card"><BookOpen/><h3>Learning progress</h3><p>Learning progress will appear here when lesson tracking is connected.</p></article>
      <article className="module-card"><Settings/><h3>Account settings</h3><p>Profile and password management will be added in a later release.</p></article>
    </div>
    <p className="auth-legal">Your account is separate from administrator access. It cannot approve reports, publish threats or access moderation tools.</p>
  </section>;
}
