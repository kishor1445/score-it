import { useState, useEffect } from "react";
import { invoke } from "@tauri-apps/api/core";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { listen } from "@tauri-apps/api/event";
import "./App.css";

const appWindow = getCurrentWindow();

interface UserSession {
  id: string;
  email: string;
  name: string;
  role: string;
  is_temp_password: boolean;
  university_id?: string | null;
  assigned_classes?: string[] | null;
  class_role?: string | null;
}

interface Exam {
  id?: string;
  _id: string;
  title: string;
  description: string;
  schedule_time: string;
  duration_minutes: number;
  department: string;
  target_class: string;
  status: string;
  sections: Array<{
    title: string;
    type: "mcq" | "short_answer" | "descriptive";
    marks_per_question: number;
    questions: Array<{
      question_id: string;
      text: string;
      options?: string[] | null;
      correct_answer: string;
    }>;
  }>;
}

const BACKEND_BASE = "http://localhost:8000/api";

function App() {
  // Authentication & Session States
  const [user, setUser] = useState<UserSession | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  // Login Input Forms
  const [emailInput, setEmailInput] = useState("");
  const [passwordInput, setPasswordInput] = useState("");

  // Device Fingerprint States
  const [macAddress, setMacAddress] = useState<string | null>(null);
  const [systemInfo, setSystemInfo] = useState<any | null>(null);
  const [appHash, setAppHash] = useState<string | null>(null);
  const [deviceStatus, setDeviceStatus] = useState<"pending" | "approved" | "revoked" | null>(null);

  // Exam Selection & Taking States
  const [exams, setExams] = useState<Exam[]>([]);
  const [activeExam, setActiveExam] = useState<Exam | null>(null);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [searchExamInput, setSearchExamInput] = useState(""); // paste manual exam link/ID
  const [submittedExamIds, setSubmittedExamIds] = useState<string[]>([]);
  
  // Real-time Proctor Logging & lockdowns
  const [proctorLogs, setProctorLogs] = useState<string[]>([]);
  const [blockingApp, setBlockingApp] = useState<string | null>(null);
  const [focusLostFlash, setFocusLostFlash] = useState(false);
  const [istTime, setIstTime] = useState("");
  const [countdownSeconds, setCountdownSeconds] = useState(0);

  // Logger Helper
  const addProctorLog = (msg: string) => {
    const time = new Date().toLocaleTimeString("en-IN", { timeZone: "Asia/Kolkata" });
    setProctorLogs(prev => [`[${time}] ${msg}`, ...prev.slice(0, 49)]);
  };

  // 1. Live IST Clock Ticker
  useEffect(() => {
    const updateTime = () => {
      const date = new Date();
      setIstTime(date.toLocaleString("en-IN", {
        timeZone: "Asia/Kolkata",
        hour: "numeric",
        minute: "2-digit",
        second: "2-digit",
        hour12: true
      }) + " (IST)");
    };
    updateTime();
    const interval = setInterval(updateTime, 1000);
    return () => clearInterval(interval);
  }, []);

  // 2. Hardware Fingerprint retrieval on startup
  useEffect(() => {
    const loadFingerprint = async () => {
      try {
        const fingerprint: any = await invoke("get_device_fingerprint");
        const hash: string = await invoke("get_app_integrity_hash");
        
        setMacAddress(fingerprint.mac_address);
        setSystemInfo(fingerprint.system_info);
        setAppHash(hash);
        
        addProctorLog(`[SYS] Fingerprint compiled. MAC: ${fingerprint.mac_address}`);
        addProctorLog(`[INTEGRITY] SHA256 executable hash: ${hash.slice(0, 16)}...`);
      } catch (err) {
        addProctorLog("[ERROR] Failed to compile secure device fingerprints.");
      }
    };
    loadFingerprint();
  }, []);

  // 3. Automatic Deep Link Parsing (if launched with custom URI score-it://token=...)
  useEffect(() => {
    // In local development, check location hash or arguments if passed
    const handleDeepLink = () => {
      const search = window.location.search || window.location.hash;
      if (search.includes("token=")) {
        const matched = search.match(/token=authorized-exam-token-([a-f\d]{24})/i);
        if (matched && matched[1]) {
          setSearchExamInput(matched[1]);
          addProctorLog(`[DEEP-LINK] Successfully parsed deep link target exam ID: ${matched[1]}`);
        }
      }
    };
    handleDeepLink();
    window.addEventListener("hashchange", handleDeepLink);
    return () => window.removeEventListener("hashchange", handleDeepLink);
  }, []);

  // 4. Polling Device Verification Status
  useEffect(() => {
    if (!token || deviceStatus !== "pending") return;

    const pollStatus = async () => {
      try {
        const res = await fetch(`${BACKEND_BASE}/devices/my-status`, {
          headers: { "Authorization": `Bearer ${token}` }
        });
        if (res.ok) {
          const deviceList = await res.json();
          const match = deviceList.find((d: any) => d.mac_address === macAddress);
          if (match) {
            setDeviceStatus(match.status);
            if (match.status === "approved") {
              addProctorLog("[SECURE] Proctor Device Approval VERIFIED. Access unlocked.");
              fetchExams(token);
            } else if (match.status === "revoked") {
              addProctorLog("[CRITICAL] Device status revoked. Contact administrator.");
            }
          }
        }
      } catch (err) {
        console.error("Device status polling failed", err);
      }
    };

    const interval = setInterval(pollStatus, 3000);
    return () => clearInterval(interval);
  }, [token, deviceStatus, macAddress]);

  // 5. Background Blacklisted Process Scanner (Every 3 seconds)
  useEffect(() => {
    if (!activeExam) {
      setBlockingApp(null);
      return;
    }

    const checkProhibited = async () => {
      try {
        const detected: string[] = await invoke("scan_prohibited_processes");
        if (detected.length > 0) {
          setBlockingApp(detected[0]);
          addProctorLog(`[PROCTOR ALERT] Blacklisted app detected: ${detected.join(", ")}. EXAM INTERFACE FROZEN.`);
        } else {
          setBlockingApp(null);
        }
      } catch (err) {
        console.error("Process scanner crashed", err);
      }
    };

    checkProhibited();
    const interval = setInterval(checkProhibited, 3000);
    return () => clearInterval(interval);
  }, [activeExam]);

  // 6. Window Focus Lock Loop (Enforces visual locks, prevents blur by focusing immediately)
  useEffect(() => {
    if (!activeExam) return;

    const handleBlur = () => {
      // Snatch focus back immediately to close popups and keep the student locked in
      appWindow.setFocus().catch(console.error);
      addProctorLog("[PROCTOR] Window focus loss prevented! Secure client re-focused.");
      setFocusLostFlash(true);
      setTimeout(() => setFocusLostFlash(false), 800);
    };

    window.addEventListener("blur", handleBlur);
    return () => window.removeEventListener("blur", handleBlur);
  }, [activeExam]);

  // 6b. Listen to Rust low-level key intercepted events
  useEffect(() => {
    if (!activeExam) return;
    let unlisten: (() => void) | null = null;
    
    const setupListener = async () => {
      unlisten = await listen<any>("key-intercepted", (event) => {
        const { key, wparam, blocked } = event.payload;
        addProctorLog(`[KEY-INTERCEPT] Captured keycode: ${key} (wparam: ${wparam}) | Blocked: ${blocked ? "YES ( Absorbed C-L )" : "NO"}`);
      });
    };

    setupListener();
    return () => {
      if (unlisten) unlisten();
    };
  }, [activeExam]);

  // 7. Exam Ticking Countdown Timer (Auto-submits on 0)
  useEffect(() => {
    if (!activeExam || countdownSeconds <= 0) return;

    const timer = setInterval(() => {
      setCountdownSeconds(prev => {
        if (prev <= 1) {
          clearInterval(timer);
          addProctorLog("[TIMER] Exam duration reached. Auto-submitting session answers.");
          triggerExamSubmit(true);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(timer);
  }, [activeExam, countdownSeconds]);

  // --- API SERVICE INTERACTIONS ---

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setLoading(true);

    try {
      const formData = new URLSearchParams();
      formData.append("username", emailInput);
      formData.append("password", passwordInput);

      const res = await fetch(`${BACKEND_BASE}/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: formData,
      });

      if (!res.ok) {
        const errorData = await res.json().catch(() => ({}));
        throw new Error(errorData.detail || "Invalid student credentials.");
      }

      const session = await res.json();
      if (session.user.role !== "student") {
        throw new Error("Access Denied: Tauri client app is strictly reserved for examinee students.");
      }

      setToken(session.access_token);
      setUser(session.user);
      addProctorLog(`[AUTH] Student authenticated successfully: ${session.user.name}`);
      
      // Attempt device proctor registration
      await registerDeviceProctor(session.access_token);

    } catch (err: any) {
      setErrorMessage(err.message || "Authentication failed.");
    } finally {
      setLoading(false);
    }
  };

  const registerDeviceProctor = async (sessionToken: string) => {
    if (!macAddress || !systemInfo || !appHash) {
      addProctorLog("[ERROR] Secure telemetry fingerprinting not complete. Retrying...");
      return;
    }

    try {
      const res = await fetch(`${BACKEND_BASE}/devices/register`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${sessionToken}`
        },
        body: JSON.stringify({
          mac_address: macAddress,
          system_info: {
            os: systemInfo.os,
            cpu: systemInfo.cpu,
            ram_gb: systemInfo.ram_gb,
            hostname: systemInfo.hostname
          },
          app_hash: appHash
        })
      });

      if (!res.ok) {
        const errorData = await res.json().catch(() => ({}));
        throw new Error(errorData.detail || "Device registry failed.");
      }

      const deviceData = await res.json();
      setDeviceStatus(deviceData.status);

      if (deviceData.status === "approved") {
        addProctorLog("[SECURE] Proctor Device Approval VERIFIED. Access unlocked.");
        fetchExams(sessionToken);
      } else {
        addProctorLog("[SYS] Awaiting proctored app device approval from staff dashboard...");
      }
    } catch (err: any) {
      setErrorMessage(err.message || "Failed to register proctoring fingerprint.");
    }
  };

  const fetchExams = async (sessionToken: string) => {
    try {
      const res = await fetch(`${BACKEND_BASE}/exams`, {
        headers: { "Authorization": `Bearer ${sessionToken}` }
      });
      if (res.ok) {
        const data = await res.json();
        // Students only see active or published proctored exams
        setExams(data.filter((e: any) => e.status === "active" || e.status === "published"));
      }

      // Fetch student's own completed submissions to prevent re-entry
      const subRes = await fetch(`${BACKEND_BASE}/submissions/my`, {
        headers: { "Authorization": `Bearer ${sessionToken}` }
      });
      if (subRes.ok) {
        const subData = await subRes.json();
        const ids = subData.map((sub: any) => sub.exam_id);
        setSubmittedExamIds(ids);
      }
    } catch (err) {
      addProctorLog("[ERROR] Failed to fetch active scheduled examinations.");
    }
  };

  const startProctoredExam = async (exam: Exam) => {
    setErrorMessage(null);
    setSuccessMessage(null);

    // Prevent entering secure proctoring if already submitted/attended
    if (submittedExamIds.includes(exam._id)) {
      setErrorMessage("Access Denied: You have already submitted answers for this examination.");
      return;
    }

    try {
      // 1. Force visual Fullscreen & Always On Top
      await appWindow.setFullscreen(true);
      await appWindow.setAlwaysOnTop(true);

      // 2. Trigger multi-layer OS lockdown on Rust side
      // This now: installs keyboard hook on dedicated thread, hides taskbar,
      // sets NoWinKeys registry policy
      const lockdownReport: string = await invoke("enable_proctoring_hooks");
      addProctorLog(`[SECURE] Lockdown engaged: ${lockdownReport}`);

      // Query diagnostics status
      const diag: string = await invoke("get_hook_diagnostic_status");
      addProctorLog(`[DIAGNOSTICS] ${diag}`);

      setActiveExam(exam);
      setAnswers({});
      setCountdownSeconds(exam.duration_minutes * 60);
      addProctorLog(`[EXAM START] Sitting examination: "${exam.title}" in full-screen lockdown.`);

    } catch (err: any) {
      setErrorMessage(`Lockdown activation failure: ${err.message || String(err)}. Aborting.`);
      // Recovery
      await appWindow.setFullscreen(false);
      await appWindow.setAlwaysOnTop(false);
      try { await invoke("disable_proctoring_hooks"); } catch (_) {}
    }
  };

  const triggerExamSubmit = async (isAuto = false) => {
    if (!activeExam || !token) return;
    setLoading(true);

    try {
      const formattedAnswers = Object.entries(answers).map(([q_id, ans]) => ({
        question_id: q_id,
        student_answer: ans
      }));

      // Post submissions
      const res = await fetch(`${BACKEND_BASE}/submissions`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${token}`
        },
        body: JSON.stringify({
          exam_id: activeExam._id,
          answers: formattedAnswers
        })
      });

      if (!res.ok) {
        const errorData = await res.json().catch(() => ({}));
        throw new Error(errorData.detail || "Submission failed.");
      }

      setSuccessMessage(
        isAuto 
          ? "Exam time expired. Answers successfully auto-submitted!"
          : "Examination successfully submitted! AI Agents consensus evaluation has started."
      );

      // Clean release ALL lockdown layers & restore windows
      await appWindow.setFullscreen(false);
      await appWindow.setAlwaysOnTop(false);
      const releaseReport: string = await invoke("disable_proctoring_hooks");
      addProctorLog(`[SECURE] Lockdown released: ${releaseReport}`);
      
      // Update submitted IDs immediately to reflect status in UI
      setSubmittedExamIds(prev => [...prev, activeExam._id]);
      
      setActiveExam(null);
      setAnswers({});
      fetchExams(token);

    } catch (err: any) {
      setErrorMessage(err.message || "Failed to submit answers.");
    } finally {
      setLoading(false);
    }
  };

  const handleAbort = async () => {
    if (!confirm("Are you sure you want to ABORT this proctored exam? Your answers will be lost and a lockdown evasion penalty may be logged!")) return;
    
    try {
      await appWindow.setFullscreen(false);
      await appWindow.setAlwaysOnTop(false);
      const releaseReport: string = await invoke("disable_proctoring_hooks");
      addProctorLog(`[WARNING] Proctoring session aborted by student. ${releaseReport}`);
      setActiveExam(null);
      setAnswers({});
    } catch (err) {
      console.error("Abort hooks release failed", err);
    }
  };

  // --- RENDERS ---

  return (
    <div style={{ minHeight: "100vh", display: "flex", flexDirection: "column" }}>
      <div className="mesh-bg"></div>

      {/* Flashing Focus Blur Alarm Overlay */}
      {focusLostFlash && <div className="focus-alert-overlay"></div>}

      {/* Prohibited Background App Blocker Screen */}
      {blockingApp && (
        <div className="proctor-blocker">
          <div className="blocker-content">
            <div className="alert-pulse-circle">⚠️</div>
            <h2 style={{ color: "#ef4444", fontWeight: 800, fontSize: "1.5rem", marginBottom: "1rem" }}>
              PROHIBITED BACKGROUND APP RUNNING
            </h2>
            <p style={{ color: "#d1d5db", fontSize: "0.95rem", marginBottom: "1.5rem", lineHeight: "1.6" }}>
              The secure client has detected active prohibited app: <code style={{ color: "#f43f5e", background: "rgba(244,63,94,0.1)", padding: "2px 6px", borderRadius: "4px" }}>{blockingApp}</code>.<br/>
              To prevent exam compromise, your proctor session is **FROZEN**. Close this application entirely to unfreeze the interface.
            </p>
            <span className="badge badge-danger" style={{ padding: "0.5rem 1rem", fontSize: "0.75rem" }}>
              🚫 Input Frozen
            </span>
          </div>
        </div>
      )}

      {/* Secure Logging Ticker Header Console (Displays if logged in or taking exam) */}
      {(user || activeExam) && (
        <header className="header-console">
          <div style={{ display: "flex", alignItems: "center", gap: "20px" }}>
            <span style={{ fontWeight: 800, color: "#fff", letterSpacing: "1px" }}>
              SCORE IT <span style={{ color: "#8b5cf6" }}>SECURE CLIENT</span>
            </span>
            {activeExam && (
              <span className="proctor-heartbeat">
                <span className="heartbeat-dot"></span> PROCTOR ACTIVE | SECURE ENVIRONMENT
              </span>
            )}
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: "20px" }}>
            {activeExam ? (
              <span style={{ color: "#ef4444", fontWeight: 700 }}>
                ⏳ COUNTDOWN: {Math.floor(countdownSeconds / 60)}m {countdownSeconds % 60}s
              </span>
            ) : (
              <span style={{ color: "#a78bfa" }}>
                🛡️ telemetries active | Integrity check verified
              </span>
            )}
            <span>{istTime || "Asia/Kolkata Clock"}</span>
          </div>
        </header>
      )}

      {/* MAIN VIEWPORT CONTAINER */}
      <div style={{ flex: 1, display: "flex", flexDirection: "column", padding: "1.5rem", overflow: "hidden" }}>
        
        {/* Error / Success Notify Banners */}
        {errorMessage && (
          <div style={{ padding: "0.75rem 1rem", background: "rgba(239, 68, 68, 0.08)", border: "1px solid rgba(239, 68, 68, 0.15)", color: "#ef4444", borderRadius: "8px", fontSize: "0.8rem", marginBottom: "1rem" }}>
            ⚠️ {errorMessage}
          </div>
        )}
        {successMessage && (
          <div style={{ padding: "0.75rem 1rem", background: "rgba(16, 185, 129, 0.08)", border: "1px solid rgba(16, 185, 129, 0.15)", color: "#10b981", borderRadius: "8px", fontSize: "0.8rem", marginBottom: "1rem" }}>
            ✓ {successMessage}
          </div>
        )}

        {/* 1. VISUAL STATE: NOT LOGGED IN */}
        {!user && (
          <main style={{ flex: 1, display: "flex", justifyContent: "center", alignItems: "center" }}>
            <div className="glass-card glow-border animate-fade-in" style={{ maxWidth: "420px", width: "100%", textAlign: "center" }}>
              <span style={{ fontSize: "1.5rem", fontWeight: 800 }}>SCORE <span style={{ color: "#8b5cf6" }}>IT</span></span>
              <h2 style={{ fontSize: "1.25rem", fontWeight: 700, margin: "0.5rem 0 1.5rem" }} className="text-gradient">
                Secure Proctor Login
              </h2>

              <form onSubmit={handleLogin} style={{ display: "flex", flexDirection: "column", gap: "12px", textAlign: "left" }}>
                <div>
                  <label className="form-label" style={{ fontSize: "0.65rem", display: "block", marginBottom: "4px" }}>
                    Student Email Address
                  </label>
                  <input
                    type="email"
                    className="form-input"
                    placeholder="student@university.edu"
                    value={emailInput}
                    onChange={(e) => setEmailInput(e.target.value)}
                    required
                    disabled={loading}
                  />
                </div>
                <div>
                  <label className="form-label" style={{ fontSize: "0.65rem", display: "block", marginBottom: "4px" }}>
                    Secure Password
                  </label>
                  <input
                    type="password"
                    className="form-input"
                    placeholder="••••••••"
                    value={passwordInput}
                    onChange={(e) => setPasswordInput(e.target.value)}
                    required
                    disabled={loading}
                  />
                </div>

                <button type="submit" className="btn btn-primary" style={{ marginTop: "10px", width: "100%" }} disabled={loading}>
                  {loading ? "Authenticating & Scanning..." : "🔐 Authorize Proctor Session"}
                </button>
              </form>

              <div style={{ marginTop: "1.5rem", borderTop: "1px solid rgba(255,255,255,0.05)", paddingTop: "1rem", fontSize: "0.7rem", color: "var(--text-muted)", lineHeight: "1.5" }}>
                <span>🔒 Tauri App Sandboxing locks OS capabilities & checks running processes to secure examinations against academic dishonesty.</span>
              </div>
            </div>
          </main>
        )}

        {/* 2. VISUAL STATE: LOGGED IN AND AWAITING DEVICE APPROVAL */}
        {user && deviceStatus !== "approved" && (
          <main style={{ flex: 1, display: "flex", justifyContent: "center", alignItems: "center" }}>
            <div className="glass-card glow-border animate-fade-in" style={{ maxWidth: "480px", width: "100%", textAlign: "center" }}>
              <div className="alert-pulse-circle" style={{ background: "rgba(245,158,11,0.08)", color: "#f59e0b", animation: "pulseYellow 1.5s infinite" }}>⏳</div>
              <h2 style={{ fontSize: "1.25rem", fontWeight: 700, margin: "0.5rem 0 1rem" }}>
                Awaiting Proctor Approval
              </h2>
              <p className="text-muted" style={{ fontSize: "0.85rem", lineHeight: "1.6", marginBottom: "1.5rem" }}>
                Your physical hardware fingerprint was successfully compiled and submitted. Please ask your examination coordinator or professor to approve your registered device from their live dashboard portal.
              </p>

              <div style={{ display: "flex", flexDirection: "column", gap: "8px", background: "rgba(0,0,0,0.2)", padding: "1rem", borderRadius: "10px", border: "1px solid rgba(255,255,255,0.02)", textAlign: "left", fontSize: "0.75rem", fontFamily: "var(--font-mono)", marginBottom: "1.5rem" }}>
                <div>🔑 STUDENT: <span style={{ color: "#a78bfa" }}>{user.name}</span></div>
                <div>🖥️ OS: <span style={{ color: "var(--text-main)" }}>{systemInfo?.os || "Loading..."}</span></div>
                <div>⚡ MAC: <span style={{ color: "var(--text-main)" }}><code>{macAddress}</code></span></div>
                <div>⚙️ HASH: <span style={{ color: "var(--text-main)" }}><code>{appHash?.slice(0, 24)}...</code></span></div>
              </div>

              <div style={{ display: "flex", justifyContent: "center", gap: "10px" }}>
                <span className="badge badge-pending" style={{ padding: "0.4rem 1rem" }}>
                  ⏳ Awaiting Staff Authorization
                </span>
              </div>
            </div>
          </main>
        )}

        {/* 3. VISUAL STATE: LOGGED IN AND VERIFIED APPROVED (DASHBOARD EXAM LIST) */}
        {user && deviceStatus === "approved" && !activeExam && (
          <main style={{ flex: 1, display: "flex", flexDirection: "column", gap: "1.5rem", maxWidth: "800px", width: "100%", margin: "0 auto" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <div>
                <h1 style={{ fontSize: "1.75rem", fontWeight: 800 }}>Secure Examination Desk</h1>
                <p className="text-muted" style={{ fontSize: "0.85rem" }}>Welcome back, <span style={{ color: "#a78bfa", fontWeight: 600 }}>{user.name}</span> ({user.class_role}). Start active proctored tests below.</p>
              </div>
              <button 
                onClick={() => { setUser(null); setToken(null); setDeviceStatus(null); }} 
                className="btn btn-secondary" 
                style={{ padding: "0.4rem 0.8rem", fontSize: "0.75rem" }}
              >
                Exit Console
              </button>
            </div>

            {/* Paste exam link or token fallback manual search */}
            <div style={{ padding: "1.25rem", background: "rgba(124, 58, 237, 0.05)", border: "1px solid rgba(124, 58, 237, 0.12)", borderRadius: "12px", display: "flex", gap: "10px", alignItems: "center" }}>
              <input
                type="text"
                className="form-input"
                placeholder="Paste Proctored Exam ID manually (optional fallback)..."
                value={searchExamInput}
                onChange={(e) => setSearchExamInput(e.target.value)}
                style={{ flex: 1 }}
              />
              <button 
                onClick={() => {
                  const target = exams.find(e => e._id === searchExamInput.trim());
                  if (target) {
                    startProctoredExam(target);
                  } else {
                    setErrorMessage("Failed to locate target exam matching the provided ID. Please verify.");
                  }
                }}
                className="btn btn-primary"
                disabled={!searchExamInput}
              >
                Launch Exam
              </button>
            </div>

            {/* List Exams */}
            <div style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
              <h3 style={{ fontSize: "1rem", fontWeight: 700 }}>Active & Scheduled Examinations</h3>
              {exams.length === 0 ? (
                <div style={{ padding: "3rem 1rem", textAlign: "center", border: "1.5px dashed rgba(255,255,255,0.05)", borderRadius: "12px", color: "var(--text-muted)", fontStyle: "italic" }}>
                  No proctored exams are currently active or published for your classroom roster.
                </div>
              ) : (
                exams.map((exam) => {
                  const isReady = exam.status === "active";
                  const isSubmitted = submittedExamIds.includes(exam._id);
                  return (
                    <div key={exam._id} className="glass-card" style={{ padding: "1.25rem 1.5rem", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                      <div>
                        <div style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "4px" }}>
                          <h4 style={{ fontSize: "1.1rem", fontWeight: 700 }}>{exam.title}</h4>
                          <span className={`badge ${isSubmitted ? "badge-success" : (isReady ? "badge-success" : "badge-pending")}`} style={{ fontSize: "0.55rem", ...(isSubmitted ? { background: "rgba(16, 185, 129, 0.1)", color: "#10b981", border: "1px solid rgba(16, 185, 129, 0.2)" } : {}) }}>
                            {isSubmitted ? "Submitted" : (isReady ? "Active Now" : "Scheduled")}
                          </span>
                        </div>
                        <p className="text-muted" style={{ fontSize: "0.8rem", marginBottom: "8px" }}>{exam.description}</p>
                        <div style={{ fontSize: "0.75rem", fontFamily: "var(--font-mono)", color: "#06b6d4" }}>
                          Department: {exam.department} | Classroom: {exam.target_class} | Duration: {exam.duration_minutes}m
                        </div>
                      </div>

                      {isSubmitted ? (
                        <button 
                          className="btn btn-secondary"
                          disabled={true}
                          style={{ padding: "0.55rem 1.25rem", color: "#10b981", background: "rgba(16, 185, 129, 0.05)", border: "1px solid rgba(16, 185, 129, 0.15)", cursor: "not-allowed" }}
                        >
                          ✓ Already Submitted
                        </button>
                      ) : (
                        <button 
                          onClick={() => startProctoredExam(exam)} 
                          className={`btn ${isReady ? "btn-primary" : "btn-secondary"}`}
                          disabled={!isReady}
                          style={{ padding: "0.55rem 1.25rem" }}
                        >
                          {isReady ? "🔒 Enter Secure Sandbox" : "🔒 Locked Until Active"}
                        </button>
                      )}
                    </div>
                  );
                })
              )}
            </div>

            {/* Live Proctor Event Log Ticker */}
            <div style={{ display: "flex", flexDirection: "column", gap: "8px", flex: 1, minHeight: "150px" }}>
              <h3 style={{ fontSize: "0.85rem", fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase" }}>🛡️ Live Proctor Security Event Log Ticker</h3>
              <div style={{ flex: 1, background: "rgba(0,0,0,0.3)", border: "1px solid rgba(255,255,255,0.03)", borderRadius: "10px", padding: "10px", overflowY: "auto", fontFamily: "var(--font-mono)", fontSize: "0.7rem", color: "#38bdf8", lineHeight: "1.5" }}>
                {proctorLogs.length === 0 ? (
                  <span style={{ color: "var(--text-dim)", fontStyle: "italic" }}>No security logs recorded yet.</span>
                ) : (
                  proctorLogs.map((log, idx) => <div key={idx}>{log}</div>)
                )}
              </div>
            </div>
          </main>
        )}

        {/* 4. VISUAL STATE: ENGAGED IN ACTIVE PROCTORED EXAM (SECURE VIEWPORT) */}
        {activeExam && (
          <main style={{ flex: 1, display: "flex", flexDirection: "column", maxWidth: "800px", width: "100%", margin: "0 auto", overflow: "hidden" }}>
            
            <div style={{ borderBottom: "1px solid rgba(255,255,255,0.05)", paddingBottom: "10px", marginBottom: "1rem" }}>
              <h2 style={{ fontSize: "1.35rem", fontWeight: 800 }} className="text-gradient-purple">{activeExam.title}</h2>
              <p className="text-muted" style={{ fontSize: "0.8rem" }}>{activeExam.description}</p>
            </div>

            {/* Scrollable Questions List */}
            <div className="exam-scroll-pane">
              {activeExam.sections.map((section, sIdx) => (
                <div key={sIdx} style={{ background: "rgba(255,255,255,0.01)", border: "1px solid rgba(255,255,255,0.03)", padding: "1.25rem", borderRadius: "12px", marginBottom: "1.5rem" }}>
                  <h3 style={{ fontSize: "1rem", fontWeight: 700, color: "#06b6d4", marginBottom: "1rem", borderBottom: "1px solid rgba(255,255,255,0.02)", paddingBottom: "5px" }}>
                    Section {sIdx + 1}: {section.title} ({section.marks_per_question} Marks per question)
                  </h3>

                  <div style={{ display: "flex", flexDirection: "column", gap: "1.5rem" }}>
                    {section.questions.map((q, qIdx) => (
                      <div key={q.question_id} style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
                        <p style={{ fontWeight: 600, fontSize: "0.9rem" }}>
                          Q{qIdx + 1}. {q.text}
                        </p>

                        {section.type === "mcq" ? (
                          <div className="choice-grid">
                            {(q.options || []).map((opt, oIdx) => {
                              const letter = String.fromCharCode(65 + oIdx);
                              const isSelected = answers[q.question_id] === letter;
                              return (
                                <button
                                  key={oIdx}
                                  type="button"
                                  onClick={() => setAnswers({ ...answers, [q.question_id]: letter })}
                                  className={`choice-btn ${isSelected ? "active" : ""}`}
                                >
                                  <span className="choice-indicator">{letter}</span>
                                  {opt}
                                </button>
                              );
                            })}
                          </div>
                        ) : (
                          <textarea
                            className="form-input"
                            rows={3}
                            placeholder="Write your academic response response here..."
                            style={{ resize: "vertical", fontFamily: "var(--font-sans)", fontSize: "0.85rem" }}
                            value={answers[q.question_id] || ""}
                            onChange={(e) => setAnswers({ ...answers, [q.question_id]: e.target.value })}
                          />
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>

            {/* Secure Session controls */}
            <div style={{ display: "flex", gap: "10px", borderTop: "1px solid rgba(255,255,255,0.05)", paddingTop: "1rem", marginTop: "0.5rem" }}>
              <button 
                onClick={handleAbort} 
                className="btn btn-secondary" 
                style={{ flex: 1, fontWeight: 700 }}
                disabled={loading}
              >
                ⚠️ Abort Exam
              </button>
              <button 
                onClick={() => triggerExamSubmit(false)} 
                className="btn btn-primary" 
                style={{ flex: 2, fontWeight: 800 }}
                disabled={loading}
              >
                {loading ? "Submitting and Grading Session..." : "🚀 Securely Submit Answers"}
              </button>
            </div>

          </main>
        )}

      </div>
    </div>
  );
}

export default App;
